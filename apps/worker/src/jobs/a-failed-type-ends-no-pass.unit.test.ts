// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAILED DATA TYPE ENDS NO PASS (workplan 0143 T5, 2026-11-19).
 *
 * Found on the test environment on 2026-11-19. The owner's migration into a new
 * destination had its calendars failing on every pass, and its mail never
 * arrived, although mail itself never failed. The managed pass takes its data
 * types in the pass order, contact, calendar, task, email, file (T5, "every data
 * type gets a turn"), and a data type's catch re-threw, which ended the pass:
 * the data types after a failing one never had their turn, pass after pass.
 *
 * Now a failure is recorded where it happens, as it always was (the run event,
 * the status row with its side and reference, the app event), and the pass goes
 * on. Once every data type has had its turn the pass still fails, so Trigger.dev
 * records it and retries it as before (hard rule 9), with every data type that
 * failed named in the pass order. A pass TOLD to stop still stops: only a
 * failure stopped being a stop.
 *
 * Driven, not read. The other tests of this pass read `run-delta-sync.ts` as
 * text, because its body needs a database, a runner and five connectors. Here
 * the task's own run runs, over a real ledger (PGlite, the ledger's migrations), with
 * only what it cannot have stood in: the run is the one the task file exports
 * for its runner (`runDeltaSyncRun`, workplan 0167 T6), called with a
 * context of its own; the task's pool
 * is the PGlite driver; the five passes and their builders are scripted; and the
 * two mails a pass may send, which read managed tables, are counted instead.
 * Everything between them is the pass's own: the order, the shares of time, the
 * read before each data type, the status rows, the run row and its events, the
 * app events, and the error the plane is handed.
 *
 * It failed before the change: after calendar threw, task, email and file were
 * never called and their status rows never written.
 *
 * **And the row says why, and somebody is asked to be told (2026-12-23).** The
 * run row keeps each failed data type's category and side (`stats.failed`),
 * never the words, and the pass then asks once whether the organisation must
 * hear of it (`sayItNeedsYou`): after the row is closed, since the rows are what
 * the answer is read from, on both ways a pass with a failure ends, and never
 * so that a mail changes what the pass fails with.
 *
 * **And what an earlier pass failed on ends with a pass that ended by itself
 * (2026-12-30).** Every pass of a large first copy stops at its own deadline,
 * and none of them took the older failure off the status row, so it stood
 * until the last item was in. A pass that was told to stop takes nothing off:
 * it may have asked neither side anything.
 *
 * **And a data type refused on a sign-in that was replaced while it ran has its
 * turn again (2026-12-30).** The pass that was copying as somebody replaced a
 * password was refused on the old one afterwards, and that was said as a sign-in
 * that ended: of an account reconnected a minute before
 * (`a-sign-in-replaced-meanwhile.ts`). It failed before the change in each case
 * that has a second turn.
 *
 * The folder names are invented.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { RunNotRetried } from './what-a-run-leaves.ts';
import { PassAbortError, withFailureSide } from '@openmig/core';
import { createPgliteDb, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { OurApplicationRefused, setAppEventSink, withFailureCategory, type AppEvent } from '@openmig/shared';
import type { JobRunnerPort, RunContext } from './run-context.ts';

/** What the stand-ins below see and do, shared with the hoisted mocks. */
const stand = vi.hoisted(() => {
  const s = {
    /** The PGlite driver, handed to the task as its tenant pool. */
    driver: undefined as unknown,
    /** Each data type's pass, as it was called: its share of the time, and when. */
    calls: [] as Array<{ domain: string; deadline: number | undefined; at: number }>,
    /** The error a data type's pass throws, made fresh for each call. */
    failing: {} as Record<string, () => unknown>,
    /** What a failing pass does first, besides throwing. */
    onFail: undefined as undefined | (() => Promise<void>),
    /** What happens right after a data type's pass was built, with the sign-ins stored then. */
    onBuilt: undefined as undefined | ((domain: string) => Promise<void>),
    /** The data type before which the pass's read of its migration fails. */
    stepFailsBefore: undefined as string | undefined,
    /** How often the pass asked about the first copy. */
    firstCopyAsked: 0,
    /** Each time the pass asked whether somebody must hear, the run row as it stood. */
    needsYouAsked: [] as Array<{ runId: string; status: unknown; failed: unknown; notTold: unknown }>,
    /** The mail fails. */
    needsYouFails: false,
    /** How often the pass read what is stored of the sign-ins, and the read that fails, counted from 1. */
    signInsRead: 0,
    signInReadFails: undefined as number | undefined,
    /**
     * The data types whose pass lists one collection and scans no item, each
     * with what the pass found (`scannedNothing`), or null where it found
     * neither.
     */
    quiet: {} as Record<string, unknown>,
    /** How each data type's pass ends when it neither fails nor finishes: its deadline, or a stop. */
    endsBy: undefined as undefined | Record<string, unknown>,
  };
  /** A scripted pass for one data type: noted, then failing as told, or finishing two items. */
  const pass =
    (domain: string) =>
    async (deps: { deadline?: number }): Promise<Record<string, unknown>> => {
      s.calls.push({ domain, deadline: deps.deadline, at: Date.now() });
      const failure = s.failing[domain];
      if (failure) {
        await s.onFail?.();
        throw failure();
      }
      if (domain in s.quiet) {
        const found = s.quiet[domain];
        return {
          collectionsListed: 1,
          scanned: 0,
          created: 0,
          updated: 0,
          adopted: 0,
          skipped: 0,
          ...(found ? { scannedNothing: found } : {}),
        };
      }
      return { collectionsListed: 1, scanned: 2, created: 2, updated: 0, adopted: 0, skipped: 0, ...s.endsBy };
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
  buildDepsFromMapping: async () => {
    await stand.s.onBuilt?.('email');
    return { close: () => Promise.resolve() };
  },
  buildDomainDepsFromMapping: async (_pool: unknown, _tenantId: string, _mappingId: string, domain: string) => {
    await stand.s.onBuilt?.(domain);
    return { close: () => Promise.resolve() };
  },
}));

// The first-copy email reads managed tables this ledger does not carry: counted.
vi.mock('./the-first-copy-email.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./the-first-copy-email.ts')>()),
  announceFirstCopy: () => {
    stand.s.firstCopyAsked += 1;
    return Promise.resolve('not_yet');
  },
}));

