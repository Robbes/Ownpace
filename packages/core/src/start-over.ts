// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * STARTING OVER, CARRIED OUT (workplan 0190; ADR-0024, amended 2027-01-02). How an order is kept and told is in shared
 * (`start-over.ts`). This is the pass's half, which both editions call in the place of copying.
 *
 * - **One question for each copy** (`whatBecomesOf`), in the count and in the removal. The count writes down what it answers. The removal
 *   asks it again, and only then removes (`removeForAStartOver`).
 * - **What was counted as staying stays**, whatever is true by now. And so does what was gone when it was counted, should somebody have put it back.
 * - **The old account is read whole, in the run that removes** (`readTheOldAccount`). Each kind once before the first copy of any goes, and again as
 *   its turn comes. Where far less is there than was counted, nothing more goes. And it is read again after a while, for a removal can take
 *   an hour, and somebody can empty the old account meanwhile (`A_READING_HOLDS_FOR_MS`).
 * - **What nobody could say anything of this time is asked about in the next run**, and does not stay for that (`ROUNDS_OVER_A_KIND`).
 * - **The two accounts can be one.** Where the old account's name leads to the new one by now, each copy of ours is its own proof that the old account has it, and nothing
 *   is missing there. So after the first copy of each kind went, the old account is asked for that very item once more (`#stillHas`). Gone there as well, the order
 *   ends with that one.
 * - **Written down before, and after.** Which one is about to go, and then, in one transaction, that its row is gone and how many went. A run
 *   can be killed at any point. The next one finds the one that was being removed, and a copy that is gone then is that one.
 * - **The places go last**, the deepest first and only while empty. What nobody wrote down who made is asked about. A large account has more of them than a run has
 *   time for, so each run goes on with them where the one before it was.
 * - **At its end the books are those of a draft** (`Ledger.draftAgain`). One that was stopped keeps its rows, and a start goes on from them.
 */

import {
  aboutThese, canSayNamesAreApart, folderOnRow, forgetTheOneUnderWay, hasAnotherName, hasPlaces, inTheLog, log, loggableWords, nameOnRow, namesOf, noteStartOverCounted, noteStartOverRemoved,
  bytesToCopyAgain, noteStartedOver, withoutNames, NAMES_TOLD, PASS_REREAD_EVERY_MS, readStartOver, SIGNS_OF_A_KEY, startOverCounted, startOverInNumbers, startOverOrdered,
  startOverPlacesToRemove, startOverRemoved, START_OVER_REMOVED_KEY, stopStartOver, wentBefore, WHY_IT_STAYS,
  type CollectionOfStartOver, type CursorStore, type DiscoveryDomain, type KindSoFar, type Ledger, type LedgerRecord, type MappingId, type PlaceMade, type RemovalKind,
  type StartOverOf, type StartOverOrdered, type StartOverPlace, type StartOverSoFar, type TargetPlaces, type TenantId, type WhichItem, type WhyItEnded, type WhyItStays,
} from '@openmig/shared';
import { copiesThatOthersCountOn, copyIsAnotherMigrationsToo } from './a-copy-for-two-accounts.ts';
import { CopiesOnADisk } from './two-names-in-one.ts';
import { forgetWhatWent, MASS_DELETION_FRACTION, MASS_DELETION_MIN_ITEMS, removeForAStartOver, whatBecomesOf, type CopyOfAStartOver, type GoesOrStays } from './apply-deletion.ts';
import type { ReadingStops } from './what-the-old-account-holds.ts';

/** Whether the old account still has the item of a row, from listings that came to their end in this run. */
export type IsItThere = 'there' | 'not_there' | 'not_read' | 'cannot_tell';

/** What was read of one kind in the old account. */
export interface WhatTheOldAccountHolds {
  readonly has: (row: WhichItem) => IsItThere;
  /** And in which of its collections, for who wants to ask for it again. */
  readonly where?: (row: WhichItem) => string | undefined;
  /** Its collections by their path there, each with what the new account is asked to make for it. */
  readonly collections: ReadonlyArray<{ readonly path: string; readonly place: { readonly path: string; readonly name?: string } }>;
  /** The old account said no to one of them at least. Without this, those that were not read had no turn. */
  readonly someWereRefused?: true;
}

/** One kind, opened by the edition: the same dependencies that its pass would have. */
export interface OpenedForStartingOver {
  /** Read the old account whole, for so long at most, unless it says which of its collections (`readTheOldAccount`). Throws where it did not let us in. */
  readonly read: (until: number, which?: Pick<ReadingStops, 'first' | 'alone'>) => Promise<WhatTheOldAccountHolds>;
  readonly target: unknown;
  readonly targetFolderPrefix?: string;
  readonly close: () => Promise<void>;
}

export interface StartOverDeps {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly ledger: Ledger;
  readonly cursors: CursorStore;
  readonly open: (domain: DiscoveryDomain) => Promise<OpenedForStartingOver>;
  /** Whether no kind of this migration has switched over (`beforeEverySwitch`), read afresh each time it is asked. */
  readonly beforeEverySwitch: () => Promise<boolean>;
  /**
   * Why this run stops, or null where it goes on: the organisation closed or is held, or the run is told to end. Not that the migration is
   * paused, for that it is. `grant_withdrawn` and `switched_off` end the order.
   */
  readonly whyItStops?: () => Promise<string | null>;
  /**
   * Write down that this run takes copies out, and THEN look whether another migration writes into the same new account now. Asked once, before the
   * first copy or place goes: where one does, this run ends and the next one asks again. Absent where there is no other migration.
   */
  readonly othersWriteThere?: (step: 'removal' | 'places') => Promise<boolean>;
  /** Where the edition keeps a record of each removal. */
  readonly onRemoved?: (one: { readonly domain: DiscoveryDomain; readonly naturalKeyHash: string; readonly kind: RemovalKind }) => Promise<void>;
  /** Wait so many milliseconds. For a test that has no time for that: else it is a timer. */
  readonly wait?: (ms: number) => Promise<void>;
}

/** What one run did of it. */
export interface StartOverInThisPass {
  readonly step: 'count' | 'removal' | 'places';
  /** Counted as going, or removed. */
  readonly went: number;
  readonly stayed: number;
  /** `goes_on`: its time was up, or the run was told to stop, and the next one goes on. */
  readonly ended: 'goes_on' | 'done' | 'stopped' | 'by_hand';
  readonly because?: WhyItEnded | string;
}

/** Why a run ended that found another migration at work in the same new account. */
export const ANOTHER_WRITES_THERE = 'another_writes_there';

/** How much of a run the reading may take. What had no turn by then is not read, and stays. */
const READING_TAKES_AT_MOST = 0.6;
/**
 * How long a removal goes by one reading. Then the old account is read again, before the next copy goes: what its owner threw away there since can
 * be in ours alone. One that took long holds for so many times as long as it took, or a large account would be read for an hour and nothing would go.
 */
const A_READING_HOLDS_FOR_MS = 5 * 60_000;
const OR_SO_MANY_TIMES_ITS_OWN = 5;
/**
 * How often a removal goes over the rows of a kind, where something in it could not be read or got no answer: a folder that the old account refused for a
 * minute, or that had no turn before the time was up. What was confirmed is not to stay for that. Each round is another run, and after one in
 * which an account said no the editions wait a quarter of an hour. So this is an hour of that, and then it stays, for that reason. A kind that came after
 * another one in its run, and had no more than what that one left of the time, is not held to that round.
 */
