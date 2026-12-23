// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A READ-BACK PRESSED TWICE IS ONE, AND A DEAD ONE LOCKS NOTHING (2026-12-23).
 *
 * *Read everything back* joined a press to the migration's newest run row that
 * said `running`. Two things were wrong with that:
 *
 *  - the row is the worker's, opened once the job runs. A second press before
 *    that (behind another read-back, or while the worker restarts) found no
 *    row and queued a second read-back, which then ran after the first;
 *  - a job that was killed never closes its row, and the press joined it
 *    whatever its age. The button did nothing from then on.
 *
 * Now the enqueue itself joins a read-back of this migration that has not
 * ended, and a row older than its job can be is closed by the press that finds
 * it. A job of a read-back that is over is passed over: it reads nothing, and
 * the press would have waited for an answer that never came. The queue's half
 * is held on a real one
 * (`packages/scheduler/src/pg-boss/job-runner.integration.test.ts`); here it is
 * a stand-in that keeps the same rule, asked over the route.
 *
 * And the list asks the queue before it says that a read-back was cut off. It
 * went by the time since the last part alone, two hours, while the next part
 * can wait longer behind other organisations' parts, or a hold: the page said
 * "press again" beside a button that answered "already running".
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { log } from '@openmig/shared';

// UUID family 0117d3af-…, unused elsewhere in the repo.
const TENANT = '0117d3af-e29b-41d4-a716-446655440001';
const CONN = '0117d3af-e29b-41d4-a716-446655440011';
const BOX = '0117d3af-e29b-41d4-a716-446655440021';
const MAPPING = '0117d3af-e29b-41d4-a716-446655440031';

let driver: LedgerDriver;

vi.mock('./middleware/auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./middleware/auth.ts')>()),
  authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    Object.assign(req, { tenantId: TENANT, userId: 'tester', userRole: 'owner' });
    next();
  },
  getDbPool: () => driver,
}));

/** The queue: each run asked for, and the ones that have not ended, by their lane. */
const queue = vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return {
    started: [] as Array<{ taskId: string; payload: Record<string, unknown> }>,
    unsettled: new Map<string, { runId: string; payload: Record<string, unknown> }>(),
    down: false,
  };
});

vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) => {
  const { aQueueStandIn, aRunId } = await import('./__testing__/a-queue-stand-in.ts');
  return aQueueStandIn(
    await importOriginal(),
    (taskId, payload, options) => {
      const lane = String(options.serializeBy);
      const joins = options.joinUnsettled as true | { unless: (run: { runId: string; payload: unknown }) => boolean } | undefined;
      const waiting = joins !== undefined ? queue.unsettled.get(lane) : undefined;
      if (waiting !== undefined && !(joins !== true && joins!.unless(waiting))) return { runId: waiting.runId, joined: true };
      queue.started.push({ taskId, payload });
      const runId = aRunId(queue.started.length);
      queue.unsettled.set(lane, { runId, payload });
      return runId;
    },
    undefined,
    (name, lane) => {
      if (queue.down) throw new Error('the jobs schema could not be reached');
      return name === 'run-confirmation' && queue.unsettled.has(lane);
    },
  );
});

const { default: migrationRoutes } = await import('./routes/migrations/index.ts');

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

const press = () => request(app).post(`/api/migrations/${MAPPING}/confirm`).send({});
const aRow = (minutesAgo: number) =>
  rows(
    `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, started_at)
     VALUES ($1, $2, 'confirm', 'manual', 'running', now() - ($3::int * interval '1 minute'))`,
    [TENANT, MAPPING, minutesAgo],
  );
/** The job that began a read-back, whose id every part of it carries. */
const BEGAN_IT = '0117d3af-e29b-41d4-a716-4466554400a1';
/** The newest part's row, closed so many minutes ago: the last of the read-back, or one that a next part follows. */
const aClosedPart = (minutesAgo: number, continues: boolean) =>
  rows(
    `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, started_at, finished_at, stats)
     VALUES ($1, $2, 'confirm', 'manual', 'succeeded', now() - ($3::int * interval '1 minute'), now() - ($3::int * interval '1 minute'), $4::jsonb)`,
    [
      TENANT,
      MAPPING,
      minutesAgo,
      JSON.stringify({ readBack: { id: BEGAN_IT, since: '2026-12-23T08:00:00.000Z', before: 0, ...(continues ? { continues } : {}) } }),
    ],
  );