// So does the mail about a migration that stopped: noted, with its run row as it stood.
vi.mock('./the-needs-you-email.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./the-needs-you-email.ts')>()),
  sayItNeedsYou: async (_pool: unknown, _tenantId: string, _mappingId: string, runId: string) => {
    const conn = await (stand.s.driver as LedgerDriver).acquire();
    try {
      const { rows } = await conn.query<{ status: string; failed: unknown; notTold: unknown }>(
        `SELECT status, stats -> 'failed' AS failed, stats -> 'notTold' AS "notTold" FROM run WHERE id = $1`,
        [runId],
      );
      stand.s.needsYouAsked.push({ runId, status: rows[0]?.status, failed: rows[0]?.failed, notTold: rows[0]?.notTold });
    } finally {
      conn.release();
    }
    if (stand.s.needsYouFails) throw new Error('the mail server hung up');
    return 'nothing_new';
  },
}));

// The read before each data type is the pass's own, unless a case breaks it.
vi.mock('./stopping-a-pass.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./stopping-a-pass.ts')>();
  return {
    ...real,
    passStepBefore: (...args: Parameters<typeof real.passStepBefore>) =>
      args[3] === stand.s.stepFailsBefore
        ? Promise.reject(new Error('the ledger could not be read'))
        : real.passStepBefore(...args),
  };
});

// So is the read of what is stored of the two sign-ins.
vi.mock('./a-sign-in-replaced-meanwhile.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./a-sign-in-replaced-meanwhile.ts')>();
  return {
    ...real,
    storedSignIns: (...args: Parameters<typeof real.storedSignIns>) => {
      stand.s.signInsRead += 1;
      return stand.s.signInsRead === stand.s.signInReadFails
        ? Promise.reject(new Error('the ledger could not be read'))
        : real.storedSignIns(...args);
    },
  };
});

// UUID family 0143f5a0-…, unused elsewhere in the repo.
const P = '0143f5a0-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const CONNECTION = `${P}02`;
const SOURCE_MAILBOX = `${P}03`;
const TARGET_MAILBOX = `${P}04`;
const MAPPING = `${P}05`;

/** A provider's words, which the run log keeps and the plane's error must not. */
const CALENDAR_WORDS = 'HTTP 413 Payload Too Large: PUT /calendars/<mailbox>/Verjaardagen/feest.ics';
const EMAIL_WORDS = 'ETIMEDOUT while reading the folder Archief/Belastingen';

const calendarRefused = () => withFailureSide('target', new Error(CALENDAR_WORDS));
const emailTimedOut = () => withFailureSide('source', new Error(EMAIL_WORDS));

let driver: LedgerDriver;
let runPass: (payload: unknown, context: RunContext) => Promise<unknown>;

/** A pass asks nothing of the runner it runs on: each question it might ask fails the case. */
const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('a pass enqueues nothing')),
  enqueueAndWait: () => Promise.reject(new Error('a pass waits for nothing')),
  verdict: () => Promise.reject(new Error('a pass asks after no run')),
  cancel: () => Promise.reject(new Error('a pass cancels no run')),
};
const events: AppEvent[] = [];

/** One statement, on a connection taken and given back (PGlite has one). */
async function query<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    conn.release();
  }
}

/** One pass of the migration, as the tick starts it: what it threw, or null. */
async function aPass(): Promise<unknown> {
  try {
    await runPass({ tenantId: TENANT, mappingId: MAPPING }, { runId: 'run_stand_in', runner: NOTHING_ASKED });
    return null;
  } catch (error) {
    return error;
  }
}

interface StatusRow {
  readonly state: string;
  readonly last_error: string | null;
  readonly last_error_category: string | null;
  readonly failed_side: string | null;
  readonly last_error_reference: string | null;
}

