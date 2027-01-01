// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * DAV domain sync wrappers - thin wrappers around runDomainSync for CalDAV
 * (events AND tasks), CardDAV, and WebDAV.
 * 
 * Each wrapper operates on REAL domain-typed sources/targets, not generic types.
 * The abstraction is at the function level, parameterizing the loop with domain-specific injections.
 */

import { createHash } from 'node:crypto';
import { applyTargetFolderPrefix,
  passClock,
  type PassClock,
  type SourceAuthority,
  type Ledger,
  type CursorStore,
  type CalendarSource,
  type CalendarTargetWriter,
  type CalendarFolder,
  type RawCalendarEvent,
  type ContactSource,
  type ContactTargetWriter,
  type ContactFolder,
  type RawContact,
  type FileSource,
  type FileTargetWriter,
  type FileFolder,
  type RawFileItem,
  type TenantId,
  type MappingId,
  naturalKeyForCalendar,
  naturalKeyForTask,
  naturalKeyTextForCalendar,
  naturalKeyTextForTask,
  displayNameForCalendar,
  displayNameForTask,
  displayNameForContact,
  calendarContentHash,
  contactNaturalKeyHash,
  contactContentHash,
  fileNaturalKeyHash,
  containerContentHash,
  fileContentHash,
  applyAddressChanges,
  type AddressTable,
  type CalendarsSetting,
  type CollectionPlace,
  leftToItsOwner,
} from '@openmig/shared';
import { runDomainSync, type DomainSyncResult } from './domain-sync.ts';
import { eventInWindow, fileInWindow, type PassWindow } from '@openmig/shared';
import { fileTooLarge } from './largest-file.ts';
import { SlowFiles } from './slow-files.ts';
import { someMayBeOne } from './two-names-in-one.ts';

/**
 * Does this target apply `targetFolderPrefix` itself?
 *
 * A duck-type rather than an interface, for the reason `canConfirmPresence`
 * next door is one: the writers come from several packages and a shared
 * marker interface would make every one of them import a type to say "no".
 * The absence of the property IS the answer, and it is the safe answer —
 * a writer that says nothing keeps exactly the behaviour it had.
 */
function ownsPrefix(target: unknown): boolean {
  return (target as { ownsTargetFolderPrefix?: boolean } | undefined)?.ownsTargetFolderPrefix === true;
}

/** What the loop knows of a collection's place in the new account, for its writer (0092 T21). */
function placeOf(homes: ReadonlyArray<string> | undefined, taken: ReadonlySet<string> | undefined): CollectionPlace {
  return { ...(homes !== undefined ? { homes } : {}), ...(taken !== undefined ? { taken } : {}) };
}

/**
 * THE ADDRESS TABLE A PASS APPLIES (ADR-0055; workplan 0168 §3, T4), read once
 * at the pass's start from the tenant's CONFIRMED rows and made ready with
 * `prepareAddressTable`.
 *
 * Applied to the body the source gave, before anything else reads it: the
 * writer's own repairs (`repairPayload`) and `neutraliseScheduling` then run
 * on the changed body, the loop's content hash is of it, and the writer sends
 * it. So the ledger, the target and verification name one set of bytes.
 * Absent, or empty, every byte is the source's, exactly as before.
 */
export interface AddressChangesForPass {
  readonly table: AddressTable;
  /** `addressKey` of the migration's own account's addresses: its events' guests change too (D3). */
  readonly ownKeys: ReadonlyArray<string>;
  /**
   * A person pressed *Apply the new addresses here too* on this migration for
   * this table (D5): past the data type's cutover, a changed table rewrites
   * copies. Without it, it waits.
   */
  readonly pastCutoverApplies?: boolean;
  /**
   * The migration's start, `mailbox_mapping.created_at`: one moment, which no
   * pass and no press moves. An event or task that was over by then keeps
   * every address the source gave it (the owner, 2026-11-23;
   * `calendarObjectIsOver`). Absent, none is over. A card is never over.
   */
  readonly migrationStart?: Date;
}

/** The loop's address-change hooks for one format, or nothing for a pass without a table. */
function addressHooks<Item>(
  changes: AddressChangesForPass | undefined,
  format: 'vcard' | 'icalendar',
  bodyOf: (item: Item) => string,
): {
  readonly addressDigestNow?: (item: Item) => string | null;
  readonly addressRewritePastCutover?: boolean;
} {
  if (!changes) return {};
  return {
    addressDigestNow: (item) =>
      applyAddressChanges(format, bodyOf(item), changes.table, changes.ownKeys, changes.migrationStart).digest,
    ...(changes.pastCutoverApplies ? { addressRewritePastCutover: true } : {}),
  };
}

/** A body with the table applied, and the digest it was changed under; the body itself without a table. */
function changed(
  changes: AddressChangesForPass | undefined,
  format: 'vcard' | 'icalendar',
  body: string,
): { readonly body: string; readonly addressDigest?: string | null } {
  if (!changes) return { body };
  const r = applyAddressChanges(format, body, changes.table, changes.ownKeys, changes.migrationStart);
  return { body: r.body, addressDigest: r.digest };
}

