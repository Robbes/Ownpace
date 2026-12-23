// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASS THAT WAS KILLED HELD ITS MIGRATION FOR TWO HOURS (2026-12-23).
 *
 * A pass closes its own run row on every way out but one. Killed outright, by
 * a deploy that outlasts the worker's grace, a worker or a pass out of memory,
 * or the runner's time limit, it writes nothing more, and its row said
 * `running`. The tick believed such a row for two hours: it started no pass for
 * the migration, and counted the row as one of the passes the stack runs at
 * once.
 *
 * The queue knows sooner, and it is what lets the next pass start. So a row is
 * closed, as `failed` and marked cut off:
 *
 *  1. by the next attempt of the same job, when it opens its own row: the
 *     queue hands a job to one attempt at a time;
 *  2. by the tick, once the runner says the row's job is over;
 *  3. by the tick, once the row is older than any pass may be, where the
 *     runner cannot say.
 *
 * And never while the pass may still run: a row whose job is live, or could
 * not be asked after, is left as it was. `worker.unit.test.ts` holds when the
 * runner says a job is over.
 *
 * A READ-BACK HELD THE MIGRATION TOO, killed or not: the tick asked whether any
 * run was open, and when any had last started, and a read-back is a run. One
 * goes on for hours since 2026-12-23, in parts, and shares the provider's rate
 * with the passes beside it (0117 D9), so the tick asks after passes alone.
 *
 * AND ITS ROW KEEPS WHAT GOT THROUGH. The seconds of a data type were written
 * when the pass closed its row, which a killed one never does. So a pass whose
 * mail had copied for half an hour counted as one in which nothing got through,
 * and the back-off made the next one wait, hours from the sixth, a day from the
 * twelfth, in a first copy too. Each data type is noted as it ends.
 *
 * Driven: the task's own run and the tick's own statements over a real ledger
 * (PGlite, both chains), the tick's as the system role with the grants it has.
 *
 * Every case that closes a row failed before the change: nothing closed one.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { BILLABLE_RUN_KINDS, runManagedMigrations } from '@openmig/managed';
import {
  PASS_RUNNING_STATES,
  UNREAD_NOTE_PREFIX,
  log,
  setAppEventSink,
  type OrchestratorVerdict,
} from '@openmig/shared';
import { FAILURE_WINDOW_MINUTES, SELF_HEALING_CATEGORIES } from '@openmig/orchestration/failing-backoff';
import type { JobRunnerPort, RunContext } from './run-context.ts';

/** What the stand-ins below see, shared with the hoisted mocks. */
const stand = vi.hoisted(() => {
  const s = {
    /** The PGlite driver, handed to the task as its tenant pool. */
    driver: undefined as unknown,
    /** Asked by a data type's scripted pass as it starts. */
    whileCopying: undefined as undefined | ((domain: string) => Promise<void>),
  };
  const pass = (domain: string) => async (): Promise<Record<string, number>> => {
    await s.whileCopying?.(domain);
    return { collectionsListed: 1, scanned: 0, created: 0, updated: 0, adopted: 0, skipped: 0 };
  };
  return { s, pass };
});

// The task opens its pool at import (`openTaskPools`); here it is the ledger below.
vi.mock('./task-pools.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./task-pools.ts')>()),
  openTaskPools: () => ({ tenant: stand.s.driver, end: () => Promise.resolve() }),
}));

// The five passes, scripted. Everything else of core is its own.
vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  runContactSync: stand.pass('contact'),
  runCalendarSync: stand.pass('calendar'),
  runTaskSync: stand.pass('task'),
  runShadowPass: stand.pass('email'),
  runFileSync: stand.pass('file'),
}));

// Their builders, which would open a source and a target from stored access.
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDepsFromMapping: () => Promise.resolve({ close: () => Promise.resolve() }),
  buildDomainDepsFromMapping: () => Promise.resolve({ close: () => Promise.resolve() }),
}));

vi.mock('./the-first-copy-email.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./the-first-copy-email.ts')>()),
  announceFirstCopy: () => Promise.resolve('not_yet'),
}));

