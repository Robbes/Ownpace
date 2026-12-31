// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE JOB RUNNER, AGAINST A REAL POSTGRES (ADR-0054, workplan 0167 §3).
 *
 * One `describe` per point the runner was proved on, numbered as the workplan
 * numbers them, and one for the schema version it refuses. Handed its
 * database as `TEST_DATABASE_URL` (the Testcontainers harness, or
 * `scripts/local-pg.sh`); the jobs run as a role of their own, provisioned
 * here, with no superuser rights and nothing outside its schema.
 *
 * Then one `describe` per production gap T5 closed (E2 to E8 in the
 * coordinator's plan): the producer, status and cancel by id, the run's own
 * time limit and lost claim, names that decide a retry, and the bounded
 * failures read.
 *
 * Last, the worker's limit on runs at once (the T9 row's alpha.17 part): a
 * claim that lands as the stop comes, given back at its attempt, and run
 * where its stately queue refuses it back.
 *
 * Point 7's PgBouncer half is this same file run with `TEST_DATABASE_URL`
 * pointing at a PgBouncer in transaction mode: every test then talks to
 * Postgres through it. The workplan records both runs.
 */

import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { fork, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import type { PgBoss } from 'pg-boss';
import {
  PgBossJobRunner,
  PgBossProducer,
  RunNotRetried,
  lastCompletedSql,
  recentFailuresSql,
  type QueueSpec,
  type RunStatus,
} from './job-runner.ts';
import { RunOutOfMemory, runInChild } from './run-in-child.ts';
import { copyPass, prepareCopyTables, type CopyPassPayload } from './__testing__/copy-pass.ts';
import { prepareKeyHolderTable, type KeyHolderPayload } from './__testing__/key-holder-table.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run under the Testcontainers harness or scripts/local-pg.sh.');
}

/** Fixed, so a PgBouncer userlist can name it; the schema is fresh per run. */
const ROLE = 'ownpace_jobs_test';
const SCHEMA = `jobs_test_${randomBytes(4).toString('hex')}`;
const PASSWORD = randomBytes(18).toString('base64url');

function urlAs(user: string, password: string): string {
  const u = new URL(ADMIN_URL!);
  u.username = user;
  u.password = password;
  return u.toString();
}
const JOBS_URL = urlAs(ROLE, PASSWORD);

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function until<T>(what: string, probe: () => Promise<T | null | undefined | false>, timeoutMs: number): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const v = await probe();
    if (v) return v;
    if (Date.now() > deadline) throw new Error(`Timed out after ${timeoutMs} ms waiting for ${what}.`);
    await sleep(250);
  }
}

let admin: pg.Pool;
let jobsPool: pg.Pool;
let rlsBefore: Array<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>;
let extensionsBefore: string[];
const EXTENSIONS = 'SELECT extname FROM pg_extension ORDER BY 1';
const runners: Array<PgBossJobRunner | PgBossProducer> = [];
/** The worker processes the cases fork. */
const forked: ChildProcess[] = [];

function newRunner(): PgBossJobRunner {
  const r = new PgBossJobRunner({
    connectionString: JOBS_URL,
    schema: SCHEMA,
    pollingIntervalSeconds: 0.5,
    monitorIntervalSeconds: 1,
    superviseIntervalSeconds: 1,
    cronMonitorIntervalSeconds: 1,
  });
  runners.push(r);
  return r;
}

function newProducer(queues: readonly QueueSpec[], schema = SCHEMA): PgBossProducer {
  const p = new PgBossProducer({ connectionString: JOBS_URL, schema }, queues);
  runners.push(p);
  return p;
}

/** Read by the run's id alone, as `orchestrator_ref` holds it (E3); `queue` only names the wait. */
async function settled(
  r: PgBossJobRunner | PgBossProducer,
  queue: string,
  runId: string,
  timeoutMs = 60_000,
): Promise<RunStatus> {
  return until(
    `run ${runId} on ${queue} to settle`,
    async () => {
      const s = await r.status(runId);
      if (s) expect(s.queue).toBe(queue);
      return s && ['completed', 'failed', 'cancelled'].includes(s.state) ? s : null;
    },
    timeoutMs,
  );
}

const RLS_SNAPSHOT = `
  SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname`;

beforeAll(async () => {
  admin = new pg.Pool({ connectionString: ADMIN_URL, max: 2 });
  rlsBefore = (await admin.query(RLS_SNAPSHOT)).rows;
  extensionsBefore = (await admin.query(EXTENSIONS)).rows.map((e: { extname: string }) => e.extname);
  const exists = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [ROLE]);
  const verb = exists.rowCount ? 'ALTER' : 'CREATE';
  await admin.query(
    `${verb} ROLE ${ROLE} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD '${PASSWORD}'`,
  );
  await admin.query(`CREATE SCHEMA ${SCHEMA} AUTHORIZATION ${ROLE}`);
  jobsPool = new pg.Pool({ connectionString: JOBS_URL, max: 4 });
  await prepareCopyTables(jobsPool, SCHEMA);
  await prepareKeyHolderTable(jobsPool, SCHEMA);
});

/**
 * Stop a runner the tests may have stopped already. A second stop ends its
 * pool again, which pg refuses in these words; any other failure fails the hook.
 */
async function stopAgain(r: { stop(opts: { graceful?: boolean }): Promise<void> }): Promise<void> {
  try {
    await r.stop({ graceful: false });
  } catch (err) {
    if (!(err instanceof Error && err.message === 'Called end on pool more than once')) throw err;
  }
}

/**
 * What a case started is stopped when the case ends, passed or failed, before the next case
 * starts. On 2026-12-02 point 1 failed an assertion before its own stop() of two workers, which
 * went on working, supervising and firing the schema's schedules through the cases after it, and
 * E2, which counts what a producer sends while no worker runs, counted what they sent: one
 * failure, read as two.
 */
afterEach(async () => {
  for (const r of runners.splice(0)) await stopAgain(r);
  for (const child of forked.splice(0)) {
    if (child.exitCode !== null || child.signalCode !== null) continue;
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGKILL');
    await exited;
  }
});

afterAll(async () => {
  await jobsPool?.end();
  if (admin) {
    await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await admin.end();
  }
});

describe('point 7a: the jobs role is not a superuser and reaches nothing of the ledger', () => {
  it('installs pg-boss as a plain role, inside its own schema, needing no extension', async () => {
    const r = newRunner();
    await r.start([{ name: 'p7-probe', policy: 'standard' }]);
    const role = (
      await admin.query(
        `SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls,
                has_database_privilege($1, current_database(), 'CREATE') AS can_create_schema
         FROM pg_roles WHERE rolname = $1`,
        [ROLE],
      )
    ).rows[0];
    expect(role).toEqual({
      rolsuper: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolbypassrls: false,
      can_create_schema: false,
    });
    const outside = await admin.query(
      `SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relowner = (SELECT oid FROM pg_roles WHERE rolname = $1)
         AND n.nspname NOT IN ($2, 'pg_toast')`,
      [ROLE, SCHEMA],
    );
    expect(outside.rows).toEqual([]);
    const readable = await admin.query(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r' AND has_table_privilege($1, c.oid, 'SELECT')`,
      [ROLE],
    );
    expect(readable.rows).toEqual([]);
    // pg-boss installed no extension (it could not have: the role may not).
    expect((await admin.query(EXTENSIONS)).rows.map((e: { extname: string }) => e.extname)).toEqual(extensionsBefore);
    const objects = await admin.query(`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1`, [SCHEMA]);
    expect(objects.rows[0].n).toBeGreaterThan(0);
    await r.stop();
  });
});

