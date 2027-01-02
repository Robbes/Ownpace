// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The operating contract: the wire shapes for everything that happens AFTER a
 * migration starts (ADR-0026).
 *
 * `apps/selfhost` already serves all of this and has done since workplan 0010;
 * the shapes were built inline as `Record<string, unknown>`, so nothing
 * type-checked them and no UI could consume them without guessing. This file
 * extracts what that server already sends rather than designing a fresh API:
 * the self-host edition is the one with working operating semantics and an e2e
 * gate over them, so it is the honest source for the contract, and the managed
 * edition (which has none of these endpoints) implements it rather than the
 * other way round.
 *
 * Two consequences worth stating, because they are the point:
 *
 *  - The **prose lives here**, not in a route handler. `whatThisMeans` and
 *    `howToResolve` are the operating semantics — how an owner is told what a
 *    queue means and what their options are. If each edition wrote its own, the
 *    two would drift, and the drift would be in exactly the explanations that
 *    stop somebody destroying data by accident. One source, both editions.
 *    They are the OPERATOR's words, API paths and field names included, and
 *    the API serves them as they are. The screens say the customer's version
 *    instead, in English or Dutch, from `queue-guidance.ts` beside this file
 *    (the owner, 2026-10-18); a change to what an action does is made in
 *    both.
 *  - Item rows are the LEDGER's types (`ItemFailure`, `ItemMove`,
 *    `ItemDeletion` in `ports.ts`), re-used verbatim. The queues are envelopes
 *    around them — grouping, status and guidance — and deliberately add no
 *    per-item field of their own, so there is nothing to keep in sync.
 *
 * §17 note carried over from the handlers: `naturalKeyHash` is the handle for
 * every action precisely so that a body which may be pasted into a ticket does
 * not carry a Message-ID or a file path. `ItemMove.from`/`to` and
 * `ItemDeletion.collection` ARE paths and are the documented exception — a
 * queue that cannot say where something went is not one anybody can act on.
 */

import type { MigrationWindowView } from './recent-window.ts';
import { DISCOVERY_DOMAINS } from './discovery.ts';
import type { DiscoveryDomain, FoundCount } from './discovery.ts';
import type { FailureCategory, FailureSide } from './failure-category.ts';
import { referenceInFaultOnOurSide } from './fault-on-our-side.ts';
import type { OldCopiesOrder } from './old-copies.ts';
import type { PauseReason } from './pause-reason.ts';
import type { StartingOverStep } from './start-over.ts';
import { saysOneWasLeftOut } from './unread-collections.ts';
import type { ConfirmedCounts, ConfirmedRowView, RowState } from './confirmed-list.ts';
import {
  DELETION_CONFIRMATIONS,
  MAX_ITEM_ATTEMPTS,
  type ItemDeletion,
  type EarlierExport,
  type ItemFailure,
  type ItemMove,
  type MigrationStatus,
  type PassMetrics,
} from './ports.ts';
import type { VerificationResult } from './verification-report.ts';
import type { FinishRefuseCode } from './lifecycle.ts';

/**
 * Where a mapping is in its life, as the operating surface reports it.
 *
 * A string union rather than the `string` the self-host lifecycle helpers pass
 * around, because the UI branches on it: `paused` hides the queues (nothing has
 * been copied yet, so nothing can have diverged) and `done` shows them as a
 * closed record rather than a to-do list.
 *
 * **This is a THIRD lifecycle vocabulary, and it is the one that throws.**
 * `mailbox_mapping.status` is the database's, `PATH_STATES` is billing's, and
 * this is the operating surface's. Both readers of a status row — the
 * appliance's `mappingStatus` and the managed API's `scope` — refuse a value
 * that is not in `MAPPING_LIFECYCLES` rather than coerce it (hard rule 9). So
 * a state admitted by the CHECK constraint and missing from here is not a
 * cosmetic gap: it is a migration whose every page and every pass raises.
 */
export type MappingLifecycle = 'paused' | 'active' | 'cutover' | 'done' | 'continuous';

/**
 * The same five, as a value, for narrowing a string that came from the database.
 *
 * Kept beside the type so the two cannot drift, and matching
 * `mailbox_mapping_status_check` — written with four states in the baseline
 * migration and widened to five by `0044_a_lane_that_does_not_end.sql`. The
 * constraint is what actually enforces this, and a reader should be able to
 * find both.
 */
export const MAPPING_LIFECYCLES: readonly MappingLifecycle[] = [
  'paused',
  'active',
  'cutover',
  'done',
  // The lane that does not end (workplan 0117 T1). After cutover, and still
  // copying — see `isAfterCutover` in `lifecycle.ts` for why that combination
  // is the load-bearing one.
  'continuous',
];

/**
 * What every queue carries regardless of which one it is.
 *
 * `reportingClosed` is present only for a finished migration. A queue that
 * keeps nagging after the migration ended is one people learn to dismiss, but
 * deleting the history would throw away the record of what was outstanding when
 * it stopped — so the items stay and the framing changes.
 */
export interface QueueEnvelope {
  readonly migrationStatus: MappingLifecycle;
  readonly reportingClosed?: string;
}

/**
 * Guidance shown with a queue. One entry per thing a person can do.
 *
 * Declared as type ALIASES rather than interfaces on purpose: TypeScript gives
 * an alias of an all-string object an implicit index signature and an interface
 * none, so only the alias form is assignable to `Record<string, string>`. A UI
 * renders these by iterating them — it shows every option the server sent
 * rather than naming the ones it knows about, so an option added here appears
 * without the UI being changed, instead of being silently dropped.
 */
export type FailureGuidance = {
  readonly retry: string;
  readonly accept: string;
  readonly doNothing: string;
};

/**
 * Guidance shown with the move queue.
 *
 * `apply` is the destructive one and is OPTIONAL, because it exists only for
 * the moves that are relocations — see `mayOfferRelocationApply`. A queue with
 * no relocation in it must not advertise an action none of its rows can offer.
 */
export type MoveGuidance = {
  readonly keep: string;
  readonly apply?: string;
  readonly byHand: string;
  readonly doNothing: string;
};

/** Guidance shown with the deletion queue. `apply` is the destructive one. */
export type DeletionGuidance = {
  readonly keep: string;
  readonly apply: string;
  readonly byHand: string;
  readonly doNothing: string;
};

/**
 * Items that could not be migrated.
 *
 * Split rather than left for the reader to filter, because the two halves are
 * different situations: `retrying` is still being worked on by the tool and
 * wants nobody's attention; `needsDecision` has run out of attempts and will
 * never move again until a person says something.
 */
export interface FailuresQueue extends QueueEnvelope {
  readonly needsDecision: readonly ItemFailure[];
  readonly retrying: readonly ItemFailure[];
  readonly howToResolve: FailureGuidance;
  /**
   * The kind of the migration's source (workplan 0150 D9): the source
   * connection's `kind` on managed, the mapping's `source.type` on the
   * appliance. Both say `dropbox` for Dropbox, and that is the one value the
   * page reads. A remedy is chosen by category, and for `policy_refused` by
   * source as well, since Drive's names a setting a Dropbox migration does
   * not have. Absent from a server that predates it, and the page then reads
   * the category alone, as before.
   */
  readonly sourceKind?: string;
  /**
   * The kind of the migration's destination (workplan 0160, T2b), read as
   * `sourceKind` is: the target connection's `kind` on managed, the mapping's
   * `target.type` on the appliance. `cirrux` is the value the page reads: a
   * Cirrux account's `format_refused` is a name Cirrux will not store, and
   * its files' `auth_expired` is renewed with *Connect Cirrux Drive*. Absent
   * from a server that predates it, and the page reads the category alone.
   */
  readonly targetKind?: string;
  /**
   * The provider's text and the items' names are kept from this page
   * (ADR-0035 decision 5, the owner's option C of 2026-10-03): the account was
   * connected by the person being migrated, through their own grant, so the
   * text can name THEIR folders and files, which their organisation's
   * promise says it cannot read. Each row then carries its category, its
   * domain and its attempts, with `lastError` empty and no `displayName` or
   * `collection`; support reads the full row by its `naturalKeyHash`. Absent
   * when the organisation connected the account itself.
   */
  readonly textWithheld?: true;
}

/**
 * Items the source has relocated since we copied them.
 *
 * Nothing here has been acted on. Whether anything CAN be depends on the row:
 * a move that kept the item's natural key — every mail and calendar move — is
 * report-only, because making the target follow it would mean deleting the copy
 * where it sits, which hard rule 2 forbids. A RELOCATION, where the key changed
 * and the same file is already on the target under the new one, can be
 * applied (ADR-0030): removing the old copy there loses nothing.
 */
export interface MovesQueue extends QueueEnvelope {
  /**
   * The data types past their cutover, whose old account no longer decides
   * what exists (`dataTypesPastCutover`, 2026-10-05). An apply on a move of
   * one of them is refused (`after_cutover`), so a screen offers none
   * (`mayOfferRelocationApply`). Empty while every data type still follows
   * the old system, and again after a rollback.
   */
  readonly afterCutover: readonly DiscoveryDomain[];
  readonly open: readonly ItemMove[];
  readonly acknowledged: readonly ItemMove[];
  /** The last press for all old copies at once, and how far it is (0058 T31). Absent where nobody pressed it. */
  readonly oldCopies?: OldCopiesOrder;
  readonly whatThisMeans: string;
  readonly howToResolve: MoveGuidance;
}

/**
 * Items the source no longer has, which the target still holds.
 *
 * `watching` is the not-yet-confirmed tail: shown so the queue is not a black
 * box, never actionable. Only `confirmed` items may be decided about, and only
 * those with positive evidence may be applied — see `DeletionEvidence` and
 * ADR-0024.
 */
