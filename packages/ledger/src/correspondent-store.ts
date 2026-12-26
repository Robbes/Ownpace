// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LIST OF WHO WRITES TO A MAILBOX, READ AND WRITTEN (ADR-0056; workplan
 * 0188 T3; migration 0078).
 *
 * The one writer of `correspondent_list`, `correspondent` and
 * `correspondent_action`, for both editions: the doors (`apps/api`,
 * `apps/selfhost`) and the scan (`@openmig/orchestration`). Each function
 * takes a handle inside `withTenant` and filters by the tenant itself as
 * well, beside row security, because the appliance's ledger can run outside
 * `withTenant` (`namesOfKeys` in `ledger.ts` gives the reasoning).
 *
 * ## The yes comes first, and going is one statement
 *
 * `giveConsent` writes the list's row, which IS the yes; nothing else here
 * writes a sender while there is no row, because every sender references it.
 * `deleteCorrespondentList` deletes that row, and the database deletes the
 * senders and what was marked for them with it (ON DELETE CASCADE).
 *
 * ## A part's counts and its cursor are one transaction
 *
 * `writeScanPart` adds a part's tallies to the rows and moves the folder's
 * cursor, and the caller runs it in one transaction (`withTenant`). So a
 * message is counted once however often a scan is started or dies (hard
 * rule 1): either both are written, or neither. The adding up is
 * `mergeTallies` (`@openmig/shared`), the same function the rules' own tests
 * hold, on the rows read FOR UPDATE.
 *
 * ## Counted again from zero
 *
 * Where a source refuses a folder's cursor (a new numbering), nothing says
 * which messages were counted. `recountFromZero` then empties every cursor
 * and every count in one transaction: a sender nobody marked is deleted, and
 * one the person marked is kept with zero messages until the count finds it
 * again. `endScan` deletes what a finished count did not find and nobody
 * marked.
 *
 * NO NAME IN THE AUDIT LOG. `recordCorrespondentEvent` names a sender by its
 * row's id and a mailbox by its migration's or its account's id. The audit
 * log outlives the list, and a sender's name must go with the list.
 *
 * ## What a list hangs on (migration 0079; workplan 0188 §12)
 *
 * Every function here names a list by its ANCHOR: the id of the migration it
 * is of, or, for a list made from an account that is in no migration of mail,
 * the id of that account (`connection`). The row says which (`mapping_id` or
 * `connection_id`, exactly one), and each keeps its own ON DELETE CASCADE.
 * Only three functions know the difference: `giveConsent`, which writes the
 * row; `moveAccountListIntoMigration`, which turns an account's list into its
 * migration's; and `pruneCorrespondentLists`, whose 90 days are counted from
 * a mail migration's end for the one and from the yes for the other. The
 * appliance has no account apart from its migrations, and only ever passes a
 * migration's id.
 */

import { sql } from 'drizzle-orm';
import {
  CORRESPONDENT_LIST_KEPT_DAYS,
  addStamps,
  mergeTallies,
  scanUnderWay,
  type CorrespondentAction,
  type CorrespondentKind,
  type CorrespondentListOf,
  type CorrespondentMark,
  type ScanState,
  type ScanStoppedBecause,
  type SenderTally,
  type StoredCorrespondent,
  type StoredCorrespondentList,
  type TenantId,
} from '@openmig/shared';
import type { PgDatabase } from './db.ts';
import { PgLedger } from './ledger.ts';

type Row = Record<string, unknown>;
const rowsOf = (result: unknown): Row[] => ((result as { rows?: Row[] }).rows ?? []) as Row[];

const dateOf = (value: unknown): Date | null => {
  if (value === null || value === undefined) return null;
  const at = value instanceof Date ? value : new Date(String(value));
  return isNaN(at.getTime()) ? null : at;
};

function cursorsOf(value: unknown): Record<string, string> {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
  const out: Record<string, string> = {};
  for (const [folder, cursor] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof cursor === 'string') out[folder] = cursor;
  }
  return out;
}

function countsOf(value: unknown): Record<string, number> {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
  const out: Record<string, number> = {};
  for (const [name, count] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof count === 'number' && Number.isFinite(count)) out[name] = count;
  }
  return out;
}

