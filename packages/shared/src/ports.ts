// Copyright 2026 The Ownpace authors (Apache-2.0)
import type { FailureCategory, FailureSide } from './failure-category.ts';
import type { TenantId, MappingId } from './ids.ts';
import type { BudgetPause, DownloadMeter } from './rate-budget.ts';
import type { PauseReason } from './pause-reason.ts';
import type { UnreadCollection } from './unread-collections.ts';
import type { DeadlinePause, HaltPause, PassClock } from './pass-deadline.ts';
import type { SourceAuthority } from './lifecycle.ts';
import type { ConfirmedAddressChangeRow } from './address-change-table.ts';
import type { DomainDiscovery, DiscoveryRecord, DiscoveryDomain } from './discovery.ts';
import type { MailFolder, MailItem, RawMessage, MailKeyword, SpecialUse } from './mail.ts';
import type { KeywordChange } from './keywords.ts';
import type { CalendarFolder, RawCalendarEvent } from './calendar.ts';
import type { ContactFolder, RawContact } from './contact.ts';
import type { FileFolder, FileItem, RawFileItem } from './file.ts';
import type { PassWindow } from './recent-window.ts';
import type { ScannedNothing } from './a-pass-that-scanned-nothing.ts';

/** Opaque, source-defined cursor for incremental listing (e.g. UIDVALIDITY+UIDNEXT). */
export interface SyncCursor {
  readonly value: string;
}

/**
 * Persists per-folder incremental cursors so steady-state passes list only changed items.
 * Cursors are NON-AUTHORITATIVE (ADR-0020): a lost or malformed cursor merely forces a full,
 * still-idempotent re-scan. Backed by the ledger DB (a `cursors` table) in the real impl.
 */
export interface CursorStore {
  get(tenantId: TenantId, mappingId: MappingId, folderPath: string): Promise<SyncCursor | undefined>;
  set(tenantId: TenantId, mappingId: MappingId, folderPath: string, cursor: SyncCursor): Promise<void>;
  /**
   * Forget every cursor for a mapping, forcing the next pass to list in full.
   *
   * Exists for the operator RETRY action. A parked item does not hold the
   * cursor back, so by the time someone decides to retry it the source may no
   * longer be listing it as changed — and a retry that cannot re-read the item
   * is not a retry. Cursors are non-authoritative (ADR-0020), so dropping them
   * costs one full, still-idempotent re-scan and nothing else.
   */
  clear(tenantId: TenantId, mappingId: MappingId): Promise<void>;
  /**
   * Has the next pass list every collection in full, as `clear` does, and tells it how far each was read until now (0092 T45,
   * 2027-01-01). Outlook, Google Calendar and a Nextcloud name what left a collection, and they name it once. So without that, what
   * somebody threw away between the last pass and a press on *Try again* was never asked about. And what is no place that was reached
   * stays (`STAYS_WHEN_ALL_STARTS_OVER`): which emails share a Message-ID, and which files in the bin are earlier ones. `clear` is for an
   * account that has become another one: its old cursors say nothing any more.
   */
  startOver?(tenantId: TenantId, mappingId: MappingId): Promise<void>;
  /**
   * Forget one folder's cursor, so the next pass lists that folder in full. For the same
   * reason and at the same cost as `clear`, for the one folder that needs it (0092 T13).
   */
  forget?(tenantId: TenantId, mappingId: MappingId, folderPath: string): Promise<void>;
}

/**
 * The cursor key for the read-only scan of a collection the pass does NOT copy.
 *
 * A separate namespace from the collection's own content cursor, and the
 * separation is load-bearing rather than tidy. The bin scan advances a cursor
 * through a folder whose items are deliberately not being migrated; if it shared
 * the content cursor and the owner later brought that folder INTO scope
 * (`excludeSpecialUse: []`), the next pass would find the cursor already advanced
 * past every message in it. Those messages would never be copied and no ledger
 * row would exist to show it — a silent partial migration produced by a
 * bookkeeping collision.
 *
 * U+0001 (SOH) delimits the prefix because it cannot occur in either kind of path
 * a real collection has: RFC 3501 excludes C0 controls from IMAP mailbox names, and
 * a WebDAV path percent-encodes them. So a real collection can never produce this
 * key, which is what makes the collision impossible rather than unlikely. NUL
 * would have been the obvious choice and is not usable — Postgres rejects it in
 * `text`.
 */
export function discardedScanCursorKey(collectionPath: string): string {
  return `\u0001discarded\u0001${collectionPath}`;
}

/**
 * Whether a collection of the old account keeps under this key how far it was read, and not one of the other things that stand with
 * the cursors: which mail was marked, how far its bin was read, what was asked once (0092 T45).
 */
export function isACollectionsCursor(key: string): boolean {
  return !key.startsWith('\u0001') || key.startsWith('\u0001read\u0001') || key.startsWith('\u0001window\u0001');
}

/**
 * Under which a data type keeps what it has read of a collection (0092 T31, 2027-01-01).
 *
 * A collection's path alone does not say whose it is. A calendar of a Nextcloud can hold events and tasks, and is
 * read for each. A folder of files can have the name of a folder of mail. Two data types then took turns in one
 * place, and the second read on from where the first had come: no task of such a calendar was ever copied.
 *
 * Mail, calendars and address books have it under the path, as they always had. No two of them can have one path.
 */
export function ownCursorKey(domain: string, collectionPath: string): string {
  return domain === 'task' || domain === 'file' ? `\u0001read\u0001${domain}\u0001${collectionPath}` : collectionPath;
}

/**
 * Under which a migration keeps that the items it had told as moved before 0092 T13 were looked at
 * again, once for each data type (2026-12-31), and with them what lies in a third collection (T30). No
 * collection has this name, for the reason given above. Lost with the cursors, it is looked at once
 * more, which costs a listing and nothing else.
 *
 * Of alpha.58 it was one for all of them, and the first data type that asked took the turn of the
 * others: of an account's mail and calendars, the calendars were never asked (0092 T18).
 */
export function oldMovesAskedKey(domain: string): string {
  return `\u0001old-moves-asked\u0001${domain}`;
}

/**
 * Under which a migration keeps the Message-IDs that several emails have, and when the one was sent that has the key of the
 * Message-ID alone (0092 T17). Lost with the cursors, it is found again: then all mail is read from its beginning, and the rows
 * say when each was sent.
 */
export const MESSAGE_IDS_OF_SEVERAL_KEY = '\u0001message-ids-of-several';

/**
 * Under which a migration of files keeps what lies in the bin under the name of a file that is there, or was when this began: by the key of
 * the name, when the last of them was thrown away, and when the last one was that is surely an earlier file (0058 T27). That one says
 * nothing of the file that had the name after it.
 */
export const EARLIER_IN_THE_BIN_KEY = '\u0001earlier-in-the-bin';

/**
 * Under which a migration of files keeps that its switch was undone once (0058 T30, 2027-01-02). After a switch a file's row goes along to the
 * name that it gets, and its copy stays where it is. So from then on a copy can stand under another name than its file's, and that is so for good.
 */
export const FILES_WERE_SWITCHED_BACK_KEY = '\u0001files-were-switched-back';

/** Under which a migration keeps that somebody ordered the old copies of all files that moved to be removed (0058 T31). */
export const OLD_COPIES_ORDERED_KEY = '\u0001old-copies-ordered';
/** For which rows somebody did: the ones that the page showed them, and none that is among them later. */
export const OLD_COPIES_LISTED_KEY = '\u0001old-copies-listed';
/** And how many of them a pass removed, which stay, and where it goes on. */
export const OLD_COPIES_REMOVED_KEY = '\u0001old-copies-removed';

/** Under which a migration keeps that somebody has it start over (workplan 0190, 2027-01-02): what was ordered, and confirmed. */
export const START_OVER_ORDERED_KEY = '\u0001start-over-ordered';
/** What a pass counted for it: how many go, how many stay and why, and which those are. */
export const START_OVER_COUNTED_KEY = '\u0001start-over-counted';
/** And how far the removal is. */
export const START_OVER_REMOVED_KEY = '\u0001start-over-removed';
/**
 * What those two know by name: what stays, which folders the old account has, and which are asked about at the end. Under a key of its own, for the hosted edition's
 * tick reads the three above for every organisation, and it has no business with what is in somebody's account. Gone once the migration runs again.
 */
export const START_OVER_NAMES_KEY = '\u0001start-over-names';
/**
 * Under which a migration keeps that it started over once, and how many bytes of each kind it has to copy again that were counted as a
 * first copy before (ADR-0014: nobody pays twice for one item). From then on what lies in the new account's bin is not there for it:
 * we put it there ourselves, and its provider empties that by itself.
 */
export const STARTED_OVER_KEY = '\u0001started-over';

/**
 * Under which a migration keeps when its checks were last taken back (workplan 0190, 2027-01-02): what the new account holds is not what
 * they were run on any more. A check or a read-back that began before then says nothing, also where it came to its end since. The hosted
 * edition's check goes by its row, which is deleted. This is for what has no row that may go: the runs of a read-back, which the bill
 * counts, and an appliance's check, which is in its memory.
 */
export const CHECKS_TAKEN_BACK_KEY = '\u0001checks-taken-back';

/** What stands with the cursors and is no place that was reached, so it stays when all is listed from the beginning (`CursorStore.startOver`). */
export const STAYS_WHEN_ALL_STARTS_OVER: ReadonlyArray<string> = [
  MESSAGE_IDS_OF_SEVERAL_KEY,
  EARLIER_IN_THE_BIN_KEY,
  FILES_WERE_SWITCHED_BACK_KEY,
  OLD_COPIES_ORDERED_KEY,
  OLD_COPIES_LISTED_KEY,
  OLD_COPIES_REMOVED_KEY,
  START_OVER_ORDERED_KEY,
  START_OVER_COUNTED_KEY,
  START_OVER_REMOVED_KEY,
  START_OVER_NAMES_KEY,
  STARTED_OVER_KEY,
  CHECKS_TAKEN_BACK_KEY,
];

/**
 * At which folder a pass stopped asking what stands under the names that are taken (0058 T23): the new account did not say
 * it of some, or there were too many. The next pass begins after that one, so that every folder has its turn.
 */
export function namesAskedUntilKey(domain: string): string {
  return `\u0001names-asked-until\u0001${domain}`;
}

/**
 * Under which a collection that is to be read from its beginning keeps the cursor it had (0092 T30,
 * 2027-01-01). A source that names what left a collection says so once, and says it since a cursor: read
 * from the beginning it no longer does. What was thrown away between the two passes was never asked
 * about. So the pass that reads it all asks what left it since this cursor as well.
 */
export function beforeItStartedOverKey(cursorKey: string): string {
  return `\u0001before-it-started-over\u0001${cursorKey}`;
}

/**
 * Whether what is kept under this key with the cursors is of one of these data types, or can be (workplan 0190). For a migration of which
 * some kinds start over and the others stay as they are. Mail, calendars and address books keep their place under the path alone, so of a
 * path nobody can say which of the three it is of. Then it counts as theirs: a cursor that is dropped costs a listing and nothing else.
 */
export function isKeptForOneOf(domains: ReadonlyArray<string>, key: string): boolean {
  const of = (rest: string): boolean => isKeptForOneOf(domains, rest);
  if (!key.startsWith('\u0001')) return ['email', 'calendar', 'contact'].some((domain) => domains.includes(domain));
  const ends = key.indexOf('\u0001', 1);
  const [what, rest] = ends < 0 ? [key.slice(1), ''] : [key.slice(1, ends), key.slice(ends + 1)];
  switch (what) {
    // Each of these stands beside a cursor, under that one's own key.
    case 'before-it-started-over':
    case 'window':
    case 'keywords':
      return of(rest);
    case 'discarded':
      return domains.includes('email');
    // And these have the name of their data type in them.
    case 'read':
    case 'old-moves-asked':
    case 'names-asked-until':
    case 'since-the-switch':
    case 'shared-place':
    case 'window-record':
    case 'slow-files':
      return domains.includes(rest.split('\u0001')[0]!);
    default:
      return true;
  }
}

/**
 * Under which a migration keeps that a data type is past its switch, once for each (ADR-0047, 2026-12-31).
 * A pass that finds it, and whose old account decides again, reads everything from its beginning once.
 */
export function sinceTheSwitchKey(domain: string): string {
  return `\u0001since-the-switch\u0001${domain}`;
}

/**
 * Under which a migration keeps the place that a collection of the old account has in the new one, where the new account
 * can have one place for several (0092 T37, 2027-01-01). A second address book of which everybody is in the first as well
 * has no row that says so.
 */
export function sharedPlaceKey(domain: string, collection: string): string {
  return `\u0001shared-place\u0001${domain}\u0001${collection}`;
}

/**
 * What a listing may be asked to leave out (workplan 0170 §3.5), and the one
 * thing it may be asked to carry (`titles`).
 *
 * Passed as the third argument of `listSince` on the mail, calendar and file
 * ports. Not on `ContactSource`: contacts are never windowed.
 */
export interface ListOptions {
  /**
   * Only items on or after this instant are wanted. A source MAY filter by it on the server, and
   * MAY return items before it: the loop checks every item itself. It MUST NOT keep a listing
   * made with `since` where `listKeys` reads it (Google Drive, Dropbox and Box memo their last
   * listing for `listKeys` today), and it MUST NOT return a cursor that claims an item before
   * `since` was seen when that cursor could be stored as a content cursor.
   */
  readonly since?: Date;
  /**
   * Mail only (workplan 0171 §5.3): the keyword cursor the last pass kept for
   * this folder (`nextKeywordCursor`, stored under `keywordCursorKey`). A source
   * with CONDSTORE lists as `keywordChanges` only the known messages changed
   * since it; without one, or with one it cannot read, every known message it
   * sees. Any other source ignores it.
   */
  readonly keywordCursor?: SyncCursor;
  /**
   * Files only (workplan 0042 T11): whether the copy at a path is not ours: it was there
   * before the migration, or somebody changed it since. Asked by Google Drive for a name
   * that several files in one folder have. Any other source ignores it.
   */
  readonly notOurs?: (path: string) => Promise<boolean>;
  /**
   * Mail only: the caller picks what it copies by each message's own title, its
   * Subject (a test migration's marker, workplan 0162 §2 (a)), so the listing
   * has to carry one on every item (`MailItem.subject`), the empty text for a
   * message that has none.
   *
   * A source whose listing reads the subject anyway (IMAP's envelope) ignores
   * this. One that reads it only when asked reads it for this call, and where
   * what it stored cannot give one (Graph's delta link, which keeps the fields
   * its first request named), reads the folder from its beginning. Until
   * 2026-12-24 nothing asked: Microsoft's listing carried no subject, the
   * marker found none in any message, and a test migration from a Microsoft
   * account copied no mail and said that none was found.
   */
  readonly titles?: true;
}

/**
 * An item a listing FOUND and could not turn into one to copy (2026-12-23):
 * what the pass records its failure with. See `CalendarSource.listSince`.
 */
export interface UnreadableItem {
  /**
   * The source's own reference for it: the text the item's row would carry as
   * its `sourceRef`. Its failure is recorded under this (`keylessItemHash`), and
   * closed by it once a listing can read the item.
   */
  readonly ref: string;
  /** What its owner calls it, where the listing could still read that. */
  readonly name?: string | undefined;
  /** Why it could not be read: what was thrown, or an error with the source's own sentence. */
  readonly error: unknown;
}

/** A source mailbox the engine reads from. READ-ONLY. */
export interface SourceConnector {
  /** Enumerate folders with special-use detection (RFC 6154). */
  listFolders(): Promise<ReadonlyArray<MailFolder>>;
  /**
   * List items in `folder` changed since `cursor` (or all if undefined),
   * returning the items plus the next cursor to persist.
   */
  listSince(
    folder: MailFolder,
    cursor?: SyncCursor,
    options?: ListOptions,
  ): Promise<{
    items: ReadonlyArray<MailItem>;
    nextCursor: SyncCursor;
    /**
     * Items LISTED without a natural key — mail with no Message-ID — which the
     * sync still migrates: it derives a Message-ID from the message's bytes,
     * writes it into the copy and keys the ledger by it (ADR-0020). Counted,
     * because the customer is told how many of their messages were given an
     * id. The IMAP sources report it. Omitted (or 0) when there were none.
     */
    unkeyable?: number;
    /**
     * Items in this folder that could NOT be listed, because they carry no
     * natural key and this source cannot derive one — Graph mail with no
     * `internetMessageId` — and that are therefore NOT migrated.
     *
     * They used to be dropped with a bare `continue`. Nothing counted them, so
     * they were invisible everywhere at once: absent from the ledger, absent
     * from the target reindexer's listing, and — because discovery counts by
     * calling this very method — absent from the item total the customer
     * approves at the confirm screen. Both sides of the verification gate
     * agreed on nothing and reported PASS.
     *
     * Reporting the count is what makes "leave them behind" an honest choice
     * rather than a silent one. Until 2026-10-03 Graph reported them as
     * `unkeyable`, which every reader of that field takes to mean "migrated
     * under a generated id", so the confirm screen promised a copy that never
     * came. Omitted (or 0) when there were none.
     */
    unlisted?: number;
    /**
     * Source refs the server REPORTED as removed on this poll — Graph's
     * delta `@removed` entries, the mail equivalent of CalDAV's
     * `sync-collection` 404s (see `CalendarSource.listSince`).
     *
     * Message ids, not natural keys, and unavoidably so: a removed delta
     * entry carries no `internetMessageId` — `id` is all that is left, which
     * is why `sourceRef` is recorded at copy time and `findBySourceRef` is
     * the way back.
     *
     * IMAP never populates this — a plain mailbox listing has no removal
     * report — and that absence is legitimate, not a blind spot being
     * papered over: mail's other deletion evidence (the trash scan,
     * absence-counting) keeps working exactly as before. Absent must not be
     * read as "nothing was deleted".
     */
    removed?: ReadonlyArray<string>;
    /**
     * Items this read RETURNED that a selection set aside: a test
     * migration's marker (`MarkedOnly`, workplan 0162), whose own title does
     * not carry the marker, or a window's (workplan 0170 §3.2), an item older
     * than the window. Either way they are not in `items`. The sync loop asks two things of
     * them and nothing else, and writes nothing about them anywhere.
     *
     * Whether there were any, so a read the marker emptied is not mistaken
     * for one that saw nothing (`firstReadSawNothing` in `domain-sync.ts`),
     * which would store no cursor and list the collection whole again on
     * every pass. And their keys, so an item still at the source is never
     * taken for a deleted one (§2 (f)): an event whose marker was taken out
     * and which then moved to another calendar is reported removed by the
     * calendar it left and listed, set aside, by the one it is in. Read as
     * gone, it reached the deletion queue as `reported`, where the same
     * account without a marker reports a move.
     *
     * Absent from every source that is not wrapped.
     */
    unmarked?: ReadonlyArray<MailItem>;
    /**
     * Messages the listing SAW but did not return, because an earlier pass
     * already listed them (below the cursor), with their keywords as they are
     * now (workplan 0171 §5.3). Compared with what the ledger records as last
     * written, never copied: one the ledger does not have is passed over.
     *
     * The IMAP source fills it from the fetch its listing already makes, and,
     * where the server has CONDSTORE and a `keywordCursor` was given, only
     * with the messages changed since. Graph's delta lists a changed message
     * in `items` again, so it needs none. Absent means none were seen, not
     * that none changed.
     */
    keywordChanges?: ReadonlyArray<MailItem>;
    /**
     * The Message-IDs of the messages this folder still holds that `items`
     * leaves out, because an earlier pass listed them (below the cursor),
     * changed since or not. Asked one thing: whether a message that is also in
     * the bin, or that the source reported removed from another folder, is
     * alive somewhere. Never copied, and never counted.
     *
     * The IMAP source fills it: its listing fetches the whole folder on every
     * pass, and until 2026-12-23 it dropped what it saw below the cursor, so a
     * claim that a live message was deleted was never taken back. A message
     * flagged `\Deleted` is left out: its owner deleted it, whatever the client
     * still shows. Absent from a listing that did not see the whole folder
     * (Graph's delta, a window's), which is "not known", never "not here".
     */
    alsoHere?: ReadonlyArray<string>;
    /** And when each of those was sent (`MailItem.sentAt`), in the same order (0092 T17). */
    alsoHereSentAt?: ReadonlyArray<number | undefined>;
    /**
     * Asked from a cursor, the folder was read from its beginning all the same (Graph refused the
     * link). So it is all the folder holds, and what left it since is not named (0092 T13).
     */
    startedOver?: true;
    /**
     * The keyword cursor to keep once every change in `keywordChanges` is
     * settled: the mailbox's HIGHESTMODSEQ as the listing found it, with its
     * UIDVALIDITY. Only from a source with CONDSTORE.
     */
    nextKeywordCursor?: SyncCursor;
  }>;
  /** Fetch the full RFC822 bytes for an item. */
  fetch(item: MailItem): Promise<RawMessage>;
  /**
   * This source lists only what a test migration's marker selects
   * (`MarkedOnly`, workplan 0162 §4), and hands the rest back as `unmarked`.
   * Set by that wrapper and by nothing else; absent, the loop behaves as it
   * always has.
   *
   * It changes two things in the sync loop. A collection is made on the
   * target when its first listed item is written, not the first time a pass
   * sees it, so the owner's other folders, labels and calendars are never made
   * empty on a test target. And for files, whose key is their path, an
   * unexplained absence is not counted: a file renamed out of the marker
   * presents exactly as one deleted, and losing the marker deletes nothing
   * (§2 (f)). Positive evidence, a removal the source reports or an item in
   * its bin, is read as for any migration, against every item the source
   * still lists, marked or set aside (`unmarked`).
   */
  readonly markedOnly?: true;
  /**
   * One message can be in several folders at once on this source: Gmail,
   * whose labels each present as a folder. Set by `GmailFolderView` and by
   * nothing else. The sync loop then reads a second folder in the same pass
   * as a second place rather than a move (`DomainSyncDeps.severalPlacesAtOnce`).
   */
  readonly severalPlacesAtOnce?: true;
  /**
   * A listing from a cursor names every message that left the folder since, as `removed`
   * (Graph's `@removed`). So one that it does not name still lies there, though the listing
   * does not show it (0092 T13). Absent for a source that names none.
   */
  readonly namesWhatLeft?: true;
  /**
   * How many messages the source holds, by its OWN count rather than by what
   * was copied: Gmail's All Mail, which holds every message once, Spam and
   * Trash aside. Read by the Check so that a message no pass ever copied
   * fails it, which a figure taken from the ledger cannot do. Absent from
   * every source that has no such folder.
   *
   * Only what arrived (INTERNALDATE) before `before`, the last completed
   * pass's start, so mail that arrived since never fails a Check; and one per
   * Message-ID, as the ledger keys it, so two messages sharing one never fail
   * it for good (the owner, 2026-11-24).
   *
   * With `since`, a 90-day migration's window start (workplan 0170), only what
   * arrived on or after it as well: a windowed migration copies nothing older,
   * so counting it would fail every windowed Check.
   */
  countEveryMessage?(options: { readonly before: Date; readonly since?: Date }): Promise<number>;
}

/**
 * Calendar source connector for CalDAV.
 */