/** A job on this migration's lane that has not ended. */
const onTheQueue = (runId: string, more: Record<string, unknown> = {}) =>
  queue.unsettled.set(`confirm:${MAPPING}`, { runId, payload: { tenantId: TENANT, mappingId: MAPPING, ...more } });
const theRows = () =>
  rows<{ status: string; cut_off: string | null }>(`SELECT status, stats->>'cutOff' AS cut_off FROM run WHERE tenant_id = $1`, [TENANT]);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await rows('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'a read-back pressed twice']);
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
  queue.unsettled.clear();
  queue.down = false;
  await rows('DELETE FROM run WHERE tenant_id = $1', [TENANT]);
});

describe('Read everything back, pressed', () => {
  it('twice before its job has opened a row, is one read-back, and the second press is told so', async () => {
    const first = await press();
    expect(first.status).toBe(202);
    expect(first.body).toEqual({ [MAPPING]: { started: true } });

    const second = await press();
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ [MAPPING]: { started: false } });
    expect(queue.started).toEqual([{ taskId: 'run-confirmation', payload: { tenantId: TENANT, mappingId: MAPPING } }]);
  });

  it('while one runs, joins it and asks the queue for nothing', async () => {
    await aRow(59);
    const res = await press();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ [MAPPING]: { started: false, runId: expect.any(String) } });
    expect(queue.started).toEqual([]);
    expect(await theRows()).toEqual([{ status: 'running', cut_off: null }]);
  });

  it('beside a row older than its job can be, closes that row and starts a read-back', async () => {
    await aRow(61);
    const res = await press();
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ [MAPPING]: { started: true } });
    expect(queue.started).toHaveLength(1);
    expect(await theRows()).toEqual([{ status: 'failed', cut_off: expect.stringMatching(/^\d{4}-/) }]);
  });

  it('joins the next part that waits, and starts a read-back beside a job of one that is over', async () => {
    await aClosedPart(5, true);
    onTheQueue('0117d3af-e29b-41d4-a716-4466554400a2', { readBackId: BEGAN_IT });
    expect((await press()).body).toEqual({ [MAPPING]: { started: false } });

    for (const [job, payload] of [
      // The last part's own job, in the moment before it settles, of a read-back of one part.
      [BEGAN_IT, {}],
      // A next part it turned out not to need: asked for by an attempt that was killed after it.
      ['0117d3af-e29b-41d4-a716-4466554400a3', { readBackId: BEGAN_IT }],
    ] as const) {
      await rows('DELETE FROM run WHERE tenant_id = $1', [TENANT]);
      await aClosedPart(0, false);
      onTheQueue(job, payload);
      queue.started.length = 0;
      const res = await press();
      expect(res.status).toBe(202);
      expect(res.body).toEqual({ [MAPPING]: { started: true } });
      expect(queue.started).toEqual([{ taskId: 'run-confirmation', payload: { tenantId: TENANT, mappingId: MAPPING } }]);
      // Which the next press joins: it is a read-back of its own.
      expect((await press()).body).toEqual({ [MAPPING]: { started: false } });
    }
  });
});

describe('the list of a read-back whose next part has waited for hours', () => {
  const lastPass = async () => {
    const res = await request(app).get(`/api/migrations/${MAPPING}/confirmed-list`);
    expect(res.status).toBe(200);
    return (res.body as Record<string, { lastPass: unknown }>)[MAPPING]!.lastPass;
  };

  it('says it goes on while the queue holds that part, and that it was cut off once it holds none', async () => {
    await aClosedPart(180, true);
    onTheQueue('0117d3af-e29b-41d4-a716-4466554400a2', { readBackId: BEGAN_IT });
    expect(await lastPass()).toEqual({ state: 'running', startedAt: '2026-12-23T08:00:00.000Z' });

    queue.unsettled.clear();
    expect(await lastPass()).toMatchObject({ state: 'stopped', because: 'cut-off' });
  });

  it('goes by its rows where the queue cannot be asked, and is served all the same', async () => {
    const said = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    try {
      queue.down = true;
      await aClosedPart(180, true);
      expect(await lastPass()).toMatchObject({ state: 'stopped', because: 'cut-off' });
      expect(said).toHaveBeenCalledWith(expect.stringMatching(/could not read whether a run on "run-confirmation" goes on/), expect.anything());
    } finally {
      said.mockRestore();
    }
  });
});