// UUID family 0143d1ed-…, unused elsewhere in the repo.
const P = '0143d1ed-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const CONNECTION = `${P}02`;
const SOURCE_MAILBOX = `${P}03`;
const TARGET_MAILBOX = `${P}04`;
const MAPPING = `${P}05`;
/** Jobs of the runner's, as a run row names them. */
const JOB = `${P}a1`;
const ANOTHER_JOB = `${P}a2`;
const A_THIRD_JOB = `${P}a3`;

const HERE = dirname(fileURLToPath(import.meta.url));

type Tick = typeof import('./managed-sync-tick.ts');
type CutOff = typeof import('./cut-off-runs.ts');

let owner: LedgerDriver;
let system: LedgerDriver;
let tick: Tick;
let cutOff: CutOff;
let runPass: (payload: unknown, context: RunContext) => Promise<unknown>;

const saved = { system: process.env.SYSTEM_DATABASE_URL };

/** One statement in a transaction of its own, as the driver's role. */
async function query<R = Record<string, unknown>>(text: string, params: unknown[] = [], as: LedgerDriver = owner): Promise<R[]> {
  const conn = await as.acquire();
  try {
    await conn.query('BEGIN');
    if (as.role) await conn.query(`SET LOCAL ROLE ${as.role}`);
    const { rows } = await conn.query<R>(text, params);
    await conn.query('COMMIT');
    return rows;
  } catch (error) {
    await conn.query('ROLLBACK');
    throw error;
  } finally {
    conn.release();
  }
}
/**
 * The tick's pool, as the system role: node-postgres's `query`, in the two
 * shapes it is called in here, a text and drizzle's config, which asks for its
 * rows as arrays.
 */
const asTheTick = {
  query: async (asked: string | { text: string; rowMode?: string }, params: unknown[] = []) => {
    const rows = await query(typeof asked === 'string' ? asked : asked.text, params, system);
    return { rows: typeof asked !== 'string' && asked.rowMode === 'array' ? rows.map((r) => Object.values(r)) : rows };
  },
} as unknown as Pick<Pool, 'query'>;

interface RunRow {
  readonly id: string;
  readonly status: string;
  readonly orchestrator_ref: string | null;
  readonly finished_at: Date | null;
  readonly stats: Record<string, unknown>;
}

/** A run row still `running`, begun so many minutes ago, under a job of the runner's or none. */
async function openRow(minutesAgo: number, job: string | null, kind = 'incremental'): Promise<string> {
  const [row] = await query<{ id: string }>(
    `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, orchestrator_ref, started_at, created_at, stats)
     VALUES ($1, $2, $3, 'schedule', 'running', $4, now() - ($5::int * interval '1 minute'),
             now() - ($5::int * interval '1 minute'), '{"kept":1}'::jsonb)
     RETURNING id`,
    [TENANT, MAPPING, kind, job, minutesAgo],
  );
  return row!.id;
}

const rowOf = async (id: string): Promise<RunRow> =>
  (await query<RunRow>(`SELECT id, status, orchestrator_ref, finished_at, stats FROM run WHERE id = $1`, [id]))[0]!;
const openRows = async (): Promise<string[]> =>
  (await query<{ id: string }>(`SELECT id FROM run WHERE tenant_id = $1 AND status = 'running'`, [TENANT])).map((r) => r.id);

/** What a row says once it was closed for a pass that could not close it. */
async function expectCutOff(id: string): Promise<void> {
  const row = await rowOf(id);
  expect(row.status).toBe('failed');
  // When somebody noticed, and what the row held before; never an end nobody saw,
  // which the usage figures would count as work (`deriveComputeForPeriod`).
  expect(row.stats).toMatchObject({ kept: 1, cutOff: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) });
  expect(row.finished_at).toBeNull();
}