/**
 * What a cursor was read under (`cursorsUnderTheTable`): the confirmed table's
 * digest, and whether a person's press past the cutover covers that table.
 * Empty for the empty table with no press, which is every migration whose
 * organisation never confirmed a row: its cursors are stored exactly as they
 * always were.
 *
 * For a calendar or task, the account's own addresses too (`ownKeys`), while
 * the table has a row: they decide whether an event's guests change (D3), so
 * a change to them is a change to what the table does to that collection.
 * Without them in the tag, a source that lists only what changed never listed
 * those events again, and an own address added or taken away rewrote nothing
 * (workplan 0168, found on the way). A card is not decided by them, and its
 * tag leaves them out.
 *
 * And, for a calendar or task while the table has a row, the migration's
 * start (`migrationStart`): an object over by then keeps every address (the
 * owner, 2026-11-23), so the start decides what the table does to the
 * collection too. It never moves for a migration; in the tag it reads each
 * collection again, once, where a cursor was stored before that rule, so a
 * copy of a past event that a pass changed then goes back to the source's
 * bytes even from a source that lists only what changed.
 */
export function addressTableTag(
  changes: AddressChangesForPass,
  format: 'vcard' | 'icalendar' = 'vcard',
): string {
  const press = changes.pastCutoverApplies === true;
  if (changes.table.digest === null && !press) return '';
  const own =
    format === 'icalendar' && changes.table.digest !== null && changes.ownKeys.length > 0
      ? `+own:${ownKeysDigest(changes.ownKeys)}`
      : '';
  const start = changes.migrationStart?.getTime();
  const over =
    format === 'icalendar' && changes.table.digest !== null && start !== undefined && Number.isFinite(start)
      ? `+over:${new Date(start).toISOString()}`
      : '';
  return `${changes.table.digest ?? 'none'}${press ? '+applied' : ''}${own}${over}`;
}

/** The account's own address keys, in any order, as one short digest for a cursor's tag. */
function ownKeysDigest(ownKeys: ReadonlyArray<string>): string {
  return createHash('sha256')
    .update([...new Set(ownKeys)].sort().join('\n'))
    .digest('hex')
    .slice(0, 16);
}

/** How a tagged cursor starts. Followed by the tag, a `|`, and the source's own cursor. */
const READ_UNDER = 'ownpace-address-table:';

/**
 * A CURSOR IS A CLAIM MADE UNDER A TABLE (ADR-0055; workplan 0168 §3.3; the
 * managed E2E, run 45088703249, against a real Nextcloud).
 *
 * A collection's cursor says "every item up to here was read, and none needs
 * reading again". Past it, the sources list only what changed on the SOURCE:
 * a sync-collection token (CardDAV and CalDAV, Google's endpoints included)
 * and Graph's delta links for contacts and calendars. An item the source left
 * alone is then never classified, so a change to the address table reached
 * nothing already copied: not a row confirmed after the first pass, not a row
 * deleted or sent back, not the press past a cutover. The E2E saw the second:
 * after the row was deleted, "rows still under a digest: 2". Graph's To Do and
 * Google Tasks read every task on every pass and were never affected.
 *
 * So each cursor is stored with the table it was read under
 * (`addressTableTag`), and a cursor read under another table is no cursor:
 * that collection is read from the beginning, once, every item it holds is
 * classified under the table as it is now, and its cursor is stored again
 * under that table. Per collection, as the cursor itself is, so a pass that
 * stops at its deadline reads again only the collections it did not reach,
 * and a long first reading cannot be started over for ever. A press past the
 * cutover changes the tag too, so the pass after a press reads every item it
 * may now rewrite. Cursors are non-authoritative (ADR-0020): a reading from
 * the beginning is idempotent, never a copy.
 */
function cursorsUnderTheTable(
  cursors: CursorStore | undefined,
  changes: AddressChangesForPass | undefined,
  format: 'vcard' | 'icalendar',
): CursorStore | undefined {
  if (!cursors || !changes) return cursors;
  const tag = addressTableTag(changes, format);
  return {
    async get(tenantId, mappingId, folderPath) {
      const held = await cursors.get(tenantId, mappingId, folderPath);
      if (held === undefined) return undefined;
      if (!held.value.startsWith(READ_UNDER)) return tag === '' ? held : undefined;
      const bar = held.value.indexOf('|', READ_UNDER.length);
      if (bar === -1) return undefined;
      return held.value.slice(READ_UNDER.length, bar) === tag ? { value: held.value.slice(bar + 1) } : undefined;
    },
    set(tenantId, mappingId, folderPath, cursor) {
      return cursors.set(
        tenantId,
        mappingId,
        folderPath,
        tag === '' ? cursor : { value: `${READ_UNDER}${tag}|${cursor.value}` },
      );
    },
    clear: (tenantId, mappingId) => cursors.clear(tenantId, mappingId),
    ...(cursors.forget
      ? { forget: (tenantId, mappingId, folderPath) => cursors.forget!(tenantId, mappingId, folderPath) }
      : {}),
  };
}

/**
 * Dependencies for calendar (CalDAV) sync.
 */