export interface DeletionsQueue extends QueueEnvelope {
  /**
   * The data types past their cutover (`dataTypesPastCutover`, 2026-10-05):
   * an apply on a deletion of one of them is refused (`after_cutover`), so a
   * screen offers none (`mayOfferApply`). See `MovesQueue.afterCutover`.
   */
  readonly afterCutover: readonly DiscoveryDomain[];
  readonly confirmed: readonly ItemDeletion[];
  readonly watching: readonly ItemDeletion[];
  readonly acknowledged: readonly ItemDeletion[];
  readonly whatThisMeans: string;
  readonly howToResolve: DeletionGuidance;
  /**
   * Copies an earlier export policy left on the target (workplan 0042 T8 (b),
   * second half), shown beside the deletions and counted as none of them:
   * nothing was deleted at the source. `waiting` for the owner to keep, `kept`
   * once they have. See `EarlierExport`.
   */
  readonly earlierExports: {
    readonly waiting: readonly EarlierExport[];
    readonly kept: readonly EarlierExport[];
  };
}

/**
 * Every queue endpoint answers with one entry per configured mapping, keyed by
 * the operator's own mapping id.
 *
 * An object rather than an array because that is what ships today and the e2e
 * gates index into it by id; also because the id is the thing an operator knows
 * from their own config file, so a map reads more naturally than a find().
 */
export type ByMapping<T> = Readonly<Record<string, T>>;

export type FailuresResponse = ByMapping<FailuresQueue>;
export type MovesResponse = ByMapping<MovesQueue>;
export type DeletionsResponse = ByMapping<DeletionsQueue>;

/**
 * Per-domain progress for one mapping.
 *
 * `itemsRetrying` and `itemsNeedingDecision` are on the STATUS payload, not
 * only on `/failures`, because status is what anyone watching a migration
 * actually polls: a run with items stuck in the queue must not look identical
 * to one with none.
 */
export interface DomainStatusReport {
  readonly domain: MigrationStatus['domain'];
  readonly state: MigrationStatus['state'];
  readonly itemsSynced: number;
  readonly itemsFailed: number;
  readonly bytesTransferred: number;
  readonly lastSyncedAt?: string;
  readonly lastError?: string;
  /**
   * What KIND of failure `lastError` was (workplan 0110 T3). Beside the prose,
   * never instead of it: the prose is precise and the category is the one a
   * customer can act on. Absent when nothing has failed.
   */
  readonly lastErrorCategory?: FailureCategory;
  /**
   * Which side the last failure happened on, when the pass could tell (0094
   * T5, second slice). Absent otherwise — never guessed from the prose.
   */
  readonly failedSide?: FailureSide;
  /**
   * The reference the last failure was recorded under (0129 T1): what the
   * failure line shows and a report carries, so the operator's log row and
   * the customer's words find each other. Absent when nothing has failed.
   */
  readonly lastErrorReference?: string;
  /**
   * The provider's text of the last failure is kept from this page, for the
   * reason `FailuresQueue.textWithheld` gives: the category, the side and the
   * reference above still say what failed and how to find it. Absent when the
   * text is shown, or when nothing failed.
   */
  readonly lastErrorWithheld?: true;
  /**
   * The last pass went on without a folder the source would not list or the
   * destination would not make: `lastError` names it, where it is shown. Such
   * a data type never completes a pass, so this tells it from one that is
   * still copying. Said where the text is withheld too.
   */
  readonly leftOut?: true;
  /**
   * Where the last completed pass spent its time. Absent until a pass
   * completes; never invented as zeros, because zero durations read as
   * "instant" rather than "unknown".
   */
  readonly lastPass?: PassMetrics;
  readonly itemsRetrying: number;
  readonly itemsNeedingDecision: number;
  /**
   * HOW MANY ITEMS WERE LEFT AS THEY ARE (workplan 0124 T2).
   *
   * Everything else on this report is something that happened TO an item: it
   * was copied, it failed, it is being retried, it is waiting on a decision.
   * There was no count for the items we deliberately did not write — the ones
   * hard rule 2 protects — so a migration that adopted four hundred contacts
   * reported four hundred fewer of everything and offered no word for the
   * difference. A total that does not add up, with nothing to read instead.
   *
   * ONE COUNT, covering both rows that wear `status = 'adopted'`: an item the
   * target already held under our natural key, and one we wrote that the
   * customer has since edited. The ledger cannot tell those apart after the
   * fact, so the screen must not claim to — see `countAdoptedByDomain`.
   *
   * OPTIONAL, and the optionality is the point. Absent means nobody counted,
   * which is not zero: `buildDomainStatusReports` is called by five places and
   * a caller that cannot supply the counts must produce a report that says
   * nothing here rather than one claiming none were adopted (hard rule 9).
   */
  readonly itemsAdopted?: number;
  /**
   * What discovery found of this data type: its latest count that succeeded,
   * the *about* in *"18,234 of ~19,000"* (workplan 0154 T2).
   *
   * ABSENT when discovery never ran, or never counted this type, so a page
   * says the total is not known rather than *"of 0"* (hard rule 9). A count
   * kept from before a later error still stands: discovery is a snapshot, and
   * the source keeps changing either way, which is why a page reads it as
   * *about*. See `foundByDomain`.
   */
  readonly itemsFound?: number;
  /** The bytes of that count, when the source has cheap sizes; absent otherwise. */
  readonly bytesFound?: number;
  /**
   * Why this domain stopped on purpose, when it did (migration 0041). Present
   * only while something is holding it up, and never for a failure — a paused
   * domain has nothing wrong with it, which is exactly why it needs saying.
   */
  readonly pausedReason?: PauseReason;
  /**
   * When a pass last touched this domain: the later of
   * `migration_status.updated_at` and the last item a pass recorded.
   *
   * NOT the same claim as `lastSyncedAt`, which is a COMPLETION and is the
   * only honest source for "this domain is up to date as of". Every screen
   * time came from that completion, and the consequence was a first copy that
   * runs for two days reading "never synced" on the migrations list while the
   * counter beside it climbs — a working migration that looks dead, which is
   * the same silence a pause was, one step earlier.
   *
   * The row is written by every state change a pass makes (in progress, paused,
   * completed, failed, skipped), so between the first and the next of those it
   * says when the pass began: a first copy that was copying at that moment
   * read *last active 40 minutes ago* (2026-12-23). An item is recorded as it
   * is copied, so the two together answer "when did we last do something here"
   * and nothing more.
   *
   * Optional in the TYPE and always present in what `buildDomainStatusReports`
   * produces: a status row cannot exist without having been written. The
   * optionality is for the payloads — a report built by a deployment older
   * than this field, which a screen must render without it rather than print
   * `undefined` beside a date.
   */
  readonly lastActiveAt?: string;
  /**
   * Its owner stopped it (workplan 0128 T4, slice 3c): `state` is `stopped`,
   * and the strip says *stopped by you*, whose way back is Resume. Absent for
   * one the mapping file switched off (0125 T7), which the strip says as
   * *switched off*.
   */
  readonly stoppedByOwner?: true;
}

/**
 * ONE DATA TYPE'S STOP, AS THE MIGRATION PAGE OFFERS IT (workplan 0128 T4,
 * slice 3c): the press the stop door accepts now, or none.
 *
 * Made by the door's own rule (`pathStopChoices`, ledger), so the page cannot
 * offer a press the door refuses. Served by both editions: managed on
 * `GET /migrations/{id}` as `stopChoices`, the appliance on `/status` as each
 * mapping's `stops`.
 */
export interface PathStopChoice {
  readonly domain: DiscoveryDomain;
  /** Its owner stopped it. */
  readonly stopped: boolean;
  /** The press the door accepts now: the one that turns it the other way, or none. */
  readonly offer: 'stop' | 'resume' | null;
  /**
   * Why there is no press, where the page must say so. A code, which the
   * page words (the i18n prose boundary): `not_running` for a stopped data
   * type on a migration that does not run, `last_one_copying` for the last
   * one still copying (D5).
   */
  readonly held?: 'not_running' | 'last_one_copying';
}

/**
 * ONE DATA TYPE'S ENDING, AS THE FINISH PAGE OFFERS IT (workplan 0128 T3,
 * T5 slice 7b; the owner's D3 and D8): where it is, and the presses the
 * ending door accepts now.
 *
 * Made by the door's own rule (`pathEndingChoices`, ledger), so the page
 * cannot offer a press the door refuses. End is offered without counting the
 * data type's open failures: the door answers those with a refusal the page
 * can force. Served by both editions: managed on `GET /migrations/{id}` as
 * `endingChoices`, the appliance on `/status` as each mapping's `endings`.
 * Empty while the migration is paused or never started.
 */
export interface PathEndingChoice {
  readonly domain: DiscoveryDomain;
  /**
   * Its phase as the reader believes it: `active` (still before its cutover),
   * `cutover`, `done` (ended) or `continuous` (kept copying).
   */
  readonly phase: string;
  /** Its owner stopped it: it can be ended, and kept only once it is resumed. */
  readonly stopped: boolean;
  /** The presses the door accepts now, of `end` and `keep`. */
  readonly offers: ReadonlyArray<'end' | 'keep'>;
  /**
   * When its grace period ended while it is still in its cutover: nobody
   * chose, it no longer copies, and End or Keep copying is its owner's to
   * press (workplan 0128 D7, T5 slice 7c). Absent otherwise.
   */
  readonly graceEndedAt?: string;
}

/**
 * Build `DomainStatusReport` rows from ledger rows — the ONE place the
 * derivation lives (0033 T5).
 *
 * `MigrationStatus` rows carry the pass state; the two attention counts
 * (`itemsRetrying` / `itemsNeedingDecision`) come from the failure queue, and
 * `completedAt` is renamed to the report's `lastSyncedAt`. The selfhost
 * `/status` builder has done this since 0010; the managed
 * `GET /migrations/{id}` used to serve raw `MigrationStatus` rows instead —
 * so a UI reading `itemsRetrying` off the managed payload silently rendered
 * nothing (`undefined > 0`), an invisible edition split of exactly the kind
 * hard rule 5 forbids. Both editions now call this.
 */