/** Each data type's status row, by data type. */
async function statusRows(): Promise<Record<string, StatusRow>> {
  const rows = await query<StatusRow & { domain: string }>(
    `SELECT domain, state, last_error, last_error_category, failed_side, last_error_reference
       FROM migration_status WHERE mapping_id = $1`,
    [MAPPING],
  );
  return Object.fromEntries(rows.map(({ domain, ...row }) => [domain, row]));
}

/** The pass's run row, and its events in the order they were written. */
async function theRun(): Promise<{
  status: string;
  stats: { errors?: number; itemsProcessed?: number };
  events: Array<{ level: string; message: string }>;
}> {
  const runs = await query<{ id: string; status: string; stats: { errors?: number; itemsProcessed?: number } }>(
    `SELECT id, status, stats FROM run WHERE mapping_id = $1`,
    [MAPPING],
  );
  expect(runs, 'one pass, one run row').toHaveLength(1);
  const run = runs[0]!;
  const logged = await query<{ level: string; message: string }>(
    `SELECT level, message FROM run_event WHERE run_id = $1 ORDER BY at`,
    [run.id],
  );
  return { status: run.status, stats: run.stats, events: logged };
}

/** The data types whose passes were called, in order. */
const called = (): string[] => stand.s.calls.map((c) => c.domain);

