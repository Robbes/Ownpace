// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WEEKS OF A MIGRATION, AND THEN IT STARTS OVER (workplan 0190 T8, 2027-01-02), thrown with dice: what somebody does in both accounts
 * (`two-accounts-that-live.ts`), passes between it, a second migration into the same new account, the presses for old copies and for what was thrown away.
 * Then the order, with a worker that is killed, an old account that fails or lists half, somebody at work meanwhile, and Stop. And a new start.
 *
 * WHAT HAS TO HOLD, after every pass and every run of the order:
 *  1. what either account held outside its bin is still in one of them outside its bin, but for what its owner threw away or wrote over there themselves;
 *  2. what somebody put or wrote in the new account, and what another migration counts on there, stands where it stood. So does a folder that they made or named;
 *  3. a count and a removal without anything in between say the same, and as many go as they say;
 *  4. after a new start all that the old account holds is in the new one, or the books say of it that it is not.
 */

import {
  asMappingId, asTenantId, confirmStartOver, orderStartOver, readStartOver, stopStartOver,
  type CursorStore, type Ledger, type LedgerRecord, type MappingId, type StartOver, type TenantId,
} from '@openmig/shared';
import { applyDeletion, applyRelocation } from '../apply-deletion.ts';
import { runCalendarSync, runContactSync, runFileSync, runTaskSync } from '../dav-sync.ts';
import { runShadowPass } from '../reconcile.ts';
import { carryOutStartOver, type StartOverInThisPass } from '../start-over.ts';
import { readTheOldAccount, type DepsOfAPass } from '../what-the-old-account-holds.ts';
import { MemoryCursorStore, MemoryLedger } from './memory.ts';
import { Dice, words, type Act, type KindOfData, type NewAccount, type OldAccount, type Words } from './two-accounts-that-live.ts';

export interface Books {
  readonly tenantId: TenantId;
  /** Two migrations into one new account, from two old ones. */
  readonly mappings: readonly [MappingId, MappingId];
  readonly ledger: Ledger;
  readonly cursors: CursorStore;
}

const P = '0190a710-e29b-41d4-a716-4466554400';
export const IDS = { tenantId: asTenantId(`${P}01`), mappings: [asMappingId(`${P}02`), asMappingId(`${P}12`)] as const, prefix: P };
export function booksInMemory({ sameOldAccount = false } = {}): Books {
  const [ledger, cursors] = [new MemoryLedger(), new MemoryCursorStore()];
  ledger.cursors = cursors;
  // As the real ledger has it: a row that names no status is of a copy we made.
  const recordIfAbsent = ledger.recordIfAbsent.bind(ledger);
  ledger.recordIfAbsent = (record) => recordIfAbsent({ status: 'copied', ...record });
  ledger.accountsOf.set(IDS.mappings[0], { from: 'one', to: 'new' });
  ledger.accountsOf.set(IDS.mappings[1], { from: sameOldAccount ? 'one' : 'another', to: 'new' });
  return { tenantId: IDS.tenantId, mappings: IDS.mappings, ledger, cursors };
}

/** A pass of this kind, with what its edition hands it. */
export const passOf = (kind: KindOfData, deps: DepsOfAPass): Promise<unknown> =>
  kind.domain === 'email' ? runShadowPass(deps as Parameters<typeof runShadowPass>[0])
  : kind.domain === 'calendar' ? runCalendarSync(deps as Parameters<typeof runCalendarSync>[0])
  : kind.domain === 'contact' ? runContactSync(deps as Parameters<typeof runContactSync>[0])
  : kind.domain === 'task' ? runTaskSync(deps as Parameters<typeof runTaskSync>[0])
  : runFileSync(deps as Parameters<typeof runFileSync>[0]);

const NEVER = new Promise<never>(() => undefined);
const aMoment = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** One migration, its old account, and everything that can be done with it. */
export class Life {
  readonly say: Words = words();
  readonly anew: NewAccount;
  readonly olds: readonly [OldAccount, OldAccount];
  readonly kind: KindOfData;
  readonly books: Books;
  /** What happened, for a test that failed. */
  readonly story: string[] = [];
  /** What one of the accounts has to hold (1), and what the new one has to (2). */
  #owed = new Set<string>();
  #clock = 0;