describe('point 1: a tick racing a manual start still runs one pass per mapping', () => {
  it('serializes per mapping across two workers, while two mappings run side by side', async () => {
    const queue = 'p1-delta-sync';
    const spec = [{ name: queue, policy: 'singleton' as const, heartbeatSeconds: 10 }];
    const a = newRunner();
    const b = newRunner();
    await a.start(spec);
    await b.start(spec);
    const active = new Map<string, number>();
    const maxActive = new Map<string, number>();
    let globalActive = 0;
    let globalMax = 0;
    /** Each pass as it ran: its own start and end, on this process's clock, which both workers share. */
    const passes: Array<{ mappingId: string; start: number; end: number }> = [];
    const handler = async (p: { mappingId: string }): Promise<string> => {
      const start = performance.now();
      const now = (active.get(p.mappingId) ?? 0) + 1;
      active.set(p.mappingId, now);
      maxActive.set(p.mappingId, Math.max(maxActive.get(p.mappingId) ?? 0, now));
      globalActive++;
      globalMax = Math.max(globalMax, globalActive);
      await sleep(1200);
      active.set(p.mappingId, (active.get(p.mappingId) ?? 1) - 1);
      globalActive--;
      passes.push({ mappingId: p.mappingId, start, end: performance.now() });
      return p.mappingId;
    };
    await a.work(queue, handler, { concurrency: 4 });
    await b.work(queue, handler, { concurrency: 4 });

    // Six enqueues for m1 at once: the minute's tick and a Start pressed in the
    // same instant, three times over, from both "API" and "tick" sides.
    const m1 = Array.from({ length: 6 }, (_, i) =>
      (i % 2 ? a : b).enqueue(queue, { mappingId: 'm1' }, { serializeBy: 'm1', tags: ['mapping:m1', i % 2 ? 'manual' : 'tick'] }),
    );
    const m2 = Array.from({ length: 2 }, () => a.enqueue(queue, { mappingId: 'm2' }, { serializeBy: 'm2' }));
    const ids = (await Promise.all([...m1, ...m2])).map((e) => e.runId!);
    const finals = await Promise.all(ids.map((id) => settled(a, queue, id, 90_000)));

    expect(finals.map((s) => s.state)).toEqual(Array(8).fill('completed'));
    expect(maxActive.get('m1')).toBe(1);
    expect(maxActive.get('m2')).toBe(1);
    expect(globalMax).toBeGreaterThanOrEqual(2);
    // Each pass of m1 began after the one before it had ended, read where the passes run. Not from
    // the runs' rows: pg-boss stamps `started_on` and `completed_on` with `now()`, which is when the
    // stamping statement's transaction began, and a fetch begins before it waits for its locks and
    // takes the snapshot in which it finds the key free. On 2026-12-02 a fetch that had begun before
    // the previous run's completion claimed the next run once that completion had committed (the
    // singleton index lets it claim nothing sooner), and was stamped 188 ms before the other's end.
    const m1Passes = passes.filter((x) => x.mappingId === 'm1').sort((x, y) => x.start - y.start);
    expect(m1Passes).toHaveLength(6);
    for (let i = 1; i < m1Passes.length; i++) {
      expect(m1Passes[i]!.start).toBeGreaterThanOrEqual(m1Passes[i - 1]!.end);
    }
    await a.stop();
    await b.stop();
  }, 120_000);
});

describe('point 2: a pass killed with SIGKILL is picked up again and converges', () => {
  it('leaves exactly one row per item and two attempts, the second on another process', async () => {
    const queue = 'p2-delta-sync';
    const mappingId = `m-kill-${randomBytes(3).toString('hex')}`;
    const items = 40;
    const worker: ChildProcess = fork(
      fileURLToPath(new URL('./__testing__/worker-to-kill.ts', import.meta.url)),
      [JOBS_URL, SCHEMA, queue],
      { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] },
    );
    forked.push(worker);
    await new Promise<void>((resolve, reject) => {
      worker.once('message', () => resolve());
      worker.once('exit', (code) => reject(new Error(`The worker exited early with code ${String(code)}.`)));
    });
    const enqueuer = newRunner();
    await enqueuer.start([{ name: queue, policy: 'singleton', heartbeatSeconds: 10, retryDelaySeconds: 1 }]);
    const { runId } = await enqueuer.enqueue<CopyPassPayload>(queue, { mappingId, items, stepMs: 200 }, { serializeBy: mappingId });

    const count = async (): Promise<number> =>
      Number((await jobsPool.query(`SELECT count(*) FROM ${SCHEMA}.copied_item WHERE mapping_id = $1`, [mappingId])).rows[0].count);
    await until('the pass to be part-way', async () => (await count()) >= 10, 30_000);
    worker.kill('SIGKILL');
    await new Promise((r) => worker.once('exit', r));
    const atKill = await count();
    expect(atKill).toBeLessThan(items);
    expect((await enqueuer.status(queue, runId!))?.state).toBe('running');

    const killedAt = Date.now();
    await enqueuer.work<CopyPassPayload, { copied: number }>(queue, (p, ctx) => copyPass(jobsPool, SCHEMA, p, ctx));
    const final = await settled(enqueuer, queue, runId!, 90_000);

    expect(final.state).toBe('completed');
    expect(final.attempt).toBe(2);
    expect(await count()).toBe(items);
    const attempts = (
      await jobsPool.query(`SELECT attempt, pid FROM ${SCHEMA}.pass_attempt WHERE run_id = $1 ORDER BY at`, [runId])
    ).rows as Array<{ attempt: number; pid: number }>;
    expect(attempts.map((x) => x.attempt)).toEqual([1, 2]);
    expect(attempts[0]!.pid).toBe(worker.pid);
    expect(attempts[1]!.pid).toBe(process.pid);
    // The second attempt copied only what the first had not. Read off the rows, not off the
    // count at the kill: on 2026-12-31 the killed worker's last statement was carried out
    // after that count, and the second had one row less to copy than it said.
    const byTheFirst = Number(
      (await jobsPool.query(`SELECT count(*) FROM ${SCHEMA}.copied_item WHERE mapping_id = $1 AND pid = $2`, [mappingId, worker.pid])).rows[0].count,
    );
    expect(byTheFirst).toBeGreaterThanOrEqual(atKill);
    expect((final.output as { value: { copied: number } }).value.copied).toBe(items - byTheFirst);
    // Picked up within the heartbeat window (10 s) plus the sweep and the retry
    // delay, not at the run's one-hour expiry.
    const recoveredInMs = Date.now() - killedAt;
    console.log(`[point 2] killed at item ${atKill} of ${items}; settled ${recoveredInMs} ms after the kill`);
    expect(recoveredInMs).toBeLessThan(30_000);
    await enqueuer.stop();
  }, 150_000);
});

describe('point 3: a cancel reaches a running pass within one heartbeat', () => {
  it('aborts the handler signal and records the run as cancelled', async () => {
    const queue = 'p3-cancel';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'standard', heartbeatSeconds: 10 }]);
    let started = false;
    let abortedAt = 0;
    await r.work(queue, async (_p, ctx) => {
      started = true;
      await new Promise<void>((resolve) => ctx.signal.addEventListener('abort', () => resolve(), { once: true }));
      abortedAt = Date.now();
      return 'stopped';
    });
    const { runId } = await r.enqueue(queue, {});
    await until('the run to start', async () => started, 20_000);
    const cancelledAt = Date.now();
    expect(await r.cancel(runId!)).toBe(true);
    await until('the handler to see the abort', async () => abortedAt > 0, 20_000);
    expect(abortedAt - cancelledAt).toBeLessThan(10_000);
    expect((await r.status(runId!))?.state).toBe('cancelled');
    await r.stop();
  }, 60_000);
});

describe("point 4: discovery's join window keeps its semantics", () => {
  it('joins the same count within the window, starts a new one after it, and queues a different count', async () => {
    const queue = 'p4-run-discovery';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'singleton', heartbeatSeconds: 10 }]);
    /** Each pass as it ran, by its run: its own start and end, read as point 1 reads them. */
    const passes = new Map<string, { start: number; end: number }>();
    await r.work(queue, async (_p, ctx) => {
      const start = performance.now();
      await sleep(1500);
      passes.set(ctx.runId, { start, end: performance.now() });
      return 'counted';
    }, { concurrency: 4 });
    const key = 'discovery:m4:2026-11-22T12:00:00.000Z:its-own';
    const asks = await Promise.all(
      Array.from({ length: 10 }, () =>
        r.enqueue(queue, { mappingId: 'm4' }, { serializeBy: 'm4', idempotency: { key, ttlSeconds: 6 } }),
      ),
    );
    const distinct = new Set(asks.map((x) => x.runId));
    expect(distinct.size).toBe(1);
    expect(asks.filter((x) => x.joined)).toHaveLength(9);
    const first = asks[0]!.runId!;

    // A count that genuinely differs (the migration was edited) is a new run,
    // and the two never run at once. Which goes first is not promised: a
    // `singleton` queue limits a key to one active run, it does not keep the
    // key's runs in order (`key_strict_fifo` would, at a cost the workplan notes).
    const other = await r.enqueue(
      queue,
      { mappingId: 'm4' },
      { serializeBy: 'm4', idempotency: { key: `${key}:edited`, ttlSeconds: 6 }, tags: ['mapping:m4'] },
    );
    expect(other.joined).toBe(false);
    await settled(r, queue, first);
    await settled(r, queue, other.runId!);
    const [earlier, later_] = [passes.get(first)!, passes.get(other.runId!)!].sort((x, y) => x.start - y.start);
    expect(later_!.start).toBeGreaterThanOrEqual(earlier!.end);

    // Finished but inside the window: a reload still joins it.
    const reload = await r.enqueue(queue, { mappingId: 'm4' }, { serializeBy: 'm4', idempotency: { key, ttlSeconds: 6 } });
    expect(reload).toEqual({ runId: first, joined: true });

    // Past the window, measured from that run's creation: a new count.
    await until(
      'the window to pass',
      async () => Date.now() - (await r.status(queue, first))!.createdAt.getTime() > 6_500,
      20_000,
    );
    const later = await r.enqueue(queue, { mappingId: 'm4' }, { serializeBy: 'm4', idempotency: { key, ttlSeconds: 6 } });
    expect(later.joined).toBe(false);
    expect(later.runId).not.toBe(first);
    await settled(r, queue, later.runId!);
    await r.stop();
  }, 90_000);
});

