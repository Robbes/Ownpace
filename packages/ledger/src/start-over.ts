// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * STARTING OVER, AS THE BOOKS KEEP IT (workplan 0190 T2; ADR-0024, amended 2027-01-02). What `PgLedger` is asked of it: what is taken back
 * before the first copy goes, what is forgotten with each one that went, and what makes the migration a draft again.
 *
 * EACH OF THE THREE IS ONE STATEMENT, and that is what makes it all or nothing. A pass of the hosted edition has a handle that runs every
 * statement in a transaction of its own (`tenantScopedDb`), and refuses one that it would have to span. So the work of each is written as
 * parts of one statement. They all read what was there when it began, and the last of them to fail undoes the rest.
 *
 * Every part names the organisation and the migration, as row security does too.
 */

import { sql, type SQL } from 'drizzle-orm';
import {
  beforeItStartedOverKey,
  CHECKS_TAKEN_BACK_KEY,
  dataTypeOfShare,
  isACollectionsCursor,
  isKeptForOneOf,
  OLD_COPIES_LISTED_KEY,
  OLD_COPIES_ORDERED_KEY,
  OLD_COPIES_REMOVED_KEY,
  STAYS_WHEN_ALL_STARTS_OVER,
  type DiscoveryDomain,
  type LedgerRecord,
  type MappingId,
  type PermissionSubject,
  type TenantId,
} from '@openmig/shared';
import type { PgDatabase } from './db-types.ts';
import { item } from './schema-pg.ts';

/** `(a, b)` of a list of values, for `IN`. Never called with none. */
const oneOf = (values: readonly string[]): SQL => sql`(${sql.join(values.map((value) => sql`${value}`), sql`, `)})`;
const list = (values: readonly string[]): SQL => sql`${sql.param([...values])}::text[]`;