export function buildDomainStatusReports(
  statuses: readonly MigrationStatus[],
  failures: readonly ItemFailure[],
  /**
   * What each domain adopted, from `countAdoptedByDomain` (0124 T2).
   *
   * A THIRD ARGUMENT rather than a field on `MigrationStatus`, because it is
   * not something a pass records about itself — it is a count over the item
   * table, true at read time, and a pass that adopted nothing this time round
   * has not made the earlier adoptions untrue.
   *
   * Omitted entirely, or missing a domain, leaves `itemsAdopted` ABSENT on that
   * row. Defaulting it to zero here would be this file inventing a measurement
   * on behalf of a caller that never took one.
   */
  adopted?: Readonly<Partial<Record<DiscoveryDomain, number>>>,
  /**
   * What discovery found of each data type, from `foundByDomain` (0154 T2).
   * A FOURTH ARGUMENT for the reason `adopted` is the third: it is not
   * something a pass records. Omitted, or missing a domain, leaves
   * `itemsFound` and `bytesFound` absent on that row.
   */
  found?: Readonly<Partial<Record<DiscoveryDomain, FoundCount>>>,
  /**
   * Keep the provider's text from the report (ADR-0035 decision 5): set by the
   * managed migration page for an account a person connected through their own
   * grant. The appliance never sets it: it has no grant links. A sentence of
   * ours ({@link namesNobodysFiles}) is not withheld.
   */
  options?: { readonly withholdProse?: boolean },
): DomainStatusReport[] {
  const withhold = options?.withholdProse === true;
  return statuses.map((s) => {
    const mine = failures.filter((f) => f.domain === s.domain);
    const adoptedHere = adopted?.[s.domain];
    const foundHere = found?.[s.domain];
    return {
      domain: s.domain,
      state: s.state,
      itemsSynced: s.itemsSynced,
      itemsFailed: s.itemsFailed,
      bytesTransferred: s.bytesTransferred,
      itemsRetrying: mine.filter((f) => !f.needsDecision).length,
      itemsNeedingDecision: mine.filter((f) => f.needsDecision).length,
      ...(adoptedHere !== undefined ? { itemsAdopted: adoptedHere } : {}),
      ...(foundHere !== undefined ? { itemsFound: foundHere.items } : {}),
      ...(foundHere?.bytes !== undefined ? { bytesFound: foundHere.bytes } : {}),
      ...(s.completedAt ? { lastSyncedAt: s.completedAt } : {}),
      ...(s.lastError
        ? withhold && !namesNobodysFiles(s.lastError)
          ? { lastErrorWithheld: true as const }
          : { lastError: s.lastError }
        : {}),
      ...(saysOneWasLeftOut(s.lastError) ? { leftOut: true as const } : {}),
      ...(s.lastErrorCategory ? { lastErrorCategory: s.lastErrorCategory } : {}),
      ...(s.failedSide ? { failedSide: s.failedSide } : {}),
      ...(s.lastErrorReference ? { lastErrorReference: s.lastErrorReference } : {}),
      ...(s.lastPassMetrics ? { lastPass: s.lastPassMetrics } : {}),
      ...(s.pausedReason ? { pausedReason: s.pausedReason } : {}),
      lastActiveAt:
        s.lastItemAt !== undefined && Date.parse(s.lastItemAt) > Date.parse(s.updatedAt) ? s.lastItemAt : s.updatedAt,
      ...(s.stoppedByOwner === true ? { stoppedByOwner: true as const } : {}),
    };
  });
}

/**
 * One failure as the owner's queue may show it when the account was connected
 * by the person being migrated (ADR-0035 decision 5, option C): the category,
 * the domain, the attempts and the handle stay; the provider's text and the
 * item's names go, because they can name that person's folders and files.
 * `lastError` is emptied rather than dropped, since the queue's rows type it as
 * always present; `FailuresQueue.textWithheld` says why it is empty. A sentence
 * of ours stays ({@link namesNobodysFiles}).
 */
export function withheldFailure(f: ItemFailure): ItemFailure {
  const { displayName: _name, collection: _collection, ...kept } = f;
  return { ...kept, lastError: namesNobodysFiles(f.lastError) ? f.lastError : '' };
}

/**
 * What stands where an account's own words were left out of a text of ours
 * that quotes them (ADR-0035 decision 5): in a run's log and in the check's
 * technical details, both English and shown as they are.
 */
export const PROVIDER_WORDS_WITHHELD =
  "The provider's own message is not shown: the person connected this account themselves, and it can name their files.";

/** Between the data type and the reason, in the line a pass leaves of one that failed. */
const SYNC_FAILED = ' sync failed: ';

/**
 * One run as the owner's run history may show it when the account was
 * connected by the person being migrated (ADR-0035 decision 5; 2026-12-24).
 *
 * Its times, its counts and our own lines stay. The line of a data type that
 * failed ends in what the provider answered, which can name that person's
 * folders and files, so it is said without that; what kind of failure it was
 * and its reference stand with the data type, higher on the same page. An
 * error line of any other shape is not taken apart, and says only that a step
 * failed. A sentence of ours stays ({@link namesNobodysFiles}).
 */
export function withheldRun(run: RunReport): RunReport {
  return {
    ...run,
    events: run.events.map((event) => {
      if (event.level !== 'error') return event;
      const dataType = DISCOVERY_DOMAINS.find((d) => event.message.startsWith(`${d}${SYNC_FAILED}`));
      const said = dataType === undefined ? event.message : event.message.slice(`${dataType}${SYNC_FAILED}`.length);
      if (namesNobodysFiles(said)) return event;
      return {
        ...event,
        message: `${dataType === undefined ? 'A step of this run failed' : `${dataType} sync failed`}. ${PROVIDER_WORDS_WITHHELD}`,
      };
    }),
  };
}

/**
 * WHAT A PERSON'S ACCOUNT DOES NOT WITHHOLD (workplan 0182 T10; the owner's
 * "3 and 4: yes", 2026-12-02): the sentence a failure filed `fault_on_our_side`
 * keeps (`faultOnOurSide`). It is ours, names no folder and no file, and
 * carries the reference its category's remedy asks the reader to send; kept
 * back, the Failures page's row would show no reference at all. Read from the
 * sentence whole, so any other text is withheld as before.
 */
function namesNobodysFiles(text: string): boolean {
  return referenceInFaultOnOurSide(text) !== undefined;
}

/**
 * Whether the notification channel is on, and if not, why.
 *
 * On the status payload because the alternative is what shipped: a single
 * `log.info` line at boot (0030 T1 promised this would be "said honestly in the
 * UI"; it was said honestly in the logs). An owner who never opens a container
 * log — which is the owner 0030 describes, the one who "checks the UI weekly at
 * best" — has no way to tell "nothing needs my attention" from "the emails were
 * never switched on". Those two look identical from the outside and mean
 * opposite things.
 *
 * The reason travels VERBATIM. `readNotifierConfig` already distinguishes
 * nothing-set (the ordinary default) from half-set (somebody tried and missed a
 * variable, and it names which), and that distinction is the entire value of
 * showing this at all — hard rule 9.
 */
export interface NotificationChannelReport {
  readonly enabled: boolean;
  /**
   * Present only when disabled. The channel's own words, not a paraphrase: a
   * summarised reason is one an operator cannot act on.
   */
  readonly reason?: string;
}

export interface StatusReport {
  readonly status: 'ok';
  /**
   * Absent on payloads built before this field existed, and by callers that
   * have no channel to report — optional rather than defaulted to `false`,
   * because "notifications are off" and "nobody asked" are different claims and
   * only one of them should make an owner go looking for a setting.
   */
  readonly notifications?: NotificationChannelReport;
  readonly mappings: ReadonlyArray<{
    readonly mappingId: string;
    /**
     * Whether this migration is still running.
     *
     * On the status payload because `/status` is what anyone watching a
     * migration polls, and "is this thing still syncing?" is the first question
     * they have. Without it the per-domain states are ambiguous in the one case
     * that matters: a finished migration and a stalled one both show their last
     * completed pass and nothing since.
     */
    readonly migrationStatus: MappingLifecycle;
    /**
     * The mapping's SOURCE type, for the screens that must say something true
     * about the provider rather than about migrations in general.
     *
     * Added because the appliance's confirm page shows ONE scope manifest over
     * every migration on the box, and had no way to tell whose. It showed
     * Microsoft's list to everybody — see `scope-manifest.ts`.
     *
     * Optional: a payload built before this field existed omits it, and a
     * reader must then narrow to what is true of every source rather than
     * guess. Absent is not `'unknown'` and must not be read as one.
     */
    readonly sourceType?: string;
    /**
     * The mapping's DESTINATION type, named as `sourceType` names its source,
     * for the person's page on the appliance (workplan 0153 T8), whose lines
     * draw where each migration goes. Optional for the same reason: absent is
     * "not said", and is not `'unknown'`.
     */
    readonly targetType?: string;
    /**
     * What the operator called this migration in its file
     * (`MappingConfig.name`), when they did. Absent means no name was given:
     * a page then says where it goes rather than show the mapping's id.
     */
    readonly name?: string;
    readonly domains: readonly DomainStatusReport[];
    /**
     * Each data type's stop, as the page offers it (workplan 0128 T4, slice
     * 3c). Optional: a payload built before it omits it, and the page then
     * offers no stop rather than guessing one.
     */
    readonly stops?: readonly PathStopChoice[];
    /**
     * Each data type's ending, as the Finish page offers it (workplan 0128
     * T5, slice 7b). Optional, as `stops` is: a payload built before it omits
     * it, and the page then offers no ending rather than guessing one.
     */
    readonly endings?: readonly PathEndingChoice[];
    /**
     * THE LAST 90 DAYS (workplan 0170 §5.2, §5.4): the same `window` the
     * managed read of a migration carries. Optional, as `stops` is: a payload
     * built before it omits it, and the page then shows no window.
     */
    readonly window?: MigrationWindowView;
    /** A read-back of it has finished, as `MigrationProgressReport.readBack` says it. Absent while none has. */
    readonly readBack?: true;
    /** It is starting over (workplan 0190), as `MigrationProgressReport.startingOver` says it. Absent while it is not. */
    readonly startingOver?: StartingOverStep;
    /** It waits for another migration that starts over, as `MigrationProgressReport.waitsForAnother` says it. Absent while it does not. */
    readonly waitsForAnother?: true;
    /**
     * THE MIGRATION'S TEST MARKER (workplan 0162 T1; ADR-0053), when it is a
     * test: the text an item's own title must contain to be copied
     * (`mailbox_mapping.test_marker`), copied from its organisation when it
     * was made, and never changed. Every page of a test migration says so in
     * a banner, with the marker, and that it cannot be finished; the lists
     * show a *Test* badge; the Finish page offers its data types neither End
     * nor Keep (`pathEndingChoices`).
     *
     * Managed serves it on `GET /migrations/{id}` as `testMarker`, and on each
     * row of `GET /migrations`. The appliance has no test migrations (0162
     * §3: no operator marks one) and never sets it. Absent for every migration
     * that is not a test: absent is "not a test", and never an empty marker.
     */
    readonly testMarker?: string;
  }>;
}