/** The runner, asked after a run by its id. */
function runnerSaying(verdicts: Record<string, OrchestratorVerdict | Error>): JobRunnerPort & { readonly asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    name: 'pg-boss',
    enqueue: () => Promise.reject(new Error('nothing here enqueues')),
    enqueueAndWait: () => Promise.reject(new Error('nothing here waits')),
    verdict: (ref) => {
      asked.push(ref);
      const said = verdicts[ref] ?? 'unknown';
      return said instanceof Error ? Promise.reject(said) : Promise.resolve(said);
    },
    cancel: () => Promise.reject(new Error('nothing here cancels')),
  };
}

const aPass = (runId: string | undefined, attempt = 1) =>
  runPass(
    { tenantId: TENANT, mappingId: MAPPING },
    { ...(runId !== undefined ? { runId } : {}), attempt, runner: runnerSaying({}) },
  );

beforeAll(async () => {
  owner = pgliteDriver({});
  await runMigrations({ driver: owner, logger: () => {} });
  await runManagedMigrations({ driver: owner, logger: () => {} });
  owner = { ...owner, role: undefined };
  system = { ...owner, role: 'ownpace_system' };

  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'a pass that was killed', 'active')`, [TENANT]);
  await query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
     VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`,
    [CONNECTION, TENANT],
  );
  for (const [id, ext] of [
    [SOURCE_MAILBOX, 'src'],
    [TARGET_MAILBOX, 'dst'],
  ] as const) {
    await query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address)
       VALUES ($1, $2, $3, $4, '<mailbox>')`,
      [id, TENANT, CONNECTION, ext],
    );
  }
  await query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, mode)
     VALUES ($1, $2, $3, $4, 'active', 'mirror')`,
    [MAPPING, TENANT, SOURCE_MAILBOX, TARGET_MAILBOX],
  );
  await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'contact', true)`, [
    TENANT,
    MAPPING,
  ]);

  // Imported only now: the task takes its pool when it is imported, and the
  // tick opens one, which is never used here.
  stand.s.driver = { ...owner, role: 'app_user' };
  process.env.SYSTEM_DATABASE_URL ??= 'postgres://unused:unused@127.0.0.1:5432/none';
  ({ runDeltaSyncRun: runPass } = await import('./run-delta-sync.ts'));
  tick = await import('./managed-sync-tick.ts');
  cutOff = await import('./cut-off-runs.ts');
}, 120_000);

afterAll(async () => {
  if (saved.system === undefined) delete process.env.SYSTEM_DATABASE_URL;
  else process.env.SYSTEM_DATABASE_URL = saved.system;
  await owner?.end();
});

beforeEach(async () => {
  setAppEventSink({ record: async () => {} });
  // No data ceiling to read: the alpha's stage, as the tests of the first copy set it.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
  stand.s.whileCopying = undefined;
  await query(`DELETE FROM run WHERE tenant_id = $1`, [TENANT]);
});

afterEach(() => {
  setAppEventSink(undefined);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('a pass the queue starts again after its worker died', () => {
  it('closes the row the killed attempt left, before it copies anything', async () => {
    const killed = await openRow(10, JOB);
    let whileCopying: string[] = [];
    stand.s.whileCopying = async () => {
      whileCopying = await openRows();
    };

    await aPass(JOB, 2);

    await expectCutOff(killed);
    // One open row while it copied, its own: one pass counted, not two.
    expect(whileCopying).toHaveLength(1);
    expect(whileCopying).not.toContain(killed);
    expect(await openRows()).toEqual([]);
  });

  it('leaves the row of another job as it was: that pass may be running', async () => {
    const other = await openRow(10, ANOTHER_JOB);
    await aPass(JOB, 2);
    expect(await rowOf(other)).toMatchObject({ status: 'running', stats: { kept: 1 } });
  });

  it('closes nothing when the runner gave it no id of its own', async () => {
    const unnamed = await openRow(10, null);
    await aPass(undefined);
    expect((await rowOf(unnamed)).status).toBe('running');
  });
});

const closeThem = (runner: JobRunnerPort) => cutOff.closeRunsCutOff(asTheTick, runner, tick.STALE_RUN_AFTER_MS);

describe('a pass that is killed while a data type copies', () => {
  /** The row it leaves, closed by the tick, and how many passes in a row the back-off counts. */
  async function killedIn(killedDuring: string): Promise<{ gotThrough: string[]; counted: number }> {
    const inside = new Promise<void>((reached) => {
      stand.s.whileCopying = (domain) => {
        if (domain !== killedDuring) return Promise.resolve();
        reached();
        // Nothing of the pass runs after this, as when its worker is gone.
        return new Promise<void>(() => {});
      };
    });
    void aPass(JOB);
    await inside;
    const [left] = await openRows();
    expect(await closeThem(runnerSaying({ [JOB]: 'finished' }))).toBe(1);
    const row = await rowOf(left!);
    expect(row).toMatchObject({ status: 'failed', finished_at: null, stats: { cutOff: expect.any(String) } });
    const [mapping] = await query<{ consecutive_failures: string }>(tick.ACTIVE_MAPPINGS_SQL, [
      tick.STALE_RUN_AFTER_MS,
      [...SELF_HEALING_CATEGORIES],
      FAILURE_WINDOW_MINUTES,
      [...BILLABLE_RUN_KINDS],
      [...PASS_RUNNING_STATES],
      UNREAD_NOTE_PREFIX,
    ], system);
    return {
      gotThrough: Object.keys((row.stats.domainSeconds ?? {}) as Record<string, number>),
      counted: Number(mapping!.consecutive_failures),
    };
  }

  it('says which data types got through before, and is not counted as one in which nothing did', async () => {
    await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'file', true)`, [
      TENANT,
      MAPPING,
    ]);
    try {
      expect(await killedIn('file')).toEqual({ gotThrough: ['contact'], counted: 0 });
    } finally {
      await query(`DELETE FROM scope_selection WHERE mapping_id = $1 AND domain = 'file'`, [MAPPING]);
    }
  });

  it('is counted when none did', async () => {
    expect(await killedIn('contact')).toEqual({ gotThrough: [], counted: 1 });
  });
});