function storedList(row: Row): StoredCorrespondentList {
  return {
    anchorId: String(row.anchor_id),
    of: row.connection_id === null || row.connection_id === undefined ? 'migration' : 'account',
    consentedBy: String(row.consented_by),
    consentedAt: dateOf(row.consented_at) ?? new Date(0),
    notice: String(row.notice),
    periodFrom: dateOf(row.period_from),
    scanState: String(row.scan_state) as ScanState,
    scanStartedAt: dateOf(row.scan_started_at),
    scanTouchedAt: dateOf(row.scan_touched_at),
    scanEndedAt: dateOf(row.scan_ended_at),
    foldersTotal: row.folders_total === null || row.folders_total === undefined ? null : Number(row.folders_total),
    foldersRead: Number(row.folders_read),
    messagesRead: Number(row.messages_read),
    stoppedBecause: row.stopped_because === null || row.stopped_because === undefined ? null : String(row.stopped_because),
    folderCursors: cursorsOf(row.folder_cursors),
    stampCounts: countsOf(row.stamp_counts),
  };
}

function storedCorrespondent(row: Row): StoredCorrespondent {
  const mark = row.mark === null || row.mark === undefined || row.mark === 'cleared' ? null : (String(row.mark) as CorrespondentMark);
  return {
    id: String(row.id),
    senderKey: String(row.sender_key),
    kind: String(row.kind) as CorrespondentKind,
    displayName: row.display_name === null || row.display_name === undefined ? null : String(row.display_name),
    nameAt: dateOf(row.name_at),
    domain: String(row.domain),
    listId: row.list_id === null || row.list_id === undefined ? null : String(row.list_id),
    messages: Number(row.messages),
    confirmedMessages: Number(row.confirmed_messages),
    firstSeenAt: dateOf(row.first_seen_at),
    lastSeenAt: dateOf(row.last_seen_at),
    lastRef: row.last_ref === null || row.last_ref === undefined ? null : String(row.last_ref),
    offers: {
      link: row.offers_link === true,
      mail: row.offers_mail === true,
      oneClick: row.offers_one_click === true,
    },
    lastConfirmed: row.last_confirmed === true,
    mark,
    markedAt: mark === null ? null : dateOf(row.marked_at),
  };
}

const LIST_COLUMNS = sql`anchor_id, mapping_id, connection_id, consented_by, consented_at, notice, period_from, scan_state, scan_started_at,
  scan_touched_at, scan_ended_at, folders_total, folders_read, messages_read, stopped_because, folder_cursors,
  stamp_counts`;

// ---------------------------------------------------------------------------
// The list and its yes
// ---------------------------------------------------------------------------

/** One mailbox's list, or null while no yes was given for it. */
export async function readCorrespondentList(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
): Promise<StoredCorrespondentList | null> {
  const [row] = rowsOf(
    await db.execute(sql`
      SELECT ${LIST_COLUMNS} FROM correspondent_list
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid`),
  );
  return row === undefined ? null : storedList(row);
}

/**
 * The mailboxes of an organisation that a yes was given for, by their lists'
 * anchors (a migration's id, or an account's): every one, or with `by` only
 * those whose yes that one person gave. A list is its yes's person's (0188
 * §4): a door that names a list to somebody asks with `by`.
 */
export async function readConsentedAnchors(db: PgDatabase, tenantId: string, by?: string): Promise<string[]> {
  return rowsOf(
    await db.execute(sql`
      SELECT anchor_id FROM correspondent_list
       WHERE tenant_id = ${tenantId}::uuid AND (${by ?? null}::text IS NULL OR consented_by = ${by ?? null}::text)
       ORDER BY consented_at`),
  ).map((row) => String(row.anchor_id));
}

/**
 * THE YES A SCAN READS UNDER. A scan is started for one yes, and a yes can be
 * taken back and given again while a part of it is being read. The row is
 * then another list: what the old scan read belongs to nobody, and its cursor
 * would make the new list skip mail it never counted. So every write of a
 * scan names the yes it began under, by the moment it was given, and writes
 * nothing to a row of another moment. To the millisecond, which is what a
 * `Date` carries of the database's own clock.
 */
function underTheSameYes(yes: Date | undefined) {
  return yes === undefined
    ? sql`true`
    : sql`date_trunc('milliseconds', consented_at) = date_trunc('milliseconds', ${yes.toISOString()}::timestamptz)`;
}