/**
 * What closing a §11.1 drift decision actually DID — the one decision surface
 * whose responses carried no effect sentence (0036 T2; the item queues'
 * `DecisionAccepted.effect` predates it). Rendered verbatim by the UI, like
 * all effect prose: it says what is now true, for the person who just
 * clicked.
 *
 * `resolved` is said only where the answer changed something: a shared
 * address's pattern written back to its group. Every other answer, and a
 * shared address's answer that wrote no pattern, is `recorded`
 * (`decisionResolvedEffect`): a new mailbox's *Noted, I will handle it*
 * starts no migration, and the sentence said it did until 2026-10-18.
 *
 * IN ENGLISH AND IN DUTCH (workplan 0159 §6 item 12). The Dutch lives beside
 * its English, updated together or neither (class 4 of
 * `docs/i18n-prose-boundary.md`). Both editions serve the English as
 * `effect`, as before, and the Dutch beside it as `effectNl`
 * (`decisionEffectFields`); the page says the half in its reader's language.
 * The Dutch is the builder's, for the owner to read.
 */
export const DECISION_EFFECTS = {
  resolved: {
    en: 'Answer recorded. The migration follows it from now on.',
    nl: 'Antwoord vastgelegd. De migratie handelt er vanaf nu naar.',
  },
  recorded: {
    en: 'Answer recorded. Nothing in your migrations changes because of it.',
    nl: 'Antwoord vastgelegd. Er verandert daardoor niets aan uw migraties.',
  },
  dismissed: {
    en: 'Set aside. Nothing was done with it. If things stay as they are, the question may come back.',
    nl: 'Terzijde gelegd. Er is niets mee gedaan. Blijft de situatie zo, dan kan de vraag terugkomen.',
  },
} as const;

/**
 * What a decision on Deletions, Moves or Failures did, said to the person who
 * just pressed it (`DecisionAccepted.effect`, `GroupDecisionAccepted.effect`).
 * Until 2026-11-08 each edition wrote its own copy of these sentences, in
 * English only, and the queues showed them under a Dutch page.
 *
 * IN ENGLISH AND IN DUTCH (workplan 0159 §6 item 18), as `DECISION_EFFECTS`
 * is: the Dutch lives beside its English, updated together or neither (class
 * 4 of `docs/i18n-prose-boundary.md`). Both editions answer from here, through
 * the choosers in `decision-words.ts`: the English as `effect` and the Dutch
 * beside it as `effectNl` (`decisionEffectFields`). The page says the half in
 * its reader's language (`decisionEffectText`). Both halves say *the old
 * account* and *the new account*, *het oude account* and *het nieuwe account*,
 * and *the provider* for what acts there, as the queues' own words do
 * (`QUEUE_GUIDANCE`; workplan 0189 T8, the owner on question 10: *"Account
 * everywhere"*). Until then the English said *the source* and *the target*,
 * and the Dutch *het oude systeem* and *het nieuwe systeem*.
 *
 * `{count}` is how many items a group decision changed. A group of one has
 * its own line, so the Dutch agrees in number; its English is the template's
 * with 1, as it always was.
 */
export const QUEUE_EFFECTS = {
  deletionKept: {
    en:
      'Choice recorded. The copy stays in the new account. This item is not reported again, ' +
      'unless it comes back in the old account and then disappears again.',
    nl:
      'Keuze vastgelegd. De kopie blijft in het nieuwe account staan. Dit item wordt niet ' +
      'meer gemeld, tenzij het in het oude account terugkomt en weer verdwijnt.',
  },
  deletionRemoved: {
    en: 'Removed from the new account for good. Ownpace cannot bring it back.',
    nl: 'Definitief verwijderd in het nieuwe account. Ownpace kan het niet terughalen.',
  },
  deletionRemovedToBin: {
    en:
      "Removed from the new account. It is still in that account's bin, for as long as the " +
      'provider keeps it. Ownpace cannot bring it back, but the provider may still be able to.',
    nl:
      'Verwijderd in het nieuwe account. Het staat daar nog in de prullenbak, zolang die ' +
      'aanbieder het bewaart. Ownpace kan het niet terughalen, maar de nieuwe aanbieder ' +
      'misschien nog wel.',
  },
  moveKept: {
    en:
      'Choice recorded. Nothing changed in the old account or the new account. This move is ' +
      'not reported again, unless the item moves somewhere else again.',
    nl:
      'Keuze vastgelegd. Aan geen van beide kanten is iets veranderd. Deze verplaatsing wordt ' +
      'niet meer gemeld, tenzij het item weer ergens anders heen wordt verplaatst.',
  },
  // Many left as they are with one press (workplan 0164 T6). One item says
  // what its own press says.
  deletionsKept: {
    en:
      'Choice recorded for {count} items. Their copies stay in the new account. They are not ' +
      'reported again, unless one comes back in the old account and then disappears again.',
    nl:
      'Keuze vastgelegd voor {count} items. De kopieën blijven in het nieuwe account staan. Ze ' +
      'worden niet meer gemeld, tenzij er een in het oude account terugkomt en weer verdwijnt.',
  },
  movesKept: {
    en:
      'Choice recorded for {count} items. Nothing changed in the old account or the new ' +
      'account. These moves are not reported again, unless an item moves somewhere else again.',
    nl:
      'Keuze vastgelegd voor {count} items. Aan geen van beide kanten is iets veranderd. Deze ' +
      'verplaatsingen worden niet meer gemeld, tenzij een item weer ergens anders heen wordt ' +
      'verplaatst.',
  },
  keptNone: {
    en: 'Nothing changed. None of these was still waiting for an answer.',
    nl: 'Er is niets veranderd. Geen van deze wachtte nog op een antwoord.',
  },
  oldCopyRemoved: {
    en:
      'The old copy is removed from the new account. The file itself is still there, under ' +
      'the name and folder it got in the old account. That copy was made before this removal ' +
      'and was checked again just now.',
    nl:
      'De oude kopie is verwijderd in het nieuwe account. Het bestand zelf staat er nog, ' +
      'onder de naam en in de map die het in het oude account kreeg. Die kopie is gemaakt ' +
      'vóór deze verwijdering en is zojuist opnieuw gecontroleerd.',
  },
  /** Said after `oldCopyRemoved` when the new system's own bin took the old copy. */
  oldCopyInBin: {
    en: "The old copy is still in the new account's bin, for as long as the provider keeps it.",
    nl: 'De oude kopie staat nog in de prullenbak van het nieuwe account, zolang die aanbieder die bewaart.',
  },
  failureRetried: {
    en:
      'The count of attempts is reset. The next scheduled pass goes through everything again ' +
      'and tries once more.',
    nl:
      'De telling van de pogingen is teruggezet. De volgende geplande ronde doorloopt alles ' +
      'opnieuw en probeert het nog eens.',
  },
  // Where it can be found afterwards: it goes off this queue, and the report
  // names it, or counts it where the names are the person's own (2026-12-30).
  failureAccepted: {
    en:
      'This item is left behind for good. It is not tried again, and the check leaves it out. ' +
      'It stays in the report.',
    nl:
      'Dit item gaat definitief niet mee. Het wordt niet meer opnieuw geprobeerd en telt niet ' +
      'mee bij de verificatie. Het blijft wel in het rapport staan.',
  },
  failuresMatchedNothing: {
    en:
      'Nothing matched, so nothing changed. Check the kind and the words you typed. They are ' +
      'compared exactly as you typed them, not as a pattern.',
    nl:
      'Er paste niets, dus er is niets veranderd. Controleer de soort en de tekst. Wat u ' +
      'typt, wordt precies zo vergeleken, niet als patroon.',
  },
  failuresRetried: {
    en:
      'The count of attempts is reset for {count} items. The next scheduled pass goes through ' +
      'everything again and tries them once more.',
    nl:
      'De telling van de pogingen is teruggezet voor {count} items. De volgende geplande ronde ' +
      'doorloopt alles opnieuw en probeert ze nog eens.',
  },
  failuresRetriedOne: {
    en:
      'The count of attempts is reset for 1 item. The next scheduled pass goes through ' +
      'everything again and tries it once more.',
    nl:
      'De telling van de pogingen is teruggezet voor 1 item. De volgende geplande ronde ' +
      'doorloopt alles opnieuw en probeert het nog eens.',
  },
  failuresAccepted: {
    en:
      '{count} items are left behind for good. They are not tried again, and the check leaves ' +
      'them out. They stay in the report.',
    nl:
      '{count} items gaan definitief niet mee. Ze worden niet meer opnieuw geprobeerd en ' +
      'tellen niet mee bij de verificatie. Ze blijven wel in het rapport staan.',
  },
  failuresAcceptedOne: {
    en:
      '1 item is left behind for good. It is not tried again, and the check leaves it out. ' +
      'It stays in the report.',
    nl:
      '1 item gaat definitief niet mee. Het wordt niet meer opnieuw geprobeerd en telt niet ' +
      'mee bij de verificatie. Het blijft wel in het rapport staan.',
  },
} as const;