describe('a read-back pressed twice is one, and its next part can wait (2026-12-23)', () => {
  it('joins the run of its key that has not ended, waiting or running, and starts one once none is left', async () => {
    const r = newRunner();
    const queue = 'join-unsettled';
    await r.start([{ name: queue, policy: 'singleton' }]);
    const asked = { serializeBy: 'confirm:m9', joinUnsettled: true } as const;

    // Pressed five times at once, with no worker yet: one waits.
    const presses = await Promise.all(Array.from({ length: 5 }, () => r.enqueue(queue, { mappingId: 'm9' }, asked)));
    const [first] = presses;
    expect(new Set(presses.map((p) => p.runId)).size).toBe(1);
    expect(presses.filter((p) => !p.joined)).toHaveLength(1);
    // Another migration's is its own.
    expect(await r.enqueue(queue, { mappingId: 'm10' }, { serializeBy: 'confirm:m10', joinUnsettled: true })).toMatchObject({ joined: false });

    let going!: () => void;
    const started = new Promise<void>((resolve) => (going = resolve));
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => (finish = resolve));
    let next: string | null = null;
    let askedAgain: unknown;
    await r.work<{ mappingId: string; part?: number }, string>(queue, async (payload, { runId }) => {
      if (payload.mappingId !== 'm9' || payload.part !== undefined) return 'read';
      // The running part asks for the next one itself, which does not join it.
      // Its next attempt, after a kill, asks by the same key, and gets that one.
      const nextPart = () =>
        r.enqueue(
          queue,
          { mappingId: 'm9', part: 2 },
          { serializeBy: 'confirm:m9', startAfterSeconds: 2, idempotency: { key: `after:${runId}`, ttlSeconds: 86_400 } },
        );
      next = (await nextPart()).runId;
      askedAgain = await nextPart();
      going();
      await finished;
      return 'read on in the next part';
    });
    await started;
    expect(next).not.toBe(first!.runId);
    expect(askedAgain).toEqual({ runId: next, joined: true });
    // Pressed while it runs, and while only the next part waits: both joined.
    expect((await r.enqueue(queue, { mappingId: 'm9' }, asked)).joined).toBe(true);
    const asOf = Date.now();
    finish();
    await settled(r, queue, first!.runId!);
    expect(await r.enqueue(queue, { mappingId: 'm9' }, asked)).toEqual({ runId: next, joined: true });
    // What the list of a read-back asks before it says that one was cut off.
    expect(await r.unsettled(queue, 'confirm:m9')).toBe(true);
    const second = await settled(r, queue, next!);
    expect(second.state).toBe('completed');
    expect(await r.unsettled(queue, 'confirm:m9')).toBe(false);
    // Not before the time it was given.
    expect(second.startedAt!.getTime()).toBeGreaterThan(asOf);
    expect(second.startedAt!.getTime() - second.createdAt.getTime()).toBeGreaterThanOrEqual(2_000);

    const later = await r.enqueue(queue, { mappingId: 'm9' }, asked);
    expect(later.joined).toBe(false);
    expect([first!.runId, next]).not.toContain(later.runId);
  }, 60_000);

  it('passes over a run that has nothing left for whoever asks, and joins the one it starts instead', async () => {
    const r = newRunner();
    const queue = 'join-unless';
    await r.start([{ name: queue, policy: 'singleton' }]);
    const key = { serializeBy: 'confirm:m13' };
    const leftOver = await r.enqueue(queue, { readBackId: 'over' }, key);
    const joinUnsettled = {
      unless: ({ payload }: { payload: unknown }) => (payload as { readBackId?: string }).readBackId === 'over',
    };
    const press = await r.enqueue(queue, {}, { ...key, joinUnsettled });
    expect(press.joined).toBe(false);
    expect(press.runId).not.toBe(leftOver.runId);
    expect(await r.enqueue(queue, {}, { ...key, joinUnsettled })).toEqual({ runId: press.runId, joined: true });
  });

  it('is not waited for by a deploy while it waits for its time, and the worker after the deploy takes it', async () => {
    // What deploy-live.sh asks of the queue before it replaces the worker, in its own words, on this schema.
    const script = readFileSync(new URL('../../../../deploy/compose/deploy-live.sh', import.meta.url), 'utf8');
    const asked = /\(SELECT CASE WHEN to_regclass\('pgboss\.job'\)[\s\S]*?::text END\)(?= AS pgboss_waiting)/.exec(script)?.[0];
    expect(asked, 'the question is not in deploy-live.sh').toBeDefined();
    const waitedFor = async (): Promise<number> =>
      Number((await admin.query<{ n: string }>(`SELECT ${asked!.replaceAll('pgboss.', `${SCHEMA}.`)} AS n`)).rows[0]!.n);

    const queue = 'held-again';
    const before = newRunner();
    await before.start([{ name: queue, policy: 'singleton' }]);
    const others = await waitedFor();
    const { runId } = await before.enqueue(queue, { mappingId: 'm11' }, { serializeBy: 'confirm:m11', startAfterSeconds: 6 });
    expect(await waitedFor()).toBe(others);
    // One that may start is waited for, as it was.
    const due = await before.enqueue(queue, { mappingId: 'm12' }, { serializeBy: 'confirm:m12' });
    expect(await waitedFor()).toBe(others + 1);
    expect(await before.cancel(due.runId!)).toBe(true);

    // The deploy: that worker goes, and a new one comes up on the same queue.
    await before.stop();
    const after = newRunner();
    await after.start([{ name: queue, policy: 'singleton' }]);
    const taken: string[] = [];
    await after.work<{ mappingId: string }, string>(queue, async ({ mappingId }) => {
      taken.push(mappingId);
      return 'read on';
    });
    const next = await settled(after, queue, runId!);
    expect(next.state).toBe('completed');
    expect(taken).toEqual(['m11']);
    expect(next.startedAt!.getTime() - next.createdAt.getTime()).toBeGreaterThanOrEqual(6_000);
  }, 60_000);

  it('refuses to join without the key to join by', async () => {
    const r = newRunner();
    await r.start([{ name: 'join-unkeyed', policy: 'singleton' }]);
    await expect(r.enqueue('join-unkeyed', {}, { joinUnsettled: true })).rejects.toThrow(/needs the key/);
  });
});

describe("point 5: cutover waits for its final sync without an await primitive", () => {
  it('waits behind the pass already running, then hands back the child result or its failure verbatim', async () => {
    const delta = 'p5-delta-sync';
    const cutover = 'p5-run-cutover';
    const r = newRunner();
    await r.start([
      { name: delta, policy: 'singleton', heartbeatSeconds: 10, retryDelaySeconds: 1 },
      { name: cutover, policy: 'standard', heartbeatSeconds: 10 },
    ]);
    const attemptsSeen = new Map<string, number>();
    /** Each delta pass that synced, by its run: its own start and end, read as point 1 reads them. */
    const synced = new Map<string, { start: number; end: number }>();
    await r.work<{ mappingId: string; how: 'slow' | 'ok' | 'refuse' | 'flaky' }, string>(
      delta,
      async (p, ctx) => {
        const start = performance.now();
        attemptsSeen.set(`${p.mappingId}:${p.how}`, ctx.attempt);
        if (p.how === 'slow') await sleep(2500);
        if (p.how === 'refuse') throw new RunNotRetried('The source refused the final sync: quota exhausted for today.');
        if (p.how === 'flaky' && ctx.attempt < 3) throw new Error(`transient failure on attempt ${ctx.attempt}`);
        synced.set(ctx.runId, { start, end: performance.now() });
        return `synced ${p.mappingId}`;
      },
      { concurrency: 4 },
    );
    await r.work<{ mappingId: string; how: 'ok' | 'refuse' | 'flaky' }, unknown>(
      cutover,
      async (p, ctx) =>
        r.enqueueAndWait(delta, { mappingId: p.mappingId, how: p.how }, {
          serializeBy: p.mappingId,
          tags: [`mapping:${p.mappingId}`, 'cutover-final-sync'],
          pollMs: 300,
          signal: ctx.signal,
        }),
      { concurrency: 4 },
    );

    const blocker = await r.enqueue(delta, { mappingId: 'm5', how: 'slow' }, { serializeBy: 'm5' });
    await until('the scheduled pass to be running', async () => (await r.status(delta, blocker.runId!))?.state === 'running', 20_000);
    const ok = await r.enqueue(cutover, { mappingId: 'm5', how: 'ok' });
    const okDone = await settled(r, cutover, ok.runId!);
    await settled(r, delta, blocker.runId!);
    const outcome = (okDone.output as { value: { ok: boolean; runId: string; output: string } }).value;
    expect(outcome.ok).toBe(true);
    expect(outcome.output).toBe('synced m5');
    const child = (await r.status(delta, outcome.runId))!;
    // It waited behind the pass already running on its mapping, read as point 1 reads it.
    expect(synced.get(outcome.runId)!.start).toBeGreaterThanOrEqual(synced.get(blocker.runId!)!.end);
    expect(child.tags).toEqual(['mapping:m5', 'cutover-final-sync']);

    const refused = await r.enqueue(cutover, { mappingId: 'm5b', how: 'refuse' });
    const refusedOutcome = ((await settled(r, cutover, refused.runId!)).output as {
      value: { ok: boolean; state: string; error: { name: string; message: string } };
    }).value;
    expect(refusedOutcome).toMatchObject({
      ok: false,
      state: 'failed',
      error: { name: 'RunNotRetried', message: 'The source refused the final sync: quota exhausted for today.' },
    });
    // Not retried: one attempt, whatever the queue's three allow.
    expect(attemptsSeen.get('m5b:refuse')).toBe(1);

    const flaky = await r.enqueue(cutover, { mappingId: 'm5c', how: 'flaky' });
    const flakyOutcome = ((await settled(r, cutover, flaky.runId!, 90_000)).output as { value: { ok: boolean } }).value;
    expect(flakyOutcome.ok).toBe(true);
    expect(attemptsSeen.get('m5c:flaky')).toBe(3);
    await r.stop();
  }, 150_000);
});