export interface CalendarSource {
  /** List all calendar collections */
  listFolders(): Promise<ReadonlyArray<CalendarFolder>>;
  /**
   * List calendar items changed since cursor.
   */
  listSince(
    folder: CalendarFolder,
    cursor?: SyncCursor,
    options?: ListOptions,
  ): Promise<{
    items: ReadonlyArray<RawCalendarEvent>;
    nextCursor: SyncCursor;
    /**
     * Items this listing FOUND but could not turn into something migratable —
     * a card, event or file whose mapping threw. Omitted (or 0) when there
     * were none.
     *
     * NOT the same thing as mail's `unkeyable`, and the difference is the
     * whole point: an unkeyable message is still migrated, under a key the
     * sync generates. An unreadable item is NOT COPIED. Counting them in one
     * field would let discovery report a lost item as a carried one.
     *
     * The mail connector settled the rule this exists to keep (see
     * `SourceConnector.listSince`): *"Skipping is honest exactly when the same
     * object is already accounted for somewhere the owner looks."* Until
     * 2026-09-07 the Graph contact, calendar and drive listings each caught a
     * per-item mapping failure, wrote `log.warn`, and continued — so the item
     * was absent from the pass, absent from the count the customer approves,
     * and absent from the verification totals on both sides, which then agreed
     * with each other and reported PASS. The owner's "Contacts ✓ 1 address
     * book · 0 cards" could not be told apart from an address book whose every
     * card failed to map.
     *
     * A source that cannot fail this way omits the field; that absence is
     * legitimate, not a blind spot being hidden.
     */
    unreadable?: number;
    /**
     * The same items, each by the source's own reference for it, as many as
     * `unreadable` says. The pass records each as a failure of that item
     * (2026-12-23): on Failures by its name, tried again with the next listings
     * up to the limit every item has, and counted by the Check. Until then no
     * pass looked at the count, so what a listing left out was missing from the
     * copy with nothing to say so.
     */
    unreadableItems?: ReadonlyArray<UnreadableItem>;
    /**
     * Source hrefs the server reported as REMOVED on this poll (RFC 6578).
     *
     * `sync-collection` answers an incremental poll with the changed objects AND
     * the deleted ones — the latter as a `<response>` carrying just an href and a
     * 404 status. That is the source stating outright that an object is gone,
     * which is a stronger claim than anything else in this product has access to;
     * everywhere else deletion has to be inferred from repeated absence. See
     * {@link DeletionEvidence}.
     *
     * Hrefs, not natural keys, and unavoidably so: a removed object has no body
     * left, so there is no UID to key it by. The loop matches them back to items
     * via `Ledger.findBySourceRef`, which is why the href is recorded at copy
     * time.
     *
     * Absent (or empty) means the server reported no removals. Absent must not be
     * read as "nothing was deleted" — a full listing has no removals to report
     * either, and a source that does not speak sync-collection never populates
     * this at all.
     *
     * FROM A CURSOR IT IS EITHER, though (0092 T14): a listing that starts at one names in
     * here all that left the calendar since, or it is of the whole calendar and says so with
     * `startedOver`. An event that is in two calendars is told from one that moved by it.
     */
    removed?: ReadonlyArray<string>;
    /** This listing names everything the calendar holds, although a cursor was given (0092 T14). */
    startedOver?: true;
    /** Items a selection set aside, a test marker's or a window's. See `SourceConnector.listSince`. */
    unmarked?: ReadonlyArray<RawCalendarEvent>;
  }>;
  /** Lists only what a test migration's marker selects. See `SourceConnector.markedOnly`. */
  readonly markedOnly?: true;
}

/**
 * Contact source connector for CardDAV.
 */
export interface ContactSource {
  /** List all address book collections */
  listFolders(): Promise<ReadonlyArray<ContactFolder>>;
  /**
   * List contacts changed since cursor.
   */
  listSince(
    folder: ContactFolder,
    cursor?: SyncCursor,
  ): Promise<{
    items: ReadonlyArray<RawContact>;
    nextCursor: SyncCursor;
    /**
     * Items this listing FOUND but could not turn into something migratable —
     * a card, event or file whose mapping threw. Omitted (or 0) when there
     * were none.
     *
     * NOT the same thing as mail's `unkeyable`, and the difference is the
     * whole point: an unkeyable message is still migrated, under a key the
     * sync generates. An unreadable item is NOT COPIED. Counting them in one
     * field would let discovery report a lost item as a carried one.
     *
     * The mail connector settled the rule this exists to keep (see
     * `SourceConnector.listSince`): *"Skipping is honest exactly when the same
     * object is already accounted for somewhere the owner looks."* Until
     * 2026-09-07 the Graph contact, calendar and drive listings each caught a
     * per-item mapping failure, wrote `log.warn`, and continued — so the item
     * was absent from the pass, absent from the count the customer approves,
     * and absent from the verification totals on both sides, which then agreed
     * with each other and reported PASS. The owner's "Contacts ✓ 1 address
     * book · 0 cards" could not be told apart from an address book whose every
     * card failed to map.
     *
     * A source that cannot fail this way omits the field; that absence is
     * legitimate, not a blind spot being hidden.
     */
    unreadable?: number;
    /** The same items, each by its reference. See `CalendarSource.listSince`. */
    unreadableItems?: ReadonlyArray<UnreadableItem>;
    /** Hrefs the server reported as removed, or with `startedOver` not. See `CalendarSource.listSince`. */
    removed?: ReadonlyArray<string>;
    /** This listing names everything the address book holds, although a cursor was given (0092 T22). */
    startedOver?: true;
    /** Items the marker set aside. See `SourceConnector.listSince`. */
    unmarked?: ReadonlyArray<RawContact>;
  }>;
  /**
   * The rest of ONE card, for the pass that is about to write it.
   *
   * A listing is what a source can afford to read for every card at once, and
   * for Graph that is not the whole card: a contact's fields come in the delta
   * page, and its photo is a request of its own (`/contacts/{id}/photo/$value`).
   * A source whose listing already carries the whole card leaves this out, and
   * the listed card is written as before.
   *
   * The sync loop calls it once per card it WRITES, and never for one it skips
   * as already copied. It runs inside the loop's bounded concurrency, where a
   * file's download happens too. A throw fails that card, which is tried again.
   * Returning the listed card unchanged is how a source says there was nothing
   * to add.
   *
   * Optional, unlike `FileSource.fetch`, because a listed card is a complete
   * card for every source but one. Until 2026-09-23 that one had a `fetch` that
   * nothing called, since it was not on this port, so no Microsoft contact
   * ever reached its destination with its photo.
   *
   * **A FETCH NEVER CHANGES AN EMAIL LINE** (ADR-0055; workplan 0168 S8). It
   * adds to the listed card (Graph adds the photo) and never adds, removes or
   * rewrites an `EMAIL`. The pass decides whether a card's addresses need
   * rewriting from the LISTED card, and records that card's digest; a fetch
   * that changed an address would make the bytes written disagree with the
   * digest recorded for them. `a-fetch-that-never-changes-an-address`
   * holds every contact source that has a fetch to this.
   */
  fetch?(item: RawContact): Promise<RawContact>;
  /** Lists only what a test migration's marker selects. See `SourceConnector.markedOnly`. */
  readonly markedOnly?: true;
}

/**
 * File source connector for WebDAV.
 */
export interface FileSource {
  /** List all file folders/directories */
  listFolders(): Promise<ReadonlyArray<FileFolder>>;
  /**
   * List files changed since cursor.
   *
   * METADATA ONLY. `RawFileItem.content` is expected to be absent here — the
   * bytes come from {@link FileSource.fetch}, one item at a time, inside the
   * sync loop's bounded concurrency.
   *
   * The WebDAV source used to GET every changed file's content inline in this
   * loop, serially, before the sync loop had started. Two consequences: the
   * downloads ignored `concurrency` entirely (only the uploads were parallel),
   * and a whole folder's bytes sat in memory at once — which is not a limit any
   * migration of real file storage can live within, and directly contradicts
   * the documented promise that concurrency "bounds peak memory to ~concurrency
   * bodies in flight".
   */
  listSince(
    folder: FileFolder,
    cursor?: SyncCursor,
    options?: ListOptions,
  ): Promise<{
    items: ReadonlyArray<RawFileItem>;
    nextCursor: SyncCursor;
    /**
     * Items this listing FOUND but could not turn into something migratable —
     * a card, event or file whose mapping threw. Omitted (or 0) when there
     * were none.
     *
     * NOT the same thing as mail's `unkeyable`, and the difference is the
     * whole point: an unkeyable message is still migrated, under a key the
     * sync generates. An unreadable item is NOT COPIED. Counting them in one
     * field would let discovery report a lost item as a carried one.
     *
     * The mail connector settled the rule this exists to keep (see
     * `SourceConnector.listSince`): *"Skipping is honest exactly when the same
     * object is already accounted for somewhere the owner looks."* Until
     * 2026-09-07 the Graph contact, calendar and drive listings each caught a
     * per-item mapping failure, wrote `log.warn`, and continued — so the item
     * was absent from the pass, absent from the count the customer approves,
     * and absent from the verification totals on both sides, which then agreed
     * with each other and reported PASS. The owner's "Contacts ✓ 1 address
     * book · 0 cards" could not be told apart from an address book whose every
     * card failed to map.
     *
     * A source that cannot fail this way omits the field; that absence is
     * legitimate, not a blind spot being hidden.
     */
    unreadable?: number;
    /** The same items, each by its reference. See `CalendarSource.listSince`. */
    unreadableItems?: ReadonlyArray<UnreadableItem>;
    /**
     * Source refs the service REPORTED as deleted on this poll.
     *
     * OneDrive/SharePoint answer a delta query with the items that changed and the
     * ones that were deleted, the latter carrying a `deleted` facet. That is the
     * Graph equivalent of a CalDAV `sync-collection` 404 — the service stating
     * outright that an item is gone — and it was being read and discarded.
     *
     * Refs, not paths: a deleted delta entry is not guaranteed to carry usable path
     * metadata, while its `id` always is present and never changes. Matched back
     * through `Ledger.findBySourceRef`, which is why the file domain records the
     * source's own handle rather than re-recording the path.
     *
     * Absent means none were reported, which is NOT "nothing was deleted": WebDAV
     * has no delta query at all and never populates this.
     */
    removed?: ReadonlyArray<string>;
    /**
     * Files this read returned that ANOTHER folder's listing yields.
     *
     * A OneDrive folder's delta is its whole subtree, so the Graph source
     * keeps each folder's own files and counts the rest here — which is how
     * the sync loop tells a folder holding only subfolders from one that
     * answered nothing (see `firstReadSawNothing` in `domain-sync.ts`).
     * Absent from every source whose listing is a folder's own children.
     */
    listedElsewhere?: number;
    /** Files a selection set aside, a test marker's or a window's. See `SourceConnector.listSince`. */
    unmarked?: ReadonlyArray<RawFileItem>;
  }>;
  /**
   * Fetch one file's bytes. Called once per item by the sync loop.
   *
   * Required, not optional: a source that cannot produce content cannot
   * migrate files, and the loop's only alternative is to write an empty file
   * and call it a success.
   */
  fetch(item: FileItem): Promise<RawFileItem>;
  /**
   * A SNAPSHOT, not a scan (workplan 0116 §5).
   *
   * Set by a source whose complete listing is NOT a complete listing of what
   * the person has: an export archive, whose scope the person chose, whose
   * parts may have failed to download, and whose categories they may have
   * deselected between two requests. Deleted, deselected and truncated present
   * identically in it, so an item's absence from the listing is evidence of
   * nothing — weaker than `inferred`, this product's weakest deletion class,
   * which needs consecutive complete scans of a live account.
   *
   * The sync loop then never counts an absence against a ledger row and never
   * reports a deletion, even as a suspicion: an import from such a source adds
   * and updates, and a target keeps what a later snapshot no longer mentions.
   * Reported removals (`listSince().removed`) and a bin (`listTrashedPaths`)
   * are positive evidence and stay usable — a snapshot has neither.
   */
  readonly snapshot?: true;
  /**
   * `FileItem.sourceRef` is a number that the provider gave the file itself: it keeps it under another
   * name and in another folder, and no other file ever gets it. After the switch that says that a file
   * which moved is not a new one (0058 T22). Not said where it is a path, as over WebDAV, nor where it
   * names the bytes, as in an export: there one photo in two albums is two files.
   */
  readonly refStaysWithFile?: true;
  /**
   * It names what was deleted since a cursor, and names it once (`listSince().removed`), as OneDrive does. So where a folder is
   * read from its beginning, what left it until then is asked first (`WhatLeftMeanwhile`). One that says on every pass what
   * it holds, or keeps a bin, does not say this.
   */
  readonly saysOnceWhatLeft?: true;
  /**
   * Some of what it hands over was made for us by its provider (`RawFileItem.rendering`), and has other bytes each time. So the
   * fingerprint on a row cannot say by itself that a file in the new account is another one (0058 T23).
   */
  readonly rendersDocuments?: true;
  /**
   * Every file path currently in this collection, ignoring any cursor.
   *
   * Optional, and it exists for exactly one purpose: telling a file that MOVED
   * from one that was deleted. Files are keyed by path, so a move mints a new
   * natural key and the only trace of the old one is its absence — which
   * `listSince` cannot show, because with a cursor it returns just what changed
   * and everything untouched looks equally absent.
   *
   * Without this, move detection for files only ever ran on a cursor-less pass,
   * which in production means the first one and nothing after it — a detector
   * that could not fire when it mattered.
   *
   * Must be CHEAP: paths only, no content, no per-item round trips. For WebDAV
   * it is the same PROPFIND `listSince` already issues, without the change
   * filter. A source that cannot answer cheaply should not implement it; the
   * loop then reports moves only on a full scan, exactly as before.
   *
   * Paths must be identical in form to `FileItem.path`, since the loop hashes
   * both into the same natural key.
   */
  listKeys?(folder: FileFolder): Promise<ReadonlyArray<string>>;
  /**
   * Root-relative paths of files sitting in the owner's BIN on the source.
   *
   * Optional, because a bin is not a WebDAV concept: RFC 4918 has none, and this
   * is Nextcloud's own `/remote.php/dav/trashbin/…` extension. A source that
   * cannot answer leaves the file domain on absence-counting, which is a weaker
   * signal but an honest one.
   *
   * Whole-account rather than per-folder: a bin is one collection holding
   * everything the owner deleted, wherever it came from, and each entry carries
   * the ORIGINAL path rather than living at it.
   *
   * Paths must be identical in form to `FileItem.path`, since the loop hashes both
   * into the same natural key. That agreement is the entire feature: a path that
   * differs by a leading slash or a `rootPath` prefix hashes to something no row
   * has, and the result is not an error but SILENCE.
   */
  listTrashedPaths?(): Promise<TrashListing>;
  /**
   * Lists only what a test migration's marker selects. See
   * `SourceConnector.markedOnly`, and for files in particular: an absence from
   * a marked listing is evidence of nothing, so it is not counted. Beside
   * `snapshot` rather than the same flag, because a move between two marked
   * names is still a move to report, where a snapshot reports none.
   */
  readonly markedOnly?: true;
}

/**
 * What a bin read found, and what it could not read — the two being different
 * answers rather than one short list.
 *
 * A bin entry that cannot be turned into a natural key is skipped either way,
 * because there is nothing to hash. The question this type exists to answer is
 * whether that skip is worth telling anyone about, and the mail connector
 * settled it first: it drops a binned message with no Message-ID and says so
 * in `reconcile.ts` — *"Nothing is lost by skipping it: those items are counted
 * as `unkeyable` wherever they are listed in scope."* The silence is earned by
 * the second half. Skipping is honest exactly when the same object is already
 * accounted for somewhere the owner looks.
 *
 * Two kinds of skip come out of that test differently, and only one belongs in
 * `unnameable`:
 *
 *  - **Out of scope** — the entry's original location is not under this
 *    migration's root (a Drive parent chain that tops out elsewhere, a Box
 *    ancestor chain that never passes the configured folder, a WebDAV location
 *    outside `rootPath`). NOT counted, and not a blind spot: an item outside
 *    the root was never copied, so no ledger row and no target copy exist to
 *    reconcile. `resolveDiscardedItems` re-checks this against the ledger
 *    anyway (`if (!row) continue`), so an over-broad bin listing is harmless
 *    and a connector-side scope filter can only ever lose true positives.
 *  - **Unnameable** — the entry probably WAS in scope and we cannot say where
 *    it lived: a Box item with no `path_collection`, a Drive item whose
 *    ancestor was permanently deleted, an unparseable WebDAV location. Nothing
 *    counts these anywhere, so they fail the mail test. Their cost is precise:
 *    the deletion still surfaces by absence-counting, but its evidence
 *    degrades from `trashed` to `inferred`, and ADR-0024 gate 3 then withholds
 *    the apply action — the owner sees a deletion they cannot action and no
 *    reason why. That is what this count exists to explain.
 */
export interface TrashListing {
  /** Root-relative original paths, in `FileItem.path` form. */
  readonly paths: ReadonlyArray<string>;
  /**
   * When the last one of each path was thrown away, in the source's own time. Said where a file has no number of its own, as at a
   * Nextcloud: an entry that was in the bin before there was a file of that name is of an earlier file (0058 T27).
   */
  readonly thrownAwayAt?: ReadonlyMap<string, number>;
  /**
   * Entries that WERE possibly in scope and could not be named. Required, not
   * optional: a connector that has thought about its bin should state zero
   * rather than leave the question unanswered.
   */
  readonly unnameable: number;
  /** Why, in the source's own terms. Shown verbatim; set only when `unnameable > 0`. */
  readonly reason?: string;
  /**
   * The entries are names that nothing has any more, and a file that MOVED leaves one behind as well: Dropbox's tombstones
   * (0058 T25, 2027-01-01). One that moves while a pass runs, into a folder that was listed already, is nowhere then, and its old
   * name is among these. So such an entry counts for a copy once the pass before has missed its file too.
   */
  readonly ofNames?: true;
}

/**
 * The same answer once the paths have become natural keys — what the sync loop
 * consumes. See {@link TrashListing} for what `unnameable` does and does not
 * count.
 */
export interface DiscardedListing {
  readonly keys: ReadonlyArray<string>;
  /** When the last one of each key was thrown away (`TrashListing.thrownAwayAt`). */
  readonly thrownAwayAt?: ReadonlyMap<string, number>;
  readonly unnameable: number;
  readonly reason?: string;
  /**
   * Where a listing goes on from the one before: keep this place. Called once all of it is on the rows, so that a pass
   * which is cut off before that leaves it to the next one (0092 T44).
   */
  readonly keepPlace?: () => Promise<void>;
  readonly ofNames?: true;
}

/**
 * Union type for all source connector types.
 * Used for factory functions that can return different source types.
 */
export type Source = SourceConnector | CalendarSource | ContactSource | FileSource;

/** Result of upserting one message into a target. */
export interface UpsertResult {
  /** Target-side id (e.g. a JMAP Email id). */
  readonly targetId: string;
  /** True if a new item was created; false if it already existed (idempotent skip). */
  readonly created: boolean;
  /**
   * True when the item was found ALREADY ON THE TARGET under our natural key
   * and therefore not written — as opposed to skipped because our own ledger
   * already had it.
   *
   * The two are very different facts and were indistinguishable: both return
   * `created: false`. A first migration into an account the customer is already
   * using reported exactly the same "0 created, N skipped" as a clean re-run of
   * a finished one, so nobody could tell that N items had been silently left as
   * the destination found them.
   *
   * Adoption is the right default — non-destructive, hard rule 2 — but it is a
   * decision about the customer's data and has to be visible before cutover.
   */
  readonly adopted?: boolean;
  /**
   * Only beside `adopted`, and only of a file (`isAnotherFile`, 0058 T23). A text: what stands there is ANOTHER FILE, which
   * has this one's name. It was left alone, so this one is not in the new account. The text is which one it is
   * (`WhatStandsThere.is`). False: it is this very file.
   */
  readonly nameTaken?: string | false;
  /**
   * The target's own version marker for what we just wrote — a DAV ETag.
   *
   * Persisted so a LATER pass can tell whether the copy is still the one we
   * made. A weak ETag keeps its `W/`, because only a strong one can be sent
   * back as `If-Match` (workplan 0149 T3). Absent when the server returns none:
   * a rewrite then goes ahead unchecked (D3), and a removal is refused (D1).
   */
  readonly targetVersion?: string;
  /**
   * The rewrite was REFUSED because the target copy is no longer the one we
   * wrote. Nothing was written.
   *
   * Set only on the overwrite path, and only when the caller supplied an
   * `expectedTargetVersion` that the target no longer reports. Somebody has
   * edited our copy in the new system — which shadow migration positively
   * invites, since the whole point is that the owner can start using it — and
   * hard rule 2 puts those bytes out of reach.
   *
   * Not an error, and deliberately not thrown: a conflict is a fact about
   * ownership, not a failure to migrate. Throwing would spend one of the item's
   * five attempts and count towards the systemic-failure tripwire, both of
   * which describe something else entirely.
   */
  readonly conflicted?: boolean;
  /**
   * The rewrite was NOT SENT because the copy on the target still lists
   * guests, and the target mails its guests itself (`mailsGuestsItself`,
   * workplan 0160). Nothing was written and nobody was mailed.
   *
   * Cirrux, while it was on the list, mailed a guest a cancellation when they
   * were taken off an event (2026-11-19), and a rewrite for such a target
   * takes every guest off (`withoutGuests`). So a copy written before the
   * guests came out is left as it is, however the source changes. Not an
   * error and not a conflict: nobody edited the copy, so the ledger row stays
   * as it was and the next pass asks again.
   */
  readonly keptForGuests?: boolean;
  /**
   * The rewrite found NO COPY on the target: somebody deleted it there
   * (workplan 0168 B2). Nothing was written, and nothing was created in its
   * place: arch §11.1 leaves a deletion on the target as it is, and reports it
   * as missing. Set only on the overwrite path. Not an error, and not thrown:
   * a thrown one became a failed row, whose retry took the create path and
   * made the copy again.
   */
  readonly goneFromTarget?: boolean;
  /**
   * True when an item WE had already copied was rewritten because the source
   * version changed — the shadow-sync update path (§11.1, "the source is
   * authoritative for content").
   *
   * Distinct from `created` and from `adopted`, and the distinction is the
   * whole safety argument: this only ever overwrites bytes this tool put there
   * itself. An item the destination already held is `adopted`, never rewritten.
   */
  readonly updated?: boolean;
  /**
   * The hash of the bytes this write SENT, where the writer hashed them on the
   * way (workplan 0160 T5).
   *
   * The loop hashes `raw.content` before the write, and a file the source
   * handed over as a stream (`RawFileItem.body`) has no `content`: that hash
   * is of nothing, and a row recorded with it says every streamed file is
   * empty, to §20's checksum sample and to move detection alike. A writer that
   * streams the bytes through a hasher answers here, and the loop records
   * this. Absent, the loop's own hash stands, as it always has.
   */
  readonly contentHash?: string;
}

/** Per-call instructions for a target write. */
export interface UpsertOptions {
  /**
   * Rewrite the target item even though the ledger already has it.
   *
   * Off by default, and the default is the rule: hard rule 2 is
   * "never auto-delete/overwrite on the target". The exception this flag opens
   * is narrow and is decided by `runDomainSync`, not by the writers — it is set
   * only for an item this tool itself copied, whose source version has since
   * changed. Nothing the customer already had on the target is ever eligible.
   */
  readonly overwrite?: boolean;
  /**
   * The source version (ETag) to persist on whatever ledger row this write
   * creates.
   *
   * Passed down rather than left to the sync loop because the WRITERS record
   * first and `recordIfAbsent` is a no-op on conflict — the comment in each
   * DAV writer says so outright ("`recordIfAbsent` makes the first writer win,
   * and that is this one"). So a version the loop wrote afterwards was
   * silently discarded, every row landed with `source_version` NULL, and the
   * next pass read that as "not known" and backfilled instead of rewriting.
   * The whole feature was one pass late, and only against a real ledger: an
   * in-memory fake that does not record from the writer never sees it.
   *
   * Undefined for a source with no version — the mail shape.
   */
  readonly sourceVersion?: string;
  /**
   * The source collection to persist on whatever ledger row this write creates.
   *
   * Passed down for the same reason as `sourceVersion`: the writers record
   * first and `recordIfAbsent` no-ops on conflict, so anything the loop records
   * afterwards is discarded.
   */
  readonly collection?: string;
  /**
   * Refuse the overwrite unless the target still reports this version.
   *
   * The ETag the server gave us when we wrote this item. Supplied only on the
   * rewrite path, and only when we have one; a writer that finds the target
   * reporting something else must write NOTHING and return
   * `conflicted: true`.
   *
   * This is what keeps hard rule 2 honest over time. Ownership was being judged
   * from `status === 'copied'`, which records that we wrote the bytes once —
   * not that they are still ours. An owner who edits a migrated item in the new
   * system silently loses that edit the next time the source changes.
   *
   * Where the target can check it in the write itself, it does: DAV sends it as
   * `If-Match`, so there is no gap between reading and writing (workplan 0149
   * T3). A weak version cannot be matched that way, and keeps a read and a
   * comparison (D4).
   *
   * Absent means no check, which is the behaviour every row written before
   * migration 0023 gets, and any server that returns no ETag on PUT. Failing
   * closed instead would refuse every source change until each row had been
   * rewritten once — a protection that presents as an outage. The owner kept
   * that trade-off for rewrites (0149 D3); a REMOVAL without a version is
   * refused (`RemovalResult.unversioned`).
   */
  readonly expectedTargetVersion?: string;
  /**
   * The source's own handle for this item, to persist on the ledger row.
   *
   * Passed down for the same reason as `sourceVersion` and `collection`: the
   * writers record first and `recordIfAbsent` no-ops on conflict, so anything
   * the loop records afterwards is discarded.
   */
  readonly sourceRef?: string;
  /**
   * The address table the body was changed under (ADR-0055; workplan 0168
   * T4), or null when no address in it changed. Carried for the same race as
   * `sourceVersion`: a writer that records its own row on a create records
   * this with it. Not recorded on an adopted copy, whose bytes are the
   * target's own and were never changed by us.
   */
  readonly addressDigest?: string | null;
  /**
   * The item has its copy in another collection already, and this one is to have a copy
   * of its own (0092 T13): only what this collection holds says that it is there. A writer
   * whose collections each hold their own items has nothing to do for it.
   */
  readonly ownCopyHere?: boolean;
  /**
   * With `overwrite`: where the copy stands, by its own id. The item can have moved to another collection of the
   * source after it was copied (0092 T15), and its collection can have another place in the new account since (T33).
   * Its copy stays where it is, and what the item says now is written there. Given for appointments, tasks and
   * contacts, and then no collection is. And for a file: one that moved while the new account decided kept its copy
   * under the name it had (0058 T22), and after a way back what changes in it is written there.
   */
  readonly copyAt?: string;
}