/** The newest thing a person said of a sender is a mark: not nothing, and not a mark taken off. */
const MARKED = sql`COALESCE((
  SELECT a.action FROM correspondent_action a
   WHERE a.correspondent_id = c.id
   ORDER BY a.acted_at DESC, a.id DESC
   LIMIT 1), 'cleared') <> 'cleared'`;

/**
 * Record the yes. The same yes again writes nothing and answers the row as it
 * stands (`given: false`): it does not move the day the yes was given, nor
 * the notice it was given to.
 *
 * `of` says what `anchorId` is the id of: a migration, as every list was
 * until migration 0079 and every list of the appliance is, or an account
 * that is in no migration of mail. The row hangs on that one, and goes when
 * it is deleted.
 */
export async function giveConsent(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  yes: { readonly by: string; readonly notice: string },
  of: CorrespondentListOf = 'migration',
): Promise<{ readonly list: StoredCorrespondentList; readonly given: boolean }> {
  const [inserted] = rowsOf(
    await db.execute(sql`
      INSERT INTO correspondent_list (tenant_id, anchor_id, mapping_id, connection_id, consented_by, notice)
      VALUES (${tenantId}::uuid, ${anchorId}::uuid,
              ${of === 'migration' ? anchorId : null}::uuid, ${of === 'account' ? anchorId : null}::uuid,
              ${yes.by}, ${yes.notice})
      ON CONFLICT (tenant_id, anchor_id) DO NOTHING
      RETURNING ${LIST_COLUMNS}`),
  );
  if (inserted !== undefined) return { list: storedList(inserted), given: true };
  const list = await readCorrespondentList(db, tenantId, anchorId);
  if (list === null) throw new Error('correspondent_list: a yes was neither written nor found');
  return { list, given: false };
}

/**
 * Delete the list and take the yes back: one statement, and the senders and
 * what was marked for them go with the row. Answers how many senders went,
 * and false for `deleted` when there was no list.
 */
export async function deleteCorrespondentList(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
): Promise<{ readonly deleted: boolean; readonly senders: number }> {
  const [counted] = rowsOf(
    await db.execute(sql`
      SELECT count(*)::int AS n FROM correspondent
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid`),
  );
  const gone = rowsOf(
    await db.execute(sql`
      DELETE FROM correspondent_list
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid
      RETURNING anchor_id`),
  );
  return { deleted: gone.length > 0, senders: gone.length > 0 ? Number(counted?.n ?? 0) : 0 };
}

/**
 * AN ACCOUNT'S LIST BECOMES ITS MIGRATION'S (workplan 0188 §12). A list made
 * from an account, while it was in no migration of mail, moves into the
 * migration that account is put into: the same row, with its senders and
 * what was marked for them, so that nothing the person did is asked again.
 * From then on it is a migration's list like any other: deleted with the
 * migration, and kept by the migration's 90 days.
 *
 * One statement on the list's row; the senders' key follows by the
 * database's own cascade (migration 0079). It moves only:
 *
 *  - a list whose yes `by` gave. Somebody else's stays where it is, and is
 *    never this person's to read;
 *  - where the migration has no list of its own yet;
 *  - while no reading of it is under way: a part that is being read writes
 *    by the account's key, and would find no row.
 *
 * Answers whether a list moved.
 */
export async function moveAccountListIntoMigration(
  db: PgDatabase,
  tenantId: string,
  move: { readonly connectionId: string; readonly mappingId: string; readonly by: string },
): Promise<boolean> {
  const moved = rowsOf(
    await db.execute(sql`
      UPDATE correspondent_list l
         SET anchor_id = ${move.mappingId}::uuid, mapping_id = ${move.mappingId}::uuid, connection_id = NULL
       WHERE l.tenant_id = ${tenantId}::uuid AND l.anchor_id = ${move.connectionId}::uuid
         AND l.connection_id = ${move.connectionId}::uuid
         AND l.consented_by = ${move.by}
         AND l.scan_state NOT IN ('queued', 'reading')
         AND NOT EXISTS (
           SELECT 1 FROM correspondent_list m
            WHERE m.tenant_id = l.tenant_id AND m.anchor_id = ${move.mappingId}::uuid)
      RETURNING l.anchor_id`),
  );
  return moved.length > 0;
}