describe('point 6: the every-minute tick never overlaps itself', () => {
  it('keeps one tick running and at most one waiting, and the cron schedule fires it', async () => {
    const queue = 'p6-managed-sync-tick';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'stately', heartbeatSeconds: 10 }]);
    let running = 0;
    let maxRunning = 0;
    const fired: Array<{ fromCron: boolean }> = [];
    await r.work<{ fromCron?: boolean }, null>(queue, async (p) => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      fired.push({ fromCron: p?.fromCron === true });
      await sleep(2500);
      running--;
      return null;
    }, { concurrency: 4 });

    // Six ticks offered in a burst, as a clock catching up would.
    const offers = [];
    for (let i = 0; i < 6; i++) {
      offers.push(await r.enqueue(queue, { fromCron: false }));
      await sleep(100);
    }
    const accepted = offers.filter((o) => o.runId !== null);
    expect(accepted.length).toBeLessThanOrEqual(2);
    for (const o of accepted) await settled(r, queue, o.runId!);

    await r.schedule(queue, '* * * * *', { fromCron: true });
    await until('the cron schedule to fire', async () => fired.some((f) => f.fromCron), 80_000);
    await until('the cron tick to finish', async () => running === 0, 20_000);
    await r.unschedule(queue);
    expect(maxRunning).toBe(1);
    await r.stop();
  }, 150_000);
});

describe('point 8: a runaway pass dies alone, and the worker goes on', () => {
  it('fails the runaway run at once, as out of memory, then completes the next run on the same worker', async () => {
    const queue = 'p8-pass';
    const fixture = new URL('./__testing__/forked-passes.ts', import.meta.url).href;
    const r = newRunner();
    await r.start([{ name: queue, policy: 'standard', heartbeatSeconds: 10, attempts: 2, retryDelaySeconds: 1 }]);
    await r.work<{ call: string; items?: number }, unknown>(queue, (p, ctx) =>
      runInChild(fixture, p, { maxOldSpaceMb: 64, call: p.call, signal: ctx.signal }),
    );
    const bad = await r.enqueue(queue, { call: 'runaway' });
    const badDone = await settled(r, queue, bad.runId!, 90_000);
    expect(badDone.state).toBe('failed');
    // Not retried, as Trigger.dev does not retry an out-of-memory run (review 2): 1 attempt of the 2 allowed.
    expect(badDone.attempt).toBe(1);
    expect(badDone.output).toMatchObject({ name: RunOutOfMemory.name });
    expect((badDone.output as { message: string }).message).toMatch(/heap/i);

    const good = await r.enqueue(queue, { call: 'behaves', items: 3 });
    const goodDone = await settled(r, queue, good.runId!);
    expect(goodDone.state).toBe('completed');
    expect(goodDone.output).toEqual({ value: { copied: 3 } });
    await r.stop();
  }, 120_000);
});

describe('point 9 and 7b: what an operator can see, and what the runner left untouched', () => {
  it('lists queued, running and failed work per queue, with failures verbatim', async () => {
    const queue = 'p9-ops';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'singleton', heartbeatSeconds: 10, attempts: 1 }]);
    const release: Array<() => void> = [];
    await r.work<{ how: string }, string>(queue, async (p) => {
      if (p.how === 'fail') throw new Error('Graph answered 403 for the shared mailbox: the app has no Mail.Read on it.');
      await new Promise<void>((resolve) => release.push(resolve));
      return 'done';
    }, { concurrency: 4 });
    const failing = await r.enqueue(queue, { how: 'fail' }, { serializeBy: 'm9-a', tags: ['tenant:t9', 'mapping:m9-a'] });
    await settled(r, queue, failing.runId!);
    await r.enqueue(queue, { how: 'hold' }, { serializeBy: 'm9-b' });
    await r.enqueue(queue, { how: 'hold' }, { serializeBy: 'm9-b' });
    await until('one held run to be running', async () => release.length === 1, 20_000);
    await sleep(1500); // the queue's counters are refreshed by the monitor sweep

    const view = await until(
      'the overview to show the held and failed runs',
      async () => {
        const o = (await r.overview()).find((q) => q.queue === queue);
        return o && o.active === 1 && o.queued === 1 && o.failed === 1 ? o : null;
      },
      20_000,
    );
    expect(view).toMatchObject({ queue, policy: 'singleton', active: 1, queued: 1, failed: 1 });
    expect(view.activeKeys).toEqual(['m9-b']);
    const failures = await r.recentFailures(queue);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      runId: failing.runId,
      attempt: 1,
      tags: ['tenant:t9', 'mapping:m9-a'],
      error: { name: 'Error', message: 'Graph answered 403 for the shared mailbox: the app has no Mail.Read on it.' },
    });
    while (release.length) release.shift()!();
    await until('the held runs to finish', async () => {
      const o = (await r.overview()).find((q) => q.queue === queue);
      if (o && o.active === 0 && o.queued === 0) return true;
      while (release.length) release.shift()!();
      return false;
    }, 30_000);
    await r.stop();
  }, 90_000);

  it('left row security on the ledger exactly as it found it', async () => {
    expect((await admin.query(RLS_SNAPSHOT)).rows).toEqual(rlsBefore);
    expect(rlsBefore.filter((t) => t.relrowsecurity).length).toBeGreaterThan(0);
  });
});

describe('the jobs schema is the version the runner was proved on', () => {
  it('refuses a schema a later pg-boss migrated further, names both versions, and takes no work', async () => {
    const queue = 'v-probe';
    const first = newRunner();
    await first.start([{ name: queue, policy: 'standard' }]);
    await first.stop();
    // What a later release's migration leaves: pg-boss's own version row,
    // moved on (pg-boss writes it the same way, `plans.setVersion`).
    const { rows } = await jobsPool.query<{ version: number }>(`SELECT version FROM ${SCHEMA}.version`);
    const proved = Number(rows[0]!.version);
    await jobsPool.query(`UPDATE ${SCHEMA}.version SET version = $1`, [proved + 1]);
    try {
      const later = newRunner();
      await expect(later.start([{ name: queue, policy: 'standard' }])).rejects.toThrow(
        `"${SCHEMA}" is at pg-boss schema version ${proved + 1}, and this runner was proved on version ${proved} only`,
      );
      // Refused before any queue was declared, so it takes no work.
      await expect(later.enqueue(queue, {})).rejects.toThrow('was not declared');
      await later.stop();
      // A producer refuses it too, and never migrates it either way.
      const producer = newProducer([{ name: queue, policy: 'standard' }]);
      await expect(producer.start()).rejects.toThrow(
        `is at pg-boss schema version ${proved + 1}, and this runner was proved on version ${proved} only`,
      );
      expect(Number((await jobsPool.query(`SELECT version FROM ${SCHEMA}.version`)).rows[0].version)).toBe(proved + 1);
      await producer.stop();
    } finally {
      await jobsPool.query(`UPDATE ${SCHEMA}.version SET version = $1`, [proved]);
    }
  }, 60_000);
});

const FORKED = new URL('./__testing__/forked-passes.ts', import.meta.url).href;
const KEY_HOLDER = new URL('./__testing__/key-holder.ts', import.meta.url).href;

async function jobCount(queue: string): Promise<number> {
  const { rows } = await jobsPool.query<{ n: string }>(`SELECT count(*) AS n FROM ${SCHEMA}.job WHERE name = $1`, [queue]);
  return Number(rows[0]!.n);
}

async function queueExists(schema: string, queue: string): Promise<boolean> {
  const { rows } = await admin.query(`SELECT 1 FROM ${schema}.queue WHERE name = $1`, [queue]);
  return rows.length > 0;
}