/**
 * What a destination says about its room (workplan 0171 §6.2).
 *
 * `pool` names what the number covers, so two data types that land in the
 * same account are added together against one number rather than counted
 * twice: the JMAP account id, the IMAP quota root, the WebDAV collection URL,
 * Cirrux's workspace. Read live on *Review and start*, never stored.
 *
 * Unknown says why: the destination does not offer the number
 * (`not_offered`), it says there is no limit (`unlimited`), or it did not
 * answer the question it does offer (`not_answered`).
 */
export type DestinationCapacity =
  | { readonly known: true; readonly freeBytes: number; readonly totalBytes?: number; readonly pool: string }
  | { readonly known: false; readonly why: 'not_offered' | 'unlimited' | 'not_answered' };

/** A target mailbox store the engine writes to. NEVER deletes or overwrites (non-destructive). */
export interface TargetWriter {
  /**
   * Ensure a mailbox exists for the given folder/role; return its target id.
   *
   * `home` is the mailbox that this migration's earlier copies of the folder are in, by
   * the id this method answered then (`Ledger.collectionHomes`). Where it is still there
   * it is the one, whatever else the folder would lead to by now.
   */
  ensureMailbox(folder: MailFolder, home?: string): Promise<string>;
  /**
   * Set by a writer whose ids hold inside one mailbox only (an IMAP UID). The
   * mailbox is then written down with each copy (`LedgerRecord.targetCollection`),
   * and a removal opens that one.
   */
  readonly idsWithinMailbox?: true;
  /**
   * Idempotently write a message into the target mailbox: **create-if-absent keyed on the
   * natural key**. The implementation SHOULD verify existence on the target itself (JMAP
   * `Email/query` on header `Message-ID`; IMAP `SEARCH HEADER Message-ID`) in addition to the
   * ledger fast-path, so even an empty ledger never produces duplicates. Keywords and the
   * original receivedAt are preserved. See ADR-0020 (the ledger is a rebuildable cache).
   *
   * `ownCopyHere`: another folder of the old account holds this message too, and has its
   * copy (0092 T13). So only what THIS mailbox holds says that it is there already, for a
   * writer that otherwise asks the whole account.
   *
   * `notFromTheBin`: this migration started over (workplan 0190), and its own copies lie in the bin. One that is there and
   * nowhere else does not count as there.
   */
  upsertEmail(
    mailboxId: string,
    raw: RawMessage,
    keywords: ReadonlyArray<MailKeyword>,
    options?: { readonly ownCopyHere?: boolean; readonly notFromTheBin?: boolean },
  ): Promise<UpsertResult>;
  /**
   * Existence check for create-if-absent (ADR-0020): return the target id of an item already
   * present in `mailboxId` with this natural key (JMAP `Email/query` on header `Message-ID`;
   * IMAP `SEARCH HEADER Message-ID`), or `undefined`. `upsertEmail` relies on this so an empty
   * ledger never causes duplicates.
   */
  findByNaturalKey(mailboxId: string, naturalKey: string): Promise<string | undefined>;
  /** On a destination writer: its free space, read once, without writing (workplan 0171 §6.2). */
  capacity?(): Promise<DestinationCapacity>;
  /**
   * Patch one copy's keywords (workplan 0171 §5.3): set `change.add`, take off
   * `change.remove`, and leave every other keyword as it is. Never moves,
   * deletes or re-copies the message, and never sets the whole set.
   *
   * `targetId` is what `upsertEmail` returned for the copy. A writer whose ids
   * hold only under a version (an IMAP UID, under its mailbox's UIDVALIDITY)
   * refuses when `expectedTargetVersion` is missing. Throws when the change was
   * refused: the caller then leaves the copy and its record as they were, and
   * the change is still owed.
   *
   * OUT OF REACH is an answer, not a refusal (0092 T29): the copy is not where it
   * was written any more. Its owner filed it elsewhere in the new account, or threw
   * it away, or the folder went or was made anew. Nothing was changed, and under
   * this id nothing ever can be, so the caller does not ask again.
   *
   * Optional: a writer without it leaves its copies' keywords as written, and
   * the sync says so once per pass.
   */
  updateKeywords?(
    mailboxId: string,
    targetId: string,
    change: KeywordChange,
    options?: {
      readonly expectedTargetVersion?: string;
      /**
       * The message's own id (Message-ID), and how long the one is that we wrote. For a writer whose server can give a
       * copy another id than it had (0092 T39).
       */
      readonly naturalKey?: string;
      readonly sizeBytes?: number;
      /** And when it was sent, where another one has that id as well (0092 T17). */
      readonly sentAt?: number;
    },
  ): Promise<KeywordsPatched>;
  /**
   * When each of these copies was sent, by the email's own `Date:` line in seconds since 1970, in the order that they are asked in
   * (0092 T17). Asked about the copies of a release before alpha.61, which did not put it down: after an update about those of a whole
   * mailbox. Undefined for one that is not there any more, or that says no date.
   */
  sentAtOfCopies?(copies: ReadonlyArray<CopyThere>): Promise<ReadonlyArray<number | undefined>>;
}

/** Where a copy of an email is, as its row has it (`TargetWriter.sentAtOfCopies`). */
export interface CopyThere {
  /** Undefined where the row does not say it, as none did before alpha.57. An id that holds in the whole account needs none. */
  readonly mailboxId?: string;
  readonly targetId: string;
  readonly expectedTargetVersion?: string;
  /** Its Message-ID, which says with its number which one it is where its mailbox is not known. */
  readonly naturalKey?: string;
}

/** What came of patching a copy's keywords (`TargetWriter.updateKeywords`): nothing to say, or that the copy is out of reach. */
export type KeywordsPatched = void | { readonly outOfReach: true };

/**
 * Where a calendar, a list of tasks or an address book goes in the new account (0092 T21): by what
 * this migration did before, and otherwise by its name.
 */
export interface CollectionPlace {
  /** Where its copies are, by the ids that were answered then (`Ledger.collectionHomes`): the first that is still there. */
  readonly homes?: ReadonlyArray<string>;
  /** What other collections of the old account have there: none of these, unless the account takes no other one. */
  readonly taken?: ReadonlySet<string>;
}

/**
 * Calendar target writer for CalDAV sync.
 */
export interface CalendarTargetWriter {
  /** Ensure a calendar collection exists; return its target id. */
  ensureCalendar(folder: CalendarFolder, place?: CollectionPlace): Promise<string>;
  /**
   * Idempotently write a calendar event.
   *
   * With `options.overwrite`, rewrite one this writer already holds — the
   * shadow-sync update path. Only `runDomainSync` sets it, and only for an
   * item it copied itself whose source version has since changed.
   */
  upsertCalendarEvent(
    calendarId: string,
    raw: RawCalendarEvent,
    options?: UpsertOptions,
  ): Promise<UpsertResult>;
  /**
   * Existence check for create-if-absent.
   */
  findCalendarByNaturalKey(calendarId: string, naturalKey: string): Promise<string | undefined>;
}

/**
 * Contact target writer for CardDAV sync.
 */
export interface ContactTargetWriter {
  /** Ensure an address book collection exists; return its target id. */
  ensureContactFolder(folder: ContactFolder, place?: CollectionPlace): Promise<string>;
  /**
   * Set by a writer whose ids do not say which address book a card is in. The book is then
   * written down with each copy (`LedgerRecord.targetCollection`), for `CollectionPlace.home`.
   */
  readonly writesDownItsBook?: true;
  /**
   * Set by a writer whose account keeps one card for a contact, whatever number of books it is in, as over
   * JMAP. Then a contact in two books has no copy of its own in the second (0092 T22).
   */
  readonly oneCardInAllBooks?: true;
  /**
   * Idempotently write a contact.
   *
   * With `options.overwrite`, rewrite one this writer already holds — the
   * shadow-sync update path. Only `runDomainSync` sets it, and only for an
   * item it copied itself whose source version has since changed.
   */
  upsertContact(
    folderId: string,
    raw: RawContact,
    options?: UpsertOptions,
  ): Promise<UpsertResult>;
  /**
   * Existence check for create-if-absent.
   */
  findContactByNaturalKey(folderId: string, naturalKey: string): Promise<string | undefined>;
}

/** A file in the new account, as `FileTargetWriter.whatStandsAt` finds it under a name. */
export interface WhatStandsThere {
  /** Which file it is, and which version of it, in the server's words. Another text is another file, or an edited one. */
  readonly is: string;
  readonly sizeBytes?: number | undefined;
  /** When it last changed, where the new account says so. Our own copies have the date of their file (0058 T12). */
  readonly date?: Date | undefined;
  /**
   * What it says. Asked of a small one alone, for it is read whole (`READ_TO_COMPARE_UP_TO_BYTES`). Undefined where it cannot be
   * read at all. Throws where the server does not hand it over right now.
   */
  readonly read: () => Promise<Uint8Array | undefined>;
}

/**
 * File target writer for WebDAV sync.
 */
export interface FileTargetWriter {
  /** Ensure a directory exists; return its target id. */
  ensureDirectory(folder: FileFolder): Promise<string>;
  /**
   * Idempotently write a file.
   *
   * With `options.overwrite`, rewrite one this writer already holds — the
   * shadow-sync update path. Only `runDomainSync` sets it, and only for an
   * item it copied itself whose source version has since changed.
   */
  upsertFile(
    parentId: string,
    raw: RawFileItem,
    options?: UpsertOptions,
  ): Promise<UpsertResult>;
  /**
   * Existence check for create-if-absent.
   */
  findFileByNaturalKey(parentId: string, naturalKey: string): Promise<string | undefined>;
  /**
   * What this target has where a file of that path goes, by its own rule for names (0058 T19). For
   * some accounts two names are one: Cirrux Drive counts no capitals, and a Nextcloud keeps each
   * accent in one way. The sync asks this of a file that has no copy on record, to tell its own copy
   * of another name from what the account had already. Answered from what the writer has listed, with
   * at most a request for a name with an accent. OPTIONAL: without it a name is only itself.
   */
  standsAt?(naturalKey: string): Promise<string | undefined>;
  /**
   * And which file it is (0058 T23): undefined where nothing stands there. Throws where the server does not say, for that is
   * neither.
   */
  whatStandsAt?(naturalKey: string): Promise<WhatStandsThere | undefined>;
  /**
   * A file this target will refuse, refused BEFORE the source is asked for a
   * byte (workplan 0160 T5). OPTIONAL: a writer whose limit is a property of
   * the destination (Cirrux Drive's 2 GiB a file, its 100 MB a simple upload)
   * says so here, from the listing, and the loop records the error as the
   * item's failure without fetching it. Undefined lets the file through.
   */
  refuseBeforeRead?(item: FileItem): Error | undefined;
  /** On a destination writer: its free space, read once, without writing (workplan 0171 §6.2). */
  capacity?(): Promise<DestinationCapacity>;
}


/**
 * How final a removal on the target turned out to be.
 *
 * Reported rather than assumed, because it differs per target and an operator
 * deciding whether to press the button needs to know which one they are getting.
 *
 * - `'binned'` — the copy went to the target's own bin and the owner can still
 *   get it back for whatever window that server keeps. A Nextcloud files DELETE
 *   does this; so does moving a message into the target's `\Trash` mailbox.
 * - `'deleted'` — gone, with no recovery path from our side.
 */
export type RemovalKind = 'binned' | 'deleted';

/** Outcome of removing one item's copy from the target. */
export interface RemovalResult {
  /** How final it was. Absent when nothing was removed. */
  readonly kind?: RemovalKind;
  /**
   * The copy has been EDITED on the target since we wrote it, so nothing was
   * removed.
   *
   * The same contract as `UpsertResult.conflicted`, and for the same reason: an
   * item the owner has changed in the new system is theirs, and hard rule 2 is
   * absolute about it. Refusing here rather than in the caller keeps the check
   * where the ETag is, which is the only place it can be done without a race.
   */
  readonly conflicted?: boolean;
  /**
   * Somebody can be mailed when this copy goes, so nothing was removed: a guest
   * or an organiser on it without the mark that keeps a server from telling
   * them (`canMailSomebody`, workplan 0190), or any guest where the target
   * mails them whatever that says (`mailsGuestsItself`, 0160).
   *
   * Cirrux mailed each guest a cancellation when an event they were on was
   * deleted (2026-11-19). Asked at every target, of the copy that it holds,
   * just before the DELETE would have gone.
   */
  readonly keptForGuests?: boolean;
  /**
   * No version was recorded for this copy, so nothing was removed (workplan
   * 0149 T3, the owner's D1).
   *
   * Without one there is no way to tell whether somebody has changed the copy
   * in the new system since we wrote it, and removal is the one operation that
   * cannot be undone, so it fails closed. A weak version counts as none: it
   * can never match an `If-Match` (RFC 9110 §13.1.1). Answered by a writer
   * whose target records versions; one that records none by design (JMAP mail)
   * never says it.
   */
  readonly unversioned?: boolean;
  /**
   * The server cannot take out this one alone, so nothing was removed: whatever somebody marked as deleted beside it would go with it. An IMAP server
   * with neither MOVE nor UIDPLUS (RFC 6851, RFC 4315; workplan 0190, 2027-01-02).
   */
  readonly othersWouldGo?: true;
  /**
   * What was copied as a draft is none any more, so it was left as it is: its owner finished it there, and with some mail programs sent this very message
   * (`ofADraft`; workplan 0190, 2027-01-02). Not `conflicted`, for no version of a mail is compared.
   */
  readonly noDraftAnyMore?: true;
  /**
   * What is there can be this copy, and nothing says for sure that it is, so nothing was removed: a server gave it another id, and two are there that are the
   * same (workplan 0190, 2027-01-02).
   */
  readonly unsure?: true;
  /**
   * The server has the copy under this id, and no more under the one in the books (0092 T39). Asked with `comesAgain` alone. Whoever found it there since
   * has it in the books by this one, and whether anybody did is the caller's to ask before it goes.
   */
  readonly nowAs?: string;
  /**
   * With `onlyLook`: the copy is not there any more, or lies in the bin already. Then there is nothing to remove, and nothing of it
   * left (workplan 0190).
   */
  readonly gone?: true;
}

/**
 * A target writer that can remove a copy it wrote.
 *
 * OPTIONAL, and deliberately a separate interface rather than a method on the
 * four target ports. Removal is the one destructive capability in this product,
 * so a writer has to opt in by implementing it, and a writer that has not
 * implemented it makes `applyDeletion` REFUSE with that reason rather than
 * silently doing nothing. Bolting it onto `TargetWriter` would have made every
 * test double and every future writer destructive-capable by default.
 */
export interface TargetRemover {
  /**
   * Remove the copy identified by `targetId`, binning it where the target has a
   * bin and deleting it outright where it does not.
   *
   * `expectedTargetVersion` is the version marker we recorded when we wrote the
   * item. When supplied, the writer must remove NOTHING and answer
   * `conflicted: true` if the target reports anything else — the mirror of the
   * overwrite protection on `UpsertOptions`. When absent, a writer whose target
   * records versions must remove nothing and answer `unversioned: true`
   * (workplan 0149 T3).
   *
   * `collection` is the collection recorded on the ledger row, passed because
   * NOT EVERY TARGET ID IS GLOBALLY UNIQUE. A JMAP Email id and a DAV href both
   * identify an object on their own, so those writers ignore this. An IMAP UID
   * does not: it is only meaningful inside one mailbox, and the same number
   * names a different message in the next one. A writer whose ids are
   * collection-scoped MUST refuse rather than guess when this is absent or
   * empty — guessing on the one destructive operation in the product means
   * removing a message nobody asked about.
   *
   * `writtenIn` is the collection the copy was put in, as the TARGET named it
   * (`LedgerRecord.targetCollection`), and goes before `collection`: that one is
   * the old account's name for it, which a writer has to turn into its own.
   *
   * `goneCounts` says that a copy which is no longer there counts as removed,
   * and is to be answered as this writer would have removed it (2026-12-24).
   * The caller's to know: an earlier try of the same removal was sent and never
   * written down, or the copy is a second one. Without it a mail server's writer
   * answers that it removed nothing, because a message that is not in its
   * mailbox may have been moved by its owner, and a JMAP one passes on the
   * server's *not found*, which a wrong id gets as well. The DAV writers and
   * Cirrux count it always.
   *
   * `naturalKey`, `sizeBytes` and `otherCopies`, of mail alone (0092 T39): the message's own id, how long the
   * one is that we wrote, and the ids of the copies that the books have of it beside this one. A mail server can
   * give a copy another id than it had when it was made, so what is not found is not gone yet. Where another one
   * is there that can be it, nothing is removed, and nothing is called gone.
   */
  removeItem(
    targetId: string,
    options?: {
      readonly expectedTargetVersion?: string;
      readonly collection?: string;
      readonly writtenIn?: string;
      readonly goneCounts?: boolean;
      readonly naturalKey?: string;
      readonly sizeBytes?: number;
      readonly otherCopies?: ReadonlyArray<string>;
      /** And when it was sent, where another one has that id as well (0092 T17). */
      readonly sentAt?: number;
      /**
       * Look at everything that is looked at before a removal, answer what would come of it, and remove nothing (workplan 0190).
       * What somebody confirms is counted this way, so the count and the removal are one path through one writer. A writer that
       * does not know this option would remove. So it says that it does (`LooksBeforeItRemoves`), and no other is asked.
       */
      readonly onlyLook?: boolean;
      /**
       * Nobody threw this away: it goes because a migration starts over, and is to come again (workplan 0190). A writer that looks for an item in
       * the whole account, its bin included, marks it there. Then no other migration, nor a new one of the same old account, calls it there already.
       *
       * And where the server gave a letter another id since, one that says so finds it by what it is (`RemovalResult.nowAs`): the old account has it still, so of two
       * that are the same nothing is lost with either. On a press for one that is gone there, it is left.
       */
      readonly comesAgain?: true;
      /**
       * Of mail: it was still being written when it was copied (workplan 0190, 2027-01-02), and then it goes only while it still is a draft. A mail program can
       * send a draft as it is, and from then on that very message is the letter that its owner wrote. `marked`: our copy got the mark of a draft
       * (`$draft`, `\Draft`), so that has to be on it. `unmarked`: its server gave it none, and then it has to lie in a folder of drafts.
       */
      readonly ofADraft?: 'marked' | 'unmarked';
      /**
       * Of mail: the folder of the old account that it came from, as `ensureMailbox` gets it. Where the books do not say in which mailbox a copy was put
       * (`writtenIn`), that follows from this one. Told where it is known.
       */
      readonly folder?: { readonly path: string; readonly name?: string };
    },
  ): Promise<RemovalResult>;
}

/** A writer whose `removeItem` takes `onlyLook`. Asked before anything is counted: without it, nothing is, and nothing is removed. */
export interface LooksBeforeItRemoves extends TargetRemover {
  readonly looksBeforeItRemoves: true;
}
export const canOnlyLook = (target: unknown): target is LooksBeforeItRemoves =>
  canRemove(target) && (target as Partial<LooksBeforeItRemoves>).looksBeforeItRemoves === true;

/** A folder, a calendar, an address book or a list of tasks that a writer MADE in the new account (workplan 0190). Never one that it found. */
export interface PlaceMade {
  /** What the writer knows it by: the id that the server gave it, or its path from the top of the account, its destination folder in it. */
  readonly targetId: string;
  /** What its owner calls it there. */
  readonly name: string;
  /** How many places it lies in, for the deepest to go first. 0 at the top. */
  readonly depth: number;
  /**
   * What tells it from another one that has its id or its path later, beside the name (workplan 0190, 2027-01-02): the numbering of a mailbox at an IMAP server,
   * the number that a Nextcloud gives a folder, the folder that one at Cirrux was made in. Each writer's own word, and absent where its server has none.
   */
  readonly madeAs?: string;
}

/**
 * Whether a place has another name now than was written down. One that does not say its name is not known to. Some servers put an accent together in another way.
 */
export const hasAnotherName = (now: string | undefined, was: string | undefined): boolean => {
  const [isCalled, wasCalled] = [now, was].map((name) => (name ?? '').normalize('NFC').trim());
  return isCalled !== '' && wasCalled !== '' && isCalled !== wasCalled;
};

/** What became of a place that may go. */
export type PlaceRemoval =
  | { readonly removed: RemovalKind }
  /** It is not there any more. */
  | { readonly stays: 'gone' }
  /**
   * What has its id or its path now is not what was written down: its owner gave it another name, or threw it away and made one anew, or it is that of a whole
   * new account (workplan 0190, 2027-01-02). Said also while it is empty.
   */
  | { readonly stays: 'another_one' }
  /**
   * Something lies in it, which can be a folder as well. `onlyPlaces` are the ids of what lies in it, told where the whole of it was read and
   * each of them is a place. So whoever may have those go can be asked about this one too.
   */
  | { readonly stays: 'not_empty'; readonly onlyPlaces?: readonly string[] }
  /** It is one that an account has by itself: its inbox, its bin, its own calendar. */
  | { readonly stays: 'the_accounts_own' }
  /** The server cannot be held to "only while it is empty", or said no. */
  | { readonly stays: 'refused' };

/**
 * A writer that says which places it makes, and removes one while it is empty (workplan 0190). ONLY WHILE IT IS EMPTY: the server is asked
 * right before, and the removal itself says so where the protocol has a word for it. A DELETE of a WebDAV folder takes all that is in it.
 * So where that word is not understood, a place goes only if its server keeps what it removes in a bin. It THROWS when it cannot be asked.
 */
export interface TargetPlaces {
  /** Who is told of each place, right after the server said that it is made. Set by the pass, before it has one made. */
  tellWhatYouMake(tell: (made: PlaceMade) => Promise<void>): void;
  /** `was` is what was written down of it when it was made, or what somebody was told when they said that it may go. Only that one goes. */
  removePlace(targetId: string, options?: { readonly onlyLook?: boolean; readonly was?: Pick<PlaceMade, 'name' | 'madeAs'> }): Promise<PlaceRemoval>;
  /**
   * Where a collection of the old account went, and what it lies in, from the top down. Makes nothing. Only what is there: where the place
   * itself is gone, what it lay in can still be. For what was made before anybody wrote that down. `folder` is the one that `ensure…` gets, so with
   * the destination folder in its path for a writer that does not put it there itself (`ownsTargetFolderPrefix`).
   */
  placesOf(folder: { readonly path: string; readonly name?: string }, homes?: ReadonlyArray<string>): Promise<ReadonlyArray<PlaceMade>>;
}
export const hasPlaces = (target: unknown): target is TargetPlaces => {
  const { tellWhatYouMake, removePlace, placesOf } = (target ?? {}) as Partial<TargetPlaces>;
  return typeof tellWhatYouMake === 'function' && typeof removePlace === 'function' && typeof placesOf === 'function';
};

/** Does this object implement {@link TargetRemover}? */
export function canRemove(target: unknown): target is TargetRemover {
  return typeof (target as TargetRemover | undefined)?.removeItem === 'function';
}

/**
 * Ask the target whether a copy is REALLY there (ADR-0030, amended).
 *
 * OPTIONAL, and separate from `TargetRemover` for the same reason that one is
 * separate: a writer opts in, and one that has not makes the caller refuse
 * rather than assume.
 *
 * WHY IT EXISTS. `applyRelocation` removes the target's old copy of a moved
 * file, and the only thing that makes that admissible is the same bytes being
 * present under the new key. It was checked against the LEDGER — and the ledger
 * is a claim, not the target. ADR-0024 deliberately removes-then-records, so a
 * crash or a failed write between the two leaves a row saying `copied` for a
 * copy that is already gone. Trusting such a row is how the last copy of a file
 * gets destroyed by an operation that reports the opposite.
 *
 * So the destructive path asks. A writer that cannot answer does not get to
 * host this operation.
 */
export interface TargetPresenceCheck {
  /**
   * Is `targetId` still on the target?
   *
   * `false` means confidently absent. THROW rather than answer `false` when the
   * question could not be put — a network error, a permission problem, a
   * timeout. The caller treats an exception as "do not proceed", and treating
   * an outage as absence is how a removal gets authorised by a broken network.
   *
   * `collection` is passed for the same reason `removeItem` takes one: not
   * every target id is meaningful on its own.
   */
  hasItem(
    targetId: string,
    options?: { readonly collection?: string },
  ): Promise<boolean>;
}