function rowsOf<T>(result: unknown): T[] {
  const rows = Array.isArray(result) ? result : (result as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? (rows as T[]) : [];
}

/** Each that there is: the table takes no other. So `IN` these is no condition at all. */
export const ITEM_TYPES = ['mail', 'calendar', 'contact', 'file', 'task'] as const;
/** The index on keys has this column before the key, and without it a row is looked for among all. */
const EVERY_ITEM_TYPE = oneOf(ITEM_TYPES);

/** By *Remove the old copy*, which answers the move in the same statement (`listDeletions`, `removedByRelocation`). */
const BY_THE_PRESS_FOR_ITS_OLD_COPY = sql`(${item.movedToNaturalKeyHash} IS NOT NULL AND ${item.deletionAppliedAt} IS NOT NULL AND ${item.moveAcknowledgedAt} IS NOT DISTINCT FROM ${item.deletionAppliedAt})`;

/**
 * Whether a row, which is `tombstoned`, is of what was removed on its owner's word (`Ledger.removedKeys`): by *Delete it here too*, or by
 * their own hand in the new account. Not one that *Remove the old copy* removed, nor one of a file that only moved and has its copy where it
 * went. One rule for a pass, which makes such a file no second time, and for starting over, which keeps it that way.
 */
export const removedOnItsOwnersWord = (tenantId: TenantId, mappingId: MappingId): SQL => sql`(
  -- By its owner's own hand (renameItem, removed), and the file has a copy of its own under another name: that one only moved.
  (${item.deletionAppliedAt} IS NOT NULL OR ${item.supersededByNaturalKeyHash} IS NULL OR NOT EXISTS (
    SELECT 1 FROM ${item} AS own
     WHERE own.tenant_id = ${tenantId} AND own.mapping_id = ${mappingId} AND own.domain = ${item.domain}
       AND own.source_ref_href = ${item.sourceRefHref} AND own.id <> ${item.id}
       AND own.status NOT IN ('tombstoned', 'superseded', 'left_behind') AND coalesce(own.target_ref->>'id', '') <> ''))
  AND (${item.movedToNaturalKeyHash} IS NULL OR (
    -- (By its owner's own hand no press is on the row at all.)
    NOT ${BY_THE_PRESS_FOR_ITS_OLD_COPY}
    -- Nor of a file that only moved, and has its copy where it went: by its number, that one is this very file.
    AND NOT EXISTS (
      SELECT 1 FROM ${item} AS went
       -- (With its kind, or no index finds it, and each of these rows has all the others read.)
       WHERE went.tenant_id = ${tenantId} AND went.mapping_id = ${mappingId} AND went.domain = ${item.domain}
         AND went.natural_key_hash = ${item.movedToNaturalKeyHash}
         AND went.source_ref_href = ${item.sourceRefHref} AND went.status <> 'tombstoned'))))`;

/** Which of these a migration keeps with its cursors, and what becomes of each when these kinds start over. */
async function cursorsOf(db: PgDatabase, tenantId: TenantId, mappingId: MappingId, domains: ReadonlyArray<DiscoveryDomain>) {
  const keys = rowsOf<{ key: string }>(
    await db.execute(sql`SELECT folder_path AS key FROM cursor WHERE tenant_id = ${tenantId} AND mapping_id = ${mappingId}`),
  ).map(({ key }) => key);
  return keys.filter((key) => !STAYS_WHEN_ALL_STARTS_OVER.includes(key) && isKeptForOneOf(domains, key));
}

/**
 * What no longer holds once a copy of these kinds is to go, as parts of one statement. Asked at the start of every run of a removal and once
 * more at its end, so each part writes only what is not so yet.
 *
 * WHO READS THAT A KIND WAS FINISHED (`completed_at`, `first_completed_at`), and what it is told from here on:
 *  - the stage (`stageOf`): not started, by `neverRan`. So no page says *Kept in step* of an account that is being emptied;
 *  - the check's count (`lastCompletedPassStart`): no pass, so nothing at the old account counts as having arrived since one;
 *  - the first 90 days (`planWindow`): nothing was copied once, so a new start brings what is recent first, as a first one does;
 *  - the mail that a first copy is in (`run-delta-sync`): the pass that finishes it is a first again and asks. Whether its person is mailed
 *    once more is on the person's row, which is the hosted edition's;
 *  - the automatic cadence and its mail (`FIRST_COPY_FINISHED_AT`): the days are counted from the new first copy;
 *  - the meter: it reads none of these. It counts the bytes of the rows, and what went is kept under `STARTED_OVER_KEY`.
 *
 * WHY NO CHECK FROM BEFORE OPENS THE SWITCH:
 *  - a check that passed is a row of `verification_run`, and its row goes. So does the row of one that is running, and where it ends it writes
 *    to a row that is not there. An appliance has its check in memory, for which `CHECKS_TAKEN_BACK_KEY` says since when none counts;
 *  - a read-back has its answers on the rows, and those go. That it came to its end is on a `run` row, which the bill counts, so that stays and
 *    `hasBeenReadBack` passes over what began before that moment;
 *  - a switch that was prepared, or approved, rests on a check of its own. It FAILS, and says why. Not back to being prepared: a preparation that
 *    is under way would then still write that it is ready. From a failed one it cannot, and its owner can prepare it again.
 */
function takenBack(tenantId: TenantId, mappingId: MappingId, domains: ReadonlyArray<DiscoveryDomain>, at: Date): SQL[] {
  const ofThisOne = sql`tenant_id = ${tenantId} AND mapping_id = ${mappingId}`;
  const why = 'This migration is starting over: its copies are removed from the new account, so what was checked before no longer holds.';
  return [
    sql`states AS (
      UPDATE migration_status
         -- What is switched off, or stopped by its owner, stays so.
         SET state = CASE WHEN state IN ('skipped', 'stopped') THEN state ELSE 'pending' END,
             completed_at = NULL, first_completed_at = NULL,
             last_error = NULL, last_error_category = NULL, failed_side = NULL, last_error_reference = NULL,
             paused_reason = NULL, last_pass_metrics = NULL, updated_at = now()
       WHERE ${ofThisOne} AND domain IN ${oneOf(domains)}
         AND (state NOT IN ('pending', 'skipped', 'stopped') OR completed_at IS NOT NULL OR first_completed_at IS NOT NULL
              OR last_error IS NOT NULL OR paused_reason IS NOT NULL OR last_pass_metrics IS NOT NULL))`,
    // The check is of the whole migration, so it goes whichever kinds these are.
    sql`checks AS (DELETE FROM verification_run WHERE ${ofThisOne})`,
    sql`counts AS (DELETE FROM verification WHERE ${ofThisOne} AND domain IN ${oneOf(domains)})`,
    sql`since AS (
      INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value, updated_at)
      VALUES (gen_random_uuid(), ${tenantId}, ${mappingId}, ${CHECKS_TAKEN_BACK_KEY}, ${at.toISOString()}, now())
      ON CONFLICT (tenant_id, mapping_id, folder_path) DO UPDATE SET cursor_value = excluded.cursor_value, updated_at = now())`,
    sql`open_switches AS (
      SELECT id, domain, state FROM cutover_state
       WHERE ${ofThisOne} AND (domain IS NULL OR domain IN ${oneOf(domains)})
         AND state IN ('PREPARING', 'READY_FOR_CUTOVER', 'APPROVED')
         FOR UPDATE)`,
    sql`failed_switches AS (
      UPDATE cutover_state AS s
         SET state = 'FAILED', phase = 'rollback', verification_status = 'pending', verification_report = '{}'::jsonb,
             metadata = s.metadata || jsonb_build_object('errorMessage', ${why}::text), updated_at = now()
        FROM open_switches AS o WHERE s.id = o.id
      RETURNING o.domain AS domain, o.state AS was)`,
    sql`told AS (
      INSERT INTO cutover_event (tenant_id, mapping_id, domain, "timestamp", from_state, to_state, triggered_by, reason, event_type, metadata)
      SELECT ${tenantId}::uuid, ${mappingId}::uuid, domain, now(), was, 'FAILED', 'system', ${why}::text, 'STATE_TRANSITION', '{}'::jsonb
        FROM failed_switches)`,
  ];
}

/** Before the first copy goes (`Ledger.aboutToStartOver`). */
export async function aboutToStartOver(
  db: PgDatabase,
  tenantId: TenantId,
  mappingId: MappingId,
  domains: ReadonlyArray<DiscoveryDomain>,
  now: Date,
): Promise<void> {
  if (domains.length === 0) return;
  // As `PgCursorStore.startOver`: each collection's cursor goes beside its own, for what leaves the old account in the meantime is named once,
  // and since a cursor. One that stands there already is from before this one, and stays.
  const before = beforeItStartedOverKey('');
  const dropped = (await cursorsOf(db, tenantId, mappingId, domains)).filter((key) => !key.startsWith(before));
  await db.execute(sql`WITH ${sql.join(
    [
      ...takenBack(tenantId, mappingId, domains, now),
      sql`dropped AS (
        DELETE FROM cursor WHERE tenant_id = ${tenantId} AND mapping_id = ${mappingId} AND folder_path = ANY(${list(dropped)})
        RETURNING folder_path, cursor_value)`,
      sql`beside AS (
        INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value, updated_at)
        SELECT gen_random_uuid(), ${tenantId}::uuid, ${mappingId}::uuid, ${before}::text || folder_path, cursor_value, now()
          FROM dropped WHERE folder_path = ANY(${list(dropped.filter(isACollectionsCursor))})
        ON CONFLICT (tenant_id, mapping_id, folder_path) DO NOTHING)`,
      // Nobody has read a copy back that is about to go.
      sql`read_back AS (
        UPDATE item SET confirmed_answer = NULL, confirmed_at = NULL, confirmed_by_run = NULL
         WHERE tenant_id = ${tenantId} AND mapping_id = ${mappingId} AND domain IN ${oneOf(domains)}
           AND (confirmed_answer IS NOT NULL OR confirmed_at IS NOT NULL OR confirmed_by_run IS NOT NULL))`,
    ],
    sql`, `,
  )} SELECT 1`);
}