/** The decisions an owner can make, across all three queues. */
export type OperatingAction = 'keep' | 'apply' | 'retry' | 'accept';

/**
 * WHICH FAILURES a group decision is for, and it must NARROW.
 *
 * A connector bug parks items by the dozen and its fix parks nothing, but
 * parking does not clear itself — so after the fix every item the old code
 * exhausted is still parked for a defect that no longer exists. Live
 * 2026-09-11: 82 files behind one non-recursive MKCOL, and the only routes out
 * were 82 button presses or SQL against the ledger.
 *
 * Every field is optional and the route refuses a request that sets NONE.
 * The reason is not safety in the destructive sense — a retry writes nothing to
 * anybody's account — it is that the same queue holds policy refusals, which
 * re-park the moment they are seen again. "Retry everything" therefore costs a
 * refetch per undecidable item and changes nothing about them, which is not
 * what the person pressing it meant.
 *
 * `errorContains` is a LITERAL substring, never a pattern: `%` and `_` in the
 * needle match themselves. `(50%).pdf` came out of a real filename.
 */
export interface FailureGroupMatch {
  readonly domain?: DiscoveryDomain;
  /**
   * The failure CATEGORY, which is the product's own grouping vocabulary.
   *
   * Added 2026-09-17 on the owner's ask: *"why now detail groups that share
   * sumilarities and offer those to pick from to do bulk actions?"* Typing a
   * substring is how a person describes a group they have already worked out
   * for themselves; a category is one the rows announce. Every failed row has
   * carried one since migration 0049, and the screen already prints its
   * sentence per row, so grouping by it names something the reader can see.
   *
   * Matched EXACTLY, and only against a recorded value. A row whose category is
   * NULL — every row written before 0049 — is reached by no category match at
   * all, which is why the screen offers no bulk press for that group rather
   * than quietly widening one to the whole domain.
   */
  readonly category?: FailureCategory;
  readonly errorContains?: string;
  /**
   * The rows themselves, by key: 1 to `KEPT_AT_ONCE` of them (workplan 0164
   * T6). What *Migrate without all of these* sends, for the rows that stood
   * there when it was pressed: one that failed since was not among them.
   */
  readonly naturalKeyHashes?: readonly string[];
}

/**
 * A group decision that was carried out, and the COUNT it changed.
 *
 * A count rather than a boolean, and the count of rows actually updated rather
 * than of rows asked for: a surface that cannot say how many items it just put
 * back in front of the loop is reporting an intention.
 */
export interface GroupDecisionAccepted {
  readonly status: 'ok';
  readonly action: Extract<OperatingAction, 'retry' | 'accept'>;
  readonly matched: number;
  /** What it was for, but for the keys, which whoever sent them has. */
  readonly match: Omit<FailureGroupMatch, 'naturalKeyHashes'>;
  /** What the press did, in English (`failureGroupEffect`). */
  readonly effect: string;
  /** `effect` in Dutch (workplan 0159 §6 item 18). */
  readonly effectNl: string;
}

/**
 * A decision that was carried out.
 *
 * `effect` is written to be read verbatim by the person who just clicked, and
 * says what is now true rather than what the tool did — "the target keeps its
 * copy", not "acknowledgedAt was set". Its Dutch travels beside it as
 * `effectNl`, both from `QUEUE_EFFECTS` (workplan 0159 §6 item 18); a page
 * shows the half in its reader's language. An appliance from before the
 * Dutch sends `effect` alone.
 */
export interface DecisionAccepted {
  readonly status: 'ok';
  readonly action: OperatingAction;
  readonly naturalKeyHash: string;
  readonly effect: string;
  readonly effectNl: string;
  /**
   * For `apply` only: whether the target's own bin still holds the removed
   * item. The difference between a recoverable removal and a final one, so it
   * is reported rather than inferred from the target type.
   */
  readonly kind?: 'binned' | 'purged';
}

/**
 * A decision that was refused, or had nothing to act on.
 *
 * Both editions say why in `message`, and its Dutch as `messageNl` where they
 * have one, beside a code in `error`: the managed API since workplan 0182 T3,
 * the appliance since T4, whose `hint`, which explained an absence, now ends
 * its `message`. The old sentence fields, `reason` and `reasonNl`, are
 * answered by no door and read by no page since 0182 T7.
 */
export interface DecisionRefused {
  readonly error: string;
  /** The sentence, as both editions say it (0182 T3, T4). */
  readonly message?: string;
  /** `message` in Dutch, where the server has it. */
  readonly messageNl?: string;
}

export type DecisionOutcome = DecisionAccepted | DecisionRefused;

/** Narrowing helper, so consumers do not each invent their own `'status' in x`. */
export function decisionSucceeded(outcome: DecisionOutcome): outcome is DecisionAccepted {
  return (outcome as DecisionAccepted).status === 'ok';
}

/**
 * The §20 verification gate's answer, per mapping.
 *
 * **Running this costs something.** It counts and samples the TARGET, so it is
 * a request that goes out over the network for every enabled domain — not a
 * status read. A UI must therefore make it an explicit action rather than
 * something that happens because somebody opened a page, and must not poll it.
 */
export type VerifyResponse = ByMapping<VerificationResult>;

/**
 * A verification run's lifecycle, for the start + poll pair (workplan 0017 T0).
 *
 * The synchronous `GET /verify` above holds an HTTP request open for as long
 * as the scan takes — minutes, against every enabled domain's target. That
 * works on the appliance and is impossible for the managed edition, where
 * target I/O belongs to the worker and no request thread may hold connector
 * credentials for minutes. So both editions converge on this instead:
 * `POST /verify/start` begins the work, `GET /verify/report` says where it is,
 * and the report is one of exactly four states.
 *
 * `never-run` is a true statement, not a default to paper over: the appliance
 * holds its last report in memory, so a restart honestly forgets it (re-running
 * is cheap next to a migration); managed persists a row and remembers, but for
 * a check whose process was killed, which reads so once no job can still be at
 * it (2026-12-23). The asymmetry is deliberate and documented rather than
 * hidden.
 *
 * `failed` means the run itself did not complete — the scan crashed, not "the
 * data did not match". A domain that could not be read is a NOT_VERIFIABLE
 * status inside a `done` report; conflating the two would let an infrastructure
 * error read as a clean bill of health, or a real mismatch read as a hiccup
 * (hard rule 9 either way).
 */
export type VerificationRunReport =
  | { readonly state: 'never-run' }
  | { readonly state: 'running'; readonly startedAt: string }
  | {
      readonly state: 'done';
      readonly startedAt: string;
      readonly finishedAt: string;
      readonly report: VerifyResponse;
    }
  | { readonly state: 'failed'; readonly startedAt: string; readonly error: string };

/**
 * What `POST /verify/start` answers.
 *
 * `started: false` is not an error — it means a run was already under way and
 * this request joined it, the same idempotent-action shape as `POST .../start`'s
 * `activated: false`. The report is included either way so a client can begin
 * polling from what it already has.
 */
export interface VerifyStartResponse {
  readonly started: boolean;
  readonly report: VerificationRunReport;
}

/**
 * One `apply` request's lifecycle in the managed edition (workplan 0017 T4).
 *
 * The route answers the LEDGER-side gates synchronously — a refusal is an
 * answer to the operator's question and comes back on the request they made,
 * as 403/404 with the same code and reason the appliance uses. What cannot be
 * answered from a request thread is the target's half: whether it can remove
 * at all, and whether the owner has edited our copy (checked at the moment of
 * removal, where the ETag is). Those land here, on the receipt the job owns.
 *
 * `none` is for the poll endpoint: nothing was ever queued for this item.
 * `refused` here is not a transport failure and not a crash — it is one of
 * the destructive path's own gates saying no, with the code a UI can switch
 * on and the sentence an operator reads verbatim. `failed` is the job itself
 * crashing, reason attached (hard rule 9). The appliance answers all of this
 * synchronously and never produces a receipt.
 */
export type ApplyReceipt =
  | { readonly state: 'none' }
  | { readonly state: 'queued'; readonly requestedAt: string }
  | {
      readonly state: 'applied';
      readonly requestedAt: string;
      readonly finishedAt: string;
      /** How final the removal was: `binned` targets may still hold a copy. */
      readonly kind: string;
    }
  | {
      readonly state: 'refused';
      readonly requestedAt: string;
      readonly finishedAt: string;
      /** The stable refusal code (`@openmig/core`'s `ApplyRefusal`). */
      readonly code: string;
      readonly reason: string;
    }
  | {
      readonly state: 'failed';
      readonly requestedAt: string;
      readonly finishedAt: string;
      readonly error: string;
    };

/**
 * Every code `applyDeletion` and its siblings in `@openmig/core` refuse with
 * (`ApplyRefusal`), as data a screen can test a refusal against (workplan 0164
 * T3). A 403 or 404 whose `error` is one of these is a gate saying no, and
 * nothing was removed; `removed_not_recorded` and `removed_record_pending`
 * come as a 500 and mean the copy is gone. Anything else an apply answers (a
 * fault, a hold, a 502, a code nobody wrote here) is not a refusal: what
 * happened is not known.
 * `packages/core/src/a-refusal-code-the-page-knows.unit.test.ts` holds this
 * list equal to `ApplyRefusal`, so a code added in core is added here too.
 */