describe('E2: a producer enqueues, and never migrates, supervises, schedules or makes a queue', () => {
  it('refuses a jobs schema the worker never installed, and leaves it empty', async () => {
    const bare = `${SCHEMA}_bare`;
    await admin.query(`CREATE SCHEMA ${bare} AUTHORIZATION ${ROLE}`);
    try {
      const connections = async (): Promise<number> =>
        (
          await admin.query(
            `SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename = $1 AND application_name = 'ownpace-jobs-producer'`,
            [ROLE],
          )
        ).rows[0].n;
      const before = await connections();
      const p = newProducer([{ name: 'e2-bare', policy: 'standard' }], bare);
      await expect(p.start()).rejects.toThrow(`The jobs schema "${bare}" is not at pg-boss schema version`);
      // pg-boss opened its pool before it refused; stop() closes it (review 8).
      await p.stop();
      expect(await connections()).toBe(before);
      const { rows } = await admin.query(`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1`, [bare]);
      expect(rows[0].n).toBe(0);
    } finally {
      await admin.query(`DROP SCHEMA ${bare} CASCADE`);
    }
  }, 30_000);

  it('fails to enqueue to a queue the worker has not made, by name, and makes none', async () => {
    // The schema is installed: point 7a's worker did it.
    const p = newProducer([{ name: 'e2-never-made', policy: 'singleton' }]);
    await p.start();
    await expect(p.enqueue('e2-never-made', { mappingId: 'm' }, { serializeBy: 'm' })).rejects.toThrow(
      `The queue "e2-never-made" does not exist in the jobs schema "${SCHEMA}". The worker creates every queue when it starts`,
    );
    await expect(
      p.enqueue('e2-never-made', { mappingId: 'm' }, { idempotency: { key: 'k', ttlSeconds: 60 } }),
    ).rejects.toThrow('does not exist in the jobs schema');
    expect(await queueExists(SCHEMA, 'e2-never-made')).toBe(false);
    await expect(p.enqueue('e2-undeclared', {})).rejects.toThrow('was not declared');
    await p.stop();
  }, 30_000);

  it("enqueues with the queue's spec from its constructor, and the worker's run is the producer's to read and join", async () => {
    const queue = 'e2-made';
    const spec: QueueSpec = { name: queue, policy: 'singleton', heartbeatSeconds: 10, attempts: 1 };
    const worker = newRunner();
    await worker.start([spec]);
    const release: Array<() => void> = [];
    await worker.work<{ n: number }, number>(queue, async (p) => {
      await new Promise<void>((resolve) => release.push(resolve));
      return p.n * 2;
    }, { concurrency: 2 });
    const p = newProducer([spec]);
    await p.start();
    const first = await p.enqueue(queue, { n: 21 }, { serializeBy: 'm-e2', tags: ['mapping:m-e2'], idempotency: { key: 'k-e2', ttlSeconds: 60 } });
    const joined = await p.enqueue(queue, { n: 21 }, { serializeBy: 'm-e2', idempotency: { key: 'k-e2', ttlSeconds: 60 } });
    expect(joined).toEqual({ runId: first.runId, joined: true });
    const second = await p.enqueue(queue, { n: 1 }, { serializeBy: 'm-e2' });
    await until('one run of the key to be running', async () => release.length === 1, 20_000);
    await sleep(1500);
    // The per-key limit came from the producer's spec: one active, the other waiting, in either
    // order, since a singleton queue does not promise which waiting run goes next (§4, 2).
    const states = [(await p.status(first.runId!))?.state, (await p.status(second.runId!))?.state].sort();
    expect(states).toEqual(['queued', 'running']);
    while (release.length) release.shift()!();
    const a = await until('both to finish', async () => {
      while (release.length) release.shift()!();
      const [x, y] = [await p.status(first.runId!), await p.status(second.runId!)];
      return x?.state === 'completed' && y?.state === 'completed' ? x : null;
    }, 30_000);
    expect(a).toMatchObject({ queue, output: { value: 42 }, tags: ['mapping:m-e2'] });
    await p.stop();
    await worker.stop();
  }, 60_000);

  it('fires no schedule, even one that is due every second, while the worker is stopped', async () => {
    const queue = 'e2-cron';
    const fresh = 'e2-cron-fresh';
    const specs: QueueSpec[] = [{ name: queue, policy: 'stately' }, { name: fresh, policy: 'stately' }];
    const worker = newRunner();
    await worker.start(specs);
    await worker.schedule(queue, '* * * * * *', {});
    // The control: a worker fires it. pg-boss sends it at the minute, as it does any schedule made
    // without `precision: 'second'`, and since 12.40 its first job is for the first minute that
    // begins after the schedule was made: up to a minute away, then one cron pass.
    await until('the worker to fire the schedule', async () => (await jobCount(queue)) > 0, 75_000);
    await worker.stop();
    // A schedule no pass has sent yet, made while no worker runs: due at once for any instance that
    // schedules. (pg-boss does not send the first one again within its window once it has sent it.)
    await jobsPool.query(
      `INSERT INTO ${SCHEMA}.schedule (name, key, kind, cron, timezone, data, options)
       SELECT $2, key, kind, cron, timezone, data, options FROM ${SCHEMA}.schedule WHERE name = $1`,
      [queue, fresh],
    );
    // As if no cron pass had run for a long time: an instance that schedules claims one the moment it starts.
    await jobsPool.query(`UPDATE ${SCHEMA}.version SET cron_on = NULL`);
    const p = newProducer(specs);
    await p.start();
    await sleep(8_000); // more than a cron pass's interval, many times over the schedule's
    expect(await jobCount(fresh)).toBe(0);
    await p.stop();
    // Left as it found it, for any later run of this file against the same schema.
    const w2 = newRunner();
    await w2.start(specs);
    await w2.unschedule(queue);
    await w2.unschedule(fresh);
    await w2.stop();
  }, 120_000);
});

describe('E3: status and cancel by the run id alone', () => {
  it('finds a run on whichever declared queue holds it, and reads a ref it never made as such', async () => {
    const specs: QueueSpec[] = ['e3-a', 'e3-b', 'e3-c'].map((name) => ({ name, policy: 'standard' as const }));
    const worker = newRunner();
    await worker.start(specs);
    const p = newProducer(specs);
    await p.start();
    const onB = await p.enqueue('e3-b', { id: 'b' }, { tags: ['t:b'] });
    expect(await p.status(onB.runId!)).toMatchObject({ runId: onB.runId, queue: 'e3-b', state: 'queued', tags: ['t:b'] });
    // A pg-boss id no queue holds (settled and deleted after its retention) is null, which the caller reads as finished.
    expect(await p.status('00000000-0000-4000-8000-000000000000')).toBeNull();
    expect(await p.cancel('00000000-0000-4000-8000-000000000000')).toBe(false);
    // A ref of Trigger.dev's shape is never asked of pg-boss.
    await expect(p.status('run_cm1a2b3c4d5e6f')).rejects.toThrow('"run_cm1a2b3c4d5e6f" is not a pg-boss run id');
    await expect(p.cancel('run_cm1a2b3c4d5e6f')).rejects.toThrow('is not a pg-boss run id');
    expect(await p.cancel(onB.runId!)).toBe(true);
    expect((await p.status(onB.runId!))?.state).toBe('cancelled');
    expect(await p.cancel(onB.runId!)).toBe(false);
    await p.stop();
    await worker.stop();
  }, 30_000);
});