export const ROUNDS_OVER_A_KIND = 5;
/**
 * When the old account is asked whether it still has the first copy that went: right after it, and once more after a while, for a server can be slow to
 * show a change. Until it has answered nothing else goes. And each later reading of it has to have that one as well.
 */
export const ASKED_AGAIN_AFTER_MS: readonly number[] = [0, 30_000];
/** So many rows at once. */
const ROWS_AT_ONCE = 500;
/** And so many of them are looked at side by side. Removed they are one by one. */
const LOOKS_AT_ONCE = 4;
/** So many in a row without an answer, and it is the account, and not the copy. */
export const SILENT_IN_A_ROW_STARTING_OVER = 25;
/** So many runs in a row in which an account did not answer, and the order ends. The tick starts one each minute. */
export const TRIES_OF_A_START_OVER = 10;
/** How often a count is written down: nothing is lost with what was counted since but the time. */
const NOTE_A_COUNT_EVERY_MS = 15_000;
/** Of each kind so many places are asked about at most. How many more there are is told (`StartOver.morePlaces`). */
const PLACES_ASKED_AT_MOST = 500;
/**
 * And of all kinds together as many as fit in one answer, with every one of them ticked. What a writer knows a folder by is its path, and a door of either edition
 * reads a hundred kilobytes at most (`API_BODY_LIMIT`, `APPLIANCE_BODY_LIMIT_BYTES`): five hundred long ones were refused there, in a sentence about the size of a request.
 */
const THEY_FIT_IN_ONE_ANSWER = 96_000;
const inAnAnswer = ({ domain, id }: StartOverPlace): number => Buffer.byteLength(JSON.stringify({ domain, id })) + 1;
/** And how far it is with those: a large account has very many, and all of them are in what is written. It is written down as well where a run has no more time. */
const NOTE_THE_PLACES_EVERY_MS = 5 * 60_000;

/** What was read of the old account, and until when a removal goes by it. */
interface AReading {
  readonly holds: WhatTheOldAccountHolds;
  /** How long it took, in milliseconds. */
  readonly took: number;
  readonly until: number;
  /** Much of what is still to go is not in it: somebody is emptying the old account. */
  readonly lacksMuch: boolean;
  /** It is known by it, or since, that the old account has what went from the new one (`#stillHas`). Until then the next one that goes is the first. */
  readonly areTwo: boolean;
}
/** In the place of one that is let go of before the next is read: that of a large account fills much of the memory that a run has. */
const LET_GO: AReading = { holds: { has: () => 'not_read', collections: [] }, took: 0, until: 0, lacksMuch: false, areTwo: false };

/** What ends a run before its step is through. */
class Ends extends Error {
  readonly how: Pick<StartOverInThisPass, 'ended' | 'because'>;
  constructor(ended: StartOverInThisPass['ended'], because?: StartOverInThisPass['because']) {
    super(`The run ends: ${ended}${because !== undefined ? ` (${because})` : ''}`);
    this.how = { ended, ...(because !== undefined ? { because } : {}) };
  }
}

/**
 * Carry out what was ordered, until `until` at most (milliseconds since 1970). Undefined where nothing stands, and then the caller's pass
 * copies. An order that stands and waits for its owner (`counted`) is an answer too: then there is nothing to do, and nothing is copied.
 */
export async function carryOutStartOver(deps: StartOverDeps, until: number): Promise<StartOverInThisPass | 'waits_for_its_owner' | undefined> {
  const of: StartOverOf = { cursors: deps.cursors, tenantId: deps.tenantId, mappingId: deps.mappingId, ledger: deps.ledger };
  const [order, told] = [await startOverOrdered(of), await readStartOver(of, { names: false })];
  if (order === undefined || told === undefined || told.state === 'ended') return undefined;
  const step = told.placesGoing !== undefined ? 'places' : order.confirmed === undefined ? 'count' : 'removal';
  const run = new Run(deps, of, order, until, step);
  let how: Pick<StartOverInThisPass, 'ended' | 'because'> = { ended: 'done' };
  try {
    await run.mayGoOn(true);
    if (told.state === 'counted') return 'waits_for_its_owner';
    if (step !== 'count' && (await deps.othersWriteThere?.(step))) throw new Ends('goes_on', ANOTHER_WRITES_THERE);
    await (step === 'count' ? run.count() : step === 'removal' ? run.remove() : run.removeWhatTheyTicked());
  } catch (err) {
    if (!(err instanceof Ends)) throw err;
    how = err.how;
  }
  const report: StartOverInThisPass = { step, went: run.went, stayed: run.stayed, ...how };
  log.warn(
    `[start-over] ${step}: ${step === 'count' ? `counted ${report.went} that go` : `removed ${report.went}`} and ${report.stayed} that stay, by order of their owner: ` +
      `${report.ended}${report.because !== undefined ? ` (${report.because})` : ''}`,
  );
  return report;
}

class Run {
  went = 0;
  stayed = 0;
  readonly #deps: StartOverDeps;
  readonly #of: StartOverOf;
  readonly #order: StartOverOrdered;
  readonly #until: number;
  readonly #step: StartOverInThisPass['step'];
  #soFar!: StartOverSoFar;
  #heardAt = 0;
  #silent = 0;
  /** What was read of the old account last, and of which kind: the one that goes, or is the first to go. No more than one is held. */
  #reading: AReading = LET_GO;
  #isOf: DiscoveryDomain | undefined;
  /** Something was added to what is kept by name, or taken off it, and was not written yet. */
  #hasNewNames = false;
  /** The kind that this run read first, with a whole run's share of the time. */
  #readFirst: DiscoveryDomain | undefined;
  /** Of which kinds one of the accounts said no, or nothing, to a question of this run. */
  readonly #refused = new Set<DiscoveryDomain>();

  constructor(deps: StartOverDeps, of: StartOverOf, order: StartOverOrdered, until: number, step: StartOverInThisPass['step']) {
    this.#deps = deps;
    this.#of = of;
    this.#order = order;
    this.#until = until;
    this.#step = step;
    const { ledger } = deps;
    for (const needed of ['rowsAfter', 'aboutToStartOver', 'forgetCopy', 'draftAgain', 'notePlaceMade', 'placesMade', 'forgetPlaceMade'] as const) {
      if (ledger[needed] === undefined) throw new Error(`These books cannot start over: they have no ${needed}. Nothing was removed.`);
    }
  }