export interface CalendarSyncDeps extends PassClock, SourceAuthority {
  /** This pass reads the last 90 days only (workplan 0170 §3.2). Absent: the whole source. */
  readonly window?: PassWindow;
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly source: CalendarSource;
  readonly target: CalendarTargetWriter;
  readonly ledger: Ledger;
  readonly cursors?: CursorStore;
  readonly concurrency?: number;
  /** What to do when the destination already holds the item; `'skip'` (adopt) by default. */
  readonly onCollision?: 'skip' | 'fail';
  /** Create every target directory under this folder — see `MappingConfig.targetFolderPrefix`. */
  readonly targetFolderPrefix?: string;
  /**
   * Measure-and-record what this target will DO with the calendar objects
   * this pass writes (0105 T0) — `schedulingRecorder` in orchestration.
   * Called before any write, so the first pass of a mapping's life records
   * the verdict before the first calendar object lands. The closure holds
   * its own once-per-mapping guard and never throws: a mapping must not
   * fail to migrate because an advisory record could not be written.
   */
  readonly recordTargetScheduling?: () => Promise<void>;
  /** The tenant's confirmed address changes for this pass (ADR-0055); absent changes nothing. */
  readonly addressChanges?: AddressChangesForPass;
  /**
   * Which calendars somebody else shares are copied (workplan 0171 T6); the
   * others are left to their owner's migration. Absent copies them all, as a
   * migration made before the setting existed goes on doing. Read by the
   * calendar pass only: a shared task list is copied as it was.
   */
  readonly calendars?: CalendarsSetting;
}

/** What a calendar pass did, and how many calendars it left to their owner. */
export interface CalendarSyncResult extends DomainSyncResult {
  /** Calendars somebody else shares and nobody chose (workplan 0171 T6). Absent when there was none. */
  readonly leftToTheirOwner?: number;
}

/**
 * Run CalDAV sync using the generalized domain sync loop.
 *
 * Idempotent: running twice creates 0 items on the second run.
 * Non-destructive: never deletes or overwrites on the target.
 */
export async function runCalendarSync(deps: CalendarSyncDeps): Promise<CalendarSyncResult> {
  const { tenantId, mappingId, source, target, ledger, cursors, concurrency } = deps;
  let leftToTheirOwner = 0;
  const leftAlone = new Set<string>();

  // BEFORE the loop, deliberately — the whole point of the record is that
  // the measurement provably preceded the first write (workplan 0105 T0).
  await deps.recordTargetScheduling?.();

  const result = await runDomainSync<CalendarSource, CalendarTargetWriter, RawCalendarEvent, CalendarFolder>({
    tenantId,
    mappingId,
    domain: 'calendar',
    source,
    target,
    ledger,
    // Each cursor read under the table it was stored under (`cursorsUnderTheTable`).
    cursors: cursorsUnderTheTable(cursors, deps.addressChanges, 'icalendar'),
    concurrency,
    // One UID in two calendars is an appointment in each of them (0092 T14, 2026-12-31): set in
    // the team's calendar by somebody who invited themselves, it is in their own too. So each
    // gets its copy, and follows what its own calendar says. A calendar's listing names what left
    // it since the cursor, or it is a whole one and says so (`startedOver`): the port asks for it.
    furtherPlaces: { apart: () => true, namesWhatLeft: () => true, leftAlone: (calendar) => leftAlone.has(calendar) },
    // A calendar left to its owner's migration is one this pass never opens.
    // So it concludes nothing about it either: what was copied from one that
    // is no longer chosen is neither missing nor deleted.
    listFolders: async () => {
      const calendars = await source.listFolders();
      const copied = calendars.filter((calendar) => {
        if (!leftToItsOwner(calendar, deps.calendars)) return true;
        leftAlone.add(calendar.path);
        return false;
      });
      leftToTheirOwner = calendars.length - copied.length;
      return copied;
    },
    listSince: (folder, cursor, options) =>
      options ? source.listSince(folder, cursor, options) : source.listSince(folder, cursor),
    ...(deps.window
      ? {
          window: {
            ...deps.window,
            holds: (item: RawCalendarEvent) => eventInWindow(item, deps.window!.since),
          },
        }
      : {}),
    fetchRaw: async (item) => {
      // The address table first (ADR-0055), then the writer's own steps.
      const { body, addressDigest } = changed(deps.addressChanges, 'icalendar', item.icalendar);
      return {
        raw: { item: item.item, icalendar: body } as RawCalendarEvent,
        sizeBytes: Buffer.from(body, 'utf8').length,
        ...(addressDigest !== undefined ? { addressDigest } : {}),
      };
    },
    ...addressHooks<RawCalendarEvent>(deps.addressChanges, 'icalendar', (item) => item.icalendar),
    upsert: async (calendarId, raw, _item, options) =>
      target.upsertCalendarEvent(calendarId, raw as RawCalendarEvent, options),
    // Through the shared helper, not the bare UID: a recurring series and each
    // of its modified occurrences share a UID, so keying on it alone makes an
    // exception look like an item the target already has (see
    // `naturalKeyForCalendar`).
    naturalKey: (item) => naturalKeyForCalendar(item.item),
    // The same UID, unhashed, so the confirmed list can name the event.
    naturalKeyText: (item) => naturalKeyTextForCalendar(item.item),
    // And what the person actually called it. A UID identifies the event; the
    // SUMMARY is the only part of it anybody has ever seen (the owner, on
    // sight: *"Why not show calander item names and contact names?"*).
    displayName: (item) => displayNameForCalendar(item.item),
    // The CalDAV ETag, when the server sent one. Undefined keeps the old
    // skip-anything-seen behaviour rather than guessing at change.
    sourceVersion: (item) => item.item.etag,
    // The DAV href — exactly what an RFC 6578 `sync-collection` 404 reports,
    // and the only way back from a removal report to this item once its body
    // is gone.
    sourceRef: (item) => item.item.sourcePath,
    contentHash: (raw) => calendarContentHash((raw as RawCalendarEvent).icalendar),
    ensureCollection: (folder, homes, taken) => target.ensureCalendar(folder, placeOf(homes, taken)),
    collectionsStayApart: true,
    ...(deps.onCollision ? { onCollision: deps.onCollision } : {}),
    // The pass's phase: its data type's own (`readPathPhases`; 0117 D4),
    // carried down verbatim. `runDomainSync` reads it to decide whether the
    // deletion detectors exist at all.
    sourceIsAuthorityOnExistence: deps.sourceIsAuthorityOnExistence,
    // And how to ask it again before the pass concludes anything (2026-10-05).
    stillTheAuthority: deps.stillTheAuthority,
    ...passClock(deps),
    // A test migration's marked listing (workplan 0162): the source says so
    // about itself, and the loop makes a collection at its first marked item.
    ...(source.markedOnly ? { markedOnly: true } : {}),
  });
  return leftToTheirOwner > 0 ? { ...result, leftToTheirOwner } : result;
}

