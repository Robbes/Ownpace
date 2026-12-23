// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT WAITS ITS TURN SAID NOTHING OF IT (2026-12-23).
 *
 * The sync tick runs only so many passes at once (workplan 0143 T1). A
 * migration past that waited for a later tick, and the only place that said so
 * was the tick's own log. Its owner had pressed *Start* and saw a migration
 * that is copying and does not move.
 *
 * The tick knows which ones it held, and returns their ids. The runner keeps
 * what a run returned, so `GET /api/migrations/progress` reads the newest
 * tick's and marks those of the organisation that asks. What this holds:
 *
 *  - only its own: never another organisation's, and never how many wait;
 *  - only while it is so: not once its pass has begun or it was paused, and not
 *    by a tick that stopped running;
 *  - a queue that cannot be read costs the mark, never the page.
 *
 * The real route over a real in-process ledger, with the queue stood in for.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { log, type ProgressReport } from '@openmig/shared';

// UUID family 0143a17e-…, unused elsewhere in the repo.
const U = (n: string) => `0143a17e-e29b-41d4-a716-4466554400${n}`;
const TENANT = U('01');
const CONN = U('11');
const BOX = U('21');
const HELD = U('31');
const RUNS = U('32');
const ANOTHER_ORGANISATIONS = U('99');

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../middleware/auth.ts')>()),
  authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: 'owner' });
    next();
  },
  getDbPool: () => driver,
}));

/** What the runner keeps of the newest tick that completed, or what reading it throws. */
const tick = vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (__testing__/a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return {
    last: null as { completedAt: Date; returned: unknown } | null,
    fails: undefined as Error | undefined,
    reads: 0,
  };
});

vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) => {
  const { aQueueStandIn, aRunId } = await import('../../__testing__/a-queue-stand-in.ts');
  const stoodIn = aQueueStandIn(await importOriginal(), () => aRunId(1)) as { PgBossProducer: new () => object };
  return {
    ...stoodIn,
    PgBossProducer: class extends stoodIn.PgBossProducer {
      async lastCompleted(queue: string): Promise<typeof tick.last> {
        tick.reads += 1;
        if (tick.fails) throw tick.fails;
        return queue === 'managed-sync-tick' ? tick.last : null;
      }
    },
  };
});

const { default: migrationRoutes } = await import('./index.ts');
const { WAITING_READ_EVERY_MS, WAITING_BELIEVED_MS, forgetWhatWaits } = await import('../../job-runner.ts');

const app = express();
app.use('/api/migrations', migrationRoutes);

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

/** Each migration's mark, by its id, as the page is answered. */
async function marks(): Promise<Record<string, unknown>> {
  const res = await request(app).get('/api/migrations/progress');
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  // Nothing on the wire about anybody else.
  expect(JSON.stringify(res.body)).not.toContain(ANOTHER_ORGANISATIONS);
  return Object.fromEntries((res.body as ProgressReport).mappings.map((m) => [m.mappingId, m.waitsForItsTurn]));
}

/** The newest tick, ended so long ago, having held these migrations for a later one. */
const aTick = (agoMs: number, waiting: string[]) => ({
  completedAt: new Date(Date.now() - agoMs),
  returned: { triggered: 2, heldForCapacity: waiting.length, waiting },
});

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'waits its turn']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','i','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','person@example.org')`, [
    BOX,
    TENANT,
    CONN,
  ]);
  for (const id of [HELD, RUNS]) {
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [id, TENANT, BOX]);
  }
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(() => {
  tick.last = null;
  tick.fails = undefined;
  tick.reads = 0;
  forgetWhatWaits();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/migrations/progress, about a migration the tick held for a later one', () => {
  it('marks the organisation’s own that waits, and no other', async () => {
    tick.last = aTick(20_000, [ANOTHER_ORGANISATIONS, HELD]);
    expect(await marks()).toEqual({ [HELD]: true, [RUNS]: undefined });
  });

  it('marks none when the tick held none, or held nothing it could say', async () => {
    tick.last = aTick(20_000, []);
    expect(await marks()).toEqual({ [HELD]: undefined, [RUNS]: undefined });
    // A tick under an operator's hold, or one of an older build.
    forgetWhatWaits();
    tick.last = { completedAt: new Date(), returned: { heldSince: 'now', triggered: 0 } };
    expect(await marks()).toEqual({ [HELD]: undefined, [RUNS]: undefined });
  });

  it('marks none whose pass has begun since the tick, though a read-back of it may run', async () => {
    tick.last = aTick(20_000, [HELD, RUNS]);
    await sql(
      `INSERT INTO run (tenant_id, mapping_id, kind, status) VALUES ($1,$2,'incremental','running'), ($1,$3,'confirm','running')`,
      [TENANT, RUNS, HELD],
    );
    expect(await marks()).toEqual({ [HELD]: true, [RUNS]: undefined });
    await sql(`DELETE FROM run WHERE tenant_id = $1`, [TENANT]);
  });

  it('marks none that was paused since the tick', async () => {
    tick.last = aTick(20_000, [HELD, RUNS]);
    await sql(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [HELD]);
    expect(await marks()).toEqual({ [HELD]: undefined, [RUNS]: true });
    await sql(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [HELD]);
  });

  it('believes a tick for three minutes, and says nothing of an older one', async () => {
    expect(WAITING_BELIEVED_MS).toBe(3 * 60_000);
    tick.last = aTick(WAITING_BELIEVED_MS + 1_000, [HELD]);
    expect(await marks()).toEqual({ [HELD]: undefined, [RUNS]: undefined });
  });

  it('answers the page without the mark when the queue cannot be read, and says so once', async () => {
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    tick.fails = new Error('the jobs database is down');
    expect(await marks()).toEqual({ [HELD]: undefined, [RUNS]: undefined });
    expect(await marks()).toEqual({ [HELD]: undefined, [RUNS]: undefined });
    expect(tick.reads).toBe(1);
    expect(warned).toHaveBeenCalledTimes(1);
  });

  it('reads the queue once for all the pages that ask within a few seconds', async () => {
    expect(WAITING_READ_EVERY_MS).toBeLessThanOrEqual(15_000);
    tick.last = aTick(5_000, [HELD]);
    await marks();
    await marks();
    expect(tick.reads).toBe(1);
  });
});