describe('the tick asks the runner after every open row', () => {
  it('closes the row of a job that is over, and leaves the row of one that is live', async () => {
    const over = await openRow(3, JOB);
    const live = await openRow(3, ANOTHER_JOB);

    expect(await closeThem(runnerSaying({ [JOB]: 'finished', [ANOTHER_JOB]: 'live' }))).toBe(1);

    await expectCutOff(over);
    expect((await rowOf(live)).status).toBe('running');
  });

  it('so the migration gets its next pass at once, and the slot is free', async () => {
    await openRow(3, JOB);
    const seen = async () => {
      const [mapping] = await query<{ running: boolean }>(tick.ACTIVE_MAPPINGS_SQL, [
        tick.STALE_RUN_AFTER_MS,
        [...SELF_HEALING_CATEGORIES],
        FAILURE_WINDOW_MINUTES,
        [...BILLABLE_RUN_KINDS],
        [...PASS_RUNNING_STATES],
        UNREAD_NOTE_PREFIX,
      ], system);
      const inFlight = await query(tick.PASSES_IN_FLIGHT_SQL, [tick.STALE_RUN_AFTER_MS, [...BILLABLE_RUN_KINDS]], system);
      return { running: mapping!.running, inFlight: inFlight.length };
    };
    expect(await seen()).toEqual({ running: true, inFlight: 1 });
    await closeThem(runnerSaying({ [JOB]: 'finished' }));
    expect(await seen()).toEqual({ running: false, inFlight: 0 });
  });

  it('leaves a row whose job could not be asked after, until it is older than any pass may be', async () => {
    const young = await openRow(90, JOB);
    const old = await openRow(121, ANOTHER_JOB);
    const down = new Error('the jobs schema could not be reached');

    expect(await closeThem(runnerSaying({ [JOB]: down, [ANOTHER_JOB]: down }))).toBe(1);

    expect((await rowOf(young)).status).toBe('running');
    await expectCutOff(old);
  });

  it('closes a row that names no job at the same age, and asks nobody about it', async () => {
    const young = await openRow(90, null);
    const old = await openRow(121, null);
    const runner = runnerSaying({});

    expect(await closeThem(runner)).toBe(1);

    expect(runner.asked).toEqual([]);
    expect((await rowOf(young)).status).toBe('running');
    await expectCutOff(old);
  });

  it('never closes the row of a live job for its age: its next attempt will', async () => {
    const old = await openRow(300, JOB);
    expect(await closeThem(runnerSaying({ [JOB]: 'live' }))).toBe(0);
    expect((await rowOf(old)).status).toBe('running');
  });

  it('keeps the word of a pass that closed its own row meanwhile', async () => {
    const id = await openRow(3, JOB);
    const runner = runnerSaying({});
    const closesFirst: JobRunnerPort = {
      ...runner,
      verdict: async () => {
        await query(`UPDATE run SET status = 'succeeded', finished_at = now() WHERE id = $1`, [id]);
        return 'finished';
      },
    };
    expect(await closeThem(closesFirst)).toBe(0);
    expect(await rowOf(id)).toMatchObject({ status: 'succeeded', stats: { kept: 1 } });
  });

  it('asks nothing while no row is open', async () => {
    const runner = runnerSaying({});
    expect(await closeThem(runner)).toBe(0);
    expect(runner.asked).toEqual([]);
  });

  it('counts a job once, however many rows its attempts left', async () => {
    await openRow(30, A_THIRD_JOB);
    await openRow(20, A_THIRD_JOB);
    const runner = runnerSaying({ [A_THIRD_JOB]: 'finished' });
    expect(await closeThem(runner)).toBe(2);
    expect(runner.asked).toEqual([A_THIRD_JOB]);
  });
});