// ---------------------------------------------------------------------------
// The scan
// ---------------------------------------------------------------------------

/**
 * Mark a scan as asked for, unless one is under way (`scanUnderWay`). The
 * row is read FOR UPDATE, so two presses at once cannot both start one.
 * `no_list` when there is no yes.
 */
export async function markScanQueued(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  now: Date,
): Promise<'queued' | 'under_way' | 'no_list'> {
  const [row] = rowsOf(
    await db.execute(sql`
      SELECT scan_state, scan_touched_at FROM correspondent_list
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid
         FOR UPDATE`),
  );
  if (row === undefined) return 'no_list';
  if (scanUnderWay(String(row.scan_state) as ScanState, dateOf(row.scan_touched_at), now)) return 'under_way';
  await db.execute(sql`
    UPDATE correspondent_list
       SET scan_state = 'queued', scan_started_at = ${now.toISOString()}::timestamptz,
           scan_touched_at = ${now.toISOString()}::timestamptz, scan_ended_at = NULL,
           stopped_because = NULL, folders_total = NULL, folders_read = 0
     WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid`);
  return 'queued';
}

/**
 * The scan begins reading: its state, how many folders it found, and the
 * period's start, which only the first scan sets. Answers the list as it now
 * stands, or null when there is nothing to read for: the yes was taken back
 * meanwhile, or NO SCAN WAS ASKED FOR. A reading begins only on a row a press
 * marked (`queued`), or one a run was reading when it was cut short and tried
 * again (`reading`). So a job left on the queue from before a list was deleted
 * reads nothing under the next yes, which nobody pressed a scan for.
 */
export async function beginScan(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  scan: { readonly now: Date; readonly periodFrom: Date; readonly foldersTotal: number },
): Promise<StoredCorrespondentList | null> {
  const [row] = rowsOf(
    await db.execute(sql`
      UPDATE correspondent_list
         SET scan_state = 'reading', scan_touched_at = ${scan.now.toISOString()}::timestamptz,
             scan_started_at = COALESCE(scan_started_at, ${scan.now.toISOString()}::timestamptz),
             scan_ended_at = NULL, stopped_because = NULL,
             period_from = COALESCE(period_from, ${scan.periodFrom.toISOString()}::timestamptz),
             folders_total = ${scan.foldersTotal}, folders_read = 0
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid
         AND scan_state IN ('queued', 'reading')
      RETURNING ${LIST_COLUMNS}`),
  );
  return row === undefined ? null : storedList(row);
}

/**
 * A scan found an operator's hold open before it read anything: its row says
 * it waits, and is touched, so that a wait asked again every few minutes is
 * not taken for a run that died (`SCAN_QUEUED_STALE_AFTER_MINUTES`). Only a
 * row a scan was asked for (`queued`), or one a cut-short run was reading.
 * False when there is no such row: then nothing waits, and nothing is put
 * back on a queue for it.
 */
export async function waitUnderAHold(db: PgDatabase, tenantId: string, anchorId: string, now: Date): Promise<boolean> {
  const waiting = rowsOf(
    await db.execute(sql`
      UPDATE correspondent_list
         SET scan_state = 'queued', scan_touched_at = ${now.toISOString()}::timestamptz
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid
         AND scan_state IN ('queued', 'reading')
      RETURNING anchor_id`),
  );
  return waiting.length > 0;
}

/**
 * A scan goes on by itself: stopped for one of the reasons in `from`, it is
 * marked as waiting again for the next part of the same reading, which nobody
 * needs to press for. Its time was up or an operator's hold was open (the
 * next part); a refusal or a fault that the same job's next attempt tries
 * again. Only from exactly such a stop, so a scan that ended any other way is
 * not started behind anybody's back, and `scan_started_at` stays the press's:
 * the door's pace counts readings, not parts. False when the row is not such
 * a stop (any more).
 */
export async function requeueStoppedScan(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  now: Date,
  from: ReadonlyArray<ScanStoppedBecause>,
): Promise<boolean> {
  if (from.length === 0) return false;
  const waiting = rowsOf(
    await db.execute(sql`
      UPDATE correspondent_list
         SET scan_state = 'queued', scan_touched_at = ${now.toISOString()}::timestamptz,
             scan_ended_at = NULL, stopped_because = NULL
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid
         AND scan_state = 'stopped'
         AND stopped_because IN (${sql.join(from.map((because) => sql`${because}`), sql`, `)})
      RETURNING anchor_id`),
  );
  return waiting.length > 0;
}