  constructor(kind: KindOfData, books: Books, { sameOldAccount = false }: { readonly sameOldAccount?: boolean } = {}) {
    this.kind = kind;
    this.books = books;
    this.anew = kind.anew(this.say);
    const first = kind.old(this.say);
    this.olds = [first, sameOldAccount ? first : kind.old(this.say)];
  }

  #everywhere(): Set<string> {
    return new Set([...this.olds.flatMap((old) => old.live()), ...this.anew.live()]);
  }
  /** What was there has to be there still. */
  holds(when: string): void {
    const now = this.#everywhere();
    const lost = [...this.#owed].filter((word) => !now.has(word) && !this.say.replaced.has(word));
    const there = new Set(this.anew.live());
    const taken = this.anew.theirs().filter((word) => !there.has(word));
    const places = this.anew.placesTaken?.() ?? [];
    if (places.length > 0) this.fail(`${when}: folders of their own, and gone: ${places.join(', ')}`);
    if (lost.length > 0 || taken.length > 0) this.fail(`${when}: ${lost.length > 0 ? `nowhere any more: ${lost.join(', ')}. ` : ''}${taken.length > 0 ? `of their own, and gone: ${taken.join(', ')}` : ''}`);
  }
  fail(why: string): never {
    throw new Error(`${why}\n${this.story.slice(-60).map((line) => `  ${line}`).join('\n')}`);
  }
  #note(): void {
    this.#owed = this.#everywhere();
  }
  /** A pass writes the version of the old account over the one before: what is left of an earlier one in the new account alone it may replace. */
  #butWhatAPassReplaces(): void {
    const old = new Set(this.olds.flatMap((one) => one.live()));
    this.#owed = new Set([...this.#owed].filter((word) => old.has(word) || this.anew.theirs().includes(word)));
  }
  /** Somebody does something in one of the accounts, where there is anything to do it with. */
  does(who: string, acts: Readonly<Record<string, Act>>, dice: Dice, but: readonly string[] = []): void {
    this.holds('before somebody did something');
    const names = Object.keys(acts).filter((name) => !but.includes(name));
    const name = dice.one(names)!;
    const did = acts[name]!(dice);
    if (did !== undefined) this.story.push(`${who} ${name}: ${did}`);
    this.#note();
  }

  depsOf(which: 0 | 1, switched = false, { ledger, cursors }: Pick<Books, 'ledger' | 'cursors'> = this.books): DepsOfAPass & { readonly target: unknown } {
    const { tenantId, mappings } = this.books;
    const mappingId = mappings[which];
    return {
      tenantId, mappingId, source: this.olds[which].source, target: this.anew.target({ ledger, tenantId, mappingId }), ledger, cursors,
      sourceIsAuthorityOnExistence: !switched, stillTheAuthority: async () => !switched, concurrency: 1,
    } as unknown as DepsOfAPass & { readonly target: unknown };
  }
  async pass(which: 0 | 1 = 0, switched = false): Promise<void> {
    const did = await passOf(this.kind, this.depsOf(which, switched));
    this.story.push(`-- a pass of migration ${which + 1}${switched ? ', after its switch' : ''}${process.env.START_OVER_TELLS ? ` ${JSON.stringify(did)}\n${(await this.rows(which)).map((r) => `      ${r.naturalKey} ${r.status} ${r.collection} -> ${r.targetId} ${r.movedToCollection ?? ''} ${r.placeOf ?? ''}`).join('\n')}` : ''}`);
    this.#butWhatAPassReplaces();
    this.holds('after a pass');
    this.#note();
  }
  async rows(which: 0 | 1 = 0): Promise<readonly LedgerRecord[]> {
    return this.books.ledger.rowsAfter!(this.books.tenantId, this.books.mappings[which], this.kind.domain, undefined, 100_000);
  }

  /** What their page offers of files that moved, and of what was thrown away in the old account: pressed for one. */
  async presses(which: 0 | 1, dice: Dice): Promise<void> {
    const { tenantId, mappings, ledger } = this.books;
    const mappingId = mappings[which];
    const moves = (await ledger.listMoves(tenantId, mappingId, this.kind.domain)).filter((one) => one.toNaturalKeyHash !== undefined && one.acknowledgedAt === undefined);
    const gone = (await ledger.listDeletions(tenantId, mappingId, this.kind.domain)).filter((one) => one.confirmed && one.acknowledgedAt === undefined);
    const press = dice.chance(0.5) ? applyRelocation : applyDeletion;
    const one = dice.one((press === applyRelocation ? moves : gone).map(({ naturalKeyHash }) => ({ naturalKeyHash })));
    if (!one) return;
    this.holds('before a press');
    // One that the server has no more is a refusal of its own.
    const came = await press({ tenantId, mappingId, domain: this.kind.domain, ledger, target: this.anew.target({ ledger, tenantId, mappingId }), stillTheAuthority: async () => true }, one.naturalKeyHash).catch((err: unknown) => ({ ok: false as const, code: String(err) }));
    this.story.push(`-- ${press === applyRelocation ? 'Remove the old copy' : 'Delete it here too'} of ${one.naturalKeyHash.slice(0, 8)}: ${came.ok ? came.kind : came.code}`);
    // Of a file that moved the same has to be there still. What was thrown away is theirs to have removed.
    if (press === applyRelocation) this.holds('after Remove the old copy');
    this.#note();
  }

  #of(which: 0 | 1) {
    return { cursors: this.books.cursors, tenantId: this.books.tenantId, mappingId: this.books.mappings[which], ledger: this.books.ledger };
  }
  /** No two presses at one moment, and by the clock that the rows are written with. */
  #now(): Date {
    return new Date((this.#clock = Math.max(Date.now(), this.#clock + 1)));
  }
  told(which: 0 | 1 = 0): Promise<StartOver | undefined> {
    return readStartOver(this.#of(which));
  }

  /** One run of an order, which a killed worker leaves after so many requests and writes. True where it was killed. */
  async run(which: 0 | 1, how: { readonly killedAfter?: number; readonly meanwhile?: () => void; readonly readAgainAfterMs?: number } = {}): Promise<boolean> {
    let [steps, left] = [0, how.killedAfter ?? Infinity];
    // Once it is dead nothing of this run goes on, and nothing of it is answered: also what a database answers after that.
    let dead = false;
    let kill!: () => void;
    const killed = new Promise<true>((resolve) => (kill = () => resolve(true)));
    const step = async (): Promise<void> => {
      if (dead) return NEVER;
      steps += 1;
      if ((left -= 1) >= 0) return;
      dead = true;
      kill();
      return NEVER;
    };
    const stepped = <T extends object>(real: T): T =>
      new Proxy(real, {
        get: (of, name) => {
          const value = Reflect.get(of, name, of) as unknown;
          if (typeof value !== 'function') return value;
          return async (...args: unknown[]) => {
            await step();
            const answer = await (value as (...given: unknown[]) => unknown).apply(of, args);
            await step();
            return answer;
          };
        },
      });
    const [ledger, cursors] = [stepped(this.books.ledger), stepped(this.books.cursors)];
    this.anew.around = async (when, asked) => {
      // Not in the moment between the look into a folder and its removal, in which a Nextcloud and Cirrux cannot be held to what was seen: their
      // writers say so, and what comes in just then goes to the bin with it.
      const isOfThat = (/^DELETE /.test(asked) && !asked.endsWith('.txt') && this.kind.domain === 'file') || asked.includes('/trash');
      if (when === 'before' && !isOfThat) how.meanwhile?.();
      await step();
    };
    const { tenantId, mappings } = this.books;
    const before = new Map((await this.rows(which)).map((row) => [row.naturalKeyHash, row]));
    const first = (id: string): string => this.anew.firstId?.(id) ?? id;
    const others = new Set((await this.rows(which === 0 ? 1 : 0)).filter((row) => ['copied', 'updated', 'adopted'].includes(row.status!) && typeof row.nameTaken !== 'string').map(({ targetId }) => first(targetId)));
    const ids = new Set(this.anew.ids());
    const ran = carryOutStartOver(
      {
        tenantId, mappingId: mappings[which], ledger, cursors, beforeEverySwitch: async () => true,
        open: async () => {
          const deps = this.depsOf(which, false, { ledger, cursors });
          return { read: (until, which) => readTheOldAccount(this.kind.domain, deps, { until, ...which }), target: deps.target, close: async () => undefined };
        },
        wait: async () => undefined,
      },
      Date.now() + 3_600_000,
    );
    let did: StartOverInThisPass | 'waits_for_its_owner' | undefined | true;
    try {
      did = await Promise.race([ran, killed]);
    } finally {
      // What the dead one still had under way ends first.
      for (let n = 0; dead && n < 20; n += 1) await aMoment();
      this.anew.around = undefined;
    }
    this.story.push(`-- a run of the order of migration ${which + 1}: ${did === true ? `killed after ${steps - 1} steps` : typeof did === 'object' ? `${did.step}, ${did.went} went and ${did.stayed} stayed, ${did.ended} ${did.because ?? ''}` : String(did)}`);
    this.holds('after a run of the order');
    if (how.meanwhile === undefined) {
      const now = new Set(this.anew.ids());
      const taken = [...ids].filter((id) => others.has(first(id)) && !now.has(id));
      if (taken.length > 0) this.fail(`another migration counts on what went: ${taken.join(', ')}`);
      const isIt = (row: LedgerRecord, id: string): boolean => first(row.targetId).normalize('NFC').replace(/^\//, '') === first(id).replace(/^\//, '');
      const unknown = [...ids].filter((id) => !now.has(id) && ![...before.values()].some((row) => isIt(row, id) && ['copied', 'updated'].includes(row.status!)));
      if (unknown.length > 0) this.fail(`went, and the books did not have it as a copy of this migration: ${unknown.join(', ')}`);
    }
    this.#note();
    return did === true;
  }

  async order(which: 0 | 1 = 0): Promise<void> {
    await orderStartOver(this.#of(which), { kinds: [this.kind.domain] }, this.#now());
    this.story.push(`-- START OVER is pressed for migration ${which + 1}`);
  }
  async confirm(which: 0 | 1 = 0): Promise<void> {
    const counted = (await this.told(which))!.counted!;
    if ((await confirmStartOver(this.#of(which), { countedAt: counted.at, goes: counted.goes }, this.#now())) === undefined) this.fail('the confirmation was not taken');
    this.story.push(`-- confirmed: ${counted.goes} go, ${JSON.stringify(counted.kinds[0]!.stays.map(({ why, count }) => `${count} ${why}`))} stay`);
  }
  async stop(which: 0 | 1 = 0): Promise<void> {
    await stopStartOver(this.#of(which), this.#now());
    this.story.push('-- STOP');
  }

  /** All of it, by somebody who changes nothing in between. */
  async startsOver(which: 0 | 1 = 0): Promise<StartOver> {
    await this.order(which);
    await this.run(which);
    await this.confirm(which);
    await this.run(which);
    return (await this.told(which))!;
  }

  /** What the old account holds has to be in the new one by now, or the books say why it is not (4). Or so much of it as is asked about. */
  async isAllThere(which: 0 | 1 = 0, asked: readonly string[] = this.olds[which].live()): Promise<void> {
    const there = new Map<string, number>();
    for (const word of this.anew.live()) there.set(word, (there.get(word) ?? 0) + 1);
    const missing = asked.filter((word) => !there.has(word));
    const told = (await this.rows(which)).filter((row) => row.status === 'failed' || row.status === 'tombstoned' || row.status === 'left_behind' || typeof row.nameTaken === 'string' || row.status === 'adopted');
    // Each that is missing has a word said of it: that it failed, that its name is taken, or that somebody has it there otherwise or threw it away.
    if (missing.length > told.length) this.fail(`after a new start ${missing.join(', ')} of the old account is not in the new one, and the books say nothing of that (${told.map((row) => `${row.naturalKey ?? row.naturalKeyHash.slice(0, 8)} ${row.status} ${String(row.nameTaken)}`).join('; ')})`);
  }
}

/** A whole story of one seed. Throws where anything does not hold. */
export async function weeks(
  seed: number,
  kind: KindOfData,
  booksOf: (how: { readonly sameOldAccount: boolean }) => Books | Promise<Books> = booksInMemory,
  { days = 5 }: { readonly days?: number } = {},
): Promise<Life> {
  const dice = new Dice(seed);
  const two = dice.chance(0.4);
  const sameOldAccount = two && dice.chance(0.3);
  const life = new Life(kind, await booksOf({ sameOldAccount }), { sameOldAccount });
  const somebody = (but: readonly string[] = []): void => {
    const which = two && dice.chance(0.4) ? 1 : 0;
    if (dice.chance(0.6)) life.does(`in old account ${which + 1} somebody`, life.olds[which].acts, dice, but);
    else life.does('in the new account somebody', life.anew.acts, dice);
  };
  for (let n = 0; n < 6 + dice.below(25); n += 1) life.does('at the start, in old account 1, somebody', life.olds[0].acts, dice);
  if (two && !sameOldAccount) for (let n = 0; n < 10; n += 1) life.does('at the start, in old account 2, somebody', life.olds[1].acts, dice);
  for (let day = 0; day < days; day += 1) {
    await life.pass(0);
    if (two && dice.chance(0.7)) await life.pass(1);
    for (let n = dice.below(7); n > 0; n -= 1) somebody();
    if (dice.chance(0.3)) await life.presses(0, dice);
  }
  if (dice.chance(0.5)) await life.pass(0);

  for (let round = 0; round < 2; round += 1) {
    const which = two && dice.chance(0.3) ? 1 : 0;
    const old = life.olds[which];
    await life.order(which);
    for (let runs = 0; runs < 40; runs += 1) {
      const told = (await life.told(which))!;
      if (told.state === 'ended') break;
      if (told.state === 'counted') {
        for (let n = dice.below(4); n > 0; n -= 1) somebody();
        await life.confirm(which);
        continue;
      }
      old.refuses.clear();
      old.lies.clear();
      if (dice.chance(0.25)) old.refuses.add(dice.one(old.collections())!);
      if (dice.chance(0.25)) old.lies.add(dice.one(old.collections())!);
      const isBusy = dice.chance(0.3);
      await life.run(which, {
        ...(dice.chance(0.5) ? { killedAfter: 1 + dice.below(told.state === 'counting' ? 60 : 160) } : {}),
        ...(isBusy ? { meanwhile: () => { if (dice.chance(0.1)) life.does('meanwhile, in the new account, somebody', life.anew.acts, dice); } } : {}),
      });
      if (dice.chance(0.05)) await life.stop(which);
    }
    old.refuses.clear();
    old.lies.clear();
    const end = (await life.told(which))!;
    if (end.state !== 'ended') life.fail(`it did not come to an end: ${end.state}`);
    if (dice.chance(0.3)) somebody();
    for (let n = 0; n < 3; n += 1) await life.pass(which);
    // One that was stopped keeps its rows, and what somebody threw away in the new account before is not copied again.
    if (end.because === undefined) await life.isAllThere(which);
  }
  return life;
}

/**
 * An order whose removal is cut off somewhere, and stopped, with nobody else at work. Then the migration runs on, and what went of what the old account still holds has to be in
 * the new one again: also the one that was being removed just then, which the books still knew as copied.
 */
export async function stoppedHalfway(seed: number, kind: KindOfData): Promise<Life> {
  const dice = new Dice(seed);
  const life = new Life(kind, booksInMemory());
  for (let n = 0; n < 8 + dice.below(20); n += 1) life.does('at the start, in old account 1, somebody', life.olds[0].acts, dice);
  for (let day = 0; day < 3; day += 1) {
    await life.pass();
    for (let n = dice.below(5); n > 0; n -= 1) life.does('in old account 1 somebody', life.olds[0].acts, dice);
  }
  for (let n = 0; n < 2; n += 1) await life.pass();
  // Each once: of a file that got another name its old copy is there as well.
  const there = [...new Set(life.anew.live())];
  await life.order();
  await life.run(0);
  // Where its owner threw so much away there that nothing may go, there is nothing to cut off.
  if ((await life.told())!.state !== 'counted') return life;
  await life.confirm();
  await life.run(0, { killedAfter: 20 + dice.below(200) });
  const [left, old] = [new Set(life.anew.live()), new Set(life.olds[0].live())];
  await life.stop();
  for (let n = 0; n < 3; n += 1) await life.pass();
  await life.isAllThere(0, there.filter((word) => !left.has(word) && old.has(word)));
  return life;
}
