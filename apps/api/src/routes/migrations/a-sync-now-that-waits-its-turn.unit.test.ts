// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A "SYNC NOW" THAT WAITS ITS TURN (2026-09-24).
 *
 * `run-delta-sync` runs on a concurrency-1 queue that is partitioned by the
 * `concurrencyKey` set when a run is triggered: one running pass per mapping.
 * The sync tick sets it and so does `/start`. The manual route, behind "Sync
 * now" and the final pass before cutover, did not. Its run landed on the base
 * `delta-sync` queue, which every tenant shares with a limit of one, and it
 * did not wait for the mapping's scheduled pass.
 *
 * The real `POST /:mappingId/sync` over a real (in-process) ledger, with only
 * the jobs' producer replaced by a recorder (pg-boss since alpha.18, where the
 * key is the queue's singleton key, `serializeBy`; Trigger.dev's client until
 * then, workplan 0167 T9).
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import type { LedgerDriver } from '@openmig/ledger';

// UUID family 5c0a2409-…, unused elsewhere in the repo.
const TENANT = '5c0a2409-e29b-41d4-a716-446655440001';
const CONN = '5c0a2409-e29b-41d4-a716-446655440011';
const BOX = '5c0a2409-e29b-41d4-a716-446655440021';
const MAPPING = '5c0a2409-e29b-41d4-a716-446655440031';

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { enqueued } = vi.hoisted(() => ({
  enqueued: [] as Array<{ taskId: string; payload: Record<string, unknown>; options: Record<string, unknown> }>,
}));
vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (__testing__/a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('../../__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId: string, payload: unknown, options: Record<string, unknown>) => {
      enqueued.push({ taskId, payload: payload as Record<string, unknown>, options });
      return `run-${enqueued.length}`;
  }),
);

const { default: migrationRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  // The managed chain too: every door that enqueues asks the operator hold
  // first, and `platform_pause` is a managed table (0132 T6 (b)).
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'sync now']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','imap','i','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','m@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  await sql(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status)
     VALUES ($1,$2,$3,'active')`,
    [MAPPING, TENANT, BOX],
  );
  // PGlite and the full migration chain; see awaiting-grant.unit.test.ts for
  // why this is not vitest's default 10s.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(() => {
  enqueued.length = 0;
});

describe('POST /:mappingId/sync', () => {
  it.each([
    ['a sync now', {}],
    ['the final pass before cutover', { type: 'delta' }],
    ['a forced full rescan', { type: 'full' }],
  ])('enqueues %s on the mapping’s own partition', async (_what, body) => {
    const res = await request(app).post(`/api/migrations/${MAPPING}/sync`).send(body);
    expect(res.status).toBe(202);

    expect(enqueued).toHaveLength(1);
    expect(enqueued[0]!.taskId).toBe('run-delta-sync');
    expect(
      enqueued[0]!.options.serializeBy,
      'a manual pass without its key (concurrencyKey, serializeBy on pg-boss) is not serialised by\n' +
        'tenant, and runs beside the scheduled pass on the same mapping',
    ).toBe(MAPPING);
    expect(enqueued[0]!.options.tags).toEqual([`tenant:${TENANT}`, `mapping:${MAPPING}`]);
    // A pass that comes by itself leaves a draft to rest for a day. Somebody asked for this one, so it
    // takes the drafts as they are, and after the last one before the switch no other comes (0092 T19).
    expect(enqueued[0]!.payload.draftsToo).toBe(true);
  });

  it('is not what the service presses by itself, and that pass leaves the drafts to rest', async () => {
    const { pressSyncNow } = await import('./sync-now.ts');
    const answer = { status: () => answer, json: () => answer } as unknown as Parameters<typeof pressSyncNow>[0];
    expect(await pressSyncNow(answer, TENANT, MAPPING, {}, driver)).not.toBeNull();
    expect(enqueued.map(({ payload }) => payload)).toEqual([{ tenantId: TENANT, mappingId: MAPPING }]);
  });
});