/**
 * The copy of a row went (`Ledger.forgetCopy`).
 *
 * AND WITH IT WHAT STOOD ON THE WORD OF THIS ROW. A file that moved can have had its first copy removed with *Delete it here too*. Nobody
 * decided about the file by that, and a pass knows it by the row of the copy where it went (`removedOnItsOwnersWord`). Without this row the
 * first one would read as a file that had to go, and it would never be copied again under that name. So that one goes along.
 *
 * So does the row of an email or an appointment that lay in two folders, whose copy of the FIRST was removed with *Delete it here too* (2027-01-02).
 * The copy of the other folder stood on, so nobody decided about the item. But the first row has the key of the item itself, and a pass takes a
 * removed one for an item that is to stay away. Left behind alone it kept the item out of every folder: the old account had it, the new one never
 * again, and no list said so.
 */
export async function forgetCopy(
  db: PgDatabase,
  tenantId: TenantId,
  mappingId: MappingId,
  domain: DiscoveryDomain,
  naturalKeyHash: string,
  was: Pick<LedgerRecord, 'targetId' | 'targetVersion'>,
  note: { readonly key: string; readonly value: string },
): Promise<boolean> {
  const ofThisKind = sql`${item.tenantId} = ${tenantId} AND ${item.mappingId} = ${mappingId} AND ${item.domain} = ${domain}`;
  const [answer] = rowsOf<{ forgotten: number }>(
    await db.execute(sql`
      WITH gone AS (
        DELETE FROM item
         WHERE ${ofThisKind} AND ${item.naturalKeyHash} = ${naturalKeyHash} AND item_type IN ${EVERY_ITEM_TYPE}
           AND ${item.status} IN ('copied', 'updated')
           AND coalesce(${item.targetRef}->>'id', '') = ${was.targetId}
           AND ${item.targetVersion} IS NOT DISTINCT FROM ${was.targetVersion ?? null}::text
        RETURNING id, natural_key_hash, source_ref_href, place_of
      ), stood_on_it AS (
        DELETE FROM item USING gone
         WHERE ${ofThisKind} AND ${item.status} = 'tombstoned'
           AND (${item.naturalKeyHash} = gone.place_of
                OR (${item.sourceRefHref} = gone.source_ref_href
                    AND NOT ${BY_THE_PRESS_FOR_ITS_OLD_COPY}
                    AND NOT ${removedOnItsOwnersWord(tenantId, mappingId)}))
        RETURNING item.id AS id, item.natural_key_hash AS natural_key_hash
      ), receipts AS (
        -- A receipt does not say of which kind it is, so one under a key that another kind has as well stays.
        DELETE FROM apply_receipt AS r
         USING (SELECT id, natural_key_hash FROM gone UNION ALL SELECT id, natural_key_hash FROM stood_on_it) AS went
         WHERE r.tenant_id = ${tenantId} AND r.mapping_id = ${mappingId} AND r.natural_key_hash = went.natural_key_hash
           AND NOT EXISTS (
             SELECT 1 FROM item AS another
              WHERE another.tenant_id = ${tenantId} AND another.mapping_id = ${mappingId}
                AND another.item_type IN ${EVERY_ITEM_TYPE}
                AND another.natural_key_hash = went.natural_key_hash AND another.id <> went.id)
      ), noted AS (
        INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value, updated_at)
        SELECT gen_random_uuid(), ${tenantId}::uuid, ${mappingId}::uuid, ${note.key}::text, ${note.value}::text, now() FROM gone
        ON CONFLICT (tenant_id, mapping_id, folder_path) DO UPDATE SET cursor_value = excluded.cursor_value, updated_at = now()
      )
      SELECT count(*)::int AS forgotten FROM gone`),
  );
  return (answer?.forgotten ?? 0) > 0;
}

