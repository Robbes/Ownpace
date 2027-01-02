// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO MIGRATIONS INTO ONE NEW ACCOUNT, AND ONE OF THEM STARTS OVER (workplan 0190, 2027-01-02).
 *
 * A pass lists the new account once, and goes by that list for the hour that it can take. Another migration started over meanwhile, and took its copies
 * out. They were on the list still. So the pass found them there already, wrote that down, and asked about them no more: they were in
 * the old account alone, every later pass called them copied, and the old account is what its owner empties after the switch.
 *
 * So the two never run beside each other (`nothing-runs-while-it-starts-over.ts`, ledger), and here they are driven as the managed edition drives them: the real tick, the
 * real run of both, over a real ledger (PGlite), with each kind's own loop and its own writer over a server in memory. First one story
 * for each way in which the two can meet, and then all of them in an order that dice decide, at every request to an account and every word
 * with the books. `TWO_MIGRATIONS_SEEDS=from-to` throws others.
 *
 * The same on the appliance: `apps/selfhost/src/two-migrations-into-one-new-account-on-the-appliance.unit.test.ts`.
 *
 * UUID family 0190a5b0-…, unused elsewhere in the repo.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  createPgliteDb, PgCursorStore, PgLedger, pressConfirmStartOver, pressStartOver, pressStopStartOver, runMigrations, waitsForAnother, withTenant,
  type LedgerDriver, type PgDatabase, type StartOverOutcome,
} from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { asMappingId, asTenantId, readStartOver, setAppEventSink, type DiscoveryDomain, type MappingId } from '@openmig/shared';
import { Dice, KINDS_OF_DATA, type KindOfData } from '../../../../packages/core/src/__testing__/two-accounts-that-live.ts';
import { Life, type Books } from '../../../../packages/core/src/__testing__/weeks-and-a-start-over.ts';
import { seedMigration } from '../../../../packages/testing/src/seeded-migration.ts';
import type { DeltaSyncOutput } from './final-sync.ts';
import type { JobRunnerPort, RunContext } from './run-context.ts';

/** What the two tasks are handed in the place of their pools, and of an account's stored access. */
const stand = vi.hoisted(() => ({
  passes: undefined as unknown,
  db: undefined as unknown,
  tick: undefined as unknown as (...asked: unknown[]) => Promise<unknown>,
  opens: undefined as unknown as (mappingId: string) => object,
}));

vi.mock('./task-pools.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./task-pools.ts')>()),
  openTaskPools: () => ({ tenant: stand.passes, end: () => Promise.resolve() }),
}));
// The tick opens a pool of its own, as the system role.
vi.mock('pg', async (importOriginal) => {
  const real = await importOriginal<typeof import('pg')>();
  class Pool {
    query = (...asked: unknown[]) => stand.tick(...asked);
    on = () => this;
    end = () => Promise.resolve();
  }
  return { ...real, Pool, default: { ...real.default, Pool } };
});
// It speaks node-postgres alone. Here one handle sends each statement by itself as well.
vi.mock('@openmig/ledger', async (importOriginal) => ({ ...(await importOriginal<typeof import('@openmig/ledger')>()), tenantScopedDb: () => stand.db }));
/** After the first copy of a kind went, a run asks the old account for it twice, half a minute apart. That is core's own business, and here it takes no time. */
vi.mock('@openmig/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@openmig/core')>();
  const carryOutStartOver: typeof core.carryOutStartOver = (deps, until) => core.carryOutStartOver({ ...deps, wait: async () => undefined }, until);
  return { ...core, carryOutStartOver };
});
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDepsFromMapping: (_pool: unknown, _tenant: string, mappingId: string) => Promise.resolve(stand.opens(mappingId)),
  buildDomainDepsFromMapping: (_pool: unknown, _tenant: string, mappingId: string) => Promise.resolve(stand.opens(mappingId)),
}));
vi.mock('./the-first-copy-email.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./the-first-copy-email.ts')>()),
  announceFirstCopy: () => Promise.resolve('not_yet'),
}));

