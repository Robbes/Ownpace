// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO MIGRATIONS INTO ONE NEW ACCOUNT, AND ONE OF THEM STARTS OVER, ON THE REAL APPLIANCE (workplan 0190, 2027-01-02).
 *
 * What goes wrong without it is told in the test of the managed edition, `apps/worker/src/jobs/two-migrations-into-one-new-account.unit.test.ts`. Here the appliance itself
 * is started, on two files that name one new account. Its own doors are pressed, its own schedule fires, and its own pass, writer and order
 * run over a file server in memory. It is one process, and its passes need no run history. So it keeps in that process what runs.
 *
 * First one story for each way in which the two can meet, and then all of them in an order that dice decide. `TWO_MIGRATIONS_SEEDS=from-to`
 * throws others.
 *
 * UUID family 0190a5c0-…, unused elsewhere in the repo.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PgCursorStore, PgLedger, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { asMappingId, asTenantId, setAuditExportSink, type Ledger, type MappingId, type TenantId } from '@openmig/shared';
import { Dice, KINDS_OF_DATA } from '../../../packages/core/src/__testing__/two-accounts-that-live.ts';
import { Life } from '../../../packages/core/src/__testing__/weeks-and-a-start-over.ts';
import { ASKED_AGAIN_AFTER_MS } from '../../../packages/core/src/start-over.ts';
import { mappingSeed, uuidFromString } from './config-dir.ts';
import { start, type SelfhostHandle } from './index.ts';

const stand = vi.hoisted(() => ({
  books: undefined as unknown,
  /** What its schedule starts when it fires, and every run that goes on. */
  fires: new Map<string, () => Promise<void>>(),
  going: new Map<string, Promise<void>>(),
  oldAccount: undefined as unknown as (url: string) => object,
  newAccount: undefined as unknown as (of: object) => object,
  /** Waits before a word with the books: none, unless dice decide. */
  beforeTheBooks: async (): Promise<void> => undefined,
}));
vi.mock('@openmig/ledger', async (importOriginal) => {
  const real = await importOriginal<typeof import('@openmig/ledger')>();
  return {
    ...real,
    // In memory, with the appliance's own role.
    createPgliteDb: async ({ role }: { role?: string }) => {
      const made = await real.createPgliteDb({ ...(role !== undefined ? { role } : {}) });
      stand.books = made;
      return { ...made, driver: { ...made.driver, acquire: async () => (await stand.beforeTheBooks(), made.driver.acquire()) } };
    },
  };
});
vi.mock('@openmig/scheduler/in-process', async (importOriginal) => {
  const real = await importOriginal<typeof import('@openmig/scheduler/in-process')>();
  class InProcessScheduler extends real.InProcessScheduler {
    override runOnce(id: string, task: () => Promise<void>): Promise<void> {
      const ran = super.runOnce(id, task).finally(() => stand.going.delete(id));
      stand.going.set(id, ran);
      return ran;
    }
    /** The clock of the schedule is the test's. */
    override schedule(id: string, _cron: string, task: () => Promise<void>) {
      stand.fires.set(id, () => this.runOnce(id, task));
      return { stop: () => void stand.fires.delete(id) };
    }
  }
  return { ...real, InProcessScheduler };
});
vi.mock('@openmig/connectors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/connectors')>()),
  WebdavFileSource: class {
    constructor({ url }: { url: string }) {
      return stand.oldAccount(url);
    }
  },
}));
// By its path: the appliance has the engines through its orchestration alone.
vi.mock('../../../packages/engines/src/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../packages/engines/src/index.ts')>()),
  WebDAVTargetWriter: class {
    constructor(_config: object, of: object) {
      return stand.newAccount(of);
    }
  },
}));

const TENANT = '0190a5c0-e29b-41d4-a716-446655440001';
const ID = { first: '0190a5c0-e29b-41d4-a716-446655440002', second: '0190a5c0-e29b-41d4-a716-446655440003' } as const;
type Which = keyof typeof ID;
const ROW = { first: asMappingId(uuidFromString(mappingSeed(TENANT, ID.first))), second: asMappingId(uuidFromString(mappingSeed(TENANT, ID.second))) };
const KIND = KINDS_OF_DATA(() => undefined).find(([name]) => name === 'files with a number, to a Nextcloud')![1];
/** The question from inside a pass is asked once in so long (`PASS_REREAD_EVERY_MS`). */
const UNTIL_A_PASS_ASKS_MS = 16_000;