/**
 * Dependencies for task (CalDAV, VTODO) sync.
 *
 * The SAME shape as a calendar's, and deliberately an alias rather than a copy:
 * on the wire a task IS a calendar object (RFC 4791), fetched from a CalDAV
 * collection and written by the CalDAV writer. What separates the two is the
 * component the source asks for and the natural key the ledger files it under,
 * and both of those are decided below rather than by the type.
 */
export type TaskSyncDeps = CalendarSyncDeps;

/**
 * Run CalDAV **task** sync using the generalized domain sync loop.
 *
 * ## Why this function did not exist for a whole workplan
 *
 * Workplan 0113 built the source (T3a/T3b), made the writer follow the
 * component it is given (T4), gave the ledger its own natural key (T2), and
 * added `task` to five separate lists (T5). Nothing tied them together. Both
 * dispatchers — `runOneDomain` in orchestration and `run-delta-sync`'s domain
 * loop — ended in a bare `else` that ran `runFileSync`, so a selected task
 * domain ran a FILE pass against FILE deps, copied nothing (the file pass is
 * idempotent), and was then marked COMPLETED.
 *
 * That is worse than an omission. An omission leaves a domain unsynced and
 * visibly so; this reported success for work it had not done, on a mapping
 * whose owner had ticked Tasks. Found on the owner's own machine on 2026-09-03
 * by the managed smoke's task-lane assertion (0113 T7) — the only thing in the
 * system that asked the question — against a source holding two VTODOs and a
 * `scope_selection` row that said `task`.
 *
 * ## What makes it a task rather than a calendar
 *
 * Two things, and only two:
 *
 *  - the SOURCE, built with `component: 'VTODO'`, which is what makes the
 *    CalDAV `calendar-query` ask for to-dos and what makes discovery keep only
 *    collections whose `supported-calendar-component-set` declares them;
 *  - the NATURAL KEY, `naturalKeyForTask`, whose `todo:` prefix exists because
 *    a VTODO and a VEVENT may carry the same UID on one account. Keying tasks
 *    with `naturalKeyForCalendar` would make a to-do and an event collide in
 *    the ledger and each look, to the other, like an item already copied.
 *
 * Everything else — the fetch, the upsert, the content hash, the ETag, the
 * href — is the calendar pass, because on the wire there is no difference.
 *
 * Idempotent: running twice creates 0 items on the second run.
 * Non-destructive: never deletes or overwrites on the target.
 */