export const APPLY_REFUSAL_CODES = [
  'target_cannot_remove',
  'not_found',
  'not_confirmed',
  'weak_evidence',
  'not_ours',
  'already_applied',
  'after_cutover',
  'edited_on_target',
  'version_unknown',
  'kept_for_guests',
  'another_migrations_too',
  'mass_deletion_suspected',
  'mass_relocation_suspected',
  'already_kept',
  'not_relocated',
  'relocation_unconfirmed',
  'target_cannot_confirm',
  'removed_not_recorded',
  'removed_record_pending',
] as const;

/** One of `APPLY_REFUSAL_CODES`. */
export type ApplyRefusalCode = (typeof APPLY_REFUSAL_CODES)[number];

/**
 * What the managed `POST .../deletions/{hash}/apply` answers when the removal
 * is PERMITTED. (A refusal never gets this far — it is a 403/404 on the spot.)
 * `queued: false` means a receipt for this item was already open and this
 * request joined it — the idempotent-action shape again.
 */
export interface ApplyQueuedResponse {
  readonly queued: boolean;
  readonly receipt: ApplyReceipt;
}

/**
 * The one switch left on the destructive path, readable in both editions
 * (workplan 0019 T3; ADR-0031).
 *
 * `GET .../apply-deletions` answers this in both editions so the same screen
 * renders the same fact. What differs is who OWNS the value, and `source` says
 * so honestly:
 *
 *  - `'mapping'` — the managed mapping row; an owner changes it via
 *    `PATCH .../apply-deletions` with `{ autoApplyRelocations: boolean }`.
 *  - `'config'` — the appliance's mapping config file. No API mutates it: the
 *    file IS the appliance's configuration surface, and a PATCH there answers
 *    405 naming the file instead of pretending.
 *
 * DELETING BY HAND HAS NO SWITCH (alpha.21; ADR-0024's amendment of
 * 2026-11-25, workplan 0173). Until then this also carried
 * `allowApplyDeletions`, ADR-0024's gate 1, off by default. The owner removed
 * it: every delete is two presses on the page already, and the switch checked
 * nothing about which item may go. The appliance still parses the key, so an
 * old file loads; nothing reads it but a warning at start.
 * `packages/shared/src/deleting-by-hand-needs-no-switch.unit.test.ts` keeps it
 * gone.
 */
export interface ApplyDeletionsFlag {
  /**
   * ADR-0031 (accepted 2026-08-16): apply open RELOCATIONS unattended at the
   * end of each file pass. Default false, owner only, its own switch since
   * 2026-11-25 (it used to extend `allowApplyDeletions`). Deletions never
   * auto-apply.
   */
  readonly autoApplyRelocations: boolean;
  readonly source: 'mapping' | 'config';
}

/**
 * What a delete by hand does, shown ABOVE the rows that offer one (0019 T3;
 * workplan 0173 T1).
 *
 * Until alpha.21 this stood in front of the switch that turned deleting by
 * hand on (as `APPLY_FLAG_WARNING`). The switch is gone (ADR-0024, 2026-11-25),
 * and these facts are now read where the press is made, not once, earlier.
 *
 * Shared prose, like the queue guidance: the sentence somebody reads before
 * the only destructive capability must not drift between editions.
 *
 * WHAT IT SAYS ABOUT AN EDITED COPY IS PER DATA TYPE, because the code's
 * answer is (workplan 0144 T4, 0149 T6). Files, calendar entries and contacts
 * are refused when the new system reports the copy changed, and refused when
 * that cannot be checked (0149 T3: no recorded version, no removal). Mail is
 * not checked: JMAP gives a message no version, and IMAP's UIDVALIDITY tells a
 * recreated mailbox, not an edited message. This used to list *"never a copy
 * somebody has since edited"* among the gates every removal passes, which was
 * never so for mail. `scripts/a-warning-the-check-keeps.unit.test.ts` reads
 * every writer's `removeItem` and fails until both languages name the data
 * types the way the writers treat them.
 */
export const DELETE_BY_HAND_WARNING =
  'Here you can delete copies in the new account, one by one or as a list: the ' +
  'copy of something deleted in the old account, or the old copy of a file ' +
  'moved there. Every delete asks you to confirm it first. The only other way ' +
  'in which Ownpace deletes anything is Start over, on the page of a ' +
  'migration. Every removal here ' +
  'still has to pass every gate: Ownpace must know for certain that the item ' +
  'was deleted or moved in the old account (only missing is never enough), ' +
  'Ownpace must have written the copy itself, and nothing is removed while an ' +
  'unusually large part of one data type is waiting to be deleted at once. A ' +
  'file, calendar entry or contact is also not removed if someone has changed ' +
  'it in the new account since Ownpace wrote it, or when that cannot be checked. ' +
  'Mail is not checked for changes: an email Ownpace wrote can be removed even ' +
  'if someone has changed it in the new account since.';

/**
 * The same warning in Dutch (ADR-0013, workplan 0024). It lives HERE, beside
 * its English source, for the same reason the English lives here at all
 * (ADR-0026): prose in front of the destructive path must have one source of
 * truth — a translation kept in a web-app dictionary would drift from the
 * sentence it translates without anything noticing. Update BOTH or neither.
 */
export const DELETE_BY_HAND_WARNING_NL =
  'Hier kunt u kopieën in het nieuwe account verwijderen, een voor een of als ' +
  'lijst: de kopie van iets dat in het oude account is verwijderd, of de oude ' +
  'kopie van een bestand dat daar is verplaatst. Elke verwijdering vraagt u ' +
  'eerst om een bevestiging. De enige andere manier waarop Ownpace iets ' +
  'verwijdert, is Begin opnieuw, op de pagina van een migratie. Elke ' +
  'verwijdering hier moet nog steeds elke controle ' +
  'doorstaan: Ownpace moet zeker weten dat het item in het oude account is ' +
  'verwijderd of verplaatst (alleen ontbreken is nooit genoeg), Ownpace moet ' +
  'de kopie zelf hebben geschreven, en er wordt niets verwijderd zolang een ' +
  'ongewoon groot deel van één soort gegevens tegelijk op verwijderen wacht. ' +
  'Een bestand, agenda-item of contact wordt bovendien niet verwijderd als ' +
  'iemand het sindsdien in het nieuwe account heeft gewijzigd, of als dat niet ' +
  'kan worden gecontroleerd. E-mail wordt daar niet op gecontroleerd: een ' +
  'e-mail die Ownpace schreef, kan worden verwijderd, ook als iemand die ' +
  'sindsdien in het nieuwe account heeft gewijzigd.';

/**
 * A migration that has been ended.
 *
 * Finishing stops the shadow sync: the mapping is no longer scheduled, so
 * copying stops and so does drift, deletion and move reporting. It changes
 * NOTHING on either side — it is a statement about what the tool does next, not
 * an action on anyone's data — which is why this is not a `DecisionOutcome`
 * even though it looks like one.
 */
export interface FinishAccepted {
  readonly status: 'ok';
  readonly action: 'finish';
  readonly mappingId?: string;
  /** True when the migration was already finished; nothing was done. */
  readonly alreadyDone?: boolean;
  /**
   * Items that could not be migrated and were knowingly left behind.
   *
   * Present only when the operator forced past the failure queue. On the record
   * deliberately: this is the number that says what the customer did not get.
   */
  readonly leftUnmigrated?: number;
  readonly effect: string;
  readonly ifYouNeedToResume?: string;
}

/**
 * A refusal to finish.
 *
 * The one thing that blocks finishing is UNRESOLVED FAILURES — items that could
 * not be copied and are no longer being retried. Finishing over them silently
 * converts "we are still working on this" into "this is what you got", which is
 * the quiet data loss §11.2's decision queue exists to prevent. The operator can
 * still proceed with `?force=true`, but has to say so.
 */
export interface FinishRefused {
  readonly error: string;
  readonly hint?: string;
  /** Stable machine discriminant (0038 T1) — 'unresolved_failures' is the
   *  only refusal `force` can satisfy; a UI must not offer force on others. */
  readonly code?: FinishRefuseCode;
}

export type FinishOutcome = FinishAccepted | FinishRefused;

export function finishSucceeded(outcome: FinishOutcome): outcome is FinishAccepted {
  return (outcome as FinishAccepted).status === 'ok';
}

/**
 * The sentence a finished migration shows above its queues.
 *
 * Shared so both editions close reporting with the same words — a mapping that
 * reads "still outstanding" in one edition and "kept as a record" in the other
 * would be describing the same rows two different ways.
 */
export const REPORTING_CLOSED =
  'This migration is finished, so nothing here is still being watched. ' +
  'Anything listed was outstanding when it ended and is kept as a record.';

export const FAILURE_GUIDANCE: FailureGuidance = {
  retry:
    `POST /mappings/{mappingId}/failures/{naturalKeyHash}/retry — the cause is ` +
    `fixed; try again on the next pass. Also clears this mapping's cursors so the ` +
    `item is certain to be listed again.`,
  accept:
    `POST /mappings/{mappingId}/failures/{naturalKeyHash}/accept — migrate ` +
    `without it. Permanent: the item stops being retried and stops counting as ` +
    `missing at the verification gate.`,
  doNothing:
    `Items under "retrying" need no action — they are attempted again on every ` +
    `pass until ${MAX_ITEM_ATTEMPTS} attempts, then move to "needsDecision".`,
};

export const MOVES_MEANING =
  'The item is on the target under "from". The source now lists it under "to". ' +
  'Nothing was written, copied or deleted on either side. Where `toNaturalKeyHash` ' +
  'is present the item was RELOCATED — a file moved or renamed, so its key changed ' +
  'and it has already been copied to the target under the new one; ' +
  'those are the rows an `apply` can finish.';