describe("E5: a run's process is killed at its time limit and on a lost claim, before any retry starts", () => {
  const payload: KeyHolderPayload = { connectionString: JOBS_URL, schema: SCHEMA };
  type Held = { attempt: number; pid: number; started_at: Date; last_beat: Date };
  const held = async (runId: string): Promise<Held[]> =>
    (
      await jobsPool.query<Held>(
        `SELECT attempt, pid, started_at, last_beat FROM ${SCHEMA}.key_holder WHERE run_id = $1 ORDER BY attempt`,
        [runId],
      )
    ).rows;
  const alive = (pid: number): boolean => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  it('kills a run that outlives its limit, fails it once, and only then lets the next run of its key start', async () => {
    const queue = 'e5-limit';
    // 8 s: pg-boss's own limit. The worker's comes a margin earlier (killMarginSeconds: 1 s at this length).
    const r = newRunner();
    await r.start([{ name: queue, policy: 'singleton', maxDurationSeconds: 8, heartbeatSeconds: 10, attempts: 2, retryDelaySeconds: 0 }]);
    await r.workInChild(queue, KEY_HOLDER, { maxOldSpaceMb: 64, concurrency: 2 });
    // Two runs of one key: the second waits behind the first, as the next tick's pass would.
    const one = await r.enqueue(queue, payload, { serializeBy: 'mapping-e5' });
    const two = await r.enqueue(queue, payload, { serializeBy: 'mapping-e5' });
    const sentence = `The run reached its time limit of 8 s on "${queue}" and was stopped.`;
    const done = [await settled(r, queue, one.runId!, 60_000), await settled(r, queue, two.runId!, 60_000)];
    for (const d of done) {
      // Not retried, as Trigger.dev does not retry MAX_DURATION_EXCEEDED (review 2): 1 attempt of the 2 allowed.
      expect({ state: d.state, attempt: d.attempt, output: d.output }).toEqual({
        state: 'failed',
        attempt: 1,
        output: { name: 'RunTimedOut', message: sentence },
      });
    }
    const runs = [...(await held(one.runId!)), ...(await held(two.runId!))].sort(
      (x, y) => x.started_at.getTime() - y.started_at.getTime(),
    );
    expect(runs).toHaveLength(2);
    const [first, second] = runs as [Held, Held];
    expect(first.pid).not.toBe(second.pid);
    for (const h of runs) {
      const ran = h.last_beat.getTime() - h.started_at.getTime();
      // Stopped by the worker, before pg-boss's 8 s: about 7 s less the child's start.
      expect(ran).toBeLessThan(8_000);
      expect(ran).toBeGreaterThan(5_000);
      expect(alive(h.pid)).toBe(false);
    }
    // The key's next run began only after the first one's last word.
    expect(second.started_at.getTime()).toBeGreaterThan(first.last_beat.getTime());
    await r.stop();
  }, 90_000);

  it("kills at the limit the run was sent with, not the one the queue's spec says now (review 5)", async () => {
    const queue = 'e5-row-limit';
    const before = newRunner();
    await before.start([{ name: queue, policy: 'singleton', maxDurationSeconds: 8, heartbeatSeconds: 10, attempts: 1 }]);
    const { runId } = await before.enqueue(queue, payload, { serializeBy: 'mapping-e5c' });
    await before.stop();
    // The spec moved on: an hour now. The row keeps the 8 s it was sent with, and pg-boss goes by the row.
    const after = newRunner();
    await after.start([{ name: queue, policy: 'singleton', maxDurationSeconds: 3600, heartbeatSeconds: 10, attempts: 1 }]);
    await after.workInChild(queue, KEY_HOLDER, { maxOldSpaceMb: 64 });
    const done = await settled(after, queue, runId!, 30_000);
    expect(done.output).toEqual({ name: 'RunTimedOut', message: `The run reached its time limit of 8 s on "${queue}" and was stopped.` });
    const [h] = await held(runId!);
    expect(h!.last_beat.getTime() - h!.started_at.getTime()).toBeLessThan(8_000);
    await after.stop();
  }, 60_000);

  // A run's process killed by a signal the runner did not send: in a container with a memory limit,
  // the kernel's out-of-memory killer. Trigger.dev 4.8.8 reads it as TASK_PROCESS_MAYBE_OOM_KILLED
  // and does not retry it, and neither does the runner (second review 3).
  for (const [signal, name] of [
    ['SIGKILL', 'RunPossiblyOutOfMemory'],
    ['SIGABRT', 'RunOutOfMemory'],
  ] as const) {
    it(`does not try again a run whose process a ${signal} from outside ended, while its worker lives`, async () => {
      const queue = `e5-outside-${signal.toLowerCase()}`;
      const r = newRunner();
      await r.start([{ name: queue, policy: 'singleton', heartbeatSeconds: 10, attempts: 2, retryDelaySeconds: 1 }]);
      await r.workInChild(queue, KEY_HOLDER, { maxOldSpaceMb: 64 });
      const { runId } = await r.enqueue(queue, payload, { serializeBy: `mapping-e5-${signal}` });
      const [h] = await until('the run to be holding its key', async () => {
        const rows = await held(runId!);
        return rows.length ? rows : null;
      }, 20_000);
      process.kill(h!.pid, signal);
      const done = await settled(r, queue, runId!, 30_000);
      expect({ state: done.state, attempt: done.attempt, name: (done.output as { name: string }).name }).toEqual({
        state: 'failed',
        attempt: 1,
        name,
      });
      await sleep(2_000); // past the retry delay: no second attempt came
      expect(await held(runId!)).toHaveLength(1);
      await r.stop();
    }, 60_000);
  }

  it('tries again a run whose worker died, from another worker, with no process of the first left', async () => {
    const queue = 'e5-worker-died';
    const spec: QueueSpec = { name: queue, policy: 'singleton', heartbeatSeconds: 10, attempts: 2, retryDelaySeconds: 1 };
    const worker: ChildProcess = fork(
      fileURLToPath(new URL('./__testing__/worker-to-kill.ts', import.meta.url)),
      [JOBS_URL, SCHEMA, queue, 'in-child'],
      { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] },
    );
    forked.push(worker);
    await new Promise<void>((resolve, reject) => {
      worker.once('message', () => resolve());
      worker.once('exit', (code) => reject(new Error(`The worker exited early with code ${String(code)}.`)));
    });
    const r = newRunner();
    await r.start([spec]);
    const { runId } = await r.enqueue(queue, payload, { serializeBy: 'mapping-e5-died' });
    const [first] = await until('the run to be holding its key', async () => {
      const rows = await held(runId!);
      return rows.length ? rows : null;
    }, 20_000);
    worker.kill('SIGKILL');
    await new Promise((resolve) => worker.once('exit', resolve));
    // The run's process went with its worker.
    await until('the first run process to be gone', async () => !alive(first!.pid), 5_000);
    // pg-boss's sweep hands the run back once the heartbeat lapses; another worker takes it.
    await r.workInChild(queue, KEY_HOLDER, { maxOldSpaceMb: 64 });
    await until('the second attempt to be holding the key', async () => (await held(runId!)).length === 2, 60_000);
    expect((await r.status(runId!))?.attempt).toBe(2);
    const [, second] = await held(runId!);
    expect(second!.started_at.getTime()).toBeGreaterThan(first!.last_beat.getTime());
    await r.cancel(runId!);
    await r.stop();
  }, 90_000);

  it('kills the run when its claim is lost to a cancel from the producer', async () => {
    const queue = 'e5-claim';
    const spec: QueueSpec = { name: queue, policy: 'singleton', heartbeatSeconds: 10, attempts: 1 };
    const r = newRunner();
    await r.start([spec]);
    await r.workInChild(queue, KEY_HOLDER, { maxOldSpaceMb: 64 });
    const p = newProducer([spec]);
    await p.start();
    const { runId } = await p.enqueue(queue, payload, { serializeBy: 'mapping-e5b' });
    const [h] = await until('the run to be holding its key', async () => {
      const rows = await held(runId!);
      return rows.length ? rows : null;
    }, 20_000);
    expect(alive(h!.pid)).toBe(true);
    const cancelledAt = Date.now();
    expect(await p.cancel(runId!)).toBe(true);
    // pg-boss sees the claim gone at its next heartbeat (half of 10 s); the process dies then.
    await until('the run process to be gone', async () => !alive(h!.pid), 15_000);
    expect(Date.now() - cancelledAt).toBeLessThan(10_000);
    // WHAT IT HAD SENT MAY STILL LAND. The run notes that it is running every
    // 100 ms, and the server finishes a statement whose client has died. Read
    // at the moment the process was gone, the note could be the one before the
    // last: on 2026-12-26 it moved by one interval between the two reads below,
    // and this case failed on a run that had stopped as it should. So what was
    // sent is given time to land first, and then five intervals bring nothing.
    await sleep(500);
    const [after] = await held(runId!);
    await sleep(500);
    expect((await held(runId!))[0]!.last_beat).toEqual(after!.last_beat);
    expect((await p.status(runId!))?.state).toBe('cancelled');
    await p.stop();
    await r.stop();
  }, 60_000);
});

describe("E6: a forked run's error name decides whether it is tried again", () => {
  it('fails RunNotRetried, AbortTaskRunError and ZodError at once, and retries everything else', async () => {
    const queue = 'e6-names';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'standard', heartbeatSeconds: 10, attempts: 2, retryDelaySeconds: 1 }]);
    await r.workInChild(queue, FORKED, { maxOldSpaceMb: 64, call: 'throws', concurrency: 4 });
    const names: Array<[string, number]> = [
      ['RunNotRetried', 1],
      ['AbortTaskRunError', 1],
      ['ZodError', 1],
      ['Error', 2],
      ['TypeError', 2],
    ];
    const runs = await Promise.all(
      names.map(async ([name]) => ({ name, run: await r.enqueue(queue, { name, message: `the run threw ${name}` }) })),
    );
    for (const { name, run } of runs) {
      const done = await settled(r, queue, run.runId!, 60_000);
      const expected = names.find(([n]) => n === name)![1];
      expect({ name, state: done.state, attempt: done.attempt, output: done.output }).toEqual({
        name,
        state: 'failed',
        attempt: expected,
        output: { name, message: `the run threw ${name}` },
      });
    }
    await r.stop();
  }, 90_000);
});

describe('E8: recentFailures reads only as many rows as it hands back', () => {
  it('gives the newest failures first, at most the limit, on an index read stopped at the limit', async () => {
    const queue = 'e8-failures';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'standard', attempts: 1, heartbeatSeconds: 10 }]);
    await r.work<{ n: number }, number>(queue, async (p) => {
      if (p.n % 2 === 0) throw new Error(`failure ${p.n}`);
      return p.n;
    });
    for (let n = 0; n < 8; n++) {
      const { runId } = await r.enqueue(queue, { n }, { tags: [`n:${n}`] });
      await settled(r, queue, runId!);
    }
    const three = await r.recentFailures(queue, 3);
    expect(three.map((f) => f.error)).toEqual([
      { name: 'Error', message: 'failure 6' },
      { name: 'Error', message: 'failure 4' },
      { name: 'Error', message: 'failure 2' },
    ]);
    expect(three[0]).toMatchObject({ queue, attempt: 1, tags: ['n:6'] });
    expect((await r.recentFailures(queue)).length).toBe(4);

    // The table pg-boss keeps this queue's rows in (`job_common` unless the queue is partitioned).
    const table = (await jobsPool.query<{ t: string }>(`SELECT table_name AS t FROM ${SCHEMA}.queue WHERE name = $1`, [queue]))
      .rows[0]!.t;
    const client = await jobsPool.connect();
    try {
      await client.query('BEGIN');
      // On a handful of rows the planner may scan; with that off, it must be able to read the index in order.
      await client.query('SET LOCAL enable_seqscan = off');
      await client.query('SET LOCAL enable_sort = off');
      const plan = (
        await client.query<{ 'QUERY PLAN': string }>(`EXPLAIN ${recentFailuresSql(SCHEMA, table)}`, [queue, 3])
      ).rows.map((row) => row['QUERY PLAN']).join('\n');
      await client.query('ROLLBACK');
      expect(plan).toMatch(/^Limit/);
      expect(plan).toMatch(new RegExp(`Index Scan Backward using ${table}_i16 on ${table}`));
      expect(plan).not.toMatch(/Sort/);
    } finally {
      client.release();
    }
    await r.stop();
  }, 60_000);
});