export async function runTaskSync(deps: TaskSyncDeps): Promise<DomainSyncResult> {
  const { tenantId, mappingId, source, target, ledger, cursors, concurrency } = deps;

  // Same contract as the calendar pass: the measurement provably precedes the
  // first write (workplan 0105 T0).
  await deps.recordTargetScheduling?.();

  return runDomainSync<CalendarSource, CalendarTargetWriter, RawCalendarEvent, CalendarFolder>({
    tenantId,
    mappingId,
    domain: 'task',
    source,
    target,
    ledger,
    // Each cursor read under the table it was stored under (`cursorsUnderTheTable`).
    cursors: cursorsUnderTheTable(cursors, deps.addressChanges, 'icalendar'),
    concurrency,
    // As for appointments (0092 T14, T15): one in two lists is a task in each, and one that moved to
    // another list is still followed. Ticked off there, it stood open in the new account (T18).
    furtherPlaces: { apart: () => true, namesWhatLeft: () => true },
    listFolders: () => source.listFolders(),
    listSince: (folder, cursor) => source.listSince(folder, cursor),
    fetchRaw: async (item) => {
      // The address table first (ADR-0055), then the writer's own steps.
      const { body, addressDigest } = changed(deps.addressChanges, 'icalendar', item.icalendar);
      return {
        raw: { item: item.item, icalendar: body } as RawCalendarEvent,
        sizeBytes: Buffer.from(body, 'utf8').length,
        ...(addressDigest !== undefined ? { addressDigest } : {}),
      };
    },
    ...addressHooks<RawCalendarEvent>(deps.addressChanges, 'icalendar', (item) => item.icalendar),
    upsert: async (calendarId, raw, _item, options) =>
      target.upsertCalendarEvent(calendarId, raw as RawCalendarEvent, options),
    // THE ONE LINE THAT IS NOT THE CALENDAR PASS. `naturalKeyForTask` carries
    // the `todo:` prefix and the same RECURRENCE-ID rule a calendar event has,
    // because RFC 5545 lets a VTODO recur too.
    naturalKey: (item) => naturalKeyForTask(item.item),
    // The UID again — a task's TEXT is not prefixed, only its hash is. The
    // row's `domain` column is what says this is a task. See `hash.ts`.
    naturalKeyText: (item) => naturalKeyTextForTask(item.item),
    // The SUMMARY, exactly as a calendar event's: a to-do's UID is no more
    // readable than an appointment's.
    displayName: (item) => displayNameForTask(item.item),
    sourceVersion: (item) => item.item.etag,
    sourceRef: (item) => item.item.sourcePath,
    contentHash: (raw) => calendarContentHash((raw as RawCalendarEvent).icalendar),
    ensureCollection: (folder, homes, taken) => target.ensureCalendar(folder, placeOf(homes, taken)),
    collectionsStayApart: true,
    ...(deps.onCollision ? { onCollision: deps.onCollision } : {}),
    // The pass's phase: its data type's own (`readPathPhases`; 0117 D4),
    // carried down verbatim. `runDomainSync` reads it to decide whether the
    // deletion detectors exist at all.
    sourceIsAuthorityOnExistence: deps.sourceIsAuthorityOnExistence,
    // And how to ask it again before the pass concludes anything (2026-10-05).
    stillTheAuthority: deps.stillTheAuthority,
    ...passClock(deps),
    // A test migration's marked listing (workplan 0162): the source says so
    // about itself, and the loop makes a collection at its first marked item.
    ...(source.markedOnly ? { markedOnly: true } : {}),
  });
}

/**
 * Dependencies for contact (CardDAV) sync.
 */
export interface ContactSyncDeps extends PassClock, SourceAuthority {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly source: ContactSource;
  readonly target: ContactTargetWriter;
  readonly ledger: Ledger;
  readonly cursors?: CursorStore;
  readonly concurrency?: number;
  /** What to do when the destination already holds the item; `'skip'` (adopt) by default. */
  readonly onCollision?: 'skip' | 'fail';
  /** Create every target directory under this folder — see `MappingConfig.targetFolderPrefix`. */
  readonly targetFolderPrefix?: string;
  /** The tenant's confirmed address changes for this pass (ADR-0055); absent changes nothing. */
  readonly addressChanges?: AddressChangesForPass;
}

/**
 * Run CardDAV sync using the generalized domain sync loop.
 * 
 * Idempotent: running twice creates 0 items on the second run.
 * Non-destructive: never deletes or overwrites on the target.
 */