const P = '0190a5b0-e29b-41d4-a716-4466554400';
const TENANT = asTenantId(`${P}01`);
const [FIRST, SECOND] = [asMappingId(`${P}02`), asMappingId(`${P}12`)];
const KINDS = KINDS_OF_DATA((fetch) => vi.stubGlobal('fetch', fetch));
/** The question from inside a pass is asked once in so long (`PASS_REREAD_EVERY_MS`). */
const UNTIL_A_PASS_ASKS_MS = 16_000;

let driver: LedgerDriver;
let db: PgDatabase;
let runPass: (payload: unknown, context: RunContext) => Promise<unknown>;
let runTick: (payload: unknown, context: RunContext) => Promise<unknown>;
const saved = process.env.SYSTEM_DATABASE_URL;

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
  }
}
const aMoment = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Who waits: at a request to an account, or before a word with the books. The test says who goes on. */
class Turns {
  readonly waiting: Array<{ readonly what: string; readonly go: () => void }> = [];
  holds: (what: string) => boolean = () => false;
  came = 0;
  take(what: string): Promise<void> {
    this.came += 1;
    return this.holds(what) ? new Promise((go) => this.waiting.push({ what, go })) : Promise.resolve();
  }
  /** Until somebody waits. */
  async somebody(): Promise<string> {
    for (let n = 0; n < 20_000 && this.waiting.length === 0; n += 1) await aMoment();
    if (this.waiting.length === 0) throw new Error('nobody came to where the test holds them');
    return this.waiting[0]!.what;
  }
  /** Until nothing moves by itself any more. */
  async rest(): Promise<void> {
    for (let [still, before] = [0, -1]; still < 4; still = before === this.came ? still + 1 : 0, before = this.came) await aMoment();
  }
  goOn(): void {
    this.holds = () => false;
    for (const { go } of this.waiting.splice(0)) go();
  }
  /** An account, with a wait before each request to it. It gives no answer while it is away. */
  before<T extends object>(real: T, whose: string, isAway: () => boolean): T {
    return new Proxy(real, {
      get: (of, name) => {
        const value = Reflect.get(of, name, of) as unknown;
        if (typeof value !== 'function') return value;
        return async (...args: unknown[]) => {
          await this.take(`${whose} ${String(name)}`);
          if (isAway()) throw new Error('503 not now');
          return (value as (...given: unknown[]) => unknown).apply(of, args);
        };
      },
    });
  }
}

/** The two migrations, and the parts of the managed edition that have them run. */
class Stack {
  readonly turns = new Turns();
  readonly life: Life;
  readonly story: string[] = [];
  /** One run at a time for each migration, and one that waits for it, as the queue has it. */
  readonly #going = new Map<string, Promise<DeltaSyncOutput>>();
  readonly #queued = new Set<string>();
  readonly #refs = new Set<string>();
  readonly failed: unknown[] = [];
  /** The migrations whose old account gives no answer now. */
  readonly away = new Set<string>();
  readonly #runner: JobRunnerPort = {
    name: 'pg-boss',
    enqueue: async (_queue, payload) => {
      void this.start((payload as { mappingId: string }).mappingId as MappingId);
      return { runId: randomUUID() };
    },
    enqueueAndWait: () => Promise.reject(new Error('nothing here waits for a pass')),
    verdict: (ref) => Promise.resolve(this.#refs.has(ref) ? 'live' : 'finished'),
    cancel: () => Promise.reject(new Error('nothing here cancels')),
  };