const SUBJECTS: readonly PermissionSubject[] = ['mailbox', 'calendar', 'drive_item'];

/**
 * A draft again (`Ledger.draftAgain`, workplan 0190 §3). What becomes of every table with a migration in it is listed, and held, in
 * `a-draft-again.integration.test.ts`.
 *
 * WHETHER THESE ARE ALL THE KINDS that the migration has is asked in the same statement: of no other kind is there an item, or a choice to
 * copy it. Then what does not say of which kind it is goes too: a question that waits, and a line on the checklist about something else than
 * mail, calendars and files.
 */
export async function draftAgain(
  db: PgDatabase,
  tenantId: TenantId,
  mappingId: MappingId,
  domains: ReadonlyArray<DiscoveryDomain>,
  now: Date,
): Promise<void> {
  if (domains.length === 0) return;
  const ofThisOne = sql`tenant_id = ${tenantId} AND mapping_id = ${mappingId}`;
  const ofTheseKinds = sql`${ofThisOne} AND domain IN ${oneOf(domains)}`;
  // Gone for good this time, with what stood beside them: no row is left that a collection's cursor could say anything of. And an order for the
  // old copies of files that moved names rows that are not there. Left, it would be for other copies under the same names.
  const dropped = [
    ...(await cursorsOf(db, tenantId, mappingId, domains)),
    ...(domains.includes('file') ? [OLD_COPIES_ORDERED_KEY, OLD_COPIES_LISTED_KEY, OLD_COPIES_REMOVED_KEY] : []),
  ];
  const subjects = SUBJECTS.filter((subject) => domains.includes(dataTypeOfShare(subject)!));
  await db.execute(sql`WITH ${sql.join(
    [
      ...takenBack(tenantId, mappingId, domains, now),
      sql`other_kinds AS (
        SELECT 1 AS one FROM scope_selection WHERE ${ofThisOne} AND included AND domain NOT IN ${oneOf(domains)}
        UNION ALL
        SELECT 1 AS one FROM item WHERE ${ofThisOne} AND domain NOT IN ${oneOf(domains)})`,
      sql`stays AS (
        SELECT id, natural_key_hash FROM item
         WHERE ${item.tenantId} = ${tenantId} AND ${item.mappingId} = ${mappingId} AND ${item.domain} IN ${oneOf(domains)}
           AND ${item.status} = 'tombstoned' AND ${removedOnItsOwnersWord(tenantId, mappingId)}
           -- Not where a copy of the same item in another folder stands on (see forgetCopy).
           AND NOT EXISTS (
             SELECT 1 FROM item AS other
              WHERE other.tenant_id = ${tenantId} AND other.mapping_id = ${mappingId} AND other.domain = ${item.domain}
                AND other.place_of = ${item.naturalKeyHash} AND other.status IN ('copied', 'updated', 'adopted')))`,
      sql`goes AS (SELECT id, natural_key_hash FROM item WHERE ${ofTheseKinds} AND id NOT IN (SELECT id FROM stays))`,
      // A receipt does not say of which kind it is, so one under a key that another kind has as well stays.
      sql`receipts AS (
        DELETE FROM apply_receipt
         WHERE ${ofThisOne} AND natural_key_hash IN (SELECT natural_key_hash FROM goes)
           AND natural_key_hash NOT IN (
             SELECT natural_key_hash FROM stays
             UNION ALL
             SELECT natural_key_hash FROM item WHERE ${ofThisOne} AND domain NOT IN ${oneOf(domains)}))`,
      sql`items AS (DELETE FROM item USING goes WHERE item.id = goes.id AND item.tenant_id = ${tenantId} AND item.mapping_id = ${mappingId})`,
      sql`dropped AS (DELETE FROM cursor WHERE ${ofThisOne} AND folder_path = ANY(${list(dropped)}))`,
      sql`checkpoints AS (DELETE FROM sync_checkpoint WHERE ${ofTheseKinds})`,
      sql`found_before AS (DELETE FROM migration_discovery WHERE ${ofTheseKinds})`,
      sql`places AS (DELETE FROM place_made WHERE ${ofTheseKinds})`,
      sql`shares AS (
        DELETE FROM share_grant
         WHERE ${ofThisOne}
           AND (subject = ANY(${list(subjects)})
                OR (NOT (subject = ANY(${list(SUBJECTS)})) AND NOT EXISTS (SELECT 1 FROM other_kinds))))`,
      sql`questions AS (DELETE FROM decision WHERE ${ofThisOne} AND status = 'pending' AND NOT EXISTS (SELECT 1 FROM other_kinds))`,
    ],
    sql`, `,
  )} SELECT 1`);
}