export async function runContactSync(deps: ContactSyncDeps): Promise<DomainSyncResult> {
  const { tenantId, mappingId, source, target, ledger, cursors, concurrency } = deps;

  return runDomainSync<ContactSource, ContactTargetWriter, RawContact, ContactFolder>({
    tenantId,
    mappingId,
    domain: 'contact',
    source,
    target,
    ledger,
    // Each cursor read under the table it was stored under (`cursorsUnderTheTable`).
    cursors: cursorsUnderTheTable(cursors, deps.addressChanges, 'vcard'),
    concurrency,
    // As for appointments (0092 T14, T15): one in two address books is in both in the new account, and one
    // that was put in another book is still followed. Its new number never came over (T22).
    furtherPlaces: { apart: () => target.oneCardInAllBooks !== true, namesWhatLeft: () => true, oneCopyInOnePlace: true },
    listFolders: () => source.listFolders(),
    listSince: (folder, cursor) => source.listSince(folder, cursor),
    fetchRaw: async (item) => {
      // The rest of the card, from a source whose listing cannot carry all of
      // it (`ContactSource.fetch`): a Microsoft contact's photo is a request of
      // its own. Asked here, for a card being written and inside the loop's
      // bounded concurrency, as a file's bytes are.
      //
      // This used to write `item.vcard`, the LISTED card, for every source.
      // Graph's listing leaves the photo out on purpose and its `fetch` was
      // meant to add it, but nothing called that `fetch`: every Microsoft
      // contact arrived with its name and numbers and without its face
      // (owner's report, 2026-09-23).
      const full = source.fetch ? await source.fetch(item) : item;
      // The address table first (ADR-0055), then the writer's own repairs.
      const fetchedChange = changed(deps.addressChanges, 'vcard', full.vcard);
      const body = fetchedChange.body;
      // THE DIGEST THE PASS CLASSIFIED BY (the review's S8): of the LISTED
      // card, as `addressDigestNow` reads it, never of the fetched one. A
      // fetch never changes an EMAIL line (`ContactSource.fetch`), so the two
      // agree; a source that broke that would otherwise record a digest the
      // next pass's listing never gives, and rewrite the card on every pass.
      const addressDigest =
        full.vcard === item.vcard ? fetchedChange.addressDigest : changed(deps.addressChanges, 'vcard', item.vcard).addressDigest;
      return {
        raw: { item: full.item, vcard: body } as RawContact,
        sizeBytes: Buffer.from(body, 'utf8').length,
        ...(addressDigest !== undefined ? { addressDigest } : {}),
      };
    },
    ...addressHooks<RawContact>(deps.addressChanges, 'vcard', (item) => item.vcard),
    upsert: async (folderId, raw, _item, options) =>
      target.upsertContact(folderId, raw as RawContact, options),
    naturalKey: (item) => contactNaturalKeyHash(item.item.uid),
    naturalKeyText: (item) => item.item.uid,
    // The card's FN. This is the domain the owner met the problem in: two of
    // his contacts failed and every screen that could have told him which two
    // printed `926caf98adce563`.
    displayName: (item) => displayNameForContact(item.item),
    sourceVersion: (item) => item.item.etag,
    // The DAV href, for the same reason as calendar above.
    sourceRef: (item) => item.item.sourcePath,
    contentHash: (raw) => contactContentHash((raw as RawContact).vcard),
    ensureCollection: (folder, homes, taken) => target.ensureContactFolder(folder, placeOf(homes, taken)),
    collectionsStayApart: true,
    ...(target.writesDownItsBook ? { idsWithinCollection: true } : {}),
    ...(deps.onCollision ? { onCollision: deps.onCollision } : {}),
    // The pass's phase: its data type's own (`readPathPhases`; 0117 D4),
    // carried down verbatim. `runDomainSync` reads it to decide whether the
    // deletion detectors exist at all.
    sourceIsAuthorityOnExistence: deps.sourceIsAuthorityOnExistence,
    // And how to ask it again before the pass concludes anything (2026-10-05).
    stillTheAuthority: deps.stillTheAuthority,
    ...passClock(deps),
    // A test migration's marked listing (workplan 0162): the source says so
    // about itself, and the loop makes a collection at its first marked item.
    ...(source.markedOnly ? { markedOnly: true } : {}),
  });
}

/**
 * Dependencies for file (WebDAV) sync.
 */
export interface FileSyncDeps extends PassClock, SourceAuthority {
  /** This pass reads the last 90 days only (workplan 0170 §3.2). Absent: the whole source. */
  readonly window?: PassWindow;
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly source: FileSource;
  readonly target: FileTargetWriter;
  readonly ledger: Ledger;
  readonly cursors?: CursorStore;
  readonly concurrency?: number;
  /** What to do when the destination already holds the item; `'skip'` (adopt) by default. */
  readonly onCollision?: 'skip' | 'fail';
  /** Create every target directory under this folder — see `MappingConfig.targetFolderPrefix`. */
  readonly targetFolderPrefix?: string;
  /**
   * The largest file this deployment copies, in bytes (0143 T4): a listed file
   * above it is refused before a byte is read. Managed passes carry it; the
   * appliance passes none, and nothing is refused (`largest-file.ts`).
   */
  readonly largestFileBytes?: number;
}

/**
 * Run WebDAV sync using the generalized domain sync loop.
 * 
 * Idempotent: running twice creates 0 items on the second run.
 * Non-destructive: never deletes or overwrites on the target.
 */