/**
 * End a scan that is OPEN, and no other: one that waits or that a run was
 * reading. For whoever ends a scan from outside the engine, which knows
 * nothing of the row's state: a list that finished, or that a person never
 * pressed a scan for, is left exactly as it is.
 *
 * - An appliance at its start says `interrupted`: the scheduler that held the
 *   scan is gone with the process, and nothing else will end it. In the
 *   organisation's own context, as the run rows an earlier start left open
 *   are closed.
 * - The managed job says why it reads nothing: the list is switched off
 *   there, the mailbox is no longer its yes's person's, its source could not
 *   be built, or a fault before it began.
 *
 * Cursors stay, so *Go on* reads from where it stopped. False when no scan
 * was open.
 */
export async function endScanLeftOpen(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  now: Date,
  because: ScanStoppedBecause = 'interrupted',
): Promise<boolean> {
  const ended = rowsOf(
    await db.execute(sql`
      UPDATE correspondent_list
         SET scan_state = 'stopped', stopped_because = ${because},
             scan_ended_at = ${now.toISOString()}::timestamptz,
             scan_touched_at = ${now.toISOString()}::timestamptz
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid
         AND scan_state IN ('queued', 'reading')
      RETURNING anchor_id`),
  );
  return ended.length > 0;
}

/**
 * Count the whole list again from zero: every cursor and every count
 * emptied, in the caller's transaction. A sender nobody marked is deleted;
 * one the person marked is kept, with zero messages, until the count finds
 * it again.
 */
export async function recountFromZero(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  now: Date,
  yes?: Date,
): Promise<boolean> {
  const [list] = rowsOf(
    await db.execute(sql`
      SELECT anchor_id FROM correspondent_list
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid AND ${underTheSameYes(yes)}
         FOR UPDATE`),
  );
  if (list === undefined) return false;
  await db.execute(sql`
    DELETE FROM correspondent c
     WHERE c.tenant_id = ${tenantId}::uuid AND c.anchor_id = ${anchorId}::uuid
       AND NOT ${MARKED}`);
  await db.execute(sql`
    UPDATE correspondent
       SET messages = 0, confirmed_messages = 0, first_seen_at = NULL, last_seen_at = NULL, last_ref = NULL,
           offers_link = false, offers_mail = false, offers_one_click = false, last_confirmed = false
     WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid`);
  await db.execute(sql`
    UPDATE correspondent_list
       SET folder_cursors = '{}'::jsonb, stamp_counts = '{}'::jsonb, messages_read = 0, folders_read = 0,
           scan_touched_at = ${now.toISOString()}::timestamptz
     WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid`);
  return true;
}

/** A stored sender as the tally it holds, or null when it holds none (not found again yet). */
function tallyOfRow(row: StoredCorrespondent): SenderTally | null {
  if (row.messages === 0 || row.firstSeenAt === null || row.lastSeenAt === null || row.lastRef === null) return null;
  return {
    key: row.senderKey,
    kind: row.kind,
    domain: row.domain,
    ...(row.displayName !== null
      ? { name: row.displayName, nameAt: (row.nameAt ?? row.lastSeenAt).getTime() }
      : {}),
    ...(row.listId !== null ? { listId: row.listId } : {}),
    messages: row.messages,
    confirmedMessages: row.confirmedMessages,
    firstAt: row.firstSeenAt.getTime(),
    lastAt: row.lastSeenAt.getTime(),
    lastRef: row.lastRef,
    lastOffers: row.offers,
    lastConfirmed: row.lastConfirmed,
  };
}

/** One part of a scan: what it counted, and where the folder's reading now ends. */
export interface ScanPart {
  readonly folder: string;
  /** The folder's next cursor. */
  readonly cursor: string;
  readonly tallies: ReadonlyArray<SenderTally>;
  /** How many messages the part read, counted or not. */
  readonly messagesRead: number;
  /** Which mail server stamped how many of them (`stampsOf`). */
  readonly stamps?: Readonly<Record<string, number>>;
  /** The folder has no more behind this cursor. */
  readonly folderDone: boolean;
  readonly now: Date;
}