  constructor(kind: KindOfData) {
    const ledger = new PgLedger(db);
    const real = ledger.recordIfAbsent.bind(ledger);
    // Once it is written down that the second one has something: then it holds its list of the new account.
    ledger.recordIfAbsent = async (row) => {
      const answer = await real(row);
      await this.turns.take(`${row.mappingId === SECOND ? 'the second' : 'the first'} wrote one down`);
      return answer;
    };
    const books: Books = { tenantId: TENANT, mappings: [FIRST, SECOND], ledger, cursors: new PgCursorStore(db) };
    // Both old accounts hold the same: as one that two migrations bring.
    this.life = new Life(kind, books, { sameOldAccount: true });
    this.life.anew.around = (when, asked) => this.turns.take(`the new account, ${when} ${asked}`);
    stand.passes = { role: 'app_user', acquire: async () => (await this.turns.take('the books'), driver.acquire()), end: () => Promise.resolve() } satisfies LedgerDriver;
    stand.opens = (mappingId) => {
      const deps = this.life.depsOf(mappingId === FIRST ? 0 : 1) as unknown as { source: object };
      const source = this.turns.before(deps.source, `the old account of ${mappingId === FIRST ? 'the first' : 'the second'},`, () => this.away.has(mappingId));
      return { ...deps, source, close: () => Promise.resolve() };
    };
  }