beforeAll(async () => {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });
  // The pass asks whether an operator holds the organisation, which the managed chain keeps (0143 T2d).
  await runManagedMigrations({ driver, logger: () => {} });

  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'every type a turn', 'active')`, [TENANT]);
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
  // Selected in an order that is not the pass's: the pass sorts them itself.
  for (const domain of ['file', 'email', 'task', 'calendar', 'contact']) {
    await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [
      TENANT,
      MAPPING,
      domain,
    ]);
  }

  // Imported only now: the task takes its pool when it is imported.
  stand.s.driver = driver;
  ({ runDeltaSyncRun: runPass } = await import('./run-delta-sync.ts'));
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  stand.s.calls = [];
  stand.s.failing = {};
  stand.s.onFail = undefined;
  stand.s.onBuilt = undefined;
  stand.s.stepFailsBefore = undefined;
  stand.s.firstCopyAsked = 0;
  stand.s.needsYouAsked = [];
  stand.s.needsYouFails = false;
  stand.s.signInsRead = 0;
  stand.s.signInReadFails = undefined;
  stand.s.quiet = {};
  stand.s.endsBy = undefined;
  events.length = 0;
  setAppEventSink({ record: async (event) => void events.push(event) });
  // No data ceiling to read: the alpha's stage, as the tests of the first copy set it.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  await query(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [MAPPING]);
  await query(`DELETE FROM migration_status WHERE mapping_id = $1`, [MAPPING]);
  await query(`DELETE FROM run WHERE mapping_id = $1`, [MAPPING]);
});

afterEach(() => {
  setAppEventSink(undefined);
  vi.unstubAllEnvs();
});

/**
 * A DATA TYPE WHOSE PASS SCANNED NOTHING SAYS WHAT THAT WAS (live, 2026-12-25).
 *
 * Its line in the run log warned, for any pass that listed a collection and
 * scanned no item, that the listing inside it may be failing: every pass in
 * which nothing was new, for a source that answers what changed. The pass now
 * says which it was (`a-pass-that-scanned-nothing.ts`), and what is held here
 * is that this runner writes it, at the level it has, for each data type it
 * runs: mail's result is reshaped by hand on the way.
 */
describe('a data type whose pass scanned nothing', () => {
  const EVERY_TYPE = ['contact', 'calendar', 'task', 'email', 'file'];
  const each = (found: unknown) => Object.fromEntries(EVERY_TYPE.map((domain) => [domain, found]));
  const COUNTS = '0 created, 0 updated, 0 skipped';

  it('says that nothing changed, where the pass read since its cursors, and warns of nothing', async () => {
    stand.s.quiet = each({ found: 'nothing-changed', collections: 1 });

    expect(await aPass()).toBeNull();

    const run = await theRun();
    expect(run.status).toBe('succeeded');
    for (const domain of EVERY_TYPE) {
      expect(run.events, domain).toContainEqual({
        level: 'info',
        message: `${domain}: ${COUNTS} — nothing new or changed in 1 collection(s) since the last pass.`,
      });
    }
    expect(run.events.filter((e) => e.level === 'warn')).toEqual([]);
  });

  it('warns where the pass got nothing out of any collection, in the sentence the run log has carried', async () => {
    stand.s.quiet = each({ found: 'nothing-anywhere', collections: 1 });

    expect(await aPass()).toBeNull();

    const run = await theRun();
    for (const domain of EVERY_TYPE) {
      expect(run.events, domain).toContainEqual({
        level: 'warn',
        message:
          `${domain}: ${COUNTS} — 1 collection(s) listed and NOT ONE ITEM scanned in any of them. ` +
          'A source with nothing in it lists no collections, so this is not that: either the listing inside ' +
          'them is failing or they are genuinely empty.',
      });
    }
  });

  it('says its counts and no more where the pass found neither: a collection listed and no item scanned is no warning by itself', async () => {
    // An empty calendar beside one that is followed, or a read that a test
    // migration's marker set aside whole. Until 2026-12-25 this warned.
    stand.s.quiet = each(null);

    expect(await aPass()).toBeNull();

    const run = await theRun();
    for (const domain of EVERY_TYPE) {
      expect(run.events, domain).toContainEqual({ level: 'info', message: `${domain}: ${COUNTS}` });
    }
    expect(run.events.filter((e) => e.level === 'warn')).toEqual([]);
  });
});

describe('a pass whose calendar fails', () => {
  it('runs task, email and file after it, in order, and still fails, naming calendar', async () => {
    stand.s.failing = { calendar: calendarRefused };

    const thrown = await aPass();

    // Every data type had its turn, in the pass order, the ones after the failure too.
    expect(called()).toEqual(['contact', 'calendar', 'task', 'email', 'file']);

    // Each status row says what happened to its own data type.
    const rows = await statusRows();
    expect(Object.fromEntries(Object.entries(rows).map(([d, r]) => [d, r.state]))).toEqual({
      contact: 'completed',
      calendar: 'failed',
      task: 'completed',
      email: 'completed',
      file: 'completed',
    });
    const calendar = rows.calendar!;
    expect(calendar.last_error).toBe(CALENDAR_WORDS);
    expect(calendar.failed_side).toBe('target');
    expect(calendar.last_error_category).toBe('target_refused');
    expect(calendar.last_error_reference).toMatch(/^[0-9a-f]{8}$/);

    // The app event, under the same reference and category.
    expect(events).toEqual([
      {
        level: 'error',
        event: 'sync.calendar.failed',
        reference: calendar.last_error_reference,
        tenantId: TENANT,
        mappingId: MAPPING,
        category: 'target_refused',
      },
    ]);

    // The pass failed, so the plane retries it as it always did: an ordinary
    // error, naming calendar with that reference, and none of the words.
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).not.toBeInstanceOf(RunNotRetried);
    expect((thrown as Error).message).toBe(
      `calendar sync failed (target_refused). Reference ${calendar.last_error_reference}.`,
    );
    expect((thrown as Error).message).not.toContain('Verjaardagen');

    // The run closed failed, with one error, and what the others copied counted.
    const run = await theRun();
    expect(run.status).toBe('failed');
    expect(run.stats.errors).toBe(1);
    expect(run.stats.itemsProcessed).toBe(8);
    const failedAt = run.events.findIndex((e) => e.message === `calendar sync failed: ${CALENDAR_WORDS}`);
    expect(failedAt, 'the failure is in the run log, verbatim').toBeGreaterThan(-1);
    expect(run.events[failedAt]!.level).toBe('error');
    for (const domain of ['task', 'email', 'file']) {
      const at = run.events.findIndex((e) => e.message === `${domain}: 2 created, 0 updated, 0 skipped`);
      expect(at, `${domain} says what it did`).toBeGreaterThan(failedAt);
    }

    // The first copy this pass finished is asked about once, on the way out.
    expect(stand.s.firstCopyAsked).toBe(1);

    // The runner's own id for the run, from its context, is the row's handle
    // (workplan 0167 T6): what the erasure's quiesce asks the runner about.
    const [ref] = await query<{ orchestrator_ref: string | null }>(
      'SELECT orchestrator_ref FROM run WHERE mapping_id = $1',
      [MAPPING],
    );
    expect(ref!.orchestrator_ref).toBe('run_stand_in');
  });

  it('hands the time calendar did not use to the data types after it', async () => {
    stand.s.failing = { calendar: calendarRefused };
    await aPass();

    // The last data type is handed what is left of the pass: the pass's own deadline.
    const passDeadline = stand.s.calls.at(-1)!.deadline!;
    stand.s.calls.forEach(({ domain, deadline, at }, i) => {
      const typesLeft = stand.s.calls.length - i;
      // Its share of what was left when it started: never the whole pass but
      // for the last, and asked afresh, so time not used flows on.
      expect(Math.abs(deadline! - at - (passDeadline - at) / typesLeft), domain).toBeLessThan(2_000);
    });
    // Calendar failed at once, so task, after it, has a third of nearly all
    // that calendar had a quarter of.
    const [, calendar, task] = stand.s.calls;
    expect(task!.deadline! - task!.at).toBeGreaterThan(calendar!.deadline! - calendar!.at);
  });
});

describe('a pass in which two data types fail', () => {
  it('names both, in the pass order, each under its own reference, and is still retried', async () => {
    stand.s.failing = { email: emailTimedOut, calendar: calendarRefused };

    const thrown = await aPass();

    expect(called()).toEqual(['contact', 'calendar', 'task', 'email', 'file']);
    const rows = await statusRows();
    expect(Object.fromEntries(Object.entries(rows).map(([d, r]) => [d, r.state]))).toEqual({
      contact: 'completed',
      calendar: 'failed',
      task: 'completed',
      email: 'failed',
      file: 'completed',
    });
    expect(rows.email!.failed_side).toBe('source');
    expect(rows.email!.last_error_category).toBe('network');
    const [calendarRef, emailRef] = [rows.calendar!.last_error_reference, rows.email!.last_error_reference];
    expect(calendarRef).not.toBe(emailRef);

    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).not.toBeInstanceOf(RunNotRetried);
    expect((thrown as Error).message).toBe(
      `calendar sync failed (target_refused). Reference ${calendarRef}. ` +
        `email sync failed (network). Reference ${emailRef}.`,
    );
    for (const words of ['Verjaardagen', 'Archief', 'ETIMEDOUT']) expect((thrown as Error).message).not.toContain(words);

    expect(events.map((e) => [e.event, e.reference])).toEqual([
      ['sync.calendar.failed', calendarRef],
      ['sync.email.failed', emailRef],
    ]);
    const run = await theRun();
    expect(run.status).toBe('failed');
    // The run page reads "2 errors", not the "1 error" a pass could only have had before.
    expect(run.stats.errors).toBe(2);
    expect(run.events.filter((e) => e.level === 'error').map((e) => e.message)).toEqual([
      `calendar sync failed: ${CALENDAR_WORDS}`,
      `email sync failed: ${EMAIL_WORDS}`,
    ]);
    // Said once for the pass, not once per failure.
    expect(stand.s.firstCopyAsked).toBe(1);
  });

  it('is not retried when one of them stopped itself after items failed in a row, and names the other all the same', async () => {
    stand.s.failing = {
      calendar: () => withFailureSide('target', new PassAbortError(`calendar: 25 items failed in a row. Last error: ${CALENDAR_WORDS}`)),
      email: emailTimedOut,
    };

    const thrown = await aPass();

    expect(called()).toEqual(['contact', 'calendar', 'task', 'email', 'file']);
    const rows = await statusRows();
    expect(thrown).toBeInstanceOf(RunNotRetried);
    expect((thrown as Error).message).toBe(
      `calendar sync stopped itself after items failed in a row (${rows.calendar!.last_error_category}). ` +
        `Reference ${rows.calendar!.last_error_reference}. ` +
        `email sync failed (network). Reference ${rows.email!.last_error_reference}.`,
    );
  });
});

describe('what a failed pass keeps and asks (2026-12-23)', () => {
  /** What the row keeps of each data type that failed. */
  const keptFor = async (): Promise<unknown> =>
    (await query<{ failed: unknown }>(`SELECT stats -> 'failed' AS failed FROM run WHERE mapping_id = $1`, [MAPPING]))[0]!.failed;

  it('keeps why each data type failed on the run row, without the words, and asks once the row is closed', async () => {
    stand.s.failing = { email: emailTimedOut, calendar: calendarRefused };

    await aPass();

    const why = {
      calendar: { category: 'target_refused', side: 'target' },
      email: { category: 'network', side: 'source' },
    };
    expect(await keptFor()).toEqual(why);
    const [run] = await query<{ id: string }>('SELECT id FROM run WHERE mapping_id = $1', [MAPPING]);
    // Closed owing the mail (2026-12-24): a worker that stops before it is asked loses none.
    expect(stand.s.needsYouAsked).toEqual([{ runId: run!.id, status: 'failed', failed: why, notTold: true }]);
  });

  it('asks too when something else ended the pass after a data type failed', async () => {
    stand.s.failing = { calendar: calendarRefused };
    stand.s.stepFailsBefore = 'task';

    await aPass();

    const why = { calendar: { category: 'target_refused', side: 'target' } };
    expect(await keptFor()).toEqual(why);
    expect(stand.s.needsYouAsked.map(({ status, failed, notTold }) => ({ status, failed, notTold }))).toEqual([
      { status: 'failed', failed: why, notTold: true },
    ]);
  });

  it('keeps nothing and asks nobody when nothing failed', async () => {
    await runPass({ tenantId: TENANT, mappingId: MAPPING }, { runner: NOTHING_ASKED });

    expect(await keptFor()).toBeNull();
    expect(stand.s.needsYouAsked).toEqual([]);
  });

  it('fails as it would have when the mail does not go', async () => {
    stand.s.failing = { calendar: calendarRefused };
    stand.s.needsYouFails = true;
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});

    const thrown = await aPass();

    const rows = await statusRows();
    expect((thrown as Error).message).toBe(
      `calendar sync failed (target_refused). Reference ${rows.calendar!.last_error_reference}.`,
    );
    expect(said.mock.calls.some((c) => c.join(' ').includes('the mail server hung up')), 'and the log says it').toBe(true);
    said.mockRestore();
  });
});

describe('a pass whose sign-in was refused (2026-12-23)', () => {
  it('fails once, so the provider is not asked for the same sign-in twice more in fifteen seconds', async () => {
    const refused = () => withFailureSide('source', new Error('400 Bad Request: {"error":"invalid_grant"}'));
    stand.s.failing = { contact: refused, calendar: refused, task: refused, email: refused, file: refused };

    const thrown = await aPass();

    const rows = await statusRows();
    expect(rows.email!.last_error_category).toBe('auth_expired');
    expect(thrown).toBeInstanceOf(RunNotRetried);
    // Said as it always was, every data type named: what changed is only that it is not run again.
    expect((thrown as Error).message).toContain(
      `email sync failed (auth_expired). Reference ${rows.email!.last_error_reference}.`,
    );
    expect((await theRun()).status).toBe('failed');
  });

  it('files a refusal of our own application as ours, and does not ask with it again at once (2026-12-30)', async () => {
    const said = "Microsoft refused the refresh-token exchange (401): invalid_client: AADSTS7000222: The secret keys are expired.";
    const refused = () =>
      withFailureSide('source', withFailureCategory('fault_on_our_side', new OurApplicationRefused(said)));
    stand.s.failing = { contact: refused, calendar: refused, task: refused, email: refused, file: refused };
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    const thrown = await aPass();

    const rows = await statusRows();
    const { last_error, last_error_category, last_error_reference } = rows.email!;
    expect(last_error_category).toBe('fault_on_our_side');
    // The person reads our sentence and its reference; the words are the log's, under that reference.
    expect(last_error).toMatch(/^Something went wrong copying the /);
    expect(last_error).toContain(last_error_reference!);
    expect(last_error).not.toContain('AADSTS');
    expect(logged.mock.calls.some((c) => c.join(' ').includes(last_error_reference!) && c.join(' ').includes('AADSTS7000222'))).toBe(true);
    logged.mockRestore();
    expect(thrown).toBeInstanceOf(RunNotRetried);
    // Asked, as after every failed pass, and what it is asked with says that nobody has to act.
    expect(stand.s.needsYouAsked.at(-1)).toMatchObject({ failed: { email: { category: 'fault_on_our_side', side: 'source' } } });
  });
});

describe('what an earlier pass failed on (2026-12-30)', () => {
  const refused = () => withFailureSide('target', new Error('401 Unauthorized'));
  const everyTypeRefused = { contact: refused, calendar: refused, task: refused, email: refused, file: refused };
  const EVERY_TYPE = ['contact', 'calendar', 'task', 'email', 'file'];
  /** One pass that every data type failed, and then one that ends as `endsBy` says. */
  async function refusedAndThen(endsBy: Record<string, unknown> | undefined) {
    stand.s.failing = everyTypeRefused;
    await aPass();
    const rows = await statusRows();
    for (const domain of EVERY_TYPE) expect(rows[domain], domain).toMatchObject({ state: 'failed', last_error_category: 'auth_expired' });
    stand.s.failing = {};
    stand.s.endsBy = endsBy;
    expect(await aPass()).toBeNull();
    return statusRows();
  }
  const NOTHING = { last_error: null, last_error_category: null, failed_side: null, last_error_reference: null };

  it('is over once a pass worked until its own deadline, for each data type, and none of them is called finished', async () => {
    const rows = await refusedAndThen({ deadlinePause: { deadlineAt: new Date().toISOString(), ranForMs: 600_000 } });
    for (const domain of EVERY_TYPE) expect(rows[domain], domain).toEqual({ state: 'in_progress', ...NOTHING });
  });

  it('is over once one finished, as it always was', async () => {
    const rows = await refusedAndThen(undefined);
    for (const domain of EVERY_TYPE) expect(rows[domain], domain).toEqual({ state: 'completed', ...NOTHING });
  });

  it('stands after a pass that was told to stop, which may have asked neither side anything', async () => {
    const rows = await refusedAndThen({
      haltPause: { reason: 'no_longer_runs', noticedAt: new Date().toISOString(), ranForMs: 10 },
    });
    for (const domain of EVERY_TYPE) {
      expect(rows[domain], domain).toMatchObject({ state: 'in_progress', last_error_category: 'auth_expired', failed_side: 'target' });
    }
  });
});

/**
 * REFUSED ON A SIGN-IN THAT WAS REPLACED WHILE IT RAN (2026-12-30).
 *
 * Calendar is refused in the middle of its turn, and what happens to the stored
 * sign-ins in between is each case's own.
 */
describe('a data type refused on its sign-in while somebody replaced it', () => {
  const OLD_ACCOUNT = CONNECTION;
  const NEW_ACCOUNT = `${P}06`;
  const ALL = ['contact', 'calendar', 'task', 'email', 'file'];
  const WITH_A_SECOND_TURN = ['contact', 'calendar', 'calendar', 'task', 'email', 'file'];
  const refusedOn = (side?: 'source' | 'target') => () => {
    const refusal = new Error('401 Unauthorized');
    return side ? withFailureSide(side, refusal) : refusal;
  };

  let stores = 0;
  /** A sign-in stored with an account, as *Reconnect* on Accounts does. */
  const storedWith = async (account: string): Promise<void> => {
    stores += 1;
    await query('UPDATE connection SET secret_ref = $2 WHERE id = $1', [account, `encrypted ${stores}`]);
  };
  /** The old account's, given on the person's own link: with the migration, over the account's. */
  const storedThroughALink = async (): Promise<void> => {
    stores += 1;
    await query('UPDATE mailbox_mapping SET source_secret_ref = $2 WHERE id = $1', [MAPPING, `encrypted ${stores}`]);
  };
  /** Calendar is refused once; while it still ran, `meanwhile` happened. */
  const refusedOnce = (refusal: () => unknown, meanwhile: () => Promise<void>): void => {
    stand.s.failing = { calendar: refusal };
    stand.s.onFail = async () => {
      stand.s.failing = {};
      await meanwhile();
    };
  };
  const secondTurns = (run: Awaited<ReturnType<typeof theRun>>): string[] =>
    run.events.filter((e) => e.message.includes('starts over with the new one')).map((e) => `${e.level} ${e.message}`);

  // Two accounts here, so that the two sides can be told apart.
  beforeAll(async () => {
    await query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
       VALUES ($1, $2, 'target', 'nextcloud', 'the new account', 'connected', '{}'::jsonb)`,
      [NEW_ACCOUNT, TENANT],
    );
    await query('UPDATE mailbox SET connection_id = $2 WHERE id = $1', [TARGET_MAILBOX, NEW_ACCOUNT]);
  });
  beforeEach(async () => {
    await storedWith(OLD_ACCOUNT);
    await storedWith(NEW_ACCOUNT);
    await query('UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = NULL WHERE id = $1', [MAPPING]);
  });
  afterAll(async () => {
    await query('UPDATE mailbox SET connection_id = $2 WHERE id = $1', [TARGET_MAILBOX, OLD_ACCOUNT]);
    await query('UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = NULL WHERE id = $1', [MAPPING]);
  });

  it.each([
    ['the old account, reconnected on Accounts', refusedOn('source'), () => storedWith(OLD_ACCOUNT)],
    ["the old account, on the person's own link", refusedOn('source'), storedThroughALink],
    ['the new account', refusedOn('target'), () => storedWith(NEW_ACCOUNT)],
    ['the old account, where the pass could not tell which side refused it', refusedOn(), () => storedWith(OLD_ACCOUNT)],
    ['the new account, where the pass could not tell which side refused it', refusedOn(), () => storedWith(NEW_ACCOUNT)],
  ])('starts over with the one stored now, in the same pass, and nobody is told: %s', async (_which, refusal, replaced) => {
    refusedOnce(refusal, replaced);

    expect(await aPass(), 'nothing failed').toBeNull();

    expect(called()).toEqual(WITH_A_SECOND_TURN);
    const rows = await statusRows();
    for (const domain of ALL) {
      expect(rows[domain], domain).toEqual({
        state: 'completed',
        last_error: null,
        last_error_category: null,
        failed_side: null,
        last_error_reference: null,
      });
    }
    // No mail, no line on the operator's log page, and a run that says what happened.
    expect(stand.s.needsYouAsked).toEqual([]);
    expect(events).toEqual([]);
    const run = await theRun();
    expect(run.status).toBe('succeeded');
    expect(run.stats.errors).toBe(0);
    expect(secondTurns(run)).toEqual([
      'info calendar: the sign-in this pass was using was replaced while it ran, and is no longer let in, so ' +
        'this data type starts over with the new one — nothing failed',
    ]);
    expect(run.events.filter((e) => e.level !== 'info')).toEqual([]);
  });

  it('misses no sign-in that was stored right after its pass was built with the one before it', async () => {
    refusedOnce(refusedOn('target'), () => Promise.resolve());
    stand.s.onBuilt = async (domain) => {
      if (domain !== 'calendar') return;
      stand.s.onBuilt = undefined;
      await storedWith(NEW_ACCOUNT);
    };

    expect(await aPass(), 'nothing failed').toBeNull();
    expect(called()).toEqual(WITH_A_SECOND_TURN);
  });

  it('says it when the new one is refused as well, and never takes a third turn', async () => {
    stand.s.failing = { calendar: refusedOn('target') };
    // Stored again at each refusal, so what is stored is never what it began with.
    stand.s.onFail = () => storedWith(NEW_ACCOUNT);

    const thrown = await aPass();

    expect(called()).toEqual(WITH_A_SECOND_TURN);
    const rows = await statusRows();
    expect(rows.calendar).toMatchObject({ state: 'failed', last_error_category: 'auth_expired', failed_side: 'target' });
    expect((thrown as Error).message).toBe(
      `calendar sync failed (auth_expired). Reference ${rows.calendar!.last_error_reference}.`,
    );
    expect(stand.s.needsYouAsked).toHaveLength(1);
    const run = await theRun();
    expect(run.status).toBe('failed');
    expect(run.stats.errors).toBe(1);
    expect(secondTurns(run)).toHaveLength(1);
  });

  it.each([
    ['nothing was stored while it ran', refusedOn('source'), () => Promise.resolve(), 'auth_expired'],
    ['it was the other account that was reconnected', refusedOn('target'), () => storedWith(OLD_ACCOUNT), 'auth_expired'],
    ["it was the other account, on the person's own link", refusedOn('target'), storedThroughALink, 'auth_expired'],
    ['it was refused for another reason', calendarRefused, () => storedWith(NEW_ACCOUNT), 'target_refused'],
  ])('is said at once, as it always was, where %s', async (_what, refusal, meanwhile, category) => {
    refusedOnce(refusal, meanwhile);

    const thrown = await aPass();

    expect(called()).toEqual(ALL);
    const rows = await statusRows();
    expect(rows.calendar).toMatchObject({ state: 'failed', last_error_category: category });
    expect((thrown as Error).message).toContain(`calendar sync failed (${category})`);
    expect(stand.s.needsYouAsked).toHaveLength(1);
    expect(secondTurns(await theRun())).toEqual([]);
  });

  it('stops, and says who did it, where the grant was taken back while it ran', async () => {
    await storedThroughALink();
    refusedOnce(refusedOn('source'), async () => {
      await query('UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = now() WHERE id = $1', [MAPPING]);
    });

    expect(await aPass(), 'nothing failed').toBeNull();

    // Its second turn begins with the read every turn begins with, and builds nothing.
    expect(called()).toEqual(['contact', 'calendar']);
    expect(stand.s.needsYouAsked).toEqual([]);
    const stops = (await theRun()).events.filter((e) => e.message.startsWith('pass stopped before'));
    expect(stops.map((e) => e.message)).toEqual([
      expect.stringMatching(/^pass stopped before calendar: the person being migrated withdrew their permission — nothing failed/),
    ]);
  });

  it('loses no refusal to a question it could not ask', async () => {
    refusedOnce(refusedOn('target'), () => storedWith(NEW_ACCOUNT));
    // Contact's read is the first, calendar's the second, and what is stored now the third.
    stand.s.signInReadFails = 3;
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    const thrown = await aPass();

    expect(called()).toEqual(ALL);
    expect((thrown as Error).message).toContain('calendar sync failed (auth_expired)');
    expect(stand.s.needsYouAsked).toHaveLength(1);
    expect(logged.mock.calls.some((c) => c.join(' ').includes('whether its sign-in was replaced'))).toBe(true);
    logged.mockRestore();
  });
});