/**
 * Write one part: its tallies added to the rows, the folder's cursor moved,
 * and the scan touched, all in the caller's transaction (see the header).
 * False when the yes was taken back meanwhile: then nothing is written, and
 * the scan must stop.
 */
export async function writeScanPart(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  part: ScanPart,
  yes?: Date,
): Promise<boolean> {
  const [list] = rowsOf(
    await db.execute(sql`
      SELECT anchor_id, stamp_counts FROM correspondent_list
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid AND ${underTheSameYes(yes)}
         FOR UPDATE`),
  );
  if (list === undefined) return false;
  const stamps = addStamps(countsOf(list.stamp_counts), part.stamps ?? {});

  for (const tally of part.tallies) {
    const [existing] = rowsOf(
      await db.execute(sql`
        SELECT c.*, NULL::text AS mark, NULL::timestamptz AS marked_at FROM correspondent c
         WHERE c.tenant_id = ${tenantId}::uuid AND c.anchor_id = ${anchorId}::uuid AND c.sender_key = ${tally.key}
           FOR UPDATE`),
    );
    const so = existing === undefined ? null : tallyOfRow(storedCorrespondent(existing));
    const sum = so === null ? tally : mergeTallies(so, tally);
    const at = (ms: number): string => new Date(ms).toISOString();
    await db.execute(sql`
      INSERT INTO correspondent (
        tenant_id, anchor_id, sender_key, kind, display_name, name_at, domain, list_id, messages,
        confirmed_messages, first_seen_at, last_seen_at, last_ref, offers_link, offers_mail,
        offers_one_click, last_confirmed)
      VALUES (
        ${tenantId}::uuid, ${anchorId}::uuid, ${sum.key}, ${sum.kind}, ${sum.name ?? null},
        ${sum.nameAt === undefined ? null : at(sum.nameAt)}::timestamptz, ${sum.domain}, ${sum.listId ?? null},
        ${sum.messages}, ${sum.confirmedMessages}, ${at(sum.firstAt)}::timestamptz, ${at(sum.lastAt)}::timestamptz,
        ${sum.lastRef}, ${sum.lastOffers.link}, ${sum.lastOffers.mail}, ${sum.lastOffers.oneClick}, ${sum.lastConfirmed})
      ON CONFLICT (tenant_id, anchor_id, sender_key) DO UPDATE
         SET kind = EXCLUDED.kind, display_name = EXCLUDED.display_name, name_at = EXCLUDED.name_at,
             domain = EXCLUDED.domain, list_id = EXCLUDED.list_id, messages = EXCLUDED.messages,
             confirmed_messages = EXCLUDED.confirmed_messages, first_seen_at = EXCLUDED.first_seen_at,
             last_seen_at = EXCLUDED.last_seen_at, last_ref = EXCLUDED.last_ref,
             offers_link = EXCLUDED.offers_link, offers_mail = EXCLUDED.offers_mail,
             offers_one_click = EXCLUDED.offers_one_click, last_confirmed = EXCLUDED.last_confirmed`);
  }

  await db.execute(sql`
    UPDATE correspondent_list
       SET folder_cursors = folder_cursors || jsonb_build_object(${part.folder}::text, ${part.cursor}::text),
           stamp_counts = ${JSON.stringify(stamps)}::jsonb,
           messages_read = messages_read + ${part.messagesRead},
           folders_read = folders_read + ${part.folderDone ? 1 : 0},
           scan_touched_at = ${part.now.toISOString()}::timestamptz
     WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid`);
  return true;
}

/**
 * The scan ends: finished, or stopped with the category why (hard rule 9: a
 * scan that did not finish says so, and how far it came is on the row). A
 * finished count deletes the senders it did not find and nobody marked.
 */
