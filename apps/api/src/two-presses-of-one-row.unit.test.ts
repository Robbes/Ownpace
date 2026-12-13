// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO PRESSES OF ONE ROW, IN THE SAME MOMENT, QUEUE ONE JOB (workplan 0164
 * F13; the follow-up of 2026-11-21; the owner's *"1 yes"* of 2026-12-06).
 *
 * Each apply door joins a press to a receipt still queued for the same row
 * and action: it reads the latest receipt first and inserts a queued one
 * after. Two presses that both read before either inserted both inserted, so
 * two receipts were queued and two jobs enqueued for one removal (gate 7 still
 * removed it once). Ledger 0076 gives `apply_receipt` a unique index on one
 * queued receipt per mapping, row and action, and the door's insert joins the
 * receipt it meets there, answering as a press of an already-queued row does:
 * 200, `queued: false`, the queued receipt, and nothing enqueued.
 *
 * The race is made, not hoped for: the hold's question, asked between the
 * read and the insert, keeps the first press until the second has read the
 * receipts too. The ledger's gates answer "permitted", as in
 * `a-door-whose-enqueue-failed`. PGlite as `app_user`, both chains.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';

// UUID family 0164f130-…, unused elsewhere in the repo.
const TENANT = '0164f130-e29b-41d4-a716-446655440001';
const CONN = '0164f130-e29b-41d4-a716-446655440011';
const BOX = '0164f130-e29b-41d4-a716-446655440021';
const MAPPING = '0164f130-e29b-41d4-a716-446655440031';
const HASH = 'f'.repeat(64);

let driver: LedgerDriver;

vi.mock('./middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'tester', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { enqueued, gate } = vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return {
    enqueued: [] as Array<{ taskId: string; payload: Record<string, unknown> }>,
    /** How many presses must reach the gates before any is answered. */
    gate: { want: 1, arrived: 0, open: (): void => {}, opened: Promise.resolve() },
  };
});

vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('./__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId, payload) => {
    enqueued.push({ taskId, payload });
    return `00000000-0000-4000-8000-${String(enqueued.length).padStart(12, '0')}`;
  }),
);

// Every ledger gate answers "permitted".
vi.mock('@openmig/core', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const permitted = async (deps: { domain: string }) => ({ ok: true, domain: deps.domain });
  return { ...actual, evaluateApplyDeletion: permitted, evaluateApplyRelocation: permitted };
});

// The hold is asked after a door has read the receipts and before it writes
// one, outside any transaction (PGlite has one connection): the first press
// waits here until the second has read the receipts too.
vi.mock('./enqueue-unless-held.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./enqueue-unless-held.ts')>();
  return {
    ...actual,
    enqueueUnlessHeld: async (...args: Parameters<typeof actual.enqueueUnlessHeld>) => {
      gate.arrived += 1;
      if (gate.arrived >= gate.want) gate.open();
      await gate.opened;
      return actual.enqueueUnlessHeld(...args);
    },
  };
});

const { default: migrationRoutes } = await import('./routes/migrations/index.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function rows(sqlText: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sqlText, params)).rows as Record<string, unknown>[];
  } finally {
    await conn.release();
  }
}

/** The next `want` presses meet at the gates before any goes on. */
function holdUntil(want: number): void {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  Object.assign(gate, { want, arrived: 0, open, opened });
}

const press = (path: 'deletions' | 'moves') =>
  request(app).post(`/api/migrations/${MAPPING}/${path}/${HASH}/apply`).send({});

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await rows('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'two presses']);
  await rows(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','imap','i','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await rows(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','presses@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  await rows(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`,
    [MAPPING, TENANT, BOX],
  );
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  await rows('DELETE FROM apply_receipt WHERE tenant_id = $1', [TENANT]);
  enqueued.length = 0;
  holdUntil(1);
});

describe('two presses of one row at the same moment', () => {
  it.each([
    ['a deletion', 'deletions', 'deletion', 'run-apply-deletion'],
    ['a relocation', 'moves', 'relocation', 'run-apply-relocation'],
  ] as const)('of %s queue one receipt and one job; the other is answered as a queued row is', async (_n, path, action, task) => {
    holdUntil(2);

    const answers = await Promise.all([press(path), press(path)]);

    const statuses = answers.map((a) => a.status).sort();
    expect(statuses, JSON.stringify(answers.map((a) => a.body))).toEqual([200, 202]);
    const joined = answers.find((a) => a.status === 200)!;
    expect(joined.body).toMatchObject({ queued: false, receipt: { state: 'queued' } });
    expect(answers.find((a) => a.status === 202)!.body).toMatchObject({ queued: true, receipt: { state: 'queued' } });

    expect(
      await rows('SELECT state FROM apply_receipt WHERE mapping_id = $1 AND action = $2', [MAPPING, action]),
    ).toEqual([{ state: 'queued' }]);
    expect(enqueued.map((e) => e.taskId)).toEqual([task]);
    // Only the press that queued is recorded as ordering the removal.
    expect(
      await rows(
        `SELECT count(*)::int AS n FROM audit_log WHERE tenant_id = $1 AND action = $2 AND detail->>'naturalKeyHash' = $3`,
        [TENANT, `apply_${action}.ordered`, HASH],
      ),
    ).toEqual([{ n: 1 }]);
    await rows('DELETE FROM audit_log WHERE tenant_id = $1', [TENANT]);
  });

  it('of the two actions on one row queue one of each: a deletion is not a move', async () => {
    holdUntil(2);

    const [deletion, move] = await Promise.all([press('deletions'), press('moves')]);

    expect([deletion.status, move.status]).toEqual([202, 202]);
    expect(
      await rows('SELECT action FROM apply_receipt WHERE mapping_id = $1 AND state = $2 ORDER BY action', [
        MAPPING,
        'queued',
      ]),
    ).toEqual([{ action: 'deletion' }, { action: 'relocation' }]);
    expect(enqueued.map((e) => e.taskId).sort()).toEqual(['run-apply-deletion', 'run-apply-relocation']);
  });

  it('a press after the receipt has ended queues again', async () => {
    expect((await press('deletions')).status).toBe(202);
    await rows(`UPDATE apply_receipt SET state = 'refused', finished_at = now(), code = 'edited_on_target' WHERE mapping_id = $1`, [
      MAPPING,
    ]);

    expect((await press('deletions')).status).toBe(202);

    expect(
      await rows('SELECT state FROM apply_receipt WHERE mapping_id = $1 ORDER BY requested_at', [MAPPING]),
    ).toEqual([{ state: 'refused' }, { state: 'queued' }]);
    expect(enqueued).toHaveLength(2);
  });
});