describe('a pass told to stop', () => {
  it('still stops after a failure: a pause heard after calendar failed takes no new data type', async () => {
    // Paused while calendar was failing: the read before task hears it.
    stand.s.failing = { calendar: calendarRefused };
    stand.s.onFail = async () => {
      await query(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [MAPPING]);
    };

    const thrown = await aPass();

    expect(called()).toEqual(['contact', 'calendar']);
    // Nothing was started for the data types after the stop: no status rows.
    const rows = await statusRows();
    expect(Object.fromEntries(Object.entries(rows).map(([d, r]) => [d, r.state]))).toEqual({
      contact: 'completed',
      calendar: 'failed',
    });
    // The failure still fails the pass, and is the only one named.
    expect((thrown as Error).message).toBe(
      `calendar sync failed (target_refused). Reference ${rows.calendar!.last_error_reference}.`,
    );
    // It stopped once, before task, and asked about no data type after it. The
    // stop says it is not a failure, and no longer that nothing failed.
    const run = await theRun();
    const stops = run.events.filter((e) => e.message.startsWith('pass stopped before'));
    expect(stops.map((e) => e.message.slice(0, e.message.indexOf(':')))).toEqual(['pass stopped before task']);
    expect(stops[0]!.message).toContain('the stop itself is not a failure (failed before it: calendar)');
    expect(stops[0]!.message).not.toContain('nothing failed');
  });

  it('still stops where it always did when nothing failed, and still says so', async () => {
    // Paused before the first data type, with nothing failing at all.
    await query(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [MAPPING]);

    const output = await runPass({ tenantId: TENANT, mappingId: MAPPING }, { runner: NOTHING_ASKED });

    // Not a failure, so nothing to retry: the pass returns, and says where it stopped.
    expect(output).toMatchObject({
      success: true,
      asked: ['contact', 'calendar', 'task', 'email', 'file'],
      domains: {},
      stoppedBefore: 'contact',
      stoppedBecause: 'no_longer_runs',
    });
    expect(called()).toEqual([]);
    const run = await theRun();
    expect(run.status).toBe('succeeded');
    // A runner that gave no id leaves the row without a handle, never a guessed one.
    const [ref] = await query<{ orchestrator_ref: string | null }>(
      'SELECT orchestrator_ref FROM run WHERE mapping_id = $1',
      [MAPPING],
    );
    expect(ref!.orchestrator_ref).toBeNull();
    const stops = run.events.filter((e) => e.message.startsWith('pass stopped before'));
    expect(stops).toHaveLength(1);
    expect(stops[0]!.message).toMatch(/^pass stopped before contact: .* — nothing failed, /);
  });
});

describe('a pass that something else ends after a data type failed', () => {
  it('names the failed data type first, then what ended it, and counts both', async () => {
    stand.s.failing = { calendar: calendarRefused };
    stand.s.stepFailsBefore = 'task';

    const thrown = await aPass();

    expect(called()).toEqual(['contact', 'calendar']);
    const rows = await statusRows();
    const ended = events.find((e) => e.event === 'task.run-delta-sync.failed');
    expect(ended, 'what ended the pass is recorded under a reference of its own').toBeDefined();
    expect((thrown as Error).message).toBe(
      `calendar sync failed (target_refused). Reference ${rows.calendar!.last_error_reference}. ` +
        `run-delta-sync failed (${ended!.category}). Reference ${ended!.reference}.`,
    );
    const run = await theRun();
    expect(run.status).toBe('failed');
    expect(run.stats.errors).toBe(2);
  });
});