export async function endScan(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  end:
    | { readonly state: 'finished'; readonly now: Date }
    | { readonly state: 'stopped'; readonly because: ScanStoppedBecause; readonly now: Date },
  yes?: Date,
): Promise<boolean> {
  const because = end.state === 'stopped' ? end.because : null;
  const ended = rowsOf(
    await db.execute(sql`
      UPDATE correspondent_list
         SET scan_state = ${end.state}, stopped_because = ${because},
             scan_ended_at = ${end.now.toISOString()}::timestamptz,
             scan_touched_at = ${end.now.toISOString()}::timestamptz
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid AND ${underTheSameYes(yes)}
      RETURNING anchor_id`),
  );
  // The yes was taken back, or is another one now: this scan ends nothing.
  if (ended.length === 0) return false;
  if (end.state !== 'finished') return true;
  await db.execute(sql`
    DELETE FROM correspondent c
     WHERE c.tenant_id = ${tenantId}::uuid AND c.anchor_id = ${anchorId}::uuid AND c.messages = 0
       AND NOT ${MARKED}`);
  return true;
}

// ---------------------------------------------------------------------------
// The senders, and what a person marked
// ---------------------------------------------------------------------------

const WITH_MARK = sql`
  SELECT c.*, newest.action AS mark, newest.acted_at AS marked_at
    FROM correspondent c
    LEFT JOIN LATERAL (
      SELECT a.action, a.acted_at FROM correspondent_action a
       WHERE a.correspondent_id = c.id
       ORDER BY a.acted_at DESC, a.id DESC
       LIMIT 1) AS newest ON true`;

/** A mailbox's senders, the one that wrote last first. */
export async function readCorrespondents(db: PgDatabase, tenantId: string, anchorId: string): Promise<StoredCorrespondent[]> {
  return rowsOf(
    await db.execute(sql`
      ${WITH_MARK}
       WHERE c.tenant_id = ${tenantId}::uuid AND c.anchor_id = ${anchorId}::uuid
       ORDER BY c.last_seen_at DESC NULLS LAST, c.sender_key`),
  ).map(storedCorrespondent);
}

/** One sender of a mailbox, or null. */
export async function readCorrespondent(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  correspondentId: string,
): Promise<StoredCorrespondent | null> {
  const [row] = rowsOf(
    await db.execute(sql`
      ${WITH_MARK}
       WHERE c.tenant_id = ${tenantId}::uuid AND c.anchor_id = ${anchorId}::uuid AND c.id = ${correspondentId}::uuid`),
  );
  return row === undefined ? null : storedCorrespondent(row);
}

/**
 * Record what a person did about a sender. The same mark again writes
 * nothing (`changed: false`), and so does `cleared` where nothing is marked.
 * Null when the sender is not on this mailbox's list.
 */
export async function recordCorrespondentAction(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  correspondentId: string,
  did: { readonly action: CorrespondentAction; readonly by: string },
): Promise<{ readonly sender: StoredCorrespondent; readonly changed: boolean } | null> {
  const [locked] = rowsOf(
    await db.execute(sql`
      SELECT id FROM correspondent
       WHERE tenant_id = ${tenantId}::uuid AND anchor_id = ${anchorId}::uuid AND id = ${correspondentId}::uuid
         FOR UPDATE`),
  );
  if (locked === undefined) return null;
  const before = await readCorrespondent(db, tenantId, anchorId, correspondentId);
  if (before === null) return null;
  const same = did.action === 'cleared' ? before.mark === null : before.mark === did.action;
  if (same) return { sender: before, changed: false };
  await db.execute(sql`
    INSERT INTO correspondent_action (tenant_id, correspondent_id, action, acted_by)
    VALUES (${tenantId}::uuid, ${correspondentId}::uuid, ${did.action}, ${did.by})`);
  const after = await readCorrespondent(db, tenantId, anchorId, correspondentId);
  if (after === null) throw new Error('correspondent: a sender went while it was being marked');
  return { sender: after, changed: true };
}

// ---------------------------------------------------------------------------
// The 90 days
// ---------------------------------------------------------------------------

// `CORRESPONDENT_LIST_KEPT_DAYS` is `@openmig/shared`'s, where the doors' own
// rule reads it too (`listTermOver`), and is passed on under this package's
// name for whoever asked here.
export { CORRESPONDENT_LIST_KEPT_DAYS };

/**
 * WHEN A MAILBOX'S MAIL MIGRATION FINISHED, or null while it has not: its
 * mail data type is `done` (`path_lifecycle`) and has its end. The one fact
 * the 90 days are counted from, read here for the doors (`listTermOver`: no
 * list is made once they are over) by the very condition the clean-up below
 * deletes by, so the two cannot come to differ on when the term began.
 */