  /** Not where it was stopped, where there is another order by now, or one that nobody can read. */
  async #stillStands(): Promise<boolean> {
    const order = await startOverOrdered(this.#of);
    return (
      order?.at === this.#order.at && order.confirmed?.at === this.#order.confirmed?.at &&
      (this.#step === 'places' ? startOverPlacesToRemove(order, await startOverRemoved(this.#of, order, { names: false }))?.at === this.#order.places?.at : order.stoppedAt === undefined)
    );
  }
  /** Whether this goes on, asked before each copy. What ends it is thrown. */
  async mayGoOn(first = false): Promise<void> {
    if (!(await this.#stillStands())) throw new Ends('by_hand');
    if (!(await this.#deps.beforeEverySwitch())) {
      await stopStartOver(this.#of, new Date(), 'after_cutover');
      throw new Ends('stopped', 'after_cutover');
    }
    const now = Date.now();
    if (this.#deps.whyItStops && (first || now - this.#heardAt >= PASS_REREAD_EVERY_MS)) {
      this.#heardAt = now;
      const why = await this.#deps.whyItStops();
      if (why === 'grant_withdrawn' || why === 'switched_off') {
        await stopStartOver(this.#of, new Date(), why);
        throw new Ends('stopped', why);
      }
      if (why !== null) throw new Ends('goes_on', why);
    }
    if (now >= this.#until) throw new Ends('goes_on');
  }

  #kind(domain: DiscoveryDomain): KindSoFar {
    return this.#soFar.kinds[domain] ?? { goes: 0, alreadyGone: 0, stays: {} };
  }
  #with(domain: DiscoveryDomain, kind: KindSoFar): StartOverSoFar {
    return { ...this.#soFar, kinds: { ...this.#soFar.kinds, [domain]: kind } };
  }
  /** Written with each copy. So what it knows by name goes along only where there is something new of that. */
  async #note(): Promise<void> {
    const names = this.#hasNewNames;
    this.#hasNewNames = false;
    await (this.#order.confirmed === undefined ? noteStartOverCounted : noteStartOverRemoved)(this.#of, this.#soFar, { names });
  }
  /** The order is over before its end, and the page says why. */
  async #end(because: WhyItEnded): Promise<never> {
    // What was removed has come to its end before. Of the places that were ticked then, nothing more is tried.
    this.#soFar = this.#step === 'places' ? this.#withAnswer() : { ...this.#soFar, endedAt: new Date().toISOString(), because };
    await this.#note();
    await forgetTheOneUnderWay(this.#of).catch((err: unknown) =>
      log.error('[start-over] the row of the copy that was being removed is still on the books, and goes before the next pass copies:', withoutWhatIsTheirs(err)),
    );
    throw new Ends('stopped', because);
  }
  #withAnswer(): StartOverSoFar {
    // What was asked about is asked no more.
    this.#hasNewNames = true;
    return { ...this.#soFar, places: { removed: this.#soFar.places?.removed ?? 0, answeredAt: this.#order.places!.at } };
  }
  /** An account did not answer. The next run tries again, so many times. */
  async #noAnswer(domain: DiscoveryDomain, err: unknown): Promise<never> {
    log.error(`[start-over] ${domain}: no answer, so this run ends here:`, withoutWhatIsTheirs(err));
    const tries = (this.#soFar.tries ?? 0) + 1;
    if (tries >= TRIES_OF_A_START_OVER) return this.#end('no_answer');
    this.#soFar = { ...this.#soFar, tries };
    await this.#note();
    throw new Ends('goes_on', 'no_answer');
  }
  #answered(): void {
    this.#silent = 0;
    if (this.#soFar.tries !== undefined) {
      const { tries: _over, ...rest } = this.#soFar;
      this.#soFar = rest;
    }
  }

  /** One kind, opened for as long as this takes. */
  async #opened<T>(domain: DiscoveryDomain, use: (opened: OpenedForStartingOver) => Promise<T>): Promise<T> {
    const opened = await this.#deps.open(domain).catch((err: unknown) => this.#noAnswer(domain, err));
    try {
      return await use(opened);
    } finally {
      await opened.close();
    }
  }
  #readingEnds(): number {
    const now = Date.now();
    return now + Math.max(0, (this.#until - now) * READING_TAKES_AT_MOST);
  }

  async *#rowsOf(domain: DiscoveryDomain, from?: string): AsyncGenerator<ReadonlyArray<LedgerRecord>> {
    const { ledger, tenantId, mappingId } = this.#deps;
    for (let after = from; ; ) {
      const rows = await ledger.rowsAfter!(tenantId, mappingId, domain, after, ROWS_AT_ONCE);
      if (rows.length === 0) return;
      yield rows;
      after = rows.at(-1)!.naturalKeyHash;
    }
  }

  /**
   * THE BREAKER (ADR-0024, gate 6), over the old account. So much of what we copied is not there any more that it is as likely to be
   * an account that was not read well. `counts` says which rows are asked about.
   *
   * IT IS MEASURED AGAINST WHAT WAS COPIED. What went has no row any more, and counts all the same (`isTooMuch`): what this order took out, and what one before
   * it did that was stopped. Measured against the rows alone, a few that somebody threw away long ago end an order near its tail. `since`: how many of
   * the rows are from after that moment, so how many at most of what went before came back.
   */
  async #missing(domain: DiscoveryDomain, holds: WhatTheOldAccountHolds, counts: (row: LedgerRecord) => boolean, since = Number.POSITIVE_INFINITY): Promise<MissingThere> {
    let [ours, missing, newer] = [0, 0, 0];
    for await (const rows of this.#rowsOf(domain)) {
      for (const row of rows) {
        if (since !== Number.POSITIVE_INFINITY && Date.parse(row.createdAt) >= since) newer += 1;
        if (!isACopyOfOurs(row) || !counts(row)) continue;
        ours += 1;
        if (holds.has(row) === 'not_there') missing += 1;
      }
    }
    return { ours, missing, newer };
  }

  /** STEP ONE: how many go, how many stay and why. Nothing is sent that changes anything. */
  async count(): Promise<void> {
    const begun = await startOverCounted(this.#of, this.#order);
    // What an order before this one knew by name goes as this one begins.
    if (begun === undefined) this.#hasNewNames = true;
    this.#soFar = begun ?? { of: this.#order.at, kinds: {} };
    const before = await wentBefore(this.#of, this.#order);
    for (const domain of this.#order.kinds) {
      if (this.#kind(domain).done) continue;
      await this.#opened(domain, async (opened) => {
        const holds = await opened.read(this.#readingEnds()).catch((err: unknown) => this.#noAnswer(domain, err));
        // Whom they told before that it may stay is not missing.
        const missing = await this.#missing(domain, holds, (row) => row.deletionAcknowledgedAt === undefined, before?.since);
        const stillGone = Math.max(0, (before?.kinds[domain] ?? 0) - missing.newer);
        if (isTooMuch(missing, stillGone)) await this.#end('old_account_has_less');
        if (stillGone > 0) this.#soFar = this.#with(domain, { ...this.#kind(domain), wentBefore: stillGone });
        const collections = await this.#collectionsOf(domain, holds);
        await this.#countOne(domain, { ...this.#asked(domain, opened), holds });
        this.#soFar = { ...this.#with(domain, { ...this.#kind(domain), done: true }), collections: { ...this.#soFar.collections, [domain]: collections } };
        this.#hasNewNames = true;
        await this.#note();
      });
    }
    await this.mayGoOn();
    this.#soFar = { ...this.#soFar, endedAt: new Date().toISOString() };
    await this.#note();
  }

  /** What each copy of a kind is asked about with, beside what the old account holds. */
  #asked(domain: DiscoveryDomain, { target, targetFolderPrefix }: OpenedForStartingOver): Omit<CopyOfAStartOver, 'holds'> {
    const { ledger, tenantId, mappingId } = this.#deps;
    return {
      ledger, target,
      ...(targetFolderPrefix !== undefined ? { targetFolderPrefix } : {}),
      // Read once, when the first that goes is asked about. Other kinds have no name that a disk could take for another.
      ...(domain === 'file' ? { onADisk: new CopiesOnADisk(ledger, tenantId, mappingId, domain, canSayNamesAreApart(target)) } : {}),
    };
  }

  /** What the new account was asked to make, and where the copies were. Read now: at the end the rows are gone. */
  async #collectionsOf(domain: DiscoveryDomain, { collections }: WhatTheOldAccountHolds): Promise<CollectionOfStartOver[]> {
    const homes = await this.#deps.ledger.collectionHomes?.(this.#deps.tenantId, this.#deps.mappingId, domain);
    return collections.flatMap(({ path, place }) => {
      const its = homes?.get(path) ? { homes: homes.get(path)! } : {};
      // A writer of files that leaves the migration's own folder to its caller makes the folders around a file without it. The top one it never makes.
      return [{ place, ...its }, ...(domain === 'file' && place.path !== path && path !== '/' ? [{ place: { path }, ...its }] : [])];
    });
  }

  async #countOne(domain: DiscoveryDomain, copy: CopyOfAStartOver): Promise<void> {
    let notedAt = Date.now();
    for await (const rows of this.#rowsOf(domain, this.#kind(domain).after)) {
      await this.mayGoOn();
      const asked = { ...copy, anothersToo: await copiesThatOthersCountOn(copy.ledger, rows) };
      const became = await sideBySide(rows, LOOKS_AT_ONCE, async (row): Promise<GoesOrStays | { readonly unknown: unknown }> => whatBecomesOf(asked, row).catch((err: unknown) => ({ unknown: err })));
      for (const [n, one] of became.entries()) {
        if (one !== 'none' && 'unknown' in one) await this.#silence(domain, rows[n]!, one.unknown);
        else if (one !== 'none' && !('stays' in one && one.stays === 'theirs')) this.#answered();
      }
      let kind = this.#kind(domain);
      const staying: Partial<Record<WhyItStays, string>> = { ...this.#soFar.staying?.[domain] };
      const gone = new RunsOfKeys();
      for (const [n, one] of became.entries()) {
        const row = rows[n]!;
        if (one === 'none') continue;
        if ('gone' in one) {
          kind = { ...kind, alreadyGone: kind.alreadyGone + 1 };
          gone.add(row);
        } else if ('goes' in one) {
          kind = { ...kind, goes: kind.goes + 1, ...(one.goes === 'binned' ? { toABin: (kind.toABin ?? 0) + 1 } : {}) };
          gone.ends();
        } else {
          const why = 'unknown' in one ? 'no_answer' : one.stays;
          kind = this.#andStays(kind, why, row);
          if (why !== 'theirs') staying[why] = `${staying[why] ?? ''}${row.naturalKeyHash.slice(0, SIGNS_OF_A_KEY)}`;
          this.stayed += 1;
        }
        if ('goes' in one) this.went += 1;
      }
      this.#soFar = {
        ...this.#with(domain, { ...kind, after: rows.at(-1)!.naturalKeyHash }),
        staying: { ...this.#soFar.staying, [domain]: staying },
        gone: { ...this.#soFar.gone, [domain]: gone.after(this.#soFar.gone?.[domain]) },
      };
      if (Date.now() - notedAt >= NOTE_A_COUNT_EVERY_MS) {
        await this.#note();
        notedAt = Date.now();
      }
    }
  }

  async #silence(domain: DiscoveryDomain, row: LedgerRecord, err: unknown): Promise<void> {
    log.error(`[start-over] ${domain}: no answer about the copy of ${row.naturalKeyHash.slice(0, 12)}:`, withoutWhatIsTheirs(err, namesOf(row)));
    this.#silent += 1;
    if (this.#silent >= SILENT_IN_A_ROW_STARTING_OVER) await this.#noAnswer(domain, err);
  }

  /** STEP TWO: what was confirmed, removed. */
  async remove(): Promise<void> {
    const { ledger, tenantId, mappingId } = this.#deps;
    // What an earlier removal took out is taken over first: this one writes its own entry over that one's.
    await bytesToCopyAgain(this.#of);
    const counted = await startOverCounted(this.#of, this.#order);
    this.#soFar = (await startOverRemoved(this.#of, this.#order)) ?? { of: this.#order.confirmed!.at, kinds: whatWentBefore(counted) };
    if (counted?.endedAt === undefined || counted.endedAt !== this.#order.confirmed!.countedAt) return this.#end('count_lost');
    // One that an earlier run was removing comes before all else: what becomes of it can end the order. Then what lies in a bin after it went, for the first
    // copy shows whether the two are one account, and there it can be had back.
    const turn = (domain: DiscoveryDomain): number => (this.#soFar.sending?.domain === domain ? 0 : (counted.kinds[domain]?.toABin ?? 0) > 0 ? 1 : 2);
    const left = this.#order.kinds.filter((domain) => !this.#kind(domain).done).sort((a, b) => turn(a) - turn(b));

    // EACH KIND IS READ ONCE BEFORE THE FIRST COPY OF ANY GOES: an old account that is not itself today is so for all of them. After that each is read again
    // as its turn comes, so that it has a share of the time of its own, as in the count, and no two readings are held at once. The last one that
    // is read here is of the kind that begins, and that one is kept for it.
    for (const domain of [...left].reverse()) {
      if (this.#kind(domain).read) continue;
      await this.#opened(domain, (opened) => this.#read(domain, opened, asItWasCounted(counted, domain)));
      this.#soFar = this.#with(domain, { ...this.#kind(domain), read: true });
      await this.#note();
      await this.mayGoOn();
    }

    // From here on the new account is not what the books say, and a pass that comes after this reads all from its beginning.
    await ledger.aboutToStartOver!(tenantId, mappingId, this.#order.kinds);
    await noteStartedOver(this.#of);

    for (const domain of left) await this.#opened(domain, (opened) => this.#removeOne(domain, opened, asItWasCounted(counted, domain)));
    this.#reading = LET_GO;
    // What nobody could say anything of this time, the next run asks about once more.
    const waiting = left.filter((domain) => !this.#kind(domain).done);
    if (waiting.length > 0) throw new Ends('goes_on', waiting.some((domain) => this.#refused.has(domain)) ? 'no_answer' : undefined);

    for (const domain of this.#order.kinds) {
      if (this.#kind(domain).morePlaces === undefined) await this.#opened(domain, ({ target }) => this.#removePlaces(domain, target, counted.collections?.[domain] ?? []));
    }
    await this.mayGoOn();
    await ledger.draftAgain!(tenantId, mappingId, this.#order.kinds);
    this.#soFar = { ...this.#soFar, endedAt: new Date().toISOString() };
    await this.#note();
  }

  /**
   * The old account, read for a removal, and until when it goes by that (`#reading`). Ends the order where far less is there than when it was counted, and
   * where it lacks the one that went first.
   */
  async #read(domain: DiscoveryDomain, opened: OpenedForStartingOver, { toldToStay }: AsItWasCounted): Promise<void> {
    this.#readFirst ??= domain;
    [this.#reading, this.#isOf] = [LET_GO, domain];
    // What an earlier round passed over has its turn before the rest, or it would have none again. And so has what the first copy that went was made of.
    const first = this.#kind(domain).round === undefined ? new Set<string>() : await this.#collectionsLeft(domain, toldToStay);
    const { sending, witness: { [domain]: witness } = {} } = this.#soFar;
    const its = sending?.first && sending.domain === domain ? await this.#deps.ledger.find(this.#deps.tenantId, this.#deps.mappingId, domain, sending.key) : witness;
    if (its?.collection !== undefined) first.add(its.collection);
    const began = Date.now();
    const holds = await opened.read(this.#readingEnds(), first.size > 0 ? { first } : undefined).catch((err: unknown) => this.#noAnswer(domain, err));
    const took = Date.now() - began;
    // Of those that were there when they were counted.
    const missing = await this.#missing(domain, holds, (row) => toldToStay(row) === undefined);
    const { goes, alreadyGone, wentBefore: before = 0 } = this.#kind(domain);
    if (isTooMuch(missing, goes + alreadyGone + before)) await this.#end('old_account_has_less');
    if (holds.someWereRefused) this.#refused.add(domain);
    const lacksMuch = missing.missing > missing.ours * MASS_DELETION_FRACTION;
    const is = witness === undefined ? undefined : holds.has(witness);
    // Not where much else is gone there as well: then somebody is emptying it, and each of the others is asked about by itself. Nor where nothing is left to go.
    if (is === 'not_there' && !lacksMuch && missing.ours > 0) await this.#end('one_account');
    // Where nobody can say it of that one, as of a file that somebody wrote on since, the next one that goes is asked for in its place.
    // From now: where the books have very many rows, to go through them took its time as well, and a reading that is over as it comes removes nothing.
    this.#reading = { holds, took, until: Date.now() + Math.max(A_READING_HOLDS_FOR_MS, took * OR_SO_MANY_TIMES_ITS_OWN), lacksMuch, areTwo: is === 'there' };
  }
  /** Where what may still go was copied from. */
  async #collectionsLeft(domain: DiscoveryDomain, toldToStay: AsItWasCounted['toldToStay']): Promise<Set<string>> {
    const left = new Set<string>();
    for await (const rows of this.#rowsOf(domain)) {
      for (const row of rows) if (row.collection !== undefined && isACopyOfOurs(row) && toldToStay(row) === undefined) left.add(row.collection);
    }
    return left;
  }

  /** The copies of one kind, in the order of their keys. Of one that is not done after it there is something left to ask (`#later`). */
  async #removeOne(domain: DiscoveryDomain, opened: OpenedForStartingOver, counted: AsItWasCounted): Promise<void> {
    const { ledger, tenantId, mappingId } = this.#deps;
    if (this.#isOf !== domain || this.#reading === LET_GO) await this.#read(domain, opened, counted);
    // What was read last, whenever it is asked.
    const last = (): WhatTheOldAccountHolds => this.#reading.holds;
    const copy: CopyOfAStartOver & AsItWasCounted = {
      ...this.#asked(domain, opened), ...counted, holds: { has: (row) => last().has(row), get collections() { return last().collections; } },
    };
    const { sending } = this.#soFar;
    if (sending?.domain === domain) {
      const row = await ledger.find(tenantId, mappingId, domain, sending.key);
      if (row !== undefined) await this.#removeCopy(domain, copy, row, sending);
      await this.#clearSending();
    }
    for await (const rows of this.#rowsOf(domain, this.#kind(domain).after)) {
      await this.mayGoOn();
      const others = await copiesThatOthersCountOn(ledger, rows);
      const anothersToo = async (row: LedgerRecord) => others(row) || copyIsAnotherMigrationsToo(ledger, row, { whoeverHasIt: true, byItsKeyAlone: true });
      for (const listed of rows) {
        // What the count left stays, and of what lies where nobody could look this time there is nothing to ask either. There can be very many of both.
        if (!isACopyOfOurs(listed) || counted.toldToStay(listed) !== undefined) continue;
        if (this.#reading.holds.has(listed) === 'not_read') {
          await this.#later(domain, listed, 'not_read');
          continue;
        }
        await this.mayGoOn();
        if (Date.now() >= this.#reading.until) {
          await this.#read(domain, opened, counted);
          // That took its time.
          await this.mayGoOn();
        }
        // Read again: it can have gone along with another one that had the same copy.
        const row = await ledger.find(tenantId, mappingId, domain, listed.naturalKeyHash);
        if (row !== undefined) await this.#removeCopy(domain, { ...copy, anothersToo }, row);
      }
      // The next run goes on after these, also where all of them stay: else it would come no further than this one.
      this.#soFar = this.#with(domain, { ...this.#kind(domain), after: rows.at(-1)!.naturalKeyHash });
      await this.#note();
    }
    const { passedOver, after: _after, ...kind } = this.#kind(domain);
    // In the next round each that is left is asked about once more, so which of them stay is told anew.
    const wasItsTurn = this.#readFirst === domain || this.#refused.has(domain);
    if (passedOver && Object.keys(kind.stays).length > 0) this.#hasNewNames = true;
    this.#soFar = this.#with(domain, passedOver ? { ...kind, stays: {}, round: (kind.round ?? 1) + (wasItsTurn ? 1 : 0) } : { ...this.#kind(domain), done: true });
    await this.#note();
  }

  async #clearSending(): Promise<void> {
    if (this.#soFar.sending === undefined) return;
    const { sending: _sent, ...rest } = this.#soFar;
    this.#soFar = rest;
    await this.#note();
  }

  /** `unfinished`: an earlier run wrote that it was about to remove this one, and was killed. */
  async #removeCopy(domain: DiscoveryDomain, copy: CopyOfAStartOver & AsItWasCounted, row: LedgerRecord, unfinished?: Sending): Promise<void> {
    let became: GoesOrStays;
    try {
      became = await whatBecomesOf(copy, row, { wasSending: unfinished !== undefined });
    } catch (err) {
      await this.#silence(domain, row, err);
      // Whether it went, the run before this one does not know and this one cannot say. So it is asked again.
      if (unfinished) return this.#noAnswer(domain, err);
      return this.#later(domain, row, 'no_answer');
    }
    if (unfinished && became !== 'none' && 'gone' in became) return this.#wasGoing(domain, row, unfinished);
    this.#answered();
    if (became === 'none') return;
    if ('stays' in became) {
      // Those that were told to stay are on the page from the count.
      if (copy.toldToStay(row) !== undefined || became.stays === 'theirs') return;
      return became.stays === 'not_read' ? this.#later(domain, row, 'not_read') : this.#stays(domain, row, became.stays);
    }
    if ('gone' in became) return this.#forget(domain, row, 'was_gone');
    // It was gone when it was counted, so the number that somebody confirmed does not hold it. Whoever put it back since has it there on purpose.
    if ([row, ...became.with].some(copy.wasGone)) return this.#stays(domain, row, 'changed_there');

    const others = became.with.map(({ naturalKeyHash }) => naturalKeyHash);
    const isFirst = !this.#reading.areTwo;
    this.#soFar = { ...this.#soFar, sending: { domain, key: row.naturalKeyHash, ...(others.length > 0 ? { with: others } : {}), ...(isFirst ? { first: true as const } : {}) } };
    await this.#note();
    const came = await removeForAStartOver(copy, row);
    if ('stays' in came) return this.#stays(domain, row, came.stays);
    if ('unknown' in came) {
      // It was sent. A look says whether it went; where nothing does, the next run asks (`sending`).
      const now = await whatBecomesOf(copy, row, { wasSending: true }).catch((err: unknown) => this.#noAnswer(domain, aboutThese(err, namesOf(row))));
      if (now === 'none' || !('gone' in now)) {
        await this.#silence(domain, row, came.unknown);
        return this.#later(domain, row, 'no_answer');
      }
    }
    const has = !isFirst || (await this.#stillHas(domain, row));
    await this.#went(domain, row, became, 'removed' in came ? came.removed : 'deleted');
    if (!has) return this.#end('one_account');
    if (isFirst) await this.#bearsWitness(domain, row);
  }

  /**
   * THE FIRST COPY OF THIS KIND WENT FROM THE NEW ACCOUNT: DOES THE OLD ONE STILL HAVE ITS ITEM? It did a moment ago. Gone there now as well, the two are one account, and
   * what else is "still in the old account" is our own copy each time. Or its owner threw that very one away just then, and an order that ends for
   * nothing does no harm.
   *
   * Asked through an opening of its own: a name can lead elsewhere since this run came in, and what has a folder open shows it as it was then. Without an
   * answer, or without the time for one, nothing else goes either. Then the next run knows it by its own reading (`sending.first`).
   */
  async #stillHas(domain: DiscoveryDomain, row: LedgerRecord): Promise<boolean> {
    const at = this.#reading.holds.where?.(row);
    for (const after of ASKED_AGAIN_AFTER_MS) {
      // One folder takes as long as all of them at most, and for some accounts it does: there what lies in which is known once all of it is listed.
      if (Date.now() + after + this.#reading.took >= this.#until) throw new Ends('goes_on');
      if (after > 0) await (this.#deps.wait ?? pause)(after);
      const now = await this.#opened(domain, (opened) => opened.read(Number.POSITIVE_INFINITY, at !== undefined ? { alone: at } : undefined).catch((err: unknown) => this.#noAnswer(domain, err)));
      const is = now.has(row);
      if (is === 'not_read') return this.#noAnswer(domain, new Error('The old account could not be asked whether it still has the first copy that went.'));
      if (is !== 'there') return false;
    }
    return true;
  }
  /** From here on each reading of this kind has to have it, in the place of one of which nobody could say that any more. */
  async #bearsWitness(domain: DiscoveryDomain, { itemType, naturalKeyHash, placeOf, collection, movedToCollection, sourceRef, sourceVersion, sentAt }: LedgerRecord): Promise<void> {
    this.#reading = { ...this.#reading, areTwo: true };
    const item = { itemType, naturalKeyHash, placeOf, collection, movedToCollection, sourceRef, sourceVersion, sentAt } as WhichItem;
    this.#soFar = { ...this.#soFar, witness: { ...this.#soFar.witness, [domain]: item } };
    this.#hasNewNames = true;
    await this.#note();
  }

  /** One that an earlier run was removing is gone, so that run removed it. Where it was the first, this run's reading says whether the old account still has it. */
  async #wasGoing(domain: DiscoveryDomain, row: LedgerRecord, { first, with: others }: Sending): Promise<void> {
    const is = first ? this.#reading.holds.has(row) : undefined;
    if (is === 'not_read') return this.#noAnswer(domain, new Error('What the first copy that went lay in was not read in the old account.'));
    this.#answered();
    await this.#areGone(domain, row, await this.#rowsWith(domain, others));
    if (is === 'there') return this.#bearsWitness(domain, row);
    if (is !== undefined && !this.#reading.lacksMuch) return this.#end('one_account');
  }

  async #went(domain: DiscoveryDomain, row: LedgerRecord, { with: others }: Extract<GoesOrStays, { readonly goes: RemovalKind }>, kind: RemovalKind): Promise<void> {
    await this.#areGone(domain, row, others);
    await this.#deps.onRemoved?.({ domain, naturalKeyHash: row.naturalKeyHash, kind });
  }

  /** Off the books, with the other rows that had this very copy. Those first: until the last of them is, it is known that the copy was being removed. */
  async #areGone(domain: DiscoveryDomain, row: LedgerRecord, others: readonly LedgerRecord[]): Promise<void> {
    for (const other of others) await this.#forget(domain, other, 'went', true);
    await this.#forget(domain, row, 'went');
  }
  async #rowsWith(domain: DiscoveryDomain, keys: readonly string[] = []): Promise<LedgerRecord[]> {
    const { ledger, tenantId, mappingId } = this.#deps;
    const rows = await Promise.all(keys.map((key) => ledger.find(tenantId, mappingId, domain, key)));
    return rows.filter((row) => row !== undefined);
  }

  /** The row goes, and the count with it, in one transaction. */
  async #forget(domain: DiscoveryDomain, row: LedgerRecord, as: 'went' | 'was_gone', isStillSending = false): Promise<void> {
    const kind = this.#kind(domain);
    // Its bytes in both: each was counted as a first copy once, and comes again after a new start (ADR-0014).
    const bytes = (kind.bytes ?? 0) + (row.sizeBytes ?? 0);
    const counted: KindSoFar = as === 'went' ? { ...kind, goes: kind.goes + 1, bytes } : { ...kind, alreadyGone: kind.alreadyGone + 1, bytes };
    const { sending, ...more } = this.#with(domain, counted);
    const rest: StartOverSoFar = { ...more, ...(isStillSending && sending !== undefined ? { sending } : {}) };
    const written = await forgetWhatWent(this.#deps.ledger, row, { key: START_OVER_REMOVED_KEY, value: JSON.stringify(startOverInNumbers(rest)) });
    if (written === 'row_changed' && !(await this.#stillStands())) {
      // Somebody pressed Stop while this one went, and the door took its row off the books. So it is written down here alone.
      const { sending: _over, ...over } = rest;
      this.#soFar = over;
      if (as === 'went') this.went += 1;
      await this.#note();
      throw new Ends('by_hand');
    }
    if (written !== 'recorded') {
      log.error(`[start-over] ${domain}: the copy of ${row.naturalKeyHash.slice(0, 12)} is gone, and that could not be written down:`, typeof written === 'object' ? withoutWhatIsTheirs(written.unwritten, namesOf(row)) : written);
      return this.#end('not_written_down');
    }
    this.#soFar = rest;
    if (as === 'went') this.went += 1;
  }

  /**
   * Nobody could say anything of it this time: where it lies in the old account was not read, or the new one gave no answer. The next round asks about it
   * once more, and in the last one it stays for that reason.
   */
  async #later(domain: DiscoveryDomain, row: LedgerRecord, why: 'not_read' | 'no_answer'): Promise<void> {
    if (why === 'no_answer') this.#refused.add(domain);
    const kind = this.#kind(domain);
    if ((kind.round ?? 1) >= ROUNDS_OVER_A_KIND) return this.#stays(domain, row, why);
    if (kind.passedOver && this.#soFar.sending === undefined) return;
    const { sending: _sent, ...rest } = this.#with(domain, { ...kind, passedOver: true });
    this.#soFar = rest;
    await this.#note();
  }

  async #stays(domain: DiscoveryDomain, row: LedgerRecord, why: WhyItStays): Promise<void> {
    const { sending: _sent, ...rest } = this.#with(domain, { ...this.#andStays(this.#kind(domain), why, row), after: this.#further(domain, row) });
    this.#soFar = rest;
    this.stayed += 1;
    await this.#note();
  }
  /** One more that stays for this reason, and its name while there is room for it. */
  #andStays(kind: KindSoFar, why: WhyItStays, row: LedgerRecord): KindSoFar {
    const { count, names = [] } = kind.stays[why] ?? { count: 0 };
    const name = names.length < NAMES_TOLD ? nameOf(row) : '';
    if (name !== '') this.#hasNewNames = true;
    return { ...kind, stays: { ...kind.stays, [why]: { count: count + 1, names: name === '' ? names : [...names, name] } } };
  }
  /** One that was being removed when a run was killed comes before the others, and can lie past where that run was. */
  #further(domain: DiscoveryDomain, { naturalKeyHash }: LedgerRecord): string {
    const { after } = this.#kind(domain);
    return after !== undefined && after > naturalKeyHash ? after : naturalKeyHash;
  }

  /**
   * The folders, calendars, address books and lists: those that we made go while they are empty, and of the others that are, somebody is asked. Each costs a question or
   * two, and a large account has more of them than a run has time for. So the next run goes on where this one was (`StartOverSoFar.looking`).
   */
  async #removePlaces(domain: DiscoveryDomain, target: unknown, collections: readonly CollectionOfStartOver[]): Promise<void> {
    if (!hasPlaces(target)) return;
    const { ledger, tenantId, mappingId } = this.#deps;
    const ours = () => ledger.placesMade!(tenantId, mappingId, domain);
    const begun = this.#soFar.looking?.domain === domain ? this.#soFar.looking : undefined;
    let { stayed, asked, looked } = begun ?? { stayed: 0, asked: 0, looked: 0 };
    const there = new Map(begun?.there.map((one) => [one.targetId, one]));
    const empty = new Set(begun?.empty);
    const anotherByNow = new Map(begun?.wasCalled);
    let notedAt = Date.now();
    const noteHowFar = async (): Promise<void> => {
      this.#soFar = { ...this.#soFar, looking: { domain, stayed, asked, there: [...there.values()], looked, empty: [...empty], wasCalled: [...anotherByNow] } };
      this.#hasNewNames = true;
      await this.#note();
      notedAt = Date.now();
    };
    const mayGoOn = async (): Promise<void> => {
      if (Date.now() >= this.#until || Date.now() - notedAt >= NOTE_THE_PLACES_EVERY_MS) await noteHowFar();
      await this.mayGoOn();
    };

    for (const place of (await ours()).slice(stayed)) {
      await mayGoOn();
      const became = await this.#removePlace(domain, target, place);
      if (became === 'stays') stayed += 1;
      if (became === 'another_one') anotherByNow.set(place.targetId, place.name);
    }
    const thatStayed = await ours();
    const wasCalled = new Map([...anotherByNow, ...thatStayed.map(({ targetId, name }) => [targetId, name] as const)]);
    // With those of ours that stayed: one that holds nothing but such a place is empty once that one went.
    if (asked === 0) for (const one of thatStayed) there.set(one.targetId, one);
    for (const { place, homes } of collections.slice(asked)) {
      await mayGoOn();
      const found = await target.placesOf(place, homes).catch((err: unknown) => {
        log.warn(`[start-over] ${domain}: a place could not be looked for, so nobody is asked about it: ${withoutWhatIsTheirs(err, [place.path, place.name, ...(homes ?? [])])}`);
        return [];
      });
      // One of ours that its owner gave another name is theirs by now, and nothing in the old account is called that.
      for (const one of found) if (!hasAnotherName(one.name, wasCalled.get(one.targetId))) there.set(one.targetId, one);
      asked += 1;
    }
    const deepestFirst = [...there.values()].sort((a, b) => b.depth - a.depth);
    for (const { targetId, name } of deepestFirst.slice(looked)) {
      await mayGoOn();
      const look = await target.removePlace(targetId, { onlyLook: true }).catch((err: unknown) => {
        log.warn(`[start-over] ${domain}: nobody could look into ${inTheLog(name)}, so nobody is asked about it: ${withoutWhatIsTheirs(err, [targetId, name])}`);
        return undefined;
      });
      looked += 1;
      const isEmptyOnceThoseWent = look !== undefined && 'stays' in look && look.stays === 'not_empty' && look.onlyPlaces?.every((id) => empty.has(id)) === true;
      if (isEmptyOnceThoseWent || (look !== undefined && 'removed' in look)) empty.add(targetId);
    }

    // The deepest of them first here as well: so each that is asked about has all in it asked about before it, and can go once those went.
    const its = deepestFirst.filter(({ targetId }) => empty.has(targetId)).map(({ targetId, name }) => ({ domain, id: targetId, name }));
    const { removed = 0, asked: before = [] } = this.#soFar.places ?? {};
    const ofOthers = before.filter((one) => one.domain !== domain);
    let room = THEY_FIT_IN_ONE_ANSWER - ofOthers.reduce((sum, one) => sum + inAnAnswer(one), 0);
    const doNotFit = its.findIndex((one) => (room -= inAnAnswer(one)) < 0);
    const isAsked = its.slice(0, Math.min(PLACES_ASKED_AT_MOST, doNotFit === -1 ? its.length : doNotFit));
    this.#soFar = { ...this.#soFar, places: { removed, asked: [...ofOthers, ...isAsked] } };
    await noteHowFar();
    // Only then is this kind through. A run that is killed in between says the same once more.
    const { looking: _through, ...rest } = this.#with(domain, { ...this.#kind(domain), morePlaces: its.length - isAsked.length });
    this.#soFar = rest;
    this.#hasNewNames = true;
    await this.#note();
  }

  /** AND AFTER ITS END: of the places that were asked about, those that somebody ticked. Each goes only while it is empty, as the others did. And each is tried once. */
  async removeWhatTheyTicked(): Promise<void> {
    this.#soFar = (await startOverRemoved(this.#of, this.#order))!;
    const asked = this.#soFar.places?.asked ?? [];
    const which = this.#order.places!.which.flatMap((n) => asked[n] ?? []);
    const before = this.#soFar.places?.tried ?? 0;
    const left = this.#order.kinds.flatMap((domain) => which.filter((one) => one.domain === domain)).slice(before);
    for (const domain of this.#order.kinds) {
      const its = left.filter((one) => one.domain === domain);
      if (its.length === 0) continue;
      await this.#opened(domain, async ({ target }) => {
        for (const { id, name } of its) {
          await this.mayGoOn();
          const became = hasPlaces(target) ? await this.#removePlace(domain, target, { targetId: id, name }) : 'stays';
          if (became === 'is_gone') this.went += 1;
          else this.stayed += 1;
          this.#soFar = { ...this.#soFar, places: { removed: 0, ...this.#soFar.places, tried: before + this.went + this.stayed } };
          await this.#note();
        }
      });
    }
    this.#soFar = this.#withAnswer();
    await this.#note();
  }

  /** One as it was written down when it was made, or as somebody was told of it who said that it may go. What has its id or its path by now and is another one stays. */
  async #removePlace(
    domain: DiscoveryDomain,
    target: TargetPlaces,
    { targetId, ...was }: Pick<PlaceMade, 'targetId' | 'name' | 'madeAs'>,
  ): Promise<'is_gone' | 'another_one' | 'stays'> {
    const { ledger, tenantId, mappingId } = this.#deps;
    const came = await target.removePlace(targetId, { was }).catch((err: unknown) => {
      log.warn(`[start-over] ${domain}: ${inTheLog(was.name)} could not be removed, so it stays: ${withoutWhatIsTheirs(err, [targetId, was.name])}`);
      return undefined;
    });
    if (came === undefined || ('stays' in came && came.stays !== 'gone' && came.stays !== 'another_one')) return 'stays';
    // Ours is not there any more. What is there instead is asked about like any other, where it goes by a name of the old account.
    await ledger.forgetPlaceMade!(tenantId, mappingId, domain, targetId);
    if (!('removed' in came)) return came.stays === 'gone' ? 'is_gone' : 'another_one';
    this.#soFar = { ...this.#soFar, places: { ...this.#soFar.places, removed: (this.#soFar.places?.removed ?? 0) + 1 } };
    await this.#note();
    return 'is_gone';
  }
}

/** Of the rows that were asked about, how many the old account does not have any more, and how many of all are from after a moment. */
interface MissingThere {
  readonly ours: number;
  readonly missing: number;
  readonly newer: number;
}
/** Whether that is too much, of all that was copied: those, and what `went` and has no row any more. */
function isTooMuch({ ours, missing }: MissingThere, went: number): boolean {
  const copied = ours + went;
  return copied >= MASS_DELETION_MIN_ITEMS && missing / copied > MASS_DELETION_FRACTION;
}
/** What a removal begins with: what an order before it took out, as its count found it. */
const whatWentBefore = (counted: StartOverSoFar | undefined): StartOverSoFar['kinds'] =>
  Object.fromEntries(
    Object.entries(counted?.kinds ?? {}).flatMap(([domain, { wentBefore: before }]) => (before === undefined ? [] : [[domain, { goes: 0, alreadyGone: 0, stays: {}, wentBefore: before }]])),
  );

/** A whole address, or a path with more than one step in it, or whose mail it is. */
const AN_ADDRESS = /(?:[a-z][a-z0-9+.-]*:\/\/|\/(?=[^\s/]+\/))(?:\[name left out\]|[^\s"'<>])+|(?<![^\s<>"'(),;:@[\]])[^\s<>"'(),;:@[\]]+@[^\s<>"'(),;:@[\]]+/gi;
/**
 * An error's words for the operator's log, without what is theirs. A line of this feature is about what somebody is throwing away, and what a server says can hold any of it:
 * the whole address of a folder, with the login in it and each folder on the way. So beside the names that it is about, and each part of them, every
 * address goes. What the server answered stays.
 */
export const withoutWhatIsTheirs = (err: unknown, names: ReadonlyArray<string | undefined> = []): string =>
  withoutNames(loggableWords(aboutThese(err, names)), names.flatMap((name) => name?.split('/') ?? [])).replace(AN_ADDRESS, '[address left out]');

/** What a person calls it, for the page. */
function nameOf(row: LedgerRecord): string {
  const name = nameOnRow({ ...row, domain: row.itemType });
  // Without a name of its own, the folder says at least where it is.
  const folder = folderOnRow({ domain: row.itemType, collection: row.collection ?? '', naturalKey: row.naturalKey });
  return [folder, name].filter((one) => one !== undefined && one !== '').join(' / ');
}

/** Which were counted as staying, and why, by the first signs of their keys. */
function whoWasToldToStay(counted: StartOverSoFar, domain: DiscoveryDomain): (row: LedgerRecord) => WhyItStays | undefined {
  const told = new Map<string, WhyItStays>();
  for (const why of WHY_IT_STAYS) {
    const signs = counted.staying?.[domain]?.[why] ?? '';
    for (let at = 0; at < signs.length; at += SIGNS_OF_A_KEY) told.set(signs.slice(at, at + SIGNS_OF_A_KEY), why);
  }
  return ({ naturalKeyHash }) => told.get(naturalKeyHash.slice(0, SIGNS_OF_A_KEY));
}

type Sending = NonNullable<StartOverSoFar['sending']>;
const pause = (ms: number): Promise<void> => new Promise((resolve) => void setTimeout(resolve, ms));

/** Written by us, and there as far as the books know. Of any other row the count has said all that there is to say. */
const isACopyOfOurs = ({ status, targetId }: LedgerRecord): boolean => (status === 'copied' || status === 'updated') && targetId !== '';

/** What a removal knows of the count. */
interface AsItWasCounted {
  /** Why this row was told to stay, or undefined. */
  readonly toldToStay: (row: LedgerRecord) => WhyItStays | undefined;
  /** Whether its copy was gone from the new account when it was counted. */
  readonly wasGone: (row: LedgerRecord) => boolean;
}

const asItWasCounted = (counted: StartOverSoFar, domain: DiscoveryDomain): AsItWasCounted => ({ toldToStay: whoWasToldToStay(counted, domain), wasGone: whoWasGone(counted, domain) });

/** Keys as `StartOverSoFar.gone` has them. They are added in their order, and what goes in between ends a run. */
class RunsOfKeys {
  readonly #runs: string[] = [];
  #from = '';
  #to = '';
  add({ naturalKeyHash }: LedgerRecord): void {
    this.#to = naturalKeyHash.slice(0, SIGNS_OF_A_KEY);
    this.#from ||= this.#to;
  }
  ends(): void {
    if (this.#from !== '') this.#runs.push(this.#from === this.#to ? this.#from : `${this.#from}-${this.#to}`);
    [this.#from, this.#to] = ['', ''];
  }
  /** These, after the ones before them. */
  after(before = ''): string {
    this.ends();
    return [...(before === '' ? [] : [before]), ...this.#runs].join(',');
  }
}

/** Which were gone when they were counted. In one of the runs can lie a row that was told to stay as well, and that one is asked before this. */
function whoWasGone(counted: StartOverSoFar, domain: DiscoveryDomain): (row: LedgerRecord) => boolean {
  const runs = (counted.gone?.[domain] ?? '').split(',').map((run) => run.split('-'));
  return ({ naturalKeyHash }) => {
    const key = naturalKeyHash.slice(0, SIGNS_OF_A_KEY);
    // The last run that does not begin after it.
    let [low, high] = [0, runs.length];
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (runs[middle]![0]! <= key) low = middle + 1;
      else high = middle;
    }
    const run = runs[low - 1];
    return run !== undefined && run[0] !== '' && key <= (run[1] ?? run[0]!);
  };
}

async function sideBySide<One, Its>(all: ReadonlyArray<One>, atOnce: number, ask: (one: One) => Promise<Its>): Promise<Its[]> {
  const answers: Its[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(atOnce, all.length) }, async () => {
      for (let n = next++; n < all.length; n = next++) answers[n] = await ask(all[n]!);
    }),
  );
  return answers;
}
