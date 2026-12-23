// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CHECK THAT WAS KILLED NO LONGER HOLDS ITS BUTTON (workplan 0143; 2026-12-23).
 *
 * *Run the check* opens a row that says `running`, and the job closes it. A job
 * whose process was killed, for want of memory or at its hour, closes nothing,
 * and pg-boss tries it three times. After the third the row said `running` for
 * good. A press joins a check that is under way, so from then on the button did
 * nothing: that migration could not be checked, and its page waited for ever.
 *
 * A row is believed for as long as its job can still be at it, which the job
 * queue's own catalog says, and then reads as no check at all, on every page.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { JOB_CATALOG } from '@openmig/scheduler/pg-boss';

// UUID family 0143c4ec-…, unused elsewhere in the repo.
const TENANT = '0143c4ec-e29b-41d4-a716-446655440001';
const CONN = '0143c4ec-e29b-41d4-a716-446655440011';
const BOX = '0143c4ec-e29b-41d4-a716-446655440021';
const MAPPING = '0143c4ec-e29b-41d4-a716-446655440031';

let driver: LedgerDriver;

vi.mock('./middleware/auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./middleware/auth.ts')>()),
  authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    Object.assign(req, { tenantId: TENANT, userId: 'tester', userRole: 'owner' });
    next();
  },
  getDbPool: () => driver,
}));

const queue = vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return { started: [] as string[] };
});

vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) => {
  const { aQueueStandIn, aRunId } = await import('./__testing__/a-queue-stand-in.ts');
  return aQueueStandIn(await importOriginal(), (taskId) => aRunId(queue.started.push(taskId)));
});

const { default: migrationRoutes } = await import('./routes/migrations/index.ts');
const { A_CHECK_IS_BELIEVED_FOR_MS } = await import('./routes/migrations/operating-routes.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function rows<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    await conn.release();
  }
}

const HOURS = A_CHECK_IS_BELIEVED_FOR_MS / 3_600_000;
const aCheckBegun = (hoursAgo: number) =>
  rows(
    `INSERT INTO verification_run (tenant_id, mapping_id, state, started_at)
     VALUES ($1, $2, 'running', now() - ($3::float8 * interval '1 hour'))`,
    [TENANT, MAPPING, hoursAgo],
  );
const press = () => request(app).post(`/api/migrations/${MAPPING}/verify/start`).send({});
const theReport = async () => (await request(app).get(`/api/migrations/${MAPPING}/verify/report`)).body as { state: string };
const theCheckOnItsLine = async () => {
  const { body } = await request(app).get('/api/migrations/progress');
  return (body as { mappings: Array<{ mappingId: string; check: { state: string } }> }).mappings.find((m) => m.mappingId === MAPPING)!.check
    .state;
};

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await rows('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'a check that was killed']);
  await rows(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, 'source', 'imap', 'i', '{}'::jsonb, 'connected')`,
    [CONN, TENANT],
  );
  await rows(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', 'person@example.org')`, [
    BOX,
    TENANT,
    CONN,
  ]);
  await rows(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, 'active')`, [MAPPING, TENANT, BOX]);
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  queue.started.length = 0;
  await rows('DELETE FROM verification_run WHERE tenant_id = $1', [TENANT]);
});

describe('a check that says it is running', () => {
  it('is joined, and not started a second time, while its job can still be at it', async () => {
    await aCheckBegun(HOURS - 0.1);
    expect(await theReport()).toMatchObject({ state: 'running' });
    expect(await theCheckOnItsLine()).toBe('running');

    const res = await press();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ started: false, report: { state: 'running' } });
    expect(queue.started).toEqual([]);
  });

  it('is no check any more once no job can be, and a press starts a new one', async () => {
    await aCheckBegun(HOURS + 0.1);
    expect(await theReport()).toEqual({ state: 'never-run' });
    expect(await theCheckOnItsLine()).toBe('not_run');

    const res = await press();
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ started: true, report: { state: 'running' } });
    expect(queue.started).toEqual(['run-verification']);
    // The new one's, not the lost one's: the pages follow it from here.
    expect(await theReport()).toMatchObject({ state: 'running' });
  });

  it('is believed for longer than all the attempts of its job take together', () => {
    const job = JOB_CATALOG.find((j) => j.name === 'run-verification')!;
    const atMost = job.attempts * job.maxDurationSeconds + (job.attempts - 1) * job.retryDelayMaxSeconds;
    expect(A_CHECK_IS_BELIEVED_FOR_MS / 1000).toBeGreaterThan(atMost);
  });
});