/** What a target says of a copy, held against the version that was recorded when it was written (0058 T31). */
export type StandsAs =
  /** It is there, in the version that we wrote. */
  | 'written'
  /** It is there, and somebody changed it, or put something else in its place, or put it somewhere else. */
  | 'changed'
  /** Confidently absent, as `hasItem` says it. */
  | 'gone'
  /** It is there, and nothing says in which version: none was recorded, or the target gives none, or one that is no proof. */
  | 'unknown';

/**
 * A target that can say whether a copy is still what we wrote (0058 T31, 2027-01-02).
 *
 * `hasItem` says that something is there. Before the OLD copy of a file goes, that is not enough: its owner can have worked on the new one
 * since, or put another file in its place, and then the old copy is the only one left that holds what came over. So the new copy has to
 * be as it was written. THROW when it cannot be asked, as `hasItem` does.
 */
export interface TargetStandsAs {
  /**
   * @param path the path that its file has now, for a target whose id says nothing of where a copy stands. Somebody can have thrown the
   *   whole folder away, or moved it, and the copy in it is as it was. Or it stands under another name, after a switch that was undone.
   */
  standsAs(targetId: string, recordedVersion: string | undefined, path?: string): Promise<StandsAs>;
}

/**
 * A target whose names stand for the files themselves, and that can say whether it keeps two apart that differ in capitals alone (0058 T31,
 * 2027-01-02). On a Windows or a Mac disk they are one file, so the old copy of a file that moved can be its new one. Undefined where it
 * cannot be told. Asked of a copy whose new one can be that: the asking can leave a name in a server's list (`keepsNamesApart` in engines).
 */
export interface TargetKeepsNamesApart {
  keepsNamesApart(targetId: string): Promise<boolean | undefined>;
}

/** Does this object implement {@link TargetKeepsNamesApart}? */
export function canSayNamesAreApart(target: unknown): target is TargetKeepsNamesApart {
  return typeof (target as TargetKeepsNamesApart | undefined)?.keepsNamesApart === 'function';
}

/**
 * A mail source whose listing gives no size for a message, and that can say how large a folder is as a whole (0171 T14, 2027-01-02). It is for the count
 * before the start alone, which says about how much there is to copy. Undefined where the account does not say it. It does not throw: that a size is
 * missing is no reason for a count to fail.
 */
export interface SaysHowLargeAFolderIs {
  bytesIn(folder: MailFolder): Promise<number | undefined>;
}

/** Does this object implement {@link SaysHowLargeAFolderIs}? */
export function saysHowLargeAFolderIs(source: unknown): source is SaysHowLargeAFolderIs {
  return typeof (source as SaysHowLargeAFolderIs | undefined)?.bytesIn === 'function';
}

/** Does this object implement {@link TargetStandsAs}? */
export function canSayHowItStands(target: unknown): target is TargetStandsAs {
  return typeof (target as TargetStandsAs | undefined)?.standsAs === 'function';
}

/** Does this object implement {@link TargetPresenceCheck}? */
export function canConfirmPresence(target: unknown): target is TargetPresenceCheck {
  return typeof (target as TargetPresenceCheck | undefined)?.hasItem === 'function';
}

/** One existing item discovered on the target during reindex/adoption (ADR-0020). */
export interface TargetEntry {
  /** Natural key as stored on the target (e.g. Message-ID). */
  readonly naturalKey: string;
  /**
   * Target-side id (e.g. a JMAP Email id).
   *
   * For the DAV writers this is a path in the WRITER'S coordinate system —
   * leading slash, relative to the configured endpoint — because that is what
   * `buildUrl` consumes and what the write path records. Never the server's
   * own href: those come back endpoint-absolute, and one fed through
   * `buildUrl` carries the DAV prefix twice. `targetIdRelativeTo` converts.
   */
  readonly targetId: string;
  /** Mailbox/folder the item lives in on the target. */
  readonly mailboxId: string;
  /** Content hash, if cheaply available from the listing; used as a fallback key. */
  readonly contentHash?: string;
  /**
   * Size in bytes as the target reports it, when the listing already carries it
   * (JMAP `size`, IMAP `RFC822.SIZE`, DAV `getcontentlength`).
   *
   * This is what lets verification report `totalBytesTarget` as a real
   * measurement. Leave it undefined rather than guessing: an estimated total is
   * indistinguishable from a measured one in the report, and the whole point of
   * the field is that it was measured.
   */
  readonly sizeBytes?: number;
  /** Of an email, when it was sent, by its own `Date:` line (`MailItem.sentAt`): which one it is, where several have one Message-ID (0092 T17). */
  readonly sentAt?: number;
}

/**
 * Reads existing items off the target to rebuild idempotency state (ADR-0020, workplan T9).
 * Used when the ledger is empty but the target is non-empty (a fresh reinstall), and on demand.
 * Enumeration is header/metadata-only (Message-ID / UID / path) and may be large — implementations
 * SHOULD page; the async iterable lets callers stream without loading everything into memory.
 */
export interface TargetReindexer {
  /** Stream every existing item's natural key + target id (optionally scoped to one mailbox). */
  listEntries(mailboxId?: string): AsyncIterable<TargetEntry>;

  /**
   * Hash the item's content AS STORED ON THE TARGET, for §20 checksum sampling.
   * Called only for sampled items, so it may fetch the body.
   *
   * Implement this ONLY where the target stores the bytes verbatim, so the
   * result is directly comparable to the source hash the ledger recorded —
   * mail (a JMAP blob / IMAP `BODY[]` is the message as submitted) and files
   * (WebDAV serves back what was PUT).
   *
   * Deliberately NOT implemented for CalDAV/CardDAV: servers re-serialize
   * iCalendar and vCard (property reordering, re-folded lines, their own
   * PRODID), so a hash of what comes back would differ from the source hash for
   * every single item — reporting a healthy migration as 100% corrupt. Leaving
   * it out means those samples are counted as `checksumUnavailable`, which says
   * "not measured" instead of inventing a verdict.
   *
   * Return undefined when this particular item's content cannot be read;
   * the sample is then counted as unavailable rather than as a mismatch.
   *
   * `scheme` SAYS WHICH QUESTION TO ANSWER, and answering a different one is
   * worse than answering none (ADR-0046, 0042 T7). The ledger's stored hash
   * carries the scheme that made it; the caller reads that and asks for the
   * same one back, because a value taken one way and a value taken another way
   * say nothing about each other. An implementation that cannot produce the
   * scheme it was asked for returns **undefined** — "not measured", which is
   * already this method's answer for anything it cannot read — and never a
   * hash of a different kind, which would be a comparison nobody made.
   * Omitted means `bytes`, which is what every caller wanted before renderings
   * existed and what every row without a tag still means.
   */
  contentHashFor?(entry: TargetEntry, scheme?: TargetHashScheme): Promise<string | undefined>;
}

/**
 * Which way to hash what the target holds — see `contentHashFor`.
 *
 * Two, not three: this is not the ledger's tag vocabulary (`cal1:`, `zip1:`,
 * untagged) but the question a target can be ASKED. A caller maps a stored
 * tag onto one of these; a target answers it or answers nothing.
 */
export type TargetHashScheme = 'bytes' | 'container-parts';

/** One row of idempotency state. */
export interface LedgerRecord {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly itemType: DiscoveryDomain;
  readonly naturalKeyHash: string;
  /**
   * The item's own identifier in plain text — a Message-ID, a UID, a file path.
   *
   * NOT a key: `naturalKeyHash` above is what every lookup and every action
   * uses, and nothing reads this to find a row. It exists so the confirmed list
   * can say WHICH item a row is, which is the whole point of a document
   * somebody empties their old account on the strength of (see
   * `confirmed-list.ts`, where §17's exception for it is argued).
   *
   * Optional, and `''` means "not recorded" — which is every row written before
   * 2026-09-12, because the ledger hardcoded `''` here with a comment saying a
   * caller would set it while this field did not exist for one to set. A caller
   * with nothing to say leaves the column alone rather than blanking it, the
   * same rule `collection` and `sourceRef` follow.
   */
  readonly naturalKey?: string;
  /**
   * The name a PERSON calls this item: an event's SUMMARY, a contact's FN.
   *
   * Beside `naturalKey`, never instead of it. The key is what the source calls
   * the item and is unique; this is what its owner calls it and is not. Two
   * people named Jan Jansen are two rows, keyed apart and labelled the same,
   * and that is correct.
   *
   * Absent for a domain whose key is ALREADY the name (a file's path) and for
   * one whose name this code cannot yet read (a mail Subject lives behind RFC
   * 2047 encoded-words). See `displayNameForCalendar` in `hash.ts` for which
   * domains fill it and why the other two do not.
   *
   * Optional and never blanked, the same rule `naturalKey` follows: a caller
   * with nothing to say leaves the column alone rather than erasing what an
   * earlier pass recorded.
   */
  readonly displayName?: string;
  /**
   * WHAT WE CORRECTED IN THIS ITEM'S BYTES ON THE WAY OUT (workplan 0124 T1).
   *
   * One sentence per correction, joined — naming the line, the property and the
   * parameter, and never a value. Absent is the ordinary answer and means
   * nothing was corrected; it is NOT the same as "we did not look", because the
   * repair runs on every card and answers empty for a well-formed one.
   *
   * This is the guard rail that makes repairing somebody's content acceptable
   * at all. A pass must never quietly do something to a customer's data — so
   * the change lives on the row they can read, not in a log nobody does. If the
   * rule ever fires where it should not, this is where the evidence is.
   */
  readonly repaired?: string;
  /**
   * THE ADDRESS TABLE THIS COPY WAS WRITTEN UNDER (ADR-0055; workplan 0168
   * §3.1, T4, S4): `addressTableDigest` of the confirmed rows that decided its
   * bytes, or null when no address in it changed. Absent from a record means
   * nothing to say: `recordUpdate` then keeps what the row holds. Null means
   * "written with no change", and is written. Never set for mail or files.
   */
  readonly addressDigest?: string | null;
  /**
   * THE CHANGE THIS COPY WAITS FOR (workplan 0168 §3.1, S3; ledger migration
   * 0074): set by a pass that found the copy should carry another digest and
   * did not write it (past the cutover without a press, no version to guard
   * the write, a source change after the cutover, guests a target would
   * mail), to `addressDigestDue` of what it should carry. Null once a pass
   * writes the copy, or finds it carries what the table says. A copy for
   * which `waitsForAnAddressChange` holds is never a match. Absent from a
   * record means nothing to say, as `addressDigest`.
   */
  readonly addressDigestDue?: string | null;
  /**
   * Read only: a pass past the data type's cutover left this copy because its
   * source changed after the switch, while a change was due for it
   * (`item.address_left_at`, ledger migration 0075; ADR-0055 decision 6).
   * Written through `markAddressChangeDue`'s `left`, never through a record.
   */
  readonly addressLeft?: boolean;
  readonly contentHash: string;
  readonly targetId: string;
  /**
   * The collection the copy was put in, as the TARGET names it, for a writer whose
   * ids hold inside one alone (`TargetWriter.idsWithinMailbox`): the path of an IMAP
   * mailbox (0092 T7). Kept beside the id, in `item.target_ref`. Absent on a row that
   * was written before 2026-12-31, whose copy is where `collection` says.
   */
  readonly targetCollection?: string;
  /**
   * On an `adopted` row of a file, what its writer found at `targetId` (0058 T23). A text: ANOTHER FILE, which has this
   * one's name, and which one (`WhatStandsThere.is`). This one is not in the new account. Once that name is free there, a
   * pass copies it after all. The empty text: and the old account has no such file any more. False: it was this very file.
   * Absent: nobody looked, for an earlier release found it.
   */
  readonly nameTaken?: string | false;
  /**
   * Of an email, when the one was sent that this copy was made of (`MailItem.sentAt`), kept beside the id in `item.target_ref`
   * (0092 T17). Several emails can have one Message-ID, and this says which of them it is. Absent on a row of a release before
   * alpha.61, of a draft, and where the email does not say it with a time zone.
   */
  readonly sentAt?: number;
  /** ISO 8601 timestamp the row was first recorded. */
  readonly createdAt: string;
  /** Size in bytes of the item (optional for backward compatibility). */
  readonly sizeBytes?: number;
  /** Status of the item sync (copied, updated, skipped, failed, etc.). */
  /**
   * `'adopted'` means the item was already on the target under our natural key,
   * so nothing was written. Kept distinct from `'updated'`: both mean "not
   * created", but only this one says the destination account was not empty.
   */
  readonly status?:
    | 'pending'
    | 'copied'
    | 'updated'
    | 'adopted'
    | 'skipped'
    | 'failed'
    /**
     * The owner saw a parked failure and chose to migrate without this item.
     * Terminal: never retried, and verification counts it as knowingly
     * excluded rather than missing. See migration 0021.
     */
    | 'left_behind'
    | 'deleted_source'
    /**
     * The owner decided a source deletion should follow through, and this
     * tool removed the target's copy. Terminal, and the ONLY status that
     * records something this product destroyed.
     *
     * The row is deliberately kept: it is the record that the item existed,
     * was migrated, and was then removed on a specific date by a specific
     * decision. Deleting the row instead would leave no trace of any of it.
     *
     * The name and the CHECK constraint have existed since migration 0001 and
     * nothing ever wrote this value — the fifth vacant slot in this schema,
     * after `collection`, `target_version`, `absent_passes` and `source_ref`.
     * It is used rather than replaced because it is exactly right, and because
     * `isOnTarget` had to learn about it either way: read as "on the target",
     * a tombstoned row makes §20 verification expect bytes that were removed
     * on purpose.
     */
    | 'tombstoned'
    /**
     * A name this document had under another export policy, now recorded
     * under the one the current policy gives it (workplan 0042 T8 (b),
     * migration 0056), or a name that nothing has any more (0058 T21). Only a
     * row that never reached the target ends this way, so it is not on the
     * target, not an open problem, and not a decision: if the name itself
     * comes back, the row is tried again.
     */
    | 'superseded';
  /**
   * The same document under the name the current export policy gives it.
   *
   * On a `superseded` row, the row that took over from it (0042 T8 (b)), where one did. On a
   * copy still on the target (`copied` or `updated`), the row it is an earlier
   * export of: the document was exported again under another name, and this
   * copy is what the earlier policy left (`Ledger.markEarlierExports`). Absent
   * on every other row.
   */
  readonly supersededByNaturalKeyHash?: string;
  /**
   * Which item this row is a further place of: the `naturalKeyHash` of the row of the
   * first folder it was copied from (0092 T13, 2026-12-31). The old account holds the
   * message in this row's `collection` too, and this is the copy made of it there. Its
   * own key is made of that hash and the folder (`placeKeyHash`), so a row stays one
   * item in one place. Absent on every other row.
   */
  readonly placeOf?: string;
  /**
   * The SOURCE collection this item lived in when we copied it.
   *
   * The column has existed since 0001 and nothing ever wrote it — every row
   * carried `''`. So the ledger could say WHAT had been migrated and never
   * WHERE it came from, which makes a move undetectable: for a stable-key
   * domain the item simply reappears under a different folder and the ledger
   * has nothing to compare against.
   *
   * Empty string means "not recorded" — every row written before this — and is
   * never treated as a move. Guessing would turn a whole corpus into moves on
   * first upgrade.
   */
  readonly collection?: string;
  /**
   * The TARGET's own version marker (an ETag) for our copy, as we last wrote it.
   *
   * The mirror of `sourceVersion`: that one says what the source looked like
   * when we read it, this one says what the target looked like when we left it.
   * Compared before any rewrite — if the target reports something else, the
   * copy has been edited in the new system and is no longer ours to replace.
   *
   * An ETag rather than a hash of the bytes on purpose: CalDAV and CardDAV
   * servers may normalise what they store, so a re-read can differ from what we
   * sent for reasons that have nothing to do with anyone editing it. The ETag
   * is minted after any normalisation.
   *
   * Absent means "not known": it never blocks a write (0149 D3), and it always
   * blocks a removal (D1, `RemovalResult.unversioned`). See migration 0023.
   */
  readonly targetVersion?: string;
  /**
   * The SOURCE's own handle for this item — a DAV href.
   *
   * The bridge from a removal report back to an item. CalDAV and CardDAV speak
   * RFC 6578 `sync-collection`, which reports a deleted object as its HREF with
   * a 404 status; a removed object has no body left, so the href is all there
   * is. Our natural key for those domains is the UID, which lives inside that
   * body — without the href recorded at copy time, "this href is gone" cannot be
   * turned into "this item is gone" and the report is unusable.
   *
   * Absent means not recorded: every row written before migration 0025, and any
   * source with no stable per-item handle. Those items cannot be matched against
   * a removal report and fall back to the absence-counting in 0024.
   */
  readonly sourceRef?: string;
  /**
   * Where the SOURCE lists this item now, when that is no longer `collection`.
   *
   * Absent means "not moved". Together the two say "we put it here, the source
   * has since put it there" — `collection` deliberately keeps describing where
   * the target's copy actually is, because that is the only place it is.
   */
  /**
   * Consecutive complete scans that failed to find this item on the source.
   *
   * 0 or absent means "present, or never checked". See migration 0024 for why
   * this is a count and not a flag.
   */
  readonly absentPasses?: number;
  /**
   * When the SOURCE first reported this item as removed (RFC 6578).
   *
   * Absent means it has told us nothing — which is always the case for mail and
   * files, neither of which has such a report. Evidence of a different KIND from
   * `absentPasses`, not a stronger degree of it: see {@link DeletionEvidence}.
   */
  readonly deletionReportedAt?: string;
  /**
   * When a copy of this item was first found in the owner's bin on the source.
   *
   * Absent means we have not seen it there — including for every domain whose
   * source has no bin we can read. See {@link DeletionEvidence}.
   */
  readonly deletionTrashedAt?: string;
  /** When the owner decided to keep the target's copy of a vanished item. */
  readonly deletionAcknowledgedAt?: string;
  /**
   * When this tool REMOVED the target's copy, following the owner's decision.
   *
   * The audit trail for the only destructive thing this product does. Present
   * only alongside `status: 'tombstoned'`, and what distinguishes an applied
   * decision from a `keep` — both close the queue entry, and only one of them
   * took something away.
   */
  readonly deletionAppliedAt?: string;
  readonly movedToCollection?: string;
  /**
   * The source's handle for the item in that collection, for a move under the same key that
   * the pass was sure of (0092 T15, 2026-12-31). `sourceRef` stays the one it had where its
   * copy was made from. What the source lists or reports as removed under this one is this
   * item. Absent where nothing moved, and on a row whose move nobody could be sure of.
   */
  readonly movedRef?: string;
  /**
   * The natural key the item is listed under NOW, when that key changed too.
   *
   * Present only for a RELOCATION — a path-keyed item whose move or rename
   * produced a new key, correlated by content hash (ADR-0030). A mail or
   * calendar item keeps its key when it moves, so this stays absent for them,
   * and that absence is load-bearing: `applyRelocation` is offered only where
   * this is set, because the whole safety argument is that the same bytes are
   * already on the target under THIS key.
   */
  readonly movedToNaturalKeyHash?: string;
  /**
   * The move above was paired by the source's own id, not by equal bytes
   * (workplan 0042 T10): a renamed Google document whose two exports differ
   * byte for byte. Apply then asks for the same id instead of the same bytes.
   */
  readonly movedByIdentity?: boolean;
  /**
   * When the move above was RECORDED (migration 0013). Re-stamped when the
   * destination changes — a move somewhere new is a new report — and cleared
   * with the move. The queue's age, and ADR-0031's survived-a-pass gate.
   */
  readonly movedRecordedAt?: string;
  /**
   * When the owner saw the move and chose to leave the target alone (§11.2).
   *
   * Absent while the move is still open. Cleared automatically if the item
   * moves AGAIN somewhere else — a decision about one arrangement is not
   * consent to every later one.
   */
  readonly moveAcknowledgedAt?: string;
  /**
   * How many times this item has been attempted and failed. Attempts, and
   * nothing else.
   *
   * Reset to 0 by an operator RETRY, and by a copy of the same item that was
   * written: they are failures in a row (0125 T9). Reaching `MAX_ITEM_ATTEMPTS` is one of
   * the two ways an item stops being retried automatically; `parkedAt` is the
   * other, and it does not wait for a count. Until 2026-09-14 parking was
   * written INTO this number, which put "5 tries" in front of an owner for a
   * policy refusal attempted once.
   */
  readonly attemptCount?: number;
  /**
   * When this item stopped being retried and started waiting on a person.
   *
   * Absent means it is still in the automatic lane. A decision-class failure
   * (see `isDecisionError`) is parked on its FIRST attempt — a policy that
   * answers the same way every pass is not something to try five times — so
   * `attemptCount` alone cannot say whether an item is parked, and since
   * migration 0046 it no longer pretends to.
   */
  readonly parkedAt?: string;
  /**
   * The last error, verbatim.
   *
   * The whole point of the failure queue: an operator cannot choose between
   * retrying and accepting without knowing what the server actually said. Hard
   * rule 9 — never mask errors — and per-item isolation only respects it if
   * the error survives somewhere durable.
   *
   * Server-side only in the sense that it is never a metric LABEL (§17); it is
   * ledger data and is exposed on the operator's own status surface.
   */
  readonly lastError?: string;
  /**
   * What KIND of failure `lastError` was (migration 0049).
   *
   * On the RECORD as well as on `ItemFailure` so the in-memory ledger can hold
   * what the real one stores: a fake that dropped this would let a test assert
   * a remedy the product never wrote, which is the shape of mistake every
   * other comment in that file exists to prevent.
   */
  readonly lastErrorCategory?: FailureCategory;
  /**
   * The SOURCE's own version marker for the item as we last copied it — a DAV
   * ETag, and nothing else today.
   *
   * This is what makes a weeks-long shadow sync current rather than a one-shot
   * copy. §11.1: "the source is authoritative for content." Without a version
   * to compare, the ledger can only answer "have I seen this natural key",
   * which is true forever once an item is copied — so an event rescheduled in
   * week two would still be the week-one version at cutover.
   *
   * Deliberately opaque: the sync loop compares it for EQUALITY and never
   * parses or orders it. An ETag is an opaque validator per RFC 9110 §8.8.3,
   * and a server is free to change its shape.
   *
   * Undefined means "not known", which is the honest state for a row written
   * before this column existed and for any source that offers no version.
   * Neither is treated as changed — see `runDomainSync`.
   */
  readonly sourceVersion?: string;
}

/**
 * One sharing-queue row (ADR-0032): a grant the §14.2 inventory discovered,
 * held as a checklist item. `open` is the only state without a decider —
 * every settled row answers who and when, which is what makes the queue a
 * checklist rather than a report.
 */
/** One settled setup step. Absence of a row means the step is still open. */
export interface SetupStepRow {
  readonly id: string;
  readonly side: 'source' | 'target';
  readonly provider: string;
  readonly stepKey: string;
  readonly state: 'open' | 'done' | 'skipped';
  readonly decidedBy?: string;
  readonly decidedAt?: string;
}

export interface ShareGrantRow {
  readonly id: string;
  readonly grantHash: string;
  readonly subject: string;
  readonly onLabel: string;
  readonly grantee?: string;
  readonly role: string;
  readonly viaLink: boolean;
  /** The grant verbatim, in the source's own words — evidence, never parsed. */
  readonly raw: string;
  /** mapGrant's two verdicts: a clean target equivalent exists, or a person decides. */
  readonly verdict: 'clean' | 'manual';
  /** What it corresponds to on the target / what to do instead. */
  readonly verdictTarget: string;
  /**
   * The same line in Dutch, without the English developer note (UX sweep,
   * 2026-10-17). Never stored: the sharing GET says it on each read, with
   * `verdictTargetFor`. Absent from an older server, and then the English is
   * what a Dutch reader reads.
   */
  readonly verdictTargetNl?: string;
  readonly state: 'open' | 'applied' | 'done_manual' | 'skipped';
  readonly stateReason?: string;
  readonly decidedBy?: string;
  readonly decidedAt?: string;
  readonly scannedAt: string;
  /**
   * Where the thing sits, in the SOURCE's own ids (workplan 0123 T4) — what
   * `groupShareGrants` folds a folder's contents on. All three optional, and
   * absent is a real answer: a row the source could not place is listed on its
   * own, never folded under a container on a guess (hard rule 9). Rows scanned
   * before migration 0053 have none of them and group again on the next scan.
   */
  readonly itemKey?: string;
  readonly parentKey?: string;
  readonly isContainer?: boolean;
}