  /** One run of a migration: a pass, or what its order asks for. Where one goes already it comes after that one. */
  start(mappingId: MappingId): Promise<DeltaSyncOutput> {
    const going = this.#going.get(mappingId);
    if (going !== undefined) {
      this.#queued.add(mappingId);
      return going;
    }
    const runId = randomUUID();
    this.#refs.add(runId);
    // No two runs begin at one time.
    vi.setSystemTime(Date.now() + 1000);
    const ran = (runPass({ tenantId: TENANT, mappingId }, { runId, attempt: 1, runner: this.#runner }) as Promise<DeltaSyncOutput>)
      .catch((err: unknown) => {
        this.failed.push(err);
        return { asked: [], domains: {} } as DeltaSyncOutput;
      })
      .finally(() => {
        this.#going.delete(mappingId);
        this.#refs.delete(runId);
        if (this.#queued.delete(mappingId)) void this.start(mappingId);
      });
    this.#going.set(mappingId, ran);
    return ran;
  }
  async tick(): Promise<{ readonly startingOver: number; readonly waitForAnother: number; readonly triggered: number }> {
    return (await runTick({}, { runId: randomUUID(), attempt: 1, runner: this.#runner })) as never;
  }
  get busy(): boolean {
    return this.#going.size > 0;
  }
  async allDone(): Promise<void> {
    while (this.busy) await Promise.all(this.#going.values());
    if (this.failed.length > 0) throw this.failed[0];
  }

  /** The owner's presses, as the doors make them. */
  async #press(what: typeof pressStartOver, mappingId: MappingId, body?: object): Promise<StartOverOutcome> {
    return withTenant(driver, TENANT, (tx) => what(tx, TENANT, { mappingId, actor: 'noor', body }, new Date()));
  }
  async presses(what: 'start over' | 'confirm' | 'stop', mappingId: MappingId): Promise<void> {
    const counted = what === 'confirm' ? (await this.order(mappingId))!.counted : undefined;
    const came =
      what === 'start over' ? await this.#press(pressStartOver, mappingId, { kinds: [this.life.kind.domain] })
      : what === 'stop' ? await this.#press(pressStopStartOver, mappingId)
      : await this.#press(pressConfirmStartOver, mappingId, { countedAt: counted?.at, goes: counted?.goes });
    if (!came.ok) throw new Error(`${what}: ${JSON.stringify(came)}`);
  }
  order(mappingId: MappingId) {
    return readStartOver({ cursors: this.life.books.cursors, tenantId: TENANT, mappingId });
  }
  /** Ordered and counted. It waits for its owner to confirm it. */
  async isCounted(mappingId: MappingId): Promise<void> {
    await this.presses('start over', mappingId);
    await this.start(mappingId);
    expect(await this.order(mappingId)).toMatchObject({ state: 'counted' });
  }
  /** One that started over is a draft, and one that was stopped is paused. Somebody starts it. */
  async isStartedAgain(mappingId: MappingId): Promise<void> {
    await sql(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [mappingId]);
  }
  /** Ticks until no order takes anything out any more. */
  async untilTheyAreOver(...mappings: readonly MappingId[]): Promise<void> {
    for (let n = 0; n < 30; n += 1) {
      const states = await Promise.all(mappings.map(async (one) => (await this.order(one))?.state));
      if (states.every((state) => state === undefined || state === 'ended' || state === 'counted')) return;
      await this.tick();
      await this.allDone();
      vi.setSystemTime(Date.now() + 60_000);
    }
    throw new Error('an order did not come to its end');
  }
  runsOf(mappingId: MappingId) {
    return sql(`SELECT status, stats ->> 'startingOver' AS step, (SELECT string_agg(message, ' | ') FROM run_event e WHERE e.run_id = r.id) AS said FROM run r WHERE mapping_id = $1 ORDER BY started_at`, [mappingId]);
  }
  waits(mappingId: MappingId): Promise<boolean> {
    return withTenant(driver, TENANT, (tx) => waitsForAnother(tx, TENANT, mappingId));
  }
  /** What the old account holds and the new one does not, after this migration has gone on as it does, and the new account's bin has emptied itself. */
  async missingAfterPassesOf(mappingId: MappingId): Promise<string[]> {
    for (let n = 0; n < 3; n += 1) {
      this.life.anew.acts['has a bin that empties itself']?.(new Dice(1));
      await this.start(mappingId);
      await this.allDone();
    }
    const there = new Set(this.life.anew.live());
    return this.life.olds[0].live().filter((word) => !there.has(word));
  }
  there(): string[] {
    return [...this.life.anew.live()].sort();
  }
}

const PUTS = /^puts (a file|one) there$|^gets a letter$/;
/** Two migrations of this kind, of which the first has copied everything, and the second nothing yet. */
async function theFirstHasCopied(kind: KindOfData, things = 3): Promise<Stack> {
  await seedMigration({ query: sql }, P, { source: { kind: 'nextcloud' }, target: { kind: 'nextcloud' } });
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, display_name, status) VALUES ($1, $2, $3, 'user', 'another', 'active')`, [`${P}07`, TENANT, `${P}03`]);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status) VALUES ($1, $2, $3, $4, 'mirror', 'active')`, [SECOND, TENANT, `${P}07`, `${P}06`]);
  for (const mapping of [FIRST, SECOND]) await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [TENANT, mapping, kind.domain satisfies DiscoveryDomain]);
  const stack = new Stack(kind);
  const [old] = stack.life.olds;
  const puts = Object.keys(old.acts).find((name) => PUTS.test(name))!;
  for (let n = 0; old.live().length < things; n += 1) old.acts[puts]!(new Dice(n));
  await stack.start(FIRST);
  await stack.allDone();
  expect(stack.there()).toEqual([...old.live()].sort());
  return stack;
}

beforeAll(async () => {
  ({ db, driver } = await createPgliteDb({}));
  await runMigrations({ driver, logger: () => undefined });
  await runManagedMigrations({ driver, logger: () => undefined });
  // As node-postgres has it: a text or drizzle's own shape, which asks for its rows as arrays.
  interface Client { transaction: <T>(work: (tx: { query: (text: string, params?: unknown[], how?: object) => Promise<{ rows: unknown[] }> }) => Promise<T>) => Promise<T> }
  const client = (db as unknown as { $client: Client }).$client;
  stand.tick = (asked, params) =>
    client.transaction(async (tx) => {
      await tx.query('SET LOCAL ROLE ownpace_system');
      const { text, rowMode } = typeof asked === 'string' ? { text: asked, rowMode: undefined } : (asked as { text: string; rowMode?: string });
      const { rows } = await tx.query(text, params as unknown[], rowMode === 'array' ? { rowMode } : {});
      return { rows };
    });
  stand.db = db;
  stand.passes = driver;
  // Imported only now: each opens its pool when it is imported.
  process.env.SYSTEM_DATABASE_URL ??= 'postgres://unused:unused@127.0.0.1:5432/none';
  ({ runDeltaSyncRun: runPass } = await import('./run-delta-sync.ts'));
  ({ managedSyncTickRun: runTick } = await import('./managed-sync-tick.ts'));
}, 120_000);
afterAll(async () => {
  if (saved === undefined) delete process.env.SYSTEM_DATABASE_URL;
  else process.env.SYSTEM_DATABASE_URL = saved;
  await driver?.end();
});
beforeEach(() => {
  setAppEventSink({ record: async () => undefined });
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  // Nothing here waits for a server. And the clock goes on when the test says so.
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((then: () => void, ms?: number) => real(then, Math.min(ms ?? 0, 1))) as never);
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
});
afterEach(() => {
  setAppEventSink(undefined);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(KINDS)('%s', (_name, kind) => {
  it('nothing goes while a pass of the other one runs: it is told to stop, and the next tick has the removal go', async () => {
    const stack = await theFirstHasCopied(kind);
    await stack.isCounted(FIRST);
    const before = stack.there();
    // The second one's pass has its list of the new account, and has found the first of the three there.
    stack.turns.holds = (what) => what === 'the second wrote one down';
    const pass = stack.start(SECOND);
    await stack.turns.somebody();
    await stack.presses('confirm', FIRST);

    // A run that the queue had for the order, and a tick.
    await stack.start(FIRST);
    expect(await stack.runsOf(FIRST)).toContainEqual({ status: 'succeeded', step: 'removal', said: expect.stringContaining('another migration is still at work in the same new account') });
    expect(await stack.tick()).toMatchObject({ startingOver: 0 });
    expect(await stack.waits(FIRST), 'nobody takes anything out now, so its page does not say that it waits').toBe(false);
    expect(stack.there()).toEqual(before);

    vi.setSystemTime(Date.now() + UNTIL_A_PASS_ASKS_MS);
    stack.turns.goOn();
    expect((await pass).domains[kind.domain]).toMatchObject({ stopped: 'halt', haltedBecause: 'another_starts_over' });
    expect(await stack.waits(SECOND)).toBe(true);
    await stack.untilTheyAreOver(FIRST);
    const over = (await stack.order(FIRST))!;
    expect(over.because).toBeUndefined();
    expect(over.removed!.goes).toBeGreaterThan(0);
    // What the second one had written down by then, it counts on.
    expect(over.removed!.kinds[0]!.stays.every(({ why }) => why === 'another_migrations_too')).toBe(true);
    expect(await stack.waits(SECOND)).toBe(false);
    expect(await stack.missingAfterPassesOf(SECOND)).toEqual([]);
  }, 60_000);
});

const kindOf = (name: string): KindOfData => KINDS.find(([its]) => its === name)![1];

describe.each(['files with a number, to a Nextcloud', 'mail from IMAP to JMAP'])('%s', (name) => {
  /** The removal of the first one, held after the first copy went. */
  async function amidTheRemoval() {
    const stack = await theFirstHasCopied(kindOf(name));
    await stack.isCounted(FIRST);
    await stack.presses('confirm', FIRST);
    stack.turns.holds = (what) => what.startsWith('the new account, before') && stack.there().length === 2;
    const removal = stack.start(FIRST);
    await stack.turns.somebody();
    return { stack, removal };
  }

  it('no pass of the other one begins while copies go, and it leaves no line in the run history', async () => {
    const { stack, removal } = await amidTheRemoval();
    expect(await stack.start(SECOND)).toMatchObject({ domains: {}, stoppedBecause: 'another_starts_over' });
    expect(await stack.runsOf(SECOND)).toEqual([]);
    expect(await stack.tick()).toMatchObject({ startingOver: 0, waitForAnother: 1, triggered: 0 });
    expect([await stack.waits(SECOND), await stack.waits(FIRST)]).toEqual([true, false]);
    stack.turns.goOn();
    await removal;
    expect(await stack.order(FIRST)).toMatchObject({ state: 'ended', removed: { goes: 3 } });
    expect(stack.there()).toEqual([]);
    expect(await stack.waits(SECOND)).toBe(false);
    expect(await stack.missingAfterPassesOf(SECOND)).toEqual([]);
  }, 60_000);

  it('nor between two runs of a long removal, for the order stands', async () => {
    const { stack, removal } = await amidTheRemoval();
    // Its hour is up.
    vi.setSystemTime(Date.now() + 56 * 60_000);
    stack.turns.goOn();
    await removal;
    expect(await stack.order(FIRST)).toMatchObject({ state: 'removing' });
    expect(await stack.start(SECOND)).toMatchObject({ stoppedBecause: 'another_starts_over' });
    await stack.untilTheyAreOver(FIRST);
    expect(stack.there()).toEqual([]);
    expect(await stack.missingAfterPassesOf(SECOND)).toEqual([]);
  }, 60_000);

  it('nor where somebody pressed Stop, until the run that was removing one has ended', async () => {
    const { stack, removal } = await amidTheRemoval();
    await stack.presses('stop', FIRST);
    expect(await stack.start(SECOND)).toMatchObject({ stoppedBecause: 'another_starts_over' });
    stack.turns.goOn();
    await removal;
    expect(await stack.order(FIRST)).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
    expect(await stack.waits(SECOND)).toBe(false);
    expect(await stack.missingAfterPassesOf(SECOND)).toEqual([]);
  }, 60_000);

  it('a count holds nobody, nor does one that waits for its owner: what the other one finds meanwhile stays', async () => {
    const stack = await theFirstHasCopied(kindOf(name));
    await stack.presses('start over', FIRST);
    stack.turns.holds = (what) => what.startsWith('the new account, before');
    const count = stack.start(FIRST);
    await stack.turns.somebody();
    stack.turns.holds = () => false;
    expect((await stack.start(SECOND)).domains[kindOf(name).domain]).toMatchObject({ adopted: 3 });
    stack.turns.goOn();
    await count;
    expect(await stack.order(FIRST)).toMatchObject({ state: 'counted' });
    expect(await stack.waits(SECOND)).toBe(false);
    // For weeks. And then it is confirmed, by the number that was counted.
    expect((await stack.start(SECOND)).stoppedBecause).toBeUndefined();
    await stack.presses('confirm', FIRST);
    await stack.untilTheyAreOver(FIRST);
    expect((await stack.order(FIRST))!.removed).toMatchObject({ goes: 0, kinds: [{ stays: [{ why: 'another_migrations_too', count: 3 }] }] });
    expect(await stack.missingAfterPassesOf(SECOND)).toEqual([]);
  }, 60_000);

  it('two orders for one account go one after the other, and one that got no answer lets the other go first', async () => {
    const stack = await theFirstHasCopied(kindOf(name));
    // Each has copies of its own by now: the second brought what came since.
    const [old] = stack.life.olds;
    for (let n = 100; old.live().length < 5; n += 1) old.acts[Object.keys(old.acts).find((its) => PUTS.test(its))!]!(new Dice(n));
    await stack.start(SECOND);
    for (const one of [FIRST, SECOND]) await stack.isCounted(one);
    for (const one of [FIRST, SECOND]) await stack.presses('confirm', one);
    stack.turns.holds = (what) => what.startsWith('the old account of');
    expect(await stack.tick()).toMatchObject({ startingOver: 1 });
    const goesFirst = (await stack.turns.somebody()).includes('the first') ? FIRST : SECOND;
    const waiting = goesFirst === FIRST ? SECOND : FIRST;
    expect([await stack.waits(goesFirst), await stack.waits(waiting)]).toEqual([false, true]);
    // One that the queue had for the other order leaves, and the tick starts none beside it.
    stack.turns.holds = () => false;
    await stack.start(waiting);
    expect((await stack.runsOf(waiting)).at(-1)).toMatchObject({ step: 'removal', said: expect.stringContaining('another migration is still at work') });
    expect(await stack.tick()).toMatchObject({ startingOver: 0 });
    // And the one that goes first gets no answer: at the next minute the other one has its turn.
    stack.away.add(goesFirst);
    stack.turns.goOn();
    await stack.allDone();
    expect((await stack.runsOf(goesFirst)).at(-1)).toMatchObject({ said: expect.stringContaining('no_answer') });
    vi.setSystemTime(Date.now() + 60_000);
    expect(await stack.tick()).toMatchObject({ startingOver: 1 });
    await stack.allDone();
    expect([(await stack.order(goesFirst))!.state, (await stack.order(waiting))!.state]).toEqual(['removing', 'ended']);
    stack.away.clear();
    await stack.untilTheyAreOver(FIRST, SECOND);
    for (const one of [FIRST, SECOND]) {
      await stack.isStartedAgain(one);
      expect(await stack.missingAfterPassesOf(one)).toEqual([]);
    }
  }, 60_000);
});

/** Both at work in an order that dice decide: who goes on, when the tick comes, when a pass was asked for, and what their owner presses. */
async function inAnyOrder(seed: number, kind: KindOfData): Promise<void> {
  const dice = new Dice(seed);
  const stack = await theFirstHasCopied(kind, 4);
  const startsOver = dice.chance(0.3) ? [FIRST, SECOND] : [FIRST];
  const story: string[] = [];
  /** Those that stand still for a while, wherever they are: an account that is slow, or a worker without a processor. Until which turn. */
  const still = new Map<object, number>();
  stack.turns.holds = (what) => what !== 'the books' || dice.chance(0.4);
  /** What the owner does next with an order of this one. Stop now and then, and never the same order twice. */
  const press = async (mappingId: MappingId): Promise<void> => {
    const state = (await stack.order(mappingId))?.state;
    const what = state === undefined ? 'start over' : state === 'counted' ? 'confirm' : state === 'removing' && dice.chance(0.1) ? 'stop' : undefined;
    if (what === undefined) return;
    story.push(`${what} ${mappingId === FIRST ? 'the first' : 'the second'}`);
    // (One that has copied nothing yet has nothing to start over with.)
    await stack.presses(what, mappingId).catch((err: unknown) => void (what === 'start over' ? undefined : story.push(String(err))));
  };
  try {
    for (let n = 0; n < 1200; n += 1) {
      await stack.turns.rest();
      if (n % 50 === 0 && (await stack.order(FIRST))?.state === 'ended') break;
      const thrown = dice.below(100);
      const { waiting } = stack.turns;
      for (const one of waiting) if (!still.has(one)) still.set(one, n + (dice.chance(0.06) ? dice.below(200) : 0));
      const ready = waiting.filter((one) => still.get(one)! <= n);
      if (thrown < 82) {
        const one = dice.one(ready);
        if (one === undefined) continue;
        waiting.splice(waiting.indexOf(one), 1);
        if (one.what !== 'the books') story.push(one.what);
        one.go();
      } else if (thrown < 84) vi.setSystemTime(Date.now() + (dice.chance(0.1) ? 20 * 60_000 : UNTIL_A_PASS_ASKS_MS));
      else if (thrown < 89) await stack.tick();
      else if (thrown < 95) void stack.start(dice.chance(0.7) ? SECOND : FIRST);
      else await press(dice.one(startsOver)!);
    }
    stack.turns.goOn();
    await stack.allDone();
    await stack.untilTheyAreOver(...startsOver);
    // And one that waited for its owner all that time.
    for (const one of startsOver) if ((await stack.order(one))?.state === 'counted') await stack.presses('confirm', one);
    await stack.untilTheyAreOver(...startsOver);
    for (const mappingId of [SECOND, FIRST]) {
      await stack.isStartedAgain(mappingId);
      expect(await stack.missingAfterPassesOf(mappingId), `of ${mappingId === FIRST ? 'the first' : 'the second'}`).toEqual([]);
    }
  } catch (err) {
    stack.turns.goOn();
    throw new Error(`seed ${seed}: ${err instanceof Error ? err.message : String(err)}\n${story.slice(-40).join('\n')}`, { cause: err });
  }
}

const [from, to] = (process.env.TWO_MIGRATIONS_SEEDS ?? '2-4').split('-').map(Number) as [number, number];
describe.each(KINDS)('in any order, %s', (_name, kind) => {
  it(`all of the old account is in the new one at the end (seeds ${from} to ${to})`, async () => {
    const wrong: string[] = [];
    for (let seed = from; seed <= to; seed += 1) await inAnyOrder(seed, kind).catch((err: unknown) => void wrong.push((err as Error).message));
    expect(wrong.length, wrong.slice(0, 2).join('\n\n')).toBe(0);
  }, 600_000);
});
