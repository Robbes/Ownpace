// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Generalized domain sync loop - mirrors the proven reconcile.ts pattern.
 * 
 * This is NOT a generic item type abstraction. Each wrapper operates on REAL
 * domain-typed sources/targets (CalendarSource/CalendarTargetWriter, etc.).
 * The abstraction is at the function level, parameterizing the loop with
 * domain-specific injected functions.
 */

import { sided, failureSideOf, OurBooksRefused } from './failure-side.ts';
import { categoryOfAnAccountsFailure, networkIfAway } from './an-accounts-failure.ts';
import { categoryOfWhatThrew } from './our-database-fault.ts';
import { copyIsAnothersToo, furtherCopies, hasACopy, LEFT_ITS_PLACE, liesElsewhere, whichOneMoved } from './further-places.ts';
import { endFailuresOfWhatIsGone, endFailuresOfWhatLeft } from './failures-that-are-over.ts';
import { KeysSeenAlive } from './keys-seen-alive.ts';
import { keyBeside, LeftBehindFiles } from './left-behind-files.ts';
import { anotherHasItsPlace, CopiesByPlace } from './two-names-in-one.ts';
import { WhatLeftMeanwhile } from './what-left-meanwhile.ts';
import {
  mapWithConcurrency,
  MAX_ITEM_ATTEMPTS,
  isDecisionError,
  isOnlyAboutSome,
  statedFailureCategoryOf,
  type FormerName,
  asItsRowHasIt,
  isAnotherFile,
  type Ledger,
  type LedgerRecord,
  type WhatStandsThere,
  type ItemFailure,
  type ItemMove,
  type ItemDeletion,
  DELETION_CONFIRMATIONS,
  isAlsoElsewhere,
  isGeneratedMessageId,
  namesAskedUntilKey,
  oldMovesAskedKey,
  hasPlaces,
  ownCursorKey,
  sharedPlaceKey,
  FILES_WERE_SWITCHED_BACK_KEY,
  sinceTheSwitchKey,
  placeKeyHash,
  removedFileKeyHash,
  EARLIER_IN_THE_BIN_KEY,
  type CursorStore,
  type UpsertResult,
  type UpsertOptions,
  type TenantId,
  type MappingId,
  DEFAULT_CONCURRENCY,
  addressDigestDue,
  guardsAnAddressRewrite,
  boundDisplayName,
  keylessItemHash,
  type AddressChangesCounted,
  type UnreadableItem,
} from '@openmig/shared';
import { log, isLevelEnabled, type DiscardedListing, type PassMetrics } from '@openmig/shared';
import { scannedNothing, type ScannedNothing } from '@openmig/shared';
import { faultOnOurSide, isOnlyReadBetter, newAppEvent, newReference, recordAppEvent } from '@openmig/shared';
import { aboutThese, inTheLog, namesOf, loggableWords, withoutNames } from '@openmig/shared';
import { classifyFailure, isAboutOneFolder, isOurApplicationRefused, withFailureCategory, type FailureCategory, type FailureSide, type UnreadCollection } from '@openmig/shared';
import type {
  BudgetPause,
  ByteBudgetState,
  DeadlinePause,
  DownloadMeter,
  HaltPause,
  PassClock,
} from '@openmig/shared';
import { HALT_IN_WORDS, PASS_REREAD_EVERY_MS } from '@openmig/shared';
import type { DiscoveryDomain } from '@openmig/shared';
import { windowCursorKey, type ListOptions, type SyncCursor } from '@openmig/shared';
import {
  isNoKeywordChange,
  keywordCursorKey,
  keywordDifference,
  keywordsOfVersion,
  wholeKeywordSet,
  type KeywordChange,
  type KeywordsPatched,
} from '@openmig/shared';

export type { PassMetrics, UnreadCollection };

/**
 * Consecutive item failures that stop the pass.
 *
 * Per-item isolation must not become "grind through 50 000 items with an
 * expired token". A systemic fault fails everything identically, so a run of
 * failures with no success between them is the cheapest available signal that
 * the problem is the connection, not the items — and stopping keeps the
 * failure queue readable and the ledger clean.
 *
 * 25 is comfortably above any plausible cluster of genuinely bad items in a
 * healthy corpus, and small enough that a dead target costs seconds rather
 * than the whole pass.
 */
const ABORT_AFTER_CONSECUTIVE_FAILURES = 25;

/**
 * How many of a collection's items the ledger is asked about at once, ahead of
 * the pass reaching them (2026-09-29; `ledgerReadAhead` below says why).
 *
 * Larger than any concurrency a pass runs at, which the read-ahead relies on:
 * items are taken in order, so the items in flight lie in the current window
 * or the one before it. Small enough that one statement stays small (500 keys
 * of 64 characters) and that a window's rows are read at most minutes before
 * the pass acts on them.
 */
export const LEDGER_READ_AHEAD = 500;

/**
 * How many collections in a row may fail to list before the pass reads the
 * failure as the SOURCE's rather than one folder's, and ends as it always did
 * (2026-09-29; 0055 T3 (e), the owner's "2a").
 *
 * One folder that will not list is skipped and named (`unreadCollections`).
 * An expired credential, a source that is down or a network that is gone fails
 * every folder alike, and skipping each of them would turn "reconnect" into a
 * list of folder notes. Three in a row is past any plausible run of bad
 * folders, and the source's own retries have already been spent on each. A
 * pass whose every listing failed ends the same way, however few there were.
 */
export const ABORT_AFTER_CONSECUTIVE_UNREAD_COLLECTIONS = 3;

/**
 * The failures that are the CONNECTION's rather than a folder's, which end
 * the pass at the first collection they reach instead of being skipped.
 *
 * A credential that has expired fails every folder alike, and its way out is
 * "reconnect", which a list of folder notes would hide. A source that asked
 * us to slow down, or whose day's allowance is spent, has already been waited
 * on as long as its limiter may, and asking about the next folder at once is
 * what it asked us not to do (hard rule 4). A network error is left to the
 * run of three: a timeout can be one very large folder's.
 */
const ENDS_THE_PASS_AT_ONCE: ReadonlySet<FailureCategory> = new Set([
  'auth_expired',
  'rate_limited',
  'quota_exceeded',
]);

/**
 * Whether what was thrown is the CONNECTION's failure, by its category. A
 * provider that refuses this service's own application is one too: it refuses
 * it for every folder alike, and only we can mend it (`our-application-refused.ts`).
 */
const isTheConnections = (thrown: unknown, category: FailureCategory): boolean =>
  ENDS_THE_PASS_AT_ONCE.has(category) || isOurApplicationRefused(thrown);

/**
 * THE ITEMS AHEAD, ASKED ABOUT A WINDOW AT A TIME (2026-09-29).
 *
 * The pass asks the ledger about every item it lists, and a source with no
 * change feed (Dropbox) lists every item it holds on every pass, the ones
 * already copied included. On a managed stack each `find` is a transaction of
 * its own, so that walk cost a round trip per item: on the owner's Dropbox,
 * the first new file came 2.1, 2.6, 3.1 and 3.8 minutes into four successive
 * passes, about 11 ms for each file already copied, and it would have grown to
 * about 11 minutes of every pass by the end of the first copy, and stayed there.
 *
 * So when the ledger can answer for many keys at once (`Ledger.findMany`),
 * the first item of each window of `size` asks for the whole window, and the
 * others wait on that answer. The answer is a HINT, and only one use is made
 * of it: an item it shows as a quiet skip (`quietSkip`) is skipped on its
 * word. Every other item, including one it shows no row for, is asked about on
 * its own as before, so every write this loop makes is still decided on a row
 * read just before it.
 *
 * A window that cannot be read is no window: its items are asked about one at
 * a time, and the log says why, under the pass's `domain`. An item from a
 * window the pass has already left (items are taken in order, so only a caller
 * out of order could ask) gets no hint rather than a second read of that
 * window.
 */
export function ledgerReadAhead<Item>(
  items: ReadonlyArray<Item>,
  keyOf: (item: Item) => string | undefined,
  read: (keys: ReadonlyArray<string>) => Promise<ReadonlyMap<string, LedgerRecord>>,
  domain: string,
  size: number = LEDGER_READ_AHEAD,
): { get(index: number, key: string): Promise<LedgerRecord | undefined> } {
  let current: { readonly window: number; readonly rows: Promise<ReadonlyMap<string, LedgerRecord> | undefined> } | undefined;
  const load = (window: number): Promise<ReadonlyMap<string, LedgerRecord> | undefined> => {
    const keys: string[] = [];
    for (const item of items.slice(window * size, (window + 1) * size)) {
      const key = keyOf(item);
      if (key !== undefined) keys.push(key);
    }
    return read(keys).catch((err: unknown) => {
      log.warn(
        `[sync] ${domain}: ${keys.length} items could not be asked about at once, so each is asked ` +
          `about on its own: ${loggableWords(err)}`,
      );
      return undefined;
    });
  };
  return {
    get(index, key) {
      const window = Math.floor(index / size);
      if (current === undefined || window > current.window) current = { window, rows: load(window) };
      if (window !== current.window) return Promise.resolve(undefined);
      return current.rows.then((rows) => rows?.get(key));
    },
  };
}

/**
 * Of the files that an earlier release found in the new account without a look at them (0058 T23), how many a pass asks about, and
 * how many it reads there to tell. The rest waits for the next pass.
 */
const NAMES_LOOKED_AT_IN_A_PASS = 1000;
const NAMES_READ_IN_A_PASS = 200;

/**
 * True when a row read ahead may decide this item alone: the item is already
 * copied, unchanged, where it was, and nothing about it waits to be written
 * down. Exactly the rows on which the loop below does nothing but count a skip:
 * no absence or reported deletion to clear, no recorded move to close, and
 * `classifyKnownItem` says `skip`. Anything else is asked about afresh.
 */
export function quietSkip(
  row: LedgerRecord,
  sourceVersion: string | undefined,
  collection: string,
  addressDigestNow?: string | null,
): boolean {
  return (
    !row.absentPasses &&
    row.deletionReportedAt === undefined &&
    row.deletionTrashedAt === undefined &&
    row.movedToCollection === undefined &&
    // Not copied, for another file had its name there: that name may be free by now (0058 T23).
    typeof row.nameTaken !== 'string' &&
    // A copy marked as waiting for an address change (0168 S3) is asked about
    // afresh: the mark may have to go, now that the table says otherwise.
    (addressDigestNow === undefined || (row.addressDigestDue ?? null) === null) &&
    classifyKnownItem(row, sourceVersion, collection, addressDigestNow) === 'skip'
  );
}

/**
 * Wall-clock breakdown of one domain pass.
 *
 * ALWAYS COLLECTED, printed only at LOG_LEVEL=debug. It was collected only at
 * debug when it was purely a diagnostic; telemetry changed that — §19 wants
 * throughput on a dashboard, and a number that exists only when someone has
 * already suspected a problem is not a dashboard, it is a debugger.
 *
 * The cost of collecting is two `performance.now()` calls per phase per item:
 * tens of nanoseconds against per-item work measured in hundreds of
 * MILLIseconds. Measured on a real corpus that is ~16 microseconds across 1582
 * files. Gating it was over-cautious.
 *
 * Three rounds of reasoning from run logs produced two confident wrong answers
 * about where the file domain's time goes (a container-network theory and an
 * eager-decode theory, both measured and both dead). The logs cannot settle it
 * because they report only the total.
 *
 * A CPU profile would not settle it either: if the time is spent AWAITING a
 * socket, `--cpu-prof` shows an idle process. What is needed is wall time per
 * phase, plus one derived number:
 *
 *   overlap = (sum of all phases) / (domain wall time)
 *
 * With `concurrency: 4`, overlap should approach 4. If it comes back near 1,
 * the pass is effectively serial no matter what the pool says, and THAT is the
 * bug — not any individual phase being slow.
 *
 * Costs one level check per domain pass when debug is off, so a production run
 * pays nothing. This used to be its own OPENMIG_PHASE_TIMING env var — a
 * bespoke switch invented because there was no level to hang it on. Now there
 * is one, and a second mechanism for "show me more" is worse than none.
 */
interface PhaseTiming {
  fetchMs: number;
  upsertMs: number;
  ledgerReadMs: number;
  ledgerWriteMs: number;
  hashMs: number;
  /**
   * THE WORK DONE PER COLLECTION, which had no clock (2026-09-28): a Dropbox
   * pass copied nothing for 40 of its 50 minutes and nothing said where they
   * went. Wall time, since collections are taken one after another.
   */
  listCollectionsMs: number;
  collectionSetupMs: number;
  collectionListingMs: number;
  collectionsOpened: number;
  /** `Date.now()` at the first write that created or updated an item. */
  firstWriteAt?: number;
  startedAt: number;
}

function startPhaseTiming(): PhaseTiming {
  return {
    fetchMs: 0,
    upsertMs: 0,
    ledgerReadMs: 0,
    ledgerWriteMs: 0,
    hashMs: 0,
    listCollectionsMs: 0,
    collectionSetupMs: 0,
    collectionListingMs: 0,
    collectionsOpened: 0,
    startedAt: Date.now(),
  };
}

/** Time `fn` into `bucket` when timing is on; call it untouched when off. */
async function timed<T>(
  phases: PhaseTiming,
  bucket:
    | 'fetchMs'
    | 'upsertMs'
    | 'ledgerReadMs'
    | 'ledgerWriteMs'
    | 'hashMs'
    | 'listCollectionsMs'
    | 'collectionSetupMs'
    | 'collectionListingMs',
  fn: () => Promise<T>,
): Promise<T> {
  const t0 = performance.now();
  try {
    return await fn();
  } finally {
    phases[bucket] += performance.now() - t0;
  }
}

/** The address table's counts a pass carries in its metrics (workplan 0168 S5), when it had a table. */
interface AddressCounts {
  readonly addressChanged: number;
  readonly addressChangesWaiting: number;
  readonly addressChangesUnguarded: number;
  readonly addressChangesLeft?: number;
  readonly addressChangesCarried?: number;
}

function summarise(phases: PhaseTiming, scanned: number, address?: AddressCounts): PassMetrics {
  const wallMs = Math.max(Date.now() - phases.startedAt, 1);
  const busy =
    phases.fetchMs + phases.upsertMs + phases.ledgerReadMs + phases.ledgerWriteMs + phases.hashMs;
  return {
    items: scanned,
    wallMs,
    sourceFetchMs: phases.fetchMs,
    targetWriteMs: phases.upsertMs,
    ledgerMs: phases.ledgerReadMs + phases.ledgerWriteMs,
    hashMs: phases.hashMs,
    overlap: busy / wallMs,
    listCollectionsMs: phases.listCollectionsMs,
    collectionSetupMs: phases.collectionSetupMs,
    collectionListingMs: phases.collectionListingMs,
    collectionsOpened: phases.collectionsOpened,
    ...(phases.firstWriteAt !== undefined ? { firstWriteAfterMs: phases.firstWriteAt - phases.startedAt } : {}),
    // The address table's counts, so a data type's `lastPass` says them in
    // both editions (workplan 0168 S5): the migration page offers the press
    // on `addressChangesWaiting`. Only a pass that had a table says any.
    ...(address ?? {}),
  };
}

function reportPhases(phases: PhaseTiming, domain: string, scanned: number): void {
  if (!isLevelEnabled('debug')) return;
  const wallMs = Date.now() - phases.startedAt;
  const busy = phases.fetchMs + phases.upsertMs + phases.ledgerReadMs + phases.ledgerWriteMs + phases.hashMs;
  const per = (ms: number) => (scanned ? (ms / scanned).toFixed(1) : '0');
  log.debug(
    `[timing] ${domain}: ${scanned} items in ${(wallMs / 1000).toFixed(1)}s | ` +
      `source-fetch ${(phases.fetchMs / 1000).toFixed(1)}s (${per(phases.fetchMs)}ms/item) | ` +
      // Two decimals, not one. The e2e gate reads this to decide whether a
      // pass did enough writing for its overlap to mean anything, and its
      // floor is 0.1s — at one decimal a 115 ms pass prints as `0.1s` and the
      // boundary case is literally unrepresentable. It cost a red run.
      `target-write ${(phases.upsertMs / 1000).toFixed(2)}s (${per(phases.upsertMs)}ms/item) | ` +
      `ledger-read ${(phases.ledgerReadMs / 1000).toFixed(1)}s | ` +
      `ledger-write ${(phases.ledgerWriteMs / 1000).toFixed(1)}s | ` +
      `hash ${(phases.hashMs / 1000).toFixed(1)}s | ` +
      `collections: list ${(phases.listCollectionsMs / 1000).toFixed(1)}s, ` +
      `${phases.collectionsOpened} opened, set up ${(phases.collectionSetupMs / 1000).toFixed(1)}s, ` +
      `listed ${(phases.collectionListingMs / 1000).toFixed(1)}s | ` +
      `first write ${phases.firstWriteAt === undefined ? 'none' : `${((phases.firstWriteAt - phases.startedAt) / 1000).toFixed(1)}s in`} | ` +
      // The number that matters most: how much work was actually in flight at
      // once. Near `concurrency` means the pool is working and some phase is
      // genuinely slow; near 1 means we are serial and the pool is a lie.
      `overlap ${(busy / Math.max(wallMs, 1)).toFixed(2)}x`,
  );
}

/**
 * A stop the loop asked for, as opposed to an item that failed.
 *
 * Per-item isolation catches everything a single item can throw, which would
 * otherwise also swallow the two deliberate aborts: the `onCollision: 'fail'`
 * policy, and the systemic-failure tripwire. Both mean "end this pass", and
 * both would silently become a failure counter without a way to tell them
 * apart from a bad item.
 */
export class PassAbortError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'PassAbortError';
  }
}

/** Minimal folder interface - all domain folders have at least a path. */
export interface FolderLike {
  readonly path?: string;
  readonly name?: string;
}

/**
 * The collection path a folder's items are recorded under: its path, else its
 * name, else `'/'` for the root (why the root is never `''` is said where the
 * pass uses it). One rule, because the pass needs it twice: for a folder it
 * lists, and for one it stopped before reaching. And starting over needs it, to
 * find the folder of a row again (`what-the-old-account-holds.ts`).
 */
export function collectionPathOf(folder: FolderLike): string {
  return folder.path ? folder.path : folder.name ? folder.name : '/';
}

/** What to do about an item the ledger already has. See `classifyKnownItem`. */
export type KnownItemAction =
  /** Nothing to do — the copy is current, or we cannot tell that it isn't. */
  | 'skip'
  /** Unchanged, but the ledger had no version yet; store one for next time. */
  | 'record-version'
  /** The source changed and we own the target copy: rewrite it. */
  | 'rewrite'
  /**
   * The source did not change, but the address table it would be written
   * under did (ADR-0055; workplan 0168 §3.3): rewrite it, as `rewrite` does,
   * except past the data type's cutover, where only a person's press lets it
   * through (D5).
   */
  | 'rewrite-addresses'
  /**
   * The copy was removed because the item RELOCATED, and something is at the
   * old key again. Copy it: see `classifyKnownItem` for why this is not the
   * same as a deletion tombstone.
   */
  | 'relocated-away'
  /** The source changed but the target copy is the CUSTOMER'S: leave it. */
  | 'leave-adopted'
  /**
   * The source lists it in a different collection from the one we copied it
   * into. Neither copied nor deleted — reported, and left for the owner.
   */
  | 'moved'
  /** A previous attempt failed and it is still worth trying again. */
  | 'retry-failed'
  /** Attempts are exhausted; it is waiting on an owner decision. */
  | 'needs-decision'
  /** The owner decided to migrate without it. Terminal. */
  | 'left-behind'
  /**
   * We REMOVED this item's copy from the target, on the owner's decision, and
   * the source is listing it again. Terminal, and reported.
   */
  | 'tombstoned';

/**
 * Decide what a later pass owes an item the ledger already knows.
 *
 * Split out and exported because this is the whole safety argument for update
 * propagation, and it is worth being able to test directly rather than through
 * a live DAV server. Hard rule 2 says never auto-overwrite on the target; §11.1
 * says the source is authoritative for content. Both are true, and the line
 * between them runs exactly here.
 *
 * The rules, in the order they are applied:
 *
 * 1. **No source version → skip.** A source that reports no version (mail:
 *    messages are immutable, so there is nothing to report) gets exactly the
 *    behaviour it had before this existed. Never guess at change.
 * 2. **No recorded version → record it, do not rewrite.** Every row written
 *    before migration 0020 is in this state. Rewriting them would re-copy an
 *    entire corpus on first upgrade to prove nothing; instead the version is
 *    recorded so the NEXT change is caught.
 * 3. **Versions equal → skip.** The common case, and the one that keeps a
 *    steady-state pass cheap: no fetch, no write.
 * 4. **Versions differ, and the item was ADOPTED → leave it.** Adopted means
 *    the destination already held this item and we never wrote it. Those bytes
 *    are the customer's, not ours, and hard rule 2 is absolute about them. The
 *    caller counts these so they are visible rather than silent.
 * 5. **Versions differ, and we copied it → rewrite.** The only case that
 *    overwrites anything, and it only ever overwrites bytes this tool put
 *    there itself.
 *
 * Ahead of all of those sit the states where the item was never copied at all
 * — `failed` and `left_behind` — because for those the version question does
 * not arise. See the top of the function.
 *
 * Between the two groups sits the TOPOLOGY question: the source may still hold
 * this exact item, unchanged, but somewhere else. That is `'moved'`, and it
 * outranks every version rule below it because §11.1 splits authority — the
 * source owns an item's CONTENT, the owner owns its PLACE — and a rewrite
 * would answer the content question while silently ignoring the other one.
 */
export function classifyKnownItem(
  known: Pick<
    LedgerRecord,
    | 'sourceVersion'
    | 'status'
    | 'attemptCount'
    | 'parkedAt'
    | 'collection'
    | 'movedToNaturalKeyHash'
    | 'addressDigest'
  >,
  sourceVersion: string | undefined,
  /**
   * The source collection the item is listed in NOW.
   *
   * Optional so the many call sites that predate move detection keep their
   * exact behaviour: with nothing to compare against there is no move.
   */
  collection?: string,
  /**
   * The digest of the address table the item would be written under NOW
   * (the digest the contact and calendar wrappers compute; ADR-0055), null when the table would
   * change nothing in it. Undefined when the pass has no table to say
   * anything with: mail, files, a ledger without one. Then nothing changes.
   */
  addressDigestNow?: string | null,
): KnownItemAction {
  // FAILURE STATES FIRST. A row is not proof the item was migrated — it is only
  // proof we have seen the item, and these three states mean we have NOT copied
  // it. Treating them as "already done" is what made a failed item permanently
  // invisible: it was recorded `failed`, and every later pass found the row on
  // the fast-path and skipped it, so the item was never retried and never
  // reported. Silent data loss with a green count next to it.
  if (known.status === 'left_behind') return 'left-behind';
  // A NAME THE DOCUMENT HAD UNDER ANOTHER EXPORT POLICY, listed again (0042 T8
  // (b)). A row is superseded only while its name is not listed, so seeing the
  // name again means the policy was switched back and it is a current name.
  // Nothing was ever copied under it, so it is tried like a failure with
  // attempts left. A skip would be the permanent silence these states exist to
  // prevent.
  if (known.status === 'superseded') return 'retry-failed';
  // REMOVED ON PURPOSE, and the source is showing it again.
  //
  // Not re-copied, deliberately. Re-creating it would be the natural reading of
  // "the source is authoritative for content" — and it would silently
  // re-materialise data somebody deliberately had deleted. If that deletion was an
  // erasure request, restoring it is a compliance failure, and this code cannot
  // tell an erasure request from a change of mind. So the item is left alone and
  // the reappearance is reported, which is the one outcome that cannot be wrong in
  // a way nobody can undo.
  //
  // Ahead of every version rule because a tombstoned row has no meaningful version
  // question: there are no bytes on the target to compare against. Left to fall
  // through, it matched "versions equal → skip" and became invisible forever.
  if (known.status === 'tombstoned') {
    // TWO KINDS OF TOMBSTONE, and only one of them is an erasure.
    //
    // The rule above is about a DELETION applied on the owner's decision: this
    // code cannot tell a change of mind from an erasure request, so it refuses
    // to re-materialise the item and says so. That reasoning does not reach a
    // RELOCATION (ADR-0030). Nobody asked for anything to be erased there — the
    // item moved, its content is on the target under the new key, and the old
    // copy was removed as redundant. `movedToNaturalKeyHash` is what tells the
    // two apart, and it is set only by a relocation.
    //
    // Left undistinguished, the file domain's path key made this a quiet,
    // permanent loss: after a rename was applied, ANY file later occupying the
    // old path — a different file, with different content, that nobody deleted
    // — matched the tombstoned row and was never migrated, for the lifetime of
    // the mapping.
    return known.movedToNaturalKeyHash !== undefined ? 'relocated-away' : 'tombstoned';
  }
  if (known.status === 'failed') {
    // Parked BEFORE counted: a decision-class failure is parked on its first
    // attempt, so its count is 1 and the ceiling test alone would send it back
    // round the loop for four more pointless passes against a policy that
    // answers the same way every time. Since migration 0046 the park is its
    // own fact rather than a number written into the counter.
    if (known.parkedAt !== undefined) return 'needs-decision';
    return (known.attemptCount ?? 0) >= MAX_ITEM_ATTEMPTS ? 'needs-decision' : 'retry-failed';
  }

  // TOPOLOGY BEFORE CONTENT. Both collections must be non-empty to compare:
  // every ledger row written before this change carries `''`, because nothing
  // ever populated the column, and reading that as "the empty-named folder"
  // would declare an entire migrated corpus moved on the first pass after
  // upgrading. Absent information is not evidence of change.
  if (
    collection !== undefined &&
    collection !== '' &&
    known.collection !== undefined &&
    known.collection !== '' &&
    known.collection !== collection
  ) {
    return 'moved';
  }

  // THE ADDRESS TABLE MOVED (ADR-0055; workplan 0168 §3.3). The copy was
  // written under other rows than the ones that decide it now: a row it names
  // came, went, or changed its new address. Ahead of the version rules,
  // because the source is unchanged and they would answer `skip`, so a new
  // row would reach nothing already copied. The source having changed too is
  // the same rewrite. Every rule a rewrite keeps holds: the write carries
  // `If-Match` (and without a version to send there is none, S1); a tombstone
  // was answered above and never reaches here.
  //
  // NOT FOR AN ADOPTED COPY (the review's N5). Its bytes are the customer's,
  // it records no digest, and its digest "moving" said nothing about the
  // source: answered `leave-adopted` here, it was counted as changed on the
  // source on every pass that listed it. The version rules below answer it
  // as they always did: left alone, and counted only when the source changed.
  if (
    addressDigestNow !== undefined &&
    known.status !== 'adopted' &&
    (known.addressDigest ?? null) !== addressDigestNow
  ) {
    if (
      sourceVersion !== undefined &&
      known.sourceVersion !== undefined &&
      known.sourceVersion !== sourceVersion &&
      !isOnlyReadBetter(known.sourceVersion, sourceVersion)
    ) {
      return 'rewrite';
    }
    return 'rewrite-addresses';
  }

  if (sourceVersion === undefined) return 'skip';
  if (known.sourceVersion === undefined) return 'record-version';
  if (known.sourceVersion === sourceVersion) return 'skip';
  // An item that its source read wrongly then and right now did not change there
  // (`isOnlyReadBetter`, 0058 T15). The copy the account had already was never ours, so
  // there is nothing to mend and nothing to tell.
  if (known.status === 'adopted') return isOnlyReadBetter(known.sourceVersion, sourceVersion) ? 'skip' : 'leave-adopted';
  return 'rewrite';
}

/**
 * True when the owner has already looked at THIS move and chosen to leave it.
 *
 * Per destination, not per item. Re-reporting a move somebody closed would make
 * the queue impossible to empty, and a queue that never empties is one people
 * stop reading — which is how a real divergence goes unnoticed among a hundred
 * already-decided ones. But a move somewhere NEW is a new arrangement, and
 * consent to the old one says nothing about it.
 */
function decided(
  row: {
    readonly movedToCollection?: string;
    readonly movedToNaturalKeyHash?: string;
    readonly moveAcknowledgedAt?: string;
  },
  to: string,
  toNaturalKeyHash?: string,
): boolean {
  return (
    row.movedToCollection === to &&
    // For a RELOCATION the destination is the KEY as much as the folder: a file
    // renamed twice inside one folder never changes collection, so comparing
    // the folder alone would treat a decision about the first name as consent
    // to a second nobody has seen (ADR-0030). Both are undefined for a
    // key-preserving move, where this compares equal and changes nothing.
    row.movedToNaturalKeyHash === toNaturalKeyHash &&
    row.moveAcknowledgedAt !== undefined
  );
}

/**
 * A key an item may have been recorded under before its key changed how it is
 * made, and the item as it was written under it (ADR-0020's amendment of
 * 2026-10-03; `legacyKeysFromRaw`).
 */
export interface LegacyKey {
  /** The key as the ledger holds it. */
  readonly naturalKeyHash: string;
  /** Its text, for the row, as `naturalKeyText` gives the current one. */
  readonly naturalKey: string;
  /** The item as it was written under that key: what is written, if it must be, and hashed. */
  readonly raw: unknown;
}

/**
 * Dependency bundle for a domain sync operation.
 * Domain-specific functions are injected to keep the loop generic.
 */
export interface DomainSyncDeps<Source, Target, Item, Folder extends FolderLike = FolderLike>
  extends PassClock {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly domain: DiscoveryDomain;
  readonly source: Source;
  readonly target: Target;
  readonly ledger: Ledger;
  readonly cursors?: CursorStore;
  readonly concurrency?: number;
  /**
   * Whether this collection's items are taken one at a time instead of
   * `concurrency` at once: large files that hold each other up
   * (`SlowFiles.slowTogether`, 0143 T4). Absent, none is.
   */
  readonly oneAtATime?: (items: readonly Item[]) => Promise<boolean>;
  /**
   * What the new account has where this item goes, by its own rule for names (0058 T19): the id it has
   * there. For a data type whose key is a name, and a target that counts some names as one. Asked of an
   * item that has no copy. Absent, a name is only itself.
   */
  readonly standsAt?: (item: Item) => Promise<string | undefined>;
  /**
   * Which file stands under a name, for the files whose name another file has there (0058 T23). Undefined where none does.
   * Throws where nobody says.
   */
  readonly whatStandsAt?: (naturalKey: string) => Promise<WhatStandsThere | undefined>;
  /**
   * The source endpoint's daily download meter (workplan 0090 T4). Absent
   * means no ceiling and no gate. When present, the pass reads it before
   * each fetch and STOPS at zero remaining — a scheduled pause
   * (`DomainSyncResult.budgetPause`): nothing fails, nothing retries, the
   * paused folder's cursor stays put, and the next pass continues by itself
   * once the window resets. Approaching a cap whose penalty is losing access
   * to your own live mail is a stop, not something to push through.
   */
  readonly downloadMeter?: DownloadMeter;
  /**
   * The source is a SNAPSHOT whose scope the person chose, not a scan of what
   * they have (`FileSource.snapshot`, workplan 0116 §5). Absence-counting is
   * then off for the whole pass: no ledger row is counted absent and no
   * path-keyed move or deletion is reported, whatever the listing looked
   * like. Reported removals and a bin, being positive evidence, still count.
   */
  readonly snapshot?: boolean;
  /**
   * The source lists only what a test migration's marker selects
   * (`SourceConnector.markedOnly`, workplan 0162 §4), carried here from the
   * source by the domain wrappers. Absent, nothing below changes.
   *
   * Three things follow, and only three. A collection is made on the target
   * when its first listed item is written, never on first sight, so a test
   * target receives the folders, labels and calendars that hold a marked item
   * and no others. An unexplained absence of a path-keyed item is not counted:
   * a file renamed out of the marker presents exactly as one deleted, and
   * losing the marker deletes nothing (§2 (f)), so it is neither drift nor,
   * two passes later, an inferred deletion. And a file in the bin whose copy
   * was made from a file the source still lists, under any name, is not read
   * as binned (`listedFileRefs`): a Dropbox rename leaves a tombstone at the
   * old path. A move between two marked names is still paired and reported, and a
   * removal the source reports or an item in its bin is read as for any
   * migration, against every item the source still lists, marked or set aside
   * (`unmarked`, `setAsideKeys`).
   */
  readonly markedOnly?: boolean;
  /**
   * A collection that holds every item the source has, again (Gmail's All
   * Mail): true for it, absent or false for every other. Listed LAST by its
   * source, so it yields only the items no other collection carried.
   *
   * An item it lists that the ledger already holds under ANOTHER collection is
   * left exactly as it is: not copied again, not reported as moved, and any
   * move already recorded for it is not cleared. The sighting says only that
   * the item exists, which every other collection already said. An item it
   * lists that nothing else carried is copied into it, as into any other.
   * Absent for every source but Gmail's.
   */
  readonly catchAll?: (folder: Folder) => boolean;
  /**
   * One item can be in several collections AT ONCE on this source (Gmail's
   * labels), so a sighting elsewhere in the same pass as a sighting where the
   * ledger has it is a second place, not a move: skipped, and never reported.
   * Absent for every source but Gmail's, where a second collection still
   * reads as a move, as it always did.
   */
  readonly severalPlacesAtOnce?: boolean;
  /**
   * An item that lies in two collections gets a copy in each (0092 T13 and T14, 2026-12-31):
   * mail, on a server that keeps a message once for every folder it lies in, and an
   * appointment in two calendars. So does a task in two lists (T18) and a contact in two address
   * books (T22). The first copy has the row an item always had, and each further one has a row of
   * its own (`LedgerRecord.placeOf`), so a row still speaks of one copy in one place.
   *
   * Absent for files, whose second folder is another file.
   */
  readonly furtherPlaces?: {
    /** Whether the collections of this account each hold items of their own; asked once they are listed. */
    readonly apart: () => boolean;
    /** Whether a listing from a cursor names all that left the collection (Graph's `@removed`). */
    readonly namesWhatLeft: () => boolean;
    /**
     * NO SECOND COPY WHERE THERE IS NO SECOND PLACE (0092 T22): contacts. Cirrux makes no other address
     * book than the one it has, so the contacts of all go in there, and one that is in two is one card.
     * With a row for each, nobody was asked about it once it was gone from both, and the two wrote over
     * each other. So it keeps its one row there, and is told as it was before there were further places.
     */
    readonly oneCopyInOnePlace?: true;
    /**
     * A collection that is there, and that this pass was asked to leave alone: a calendar left to
     * its owner. Nothing is concluded about it, so not that an item left it either.
     */
    readonly leftAlone?: (collection: string) => boolean;
    /**
     * A collection of what is still being written (0092 T16). An item copied from it that is elsewhere
     * now was sent since, and says something else than its copy: it did not move, and gets a copy of
     * its own there. Asked of every account, also of one whose items are in several places at once.
     */
    readonly drafts?: (collection: string) => boolean;
  };
  /**
   * Whether an item that has no copy yet is still being written, and waits for a later pass (0092
   * T19): `here` when it waits in this collection, whose cursor then stays, and `elsewhere` when
   * the collection it waits in is another one of this account. Mail's drafts only.
   */
  readonly stillBeingWritten?: (item: Item, folder: Folder) => 'here' | 'elsewhere' | undefined;
  /**
   * This pass reads a window, not the whole source (workplan 0170 §3.2).
   * Absent, nothing below changes.
   *
   * Five things follow, and only five. The listing is asked for `since`, and
   * every item it returns is checked with `holds`: what fails it is set aside
   * as a test marker sets an item aside (`unmarked`, `setAsideKeys`), never
   * copied, recorded or counted. Mail folders are taken Inbox, then Sent, then
   * the rest. No content cursor is read or written: a cursor stored after a
   * window listing would tell the next full pass that the older items had
   * been seen; a 90-day migration's pass (`only`) keeps its own under
   * `windowCursorKey`. Nothing is concluded from absence, since a window
   * listing is not a listing of the collection (`fullyEnumerated`): so an
   * item older than the window is never read as deleted. And the result says
   * whether the window is in (`DomainSyncResult.windowComplete`); the caller
   * decides what that means for the data type's completion.
   */
  readonly window?: {
    readonly since: Date;
    /** Whether the item is in the window, from its listing alone. */
    readonly holds: (item: Item) => boolean;
    /** A 90-day migration's pass (§3.1), rather than phase A of a migration of everything. */
    readonly only: boolean;
  };
  /** List folders on the source */
  readonly listFolders: () => Promise<ReadonlyArray<Folder>>;
  /** List items in a folder since a cursor */
  readonly listSince: (
    folder: Folder,
    cursor?: { readonly value: string },
    /** Only with a `window`: what the listing may leave out (`ListOptions`). */
    options?: ListOptions,
  ) => Promise<{
    items: ReadonlyArray<Item>;
    nextCursor: { readonly value: string };
    /**
     * Source refs the server REPORTED as removed on this poll.
     *
     * The one deletion signal in this product that is not an inference. RFC 6578
     * `sync-collection` answers an incremental CalDAV/CardDAV poll with the
     * changed objects and the removed ones, the latter as an href plus a 404 —
     * and both connectors have been issuing that REPORT and discarding this half
     * of the answer since they were written.
     *
     * Matched back to items through `Ledger.findBySourceRef`, because a removed
     * object has no body left to read a UID out of. Empty or absent means the
     * server reported none, which is NOT the same as "nothing was deleted": a
     * full listing has no removals to report, and a source that does not speak
     * sync-collection never fills this in at all.
     */
    removed?: ReadonlyArray<string>;
    /**
     * Items this read RETURNED that another collection's listing yields.
     *
     * A OneDrive folder's delta is its whole subtree, and each folder keeps
     * only its own files — so a folder holding nothing but subfolders answers
     * with none of its own while plainly having been read. Counted here so
     * that read is not mistaken for one that saw nothing; see
     * `firstReadSawNothing`. Absent means the source never lists one
     * collection's items in another's read, which is every other source.
     */
    listedElsewhere?: number;
    /**
     * How many items this read FOUND and could not read, and each of them
     * (`CalendarSource.listSince`). Each is recorded as a failure
     * (`recordUnreadable`), and a read that found any saw something
     * (`firstReadSawNothing`).
     */
    unreadable?: number;
    unreadableItems?: ReadonlyArray<UnreadableItem>;
    /**
     * Mail only (workplan 0171 §5.3): items an earlier pass already listed,
     * with their keywords as they are now, to compare with what was last
     * written. Never copied: one the ledger does not hold is passed over.
     */
    keywordChanges?: ReadonlyArray<Item>;
    /** The keyword cursor to keep for this collection (`keywordCursorKey`). */
    nextKeywordCursor?: { readonly value: string };
    /**
     * Items this read RETURNED that a test migration's marker set aside
     * (`MarkedOnly`, workplan 0162): their title does not carry it. Asked two
     * things and nothing else. Whether there were any, for the same reason as
     * `listedElsewhere`, so a read the marker emptied is not mistaken for one
     * that saw nothing. And their keys (`naturalKey`), so an item still at
     * the source is never resolved as deleted: see `setAsideKeys`. Absent
     * from every source that is not a test migration's.
     */
    unmarked?: ReadonlyArray<Item>;
    /**
     * The natural keys of the items this collection still holds that `items`
     * leaves out, because an earlier pass listed them: given only by a listing
     * that saw the whole collection (`SourceConnector.listSince`). Asked
     * whether an item is alive, and nothing else.
     */
    alsoHere?: ReadonlyArray<string>;
    /** The collection was read from its beginning though a cursor was given. See `SourceConnector.listSince`. */
    startedOver?: true;
  }>;
  /** Fetch raw data for an item */
  readonly fetchRaw: (
    item: Item,
  ) => Promise<{
    raw: unknown;
    sizeBytes: number;
    /**
     * The address table `raw` was changed under (ADR-0055), null when it
     * changed nothing; absent for a domain the table never reaches.
     */
    addressDigest?: string | null;
  }>;
  /**
   * The digest of the address table this item would be written under now,
   * from its listing (ADR-0055; workplan 0168 §3.3), null when it would change
   * nothing. Absent for a domain the table never reaches, or a pass with no
   * table: no item is then rewritten for its addresses.
   */
  readonly addressDigestNow?: (item: Item) => string | null;
  /**
   * Past this data type's cutover, may a changed address table rewrite a copy
   * (D5)? Only when a person pressed *Apply the new addresses here too* on
   * this migration for the table as it is now. Otherwise such a copy is
   * counted (`addressChangesWaiting`) and left as the person has it.
   */
  readonly addressRewritePastCutover?: boolean;
  /**
   * Upsert item on target.
   *
   * `options.overwrite` is set ONLY on the update path, and the writers must
   * treat it as the sole licence to rewrite an item they already hold — see
   * `classifyKnownItem` for who is eligible.
   */
  readonly upsert: (
    targetId: string,
    raw: unknown,
    item: Item,
    options?: UpsertOptions,
  ) => Promise<UpsertResult>;
  /**
   * The source's own version marker for the item, from the LISTING — an ETag.
   *
   * Optional, and its absence is meaningful: a source that cannot report a
   * version (mail — messages are immutable) keeps the pre-update-propagation
   * behaviour exactly, skipping anything the ledger has seen.
   *
   * Must be readable from the listing alone. A version that required fetching
   * the item would defeat the fast-path this exists to preserve: the point is
   * to notice a change WITHOUT re-reading every item on every pass.
   */
  readonly sourceVersion?: (item: Item) => string | undefined;
  /**
   * `sourceVersion` names the item's KEYWORDS, not its content: mail's
   * `kw:` text (workplan 0171 §5.3). A known item whose keywords changed is
   * then patched with `updateKeywords`, never fetched or rewritten: the
   * source's change since the keywords last written, as a difference, and a
   * row that recorded none is given the source's whole set once. Only a copy
   * this product wrote, and only before the data type's cutover; after it,
   * nothing is compared. Absent, versions are content, as for every other
   * data type.
   */
  readonly versionIsKeywords?: boolean;
  /**
   * The source's keywords for a known item changed: patch them at the
   * destination (0171). `targetId` is the copy's, `where` the collection it
   * was written to and the target version recorded with it. Throws when the
   * destination refused; the copy and its record are then left as they were.
   * Answers `outOfReach` when the copy is not where it was written any more
   * (0092 T29). Absent with `versionIsKeywords`, the destination cannot change
   * a keyword, and the pass says so once.
   */
  readonly updateKeywords?: (
    targetId: string,
    item: Item,
    change: KeywordChange,
    where: { readonly collectionId: string; readonly targetVersion?: string; readonly sizeBytes?: number; readonly sentAt?: number },
  ) => Promise<KeywordsPatched>;
  /**
   * The source's OWN handle for the item — a DAV href.
   *
   * Recorded so a later removal report can be matched back to the item it used
   * to be. RFC 6578 `sync-collection` reports a deleted object as its href with
   * a 404 status, and a deleted object has no body left to read a UID out of.
   *
   * Optional, and its absence simply means those items cannot be matched against
   * a removal report — they fall back to absence-counting. Except for an item
   * whose key is not in the listing (`naturalKeyFromRaw`): until it is read this
   * is all there is to record its failure under (`keylessItemHash`), and without
   * it the pass fails.
   */
  readonly sourceRef?: (item: Item) => string | undefined;
  /** `sourceRef` is a number of the item's own, which it keeps under another name (`FileSource.refStaysWithFile`). */
  readonly refStaysWithItem?: boolean;
  /** The source names what left a collection once, and not by what each of them holds (`FileSource.saysOnceWhatLeft`). */
  readonly saysOnceWhatLeft?: boolean;
  /** Some of its items have other bytes each time (`FileSource.rendersDocuments`). */
  readonly rendersSome?: boolean;
  /**
   * WHAT PAIRS THIS ITEM ACROSS A RENAME WHEN ITS BYTES MAY NOT (workplan 0042
   * T10): the source's own id, for an item whose content hash is no reliable
   * evidence of sameness — a Google document, exported afresh every pass.
   * Compared with the `sourceRef` a disappeared row recorded, so it must be the
   * same id that hook returns for this item.
   *
   * Optional, and absent for every item whose bytes pair it, which is every
   * item but those.
   */
  readonly identity?: (item: Item) => string | undefined;
  /**
   * The natural-key hashes this item would have had under the source's OTHER
   * export policies (workplan 0042 T8 (b)).
   *
   * Only a Google-native document has any: its name is the export policy's
   * choice (`Report`, `Report.docx`, `Report.odt`) and the name is the key, so
   * a policy switch makes the same document a new key. Hashed through the same
   * function as `naturalKey`, so the two can be compared. After a pass that
   * listed everything, a `failed` row under one of these names, which the pass
   * did not list, is superseded by the name it listed (`supersedeFormerNames`).
   */
  readonly formerNaturalKeys?: (item: Item) => ReadonlyArray<string>;
  /** Extract natural key from item */
  /**
   * The item's natural-key hash, or undefined when it cannot be known from the
   * listing alone — mail with no Message-ID, whose key has to be derived from
   * the body. Those items fall through to `naturalKeyFromRaw` after the fetch.
   */
  readonly naturalKey: (item: Item) => string | undefined;
  /**
   * The same item's identifier IN PLAIN TEXT — a Message-ID, a UID, a path.
   *
   * Recorded on the row and read by exactly one thing: the confirmed list and
   * its CSV export, so a person reconciling against the account they are about
   * to empty can see WHICH item each line is. Never used as a key; every lookup
   * and every action still goes through `naturalKey` above.
   *
   * Called twice, like `naturalKey` and `naturalKeyFromRaw`: once from the
   * listing, and again with `raw` in hand for a domain whose key is its own
   * content (mail with no Message-ID); the first answer then only ever names a
   * failure to read it. Absent, or returning undefined, leaves
   * the column as it was — the ledger treats `''` as "not recorded" rather than
   * as a value, so an older row keeps its blank instead of being overwritten
   * with one.
   */
  readonly naturalKeyText?: (item: Item, raw?: unknown) => string | undefined;
  /**
   * The name a PERSON calls the item: an event's SUMMARY, a contact's FN.
   *
   * Beside `naturalKeyText`, never instead of it. The identifier is what the
   * SOURCE calls the item and is unique; this is what its owner calls it and is
   * not, so nothing keys, matches or decides on it — it is read by the
   * confirmed list and its export, and by nothing else.
   *
   * Called TWICE: once from the listing, and again once `raw` is in hand, with
   * the second answer winning where it has one. Mail is why — its name is the
   * Subject, which is in the RFC 822 bytes and behind RFC 2047 encoded-words
   * (`mail-subject.ts`), so it cannot be known until the message is read.
   *
   * Absent for a domain with no name to give. A file's key IS its name, and a
   * second copy of it on the row would be noise, so the file descriptor has
   * none: the column stays NULL and the screen falls back to the identifier,
   * which is exactly what it showed before.
   */
  readonly displayName?: (item: Item, raw?: unknown) => string | undefined;
  /**
   * Every natural-key hash currently in a collection, ignoring any cursor.
   *
   * Supplied only by domains whose source can answer it cheaply (files, from
   * the PROPFIND `listSince` already makes). It is what lets a path-keyed
   * domain notice an item has DISAPPEARED — and therefore tell a move from a
   * deletion — on an ordinary incremental pass rather than only on a full scan.
   *
   * Absent, the loop falls back to what the pass itself listed, which is
   * complete only when there was no cursor.
   */
  readonly listCollectionKeys?: (folder: Folder) => Promise<ReadonlyArray<string>>;
  /**
   * Natural-key hashes of items sitting in the owner's BIN on the source.
   *
   * The collections this reads are out of scope as CONTENT — trash and junk are
   * excluded by default — and that is exactly what makes them available as a
   * SIGNAL. An item in a `\Trash` collection (RFC 6154) is the source system's own
   * record that the person deleted it: positive evidence, needing no
   * corroboration, and the only deletion evidence the mail domain has.
   *
   * Keys only — no bodies, and nothing is copied. The caller decides which roles
   * count: trash does, junk does NOT, because a message in Junk was very likely
   * put there by a filter rather than by a person, and the whole value of this
   * signal is that it is unambiguous owner intent.
   *
   * Absent means the domain has no readable bin, which is a "not measured" and
   * never a "nothing was deleted".
   */
  readonly listDiscardedKeys?: () => Promise<DiscardedListing>;
  /**
   * OF SEVERAL EMAILS THAT HAVE ONE MESSAGE-ID, which one a row is of (0092 T17; `letters-under-one-id.ts`). `sentAt` is what a row
   * keeps of its email, to tell it from others later. A folder that an earlier release read is read from its beginning once
   * (`wasRead`), for of several such emails that release copied one and passed the others by.
   */
  readonly letters?: {
    readonly sentAt: (item: Item) => number | undefined;
    readonly wasRead: (collection: string) => boolean;
  };
  /**
   * Whether a collection is out of scope now, asked of where a copy in the bin
   * was made from (2026-12-23). An item copied out of the bin itself, before
   * its folder was left out, was deleted already when it was copied, so its
   * being there says nothing new. Absent, every copy in the bin is a deletion.
   */
  readonly leftOutCollection?: (collection: string) => boolean;
  /**
   * Whether its owner deleted this item and the server has not taken it away yet (`MailItem.deleted`). It is copied as any other. Asked by who
   * removes a copy because the old account has the item (`what-the-old-account-holds.ts`).
   */
  readonly isOnItsWayOut?: (item: Item) => boolean;
  /**
   * Derive the natural-key hash once the raw item is in hand. Required if
   * `naturalKey` can return undefined.
   *
   * Costs those items the pre-fetch ledger fast-path — their key IS their
   * content, so it cannot be known before reading them — but NOT idempotency:
   * the ledger is checked again with the derived key before anything is
   * written, so a re-run re-reads the message and still creates nothing.
   */
  readonly naturalKeyFromRaw?: (item: Item, raw: unknown) => string;
  /**
   * What this item was keyed and written as BEFORE its key was derived the way
   * `naturalKeyFromRaw` derives it now (ADR-0020's amendment of 2026-10-03),
   * asked only when that key finds no row. An item found under one, in the
   * ledger or on the target (`legacyCopyOnTarget`), is that copy's: handled
   * under its key and written, if it must be, as it was written then, so
   * changing how a key is derived copies nothing a second time (hard rule 1).
   * Mail returns the raw-bytes key every message without a Message-ID was
   * given until then.
   */
  readonly legacyKeysFromRaw?: (item: Item, raw: unknown) => ReadonlyArray<LegacyKey>;
  /**
   * Does the target hold a copy under this earlier key? The existence check
   * beside the ledger for it, so an empty ledger still never duplicates
   * (ADR-0020): a copy made before the switch carries the earlier key, and the
   * writer's own check asks for the current one. A lookup that fails throws;
   * it is never "not there".
   */
  readonly legacyCopyOnTarget?: (collectionId: string, legacy: LegacyKey) => Promise<boolean>;
  /** Compute content hash from raw data */
  readonly contentHash: (raw: unknown) => string;
  /**
   * What to do when the target already holds an item under our natural key.
   * `'skip'` (default) adopts it; `'fail'` aborts this domain's pass.
   *
   * Enforced HERE rather than in each writer: this is the one place that
   * already learns the outcome of every upsert, so all four domains get the
   * same behaviour from one implementation instead of five.
   */
  readonly onCollision?: 'skip' | 'fail';
  /**
   * Ensure target collection exists. `homes` is where its earlier copies are (`Ledger.collectionHomes`),
   * and `taken` what other collections of the source have there (`collectionsStayApart`).
   */
  readonly ensureCollection: (folder: Folder, homes?: ReadonlyArray<string>, taken?: ReadonlySet<string>) => Promise<string>;
  /**
   * The target's ids hold inside one collection only (`TargetWriter.idsWithinMailbox`),
   * so what `ensureCollection` answered is written down with each copy, and is asked for
   * again on every later pass.
   */
  readonly idsWithinCollection?: boolean;
  /**
   * A collection goes where its earlier copies are, and not into the one of another collection of
   * the source, whatever its name (0092 T21): calendars, lists of tasks and address books, whose
   * place in the new account is made from their name.
   */
  readonly collectionsStayApart?: boolean;
  /**
   * Whether the SOURCE is still the authority on what exists (0117 D4).
   *
   * `!isAfterCutover(phase)`, where the phase is this data type's own
   * (`readPathPhases`, ledger; 0128 T5), read when the pass starts by
   * whoever assembled these deps, and the ONE thing that keeps a deletion
   * detector away from the continuous lane. Asked AGAIN, through
   * `stillTheAuthority`, right before the pass concludes anything, because
   * a cutover executed while the pass runs does not wait for it.
   *
   * ## Why it is here rather than at the apply, and why it is required
   *
   * Owner decision D4, 2026-09-09: *"after cutover the source is no longer
   * the authority on what exists, so we will not delete in target based on
   * changes in the source."* 0117 §4D settled how: **the detector does not
   * run.** Not run-and-filter, not gated per item, not suppressed downstream.
   * A refusal at the apply site (`after_cutover`) is a gate, and a gate strong
   * enough to tell OUR deletion from the person's own needs T4's tombstones
   * anyway. A gate can be wrong once; absence cannot.
   *
   * When this is `false`, all three producers of `deletions` are unreachable
   * within this pass:
   *
   *  1. **the reported stream** — a source announcing its own removals
   *     (OneDrive's delta, Graph mail's `@removed`, a DAV `sync-collection`,
   *     Google Tasks' `deleted`). The sources still return them; the hrefs
   *     are not collected here, so `resolveReportedRemovals` has nothing to
   *     resolve.
   *  2. **the owner's bin** — `listDiscardedKeys`, positive evidence that a
   *     person deleted something, and the only deletion evidence mail has
   *     over IMAP. Stripped from the deps in `withSides`, so the closure is
   *     not present to be called.
   *  3. **absence-counting** — `detectPathKeyedMoves`, where a file's
   *     deletions come from. Not called.
   *
   * The path-keyed `moves` and `drift` go with the third, because they
   * are the same correlation: a move is a disappearance matched to an
   * arrival, and the disappearance half is the deletion signal. The visible
   * consequence, said out loud rather than discovered: **after cutover, a
   * file the person moves at the source is copied to its new place and the
   * old copy stays**, so the target holds two. A duplicate is the safe side
   * of this trade; the alternative is `applyRelocation` removing a target
   * copy because the old system was reorganised.
   *
   * NOT the folder moves the loop itself writes down (`classifyKnownItem`'s
   * `'moved'`). Mail, calendar, contacts and tasks keep their key when an
   * item changes folder, so the loop sees the same item somewhere else and
   * records it, after cutover as before it. That concludes nothing about what
   * exists. After cutover it is on record alone, for the passes that follow,
   * and in nobody's queue (0092 T23): nothing could be done about it there,
   * since it records no arrival (`not_relocated`).
   *
   * AND NO OVERWRITE (the owner, 2026-10-05: "Stop overwriting"). When this
   * is `false`, a change at the source to an item we copied is not written
   * over our copy either: `classifyKnownItem`'s `'rewrite'` becomes a counted
   * no-op before any fetch (`changedAfterCutover`). Only new items are copied.
   *
   * REQUIRED, with no default, so that adding a caller is a decision rather
   * than an omission. Every `runDomainSync` in this repository is inside
   * `packages/core`, and each one's wrapper carries the same field up to the
   * dep builders, which read it from the data type's own phase
   * (`readPathPhases`).
   */
  readonly sourceIsAuthorityOnExistence: boolean;
  /**
   * The same question asked again, fresh, right before the end-of-pass
   * conclusions (2026-10-05; `SourceAuthority.stillTheAuthority`). Asked once,
   * and only by a pass that started with the source as the authority: one that
   * started after cutover has no conclusions to withhold. A "no" leaves out all
   * three producers above for this pass, exactly as if it had started after
   * cutover: no reported removal is resolved, the bin is not read, nothing is
   * counted absent or moved. What it copied stays copied.
   *
   * REQUIRED, for the reason the answer it re-asks is.
   */
  readonly stillTheAuthority: () => Promise<boolean>;
}

/** Summary of a domain sync pass. */
export interface DomainSyncResult {
  /**
   * Only for a pass with a `window` (workplan 0170 §3.3): whether it reached
   * the end of every collection it did not leave out, with no pause or stop, so
   * the window is in. What it left out is in `unreadCollections`, and does not
   * keep the older items of every other collection waiting (2026-12-24). Absent
   * for every other pass.
   */
  readonly windowComplete?: boolean;
  /**
   * Collections this pass left out: the source would not list them, even after
   * its own retries (2026-09-29; 0055 T3 (e), the owner's "2a"), or the
   * destination would not make them (`side: 'target'`, 2026-12-24).
   *
   * One folder the source will not list used to end the domain's pass, and
   * every folder after it waited an hour for the next one. Now the pass
   * carries on with the others and says which it could not read. Nothing in a
   * skipped collection is concluded: it joins the collections the pass did
   * not finish, so no item in it is counted absent, no removal report is
   * resolved, and its cursor stays where it was. The next pass asks for it
   * again. A failure that is the whole source's or destination's rather than
   * one folder's still ends the pass
   * (`ABORT_AFTER_CONSECUTIVE_UNREAD_COLLECTIONS`).
   *
   * Absent when the pass left nothing out.
   */
  readonly unreadCollections?: ReadonlyArray<UnreadCollection>;
  /**
   * Bin entries the source could not turn into a natural key, with the
   * source's own explanation.
   *
   * Reported for the reason `excludedCollections` is: quietly losing a
   * capability is the same class of failure as quietly using one. These
   * deletions ARE still found by absence-counting, so nothing goes unnoticed —
   * but their evidence is `inferred` rather than `trashed`, and ADR-0024
   * gate 3 refuses to apply that, so the owner meets a deletion whose apply
   * action is missing. This is the only thing that can tell them why.
   *
   * NOT counted here: bin entries whose original location is outside the
   * migration's root. Those were never copied, so no target copy exists to
   * reconcile — see `TrashListing`. Absent when the pass had none.
   */
  readonly unplaceableDiscards?: { readonly count: number; readonly reason?: string };
  /**
   * How many collections the SOURCE listed for this domain.
   *
   * Beside `scanned` so that "copied nothing" and "had nothing to copy from"
   * stop reading alike. `collectionsListed: 5, scanned: 0` is a domain that
   * found the account's five calendars and got no items out of any of them —
   * which is a defect — while `collectionsListed: 0` is a domain whose source
   * has nothing, which is not. Before this the report carried only the second
   * number and every layer above read both as an honest nothing.
   */
  readonly collectionsListed: number;
  /**
   * What a pass that scanned no item found, where that says more than its
   * counts do (`a-pass-that-scanned-nothing.ts`): nothing in any collection it
   * read, each from the beginning, or nothing new since the cursors it kept.
   * Two numbers cannot tell those apart, and the second is every quiet pass
   * of a source that answers what changed. Absent for a pass that scanned an
   * item, that stopped, or whose collections were not all one or the other.
   */
  readonly scannedNothing?: ScannedNothing;
  readonly scanned: number;
  readonly created: number;
  /** Not created because OUR LEDGER already had the item. */
  readonly skipped: number;
  /**
   * Not created because the TARGET already had it under our natural key —
   * i.e. the destination account was not empty and we left those items alone.
   * Non-destructive by design (hard rule 2), but a fact the operator has to see
   * before cutover, which is why it is counted apart from `skipped`.
   */
  readonly adopted: number;
  /**
   * Items rewritten because the source version changed after we copied them —
   * the shadow-sync update path (§11.1, "the source is authoritative for
   * content"). Every one of these overwrote bytes this tool wrote itself.
   */
  readonly updated: number;
  /**
   * Rewrites the target REFUSED because our copy had been edited there.
   *
   * Distinct from `changedButAdopted`, which is an item we never wrote at all.
   * These we did write — and someone has since changed them in the new system,
   * which shadow migration positively invites. The pass leaves their version
   * alone and marks the item adopted, so it is never a candidate for overwrite
   * again.
   */
  readonly conflicted: number;
  /**
   * Rewrites NOT SENT because the copy on the target still lists guests, at a
   * target that mails its guests itself (`UpsertResult.keptForGuests`,
   * workplan 0160).
   *
   * Distinct from `conflicted`: nobody edited the copy, and the row is left as
   * it was rather than marked adopted, so the source change stays unapplied
   * and is asked about again on the next pass. The day the target stops
   * mailing guests, the rewrite simply goes through.
   */
  readonly keptForGuests: number;
  /**
   * Items that changed on the source but were left alone because the target
   * copy is the CUSTOMER'S, not ours (status `adopted`).
   *
   * Counted rather than silently skipped: it is a real divergence between
   * source and target that no other number reveals, and §11.2 says the owner
   * decides about their own data.
   */
  readonly changedButAdopted: number;
  /**
   * Of the files found there on this pass (`adopted`): how many of them are another file, which has the name of the one
   * that was to be copied (0058 T23). Absent where there is none.
   */
  readonly namesTaken?: number;
  /**
   * Items that changed on the source AFTER CUTOVER and were left as the target
   * has them (the owner, 2026-10-05: "Stop overwriting").
   *
   * After cutover the old system no longer decides what exists (0117 D4), and
   * no longer what an item we copied says either: a `'rewrite'` becomes this
   * count, decided before any fetch, so blanking a contact or an event, or
   * emptying a file, at the old system reaches nothing on the new one. New
   * items are still copied. The source version is NOT advanced, so the
   * divergence is counted on every pass, as `changedButAdopted` is, and a
   * rollback (ADR-0047) carries the change over on its next pass.
   */
  readonly changedAfterCutover: number;
  /**
   * Mail (workplan 0171 §5.3): copies whose keywords this pass patched to
   * follow the source, and those it left as they were because the destination
   * cannot change a keyword or refused. Absent when there were none.
   */
  readonly keywordsUpdated?: number;
  readonly keywordsLeft?: number;
  /**
   * Items written this pass with an address changed (ADR-0055; workplan 0168
   * §3.3): created or rewritten under a non-empty table that changed them.
   * A count, never the addresses.
   */
  readonly addressChanged?: number;
  /**
   * Copies whose address table moved past the data type's cutover, left as
   * the person has them until someone presses *Apply the new addresses here
   * too* (D5). Read from the ledger when the pass ends (`Ledger.
   * countAddressChanges`), not from what the pass listed: a source that lists
   * only what changed shows a pass none of them, and the press is offered on
   * this count (workplan 0168 S5). Zero before the cutover, and once a press
   * covers the table as it is.
   */
  readonly addressChangesWaiting?: number;
  /**
   * Copies an address change should reach that carry no version to guard the
   * write (workplan 0168 §3.4, S1): rows written before ledger 0023, a server
   * that answers a PUT with no ETag or a weak one, a JMAP card whose read-back
   * failed. Left as they are, before the cutover and after it, and never a
   * match; said as "not changed: no version to guard the write". Read from the
   * ledger when the pass ends, as `addressChangesWaiting` is.
   */
  readonly addressChangesUnguarded?: number;
  /**
   * Copies an address change should reach whose source changed after the
   * data type's cutover (the owner, 2026-11-23, option (b); ADR-0055
   * decision 6). The press never rewrites them, since that rewrite would
   * carry the source's later change too ("Stop overwriting", ADR-0048), so
   * they are left as they are and said apart: "changed in your old account
   * after the switch, not updated". Never in `addressChangesWaiting`, and
   * never in `addressChangesUnguarded`. Read from the ledger when the pass
   * ends, as those are.
   */
  readonly addressChangesLeft?: number;
  /**
   * Copies of this data type that carry an address change and wait for none,
   * read from the ledger when the pass ends: whether the table changes this
   * migration's copies at all (the migration page's line, S12 of the screens'
   * review).
   */
  readonly addressChangesCarried?: number;
  /**
   * Rewrites that found no copy on the target: somebody deleted it there
   * (`UpsertResult.goneFromTarget`; workplan 0168 B2). Not re-created, by
   * arch §11.1 ("Target-side deletions are deliberately not repaired"), and
   * never a failure that a retry would create again: verification reports
   * the copy missing on the target, and the row goes on saying where it was. One
   * whose rewrite had failed before says so no more: nobody can mend that.
   * Counted once for each change of its item (0092 T29), not once a pass.
   */
  readonly goneFromTarget?: number;
  /**
   * Items that failed THIS pass and will be retried on the next one.
   *
   * A pass no longer aborts on the first of these: one unreadable item used to
   * take its whole domain down with it, so a single corrupt file could stall a
   * migration indefinitely while everything else sat ready to move.
   */
  readonly failed: number;
  /**
   * Items that have exhausted `MAX_ITEM_ATTEMPTS` and are waiting on an owner
   * decision — retry, or accept and migrate without them (§11.2).
   */
  readonly needsDecision: number;
  /** Items the owner has accepted leaving behind. Skipped, never retried. */
  readonly leftBehind: number;
  /**
   * Bytes of the items this pass copied onto the target for the FIRST time —
   * the `created` set exactly: not `adopted` (the target already held those
   * bytes, nothing moved), not `updated` (a rewrite of a copy already made),
   * not `skipped`. An item whose source offered no size contributes 0.
   *
   * A neutral statistic about the pass, like the counters above — what a
   * consumer does with it is its own affair (the managed edition's cumulative
   * data meter reads it; the appliance ignores it). Because the ledger makes
   * re-runs converge, a retried pass re-creates nothing, so summing this
   * across passes never counts an item twice.
   */
  readonly firstCopyBytes: number;
  /**
   * Items that would have been a first copy and waited at the data ceiling
   * instead (`firstCopyAllowed`, 0109 T6). Not failed and not recorded: the
   * next pass after the yes copies them. 0 without a gate.
   */
  readonly heldAtCeiling: number;
  /** Items left for a later pass because somebody is still writing them (`stillBeingWritten`). */
  readonly leftToTheirWriter: number;
  /**
   * What failed and why, for the operator-facing queue.
   *
   * Carries the natural-key HASH, not the natural key: a file's natural key is
   * its path, and §17 treats that as personal data. The hash is enough to
   * target a retry or an accept.
   */
  readonly failures: ReadonlyArray<ItemFailure>;
  /**
   * Items the source now lists in a different collection from the one we
   * copied them into. Nothing was written and nothing was deleted.
   */
  readonly moved: number;
  /** Which ones, and where from and to, for the operator. See `ItemMove`. */
  readonly moves: ReadonlyArray<ItemMove>;
  /**
   * Items the source has stopped showing, for long enough to be worth saying
   * out loud. Nothing is removed from the target — see `ItemDeletion`.
   */
  readonly deletions: ReadonlyArray<ItemDeletion>;
  /**
   * Source items absent on a later pass (potential deletions).
   *
   * Populated only for the FILE domain, and only when every collection's key
   * set is known to be complete — see `detectPathKeyedMoves` for why both
   * conditions are load-bearing. Anywhere else this is 0, which is a "not
   * measured", not a "none found".
   */
  readonly drift: number;
  /**
   * The source lists this key again after this tool REMOVED the target's copy
   * on an explicit owner decision (`applyDeletion`).
   *
   * NOT re-created, and that is the point of counting it rather than acting on
   * it. Re-copying it would be the ordinary reading of "the source is
   * authoritative for content" (§11.1) — but it would also silently undo a
   * destructive decision an owner made on purpose, and this code has no way to
   * tell "the owner changed their mind" from "this was an erasure request and
   * restoring it is a compliance failure". So the tombstoned row is left
   * exactly as it is, and the reappearance is surfaced here instead of
   * vanishing into a routine `skip`.
   */
  readonly reappearedAfterRemoval: number;
  /**
   * Failures closed because the same document is listed under the name the
   * current export policy gives it (workplan 0042 T8 (b)).
   *
   * A Google-native document's name comes from the export policy, and the name
   * is the key, so a policy switch lists the same document under a new key.
   * The failure under the old name, most often a refused Slides deck, was
   * never listed again and sat on the Failures screen for good. Counted so the
   * pass says it closed them rather than letting them vanish.
   *
   * And those of files that are not in the old account any more, whether they
   * were renamed there or thrown away (0058 T21).
   */
  readonly superseded: number;
  /**
   * Copies on the target marked as earlier exports of a document now listed
   * under another name (workplan 0042 T8 (b), second half), on this pass.
   *
   * The other half of `superseded`. Those were failures, and close. These are
   * copies the owner has, and stay: the document was exported again under the
   * new policy's name, not deleted in Google, so they go to the Deletions queue
   * as earlier exports rather than to the detector as absences.
   */
  readonly earlierExports: number;
  /**
   * Where this pass's wall time went. Always present — the caller persists it
   * for §19's dashboards and feeds it to the metrics registry.
   */
  readonly metrics?: PassMetrics;
  /**
   * Set when the pass stopped at the day's download ceiling (0090 T4). A
   * SCHEDULED PAUSE, not an error: no item failed because of it, no retry is
   * owed, the paused folder's cursor stayed put so the next pass re-lists it
   * (the ledger fast-path skips what was already copied without fetching),
   * and the migration continues by itself once the window resets. Absent on
   * any pass that never hit the ceiling.
   */
  readonly budgetPause?: BudgetPause;
  /**
   * Set when the pass stopped because its own deadline arrived — the same
   * kind of thing as `budgetPause` and reported apart from it on purpose, so
   * a reader can tell "the day's bytes are spent, come back when the window
   * resets" from "this pass's minutes are spent, the next one continues in a
   * quarter of an hour". See `PASS_SOFT_DEADLINE_MS`.
   */
  readonly deadlinePause?: DeadlinePause;
  /**
   * Set when the pass stopped because it was TOLD to (2026-09-29): its
   * migration was paused or finished, its grant taken back, its organisation
   * closed, or this data type stopped by its owner — the answer to
   * `whyItStops`. The third of the same kind, and reported apart from both, so
   * a reader can tell "you paused it, and Resume brings it back" from either
   * clock running out. See `HaltPause`.
   */
  readonly haltPause?: HaltPause;
}

/**
 * Generalized domain sync loop - mirrors the proven reconcile.ts pattern.
 * 
 * Idempotent (run twice -> second pass creates 0) and non-destructive (never deletes
 * or overwrites on the target). Anchored on natural key via ledger fast-path.
 * 
 * Throughput/memory: folders run sequentially; within a folder, items processed with
 * BOUNDED CONCURRENCY. Cursor persisted ONLY AFTER folder fully succeeds.
 */
/**
 * THE SEAM THAT KNOWS WHICH SIDE FAILED (workplan 0094 T5, second slice).
 *
 * Every closure the pass calls is one side or the other: listing, reading and
 * fetching are the SOURCE; ensuring a collection and writing an item are the
 * TARGET. Tagging them here — once, for every domain, mail included — is what
 * lets the failure written by `markFailed` say which connection to look at,
 * without any connector knowing this exists and without a word of provider
 * prose being parsed. The pure closures (keys, hashes, versions) stay
 * untagged: a bad natural key is nobody's credential.
 */
function withSides<Source, Target, Item, Folder extends FolderLike>(
  deps: DomainSyncDeps<Source, Target, Item, Folder>,
): DomainSyncDeps<Source, Target, Item, Folder> {
  // DESTRUCTURED OUT, not conditionally spread over.
  //
  // This was `...deps` followed by a conditional
  // `...(deps.listDiscardedKeys && authority ? {…} : {})`, and it did not
  // work: a conditional spread can OVERRIDE a key, it cannot DELETE one the
  // earlier spread already put there. The false branch contributed nothing,
  // `deps.listDiscardedKeys` survived from `...deps`, and the bin scan ran
  // after cutover exactly as before — the one detector whose absence the mail
  // domain depends on entirely. Caught by
  // `a-lane-that-runs-with-the-detector-present.unit.test.ts` on its first
  // run, which is the whole reason that test asserts per producer rather than
  // on a total.
  const { listCollectionKeys, listDiscardedKeys, ...rest } = deps;
  return {
    ...rest,
    listFolders: sided('source', deps.listFolders),
    listSince: sided('source', deps.listSince),
    fetchRaw: sided('source', deps.fetchRaw),
    ...(listCollectionKeys ? { listCollectionKeys: sided('source', listCollectionKeys) } : {}),
    // The owner's bin is a DELETION DETECTOR and nothing else — no item in it
    // is ever copied. After cutover it is not carried at all (see
    // `sourceIsAuthorityOnExistence`), dropped HERE at the one place every
    // closure already passes through, so the destructure in `runDomainSync`
    // binds `undefined` and the block that reads it is unreachable — rather
    // than that block deciding for itself, each pass, whether to call a
    // capability it is holding.
    ...(listDiscardedKeys && deps.sourceIsAuthorityOnExistence
      ? { listDiscardedKeys: sided('source', listDiscardedKeys) }
      : {}),
    upsert: sided('target', deps.upsert),
    ensureCollection: sided('target', deps.ensureCollection),
    ...(deps.standsAt ? { standsAt: sided('target', deps.standsAt) } : {}),
    ...(deps.whatStandsAt ? { whatStandsAt: sided('target', deps.whatStandsAt) } : {}),
  };
}

/** What a pass says that only looked (`PassClock.insteadOfCopying`). */
const NOTHING_WAS_COPIED: DomainSyncResult = {
  collectionsListed: 0, scanned: 0, created: 0, skipped: 0, adopted: 0, updated: 0, conflicted: 0, keptForGuests: 0, changedButAdopted: 0,
  changedAfterCutover: 0, failed: 0, needsDecision: 0, leftBehind: 0, firstCopyBytes: 0, heldAtCeiling: 0, leftToTheirWriter: 0, failures: [],
  moved: 0, moves: [], deletions: [], drift: 0, reappearedAfterRemoval: 0, superseded: 0, earlierExports: 0,
};

export async function runDomainSync<Source, Target, Item, Folder extends FolderLike>(
  deps: DomainSyncDeps<Source, Target, Item, Folder>
): Promise<DomainSyncResult> {
  // Before anything else: this one only looks (workplan 0190), and nothing below happens.
  if (deps.insteadOfCopying) {
    await deps.insteadOfCopying(withSides(deps));
    return NOTHING_WAS_COPIED;
  }
  const {
    tenantId,
    mappingId,
    domain,
    ledger,
    cursors,
    concurrency = DEFAULT_CONCURRENCY,
    oneAtATime,
    standsAt,
    whatStandsAt,
    listFolders,
    listSince,
    fetchRaw,
    upsert,
    naturalKey,
    naturalKeyText,
    displayName,
    naturalKeyFromRaw,
    legacyKeysFromRaw,
    legacyCopyOnTarget,
    contentHash,
    onCollision,
    addressDigestNow,
    addressRewritePastCutover,
    ensureCollection,
    idsWithinCollection = false,
    collectionsStayApart = false,
    sourceVersion,
    versionIsKeywords = false,
    updateKeywords,
    sourceRef,
    identity,
    formerNaturalKeys,
    refStaysWithItem,
    saysOnceWhatLeft = false,
    rendersSome = false,
    listCollectionKeys,
    listDiscardedKeys,
    letters,
    leftOutCollection,
    sourceIsAuthorityOnExistence,
    stillTheAuthority,
    downloadMeter,
    firstCopyAllowed,
    snapshot,
    markedOnly = false,
    catchAll,
    severalPlacesAtOnce = false,
    furtherPlaces,
    stillBeingWritten,
    window,
    deadline,
    now = Date.now,
    whyItStops,
  } = withSides(deps);

  const phases = startPhaseTiming();

  // WHAT THIS PASS MAKES IN THE NEW ACCOUNT IS WRITTEN DOWN (workplan 0190 T2, 2027-01-02): each folder, calendar, address book and list that
  // the writer makes, and none that it finds. By it alone starting over knows which empty folder is ours to take away. Here, before anything
  // is made, for every data type goes through this loop and nothing else in the product makes one.
  //
  // One that cannot be written down stops nothing. The folder is there by then, and the mail for it is worth more than the note. It is said,
  // without its name, and is one that nobody wrote down: the page lists it and asks.
  if (hasPlaces(deps.target) && ledger.notePlaceMade) {
    deps.target.tellWhatYouMake(async (made) => {
      try {
        await ledger.notePlaceMade!(tenantId, mappingId, domain, made);
      } catch (err) {
        log.warn(
          `[sync] ${domain}: made a place in the new account and could not write down that it is ours, so starting over will ask about it: ` +
            loggableWords(aboutThese(err, [made.targetId, made.name])),
        );
      }
    });
  }

  let scanned = 0;
  let created = 0;
  let skipped = 0;
  let firstCopyBytes = 0;
  // Items the target ALREADY had under our natural key, which we therefore did
  // not write. Counted apart from `skipped` (our own ledger already had them):
  // both mean "not created", but only one of them means the destination account
  // was not empty, and that is a fact the operator needs before cutover.
  let adopted = 0;
  let failed = 0;
  // Rewritten because the source moved on after we copied them (§11.1).
  let updated = 0;
  let needsDecision = 0;
  let leftBehind = 0;
  // First copies that waited at the data ceiling (`firstCopyAllowed`).
  let heldAtCeiling = 0;
  // And those that wait for the person who is writing them (`stillBeingWritten`).
  let leftToTheirWriter = 0;
  /** What waits for a later pass, for either reason: a collection that holds some keeps its cursor. */
  const waiting = (): number => heldAtCeiling + leftToTheirWriter;
  // The source lists a key again after `apply` removed the target's copy for
  // it. Never re-created — see `DomainSyncResult.reappearedAfterRemoval`.
  let reappearedAfterRemoval = 0;
  // Failures closed because the same document is listed under the name the
  // current export policy gives it. See `DomainSyncResult.superseded`.
  let superseded = 0;
  // Copies marked as earlier exports of a document listed under a new name.
  // See `DomainSyncResult.earlierExports`.
  let earlierExports = 0;
  const failures: ItemFailure[] = [];
  /**
   * Consecutive failures, reset by any success.
   *
   * Per-item isolation is right for a bad ITEM and wrong for a bad WORLD. An
   * expired credential, a target that is down, a full disk: those fail every
   * item identically, and grinding through 50 000 of them produces 50 000
   * identical ledger rows, 50 000 wasted round trips, and a failure queue no
   * person can read. This is the tripwire that says "this is not the items".
   *
   * Approximate under concurrency — up to `concurrency` results can interleave
   * — and deliberately so: it is a smoke alarm, not a measurement.
   */
  let consecutiveFailures = 0;
  // Changed on the source, but the target copy is the customer's own — left
  // alone by hard rule 2, and counted so that is a fact rather than a silence.
  let changedButAdopted = 0;
  let namesTaken = 0;
  let changedAfterCutover = 0;
  // Kept in step (workplan 0171 §5.3): copies whose keywords were patched, and
  // those left as they were because the destination could not or would not.
  let keywordsUpdated = 0;
  let keywordsLeft = 0;
  // Of those left, the patches the destination refused: each holds its
  // collection's keyword cursor, so the next pass is listed the change again.
  // Not one the destination cannot make at all, which no retry would help.
  let keywordRefusals = 0;
  let firstKeywordRefusal: string | undefined;
  // Of those left, the copies that are not where they were written any more
  // (0092 T29): recorded, so that no later pass asks for them again.
  let keywordsOutOfReach = 0;
  // Of those left, the ones whose keywords this pass could not read or record
  // because the ledger failed: counted as left, and each holds its collection's
  // keyword cursor as a refusal does, so the next pass compares them again.
  // Never a reason for the pass to fail. Keeping flags in step is upkeep beside
  // the copying, and one failed read or write of it must not stop the copies
  // (the review of 2026-12-06: a ledger write in it ended the pass, and the
  // job's retry ended the same way). A keyword cursor the store cannot read or
  // keep is said once a pass, and costs only a compare.
  let keywordUpkeepFailures = 0;
  let firstKeywordUpkeepFailure: string | undefined;
  let saidKeywordCursorUnread = false;
  let saidKeywordCursorUnkept = false;
  let addressChanged = 0;
  let addressChangesWaiting = 0;
  let addressChangesUnguarded = 0;
  let addressChangesLeft = 0;
  let goneFromTarget = 0;
  let moved = 0;
  // Rewrites REFUSED because somebody edited our copy in the new system.
  let conflicted = 0;
  let keptForGuests = 0;
  const moves: ItemMove[] = [];
  const deletions: ItemDeletion[] = [];
  let drift = 0;
  /** Bin entries the source could not name — see `DomainSyncResult`. */
  let unplaceableDiscards: { count: number; reason?: string } | undefined;
  /**
   * Source refs the server said are gone, gathered across every folder.
   *
   * Resolved after the whole pass rather than per folder — see the note where
   * they are collected. Refs (DAV hrefs), because a removed object has no body
   * left and therefore no UID: the natural key has to be recovered from the
   * ledger row that recorded the href at copy time.
   */
  const reportedRemovals: string[] = [];
  /**
   * THE KEYS A TEST MIGRATION'S MARKER SET ASIDE, gathered across every folder
   * (`unmarked`; workplan 0162, §2 (f)). Empty for every other migration,
   * whose listings carry no `unmarked`, so nothing below changes for them.
   *
   * A test migration's listing keeps only the items whose title carries its
   * marker, and an item whose marker is taken out is still at the source. So
   * the two conclusions that rest on whether this pass saw an item alive, a
   * removal the source reported and a key in the owner's bin, ask these keys
   * as well as the ones the loop processed: an event whose marker was taken
   * out and which then moved to another calendar is reported removed by the
   * calendar it left, and is listed, set aside, by the one it is in. Read as
   * unseen, it reached the deletion queue as `reported`, the one kind a
   * person may apply, where the same account without a marker reports a
   * move. It is neither now: its copy stays where it was last copied, as the
   * copy of any item the source stops offering does, and the loop records no
   * move for an item it does not copy.
   *
   * Asked of nothing else. The seen-sets that decide a file's absence and a
   * former name (`seenByCollection`) hold only what the loop processed, as
   * they always have.
   */
  const setAsideKeys = new Set<string>();
  /**
   * THE SOURCE'S OWN HANDLES THIS PASS'S FILES ARE LISTED UNDER, kept or set
   * aside, gathered across every folder, each with the key it is listed under
   * now (workplan 0162, the second thing T1 settles before any marker can be
   * set; for every file pass since 2026-12-23, see `resolveDiscardedItems`).
   *
   * A file's natural key is its path, so a rename gives it a new one, and
   * Dropbox answers the old path with a tombstone, which its bin read lists.
   * Under a marker that tombstone passes the bin's filter by its old, marked
   * name, while the file is listed under its new name, and the pass found the
   * old path's copy in the bin and alive nowhere: `trashed`, the evidence an
   * apply may act on, for a file still at the source. A tombstone names a
   * path and no id. What ties the two is the ledger: the row the old path
   * keys holds the handle its copy was made from (`sourceRef`, Dropbox's
   * `id`), and the listing gives the same handle for the file under its new
   * name. So the bin passes over a row whose handle is listed here
   * (`resolveDiscardedItems`).
   *
   * Files only: every other domain keeps its natural key across a move, so
   * `setAsideKeys` and the seen-sets already find the item alive, and a mail
   * handle (`folder:uid`) can name another message after the server renumbers
   * a folder.
   */
  const listedFileRefs = new Map<string, string>();
  /** Names under which another file lies now than the one that was copied: the number of that one. */
  const anotherIsThere = new Map<string, string>();
  /** Files that were listed, and that this pass did not come to, by their name: the number and the version that each has. */
  const notComeTo = new Map<string, { readonly number: string; readonly version: string }>();
  const gathersFileRefs = domain === 'file';
  /** What was removed here on its owner's word (0058 T26). Asked once, and only where the source gives each file a number. */
  let askedRemovedKeys: Promise<Set<string>> | undefined;
  const removedKeys = (): Promise<Set<string>> =>
    (askedRemovedKeys ??= timed(phases, 'ledgerReadMs', async () => new Set((await ledger.removedKeys?.(tenantId, mappingId, domain)) ?? [])));
  /** And what its owner chose to migrate without (0058 T28), asked as that is. */
  const leftBehindFiles = new LeftBehindFiles(ledger, tenantId, mappingId, domain);
  /**
   * And those of the files a listing found and could not read: still at the
   * source, under a name this pass does not know. Never missing, and never
   * binned.
   */
  const unreadFileRefs = new Set<string>();
  /**
   * THE KEYS EACH COLLECTION HOLDS BEYOND WHAT IT HANDED OVER, where its
   * listing saw the whole of it (`alsoHere`): alive, whatever else is said of
   * them.
   */
  const alsoHere = new Map<string, KeysSeenAlive>();
  /** Collections whose whole contents this pass knows, not only what changed. */
  const seenWhole = new Set<string>();
  /**
   * Items on record in a second place, listed again where they were copied from
   * under the handle they had: that place, by key. Whether they are still in
   * the second one is settled once every folder is listed (below).
   */
  const changedInPlace = new Map<
    string,
    { readonly home: string; readonly second: string; readonly cameBack: boolean; readonly itemKey: string; readonly row: LedgerRecord }
  >();
  /**
   * CURSORS HELD FOR THEIR REMOVALS (after #1116). A collection that reported
   * removals keeps its cursor until they are resolved, at the end of the pass,
   * and only a pass that reached every collection resolves them. The server
   * hands a removal out once: a cursor advanced before the removal was
   * resolved would retire it for good, whether the pass then stopped early or
   * failed while writing it down. Only removals that can become a deletion
   * hold it (`aRemovalCanBeReported`, workplan 0164 T2).
   */
  const cursorsHeldForRemovals: Array<{
    readonly collectionPath: string;
    readonly cursor: { readonly value: string };
  }> = [];
  /** And those of collections that an item came back to, until that is put down (0092 T34). */
  const cursorsHeldForMoves: Array<{ readonly cursorKey: string; readonly cursor: { readonly value: string } }> = [];
  /** Collections that were not there when an item of theirs turned up elsewhere (0092 T34). */
  const awayWhenItMoved = new Set<string>();

  /**
   * Every natural key this pass actually SAW, per source collection.
   *
   * The input to path-keyed move detection: for files the natural key is the
   * path, so a move produces a brand-new key and the only trace of the old one
   * is its ABSENCE from the listing. Recorded for every item regardless of
   * outcome — skipped and failed items are still present on the source, and
   * counting them as gone would read a healthy corpus as mass deletion.
   */
  const seenByCollection = new Map<string, Set<string>>();
  /**
   * Every key the item loop found listed in another collection THIS pass,
   * under the same key — a move `classifyKnownItem` already dealt with,
   * reported or decided. The end-of-pass reconciliation leaves these alone: it
   * finds such a row absent from its old collection too, and used to report
   * the one move a second time.
   */
  const movedByTheLoop = new Set<string>();
  /**
   * The collection each key was FIRST listed in this pass, kept only where
   * one item can be in several collections at once (`severalPlacesAtOnce`):
   * a later sighting elsewhere is a second place when the first was where
   * the ledger has it. Empty, and never written, for every other source.
   */
  const firstListedIn = new Map<string, string>();
  /** Items created THIS pass — the other half of the correlation. */
  const createdThisPass: Array<{
    naturalKeyHash: string;
    contentHash: string;
    collection: string;
    identity?: string;
  }> = [];
  /**
   * Every name each Google document is listed under THIS pass, by the id the
   * source gives it (workplan 0042 T10) — what pairs a document's old name
   * with the name it has now, whether or not the rename happened this pass.
   */
  const listedByIdentity = new Map<string, Array<{ naturalKeyHash: string; collection: string }>>();
  /**
   * The names each listed document would have had under another export policy
   * (0042 T8 (b)), held until the pass has listed everything, because only then
   * does "this pass did not list that name" mean anything.
   */
  const formerNames: FormerName[] = [];
  /**
   * True only while the key set of EVERY folder so far is known to be complete.
   *
   * A cursor-limited listing reports just what changed, so nearly every key the
   * ledger holds would be "absent" and the detector would call an entire
   * mailbox moved. Completeness comes from one of two things: the folder was
   * listed from the beginning (no cursor), or the source answered
   * `listCollectionKeys` for it.
   *
   * And never for a SNAPSHOT (0116 §5). An archive's listing is complete in
   * the only sense that matters here — every item in it is known — and still
   * says nothing about what the person has, because they chose the export's
   * scope and a part of it may never have downloaded. Starting false is what
   * turns "an archive delta may only ADD" from a rule in a reviewer's memory
   * into one the loop cannot break: a cursor-less pass, the exact case in
   * which absence-counting would otherwise run, counts nothing.
   */
  // Nor for a window (workplan 0170 §3.2 4): a listing of the last 90 days
  // is not a listing of the collection, and an item older than the window is
  // missing from it because it was never asked for, not because it was deleted.
  let fullyEnumerated = snapshot !== true && window === undefined;

  /**
   * Set the moment the download meter reads empty (0090 T4), and never
   * cleared: the pass stops taking new work. NOT an error and NOT a failure —
   * no ledger row, no retry counter, no failure queue entry. Items left
   * unprocessed are simply not scanned; the paused folder keeps its cursor,
   * so the next pass re-lists it and the ledger fast-path skips what was
   * already copied WITHOUT fetching — which is exactly how the migration
   * "continues by itself tomorrow".
   */
  let budgetPause: BudgetPause | undefined;
  const pauseNow = (state: ByteBudgetState): void => {
    if (budgetPause) return;
    budgetPause = {
      provider: downloadMeter!.provider,
      ceilingBytes: state.ceilingBytes,
      spentBytes: state.spentBytes,
      windowResetsAt: state.windowResetsAt ? state.windowResetsAt.toISOString() : null,
    };
    // The T4 sentence: the limit, how much of it was used, when it resets,
    // and that the migration continues by itself. Named from OUR OWN meter —
    // never from a provider response nobody here has observed (T1 residue).
    log.info(
      `[sync] ${domain}: the day's download budget for ${budgetPause.provider} is spent — ` +
        `${budgetPause.spentBytes} of ${budgetPause.ceilingBytes} bytes. This is a scheduled ` +
        `pause, not an error: nothing failed, the cursor stays where it is, and the migration ` +
        `continues by itself` +
        (budgetPause.windowResetsAt ? ` after the window resets at ${budgetPause.windowResetsAt}` : ' tomorrow') +
        `. It is not retried into: the ceiling's reported penalty is a lockout of the account's ` +
        `own live mail.`,
    );
  };

  /**
   * Set when the pass ran out of ITS OWN minutes rather than the day's bytes
   * (`PASS_SOFT_DEADLINE_MS`). Same contract as `budgetPause` in every
   * respect that matters to the loop — no ledger row, no retry, no failure —
   * and reported apart from it so the reader is told which clock ran out.
   */
  let deadlinePause: DeadlinePause | undefined;
  const startedAtMs = now();
  /** Collections listed for this domain that the pass never got to. */
  let collectionsNotReached = 0;
  /** Collections this pass left out (`DomainSyncResult.unreadCollections`). */
  const unreadCollections: UnreadCollection[] = [];
  /** The first of those failures, which ends the pass when no listing succeeded. */
  let firstUnreadError: unknown;
  /** How many in a row failed for a reason that may be the account's, on either side. */
  const failedInARow: Record<FailureSide, number> = { source: 0, target: 0 };
  /**
   * WHAT REFUSED THE CONNECTION WHERE A FOLDER WAS MADE READY: the pass ends on it (2026-12-30).
   *
   * A folder an earlier pass made ready is asked for only when something is
   * written into it (below), and until this day a refusal there was counted
   * against each item that was to go in, whatever was refused. A handful of new
   * items is no run of 25. So when the sign-in at the new account ended, the
   * pass read as finished and nobody was told. After five passes each item
   * waited for somebody to decide about it, and still did once the account was
   * connected again.
   *
   * It ends the pass now, as it does for a folder a pass sees for the first
   * time (`leaveOut`), and nothing is counted against an item. A refusal of the
   * one folder is still its items', and an item's own write that is refused is
   * still the item's: the folder it goes into was made ready a moment before,
   * so the sign-in is good.
   */
  let connectionRefused: { readonly by: unknown } | undefined;
  const refusedTheConnection = (thrown: unknown): boolean =>
    connectionRefused !== undefined && thrown === connectionRefused.by;
  /**
   * WHERE THE NEW ACCOUNT'S SERVER WAS AWAY AS A FOLDER WAS MADE READY
   * (2026-12-30; workplan 0030 T2), and whether it answered for any folder.
   *
   * Until this day each item that was to go into the folder was counted a try
   * for it by every pass, and by each press on *Sync now*. After five of them
   * what had come in while a server was moved or updated waited for somebody to
   * decide about it, and still did once the server was back.
   *
   * Nothing is wrong with the items or with the folder. So the folder is left
   * out of this pass, its items as they are, and the next pass asks again
   * (`leaveOut`). Three in a row end the pass, and a pass in which the server
   * answered for no folder at all fails at its end, as the network's. Where it
   * answered for another, the rest goes on: a server can be too slow for one
   * very large folder on every pass, and the others are still kept in step.
   *
   * Never what the writer marked as the answer about one folder
   * (`isAboutOneFolder`): the server was there to give it, whatever its words
   * hold, and a folder's name may hold *TLS*.
   */
  const isAway = (thrown: unknown, category: FailureCategory): boolean => category === 'network' && !isAboutOneFolder(thrown);
  /** What this folder is left out for: that its server was away, or a refusal after the switch (`collectionIdOf`). */
  let leftOutFor: { readonly by: unknown } | undefined;
  const whyLeftOut = (): { readonly by: unknown } | undefined => leftOutFor;
  const leftTheFolderOut = (thrown: unknown): boolean => leftOutFor !== undefined && thrown === leftOutFor.by;
  let firstTimeAway: { readonly by: unknown } | undefined;
  let targetAnswered = false;
  /**
   * WHAT DID NOT FIT IN THE NEW ACCOUNT, in this pass (2026-12-30; workplan
   * 0110): how many items and folders were refused for want of room, and the
   * last refusal. Read where the pass ends.
   */
  const noRoomFor = { items: 0, folders: 0 };
  let lastWantOfRoom: unknown;
  /** What each answer was logged under, so the same one is logged once a pass. */
  const loggedAs = new Map<string, string>();
  let listedOne = false;
  /**
   * Of the collections whose contents this pass listed: how many, and how many
   * of them gave nothing at all, read from the beginning (`firstReadSawNothing`)
   * or since a cursor an earlier pass kept. What `scannedNothing` is read
   * from, for a pass that scanned no item.
   */
  let collectionsRead = 0;
  let sawNothingAtFirstRead = 0;
  let sawNothingSinceACursor = 0;
  /**
   * THE COLLECTIONS THIS PASS DID NOT FINISH: never opened, or stopped inside.
   *
   * The fifth place a pause has to be respected, after the four `paused()`
   * names below: whether a pass may conclude that something is GONE. An item
   * of a collection this pass did not finish is missing from its seen-set
   * because nobody looked, not because the source lost it. Read as gone, it
   * was counted absent, and two stopped passes in a row reported every file
   * past the stop as deleted at the source. The same holds for an item a
   * source REPORTS removed: it may have moved into a collection this pass did
   * not reach, so a pass with any unfinished collection resolves no removal
   * report (`cursorsHeldForRemovals`) and does not read the owner's bin.
   */
  const unfinishedCollections = new Set<string>();

  /**
   * Set when somebody, or the migration's own state, told this pass to stop
   * (`whyItStops`, 2026-09-29): Pause, a grant taken back, the organisation
   * closed, this data type stopped by its owner. Same contract as the other
   * two in every respect that matters to the loop — no ledger row, no retry,
   * no failure — and reported apart from them so the reader is told that it
   * was a person or a lifecycle, not a clock or a meter.
   */
  let haltPause: HaltPause | undefined;

  /**
   * HAS THIS PASS STOPPED TAKING NEW WORK?
   *
   * One question, three reasons today, and every site that must respect a pause
   * asks it here instead of naming the reasons itself. There are FIVE such
   * sites — whether to list folders at all, whether to open the next folder,
   * whether to scan the next item, whether the folder's cursor may advance,
   * and whether the pass may conclude that something is gone
   * (`unfinishedCollections`). The fourth is the dangerous one for work: a
   * cursor advanced past a pause retires work nobody did, and the next pass,
   * the one the pause promises, would never list it again. The fifth is the
   * dangerous one for reports: it went unasked, and a stopped pass counted
   * every file it never reached as missing.
   *
   * That is precisely the shape this repository keeps paying for — a set of
   * conditions that agree by hand until somebody adds a third and updates
   * three of the four. `a-pass-that-stops-halfway-keeps-its-cursor.unit.test.ts`
   * drives the first two reasons through the first four sites, and
   * `a-pass-told-to-stop.unit.test.ts` drives the third through all five.
   *
   * Two of the five took the third reason with no edit at all: the cursor
   * gate, which asks `paused()`, and `unfinishedCollections`, which the gates
   * fill. The three gates that asked the deadline were edited, once each, to
   * ask `stopTakingNewWork()` (or, at the listing gate, `stopIfToldTo()` on its
   * own line beside the deadline's), because the question is asked where the
   * clock is read and not on every `paused()`. Said plainly rather than
   * claimed otherwise (review, 2026-09-29): "no site had to be edited" was
   * not true, and a reader adding a fourth reason would have trusted it.
   */
  const paused = (): boolean =>
    budgetPause !== undefined || deadlinePause !== undefined || haltPause !== undefined;

  /**
   * Stop if this pass's own deadline has arrived. Returns true when it just
   * did, so a caller can count what it never reached.
   *
   * Checked BEFORE work rather than after it, so the deadline bounds what the
   * pass starts rather than what it finishes: the item in flight when the
   * clock runs out is allowed to complete, and nothing new is begun.
   */
  const stopIfPastDeadline = (): boolean => {
    if (deadlinePause || deadline === undefined) return false;
    const at = now();
    if (at < deadline) return false;
    deadlinePause = {
      deadlineAt: new Date(deadline).toISOString(),
      ranForMs: at - startedAtMs,
    };
    // The same shape as the byte ceiling's sentence, and for the same reason:
    // whoever reads this log has to be able to tell a scheduled stop from a
    // failure without knowing this code (hard rule 9).
    log.info(
      `[sync] ${domain}: this pass has reached its own deadline after ${deadlinePause.ranForMs}ms ` +
        `and is stopping cleanly. This is a scheduled pause, not an error: nothing failed, no item ` +
        `is owed a retry, the cursors stay where they are, and the next scheduled pass continues ` +
        `from them. A migration larger than one pass crosses several by design.`,
    );
    return true;
  };

  /**
   * THE PASS ASKS WHETHER IT HAS BEEN TOLD TO STOP (2026-09-29).
   *
   * The owner pressed Pause while this loop was writing large files into a
   * Nextcloud target, and it went on writing for most of an hour. Its caller
   * re-read the migration between data types only, and inside one the loop
   * knew two reasons to stop: the day's bytes, and its own deadline fifty
   * minutes out. So it is handed the caller's between-types question
   * (`whyItStops`) and asks it here, beside its deadline and at the same
   * gates, so that a Pause, a grant taken back, a closed organisation or a
   * data type its owner stopped is heard within `PASS_REREAD_EVERY_MS` plus
   * whatever is already in flight, and not fifty minutes later.
   *
   * By the pass's own clock and not per item: an asking is a database
   * transaction of several statements (counted at `PASS_REREAD_EVERY_MS`), and
   * per item it would roughly double the pass's ledger traffic for an answer
   * that almost never changes. The first asking is at the first gate: that
   * repeats the caller's own read by design, and covers the seconds spent
   * building credentials between the two.
   *
   * One asking at a time. Up to `concurrency` item bodies reach their gate
   * together, and each would otherwise find the interval over and ask; they
   * share the one in flight instead.
   *
   * Never asked again once it said stop, and never asked at all, with no
   * clock read, when nobody handed it in — every test that scripts this
   * loop's clock gate by gate.
   *
   * NOT caught. A question that could not be answered is not "go on": that
   * would be the swallowed error hard rule 9 forbids, on the one read that
   * decides whether the pass may keep writing. It fails the pass instead, as
   * a ledger that cannot answer `find` already does.
   */
  let lastAskedAt: number | undefined;
  let asking: Promise<boolean> | undefined;
  const stopIfToldTo = async (): Promise<boolean> => {
    if (haltPause || whyItStops === undefined) return false;
    if (asking) return asking;
    const at = now();
    if (lastAskedAt !== undefined && at - lastAskedAt < PASS_REREAD_EVERY_MS) return false;
    lastAskedAt = at;
    asking = (async () => {
      try {
        const reason = await whyItStops();
        if (reason === null) return false;
        haltPause = { reason, noticedAt: new Date(at).toISOString(), ranForMs: at - startedAtMs };
        // In the deadline's voice and for the same reason: whoever reads this
        // log has to be able to tell a stop from a failure without knowing
        // this code (hard rule 9), and this stop from the other two, whose
        // sentences name their clock and their meter. This one names neither.
        log.info(
          `[sync] ${domain}: this pass was told to stop after ${haltPause.ranForMs}ms, because ` +
            `${HALT_IN_WORDS[reason]}, and is stopping cleanly: what is in flight finishes and ` +
            `nothing new begins. This is a stop, not an error: nothing failed, no item is owed a ` +
            `retry, the cursors stay where they are, and whichever pass runs next continues from them.`,
        );
        return true;
      } finally {
        asking = undefined;
      }
    })();
    return asking;
  };

  /**
   * Whether to take the next piece of work, at the two gates inside the loop:
   * one question, so a fourth reason is one more line here and not a third
   * copy of the condition. The deadline is asked before the question because
   * it is synchronous and free, so when both land at one gate the deadline is
   * what this data type reports, and the caller's next read reports the rest.
   */
  const stopTakingNewWork = async (): Promise<boolean> =>
    paused() || stopIfPastDeadline() || (await stopIfToldTo());

  // The pass-start reading. A pass that begins with nothing left to spend
  // has no business listing anything — yesterday's pass already said why.
  if (downloadMeter) {
    const opening = await downloadMeter.budget.state(downloadMeter.tenantId, downloadMeter.provider);
    if (opening.remainingBytes <= 0) pauseNow(opening);
  }
  // …and a pass handed a deadline that has already passed lists nothing
  // either. Not a hypothetical: a run that waited in the queue longer than
  // its own budget arrives exactly like this, and listing a mailbox it cannot
  // act on would spend the source's rate budget to learn nothing.
  stopIfPastDeadline();
  // …and a pass told to stop since its caller last asked lists nothing either.
  // The deadline stays asked first and on its own line, so the clock readings
  // a scripted test counts at this gate are the ones they always were.
  if (!paused()) await stopIfToldTo();

  const listedNothing = paused();
  const listed = listedNothing ? [] : await timed(phases, 'listCollectionsMs', () => listFolders());
  // A window's mail is taken Inbox, then Sent, then the rest in the order the
  // source lists them (workplan 0170 §3.2 2), so the newest mail a person
  // reads first is in first. Every other pass keeps the source's order.
  const folders = window && domain === 'email' ? inboxThenSent(listed) : listed;
  // Stopped before listing a single folder: nothing was looked at, so nothing
  // may be concluded from what was not seen.
  if (listedNothing) fullyEnumerated = false;

  /**
   * KEPT IN STEP (workplan 0171 §5.3): a known message whose keywords at the
   * source are not the ones its row records as last written (`kw:` in
   * `source_version`). Only the source's change since then is patched at the
   * destination, as a difference: a keyword in neither set is not named, so
   * whatever the person did to it there stays. Never a move, a delete or a
   * re-copy, and nothing is fetched.
   *
   * - A row that recorded no keywords (every mail row before 0171) is given
   *   the source's whole set once, then recorded: before the cutover the
   *   destination is not where the person reads.
   * - Only a copy this product wrote. One found already there (`adopted`) is
   *   left as it is (hard rule 2): its keywords are recorded once, and a later
   *   change is counted with the other changes left on adopted copies.
   * - Nothing after the data type's cutover: the destination is where the
   *   person works then. A row with no record is recorded, as `record-version`
   *   records any other; nothing is written, counted or compared.
   * - A destination that cannot change a keyword (`updateKeywords` absent),
   *   or refuses, leaves the copy and its record as they were, so the change
   *   is still owed; said once per pass. A refusal holds the collection's
   *   keyword cursor (below), so the next pass is listed the change again and
   *   tries it. A source that keeps no keyword cursor and lists only what
   *   changed (Graph's delta) lists the message again when it next changes.
   * - A copy that is not where it was written any more (0092 T29) is asked for
   *   once for each change: its owner filed it elsewhere in the new account, or
   *   threw it away. The source's keywords are recorded as if written, since
   *   nothing can be written under that id again. Until then every pass asked
   *   the new account for each such email anew, and was listed every change of
   *   its folder since.
   * - A row that names no collection (written before collections were
   *   recorded) is left as it was before 0171: where its copy is cannot be
   *   told, and a patch by UID in the mailbox of the folder that lists it now
   *   could reach another message.
   * - A key one listing shows twice (`listedTwice`) is compared for neither.
   */
  let saidKeywordsUnchangeable = false;
  const keepKeywordsInStepUnguarded = async (
    known: LedgerRecord,
    item: Item,
    version: string,
    key: string,
    collectionIdOf: () => Promise<string>,
  ): Promise<void> => {
    if (known.collection === undefined || known.collection === '') {
      // Counted as the skip it was before 0171; nothing written or recorded.
      skipped += 1;
      return;
    }
    const now = keywordsOfVersion(version);
    const written = keywordsOfVersion(known.sourceVersion);
    const record = (): Promise<void> =>
      timed(phases, 'ledgerWriteMs', async () => {
        if (ledger.recordSourceVersion) {
          await ledger.recordSourceVersion(tenantId, mappingId, domain, key, version);
        } else {
          await ledger.recordUpdate({ ...known, sourceVersion: version });
        }
      });
    const ours = (known.status === 'copied' || known.status === 'updated') && known.targetId !== '';
    if (!ours && written !== undefined) {
      // An adopted copy's change is counted as `leave-adopted` counts one for
      // any other data type; any other row this product did not write is
      // passed over.
      if (known.status === 'adopted') changedButAdopted += 1;
      else skipped += 1;
      return;
    }
    // Already there, so counted as skipped whatever follows: patching a
    // copy's keywords is not copying it (and the totals a pass reports keep
    // meaning what they meant).
    skipped += 1;
    if (now === undefined) return;
    if (!sourceIsAuthorityOnExistence || !ours) {
      if (written === undefined) await record();
      return;
    }
    const change = written === undefined ? wholeKeywordSet(now) : keywordDifference(written, now);
    if (isNoKeywordChange(change)) {
      await record();
      return;
    }
    if (!updateKeywords) {
      keywordsLeft += 1;
      if (!saidKeywordsUnchangeable) {
        saidKeywordsUnchangeable = true;
        log.warn(
          `[sync] ${domain}: the destination cannot change a message's read, flagged or other ` +
            'keywords, so the changes made at the source since a message was copied are not ' +
            'carried there: those copies stay as they were written.',
        );
      }
      return;
    }
    let outOfReach: boolean;
    try {
      // Where the copy went, as written down with it (0092 T7), or where its folder goes now.
      const collectionId = known.targetCollection ?? (await collectionIdOf());
      const patched = await timed(phases, 'upsertMs', () =>
        updateKeywords(known.targetId, item, change, {
          collectionId,
          ...(known.targetVersion !== undefined ? { targetVersion: known.targetVersion } : {}),
          ...(known.sizeBytes !== undefined ? { sizeBytes: known.sizeBytes } : {}),
          ...(known.sentAt !== undefined ? { sentAt: known.sentAt } : {}),
        }),
      );
      outOfReach = patched?.outOfReach === true;
    } catch (err) {
      if (refusedTheConnection(err)) throw err;
      // Away: its folder is left out of this pass, and the next one compares again.
      if (leftTheFolderOut(err)) return;
      keywordsLeft += 1;
      keywordRefusals += 1;
      firstKeywordRefusal ??= loggableWords(aboutThese(err, namesOf(known)));
      return;
    }
    await record();
    if (outOfReach) {
      keywordsLeft += 1;
      keywordsOutOfReach += 1;
      return;
    }
    keywordsUpdated += 1;
  };
  /** A read or record of one message's keywords that failed (`keywordUpkeepFailures`). */
  const keywordUpkeepFailed = (err: unknown): void => {
    keywordsLeft += 1;
    keywordUpkeepFailures += 1;
    firstKeywordUpkeepFailure ??= loggableWords(err);
  };
  /**
   * `keepKeywordsInStepUnguarded`, and unable to fail the pass: what it throws
   * (the ledger's write of what was last written, which sits outside the
   * destination's own refusal) leaves the copy as it is, counted and held.
   * A copy patched whose record then failed is patched again by the next pass:
   * the difference is the same, and setting a keyword it has is no change.
   */
  const keepKeywordsInStep = async (
    known: LedgerRecord,
    item: Item,
    version: string,
    key: string,
    collectionIdOf: () => Promise<string>,
  ): Promise<void> => {
    try {
      await keepKeywordsInStepUnguarded(known, item, version, key, collectionIdOf);
    } catch (err) {
      if (refusedTheConnection(err)) throw err;
      keywordUpkeepFailed(err);
    }
  };
  /**
   * The collection's keyword cursor, read apart from its listing: one the
   * store cannot read is a pass that compares every known message of the
   * collection, never a collection left unread. Said once a pass.
   */
  const keywordCursorOf = async (keywordKey: string): Promise<SyncCursor | undefined> => {
    if (!cursors) return undefined;
    try {
      return await cursors.get(tenantId, mappingId, keywordKey);
    } catch (err) {
      if (!saidKeywordCursorUnread) {
        saidKeywordCursorUnread = true;
        log.warn(
          `[sync] ${domain}: a keyword cursor could not be read, so this pass compares every known ` +
            `message of its collection: ${loggableWords(err)}`,
        );
      }
      return undefined;
    }
  };
  /** Whether `classifyKnownItem`'s answer is one kept in step rather than rewritten. */
  const keywordAction = (action: KnownItemAction): boolean =>
    action === 'record-version' || action === 'rewrite' || action === 'leave-adopted';

  /**
   * Whether an earlier pass, or its owner, already ended on an item that has no
   * key (`keylessItemHash`), read from the row its failure left: left behind,
   * or out of attempts and waiting for a decision. Counted as a keyed one is,
   * and passed by.
   */
  const endedBefore = (row: LedgerRecord): boolean => {
    const action = classifyKnownItem(row, undefined);
    if (action === 'left-behind') {
      leftBehind += 1;
      return true;
    }
    if (action !== 'needs-decision') return false;
    needsDecision += 1;
    failures.push({
      domain,
      naturalKeyHash: row.naturalKeyHash,
      attempts: row.attemptCount ?? MAX_ITEM_ATTEMPTS,
      lastError: row.lastError ?? '(no error recorded)',
      needsDecision: true,
    });
    return true;
  };

  /**
   * The failures that stood when this pass began, by key: where one recorded
   * before its item had a key is looked for (`closeKeyless`). Asked once, so
   * that a pass with nothing failed asks nothing more of any item.
   */
  const stoodFailed = new Set(
    (await timed(phases, 'ledgerReadMs', () => ledger.listFailures(tenantId, mappingId, domain))).map(
      (f) => f.naturalKeyHash,
    ),
  );
  /**
   * WHERE THIS PASS MET WHAT WAITS FOR AN ANSWER and has no copy (0092 T32, 2027-01-01). Out of tries it is not asked
   * for again, so its row kept the folder of the last one. Once that had another name, or was gone, the failure was
   * taken for over, with the item in the next folder.
   */
  const metWaiting = new Map<string, { readonly row: LedgerRecord; readonly at: Array<{ readonly collection: string; readonly sourceRef?: string }> }>();
  const metWhileItWaits = (row: LedgerRecord, collection: string, handle: string | undefined): void => {
    if (domain === 'file' || hasACopy(row)) return;
    const met = metWaiting.get(row.naturalKeyHash) ?? { row, at: [] };
    met.at.push({ collection, ...(handle !== undefined ? { sourceRef: handle } : {}) });
    metWaiting.set(row.naturalKeyHash, met);
  };
  /**
   * A FAILURE RECORDED BEFORE ITS ITEM HAD A KEY IS OVER once it has one: from
   * here it is copied under that key, or fails under it. Its attempts go back
   * to none first, for the day it cannot be read again: a full listing reads a
   * message without an id every time, and failures with a good read in between
   * are not five in a row.
   */
  const closeKeyless = async (itemRef: string | undefined, naturalKeyHash: string): Promise<void> => {
    if (itemRef === undefined) return;
    const keyless = keylessItemHash(domain, itemRef);
    if (!stoodFailed.delete(keyless)) return;
    await timed(phases, 'ledgerWriteMs', async () => {
      await ledger.resolveFailure(tenantId, mappingId, keyless, 'retry');
      await ledger.supersedeFormerNames(tenantId, mappingId, domain, [
        { formerNaturalKeyHash: keyless, naturalKeyHash },
      ]);
    });
  };

  /**
   * AN ITEM A LISTING FOUND AND COULD NOT READ (2026-12-23) is a failure of that
   * item, recorded under the source's own reference for it and ending as any
   * other does. The next listing is its next attempt, so the collection's cursor
   * is held meanwhile, as for a fetch that failed.
   *
   * Not one of the failures in a row that end a pass: the listing was read, so
   * they say nothing of the account, and one calendar full of them must not
   * keep the others from being copied.
   */
  const recordUnreadable = async (item: UnreadableItem, collectionPath: string): Promise<void> => {
    scanned += 1;
    const keyless = keylessItemHash(domain, item.ref);
    const before = await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, keyless));
    if (before && endedBefore(before)) return;
    failed += 1;
    const reason = (item.error as Error)?.message ?? String(item.error);
    const category = statedFailureCategoryOf(item.error);
    const itemName = boundDisplayName(item.name);
    const row = await timed(phases, 'ledgerWriteMs', () =>
      ledger.recordFailure(
        {
          tenantId,
          itemType: domain,
          mappingId,
          naturalKeyHash: keyless,
          naturalKey: item.ref,
          ...(itemName !== undefined ? { displayName: itemName } : {}),
          collection: collectionPath,
          // No `sourceRef`, as for a message that could not be read (below).
          contentHash: '',
          targetId: '',
          createdAt: new Date().toISOString(),
          sizeBytes: 0,
          status: 'failed',
        },
        reason,
        { side: 'source', ...(category !== undefined ? { category } : {}) },
      ),
    );
    const attempts = row.attemptCount ?? 1;
    const parked = attempts >= MAX_ITEM_ATTEMPTS;
    if (parked) needsDecision += 1;
    failures.push({ domain, naturalKeyHash: keyless, attempts, lastError: reason, needsDecision: parked });
    log.warn(
      `[sync] ${domain}: item ${keyless.slice(0, 12)} was listed and could not be read ` +
        `(attempt ${attempts}/${MAX_ITEM_ATTEMPTS}): ` +
        withoutNames(loggableWords(item.error), [item.name, collectionPath]) +
        (parked ? ' — no further automatic retries; awaiting a decision' : ''),
    );
  };

  /**
   * A COLLECTION LEFT OUT OF THIS PASS, for what one side answered about it.
   * Throws `err` again when that is the account's failure and not the
   * collection's: at once, or as the third in a row. An answer about that one
   * collection and no other (`aboutOneFolder`) is never one of the three.
   *
   * The same answer again joins the reference of the first: a mailbox past its
   * destination's limit of folders is told so for every new one, every pass.
   */
  const leaveOut = async (folder: Folder, side: FailureSide, err: unknown): Promise<void> => {
    const collectionPath = collectionPathOf(folder);
    // For whoever logs it, here or further up: what its words may name.
    aboutThese(err, [collectionPath, folder.name]);
    const message = (err as Error)?.message ?? String(err);
    const category = classifyFailure(message, side, statedFailureCategoryOf(err) ?? networkIfAway(err));
    if (isTheConnections(err, category)) throw err;
    if (side === 'target' && isAway(err, category)) firstTimeAway ??= { by: err };
    failedInARow[side] = isAboutOneFolder(err) ? 0 : failedInARow[side] + 1;
    if (failedInARow[side] >= ABORT_AFTER_CONSECUTIVE_UNREAD_COLLECTIONS) throw err;
    firstUnreadError ??= err;
    if (side === 'target' && category === 'target_full') {
      noRoomFor.folders += 1;
      lastWantOfRoom = err;
    }
    // Without the collection's name, in the refusal's words too: the operator's
    // log is metadata, and the name reaches the customer's own status line
    // through the result.
    const errorWithoutNames = loggableWords(err);
    const answer = `${side} ${category} ${errorWithoutNames}`;
    let reference = loggedAs.get(answer);
    if (reference === undefined) {
      const event = newAppEvent({
        level: 'warn',
        event: `sync.${domain}.collection-${side === 'source' ? 'unread' : 'refused'}`,
        tenantId,
        mappingId,
      });
      reference = event.reference;
      loggedAs.set(answer, reference);
      log.warn(
        `[sync] ${domain}: ${side === 'source' ? 'a collection could not be listed' : 'the destination would not make a collection'}, ` +
          `so this pass skips it and asks for it again on the next; nothing in it is concluded meanwhile ` +
          `[ref ${reference}]: ${errorWithoutNames}`,
      );
      await recordAppEvent(event);
    }
    unreadCollections.push({
      collection: collectionPath,
      // What the owner calls it. A mail folder's and a file folder's path is
      // already its name, and says which of two "Archive" folders it is; a
      // calendar's or an address book's path is an address, and its name is
      // what the owner gave it.
      name: domain === 'email' || domain === 'file' ? collectionPath : (folder.name ?? collectionPath),
      ...(side === 'target' ? { side } : {}),
      error: message,
      errorWithoutNames,
      category,
      reference,
    });
    unfinishedCollections.add(collectionPath);
  };

  // Where the earlier passes put the copies of each collection, once for the whole pass.
  const homes =
    idsWithinCollection || collectionsStayApart ? await ledger.collectionHomes?.(tenantId, mappingId, domain) : undefined;
  /** And what this pass was answered for each, beside it: one with no copy yet is in no row. */
  const placesOfThisPass = new Map<string, string>();
  /**
   * What the other collections of the source have in the new account (`collectionsStayApart`). Those
   * it lists alone: one that is gone, or has another address since, keeps no name from another.
   */
  const placesOfOthers = (collectionPath: string): ReadonlySet<string> =>
    new Set(
      [...(homes ?? []), ...[...placesOfThisPass].map(([other, at]) => [other, [at]] as const)]
        .filter(([other]) => other !== collectionPath && (collectionsThereAre.has(other) || furtherPlaces?.leftAlone?.(other) === true))
        .flatMap(([, places]) => places),
    );

  /** And what an earlier pass was told of one that has no row of its own (`sharedPlaceKey`). */
  const placesKept = new Map<string, string>();
  for (const at of furtherPlaces?.oneCopyInOnePlace ? folders.map(collectionPathOf) : []) {
    const kept = (await cursors?.get(tenantId, mappingId, sharedPlaceKey(domain, at)))?.value;
    if (kept !== undefined) placesKept.set(at, kept);
  }
  /** What a collection of the source has in the new account, as far as it is known. */
  const placesFor = (at: string) => [...(homes?.get(at) ?? []), ...[placesOfThisPass.get(at), placesKept.get(at)].filter((place) => place !== undefined)];
  /** Whether two collections of the source have one place in the new account, and an item in both one copy (0092 T22). */
  const standTogether = (one: string, other: string): boolean => {
    if (furtherPlaces?.oneCopyInOnePlace !== true) return false;
    const others = placesFor(other);
    return placesFor(one).some((place) => others.includes(place));
  };
  /** And whether any other one has the place of this: the new account has one address book, say, for several. */
  const sharesItsPlace = (at: string): boolean => [...collectionsThereAre].some((other) => other !== at && standTogether(at, other));

  const findMany = ledger.findMany?.bind(ledger);
  /** The rows of an item's further places, where a further place gets a copy at all (0092 T13). */
  const placesOf = furtherPlaces?.apart() ? ledger.placesOf?.bind(ledger) : undefined;
  const collectionsThereAre = new Set(folders.map(collectionPathOf));
  /** Where this migration's copies stand, for a target that counts some names as one (0058 T19). */
  const copiesByPlace =
    standsAt && ledger.whereCopiesStand && ledger.renameItem
      ? new CopiesByPlace({ whereCopiesStand: ledger.whereCopiesStand.bind(ledger) }, tenantId, mappingId, domain)
      : undefined;
  /** Whether the source reports a removal by the item's handle: then a row keeps the one it has now. */
  const keepsHandles = furtherPlaces?.namesWhatLeft() === true;
  /** The collections listed from a cursor, by a source that then names what left them; and what did. */
  const saidWhatLeft = new Set<string>();
  const refsThatLeft = new Set<string>();
  /** And all that a source said left, one that lists everything every time included. */
  const saidToHaveLeft = new Set<string>();
  /** Collections that this pass read from their beginning. Some sources never do anything else. */
  const readFromItsBeginning = new Set<string>();
  /** Of those, the ones that nothing left. */
  const keptEverything = new Set<string>();
  const wasRead = (at: string): boolean => seenByCollection.has(at) && !unfinishedCollections.has(at);
  /**
   * Whether a collection holds an item now, by what this pass saw of it. Undefined when it cannot
   * tell: the collection comes later, was not finished, or was listed without saying what is there.
   */
  const holdsNow = (at: string, itemKey: string): boolean | undefined => {
    if (seenByCollection.get(at)?.has(itemKey) === true || alsoHere.get(at)?.has(itemKey) === true) return true;
    if (!collectionsThereAre.has(at) || (wasRead(at) && seenWhole.has(at))) return false;
    return undefined;
  };
  /**
   * And whether a row's item is still where its copy was made from. A source that names what left a
   * collection says so once, by the row's own handle. So an item it does not name is there, unless
   * an earlier pass heard that it left, and put that on the row.
   */
  const isAtHome = (row: LedgerRecord): boolean | undefined => {
    const at = row.collection ?? '';
    if (furtherPlaces?.leftAlone?.(at)) return true;
    const held = holdsNow(at, row.placeOf ?? row.naturalKeyHash);
    if (held !== undefined || !wasRead(at) || row.sourceRef === undefined) return held;
    // Read from its beginning, one of the last ninety days does not show all that is in it. What left it since then is heard all the same (0092 T30).
    if (!saidWhatLeft.has(at)) return keepsHandles && saidToHaveLeft.has(row.sourceRef) ? false : undefined;
    const toldBefore = row.movedToCollection ?? row.deletionReportedAt ?? row.deletionTrashedAt;
    return toldBefore === undefined && !refsThatLeft.has(row.sourceRef);
  };
  /**
   * And whether an item that moved is still where it went. A source that names what left a
   * collection names it by its handle there, which is on the row of a move that was sure (0092
   * T15). Of any other, that nothing left that collection says it is there.
   */
  const isWhereItWent = (row: LedgerRecord): boolean | undefined => {
    const at = row.movedToCollection ?? '';
    const held = holdsNow(at, row.placeOf ?? row.naturalKeyHash);
    if (held !== undefined || !wasRead(at) || !saidWhatLeft.has(at)) return held;
    if (row.movedRef !== undefined) return !refsThatLeft.has(row.movedRef);
    return keptEverything.has(at) ? true : undefined;
  };
  /**
   * SIGHTINGS NOBODY COULD JUDGE YET: the item was copied from a collection that this pass had
   * still to list. Asked again after the last one, and only then does their collection's
   * cursor move, or a pass that stops in between would leave them out for good.
   */
  const askedAgainAtTheEnd: Array<{
    readonly folder: Folder;
    readonly again: ReadonlyArray<() => Promise<void>>;
    /** And after all of those, of every collection: new files that lie where another one's row still is (0058 T29). */
    readonly afterThat: ReadonlyArray<() => Promise<void>>;
    /** As many at once as the collection's own loop took. */
    readonly atOnce: number;
    /** Moves the cursor, where the collection's own loop found that it may. */
    readonly keepCursor?: () => Promise<void>;
  }> = [];
  /** Collections with a sighting that could not be judged at the end either. */
  const stillNotKnown = new Set<string>();
  /** The collections that start over, and what left them until now, of a source that names it (0092 T30). */
  const meanwhile = cursors?.forget
    ? new WhatLeftMeanwhile(cursors as CursorStore & Required<Pick<CursorStore, 'forget'>>, tenantId, mappingId, keepsHandles || saysOnceWhatLeft)
    : undefined;
  /** The collections whose cursor this pass kept, by its key. */
  const keptItsCursor = new Set<string>();

  // PAST ITS SWITCH, put down for the passes that come after a way back (below).
  const switchedKey = sinceTheSwitchKey(domain);
  const sinceTheSwitch = (await cursors?.get(tenantId, mappingId, switchedKey))?.value;
  if (cursors && !sourceIsAuthorityOnExistence && sinceTheSwitch !== 'switched') await cursors.set(tenantId, mappingId, switchedKey, { value: 'switched' });
  /** Its switch was undone, now or some day before. Then a copy can stand under another name than its file's (0058 T30). */
  const wasSwitchedBack =
    refStaysWithItem === true &&
    sourceIsAuthorityOnExistence &&
    (sinceTheSwitch !== undefined || (await cursors?.get(tenantId, mappingId, FILES_WERE_SWITCHED_BACK_KEY)) !== undefined);

  /** The cursors forgotten for that, which nothing later in this pass writes down after all. */
  const startsOverNext = new Set<string>();
  /** Has a collection read from its beginning by whoever lists it first from here on, and what left it until then asked as well. */
  const startOver = async (cursorKey: string | undefined): Promise<void> => {
    if (cursorKey === undefined || !cursors?.forget) return;
    await meanwhile?.tellTheNext(cursorKey, (await cursors.get(tenantId, mappingId, cursorKey)) ?? undefined);
    await cursors.forget(tenantId, mappingId, cursorKey);
  };
  /** Has the next pass do so. */
  const listInFullNext = async (collection: string): Promise<void> => {
    const cursorKey = cursorKeyFor(domain, collection, window);
    if (cursorKey === undefined || !cursors?.forget || startsOverNext.has(cursorKey)) return;
    startsOverNext.add(cursorKey);
    await startOver(cursorKey);
  };

  // THE NAMES THAT ANOTHER FILE HAS, ASKED ABOUT AGAIN (0058 T23, 2027-01-01). One can be free by now: its owner gave that file
  // another name in the new account, so that ours can come as well. A source that tells only what changed would not name ours
  // again, so its folder is read from the beginning. And where something else stands there than then, it is held against
  // the row once more (`a-name-that-is-taken.ts`). So is what an earlier release found there without a look at it.
  const askedAbout: LedgerRecord[] = [];
  /** What the row alone cannot tell, for its bytes were made for us: this pass holds the file itself against what stands there. */
  const heldAgainstTheFile = new Set<string>();
  if (whatStandsAt && ledger.namesToAskAbout && ledger.recordNameTaken && cursors?.forget) {
    const readAnew = new Set<string>();
    const readFromTheBeginning = async (at: string): Promise<void> => {
      if (!readAnew.has(at)) await startOver(cursorKeyFor(domain, at, window));
      readAnew.add(at);
    };
    /** Folders of which the new account did not say what stands there. After three of them the next pass goes on from here. */
    const didNotSay = new Set<string>();
    let toRead = NAMES_READ_IN_A_PASS;
    const untilKey = namesAskedUntilKey(domain);
    const before = (await cursors.get(tenantId, mappingId, untilKey))?.value;
    const names = await timed(phases, 'ledgerReadMs', () => ledger.namesToAskAbout!(tenantId, mappingId, domain, NAMES_LOOKED_AT_IN_A_PASS, before));
    // Of those that nobody looked at there can be more. Their last folder here, for the taken ones are all in this list.
    const notLookedAt = names.filter(({ nameTaken }) => nameTaken === undefined);
    let until = notLookedAt.length === NAMES_LOOKED_AT_IN_A_PASS ? notLookedAt.at(-1)?.collection : undefined;
    for (const row of names) {
      const { naturalKey: name, collection: at = '', nameTaken: then } = row;
      if (name === undefined || didNotSay.has(at)) continue;
      if (didNotSay.size === 3 || (await stopTakingNewWork())) {
        until = [...didNotSay].at(-1) ?? at;
        break;
      }
      if (then !== undefined) askedAbout.push(row);
      let there: WhatStandsThere | undefined;
      try {
        there = await timed(phases, 'collectionSetupMs', () => whatStandsAt(name));
      } catch (err) {
        // The connection itself is refused, for this folder as for any other: the pass will meet that, and say it. The next
        // one begins after this folder all the same, for the words of an error can hold the name of a file.
        if (isTheConnections(err, classifyFailure((err as Error)?.message ?? String(err), 'target', categoryOfAnAccountsFailure(err)))) {
          until = at;
          break;
        }
        // No answer is no free name. Nothing of this pass hangs on it, and the next one asks again.
        didNotSay.add(at);
        log.warn(`[sync] ${domain}: could not ask what stands under a name in the new account: ${loggableWords(aboutThese(err, [name]))}`);
        continue;
      }
      if (there === undefined) {
        if (then !== undefined) await readFromTheBeginning(at);
        // What its owner threw away there since is not missed for its name. Nor is it a copy that is there.
        else await ledger.recordNameTaken(tenantId, mappingId, domain, row.naturalKeyHash, null);
        continue;
      }
      if (there.is === then) continue;
      const { is, read } = there;
      let tooMany = false;
      try {
        const another = await isAnotherFile(asItsRowHasIt(row), {
          ...there,
          read: async () => {
            tooMany = toRead === 0;
            if (tooMany) return undefined;
            toRead -= 1;
            return read();
          },
        });
        if (tooMany) continue;
        if (another && rendersSome) {
          heldAgainstTheFile.add(row.naturalKeyHash);
          if (then === undefined) askedAbout.push(row);
          await readFromTheBeginning(at);
        } else await ledger.recordNameTaken(tenantId, mappingId, domain, row.naturalKeyHash, another && is);
      } catch (err) {
        // This one file could not be read there, so nobody can say. Its row stays as it is, and the next pass asks again.
        log.warn(`[sync] ${domain}: could not read a file in the new account, to see which one has the name: ${loggableWords(aboutThese(err, [name]))}`);
      }
    }
    if (until !== undefined) await cursors.set(tenantId, mappingId, untilKey, { value: until });
    else if (before !== undefined) await cursors.forget(tenantId, mappingId, untilKey);
  }
  /** What the old account has no more under a name that another file has is not missed for it, and is not asked about (T23). */
  const notMissedAnyMore = async (row: LedgerRecord): Promise<void> => {
    await timed(phases, 'ledgerWriteMs', () => ledger.recordNameTaken!(tenantId, mappingId, domain, row.naturalKeyHash, ''));
  };

  for (const folder of folders) {
    // Set mid-pass by the pre-fetch gate below: stop LISTING new folders too.
    // Counted rather than merely broken out of: "stopped with four
    // collections still to go" is a different sentence from "finished".
    if (await stopTakingNewWork()) {
      collectionsNotReached += 1;
      unfinishedCollections.add(collectionPathOf(folder));
      continue;
    }
    // Hoisted: this is the source collection PATH (as opposed to the target's
    // handle for it, `collectionIdOf` below), and it is needed three times —
    // for the cursor, for the ledger row, and for move detection.
    //
    // '/' rather than '' for the ROOT, and that substitution is load-bearing.
    // A WebDAV connection's own root really does report `path: ''`
    // (`WebdavFileSource.toRelativePath` returns the empty string for the
    // collection that IS the base), and '' is exactly the value the ledger
    // reads as "collection never recorded". Left as-is, every file sitting
    // directly in the user's file root — the commonest layout there is — was
    // recorded as having no collection, and so could never be reported as
    // moved: `classifyKnownItem` skips it and `placedItems` filters it out.
    // The feature was silently inert for the majority of files.
    //
    // Changing it re-keys the ROOT folder's cursor once, costing that one
    // folder a single full re-list. Cursors are non-authoritative (ADR-0020),
    // the re-list is idempotent, and no other folder is affected — a far
    // cheaper price than two subtly different names for the same collection.
    const collectionPath = collectionPathOf(folder);
    // Where this collection's cursor lives: its content cursor, or for a
    // window a 90-day migration's own (`windowCursorKey`), or for phase A
    // nowhere at all (workplan 0170 §3.2 3).
    const cursorKey = cursorKeyFor(domain, collectionPath, window);
    const prev = cursors && cursorKey !== undefined ? await cursors.get(tenantId, mappingId, cursorKey) : undefined;
    // Read before, and told to start over: its place in the new account was made then (0092 T30). So is one whose
    // cursor was kept for all data types alike until now (T31).
    const startsOver =
      prev === undefined &&
      cursorKey !== undefined &&
      (await meanwhile?.startsOver(cursorKey, cursorKeyOfAll(collectionPath, window))) === true;
    // Mail's keyword cursor (workplan 0171 §5.3) is kept beside the content
    // cursor, under that cursor's own key: a 90-day migration's window keeps
    // its own, so a pass of everything never starts from a cursor whose pass
    // compared only the window. Nowhere in phase A, which keeps no cursor.
    const keywordKey = versionIsKeywords && cursorKey !== undefined ? keywordCursorKey(cursorKey) : undefined;
    // The keyword patches refused, and the keyword reads and records failed,
    // so far, before this collection's items, any of which can reach
    // `keepKeywordsInStep` too: one here holds this collection's keyword
    // cursor, and no other's.
    const keywordHoldsBefore = keywordRefusals + keywordUpkeepFailures;
    // Gmail's All Mail (`catchAll`): what it lists that another collection
    // already carried is left as it is, below.
    const catchAllHere = catchAll?.(folder) === true;

    // A COLLECTION AN EARLIER PASS MADE READY IS MADE READY AGAIN ONLY WHEN
    // SOMETHING IS WRITTEN INTO IT (2026-09-29).
    //
    // `ensureCollection` used to run for every collection, before its listing,
    // on every pass. On a WebDAV target it lists the collection's parent
    // directory there, so a pass that found nothing new still asked the target
    // about every folder it had: the owner's Microsoft migration spent 14 of a
    // pass's 16 minutes doing so, and wrote nothing. A collection with a
    // cursor was made ready by the pass that stored that cursor, so its target
    // side is only asked again once an item in it needs writing. A collection
    // without one, new or never read through, is made ready first, as before:
    // an empty folder the source holds is still made on the target the first
    // time a pass sees it. Not one that starts over (0092 T30): its owner may
    // have thrown it away on the target since, and it would come back empty.
    //
    // One promise per collection, so items written at once share one call. A
    // refusal of that one folder fails those items, each recorded, where it
    // used to fail the pass before the listing. A refusal of the CONNECTION
    // ends the pass (2026-12-30; `connectionRefused`).
    //
    // UNDER A TEST MARKER, NOT ON FIRST SIGHT (workplan 0162 §4). A test
    // migration reads a real account and copies a few marked items out of it,
    // and making every collection it sees would put every one of the owner's
    // folders, labels and calendars on the test target, empty. So with a
    // marker a collection is made when its first marked item is written, by
    // the same `collectionIdOf` every write already awaits, and a collection
    // holding none is never made at all. Without one, nothing changes.
    //
    // AND SO IT IS AFTER THE SWITCH (0058 T22). Only what is new is copied by then, and somebody who
    // tidies the old account up makes folders there to put things away in: all of them came to the new
    // one, empty. One that is refused is left out, as it is before the switch, and none of its items pays.
    //
    // A SERVER THAT IS AWAY LEAVES THE FOLDER OUT (2026-12-30; `leftOutFor`).
    let targetCollection: Promise<string> | undefined;
    leftOutFor = undefined;
    const collectionIdOf = (): Promise<string> =>
      (targetCollection ??= timed(phases, 'collectionSetupMs', () => ensureCollection(folder, homes?.get(collectionPath), collectionsStayApart ? placesOfOthers(collectionPath) : undefined)).then(
        (id) => {
          placesOfThisPass.set(collectionPath, id);
          targetAnswered = true;
          failedInARow.target = 0;
          return id;
        },
        (err: unknown) => {
          const category = classifyFailure((err as Error)?.message ?? String(err), 'target', categoryOfAnAccountsFailure(err));
          // With what its words may name, for whoever logs the pass it ends.
          if (isTheConnections(err, category)) connectionRefused = { by: aboutThese(err, [collectionPathOf(folder), folder.name]) };
          if (isAway(err, category) || !sourceIsAuthorityOnExistence) leftOutFor = { by: err };
          if (!isAway(err, category)) targetAnswered = true;
          throw err;
        },
      ));
    // ONE THE DESTINATION WILL NOT MAKE IS LEFT OUT, NOT THE PASS (2026-12-24;
    // the owner's "2a" for the source, 0055 T3 (e)). It ended the pass, and as
    // it never gets a cursor every later pass met it here again: no folder
    // after it was ever copied. Its items are not asked for either, since they
    // have nowhere to go, and it would fail each of them instead of itself.
    //
    // A FILE FOLDER INSIDE IT FOLLOWS IT, not asked for: it can only be made
    // inside the one that was refused. Mail's folders are each asked for, since
    // nothing here knows a source's separator, and a mail server can make a
    // folder whose parent it holds none of.
    if (prev === undefined && !startsOver && !markedOnly && sourceIsAuthorityOnExistence) {
      const around =
        domain === 'file'
          ? unreadCollections.find((u) => u.side === 'target' && collectionPath.startsWith(`${u.collection}/`))
          : undefined;
      if (around) {
        unreadCollections.push({ ...around, collection: collectionPath, name: collectionPath });
        unfinishedCollections.add(collectionPath);
        continue;
      }
      try {
        await collectionIdOf();
      } catch (err) {
        await leaveOut(folder, 'target', err);
        continue;
      }
    }
    phases.collectionsOpened += 1;

    // A COLLECTION THE SOURCE WILL NOT LIST IS SKIPPED, NOT THE PASS
    // (2026-09-29; 0055 T3 (e), the owner's "2a"). The source has spent its own
    // retries by the time this throws. The collection joins those the pass did
    // not finish, which is what keeps every conclusion about it away: no item
    // in it is counted absent, no removal report is resolved, and its cursor is
    // not touched. Three in a row, or none listed at all, is the source failing
    // and not a folder, and ends the pass as before.
    let listing: Awaited<ReturnType<typeof listSince>>;
    try {
      // The keyword cursor, given to the source beside the content cursor and
      // never in its place.
      const keywordCursor = keywordKey !== undefined ? await keywordCursorOf(keywordKey) : undefined;
      const options: ListOptions | undefined =
        window || keywordCursor
          ? {
              ...(window ? { since: window.since } : {}),
              ...(keywordCursor ? { keywordCursor } : {}),
            }
          : undefined;
      listing = await timed(phases, 'collectionListingMs', () =>
        options ? listSince(folder, prev, options) : listSince(folder, prev),
      );
    } catch (err) {
      if (err instanceof OurBooksRefused) throw err.cause;
      // While an email is listed, its copy can be asked when it was sent (0092 T17).
      await leaveOut(folder, failureSideOf(err) ?? 'source', err);
      continue;
    }
    failedInARow.source = 0;
    listedOne = true;
    collectionsRead += 1;
    const { nextCursor, listedElsewhere } = listing;
    const leftMeanwhile =
      prev === undefined && cursorKey !== undefined
        ? await meanwhile?.of(cursorKey, nextCursor, async (before) => {
            try {
              return (await timed(phases, 'collectionListingMs', () => listSince(folder, before))).removed ?? [];
            } catch (err) {
              // Too old a cursor, perhaps. Then nothing is heard, as it was before, and the reading itself goes on.
              log.warn(
                `[sync] ${domain}: a collection that is read from its beginning could not say what left it until now: ` +
                  loggableWords(aboutThese(err, [collectionPath, folder.name])),
              );
              return [];
            }
          })
        : undefined;
    const removed = leftMeanwhile?.length ? [...(listing.removed ?? []), ...leftMeanwhile] : listing.removed;
    // A WINDOW SETS ASIDE WHAT IS OLDER THAN IT, as a marker sets aside what
    // does not carry it (workplan 0170 §3.2 1). A source may ignore `since`;
    // this check is the one that decides.
    const { items, unmarked } = window ? splitByWindow(listing.items, listing.unmarked, window.holds) : listing;
    // Mail (workplan 0171 §5.3): the known messages this listing saw, with
    // their keywords now, compared after the items below. A window's pass
    // compares only what its window holds (§5.4): nothing it set aside.
    const keywordChanges =
      versionIsKeywords && sourceVersion && listing.keywordChanges
        ? window
          ? listing.keywordChanges.filter((item) => window.holds(item))
          : listing.keywordChanges
        : [];
    // A key this listing shows twice (two messages with one Message-ID in one
    // folder: a list's copy and a direct one) names one copy at the
    // destination and two sets of keywords at the source. Which one the person
    // means cannot be told, and comparing both would set and take off the same
    // flag on alternate passes, so neither is compared: the copy keeps what it
    // was written with.
    const listedTwice = versionIsKeywords ? keysListedTwice([...items, ...keywordChanges], naturalKey) : new Set<string>();
    const seenHere = seenByCollection.get(collectionPath) ?? new Set<string>();
    seenByCollection.set(collectionPath, seenHere);
    // Whether an item of this collection waits, at the data ceiling or for its
    // writer: then its cursor stays, so a later pass lists it again (below).
    const waitedBeforeThisCollection = waiting();

    // Set aside, NOT acted on here. Resolving a removal report needs to know
    // whether the same item turned up anywhere else in this pass — a UID moved
    // between two calendars is reported as a removal from the first and an
    // arrival in the second — and that is only knowable once every folder has
    // been listed. Acting per folder would report a move as a deletion whenever
    // the destination happened to be listed later.
    // Collected only while the source is still the authority on what exists.
    // After cutover this is the first of the three deletion producers, and
    // leaving the hrefs uncollected is what makes `resolveReportedRemovals`
    // below unreachable rather than merely unhelpful.
    if (sourceIsAuthorityOnExistence) {
      for (const href of removed ?? []) reportedRemovals.push(href);
    }
    for (const href of removed ?? []) saidToHaveLeft.add(href);
    if (prev === undefined || listing.startedOver) readFromItsBeginning.add(collectionPath);
    // And whatever the source decides by now, what left says where a mail still lies.
    if (keepsHandles && prev !== undefined && !listing.startedOver) {
      saidWhatLeft.add(collectionPath);
      if ((removed?.length ?? 0) === 0) keptEverything.add(collectionPath);
      for (const ref of removed ?? []) refsThatLeft.add(ref);
    }
    // What a test migration's marker set aside is still here, and is asked
    // about where the removals above are resolved (`setAsideKeys`). Keyed by
    // the one function every listed item is keyed by; a message the listing
    // could not key matches no row, and is passed over.
    for (const left of unmarked ?? []) {
      const key = naturalKey(left);
      if (key !== undefined) setAsideKeys.add(key);
      // And the handle it is listed under, for the bin (`listedFileRefs`).
      const ref = gathersFileRefs ? sourceRef?.(left) : undefined;
      if (ref && key !== undefined) listedFileRefs.set(ref, key);
    }
    if (listing.alsoHere) alsoHere.set(collectionPath, new KeysSeenAlive(listing.alsoHere));
    if (gathersFileRefs) for (const { ref } of listing.unreadableItems ?? []) unreadFileRefs.add(ref);
    // And of every file that is listed, whatever becomes of it below. One that fails is there, and so is one that this pass stops before.
    /** Names of files whose copy was removed here on its owner's word, and that are back. The row under the name can be another file's by now. */
    const backAfterRemoval = new Set<string>();
    /** And names of files that their owner chose to migrate without, and that are there again: the same. */
    const backAndLeftBehind = new Set<string>();
    const wereRemoved = refStaysWithItem && items.length > 0 ? await removedKeys() : undefined;
    const someWereLeftBehind = refStaysWithItem && items.length > 0 && (await timed(phases, 'ledgerReadMs', () => leftBehindFiles.areThere()));
    for (const item of gathersFileRefs ? items : []) {
      const ref = sourceRef?.(item);
      const key = ref ? naturalKey(item) : undefined;
      if (!ref || key === undefined) continue;
      listedFileRefs.set(ref, key);
      if (wereRemoved && wereRemoved.size > 0 && wereRemoved.has(removedFileKeyHash(key, ref))) backAfterRemoval.add(key);
      const name = someWereLeftBehind ? naturalKeyText?.(item) : undefined;
      if (name === undefined) continue;
      const isBack = await timed(phases, 'ledgerWriteMs', () =>
        leftBehindFiles.liesThere({ name, collection: collectionPath, itemKey: key, number: ref, goesByName: sourceIsAuthorityOnExistence }),
      );
      if (isBack) backAndLeftBehind.add(key);
    }

    // Seed the seen-set with everything the collection holds, so a
    // cursor-limited pass still knows what is THERE and not only what changed.
    if (listCollectionKeys) {
      try {
        for (const k of await timed(phases, 'collectionListingMs', () => listCollectionKeys(folder))) {
          if (!backAfterRemoval.has(k) && !backAndLeftBehind.has(k)) seenHere.add(k);
        }
        seenWhole.add(collectionPath);
      } catch (err) {
        // Degrade the DETECTOR, not the pass. This listing moves no data — it
        // only decides whether we can distinguish a move from a deletion — and
        // failing an entire migration because a diagnostic PROPFIND hiccuped
        // would trade a real copy for a report. Said out loud, not swallowed:
        // the pass then knows its key set is incomplete and reports nothing
        // rather than reporting the collection as vanished.
        fullyEnumerated = false;
        // And on the operator's log page (0129 T1), under the reference this
        // line carries: the page shows that it happened, the line says why.
        const unread = newAppEvent({
          level: 'warn',
          event: `sync.${domain}.keys-unreadable`,
          tenantId,
          mappingId,
        });
        log.warn(
          `[sync] ${domain}: could not enumerate a collection's keys, so moved and deleted ` +
            `items will not be reported this pass [ref ${unread.reference}]: ` +
            loggableWords(aboutThese(err, [collectionPath, folder.name])),
        );
        await recordAppEvent(unread);
      }
    } else if (prev !== undefined) {
      fullyEnumerated = false;
    }
    if (listing.alsoHere || (window === undefined && (prev === undefined || listing.startedOver))) seenWhole.add(collectionPath);

    // The ledger asked about this collection's items a window at a time, where
    // it can be (`ledgerReadAhead`); asked one item at a time where it cannot.
    const ahead = findMany
      ? ledgerReadAhead(items, naturalKey, (keys) => findMany(tenantId, mappingId, domain, keys), domain)
      : undefined;

    /** Whether the next pass reads a collection from its beginning, for the emails that share a Message-ID (0092 T17). */
    const isReadWholeNext = (at: string): boolean =>
      letters !== undefined && cursors?.forget !== undefined && sourceIsAuthorityOnExistence && collectionsThereAre.has(at) && !letters.wasRead(at);

    /**
     * WHICH ROW THIS SIGHTING IS OF (0092 T13), for an item the ledger has from another
     * collection: that row, the row of the copy in this one, or none yet, when this is a
     * further place of it that has no copy. `later` while nobody can say.
     */
    const rowOfThisPlace = async (
      first: LedgerRecord,
      itemKey: string,
      now: {
        readonly version?: string | undefined;
        readonly digest?: string | null | undefined;
        readonly handle?: string | undefined;
        readonly last: boolean;
      },
    ): Promise<
      | {
          readonly row?: LedgerRecord;
          readonly key: string;
          readonly toldInVain?: ReadonlyArray<string>;
          /** The row's item left the collection its copy was made from, and this is it (0092 T15). */
          readonly surelyMoved?: boolean;
        }
      | 'later'
    > => {
      const theItems = { row: first, key: itemKey };
      // WHAT WAS A DRAFT WHEN IT WAS COPIED, and was sent since (0092 T16).
      const isADraft = (row: LedgerRecord): boolean => furtherPlaces?.drafts?.(row.collection ?? '') === true;
      const wasSent = isADraft(first) && furtherPlaces?.drafts?.(collectionPath) !== true;
      const askForPlaces = placesOf ?? (wasSent ? ledger.placesOf?.bind(ledger) : undefined);
      /** Whether this very item is the row's: its handle here is on the row, or its first collection holds it no more. */
      const isTheRows = (row: LedgerRecord): boolean =>
        (now.handle !== undefined && row.movedRef === now.handle) || holdsNow(row.collection ?? '', itemKey) === false;
      /** Whether its first collection is still to be listed by this pass, and may have the item again. */
      const firstStillToCome = ({ collection: at = '' }: LedgerRecord): boolean =>
        !now.last && collectionsThereAre.has(at) && !seenByCollection.has(at);
      // ITS COPY HERE WAS REMOVED ON ITS OWNER'S WORD, and stays so. But what lay in another place as well, and has a
      // copy for that one, can have been put back here from there (0092 T34). Then that copy is the item's, wherever it
      // is, and goes on being followed.
      const removedHere = first.status === 'tombstoned' && !liesElsewhere(first, collectionPath);
      if (!askForPlaces || catchAllHere || (!liesElsewhere(first, collectionPath) && !removedHere)) return theItems;
      if (furtherPlaces?.oneCopyInOnePlace && !removedHere) {
        // Where this one goes is known once it was asked for. It is written down before this one's cursor can move on.
        await collectionIdOf();
        const place = placesOfThisPass.get(collectionPath);
        if (place !== undefined && placesKept.get(collectionPath) !== place && standTogether(first.collection!, collectionPath)) {
          placesKept.set(collectionPath, place);
          await cursors?.set(tenantId, mappingId, sharedPlaceKey(domain, collectionPath), { value: place });
        }
        if (standTogether(first.collection!, collectionPath)) {
          // Whether it left the other one is said by that one's listing: later in this pass, or in the next
          // where it could not be read.
          const seenNowhereElse = first.movedToCollection === undefined || first.movedToCollection === LEFT_ITS_PLACE;
          if (firstStillToCome(first) || unfinishedCollections.has(first.collection!)) return 'later';
          // Out of the one, and into the other: in the new account it is where it was, so nothing moved.
          // Its row goes along, and with it goes on being followed. Only on the word of a listing, and
          // not of one that was seen in a second book before: that it lies there too is on this row
          // alone, and keeps it from being offered for removal while the old account still has it.
          //
          // One that was in a second too goes along once the first is read without it: it is here now (T37).
          const left =
            holdsNow(first.collection!, itemKey) === false ||
            (seenNowhereElse &&
              (first.deletionReportedAt !== undefined ||
                first.movedToCollection !== undefined ||
                (first.sourceRef !== undefined && refsThatLeft.has(first.sourceRef))));
          const goesAlong =
            left &&
            hasACopy(first) &&
            (await timed(phases, 'ledgerWriteMs', async () => ledger.renameItem?.(tenantId, mappingId, domain, itemKey, { naturalKeyHash: itemKey, collection: collectionPath })));
          // The one it was in may only be missing from the list. Once that is back it is read from its beginning (T34).
          if (goesAlong && !collectionsThereAre.has(first.collection!)) awayWhenItMoved.add(first.collection!);
          const row = goesAlong ? await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, itemKey)) : undefined;
          return row ? { row, key: itemKey } : theItems;
        }
      }
      const here = placeKeyHash(itemKey, collectionPath);
      const own = await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, here));
      // With a copy here of its own, a move of the first one to here was none, when that has the item too.
      const inVain = first.movedToCollection === collectionPath && (wasSent || (own && isAtHome(first) === true));
      if (own && own.status !== 'tombstoned') return { row: own, key: here, ...(inVain ? { toldInVain: [first.naturalKeyHash] } : {}) };
      // The copy for this place was removed on its owner's word, and stays away, whichever of the two it was. But the
      // item can have come back here from where it has its copy, and then that copy goes along (0092 T34, T35).
      const removedAt = own ? { row: own, key: here } : removedHere ? theItems : undefined;
      // Only of an item that has its copy: one that never got one, or that its owner left behind,
      // is that here too. And a move its owner looked at and left is not asked about again.
      const removed = first.status === 'tombstoned';
      if (!wasSent) {
        if (!hasACopy(first) && !removed) return theItems;
        // Unless it is back in its first collection: then it is in both, and this one gets its copy.
        if (decided(first, collectionPath) && isAtHome(first) !== true) {
          return firstStillToCome(first) ? 'later' : { ...theItems, surelyMoved: isTheRows(first) };
        }
      }
      const further = (await timed(phases, 'ledgerReadMs', () => askForPlaces(tenantId, mappingId, domain, [itemKey]))).filter(
        (row) => hasACopy(row) && !(wasSent && isADraft(row)),
      );
      // Sent, and this is where it is found first.
      if (wasSent && further.length === 0) return { ...(removedAt ?? { key: here }), toldInVain: inVain ? [first.naturalKeyHash] : [] };
      // In an account whose items are in several places at once, one copy of what was sent is enough.
      if (wasSent && !placesOf) return { row: further[0]!, key: further[0]!.naturalKeyHash };
      // The first copy removed on its owner's word, and one in another folder still there: it is
      // that one the item is here beside. With none left, the item stays removed, as it always did.
      if (removed && further.length === 0) return theItems;
      const rows = removed || wasSent ? further : [first, ...further];
      // One of them moved to this very handle, and is where it went: this is that one, whatever
      // became of the others since (0092 T15). Unless its first collection has it again, which
      // one that is still to be listed may say.
      const wentHere = rows.find((row) => now.handle !== undefined && row.movedRef === now.handle && isAtHome(row) !== true);
      if (wentHere) return firstStillToCome(wentHere) ? 'later' : { row: wentHere, key: wentHere.naturalKeyHash, surelyMoved: true };
      const { row: moved, sure } = whichOneMoved(rows, collectionPath, { home: isAtHome, later: (row) => isWhereItWent(row) });
      // Told as moved to here, and still where they were copied from: by a build that knew one
      // place for an item, or of one that was moved here and put back.
      const toldInVain = rows
        .filter((row) => row !== moved && row.movedToCollection === collectionPath && isAtHome(row) === true)
        .map((row) => row.naturalKeyHash);
      // In one place more, and that gets its copy. Unless that is where its copy was removed on its owner's word.
      const oneMore = removedAt ? { ...removedAt, toldInVain } : { key: here, toldInVain };
      if (!moved) return oneMore;
      if (!sure) {
        // At the end, a collection that was not read keeps its secret, and the next pass asks again. So it does of one that the next pass
        // reads from its beginning after an update (0092 T17): what left it is told by numbers, and this row had that of another email.
        const unread = [moved.collection, moved.movedToCollection].some((at) => at && (unfinishedCollections.has(at) || isReadWholeNext(at)));
        if (!now.last || unread) return 'later';
        // Of one that was, no pass will ever hear more: where a mail went that moved before is
        // nowhere on record. Told as moved here, as it always was, unless it surely lies in another
        // of its folders too. Then it gets its copy: one too many is better than one nobody misses.
        if (rows.some((row) => isAtHome(row) === true)) return oneMore;
      }
      // A move told by an earlier build may be none, so its word alone does not make this one sure. That it
      // left its place after the switch is the source's own.
      const proven =
        sure && (moved.movedToCollection === undefined || moved.movedToCollection === LEFT_ITS_PLACE || moved.movedRef !== undefined);
      return { row: moved, key: moved.naturalKeyHash, toldInVain, surelyMoved: proven || isTheRows(moved) };
    };
    /** Whether a file's number says something of its own: after the switch, where the source numbers files (0058 T22). */
    const goesByNumber = refStaysWithItem === true && !sourceIsAuthorityOnExistence;
    const isAnotherFile = (row: LedgerRecord, item: Item): boolean => goesByNumber && row.sourceRef !== undefined && row.sourceRef !== sourceRef?.(item);
    /**
     * AFTER THE SWITCH A FILE THAT WENT TO ANOTHER PLACE IS NOT NEW (0058 T22, 2026-12-31): the row it had
     * under its old name. Only what is new is copied by then, and it is when somebody tidies the old account
     * up: with one folder put into another, each file in it was copied once more. A source that gives a file
     * a number of its own says that it is the same one, so its row goes along, and is read as this file's.
     * What was removed on its owner's word, or left behind, stays so under another name; its row keeps the
     * name it was known by.
     */
    const rowFromBeforeTheSwitch = async (item: Item, itemKey: string): Promise<LedgerRecord | undefined> => {
      const handle = goesByNumber ? sourceRef?.(item) : undefined;
      if (handle === undefined) return undefined;
      const row = await timed(phases, 'ledgerReadMs', () => ledger.findBySourceRef(tenantId, mappingId, domain, handle));
      // The same document in another format was asked for, by whoever chose that format (0042 T10). Also where another file has had the name of
      // the format before since, and its row stands aside (0058 T26, T28).
      const itWas = (former: string): boolean => row?.naturalKeyHash === former || row?.naturalKeyHash === removedFileKeyHash(former, handle);
      if (!row || formerNaturalKeys?.(item).some(itWas)) return undefined;
      // What its owner did with a copy by hand was done under that name alone (0058 T30). Under another one the file is as new as it was.
      if (row.status === 'tombstoned' && row.supersededByNaturalKeyHash !== undefined && row.deletionAppliedAt === undefined) return undefined;
      // One that gave its name away is called by the one that it has now, or no list would say that it was left behind.
      const name = naturalKeyText?.(item);
      if (row.status === 'left_behind' && row.supersededByNaturalKeyHash !== undefined && name !== undefined) {
        await timed(phases, 'ledgerWriteMs', () => leftBehindFiles.isCalledNow(row.naturalKeyHash, name, collectionPath));
      }
      if (row.status === 'left_behind' || (row.status === 'tombstoned' && row.movedToNaturalKeyHash === undefined)) return row;
      // One whose name the new account had taken was never copied. Under the name it has now it can come over.
      if (row.status === 'adopted') return undefined;
      if (!hasACopy(row)) {
        // A try under the old name made no copy, and is over (0058 T21): the file is tried under this one.
        await timed(phases, 'ledgerWriteMs', async () => ledger.endFailure?.(tenantId, mappingId, domain, row.naturalKeyHash, itemKey));
        return undefined;
      }
      const renamed = await timed(phases, 'ledgerWriteMs', async () =>
        ledger.renameItem?.(tenantId, mappingId, domain, row.naturalKeyHash, {
          naturalKeyHash: itemKey,
          collection: collectionPath,
          ...(name !== undefined ? { naturalKey: name } : {}),
        }),
      );
      if (!renamed) return undefined;
      await copiesByPlace?.stands(row.targetId!, itemKey);
      return timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, itemKey));
    };
    /**
     * Whether the row under this name is another file's than the one that lies there, by the number that its provider gave it. Not where
     * nobody can tell: a row of an early release has no number, or the path in its place.
     */
    const isOfAnotherFile = (row: LedgerRecord, item: Item): boolean => {
      const number = refStaysWithItem ? sourceRef?.(item) : undefined;
      return number !== undefined && row.sourceRef !== undefined && row.sourceRef !== naturalKeyText?.(item) && row.sourceRef !== number;
    };
    /**
     * WHAT ITS OWNER DID WITH A COPY WAS DONE TO THAT FILE, AND NOT TO ITS NAME (0058 T30, 2027-01-02). They threw it away in the new account by
     * hand, or worked on it, or it was theirs from the beginning. Then another file gets the name. Its row steps aside as the row of one that
     * was removed here on a press does, and is known by its number from then on: that very file is not made again under this name.
     */
    const wentByTheirOwnHand = async (row: LedgerRecord, itemKey: string): Promise<boolean> => {
      const aside = removedFileKeyHash(itemKey, row.sourceRef!);
      const stepsAside = { naturalKeyHash: aside, placeOf: null, gaveWayTo: itemKey, removed: true } as const;
      if (!(await timed(phases, 'ledgerWriteMs', async () => ledger.renameItem?.(tenantId, mappingId, domain, itemKey, stepsAside)))) return false;
      // Asked anew, for a file that has a copy of its own under another name is not kept away from this one (`Ledger.removedKeys`).
      askedRemovedKeys = undefined;
      return true;
    };
    /**
     * WHAT WAS REMOVED HERE ON ITS OWNER'S WORD IS A FILE, AND NOT ITS NAME (0058 T26; the owner, 2027-01-01). Somebody has the copy of
     * *report.pdf* removed, and makes a new *report.pdf* later. That name was never copied again, whatever file had it, and nobody was
     * told. Now the row of the removed one steps aside, under a key with its number in it, and the new file has a row of its own.
     *
     * 'removed' where it is the removed file itself, or nobody can tell. Only a source that gives each file a number can. Anywhere else a new
     * file cannot be told from one that was put back and worked on, and the name stays closed (`classifyKnownItem`).
     *
     * AND SO IS WHAT ITS OWNER CHOSE TO MIGRATE WITHOUT (0058 T28; `left-behind-files.ts`).
     */
    const rowUnderThisName = async (row: LedgerRecord | undefined, item: Item, itemKey: string): Promise<LedgerRecord | 'removed' | undefined> => {
      if (row === undefined || !refStaysWithItem || sourceRef?.(item) === undefined) return row;
      if (row.status === 'left_behind') {
        const givesWay = isOfAnotherFile(row, item) && (await timed(phases, 'ledgerReadMs', () => leftBehindFiles.has(itemKey)));
        return givesWay && (await timed(phases, 'ledgerWriteMs', () => leftBehindFiles.stepsAside(itemKey, row.sourceRef!))) ? undefined : row;
      }
      // Theirs by now, or from the beginning. An update of the one before would leave it alone, and what comes after that one has nothing to
      // do with it (0058 T30). Not where another file had the name of the one before: that one was never here, and its row is this one's (T23).
      const isTheirs = row.status === 'adopted' && (row.targetVersion !== undefined || row.nameTaken === false);
      if (isTheirs && sourceIsAuthorityOnExistence && isOfAnotherFile(row, item)) return (await wentByTheirOwnHand(row, itemKey)) ? undefined : row;
      if (!(await removedKeys()).has(itemKey)) return row;
      if (!isOfAnotherFile(row, item)) return 'removed';
      const aside = removedFileKeyHash(itemKey, row.sourceRef!);
      const isFree = await timed(phases, 'ledgerWriteMs', async () => ledger.renameItem?.(tenantId, mappingId, domain, itemKey, { naturalKeyHash: aside, placeOf: null }));
      if (!isFree) return 'removed';
      (await removedKeys()).add(aside);
      return undefined;
    };
    /**
     * A NEW FILE WHERE ONE THAT MOVED LEFT ITS COPY (0058 T29, 2027-01-02): a row of its own, beside the one that has the name. *cv.pdf* was
     * copied, and got another name before the switch. So the new account has it there too, and the old copy stays until its owner says
     * otherwise. After the switch they put another *cv.pdf* in the old account. Its name was known, so it counted as a change of the first
     * one, which is not copied any more by then, and no list said so. By its number it is another file.
     *
     * Its row goes under the key for what lies beside (`keyBeside`), and says of it what there is to say: that the old copy has its name (`why`).
     * Nothing is written for it. There is one for each name, for the file that lies there now: many programs save a file by making a new one, and
     * a line for each of those was no use to anybody. THE ROW OF THE OLD COPY STAYS WHAT IT IS, AND WHERE IT IS. The switch can be undone, and
     * then rows are found by their names again. A first version had that row step aside, and files that changed places take their rows along.
     * Once the switch was undone, one was written over the other.
     *
     * Undefined where it is no new file, by which the row of that name speaks for it, as it did: what has a copy already, under another name; what
     * is in the place of one that went nowhere, which is what became of that one; and what holds the same as the old copy.
     *
     * 'free' where the old copy has that name in the new account no more: its owner threw it away there, or called it otherwise. That row is of no
     * copy then. So it is the one that steps aside, and the new file is tried under its own name. What stands there instead, if anything does, its
     * writer finds out (0058 T23): another one of theirs, or the new file itself, where a worker was stopped right after it was stored.
     */
    const rowBeside = async (
      row: LedgerRecord,
      item: Item,
      itemKey: string,
      version: string | undefined,
    ): Promise<{ readonly key: string; readonly row: LedgerRecord | undefined; readonly why?: Error } | 'free' | undefined> => {
      if (!isAnotherFile(row, item) || (row.status !== 'copied' && row.status !== 'updated')) return undefined;
      const number = sourceRef!(item)!;
      const key = keyBeside(itemKey);
      const beside = await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, key));
      // (One that is over is of a time when that file had another name, and was copied under it.)
      const own = beside?.status === 'superseded' ? undefined : beside;
      if (own === undefined) {
        const moved = row.movedToNaturalKeyHash !== undefined && row.movedToNaturalKeyHash !== itemKey;
        if (!moved || (version !== undefined && row.sourceVersion === version)) return undefined;
        const elsewhere = await timed(phases, 'ledgerReadMs', () => ledger.findBySourceRef(tenantId, mappingId, domain, number));
        if (elsewhere !== undefined && hasACopy(elsewhere)) return undefined;
      } else if (classifyKnownItem(own, version, collectionPath) !== 'retry-failed') return { key, row: own };
      const name = naturalKeyText?.(item) ?? '';
      try {
        await collectionIdOf();
        const there = await timed(phases, 'upsertMs', async () => (whatStandsAt ? whatStandsAt(name) : standsAt?.(item)));
        const isOther = typeof there === 'object' && there.sizeBytes !== undefined && Boolean(row.sizeBytes) && there.sizeBytes !== row.sizeBytes;
        const aside = removedFileKeyHash(itemKey, row.sourceRef!);
        const isFree =
          (there === undefined || isOther) &&
          // (Nobody is asked about a copy any more that they threw away themselves, or that is theirs by now: 0058 T30.)
          (await timed(phases, 'ledgerWriteMs', async () =>
            ledger.renameItem?.(tenantId, mappingId, domain, itemKey, { naturalKeyHash: aside, placeOf: null, gaveWayTo: itemKey, removed: true }),
          ));
        if (isFree) {
          if (own) await timed(phases, 'ledgerWriteMs', async () => ledger.endFailure?.(tenantId, mappingId, domain, key, itemKey));
          return 'free';
        }
      } catch (err) {
        // The new account did not say: that is this file's own failure, and the next pass asks again.
        return { key, row: own, why: err as Error };
      }
      // The old copy is told by the name that its file has now.
      const went = row.movedToNaturalKeyHash;
      const now = went === undefined ? undefined : await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, went));
      return { key, row: own, why: anotherHasItsPlace(name, (now ?? row).naturalKey ?? '', 'the switch') };
    };
    /** Its copy was removed here on its owner's word, and it is listed again (`DomainSyncResult.reappearedAfterRemoval`). */
    const staysAway = (key: string): void => {
      reappearedAfterRemoval += 1;
      log.warn(
        `[sync] ${domain}: item ${key.slice(0, 12)} was removed from the target, by a press here (apply) ` +
          'or by its owner there, and the source is listing it again. NOT re-created: somebody decided ' +
          'that this item should go, and the row is left as tombstoned.',
      );
    };
    /**
     * Whether a file that the new account had something in the place of is tried again (0058 T23; the owner, 2027-01-01).
     * ONE WHOSE NAME ANOTHER FILE HAD is, once that name is *free* there: its owner gave the other one another name. This is
     * its first copy, so it is made after the switch as well. AND ONE THAT *CHANGED* IN THE OLD ACCOUNT since is held
     * against what stands there once more. It was the same file, and by now that can be an older version of it, which
     * read as *Yours already*. So is one that came back under that name. Nothing is written over what stands there, and where
     * its owner threw that away nothing is made in its place. AND A NEW FILE under that name is tried by itself (0058 T29), for *Yours already*
     * was said of the one that had the name before. After the switch not one that has a copy under another name: no file gets a second one
     * then (T22).
     */
    let unanswered = 0;
    /** A change that nobody could hold against what stands there. Its source may name it this once, so the cursor stays. */
    let aChangeWaits = false;
    const isTriedAgain = async (known: LedgerRecord, action: KnownItemAction, item: Item): Promise<'free' | 'changed' | false> => {
      const name = naturalKeyText?.(item);
      // Not a copy of ours that its owner edited (hard rule 2): it has the version on its row that we wrote, and was theirs to
      // throw away. Made again, it came back.
      if (known.status !== 'adopted' || known.targetVersion !== undefined || whatStandsAt === undefined || name === undefined) return false;
      const another = isOfAnotherFile(known, item);
      if (another && !sourceIsAuthorityOnExistence) {
        const own = await timed(phases, 'ledgerReadMs', () => ledger.findBySourceRef(tenantId, mappingId, domain, sourceRef!(item)!));
        if (own !== undefined && hasACopy(own)) return false;
      }
      const isNew = another && action === 'leave-adopted';
      const taken = typeof known.nameTaken === 'string' || isNew;
      const changed =
        known.nameTaken === '' || heldAgainstTheFile.has(known.naturalKeyHash) || isNew || (action === 'leave-adopted' && sourceIsAuthorityOnExistence);
      if (!taken && !changed) return false;
      // A folder that did not say three times is asked no more on this pass: the next one does.
      if (unanswered < 3) {
        try {
          const there = await timed(phases, 'upsertMs', () => whatStandsAt(name));
          return there === undefined ? (taken ? 'free' : false) : changed && 'changed';
        } catch (err) {
          // No answer is no free name, and the row stays what it was.
          unanswered += 1;
          log.warn(`[sync] ${domain}: could not ask what stands in the place of item ${known.naturalKeyHash.slice(0, 12)}: ${loggableWords(aboutThese(err, [name]))}`);
        }
      }
      aChangeWaits ||= changed;
      return false;
    };
    /**
     * Whether the item has a copy after all, made under a name that is the same to the new account
     * (0058 T19; `two-names-in-one.ts`). True once the row of that copy is this item's. 'later' while a
     * folder that can tell is still to be read. Throws where the old account has the other name too.
     */
    const hasACopyByAnotherName = async (item: Item, itemKey: string, last: boolean): Promise<boolean | 'later'> => {
      if (copiesByPlace === undefined || standsAt === undefined) return false;
      await collectionIdOf();
      const there = await standsAt(item);
      const key = there === undefined ? undefined : await copiesByPlace.keyAt(there);
      if (there === undefined || key === undefined || key === itemKey) return false;
      const row = await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, key));
      if (!row || !hasACopy(row)) return false;
      // Its own, by its number, whatever file has the name on that row by now (0058 T30).
      const isItsOwn = refStaysWithItem && row.sourceRef !== undefined && row.sourceRef === sourceRef?.(item);
      const still = isItsOwn ? false : holdsNow(row.collection ?? '', key);
      // A source that cannot say what a folder holds, as an export, never tells more than it has by the
      // end. Then the other file is taken to be there still, and this one says why it is not copied.
      if (still === undefined && !(last && wasRead(row.collection ?? ''))) return 'later';
      const name = naturalKeyText?.(item);
      const handle = sourceRef?.(item);
      // Since the switch a copy can stand under a name that its file has no more. Said at the end, when the
      // row has the name that its file has now, or had last.
      const another = isAnotherFile(row, item);
      if (another && !last) return 'later';
      if (still !== false || another) throw anotherHasItsPlace(name ?? '', row.naturalKey ?? '', another ? 'the switch' : undefined);
      const renamed = await timed(phases, 'ledgerWriteMs', () =>
        ledger.renameItem!(tenantId, mappingId, domain, key, {
          naturalKeyHash: itemKey,
          collection: collectionPath,
          ...(name !== undefined ? { naturalKey: name } : {}),
          ...(handle !== undefined ? { sourceRef: handle } : {}),
        }),
      );
      if (renamed) await copiesByPlace.stands(there, itemKey);
      return renamed;
    };
    /**
     * A TRY OF ANOTHER FILE HAS THIS NAME, AND THE COPY THAT STANDS THERE IS THIS VERY FILE'S (0058 T30). After the switch a file went
     * elsewhere and its copy stayed (T22), so a new one in its place could not be copied. Once the switch is undone the first one is back
     * there. That try is of no use to it: its own row comes along (`hasACopyByAnotherName`), and closes that one. Where the new account does
     * not say what stands there, the file's own write meets that, and no other file waits for it.
     */
    const itsOwnCopyIsHere = async (row: LedgerRecord, item: Item): Promise<boolean> => {
      if (standsAt === undefined || !sourceIsAuthorityOnExistence || row.status !== 'failed' || hasACopy(row) || !isOfAnotherFile(row, item)) return false;
      const own = await timed(phases, 'ledgerReadMs', () => ledger.findBySourceRef(tenantId, mappingId, domain, sourceRef!(item)!));
      if (own === undefined || !hasACopy(own)) return false;
      try {
        await collectionIdOf();
        return (await timed(phases, 'upsertMs', () => standsAt(item))) === own.targetId;
      } catch {
        return false;
      }
    };
    /** What this collection's items left to be asked again at the end, and what comes after that. */
    const again: Array<() => Promise<void>> = [];
    const afterThat: Array<() => Promise<void>> = [];

    /**
     * A file that this pass lists and does not come to. Who lies there is known all the same, and may have gone on by the next one. Not of one
     * that stays away or behind, and is back under its name: the copy there is another file's, and its row would take the number of this one.
     */
    const listedAndLeft = (item: Item): void => {
      const [number, key, version] = refStaysWithItem && sourceIsAuthorityOnExistence ? [sourceRef?.(item), naturalKey(item), sourceVersion?.(item)] : [];
      if (number === undefined || key === undefined || version === undefined || backAfterRemoval.has(key) || backAndLeftBehind.has(key)) return;
      notComeTo.set(key, { number, version });
    };
    const copyOne = async (item: Item, index: number, last = false): Promise<void> => {
      // Paused: the rest of this folder's items are tomorrow's work. Not
      // scanned, not failed — they were never looked at. (Items already in
      // flight when the pause lands still finish; the overshoot is bounded
      // by `concurrency` bodies, the same bound the loop already accepts.)
      //
      // The deadline is asked HERE as well as at the folder boundary because
      // one folder can be the whole migration: a hundred thousand messages,
      // or a single file store holding a hundred gigabytes. A pass that could
      // only stop between folders would run until its runner killed it, which
      // is the failure this deadline exists to remove.
      //
      // And whether it has been told to stop, for the same reason: the Pause
      // that waited fifty minutes (2026-09-29) was pressed inside one folder.
      if (await stopTakingNewWork()) {
        unfinishedCollections.add(collectionPath);
        listedAndLeft(item);
        return;
      }
      // Left out of this pass: this folder is the next one's work.
      if (leftOutFor !== undefined) return;
      scanned += 1;
      /** Why it is not copied, where that is known before anything is asked or fetched (`rowBeside`). */
      let notCopiedFor: Error | undefined;
      let naturalKeyHash = naturalKey(item);
      // Beside the hash, never derived from it: a sha256 cannot be turned back
      // into the UID it was made of, which is why an existing migration's blank
      // `natural_key` column can only be repaired by a pass that reads the item
      // again rather than by a database migration.
      let naturalKeyPlain = naturalKeyText?.(item);
      // And the name beside it, by the same rule and for the same reason: a
      // sha256 cannot be turned back into the words a person typed, so a row
      // that never recorded one can only be healed by a pass that reads the
      // item again.
      let itemName = displayName?.(item);
      const version = sourceVersion?.(item);
      /** When it was sent, for its row. */
      const itsDate = (): Pick<LedgerRecord, 'sentAt'> => {
        const sentAt = letters?.sentAt(item);
        return sentAt === undefined ? {} : { sentAt };
      };
      // Not seen here, for what has the row under this name is another file.
      if (naturalKeyHash !== undefined && backAfterRemoval.has(naturalKeyHash)) {
        staysAway(naturalKeyHash);
        return;
      }
      if (naturalKeyHash !== undefined && backAndLeftBehind.has(naturalKeyHash)) {
        leftBehind += 1;
        return;
      }
      if (naturalKeyHash !== undefined) {
        seenHere.add(naturalKeyHash);
        // Readable now, if a listing before could not read it.
        if (stoodFailed.size > 0) await closeKeyless(sourceRef?.(item), naturalKeyHash);
      }
      // Where this pass first listed the key, before this sighting counts.
      let firstHere: string | undefined;
      if (severalPlacesAtOnce && naturalKeyHash !== undefined) {
        firstHere = firstListedIn.get(naturalKeyHash);
        if (firstHere === undefined) firstListedIn.set(naturalKeyHash, collectionPath);
      }
      // And under the document's own id, where the source gives one (0042 T10).
      const listedAs = identity?.(item);
      if (listedAs && naturalKeyHash !== undefined) {
        const names = listedByIdentity.get(listedAs) ?? [];
        names.push({ naturalKeyHash, collection: collectionPath });
        listedByIdentity.set(listedAs, names);
      }
      if (naturalKeyHash !== undefined && formerNaturalKeys) {
        const current = naturalKeyHash;
        const ref = sourceRef?.(item);
        for (const former of formerNaturalKeys(item)) {
          if (former === current) continue;
          formerNames.push({
            formerNaturalKeyHash: former,
            naturalKeyHash: current,
            ...(ref !== undefined ? { sourceRef: ref } : {}),
          });
        }
      }

      // Set when this item is a REWRITE of a copy we already made, not a new
      // item. It carries the existing row, whose createdAt and identity the
      // update must preserve.
      let rewriteOf: LedgerRecord | undefined;
      /**
       * True when the ledger ALREADY has a row for this item, so a successful
       * write has to UPDATE it rather than insert.
       *
       * `recordIfAbsent` no-ops on conflict. Without this, an item that failed
       * and then succeeded on a later pass kept `status: 'failed'` forever: it
       * would sit in the operator's queue after it had been migrated, and be
       * retried on every subsequent pass — a permanent phantom failure over
       * data that is safely on the target.
       */
      let hasExistingRow = false;
      /** Something stood in its place when it was first found, and it is looked at once more (`isTriedAgain`). */
      let triedOnceMore: 'free' | 'changed' | false = false;
      /** What this copy waits for, settled when a write sends nothing (0168 S3). */
      let settleAfterNoWrite: (() => Promise<void>) | undefined;
      /** The rewrite only mends what an earlier reader read wrongly (0058 T15). */
      let mendsOnly = false;
      /** The item whose further place this is, by its own key (0092 T13). */
      let placeOf: string | undefined;
      /** Takes back the moves to this very collection that were none, once it has its copy. */
      let takeBackTheMoves: (() => Promise<void>) | undefined;
      /** The row of a copy that stands in another collection than this one, whose item moved here (0092 T15). */
      let standsElsewhere: LedgerRecord | undefined;
      /** Which row the sighting is of, and what follows for the writes below. False: asked again later. */
      const settleThePlace = async (
        first: LedgerRecord,
        itemKey: string,
        now: { readonly version?: string | undefined; readonly digest?: string | null | undefined },
      ): Promise<{ readonly row?: LedgerRecord; readonly key: string; readonly surelyMoved?: boolean } | false> => {
        const at = await rowOfThisPlace(first, itemKey, { ...now, handle: sourceRef?.(item), last });
        if (at === 'later') {
          // Still nobody can say: the collection's cursor stays, and the next pass asks.
          if (last) stillNotKnown.add(collectionPath);
          else again.push(() => copyOne(item, index, true));
          scanned -= 1;
          return false;
        }
        const toldInVain = at.toldInVain ?? [];
        if (toldInVain.length > 0) {
          takeBackTheMoves = async () => {
            for (const key of toldInVain) {
              await timed(phases, 'ledgerWriteMs', () => ledger.clearMove(tenantId, mappingId, domain, key));
            }
          };
          if (at.row !== undefined) await takeBackTheMoves();
        }
        if (at.key === itemKey) return at;
        naturalKeyHash = at.key;
        // A further place that moved here itself: its own row, told as any move is.
        if (at.row !== undefined && at.row.collection !== collectionPath) return at;
        placeOf = itemKey;
        seenHere.add(at.key);
        return at;
      };

      // Ledger fast-path: already migrated -> usually skip without fetching.
      //
      // "Usually", since update propagation: an item whose source version has
      // moved on is fetched and rewritten rather than skipped. That is the one
      // and only case in this loop that overwrites anything on the target, and
      // `classifyKnownItem` is where the decision lives — including the rule
      // that an ADOPTED item (the customer's own copy) is never rewritten.
      if (naturalKeyHash !== undefined) {
        // Captured so the closure keeps the narrowing from the guard above.
        const itemKey = naturalKeyHash;
        // Already copied, unchanged and where it was, on the word of the row
        // read with its window: counted and left, with nothing written, as the
        // `skip` branch below would. Anything else is asked about afresh.
        const readAhead = ahead ? await timed(phases, 'ledgerReadMs', () => ahead.get(index, itemKey)) : undefined;
        // The address table's word on this item, from its listing (ADR-0055).
        const digestNow = addressDigestNow?.(item);
        const handleNow = keepsHandles || (refStaysWithItem && sourceIsAuthorityOnExistence) ? sourceRef?.(item) : undefined;
        if (
          readAhead &&
          quietSkip(readAhead, version, collectionPath, digestNow) &&
          !heldAgainstTheFile.has(readAhead.naturalKeyHash) &&
          (handleNow === undefined || readAhead.sourceRef === handleNow)
        ) {
          skipped += 1;
          return;
        }
        const underThisName = await rowUnderThisName(await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, itemKey)), item, itemKey);
        if (underThisName === 'removed') {
          staysAway(itemKey);
          return;
        }
        const found = underThisName && (await itsOwnCopyIsHere(underThisName, item)) ? undefined : underThisName;
        // Another file has the name of one that was copied. Whether that one went elsewhere is known at the
        // end, when its row has gone along. If it did not, this is what became of it, by the name. So those that
        // went somewhere come first, and then what was put in their place (0058 T29).
        if (found && !last && isAnotherFile(found, item)) {
          const own = await timed(phases, 'ledgerReadMs', () => ledger.findBySourceRef(tenantId, mappingId, domain, sourceRef!(item)!));
          (own && hasACopy(own) ? again : afterThat).push(() => copyOne(item, index, true));
          scanned -= 1;
          return;
        }
        // And so it is once a switch was undone (0058 T30). The copy that this row speaks of can stand under another name then, and where its
        // file is back under that one, its row goes along with it. Then this one has a row of its own, and is written over nothing. In no other
        // migration: where no pass reaches its end, as in the first weeks of a large account, what waits for that is never written.
        if (found && !last && wasSwitchedBack && hasACopy(found) && found.sourceVersion !== version && isOfAnotherFile(found, item)) {
          again.push(() => copyOne(item, index, true));
          scanned -= 1;
          return;
        }
        const beside = found && (await rowBeside(found, item, itemKey, version));
        if (beside && beside !== 'free') {
          naturalKeyHash = beside.key;
          notCopiedFor = beside.why;
        }
        const [under, itsKey] = beside === undefined ? [found, itemKey] : beside === 'free' ? [undefined, itemKey] : [beside.row, beside.key];
        const first = under && under.status !== 'superseded' ? under : ((await rowFromBeforeTheSwitch(item, itsKey)) ?? under);
        const at = first && (await settleThePlace(first, itsKey, { version, digest: digestNow }));
        if (at === false) return;
        const known = at?.row;
        const key = at?.key ?? itsKey;
        if (known && handleNow !== undefined && known.collection === collectionPath && known.sourceRef !== handleNow) {
          // Another file has the place of the one that was copied (0058 T25). Where it holds something else, its number comes with its
          // bytes. Where it holds the same, whose copy it is from now on is known at the end (`detectPathKeyedMoves`).
          if (refStaysWithItem && known.sourceRef !== undefined) anotherIsThere.set(key, handleNow);
          else {
            await timed(phases, 'ledgerWriteMs', () =>
              ledger.recordSourceRef?.(tenantId, mappingId, domain, key, handleNow) ?? Promise.resolve(),
            );
          }
        }
        if (known) {
          // THE ITEM IS HERE. Whatever else is true about it, any claim that it
          // had disappeared is now false, and that claim is the most dangerous
          // thing in the ledger to leave stale: `deletionReportedAt` is the
          // source's own word that an item is gone, which is the one piece of
          // evidence strong enough to ever act on.
          //
          // A UID really does come back — a declined invitation re-sent, a
          // contact restored from a phone, a calendar re-subscribed, a message
          // dragged out of Deleted Items — and it comes back with the same
          // natural key. One that is alive and not handed over, because it is
          // behind a cursor or set aside, is seen to at the end of the pass
          // (`takeBackClaims`).
          //
          // Cleared BEFORE the branching
          // below, because the `moved` and `left-behind` branches both return
          // early and an item can be moved and previously-missing at once.
          //
          // Guarded, so a healthy corpus pays nothing: on rows that never went
          // missing this is a comparison, not a write.
          if (
            known.absentPasses ||
            known.deletionReportedAt !== undefined ||
            known.deletionTrashedAt !== undefined
          ) {
            await timed(phases, 'ledgerWriteMs', () =>
              ledger.clearAbsent(tenantId, mappingId, domain, key),
            );
          }
          // ALREADY CARRIED ELSEWHERE, SEEN AGAIN IN GMAIL'S ALL MAIL. The
          // copy is where the ledger says; this sighting only says the
          // message still exists. Never a move, never a second copy, and a
          // move already recorded stays as it is (the owner, 2026-11-24).
          if (catchAllHere && (known.collection ?? '') !== collectionPath) {
            skipped += 1;
            return;
          }
          const asItIs = classifyKnownItem(known, version, collectionPath, digestNow);
          triedOnceMore = await isTriedAgain(known, asItIs, item);
          // IT WAITS FOR AN ANSWER, AND ANOTHER FILE IS IN ITS PLACE SINCE (0058 T28). That one waits along, so the answer is about that one.
          if (asItIs === 'needs-decision' && known.targetId === '' && isOfAnotherFile(known, item)) {
            await timed(phases, 'ledgerWriteMs', async () => ledger.recordSourceRef?.(tenantId, mappingId, domain, key, sourceRef!(item)!));
          }
          // By the way of one that failed: fetched, and written where nothing stands.
          const action = triedOnceMore ? 'retry-failed' : asItIs;
          // WHAT THIS COPY WAITS FOR (workplan 0168 S3). A copy we wrote whose
          // rows moved, and that this pass leaves as it is, is marked with the
          // digest it should carry, so the confirmed list, verification and
          // the report never read it as a match; one that carries what the
          // table says loses a mark an earlier pass left. Only on our own
          // copies: an adopted, failed or removed one is no match either way.
          const addressMoved = digestNow !== undefined && (known.addressDigest ?? null) !== digestNow;
          // `left`: the copy is left because its source changed after the
          // switch (the owner, 2026-11-23, option (b); ADR-0055 decision 6),
          // recorded with the mark so every reader counts it apart, never as
          // waiting for the press, which never rewrites it.
          const settleAddressDue = async (left = false): Promise<void> => {
            if (digestNow === undefined || !ledger.markAddressChangeDue) return;
            if (known.status !== 'copied' && known.status !== 'updated' && known.status !== 'deleted_source') return;
            const due = addressMoved ? addressDigestDue(digestNow) : null;
            const leftNow = due !== null && left;
            if ((known.addressDigestDue ?? null) === due && (known.addressLeft === true) === leftNow) return;
            await timed(phases, 'ledgerWriteMs', () =>
              ledger.markAddressChangeDue!(tenantId, mappingId, domain, key, due, leftNow),
            );
          };
          // A COPY WHOSE REWRITE FAILED (workplan 0168 B2, and its finding on
          // the way). A failure keeps the row's target id, its version, its
          // source version and its digest, so its retry is that rewrite
          // again, by the same rules, and never the create path: that path
          // made a fresh copy of a card the person had deleted on the target,
          // one pass after a failed rewrite, or adopted our own copy as the
          // target's. A failed first copy has no target id and is retried as
          // a create, as it always was.
          //
          // Which rewrite is told by what moved: the address rows alone, so an
          // address rewrite (by `rewrite-addresses`' rules), or else a source
          // change (by `rewrite`'s, the cutover's included).
          //
          // Not a failed write after a relocation (`movedToNaturalKeyHash`): its
          // target id names the copy the relocation removed, and that write
          // is a create, as `relocated-away` says.
          const retriesARewrite =
            action === 'retry-failed' &&
            known.status === 'failed' &&
            known.targetId !== '' &&
            known.movedToNaturalKeyHash === undefined;
          const readBetterOnly = isOnlyReadBetter(known.sourceVersion, version);
          const sourceMoved =
            version !== undefined && known.sourceVersion !== undefined && known.sourceVersion !== version && !readBetterOnly;
          const retriesAnAddressRewrite = retriesARewrite && !sourceMoved && addressMoved;
          const retriesASourceRewrite = retriesARewrite && !retriesAnAddressRewrite;
          const addressRewrite = action === 'rewrite-addresses' || retriesAnAddressRewrite;
          const sourceRewrite = action === 'rewrite' || retriesASourceRewrite;
          // A SECOND PLACE, NOT A MOVE (Gmail's labels): this pass listed the
          // item where the ledger has it, so it is in both. Left as it is.
          if (action === 'moved' && firstHere !== undefined && firstHere === known.collection) {
            skipped += 1;
            return;
          }
          // One whose copy could not be written over the last time can have moved since. Its move is
          // told like any other's, and the write is tried again below, where the copy stands. Out of tries it is
          // told too (0092 T32): with no word of it, the copy read as one whose item was thrown away.
          const waits = action === 'needs-decision' && hasACopy(known);
          const triedAgain = (action === 'retry-failed' || waits) && at?.surelyMoved === true;
          if (action === 'moved' || triedAgain) {
            // The source shows this item somewhere else. Do NOTHING to the
            // target: writing it into the new collection would leave the old
            // copy behind as a duplicate, and removing the old copy is the
            // delete half of a move, which hard rule 2 forbids outright.
            //
            // The ledger row is deliberately left pointing at the OLD
            // collection, because that is still where the target copy actually
            // is. Updating it would make the divergence disappear from the
            // report while the target stayed exactly as wrong as before.
            //
            // WRITTEN DOWN, not merely counted. The first version of this only
            // returned the move in the pass result, so an operator who was not
            // reading the container output at that moment never learned — and
            // had no way to say "dealt with, stop telling me".
            movedByTheLoop.add(key);
            if (known.collection && !collectionsThereAre.has(known.collection)) awayWhenItMoved.add(known.collection);
            // Left where it is, so whatever its table says is not on it either,
            // and a copy left after the switch stays said as left.
            await settleAddressDue(known.addressLeft === true);
            if (!decided(known, collectionPath)) {
              // AFTER THE SWITCH NOBODY IS ASKED (0092 T23, 2026-12-31). The old account decides nothing here any
              // more, and this is when its owner tidies it up. Each mail they put in another folder there
              // was a question here, whose one answer that does something is refused by then. Where it went
              // stays on record all the same: a pass that did not know would take it for a mail in two
              // folders, and copy it once more. What was asked before the switch stays asked.
              await timed(phases, 'ledgerWriteMs', () =>
                ledger.recordMove(tenantId, mappingId, domain, key, collectionPath, undefined, undefined, sourceIsAuthorityOnExistence),
              );
              if (sourceIsAuthorityOnExistence) {
                moved += 1;
                moves.push({
                  domain,
                  naturalKeyHash: key,
                  from: known.collection ?? '',
                  to: collectionPath,
                });
              }
            }
            const handle = sourceRef?.(item);
            if (at?.surelyMoved && handle !== undefined && known.movedRef !== handle) {
              await timed(phases, 'ledgerWriteMs', async () => ledger.recordMovedRef?.(tenantId, mappingId, domain, key, handle));
            }
            // WHERE A COPY STANDS IS ITS OWNER'S TO SAY, AND WHAT IT SAYS IS THE SOURCE'S, until the
            // switch (0092 T15, 2026-12-31). An appointment that moved to another calendar and was then
            // set an hour later kept its old hour in the new account, and all that was told was that it
            // moved. So what it says now is written where its copy stands. Only of one that surely left:
            // of one in both calendars, this would be the other one's text. Mail has none to follow
            // (`versionIsKeywords`), and a copy the account had already is not ours to write.
            const follows = at?.surelyMoved && sourceMoved && !versionIsKeywords && known.status !== 'adopted';
            if (!triedAgain && (!follows || !sourceIsAuthorityOnExistence)) return;
          }
          // Not moved — so any move we recorded earlier is over, and its queue
          // entry has to go with it. An entry that outlived its cause has
          // people acting on a layout that was already put back.
          // Not by All Mail, though: it holds the item wherever it is filed,
          // so seeing it there says nothing about a move.
          //
          // NOR BY THE SAME ITEM CHANGED WHERE IT WAS (2026-12-23). One that is
          // in two places at once is listed here again when it is read or
          // edited here, under the handle it had, and that says nothing of the
          // second place. Read as a move undone, it lost its second place, and
          // binning this one then offered the only copy of an item alive there.
          // Only an item that came back carries a new handle (a new UID, a new
          // id). Settled after the last folder (`changedInPlace`).
          if (action !== 'moved' && !triedAgain && known.movedToCollection !== undefined && !catchAllHere) {
            const handle = sourceRef?.(item);
            // Of a move that was sure the item had left this place, so here it came back, though a
            // calendar server gives it the address it had (0092 T15).
            const sameItem =
              known.movedRef === undefined &&
              (handle === undefined || known.sourceRef === undefined || handle === known.sourceRef);
            // Where a further place gets a copy, one that came back can have left another behind it.
            // That it left here while the old account decided nothing (`LEFT_ITS_PLACE`) is over at this sight of it.
            if (isAlsoElsewhere(known) && known.movedToCollection !== LEFT_ITS_PLACE && (sameItem || placesOf)) {
              changedInPlace.set(key, { home: collectionPath, second: known.movedToCollection, cameBack: !sameItem, itemKey, row: known });
            } else {
              await timed(phases, 'ledgerWriteMs', () =>
                ledger.clearMove(tenantId, mappingId, domain, key),
              );
            }
          }
          // Listed under this key, so a name the export policy gives again (it
          // was switched back): the copy is a current one, an earlier export of
          // nothing, and a keep given to it as one goes with the mark (workplan
          // 0164). Here, before any write: an edit made while it was an earlier
          // export brings a rewrite below (`recordUpdate`, `recordFailure`),
          // which clears the mark itself, and the step that clears an earlier
          // export after the loop would then find nothing to clear and leave
          // the keep, so a later deletion of it was never offered.
          if (known.supersededByNaturalKeyHash !== undefined) {
            await timed(phases, 'ledgerWriteMs', () =>
              ledger.clearEarlierExport(tenantId, mappingId, domain, key),
            );
          }
          if (action === 'skip') {
            // A mark an earlier pass left, which the table no longer bears out.
            await settleAddressDue();
            skipped += 1;
            return;
          }
          if (versionIsKeywords && version !== undefined && keywordAction(action)) {
            // Mail: the version is its keywords, so a change is patched, never
            // rewritten (workplan 0171 §5.3). Graph's delta lists a changed
            // message here again. A key listed twice here: neither compared.
            if (listedTwice.has(key)) {
              skipped += 1;
              return;
            }
            await keepKeywordsInStep(known, item, version, key, collectionIdOf);
            return;
          }
          if (action === 'record-version') {
            // Unchanged as far as we can tell, but the row predates the
            // version column. Store it — one small UPDATE, no fetch and no
            // target write — so the next genuine edit is detectable. That
            // column alone where the ledger can: `recordUpdate` also stamps
            // the copy's last write, which the usage meter read as another
            // copy (workplan 0168, found on the way).
            await timed(phases, 'ledgerWriteMs', async () => {
              if (ledger.recordSourceVersion && version !== undefined) {
                await ledger.recordSourceVersion(tenantId, mappingId, domain, key, version);
              } else {
                await ledger.recordUpdate({ ...known, sourceVersion: version });
              }
            });
            await settleAddressDue();
            skipped += 1;
            return;
          }
          if (action === 'leave-adopted') {
            changedButAdopted += 1;
            return;
          }
          if (addressRewrite && !guardsAnAddressRewrite(known.targetVersion)) {
            // NO VERSION TO GUARD THE WRITE (workplan 0168 §3.4, S1). An
            // address rewrite reaches only a copy the person has not edited,
            // and only `If-Match` with the version we recorded can tell: a row
            // written before ledger 0023, a server that gave no ETag or a weak
            // one, a JMAP card that could not be read back. The rewrite of a
            // SOURCE change keeps 0149 D3's trade-off; this one is not that,
            // and it waits on nothing the person did, so the copy is left as
            // it is and counted, before the cutover and after it alike. Never
            // a match meanwhile (the mark), and never a create.
            addressChangesUnguarded += 1;
            await settleAddressDue();
            return;
          }
          if (addressRewrite && !sourceIsAuthorityOnExistence && !addressRewritePastCutover) {
            // PAST THE CUTOVER, A CHANGED ADDRESS TABLE WAITS FOR A PERSON
            // (ADR-0055, workplan 0168 D5). The copy is live data now; it is
            // rewritten only once someone presses *Apply the new addresses
            // here too* on this migration. Counted, before any fetch, and
            // marked, so it is never a match meanwhile (S3).
            addressChangesWaiting += 1;
            await settleAddressDue();
            return;
          }
          if (sourceRewrite && readBetterOnly) {
            // READ BETTER, AND NOT CHANGED (0058 T15). Nobody touched this item, so its copy
            // is written again only where that harms nobody: not after the switch (ADR-0048),
            // and only under a version that can tell its owner's own edit, as for an address
            // above. Left otherwise, and never told as a change, for there was none.
            if (!sourceIsAuthorityOnExistence || !guardsAnAddressRewrite(known.targetVersion)) {
              await settleAddressDue();
              skipped += 1;
              return;
            }
            mendsOnly = true;
          }
          if (sourceRewrite && !sourceIsAuthorityOnExistence) {
            // AFTER CUTOVER A CHANGE AT THE OLD SYSTEM OVERWRITES NOTHING (the
            // owner, 2026-10-05: "Stop overwriting"). Counted, before any
            // fetch, and the source version is left where it was: see
            // `DomainSyncResult.changedAfterCutover`. A change of its rows
            // is marked (S3) as LEFT, never as waiting: the press never
            // rewrites this copy either, since that rewrite would carry the
            // source's change too (the owner, 2026-11-23: "2) b."; ADR-0055
            // decision 6). Option (c), rewriting only the address lines in
            // the new account's copy, was not chosen.
            changedAfterCutover += 1;
            if (addressMoved) addressChangesLeft += 1;
            await settleAddressDue(true);
            return;
          }
          if (action === 'left-behind') {
            // The owner already decided. Nothing to do, and nothing to report
            // as a problem — but counted, so "we are not copying 12 items" is
            // never invisible.
            leftBehind += 1;
            return;
          }
          if (action === 'tombstoned') {
            // The owner explicitly removed this item's copy (`apply`), and the
            // source is listing the key again. NOT re-created — see the long
            // comment on `classifyKnownItem` and on
            // `DomainSyncResult.reappearedAfterRemoval` for why: this code
            // cannot tell "the owner changed their mind" from "this was an
            // erasure request and putting it back is a compliance failure", so
            // the only safe answer is to leave the tombstone standing and say
            // so out loud rather than silently undo a destructive decision.
            staysAway(key);
            return;
          }
          if (action === 'needs-decision') {
            // Out of automatic attempts. Do NOT fetch it again: that is the
            // whole point of parking, and re-reading a file that has failed
            // five times costs a real download every pass.
            metWhileItWaits(known, collectionPath, sourceRef?.(item));
            needsDecision += 1;
            failures.push({
              domain,
              naturalKeyHash: key,
              attempts: known.attemptCount ?? MAX_ITEM_ATTEMPTS,
              lastError: known.lastError ?? '(no error recorded)',
              needsDecision: true,
            });
            return;
          }
          // 'retry-failed' falls through to the normal fetch-and-write path.
          // 'rewrite' does too, but carries the row so the write knows to
          // overwrite the target. So does 'relocated-away': the target has
          // nothing at this key any more, so an ordinary write is right, and
          // `recordUpdate` below turns the tombstone back into a live row.
          // Either way the ledger row already exists.
          hasExistingRow = true;
          if (sourceRewrite || addressRewrite || action === 'moved') rewriteOf = known;
          // Of a data type whose items get a copy in each place, a copy is written over where it stands.
          if (rewriteOf && placesOf && liesElsewhere(rewriteOf, collectionPath)) standsElsewhere = rewriteOf;
          // Kept for after the write, where nothing written means the mark
          // must still be settled (guests a target would mail).
          settleAfterNoWrite = settleAddressDue;
        }
      }

      // NO KEY FROM THE LISTING (mail without a Message-ID, keyed by its own
      // bytes). A failure before it has been read is recorded under the source's
      // reference for it (2026-12-23), so that is what is asked here: one its
      // owner left behind, or one out of attempts, is not fetched again.
      //
      // Only when the row is about this message. A mailbox the server numbered
      // again can have another one under the same reference, and the row's text
      // says when the one that failed was received.
      const itemRef = naturalKeyHash === undefined ? sourceRef?.(item) : undefined;
      const keyless = itemRef !== undefined ? keylessItemHash(domain, itemRef) : undefined;
      if (keyless !== undefined) {
        const before = await timed(phases, 'ledgerReadMs', () =>
          ledger.find(tenantId, mappingId, domain, keyless),
        );
        if (before && before.naturalKey === naturalKeyPlain && endedBefore(before)) return;
      }

      // Everything from the fetch onward is inside the per-item boundary.
      //
      // The try used to start at the upsert, which left the most likely failure
      // of all outside it: `fetchRaw` is where an unreadable source item, a
      // 507, or a dropped connection actually surfaces. Isolating only the
      // WRITE would have meant a corrupt file still aborted the whole pass —
      // the exact bug this is meant to fix.
      //
      // `ch` is declared here so the catch can record whatever hash we managed
      // to compute; on a fetch failure there is none, which is honest.
      let ch = '';
      try {
        if (notCopiedFor !== undefined) throw notCopiedFor;
        // SOMEBODY IS STILL WRITING IT (0092 T19). Only what has no copy: one that was made before,
        // or that failed, goes on as it did. Before the fetch, also for one keyed by its own bytes.
        if (!rewriteOf && !hasExistingRow) {
          const waits = stillBeingWritten?.(item, folder);
          if (waits === 'here') leftToTheirWriter += 1;
          if (waits !== undefined) return;
        }
        // ITS COPY MAY STAND THERE UNDER ANOTHER NAME (0058 T19). Before the ceiling: then it is no first
        // copy. The row is this item's from here on, and is read as any other, with what changed since.
        if (naturalKeyHash !== undefined && !rewriteOf) {
          const has = await hasACopyByAnotherName(item, naturalKeyHash, last);
          if (has !== false) {
            scanned -= 1;
            if (has === true) await copyOne(item, index, last);
            else if (last) stillNotKnown.add(collectionPath);
            else again.push(() => copyOne(item, index, true));
            return;
          }
        }
        // THE DATA CEILING (0109 T6, ADR-0014's amendment of 2026-10-03): a
        // first copy waits for the customer's yes to a move up or a top-up,
        // once the managed edition says the ceiling is reached. Only a first
        // copy: an update to an item already copied carries on, so what has
        // been copied stays in sync. Before the fetch, so a held item costs no
        // download; an item keyed only by its own bytes is asked below, once
        // its key is known. Counted, never failed, and given no row.
        // One that is only held against what stands in its place gets no copy, so it waits for nobody (0058 T23).
        if (naturalKeyHash !== undefined && !rewriteOf && triedOnceMore !== 'changed' && firstCopyAllowed && !firstCopyAllowed(firstCopyBytes)) {
          heldAtCeiling += 1;
          return;
        }

        // The pre-fetch gate (0090 T4): read the meter BEFORE spending it.
        // At zero remaining this item is left for tomorrow — un-counted, not
        // failed — and the pass stops taking new work. Reading costs one
        // round trip against a fetch that costs hundreds; the same overhead
        // argument the shared rate budget already recorded. Deliberately
        // AFTER the ledger fast-path above: an already-copied item skips
        // without fetching, and a skip downloads nothing worth gating.
        if (downloadMeter) {
          const meterState = await downloadMeter.budget.state(
            downloadMeter.tenantId,
            downloadMeter.provider,
          );
          if (meterState.remainingBytes <= 0) {
            pauseNow(meterState);
            scanned -= 1;
            return;
          }
        }

        // Fetch raw data
        const fetched = await timed(phases, 'fetchMs', () => fetchRaw(item));
        const { sizeBytes } = fetched;
        // `let`: an item found under the key it had before its key changed how
        // it is made is written as it was written then (ADR-0020; below).
        let raw = fetched.raw;

        // THE NAME, NOW THE BYTES ARE HERE — for every item, not only the ones
        // that had no key.
        //
        // This line used to sit inside the `naturalKeyHash === undefined`
        // branch below, beside the natural-key text it was copied from, and
        // that was wrong in a way nothing could catch: the branch is taken
        // ONLY for a message the listing could not key, which for mail means
        // one with no Message-ID. So a mail descriptor reading its Subject out
        // of `raw` would have named the handful of messages that arrive
        // without an id and none of the millions that do — a feature that
        // works on the rarest input and no other.
        //
        // Safe for every existing descriptor: a `displayName` that ignores
        // `raw` returns what it returned above, and `?? itemName` keeps the
        // earlier answer when this one has nothing to say.
        itemName = displayName?.(item, raw) ?? itemName;

        const keyedByItsBytes = naturalKeyHash === undefined;
        if (naturalKeyHash === undefined) {
          // The key could not be known from the listing, so derive it now.
          // Mail with no Message-ID is keyed by a hash of its own bytes; that
          // is only available once the message has been read.
          if (!naturalKeyFromRaw) {
            throw new Error(
              `naturalKey returned undefined for a ${domain} item but no naturalKeyFromRaw was ` +
                `supplied; refusing to write an item with no idempotency anchor.`,
            );
          }
          naturalKeyHash = naturalKeyFromRaw(item, raw);
          // The text follows the key: for these items the identifier itself is
          // only knowable once the body has been read.
          naturalKeyPlain = naturalKeyText?.(item, raw) ?? naturalKeyPlain;

          // Second fast-path check, now that we have a key. This is what keeps
          // these items idempotent: a re-run pays the fetch again (unavoidable
          // — the key is the content) but must not create a duplicate.
          //
          // No update-propagation branch here, and none is needed: for these
          // items the key IS the content, so an item that changed necessarily
          // has a different natural key and arrives as a new item rather than
          // a changed one.
          let derivedKey = naturalKeyHash;
          // THE KEY IT WAS COPIED UNDER, if not this one (ADR-0020's amendment
          // of 2026-10-03). The way these keys are derived changed; a copy made
          // before keeps its old key in the ledger and in its own Message-ID.
          // So a miss on the new key asks the old one before anything is
          // written: the ledger first, then the target, whose existence check
          // is what keeps an empty ledger from duplicating and which knows only
          // the id a copy carries. Found either way, the item is that copy's:
          // handled under its key and written, if it must be, as it was written
          // then, so the ledger, the target and verification keep naming each
          // copy by one key.
          const earlier = legacyKeysFromRaw?.(item, raw) ?? [];
          let knownAfterFetch: LedgerRecord | undefined;
          try {
            knownAfterFetch = await timed(phases, 'ledgerReadMs', () =>
              ledger.find(tenantId, mappingId, domain, derivedKey),
            );
            let under: LegacyKey | undefined;
            if (!knownAfterFetch) {
              for (const legacy of earlier) {
                const legacyRow = await timed(phases, 'ledgerReadMs', () =>
                  ledger.find(tenantId, mappingId, domain, legacy.naturalKeyHash),
                );
                if (legacyRow) {
                  under = legacy;
                  knownAfterFetch = legacyRow;
                  break;
                }
              }
            }
            if (!knownAfterFetch && legacyCopyOnTarget && earlier.length > 0) {
              const collectionId = await collectionIdOf();
              for (const legacy of earlier) {
                if (await timed(phases, 'upsertMs', () => legacyCopyOnTarget(collectionId, legacy))) {
                  under = legacy;
                  break;
                }
              }
            }
            if (under) {
              derivedKey = under.naturalKeyHash;
              naturalKeyHash = under.naturalKeyHash;
              naturalKeyPlain = under.naturalKey;
              raw = under.raw;
            }
          } catch (err) {
            // NOT "not there" (hard rule 9), and no failure under the new key
            // either while an old one is unasked: which key this item has is
            // not settled, and a row under the new one would be retried under
            // it, writing beside a copy the target may hold. So it is recorded
            // under the source's reference (`keyless`), and the next pass asks
            // again.
            if (earlier.length > 0) naturalKeyHash = undefined;
            throw err;
          }
          // Now that there IS a key, the item counts as seen. It was skipped by
          // the record at the top of the loop because the key did not exist
          // yet, and an item missing from that set reads as gone from the
          // source. The key it was FOUND under, so an old row is not read as
          // gone.
          seenHere.add(derivedKey);
          // Read, so what failed before it had a key is over.
          await closeKeyless(itemRef, derivedKey);
          // Carried elsewhere and seen again in All Mail: left as it is, as on
          // the keyed path, a failed copy included (it is retried where it
          // was listed first, never written into All Mail's folder).
          if (knownAfterFetch && catchAllHere && (knownAfterFetch.collection ?? '') !== collectionPath) {
            skipped += 1;
            return;
          }
          // Two folders hold it, as on the keyed path (0092 T13).
          if (knownAfterFetch) {
            const at = await settleThePlace(knownAfterFetch, derivedKey, {});
            if (at === false) return;
            knownAfterFetch = at.row;
            derivedKey = at.key;
          }
          if (knownAfterFetch) {
            // A ROW IS NOT PROOF OF A COPY. This branch used to be
            // `skipped += 1; return`, which is precisely the bug
            // `classifyKnownItem` was written to fix — see its comment: an item
            // recorded `failed` was found by a fast path on every later pass,
            // treated as already handled, and so never retried and never
            // reported. Silent loss with a green count beside it.
            //
            // That fix reached the keyed path above and not this one, because
            // nothing exercised it: `naturalKeyFromRaw` appeared in no unit
            // test. Mail with no Message-ID — the only thing that comes down
            // here — was the one shape it protected least.
            //
            // `undefined` for the version deliberately: for these items the key
            // IS the content, so a changed item arrives as a NEW key rather
            // than as a version bump. There is nothing to compare.
            const action = classifyKnownItem(knownAfterFetch, undefined, collectionPath);

            if (action === 'left-behind') {
              // The owner already decided. Counted, never silent.
              leftBehind += 1;
              return;
            }
            if (action === 'tombstoned') {
              // Explicitly removed via `apply`, and the source is listing it
              // again. Not re-created — this code cannot tell a change of mind
              // from an erasure request, so the tombstone stands and the
              // reappearance is reported. Same reasoning as the keyed path.
              staysAway(derivedKey);
              return;
            }
            if (action === 'needs-decision') {
              // Out of automatic attempts. The fetch has already been paid on
              // this path (the key required it), but the write is not retried.
              metWhileItWaits(knownAfterFetch, collectionPath, sourceRef?.(item));
              needsDecision += 1;
              failures.push({
                domain,
                naturalKeyHash: derivedKey,
                attempts: knownAfterFetch.attemptCount ?? MAX_ITEM_ATTEMPTS,
                lastError: knownAfterFetch.lastError ?? '(no error recorded)',
                needsDecision: true,
              });
              return;
            }
            if (action !== 'retry-failed' && action !== 'relocated-away') {
              // 'skip' — a healthy copy, which is the overwhelmingly common
              // case and what keeps these items idempotent.
              //
              // 'moved' also lands here. Move REPORTING is deliberately not
              // wired on this path: it stays exactly as it behaved before this
              // change rather than being half-implemented under a fix aimed at
              // something else. Worth doing separately.
              skipped += 1;
              return;
            }
            // 'retry-failed' falls through to the write below. The row exists,
            // so the writer must update it rather than insert a second one.
            hasExistingRow = true;
          }
        }

        // The data ceiling, for an item whose key came from its own bytes: it
        // could only be asked once the key said this is a first copy (above).
        if (keyedByItsBytes && !rewriteOf && firstCopyAllowed && !firstCopyAllowed(firstCopyBytes)) {
          heldAtCeiling += 1;
          return;
        }

        // Hashed AFTER any key derivation, so for a message we rewrote this is
        // the hash of the bytes we will actually write. The target stores what
        // we wrote, and §20 checksum sampling compares against it.
        const hashStart = phases ? performance.now() : 0;
        ch = contentHash(raw);
        if (phases) phases.hashMs += performance.now() - hashStart;

        // Upsert on target (pass item for domain-specific metadata like keywords)
        // The version travels WITH the write. The writers record the ledger
        // row themselves and win the race (`recordIfAbsent` no-ops on
        // conflict), so a version recorded only here never reached the row.
        // A COPY IS WRITTEN OVER WHERE IT STANDS (0092 T33, 2027-01-01), by the id it has there, and not where its
        // collection is looked for now. Under an earlier version a calendar that had got another name has copies in
        // two calendars of the new account. Looked for in the one that is chosen now, the others were called
        // deleted by their owner, and no change reached them. Nor is a calendar asked for that may be thrown away.
        // Not in an account that has one card in all of its books: there the writer finds it, and says its book.
        const standsAlone = rewriteOf !== undefined && placesOf !== undefined && !versionIsKeywords;
        const collectionId = standsAlone ? '' : await collectionIdOf();
        const result = await timed(phases, 'upsertMs', () =>
          upsert(collectionId, raw, item, {
            ...(rewriteOf ? { overwrite: true } : {}),
            ...(rewriteOf && (standsAlone || domain === 'file') ? { copyAt: rewriteOf.targetId } : {}),
            // Only on a rewrite, and only when we know what we left there. The
            // writer refuses if the target reports anything else.
            ...(rewriteOf?.targetVersion !== undefined
              ? { expectedTargetVersion: rewriteOf.targetVersion }
              : {}),
            ...(version !== undefined ? { sourceVersion: version } : {}),
            collection: collectionPath,
            ...(sourceRef?.(item) !== undefined ? { sourceRef: sourceRef(item) } : {}),
            // The table the body was changed under, for a writer that records
            // its own row on a create (ADR-0055).
            ...(fetched.addressDigest !== undefined ? { addressDigest: fetched.addressDigest } : {}),
            ...(placeOf !== undefined ? { ownCopyHere: true } : {}),
          }),
        );

        if (mendsOnly && rewriteOf && (result.goneFromTarget || result.keptForGuests || result.conflicted)) {
          // NOTHING TO MEND HERE (0058 T15). Its owner made the copy theirs or deleted it, or
          // a rewrite would mail its guests. The item did not change, so its row stays what it
          // was, a mending that failed before is none, and with the version written down no
          // later pass asks this again.
          const was = rewriteOf;
          await timed(phases, 'ledgerWriteMs', () =>
            ledger.recordUpdate({ ...was, status: was.status === 'failed' ? 'updated' : was.status, sourceVersion: version! }),
          );
          await settleAfterNoWrite?.();
          skipped += 1;
          return;
        }

        // THE TARGET COPY IS NOT OURS ANY MORE.
        //
        // Nothing was written. Mark the item `adopted`, which is not a
        // consolation prize but the exact truth: those bytes are the
        // customer's, and `classifyKnownItem` already refuses to rewrite an
        // adopted item however far the source moves. From here the divergence
        // is reported every pass as `changedButAdopted`, and cheaply — that
        // branch returns before any fetch.
        //
        // `sourceVersion` is deliberately NOT advanced. Recording it would say
        // the source change had been applied, which is the opposite of what
        // happened, and would hide a real divergence from the operator.
        // THE COPY LISTS GUESTS THE TARGET WOULD MAIL (workplan 0160).
        //
        // Nothing was written and nobody was mailed. The row is left exactly as
        // it was: not adopted, since nobody edited the copy, and with its
        // source version NOT advanced, since the change was not applied. So
        // the next pass asks again, and goes through the day the target no
        // longer mails guests.
        if ((result.goneFromTarget || result.conflicted) && rewriteOf && isOfAnotherFile(rewriteOf, item)) {
          // ANOTHER FILE HAS THIS NAME SINCE (0058 T30). What its owner did with the copy of the one before, thrown away in the new account or
          // worked on, was done to that one. So this one is a new file: copied where nothing stands, and *Name taken* where something does.
          if (await wentByTheirOwnHand(rewriteOf, rewriteOf.naturalKeyHash)) {
            scanned -= 1;
            await copyOne(item, index, last);
            return;
          }
        }
        if (result.goneFromTarget && rewriteOf) {
          // THE COPY IS NOT ON THE TARGET ANY MORE (workplan 0168 B2): the
          // rewrite found nothing to rewrite, so somebody deleted it there.
          // Not re-created, by arch §11.1 ("Target-side deletions are
          // deliberately not repaired"), and not a failure either, whose
          // retry would take the create path and make it again. Verification
          // reports the copy missing, whatever the row says of its source.
          //
          // ASKED ONCE FOR EACH CHANGE (0092 T29). The version this rewrite was
          // for is written down, as for a copy that is only read better, above. An
          // old account that lists everything on every pass showed the change again
          // each time, and then a whole file was fetched there and sent here on
          // every pass, to be refused again.
          goneFromTarget += 1;
          await timed(phases, 'ledgerWriteMs', () => settledAsGone(ledger, rewriteOf, version));
          log.warn(
            `[sync] ${domain}: item ${naturalKeyHash.slice(0, 12)} was to be rewritten, but its copy is ` +
              'no longer on the target: somebody deleted it there. Not re-created; it counts as missing ' +
              'on the target.',
          );
          return;
        }
        if (result.keptForGuests) {
          keptForGuests += 1;
          await settleAfterNoWrite?.();
          log.warn(
            `[sync] ${domain}: item ${naturalKeyHash.slice(0, 12)} changed on the source, but its copy ` +
              'on the target still lists guests, and that target emails each guest a rewrite takes ' +
              'off. Left as it is: nothing was written and nobody was emailed.',
          );
          return;
        }
        if (result.conflicted) {
          conflicted += 1;
          await timed(phases, 'ledgerWriteMs', () =>
            ledger.recordUpdate({
              ...rewriteOf!,
              status: 'adopted',
              targetId: result.targetId,
            }),
          );
          log.warn(
            `[sync] ${domain}: item ${naturalKeyHash.slice(0, 12)} changed on the source, but ` +
              'the copy on the target has been edited since we wrote it. Left alone — those ' +
              'bytes are the owner\'s now (hard rule 2), and this item will not be overwritten ' +
              'again.',
          );
          return;
        }

        // The hash of the bytes the writer actually SENT, where it hashed them
        // on the way: a streamed file has no `content` for `contentHash(raw)`
        // above to read, so `ch` is of nothing for it (workplan 0160 T5).
        if (result.contentHash !== undefined) ch = result.contentHash;

        const row: LedgerRecord = {
          tenantId,
          itemType: domain,
          mappingId,
          naturalKeyHash,
          contentHash: ch,
          targetId: result.targetId,
          ...(idsWithinCollection ? { targetCollection: collectionId } : {}),
          ...(result.nameTaken !== undefined ? { nameTaken: result.nameTaken } : {}),
          ...itsDate(),
          createdAt: new Date().toISOString(),
          sizeBytes,
          // What was found there is ours only once it was made by us.
          status: result.created ? 'copied' : result.adopted || triedOnceMore ? 'adopted' : 'updated',
          ...(version !== undefined ? { sourceVersion: version } : {}),
          // What the TARGET says our copy is now, so the next rewrite can tell
          // whether it is still ours. Absent when the server offered no ETag,
          // which costs this item its overwrite protection and nothing else.
          ...(result.targetVersion !== undefined ? { targetVersion: result.targetVersion } : {}),
          // The source's own handle, so a removal report can find this row. A copy that stands
          // elsewhere keeps the one it has: its item's handle here is with its move (0092 T15).
          ...(sourceRef?.(item) !== undefined && !standsElsewhere ? { sourceRef: sourceRef(item) } : {}),
          // WHICH item this is, in the words the owner's old account uses. The
          // one field on this row that exists for a person to read rather than
          // for the loop to key on.
          ...(naturalKeyPlain !== undefined ? { naturalKey: naturalKeyPlain } : {}),
          // And what its owner calls it, which is the half a UID cannot give.
          ...(itemName !== undefined ? { displayName: itemName } : {}),
          // WHERE it came from, not just what it was. Until this was recorded
          // the ledger could not tell an item that had never moved from one
          // that had, so a move was indistinguishable from a steady state.
          collection: standsElsewhere?.collection ?? collectionPath,
          ...(placeOf !== undefined ? { placeOf } : {}),
          // The address table the copy was written under (ADR-0055), null when
          // it changed nothing. Not on an adopted copy: its bytes are the
          // target's own, and none of ours were written.
          ...(fetched.addressDigest !== undefined && !result.adopted
            ? { addressDigest: fetched.addressDigest, addressDigestDue: null }
            : {}),
        };

        // An item the ledger already knows MUST go through recordUpdate.
        // `recordIfAbsent` is a no-op on conflict, which would leave the old
        // state in place — the old content hash and source version for a
        // rewrite, and `status: 'failed'` for an item that has just been
        // retried successfully. Both make the next pass repeat the same work
        // forever, and the second also keeps a migrated item sitting in the
        // operator's failure queue.
        await timed(phases, 'ledgerWriteMs', () =>
          hasExistingRow ? ledger.recordUpdate(row) : ledger.recordIfAbsent(row),
        );
        await takeBackTheMoves?.();
        // What stands there can be another file, and is no copy of ours then.
        if (!result.nameTaken) await copiesByPlace?.stands(row.targetId, naturalKeyHash);
        // The same file, which had another name in the old account until now: nothing is missed under that one.
        for (const before of askedAbout) {
          if (row.sourceRef !== undefined && before.sourceRef === row.sourceRef && before.naturalKeyHash !== row.naturalKeyHash) await notMissedAnyMore(before);
        }

        consecutiveFailures = 0;
        if ((rewriteOf || result.created) && fetched.addressDigest) addressChanged += 1;
        if ((rewriteOf || result.created) && phases.firstWriteAt === undefined) phases.firstWriteAt = Date.now();
        if (rewriteOf) updated += 1;
        else if (result.created) {
          created += 1;
          // The first successful copy of this item, whatever came before it —
          // an item born `failed` that succeeds on a later pass lands here
          // too, because the target write still CREATED. Counted at the same
          // moment the row is written, from the same size the row records.
          firstCopyBytes += sizeBytes ?? 0;
          // The "arrived" half of a path-keyed move. Only genuinely NEW items
          // qualify: an adopted or rewritten item was already accounted for
          // under this key, so it cannot be the destination of one.
          const pairedBy = identity?.(item);
          createdThisPass.push({
            naturalKeyHash,
            contentHash: ch,
            collection: collectionPath,
            ...(pairedBy ? { identity: pairedBy } : {}),
          });
        }
        else if (triedOnceMore) {
          // Counted when it was first found, and passed by since.
          if (result.nameTaken) changedButAdopted += 1;
          else skipped += 1;
        } else if (result.adopted) {
          adopted += 1;
          if (result.nameTaken) namesTaken += 1;
          if (onCollision === 'fail') {
            // Thrown after the ledger row is written, so the item that stopped
            // the pass is identifiable afterwards rather than merely counted.
            throw new PassAbortError(
              `Collision on the destination for a ${domain} item, and onCollision is 'fail': ` +
                'the target already holds an item under this natural key. Re-run with ' +
                "onCollision: 'skip' to keep the destination's copy.",
            );
          }
        } else skipped += 1;
      } catch (err) {
        // ONE ITEM FAILED. The pass carries on.
        //
        // This used to rethrow, which `mapWithConcurrency` turns into a
        // fail-fast abort of the whole folder and therefore the whole domain
        // pass — with the cursor unpersisted, so the next pass redid all of it
        // and stopped at the same item. One permanently unreadable file could
        // hold an entire migration at zero indefinitely, and the operator's
        // only signal was a stack trace in a container log.
        //
        // This is NOT masking the error (hard rule 9). The error is recorded
        // verbatim on the item's own ledger row (a fault of ours as our
        // sentence, its error logged under the sentence's reference: 0182
        // T10), counted, logged, returned in `failures`, and surfaced for a
        // decision. Masking would be catching and continuing SILENTLY; what
        // changes here is only the blast radius.
        // A deliberate stop is not an item failure. `onCollision: 'fail'` asks
        // for the pass to end, and swallowing it here would turn an explicit
        // policy into a counter nobody set.
        if (err instanceof PassAbortError) throw err;
        // Nor is a destination that refuses the connection: said once, for the pass.
        if (refusedTheConnection(err)) throw err;
        // Nor is one that is away: said once, for the folder (below), and the item
        // was not looked at.
        if (leftTheFolderOut(err)) {
          scanned -= 1;
          return;
        }

        // A DECISION IS NOT A FAILURE OF THE WORLD (see `isDecisionError`).
        // A refused Google Form fails the same way on every pass; counting it
        // toward the tripwire stopped a whole pass over a folder of Docs
        // ("this is not an item-level problem" — it was), and retrying it
        // five times put "5 tries" on a policy. It is still counted, recorded
        // verbatim and surfaced — parked, so a person decides it — but it
        // resets nothing and trips nothing.
        const decision = isDecisionError(err);
        failed += 1;
        if (!decision && !isOnlyAboutSome(err)) consecutiveFailures += 1;
        const error = err as Error;
        const reason = error?.message ?? String(err);

        // No natural key means the item failed before one was settled: the
        // fetch failed before one could be derived (mail with no Message-ID,
        // keyed by its own bytes), or the target could not say whether it
        // holds a copy under the key the item had before (ADR-0020's amendment
        // of 2026-10-03). Until 2026-12-23 that left no row, so nothing held
        // the folder's cursor: it moved past the message, and no pass read it
        // again. It is recorded under the source's own reference instead, and
        // ends as any other failure does.
        //
        // With neither, which no source of ours lists, nothing can be recorded,
        // so the pass fails rather than pass the item by (hard rule 9).
        const failedKey = naturalKeyHash ?? keyless;
        if (failedKey === undefined) throw err;
        // What its words may name, for the lines below and for whoever logs the
        // pass it ends: the item is in this log by its key's hash alone.
        aboutThese(err, [naturalKeyPlain, itemName, collectionPath, folder.name]);
        // Read once, here, from the thrown value — not from `reason`, which is
        // its message and has already lost the tag.
        const itemSide = failureSideOf(err);
        // And the CATEGORY, when the throw site named one (workplan 0125 T4).
        // Same line, same reason, same one chance: `recordFailure` is handed a
        // string, so anything the error itself knows has to be read while the
        // error still exists. `NativeFileRefused` is the only thing that states
        // one today, and it is why `policy_refused` can be told from
        // `source_refused` at all — the prose is ours, so no regex over it is
        // better than the branch that wrote it.
        //
        // OR OUR OWN DATABASE'S FAULT, told by what threw it (workplan 0182
        // T10): a ledger write of ours that our database refused reads
        // `auth_expired` by its words, when it refused our own role, and is
        // filed `fault_on_our_side` instead (`categoryOfWhatThrew`).
        const itemCategory = categoryOfWhatThrew(err);
        // AND WHAT THE ROW KEEPS (0182 T10; the owner's "3 and 4: yes",
        // 2026-12-02): for a fault of ours, the sentence every fault on our
        // side is said in, with a reference of its own, under which the line
        // below logs the error; a refusal's own words, as before.
        const ourReference = itemCategory === 'fault_on_our_side' ? newReference() : undefined;
        const kept = ourReference === undefined ? reason : faultOnOurSide('copying this item', ourReference);

        // `recordFailure`, not `recordIfAbsent`: the attempt COUNT is what
        // eventually stops the retrying and hands the item to a person, and
        // `recordIfAbsent` no-ops on an existing row — so a permanently broken
        // item would have stayed at one attempt forever. It also deliberately
        // does not store the source version, so a failed rewrite is retried
        // rather than recorded as landed.
        const row = await timed(phases, 'ledgerWriteMs', () =>
          ledger.recordFailure(
            {
              tenantId,
              itemType: domain,
              mappingId,
              naturalKeyHash: failedKey,
              // A failure nobody can identify is one nobody can act on. Absent
              // only for an item whose key came from its own body and whose
              // fetch then failed — there is no identifier to give, and the row
              // keeps whatever it already had.
              ...(naturalKeyPlain !== undefined ? { naturalKey: naturalKeyPlain } : {}),
              // And the name, which on THIS path is the point: a failure is the
              // row somebody has to go and act on, and two contact 500s on the
              // owner's live deployment showed a UID on every screen that could
              // have said whose card it was.
              ...(itemName !== undefined ? { displayName: itemName } : {}),
              // WHERE it is, beside what it is called. `recordFailure` learned
              // to repair both on 2026-09-13, and the identifier half worked
              // because this call site passes one — the collection half did
              // nothing, because it did not.
              //
              // Safe here specifically because the copy of a MOVED item keeps
              // the collection it has (`standsElsewhere`), whatever failed. So
              // on this path the stored value is either already
              // `collectionPath` (a no-op) or blank — and filling a blank
              // ENABLES move detection on a row that could never report one,
              // since the check excludes an empty stored collection.
              collection: standsElsewhere?.collection ?? collectionPath,
              ...(placeOf !== undefined ? { placeOf } : {}),
              // The source's own handle, which a failure used to leave out. It
              // is what tells a failure under a name the document no longer has
              // from one that belongs to a different object (0042 T8 (b)).
              //
              // Not on a row under that handle itself: a removal report is
              // matched by it (`findBySourceRef`), and must find the item's own
              // row, not this one. Nor on the copy of a file whose place another
              // one has: it is that one's until it is written over (0058 T25).
              ...(naturalKeyHash !== undefined && sourceRef?.(item) !== undefined && !standsElsewhere && !(refStaysWithItem && rewriteOf !== undefined)
                ? { sourceRef: sourceRef(item) }
                : {}),
              contentHash: ch,
              targetId: '',
              ...itsDate(),
              createdAt: new Date().toISOString(),
              sizeBytes: 0,
              status: 'failed',
            },
            kept,
            {
              // Straight to the ceiling: the loop's next pass then parks it by
              // its own rule and never fetches it again.
              ...(decision ? { park: true } : {}),
              // WHICH SIDE THREW, read off the error itself rather than the
              // prose (0094 T5, migration 0049). `sided()` tagged it at the
              // closure — `fetchRaw` as `source`, `upsert` as `target` — and
              // the ledger derives `last_error_category` from this in the same
              // statement that writes the message.
              //
              // It is the ONLY thing that can tell `source_refused` from
              // `target_refused`: a 403 from a Drive whose owner disabled
              // downloading and a 403 from a full Nextcloud read identically,
              // and the wrong one of those sends a customer to audit a
              // destination that was never sent the file.
              //
              // `failureSideOf` answers `undefined` when nothing tagged it,
              // which is a real answer ("neither, or unknown") and is passed
              // through as such rather than defaulted to a side.
              ...(itemSide !== undefined ? { side: itemSide } : {}),
              // `undefined` for every error that states nothing, which is
              // almost all of them, and the ledger then classifies the message
              // exactly as it did before this existed.
              ...(itemCategory !== undefined ? { category: itemCategory } : {}),
            },
          ),
        );

        // Filed as the ledger files it, from the same three facts.
        if (classifyFailure(kept, itemSide, itemCategory) === 'target_full') {
          noRoomFor.items += 1;
          lastWantOfRoom = err;
        }

        const attempts = row.attemptCount ?? 1;
        const parked = decision || attempts >= MAX_ITEM_ATTEMPTS;
        if (parked) needsDecision += 1;
        failures.push({
          domain,
          naturalKeyHash: failedKey,
          attempts,
          lastError: kept,
          needsDecision: parked,
        });

        // Logged as well as recorded: the ledger is where it persists, the log
        // is where an operator watching a run finds out at the time.
        if (ourReference === undefined) {
          log.warn(
            decision
              ? `[sync] ${domain}: item ${failedKey.slice(0, 12)} needs a decision, not a retry: ${loggableWords(err)}`
              : `[sync] ${domain}: item ${failedKey.slice(0, 12)} failed ` +
                  `(attempt ${attempts}/${MAX_ITEM_ATTEMPTS}): ${loggableWords(err)}` +
                  (parked ? ' — no further automatic retries; awaiting a decision' : ''),
          );
        } else {
          // A fault of ours: its error, with its causes, under the reference
          // the row's sentence carries, so the one finds the other.
          log.error(
            `[sync] ${domain}: item ${failedKey.slice(0, 12)} failed on our side ` +
              `(attempt ${attempts}/${MAX_ITEM_ATTEMPTS})` +
              (parked ? ', no further automatic retries; awaiting a decision' : '') +
              ` [ref ${ourReference}]:`,
            err,
          );
        }

        // The bad-WORLD tripwire. Beyond this, "keep going" stops being
        // resilience and becomes a way to turn one broken credential into tens
        // of thousands of identical ledger rows.
        if (consecutiveFailures >= ABORT_AFTER_CONSECUTIVE_FAILURES) {
          throw new PassAbortError(
            `${domain}: ${consecutiveFailures} items failed in a row, so this is not an ` +
              `item-level problem — the pass is stopping instead of failing every remaining ` +
              `item the same way. Last error: ${reason}`,
            // The original is the diagnosis; this wrapper only says how many
            // times it happened.
            { cause: err },
          );
        }
      }
    };
    const atOnce = (await oneAtATime?.(items)) ? 1 : concurrency;
    await mapWithConcurrency(items, atOnce, (item, index) => copyOne(item, index));

    // WHAT THIS LISTING FOUND AND COULD NOT READ, after what it could.
    await mapWithConcurrency(listing.unreadableItems ?? [], concurrency, async (item) => {
      if (await stopTakingNewWork()) {
        unfinishedCollections.add(collectionPath);
        return;
      }
      await recordUnreadable(item, collectionPath);
    });

    // THE KNOWN ITEMS' KEYWORDS (workplan 0171 §5.3): the messages an earlier
    // pass listed, with their keywords as the source has them now. Compared
    // with the row's record and patched where the source changed them; never
    // copied, so one the ledger does not hold, or holds in another collection
    // (the listing that has it there decides), is passed over. A window's pass
    // compares only what its window holds (§5.4): nothing it set aside
    // (`keywordChanges`, above).
    let keywordsSeenToTheEnd = true;
    if (keywordChanges.length > 0) {
      const aheadOfChanges = findMany
        ? ledgerReadAhead(keywordChanges, naturalKey, (keys) => findMany(tenantId, mappingId, domain, keys), domain)
        : undefined;
      await mapWithConcurrency(keywordChanges, concurrency, async (item, index) => {
        if (await stopTakingNewWork()) {
          keywordsSeenToTheEnd = false;
          unfinishedCollections.add(collectionPath);
          return;
        }
        const key = naturalKey(item);
        const version = sourceVersion!(item);
        if (key === undefined || version === undefined || listedTwice.has(key)) return;
        try {
          const readAhead = aheadOfChanges
            ? await timed(phases, 'ledgerReadMs', () => aheadOfChanges.get(index, key))
            : undefined;
          if (readAhead && quietSkip(readAhead, version, collectionPath)) return;
          const first =
            readAhead ?? (await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, key)));
          // This folder's own copy of a message that lies in another one too (0092 T13).
          const here = first && placesOf && liesElsewhere(first, collectionPath) ? placeKeyHash(key, collectionPath) : key;
          const known =
            here === key ? first : await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, here));
          // A row that names another collection: the listing of that one decides
          // (Gmail's second label); a message moved since keeps the keywords its
          // copy has (0171's Status). A row that names none (written before
          // collections were recorded) is passed over: where its copy is cannot
          // be told.
          if (!known || known.collection === undefined || known.collection === '' || known.collection !== collectionPath) {
            return;
          }
          const action = classifyKnownItem(known, version, collectionPath);
          if (keywordAction(action)) await keepKeywordsInStep(known, item, version, here, collectionIdOf);
        } catch (err) {
          if (refusedTheConnection(err)) throw err;
          // A ledger that cannot be read leaves this message as it is, counted
          // and held for the next pass, and the pass goes on (2026-12-06).
          keywordUpkeepFailed(err);
        }
      });
    }
    // Not made, as something was to be written here: the folder is left out, and
    // nothing in it is concluded. No cursor of it moves.
    const notMade = whyLeftOut();
    if (notMade !== undefined) {
      await leaveOut(folder, 'target', notMade.by);
      continue;
    }
    // The keyword cursor moves once the changes it covers were all looked at
    // and none of their patches was refused: apart from the content cursor,
    // which it never touches. A refusal holds it, so the next pass is listed
    // the change again (and the ones after it, compared and passed over as
    // recorded). Not in phase A, which keeps no cursor at all.
    if (
      cursors &&
      keywordKey !== undefined &&
      listing.nextKeywordCursor !== undefined &&
      keywordsSeenToTheEnd &&
      keywordRefusals + keywordUpkeepFailures === keywordHoldsBefore &&
      !paused()
    ) {
      // Not kept is not a failure of the pass: the next one compares again
      // from the keyword cursor it finds (the review of 2026-12-06).
      try {
        await cursors.set(tenantId, mappingId, keywordKey, listing.nextKeywordCursor);
      } catch (err) {
        if (!saidKeywordCursorUnkept) {
          saidKeywordCursorUnkept = true;
          log.warn(
            `[sync] ${domain}: a keyword cursor could not be kept, so the next pass compares again from ` +
              `the one before: ${loggableWords(err)}`,
          );
        }
      }
    }

    // Persist the cursor only when nothing in this folder is still awaiting a
    // RETRY.
    //
    // An incremental cursor means "do not show me these items again". Advancing
    // it past an item that failed and is still retryable would retire the item
    // silently: the next pass would not list it, so the retry the ledger is
    // waiting for could never happen.
    //
    // Parked items (attempts exhausted) do NOT hold the cursor back — they are
    // not being retried automatically, so re-listing them buys nothing. An
    // operator RETRY therefore also clears the mapping's cursors, forcing the
    // full re-list that puts the item back in front of the loop.
    const retryablePending = failures.some((f) => !f.needsDecision);

    /**
     * A CURSOR IS A CLAIM, AND A FIRST READ THAT SAW NOTHING SUPPORTS NONE
     * (found live 2026-09-11, diagnosed 2026-09-12).
     *
     * `nextCursor` means "do not show me these items again". On a FIRST read —
     * no cursor held for this collection yet — an empty answer is one of two
     * things, and this loop cannot tell them apart: a collection that really is
     * empty, or a read that failed to see what is in it. Persisting the cursor
     * treats the second as the first, and the mistake is PERMANENT: every later
     * pass asks "what changed since this token", is correctly told "nothing",
     * and reports a completed domain that has never copied an item.
     *
     * That is not hypothetical. A Google → Nextcloud migration listed five
     * calendars, wrote a `sync-token` for each, recorded ZERO calendar items,
     * and then reported `calendar: 0 created, 0 skipped` on a fifteen-minute
     * schedule for days. The grant carried the scope, the connection Test
     * counted the five calendars live, and the ledger held nothing — because
     * the first read's token had already retired events nobody had copied.
     *
     * So: no previous cursor, and nothing seen, means nothing to claim. The
     * next pass reads from the beginning again. On a genuinely empty
     * collection that costs one cheap re-list per pass and loses nothing; on a
     * collection that was misread it is the difference between a migration
     * that recovers by itself and one wedged until somebody runs SQL.
     *
     * A REPORTED REMOVAL COUNTS AS HAVING SEEN SOMETHING. It is positive
     * evidence the server answered about this collection's contents (RFC 6578),
     * so a first poll that reports only deletions has read something real and
     * may keep its place.
     *
     * So does an item the read returned for ANOTHER collection. A OneDrive
     * folder's delta covers its subtree, and a folder holding only subfolders
     * — the drive's root, very often — returns their files and none of its
     * own. Treating that as "saw nothing" would store no cursor for it, ever,
     * and re-read its whole subtree on every pass.
     *
     * And so does an item a test migration's marker set aside (`unmarked`,
     * workplan 0162). The read saw it; the marker kept it out of `items`. A
     * test reads a real account, where nearly every collection holds no
     * marked item, and treating each of those as "saw nothing" would list it
     * whole again on every pass.
     *
     * And so does an item the read found and could not read (`unreadable`),
     * which holds the cursor as a failure, for as long as one does.
     *
     * Deliberately narrow. Once a cursor EXISTS, an empty answer is the normal
     * incremental case — nothing changed — and must go on advancing, or every
     * pass after the first would re-list the whole account for ever.
     */
    const sawNothing =
      items.length === 0 &&
      (removed?.length ?? 0) === 0 &&
      (listedElsewhere ?? 0) === 0 &&
      (unmarked?.length ?? 0) === 0 &&
      (listing.unreadable ?? 0) === 0;
    const firstReadSawNothing = prev === undefined && sawNothing;
    if (firstReadSawNothing && cursorKey !== undefined) meanwhile?.nothingIn(cursorKey);
    // Counted for the pass's line in the run log (`scannedNothing`): the same
    // nothing, and which of the two reads gave it.
    if (firstReadSawNothing) sawNothingAtFirstRead += 1;
    else if (sawNothing) sawNothingSinceACursor += 1;
    // A PAUSED folder keeps its cursor too, for the same reason a retrying
    // one does: advancing it would retire the items the pause left
    // unprocessed, and the next pass — the one the pause promises — would
    // never see them. `paused()` rather than a named reason, so a pause added
    // later cannot advance a cursor by being forgotten in this one condition.
    // And a collection one of whose items waits, at the data ceiling or for
    // its writer, keeps its cursor for the same reason a retrying one does:
    // advancing it would retire that item, and no pass would ever ask again.
    // So does one with a change that nobody could hold against what has its name there (0058 T23).
    const oneWaitsHere = waiting() > waitedBeforeThisCollection || aChangeWaits;
    const cursorMayMove = !retryablePending && !paused() && !firstReadSawNothing && !oneWaitsHere;
    const keepCursor = async (): Promise<void> => {
      if (!cursors || cursorKey === undefined) return;
      // Held, not advanced, while this collection's removals are unresolved:
      // they are resolved at the end of the pass, or on a later pass if this
      // one stops before reaching every collection (below).
      //
      // And only while one of them CAN be resolved into a deletion (workplan
      // 0164 T2, review of #2019): a removal for an href this migration never
      // copied, for a copy not on the target, or for a recorded move comes to
      // nothing (`aRemovalCanBeReported`), and a cursor held for it waits for
      // nothing. Held all the same, it was dropped by every pass that did not
      // reach every collection, so while one calendar stayed unreadable a
      // calendar whose reading named such removals was read again from the
      // same place on every pass: whole, at Google, when it held no token,
      // since Google names the removals it remembers in that answer.
      if (
        sourceIsAuthorityOnExistence &&
        (removed?.length ?? 0) > 0 &&
        (await timed(phases, 'ledgerReadMs', () =>
          someRemovalCanBeReported(ledger, tenantId, mappingId, domain, removed ?? []),
        ))
      ) {
        cursorsHeldForRemovals.push({ collectionPath: cursorKey, cursor: nextCursor });
      } else if ([...changedInPlace.values()].some(({ home }) => home === collectionPath)) {
        // What came back here is put down at the end of the pass (`changedInPlace`), and until then nothing says so
        // but this listing. A worker that was restarted in between lost it (0092 T34): the next pass heard no more
        // than that the item had left the place where it was, and offered its copy.
        cursorsHeldForMoves.push({ cursorKey, cursor: nextCursor });
      } else {
        await cursors.set(tenantId, mappingId, cursorKey, nextCursor);
        keptItsCursor.add(cursorKey);
      }
    };
    if (again.length > 0 || afterThat.length > 0) {
      // Nor past a message nobody could place yet (0092 T13): it is asked again at the end.
      askedAgainAtTheEnd.push({ folder, again, afterThat, atOnce, ...(cursorMayMove ? { keepCursor } : {}) });
    } else if (cursorMayMove) {
      await keepCursor();
    } else if (firstReadSawNothing) {
      // Said out loud, because the alternative is the silence this bug lived
      // in. Either the collection is empty or we could not read it, and the
      // next pass asking again is how the second one recovers.
      log.warn(
        `[sync] ${domain}: collection ${inTheLog(collectionPath)} answered a first read with no items and no ` +
          `removals, so its cursor is NOT being recorded — a token stored here would retire ` +
          `items nobody has copied. The next pass reads this collection from the beginning.`,
      );
    }
  }

  // NOTHING THIS PASS TRIED WAS LISTED: the account, not a folder, however
  // few there were, and the pass ends as it did before the owner's "2a". A
  // mailbox of two folders that both refuse is not two folder notes, and nor is
  // a destination that will make none of them.
  if (unreadCollections.length > 0 && !listedOne) throw firstUnreadError;

  // WHAT NOBODY COULD PLACE ON THE WAY (0092 T13), now that every collection was listed.
  const [done, cursorStays] = [new Set<object>(), new Set<object>()];
  for (const round of ['again', 'afterThat'] as const) {
    for (const asked of askedAgainAtTheEnd) {
      if (done.has(asked)) continue;
      const { folder, atOnce, keepCursor } = asked;
      const waitedBefore = waiting();
      leftOutFor = undefined;
      await mapWithConcurrency(asked[round], atOnce, (ask) => ask());
      if (waiting() > waitedBefore) cursorStays.add(asked);
      const notMade = whyLeftOut();
      if (notMade !== undefined) {
        await leaveOut(folder, 'target', notMade.by);
        done.add(asked);
        continue;
      }
      // A collection with nothing left for the second round is done after the first, as every one was.
      if (round === 'again' && asked.afterThat.length > 0) continue;
      done.add(asked);
      // By the rules every collection's cursor moves by, above.
      const retryablePending = failures.some((f) => !f.needsDecision);
      if (stillNotKnown.has(collectionPathOf(folder)) || retryablePending || paused() || cursorStays.has(asked)) continue;
      await keepCursor?.();
    }
  }

  /**
   * Whether this pass saw the item alive anywhere: handed over, set aside by a
   * marker or a window, or still there behind the cursor (`alsoHere`). What
   * every claim of deletion below is asked first, and what takes back one made
   * before (`takeBackClaims`).
   */
  const seenKeys = new Set<string>(setAsideKeys);
  for (const keys of seenByCollection.values()) for (const k of keys) seenKeys.add(k);
  const isAlive = (key: string): boolean =>
    seenKeys.has(key) || [...alsoHere.values()].some((held) => held.has(key));
  /** The copies of an item in its further collections, by the item's key (0092 T13). */
  const furtherCopiesOf = (itemKeys: ReadonlyArray<string>) =>
    furtherCopies(ledger, { tenantId, mappingId, itemType: domain }, itemKeys);
  /**
   * WHETHER A ROW'S OWN ITEM IS ALIVE, which is what a claim of deletion is about. Seen anywhere, for
   * an item with one copy: that copy is all there is of it. One with a copy in each of its
   * collections is alive for a row where the row's own collection holds it: thrown away in *Inbox*, a
   * mail to oneself goes from *Inbox*, and the one in *Sent* stays, there and here.
   */
  const isAliveFor = async (row: LedgerRecord): Promise<boolean> => {
    const itemKey = row.placeOf ?? row.naturalKeyHash;
    if (row.placeOf === undefined && !(await furtherCopiesOf([itemKey])).has(itemKey)) return isAlive(itemKey);
    return setAsideKeys.has(itemKey) || isAtHome(row) === true;
  };

  // WHICH OF THE ITEMS CHANGED IN PLACE LEFT THEIR SECOND PLACE (`changedInPlace`).
  // Seen anywhere but at home this pass, it is in two places, as its row says.
  // Its second place read whole without it, or gone from the source, says it
  // left: the move is over. Otherwise nobody knows, and the row keeps it: a move
  // its owner undid is then shown until a listing says so, which costs a line
  // on Moves, where forgetting the second place would cost the only copy.
  if (changedInPlace.size > 0) {
    const listedNow = new Set(folders.map(collectionPathOf));
    const holds = (collection: string, key: string): boolean =>
      seenByCollection.get(collection)?.has(key) === true || alsoHere.get(collection)?.has(key) === true;
    for (const [key, { home, second, cameBack, itemKey, row }] of changedInPlace) {
      // One that came back is over its move, unless the second place holds it too. Where that one was
      // not read, a source that says on every pass what is there says it on the next (below).
      const outside = cameBack
        ? holds(second, itemKey) || (alsoHere.has(home) && listedNow.has(second) && !wasRead(second))
        : [...seenByCollection.keys()].some((at) => at !== home && holds(at, itemKey));
      // Read whole without it, or by a source that named it among what left (0092 T15).
      const readWithoutIt =
        (seenWhole.has(second) && !unfinishedCollections.has(second) && !holds(second, itemKey)) ||
        (row.movedRef !== undefined && isWhereItWent(row) === false);
      if (outside || setAsideKeys.has(itemKey) || !(cameBack || readWithoutIt || !listedNow.has(second))) continue;
      // Here again, and nothing left the second place, or nobody could ask: it may have been copied
      // back, and lie there too. That place is listed in full by the next pass, which makes its copy
      // (0092 T13).
      const mayBeThereToo = !wasRead(second) ? listedNow.has(second) : isWhereItWent(row) !== false;
      if (cameBack && placesOf && mayBeThereToo) await listInFullNext(second);
      await timed(phases, 'ledgerWriteMs', () => ledger.clearMove(tenantId, mappingId, domain, key));
    }
  }
  for (const { cursorKey, cursor } of cursorsHeldForMoves) {
    if (startsOverNext.has(cursorKey)) continue;
    await cursors?.set(tenantId, mappingId, cursorKey, cursor);
    keptItsCursor.add(cursorKey);
  }

  // MOVES TOLD THAT ARE NONE (0092 T13), where every pass sees what a folder holds. The item is in
  // its first folder, so it did not move, or it came back. And where the second one holds it too, that
  // one is listed in full by the next pass, which makes its copy and takes the move back: until
  // 2026-12-31 every second folder was put on record as where the item had moved to.
  const drafts = furtherPlaces?.drafts;
  if ((placesOf || (drafts && ledger.placesOf)) && alsoHere.size > 0) {
    const listedInFullNext = new Set<string>();
    const told = await timed(phases, 'ledgerReadMs', async () => (await ledger.openMoves?.(tenantId, mappingId, domain, true)) ?? []);
    const open = told.filter((move) => !move.decided);
    const places = folders.filter((folder) => catchAll?.(folder) !== true).map(collectionPathOf);
    for (const { naturalKeyHash: key, itemKeyHash: itemKey, from, to, decided: answered } of told) {
      // A draft that was sent did not move (0092 T16). Wherever it is, it gets a copy on the next pass,
      // also when its owner had looked at the move and left it.
      if (drafts?.(from) && !drafts(to)) {
        const at = places.find((place) => !drafts(place) && holdsNow(place, itemKey) === true);
        const sent = at && (await furtherCopiesOf([itemKey])).get(itemKey)?.some((row) => !drafts(row.collection ?? ''));
        if (sent) await timed(phases, 'ledgerWriteMs', () => ledger.clearMove(tenantId, mappingId, domain, key));
        else if (at) listedInFullNext.add(at);
        continue;
      }
      if (!placesOf || answered) continue;
      const inTheSecond = holdsNow(to, itemKey);
      if (holdsNow(from, itemKey) !== true || inTheSecond === undefined) continue;
      if (!inTheSecond) {
        await timed(phases, 'ledgerWriteMs', () => ledger.clearMove(tenantId, mappingId, domain, key));
        continue;
      }
      const own = await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, placeKeyHash(itemKey, to)));
      // Its copy is made, or it was another of its copies that moved there.
      const another = open.some((move) => move.to === to && move.itemKeyHash === itemKey && move.naturalKeyHash !== key);
      if (own || another) await timed(phases, 'ledgerWriteMs', () => ledger.clearMove(tenantId, mappingId, domain, key));
      else listedInFullNext.add(to);
    }
    for (const collection of listedInFullNext) await listInFullNext(collection);
  }

  // IS THE OLD SYSTEM STILL THE AUTHORITY, NOW? (2026-10-05)
  //
  // `sourceIsAuthorityOnExistence` is the answer from when this pass started.
  // Execute neither waits for a running pass nor stops it, and during the
  // grace period the pass is told to carry on, so a pass that was copying
  // when the owner pressed execute used to draw every conclusion below by the
  // rules from before it: it resolved the removals the old system reported,
  // read the old system's bin, and counted what had gone missing or moved
  // there. The owner, 2026-10-05: *"after cross over the bin reading and
  // deleting on target should stop, because perhaps source-leavers clean up
  // ALL after the cross over."*
  //
  // So the question is asked again, once, here, before any of them. A "no"
  // leaves all three out for this pass, exactly as a pass that started after
  // cutover leaves them out: not run, rather than run and filtered. That also
  // covers a file pass halted by a declared cutover (`no_longer_runs`), which
  // still counted absence in the folders it had finished. Not caught: a
  // question that cannot be answered fails the pass, rather than reading as
  // "still the authority" on the one read that decides whether these
  // conclusions may be drawn at all (hard rule 9).
  const stillDecides = sourceIsAuthorityOnExistence && (await stillTheAuthority());
  if (sourceIsAuthorityOnExistence && !stillDecides) {
    log.info(
      `[sync] ${domain}: the cutover was executed while this pass ran, so it concludes nothing ` +
        'about what the old account deleted or moved: no removal it reported is resolved, its bin ' +
        'is not read, and nothing is counted missing or moved. What this pass copied stays copied. ' +
        'After cutover the old account no longer decides what exists.',
    );
  }
  // The bin as this pass may still read it: absent after cutover, whether
  // `withSides` stripped it at the start or the cutover came while it ran.
  const bin = stillDecides ? listDiscardedKeys : undefined;

  // What the SOURCE said outright, which likewise can only be resolved once
  // every folder has been listed — a UID moved between two collections is a
  // removal from one and an arrival in the other.
  //
  // Deliberately NOT gated on `fullyEnumerated`. That gate exists because
  // absence-based detection needs a complete key set to mean anything; a removal
  // report needs nothing of the kind. The server named the object. An incomplete
  // listing cannot make that untrue, and refusing to believe it on an
  // incremental pass would discard the signal on every pass that has a cursor —
  // which in production is all of them but the first.
  //
  // BUT GATED ON HAVING REACHED EVERY COLLECTION (after #1116). What tells a
  // move from a deletion is whether the item turned up anywhere else in this
  // pass, and a pass that stopped early did not look everywhere: the calendar
  // an event moved into may be one it never opened. Resolved anyway, the move
  // was recorded as a deletion the source reported, the one kind a person may
  // apply, and applying it removed the only copy: the event's arrival in its
  // new calendar is not copied again after a deletion applied on purpose. So
  // a stopped pass resolves nothing, the collections that reported removals
  // keep their cursors (above), and the next pass reads the same removals.
  // `fullyEnumerated` would be the wrong gate, for the reason just given: a
  // cursor-limited pass is complete in the sense that matters here.
  //
  // AND A PASS THAT LISTED NOTHING DID NOT REACH EVERY COLLECTION EITHER (found
  // in review, 2026-09-29). It leaves no collection unfinished, because it
  // opened none, and "no collection unfinished" was read as "every collection
  // reached". Nothing here resolved a removal on its strength, because a pass
  // that listed nothing was told of none; the owner's bin below is where it
  // did its harm. So whether this pass reached every collection is answered
  // once, from both ways a pass falls short of it (stopped before it listed,
  // or stopped inside what it listed), and each conclusion below that needs
  // the answer (removals, the bin, former names) reads this one.
  const reachedEveryCollection = !listedNothing && unfinishedCollections.size === 0;
  /**
   * The pass after the first one of a way back, by which all there is was read from its beginning (0092 T25). One
   * folder can have been read so in the pass before, and another not before this one. What came to a folder since is
   * named from its cursor, and that it is there is put down at once (T34).
   */
  const readAllAgain = sinceTheSwitch === 'back' && stillDecides && reachedEveryCollection;
  /**
   * A FILE LISTED UNDER ANOTHER NAME NOW IS RENAMED, NOT DELETED (2026-12-23). Dropbox
   * answers a rename with a tombstone at the old path, which its bin read lists.
   *
   * With its copy there, it is told as moved, and there the old copy is offered for removal (0055 T5). Without one, the
   * copy under its old name is the only one there is: a new name that failed its first copy has none yet, one that is
   * outside a test migration's marker gets none (0162), and a file that its owner had under it in the new account is no copy
   * of it, whatever it holds. And one that is listed and could not be read is there, under whatever name it has.
   *
   * Asked of a row whose own name is not listed.
   */
  const onlyRenamed = ({ sourceRef: number }: { readonly sourceRef?: string }): boolean =>
    number !== undefined && (unreadFileRefs.has(number) || listedFileRefs.has(number));
  const whatItDidNotReach = listedNothing
    ? 'this pass stopped before listing a single collection'
    : `this pass stopped before finishing ${unfinishedCollections.size} collection(s)`;
  // ONE COPY FOR TWO COLLECTIONS, OF WHICH THE ITEM LEFT THE FIRST (0092 T37, 2027-01-01): a contact in two address books,
  // where the new account has one. Her copy followed the first book, and that she is in the second as well kept it from
  // being offered for removal. Out of the first, nothing was heard of her any more. Now that is put down, and everything
  // is read from its beginning by the next pass: it meets her where she is, and there her copy is followed from then on.
  const sharesSomePlace = stillDecides && furtherPlaces?.oneCopyInOnePlace === true && [...collectionsThereAre].some(sharesItsPlace);
  let readThemAllNext = false;
  /** Who left the first, by this very pass: it says nothing of the second, so nobody is asked about them yet. */
  const notKnownYet = new Set<string>();
  for (const ref of stillDecides && furtherPlaces?.oneCopyInOnePlace ? refsThatLeft : []) {
    const row = await timed(phases, 'ledgerReadMs', () => ledger.findBySourceRef(tenantId, mappingId, domain, ref));
    if (!row || row.sourceRef !== ref || !hasACopy(row) || !isAlsoElsewhere(row) || row.movedRef !== undefined || row.movedToCollection === LEFT_ITS_PLACE) continue;
    if (sharesItsPlace(row.collection ?? '')) {
      await timed(phases, 'ledgerWriteMs', () => ledger.recordMove(tenantId, mappingId, domain, row.naturalKeyHash, LEFT_ITS_PLACE, undefined, undefined, false));
      readThemAllNext = true;
      notKnownYet.add(ref);
      // What the second has in the new account is not known while it has nobody of its own. To read it says so.
    } else if (placesFor(row.movedToCollection!).length === 0) readThemAllNext = true;
  }
  if (!reachedEveryCollection) {
    if (stillDecides && reportedRemovals.length > 0) {
      log.info(
        `[sync] ${domain}: ${whatItDidNotReach}, so the ${new Set(reportedRemovals).size} ` +
          'removal(s) the source reported are not resolved yet: an item reported removed may ' +
          'have moved into one of them. The collections that reported them keep their cursors, ' +
          'and the next pass reads them again.',
      );
    }
  } else {
    // Read from its beginning by this pass, all of it: who left the first of two such collections is where this met
    // them by now. Or they are nowhere, and their owner is asked (0092 T37, above).
    if (sharesSomePlace) {
      const readsAll = [...collectionsThereAre].every((at) => readFromItsBeginning.has(at));
      for (const { naturalKeyHash, itemKeyHash, from, to } of (await timed(phases, 'ledgerReadMs', async () => ledger.openMoves?.(tenantId, mappingId, domain, true))) ?? []) {
        if (isAlive(itemKeyHash) || !sharesItsPlace(from)) continue;
        if (!readsAll) {
          if (to === LEFT_ITS_PLACE) readThemAllNext = true;
          continue;
        }
        const row = await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, naturalKeyHash));
        if (row?.sourceRef === undefined || !hasACopy(row)) continue;
        await timed(phases, 'ledgerWriteMs', () => ledger.clearMove(tenantId, mappingId, domain, naturalKeyHash));
        reportedRemovals.push(row.sourceRef);
      }
    }
    // AND WHAT LEFT WHILE THE NEW ACCOUNT DECIDED (0092 T25). It was put down then, and nobody was asked about
    // it. The old account decides again, and this pass read all of it from the beginning, so what it did not see is gone.
    if (readAllAgain) {
      const left = ((await timed(phases, 'ledgerReadMs', async () => ledger.openMoves?.(tenantId, mappingId, domain, true))) ?? []).filter(({ to }) => to === LEFT_ITS_PLACE);
      for (const { naturalKeyHash } of left) {
        const row = await timed(phases, 'ledgerReadMs', () => ledger.find(tenantId, mappingId, domain, naturalKeyHash));
        if (row?.sourceRef !== undefined) reportedRemovals.push(row.sourceRef);
      }
    }
    if (stillDecides && reportedRemovals.length > 0) {
      const reported = await resolveReportedRemovals({
        tenantId,
        mappingId,
        domain,
        ledger,
        removals: reportedRemovals.filter((ref) => !notKnownYet.has(ref)),
        isAliveFor,
      });
      deletions.push(...reported);
    }
    // Written down, so the cursors may move past the removals now. And past
    // them too when the cutover came while this pass ran: a pass after it
    // collects no removal, so holding a cursor for one waits for nothing.
    if (cursors) {
      for (const held of cursorsHeldForRemovals) {
        if (startsOverNext.has(held.collectionPath)) continue;
        await cursors.set(tenantId, mappingId, held.collectionPath, held.cursor);
        keptItsCursor.add(held.collectionPath);
      }
    }
  }

  if (readThemAllNext) for (const at of collectionsThereAre) await listInFullNext(at);

  // AFTER THE SWITCH, WHAT LEFT A COLLECTION IS WRITTEN DOWN FOR THE PASSES THAT FOLLOW (0092 T23). Nobody is
  // asked about it, and a source that names what left says so once. A mail that was thrown away there, and
  // put in another folder a day later, was then taken for one in two folders, and copied a second time.
  if (!stillDecides && keepsHandles) {
    for (const ref of saidToHaveLeft) {
      const row = await timed(phases, 'ledgerReadMs', () => ledger.findBySourceRef(tenantId, mappingId, domain, ref));
      // From where its copy was made, or from where it went since. Seen elsewhere by this pass, it says so already.
      if (!row || !hasACopy(row) || (row.movedToCollection !== undefined && row.movedRef !== ref)) continue;
      await timed(phases, 'ledgerWriteMs', () => ledger.recordMove(tenantId, mappingId, domain, row.naturalKeyHash, LEFT_ITS_PLACE, undefined, undefined, false));
    }
  }

  // What the owner threw away. Read from collections this pass deliberately did
  // NOT copy — which is what makes them readable as a signal at all.
  //
  // ONLY ON A PASS THAT REACHED EVERY COLLECTION, for the reason the removal
  // reports above wait. What rules out a message that is in the bin AND alive in
  // a folder is whether this pass saw it alive, and a pass that stopped early
  // did not look in every folder. Read anyway, such a message was recorded as
  // trashed, which a person may apply. The bin still holds it on the next pass,
  // so waiting loses nothing.
  //
  // `reachedEveryCollection`, not "no collection unfinished" (found in review,
  // 2026-09-29): a pass stopped before it listed anything has an empty seen-set
  // and no unfinished collection, and it read the bin and recorded every
  // on-target item in it as trashed by its owner, each one still alive at the
  // source. A deadline or a spent budget at pass start reached that before; a
  // pass told to stop at its first gate made it a third way in, and for a grant
  // taken back or an organisation closed, reading the account at all is what
  // the stop forbids. `a-pass-told-to-stop.unit.test.ts` (gate 1) and
  // `a-pass-that-did-not-look.unit.test.ts` hold it.
  //
  // AND ASKED ONCE MORE RIGHT BEFORE, PAST THE CLOCK (review, 2026-10-05). The
  // bin is the one read of the source after the pass's last gate, and that gate
  // is before the last item. A stop nothing heard since (an organisation closed
  // while the last large message was copying, or in the seconds after the last
  // asking) had this pass begin a new listing of the account after the stop,
  // however long after. Terms §11 says a pass carries on for about fifteen
  // seconds after a close and then finishes what it began. So the question is
  // asked here whatever the clock says, as `run-delta-sync.ts` asks it before
  // the one write that follows a file pass. A stop heard here is not a halt of
  // the pass: every collection was reached and its cursor moved, so the pass
  // reports what it did, the bin waits for the next pass that reaches every
  // collection, and the caller's next read hears the stop itself. Not caught,
  // for the reason `stopIfToldTo` gives. `a-pass-told-to-stop.unit.test.ts`
  // (gate 5) holds it.
  const inTheBin = new Set<string>();
  const toldToStopBeforeTheBin =
    bin && reachedEveryCollection && whyItStops !== undefined ? await whyItStops() : null;
  if (bin && !reachedEveryCollection) {
    log.info(
      `[sync] ${domain}: ${whatItDidNotReach}, so the owner's bin is not read for deletions ` +
        'this pass: a message in it may still be alive in a collection this pass did not look ' +
        'through. The next pass that reaches every collection reads it.',
    );
  } else if (bin && toldToStopBeforeTheBin !== null) {
    log.info(
      `[sync] ${domain}: this pass was told to stop after its last item, because ` +
        `${HALT_IN_WORDS[toldToStopBeforeTheBin]}, so the owner's bin is not read for deletions ` +
        'this pass: reading the account is work too. Nothing failed, and the next pass that ' +
        'reaches every collection reads it.',
    );
  } else if (bin) {
    let discarded: DiscardedListing | undefined;
    try {
      discarded = await bin();
    } catch (err) {
      if (err instanceof OurBooksRefused) throw err.cause;
      // Degrade the DETECTOR, not the pass. This listing moves no data; failing
      // a whole migration because a scan of Deleted Items hiccuped would trade a
      // real copy for a report. Said out loud rather than swallowed (hard rule 9).
      // And on the operator's log page (0129 T1), under this line's reference.
      const unread = newAppEvent({
        level: 'warn',
        event: `sync.${domain}.bin-unreadable`,
        tenantId,
        mappingId,
      });
      log.warn(
        `[sync] ${domain}: could not read the owner's discarded items, so deletions will not ` +
          `be reported from them this pass [ref ${unread.reference}]: ${loggableWords(err)}`,
      );
      await recordAppEvent(unread);
    }
    // Entries the bin held and the source could not NAME. Their deletions are
    // still detected by absence-counting, but the evidence drops from
    // `trashed` to `inferred`, and gate 3 then withholds the apply action —
    // so an owner sees a deletion they cannot action. Said out loud here and
    // carried on the result, because an unexplained missing capability is the
    // failure this count exists to prevent (hard rule 9).
    if (discarded && discarded.unnameable > 0) {
      unplaceableDiscards = {
        count: discarded.unnameable,
        ...(discarded.reason ? { reason: discarded.reason } : {}),
      };
      log.warn(
        `[sync] ${domain}: ${discarded.unnameable} item(s) in the owner's bin could not be ` +
          'placed, so those deletions stay on absence-counting and cannot be applied' +
          (discarded.reason ? `: ${discarded.reason}` : '.'),
      );
    }
    const ofTheLast = discarded && (await withoutEarlierFiles(discarded, { tenantId, mappingId, cursors, isAlive }));
    for (const key of ofTheLast ?? []) inTheBin.add(key);
    if (discarded && ofTheLast && ofTheLast.length > 0) {
      deletions.push(
        ...(await resolveDiscardedItems({
          tenantId,
          mappingId,
          domain,
          ledger,
          discarded: ofTheLast,
          // A pass that sees marked files alone counts none as missed.
          ofNames: discarded.ofNames === true && !markedOnly,
          isAlive,
          onlyRenamed,
          ...(leftOutCollection ? { leftOutCollection } : {}),
          furtherCopiesOf,
          isAtHome,
          isWhereItWent,
        })),
      );
    }
    await discarded?.keepPlace?.();
  }

  // WHAT WAS CONCLUDED OF A FOLDER THAT IS NOT ON THE LIST (0092 T34, 2027-01-01). Mostly it was thrown away, with all
  // that was in it. But a list can leave one out for once, and what is in it has not changed when it is back. Read on
  // from its cursor it would not say so: an item that turned up elsewhere stayed one that had left it, and a copy that
  // was offered stayed so. Files are listed in full on every pass, or as one whole drive.
  if (domain !== 'file') {
    const away = [...awayWhenItMoved, ...deletions.map(({ collection }) => collection)].filter((at) => at !== '' && !collectionsThereAre.has(at));
    for (const at of new Set(away)) await listInFullNext(at);
  }

  // AND NOTHING BELOW A FOLDER THAT WOULD NOT SAY WHAT IS IN IT (2026-12-30). A
  // source that walks its tree a folder at a time never comes to the folders in
  // that one, so it cannot name them, and one it does not name reads as gone.
  // Three passes with the same folder closed, and all that is below it would
  // have stood on Deletions, with everything still there.
  const listedNow = new Set(folders.map(collectionPathOf));
  const closed = unreadCollections.filter((u) => u.side !== 'target').map((u) => `${u.collection}/`);
  const notLookedFor = (collection: string): boolean =>
    unfinishedCollections.has(collection) || (!listedNow.has(collection) && closed.some((folder) => collection.startsWith(folder)));

  // WHAT FAILED, AND IS THERE NO MORE (0058 T21, 2026-12-31), with what a whole
  // listing of the files says, and under the conditions of the detector below.
  // Before it: a copy that is no failure any more is told by it as any other is.
  if (domain === 'file' && fullyEnumerated && stillDecides && !markedOnly && stoodFailed.size > 0) {
    const notRead = new Set([...unreadFileRefs].map((ref) => keylessItemHash(domain, ref)));
    const over = await timed(phases, 'ledgerWriteMs', () =>
      endFailuresOfWhatIsGone({
        tenantId,
        mappingId,
        domain,
        ledger,
        failed: stoodFailed,
        isNamed: (key) => isAlive(key) || notRead.has(key),
        namedAs: (sourceRef) => listedFileRefs.get(sourceRef),
        // A row from before a failure kept its folder names none, and any folder may be its own.
        nobodyKnows: (row) =>
          (row.collection ? notLookedFor(row.collection) : unfinishedCollections.size > 0) || (row.sourceRef !== undefined && unreadFileRefs.has(row.sourceRef)),
        noLongerFailed: (row) => noLongerFailed(ledger, row),
        readInFull: listInFullNext,
      }),
    );
    superseded += over;
    if (over > 0) log.info(`[sync] ${domain}: ${over} failure(s) are over: the old account has nothing under those names any more.`);
  }

  // Where what waits for an answer is now (0092 T32). Met in two places, it is in the one that is on record.
  for (const [key, { row, at }] of metWaiting) {
    const same = at.find(({ collection }) => collection === row.collection);
    if (same && (same.sourceRef === undefined || same.sourceRef === row.sourceRef)) continue;
    await timed(phases, 'ledgerWriteMs', async () => ledger.recordFailurePlace?.(tenantId, mappingId, domain, key, same ?? at[0]!));
  }

  /** Where the item of what could not be written is now: a change can be refused, and the item can move while that waits for an answer. */
  const itsPlace = (row: LedgerRecord): { readonly at: string; readonly handle?: string | undefined } =>
    row.movedToCollection !== undefined && row.movedToCollection !== LEFT_ITS_PLACE
      ? { at: row.movedToCollection, handle: row.movedRef }
      : // One that could not be read is on record under its reference, and has no other (`recordUnreadable`).
        { at: row.collection ?? '', handle: row.sourceRef ?? row.naturalKey };

  // AND OF THE OTHER DATA TYPES (0092 T28, 2026-12-31), by what the old account says of its own: this is in the
  // bin, that left this calendar. Heard until then for what has a copy, and what has none stayed on the list.
  // Nothing of the kind in a pass over the last ninety days: no reading of it is a look at all there is (T32).
  if (domain !== 'file' && window === undefined && reachedEveryCollection && stillDecides && !markedOnly && stoodFailed.size > 0) {
    const metAgain = new Set(failures.map((failure) => failure.naturalKeyHash));
    const everyOne = [...collectionsThereAre];
    const over = await timed(phases, 'ledgerWriteMs', () =>
      endFailuresOfWhatLeft({
        tenantId,
        mappingId,
        domain,
        ledger,
        // A calendar that is left to its owner is not looked into, so nothing is said of it.
        failed: [...stoodFailed].filter((key) => !metAgain.has(key)),
        isAlive: async (row) => furtherPlaces?.leftAlone?.(row.collection ?? '') === true || (await isAliveFor(row)),
        // A folder says what it holds by Message-ID. Of a mail that has none, or that nobody could read, only a
        // listing from the beginning says that it is gone.
        lookedEverywhere: (row) => {
          const hasAName = row.sourceRef !== undefined && !(domain === 'email' && isGeneratedMessageId(row.naturalKey ?? ''));
          return everyOne.every((at) => (hasAName ? seenWhole.has(at) : readFromItsBeginning.has(at)));
        },
        isSaidToBeGone: (row) => {
          const { handle } = itsPlace(row);
          return (handle !== undefined && saidToHaveLeft.has(handle)) || (isAtHome(row) !== true && inTheBin.has(row.placeOf ?? row.naturalKeyHash));
        },
        isMissed: (row) => {
          const { at } = itsPlace(row);
          if (at === '') return false;
          if (!collectionsThereAre.has(at)) return true;
          // One that is still tried keeps the cursor from before it, so the listing began there.
          return (row.attemptCount ?? 0) < MAX_ITEM_ATTEMPTS;
        },
        noLongerFailed: (row) => noLongerFailed(ledger, row),
        // A place that is gone as well: were it to come back, nothing in it would be new.
        lookEverywhere: async (row) => {
          for (const at of new Set([...everyOne, itsPlace(row).at, row.collection ?? ''])) if (at !== '') await listInFullNext(at);
        },
      }),
    );
    superseded += over;
    if (over > 0) log.info(`[sync] ${domain}: ${over} failure(s) are over: what could not be copied is not in the old account any more.`);
  }

  // THE NAMES A DOCUMENT OUTGREW (0042 T8 (b)). Only after a pass that listed
  // everything, because a former name is superseded only when this pass did not
  // list it, and on a pass that could not list a folder that means nothing. Nor
  // on one that stopped before finishing a folder: a name it never reached is
  // not a name the source stopped giving.
  //
  // Not gated on the source's authority, unlike the detector below. This claims
  // nothing about what exists: the document is right here under its current
  // name, and the only rows it touches are failures that never reached the
  // target. A name still listed is left alone, because a real file can carry
  // it: an uploaded `Deck.pptx` beside a Slides deck called `Deck`.
  if (formerNames.length > 0 && fullyEnumerated && reachedEveryCollection) {
    const seenAnywhere = new Set<string>();
    for (const keys of seenByCollection.values()) for (const k of keys) seenAnywhere.add(k);
    const unlisted = formerNames.filter((f) => !seenAnywhere.has(f.formerNaturalKeyHash));
    if (unlisted.length > 0) {
      const closed = await timed(phases, 'ledgerWriteMs', () =>
        ledger.supersedeFormerNames(tenantId, mappingId, domain, unlisted),
      );
      superseded += closed.length;
      if (closed.length > 0) {
        log.info(
          `[sync] ${domain}: closed ${closed.length} failure(s) left under a name the export policy ` +
            'no longer gives. The same documents are listed under their current names.',
        );
      }
      // THE COPIES THOSE NAMES LEFT ON THE TARGET (0042 T8 (b), second half; the
      // owner's decision of 2026-09-23: *"An old copy in Nextcloud is never
      // deleted for you. Deletions lists it as 'an earlier export', not as
      // 'deleted in Google'."*). Marked here, before the detector below runs,
      // so a copy the policy renamed is never counted as missing.
      const marked = await timed(phases, 'ledgerWriteMs', () =>
        ledger.markEarlierExports(tenantId, mappingId, domain, unlisted),
      );
      earlierExports = marked.length;
      if (earlierExports > 0) {
        log.info(
          `[sync] ${domain}: ${earlierExports} copy(ies) on the target are earlier exports of ` +
            'documents now listed under another name. Nothing was removed; they are in the ' +
            'Deletions queue for the owner to keep or remove.',
        );
      }
    }
  }

  // The path-keyed half, which can only run once every folder has been listed.
  //
  // The third deletion producer, and the one that also yields the path-keyed
  // `moves` and `drift`. All three go together after cutover, because they are
  // one correlation: a move is a disappearance matched to an arrival, and the
  // disappearance is the deletion signal. A folder move the loop recorded
  // above is not one of them: it keeps being listed after cutover, and cannot
  // be applied. See `sourceIsAuthorityOnExistence` for both, and for the
  // consequence this leaves behind. `stillDecides`, not the answer from the
  // start: see above.
  if (domain === 'file' && fullyEnumerated && stillDecides) {
    if (unfinishedCollections.size > 0) {
      log.info(
        `[sync] ${domain}: this pass stopped before finishing ${unfinishedCollections.size} ` +
          'folder(s), so nothing in them is counted as missing or reported as moved until a ' +
          'pass finishes them. Nothing was concluded from what was not looked at.',
      );
    }
    const found = await detectPathKeyedMoves({
      tenantId,
      mappingId,
      domain,
      ledger,
      seenByCollection,
      movedByTheLoop,
      createdThisPass,
      listedByIdentity,
      refStaysWithItem: refStaysWithItem === true,
      onlyRenamed,
      anotherIsThere,
      notComeTo,
      listedAs: (number) => listedFileRefs.get(number),
      sawEveryFolder: closed.length === 0 && [...listedNow].every((at) => seenByCollection.has(at)),
      stoppedBeforeAFolder: [...listedNow].some((at) => !seenByCollection.has(at) && !unreadCollections.some(({ collection }) => collection === at)),
      notLookedFor,
      unreadFileRefs,
      markedOnly,
    });
    moved += found.moves.length;
    moves.push(...found.moves);
    deletions.push(...found.deletions);
    drift += found.drift;
  }

  // WHAT EARLIER VERSIONS LEFT IN A SECOND OR THIRD PLACE, LOOKED AT ONCE (0092 T13, T30). Until 2026-12-31 a
  // mail in two folders was told as moved to the second, and nothing here says any more whether the first one
  // holds it. Of one in three folders only the last is on record, and after T13 not even that one: the two that
  // were known have their copies, and the one in between was seen once, by a version that made nothing of it.
  // So where anything was read before this pass, the next one reads all of it from the beginning, sees what
  // lies where, and makes the copies that are not there. All of it, and not one folder now and another later:
  // which one an item left is told by reading both. A migration that begins with this pass has just done so.
  // Nor does one that is past its switch: its owner may have thrown that one copy away in the new account (T35).
  if (placesOf && cursors?.forget && reachedEveryCollection && stillDecides) {
    const asked = oldMovesAskedKey(domain);
    if ((await cursors.get(tenantId, mappingId, asked)) === undefined) {
      const all = folders.map(collectionPathOf);
      if (all.some((at) => !readFromItsBeginning.has(at))) for (const at of all) await listInFullNext(at);
      await cursors.set(tenantId, mappingId, asked, { value: 'asked' });
    }
  }

  // AND EACH FOLDER OF MAIL THAT AN EARLIER RELEASE READ, for the emails that share a Message-ID, which it passed by (0092 T17). Each by
  // itself, at every mail server: one that refuses, or that is not on the list for a while, keeps no other one waiting.
  if (letters && cursors?.forget && stillDecides) {
    for (const at of folders.map(collectionPathOf)) if (!letters.wasRead(at)) await listInFullNext(at);
  }

  // A WAY BACK READS EVERYTHING AGAIN, ONCE (ADR-0047, 2026-12-31). After the switch a change in the old
  // account is seen and not written (ADR-0048), and every cursor moves past it. Where a rollback sets the old
  // account in its place again, nobody names what changed meanwhile, and its copy stayed old for good. The next
  // pass reads it all, and not this one: here each collection has just said what left it, and read from its
  // beginning it no longer does. One that could not be read is no reason to wait, or it might be for ever.
  if (sinceTheSwitch === 'switched' && stillDecides && cursors?.forget && !listedNothing && collectionsNotReached === 0 && !paused()) {
    for (const at of folders.map(collectionPathOf)) {
      if (readFromItsBeginning.has(at)) continue;
      await listInFullNext(at);
      const cursorKey = cursorKeyFor(domain, at, window);
      if (cursorKey !== undefined) await cursors.forget(tenantId, mappingId, keywordCursorKey(cursorKey));
    }
    await cursors.set(tenantId, mappingId, switchedKey, { value: 'back' });
    if (wasSwitchedBack) await cursors.set(tenantId, mappingId, FILES_WERE_SWITCHED_BACK_KEY, { value: 'yes' });
    log.info(`[sync] ${domain}: the old account decides again. The next pass reads everything in it from the beginning, for what changed meanwhile.`);
  } else if (readAllAgain) await cursors?.forget?.(tenantId, mappingId, switchedKey);

  // WHAT THE OLD ACCOUNT HAS NO MORE UNDER A NAME THAT ANOTHER FILE HAS (0058 T23). Before the switch its deletion is on record
  // as well. After it nobody writes down what is gone, and it was called missing for good, in the report and on the list.
  for (const row of askedAbout) {
    const at = row.collection ?? '';
    if (holdsNow(at, row.naturalKeyHash) === false && !notLookedFor(at)) await notMissedAnyMore(row);
  }

  // And for what is read from its beginning by the next pass, from where to ask what left it (0092 T30).
  await meanwhile?.settle((cursorKey) => keptItsCursor.has(cursorKey));

  // CLAIMS OF DELETION THAT TURNED OUT WRONG GO (`takeBackClaims`), whatever
  // made them and whichever version did. Not a conclusion about what exists, so
  // asked past the cutover too, as the loop has always cleared one it saw.
  if (!listedNothing) {
    const takenBack = await timed(phases, 'ledgerWriteMs', () =>
      takeBackClaims({
        tenantId,
        mappingId,
        domain,
        ledger,
        isAlive,
        onlyRenamed,
        isAliveFor,
        waits: (key) => stoodFailed.has(key),
        isWhereItIsLookedFor: (row) => setAsideKeys.has(row.placeOf ?? row.naturalKeyHash) || holdsNow(itsPlace(row).at, row.placeOf ?? row.naturalKeyHash) === true,
        furtherCopiesOf,
        namesWhatLeft: keepsHandles,
      }),
    );
    if (takenBack > 0) {
      log.info(
        `[sync] ${domain}: took back ${takenBack} claim(s) that an item was deleted at the source: it is ` +
          'still there, or was seen in a second place as well, so nothing says it is gone. No copy changed.',
      );
    }
  }

  reportPhases(phases, domain, scanned);

  // ONE ENTRY PER ITEM, keeping the strongest evidence.
  //
  // A deleted file is found twice on the same pass by design: it is in the owner's
  // bin (positive evidence, reported at once) AND missing from the collection
  // listing (absence-counting, reported once it repeats). Both are true and both
  // are worth recording on the row, but a queue that shows the same file twice —
  // once as `trashed` and once as `inferred` — reads as two problems.
  const strongest = new Map<string, ItemDeletion>();
  const rank = { reported: 3, trashed: 2, inferred: 1 } as const;
  for (const d of deletions) {
    const held = strongest.get(d.naturalKeyHash);
    if (!held) {
      strongest.set(d.naturalKeyHash, d);
      continue;
    }
    // Strongest evidence wins, but the COUNT is the highest anyone saw. The two
    // detectors read the row at different moments — the bin scan takes its snapshot
    // before absence-counting has incremented on this pass — so keeping the winner's
    // number verbatim would report a count one behind the row it came from.
    const winner = rank[d.evidence] > rank[held.evidence] ? d : held;
    const absentPasses = Math.max(d.absentPasses, held.absentPasses);
    strongest.set(d.naturalKeyHash, absentPasses === winner.absentPasses ? winner : { ...winner, absentPasses });
  }
  const reportedDeletions = [...strongest.values()];

  // The two POSITIVE kinds of evidence, logged together: both mean "the owner
  // deleted this", and neither had to be inferred from absence.
  const certain = reportedDeletions.filter((d) => d.evidence !== 'inferred');
  if (certain.length > 0) {
    const reported = certain.filter((d) => d.evidence === 'reported').length;
    const trashed = certain.length - reported;
    // Said out loud because this is the strongest claim the pass can make, and
    // nothing acts on it: the target keeps its copy until a person decides
    // (§11.1 — deletions are never auto-propagated). Hash prefixes and counts
    // only; the collections travel in `deletions`, which goes to the operator's
    // own status surface rather than a container log (§17).
    log.warn(
      `[sync] ${domain}: ${certain.length} item(s) were deleted on the source ` +
        `(${reported} reported by the server, ${trashed} found in the owner's bin). Nothing was ` +
        'removed from the target — the owner decides whether their copy goes too. First: ' +
        certain
          .slice(0, 5)
          .map((d) => d.naturalKeyHash.slice(0, 12))
          .join(', '),
    );
  }
  if (moved > 0) {
    // Hash prefixes and counts only. The paths themselves travel in `moves`,
    // which goes to the operator's own status surface; a container log is
    // read, shipped and retained by a different set of people (§17).
    log.warn(
      `[sync] ${domain}: ${moved} item(s) are in a different source collection than the one ` +
        'they were copied into. Nothing was written and nothing was deleted — the owner ' +
        'decides where items live (§11.1). First: ' +
        moves
          .slice(0, 5)
          .map((m) => m.naturalKeyHash.slice(0, 12))
          .join(', '),
    );
  }

  // THE ADDRESS TABLE'S COUNTS, FROM THE LEDGER (workplan 0168 S5). A source
  // that lists only what changed shows a pass none of the copies that wait:
  // they were read, and marked, by the pass after the table moved. So what
  // waits, and what has no version to guard its write, is counted over every
  // copy of this data type when the pass ends, and the migration page and the
  // report say the same numbers whichever pass ran last. A ledger that cannot
  // count leaves the pass's own counts of what it saw.
  let address: AddressCounts | undefined;
  if (addressDigestNow) {
    const counted: AddressChangesCounted | undefined = ledger.countAddressChanges
      ? await ledger.countAddressChanges(tenantId, mappingId, domain)
      : undefined;
    // Waiting means waiting for a press: past the cutover, with none for the
    // table as it is. Before the cutover, or once pressed, a pass writes them.
    const waitsForAPress = !sourceIsAuthorityOnExistence && !addressRewritePastCutover;
    address = counted
      ? {
          addressChanged,
          addressChangesWaiting: waitsForAPress ? counted.waiting : 0,
          addressChangesUnguarded: counted.unguarded,
          ...(counted.left !== undefined ? { addressChangesLeft: counted.left } : {}),
          addressChangesCarried: counted.changed,
        }
      : { addressChanged, addressChangesWaiting, addressChangesUnguarded, addressChangesLeft };
  }

  if (keywordRefusals > 0 && firstKeywordRefusal !== undefined) {
    // Once per pass, not once per message: the copies stay as they were, and
    // their collections' keyword cursors were held for the next pass.
    log.warn(
      `[sync] ${domain}: ${keywordRefusals} cop${keywordRefusals === 1 ? 'y keeps' : 'ies keep'} the keywords last ` +
        `written, because the destination would not take the source's change; it is tried again ` +
        `on the next pass (from a source that lists only what changed, when the message next changes). ` +
        `First refusal: ${firstKeywordRefusal}`,
    );
  }
  if (keywordsOutOfReach > 0) {
    // Nothing is wrong: somebody is at home in the new account already.
    log.info(
      `[sync] ${domain}: ${keywordsOutOfReach} cop${keywordsOutOfReach === 1 ? 'y is' : 'ies are'} not where ` +
        `this product put ${keywordsOutOfReach === 1 ? 'it' : 'them'} any more (filed elsewhere or thrown away in the new account), ` +
        `so the source's change of read, flagged or other keywords was not carried there. It is not tried again.`,
    );
  }
  if (keywordUpkeepFailures > 0) {
    // Once per pass as well: the ledger failed, not the destination, and the
    // copying went on. Their collections' keyword cursors were held.
    log.warn(
      `[sync] ${domain}: ${keywordUpkeepFailures} cop${keywordUpkeepFailures === 1 ? 'y keeps' : 'ies keep'} the ` +
        `keywords last written, because reading or recording them failed; they are compared again on the ` +
        `next pass. First failure: ${firstKeywordUpkeepFailure}`,
    );
  }

  // A NEW ACCOUNT THAT IS FULL IS THE PASS'S FAILURE, NOT EACH ITEM'S ALONE
  // (2026-12-30; workplan 0110).
  //
  // A run of 25 ends the pass where it stands, above. The day after a first
  // copy a pass has a handful of new items, and when the account filled up
  // then, each of them failed and the pass read as finished. Neither Accounts
  // nor a mail said that the account was full; the weekly summary counted items
  // that could not be copied. The old account went on getting what the new one
  // did not have.
  //
  // Only when nothing was written. Where a letter still fits and a film does
  // not, the account is not full for the pass, and the film is its own item's
  // failure, as it was. One that was there already is no writing. And the
  // items keep their tries: after five of them each still waits for somebody
  // to decide, which is how a person says to leave it behind.
  //
  // Last, so that everything else this pass learned is kept. Not for a pass
  // that was told to stop: whoever told it to waits for that answer.
  if (noRoomFor.items + noRoomFor.folders > 0 && created === 0 && updated === 0 && haltPause === undefined) {
    const what = [
      ...(noRoomFor.items > 0 ? [`${noRoomFor.items} item${noRoomFor.items === 1 ? '' : 's'}`] : []),
      ...(noRoomFor.folders > 0 ? [`${noRoomFor.folders} folder${noRoomFor.folders === 1 ? '' : 's'}`] : []),
    ].join(' and ');
    const reason = (lastWantOfRoom as Error | undefined)?.message ?? String(lastWantOfRoom);
    throw withFailureCategory(
      'target_full',
      new PassAbortError(
        `${domain}: the new account has no room left. Nothing this pass had to write fits there ` +
          `(${what} to go in). Last error: ${reason}`,
        { cause: lastWantOfRoom },
      ),
    );
  }

  // AND ONE WHOSE SERVER WAS AWAY IS THE NETWORK'S (2026-12-30; workplan 0030
  // T2). A pass in step has something for one folder or two, too few to end it
  // where it stands, and with nothing counted against the items it would read as
  // finished. It fails with the server's own words, so the page and Accounts say
  // that the server could not be reached, and the runner asks again at once.
  if (firstTimeAway !== undefined && !targetAnswered && haltPause === undefined) throw firstTimeAway.by;

  // What a pass that scanned no item found, for its line in the run log.
  const foundNothing = scannedNothing({
    scanned,
    collectionsRead,
    sawNothingAtFirstRead,
    sawNothingSinceACursor,
    keywordsChanged: keywordsUpdated + keywordsLeft,
    stopped: paused(),
  });

  return {
    // Whether the window is in: the pass was not paused, past its deadline or
    // told to stop (workplan 0170 §3.3). Not whether it reached every
    // collection: one that nobody can read, which it left out, would keep the
    // older items of all the others from ever being copied.
    ...(window ? { windowComplete: !paused() } : {}),
    collectionsListed: folders.length,
    ...(foundNothing ? { scannedNothing: foundNothing } : {}),
    scanned,
    created,
    skipped,
    adopted,
    failed,
    updated,
    firstCopyBytes,
    heldAtCeiling,
    leftToTheirWriter,
    changedButAdopted,
    ...(namesTaken > 0 ? { namesTaken } : {}),
    changedAfterCutover,
    ...(keywordsUpdated > 0 ? { keywordsUpdated } : {}),
    ...(keywordsLeft > 0 ? { keywordsLeft } : {}),
    ...(address
      ? { ...address, goneFromTarget }
      : { addressChanged, addressChangesWaiting }),
    // A rewrite of a source change finds a deleted copy too (workplan 0168,
    // found on the way): said with no address table as well, when it happened.
    ...(!address && goneFromTarget > 0 ? { goneFromTarget } : {}),
    conflicted,
    keptForGuests,
    needsDecision,
    leftBehind,
    reappearedAfterRemoval,
    superseded,
    earlierExports,
    failures,
    moved,
    moves,
    deletions: reportedDeletions,
    drift,
    ...(unplaceableDiscards ? { unplaceableDiscards } : {}),
    ...(unreadCollections.length > 0 ? { unreadCollections } : {}),
    ...(budgetPause ? { budgetPause } : {}),
    // `collectionsNotReached` only when the pass stopped BEFORE the last
    // collection. Absent is not zero: zero would report a domain that got
    // through everything, which a pass that stopped mid-collection did not.
    ...(deadlinePause
      ? {
          deadlinePause: {
            ...deadlinePause,
            ...(collectionsNotReached > 0 ? { collectionsNotReached } : {}),
          },
        }
      : {}),
    // The same rule for the stop it was told to make.
    ...(haltPause
      ? {
          haltPause: {
            ...haltPause,
            ...(collectionsNotReached > 0 ? { collectionsNotReached } : {}),
          },
        }
      : {}),
    metrics: summarise(phases, scanned, address),
  };
}

/**
 * WHETHER A REMOVAL THE SOURCE REPORTED CAN BECOME A DELETION ON THE QUEUE
 * (workplan 0164 T2, review of #2019): its href names a copy this tool made
 * that is still on the target (refusals 1 and 2 of `resolveReportedRemovals`),
 * and not an item whose move under the same key is on record (refusal 5,
 * `isAlsoElsewhere`), unless it is `removed` where it went.
 *
 * One rule read in three places, so they cannot drift: `resolveReportedRemovals`
 * refuses every other row, a collection's cursor is held for its removals only
 * while one of them passes it (`someRemovalCanBeReported`), and an item in the
 * owner's bin is refused by it as well since 2026-12-23
 * (`resolveDiscardedItems`).
 */
export function aRemovalCanBeReported(
  row: LedgerRecord | undefined,
  removed?: string,
  /** Whether one that moved is still where it went, for a source that says what each folder holds (0092 T27). */
  isWhereItWent?: (row: LedgerRecord) => boolean | undefined,
): row is LedgerRecord {
  // A copy that a change could not be written to the last time is a copy all the same.
  if (row === undefined || !hasACopy(row)) return false;
  // One that left its place after the switch, and was seen nowhere since, is not elsewhere (0092 T25). And one
  // that moved is gone when it is gone from where it went, by its handle there (0092 T15), or by that folder's own word.
  return (
    row.movedToCollection === LEFT_ITS_PLACE ||
    !isAlsoElsewhere(row) ||
    (removed !== undefined && row.movedRef === removed) ||
    isWhereItWent?.(row) === false
  );
}

/**
 * WHAT FAILED ON THIS ROW WAS A CHANGE TO ITS COPY, AND THERE IS NOTHING LEFT TO WRITE IT TO, OR FOR
 * (0168 B2, 2026-12-31): the copy was deleted in the new account, or the item in the old one. So its
 * owner is not asked any more what to do about a failure that nobody can mend.
 */
async function noLongerFailed(ledger: Ledger, row: LedgerRecord): Promise<void> {
  if (row.status === 'failed') await ledger.recordUpdate({ ...row, status: 'updated' });
}

/**
 * The same for one whose copy is gone, and with the version its rewrite was for, so that it is not
 * asked for again (0092 T29). The version alone: nothing was copied, and the usage meter reads a
 * whole row written again as a copy.
 */
async function settledAsGone(ledger: Ledger, row: LedgerRecord, version: string | undefined): Promise<void> {
  await noLongerFailed(ledger, row);
  if (version === undefined || version === row.sourceVersion) return;
  if (ledger.recordSourceVersion) {
    await ledger.recordSourceVersion(row.tenantId, row.mappingId, row.itemType, row.naturalKeyHash, version);
  } else {
    await ledger.recordUpdate({ ...row, status: row.status === 'failed' ? 'updated' : row.status, sourceVersion: version });
  }
}

/** Whether any of a collection's reported removals passes `aRemovalCanBeReported`, asked until one does. */
async function someRemovalCanBeReported(
  ledger: Ledger,
  tenantId: TenantId,
  mappingId: MappingId,
  domain: DiscoveryDomain,
  removed: ReadonlyArray<string>,
): Promise<boolean> {
  for (const href of new Set(removed)) {
    if (aRemovalCanBeReported(await ledger.findBySourceRef(tenantId, mappingId, domain, href), href)) return true;
  }
  return false;
}

/**
 * Turn the server's own removal reports into deletions on the ledger.
 *
 * The only place in this product where a deletion is KNOWN rather than suspected.
 * Everywhere else an item is presumed gone because it stopped appearing, which
 * has innocent causes that all look identical; here the source answered an
 * incremental poll with "that object is 404" (RFC 6578). No corroboration is
 * required and none would help — a second pass cannot make the server's own
 * answer truer.
 *
 * The href is all that arrives. A removed object has no body, so no UID, so no
 * natural key — which is the entire reason the href is recorded on the ledger row
 * at copy time (migration 0025). `findBySourceRef` is the way back.
 *
 * FOUR THINGS ARE REFUSED, and each of them is a way this could report a live
 * item as deleted:
 *
 * 1. **An href we never copied.** No ledger row means the object was created and
 *    deleted between two of our passes, or was never in scope. There is nothing
 *    on the target to reconcile and nothing to tell anyone.
 * 2. **An item that is not on the target.** A `failed` or `left_behind` row is
 *    not a copy (see `isOnTarget`), so the source deleting the original changes
 *    nothing about our side.
 * 3. **An item this pass SAW under its natural key.** The decisive one. A UID
 *    moved between two collections is reported as a removal from the old href and
 *    an arrival at a new one; a UID deleted and re-created likewise. In both
 *    cases the item is plainly alive, and reporting it deleted because one of its
 *    hrefs died would be exactly wrong. This is why the whole thing waits until
 *    every folder has been listed. Seen includes SET ASIDE: an item a test
 *    migration's marker kept out of the listing is just as alive (`setAside`,
 *    workplan 0162 §2 (f)).
 * 4. **An item the owner has already decided about.** Recorded, not re-reported:
 *    a queue that cannot be emptied stops being read.
 * 5. **An item whose move to another collection is on record** (workplan 0164
 *    T2, review of #2019). A UID that moved is a 404 at its old href, and refusal
 *    3 catches that only on a pass that sees the UID somewhere. A pass that reads
 *    the old collection with no token, whose answer at Google names every removal
 *    it remembers, while the new collection's reading has a token and names only
 *    what changed after it, sees the UID nowhere: the move an earlier pass
 *    recorded was reported as the source removing the item, which a person may
 *    apply, and applying it removed the only copy of a live event. The recorded
 *    move is the source's own earlier word that the item lives elsewhere, and
 *    the old href's 404 is its echo. Only a move under the same key, where the
 *    row IS the item that moved (calendar, contacts, mail): a file moved by path
 *    leaves its old row beside a new one (`movedToNaturalKeyHash`), both holding
 *    the source's own id, and a removal reported by that id is a removal.
 *
 *    Under the handle it has where it went, on the row since 0092 T15 (`movedRef`),
 *    it is no echo: the item moved, and is gone from there. Then the move is over
 *    and the copy is offered like any other. Of a move nobody could be sure of that
 *    handle is on no row, and its copy stays, the safe direction.
 */
async function resolveReportedRemovals(args: {
  tenantId: TenantId;
  mappingId: MappingId;
  domain: DiscoveryDomain;
  ledger: Ledger;
  removals: ReadonlyArray<string>;
  /**
   * Whether the pass saw the item ANYWHERE, which is what makes a move
   * distinguishable from a deletion. Per-collection is the wrong grain here: the
   * point is that the item still exists, not where. An item a test migration's
   * marker set aside counts, for the same reason: it still exists (0162). For one
   * with a copy in each of its collections the grain is the row's own (0092 T13).
   */
  isAliveFor: (row: LedgerRecord) => Promise<boolean>;
}): Promise<ItemDeletion[]> {
  const { tenantId, mappingId, domain, ledger, removals, isAliveFor } = args;

  const out: ItemDeletion[] = [];
  // Two hrefs can lead to one row (a server repeating itself, a collection listed
  // twice), and one item must not become two queue entries.
  const done = new Set<string>();

  for (const href of new Set(removals)) {
    const row = await ledger.findBySourceRef(tenantId, mappingId, domain, href);
    // Refusals 1, 2 and 5, in the one rule the cursor hold reads too.
    if (!aRemovalCanBeReported(row, href)) continue;
    if (done.has(row.naturalKeyHash)) continue;
    if ((await isAliveFor(row)) || (await copyIsAnothersToo(ledger, row))) continue;
    done.add(row.naturalKeyHash);
    // It moved, and is gone from there: what is asked about it is no longer where it went.
    if (isAlsoElsewhere(row)) await ledger.clearMove(tenantId, mappingId, domain, row.naturalKeyHash);
    await noLongerFailed(ledger, row);

    // Written down before anything is returned. The pass result is read by
    // whoever happens to be watching; the ledger is what an owner can still act
    // on next week.
    const recorded = await ledger.recordReportedDeletion(
      tenantId,
      mappingId,
      domain,
      row.naturalKeyHash,
    );
    // The row went away underneath us (a concurrent reset, a wiped mapping).
    // Reporting a deletion whose row no longer exists would give an operator a
    // decision they cannot make — `resolveDeletion` would find nothing.
    if (!recorded) continue;
    if (row.deletionAcknowledgedAt !== undefined) continue;

    out.push({
      domain,
      naturalKeyHash: row.naturalKeyHash,
      collection: row.collection ?? '',
      // Whatever absence-counting had reached, which for a reported deletion is
      // normally 0 and says nothing. `evidence` is the field that matters.
      absentPasses: row.absentPasses ?? 0,
      confirmed: true,
      evidence: 'reported',
    });
  }

  return out;
}

/**
 * THE BIN WITHOUT THE EARLIER FILES OF A NAME (0058 T27, 2027-01-02).
 *
 * A Nextcloud keeps what was thrown away under the name that it had. Many programs save a file by throwing the old one away and
 * making a new one, and people do so too. The old one stays in the bin under the name that the new one has. When that one only moved to
 * another folder, its old name was gone and the bin had it, so it was told as thrown away, with a press that removes its copy.
 *
 * An entry that was there when the bin was read last is of an earlier file, if the old account has one of that name since. One that came into
 * the bin after that can be the very file, thrown away while this pass was under way and after its folder was listed. The next pass can tell.
 * So of each such name two moments are kept: of the last entry there is, and of the last one that is surely of an earlier file.
 */
async function withoutEarlierFiles(
  { keys, thrownAwayAt }: DiscardedListing,
  { tenantId, mappingId, cursors, isAlive }: { tenantId: TenantId; mappingId: MappingId; cursors: CursorStore | undefined; isAlive: (key: string) => boolean },
): Promise<ReadonlyArray<string>> {
  if (thrownAwayAt === undefined || cursors === undefined) return keys;
  type Moments = readonly [last: number, ofAnEarlierFile: number | null];
  const kept = (await cursors.get(tenantId, mappingId, EARLIER_IN_THE_BIN_KEY))?.value;
  const before = new Map(Object.entries(kept === undefined ? {} : (JSON.parse(kept) as Record<string, Moments>)));
  const now = new Map<string, Moments>();
  for (const [key, moment] of thrownAwayAt) {
    const was = before.get(key);
    const isThere = isAlive(key);
    if (isThere || was !== undefined) now.set(key, [moment, (isThere ? was?.[0] : was?.[1]) ?? null]);
  }
  const value = JSON.stringify(Object.fromEntries([...now].sort(([a], [b]) => (a < b ? -1 : 1))));
  if (value !== (kept ?? '{}')) await cursors.set(tenantId, mappingId, EARLIER_IN_THE_BIN_KEY, { value });
  return keys.filter((key) => {
    const [last, ofAnEarlierFile] = now.get(key) ?? [0, null];
    return ofAnEarlierFile === null || last > ofAnEarlierFile;
  });
}

/**
 * Record the items we copied that are now sitting in the owner's bin.
 *
 * The mail domain's deletion evidence over IMAP, and the reason the trash
 * exclusion in `excludeSpecialUse` is more than tidiness. IMAP offers no removal
 * report in the shape `sync-collection` gives (Graph's delta `@removed` does,
 * and feeds the reported channel above), and a mailbox cannot be enumerated
 * cheaply enough to run absence-counting on every pass — so before this, a
 * message the owner deleted in the old system produced nothing at all. The target
 * kept its copy, and no surface anywhere said so.
 *
 * An item in a `\Trash` collection is a POSITIVE observation: we are looking at
 * it, not failing to find it. That is what makes it believable on sight, and what
 * makes it a different claim from a removal report — the object still exists, the
 * owner may empty the bin, and they may drag the item back out.
 *
 * The same five refusals as `resolveReportedRemovals`, for the same reasons: a
 * key we never copied (most of what is in a bin), an item not on the target, an
 * item this pass saw alive under its natural key (set aside by a marker or a
 * window, or behind a mail folder's cursor, or not), one the owner has already
 * decided about, and one that is on record in a second place. That last was
 * missing here until 2026-12-23, and it is the worst of them for a bin, which
 * says nothing of where the item came from: one mail in *Inbox* and in *Sent*
 * is one copy, and binning the *Inbox* one offered it for removal while the
 * other was alive, the only copy of it, which no later pass makes again.
 *
 * And a sixth, for files: one renamed at the source (`onlyRenamed`), read off the handle its copy was made from.
 * A Dropbox rename answers the old path with a tombstone, which is how a file
 * renamed out of a test migration's marker reached the queue as `trashed` while
 * it was still there (workplan 0162).
 *
 * And a seventh, for mail: one copied from a folder that is left out now
 * (`leftOutCollection`, 2026-12-23). A folder inside the trash was copied like
 * any other until then, and what it holds was deleted before it was copied.
 *
 * WHAT IS LEFT, stated rather than hidden. Where a listing names only what
 * changed, and not what left (a 90-day migration's window), nothing says that a
 * message is still where it was copied from, so a copy of it, made and binned
 * between two passes, is read as the message binned. A folder listed whole says
 * it on every pass (`alsoHere`), which is IMAP's, and Graph's delta names what
 * left (`isAtHome`, 2026-12-31). Requiring that of every source instead would
 * fire the signal on the first pass and never again.
 */
async function resolveDiscardedItems(args: {
  tenantId: TenantId;
  mappingId: MappingId;
  domain: DiscoveryDomain;
  ledger: Ledger;
  discarded: ReadonlyArray<string>;
  /** Whether these are names that nothing has any more, which one that moved leaves behind as well (`TrashListing.ofNames`). */
  ofNames: boolean;
  /** Whether the pass saw the item anywhere, set aside or behind a cursor included. */
  isAlive: (naturalKeyHash: string) => boolean;
  onlyRenamed: (row: LedgerRecord) => boolean;
  leftOutCollection?: (collection: string) => boolean;
  /** The copies in an item's further collections, and whether a row's item is still in its own (0092 T13). */
  furtherCopiesOf: (naturalKeyHashes: ReadonlyArray<string>) => Promise<ReadonlyMap<string, ReadonlyArray<LedgerRecord>>>;
  isAtHome: (row: LedgerRecord) => boolean | undefined;
  /** And whether one that moved is still where it went. */
  isWhereItWent: (row: LedgerRecord) => boolean | undefined;
}): Promise<ItemDeletion[]> {
  const { tenantId, mappingId, domain, ledger, discarded, ofNames, isAlive, onlyRenamed, leftOutCollection } = args;
  const { furtherCopiesOf, isAtHome, isWhereItWent } = args;

  const out: ItemDeletion[] = [];
  const thrownAway = [...new Set(discarded)];
  const inSeveral = await furtherCopiesOf(thrownAway);
  for (const key of thrownAway) {
    // ONE COPY FOR EACH FOLDER, AND THE BIN DOES NOT SAY WHICH WAS THROWN AWAY (0092 T13). The
    // folders do: the copy whose folder no longer holds the item is of the one in the bin, and
    // a folder that holds it keeps its own. Where nobody can tell, neither is offered.
    const further = inSeveral.get(key) ?? [];
    if (further.length === 0 && isAlive(key)) continue;
    const row = await ledger.find(tenantId, mappingId, domain, key);
    const copies = [...(row ? [row] : []), ...further];

    for (const copy of copies) {
      // And of an item with one copy, what is in the bin is another of it while the source says
      // that this one never left.
      if (further.length > 0 ? isAtHome(copy) !== false : isAtHome(copy) === true) continue;
      // Refusals 1, 2 and 5, in the one rule the other channel reads too.
      if (!aRemovalCanBeReported(copy, undefined, isWhereItWent)) continue;
      if (onlyRenamed(copy)) continue;
      // It can have moved while this pass ran, into a folder that was listed by then. The next one says so.
      if (ofNames && (copy.absentPasses ?? 0) === 0) continue;
      if (copy.collection !== undefined && leftOutCollection?.(copy.collection)) continue;
      if (await copyIsAnothersToo(ledger, copy)) continue;

      if (isAlsoElsewhere(copy)) await ledger.clearMove(tenantId, mappingId, domain, copy.naturalKeyHash);
      await noLongerFailed(ledger, copy);
      const recorded = await ledger.recordTrashedDeletion(tenantId, mappingId, domain, copy.naturalKeyHash);
      if (!recorded) continue;
      if (copy.deletionAcknowledgedAt !== undefined) continue;

      out.push({
        domain,
        naturalKeyHash: copy.naturalKeyHash,
        // Where the target's copy is, which is where it was copied FROM — not the
        // bin it is in now. `evidence` is what says it is in a bin.
        collection: copy.collection ?? '',
        absentPasses: copy.absentPasses ?? 0,
        confirmed: true,
        evidence: 'trashed',
      });
    }
  }

  return out;
}

/**
 * TAKE BACK THE CLAIMS OF DELETION THIS PASS KNOWS TO BE WRONG (2026-12-23).
 *
 * The item loop clears a claim on every item it is handed. That is not enough,
 * because with a cursor it is handed only what changed: a mail still in *Inbox*
 * whose copy was binned was never handed over again, and the claim stood until
 * a full rescan, offering the only copy of a live mail for removal the whole
 * time. So at the end of the pass the claims themselves are read back, and one
 * goes when:
 *
 *  - the pass saw the item alive, whether it was handed over, set aside, or
 *    seen behind the cursor;
 *  - or it is on record in a second place (refusal 5 above), or is a file
 *    that was only renamed (refusal 6), and so was never evidence that the
 *    item is gone.
 *
 * A decision made on it goes with the first, as it does in the loop: the
 * question it answered is no longer there. A decision on the second stays, and
 * so does a copy already removed: that is history, not a claim. Returns how many
 * it took back.
 */
async function takeBackClaims(args: {
  tenantId: TenantId;
  mappingId: MappingId;
  domain: DiscoveryDomain;
  ledger: Ledger;
  isAlive: (naturalKeyHash: string) => boolean;
  onlyRenamed: (row: LedgerRecord) => boolean;
  /** For an item with a copy in each of its collections: alive in the row's own (0092 T13). */
  isAliveFor: (row: LedgerRecord) => Promise<boolean>;
  /** Whether it could not be written, and was on the list for that when the pass began. */
  waits: (naturalKeyHash: string) => boolean;
  /** Whether the place where such a one is looked for has it. */
  isWhereItIsLookedFor: (row: LedgerRecord) => boolean;
  furtherCopiesOf: (naturalKeyHashes: ReadonlyArray<string>) => Promise<ReadonlyMap<string, unknown>>;
  /** Whether a claim here stands on the source's own word that the item left its collection, which it gives once. */
  namesWhatLeft: boolean;
}): Promise<number> {
  const { tenantId, mappingId, domain, ledger, isAlive, onlyRenamed, isAliveFor, waits, isWhereItIsLookedFor, furtherCopiesOf, namesWhatLeft } = args;
  const claims = (await ledger.listDeletions(tenantId, mappingId, domain, { everyClaim: true })).filter(
    (claim) => claim.decided !== 'applied' && claim.decided !== 'relocated',
  );
  const seen = claims.filter((claim) => isAlive(claim.naturalKeyHash));
  // Seen, and with a copy in more than one collection: this claim is about one of them.
  const inSeveral = seen.length > 0 ? await furtherCopiesOf(seen.map((claim) => claim.naturalKeyHash)) : new Map();
  const wrong = seen.filter((claim) => !inSeveral.has(claim.naturalKeyHash) && !waits(claim.naturalKeyHash)).map((claim) => claim.naturalKeyHash);

  // The rest that somebody could still act on, read at once where the ledger can.
  const open = claims.filter(
    (claim) =>
      inSeveral.has(claim.naturalKeyHash) ||
      (waits(claim.naturalKeyHash) && isAlive(claim.naturalKeyHash)) ||
      (!isAlive(claim.naturalKeyHash) && claim.evidence !== 'inferred' && claim.acknowledgedAt === undefined),
  );
  const keys = open.map((claim) => claim.naturalKeyHash);
  const rows =
    keys.length > 0 && ledger.findMany ? await ledger.findMany(tenantId, mappingId, domain, keys) : undefined;
  for (const { naturalKeyHash, evidence, acknowledgedAt } of open) {
    const row = rows ? rows.get(naturalKeyHash) : await ledger.find(tenantId, mappingId, domain, naturalKeyHash);
    if (row === undefined) continue;
    // WHAT COULD NOT BE WRITTEN is missed in the place where it is looked for, and that it was met in another one says
    // nothing of that (0092 T36). With the count back at none it was missed again by the next pass, which had everything
    // read from its beginning to find it, and so on, for as long as it was on the list.
    if (row.status === 'failed' && waits(naturalKeyHash) && isAlive(naturalKeyHash)) {
      if (isWhereItIsLookedFor(row) && (await isAliveFor(row))) wrong.push(naturalKeyHash);
      continue;
    }
    if ((row.placeOf !== undefined || inSeveral.has(naturalKeyHash)) && (await isAliveFor(row))) wrong.push(naturalKeyHash);
    else if (acknowledgedAt !== undefined) continue;
    // What could not be written is counted here as well, until it is over (0092 T32): that is no claim to take back.
    else if ((isAlsoElsewhere(row) && row.status !== 'failed') || (evidence !== 'inferred' && onlyRenamed(row))) wrong.push(naturalKeyHash);
  }

  for (const naturalKeyHash of wrong) {
    // SEEN ALIVE, AND NOT JUDGED YET (0092 T26). A pass that could not read its first collection cannot say whether it
    // moved or lies in both, and the next one asks again. The claim was the only word that it had left, and without
    // it the next pass took it for one in both, and copied it once more.
    const row = namesWhatLeft ? await ledger.find(tenantId, mappingId, domain, naturalKeyHash) : undefined;
    await ledger.clearAbsent(tenantId, mappingId, domain, naturalKeyHash);
    if (row && row.movedToCollection === undefined) await ledger.recordMove(tenantId, mappingId, domain, naturalKeyHash, LEFT_ITS_PLACE, undefined, undefined, false);
  }
  return wrong.length;
}

/**
 * Find moves in a domain whose natural key IS the item's location.
 *
 * For files the natural key is the path, so moving a file changes its key. The
 * ledger fast-path therefore MISSES, the loop treats it as a brand-new item and
 * copies it — and because nothing is ever deleted from the target (hard rule
 * 2), the old copy stays put. One drag in the source file manager silently
 * becomes two files on the target, and every later pass keeps them both.
 *
 * Nothing about the new item says where it came from, so it has to be inferred,
 * and it takes both halves to do it honestly:
 *
 *   - the old key is GONE from the collection the ledger recorded it in, and
 *   - an item with the SAME CONTENT appeared somewhere else in the same pass.
 *
 * Either half alone is a different event. A disappearance with no match is a
 * deletion on the source — reported as `drift`, never acted on, per §11.1. An
 * appearance with no disappearance is just a new file.
 *
 * TWO CONDITIONS ARE LOAD-BEARING, and both are enforced by the caller:
 *
 * 1. **Complete key sets only.** A cursor-limited listing returns what changed,
 *    so almost every key the ledger holds would look absent and a routine
 *    incremental pass would report the entire corpus as moved or deleted. The
 *    caller therefore runs this only when every collection was either listed
 *    from the beginning or enumerated via `listCollectionKeys`. That second
 *    route is what makes the detector useful at all: production always
 *    configures cursors, so a full-scan-only gate would fire on the first pass
 *    and never again — for the one domain where a move duplicates data.
 * 2. **File domain only.** Everywhere else the natural key survives a move, so
 *    the direct comparison in `classifyKnownItem` already catches it — and
 *    content-correlating mail would be actively wrong, since identical
 *    messages in two folders are ordinary rather than evidence of anything.
 *
 * The ledger is read for the WHOLE DOMAIN rather than per scanned collection,
 * which is what makes a renamed folder visible. A rename removes the old folder
 * from the source listing entirely, so a query driven by the collections this
 * pass happened to scan would never look at its rows — and every file under it
 * would be silently re-copied under the new folder while the report stayed
 * empty. Reading everything costs one query and holds two short strings per
 * migrated item; the per-collection version read the same rows in more
 * round trips and still missed that case.
 *
 * This runs AFTER the copy, which is not a lucky ordering — it is the only one
 * available. The disappearance is only knowable once every folder has been
 * listed, and by then the new copy exists. So the first pass after a move still
 * produces the duplicate; what changes is that the operator is told, instead of
 * finding it themselves months later.
 */
async function detectPathKeyedMoves(args: {
  tenantId: TenantId;
  mappingId: MappingId;
  domain: DiscoveryDomain;
  ledger: Ledger;
  seenByCollection: ReadonlyMap<string, ReadonlySet<string>>;
  /** Keys the item loop already found moved under the same key this pass. */
  movedByTheLoop: ReadonlySet<string>;
  createdThisPass: ReadonlyArray<{
    naturalKeyHash: string;
    contentHash: string;
    collection: string;
    identity?: string;
  }>;
  /** Every name each Google document is listed under this pass, by its id (0042 T10). */
  listedByIdentity: ReadonlyMap<
    string,
    ReadonlyArray<{ naturalKeyHash: string; collection: string }>
  >;
  /** Whether the handle on a row is a number that the provider gave the file itself (`FileSource.refStaysWithFile`). */
  refStaysWithItem: boolean;
  /** Of a row that is not listed: whether its file is, under another name, whatever became of it there. */
  onlyRenamed: (row: { readonly sourceRef?: string }) => boolean;
  /** Names under which another file lies now than the one that was copied: the number of that one. */
  anotherIsThere: Map<string, string>;
  /** Files that were listed, and that this pass did not come to, by their name: the number and the version that each has. */
  notComeTo: ReadonlyMap<string, { readonly number: string; readonly version: string }>;
  /** The name that the file with a number is listed under. */
  listedAs: (number: string) => string | undefined;
  /** Whether every folder there is was listed. In one that was not, a file can be that is missing elsewhere. */
  sawEveryFolder: boolean;
  /** Whether the pass had to stop before it had listed them all. The next one goes on from there. */
  stoppedBeforeAFolder: boolean;
  /** Collections the pass did not finish, or could not come to: nothing in them is concluded. */
  notLookedFor: (collection: string) => boolean;
  /** The source's handles of files it listed and could not read: there, whatever they are called. */
  unreadFileRefs: ReadonlySet<string>;
  /** A test migration's marked listing: an unexplained absence proves nothing (0162). */
  markedOnly: boolean;
}): Promise<{ moves: ItemMove[]; deletions: ItemDeletion[]; drift: number }> {
  const { tenantId, mappingId, domain, ledger, seenByCollection, createdThisPass, listedByIdentity } =
    args;
  const { refStaysWithItem, onlyRenamed, anotherIsThere, notComeTo, listedAs, sawEveryFolder, stoppedBeforeAFolder } = args;
  const { notLookedFor, unreadFileRefs, movedByTheLoop, markedOnly } = args;

  const placed = await ledger.placedItems(tenantId, mappingId, domain);
  type Placed = (typeof placed)[number];
  /** Our copies by key, for the names a Google document is listed under now. */
  const placedByKey = new Map(placed.map((p) => [p.naturalKeyHash, p]));
  const isListed = (row: Placed): boolean => seenByCollection.get(row.collection)?.has(row.naturalKeyHash) === true;
  const isOurs = (status: Placed['status']): boolean => status === undefined || status === 'copied' || status === 'updated';
  /**
   * WHOSE COPY IT IS NOW (0058 T25, 2027-01-01). Another file can have the place of one that was copied, and hold the same: a photo in two
   * folders, of which the one went and the other got its name. Nothing is written then, and with the number of the one that went its
   * row would say that this one is not there. So the row takes the number of the file that lies there. But not while the one before
   * is somewhere without a copy of its own, or can be: then this is the only copy that it has.
   */
  for (const [key, { number, version }] of notComeTo) {
    const before = placedByKey.get(key)?.sourceRef;
    if (before === undefined || before === number) continue;
    if ((await ledger.find(tenantId, mappingId, domain, key))?.sourceVersion === version) anotherIsThere.set(key, number);
  }
  for (const [key, number] of anotherIsThere) {
    const row = placedByKey.get(key);
    // One whose copy was removed on a press keeps the number of what that copy was of. And no row takes the number of a file that was
    // removed here under its name (0058 T26): that one is back, and stays away.
    if (row?.sourceRef === undefined || row.deletionAppliedAt !== undefined || placedByKey.has(removedFileKeyHash(key, number))) continue;
    const nowAt = listedAs(row.sourceRef);
    const itsOwn = nowAt === undefined ? undefined : placedByKey.get(nowAt);
    const isProvidedFor = itsOwn === undefined ? sawEveryFolder && !onlyRenamed(row) : isOurs(itsOwn.status) && !notLookedFor(itsOwn.collection);
    if (!isProvidedFor) continue;
    await ledger.recordSourceRef?.(tenantId, mappingId, domain, key, number);
    row.sourceRef = number;
  }
  /**
   * THE SAME FILE UNDER ANOTHER NAME, BY THE NUMBER THAT ITS PROVIDER GAVE IT (ADR-0030, the owner's word of 2027-01-01).
   *
   * Every row that a file has had, by that number. Dropbox, OneDrive, Google Drive and Box leave it on a file that is
   * renamed, moved or changed, and give it to no other. Until then only bytes paired a file, and only with one that came
   * in the same pass. So with one photo in two folders, each of which got another name, the old copy of the one was
   * told as moved to the other's place. And a file that moved and changed, or whose new name was copied in a pass
   * before, was told as deleted while it was there.
   */
  const byNumber = new Map<string, Placed[]>();
  if (refStaysWithItem) {
    for (const row of placed) {
      if (row.sourceRef === undefined) continue;
      const its = byNumber.get(row.sourceRef);
      if (its === undefined) byNumber.set(row.sourceRef, [row]);
      else its.push(row);
    }
  }
  /**
   * The copy of this very file under the name that it has now, where this migration made one (and not one that its owner had there), and
   * this pass came to all that is in its folder. A file that was put back where it was has the copy there that it had before it went.
   */
  const asItIsNow = (row: Placed): Placed | undefined =>
    row.sourceRef === undefined ? undefined : byNumber.get(row.sourceRef)?.find((one) => one !== row && isOurs(one.status) && isListed(one) && !notLookedFor(one.collection));
  /**
   * WHAT THE OLD ACCOUNT SAID OF A FILE UNDER ANOTHER NAME THAT IT HAD: that it is in the bin, or was removed. It said so of the file, and
   * each copy of it is one of what is gone. Google and OneDrive name the last place of a file alone. What stands on the row of a copy that
   * was removed by now is history: the file can have been put back since.
   */
  const saidOfIt = async (row: Placed): Promise<'trashed' | 'reported' | undefined> => {
    if (row.sourceRef === undefined) return undefined;
    for (const other of byNumber.get(row.sourceRef) ?? []) {
      if (other === row || other.deletionAppliedAt !== undefined) continue;
      const said = await ledger.find(tenantId, mappingId, domain, other.naturalKeyHash);
      if (said?.deletionTrashedAt !== undefined) return 'trashed';
      if (said?.deletionReportedAt !== undefined) return 'reported';
    }
    return undefined;
  };
  /** How many rows hold the same bytes, counted as the press that removes an old copy counts them (`relocationCheck`). */
  const holdersOf = new Map<string, number>();
  for (const { contentHash } of placed) holdersOf.set(contentHash, (holdersOf.get(contentHash) ?? 0) + 1);
  /**
   * WHAT APPLY WILL ASK OF THE NEW COPY. Where its bytes are those of the old one, and no third one has them, the pair
   * is a bytes pair, as it was before ids paired anything: Apply's bytes gates, and unattended apply, treat it as they
   * always did. Otherwise the id is the evidence, and the new copy owes the same id instead.
   */
  const pairedBy = (row: Placed, now: Placed | undefined): 'content' | 'identity' =>
    row.contentHash !== '' && row.contentHash === now?.contentHash && (holdersOf.get(row.contentHash) ?? 0) <= 2 ? 'content' : 'identity';

  // Content hash -> the new items carrying it, consumed as they are matched.
  // Consuming matters: three identical files deleted and one created is one
  // move and two deletions, not three moves.
  const arrivals = new Map<string, Array<{ naturalKeyHash: string; collection: string }>>();
  for (const c of createdThisPass) {
    // A Google document's arrival is paired by its own id, below, and is kept
    // OUT of this index (0042 T10): its bytes are one export among many, and
    // must never pair it with another file's old name.
    if (c.identity) continue;
    if (!c.contentHash) continue;
    // And so is a file whose number says which of the missing ones it is: it explains that one, and no other.
    const number = placedByKey.get(c.naturalKeyHash)?.sourceRef;
    if (number !== undefined && byNumber.get(number)?.some((one) => one.naturalKeyHash !== c.naturalKeyHash && !isListed(one))) continue;
    const list = arrivals.get(c.contentHash) ?? [];
    list.push({ naturalKeyHash: c.naturalKeyHash, collection: c.collection });
    arrivals.set(c.contentHash, list);
  }

  const moves: ItemMove[] = [];
  const deletions: ItemDeletion[] = [];
  let drift = 0;

  /**
   * A MOVE THAT WAS SEEN LATE EXPLAINS THE ABSENCE BEFORE IT (0055 T5, 2026-12-31). A file that was
   * renamed, and whose first try under its new name failed, is missed under the old one until the next
   * works. The run of absences stayed on its row, so it was on *Deleted in the old account* as well as on
   * *Moved*. What the source or its bin said of it stays, and so does an answer of its owner.
   */
  const absenceIsExplained = async (row: (typeof placed)[number]): Promise<void> => {
    if (!row.absentPasses || row.deletionAcknowledgedAt !== undefined) return;
    const now = await ledger.find(tenantId, mappingId, domain, row.naturalKeyHash);
    if (now?.deletionReportedAt === undefined && now?.deletionTrashedAt === undefined) await ledger.clearAbsent(tenantId, mappingId, domain, row.naturalKeyHash);
  };
  /** Told as moved to the name that its file has now. It is there, so whatever was concluded from its absence goes. */
  const movedTo = async (row: Placed, now: { readonly naturalKeyHash: string; readonly collection: string }, how: 'content' | 'identity'): Promise<void> => {
    await ledger.recordMove(tenantId, mappingId, domain, row.naturalKeyHash, now.collection, now.naturalKeyHash, how);
    // But for the answer of its owner, who said to keep it when it was told as deleted.
    if (row.deletionAcknowledgedAt === undefined) await ledger.clearAbsent(tenantId, mappingId, domain, row.naturalKeyHash);
    moves.push({ domain, naturalKeyHash: row.naturalKeyHash, from: row.collection, to: now.collection, toNaturalKeyHash: now.naturalKeyHash });
  };
  for (const row of placed) {
    // A row whose copy has already been REMOVED takes no further part in this.
    //
    // `placedItems` keeps tombstoned rows deliberately, for the mass-deletion
    // breaker's denominator. Letting one compete for arrivals here has it steal
    // the correlation that explains a live rename — and re-open a destructive
    // queue entry for a decision somebody already carried out.
    if (row.deletionAppliedAt !== undefined) continue;
    // A collection the pass never scanned has an empty seen-set, so everything
    // the ledger holds under it counts as gone — which is exactly right for a
    // folder that was renamed or removed on the source.
    if (seenByCollection.get(row.collection)?.has(row.naturalKeyHash)) {
      // Still where we copied it from. Any move recorded earlier is over, so
      // the queue entry goes too — someone moved the file back.
      if (row.movedToCollection !== undefined) {
        await ledger.clearMove(tenantId, mappingId, domain, row.naturalKeyHash);
      }
      // Same for a run of absences: it is back, so the run is broken. This is
      // what keeps the count CONSECUTIVE — without it a flaky collection would
      // accumulate its way to "confirmed deleted" over a month of unrelated
      // hiccups, none of them adjacent.
      if (row.absentPasses) {
        await ledger.clearAbsent(tenantId, mappingId, domain, row.naturalKeyHash);
      }
      // And a name the policy gave again (it was switched back): the copy is a
      // current one again, not an earlier export of anything (0042 T8 (b)).
      if (row.supersededByNaturalKeyHash !== undefined) {
        await ledger.clearEarlierExport(tenantId, mappingId, domain, row.naturalKeyHash);
      }
      continue;
    }

    // NOT SEEN, BUT NOT LOOKED FOR EITHER: its collection is one this pass
    // stopped before finishing. Nothing about it can be concluded — not a
    // disappearance to count, not the old half of a move — until a pass
    // finishes that collection. A collection absent from the source's own
    // folder list is still gone, and read as such below, unless it stands in a
    // folder that would not say what is in it.
    if (notLookedFor(row.collection)) continue;

    // LISTED, AND NOT READ (2026-12-23): the source named this file and the
    // listing could not make an item of it, so its key is not among those seen.
    // It is there, and it stands on Failures; a run of absences ends here.
    if (row.sourceRef !== undefined && unreadFileRefs.has(row.sourceRef)) {
      if (row.absentPasses) await ledger.clearAbsent(tenantId, mappingId, domain, row.naturalKeyHash);
      continue;
    }

    // MOVED UNDER THE SAME KEY, and the item loop has already said so. It
    // listed this key in another collection, `classifyKnownItem` returned
    // `'moved'`, and the loop recorded and reported the move (or found it
    // decided) before this ran. The row is absent from its old collection for
    // exactly that reason, so everything below would be a second account of
    // the same move — and was: the remembered branch read the move the loop
    // had just written down and reported it again, so one key-preserving move
    // came out as `moved: 2` with two identical entries (found 2026-09-29).
    // A move that CHANGES the key never gets here: the loop saw the new key as
    // a new item, not as this row.
    if (movedByTheLoop.has(row.naturalKeyHash)) continue;

    // AN EARLIER EXPORT, already explained: the document is listed under the
    // name the current export policy gives it, and this copy is what the old
    // policy left (`markEarlierExports`, earlier in this pass). Not a
    // disappearance to count, and not a competitor for this pass's arrivals,
    // whose bytes are a different export of the same document. It waits in the
    // Deletions queue as an earlier export, for the owner.
    if (row.supersededByNaturalKeyHash !== undefined) continue;

    // ALREADY EXPLAINED, and therefore NOT a competitor for this pass's
    // arrivals.
    //
    // The arrival only exists on the pass that first saw the move: by the next
    // one the file at the new path is an ordinary known item, so nothing is
    // created and there is nothing left to correlate against. Without this the
    // move became permanent drift — reported once as a move and then, forever
    // after, as a deletion of a file that is plainly still there. Correlation
    // is how a move is DISCOVERED; the recorded move is how it is remembered.
    //
    // THIS RUNS BEFORE CORRELATION, and that ordering is the whole point. It
    // used to run after, so a row that already knew where it went still tried
    // to claim a fresh arrival carrying the same bytes — and won it, because
    // the ledger's order decided. Two ways that went wrong:
    //
    //   - The file moved A→B on one pass and B→C on a later one. Row A is
    //     still absent and still carries B's content hash, so it competed with
    //     row B for the arrival at C. When A won, its own recorded move was
    //     rewritten from B to C (an acknowledgement somebody had already given
    //     silently re-opened, since `recordMove` clears the ack when the key
    //     changes) and the REAL move, B→C, was left with nothing to explain it
    //     — drift, and two clean scans later a reported deletion of a file
    //     that is plainly still there.
    //   - Any unrelated new file with the same bytes, months later, could be
    //     consumed by a long-since-explained row and stop explaining whatever
    //     it actually was.
    //
    // A row's own disappearance needs explaining exactly once: it cannot move
    // again under this key, and if it comes BACK the branch above clears the
    // move and correlation applies again from scratch.
    // AND NOT WHERE ITS FILE IS NOWHERE ANY MORE: it moved, and was thrown away since. Where it went there is nothing either, or another
    // file that holds something else, so nobody could ever remove this copy for having one there. It is gone, and told as what is gone.
    const wentTo = row.movedToNaturalKeyHash === undefined ? undefined : placedByKey.get(row.movedToNaturalKeyHash);
    const holdsTheSame = wentTo !== undefined && isListed(wentTo) && wentTo.contentHash !== '' && wentTo.contentHash === row.contentHash;
    // (Where a source hands over what changed alone, a file that is there can be known by the name of its copy, and not by its number.)
    const isNowhere =
      refStaysWithItem &&
      sawEveryFolder &&
      row.sourceRef !== undefined &&
      !onlyRenamed(row) &&
      !byNumber.get(row.sourceRef)?.some((one) => one !== row && isListed(one)) &&
      row.movedToNaturalKeyHash !== undefined &&
      row.moveAcknowledgedAt === undefined &&
      !holdsTheSame;
    if (row.movedToCollection !== undefined && isNowhere) await ledger.clearMove(tenantId, mappingId, domain, row.naturalKeyHash);
    else if (row.movedToCollection !== undefined) {
      // BUT FOR WHERE IT WENT, IF ITS NUMBER SAYS ANOTHER PLACE: the bytes had paired it with a twin, or it was renamed
      // once more. And if its copy there changed since, or a third one holds the same bytes, the bytes vouch for nothing
      // any more, and the number does. What its owner answered stands.
      const now = row.moveAcknowledgedAt === undefined ? asItIsNow(row) : undefined;
      if (now !== undefined) {
        const how = pairedBy(row, now);
        if (now.naturalKeyHash !== row.movedToNaturalKeyHash || (how === 'identity' && row.movedByIdentity !== true)) {
          await movedTo(row, now, how);
          continue;
        }
      }
      await absenceIsExplained(row);
      if (row.moveAcknowledgedAt === undefined) {
        moves.push({
          domain,
          naturalKeyHash: row.naturalKeyHash,
          from: row.collection,
          to: row.movedToCollection,
          // Carried through on the remembered path too, or a relocation would
          // become an ordinary move on its second pass and stop offering the
          // one action that resolves it.
          ...(row.movedToNaturalKeyHash !== undefined
            ? { toNaturalKeyHash: row.movedToNaturalKeyHash }
            : {}),
        });
      }
      continue;
    }

    // A RENAMED GOOGLE DOCUMENT, paired by its own id (0042 T10, the owner's
    // decision of 2026-09-23). Its old name is gone, and this pass lists the
    // same Drive id under another name that has a copy on the target: that is
    // the same document under the name it has now, whatever the bytes of its
    // exports. Before this, the pair was never made, and two clean passes later
    // the old name was reported as deleted in Google while both copies stayed
    // on the target.
    //
    // Asked of what is listed NOW rather than of what arrived this pass, so a
    // rename the pass did not see happen is paired too: one from before ids
    // paired anything, whose old name is already reported as a deletion, or
    // one whose new name failed its first copy. A name with no copy recorded
    // pairs nothing yet; whether that copy is still on the target is Apply's
    // question, asked of the target itself. Not consumed: an id names one
    // document, and every old name it left is an old copy of that one document.
    //
    // The row's own name is never among them: a row listed under its own name
    // is seen, above, and one listed in another folder was given its move by
    // the pass itself before this ran. An earlier export of the same document
    // (a format switch) never gets here either: it carries its mark and was
    // passed over above.
    const sameDocument = row.sourceRef
      ? listedByIdentity
          .get(row.sourceRef)
          ?.find((name) => placedByKey.has(name.naturalKeyHash))
      : undefined;
    if (sameDocument) {
      // And the absence a rename seen late had run up goes, with any deletion
      // reported from it: the Deletions queue stops saying that a document was
      // deleted in Google while it is listed under its new name.
      await movedTo(row, sameDocument, pairedBy(row, placedByKey.get(sameDocument.naturalKeyHash)));
      continue;
    }

    // AND ANY FILE THAT KEEPS ITS NUMBER (see `byNumber`). One whose owner already said to keep the old copy, when it
    // was told as deleted, is not asked about once more.
    const now = asItIsNow(row);
    if (now !== undefined) {
      if (row.deletionAcknowledgedAt === undefined) await movedTo(row, now, pairedBy(row, now));
      continue;
    }
    // It is there under another name, and has no copy of ours under that one: it could not be written yet, or its owner
    // has a file of their own there. Nothing is missing, and no other file is this one, whatever it holds.
    if (refStaysWithItem && onlyRenamed(row)) {
      if (row.absentPasses && row.deletionAcknowledgedAt === undefined) await ledger.clearAbsent(tenantId, mappingId, domain, row.naturalKeyHash);
      continue;
    }

    // Gone from the source. Whether it moved or was deleted depends on whether
    // its content turned up elsewhere.
    //
    // A row with no content hash cannot be correlated at all, and matching it
    // against every other blank would pair unrelated files. Counted as drift,
    // which is the weaker and therefore safer claim.
    const candidates = row.contentHash ? arrivals.get(row.contentHash) : undefined;
    if (candidates && candidates.length > 0) {
      // ANY arrival carrying these bytes, in any folder — including this one.
      //
      // Until ADR-0030 this required a DIFFERENT collection, and the effect was
      // that the commonest reorganisation there is went undetected: renaming a
      // file in place keeps the folder and changes the key, so it degraded to an
      // unexplained absence and, two clean scans later, to a reported DELETION
      // of a file that is plainly still there under another name.
      //
      // Same folder, same bytes, new name is admittedly also what a genuine
      // DUPLICATE looks like — the owner copying `report.pdf` to `report (1).pdf`
      // and deleting neither. Two things make that acceptable: the arrival is
      // consumed (below), so one new file can never explain two disappearances;
      // and nothing here acts on the target. What the owner is eventually
      // offered — removing the old copy — rests on the bytes being present under
      // the new key, which is equally true whichever of the two happened.
      const [match] = candidates.splice(0, 1);
      const to = match!.collection;
      // The arrival's own key, which is never this row's own. An arrival is a
      // key the loop CREATED this pass, and an item listed under a key the
      // ledger already holds is classified rather than created: a move that
      // keeps its key is the loop's `'moved'`, recorded and reported there and
      // passed over above (`movedByTheLoop`); a failed row retried and copied
      // under its key is rewritten to the collection it was listed in, so it is
      // seen, not absent. What remains here is the move that CHANGES the key
      // (ADR-0030), which is why this needs no filter.
      const toNaturalKeyHash = match!.naturalKeyHash;
      // No `decided()` check here any more, and none is possible: a row with a
      // recorded move never reaches this line. It used to, and the call read as
      // a live guard while being the mechanism of the bug above — the row
      // consumed the arrival and reported nothing, so the file that had really
      // moved lost its explanation silently.
      await ledger.recordMove(
        tenantId,
        mappingId,
        domain,
        row.naturalKeyHash,
        to,
        // Written down because an `apply` days later has to be able to check
        // that the bytes really are on the target under this key (ADR-0030).
        toNaturalKeyHash,
      );
      await absenceIsExplained(row);
      moves.push({
        domain,
        naturalKeyHash: row.naturalKeyHash,
        from: row.collection,
        to,
        toNaturalKeyHash,
      });
      continue;
    }

    // GONE BY THE OLD ACCOUNT'S OWN WORD, which it gave under another name of the same file (`saidOfIt`). But what its owner answered stands.
    const said = row.deletionAcknowledgedAt === undefined ? await saidOfIt(row) : undefined;
    const itself = said === undefined ? undefined : await ledger.find(tenantId, mappingId, domain, row.naturalKeyHash);
    if (said !== undefined && itself !== undefined && itself.deletionTrashedAt === undefined && itself.deletionReportedAt === undefined) {
      if (said === 'trashed') await ledger.recordTrashedDeletion(tenantId, mappingId, domain, row.naturalKeyHash);
      else await ledger.recordReportedDeletion(tenantId, mappingId, domain, row.naturalKeyHash);
      deletions.push({ domain, naturalKeyHash: row.naturalKeyHash, collection: row.collection, absentPasses: row.absentPasses ?? 0, confirmed: true, evidence: said });
      continue;
    }

    // NOT SEEN IN A MARKED LISTING, AND NOTHING EXPLAINS IT (workplan 0162,
    // §2 (f)). A test migration lists only the files whose own name carries
    // its marker, so a file renamed out of the marker is absent here exactly
    // as a deleted one is, and losing the marker deletes nothing: the target
    // keeps its last copy, as it keeps any item the source stops offering.
    // Not counted, then, neither as drift nor towards an inferred deletion. A
    // real deletion still reaches the queue on positive evidence, the bin or a
    // removal the source reports, which the pass reads before this runs, for
    // every migration; and a rename between two marked names was paired with
    // its arrival just above.
    if (markedOnly) continue;

    // NOR BY A PASS THAT STOPPED BEFORE IT HAD LISTED EVERY FOLDER, where the source numbers its files: this one may be in one of those, and
    // the next pass goes on from there. A folder that refuses may do so for ever, so that one holds nothing up.
    if (refStaysWithItem && row.sourceRef !== undefined && stoppedBeforeAFolder) continue;

    // GONE, and nothing explains it as a move. Counted rather than concluded:
    // we never observe a deletion, only an absence, and absence has innocent
    // causes that all look identical — a folder briefly missing from discovery,
    // a throttled listing, a connector having a bad ten minutes. The count is
    // what separates "the source no longer has this" from "the source had a bad
    // afternoon", and nothing is reported to a person until it repeats.
    drift += 1;
    const seen = await ledger.recordAbsent(tenantId, mappingId, domain, row.naturalKeyHash);
    if (seen >= DELETION_CONFIRMATIONS && !row.deletionAcknowledgedAt) {
      deletions.push({
        domain,
        naturalKeyHash: row.naturalKeyHash,
        collection: row.collection,
        absentPasses: seen,
        confirmed: true,
        // INFERRED, and the weaker claim of the two on purpose. Nobody told us
        // this was deleted; we stopped seeing it, twice. That is enough to put in
        // front of a person and must never be enough to act on.
        evidence: 'inferred',
      });
    }
  }

  return { moves, deletions, drift };
}

/**
 * The natural keys `items` holds more than once (workplan 0171 §5.3): two
 * messages one listing shows under one Message-ID, whose keywords are then
 * compared for neither.
 */
function keysListedTwice<Item>(
  items: ReadonlyArray<Item>,
  naturalKey: (item: Item) => string | undefined,
): Set<string> {
  const once = new Set<string>();
  const twice = new Set<string>();
  for (const item of items) {
    const key = naturalKey(item);
    if (key === undefined) continue;
    if (once.has(key)) twice.add(key);
    else once.add(key);
  }
  return twice;
}

/**
 * Where a collection's cursor is kept in a pass (workplan 0170 §3.2 3): its
 * content cursor for an ordinary pass, a 90-day migration's own for its
 * window, and nowhere for phase A, which reads none and writes none.
 */
function cursorKeyFor(
  domain: DiscoveryDomain,
  collectionPath: string,
  window: { readonly only: boolean } | undefined,
): string | undefined {
  return cursorKeyOfAll(ownCursorKey(domain, collectionPath), window);
}

/** The same, as every data type had it until each got a place of its own (0092 T31). */
function cursorKeyOfAll(collectionPath: string, window: { readonly only: boolean } | undefined): string | undefined {
  if (!window) return collectionPath;
  return window.only ? windowCursorKey(collectionPath) : undefined;
}

/**
 * A window's listing, split: what it holds stays in `items`, the rest joins
 * whatever a marker set aside, so the loop asks both the same two things
 * (`unmarked`): that the read saw something, and that their keys are alive.
 */
export function splitByWindow<Item>(
  listed: ReadonlyArray<Item>,
  unmarked: ReadonlyArray<Item> | undefined,
  holds: (item: Item) => boolean,
): { items: ReadonlyArray<Item>; unmarked: ReadonlyArray<Item> | undefined } {
  const items: Item[] = [];
  const aside: Item[] = [...(unmarked ?? [])];
  for (const item of listed) (holds(item) ? items : aside).push(item);
  return { items, unmarked: aside.length > 0 ? aside : unmarked };
}

/**
 * Mail folders in a window's order: Inbox, then Sent, by their special use
 * (RFC 6154), then the rest as listed. Stable, and blind to anything that is
 * not a mail folder: a folder with no `specialUse` keeps its place.
 */
export function inboxThenSent<Folder>(folders: ReadonlyArray<Folder>): ReadonlyArray<Folder> {
  const rank = (f: Folder): number => {
    const use = (f as { readonly specialUse?: unknown }).specialUse;
    return use === 'inbox' ? 0 : use === 'sent' ? 1 : 2;
  };
  return folders
    .map((folder, index) => ({ folder, index }))
    .sort((a, b) => rank(a.folder) - rank(b.folder) || a.index - b.index)
    .map(({ folder }) => folder);
}