/** Idempotency ledger. UNIQUE(tenantId, mappingId, itemType, naturalKeyHash). Non-destructive. */
/**
 * One name a listed document would have had under another export policy
 * (workplan 0042 T8 (b)). See `Ledger.supersedeFormerNames`.
 */
export interface FormerName {
  /** The key the document had, or would have had, under another policy. */
  readonly formerNaturalKeyHash: string;
  /** The key this pass listed it under. */
  readonly naturalKeyHash: string;
  /** The source's own handle for the document, when it has one. */
  readonly sourceRef?: string;
}

export interface Ledger {
  /** Look up an existing record by natural key. */
  find(
    tenantId: TenantId,
    mappingId: MappingId,
    itemType: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<LedgerRecord | undefined>;
  /**
   * Look up many records at once, by natural key (2026-09-29). The map holds
   * the rows that exist; a key with no row is simply absent from it.
   *
   * For the pass's read-ahead (`domain-sync.ts`), which asks about the items a
   * listing is about to reach, a window at a time. On a managed stack every
   * `find` is a transaction of its own, so a source with no change feed, which
   * walks every item it already copied on every pass, spent a round trip per
   * item: about 11 ms each on the owner's Dropbox, four minutes of a pass at
   * 13,000 files and growing with every file copied.
   *
   * Optional: a ledger without it is asked one key at a time, as before.
   */
  findMany?(
    tenantId: TenantId,
    mappingId: MappingId,
    itemType: DiscoveryDomain,
    naturalKeyHashes: ReadonlyArray<string>,
  ): Promise<ReadonlyMap<string, LedgerRecord>>;
  /**
   * Record a mapping if absent. If a row with the same
   * (tenantId, mappingId, itemType, naturalKeyHash) exists, return it unchanged (no-op);
   * otherwise insert and return the new row.
   */
  recordIfAbsent(record: LedgerRecord): Promise<LedgerRecord>;
  /**
   * Overwrite the mutable state of an EXISTING row: content hash, target id,
   * size, status and source version. Never inserts — a natural key with no row
   * is a caller bug, not a row to create, and this throws rather than quietly
   * creating one behind `recordIfAbsent`'s back.
   *
   * Exists because `recordIfAbsent` is a no-op on conflict, which is exactly
   * right for idempotency and exactly wrong for the one case where the source
   * item legitimately changed. The natural key — the idempotency anchor — is
   * never touched here (hard rule 1); only the facts about the copy are.
   */
  recordUpdate(record: LedgerRecord): Promise<LedgerRecord>;
  /**
   * Record that an item could not be migrated: bump `attempt_count`, store the
   * verbatim error, and set status `failed`.
   *
   * Inserts when the item has never been recorded and updates when it has, so
   * a second failure of the same item counts as a second attempt rather than a
   * silent no-op (which is what `recordIfAbsent` would have done — leaving
   * `attempt_count` at 1 forever and making a permanently broken item
   * indistinguishable from one that failed once).
   *
   * `options.park` records the failure as one that is NOT going to be retried
   * automatically: it stamps `parked_at`, so the next pass hands the item to a
   * person instead of fetching it again. For decision-class failures (see
   * `isDecisionError`) — a policy that answers the same way every time is not
   * something to try five times.
   *
   * It does NOT touch the attempt count beyond the single increment every
   * failure gets. Until 2026-09-14 parking WAS the count — `attempt_count`
   * jumped to `MAX_ITEM_ATTEMPTS` — and the owner's screen, which prints that
   * number, reported five attempts against a Google Doc we asked for once.
   */
  recordFailure(
    record: LedgerRecord,
    error: string,
    options?: {
      readonly park?: boolean;
      /**
       * Which side threw, when the pass could tell (0094 T5) — the input the
       * item's `last_error_category` is derived from, in the same statement
       * that writes the prose (migration 0049).
       *
       * A source refusal and a target one read IDENTICALLY, so this is the only
       * thing that can tell `source_refused` from `target_refused`. Optional
       * because a failure raised outside either closure genuinely has no side,
       * and `undefined` is a real answer there rather than a guess.
       */
      readonly side?: FailureSide;
      /**
       * The category the THROW SITE named, when it named one (workplan 0125
       * T4) — read off the thrown value by `statedFailureCategoryOf`, on the
       * same line that reads the side, and never parsed out of `error`.
       *
       * Set only by errors this codebase builds itself, which already know
       * what they are: `NativeFileRefused` branches on whether a setting would
       * change the answer before it writes a word of prose, and a regex over
       * that prose is a second, worse derivation of what it knew. It wins over
       * both the message and the side, because it is first-hand.
       *
       * `undefined` is the normal case — a provider's error states nothing —
       * and means the message is read exactly as it always was.
       */
      readonly category?: FailureCategory;
    },
  ): Promise<LedgerRecord>;
  /**
   * Everything the ledger says is ON THE TARGET for one domain, with the source
   * collection each item came from.
   *
   * Used to notice items that have DISAPPEARED from the source since the last
   * pass, and to correlate a disappearance with an identical item appearing
   * elsewhere — which is what a move looks like in a path-keyed domain, where
   * the natural key itself changes and nothing else can connect the two.
   *
   * Whole-domain rather than per-collection on purpose. A source folder that
   * was RENAMED is not in the folder listing at all, so a per-collection query
   * driven by what the pass scanned would never look at its rows and the
   * largest kind of reorganisation there is would go unreported.
   *
   * Two exclusions, both load-bearing:
   *
   *   - rows that are not on the target (`failed`, `left_behind`) — nothing was
   *     placed for them, so their absence from a listing means nothing;
   *   - rows with no recorded collection, i.e. everything written before the
   *     column was populated. Those cannot say where they came from, and
   *     including them would report an entire legacy corpus as vanished on the
   *     first full scan after upgrading.
   */
  placedItems(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<
    Array<{
      naturalKeyHash: string;
      contentHash: string;
      collection: string;
      /** Whether this migration made the copy (`copied`, `updated`), or it was there, or it is gone. */
      status?: LedgerRecord['status'];
      /** A move already recorded against this row, if any. See `recordMove`. */
      movedToCollection?: string;
      /**
       * The key it moved to, when the key itself changed — a RELOCATION
       * (ADR-0030). Carried so a remembered one can be re-reported as such on
       * later passes, once the arrival is no longer new and there is nothing
       * left to correlate against.
       */
      movedToNaturalKeyHash?: string;
      /** And whether it was paired with that one by the file's own number, and not by its bytes. */
      movedByIdentity?: boolean;
      /** When the move was recorded; re-stamped when the destination changes. */
      movedRecordedAt?: string;
      /** Set once the owner has decided about that move. */
      moveAcknowledgedAt?: string;
      /** Consecutive complete scans that have failed to find it. */
      absentPasses?: number;
      /** Set once the owner has decided about its disappearance. */
      deletionAcknowledgedAt?: string;
      /**
       * Set once the target's copy was actually REMOVED by an apply.
       *
       * Carried because move detection must not let an already-removed row
       * compete for arrivals: it would steal the correlation that explains a
       * live rename, and re-open a destructive queue entry for a decision
       * somebody already carried out. The rows stay in this listing for the
       * mass-deletion breaker's denominator, which is why they have to be
       * distinguishable rather than absent.
       */
      deletionAppliedAt?: string;
      /**
       * The key this copy is an earlier export of (0042 T8 (b), second half):
       * the document is listed under the name the current export policy gives
       * it. Carried so the detector leaves an explained copy alone, and clears
       * the mark when the old name is given again.
       */
      supersededByNaturalKeyHash?: string;
      /**
       * The source's own handle for the item, where it recorded one — for a
       * Drive file, its id. What a renamed Google document is paired by
       * (workplan 0042 T10).
       */
      sourceRef?: string;
    }>
  >;
  /**
   * HOW MANY ITEMS WE DELIBERATELY DID NOT WRITE, per domain (workplan 0124 T2).
   *
   * The migration page could report what was copied, what failed, what is
   * retrying and what is waiting on a decision — and had no word at all for the
   * items hard rule 2 left standing. Those are not failures and they are not
   * copies, so every existing counter was the wrong place to put them, and a
   * person reading a total that did not add up had nothing to read instead.
   *
   * ONE COUNT, AND IT MUST STAY ONE. Two different rows wear `status =
   * 'adopted'` and `confirmed-list.ts` is emphatic that they are different
   * things: an item the target already held under our natural key and we never
   * wrote, and one we wrote once that the customer has since edited, where hard
   * rule 2 leaves their edit standing. **The ledger cannot tell them apart
   * after the fact** — the second is recorded by rewriting the first's status —
   * so this returns a single number and the screen says a sentence true of
   * both. Splitting it would be inventing a distinction the data cannot
   * support, which is worse than the silence it replaces.
   *
   * A domain with no adopted rows is ABSENT from the map rather than zero, so a
   * caller can tell "none" from "this domain was never counted" — the reports
   * are built per status row, and a domain may have one without this query
   * having run for it.
   */
  countAdoptedByDomain(
    tenantId: TenantId,
    mappingId: MappingId,
  ): Promise<Readonly<Partial<Record<DiscoveryDomain, number>>>>;
  /**
   * How many items of each data type a decision left behind (`left_behind`,
   * §11.2), for the completion report (2026-12-23): they are no longer
   * failures, and are not on the destination either, so a report that counts
   * neither says more arrived than did. A domain with none is ABSENT, as above.
   */
  countLeftBehindByDomain(
    tenantId: TenantId,
    mappingId: MappingId,
  ): Promise<Readonly<Partial<Record<DiscoveryDomain, number>>>>;
  /**
   * WHAT IS NOT ON THE DESTINATION, BY NAME AND WITH WHY (2026-12-30), for the
   * completion report: the items of these statuses, by data type and by the
   * category their last refusal was filed under. Each group has its whole
   * count, and the first `perReason` of its items by name.
   *
   * An item a decision left behind is on no queue any more, and until this day
   * the report only counted it, while the mail of a finished migration said
   * that the report names it. The largest group of a data type comes first.
   */
  listNotCopied(
    tenantId: TenantId,
    mappingId: MappingId,
    options: { readonly statuses: ReadonlyArray<NotCopiedStatus>; readonly perReason: number },
  ): Promise<ReadonlyArray<NotCopied>>;
  /** Unresolved failures for a domain, newest attempt first. */
  listFailures(
    tenantId: TenantId,
    mappingId: MappingId,
    domain?: DiscoveryDomain,
  ): Promise<ItemFailure[]>;
  /**
   * Apply an owner decision to one failed item.
   *
   * `'retry'` resets `attempt_count` so the next pass tries again; `'accept'`
   * moves it to `left_behind` for good. Returns false when there is no failed
   * row under that key — an already-resolved item must not silently look like
   * a successful decision.
   */
  /**
   * Apply one decision to a GROUP of failed items, and say how many it changed.
   *
   * WHY A GROUP AND NOT A LOOP OVER ONE. A connector bug parks items by the
   * dozen, and its fix parks nothing — but parking does not clear itself, so
   * every item the old code exhausted stays parked for a defect that no longer
   * exists. Live 2026-09-11 that was 82 files behind one non-recursive MKCOL,
   * and the only ways to clear them were 82 button presses or hand-written
   * SQL against the ledger. The owner ran the SQL.
   *
   * `match` NARROWS, and at least one narrowing is required of the caller (the
   * route enforces it): a bare "retry everything failed" would also reset the
   * policy refusals sitting beside them, which re-park on first sight and buy
   * nothing but a refetch each. The two that matter in practice are the domain
   * and a substring of the error, because "everything that failed the same way"
   * is how a person actually thinks about a connector bug.
   *
   * `errorContains` is matched LITERALLY. A needle carrying `%` or `_` must not
   * widen the match — `50%` is an ordinary thing to find in a filename, and a
   * bare LIKE would turn it into "anything".
   *
   * Returns the number of rows changed, never a boolean: a caller that cannot
   * say how many items it just put back in front of the loop is reporting an
   * intention rather than an effect.
   */
  resolveFailureGroup(
    tenantId: TenantId,
    mappingId: MappingId,
    action: FailureAction,
    match: {
      readonly domain?: DiscoveryDomain;
      readonly category?: FailureCategory;
      readonly errorContains?: string;
      /** The rows by key, where the press was for the ones that stood there (workplan 0164 T6). */
      readonly naturalKeyHashes?: readonly string[];
    },
  ): Promise<number>;
  resolveFailure(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHash: string,
    action: FailureAction,
  ): Promise<boolean>;
  /**
   * Record that the source now lists an already-copied item somewhere else.
   *
   * Nothing on the target changes — this is the durable half of the report.
   * Without it a pass counted the divergence, logged it and forgot it, so an
   * operator who was not reading the container output at that moment never
   * learned, and had no way to say "dealt with, stop telling me".
   *
   * Clears any previous acknowledgement when the DESTINATION has changed:
   * agreeing to one arrangement is not agreeing to every later one. Re-running
   * it with the same destination leaves the decision standing, so an ordinary
   * pass does not reopen something a person already closed.
   *
   * `toNaturalKeyHash` is what makes a RELOCATION distinguishable from a move
   * (ADR-0030): set it when the item's own key changed — a file moved or
   * renamed, correlated by content hash — and leave it unset when the key
   * survived, which is every mail and calendar move. Only the first kind can
   * be applied, because only there is there a new copy to point at.
   *
   * `pairedBy: 'identity'` records that the relocation was paired by the
   * source's own id rather than by equal bytes — a renamed Google document
   * (workplan 0042 T10) — which changes what Apply asks of the new copy.
   *
   * `ask: false` puts it on record and in nobody's queue (0092 T23): what somebody moved in the old
   * account after the switch, when it decides nothing here any more. The passes that follow have to know
   * where the item is, or they would take it for one in two places and copy it once more. Such a move has
   * no `movedRecordedAt`, and `listMoves` leaves it out.
   */
  recordMove(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    toCollection: string,
    toNaturalKeyHash?: string,
    pairedBy?: 'content' | 'identity',
    ask?: boolean,
  ): Promise<void>;
  /**
   * Write one attribution row to the audit log (workplan 0048).
   *
   * Grown for ADR-0031's auto-apply — the first thing in the product that
   * REMOVES data with nobody watching, and therefore the first that needs a
   * durable "who did this" both editions can answer. `audit_log` has existed
   * since the baseline with no writer; this is its writer, behind the port so
   * the appliance's PGlite and managed Postgres record identically.
   */
  recordAuditEvent(
    tenantId: TenantId,
    event: {
      readonly actor: string;
      readonly action: string;
      readonly entity?: string;
      readonly detail?: Record<string, unknown>;
    },
  ): Promise<void>;
  /**
   * How many audit rows match — the digest's "removed automatically since the
   * last summary" count. `since` is inclusive ISO time; `mappingId` filters on
   * the detail blob, where attribution rows record it.
   */
  countAuditEvents(
    tenantId: TenantId,
    filter: {
      readonly actor: string;
      readonly action: string;
      readonly since: string;
      readonly mappingId?: string;
    },
  ): Promise<number>;
  /**
   * When the newest matching audit row was written (undefined = never) — the
   * digest's "when did I last actually send": a window computed as
   * now-minus-cadence double-counts after a late run and under-counts after a
   * missed one; the recorded send time does neither.
   */
  latestAuditEventAt(
    tenantId: TenantId,
    filter: {
      /** Omit to match ANY actor — "was this ever pressed", whoever pressed. */
      readonly actor?: string;
      readonly action: string;
      /** Narrow to one mapping via the audit detail; omit for tenant-wide. */
      readonly mappingId?: string;
      /**
       * Narrow to the rows whose detail lists this share subject in its
       * `subjects`: the announcement of the shares carried by hand, one wave
       * per data type (0128 T5, slice 6). A row that lists none was pressed
       * for the whole migration, before the waves, so it answers for every
       * subject.
       */
      readonly subject?: string;
      /** Narrow to the presses that mailed a data type announced before again. */
      readonly resend?: true;
    },
  ): Promise<string | undefined>;
  /**
   * The newest audit row of one act on one mapping, with what it recorded
   * (undefined = never): what the last reading of the sharing said is said
   * again from it (workplan 0052 T8).
   */
  latestAuditEvent(
    tenantId: TenantId,
    filter: { readonly action: string; readonly mappingId: string },
  ): Promise<{ readonly at: string; readonly detail: Readonly<Record<string, unknown>> } | undefined>;
  /**
   * Upsert the sharing queue's rows from a fresh inventory scan (ADR-0032,
   * workplan 0052). Identity is `grantHash`; a known row refreshes only what
   * the source says, `scannedAt`, where the thing sits and `raw` (workplan
   * 0006 §AD), and, while nobody has settled it, what the table says of it now
   * (workplan 0171 T7) — an owner's decision is NEVER reset to open by looking
   * again. Returns how many rows are new.
   *
   * The same thing under another name is the same row, where the source says
   * which thing it is (`itemKey`): a settled one stays settled when a file is
   * renamed, and when a release names it by its path where it had the bare name.
   *
   * `replaced` are the subjects whose open rows this list takes the place of:
   * those that are not in it go (workplan 0052 T7). A settled row never does,
   * and nor does one of a kind of data that has switched by the time this is
   * written: after the switch people clear out the old account, and what is
   * missing there proves nothing. `notCopied` are the subjects that the
   * migration does not copy: no switch is theirs, and their open rows go at any
   * time.
   *
   * The Postgres ledger writes nothing, and throws `ShareListWithoutMigration`,
   * when the migration is not there (workplan 0139 T6): the list goes with its
   * migration, and a list written for one a delete already took would never
   * go. It holds the migration's row until the caller's transaction ends, so a
   * delete that arrives meanwhile waits and takes the list with it.
   */
  upsertShareGrants(
    tenantId: TenantId,
    mappingId: MappingId,
    grants: ReadonlyArray<{
      readonly grantHash: string;
      readonly subject: string;
      readonly onLabel: string;
      readonly grantee?: string;
      readonly role: string;
      readonly viaLink: boolean;
      readonly raw: string;
      readonly verdict: 'clean' | 'manual';
      readonly verdictTarget: string;
      /** Where it sits, when the source can say (workplan 0123 T4). */
      readonly itemKey?: string;
      readonly parentKey?: string;
      readonly isContainer?: boolean;
    }>,
    replaced?: readonly string[],
    notCopied?: readonly string[],
  ): Promise<number>;
  /**
   * Setup-checklist state for one side of one provider, for this tenant
   * (workplan 0061). Only rows a person has SETTLED exist; a step nobody has
   * touched has no row, and the reader treats its absence as `open`. That way
   * a new step added in code is open for everyone the moment it ships, with
   * no backfill.
   */
  listSetupSteps(
    tenantId: TenantId,
    side: 'source' | 'target',
    provider: string,
  ): Promise<ReadonlyArray<SetupStepRow>>;
  /**
   * Record what a person decided about one setup step. Upserts on the step's
   * identity, so ticking, un-ticking and skipping are the same call — and
   * setting it back to `open` clears the decider, because an open step is by
   * definition one nobody has answered.
   */
  setSetupStepState(
    tenantId: TenantId,
    side: 'source' | 'target',
    provider: string,
    stepKey: string,
    decision: { readonly state: 'open' | 'done' | 'skipped'; readonly decidedBy: string },
  ): Promise<SetupStepRow>;
  /**
   * The organisation's CONFIRMED address changes (ADR-0055; workplan 0168 T2),
   * sorted by old key: the table every migration of the tenant applies, read
   * once at the start of a pass (0168 §4.3). A `proposed` row is never here.
   * An empty answer is an empty table, and changes no byte of any copy.
   *
   * Optional, as `findMany` is: a ledger without it has no table.
   */
  listConfirmedAddressChanges?(tenantId: TenantId): Promise<ReadonlyArray<ConfirmedAddressChangeRow>>;
  /**
   * Record the source version of a copy that is unchanged, on a row that
   * predates the version column (`classifyKnownItem`'s `record-version`).
   * That column alone, and `updated_at`: nothing was written to the target,
   * so `last_synced_at`, which the usage meter reads as the copy's last write,
   * does not move (workplan 0168, found on the way). Optional, as
   * `markAddressChangeDue` is: a ledger without it is given `recordUpdate`.
   */
  recordSourceVersion?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    sourceVersion: string,
  ): Promise<void>;
  /**
   * Record the handle the source gives a copy's item now (0092 T13): a message put back from
   * the bin has a new one at Microsoft, and what is said of it later is said by that one. That
   * column alone, as `recordSourceVersion` writes its own. Optional, as that one is. Null where the
   * handle turned out to be that of another email with the same Message-ID (0092 T17).
   */
  recordSourceRef?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    sourceRef: string | null,
  ): Promise<void>;
  /** When the emails were sent that these copies were made of (`LedgerRecord.sentAt`), once a pass asked the copies themselves, and nothing else (0092 T17). */
  recordSentAts?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    sent: ReadonlyArray<{ readonly naturalKeyHash: string; readonly sentAt: number }>,
  ): Promise<void>;
  /**
   * Record the change one copy waits for, or clear it with null (workplan
   * 0168 S3; `LedgerRecord.addressDigestDue`). That column alone: no other
   * column moves, `last_synced_at` included, since nothing was written to the
   * target. Optional, as the table is: a ledger without it marks nothing.
   */
  markAddressChangeDue?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    due: string | null,
    /**
     * The copy is left because its source changed after the data type's
     * cutover (ADR-0055 decision 6, the owner's (b) of 2026-11-23): recorded
     * with `due`, and cleared whenever this is called without it. Absent
     * reads as not left.
     */
    left?: boolean,
  ): Promise<void>;
  /**
   * The address table's part of one data type of one migration, counted over
   * every copy we wrote and stand behind (`copied`, `updated`,
   * `deleted_source`), whatever the last pass listed (workplan 0168 S5): a
   * source that lists only what changed shows a pass few items, and these are
   * the numbers the migration's page and its report say. Counts, never
   * addresses. Optional: a ledger without it, and the pass counts what it saw.
   */
  countAddressChanges?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<AddressChangesCounted>;
  /** Every sharing-queue row for one mapping, checklist order (open first, then by label). */
  listShareGrants(tenantId: TenantId, mappingId: MappingId): Promise<ReadonlyArray<ShareGrantRow>>;
  /**
   * Settle one sharing-queue row. Only an `open` row can be settled and only
   * with a decider named — the checklist's whole point is that "done" always
   * has a who and a when. Returns the updated row, or undefined when the row
   * does not exist or was already settled (the caller words the refusal).
   */
  decideShareGrant(
    tenantId: TenantId,
    mappingId: MappingId,
    grantId: string,
    decision: {
      readonly state: 'applied' | 'done_manual' | 'skipped';
      readonly decidedBy: string;
      readonly reason?: string;
    },
  ): Promise<ShareGrantRow | undefined>;
  /**
   * Forget a recorded move, because the source lists the item where we copied
   * it from again.
   *
   * The divergence is gone, so the queue entry has to go with it — including
   * the acknowledgement, since there is no longer anything to have agreed to.
   * An entry that outlived its cause would have people acting on a layout that
   * had already been put back.
   */
  clearMove(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<void>;
  /**
   * Write down where an item that moved is now, by the source's handle for it there
   * (`LedgerRecord.movedRef`), beside a move that `recordMove` recorded. It goes with that
   * move, when it is cleared or leads somewhere else. Without this method nothing the source
   * says of the item after its move is matched to its copy, as before 0092 T15.
   */
  recordMovedRef?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    movedRef: string,
  ): Promise<void>;
  /**
   * The open moves of items that kept their key, for a pass to ask about again (0092 T13): the
   * row's key, the item's own key, and the two folders. What a screen shows is `listMoves`.
   */
  openMoves?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    /** Also those that their owner answered, each said to be one (`decided`). */
    withDecided?: boolean,
  ): Promise<
    ReadonlyArray<{
      readonly naturalKeyHash: string;
      readonly itemKeyHash: string;
      readonly from: string;
      readonly to: string;
      readonly decided?: true;
    }>
  >;
  /** Recorded moves for a mapping — open ones first, then acknowledged. */
  listMoves(
    tenantId: TenantId,
    mappingId: MappingId,
    domain?: DiscoveryDomain,
  ): Promise<ItemMove[]>;
  /**
   * Apply an owner decision to one moved item.
   *
   * Returns false when there is no OPEN move under that key — it moved back,
   * someone already decided, or, for a relocation, a deletion already removed
   * its old copy (workplan 0164). Saying "not found" beats reporting a decision
   * that did not happen.
   */
  resolveMove(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHash: string,
    action: MoveAction,
  ): Promise<boolean>;
  /**
   * *Keep* for many moved items at once, each by the rule of `resolveMove`, and
   * how many it closed (workplan 0164 T6). One that is not open is passed over:
   * somebody decided it, or it moved back, while the page was open.
   */
  keepMoves(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHashes: readonly string[],
  ): Promise<number>;
  /**
   * The rows of the further folders of these items (`LedgerRecord.placeOf`), whatever
   * became of each: a copy the owner had removed is among them (0092 T13). Without it,
   * a pass makes no copy in a further folder and tells it as a move, as it did.
   */
  placesOf?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHashes: ReadonlyArray<string>,
  ): Promise<ReadonlyArray<LedgerRecord>>;
  /**
   * The rows of an item in the organisation's migrations of its other old accounts into the same new one,
   * whatever became of each (0092 T24): by the item's own key (`placeOf`, else the row's), or by where its
   * copy is. Two old accounts can hold one mail, and then there is one copy for both. A second migration of
   * the same old account is not among them: what is gone there is gone for both. Each has the `targetId` that
   * this migration would have for that copy, since a file's is its path in the folder its migration brings
   * everything into. What stands outside this one's folder is left out. `orKeys`: others that it can have there.
   *
   * Of many items at once as well: their keys in `orKeys`, and the ids of their copies in `targetId`. To find an id each row of those migrations is
   * read, so whoever asks it of very many copies asks it of a page of them.
   *
   * `sameOldAccountToo`: with a second migration of the same old account (workplan 0190, 2027-01-02). Starting over removes what the old
   * account still has, so there that one counts on the copy as much as any other does.
   */
  copiesOfOtherMigrations?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    of: {
      readonly itemKey: string;
      readonly orKeys?: ReadonlyArray<string>;
      readonly targetId?: string | ReadonlyArray<string>;
      readonly sameOldAccountToo?: true;
    },
  ): Promise<ReadonlyArray<LedgerRecord>>;
  /**
   * Where the copies of each source collection were put, by its path at the source, the
   * target collection with most of them first: as it is written down with each
   * (`LedgerRecord.targetCollection`, 0092 T10), or as the address of a DAV copy names it
   * (0092 T21). One calendar can hold appointments and tasks, so of either domain both say
   * where it is. None for a collection whose rows say nothing of it, as those of mail from
   * before 2026-12-31 do not. So new mail joins the mail that is there, also when its folder
   * would lead somewhere else by now: a mail program made one by the old account's name.
   */
  collectionHomes?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<ReadonlyMap<string, ReadonlyArray<string>>>;
  /**
   * Where the copies of a data type stand in the new account: the id that each has there, with the
   * key of its row (0058 T19). Read once in a pass at most, when a file without a copy finds
   * something in its place. Only of rows that have a copy, one that could not be written over the
   * last time included.
   */
  whereCopiesStand?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<ReadonlyArray<{ readonly targetId: string; readonly naturalKeyHash: string }>>;
  /**
   * The files whose name another file has in the new account (`LedgerRecord.nameTaken`, 0058 T23), as far as the old account
   * still has them, and up to `most` of those that an earlier release found there, of which nobody looked. A pass asks at
   * its beginning what stands at those names now. Folder by folder, those after the folder `after` first and then the others.
   * OPTIONAL, and `recordNameTaken` with it, which writes down what it found: another file, this very one (`false`), or that
   * nothing has the name there any more (`null`). That last one is asked about no more, and it is no copy (0055 T6).
   */
  namesToAskAbout?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, most: number, after?: string): Promise<ReadonlyArray<LedgerRecord>>;
  recordNameTaken?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, naturalKeyHash: string, taken: string | false | null): Promise<void>;
  /**
   * The item of this row goes by another name in the old account, and to the new account that name is
   * the same (0058 T19): *photos* became *Photos*. The copy is the one there is, so the row stays the
   * row it was, from here on under the new key. What it said of the old name, that the item moved or
   * was gone, goes with that name.
   *
   * The one place where a row's key changes. Only for an item that has no copy under the new key: a
   * row of it that failed is closed (`superseded`). False when there is a copy under it, or no row
   * under the old key, and then nothing was changed.
   *
   * Under its own key it goes to another collection of the old account, for which the new account has the
   * same place: a contact that was put in another address book, where there is one book for all (0092 T22).
   *
   * With `placeOf`, it is a further place of that item from then on, or with null of none: what an earlier release
   * took for one email in two folders turned out to be two (0092 T17). Then what was said of it was said of this very
   * one, and stays, and so does that its owner had its copy removed. And so it is with a file that was removed, when
   * another one has its name (0058 T26, `removedFileKeyHash`).
   *
   * With `gaveWayTo`, it gave its name away to the item under that key, or with null to none any more: one that its
   * owner migrates without, whose name another file has (0058 T28). No count and no list speaks of it from then on.
   *
   * With `removed`, its copy is not ours any more, and by its owner's own hand in the new account: they threw it away there, or worked on it,
   * or it was theirs all along (0058 T30). It is known as one that was removed here on a press is, and is not made again.
   */
  renameItem?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    now: Pick<LedgerRecord, 'naturalKeyHash' | 'naturalKey' | 'collection' | 'sourceRef'> & {
      readonly placeOf?: string | null;
      readonly gaveWayTo?: string | null;
      readonly removed?: true;
    },
  ): Promise<boolean>;
  /**
   * The keys of the rows whose copy was removed here by *Delete it here too*, or by its owner there (`removed`, unless the file has a copy of its own under another name), and not by *Remove the old copy* (0058 T26). Not of a file that
   * only moved, whose own row stands where it went. Asked once in a pass over files, which knows by them a removed file whose name another
   * one has had since. OPTIONAL: without it, a name stays closed.
   */
  removedKeys?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<ReadonlyArray<string>>;
  /**
   * The files that their owner chose to migrate without, and that have no copy (0058 T28). `supersededByNaturalKeyHash` is set on one that gave
   * its name away. Asked as `removedKeys` is, and for the same: a pass knows by them such a file whose name another one has had since. OPTIONAL:
   * without it, a name stays closed.
   */
  leftBehindFiles?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<ReadonlyArray<Pick<LedgerRecord, 'naturalKeyHash' | 'naturalKey' | 'sourceRef' | 'supersededByNaturalKeyHash'>>>;
  /**
   * The row a source href belongs to, or undefined.
   *
   * The lookup a removal report needs. A `sync-collection` 404 gives an href and
   * nothing else — no body, so no UID, so no natural key — and this is the only
   * way back to the item it used to be.
   *
   * Never matches a row with no recorded href: `{}` is "not recorded", not "the
   * item whose href is empty", and treating them alike would attach a removal
   * report to an arbitrary pre-0025 row.
   *
   * An item that moved after it was copied is found by its handle where it went too
   * (`LedgerRecord.movedRef`), and the row says which of the two it was.
   */
  findBySourceRef(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    sourceRef: string,
  ): Promise<LedgerRecord | undefined>;
  /**
   * Close the failures a document left under names it no longer has (workplan
   * 0042 T8 (b), migration 0056).
   *
   * A Google-native document's name comes from the export policy, and the name
   * is the key, so every policy switch gives it a new one. Each pair says: this
   * pass listed the document under `naturalKeyHash`, and under another policy
   * it would have been `formerNaturalKeyHash`. The caller passes only former
   * names this pass did NOT list, because a real file can carry the same name
   * (an uploaded `Deck.pptx` beside a Slides deck called `Deck`) and a name
   * still listed is still somebody's.
   *
   * A row under a former name becomes `superseded` only when it is `failed`,
   * and when it records no source handle or the same one as the document: a
   * row that says it belongs to a different object is left alone. Anything that
   * reached the target is never touched here. Returns each superseded row with
   * the key that took over from it.
   *
   * Also how a failure recorded before its item had a key is closed once it has
   * one (`keylessItemHash`, 2026-12-23): that hash is the former name.
   */
  supersedeFormerNames(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    formerNames: ReadonlyArray<FormerName>,
  ): Promise<ReadonlyArray<{ readonly naturalKeyHash: string; readonly supersededBy: string }>>;
  /**
   * End the row of an email that nobody can tell from the others with its Message-ID any more (0092 T17, 2027-01-01). Each of those has a row
   * of its own by now, so this one is of none of them, and the check before the switch would miss its copy for good. It ends as
   * `superseded`. What stands in the new account is left alone.
   *
   * Optional, as `findMany` is: a ledger without it keeps the row.
   */
  endRowOfNobody?(tenantId: TenantId, mappingId: MappingId, naturalKeyHash: string): Promise<void>;
  /**
   * End a failure whose item is not in the old account any more (0058 T21, 0092 T28; 2026-12-31). It was never
   * copied, so there is nothing to tell: the row ends as `superseded`, by the name the same file is
   * listed under now where the caller knows it. Only a row that is `failed` and has no copy, and true
   * when it was one. If the name comes back, it is tried again like any other.
   *
   * Optional, as `findMany` is: a ledger without it keeps the failure.
   */
  endFailure?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    by?: string,
  ): Promise<boolean>;
  /**
   * Record where an item is now that could not be copied, with the handle it has there (0092 T32, 2027-01-01). Out of
   * tries it is not asked for again, so no failure of a new try says where it went. Only of a row that is `failed`
   * and has no copy: a row with one keeps the place that its copy was made from.
   *
   * Optional, as `findMany` is: a ledger without it keeps the place of the last try.
   */
  recordFailurePlace?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    place: { readonly collection: string; readonly sourceRef?: string },
  ): Promise<void>;
  /**
   * Mark the copies a document left ON THE TARGET under names it no longer has
   * (workplan 0042 T8 (b), second half; the owner's decision of 2026-09-23).
   *
   * `supersedeFormerNames`'s other half, over the same pairs. That one closes a
   * failure, because nothing of it reached the target. This one is for a copy
   * that did: the document's earlier export (`Report.docx` after a switch to
   * `export-odf`). Nothing is removed or closed. The row is marked as an
   * earlier export of the key that took over (`supersededByNaturalKeyHash` on
   * a row still `copied` or `updated`), which keeps it out of the deletion
   * detector, because the document was exported again, not deleted in Google,
   * and puts it in the Deletions queue as what it is, for the owner to keep or
   * remove.
   *
   * Our own copies only (`copied`, `updated`) that were never removed: an
   * `adopted` file was on the target before the migration arrived and is the
   * owner's, whatever its name. Matched by the source's handle as
   * `supersedeFormerNames` matches. A row already marked for the same key is
   * left as it is. Returns the rows newly marked, with the key each is an
   * earlier export of.
   */
  markEarlierExports(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    formerNames: ReadonlyArray<FormerName>,
  ): Promise<ReadonlyArray<{ readonly naturalKeyHash: string; readonly exportedAs: string }>>;
  /**
   * The name an earlier export had is a current name again (the policy was
   * switched back), so the copy is no longer an earlier export of anything.
   * A keep given to it as an earlier export goes with the mark (workplan
   * 0164): a later deletion of the document is a new question, offered
   * afresh. A no-op on a row that is not one. `recordUpdate` and
   * `recordFailure` take the mark off too, and leave the keep, so the pass
   * calls this before either, where it first meets the item under that name.
   */
  clearEarlierExport(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<void>;
  /**
   * Note that a complete scan did not find this item, and return how many
   * consecutive scans that now makes.
   *
   * Counting is the whole safety argument. We never observe a deletion, only an
   * absence, and absence has innocent causes that all look identical — so the
   * count is what separates "the source no longer has this" from "the source
   * had a bad afternoon".
   */
  recordAbsent(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<number>;
  /**
   * The SOURCE has told us this item is gone.
   *
   * Not a stronger version of `recordAbsent` — a different kind of statement.
   * That one counts times we failed to see something; this one records that the
   * server named the object and said 404 (RFC 6578). Stored separately so the
   * two can never be confused by anything downstream, and so `absentPasses`
   * keeps meaning exactly what it says.
   *
   * Keeps the FIRST report: that is the moment we learned, and re-stamping it
   * every pass would lose the only date an audit cares about. Idempotent, so a
   * server that keeps repeating a removal across passes costs one no-op update.
   *
   * Returns false when there is no row under that key — an object the source
   * removed that we never copied is not a deletion we have anything to say
   * about.
   */
  recordReportedDeletion(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<boolean>;
  /**
   * A copy of this item is sitting in the owner's bin on the source.
   *
   * The third kind of evidence, and the only one mail has. An item in a `\Trash`
   * collection is the source system's own record that the person deleted it —
   * positive evidence, so like a removal report it needs no corroboration, but a
   * DIFFERENT claim: the object still exists, and the owner may empty the bin or
   * restore it.
   *
   * Its own column for the same reason as `recordReportedDeletion`: a stronger
   * signal arriving later must not overwrite when an earlier one was learned.
   * Keeps the first sighting, and returns false when there is no row under that
   * key — most of what is in a bin was never migrated.
   */
  recordTrashedDeletion(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<boolean>;
  /**
   * The item is back. Reset the count, any report, and any decision about it.
   *
   * CONSECUTIVE is the property being maintained: an item that vanishes, comes
   * back and vanishes again has been missing once, twice — never twice in a
   * row. Without the reset a flaky folder would accumulate its way to
   * "confirmed deleted" over a month of unrelated hiccups.
   *
   * The REPORT and the BIN SIGHTING are cleared too. A UID can be deleted and
   * re-created — a calendar invitation declined and re-sent, a contact restored
   * from a phone — and a message can be dragged out of Deleted Items back into
   * the inbox. An item that is demonstrably present again must not keep carrying
   * a claim that the source considers it gone.
   */
  clearAbsent(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<void>;
  /**
   * Items the source has stopped showing — confirmed ones first.
   *
   * An open claim on an item the source also holds elsewhere counts for
   * nothing (`isAlsoElsewhere`): it is no evidence, so a row that has nothing
   * else is not listed. Every reader asks here (the queue, the digests, the
   * mass-deletion breaker), so a claim made before that rule stops counting
   * everywhere at once, without waiting for a pass.
   *
   * `everyClaim` lists those too. For the pass, which takes them back.
   */
  listDeletions(
    tenantId: TenantId,
    mappingId: MappingId,
    domain?: DiscoveryDomain,
    options?: { readonly everyClaim?: boolean },
  ): Promise<ItemDeletion[]>;
  /**
   * The copies on the target that an earlier export policy left, still ours
   * and never removed (0042 T8 (b), second half): open ones first, then kept.
   * See {@link EarlierExport} for why these are not deletions.
   */
  listEarlierExports(
    tenantId: TenantId,
    mappingId: MappingId,
    domain?: DiscoveryDomain,
  ): Promise<EarlierExport[]>;
  /**
   * Apply an owner decision to one vanished item.
   *
   * Returns false when nothing under that key is CONFIRMED and still open — it
   * came back, or someone already decided, or the absence has been seen only
   * once. Saying "not found" beats reporting a decision that did not happen.
   */
  resolveDeletion(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHash: string,
    action: DeletionAction,
  ): Promise<boolean>;
  /**
   * *Keep* for many vanished items at once, each by the rule of
   * `resolveDeletion`, and how many it closed (workplan 0164 T6).
   */
  keepDeletions(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHashes: readonly string[],
  ): Promise<number>;
  /**
   * Record that the target's copy has been REMOVED, after it actually has been.
   *
   * Called only by `applyDeletion`, only once the target has confirmed the
   * removal, and never speculatively. The ordering is deliberate: if this write
   * fails after a successful removal, the row still claims the item is on the
   * target and §20 reports it missing — loud, and correctable. Recording first
   * and failing to remove would leave the row saying an item is gone while the
   * copy sits there, which nothing would ever notice.
   *
   * Sets `status = 'tombstoned'` — see the note on that value — plus the applied
   * date, and closes the queue entry; an entry a keep closed while the removal
   * was under way keeps the keep's time, and the row says it was removed
   * (2026-11-22). Returns false when the row was no longer eligible, so a
   * caller cannot report a removal the ledger did not accept.
   */
  applyDeletion(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<boolean>;
  /**
   * Record that the target's OLD copy of a relocated item has been removed
   * (ADR-0030), after it actually has been.
   *
   * The sibling of `applyDeletion`, and deliberately a separate method rather
   * than a flag on it: the two enforce DIFFERENT conditions in SQL. That one
   * requires positive deletion evidence; this one requires a recorded
   * relocation — `moved_to_natural_key_hash` set — and no deletion evidence is
   * needed or expected, because nothing was deleted. Sharing one write with a
   * parameter would put both sets of conditions one `if` away from each other
   * on the path that destroys data.
   *
   * Same ordering rule, same tombstone, and it closes the MOVE queue entry
   * rather than a deletion one. Returns false when the row was no longer
   * eligible.
   */
  applyRelocation(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<boolean>;
  /**
   * STARTING OVER (workplan 0190). All seven are of one feature, and OPTIONAL as `findMany` is: with a ledger that lacks one, nothing is
   * counted and nothing is removed.
   *
   * The rows of a kind, whatever became of each, in the order of their keys, after this one, at most so many.
   */
  rowsAfter?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, after: string | undefined, most: number): Promise<ReadonlyArray<LedgerRecord>>;
  /**
   * Before the first copy goes: this migration's new account is no longer what its books say. Each collection is listed from its beginning
   * by the next pass, the check before the switch has to be run again, and no kind of these is called finished. One transaction, and it can
   * be asked twice.
   */
  aboutToStartOver?(tenantId: TenantId, mappingId: MappingId, domains: ReadonlyArray<DiscoveryDomain>): Promise<void>;
  /**
   * The copy of this row is gone from the new account, so the row goes, with what was written down of its removals. And in THE SAME transaction
   * what the pass keeps of its step is written (`note`), so a count is right whenever a worker is killed. Only while the row has the copy
   * that was removed (`targetId`, `targetVersion`), and false where it has another one by now: then nothing was written.
   */
  forgetCopy?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    was: Pick<LedgerRecord, 'targetId' | 'targetVersion'>,
    note: { readonly key: string; readonly value: string },
  ): Promise<boolean>;
  /**
   * At its end: a draft again. What is left of these kinds goes from the books, and nothing from the new account. What stays there is
   * found there by the next start, as anything that somebody has there. ONE KIND OF ROW STAYS: the copy that its owner had us remove, or threw
   * away there. It can have been somebody's to have erased, and starting over is no answer to that.
   */
  draftAgain?(tenantId: TenantId, mappingId: MappingId, domains: ReadonlyArray<DiscoveryDomain>): Promise<void>;
  /** Write down that a place was made in the new account. Again is no second one. */
  notePlaceMade?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, made: PlaceMade): Promise<void>;
  /** Those that this migration made, the deepest first. */
  placesMade?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<ReadonlyArray<PlaceMade>>;
  /** It is not there any more, or it is not ours to remove any more. */
  forgetPlaceMade?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, targetId: string): Promise<void>;
}

/** What an owner can do about an item that would not migrate (§11.2). */
export type FailureAction = 'retry' | 'accept';

/**
 * Attempts before an item stops being retried automatically and waits for a
 * person.
 *
 * Not 1: the great majority of item failures are transient (a locked SQLite
 * target, a 503, a dropped connection), and the DAV/JMAP writers already
 * retry those WITHIN a pass. Reaching this cap means the item survived that
 * and failed on several separate passes, which is the signal that it is the
 * item, not the weather.
 *
 * Not unbounded either: an item that can never be read costs a fetch attempt
 * every pass forever, and — worse — keeps looking like something that might
 * still fix itself. Parking it is what turns it into a question someone can
 * answer.
 */
export const MAX_ITEM_ATTEMPTS = 5;

/**
 * Does the old system also hold this item somewhere other than where its copy
 * was made from? A pass listed it in a second collection under the same key and
 * wrote that on its row (`recordMove`): a mail in *Inbox* and in *Sent*, an
 * event in two calendars.
 *
 * WHILE THAT IS ON RECORD, NOTHING SAYS THE ITEM IS GONE (2026-12-23). A bin,
 * or a removal the source reports, is about one place, and the row knows only
 * the first: its folder, its handle. The item may be alive in the second, whose
 * listing names it no more once it is behind the cursor. So no deletion is
 * claimed for such a row, a claim made before counts for nothing, and no press
 * removes its copy, which is the only one there is and which no later pass
 * makes again. Refusal 5 of `resolveReportedRemovals` (workplan 0164 T2), read
 * wherever a claim is made, shown or acted on.
 *
 * Not a file that was renamed (`movedToNaturalKeyHash`): a file's key is its
 * path, so its new name has a row, and a copy, of its own.
 */
export function isAlsoElsewhere(
  row: Pick<LedgerRecord, 'movedToCollection' | 'movedToNaturalKeyHash'>,
): boolean {
  return row.movedToCollection !== undefined && row.movedToNaturalKeyHash === undefined;
}

/**
 * Does this ledger status mean the item IS on the target?
 *
 * A row is not proof of a successful copy, and every layer that has assumed
 * otherwise has produced a silent false success. `failed` means we tried and
 * did not; `left_behind` means the owner decided we never will. Both are rows,
 * and neither is a copy.
 *
 * `undefined` counts as migrated, for rows predating the status column. That is
 * generous, and deliberately so — being generous about `failed` is what loses
 * data — but it is NOT a licence to destroy anything: the column is
 * `NOT NULL DEFAULT 'pending'`, so a row read from Postgres always has a
 * status, and the destructive path in `apply-deletion.ts` requires `copied` or
 * `updated` explicitly rather than asking this. Read this as "do not report it
 * missing", not as "we wrote it".
 */
export function isOnTarget(status: LedgerRecord['status']): boolean {
  // `tombstoned` is the one status this product creates by destroying something:
  // the owner decided a source deletion should follow through and the copy was
  // removed. The row survives as the record of that, so it MUST NOT read as "on
  // the target" — §20 would expect bytes that were removed on purpose and report
  // them as missing, turning a completed decision into a verification failure.
  //
  // `superseded` never reached the target at all: only a row that failed under
  // a name the document no longer has is ever given it (0042 T8 (b)).
  return (
    status !== 'failed' &&
    status !== 'left_behind' &&
    status !== 'tombstoned' &&
    status !== 'superseded'
  );
}

/**
 * The ways in which an item is not on the destination: a copy that failed and is still wanted, one left behind by a
 * decision, and a file whose name another file has there (`LedgerRecord.nameTaken`, 0058 T23).
 */
export type NotCopiedStatus = 'failed' | 'left_behind' | 'name_taken';

/** Why an item is not there: what the refusal was filed under, or that its name is taken. */
export type NotCopiedReason = FailureCategory | 'name_taken';

/** The items of one data type that are not on the destination for one reason (`Ledger.listNotCopied`). */
export interface NotCopied {
  readonly domain: DiscoveryDomain;
  /** What the last refusal was filed under; `unknown` where the row holds none this build knows. */
  readonly category: NotCopiedReason;
  /** All of them, also those `items` stops before. */
  readonly count: number;
  /** The first of them by name. */
  readonly items: ReadonlyArray<ItemFailure>;
}

/** One item that would not migrate, and what can be done about it. */
export interface ItemFailure {
  readonly domain: DiscoveryDomain;
  /**
   * The idempotency anchor, and the handle for `resolveFailure`.
   *
   * Opaque on purpose. The natural key itself is a Message-ID, an iCal UID or
   * a FILE PATH, and §17 treats the last of those as personal data; the hash
   * identifies the item for the two actions without putting a path into a
   * response that may be logged or forwarded.
   */
  readonly naturalKeyHash: string;
  /**
   * The name a PERSON calls this item: an event's SUMMARY, a contact's FN.
   *
   * ## Why this sits beside a field whose comment says the opposite
   *
   * The paragraph above is still true of the KEY and nothing here changes it:
   * the hash remains the handle for Retry and for Leave behind, and nothing
   * keys, matches or decides on the value below.
   *
   * What the paragraph did not anticipate is that the queue would be unusable
   * without a label. On 2026-09-13 two of the owner's contacts were refused by
   * a live Nextcloud, five attempts each. This screen is where he was meant to
   * act on them, and all it could say was a hash. Four days later, handed the
   * UIDs from the database instead: *"I can not find these contacts, or atleast
   * i do no know how."* The ledger's own `recordFailure` already carries a note
   * saying the rows that most need a name were the only ones that could never
   * get one.
   *
   * So this is the same §17 exception `ConfirmedRowView.naturalKey` is granted,
   * and for the stronger version of its argument: a list that cannot say WHICH
   * item is missing is not a list anybody can act on, and this is the list whose
   * entire purpose is being acted on.
   *
   * ## What made it safe to add, checked rather than assumed
   *
   * `listFailures` has five kinds of caller, and only ONE renders an item:
   *
   *  - the owner's own Failures screen and its appliance twin — the reader
   *    this field exists for;
   *  - the 0122 progress VIEW LINK (`apps/api/src/routes/view.ts`), which maps
   *    these rows through `buildDomainStatusReports` into per-domain counts; no
   *    row reaches its response;
   *  - both digest builders, which read `failures.filter(needsDecision).length`
   *    and nothing else, so no name reaches an email;
   *  - the Attention page, which derives counts per mapping.
   *
   * A future caller that forwards a whole row somewhere is the thing to watch,
   * which is why this comment names the four rather than saying "it is fine".
   *
   * For a FILE it is the last segment of its path, read from the row's key
   * when the queue is listed (`nameOnRow`, the rule Moves and Deletions read
   * too): a file's row stores no name of its own, and until 2026-09-23 its
   * failure named only the folder. For a message it is the Subject the pass
   * decoded, when it had fetched the message. Absent on every row written
   * before 2026-09-17, on a message that was never fetched, and for a file
   * whose key was never recorded. The screen then shows what it has always
   * shown.
   */
  readonly displayName?: string;
  readonly collection?: string;
  readonly attempts: number;
  /** Verbatim, so the operator can tell a 507 from a 403 from a parse error. */
  readonly lastError: string;
  /**
   * What KIND of failure `lastError` was, in the same nine values the domain
   * level uses — so the screen can show a remedy in the reader's language
   * beside prose that is always the provider's English (migration 0049).
   *
   * BESIDE the prose, never instead of it. An operator diagnosing a 507 needs
   * the provider's own words; a customer deciding what to do needs a sentence
   * they can act on, and until now the item level had only the first.
   *
   * ABSENT rather than `'unknown'` when the row has none: every row written
   * before migration 0049 has NULL, and `'unknown'` is a real classification
   * ("we looked and could not tell"). Reporting one as the other would put a
   * remedy under a failure nobody classified.
   */
  readonly category?: FailureCategory;
  readonly lastAttemptAt?: string;
  /**
   * False while the item is still being retried automatically; true once it is
   * waiting on a decision — either because attempts ran out or because it was
   * PARKED on sight.
   */
  readonly needsDecision: boolean;
  /**
   * Set when this item is waiting on a person rather than on more attempts.
   *
   * The distinction a bare `attempts` cannot make: an item parked on its first
   * failure was tried ONCE, and printing its count as a try total tells the
   * owner we hammered their provider five times over a setting they chose.
   * Absent on an item that simply exhausted its retries — there the count is
   * the truth and says it.
   */
  readonly parkedAt?: string;
}

/**
 * An item the SOURCE now shows in a different collection from the one we
 * copied it into.
 *
 * Named a "move" because that is what causes it in practice, but the loop
 * cannot prove it within a single pass: a user who COPIED an event into a
 * second calendar produces exactly the same observation. It therefore does
 * neither thing on the target — §11.1 makes the owner authoritative for
 * topology and lifecycle, and hard rule 2 forbids the delete half of a move
 * outright.
 *
 * `from` and `to` are folder paths, which §17 counts as personal data, and so
 * are `displayName` and `toDisplayName` below. They belong on the owner's own
 * queue — the same place `lastError` already goes — and must NEVER become a
 * metric label; the count is the only part of this that is safe to export to a
 * metrics store.
 */
export interface ItemMove {
  readonly domain: DiscoveryDomain;
  /**
   * Same anchor, and for the same §17 reason, as `ItemFailure.naturalKeyHash`:
   * the handle *Leave it where it is* and *Remove the old copy* post. The names
   * below are labels beside it, never a handle.
   */
  readonly naturalKeyHash: string;
  /**
   * The name a PERSON calls the item, as the copy on the target has it: a
   * message's Subject, an event's or a task's SUMMARY, a contact's FN, a file's
   * name (the last segment of the path it was copied from). Read from the row by
   * `nameOnRow`, never stored for this.
   *
   * ## Why this sits beside a hash whose comment says the opposite
   *
   * For the reason `ItemFailure.displayName` gives, and on stronger ground: this
   * queue asks whether to remove a copy on the new system, and on 2026-11-19 the
   * owner, testing a Google to Nextcloud migration, was shown one row reading
   * *Files / renamed* beside a hash, with nothing to say which file. ADR-0035 decision 5
   * already keeps this queue naming files and folders to the owner, even for an
   * account a person granted: the owner decides on them, and a decision has to
   * know what it is about.
   *
   * ## Who reads it
   *
   * `listMoves` has five kinds of caller, and only the first renders a row:
   *
   *  - the Moves screen of both editions (`GET /moves`,
   *    `GET /api/migrations/{id}/moves`) — the reader this field exists for;
   *  - both digest builders and the Attention page, which count rows (`MoveRow`
   *    is `acknowledgedAt` alone), so no name reaches an email;
   *  - the completion report of both editions, which counts them;
   *  - the mass-relocation breaker, which counts them;
   *  - unattended apply (ADR-0031), whose log lines, audit rows and receipts
   *    carry the hash and nothing else, and which the digest counts.
   *
   * A future caller that forwards a whole row somewhere is the thing to watch,
   * which is why this names the five rather than saying "it is fine".
   *
   * Absent on a file row written before 2026-09-12, whose path was not
   * recorded, on an event or a contact written before 2026-09-17, and on a
   * message copied before its Subject was read. The screen then shows what it
   * showed before: the folders.
   */
  readonly displayName?: string;
  /**
   * The source collection recorded on the ledger row when we copied it. For a file whose path names that folder in other
   * capitals, the folder as the path has it, for that is where its copy stands (`folderOnRow`, 0058 T31).
   */
  readonly from: string;
  /** The source collection it is listed in now, and for a file's new copy by the same rule. */
  readonly to: string;
  /**
   * The natural key it is listed under now — a RELOCATION rather than a move.
   *
   * Present only when the item's own key changed: a file that was moved or
   * renamed, correlated by content hash (ADR-0030). Absent for every mail and
   * calendar move, where the key survives.
   *
   * It is the precondition for `apply`: the old copy may be removed only because
   * the same bytes are already on the target under THIS key. It does not make a
   * rename legible, though: it is a SHA-256 of the new path, and `from` and `to`
   * are both `Docs` when somebody renames a file inside one folder. What says
   * what changed is `toDisplayName`.
   */
  readonly toNaturalKeyHash?: string;
  /**
   * For a relocation, the name the source lists the item under now: the name on
   * the row `toNaturalKeyHash` names, the copy already made under the new key,
   * in the same organisation and migration (`nameOnRow`; for a file, the last
   * segment of its path). With `displayName` it reads *report.pdf →
   * report-final.pdf*.
   *
   * Absent when `toNaturalKeyHash` is, and when that row's path was not
   * recorded. Same readers, and the same §17 rule, as `displayName`.
   */
  readonly toDisplayName?: string;
  /**
   * The old copy and the new one are of ONE file beyond doubt (`areOneFile`, 0058 T31): this migration wrote both, they have
   * one number in the old account, and what is in them is the same. *Remove all old copies* is for these rows. Absent
   * where any of that is not so, or not recorded, and where the file went on to a name under which something stood that is no copy
   * of ours. Such a row has its own press, which asks less.
   */
  readonly sameFile?: true;
  /**
   * When this move was RECORDED (migration 0013). Re-stamped when the
   * destination changes — a move somewhere new is a new report.
   *
   * The queue's age column: `updatedAt` cannot serve, because every pass
   * touches it and the answer always reads "just now". Absent only for a row
   * recorded before the column existed whose backfill has not run.
   */
  readonly recordedAt?: string;
  /**
   * When the owner saw this move and chose to leave the target's layout alone.
   *
   * Absent while it is still open. A pass reports only OPEN moves, so
   * acknowledging one genuinely quiets it — and a queue nobody can quiet is one
   * people stop reading, which is how a real divergence goes unnoticed among
   * ones somebody already decided about.
   *
   * A RELOCATION whose old copy a deletion removed (on Deletions, by one press
   * or by *Delete all of these here too*) is decided as well, at that
   * removal's time, with `decided: 'applied'` (workplan 0164): there is
   * nothing left for it to remove, so it no longer waits on Moves or counts
   * toward `mass_relocation_suspected`, and a keep on it answers nothing.
   */
  readonly acknowledgedAt?: string;
  /**
   * What the decision did on the new system, on a row with `acknowledgedAt`
   * (workplan 0159 §6 item 6). Absent on an open row.
   *
   * - `'kept'`: left where it is; nothing changed on either side.
   * - `'applied'`: the old copy is gone from the new system, removed by this
   *   tool (`deletionAppliedAt`): a *Remove the old copy*, the automatic
   *   removal of moved files' old copies, or a deletion carried out on the
   *   same row. A known limit of that last one: a mail message or event keeps
   *   its key when it moves, so when it was deleted through Deletions and its
   *   move answered afterwards, there was no other copy, and *old copy
   *   removed* says more than happened (0159 §6 item 6, a follow-up).
   *
   * The ledger closes the entry the same way for both, so without this a
   * screen cannot say which, and a title that guessed named the opposite of
   * what happened after a removal (the UX sweep's review, #1621).
   */
  readonly decided?: 'kept' | 'applied';
}

/**
 * How we came to believe an item is gone from the source.
 *
 * The distinction is the whole safety argument for ever ACTING on a deletion,
 * and the two are different in kind rather than in degree:
 *
 * - `'reported'` — the source said so. RFC 6578 `sync-collection` answers an
 *   incremental CalDAV/CardDAV poll with a `<response>` carrying the object's
 *   href and a 404 status. There is nothing to infer and nothing to corroborate;
 *   waiting for it to repeat would not make it more true, only later.
 * - `'trashed'` — the owner PUT IT IN THE BIN. The item is still on the source,
 *   sitting in a collection whose RFC 6154 role is `\Trash`, which is the source
 *   system's own way of recording "the person deleted this". Positive evidence,
 *   like `reported`: we are looking at the item, not failing to find it, so it
 *   needs no corroboration either. This is the ONLY deletion evidence mail has —
 *   IMAP offers no removal report in the shape `'reported'` needs, and a mailbox
 *   cannot be enumerated cheaply enough for `'inferred'` to be affordable.
 * - `'inferred'` — we stopped seeing it. Absence has a dozen innocent causes
 *   that all present identically, so it takes `DELETION_CONFIRMATIONS`
 *   consecutive complete scans before a person is told, and even then it is a
 *   suspicion.
 *
 * Ranked `reported` > `trashed` > `inferred` when more than one applies: "the
 * source no longer has it at all" supersedes "the owner binned it", and both
 * supersede "we did not see it". Each is recorded with its own date, so a later
 * stronger signal never overwrites when an earlier one was learned.
 *
 * Only the first two may ever gate a destructive action. Deleting a customer's
 * data because a listing was throttled is the worst thing this product could do.
 */
export type DeletionEvidence = 'reported' | 'trashed' | 'inferred';

/**
 * A copy on the target that an earlier export policy left (workplan 0042 T8
 * (b), second half; the owner's decision of 2026-09-23: *"An old copy in
 * Nextcloud is never deleted for you. Deletions lists it as 'an earlier
 * export', not as 'deleted in Google'."*).
 *
 * NOT an `ItemDeletion`, deliberately. Nothing was deleted at the source: the
 * same document is listed there under the name the current policy gives it,
 * and copied under that name. Counted as a deletion it would raise the
 * mass-deletion breaker the day an owner switches format (every Google
 * document at once), and every digest, report and checklist that says
 * "deleted on the old system" would say it of documents that are not. So it
 * has its own listing, shown on the Deletions screen as what it is, and it
 * counts in none of those.
 */
export interface EarlierExport {
  readonly domain: DiscoveryDomain;
  /** The earlier copy's key. Same anchor, same §17 reason, as `ItemFailure.naturalKeyHash`. */
  readonly naturalKeyHash: string;
  /**
   * The earlier copy's file name (`nameOnRow`), as `ItemDeletion.displayName`
   * says and for its reason: the row named only its folder. Absent on a row
   * whose path was not recorded.
   */
  readonly displayName?: string;
  /** Where it was copied from. */
  readonly collection: string;
  /** The document's current copy: the key the current export policy gives it. */
  readonly exportedAs: string;
  /** When a pass first found it an earlier export. */
  readonly markedAt?: string;
  /** Set once the owner has said to keep it. */
  readonly acknowledgedAt?: string;
}

/**
 * An item the SOURCE no longer has, which the target still holds.
 *
 * `evidence` says how we know, and it matters more than any other field here —
 * see {@link DeletionEvidence}. For an inferred deletion `absentPasses` is the
 * honest measure of how much to believe the claim; for a reported one it is
 * usually 0 and means nothing, because the source told us outright rather than
 * us noticing.
 *
 * `collection` is a folder path, which §17 counts as personal data, and so is
 * `displayName`. Both belong on the owner's own queue — the same place
 * `lastError` and `ItemMove.from` already go — and must never become a metric
 * label.
 */
export interface ItemDeletion {
  readonly domain: DiscoveryDomain;
  /** Same anchor, same §17 reason, as `ItemFailure.naturalKeyHash`. */
  readonly naturalKeyHash: string;
  /**
   * What the item is called: a message's Subject, an event's or a task's
   * SUMMARY, a contact's FN, a file's name (`nameOnRow`), as
   * `ItemMove.displayName` says and for its reason. This queue offers *Delete it
   * here too*, and until 2026-11-19 a row named only its folder: a file at the
   * top of a drive read `/` and a hash.
   *
   * Only the Deletions screen of both editions renders it; the digests, the
   * Attention page, the completion report and the mass-deletion breaker count
   * rows (`DeletionRow` is `confirmed` and `acknowledgedAt` alone). Absent on
   * rows from before a name or a path was recorded.
   */
  readonly displayName?: string;
  /** Where we copied it from, which is also where it stopped appearing. */
  readonly collection: string;
  /**
   * Consecutive complete scans that failed to find it.
   *
   * 0 is normal for a REPORTED deletion: the source named the object, so nothing
   * had to go missing for us to know. Read it together with `evidence`, never
   * alone.
   */
  readonly absentPasses: number;
  /**
   * Whether this is worth putting in front of a person yet.
   *
   * A reported or trashed deletion is confirmed on sight — both are positive
   * observations. An inferred one is confirmed once `absentPasses` reaches
   * `DELETION_CONFIRMATIONS`; below that the item is watched, not reported,
   * because a queue filled with absences that may simply be a folder having a bad
   * afternoon is a queue people stop reading.
   */
  readonly confirmed: boolean;
  /** How we know. See {@link DeletionEvidence}. */
  readonly evidence: DeletionEvidence;
  /** When the source first told us, for a reported deletion. */
  readonly reportedAt?: string;
  /** When we first found a copy of it in the owner's bin. */
  readonly trashedAt?: string;
  /** When the owner decided to keep the target's copy anyway. */
  readonly acknowledgedAt?: string;
  /**
   * What the decision did on the new system, on a row with `acknowledgedAt`
   * (workplan 0159 §6 item 6). Absent on an open row.
   *
   * - `'kept'`: the new system keeps its copy (`keep`).
   * - `'applied'`: deleted on the new system too (`applyDeletion`).
   * - `'relocated'`: the item MOVED on the old system, and the old copy was
   *   removed from the new system because the same bytes are there under the
   *   item's new key (`applyRelocation`, which also closes a deletion entry
   *   the row carried). Never `'applied'`: the item is still on the new
   *   system, and *deleted there too* would say the opposite.
   *
   * The ledger closes the entry the same way for all three (it sets
   * `acknowledgedAt`), so without this a screen cannot say which.
   */
  readonly decided?: 'kept' | 'applied' | 'relocated';
}

/**
 * Consecutive complete scans an item must be missing from before its
 * disappearance is put in front of a person.
 *
 * Two, not one, because one absent listing is not evidence: a folder briefly
 * missing from discovery, a throttled listing, a permissions blip and a source
 * connector having a bad ten minutes all present exactly the same way. Two, not
 * ten, because the cost of waiting is only latency on a report — nothing is
 * acted on either way — and an owner who deleted something last week should not
 * have to wait a fortnight to be told the target still has it.
 */
export const DELETION_CONFIRMATIONS = 2;

/** What an owner can decide about a vanished item. See `Ledger.resolveDeletion`. */
export type DeletionAction =
  /**
   * Keep the target's copy and stop reporting this one.
   *
   * Changes nothing on either side, and remains the usual answer: a target that
   * is a fuller archive than the shrinking source is a feature, not a fault.
   */
  | 'keep'
  /**
   * Follow the deletion through — remove the target's copy too.
   *
   * THE ONLY DESTRUCTIVE ACTION IN THIS PRODUCT. Hard rule 2 forbids this tool
   * deleting on a target *of its own accord*; it does not forbid an owner
   * deciding about their own data, which §11.2 explicitly reserves to them. The
   * distinction is the entire design: nothing here is ever automatic, batched,
   * or inferred.
   *
   * Every gate is enforced in `applyDeletion` rather than here, because most of
   * them need the target: see that function for the list and the reasoning. The
   * two that matter most are that only POSITIVE evidence qualifies — never an
   * absence, however often repeated — and that a copy the owner has edited in
   * the new system is refused outright.
   */
  | 'apply';

/** What an owner can decide about a move. See `Ledger.resolveMove`. */
export type MoveAction =
  /**
   * Leave the target as it is and stop reporting this arrangement.
   *
   * The only action there is for now, and it changes nothing on either side —
   * it records that a person looked. Making the target match the source means
   * removing the copy from where it currently sits, which is the delete half of
   * a move and forbidden outright by hard rule 2; that needs its own explicitly
   * destructive path, with its own confirmation, and does not exist yet.
   */
  'keep';

/**
 * Persists per-domain pre-sync discovery counts (workplan 0013 T2). One row per
 * (tenant, mapping, domain); re-discovery overwrites. Tenant-scoped by RLS.
 */
export interface DiscoveryStore {
  /** Upsert the counts for one domain (clears any prior error). */
  upsertDiscovery(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    discovery: DomainDiscovery,
  ): Promise<void>;
  /** Record that discovery failed for one domain, keeping the verbatim error (§11.2). */
  recordDiscoveryError(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    error: string,
  ): Promise<void>;
  /** Read all stored domain discovery rows for a mapping, ordered by domain. */
  getDiscovery(tenantId: TenantId, mappingId: MappingId): Promise<DiscoveryRecord[]>;
}

/** Handle to a scheduled job; calling stop() cancels future runs. */
export interface ScheduleHandle {
  stop(): void;
}

/**
 * Orchestration seam. The self-host edition implements this in-process (croner);
 * the managed edition schedules its jobs on pg-boss (`@openmig/scheduler/pg-boss`),
 * not through this port. Implementations MUST be single-flight per jobId (no
 * overlapping runs — coalesce).
 */
export interface Scheduler {
  /** Run `task` on a cron expression; coalesce overlapping runs. */
  schedule(jobId: string, cron: string, task: () => Promise<void>): ScheduleHandle;
  /** Run `task` once, now. */
  runOnce(jobId: string, task: () => Promise<void>): Promise<void>;
}

/** Dependency bundle for one mapping's shadow pass (DI for the T4 reconcile loop). */
export interface ReconcileDeps extends PassClock, SourceAuthority {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  /** This pass reads the last 90 days only (workplan 0170 §3.2). Absent: the whole mailbox. */
  readonly window?: PassWindow;
  readonly source: SourceConnector;
  readonly target: TargetWriter;
  readonly ledger: Ledger;
  /**
   * Optional cursor persistence: when provided, each folder pass lists only items changed since
   * the stored cursor and persists the new cursor after the folder completes. Absent -> full scan
   * (always correct via the ledger, just more work).
   */
  readonly cursors?: CursorStore;
  /** Max messages processed in parallel per folder (default 4). Bounds throughput and peak memory. */
  readonly concurrency?: number;
  /** What to do when the destination already holds the item; `'skip'` (adopt) by default. */
  readonly onCollision?: 'skip' | 'fail';
  /**
   * Create every target mailbox under this folder — see
   * `MappingConfig.targetFolderPrefix` for the choice this encodes (merge by
   * default; a subfolder per source on request). Source-side reading — folder
   * listing, cursors, the ledger's `collection` — never sees it.
   */
  readonly targetFolderPrefix?: string;
  /**
   * Mail folders to leave behind, by RFC 6154 special-use role.
   *
   * Absent means trash and junk (`DEFAULT_EXCLUDE_SPECIAL_USE`). Pass `[]` to
   * migrate everything. See `MappingConfig.excludeSpecialUse` for why the
   * default is what it is — and for the second reason to leave the trash behind:
   * an item sitting in Deleted Items is explicit evidence the owner deleted it,
   * which is far better than the absence-counting the deletions queue otherwise
   * has to rely on.
   */
  readonly excludeSpecialUse?: ReadonlyArray<SpecialUse>;
  /**
   * This pass came by itself, so a draft somebody wrote to within the last day waits for a later
   * one (0092 T19, `a-draft-at-rest.ts`). Absent: a person asked for the pass (*Sync now*, the last
   * one before the switch), and it takes every draft as it is.
   */
  readonly draftsRest?: boolean;
  /**
   * The mail source endpoint's daily download meter (workplan 0090 T4).
   * Absent means the endpoint has no ceiling — no gate, no pause. When
   * present, the pass reads it before fetching and STOPS at zero remaining:
   * a scheduled pause (`ReconcileResult.budgetPause`), never an error, and
   * never something to retry into.
   */
  readonly downloadMeter?: DownloadMeter;
}

/** Summary of a single shadow pass. */
export interface ReconcileResult {
  /**
   * Only for a pass with a `window` (workplan 0170 §3.3): whether it reached
   * the end of every folder it did not leave out (`unreadCollections`), with no
   * pause or stop. Absent for every other pass.
   */
  readonly windowComplete?: boolean;
  /**
   * How many collections the SOURCE listed for this pass.
   *
   * Here as well as on `DomainSyncResult` so that MAIL is not the one domain
   * whose "nothing happened" cannot be read. Covering four of five is how the
   * task domain slipped past twice.
   */
  readonly collectionsListed: number;
  /** What a pass that scanned no item found (`DomainSyncResult.scannedNothing`, whose value this passes through). */
  readonly scannedNothing?: ScannedNothing;
  readonly scanned: number;
  readonly created: number;
  /**
   * Bytes of the messages this pass copied onto the target for the first
   * time — the `created` set exactly (see `DomainSyncResult.firstCopyBytes`,
   * whose value this passes through). Optional for compatibility with
   * callers written before it existed; absent reads as 0.
   */
  readonly firstCopyBytes?: number;
  /** First copies that waited at the data ceiling (0109 T6); absent when none did. */
  readonly heldAtCeiling?: number;
  /** Drafts somebody wrote to within the last day, left for a later pass (`draftsRest`); absent when none were. */
  readonly draftsWaiting?: number;
  /** Where the pass spent its time, and the drafts it left, for the data type's `lastPass`. */
  readonly metrics?: PassMetrics;
  /** Not created because OUR LEDGER already had the message. */
  readonly skipped: number;
  /**
   * Not created because the TARGET mailbox already held a message with this
   * Message-ID. Counted apart from `skipped`: both mean "not created", but only
   * this one says the destination was not empty.
   *
   * REQUIRED now, as `updated` is. It was optional "for compatibility with
   * callers written before it existed", and an optional count is one a
   * summary line defaults to zero — which is how a pass came to report
   * `N created, M skipped` and nothing about what it adopted or rewrote.
   */
  readonly adopted: number;
  /**
   * Rewritten on the target because the source changed after it was copied.
   *
   * Mail is mostly immutable, so this is usually zero — but mail runs through
   * the same `runDomainSync` as every other domain and that reports one, and
   * this result was the place it was dropped. `pass-summary.ts` in core reads
   * it; a result that cannot say what it rewrote cannot say the pass carried
   * the owner's edits across.
   */
  readonly updated: number;
  /**
   * Messages the source now lists in a different folder from the one they were
   * copied into. Nothing was written and nothing was deleted — see `ItemMove`.
   *
   * For mail this is as likely to be a COPY as a move: the same Message-ID
   * genuinely lives in two folders on plenty of servers, and the pass cannot
   * distinguish the two. Which is exactly why it reports rather than acts.
   */
  readonly moved?: number;
  /** Source items absent on a later pass (potential deletions) — logged, never propagated. */
  readonly drift: number;
  /**
   * Items the owner deleted on the source, which the target still holds.
   *
   * For mail these come from the owner's BIN — an item in a `\Trash` collection is
   * the source system's own record that the person deleted it, and it is the only
   * deletion evidence this domain has. Nothing is removed from the target; see
   * `ItemDeletion` and §11.1. Absent when the pass found none.
   */
  readonly deletions?: ReadonlyArray<ItemDeletion>;
  /**
   * Special-use mail folders that were present on the source and deliberately
   * NOT migrated — trash and junk by default.
   *
   * Reported because quietly not copying someone's Deleted Items is the same
   * class of failure as quietly copying it. Absent when nothing was skipped.
   */
  readonly excludedCollections?: ReadonlyArray<'inbox' | 'sent' | 'drafts' | 'archive' | 'junk' | 'trash' | 'normal'>;
  /**
   * The source lists a message again after this tool REMOVED the target's copy
   * on an explicit owner decision (`applyDeletion`). NOT re-created — see the
   * long comment on the same field in `DomainSyncResult`. Absent when none.
   */
  readonly reappearedAfterRemoval?: number;
  /**
   * Folders the pass left out: the source would not list them, even after its
   * own retries (0055 T3 (e), the owner's "2a"), or the destination would not
   * make them. See the same field on `DomainSyncResult`. Absent when none was.
   */
  readonly unreadCollections?: ReadonlyArray<UnreadCollection>;
  /**
   * Set when the pass stopped at the day's download ceiling (0090 T4). A
   * scheduled pause, not an error: nothing failed, the paused folder's cursor
   * stayed put, and the next pass continues by itself. Absent on a pass that
   * never hit the ceiling — including every pass with no meter at all.
   */
  readonly budgetPause?: BudgetPause;
  /**
   * Set when the pass stopped because its own deadline arrived rather than
   * because the day's bytes ran out — see `DeadlinePause`. Carried here for
   * the same reason `budgetPause` is: the caller decides what to tell the
   * owner, and it cannot tell them which clock ran out if the result does not
   * say.
   */
  readonly deadlinePause?: DeadlinePause;
  /**
   * Set when the pass stopped because it was told to (2026-09-29): the
   * migration was paused or finished, its grant taken back, its organisation
   * closed, or mail stopped by its owner — see `HaltPause`. Carried for the
   * same reason as the two above, and the one a dispatcher most needs: left
   * out of this hand-built result, a mail pass the owner paused would read as
   * a mail pass that finished.
   */
  readonly haltPause?: HaltPause;
  /**
   * Copies whose keywords this pass patched to follow the source's change, and
   * those it left as they were because the destination cannot change a
   * keyword or refused (workplan 0171 §5.3). Absent when there were none.
   */
  readonly keywordsUpdated?: number;
  readonly keywordsLeft?: number;
}

/**
 * Signature of the one-way, non-destructive shadow pass (implemented in @openmig/core, T4).
 * Runs a mapping to convergence; a second run yields `created === 0`.
 */
export type RunShadowPass = (deps: ReconcileDeps) => Promise<ReconcileResult>;

/** Dependency bundle for a reindex/adopt pass (DI for the T9 routine). */
export interface ReindexDeps {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly reindexer: TargetReindexer;
  readonly ledger: Ledger;
  /**
   * Which domain's rows the adopted entries become. Defaults to 'email' —
   * the reindexer was mail-only until the doorway existed (0026 T1 item 5);
   * the reindexer passed in must of course read the SAME domain's target.
   */
  readonly domain?: DiscoveryDomain;
}

/** Summary of a reindex/adopt pass. */
export interface ReindexResult {
  readonly scanned: number;
  /** Rows newly written to the ledger (adopted from the target). */
  readonly adopted: number;
  /** Entries already present in the ledger. */
  readonly alreadyKnown: number;
}

/**
 * Signature of the reindex/adopt routine (implemented in @openmig/core, T9): rebuilds ledger state
 * from the target's existing items so a fresh install does not re-copy what is already there.
 */
export type RunReindex = (deps: ReindexDeps) => Promise<ReindexResult>;

/**
 * OAuth2 token response with expiry information.
 */
export interface OAuth2Token {
  /** Access token string. */
  readonly accessToken: string;
  /** Token type (typically "Bearer"). */
  readonly tokenType: string;
  /** Unix timestamp (seconds since epoch) when the token expires. */
  readonly expiresAt: number;
  /** Refresh token, if available (for delegated flows). */
  readonly refreshToken?: string;
  /** Space-separated list of granted scopes. */
  readonly scope?: string;
}

/**
 * Configuration for TokenProvider.
 */
export interface TokenProviderConfig {
  /** OAuth2 token endpoint URL. */
  readonly tokenEndpoint: string;
  /** OAuth2 client ID. */
  readonly clientId: string;
  /** OAuth2 client secret (for client-credentials flow). */
  readonly clientSecret?: string;
  /** Client certificate key (for certificate-based auth). */
  readonly clientCertificateKey?: string;
  /** Client certificate thumbprint (for certificate-based auth). */
  readonly clientCertificateThumbprint?: string;
  /** OAuth2 tenant ID (for Azure AD). */
  readonly tenantId?: string;
  /** Resource/scopes for the token request. */
  readonly scope: string;
  /** Refresh token (for refresh-token flow). */
  readonly refreshToken?: string;
  /**
   * Where Microsoft's new refresh token goes (ADR-0052, amended 2026-12-22).
   * Called after a delegated refresh whose answer carried a refresh token
   * other than the one redeemed, with both, and awaited before the access
   * token is handed out. It reports its own failure: one that throws is
   * caught, and the refresh still succeeds, its successor kept in memory.
   * Unset (the appliance, a Test), the successor lives as long as the provider.
   */
  readonly keepSuccessor?: (successor: string, redeemed: string) => Promise<void>;
  /** Username (for refresh-token flow). */
  readonly username?: string;
  /** Password (for refresh-token flow). */
  readonly password?: string;
}

/**
 * Token status information.
 */
export interface TokenStatus {
  /** Whether the token is currently valid. */
  readonly isValid: boolean;
  /** Time until expiry in seconds (negative if already expired). */
  readonly timeUntilExpiry: number;
  /** Token type. */
  readonly tokenType?: string;
  /** Scopes granted. */
  readonly scope?: string;
}

/**
 * Token provider interface for managing OAuth2 tokens.
 * Provides token caching, automatic refresh, and single-flight refresh for concurrent callers.
 */
export interface TokenProvider {
  /**
   * Get the current access token, refreshing if necessary.
   * Returns a token that is guaranteed to be valid (not expired) at the time of return.
   * Concurrent callers will share a single refresh request (single-flight).
   */
  getToken(): Promise<OAuth2Token>;

  /**
   * Force a token refresh, bypassing the cache.
   * Returns the newly refreshed token.
   */
  refresh(): Promise<OAuth2Token>;

  /**
   * Check if the current token is valid (not expired).
   * Does not trigger a refresh.
   */
  isTokenValid(): boolean;

  /**
   * Get detailed token status information.
   */
  getTokenStatus(): TokenStatus;
}

/** The copy of an item that two old accounts have both, by the key of its row (`copiesOfTwoAccounts`). */
export interface CopyOfTwoAccounts {
  readonly naturalKeyHash: string;
  /** The id that it has in the new account. */
  readonly targetId: string;
  /** Where the id holds in one collection alone (`LedgerRecord.targetCollection`): which one. */
  readonly targetCollection?: string;
  /** Where the other account's migration wrote it, and this one found it there (`adopted`): the fingerprint of what that one wrote. */
  readonly theirs?: string;
}

/** One of several emails that have one Message-ID (`emailsUnderOneId`). */
export interface EmailUnderOneId {
  /** As the ledger has it, without the brackets. */
  readonly messageId: string;
  /** The key of its row. */
  readonly naturalKeyHash: string;
  /** When it was sent (`LedgerRecord.sentAt`), where its row says that. */
  readonly sentAt?: number;
  readonly targetId: string;
  readonly targetCollection?: string;
}

/**
 * Port for reading verification data from the ledger.
 * Used by the verification orchestrator to compare source vs target state.
 * All queries are Postgres-only (ADR-0016).
 */
export interface LedgerVerificationReader {
  /** Count items of a given type in the ledger for a mapping */
  countItems(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<number>;
  
  /** Get total bytes for items of a given type in the ledger */
  totalSizeBytes(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<number>;
  
  /** Get sample items for verification (ids + natural key hashes + content hashes) */
  getSamples(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    count: number
  ): Promise<Array<{ id: string; naturalKeyHash: string; contentHash: string }>>;
  
  /** Get all natural key hashes for a given domain (used for discrepancy detection) */
  getAllNaturalKeyHashes(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain
  ): Promise<string[]>;

  /**
   * The names, as they were read, of the items of a data type whose key is a name and
   * holds a sign outside ASCII, each with its hash (0058 T14). A destination may list
   * such a name in its other spelling, and a hash says nothing of that. Optional: a
   * reader without it has every item found by the one spelling alone.
   */
  namesOutsideAscii?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<ReadonlyArray<{ readonly naturalKey: string; readonly naturalKeyHash: string }>>;

  /**
   * Where the copies stand, as `Ledger.whereCopiesStand` says it. A destination that counts two names
   * as one lists a copy by the name it was made under, and by its id it is the same copy (0058 T19).
   * Optional: a reader without it has every item found by its name alone.
   */
  whereCopiesStand?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<ReadonlyArray<{ readonly targetId: string; readonly naturalKeyHash: string }>>;

  /**
   * The copies of what another of this organisation's migrations into the same new account has as well (0092 T41), of
   * this migration's own rows. Which migrations those are, is as `Ledger.copiesOfOtherMigrations` has it. Nothing of files.
   * Optional: a reader without it has every copy found by its key alone.
   */
  copiesOfTwoAccounts?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<ReadonlyArray<CopyOfTwoAccounts>>;

  /**
   * Every copy of an item that has one in more than one folder (0092 T13): the item's own key,
   * which is all the target lists it by, the key of the copy's row, and where the copy was put.
   * Only what belongs in the new account, as the counts are. Optional: a reader without it has
   * one row for each key.
   */
  copiesInSeveralFolders?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<
    ReadonlyArray<{
      readonly itemKeyHash: string;
      readonly naturalKeyHash: string;
      readonly targetId: string;
      readonly targetCollection?: string;
    }>
  >;

  /**
   * The emails of each Message-ID that several have (0092 T17), which is all that the target lists them by. Every row of them but
   * those of further folders, also one whose copy was removed: then what is listed is that one's, and not another's. Optional: a
   * reader without it has one email for each Message-ID.
   */
  emailsUnderOneId?(tenantId: TenantId, mappingId: MappingId): Promise<ReadonlyArray<EmailUnderOneId>>;

  /**
   * The address table's part of one data type (ADR-0055; workplan 0168 T5):
   * the organisation's confirmed table's digest now, how many copies we wrote
   * carry a change under it, and the keys of those written under an OLDER
   * table, which verification never counts as a match. Optional, as a reader
   * without a table has nothing to say.
   */
  addressChangesOf?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<AddressChangesInLedger>;

  /**
   * What the source's own count is held to, per data type (the owner,
   * 2026-11-24): when the last completed pass started, and whether the data
   * type is past its switch. Optional, as a reader without a status table has
   * nothing to say; then the source's figure is not used.
   */
  sourceCountWindow?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<SourceCountWindow>;

  /**
   * How many items of this data type the person chose to leave behind
   * (`left_behind`, §11.2): outside `countItems`, yet still in the source's
   * own count. Added to the recorded side when the source's figure is used,
   * so left-behind mail never reads as never copied (the owner, 2026-11-24:
   * "E yes"). Optional: a reader without it leaves the comparison as it was.
   */
  countLeftBehind?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<number>;

  /**
   * How many files were not copied because another file has their name in the new account (`LedgerRecord.nameTaken`, 0058
   * T23). Outside `countItems`, as what is left behind is: none of them is expected there, and what stands there under
   * that name is no copy to compare. Optional: a reader without it tells nothing of them.
   */
  countNamesTaken?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<number>;
}

/** What `LedgerVerificationReader.sourceCountWindow` answers. */
export interface SourceCountWindow {
  /**
   * When the last completed pass of this data type started, ISO 8601, or
   * undefined when none has completed. Only what the source holds from before
   * it is counted: mail that arrived since has had no pass to copy it.
   */
  readonly lastCompletedPassStartedAt?: string;
  /** The data type is past its switch: the source no longer decides what exists. */
  readonly pastTheSwitch: boolean;
}

/** What `LedgerVerificationReader.addressChangesOf` answers. Counts and keys, never addresses. */
export interface AddressChangesInLedger {
  /** The confirmed table's digest now, named in the report. */
  readonly digest: string | null;
  /** Copies that carry a change and wait for none. */
  readonly changed: number;
  /** The keys of the copies that wait for a change (`waitsForAnAddressChange`): never a match. */
  readonly olderKeys: ReadonlyArray<string>;
  /**
   * Of `olderKeys`, those with no version to guard a rewrite
   * (`guardsAnAddressRewrite`): no pass and no press changes them, so they do
   * not wait for either (workplan 0168, found on the way). Absent reads as none.
   */
  readonly unguardedKeys?: ReadonlyArray<string>;
  /**
   * Of `olderKeys`, those left because their source changed after the data
   * type's cutover (`item.address_left_at`; ADR-0055 decision 6, the owner's
   * (b) of 2026-11-23): no press rewrites them, so they wait for nothing.
   * Disjoint from `unguardedKeys`. Absent reads as none.
   */
  readonly leftKeys?: ReadonlyArray<string>;
  /**
   * What they wait for: the next pass, or, past this data type's cutover
   * with no press for the table as it is, *Apply the new addresses here too*
   * (workplan 0168 D5), or, where no pass runs for it any more, its owner's
   * *Keep copying* (`ended`, `choice`). Absent when none waits.
   */
  readonly waitsFor?: AddressChangeWaitsFor;
}

/**
 * What a copy whose address change has not reached it waits for (workplan 0168
 * D5, S4 of the screens' review): the next pass, or past the data type's
 * cutover a person's press. One copy of the confirmed list can also say
 * `unguarded`: it has no version to guard the write, so neither reaches it and
 * it is left as it is (S1; 0168, found on the way). The counts say that one
 * apart, as `unguarded`, and never as what the rest waits for. And `left`:
 * its source changed after the data type's cutover, so no press rewrites it
 * (ADR-0055 decision 6, the owner's (b) of 2026-11-23); counted apart too.
 * `ended`: the data type has ended (0128 D8), so no pass runs for it, and a
 * press does nothing until its owner keeps it migrating again. `choice`: it is
 * in its cutover and no pass runs for it, because its grace period is over and
 * nobody chose (0128 D7), or because it was paused when it switched. It waits
 * for somebody to choose *Keep copying* on the Finish page, and a press does
 * nothing before that either.
 */
export type AddressChangeWaitsFor = 'pass' | 'press' | 'ended' | 'choice' | 'unguarded' | 'left';

/** `Ledger.countAddressChanges`' answer: one data type of one migration, counted. */
export interface AddressChangesCounted {
  /** Copies that carry a change and wait for none. */
  readonly changed: number;
  /** Copies that wait for a change and hold a strong version: a pass may write them (`If-Match`). */
  readonly waiting: number;
  /** Copies that wait for a change with no version to guard the write: left as they are (S1). */
  readonly unguarded: number;
  /**
   * Copies that wait for a change and are left because their source changed
   * after the cutover (`item.address_left_at`; ADR-0055 decision 6). Counted
   * in neither `waiting` nor `unguarded`. Absent reads as none.
   */
  readonly left?: number;
}

/**
 * Migration status for a domain sync.
 */
/**
 * Every state a data type's pass can be in: ONE list, read by the ledger's
 * column, the status store and both web schemas, so a state added here is
 * added everywhere or fails to compile (the lesson `DISCOVERY_DOMAINS` taught).
 * The database's CHECK is the one copy that cannot import it; migration 0057
 * is its last widening, and a test on PGlite writes every value through it.
 */
export const DOMAIN_STATES = [
  'pending',
  'in_progress',
  'completed',
  'failed',
  'skipped',
  'stopped',
] as const;
export type DomainState = (typeof DOMAIN_STATES)[number];

export interface MigrationStatus {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly domain: DiscoveryDomain;
  /**
   * `skipped` and `stopped` are both a data type the mapping does not run
   * (workplan 0125 T7). `skipped` has nothing on the target. `stopped` has
   * `itemsSynced` copies there that no longer follow the source, and
   * switching it back on continues where it stopped.
   */
  readonly state: DomainState;
  readonly itemsSynced: number;
  readonly itemsFailed: number;
  readonly bytesTransferred: number;
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly completedAt?: string;
  /**
   * When a pass last recorded an item of this data type (2026-12-23), which
   * moves on while a pass copies; `updatedAt` is written when it begins the
   * data type and when it ends it. Absent when no item was ever recorded.
   */
  readonly lastItemAt?: string;
  readonly lastError?: string;
  /**
   * What KIND of failure `lastError` was — one of six (workplan 0110 T3).
   * Beside the prose, never instead of it. Absent when nothing has failed;
   * `'unknown'` when something failed and could not be classified, which is a
   * different thing a screen must not conflate.
   *
   * Safe where `lastError` is not: it carries no address, no folder name and
   * no subject.
   */
  readonly lastErrorCategory?: FailureCategory;
  /**
   * Which SIDE the last failure happened on — source or target — recorded by
   * the pass at the closure that threw (0094 T5, second slice). Absent when
   * the pass could not tell, or nothing has failed; a screen must then say
   * "one of the two" rather than guess.
   */
  readonly failedSide?: FailureSide;
  /**
   * The reference the last failure was recorded under (ledger 0061, workplan
   * 0129 T1): eight hex characters, the same on the operator's log page and
   * on the log line with the error's text. What a person quotes. Absent when
   * nothing has failed, or the failure predates references.
   */
  readonly lastErrorReference?: string;
  /** Where the last completed pass spent its wall time. Absent until one has. */
  readonly lastPassMetrics?: PassMetrics;
  /**
   * Why this domain stopped on purpose, when it did (migration 0041). A
   * SCHEDULED pause, never a failure — the state stays `in_progress`, which is
   * literally true across passes, and this says what is holding it up. Absent
   * when nothing is.
   */
  readonly pausedReason?: PauseReason;
  /**
   * Its owner stopped it (workplan 0128 T4), so `state` is `stopped`. Absent
   * for a data type the mapping file switched off (0125 T7): the same word,
   * with a different way back — Resume on the page, not the file.
   */
  readonly stoppedByOwner?: true;
}

/**
 * What a data type the mapping does not run was recorded as (workplan 0125
 * T7): `stopped`, with the copies it has on the target, or `skipped` when it
 * has none. `copies` is the number `itemsSynced` reports for it.
 */
export type SwitchedOffState =
  | { readonly state: 'stopped'; readonly copies: number }
  | { readonly state: 'skipped' };

/**
 * Port for tracking per-domain migration status.
 * State is maintained (pending/in_progress/completed/failed/skipped/stopped),
 * while item counts are DERIVED from the item ledger records.
 */
/**
 * Where one domain pass spent its wall time.
 *
 * Counts and durations only — NEVER folder names or addresses. §17 treats job
 * metadata as personal data, and this is persisted for dashboards and exported
 * as metrics, both of which have different retention than the ledger.
 */
export interface PassMetrics {
  readonly items: number;
  readonly wallMs: number;
  readonly sourceFetchMs: number;
  readonly targetWriteMs: number;
  readonly ledgerMs: number;
  readonly hashMs: number;
  /**
   * Sum of phase time over wall time — how much work was actually in flight.
   * Approaches the configured concurrency when healthy; 1 means the pass ran
   * serially, which is a configuration problem rather than a slow server.
   */
  readonly overlap: number;
  // WHAT A PASS DOES BEFORE IT READS AN ITEM (2026-09-28). The phases above
  // time the work done per item. A Dropbox pass copied nothing for the first
  // 40 of its 50 minutes, and nothing recorded where those minutes went,
  // because the work done per COLLECTION had no clock at all. The five below
  // are wall time, collections taken one after another. Optional: a pass
  // measured before they existed has none.
  /** Listing the source's collections, once, before the first is opened. */
  readonly listCollectionsMs?: number;
  /**
   * Making collections ready on the target (`ensureCollection`): each one the
   * pass has no cursor for, before its listing, and each one with a cursor
   * when the first item in it is written (2026-09-29).
   */
  readonly collectionSetupMs?: number;
  /** Listing each collection's items on the source, and its keys where a second listing is asked for. */
  readonly collectionListingMs?: number;
  /** How many collections the pass listed. */
  readonly collectionsOpened?: number;
  /** From the pass's start to its first write that created or updated an item. Absent when none did. */
  readonly firstWriteAfterMs?: number;
  // THE ADDRESS TABLE'S COUNTS (ADR-0055; workplan 0168 S5), so a data type's
  // `lastPass` says them in both editions. Only a contact, calendar or task
  // pass that had a table says any; counts, never addresses.
  /** Copies this pass wrote with an address changed. */
  readonly addressChanged?: number;
  /** Copies that wait for *Apply the new addresses here too*, past the cutover (`DomainSyncResult.addressChangesWaiting`). */
  readonly addressChangesWaiting?: number;
  /** Copies left as they are for want of a version to guard the write (`DomainSyncResult.addressChangesUnguarded`). */
  readonly addressChangesUnguarded?: number;
  /** Copies left because their source changed after the switch (`DomainSyncResult.addressChangesLeft`; ADR-0055 decision 6). */
  readonly addressChangesLeft?: number;
  /** Copies that carry an address change and wait for none (`DomainSyncResult.addressChangesCarried`). */
  readonly addressChangesCarried?: number;
  /** Mail: the drafts this pass left to rest (`ReconcileResult.draftsWaiting`; 0092 T19). Absent when none were. */
  readonly draftsWaiting?: number;
}

export interface MigrationStatusStore {
  /**
   * Initialize domain status as 'pending' (idempotent).
   * Creates a new row if it doesn't exist, otherwise no-op.
   */
  initDomainStatus(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<void>;

  /**
   * Mark a domain sync as in progress.
   */
  markInProgress(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<void>;

  /**
   * Mark a domain sync as completed successfully.
   */
  markCompleted(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    /** Where this pass's time went, for §19's throughput dashboard. */
    metrics?: PassMetrics,
  ): Promise<void>;

  /**
   * Mark a domain sync as PAUSED — stopped on purpose, with the reason.
   *
   * Deliberately not `markCompleted`: that call "positively asserts the domain
   * finished" (its own comment, which is why it clears the last error), and a
   * domain that stopped at the day's download ceiling has finished nothing.
   * The state stays `in_progress` — true across passes — and the reason says
   * what a reader is waiting for.
   */
  markPaused(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    reason: PauseReason,
  ): Promise<void>;

  /**
   * The pass ended by itself and threw nothing, though it neither finished the
   * data type nor paused it: what an earlier pass failed on is over
   * (2026-12-30). Never for a pass that was told to stop, which may have asked
   * nothing yet.
   *
   * Optional, so a store written before it still satisfies the port; with such
   * a store the older failure stands until a pass finishes the data type.
   */
  forgetTheLastFailure?(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<void>;

  /**
   * Say which collections this pass could not list, or clear what an earlier
   * pass said (0055 T3 (e), the owner's "2a"). An empty list clears.
   *
   * The note stands where a pass's error stands, with the category of the
   * first collection's error, its side, and that collection's
   * reference, because that is where the owner's screen shows what went
   * wrong. The state is not touched: a pass that skipped a collection has not
   * finished the data type, so the runner does not call `markCompleted`, and
   * the `in_progress` the pass began with stays true across passes, as it
   * does for a pause. Clearing touches only a note this call wrote, never a
   * failure's line.
   *
   * Optional, so a store written before it still satisfies the port; a runner
   * with such a store says nothing about the collection on the status row,
   * and its log still does.
   */
  noteUnreadCollections?(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    unread: ReadonlyArray<UnreadCollection>,
  ): Promise<void>;

  /**
   * Mark a domain sync as failed with an error.
   */
  markFailed(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    error: string,
    /** Which side the error came from, when the pass could tell (0094 T5). */
    side?: FailureSide,
    /** The reference the failure was recorded under (0129 T1), kept to be shown. */
    reference?: string,
    /**
     * The category the throw site stated (`statedFailureCategoryOf`), which
     * wins over the one the message classifies as, as it does for an item
     * (0125 T4; workplan 0160, a disconnected Cirrux Drive), or
     * `fault_on_our_side` for our own database's fault: the callers hand on
     * `categoryOfWhatThrew` (`@openmig/core`, workplan 0182 T10).
     */
    stated?: FailureCategory,
  ): Promise<void>;

  /**
   * Record a data type the mapping does not run (workplan 0125 T7).
   *
   * `stopped` when it has copies on the target, `skipped` when it has none,
   * decided in the same statement that writes it, from the items
   * `itemsSynced` counts. Before this, every switched-off data type was
   * `skipped`, the word for one the migration never had, and its copies
   * stopped following the source without a word.
   */
  markSwitchedOff(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<SwitchedOffState>;

  /**
   * A data type switched back on is no longer `stopped`: it is `pending` until
   * its next pass starts. Only a `stopped` row changes; any other state is
   * left as the last pass wrote it.
   */
  markSwitchedOn(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<void>;

  /**
   * Get the migration status for a mapping, including DERIVED counts from item records.
   * Returns status for all domains (email, calendar, contact, file).
   */
  getStatus(tenantId: TenantId, mappingId: MappingId): Promise<MigrationStatus[]>;
}