let handle: SelfhostHandle;
const dirs: string[] = [];
const aMoment = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const books = () => stand.books as { readonly db: PgDatabase; readonly driver: LedgerDriver };
async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await books().driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
  }
}

/** The appliance, and the two migrations of a test: new accounts for each test, and books without anything in them. */
class Appliance {
  readonly waiting: Array<{ readonly what: string; readonly go: () => void }> = [];
  holds: (what: string) => boolean = () => false;
  came = 0;
  readonly life: Life;

  constructor() {
    const { db } = books();
    // Both old accounts hold the same: as one that two migrations bring.
    this.life = new Life(KIND, { tenantId: asTenantId(TENANT), mappings: [ROW.first, ROW.second], ledger: new PgLedger(db), cursors: new PgCursorStore(db) }, { sameOldAccount: true });
    this.life.anew.around = (when, asked) => this.#take(`the new account, ${when} ${asked}`);
    stand.oldAccount = (url) => this.#beforeEach(this.life.olds[0].source as object, `the old account of ${url.includes('second') ? 'the second' : 'the first'},`);
    stand.newAccount = (of) => this.life.anew.target(of as { ledger: Ledger; tenantId: TenantId; mappingId: MappingId }) as object;
  }
  #take(what: string): Promise<void> {
    this.came += 1;
    return this.holds(what) ? new Promise((go) => this.waiting.push({ what, go })) : Promise.resolve();
  }
  #beforeEach(real: object, whose: string): object {
    return new Proxy(real, {
      get: (of, name) => {
        const value = Reflect.get(of, name, of) as unknown;
        if (typeof value !== 'function') return value;
        return async (...args: unknown[]) => {
          await this.#take(`${whose} ${String(name)}`);
          return (value as (...given: unknown[]) => unknown).apply(of, args);
        };
      },
    });
  }
  async somebody(): Promise<string> {
    for (let n = 0; n < 20_000 && this.waiting.length === 0; n += 1) await aMoment();
    if (this.waiting.length === 0) throw new Error('nobody came to where the test holds them');
    return this.waiting[0]!.what;
  }
  async rest(): Promise<void> {
    for (let [still, before] = [0, -1]; still < 4; still = before === this.came ? still + 1 : 0, before = this.came) await aMoment();
  }
  goOn(): void {
    this.holds = () => false;
    for (const { go } of this.waiting.splice(0)) go();
  }
  /** Until nothing of the appliance's schedule runs any more. */
  async allDone(): Promise<void> {
    for (let n = 0; n < 5; n += 1) {
      while (stand.going.size > 0) await Promise.all(stand.going.values());
      await aMoment();
    }
  }

  async door(which: Which, path: string, body?: object): Promise<{ readonly status: number; readonly said: Record<string, unknown> }> {
    const answer = await fetch(`http://127.0.0.1:${handle.port}/mappings/${ID[which]}/${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}),
    });
    return { status: answer.status, said: (await answer.json().catch(() => ({}))) as Record<string, unknown> };
  }
  async page(which: Which): Promise<{ readonly state?: string; readonly counted?: { readonly at: string; readonly goes: number }; readonly removed?: { readonly goes: number; readonly kinds: ReadonlyArray<{ readonly stays: ReadonlyArray<{ readonly why: string }> }> }; readonly because?: string }> {
    const answer = await fetch(`http://127.0.0.1:${handle.port}/mappings/${ID[which]}/start-over`);
    return ((await answer.json()) as { startOver?: object }).startOver ?? {};
  }
  async waits(which: Which): Promise<boolean> {
    const { mappings } = (await (await fetch(`http://127.0.0.1:${handle.port}/status`)).json()) as { mappings: ReadonlyArray<{ mappingId: string; waitsForAnother?: true }> };
    return mappings.find(({ mappingId }) => mappingId === ID[which])!.waitsForAnother === true;
  }
  async confirm(which: Which): Promise<void> {
    const { counted } = await this.page(which);
    expect(await this.door(which, 'start-over/confirm', { countedAt: counted!.at, goes: counted!.goes })).toMatchObject({ status: 202 });
  }
  /** Ordered and counted. It waits for its owner to confirm it. */
  async isCounted(which: Which): Promise<void> {
    expect(await this.door(which, 'start-over', { kinds: ['file'] })).toMatchObject({ status: 202 });
    await this.allDone();
    expect(await this.page(which)).toMatchObject({ state: 'counted' });
  }
  /** The next minute comes, and what goes on by itself does. */
  async aMinute(): Promise<void> {
    vi.setSystemTime(Date.now() + 60_000);
    await stand.fires.get('starting-over')!();
  }
  async untilTheyAreOver(...which: readonly Which[]): Promise<void> {
    for (let n = 0; n < 40; n += 1) {
      await this.allDone();
      const states = await Promise.all(which.map(async (one) => (await this.page(one)).state));
      if (states.every((state) => state === undefined || state === 'ended' || state === 'counted')) return;
      await this.aMinute();
    }
    throw new Error('an order did not come to its end');
  }
  /** Its schedule fires, whatever it turns out to be. */
  fires(which: Which): Promise<void> {
    return stand.fires.get(ID[which])?.() ?? Promise.resolve();
  }
  async missingAfterPassesOf(which: Which): Promise<string[]> {
    expect(await this.door(which, 'start')).toMatchObject({ status: 200 });
    for (let n = 0; n < 3; n += 1) {
      await this.allDone();
      await this.fires(which);
    }
    const there = new Set(this.life.anew.live());
    return this.life.olds[0].live().filter((word) => !there.has(word));
  }
  there(): string[] {
    return [...this.life.anew.live()].sort();
  }
  /** The lines of the run history: what each run was for, and what it said. */
  runsOf(which: Which) {
    return sql(`SELECT status, stats ->> 'startingOver' AS step, (SELECT string_agg(message, ' | ') FROM run_event e WHERE e.run_id = r.id) AS said FROM run r WHERE mapping_id = $1 ORDER BY started_at`, [ROW[which]]);
  }
}