describe('a read-back beside the passes', () => {
  it('neither skips the migration nor counts as its last pass', async () => {
    const seen = async () => {
      const [mapping] = await query<{ running: boolean; stale_since: Date | null; last_started: Date | null }>(
        tick.ACTIVE_MAPPINGS_SQL,
        [
          tick.STALE_RUN_AFTER_MS,
          [...SELF_HEALING_CATEGORIES],
          FAILURE_WINDOW_MINUTES,
          [...BILLABLE_RUN_KINDS],
          [...PASS_RUNNING_STATES],
          UNREAD_NOTE_PREFIX,
        ],
        system,
      );
      return { running: mapping!.running, stale: mapping!.stale_since !== null, last: mapping!.last_started };
    };
    await openRow(10, JOB, 'confirm');
    await openRow(150, null, 'confirm');
    expect(await seen()).toEqual({ running: false, stale: false, last: null });
    // The same rows of a pass are what they always were.
    await query(`UPDATE run SET kind = 'incremental' WHERE tenant_id = $1`, [TENANT]);
    expect(await seen()).toEqual({ running: true, stale: true, last: expect.any(Date) });
  });
});

describe('where the tick asks', () => {
  /** Comments removed: the tick's own prose names what this looks for. */
  const TICK = (() => {
    const whole = readFileSync(join(HERE, 'managed-sync-tick.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n');
    return whole.slice(whole.indexOf('export const managedSyncTickRun'));
  })();
  const at = (needle: string): number => {
    const found = TICK.indexOf(needle);
    expect(found, `the tick no longer contains ${needle}`).toBeGreaterThan(-1);
    return found;
  };

  it('before a hold counts what is still in flight, and before a migration is skipped for a row', () => {
    const asked = at('await closeRunsCutOff(pool, context.runner, STALE_RUN_AFTER_MS)');
    // After the interlock: a tick that holds for the other runner touches nothing.
    expect(at('if (otherRunnerBeats || sharedBeatIsAnothers) {')).toBeLessThan(asked);
    expect(asked).toBeLessThan(at('const hold = await readOpenPause('));
    expect(asked).toBeLessThan(at('pool.query<TickRow>(ACTIVE_MAPPINGS_SQL'));
    expect(asked).toBeLessThan(at('PASSES_IN_FLIGHT_SQL,'));
  });
});