export async function runFileSync(deps: FileSyncDeps): Promise<DomainSyncResult> {
  const { tenantId, mappingId, source, target, ledger, cursors, concurrency } = deps;
  // A file the pass's end cuts off, pass after pass, is refused in the end (0143 T4).
  const slow = new SlowFiles(deps);

  return runDomainSync<FileSource, FileTargetWriter, RawFileItem, FileFolder>({
    tenantId,
    mappingId,
    domain: 'file',
    source,
    target,
    ledger,
    cursors,
    concurrency,
    // Two that may be one in the new account go one after the other, so that the second finds the first (0058 T19).
    oneAtATime: async (items) =>
      (target.standsAt !== undefined && someMayBeOne(items.map((item) => item.item.path))) ||
      (await slow.slowTogether(items, (item) => fileNaturalKeyHash(item.item.path))),
    ...(target.standsAt
      ? { standsAt: (item: RawFileItem) => target.standsAt!(item.item.path) }
      : {}),
    ...(target.whatStandsAt ? { whatStandsAt: (path: string) => target.whatStandsAt!(path) } : {}),
    listFolders: () => source.listFolders(),
    listSince: (folder, cursor, options) =>
      source.listSince(folder, cursor, {
        ...options,
        notOurs: async (path) =>
          (await ledger.find(tenantId, mappingId, 'file', fileNaturalKeyHash(path)))?.status === 'adopted',
      }),
    ...(deps.window
      ? { window: { ...deps.window, holds: (raw: RawFileItem) => fileInWindow(raw.item, deps.window!.since) } }
      : {}),
    // The download happens HERE, inside the loop's bounded concurrency —
    // not during listing.
    //
    // This used to read `item.content ?? new Uint8Array(0)`, which is two
    // defects in one expression. The listing's inline download made every
    // fetch serial and buffered a whole folder in memory. And the `??` meant
    // any source that did NOT inline content — the Graph drive source, whose
    // listSince explicitly sets `content: undefined` and says "use fetch()" —
    // had EVERY file written as ZERO BYTES, recorded in the ledger with the
    // hash of the empty string and reported as created. A silent empty copy of
    // someone's files is the worst failure this code can produce, and both
    // halves of verification would have agreed it was fine.
    fetchRaw: async (item) => {
      /**
       * BYTES OR A BODY, and a source produces one of the two (workplan 0120).
       *
       * The listing carries neither — it is metadata — so the fetch happens
       * here, inside the loop's bounded concurrency. What changed is that a
       * large file now arrives as a `FileBody`: a size and a way to read,
       * which nothing between here and the target ever holds in full. Below
       * the source's own threshold it is still a buffer, because most files
       * are small and a buffer is simpler.
       */
      // A FILE NO PASS CAN CARRY is refused here, before `source.fetch`, so no
      // download starts and no daily byte meter is spent on it (0143 T4). The
      // listing's size is the one there is before a byte has moved; a file
      // whose listing has none is copied as before.
      const listed = item.item.size;
      if (deps.largestFileBytes !== undefined && typeof listed === 'number' && listed > deps.largestFileBytes) {
        throw fileTooLarge(item.item.path, listed, deps.largestFileBytes);
      }
      // And a file the DESTINATION will refuse, said by the writer from the
      // listing, before the source is asked for a byte (workplan 0160 T5):
      // Cirrux Drive's 2 GiB a file is the destination's limit, not this
      // deployment's, and fetching the file first would spend a download on a
      // refusal already known.
      const refusedThere = target.refuseBeforeRead?.(item.item);
      if (refusedThere) throw refusedThere;
      const key = fileNaturalKeyHash(item.item.path);
      await slow.refuseIfTooSlow(key, item.item);
      const fetched = item.content
        ? { content: item.content }
        : await slow.copying('read', key, () => source.fetch(item.item));
      const content = fetched.content;
      const body = 'body' in fetched ? fetched.body : undefined;
      if (!content && !body) {
        // A source that lists a file and then cannot produce its bytes is
        // broken; writing an empty file in its place is not a recovery.
        throw new Error(`File source returned no content for ${item.item.path}`);
      }
      return {
        raw: {
          item: item.item,
          ...(content ? { content } : {}),
          ...(body ? { body } : {}),
          ...('rendering' in fetched && fetched.rendering === true ? { madeForUs: true as const } : {}),
        } as RawFileItem,
        // Prefer what we actually hold over the listing's advertised size —
        // same reasoning as mail, where a missing `size` silently zeroed the
        // whole domain's byte total. A body's size is the source's own figure
        // for the file it is about to stream, which is the best number
        // available before a byte has moved.
        sizeBytes: content?.length || body?.sizeBytes || (item.item?.size ?? 0),
      };
    },
    // A large file's bytes move here, out of the source and into the target.
    upsert: async (parentId, raw, item, options) =>
      slow.copying('write', fileNaturalKeyHash(item.item.path), () =>
        target.upsertFile(parentId, raw as RawFileItem, options),
      ),
    naturalKey: (item) => fileNaturalKeyHash(item.item.path),
    // The same function over the names the document would have under another
    // export policy, so the loop compares like with like (0042 T8 (b)).
    formerNaturalKeys: (item) => (item.item.formerPaths ?? []).map(fileNaturalKeyHash),
    // The path, which is what a person searches their old account for.
    naturalKeyText: (item) => item.item.path,
    // NO `displayName`, deliberately: the key above IS the name. A second copy
    // of the path on the same row would be noise, and the screen already falls
    // back to the identifier when there is no name. The owner's queues serve
    // no key, so they read the file's name from it (`nameOnRow`, shared).

    // Only when the source can answer it cheaply. Without it the loop can spot
    // a moved file only on a cursor-less pass, which in production is the first
    // one and none after — a detector that cannot fire when it matters. Hashed
    // here so the loop compares like with like: `naturalKey` above hashes the
    // same `path` through the same function.
    ...(source.listKeys
      ? {
          listCollectionKeys: async (folder: FileFolder) =>
            (await source.listKeys!(folder)).map(fileNaturalKeyHash),
        }
      : {}),
    // What the owner threw away, when the source can tell us. Hashed here for the
    // same reason as `listCollectionKeys` above: the loop compares natural keys, so
    // both sides of every comparison go through this one function rather than two
    // that have to agree by coincidence.
    ...(source.listTrashedPaths
      ? {
          listDiscardedKeys: async () => {
            const listing = await source.listTrashedPaths!();
            return {
              keys: listing.paths.map(fileNaturalKeyHash),
              // Carried, not swallowed: entries the source could not NAME are
              // deletions whose evidence silently drops to `inferred`, which
              // costs the owner the apply action (`TrashListing`).
              unnameable: listing.unnameable,
              ...(listing.reason ? { reason: listing.reason } : {}),
              ...(listing.ofNames ? { ofNames: true as const } : {}),
            };
          },
        }
      : {}),
    sourceVersion: (item) => item.item.etag,
    // The SOURCE'S OWN handle for the file, which is not the same thing in every
    // file source — and that is the point.
    //
    // For WebDAV it is the server's href from the PROPFIND; for OneDrive it is the
    // Graph item id. The second is what makes Graph's delta deletions usable: a
    // deleted delta entry carries the id and no reliable path, so `sourceRef` is
    // the only way back from "item X is gone" to the row we wrote for it.
    //
    // This used to record `item.path`, which was the natural key over again —
    // true, but redundant, and useless as a removal anchor for the one source that
    // has removals. Falls back to the path for any source with no handle of its
    // own, so a blank is never recorded as if it meant something.
    sourceRef: (item) => item.item.sourceRef || item.item.path,
    ...(source.refStaysWithFile ? { refStaysWithItem: true } : {}),
    // ANOTHER FILE UNDER THE NAME OF ONE THAT WAS REMOVED HERE (0058 T26). A provider that numbers its files says so by the number. A row of
    // an early release can have the path in its place, and that says nothing. Elsewhere the path is all there is, and it is another file
    // where it is not as large: one that came back from the bin is what it was.
    isAnotherThanRemoved: (row, { item }) =>
      source.refStaysWithFile
        ? row.sourceRef !== undefined && row.sourceRef !== item.path && item.sourceRef !== undefined && item.sourceRef !== row.sourceRef
        : row.sizeBytes !== undefined && item.size !== undefined && item.size !== row.sizeBytes,
    ...(source.saysOnceWhatLeft ? { saysOnceWhatLeft: true } : {}),
    ...(source.rendersDocuments ? { rendersSome: true } : {}),
    // WHAT PAIRS A RENAMED GOOGLE DOCUMENT (0042 T10): the id the source says
    // survives a rename, for the items whose bytes may not pair them. The Drive
    // source sets it to the same id it records as `sourceRef`, which is what a
    // disappeared row is compared by. Absent for every other file.
    identity: (item) => item.item.sourceIdentity,
    // HOW A FILE'S BYTES BECOME A STORED HASH, and the one branch in it.
    //
    // Whole-file sha256 for everything the customer stored. For a RENDERING —
    // bytes that exist only because this product asked a provider to produce
    // them, which today means Google's `files.export` — the hash is taken over
    // the container's PARTS instead (ADR-0046, 0042 T7). Member names and the
    // sha256 of each member's uncompressed bytes; the zip's own stamps, member
    // order and compression settings left out, because those describe the zip
    // and not the document.
    //
    // That is the whole reason the flag exists: an exported `.docx` comes back
    // in a freshly built container every single time, so a whole-file hash sees
    // a change on every pass and the migration rewrites every document nightly,
    // with every write succeeding and nothing looking wrong.
    //
    // `null` FALLS BACK, and the fallback is the conservative direction. Not a
    // zip, a compression method we do not implement, zip64, a malformed index,
    // an inflate that throws: `containerContentHash` answers null and the whole
    // file is hashed instead. That can cause a rewrite; it can never miss a
    // change, which is the only asymmetry worth having here.
    contentHash: (raw) => {
      const bytes = (raw as RawFileItem).content ?? new Uint8Array(0);
      if (!(raw as RawFileItem).rendering) return fileContentHash(bytes);
      return containerContentHash(bytes) ?? fileContentHash(bytes);
    },
    // WHOSE PREFIX IT IS.
    //
    // A writer that sets `ownsTargetFolderPrefix` applies it to every path it
    // puts on the wire — the directory AND the file — so prefixing here as
    // well would produce `Google/Google/…`.
    //
    // A writer that does not gets the old behaviour, which is prefixed
    // directories and unprefixed files. That is the bug this branch exists to
    // stop pretending is fine: it is what left the operator an empty tree
    // under `Google/` and every file at the account root, 2026-09-22. It is
    // kept only because removing it would take the prefix away from a writer
    // that has no replacement for it yet, and a named gap beats a silent
    // regression.
    ensureCollection: (folder) =>
      target.ensureDirectory(
        deps.targetFolderPrefix && !ownsPrefix(target)
          ? { ...folder, path: applyTargetFolderPrefix(deps.targetFolderPrefix, folder.path) }
          : folder,
      ),
    ...(deps.onCollision ? { onCollision: deps.onCollision } : {}),
    // The pass's phase: its data type's own (`readPathPhases`; 0117 D4),
    // carried down verbatim. `runDomainSync` reads it to decide whether the
    // deletion detectors exist at all.
    sourceIsAuthorityOnExistence: deps.sourceIsAuthorityOnExistence,
    // And how to ask it again before the pass concludes anything (2026-10-05).
    stillTheAuthority: deps.stillTheAuthority,
    ...passClock(deps),
    // A snapshot's absences are evidence of nothing (0116 §5) — the source
    // says so about itself, and the loop turns its absence-counting off.
    ...(source.snapshot ? { snapshot: true } : {}),
    // So are a test migration's unexplained ones (workplan 0162, §2 (f)), and
    // its collections are made at their first marked file. A move between two
    // marked names is still reported, which a snapshot's is not.
    ...(source.markedOnly ? { markedOnly: true } : {}),
  }).finally(() => slow.stop());
}