export const MOVE_GUIDANCE: MoveGuidance = {
  keep:
    `POST /mappings/{mappingId}/moves/{naturalKeyHash}/keep — the target's layout ` +
    `is fine as it is; stop reporting this one. Reversible only in the sense that ` +
    `moving the item somewhere else again reopens it.`,
  // WHAT IT DOES, AND NOTHING ABOUT EDITIONS. This said "APPLIANCE ONLY so
  // far" and sent a managed customer to remove the old copy by hand, from
  // 2026-08-16, when managed gained the route (workplan 0042 T2), until
  // 2026-09-23, on the one screen that also offered them the Apply button.
  // Its first fix said both editions serve it, which is true and of no use to
  // the person pressing it. The owner: "Why would a user care? They just want
  // to use the move function or check what it is." So it says what Apply
  // does, and parity stays the code's business (hard rule 5).
  apply:
    `POST /mappings/{mappingId}/moves/{naturalKeyHash}/apply — RELOCATIONS ONLY, and it ` +
    `REMOVES the target's old copy. Allowed where the same operation on a ` +
    `deletion would not be, for one reason: the same bytes are already on the ` +
    `target under the key the source moved the item to, written by this migration, ` +
    `and that is re-checked at the moment of removal. Where the bytes do not say it, ` +
    `because the file changed since or its export differs, it is the same file instead, ` +
    `recognised by the number its provider gave it. Refused for a copy somebody has edited on the ` +
    `target, for one this migration did not write, while the mass-deletion breaker is up (ADR-0030), and ` +
    `for a data type past its cutover, whose old account no longer decides what ` +
    `exists (until a rollback). ` +
    `The result says how it ended: removed, refused with the reason, or failed ` +
    `with the error. ` +
    `POST /mappings/{mappingId}/moves/old-copies orders it for every row with \`sameFile\` at once, with ` +
    `\`count\`, how many there are, and \`upTo\`, the latest \`recordedAt\` among them: both copies are this ` +
    `migration's, with one number in the old account and the same content. The next passes carry it out, each through the ` +
    `same checks. GET there says how far it is, and POST …/old-copies/stop ends it.`,
  byHand:
    'To make the target match without using apply, move or delete the item there ' +
    'yourself in the new account, then keep. This tool never removes anything ' +
    'from a target without an explicit decision of its owner (hard rule 2).',
  doNothing:
    'A move that is put back on the source disappears from this list by itself on ' +
    'the next pass.',
};

export const DELETIONS_MEANING =
  'The item is on the target and the owner has deleted it on the source. Nothing ' +
  'has been removed from either side. Read `evidence` to see how we know: ' +
  '"reported" means the source itself told us the object was gone; "trashed" means ' +
  "we found it sitting in the owner's Deleted Items; both are believed at once. " +
  `"inferred" means it stopped appearing in ${DELETION_CONFIRMATIONS} or more ` +
  'consecutive complete scans, which is a strong suspicion rather than a fact.';

export const DELETION_GUIDANCE: DeletionGuidance = {
  keep:
    `POST /mappings/{mappingId}/deletions/{naturalKeyHash}/keep — you are happy ` +
    `for the new account to keep its copy; stop reporting this one. This is the ` +
    `usual answer: the target becoming a fuller archive than the shrinking source ` +
    `is a feature, not a fault.`,
  apply:
    `POST /mappings/{mappingId}/deletions/{naturalKeyHash}/apply — remove the ` +
    `target's copy too, following the source. A DESTRUCTIVE ACTION: with the old ` +
    `copy of a file that moved (Moves) and starting over (…/start-over) one of the ` +
    `three that remove anything from a target. Nothing has to be turned on for it: refused for "inferred" ` +
    `evidence (an absence is never enough, however many passes it repeats), refused for a file, calendar entry or contact ` +
    `somebody has since edited on the target, or whose version cannot be checked ` +
    `(mail is not checked for edits), refused altogether while an unusual share of the domain looks ` +
    `pending deletion at once (the mass-deletion breaker), and refused for a data ` +
    `type past its cutover, whose old account no longer decides what exists (until ` +
    `a rollback). See the runbook before using this.`,
  byHand:
    'To remove it from the target yourself instead, delete it there, then keep. ' +
    'This tool never deletes on a target unless its owner had it do so, with one ' +
    'of those three (hard rule 2).',
  doNothing:
    'An item that reappears on the source drops off this list by itself: its ' +
    'count resets — a run of absences has to be consecutive to mean anything — and ' +
    'so does any report or bin sighting, because an item can be deleted and ' +
    'restored, or dragged back out of Deleted Items.',
};

/**
 * The Deletions queue's earlier exports, split the one way both editions
 * split them: waiting for the owner, and kept (0042 T8 (b), second half).
 */
export function earlierExportsQueue(all: readonly EarlierExport[]): DeletionsQueue['earlierExports'] {
  return {
    waiting: all.filter((e) => e.acknowledgedAt === undefined),
    kept: all.filter((e) => e.acknowledgedAt !== undefined),
  };
}

/**
 * Whether this item may be put in front of an `apply` button at all.
 *
 * The evidence gate from ADR-0024, exported so the UI does not re-derive it and
 * get it subtly wrong. This is a NECESSARY condition and not a sufficient one:
 * `applyDeletion` on the server enforces the rest (mapping opt-in, an untouched
 * target copy, the mass-deletion breaker) and is the only thing that decides.
 * A UI using this to decide what to SHOW is correct; a UI using it to predict
 * that a click will succeed is not.
 */
export function mayOfferApply(deletion: ItemDeletion, afterCutover: readonly DiscoveryDomain[]): boolean {
  // AFTER CUTOVER, NONE (2026-10-05). The old system no longer decides what
  // exists, so the server refuses (`after_cutover`); a button refused every
  // time is one people try to make work. The owner, asked whether such a
  // press should be refused: "Refuse after cutover (Recommended)". REQUIRED,
  // the queue's own `afterCutover`: a screen that cannot say must not compile.
  if (afterCutover.includes(deletion.domain)) return false;
  return deletion.confirmed && deletion.evidence !== 'inferred';
}

/**
 * Whether this MOVE may be put in front of an `apply` button at all (ADR-0030).
 *
 * The relocation gate, exported for the same reason `mayOfferApply` is: so the
 * UI does not re-derive it and get it subtly wrong. A move with no
 * `toNaturalKeyHash` kept its natural key — every mail and calendar move, and
 * every file move recorded before migration 0009 — and there is no new copy to
 * point at, so nothing may be removed on its account.
 *
 * NECESSARY, not sufficient: `applyRelocation` on the server enforces the rest
 * (the mapping's opt-in, that the arrival is really on the target with matching
 * content, ownership, the ETag, the breaker) and is the only thing that decides.
 *
 * THE ACKNOWLEDGEMENT CLAUSE IS PART OF THAT CONTRACT, not a UI nicety. It is
 * here because a move somebody already answered with `keep` must not be offered
 * the opposite answer — and this sentence was false for a while: the server
 * accepted an apply on a kept move, so the only thing between a recorded
 * decision and a destroyed copy was a button that happened not to render.
 * `applyRelocation` now refuses with `already_kept`, and the ledger's own
 * conditional UPDATE refuses it too, which is what settles it when two people
 * answer at once.
 */
export function mayOfferRelocationApply(move: ItemMove, afterCutover: readonly DiscoveryDomain[]): boolean {
  // After cutover, none: see `mayOfferApply` (2026-10-05).
  if (afterCutover.includes(move.domain)) return false;
  return move.toNaturalKeyHash !== undefined && move.acknowledgedAt === undefined;
}

// ---------------------------------------------------------------------------
// Run history (workplan 0026 T3 row 23 — the runs panel).
// ---------------------------------------------------------------------------

/**
 * One entry from a run's append-only event log, as the wire carries it.
 *
 * `message` is server prose and renders VERBATIM (the i18n prose boundary:
 * translate the frame, never the finding) — it is where "email sync failed:
 * JMAP target password/token not found …" lives, and rewording it is how an
 * operator ends up debugging a paraphrase.
 */
export interface RunEventReport {
  readonly level: 'debug' | 'info' | 'warn' | 'error';
  readonly message: string;
  readonly at: string;
}

/**
 * One run, as both editions serve it.
 *
 * The shape follows the managed API's original `toApiRun` — `status` collapses
 * the ledger's `queued`→`pending` and `succeeded`→`success` — and now carries
 * the run's events INLINE. That is a decision, not a convenience: the panel
 * exists because a pass whose email domain failed logged `pass complete
 * (0 created)` while the truth sat in run_event rows nobody could see
 * (2026-08-09). A separate per-run detail route was deliberately deleted with
 * it — events either arrive with the list or, history shows, they arrive
 * nowhere.
 */