describe('lastCompleted: what the newest run that completed returned (2026-12-23)', () => {
  it('hands back its answer, past a run that failed since, and null where none completed, on an index read', async () => {
    const queue = 'last-completed';
    const r = newRunner();
    await r.start([
      { name: queue, policy: 'standard', attempts: 1, heartbeatSeconds: 10 },
      { name: 'last-completed-never', policy: 'standard' },
    ]);
    await r.work<{ n: number }, { waiting: number[] }>(queue, async (p) => {
      if (p.n === 3) throw new Error('the third fails');
      return { waiting: [p.n] };
    });
    // Read by the producer, as the API reads it.
    const p = newProducer([{ name: queue, policy: 'standard' }, { name: 'last-completed-never', policy: 'standard' }]);
    await p.start();
    expect(await p.lastCompleted(queue)).toBeNull();
    for (let n = 1; n <= 3; n++) {
      const { runId } = await r.enqueue(queue, { n });
      await settled(r, queue, runId!);
    }
    const last = await p.lastCompleted(queue);
    expect(last?.returned).toEqual({ waiting: [2] });
    expect(Math.abs(Date.now() - last!.completedAt.getTime())).toBeLessThan(60_000);
    expect(await p.lastCompleted('last-completed-never')).toBeNull();

    const table = (await jobsPool.query<{ t: string }>(`SELECT table_name AS t FROM ${SCHEMA}.queue WHERE name = $1`, [queue]))
      .rows[0]!.t;
    const client = await jobsPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL enable_seqscan = off');
      await client.query('SET LOCAL enable_sort = off');
      const plan = (
        await client.query<{ 'QUERY PLAN': string }>(`EXPLAIN ${lastCompletedSql(SCHEMA, table)}`, [queue])
      ).rows.map((row) => row['QUERY PLAN']).join('\n');
      await client.query('ROLLBACK');
      expect(plan).toMatch(/^Limit/);
      expect(plan).toMatch(new RegExp(`Index Scan Backward using ${table}_i16 on ${table}`));
    } finally {
      client.release();
    }
    await p.stop();
    await r.stop();
  }, 60_000);
});

describe('the review of #2040: what a client asks of pg-boss, and what it never starts', () => {
  it('finds a live run on a queue the asking client never declared, rather than reading it as gone (review 3)', async () => {
    const worker = newRunner();
    await worker.start([{ name: 'r3-elsewhere', policy: 'standard' }, { name: 'r3-mine', policy: 'standard' }]);
    const { runId } = await worker.enqueue('r3-elsewhere', {});
    const p = newProducer([{ name: 'r3-mine', policy: 'standard' }]);
    await p.start();
    expect(await p.status(runId!)).toMatchObject({ runId, queue: 'r3-elsewhere', state: 'queued' });
    expect(await p.cancel(runId!)).toBe(true);
    await p.stop();
    await worker.stop();
  }, 30_000);

  it('registers the producer with pg-boss as neither supervising, scheduling nor migrating (review 4)', async () => {
    const p = newProducer([{ name: 'r4-any', policy: 'standard' }]);
    await p.start();
    const { rows } = await jobsPool.query<{ supervise: boolean; schedule: boolean; migrate: boolean }>(
      `SELECT supervise, schedule, migrate FROM ${SCHEMA}.instance WHERE application_name = 'ownpace-jobs-producer' AND pid = $1`,
      [process.pid],
    );
    // Every producer this file started is listed (pg-boss keeps a stopped instance's row a while); none does any of the three.
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((row) => row.supervise || row.schedule || row.migrate)).toEqual([]);
    await p.stop();
  }, 30_000);

  it("keeps a run's own answer given just before its limit, rather than calling it a timeout (review 6)", async () => {
    const queue = 'r6-answer';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'standard', maxDurationSeconds: 4, heartbeatSeconds: 10, attempts: 2 }]);
    await r.work(queue, async (_p, ctx) => {
      await new Promise<void>((resolve) => ctx.signal.addEventListener('abort', () => resolve(), { once: true }));
      throw new RunNotRetried('The cutover was refused: the mapping is not caught up.');
    });
    const { runId } = await r.enqueue(queue, {});
    const done = await settled(r, queue, runId!, 30_000);
    expect({ attempt: done.attempt, output: done.output }).toEqual({
      attempt: 1,
      output: { name: 'RunNotRetried', message: 'The cutover was refused: the mapping is not caught up.' },
    });
    await r.stop();
  }, 60_000);

  it('fails at its limit, not retried, a run in this process that stops with its own error (second review 4)', async () => {
    const queue = 'r6-own-stop';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'standard', maxDurationSeconds: 4, heartbeatSeconds: 10, attempts: 2, retryDelaySeconds: 1 }]);
    await r.work<{ how: string }, never>(queue, async (p, ctx) => {
      await new Promise<void>((resolve) => ctx.signal.addEventListener('abort', () => resolve(), { once: true }));
      if (p.how === 'own') throw new Error('The pass was stopped.');
      const aborted = new Error('The operation was aborted');
      aborted.name = 'AbortError';
      throw aborted;
    }, { concurrency: 2 });
    const sentence = `The run reached its time limit of 4 s on "${queue}" and was stopped.`;
    for (const how of ['own', 'abort']) {
      const { runId } = await r.enqueue(queue, { how });
      const done = await settled(r, queue, runId!, 30_000);
      expect({ how, attempt: done.attempt, output: done.output }).toEqual({
        how,
        attempt: 1,
        output: { name: 'RunTimedOut', message: sentence },
      });
    }
    await r.stop();
  }, 60_000);

  it('refuses a newer schema before pg-boss writes a row of it, and a refused client leaves no connection (review 8)', async () => {
    const queue = 'r8-probe';
    const first = newRunner();
    await first.start([{ name: queue, policy: 'standard' }]);
    await first.stop();
    const proved = Number((await jobsPool.query(`SELECT version FROM ${SCHEMA}.version`)).rows[0].version);
    // Every write pg-boss makes as it starts (registering itself, its first cron pass) is logged here.
    await admin.query(`CREATE TABLE ${SCHEMA}.r8_seen (tbl text NOT NULL, op text NOT NULL)`);
    await admin.query(
      `CREATE FUNCTION ${SCHEMA}.r8_note() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN INSERT INTO ${SCHEMA}.r8_seen VALUES (TG_TABLE_NAME, TG_OP); RETURN NULL; END $$`,
    );
    for (const t of ['instance', 'version']) {
      await admin.query(`CREATE TRIGGER r8_${t} AFTER INSERT OR UPDATE OR DELETE ON ${SCHEMA}.${t} FOR EACH ROW EXECUTE FUNCTION ${SCHEMA}.r8_note()`);
    }
    await jobsPool.query(`UPDATE ${SCHEMA}.version SET version = $1`, [proved + 1]);
    await admin.query(`DELETE FROM ${SCHEMA}.r8_seen`);
    const jobsConnections = async (): Promise<number> =>
      (
        await admin.query(
          `SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename = $1 AND application_name LIKE 'ownpace-jobs%'`,
          [ROLE],
        )
      ).rows[0].n;
    const openBefore = await jobsConnections();
    try {
      const later = newRunner();
      await expect(later.start([{ name: queue, policy: 'standard' }])).rejects.toThrow(
        `is at pg-boss schema version ${proved + 1}, and this runner was proved on version ${proved} only`,
      );
      await later.stop();
      expect((await admin.query(`SELECT tbl, op FROM ${SCHEMA}.r8_seen`)).rows).toEqual([]);

      const producer = newProducer([{ name: queue, policy: 'standard' }]);
      await expect(producer.start()).rejects.toThrow('schema version');
      await producer.stop();
      expect(await jobsConnections()).toBe(openBefore);
    } finally {
      await jobsPool.query(`UPDATE ${SCHEMA}.version SET version = $1`, [proved]);
      for (const t of ['instance', 'version']) await admin.query(`DROP TRIGGER r8_${t} ON ${SCHEMA}.${t}`);
      await admin.query(`DROP FUNCTION ${SCHEMA}.r8_note()`);
      await admin.query(`DROP TABLE ${SCHEMA}.r8_seen`);
    }
  }, 60_000);
});