/** The first one has copied all, and the second nothing yet. Both run. */
async function theFirstHasCopied(things = 3): Promise<Appliance> {
  for (const table of ['run_event', 'run', 'item', 'cursor', 'migration_status', 'place_made']) await sql(`DELETE FROM ${table}`);
  await sql(`UPDATE mailbox_mapping SET status = 'paused'`);
  await sql(`UPDATE path_lifecycle SET state = 'paused'`);
  const here = new Appliance();
  const [old] = here.life.olds;
  for (let n = 0; old.live().length < things; n += 1) old.acts['puts a file there']!(new Dice(n));
  expect(await here.missingAfterPassesOf('first')).toEqual([]);
  // The second one is scheduled, and its first pass has not begun.
  await sql(`UPDATE mailbox_mapping SET status = 'active'`);
  await sql(`UPDATE path_lifecycle SET state = 'active'`);
  await here.door('second', 'start');
  await here.allDone();
  return here;
}

beforeAll(async () => {
  vi.stubEnv('OPENMIG_TEST_TWO_MIGRATIONS', 'not-a-secret');
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  const tempDir = (prefix: string) => (dirs.push(mkdtempSync(join(tmpdir(), prefix))), dirs.at(-1)!);
  const configDir = tempDir('ownpace-two-migrations-cfg-');
  const auth = { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_TWO_MIGRATIONS' };
  const target = { type: 'webdav', url: 'https://new.example/remote.php/dav/files/noor', user: 'noor', auth };
  for (const which of ['first', 'second'] as const) {
    const source = { type: 'webdav', url: `https://${which}.example/dav`, user: which, auth };
    writeFileSync(join(configDir, `${which}.json`), JSON.stringify({ tenantId: TENANT, mappingId: ID[which], schedule: { cron: '0 5 31 2 *' }, source, target, domains: { files: { enabled: true, source, target } } }));
  }
  stand.oldAccount = () => ({ listFolders: async () => [], listSince: async () => ({ items: [], nextCursor: { value: 'c' } }) });
  handle = await start({ persistence: 'pglite', pgliteDataDir: tempDir('ownpace-two-migrations-db-'), configDir, port: 0, host: '127.0.0.1' });
  // Each press is a line on its output.
  setAuditExportSink(undefined);
}, 120_000);
afterAll(async () => {
  await handle?.stop();
  vi.unstubAllEnvs();
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});
const later = globalThis.setTimeout;
beforeEach(() => {
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
  // After its first copy a removal waits half a minute, and asks the old account once more. The appliance gives it no clock of its own, so that wait alone is cut short.
  const cutShort = (run: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => later(() => run(...args), ms !== undefined && ms > 0 && ASKED_AGAIN_AFTER_MS.includes(ms) ? 0 : ms);
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(cutShort as typeof globalThis.setTimeout);
});
afterEach(() => {
  stand.beforeTheBooks = async () => undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('on the appliance', () => {
  it('nothing goes while a pass of the other one runs: it is told to stop, and at the next minute the removal goes', async () => {
    const here = await theFirstHasCopied();
    await here.isCounted('first');
    const before = here.there();
    // The second one's pass has its list of the new account, and is about to ask its old one for the next folder.
    let folders = 0;
    here.holds = (what) => what === 'the old account of the second, listSince' && (folders += 1) === 2;
    const pass = here.fires('second');
    await here.somebody();
    await here.confirm('first');
    for (let n = 0; n < 2; n += 1) await here.aMinute();
    expect(here.there()).toEqual(before);
    expect((await here.runsOf('first')).filter(({ step }) => step === 'removal'), 'and no line for each minute that it waits').toEqual([]);

    vi.setSystemTime(Date.now() + UNTIL_A_PASS_ASKS_MS);
    here.goOn();
    await pass;
    expect((await here.runsOf('second')).at(-1)).toMatchObject({ said: expect.stringContaining('another migration is starting over') });
    expect(await here.waits('second')).toBe(true);
    await here.untilTheyAreOver('first');
    const over = await here.page('first');
    expect(over.because).toBeUndefined();
    expect(over.removed!.goes).toBeGreaterThan(0);
    // What the second one had written down by then, it counts on.
    expect(over.removed!.kinds.flatMap(({ stays }) => stays.map(({ why }) => why)).every((why) => why === 'another_migrations_too')).toBe(true);
    expect(await here.waits('second')).toBe(false);
    expect(await here.missingAfterPassesOf('second')).toEqual([]);
  }, 60_000);

  /** The removal of the first one, held after the first copy went. */
  async function amidTheRemoval(): Promise<Appliance> {
    const here = await theFirstHasCopied();
    await here.isCounted('first');
    here.holds = (what) => what.startsWith('the new account, before') && here.there().length === 2;
    await here.confirm('first');
    await here.somebody();
    return here;
  }

  it('no pass of the other one begins while copies go: its page and *Sync now* say why, and nothing is shared there', async () => {
    const here = await amidTheRemoval();
    const lines = (await here.runsOf('second')).length;
    await here.fires('second');
    expect(await here.runsOf('second')).toHaveLength(lines);
    expect([await here.waits('second'), await here.waits('first')]).toEqual([true, false]);
    expect(await here.door('second', 'run')).toMatchObject({ status: 409, said: { error: 'another_starts_over', message: expect.stringContaining('is starting over'), messageNl: expect.stringContaining('begint opnieuw') } });
    for (const [door, body] of [['sharing/apply-all', {}], ['sharing/apply-folder', { parentKey: 'work' }], [`sharing/${TENANT}/decision`, { action: 'apply' }]] as const)
      expect(await here.door('second', door, body), door).toMatchObject({ status: 409, said: { error: 'another_starts_over', messageNl: expect.stringContaining('Er is niets gedeeld') } });
    here.goOn();
    await here.allDone();
    expect(await here.page('first')).toMatchObject({ state: 'ended', removed: { goes: 3 } });
    expect([here.there(), await here.waits('second')]).toEqual([[], false]);
    expect(await here.missingAfterPassesOf('second')).toEqual([]);
  }, 60_000);

  it('nor where somebody pressed Stop, until the run that was removing one has ended', async () => {
    const here = await amidTheRemoval();
    expect(await here.door('first', 'start-over/stop')).toMatchObject({ status: 200 });
    const lines = (await here.runsOf('second')).length;
    await here.fires('second');
    expect([await here.runsOf('second'), await here.waits('second')]).toEqual([expect.objectContaining({ length: lines }), true]);
    here.goOn();
    await here.allDone();
    expect(await here.page('first')).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
    expect(await here.waits('second')).toBe(false);
    expect(await here.missingAfterPassesOf('second')).toEqual([]);
  }, 60_000);

  it('a count holds nobody, nor does one that waits for its owner: what the other one finds meanwhile stays', async () => {
    const here = await theFirstHasCopied();
    here.holds = (what) => what.startsWith('the new account, before');
    await here.door('first', 'start-over', { kinds: ['file'] });
    await here.somebody();
    here.holds = () => false;
    await here.fires('second');
    expect((await here.runsOf('second')).at(-1)).toMatchObject({ status: 'succeeded', said: expect.stringContaining('3 adopted') });
    here.goOn();
    await here.allDone();
    expect([await here.page('first'), await here.waits('second')]).toEqual([expect.objectContaining({ state: 'counted' }), false]);
    await here.confirm('first');
    await here.untilTheyAreOver('first');
    expect((await here.page('first')).removed).toMatchObject({ goes: 0, kinds: [{ stays: [{ why: 'another_migrations_too', count: 3 }] }] });
    expect(await here.missingAfterPassesOf('second')).toEqual([]);
  }, 60_000);

  it('two orders for one account go one after the other', async () => {
    const here = await theFirstHasCopied();
    // Each has copies of its own by now: the second brought what came since.
    const [old] = here.life.olds;
    for (let n = 100; old.live().length < 5; n += 1) old.acts['puts a file there']!(new Dice(n));
    await here.fires('second');
    for (const which of ['first', 'second'] as const) await here.isCounted(which);
    here.holds = (what) => what.startsWith('the old account of the first');
    await here.confirm('first');
    await here.somebody();
    await here.confirm('second');
    await here.aMinute();
    expect([await here.waits('first'), await here.waits('second')]).toEqual([false, true]);
    expect((await here.page('second')).state).toBe('removing');
    here.goOn();
    await here.untilTheyAreOver('first', 'second');
    for (const which of ['first', 'second'] as const) expect(await here.missingAfterPassesOf(which)).toEqual([]);
  }, 60_000);
});

/** Both at work in an order that dice decide: who goes on, when the next minute comes, when a schedule fires, and what their owner presses. */
async function inAnyOrder(seed: number): Promise<void> {
  const dice = new Dice(seed);
  const here = await theFirstHasCopied(4);
  const startsOver: readonly Which[] = dice.chance(0.3) ? ['first', 'second'] : ['first'];
  const story: string[] = [];
  const still = new Map<object, number>();
  here.holds = () => true;
  // A word with the books takes as long as it takes.
  stand.beforeTheBooks = async () => {
    for (let n = dice.chance(0.3) ? dice.below(25) : 0; n > 0; n -= 1) await aMoment();
  };
  const press = async (which: Which): Promise<void> => {
    const { state } = await here.page(which);
    if (state === undefined) await here.door(which, 'start-over', { kinds: ['file'] });
    else if (state === 'counted') await here.confirm(which);
    else if (state === 'removing' && dice.chance(0.1)) await here.door(which, 'start-over/stop');
    else return;
    story.push(`a press for the ${which}, whose order was ${state}`);
  };
  try {
    for (let n = 0; n < 1500; n += 1) {
      await here.rest();
      if (n % 50 === 0 && (await here.page('first')).state === 'ended') break;
      const thrown = dice.below(100);
      const { waiting } = here;
      for (const one of waiting) if (!still.has(one)) still.set(one, n + (dice.chance(0.08) ? dice.below(150) : 0));
      if (thrown < 80) {
        const one = dice.one(waiting.filter((its) => still.get(its)! <= n));
        if (one === undefined) continue;
        waiting.splice(waiting.indexOf(one), 1);
        story.push(one.what);
        one.go();
      } else if (thrown < 83) vi.setSystemTime(Date.now() + (dice.chance(0.1) ? 20 * 60_000 : UNTIL_A_PASS_ASKS_MS));
      else if (thrown < 88) void here.aMinute();
      else if (thrown < 95) void here.fires('second');
      else await press(dice.one(startsOver)!);
    }
    here.goOn();
    await here.untilTheyAreOver(...startsOver);
    // And one that waited for its owner all that time.
    for (const which of startsOver) if ((await here.page(which)).state === 'counted') await here.confirm(which);
    await here.untilTheyAreOver(...startsOver);
    for (const which of ['second', 'first'] as const) expect(await here.missingAfterPassesOf(which), `of the ${which}`).toEqual([]);
  } catch (err) {
    here.goOn();
    await here.allDone();
    throw new Error(`seed ${seed}: ${err instanceof Error ? err.message : String(err)}\n${story.slice(-40).join('\n')}`, { cause: err });
  }
}

const [from, to] = (process.env.TWO_MIGRATIONS_SEEDS ?? '1-4').split('-').map(Number) as [number, number];
it(`in any order, all of the old account is in the new one at the end (seeds ${from} to ${to})`, async () => {
  const wrong: string[] = [];
  for (let seed = from; seed <= to; seed += 1) await inAnyOrder(seed).catch((err: unknown) => void wrong.push((err as Error).message));
  expect(wrong.length, wrong.slice(0, 2).join('\n\n')).toBe(0);
}, 600_000);