export interface RunReport {
  readonly id: string;
  readonly mappingId: string | null;
  readonly type: 'full' | 'delta';
  /**
   * The ledger's own word for what this run is — `confirm`, `initial_copy`,
   * `incremental`, and the rest.
   *
   * `type` above collapses every kind into `full` or `delta`, so it cannot
   * answer "which of these runs is the job I started". A screen watching ONE
   * job had to ask "is ANY run open" instead, which is true of a mapping in
   * the continuous lane for ever — and so the watch had to be bounded by a
   * timer that expires while the job is still working.
   *
   * Typed as a string rather than a union because the vocabulary is the
   * LEDGER's (`RunKind`), a layer this package sits under: a second copy here
   * would be a list that drifts. `openapi.yaml` has published it as a string
   * since the endpoint shipped; this is the field finally being served.
   */
  readonly kind: string;
  readonly status: 'pending' | 'running' | 'success' | 'failed' | 'cancelled';
  readonly startedAt: string | null;
  readonly finishedAt: string | null;
  readonly itemsProcessed: number;
  readonly errors: number;
  /**
   * The run was cut off (2026-12-23): its process was killed before it could
   * close this row, so somebody else closed it (`RunStore.closeCutOff`). It
   * reads `failed` with no `finishedAt`, and `itemsProcessed` is what the run
   * had noted, which for a pass is nothing. Absent on every other run.
   */
  readonly cutOff?: true;
  /**
   * One part of a read-back (2026-12-23; `read-back.ts`), on a `confirm` run
   * only. `itemsProcessed` is this run's own; `before` is how many items of the
   * read-back were done when it began, so the two together say how far the
   * read-back is. `continues`: this run stopped in time and a next one reads
   * on, so the read-back is not over though the run is.
   */
  readonly readBack?: { readonly before: number; readonly continues?: true };
  readonly createdAt: string;
  readonly events: ReadonlyArray<RunEventReport>;
  /** True when the events shown are the newest N of more (0036 T3) — silent
   *  truncation reads as "covered everything". Absent when complete. */
  readonly eventsTruncated?: boolean;
}

/** `GET {mappingPath}/runs` — newest first, bounded by the server. */
export interface RunsResponse {
  readonly runs: ReadonlyArray<RunReport>;
  /** True when older runs exist beyond the listed ones (0036 T3). The reader
   *  computes it by over-fetching one — a client cannot distinguish "all 20"
   *  from "20 of 21" on its own, and labelling whenever length === cap would
   *  be the almost-honest this field exists to end. */
  readonly truncated?: boolean;
}

/**
 * Where a confirmation pass is, for the list that polls it (workplan 0117 T2).
 *
 * The same four states `VerificationRunReport` uses, and deliberately so: both
 * are "press a button, watch a job", and a second vocabulary for the same
 * lifecycle is two switch statements that drift.
 *
 * And one more, `stopped`, which only a confirmation reaches (workplan 0139
 * T7): the migration's access ended while the pass ran, so it read nothing
 * more and its run closed `cancelled` (`runConfirmationPass`'s rule 5). The
 * organisation was closed, or the person who gave the access took it back
 * (2026-12-23). Not `failed`, because nothing failed, and not `done`, because
 * it did not finish: the rows it did not reach read `unchecked`. A verification
 * stopped the same way throws the builders' refusal and is `failed` with that
 * sentence as its error, because it has no verdict to show; a confirmation
 * keeps every answer it had, so saying *failed* over them would be a claim
 * about them.
 *
 * And a read-back whose process was killed is `stopped` too (2026-12-23), by a
 * deploy or for want of memory: nothing it read was wrong, and what it read
 * stays. A read-back runs in parts (`read-back.ts`); this is where the whole
 * of it is, since its own beginning, and `running` between two parts as well.
 *
 * **`never-run` is not cosmetic here.** Before any pass, every row's answer is
 * NULL and reads `unchecked` — and after a pass that could not reach the target
 * at all, every row reads `unchecked` too. The rows alone cannot tell those
 * apart, so a screen with no pass state would show an identical page for "we
 * have not looked yet" and "we looked and could not see", on the document
 * somebody deletes their originals from.
 */
export type ConfirmationPassState =
  | { readonly state: 'never-run' }
  | { readonly state: 'running'; readonly startedAt: string }
  | { readonly state: 'done'; readonly startedAt: string; readonly finishedAt: string }
  | {
      readonly state: 'failed';
      readonly startedAt: string;
      readonly finishedAt: string;
      readonly error?: string;
    }
  | {
      readonly state: 'stopped';
      readonly startedAt: string;
      readonly finishedAt: string;
      /**
       * Why it stopped: the organisation was closed, the grant was taken back,
       * or the read-back was cut off (2026-12-23). Cut off, nobody saw it end,
       * and `finishedAt` is the last that is known of it: say when it began.
       */
      readonly because: 'organisation-closed' | 'grant-withdrawn' | 'cut-off';
    };

/**
 * `GET {mappingPath}/confirmed-list` — D10's list, per mapping.
 *
 * > ✅ D10 *"(a): a headline count, every row that is NOT verified, the total
 * > stated, and a full export."*
 *
 * `verified`, `total` and `rows` come from `confirmedList` in
 * `confirmed-list.ts` — the shared shaper, so both editions count the headline
 * the same way and neither assembles it in a template.
 *
 * **This read WALKS the mapping's items**, because the headline is derived
 * rather than stored — that is slice 1's rule and the reason a stale word is
 * not in the database. Counting it in SQL would be a third place that decides
 * what "verified" means, which is precisely what `countsAsVerified` exists to
 * prevent. So this is a page somebody opens, not something to poll every
 * second: a screen watching a pass should poll `GET {mappingPath}/runs`, which
 * reads one row, and re-read this when the run lands.
 *
 * `pausedAt` is the reason the account is only PART checked, when there is one.
 * Without it the honest numbers read as a bad result: `verified 12 of 50 000`
 * with forty-nine thousand `unchecked` rows is alarming, and the fact that
 * explains it — the provider's day is spent, it lifts at 06:00 — would be
 * sitting in a run row nobody reads. §7c's own warning is about a list that
 * misleads by omission, and this is that omission.
 */
export interface ConfirmedListQueue {
  readonly migrationStatus: MappingLifecycle;
  /** The headline. Only `verified` counts — `yours` and `present` do not. */
  readonly verified: number;
  /** Every item in the account, including the ones `rows` does not carry. */
  readonly total: number;
  /**
   * Every row that is NOT verified, up to the server's bound. The working list.
   *
   * With `namesWithheld`, one row for all the items of a data type in one state,
   * and it names none of them: `unnamedRowsOf` says for whom.
   */
  readonly rows: ReadonlyArray<ConfirmedRowView>;
  /**
   * True when `rows` is the first N of more (0036 T3's rule, stated there:
   * *"silent truncation reads as 'covered everything'"*).
   *
   * It is not a rare case. Before any pass has run, NO row is verified, so an
   * account of any size arrives here entirely unverified — the un-run state is
   * the worst case rather than an edge one. The complete account is the export,
   * which is bounded by nothing.
   */
  /**
   * The address table's part of the account (ADR-0055; workplan 0168 T5):
   * its digest now, how many copies carry a change under it, and how many
   * under an older table (never a match): waiting for the next pass or the
   * press, save `unguarded`, which have no version to guard the write and
   * which nothing changes (0168, found on the way), and `left`, whose source
   * changed after the switch and which no press rewrites (ADR-0055 decision
   * 6). Those two keep the old address and are checked as plain copies.
   */
  readonly addressChanges?: {
    readonly digest: string | null;
    readonly changed: number;
    readonly older: number;
    readonly unguarded?: number;
    readonly left?: number;
  };
  readonly truncated?: boolean;
  readonly lastPass: ConfirmationPassState;
  /** Why the last pass stopped early, when it did (0090 T4). */
  readonly pausedAt?: PauseReason;
  /**
   * Every item, counted by state — so the page can account for the ones the
   * headline does not claim (owner, 2026-09-17).
   *
   * `verified` is in here too, and equals the headline: a breakdown that left
   * it out would be a second arithmetic for the screen to add up. What it is
   * FOR is the other seven — six thousand items sitting on the target as
   * `yours`, invisible behind a headline of nought. The reasoning is in
   * `ConfirmedList.byState`, which this passes through unchanged.
   */
  readonly byState: Readonly<Record<RowState, number>>;
  /**
   * Set where the list may name nothing (ADR-0035 decision 5): the person being
   * migrated connected the account themselves, and a row names a message, a
   * file or a contact of theirs. This is the account per data type instead, and
   * what a screen shows; the export of such a migration is these numbers too.
   * Managed only: the appliance has no links that a person connects an account
   * through.
   */
  readonly namesWithheld?: ReadonlyArray<ConfirmedCounts>;
}

/**
 * What `POST {mappingPath}/confirm` answers — `ByMapping`, like the list it
 * feeds (workplan 0117 T2, D7(a)).
 *
 * `started: false` is not an error. It means a pass was already under way for
 * that mapping, or waiting to start, and this request JOINED it — the same
 * idempotent-action shape as `VerifyStartResponse` and `POST .../start`'s
 * `activated: false`. A second pass over the same account would pay for every
 * byte twice to answer a question already being answered. A row left `running`
 * by a process that is gone is not joined: it is closed, and a pass starts
 * (2026-12-23).
 *
 * `runId` is the LEDGER run when one is known, which is when a pass was already
 * running. A pass this call starts has no run row yet — the worker (or the
 * appliance's own task) opens it, because `runConfirmationPass` owns the rule
 * that a run row always closes — so nothing here can hand one back without
 * inventing it. The screen does not need it either: `lastPass` on the list is
 * where a poller reads how far the pass got.
 */
export type ConfirmStartResponse = ByMapping<{
  readonly started: boolean;
  readonly runId?: string;
}>;

/**
 * `GET {mappingPath}/confirmed-list`, in the shape every operating queue takes.
 *
 * `ByMapping<T>` like `/failures`, `/moves`, `/deletions` and `/verify`, and
 * for the reason this file's header gives: the UI is one React app served by
 * both editions, the appliance answers for every mapping in its config
 * directory at one flat URL, and managed answers for the one its path names —
 * *"with a single key, so the UI's `Object.entries()` works unchanged"*.
 *
 * **It was a bare body when it shipped (slice 8), and that was wrong.** The
 * mistake was invisible while only managed served it, because managed's URL
 * already names the mapping; building the appliance's half is what found it,
 * which is this workplan's recurring shape for the fifth time. A bare body
 * would have forced the screen to hold two code paths — exactly the asymmetry
 * ADR-0026 exists to close.
 */
export type ConfirmedListResponse = ByMapping<ConfirmedListQueue>;