describe("the worker's limit on runs at once: a claim that lands as the stop comes (0167, the T9 row's alpha.17 part)", () => {
  type Claim = { id: string; retryCount: number };
  type Fetch = (name: string, options?: object) => Promise<Claim[]>;

  /** The pg-boss a client holds: what its queue loops fetch from, and what a test may fetch and fail on. */
  const bossOf = (client: PgBossJobRunner | PgBossProducer): PgBoss => (client as unknown as { boss: PgBoss }).boss;

  /**
   * Has `r` stop from inside its next fetch that claims a run, so the claim
   * reaches the queue's loop after the stop, as one does when a stop comes
   * while a fetch is under way. Resolves with the claim and the stop.
   */
  function stopOnItsNextClaim(r: PgBossJobRunner): Promise<{ claim: Claim; stopped: Promise<void> }> {
    const boss = bossOf(r) as unknown as { fetch: Fetch };
    const fetch: Fetch = boss.fetch.bind(boss);
    return new Promise((resolve) => {
      boss.fetch = async (name, options) => {
        const jobs = await fetch(name, options);
        const [job] = jobs;
        if (job !== undefined) {
          boss.fetch = fetch;
          resolve({ claim: { id: job.id, retryCount: job.retryCount }, stopped: r.stop() });
        }
        return jobs;
      };
    });
  }

  async function rowOf(queue: string, runId: string): Promise<unknown> {
    const { rows } = await jobsPool.query(
      `SELECT state, retry_count, started_on, heartbeat_on FROM ${SCHEMA}.job WHERE name = $1 AND id = $2::uuid`,
      [queue, runId],
    );
    return rows[0];
  }

  it('is put back in its queue at the attempt it had, never started, and the next worker completes it at its first attempt', async () => {
    const queue = 'l1-given-back';
    const spec: QueueSpec = { name: queue, policy: 'singleton', heartbeatSeconds: 10 };
    const r = newRunner();
    await r.start([spec]);
    const attempts: Array<[string, number]> = [];
    const handler = async (_p: unknown, ctx: { runId: string; attempt: number }): Promise<string> => {
      attempts.push([ctx.runId, ctx.attempt]);
      return 'ran';
    };
    const stopping = stopOnItsNextClaim(r);
    await r.work(queue, handler);
    const { runId } = await r.enqueue(queue, { mappingId: 'l1' }, { serializeBy: 'l1' });
    const { claim, stopped } = await stopping;
    await stopped;

    expect(claim).toEqual({ id: runId, retryCount: 0 });
    expect(attempts).toEqual([]);
    // `created` again, at the claim's retry_count, and unstarted: its next claim is the same attempt.
    expect(await rowOf(queue, runId!)).toEqual({ state: 'created', retry_count: claim.retryCount, started_on: null, heartbeat_on: null });

    const next = newRunner();
    await next.start([spec]);
    await next.work(queue, handler);
    expect(await settled(next, queue, runId!)).toMatchObject({ state: 'completed', attempt: 1, output: { value: 'ran' } });
    expect(attempts).toEqual([[runId, 1]]);
    await next.stop();
  }, 60_000);

  it('runs under its claim where its stately queue refuses it back, as pg-boss runs a claim it cannot give back', async () => {
    const queue = 'l2-stately-kept';
    // Retried at once, so the first attempt's failure leaves a run waiting to be claimed again now.
    const spec: QueueSpec = { name: queue, policy: 'stately', heartbeatSeconds: 10, retryDelaySeconds: 0, retryDelayMaxSeconds: 0 };
    const r = newRunner();
    await r.start([spec]);
    const p = newProducer([spec]);
    await p.start();
    // A: its first attempt claimed and failed, so it waits as `retry`; B: sent after, waiting as
    // `created`. A stately queue holds one of each.
    const a = await r.enqueue(queue, { n: 'a' });
    const [first] = (await bossOf(p).fetch(queue)) as unknown as Claim[];
    expect(first?.id).toBe(a.runId);
    await bossOf(p).fail(queue, [{ id: first!.id, retryCount: first!.retryCount }], { name: 'Error', message: 'its first attempt failed' });
    const b = await r.enqueue(queue, { n: 'b' });
    expect(b.runId).not.toBeNull();
    expect(await rowOf(queue, a.runId!)).toMatchObject({ state: 'retry', retry_count: 0 });

    const attempts: Array<[string, number]> = [];
    const handler = async (_p: unknown, ctx: { runId: string; attempt: number }): Promise<string> => {
      attempts.push([ctx.runId, ctx.attempt]);
      return 'ran';
    };
    const stopping = stopOnItsNextClaim(r);
    await r.work(queue, handler);
    const { claim, stopped } = await stopping;
    await stopped;

    // The loop claimed A, its second attempt, as the stop came. Put back as `created`, A would take
    // B's place (job_i3: one `created` per key on a stately queue), so pg-boss refuses it: 23505.
    // The claim stayed this worker's, and ran, inside the stop, at its own attempt.
    expect(claim).toEqual({ id: a.runId, retryCount: 1 });
    expect(attempts).toEqual([[a.runId, 2]]);
    // Read through the producer: the runner is stopped.
    expect(await p.status(a.runId!)).toMatchObject({ state: 'completed', attempt: 2, output: { value: 'ran' } });
    expect(await p.status(b.runId!)).toMatchObject({ state: 'queued', attempt: 1 });

    // B was left as it waited, for the next worker.
    const next = newRunner();
    await next.start([spec]);
    await next.work(queue, handler);
    expect(await settled(next, queue, b.runId!)).toMatchObject({ state: 'completed', attempt: 1 });
    expect(attempts).toEqual([
      [a.runId, 2],
      [b.runId, 1],
    ]);
    await next.stop();
    await p.stop();
  }, 60_000);
});

/**
 * A CONNECTION OF THE RUNNER'S OWN POOL THAT THE SERVER ENDS (the owner, 2026-12-03, "a").
 *
 * Beside pg-boss's pool, a runner keeps a small pool of its own (`ownpace-jobs-enqueue`): it
 * reads which queue a run is on, and holds an enqueue with a key in one transaction. pg-boss's
 * pool had an 'error' listener and this one had none, so a connection the server ended (a
 * restart, an operator's `pg_terminate_backend`, an idle timeout) was thrown past everything and
 * could end the process: an idle one through the pool's 'error' event, one in use through the
 * client's own. On 2026-12-02 it ended a test run that way (`docs/testing.md`, *Tests that failed
 * on timing*). Each case ends the connection on purpose, and holds that nothing is thrown past
 * the runner and that it goes on working.
 */
describe("a connection of the runner's own pool that the server ends", () => {
  /** What reached the process unhandled while `body` ran; the process's own listeners still see it. */
  async function unhandledDuring(body: () => Promise<void>): Promise<unknown[]> {
    const seen: unknown[] = [];
    const onError = (err: unknown): void => {
      seen.push(err);
    };
    process.on('uncaughtException', onError);
    process.on('unhandledRejection', onError);
    try {
      await body();
      // A pool's 'error' event comes on a later turn than the termination's answer.
      await sleep(500);
    } finally {
      process.off('uncaughtException', onError);
      process.off('unhandledRejection', onError);
    }
    return seen;
  }

  /** End every connection of a runner's own pool, as an operator or a restart would. */
  async function endTheOwnPool(): Promise<number> {
    const { rows } = await admin.query<{ ended: boolean }>(
      `SELECT pg_terminate_backend(pid) AS ended FROM pg_stat_activity
       WHERE usename = $1 AND application_name = 'ownpace-jobs-enqueue'`,
      [ROLE],
    );
    return rows.filter((row) => row.ended).length;
  }

  it('an idle one: nothing is thrown, and the runner reads on a new one', async () => {
    const queue = 'pool-idle';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'standard' }]);
    const { runId } = await r.enqueue(queue, {});
    // `status` by the run's id alone reads through the runner's own pool, which keeps it idle after.
    expect(await r.status(runId!)).toMatchObject({ runId, queue });
    const seen = await unhandledDuring(async () => {
      expect(await endTheOwnPool()).toBeGreaterThan(0);
    });
    expect(seen).toEqual([]);
    expect(await r.status(runId!)).toMatchObject({ runId, queue });
    await r.stop();
  }, 30_000);

  it('one in use: the enqueue it held refuses with the server\'s own error, nothing else is thrown, and the next enqueue is taken', async () => {
    const queue = 'pool-in-use';
    const key = 'held-by-the-test';
    const r = newRunner();
    await r.start([{ name: queue, policy: 'standard' }]);
    // The enqueue waits on the key's lock inside its transaction while the test holds it.
    const holder = await admin.connect();
    try {
      await holder.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [`ownpace-jobs:${queue}:${key}`]);
      let refused: unknown;
      const seen = await unhandledDuring(async () => {
        const held = r.enqueue(queue, {}, { idempotency: { key, ttlSeconds: 60 } }).catch((err: unknown) => {
          refused = err;
        });
        await until(
          'the enqueue to wait on its key',
          async () =>
            (
              await admin.query(
                `SELECT 1 FROM pg_stat_activity WHERE usename = $1 AND application_name = 'ownpace-jobs-enqueue' AND wait_event_type = 'Lock'`,
                [ROLE],
              )
            ).rowCount,
          10_000,
        );
        expect(await endTheOwnPool()).toBeGreaterThan(0);
        await held;
      });
      expect(seen).toEqual([]);
      // The error the enqueue answers is the one that ended it, not the rollback that could not be sent after.
      expect(refused).toMatchObject({ code: '57P01' });
    } finally {
      await holder.query('SELECT pg_advisory_unlock_all()');
      holder.release();
    }
    const next = await r.enqueue(queue, {}, { idempotency: { key, ttlSeconds: 60 } });
    expect(next.joined).toBe(false);
    expect(next.runId).toBeTruthy();
    await r.stop();
  }, 30_000);
});