export async function readMailMigrationEnd(db: PgDatabase, tenantId: string, mappingId: string): Promise<Date | null> {
  const [row] = rowsOf(
    await db.execute(sql`
      SELECT p.ended_at AS ended_at
        FROM path_lifecycle p
       WHERE p.tenant_id = ${tenantId} AND p.mapping_id = ${mappingId}
         AND p.domain = 'email' AND p.state = 'done' AND p.ended_at IS NOT NULL`),
  );
  return dateOf(row?.ended_at);
}

/**
 * Delete every list whose 90 days are over (`CORRESPONDENT_LIST_KEPT_DAYS`):
 *
 *  - a MIGRATION'S list, when its mailbox's mail migration finished before
 *    the cutoff: its mail data type is `done` (`path_lifecycle`) and has its
 *    end. A migration kept copying has not finished, so its list stays
 *    (0188 §11 A13);
 *  - an ACCOUNT'S list, when its yes was given before the cutoff (0188 §12).
 *    An account in no migration has no end to count from, so the day of the
 *    yes is the day its keeping begins.
 *
 * Across organisations, so it runs where the nightly retention runs: as the
 * system role on managed, and on the appliance's own handle. It names no
 * sender: the senders go by the cascade.
 */
export async function pruneCorrespondentLists(
  db: PgDatabase,
  now: Date,
): Promise<{ readonly deleted: number; readonly cutoff: Date }> {
  const cutoff = new Date(now.getTime() - CORRESPONDENT_LIST_KEPT_DAYS * 24 * 60 * 60 * 1000);
  const ofMigrations = rowsOf(
    await db.execute(sql`
      DELETE FROM correspondent_list l
       USING path_lifecycle p
       WHERE p.mapping_id = l.mapping_id AND p.tenant_id = l.tenant_id
         AND p.domain = 'email' AND p.state = 'done'
         AND p.ended_at IS NOT NULL AND p.ended_at < ${cutoff.toISOString()}::timestamptz
      RETURNING l.anchor_id`),
  );
  const ofAccounts = rowsOf(
    await db.execute(sql`
      DELETE FROM correspondent_list l
       WHERE l.connection_id IS NOT NULL
         AND l.consented_at < ${cutoff.toISOString()}::timestamptz
      RETURNING l.anchor_id`),
  );
  return { deleted: ofMigrations.length + ofAccounts.length, cutoff };
}

// ---------------------------------------------------------------------------
// Who did what
// ---------------------------------------------------------------------------

/** What is recorded of a write to a list: never a sender's name, only ids. */
export type CorrespondentEvent =
  | { readonly what: 'consent'; readonly notice: string }
  | { readonly what: 'deleted'; readonly senders: number }
  | { readonly what: 'scan' }
  | { readonly what: 'marked'; readonly correspondentId: string; readonly action: CorrespondentAction };

/** The audit action of an event, as the audit log names it. */
export function correspondentAuditAction(event: CorrespondentEvent): string {
  switch (event.what) {
    case 'consent':
      return 'correspondent_list.consented';
    case 'deleted':
      return 'correspondent_list.deleted';
    case 'scan':
      return 'correspondent_list.scan_started';
    case 'marked':
      return 'correspondent.marked';
  }
}

/**
 * Record who did what to a list, in the write's own transaction. A mailbox
 * is named by its migration's id, or by its account's where the list was made
 * from an account, and a sender by its row's id: `audit_log` is never pruned,
 * and a sender's name must go when the list goes.
 */
export async function recordCorrespondentEvent(
  db: PgDatabase,
  tenantId: string,
  anchorId: string,
  actor: string,
  event: CorrespondentEvent,
  of: CorrespondentListOf = 'migration',
): Promise<void> {
  await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
    actor,
    action: correspondentAuditAction(event),
    entity: 'correspondent_list',
    detail: {
      ...(of === 'migration' ? { mappingId: anchorId } : { connectionId: anchorId }),
      ...(event.what === 'consent' ? { notice: event.notice } : {}),
      ...(event.what === 'deleted' ? { senders: event.senders } : {}),
      ...(event.what === 'marked' ? { correspondentId: event.correspondentId, mark: event.action } : {}),
    },
  });
}
