// Copyright 2026 The Ownpace authors (Apache-2.0)
import {
  MAX_ITEM_ATTEMPTS,
  type Ledger,
  type LedgerRecord,
  type ItemFailure,
  type NotCopied,
  type NotCopiedReason,
  type NotCopiedStatus,
  type FailureAction,
  type ItemMove,
  type MoveAction,
  type ItemDeletion,
  type EarlierExport,
  type DeletionAction,
  DELETION_CONFIRMATIONS,
  type TenantId,
  type MappingId,
  type SetupStepRow,
  type ShareGrantRow,
  type ConfirmedAddressChangeRow,
  type AddressChangesCounted,
  ADDRESS_DIGEST_OF_NO_CHANGE,
  classifyFailure,
  isAlsoElsewhere,
  isFailureCategory,
  FAILURE_CATEGORIES,
  areOneFile,
  folderOnRow,
  nameOnRow,
  exportAuditEvent,
  hasABareName,
  rightOfWhom,
  type CopyOfAFile,
  type FailureSide,
  type FormerName,
  type PlaceMade,
} from '@openmig/shared';
import { idsAtAnother, type IntoAFolder, type OthersInto } from './a-copy-of-two-migrations.ts';
import { othersIntoTheSameAccount } from './others-into-the-same-account.ts';
import type { PgDatabase } from './db.ts';
import { eq, and, ne, gt, gte, lte, inArray, notInArray, isNull, isNotNull, or, asc, desc, sql, getTableColumns, type SQL, type SQLWrapper } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import * as schemaPg from './schema-pg.ts';
import { afterCommit } from './after-commit.ts';
import { whereCopiesStand } from './where-copies-stand.ts';
import { IS_MISSED_FOR_ITS_NAME, NOBODY_LOOKED_AT_IT } from './a-taken-name.ts';
import { HAS_ITS_NAME, IS_LEFT_BEHIND } from './left-behind.ts';
import { readShareGate } from './path-phases.ts';
import { ITS_FINGERPRINT } from './the-fingerprint-on-a-row.ts';
import { aboutToStartOver, draftAgain, forgetCopy, ITEM_TYPES, removedOnItsOwnersWord } from './start-over.ts';

/**
 * Former names read per query in `supersedeFormerNames`: far inside Postgres's
 * 65,535 bind parameters, and a pass's worth of Google documents in a few reads.
 */
const SUPERSEDE_CHUNK = 1000;

/**
 * A user-supplied needle as a LITERAL for `LIKE … ESCAPE '\\'`.
 *
 * The backslash goes first: escaping it after `%` and `_` would double-escape
 * the escapes this function just inserted.
 */
function likeLiteral(needle: string): string {
  return needle.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}
import type { DiscoveryDomain, FailureCategory } from '@openmig/shared';

/**
 * ANOTHER FILE UNDER THE NAME OF ONE THAT MOVED AWAY (`relocated-away`, ADR-0030; 0058 T17). The old
 * copy was removed, and the row is of the new file from now on. What it said of the other one goes:
 * left there, a move or a deletion of the new file read as one that has been answered, and nobody was
 * told. What was removed, and when, stays with the removal (`apply_receipt`).
 */
const anew = <T>(column: SQLWrapper, instead: SQL<T> = sql<T>`NULL`): SQL<T> =>
  sql<T>`CASE WHEN ${schemaPg.item.status} = 'tombstoned' THEN ${instead} ELSE ${column} END`;
const OF_ANOTHER_FILE = {
  movedToCollection: anew(schemaPg.item.movedToCollection),
  movedToNaturalKeyHash: anew(schemaPg.item.movedToNaturalKeyHash),
  movedRef: anew(schemaPg.item.movedRef),
  movedByIdentity: anew(schemaPg.item.movedByIdentity, sql`false`),
  movedRecordedAt: anew(schemaPg.item.movedRecordedAt),
  moveAcknowledgedAt: anew(schemaPg.item.moveAcknowledgedAt),
  deletionReportedAt: anew(schemaPg.item.deletionReportedAt),
  deletionTrashedAt: anew(schemaPg.item.deletionTrashedAt),
  absentPasses: anew(schemaPg.item.absentPasses, sql`0`),
  deletionAcknowledgedAt: anew(schemaPg.item.deletionAcknowledgedAt),
  deletionAppliedAt: anew(schemaPg.item.deletionAppliedAt),
};

/**
 * A COPY THAT WAS WRITTEN ENDS THE RUN OF FAILURES BEFORE IT (0125 T9, 2027-01-02). The tries were counted
 * over all the time of a row. So an appointment that failed four times in some months, and was written each
 * time after that, was put before its owner at the next hiccup, and its change waited for the answer.
 *
 * Only where the same item of the old account is written to the row again. A contact that stands in two of
 * its address books goes into the one there is in the new account, so two cards are written to one row. Did
 * the one that goes well end the run of the other, then the other was sent on every pass for ever, and nobody
 * heard of it.
 */
const itsRunIsOver = (sourceRef: string | undefined) => {
  const ofAnother = sql`${schemaPg.item.sourceRefHref} IS DISTINCT FROM ${sourceRef ?? null}`;
  return {
    attemptCount: sql`CASE WHEN ${ofAnother} THEN ${schemaPg.item.attemptCount} ELSE 0 END`,
    parkedAt: sql`CASE WHEN ${ofAnother} THEN ${schemaPg.item.parkedAt} END`,
  };
};

/**
 * The target's handle for a copy: its id, and the collection it was put in where
 * the id holds inside that one alone (`LedgerRecord.targetCollection`, 0092 T7).
 */
function targetRefOf(
  record: Pick<LedgerRecord, 'targetId' | 'targetCollection' | 'nameTaken' | 'sentAt'>,
): { id: string; in?: string; taken?: string | false; sent?: number } {
  return {
    id: record.targetId,
    ...(record.targetCollection !== undefined ? { in: record.targetCollection } : {}),
    // Whether what stands there is another file, and which one (`ITS_NAME_IS_TAKEN`).
    ...(record.nameTaken !== undefined ? { taken: record.nameTaken } : {}),
    // And when the email was sent that it was made of (`LedgerRecord.sentAt`).
    ...(record.sentAt !== undefined ? { sent: record.sentAt } : {}),
  };
}

const nameTakenOf = (targetRef: unknown): Pick<LedgerRecord, 'nameTaken'> => {
  const taken = (targetRef as { taken?: unknown } | null)?.taken;
  return typeof taken === 'string' || taken === false ? { nameTaken: taken } : {};
};

const sentAtOfRow = (targetRef: unknown): Pick<LedgerRecord, 'sentAt'> => {
  const sent = (targetRef as { sent?: unknown } | null)?.sent;
  return typeof sent === 'number' ? { sentAt: sent } : {};
};

/** Of how many rows one statement writes down when their emails were sent: after an update those of a whole mailbox are. */
const WRITTEN_AT_ONCE = 200;

/**
 * What a row keeps through a failure, unless it is of something that the new account had already. Its own first try failed
 * then, and nothing on the row is of a copy that we made. Kept, its id made the next try write over what stands there.
 */
const notOfTheirs = (kept: SQLWrapper, ofThisTry: unknown): SQL =>
  sql`CASE WHEN ${schemaPg.item.status} = 'adopted' THEN ${ofThisTry} ELSE ${kept} END`;

/**
 * SQL-backed idempotency ledger for PostgreSQL — workplan 0001, T0.
 * Backed by PostgreSQL via Drizzle; see
 * `packages/ledger/migrations/0001_baseline.sql` and schema-pg.ts.
 * Idempotency anchor: UNIQUE(tenant_id, mapping_id, natural_key_hash). Non-destructive.
 *
 * The ledger is a fast CACHE + audit log of a fact that ALSO lives on the target (the natural
 * key — Message-ID / iCal UID / vCard UID / file path). If it is ever lost (e.g. a fresh
 * reinstall with no backup) it is rebuilt by reindexing the target rather than re-copying
 * everything; correctness does not depend on it surviving. See ADR-0020 and workplan T9.
 */
/**
 * What a row is called on the owner's queues: Failures, Moves and Deletions.
 *
 * The stored name when there is one: an event's SUMMARY, a contact's FN. A
 * FILE stores none, deliberately (`runFileSync`: its key is its path), and
 * the queues serve the path only as its folder (`collection`) beside an
 * opaque hash. So a file's row named its folder and never the file. The
 * owner's `.htaccess` (2026-09-23) read as a folder path on Failures with the
 * file's name only inside the error line, and on 2026-11-19 a file renamed at
 * the top of a drive read *Files / renamed* on Moves, beside a hash.
 *
 * So for a file the name is read here from the key the row already stores:
 * its last segment, the name a person gave it. That is not an invented name,
 * nothing is stored for it, and it reaches rows written before it was read. A
 * row whose key was never recorded (`''`, written before 2026-09-12) still has
 * no name, and the screen shows the folder as it did. The rule itself is
 * `nameOnRow` (`@openmig/shared`), which the in-memory ledger reads too.
 */
function named(row: {
  readonly domain: string;
  readonly displayName: string | null;
  readonly naturalKey: string | null;
}): { readonly displayName?: string } {
  const name = nameOnRow(row);
  return name ? { displayName: name } : {};
}

/** The new copy of an item that moved, as its own row says it: its name, where it stands, and which file it is of. */
interface NewCopy extends CopyOfAFile {
  readonly name: string | undefined;
  readonly domain: string;
  readonly naturalKey: string | null;
}

/** An item's row as the queue of failures says it, and as the report names what was not copied. */
function failureOf(row: typeof schemaPg.item.$inferSelect): ItemFailure {
  return {
    domain: row.domain as ItemFailure['domain'],
    naturalKeyHash: row.naturalKeyHash,
    // The name, when the row has one (migration 0050). The hash above is
    // still the handle for both actions; this is the only thing on the row a
    // person can recognise, and without it this queue asked the owner to act
    // on `926caf98adce563`.
    ...named(row),
    ...(row.collection ? { collection: row.collection } : {}),
    attempts: row.attemptCount,
    lastError: row.lastError ?? '(no error recorded)',
    // Through the guard rather than cast: the column is `text` with no CHECK
    // (the vocabulary is a product decision, revisable without a lock), so a
    // value written by an older or a newer build must not become a category
    // the screen has no sentence for. Absent when NULL, which is every row
    // written before migration 0049 — the prose still shows, as it always
    // did, and the next attempt on that item writes a real one.
    ...(isFailureCategory(row.lastErrorCategory) ? { category: row.lastErrorCategory } : {}),
    ...(row.updatedAt
      ? {
          lastAttemptAt:
            row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
        }
      : {}),
    // A decision-class failure is parked from its first attempt, so the
    // count alone no longer answers this — that is the whole point of
    // separating them.
    needsDecision: row.attemptCount >= MAX_ITEM_ATTEMPTS || row.parkedAt !== null,
    ...(row.parkedAt
      ? {
          parkedAt:
            row.parkedAt instanceof Date ? row.parkedAt.toISOString() : String(row.parkedAt),
        }
      : {}),
  };
}

/**
 * Keys read per statement by `namesOfKeys`: far inside Postgres's 65,535 bind
 * parameters, so a whole queue's relocations are named in one or a few reads.
 */
const NAMES_CHUNK = 1000;

/**
 * A sharing list refused because its migration is not there, or is another
 * organisation's (workplan 0139 T6; privacy-sharing-list (b)). Nothing was
 * written. The API answers it as the 404 any migration that is not there gets:
 * in practice the migration was deleted while a rescan scanned. See
 * `PgLedger.upsertShareGrants`.
 */
export class ShareListWithoutMigration extends Error {
  readonly mappingId: string;
  constructor(mappingId: string) {
    super(
      `There is no migration ${mappingId} in this organisation to write a sharing list for; ` +
        'nothing was written.',
    );
    this.name = 'ShareListWithoutMigration';
    this.mappingId = mappingId;
  }
}

export class PgLedger implements Ledger {
  private readonly db: PgDatabase;
  private readonly othersInto: OthersInto | undefined;

  constructor(db: PgDatabase, othersInto?: OthersInto) {
    this.db = db;
    this.othersInto = othersInto;
  }

  async find(
    tenantId: TenantId,
    mappingId: MappingId,
    itemType: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<LedgerRecord | undefined> {
    const result = await this.db
      .select()
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          eq(schemaPg.item.domain, itemType),
        ),
      )
      .limit(1);

    if (result.length === 0) {
      return undefined;
    }

    const row = result[0]!;
    return this.mapRowToRecord(row);
  }

  /**
   * `find` for a window of keys, in one statement (the port says why). The
   * same four conditions as `find`, with the key as a list. A key that matches
   * more than one row keeps the first, as `find`'s `limit(1)` would.
   */
  async findMany(
    tenantId: TenantId,
    mappingId: MappingId,
    itemType: DiscoveryDomain,
    naturalKeyHashes: ReadonlyArray<string>,
  ): Promise<ReadonlyMap<string, LedgerRecord>> {
    const found = new Map<string, LedgerRecord>();
    if (naturalKeyHashes.length === 0) return found;
    const rows = await this.db
      .select()
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          inArray(schemaPg.item.naturalKeyHash, [...new Set(naturalKeyHashes)]),
          eq(schemaPg.item.domain, itemType),
        ),
      );
    for (const row of rows) {
      if (!found.has(row.naturalKeyHash)) found.set(row.naturalKeyHash, this.mapRowToRecord(row));
    }
    return found;
  }

  /**
   * The row a source href belongs to.
   *
   * A plain column and a plain equality test. The first version of this read a
   * field out of the existing `source_ref` jsonb with `->> 'href'`, and came
   * back empty against a real database while typecheck and the in-memory fake
   * were both happy — a lookup key does not deserve that much cleverness.
   *
   * A blank href never matches, and neither does NULL. "Not recorded" is every
   * row written before 0025; treating it as "the item whose href is the empty
   * string" would attach a removal report to an arbitrary old row and report the
   * wrong item as deleted.
   */
  async findBySourceRef(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    sourceRef: string,
  ): Promise<LedgerRecord | undefined> {
    if (sourceRef === '') return undefined;
    const result = await this.db
      .select()
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          or(eq(schemaPg.item.sourceRefHref, sourceRef), eq(schemaPg.item.movedRef, sourceRef)),
        ),
      )
      // Under the handle its copy was made from, before one that moved to that handle since. A file keeps its
      // number at each name it has had (0058 T22). Of those, the row that is not over, nor told as moved
      // from there, and that has a copy; and a copy of ours before a file that its owner had there.
      // And before all of that one that has its copy: what was put back where a copy was removed goes by that one's
      // handle, and its own copy went along with it (0092 T34). Of those without one the removed one comes before a
      // try that is over, as it did: what was removed stays so under another name (0058 T22).
      .orderBy(
        sql`(${schemaPg.item.status} IN ('tombstoned', 'superseded') OR coalesce(${schemaPg.item.targetRef}->>'id', '') = '')`,
        sql`(${schemaPg.item.sourceRefHref} = ${sourceRef}) DESC NULLS LAST`,
        sql`(${schemaPg.item.status} = 'superseded')`,
        sql`(${schemaPg.item.movedToCollection} IS NOT NULL)`,
        sql`(coalesce(${schemaPg.item.targetRef}->>'id', '') = '')`,
        sql`(${schemaPg.item.status} = 'adopted')`,
        // One that its owner migrated without, and that was tried again under another name since: that try is the last
        // thing that was said of it (0058 T28).
        sql`(${schemaPg.item.status} = 'left_behind')`,
      )
      .limit(1);
    return result.length === 0 ? undefined : this.mapRowToRecord(result[0]!);
  }

  /** The rows of an item's further folders (`Ledger.placesOf`), in the order of their keys. */
  async placesOf(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHashes: ReadonlyArray<string>,
  ): Promise<ReadonlyArray<LedgerRecord>> {
    if (naturalKeyHashes.length === 0) return [];
    const rows = await this.db
      .select()
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          inArray(schemaPg.item.placeOf, [...new Set(naturalKeyHashes)]),
        ),
      )
      .orderBy(asc(schemaPg.item.naturalKeyHash));
    return rows.map((row) => this.mapRowToRecord(row));
  }

  /** What the other migrations into the same new account have of an item (`Ledger.copiesOfOtherMigrations`). */
  async copiesOfOtherMigrations(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    of: { readonly itemKey: string; readonly orKeys?: ReadonlyArray<string>; readonly targetId?: string | ReadonlyArray<string>; readonly sameOldAccountToo?: true },
  ): Promise<ReadonlyArray<LedgerRecord>> {
    const { mine, others } =
      this.othersInto?.(mappingId, domain, of.sameOldAccountToo) ?? (await othersIntoTheSameAccount(this.db, tenantId, mappingId, of.sameOldAccountToo));
    if (others.length === 0) return [];
    const keys = [...new Set([of.itemKey, ...(of.orKeys ?? [])])];
    // A file goes by its path inside the folder that its migration brings everything into.
    const idsAt = (id: string, from: IntoAFolder, to: IntoAFolder) => (domain === 'file' ? idsAtAnother(id, from.intoFolder, to.intoFolder) : [id]);
    // No index has an id: row security lets one be used only by what cannot tell of a row, and to take a part out of a `jsonb` is not of that kind. So
    // all rows of that migration are read, once for all the ids.
    const ids = [of.targetId ?? []].flat().filter((id) => id !== '');
    const standsThere = others.flatMap((other) => {
      const its = [...new Set(ids.flatMap((id) => idsAt(id, mine, other)))];
      return its.length === 0 ? [] : [and(eq(schemaPg.item.mappingId, other.id), sql`${schemaPg.item.targetRef}->>'id' = ANY(${sql.param(its)}::text[])`)];
    });
    const rows = await this.db
      .select()
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          inArray(schemaPg.item.mappingId, others.map(({ id }) => id)),
          eq(schemaPg.item.domain, domain),
          or(inArray(schemaPg.item.naturalKeyHash, keys), inArray(schemaPg.item.placeOf, keys), ...standsThere),
        ),
      )
      .orderBy(asc(schemaPg.item.mappingId), asc(schemaPg.item.naturalKeyHash));
    return rows.map((row) => this.mapRowToRecord(row)).flatMap((row) => idsAt(row.targetId, others.find(({ id }) => id === row.mappingId)!, mine).map((targetId) => ({ ...row, targetId })));
  }

  /** Where the copies of each source collection were put, most of them first (`Ledger.collectionHomes`). */
  async collectionHomes(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<ReadonlyMap<string, ReadonlyArray<string>>> {
    // Written down beside the id, or in the address that a DAV copy has for one: what is up to its
    // last slash, as `calendars-at-target.ts` reads it.
    const written = sql<string>`${schemaPg.item.targetRef}->>'in'`;
    const inItsAddress = sql`CASE WHEN ${schemaPg.item.targetRef}->>'id' LIKE '%/%' THEN regexp_replace(${schemaPg.item.targetRef}->>'id', '[^/]*$', '') END`;
    const hasAddress = domain === 'calendar' || domain === 'task' || domain === 'contact';
    const home = hasAddress ? sql<string>`coalesce(${written}, ${inItsAddress})` : written;
    const rows = await this.db
      .select({ collection: schemaPg.item.collection, home, copies: sql<number>`count(*)::int` })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          domain === 'calendar' || domain === 'task' ? inArray(schemaPg.item.domain, ['calendar', 'task']) : eq(schemaPg.item.domain, domain),
          isNotNull(home),
          // The statuses without a copy in the new account (`isOnTarget`, `@openmig/shared`). A letter
          // whose try failed is not one of them: its row keeps the mailbox of the copy that is there.
          ...(hasAddress ? [notInArray(schemaPg.item.status, ['failed', 'left_behind', 'tombstoned', 'superseded'])] : []),
        ),
      )
      .groupBy(schemaPg.item.collection, sql`2`)
      .orderBy(sql`3 DESC`, sql`2 DESC`);
    const homes = new Map<string, string[]>();
    for (const row of rows) homes.set(row.collection, [...(homes.get(row.collection) ?? []), row.home]);
    return homes;
  }

  /** Where the copies of a data type stand in the new account (`Ledger.whereCopiesStand`). */
  whereCopiesStand(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): ReturnType<typeof whereCopiesStand> {
    return whereCopiesStand(this.db, tenantId, mappingId, domain);
  }

  /** The keys of what was removed here on its owner's word (`Ledger.removedKeys`, 0058 T26). */
  async removedKeys(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<ReadonlyArray<string>> {
    const rows = await this.db
      .select({ key: schemaPg.item.naturalKeyHash })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.status, 'tombstoned'),
          removedOnItsOwnersWord(tenantId, mappingId),
        ),
      );
    return rows.map(({ key }) => key);
  }

  /** What its owner chose to migrate without, and has no copy (`Ledger.leftBehindFiles`, 0058 T28). */
  async leftBehindFiles(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<ReadonlyArray<Pick<LedgerRecord, 'naturalKeyHash' | 'naturalKey' | 'sourceRef' | 'supersededByNaturalKeyHash'>>> {
    const { naturalKeyHash, naturalKey, sourceRefHref, supersededByNaturalKeyHash } = schemaPg.item;
    const rows = await this.db
      .select({ naturalKeyHash, naturalKey, sourceRefHref, supersededByNaturalKeyHash })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.status, 'left_behind'),
          sql`coalesce(${schemaPg.item.targetRef}->>'id', '') = ''`,
        ),
      );
    return rows.map((row) => ({
      naturalKeyHash: row.naturalKeyHash,
      ...(row.naturalKey === '' ? {} : { naturalKey: row.naturalKey }),
      ...(row.sourceRefHref === null ? {} : { sourceRef: row.sourceRefHref }),
      ...(row.supersededByNaturalKeyHash === null ? {} : { supersededByNaturalKeyHash: row.supersededByNaturalKeyHash }),
    }));
  }

  /** The item goes by another name, and its copy is still this one (`Ledger.renameItem`, 0058 T19). */
  async renameItem(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    now: Pick<LedgerRecord, 'naturalKeyHash' | 'naturalKey' | 'collection' | 'sourceRef'> & {
      readonly placeOf?: string | null;
      readonly gaveWayTo?: string | null;
      readonly removed?: true;
    },
  ): Promise<boolean> {
    const under = (key: string) =>
      and(
        eq(schemaPg.item.tenantId, tenantId),
        eq(schemaPg.item.mappingId, mappingId),
        eq(schemaPg.item.domain, domain),
        eq(schemaPg.item.naturalKeyHash, key),
      );
    // A try that failed under the new name made no copy. Its row is closed, and gives up the key: no
    // name hashes to the one it gets. First, and by itself, so a pass that ends here goes on the next time.
    await this.db
      .update(schemaPg.item)
      .set({
        naturalKeyHash: sql`md5(${schemaPg.item.id}::text) || md5(${schemaPg.item.naturalKeyHash})`,
        status: 'superseded',
        supersededByNaturalKeyHash: now.naturalKeyHash,
        supersededAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(and(under(now.naturalKeyHash), inArray(schemaPg.item.status, ['failed', 'superseded']), sql`coalesce(${schemaPg.item.targetRef}->>'id', '') = ''`));
    const renamed = await this.db
      .update(schemaPg.item)
      .set({
        naturalKeyHash: now.naturalKeyHash,
        ...(now.naturalKey !== undefined && now.naturalKey !== '' ? { naturalKey: now.naturalKey } : {}),
        ...(now.collection !== undefined ? { collection: now.collection } : {}),
        ...(now.sourceRef !== undefined ? { sourceRefHref: now.sourceRef } : {}),
        // Nobody is asked about it any more, as moved (`listMoves`) or as thrown away. That it moved is kept, for such a file has its copy
        // where it went, and another one when it is back (`removedKeys`).
        ...(now.removed
          ? {
              status: 'tombstoned' as const,
              movedRecordedAt: null,
              deletionReportedAt: null,
              deletionTrashedAt: null,
              deletionAcknowledgedAt: null,
              absentPasses: 0,
            }
          : {}),
        ...(now.gaveWayTo !== undefined
          ? { supersededByNaturalKeyHash: now.gaveWayTo, supersededAt: now.gaveWayTo === null ? null : sql`now()` }
          : {}),
        // Said of the old name, that it moved or was gone. The item is here, so none of it is so.
        ...(now.placeOf !== undefined
          ? { placeOf: now.placeOf }
          : {
              movedToCollection: null,
              movedToNaturalKeyHash: null,
              movedRef: null,
              movedByIdentity: false,
              movedRecordedAt: null,
              moveAcknowledgedAt: null,
              deletionReportedAt: null,
              deletionTrashedAt: null,
              deletionAcknowledgedAt: null,
              absentPasses: 0,
            }),
        updatedAt: sql`now()`,
      })
      .where(
        and(
          under(naturalKeyHash),
          notInArray(schemaPg.item.status, now.placeOf !== undefined ? ['superseded'] : ['left_behind', 'tombstoned', 'superseded']),
          sql`NOT EXISTS (SELECT 1 FROM ${schemaPg.item} AS taken WHERE taken.tenant_id = ${tenantId} AND taken.mapping_id = ${mappingId} AND taken.natural_key_hash = ${now.naturalKeyHash} AND taken.id <> ${schemaPg.item.id})`,
        ),
      )
      .returning({ id: schemaPg.item.id });
    if (renamed.length === 0) return false;
    // What moved here before, or gave way to this one, says so by its key.
    for (const column of ['movedToNaturalKeyHash', 'supersededByNaturalKeyHash'] as const) {
      await this.db
        .update(schemaPg.item)
        .set({ [column]: now.naturalKeyHash, updatedAt: sql`now()` })
        .where(
          and(
            eq(schemaPg.item.tenantId, tenantId),
            eq(schemaPg.item.mappingId, mappingId),
            eq(schemaPg.item.domain, domain),
            eq(schemaPg.item[column], naturalKeyHash),
            ne(schemaPg.item.id, renamed[0]!.id),
          ),
        );
    }
    return true;
  }

  /** The email of this row is none of those that are there (`Ledger.endRowOfNobody`, 0092 T17). */
  async endRowOfNobody(tenantId: TenantId, mappingId: MappingId, naturalKeyHash: string): Promise<void> {
    await this.db
      .update(schemaPg.item)
      .set({
        status: 'superseded',
        supersededAt: sql`now()`,
        // Its number can be that of another one of them, which has it on its own row.
        sourceRefHref: null,
        absentPasses: 0,
        deletionReportedAt: null,
        deletionTrashedAt: null,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, 'email'),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          notInArray(schemaPg.item.status, ['tombstoned', 'left_behind', 'superseded']),
        ),
      );
  }

  async endFailure(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, naturalKeyHash: string, by?: string): Promise<boolean> {
    const ended = await this.db
      .update(schemaPg.item)
      .set({ status: 'superseded', supersededByNaturalKeyHash: by ?? null, supersededAt: sql`now()`, absentPasses: 0, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          eq(schemaPg.item.status, 'failed'),
          sql`coalesce(${schemaPg.item.targetRef}->>'id', '') = ''`,
        ),
      )
      .returning({ naturalKeyHash: schemaPg.item.naturalKeyHash });
    return ended.length > 0;
  }

  async recordFailurePlace(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    place: { readonly collection: string; readonly sourceRef?: string },
  ): Promise<void> {
    await this.db
      .update(schemaPg.item)
      .set({ collection: place.collection, ...(place.sourceRef !== undefined ? { sourceRefHref: place.sourceRef } : {}), updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          eq(schemaPg.item.status, 'failed'),
          sql`coalesce(${schemaPg.item.targetRef}->>'id', '') = ''`,
        ),
      );
  }

  /**
   * Close the failures a document left under names it no longer has (0042 T8 (b)).
   *
   * A pass lists a few thousand files and a policy switch leaves a few dozen
   * failures behind, so this READS the failed rows under any former name, in
   * chunks well inside the bind-parameter limit, and writes only the handful it
   * finds. Each write re-checks `failed` in its own statement, so a Retry or an
   * accept that lands in between wins and nothing is superseded over it.
   *
   * A row that records a source handle is superseded only by the document with
   * that same handle. A row with none, which is every failure written before
   * `recordFailure` learned to keep one, is superseded by the first document
   * that claims its name: the caller has already dropped any name this pass
   * still listed, which is what keeps a real file of that name out of it.
   */
  async supersedeFormerNames(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    formerNames: ReadonlyArray<FormerName>,
  ): Promise<ReadonlyArray<{ readonly naturalKeyHash: string; readonly supersededBy: string }>> {
    const claims = new Map<string, FormerName[]>();
    for (const name of formerNames) {
      // A document is never its own former name.
      if (name.formerNaturalKeyHash === name.naturalKeyHash) continue;
      const list = claims.get(name.formerNaturalKeyHash) ?? [];
      list.push(name);
      claims.set(name.formerNaturalKeyHash, list);
    }
    const formers = [...claims.keys()];
    const superseded: Array<{ naturalKeyHash: string; supersededBy: string }> = [];
    for (let at = 0; at < formers.length; at += SUPERSEDE_CHUNK) {
      const failed = await this.db
        .select({
          naturalKeyHash: schemaPg.item.naturalKeyHash,
          sourceRefHref: schemaPg.item.sourceRefHref,
        })
        .from(schemaPg.item)
        .where(
          and(
            eq(schemaPg.item.tenantId, tenantId),
            eq(schemaPg.item.mappingId, mappingId),
            eq(schemaPg.item.domain, domain),
            eq(schemaPg.item.status, 'failed'),
            inArray(schemaPg.item.naturalKeyHash, formers.slice(at, at + SUPERSEDE_CHUNK)),
          ),
        );
      for (const row of failed) {
        const candidates = claims.get(row.naturalKeyHash) ?? [];
        const claimant = row.sourceRefHref
          ? candidates.find((c) => c.sourceRef === row.sourceRefHref)
          : candidates[0];
        if (!claimant) continue;
        const written = await this.db
          .update(schemaPg.item)
          .set({
            status: 'superseded',
            supersededByNaturalKeyHash: claimant.naturalKeyHash,
            supersededAt: sql`now()`,
            updatedAt: sql`now()`,
          })
          .where(
            and(
              eq(schemaPg.item.tenantId, tenantId),
              eq(schemaPg.item.mappingId, mappingId),
              eq(schemaPg.item.domain, domain),
              eq(schemaPg.item.naturalKeyHash, row.naturalKeyHash),
              eq(schemaPg.item.status, 'failed'),
            ),
          )
          .returning({ naturalKeyHash: schemaPg.item.naturalKeyHash });
        if (written.length > 0) {
          superseded.push({ naturalKeyHash: row.naturalKeyHash, supersededBy: claimant.naturalKeyHash });
        }
      }
    }
    return superseded;
  }

  /**
   * Mark the copies a document left on the target under names it no longer has
   * (0042 T8 (b), second half). See the port for what the mark means.
   *
   * Read and written the way `supersedeFormerNames` is, for its reason: a pass
   * lists thousands of files and a policy switch leaves at most one earlier
   * export per native document. Each write re-checks, in its own statement,
   * that the copy is still ours and still on the target, so a removal that
   * lands in between wins. A row already marked for the same key is not
   * written again, so `superseded_at` keeps the pass that first found it.
   *
   * The absence count is reset with the mark: this copy was not missed, it was
   * renamed by the policy, and a count carried over would put it back in front
   * of the detector the moment the mark was cleared.
   */
  async markEarlierExports(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    formerNames: ReadonlyArray<FormerName>,
  ): Promise<ReadonlyArray<{ readonly naturalKeyHash: string; readonly exportedAs: string }>> {
    const claims = new Map<string, FormerName[]>();
    for (const name of formerNames) {
      if (name.formerNaturalKeyHash === name.naturalKeyHash) continue;
      const list = claims.get(name.formerNaturalKeyHash) ?? [];
      list.push(name);
      claims.set(name.formerNaturalKeyHash, list);
    }
    const formers = [...claims.keys()];
    const marked: Array<{ naturalKeyHash: string; exportedAs: string }> = [];
    for (let at = 0; at < formers.length; at += SUPERSEDE_CHUNK) {
      const placed = await this.db
        .select({
          naturalKeyHash: schemaPg.item.naturalKeyHash,
          sourceRefHref: schemaPg.item.sourceRefHref,
          supersededBy: schemaPg.item.supersededByNaturalKeyHash,
        })
        .from(schemaPg.item)
        .where(
          and(
            eq(schemaPg.item.tenantId, tenantId),
            eq(schemaPg.item.mappingId, mappingId),
            eq(schemaPg.item.domain, domain),
            inArray(schemaPg.item.status, ['copied', 'updated']),
            isNull(schemaPg.item.deletionAppliedAt),
            inArray(schemaPg.item.naturalKeyHash, formers.slice(at, at + SUPERSEDE_CHUNK)),
          ),
        );
      for (const row of placed) {
        const candidates = claims.get(row.naturalKeyHash) ?? [];
        const claimant = row.sourceRefHref
          ? candidates.find((c) => c.sourceRef === row.sourceRefHref)
          : candidates[0];
        if (!claimant || row.supersededBy === claimant.naturalKeyHash) continue;
        const written = await this.db
          .update(schemaPg.item)
          .set({
            supersededByNaturalKeyHash: claimant.naturalKeyHash,
            supersededAt: sql`now()`,
            absentPasses: 0,
            updatedAt: sql`now()`,
          })
          .where(
            and(
              eq(schemaPg.item.tenantId, tenantId),
              eq(schemaPg.item.mappingId, mappingId),
              eq(schemaPg.item.domain, domain),
              eq(schemaPg.item.naturalKeyHash, row.naturalKeyHash),
              inArray(schemaPg.item.status, ['copied', 'updated']),
              isNull(schemaPg.item.deletionAppliedAt),
            ),
          )
          .returning({ naturalKeyHash: schemaPg.item.naturalKeyHash });
        if (written.length > 0) {
          marked.push({ naturalKeyHash: row.naturalKeyHash, exportedAs: claimant.naturalKeyHash });
        }
      }
    }
    return marked;
  }

  async clearEarlierExport(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<void> {
    await this.db
      .update(schemaPg.item)
      .set({
        supersededByNaturalKeyHash: null,
        supersededAt: null,
        // And a keep given to it as an earlier export (workplan 0164). That
        // keep answered "leave this earlier export on the new system"; the
        // copy is the current one again, an earlier export of nothing, so
        // there is no longer anything to have agreed to. Left, it filed a
        // later deletion of the document as already decided and never
        // offered it: `clearAbsent`'s rule, for the same reason. Only on a
        // row that is an earlier export (the conditions below), and on one
        // the pass sees on the old system, so no deletion is pending on it.
        deletionAcknowledgedAt: null,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          // Only the mark on a copy. A `superseded` failure keeps its link to
          // the row that took over.
          inArray(schemaPg.item.status, ['copied', 'updated']),
          isNotNull(schemaPg.item.supersededByNaturalKeyHash),
        ),
      );
  }

  async recordIfAbsent(record: LedgerRecord): Promise<LedgerRecord> {
    // Try to insert; if conflict, return existing row
    const inserted = await this.db
      .insert(schemaPg.item)
      .values({
        id: sql`gen_random_uuid()`,
        tenantId: record.tenantId,
        mappingId: record.mappingId,
        domain: record.itemType,
        collection: record.collection ?? '',
        // The item's own identifier, for the confirmed list to name it by.
        //
        // This line read `naturalKey: ''` with the comment "Will be set by
        // caller if needed" from migration 0001 until 2026-09-12 — and no
        // caller ever could, because `LedgerRecord` had no such field. So
        // EVERY row in every domain carried `''`, and the confirmed list and
        // its CSV export — the document whose contract argues at length that
        // this column is §17's documented exception, because "a list that
        // cannot say WHICH item is missing is not a list anybody can act on" —
        // had a blank identifier on every line.
        naturalKey: record.naturalKey ?? '',
        // The name a PERSON calls it (migration 0050), beside the key and never
        // instead of it. `null` rather than `''` because this column is
        // nullable and NULL is the honest value for a domain that has no name
        // to give: a file, whose key IS its name, and mail, whose Subject this
        // code cannot yet decode.
        displayName: record.displayName ?? null,
        // WHAT WE CORRECTED IN THE BYTES before sending them (migration 0052).
        // NULL for a card that needed nothing, which is almost all of them.
        //
        // THE SUCCESS PATH ONLY, and deliberately. `recordFailure` below does
        // not carry this: a card that was repaired and then still refused would
        // be worth saying, but the repair happens inside the writer and the
        // failure is recorded by the sync loop from a thrown message — so
        // plumbing it there means carrying it on the throw, for a case no
        // refusal has yet produced. It arrives as a refusal first, and gets
        // the plumbing then.
        repaired: record.repaired ?? null,
        // The address table this copy was written under (ADR-0055), NULL when
        // no address in it changed.
        addressDigest: record.addressDigest ?? null,
        // And the change it waits for (0168 S3), NULL on a first copy: a copy
        // just written carries what the table says.
        addressDigestDue: record.addressDigestDue ?? null,
        naturalKeyHash: record.naturalKeyHash,
        contentHash: record.contentHash,
        sizeBytes: record.sizeBytes !== undefined ? BigInt(record.sizeBytes) : null,
        status: record.status ?? 'copied',
        // The OBJECT, not a string of it. `target_ref` is a drizzle `jsonb`
        // column and drizzle serialises the value it is given, so passing
        // `JSON.stringify({...})` stored the JSON *text* as a jsonb string
        // scalar: `"{\"id\":\"abc\"}"` rather than `{"id":"abc"}`. Nothing
        // ever complained. `target_ref->>'id'` returned NULL for every row ever
        // written, and `mapRowToRecord` read `(row.targetRef as {id}).id` off a
        // string and got `undefined`, so EVERY targetId came back as ''. Found
        // by the managed gate (0084) when its apply half finally ran: the ledger
        // held `copied` items that claimed no target handle.
        targetRef: targetRefOf(record),
        sourceVersion: record.sourceVersion ?? null,
        targetVersion: record.targetVersion ?? null,
        // The source's own handle, so a later removal report can be matched back
        // to this item. NULL when the source has none.
        sourceRefHref: record.sourceRef ?? null,
        // Which item this is a further place of (0092 T13), NULL for every other.
        placeOf: record.placeOf ?? null,
        firstSeenAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .onConflictDoNothing()
      .returning();

    // If nothing was inserted, fetch the existing row
    if (inserted.length === 0) {
      const existing = await this.find(record.tenantId, record.mappingId, record.itemType, record.naturalKeyHash);
      if (!existing) {
        throw new Error(
          `Failed to insert or find record with naturalKeyHash: ${record.naturalKeyHash}`,
        );
      }
      return existing;
    }

    return this.mapRowToRecord(inserted[0]!);
  }

  /**
   * Overwrite an existing row's mutable state. Never inserts.
   *
   * The natural key is the WHERE clause, never a SET: it is the idempotency
   * anchor (hard rule 1), and a call that changed it would silently create a
   * second identity for the same item. Everything updated here is a fact about
   * the copy — where it landed, what it hashed to, how big it was, and which
   * source version it came from.
   *
   * A missing row throws instead of falling back to an insert. `recordIfAbsent`
   * is the only path that may create, and an update that quietly created would
   * hide a real bug: it would mean the caller decided an item had CHANGED
   * without ever having recorded copying it.
   */
  async recordUpdate(record: LedgerRecord): Promise<LedgerRecord> {
    const updated = await this.db
      .update(schemaPg.item)
      .set({
        contentHash: record.contentHash,
        sizeBytes: record.sizeBytes !== undefined ? BigInt(record.sizeBytes) : null,
        status: record.status ?? 'updated',
        targetRef: targetRefOf(record),
        sourceVersion: record.sourceVersion ?? null,
        // Conditional for the same reason `collection` is below: a caller may
        // legitimately have nothing to say (a server that returns no ETag on
        // PUT), and blanking what we already knew would quietly retire the
        // item's overwrite protection. But not the version of a copy that was
        // removed: what is written down here is another file's (0058 T23).
        targetVersion: record.targetVersion ?? anew(schemaPg.item.targetVersion),
        // Conditional, unlike `sourceVersion` above, because the column is NOT
        // NULL: the fallback is `''`, which the ledger reads as "never
        // recorded". Writing that whenever a caller happened not to supply one
        // would erase a collection we already knew and make the item's next
        // move undetectable. A caller that knows says so; one that does not
        // leaves the row alone.
        ...(record.collection !== undefined ? { collection: record.collection } : {}),
        // Conditional on being SAID, and null is said: a rewrite after a row
        // left the address table writes the source's bytes again, and its NULL
        // is the fact (ADR-0055). A caller with nothing to say (mail, files,
        // `record-version`) leaves the column as it was.
        ...(record.addressDigest !== undefined ? { addressDigest: record.addressDigest } : {}),
        // The same rule for the change it waits for (0168 S3): a rewrite says
        // null, since the copy it wrote carries what the table says. And a
        // copy written is no longer one left after the switch (0075).
        ...(record.addressDigestDue !== undefined
          ? { addressDigestDue: record.addressDigestDue, ...(record.addressDigestDue === null ? { addressLeftAt: null } : {}) }
          : {}),
        // Conditional for the same reason as `collection`: a caller with nothing
        // to say must not blank what we already knew, which would retire the
        // item's removal-report link.
        ...(record.sourceRef !== undefined ? { sourceRefHref: record.sourceRef } : {}),
        // Same rule again, with `''` counted as nothing to say rather than as a
        // value — which is what makes this the REPAIR path. Every row written
        // before 2026-09-12 holds `''` here (see `recordIfAbsent`), and those
        // rows cannot be backfilled by a migration: the plain text is not
        // recoverable from its own sha256. What CAN recover it is a pass that
        // reads the item again, and this is where such a pass hands it back. So
        // an existing migration heals row by row as the source is re-walked,
        // instead of carrying a blank column for the life of the mapping.
        ...(record.naturalKey !== undefined && record.naturalKey !== ''
          ? { naturalKey: record.naturalKey }
          : {}),
        // The name heals the same way and for the same reason: every row
        // written before 2026-09-17 has none, no migration can invent one, and
        // a pass that reads the item again is the only thing that can. A caller
        // with nothing to say leaves the column alone rather than erasing a
        // name an earlier pass recorded.
        ...(record.displayName !== undefined && record.displayName !== ''
          ? { displayName: record.displayName }
          : {}),
        // A superseded row written again is a current name again (the export
        // policy was switched back), so the link to the row that took over
        // from it no longer says anything (0042 T8 (b)).
        supersededByNaturalKeyHash: null,
        supersededAt: null,
        ...(record.status === 'failed' ? {} : itsRunIsOver(record.sourceRef)),
        ...OF_ANOTHER_FILE,
        lastSyncedAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.item.tenantId, record.tenantId),
          eq(schemaPg.item.mappingId, record.mappingId),
          eq(schemaPg.item.naturalKeyHash, record.naturalKeyHash),
          eq(schemaPg.item.domain, record.itemType),
        ),
      )
      .returning();

    if (updated.length === 0) {
      throw new Error(
        `recordUpdate found no ${record.itemType} row for naturalKeyHash ` +
          `${record.naturalKeyHash}. This method never inserts — a caller that ` +
          'decided an item changed must already have recorded copying it.',
      );
    }

    return this.mapRowToRecord(updated[0]!);
  }

  /**
   * Record that an item could not be migrated.
   *
   * Insert-or-update rather than `recordIfAbsent`, because the SECOND failure
   * of the same item is the interesting one. `recordIfAbsent` no-ops on
   * conflict, so a permanently broken item would sit at `attempt_count = 1`
   * forever and look exactly like one that failed once and then succeeded.
   * Counting attempts is what lets the loop stop retrying and hand the item to
   * a person instead.
   *
   * UPDATE-then-INSERT rather than `ON CONFLICT DO UPDATE`, because the table's
   * unique constraint is on `(tenant_id, mapping_id, item_type, natural_key_hash)`
   * and `item_type` is a column the Drizzle schema does not model — it sits
   * alongside `domain` and always takes its default. There is therefore no
   * conflict target this can name, and naming the wrong one fails at runtime
   * with "no unique or exclusion constraint matching the ON CONFLICT
   * specification" (which is exactly how this was found: against a real
   * database, after typecheck and the in-memory fake had both passed).
   *
   * The insert still carries `onConflictDoNothing`, so two workers failing the
   * same item at once cannot produce two rows; the loser re-runs the update.
   */
  async recordFailure(
    record: LedgerRecord,
    error: string,
    options: {
      readonly park?: boolean;
      readonly side?: FailureSide;
      readonly category?: FailureCategory;
    } = {},
  ): Promise<LedgerRecord> {
    // DERIVED HERE, in the same statement that writes the prose, for the reason
    // `markFailed` gives at the domain level: a category computed anywhere the
    // message later travels to is a second derivation that can disagree with
    // the first. One call, both columns (migration 0049).
    //
    // `side` is what tells `source_refused` from `target_refused`, and it is
    // structural — the pass tags the closure that threw. No amount of matching
    // on the wording could do it: a 403 is a 403.
    //
    // `category` is the third input and the only first-hand one (workplan 0125
    // T4): what the THROW SITE said this was, when the thrower was our own code
    // and already knew. It is still one derivation in one place — `classifyFailure`
    // decides, here, with everything the pass could tell it — rather than a
    // caller writing a column.
    const category = classifyFailure(error, options.side, options.category);
    // THE COUNT COUNTS ATTEMPTS. Parking used to be written INTO it —
    // `GREATEST(count + 1, MAX_ITEM_ATTEMPTS)` — so an item parked on first
    // sight reported five attempts it never made, and a second park walked the
    // number past the ceiling where it counted nothing. Both were on the
    // owner's screen verbatim (2026-09-14). One increment, always.
    const attempts = sql`${schemaPg.item.attemptCount} + 1`;
    // `coalesce`: re-parking an already-parked row keeps the FIRST park time,
    // which is the one "waiting since" means. A Retry clears it, so a row
    // parked again after that gets the second park's time — also correct.
    const parked = sql`coalesce(${schemaPg.item.parkedAt}, now())`;
    const bump = () =>
      this.db
        .update(schemaPg.item)
        .set({
          // A new file under the name of one that moved away, whose first try this was (0058 T17): what
          // the row says is of the copy that was removed, its place in the new account too. Kept, the
          // next try wrote over that copy, found nothing there, and the file was never copied.
          ...OF_ANOTHER_FILE,
          targetRef: notOfTheirs(anew(schemaPg.item.targetRef, sql`'{"id": ""}'::jsonb`), sql`'{"id": ""}'::jsonb`),
          targetVersion: notOfTheirs(anew(schemaPg.item.targetVersion), sql`NULL`),
          sourceVersion: notOfTheirs(anew(schemaPg.item.sourceVersion), sql`${record.sourceVersion ?? null}::text`),
          contentHash: notOfTheirs(anew(schemaPg.item.contentHash, sql`''`), sql`${record.contentHash ?? ''}::text`),
          sizeBytes: notOfTheirs(anew(schemaPg.item.sizeBytes, sql`0`), sql`${record.sizeBytes ?? null}::bigint`),
          status: 'failed',
          attemptCount: attempts,
          ...(options.park ? { parkedAt: parked } : {}),
          lastError: error,
          lastErrorCategory: category,
          // Failing under a name makes it a current name again, as in
          // `recordUpdate` (0042 T8 (b)).
          supersededByNaturalKeyHash: null,
          supersededAt: null,
          updatedAt: sql`now()`,
          // Deliberately NOT content_hash or source_version: a failed attempt
          // wrote nothing, so both still describe what is actually on the
          // target. Overwriting them would make §20's checksum sampling
          // compare against content the target does not hold, and would tell
          // the next pass a failed update had landed.
          //
          // The IDENTIFIERS are different, and they repair here under exactly
          // the rules `recordUpdate` uses. Until 2026-09-13 this branch set
          // neither, which left one asymmetry with real consequences: a row
          // that SUCCEEDS on a re-walk heals, and a row that keeps FAILING
          // stays anonymous for ever — so the rows that most need a name were
          // the only ones that could never get one.
          //
          // Live on 2026-09-13: two contacts refused by Nextcloud's CardDAV
          // with a deterministic `TypeError`. Deterministic means every retry
          // failed identically, so they never once took the healing path, and
          // their `natural_key` was still `''` after five attempts. Naming
          // them meant reading Apache's log for the filename — for rows whose
          // whole purpose is to be acted on from the Failures screen.
          ...(record.collection !== undefined ? { collection: record.collection } : {}),
          // `''` counts as nothing to say rather than as a value, so a caller
          // round-tripping an unrepaired row cannot blank a key we already
          // hold. Same rule, same reason, as the repair path above.
          ...(record.naturalKey !== undefined && record.naturalKey !== ''
            ? { naturalKey: record.naturalKey }
            : {}),
          // And its name, by the same rule. This is the path that matters most
          // for it: a failure is the row somebody has to act on, and the two
          // contact 500s that prompted the name showed a UID on every screen
          // that could have identified them.
          ...(record.displayName !== undefined && record.displayName !== ''
            ? { displayName: record.displayName }
            : {}),
          // And the source's own handle, by the same rule (0042 T8 (b)). It is
          // how a failure left under a name the document no longer has is told
          // apart from one that belongs to a different object with that name;
          // a failed row used to record none.
          ...(record.sourceRef !== undefined && record.sourceRef !== ''
            ? { sourceRefHref: record.sourceRef }
            : {}),
        })
        .where(
          and(
            eq(schemaPg.item.tenantId, record.tenantId),
            eq(schemaPg.item.mappingId, record.mappingId),
            eq(schemaPg.item.naturalKeyHash, record.naturalKeyHash),
            eq(schemaPg.item.domain, record.itemType),
          ),
        )
        .returning();

    const bumped = await bump();
    if (bumped.length > 0) return this.mapRowToRecord(bumped[0]!);

    const rows = await this.db
      .insert(schemaPg.item)
      .values({
        id: sql`gen_random_uuid()`,
        tenantId: record.tenantId,
        mappingId: record.mappingId,
        domain: record.itemType,
        collection: record.collection ?? '',
        // Same as `recordIfAbsent` above, and it matters MORE here: this row is
        // a failure, and a failure somebody cannot identify is one they cannot
        // act on. Two contact 500s on the live deployment were unidentifiable
        // on screen for exactly this reason.
        naturalKey: record.naturalKey ?? '',
        // The name a PERSON calls it (migration 0050), beside the key and never
        // instead of it. `null` rather than `''` because this column is
        // nullable and NULL is the honest value for a domain that has no name
        // to give: a file, whose key IS its name, and mail, whose Subject this
        // code cannot yet decode.
        displayName: record.displayName ?? null,
        naturalKeyHash: record.naturalKeyHash,
        contentHash: record.contentHash,
        sizeBytes: record.sizeBytes !== undefined ? BigInt(record.sizeBytes) : null,
        status: 'failed',
        targetRef: targetRefOf(record),
        sourceRefHref: record.sourceRef !== undefined && record.sourceRef !== '' ? record.sourceRef : null,
        // A further place of an item that could not be copied is one all the same.
        placeOf: record.placeOf ?? null,
        sourceVersion: record.sourceVersion ?? null,
        // No `target_version`, deliberately, and for the same reason this path
        // leaves content_hash alone on an existing row: a failed attempt wrote
        // nothing, so there is no version of ours on the target to remember.
        // One attempt, because one attempt is what happened. Parking is the
        // column beside it, not a number written into this one.
        attemptCount: 1,
        ...(options.park ? { parkedAt: sql`now()` } : {}),
        lastError: error,
        lastErrorCategory: category,
        firstSeenAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .onConflictDoNothing()
      .returning();

    if (rows.length > 0) return this.mapRowToRecord(rows[0]!);

    // Lost the race with a concurrent worker that inserted first. Its row is
    // there now, so the attempt this call represents still has to be counted.
    const raced = await bump();
    if (raced.length === 0) {
      throw new Error(
        `recordFailure could neither insert nor update the ${record.itemType} row for ` +
          `naturalKeyHash ${record.naturalKeyHash}`,
      );
    }
    return this.mapRowToRecord(raced[0]!);
  }

  async placedItems(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): ReturnType<Ledger['placedItems']> {
    const rows = await this.db
      .select({
        naturalKeyHash: schemaPg.item.naturalKeyHash,
        contentHash: ITS_FINGERPRINT,
        collection: schemaPg.item.collection,
        status: schemaPg.item.status,
        movedToCollection: schemaPg.item.movedToCollection,
        movedToNaturalKeyHash: schemaPg.item.movedToNaturalKeyHash,
        movedByIdentity: schemaPg.item.movedByIdentity,
        moveAcknowledgedAt: schemaPg.item.moveAcknowledgedAt,
        absentPasses: schemaPg.item.absentPasses,
        deletionAcknowledgedAt: schemaPg.item.deletionAcknowledgedAt,
        deletionAppliedAt: schemaPg.item.deletionAppliedAt,
        supersededByNaturalKeyHash: schemaPg.item.supersededByNaturalKeyHash,
        sourceRefHref: schemaPg.item.sourceRefHref,
      })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          // Only items we actually placed. A `failed` row is not on the target,
          // so its absence from a later listing says nothing about a move.
          ne(schemaPg.item.status, 'failed'),
          ne(schemaPg.item.status, 'left_behind'),
          // Never placed either: a failure under a name the document no longer
          // has (0042 T8 (b)). Left in, it would be counted absent every pass
          // and reported as a deletion of something that was never copied.
          ne(schemaPg.item.status, 'superseded'),
          // `''` is "collection never recorded", which is every row written
          // before the column was populated. Such a row cannot say where the
          // item came from, so it can neither move nor go missing as far as
          // this query is concerned — and including it would report a whole
          // legacy corpus as vanished on the first full scan after upgrading.
          ne(schemaPg.item.collection, ''),
        ),
      );
    return rows.map((r) => ({
      naturalKeyHash: r.naturalKeyHash,
      contentHash: r.contentHash,
      collection: r.collection,
      status: r.status as LedgerRecord['status'],
      ...(r.movedToCollection ? { movedToCollection: r.movedToCollection } : {}),
      ...(r.movedByIdentity ? { movedByIdentity: true } : {}),
      // Carried so a remembered RELOCATION can be re-reported with the key it
      // went to on later passes, when the arrival is no longer new and there is
      // nothing left to correlate against (ADR-0030).
      ...(r.movedToNaturalKeyHash ? { movedToNaturalKeyHash: r.movedToNaturalKeyHash } : {}),
      ...(r.moveAcknowledgedAt
        ? {
            moveAcknowledgedAt:
              r.moveAcknowledgedAt instanceof Date
                ? r.moveAcknowledgedAt.toISOString()
                : String(r.moveAcknowledgedAt),
          }
        : {}),
      absentPasses: r.absentPasses,
      ...(r.deletionAcknowledgedAt
        ? {
            deletionAcknowledgedAt:
              r.deletionAcknowledgedAt instanceof Date
                ? r.deletionAcknowledgedAt.toISOString()
                : String(r.deletionAcknowledgedAt),
          }
        : {}),
      ...(r.deletionAppliedAt
        ? {
            deletionAppliedAt:
              r.deletionAppliedAt instanceof Date
                ? r.deletionAppliedAt.toISOString()
                : String(r.deletionAppliedAt),
          }
        : {}),
      // An earlier export's mark (0042 T8 (b), second half), so the detector
      // leaves it alone.
      ...(r.supersededByNaturalKeyHash
        ? { supersededByNaturalKeyHash: r.supersededByNaturalKeyHash }
        : {}),
      // The source's own handle — a Drive file's id — which a renamed Google
      // document is paired by (0042 T10). Absent where none was recorded.
      ...(r.sourceRefHref ? { sourceRef: r.sourceRefHref } : {}),
    }));
  }

  async namesToAskAbout(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, most: number, after?: string): Promise<ReadonlyArray<LedgerRecord>> {
    const { item } = schemaPg;
    const of = and(eq(item.tenantId, tenantId), eq(item.mappingId, mappingId), eq(item.domain, domain));
    const inOrder = [...(after === undefined ? [] : [sql`${item.collection} <= ${after}`]), asc(item.collection), asc(item.naturalKey)];
    const notLookedAt = this.db.select({ id: item.id }).from(item).where(and(of, NOBODY_LOOKED_AT_IT)).orderBy(...inOrder).limit(most);
    const rows = await this.db
      .select()
      .from(item)
      .where(or(and(of, IS_MISSED_FOR_ITS_NAME), and(of, inArray(item.id, notLookedAt))))
      .orderBy(...inOrder);
    return rows.map((row) => this.mapRowToRecord(row));
  }

  async recordNameTaken(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    taken: string | false | null,
  ): Promise<void> {
    const { item } = schemaPg;
    await this.db
      .update(schemaPg.item)
      .set({ targetRef: sql`${item.targetRef} || ${JSON.stringify({ taken })}::jsonb`, updatedAt: sql`now()` })
      .where(
        and(
          eq(item.tenantId, tenantId),
          eq(item.mappingId, mappingId),
          eq(item.domain, domain),
          eq(item.naturalKeyHash, naturalKeyHash),
          // Of a copy of ours there is nothing of the kind to say.
          eq(item.status, 'adopted'),
        ),
      );
  }

  /** Not `updated_at`: nothing came of it, in the old account or in the new one. */
  async recordSentAts(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    sent: ReadonlyArray<{ readonly naturalKeyHash: string; readonly sentAt: number }>,
  ): Promise<void> {
    const { item } = schemaPg;
    for (let from = 0; from < sent.length; from += WRITTEN_AT_ONCE) {
      const some = sent.slice(from, from + WRITTEN_AT_ONCE);
      const said = sql.join(some.map(({ naturalKeyHash, sentAt }) => sql`(${naturalKeyHash}::text, ${sentAt}::bigint)`), sql`, `);
      await this.db
        .update(schemaPg.item)
        .set({ targetRef: sql`${item.targetRef} || (SELECT jsonb_build_object('sent', said.sent) FROM (VALUES ${said}) AS said(key, sent) WHERE said.key = ${item.naturalKeyHash} LIMIT 1)` })
        .where(
          and(
            eq(item.tenantId, tenantId),
            eq(item.mappingId, mappingId),
            eq(item.domain, domain),
            inArray(item.naturalKeyHash, some.map(({ naturalKeyHash }) => naturalKeyHash)),
          ),
        );
    }
  }

  async countAdoptedByDomain(
    tenantId: TenantId,
    mappingId: MappingId,
  ): Promise<Readonly<Partial<Record<DiscoveryDomain, number>>>> {
    // The ONE status, and both of the things that wear it — see the port.
    return this.countByDomain(tenantId, mappingId, eq(schemaPg.item.status, 'adopted'));
  }

  async countLeftBehindByDomain(
    tenantId: TenantId,
    mappingId: MappingId,
  ): Promise<Readonly<Partial<Record<DiscoveryDomain, number>>>> {
    return this.countByDomain(tenantId, mappingId, IS_LEFT_BEHIND);
  }

  async listNotCopied(
    tenantId: TenantId,
    mappingId: MappingId,
    options: { readonly statuses: ReadonlyArray<NotCopiedStatus>; readonly perReason: number },
  ): Promise<ReadonlyArray<NotCopied>> {
    if (options.statuses.length === 0) return [];
    // COUNTED AND NUMBERED IN ONE READ. A decision over a whole group leaves
    // thousands of items behind at once, and the report names the first of
    // each reason: the database counts them all and hands over only those.
    const item = schemaPg.item;
    // No reason on the row, and one a newer build wrote, are one reason to
    // this build: not known.
    const reason = sql<NotCopiedReason>`case when ${IS_MISSED_FOR_ITS_NAME} then 'name_taken' when ${inArray(item.lastErrorCategory, [...FAILURE_CATEGORIES])} then ${item.lastErrorCategory} else 'unknown' end`;
    const ofOneReason = sql`partition by ${item.domain}, ${reason}`;
    const numbered = this.db
      .select({
        ...getTableColumns(item),
        reason: reason.as('reason'),
        ofThisReason: sql`count(*) over (${ofOneReason})`.mapWith(Number).as('of_this_reason'),
        place: sql`row_number() over (${ofOneReason} order by coalesce(nullif(${item.displayName}, ''), ${item.naturalKey}), ${item.id})`
          .mapWith(Number)
          .as('place_in_reason'),
      })
      .from(item)
      .where(
        and(
          eq(item.tenantId, tenantId),
          eq(item.mappingId, mappingId),
          or(
            inArray(item.status, options.statuses.filter((status) => status !== 'name_taken')),
            ...(options.statuses.includes('name_taken') ? [IS_MISSED_FOR_ITS_NAME] : []),
          ),
          HAS_ITS_NAME,
        ),
      )
      .as('numbered');
    const rows = await this.db
      .select()
      .from(numbered)
      .where(lte(numbered.place, options.perReason))
      .orderBy(asc(numbered.domain), desc(numbered.ofThisReason), asc(numbered.reason), asc(numbered.place));

    const groups = new Map<string, { domain: DiscoveryDomain; category: NotCopiedReason; count: number; items: ItemFailure[] }>();
    for (const row of rows) {
      const key = `${row.domain} ${row.reason}`;
      const group = groups.get(key);
      if (group) group.items.push(failureOf(row));
      else {
        groups.set(key, {
          domain: row.domain as DiscoveryDomain,
          category: row.reason,
          count: row.ofThisReason,
          items: [failureOf(row)],
        });
      }
    }
    return [...groups.values()];
  }

  private async countByDomain(
    tenantId: TenantId,
    mappingId: MappingId,
    which: SQL,
  ): Promise<Readonly<Partial<Record<DiscoveryDomain, number>>>> {
    // GROUPED, not five queries: the migration page asks for every domain at
    // once and a per-domain call would put five round trips on a page load
    // that already makes two.
    const rows = await this.db
      .select({
        domain: schemaPg.item.domain,
        count: sql`count(*)`.mapWith(Number),
      })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          which,
        ),
      )
      .groupBy(schemaPg.item.domain);
    const counts: Partial<Record<DiscoveryDomain, number>> = {};
    for (const r of rows) {
      // A zero cannot come out of `count(*)` with a GROUP BY — a domain with no
      // such rows produces no row here at all, which is exactly the absence
      // the caller needs to tell from a counted zero.
      counts[r.domain as DiscoveryDomain] = r.count;
    }
    return counts;
  }

  async listFailures(
    tenantId: TenantId,
    mappingId: MappingId,
    domain?: DiscoveryDomain,
  ): Promise<ItemFailure[]> {
    const where = [
      eq(schemaPg.item.tenantId, tenantId),
      eq(schemaPg.item.mappingId, mappingId),
      eq(schemaPg.item.status, 'failed'),
    ];
    if (domain) where.push(eq(schemaPg.item.domain, domain));

    const rows = await this.db
      .select()
      .from(schemaPg.item)
      .where(and(...where))
      .orderBy(desc(schemaPg.item.updatedAt));

    return rows.map(failureOf);
  }

  /**
   * Apply an owner decision to one failed item.
   *
   * Scoped to `status = 'failed'` on purpose: an item that has since succeeded,
   * or that someone else already accepted, must not be reopened by a stale
   * button click. Returns false in that case rather than reporting a decision
   * that did not apply.
   */
  async resolveFailure(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHash: string,
    action: FailureAction,
  ): Promise<boolean> {
    const rows = await this.db
      .update(schemaPg.item)
      .set(
        action === 'accept'
          ? // Terminal. The error stays on the row: the audit trail for a
            // decision is worthless without the reason it was made.
            { status: 'left_behind' as const, updatedAt: sql`now()` }
          : // Still 'failed' — the item has not succeeded, it has merely become
            // eligible again. Zeroing the count AND clearing the park is the
            // whole of "retry": a parked row left parked would be skipped by
            // the next pass however low its count went.
            { attemptCount: 0, parkedAt: null, updatedAt: sql`now()` },
      )
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          eq(schemaPg.item.status, 'failed'),
        ),
      )
      .returning();

    return rows.length > 0;
  }

  /**
   * The same decision over a GROUP, and the count it actually changed.
   *
   * Scoped to `status = 'failed'` exactly as `resolveFailure` is, and for the
   * same reason: an item that has since succeeded, or that somebody already
   * accepted, must not be reopened by a bulk press either.
   */
  async resolveFailureGroup(
    tenantId: TenantId,
    mappingId: MappingId,
    action: FailureAction,
    match: {
      readonly domain?: DiscoveryDomain;
      readonly category?: FailureCategory;
      readonly errorContains?: string;
      readonly naturalKeyHashes?: readonly string[];
    },
  ): Promise<number> {
    const rows = await this.db
      .update(schemaPg.item)
      .set(
        action === 'accept'
          ? { status: 'left_behind' as const, updatedAt: sql`now()` }
          : { attemptCount: 0, parkedAt: null, updatedAt: sql`now()` },
      )
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.status, 'failed'),
          ...(match.domain ? [eq(schemaPg.item.domain, match.domain)] : []),
          ...(match.naturalKeyHashes ? [inArray(schemaPg.item.naturalKeyHash, [...match.naturalKeyHashes])] : []),
          // EXACT, and only against a recorded value. `last_error_category` is
          // NULL on every row written before migration 0049, and SQL equality
          // never matches NULL — so an uncategorised row is reached by no
          // category press, which is what the screen's own grouping relies on
          // to keep its count honest.
          ...(match.category ? [eq(schemaPg.item.lastErrorCategory, match.category)] : []),
          ...(match.errorContains
            ? [
                // LITERAL, NOT A PATTERN. `%` and `_` are LIKE's own wildcards,
                // and an error substring is ordinary text that may contain
                // them — `(50%).pdf` came out of a real filename. Unescaped,
                // `50%` matches "50" followed by anything, which on a bulk
                // retry is the difference between the group somebody chose and
                // most of the queue. The escape character is declared rather
                // than assumed: Postgres defaults to backslash, but saying so
                // costs nothing and survives a `standard_conforming_strings`
                // argument nobody wants to have.
                sql`${schemaPg.item.lastError} LIKE ${'%' + likeLiteral(match.errorContains) + '%'} ESCAPE '\\'`,
              ]
            : []),
        ),
      )
      .returning();

    return rows.length;
  }

  async recordAuditEvent(
    tenantId: TenantId,
    event: {
      readonly actor: string;
      readonly action: string;
      readonly entity?: string;
      readonly detail?: Record<string, unknown>;
    },
  ): Promise<void> {
    const [row] = await this.db
      .insert(schemaPg.auditLog)
      .values({
        tenantId,
        actor: event.actor,
        action: event.action,
        ...(event.entity ? { entity: event.entity } : {}),
        ...(event.detail ? { detail: event.detail } : {}),
      })
      .returning({
        id: schemaPg.auditLog.id,
        // To the microsecond, as the log page and the export's download read
        // it, so a line and the row it came from carry the same time.
        at: sql<string>`to_char(${schemaPg.auditLog.at} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      });
    // The same event as one line for a collector (0129 T4), once the
    // transaction it was written in has committed (`afterCommit`: a rolled-back
    // event prints nothing), and never waited for (`exportAuditEvent`).
    if (row) {
      const exported = {
        id: row.id,
        at: row.at,
        tenantId,
        actor: event.actor,
        action: event.action,
        ...(event.entity ? { entity: event.entity } : {}),
        ...(event.detail ? { detail: event.detail } : {}),
      };
      afterCommit(() => exportAuditEvent(exported));
    }
  }

  async countAuditEvents(
    tenantId: TenantId,
    filter: {
      readonly actor: string;
      readonly action: string;
      readonly since: string;
      readonly mappingId?: string;
    },
  ): Promise<number> {
    const rows = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(schemaPg.auditLog)
      .where(
        and(
          eq(schemaPg.auditLog.tenantId, tenantId),
          eq(schemaPg.auditLog.actor, filter.actor),
          eq(schemaPg.auditLog.action, filter.action),
          sql`${schemaPg.auditLog.at} >= ${filter.since}`,
          ...(filter.mappingId
            ? [sql`${schemaPg.auditLog.detail} ->> 'mappingId' = ${filter.mappingId}`]
            : []),
        ),
      );
    return rows[0]?.n ?? 0;
  }

  async latestAuditEventAt(
    tenantId: TenantId,
    filter: {
      readonly actor?: string;
      readonly action: string;
      readonly mappingId?: string;
      readonly subject?: string;
      readonly resend?: true;
    },
  ): Promise<string | undefined> {
    const rows = await this.db
      .select({ at: schemaPg.auditLog.at })
      .from(schemaPg.auditLog)
      .where(
        and(
          eq(schemaPg.auditLog.tenantId, tenantId),
          ...(filter.actor !== undefined ? [eq(schemaPg.auditLog.actor, filter.actor)] : []),
          eq(schemaPg.auditLog.action, filter.action),
          // The mapping lives in the JSON detail, where recordAuditEvent puts it.
          ...(filter.mappingId !== undefined
            ? [sql`${schemaPg.auditLog.detail} ->> 'mappingId' = ${filter.mappingId}`]
            : []),
          // A row listing no subjects was pressed for the whole migration.
          ...(filter.subject !== undefined
            ? [
                sql`(${schemaPg.auditLog.detail} -> 'subjects' IS NULL OR ${schemaPg.auditLog.detail} -> 'subjects' @> ${JSON.stringify([filter.subject])}::jsonb)`,
              ]
            : []),
          ...(filter.resend === true ? [sql`${schemaPg.auditLog.detail} ->> 'resend' = 'true'`] : []),
        ),
      )
      .orderBy(desc(schemaPg.auditLog.at))
      .limit(1);
    return rows[0]?.at.toISOString();
  }

  async latestAuditEvent(
    tenantId: TenantId,
    filter: { readonly action: string; readonly mappingId: string },
  ): Promise<{ readonly at: string; readonly detail: Readonly<Record<string, unknown>> } | undefined> {
    const [row] = await this.db
      .select({ at: schemaPg.auditLog.at, detail: schemaPg.auditLog.detail })
      .from(schemaPg.auditLog)
      .where(
        and(
          eq(schemaPg.auditLog.tenantId, tenantId),
          eq(schemaPg.auditLog.action, filter.action),
          // Where recordAuditEvent puts it, as above.
          sql`${schemaPg.auditLog.detail} ->> 'mappingId' = ${filter.mappingId}`,
        ),
      )
      .orderBy(desc(schemaPg.auditLog.at))
      .limit(1);
    return row && { at: row.at.toISOString(), detail: row.detail as Record<string, unknown> };
  }

  async upsertShareGrants(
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
      readonly itemKey?: string;
      readonly parentKey?: string;
      readonly isContainer?: boolean;
    }>,
    replaced: readonly string[] = [],
    notCopied: readonly string[] = [],
  ): Promise<number> {
    // THE MIGRATION FIRST, AND HELD (workplan 0139 T6; privacy §4.6 and §9,
    // privacy-sharing-list (b)). `share_grant.mapping_id` has no foreign key
    // (migration 0016), and deleting a migration deletes its list in the
    // delete's transaction, which can only take the rows that exist when it
    // runs. A rescan scans for seconds or minutes before it gets here, so the
    // migration may be gone by now, and rows written for it would stay until
    // the organisation's erasure. So: no migration in this organisation, no
    // list. `FOR KEY SHARE` holds the row until the caller's transaction ends:
    // a delete that arrives meanwhile waits for this list to commit, and its
    // next statement then sees the list and takes it; a delete that came first
    // leaves no row to hold. Held in the caller's transaction, so called
    // outside one (the appliance, which never deletes a migration) it is only
    // the existence check.
    const [migration] = await this.db
      .select({ id: schemaPg.mailboxMapping.id })
      .from(schemaPg.mailboxMapping)
      .where(and(eq(schemaPg.mailboxMapping.id, mappingId), eq(schemaPg.mailboxMapping.tenantId, tenantId)))
      .for('key share');
    if (!migration) throw new ShareListWithoutMigration(mappingId);
    const { shareGrant } = schemaPg;
    const ofThisMigration = and(eq(shareGrant.tenantId, tenantId), eq(shareGrant.mappingId, mappingId));
    let created = 0;
    // Whether a kind has switched is asked here, and once more below: a reading takes minutes.
    const hadSwitched = grants.length === 0 ? () => false : await readShareGate(this.db, tenantId, mappingId);
    const brought = new Set(grants.map((g) => g.grantHash));
    for (const g of grants) {
      if (g.itemKey !== undefined) {
        // THE SAME RIGHT OF THE SAME PERSON ON THE SAME THING IS THE SAME ROW, a settled one first, for that is the one to keep. What a row is
        // known by has the name in it, and what we say behind a right's word (`fileRole`). An earlier release said nothing there.
        const saidNothing = g.role.replace(/ \([^()]*\)$/, '');
        const same = (
          await this.db
            .select({ id: shareGrant.id, role: shareGrant.role, raw: shareGrant.raw, grantHash: shareGrant.grantHash, state: shareGrant.state })
            .from(shareGrant)
            .where(
              and(
                ofThisMigration,
                eq(shareGrant.subject, g.subject),
                eq(shareGrant.itemKey, g.itemKey),
                g.grantee ? eq(shareGrant.grantee, g.grantee) : isNull(shareGrant.grantee),
                eq(shareGrant.viaLink, g.viaLink),
              ),
            )
            .orderBy(sql`(${shareGrant.state} = 'open')`, desc(shareGrant.scannedAt))
        ).filter(({ role }) => rightOfWhom(role) === rightOfWhom(g.role) || role === saidNothing);
        const isThere = same.some(({ grantHash }) => grantHash === g.grantHash);
        // AFTER THE SWITCH IT STAYS AS IT WAS. People clear out the old account then, and what it says no longer describes what was copied. A
        // folder was marked as shared in part, for something in it that this person could not open. That is thrown away, the mark goes,
        // and a press would give them the folder with its copy still in it. And a folder that is put away in another one has its copy
        // where it was. Only a bare name of an earlier release gets its path, for without that nothing can be pressed.
        if (!isThere && hadSwitched(g.subject) && same.some(({ raw }) => !hasABareName(raw))) {
          await this.db.update(schemaPg.shareGrant).set({ scannedAt: new Date() }).where(inArray(shareGrant.id, same.map(({ id }) => id)));
          if (same.some(({ state }) => state === 'open')) created += 1;
          continue;
        }
        // BEFORE IT, IT GETS THE NAME THAT THE THING HAS NOW. A renamed file came back as a new row, and a share that somebody had settled came
        // back open.
        const asItWasCalled = isThere ? undefined : same.find(({ grantHash }) => !brought.has(grantHash));
        if (asItWasCalled) {
          await this.db
            .update(schemaPg.shareGrant)
            .set({ grantHash: g.grantHash, onLabel: g.onLabel, role: g.role })
            .where(eq(shareGrant.id, asItWasCalled.id));
        }
      }
      // Insert-or-touch, one grant at a time: identity is the hash, and a
      // known row refreshes what this reading says of it — a decision is never
      // reset by a rescan (ADR-0032). Row counts are small (the scan itself is capped),
      // so per-row statements beat a values() batch that would need the
      // "which were new" answer teased back out of it.
      const inserted = await this.db
        .insert(schemaPg.shareGrant)
        .values({
          tenantId,
          mappingId,
          grantHash: g.grantHash,
          subject: g.subject,
          onLabel: g.onLabel,
          ...(g.grantee ? { grantee: g.grantee } : {}),
          role: g.role,
          viaLink: g.viaLink,
          raw: g.raw,
          verdict: g.verdict,
          verdictTarget: g.verdictTarget,
          // Absent stays NULL rather than becoming a value: a source that
          // could not place this row must not be recorded as having placed it
          // at the root (workplan 0123 T4).
          ...(g.itemKey !== undefined ? { itemKey: g.itemKey } : {}),
          ...(g.parentKey !== undefined ? { parentKey: g.parentKey } : {}),
          ...(g.isContainer !== undefined ? { isContainer: g.isContainer } : {}),
        })
        .onConflictDoUpdate({
          target: [
            schemaPg.shareGrant.tenantId,
            schemaPg.shareGrant.mappingId,
            schemaPg.shareGrant.grantHash,
          ],
          // Placement is refreshed on a rescan, and that is NOT the thing
          // ADR-0032 forbids resetting. A decision is an owner's answer and is
          // never touched here; where a file SITS is a fact about the source
          // that changes when somebody drags it into another folder, and a
          // queue still grouping it under last week's folder would be wrong on
          // screen. `state`, `decidedBy` and `decidedAt` are untouched, which
          // is what "a rescan never reopens a settled row" means.
          //
          // `raw` likewise (workplan 0006 §AD): the source's words as last
          // read, a fact and not a decision. It was written once, so a link's
          // key a scan used to keep stayed in a row stored before the scans
          // left it out; a rescan now takes it out. No migration rewrites the
          // old rows.
          //
          // And what the table says of a row nobody has settled (workplan 0171
          // T7). A calendar's row was a person's to do until there was a share
          // for one, and would stay so for ever. A settled row keeps what it
          // was settled under.
          set: {
            scannedAt: new Date(),
            verdict: sql`CASE WHEN ${schemaPg.shareGrant.state} = 'open' THEN excluded.verdict ELSE ${schemaPg.shareGrant.verdict} END`,
            verdictTarget: sql`CASE WHEN ${schemaPg.shareGrant.state} = 'open' THEN excluded.verdict_target ELSE ${schemaPg.shareGrant.verdictTarget} END`,
            raw: g.raw,
            itemKey: g.itemKey ?? null,
            parentKey: g.parentKey ?? null,
            isContainer: g.isContainer ?? null,
          },
        })
        .returning({ state: schemaPg.shareGrant.state, decidedAt: schemaPg.shareGrant.decidedAt });
      if (inserted[0] && inserted[0].state === 'open' && inserted[0].decidedAt === null) {
        // Both fresh inserts and touched still-open rows look like this; the
        // caller only uses the count for narration, so "new or still waiting"
        // is the honest number to give it.
        created += 1;
      }
    }
    // What this reading did not bring any more, of the kinds that it is the whole of. Whether such a kind has switched is
    // asked here and now: a reading takes minutes, and after the switch nothing goes for not being there any more.
    const hasSwitched = replaced.length === 0 ? () => false : await readShareGate(this.db, tenantId, mappingId);
    const goes = [...notCopied, ...replaced.filter((subject) => !hasSwitched(subject))];
    if (goes.length > 0) {
      await this.db.delete(shareGrant).where(
        and(
          ofThisMigration,
          eq(shareGrant.state, 'open'),
          inArray(shareGrant.subject, goes),
          ...(grants.length === 0 ? [] : [notInArray(shareGrant.grantHash, grants.map((g) => g.grantHash))]),
        ),
      );
    }
    return created;
  }

  async listSetupSteps(
    tenantId: TenantId,
    side: 'source' | 'target',
    provider: string,
  ): Promise<ReadonlyArray<SetupStepRow>> {
    const rows = await this.db
      .select()
      .from(schemaPg.setupStep)
      .where(
        and(
          eq(schemaPg.setupStep.tenantId, tenantId),
          eq(schemaPg.setupStep.side, side),
          eq(schemaPg.setupStep.provider, provider),
        ),
      );
    return rows.map((r) => ({
      id: r.id,
      side: r.side,
      provider: r.provider,
      stepKey: r.stepKey,
      state: r.state,
      ...(r.decidedBy ? { decidedBy: r.decidedBy } : {}),
      ...(r.decidedAt ? { decidedAt: r.decidedAt.toISOString() } : {}),
    }));
  }

  async setSetupStepState(
    tenantId: TenantId,
    side: 'source' | 'target',
    provider: string,
    stepKey: string,
    decision: { readonly state: 'open' | 'done' | 'skipped'; readonly decidedBy: string },
  ): Promise<SetupStepRow> {
    // Back to `open` clears the decider: an open step is by definition one
    // nobody has answered, and the table's CHECK enforces exactly that pairing.
    const settled = decision.state !== 'open';
    const values = {
      state: decision.state,
      decidedBy: settled ? decision.decidedBy : null,
      decidedAt: settled ? new Date() : null,
    };
    const [row] = await this.db
      .insert(schemaPg.setupStep)
      .values({ tenantId, side, provider, stepKey, ...values })
      .onConflictDoUpdate({
        target: [
          schemaPg.setupStep.tenantId,
          schemaPg.setupStep.side,
          schemaPg.setupStep.provider,
          schemaPg.setupStep.stepKey,
        ],
        set: values,
      })
      .returning();
    const saved = row!;
    return {
      id: saved.id,
      side: saved.side,
      provider: saved.provider,
      stepKey: saved.stepKey,
      state: saved.state,
      ...(saved.decidedBy ? { decidedBy: saved.decidedBy } : {}),
      ...(saved.decidedAt ? { decidedAt: saved.decidedAt.toISOString() } : {}),
    };
  }

  /**
   * The organisation's confirmed address changes, by old key (ADR-0055;
   * workplan 0168 T2): what a pass applies to contacts and calendars (T4).
   *
   * By the statement's own tenant, beside row security, for the reason
   * `namesOfKeys` gives: the appliance's ledger runs outside `withTenant`, so
   * on its connection this filter is what keeps another organisation's rows
   * out. A failed read throws: an empty table and an unreadable one are not
   * the same answer (hard rule 9).
   */
  async listConfirmedAddressChanges(tenantId: TenantId): Promise<ReadonlyArray<ConfirmedAddressChangeRow>> {
    const rows = await this.db
      .select({
        oldKey: schemaPg.addressChange.oldKey,
        oldAddress: schemaPg.addressChange.oldAddress,
        newAddress: schemaPg.addressChange.newAddress,
      })
      .from(schemaPg.addressChange)
      .where(and(eq(schemaPg.addressChange.tenantId, tenantId), eq(schemaPg.addressChange.state, 'confirmed')))
      .orderBy(schemaPg.addressChange.oldKey);
    return rows.map((r) => ({ oldKey: r.oldKey, oldAddress: r.oldAddress, newAddress: r.newAddress }));
  }

  /**
   * The source version of an unchanged copy whose row had none (the loop's
   * `record-version`). This column and `updated_at`, nothing else: nothing
   * was written to the target, and `recordUpdate`'s `last_synced_at = now()`
   * read to the usage meter as another copy of the item, in this month, at
   * its whole size (workplan 0168, found on the way).
   */
  async recordSourceVersion(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    sourceVersion: string,
  ): Promise<void> {
    await this.db
      .update(schemaPg.item)
      .set({ sourceVersion, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
        ),
      );
  }

  /** The source's handle of a copy's item as it is now, and nothing else (`Ledger.recordSourceRef`). */
  async recordSourceRef(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    sourceRef: string | null,
  ): Promise<void> {
    await this.db
      .update(schemaPg.item)
      .set({ sourceRefHref: sourceRef, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
        ),
      );
  }

  /**
   * The change one copy waits for, or null to clear it (workplan 0168 S3).
   * This column, `address_left_at` with it (0075), and `updated_at`, nothing
   * else: `last_synced_at` is when a copy was last WRITTEN to the target,
   * which the billing meter reads, and nothing was.
   */
  async markAddressChangeDue(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    due: string | null,
    left?: boolean,
  ): Promise<void> {
    // Left after the switch (0075; ADR-0055 decision 6): kept from the pass
    // that first left it, cleared whenever the copy is not left, or nothing
    // is due.
    const leftAt = due !== null && left === true ? sql`coalesce(${schemaPg.item.addressLeftAt}, now())` : null;
    await this.db
      .update(schemaPg.item)
      .set({ addressDigestDue: due, addressLeftAt: leftAt, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
        ),
      );
  }

  /**
   * One data type's copies, counted against the address table (workplan 0168
   * S5): those that carry a change, and those that wait for one, with or
   * without a strong version to guard its write. Over every copy we wrote and
   * stand behind, whatever the last pass listed. By the statement's own
   * tenant, beside row security, as `listConfirmedAddressChanges`.
   */
  async countAddressChanges(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<AddressChangesCounted> {
    const due = sql`(${schemaPg.item.addressDigestDue} IS NOT NULL AND ${schemaPg.item.addressDigestDue} IS DISTINCT FROM coalesce(${schemaPg.item.addressDigest}, ${ADDRESS_DIGEST_OF_NO_CHANGE}))`;
    const guarded = sql`(${schemaPg.item.targetVersion} IS NOT NULL AND ${schemaPg.item.targetVersion} <> '' AND ${schemaPg.item.targetVersion} NOT LIKE 'W/%')`;
    const [row] = await this.db
      .select({
        changed: sql`count(*) FILTER (WHERE ${schemaPg.item.addressDigest} IS NOT NULL AND NOT ${due})`.mapWith(Number),
        // Left after the switch first (0075; ADR-0055 decision 6): neither
        // waiting nor unguarded, whatever its version.
        waiting: sql`count(*) FILTER (WHERE ${due} AND ${schemaPg.item.addressLeftAt} IS NULL AND ${guarded})`.mapWith(Number),
        unguarded: sql`count(*) FILTER (WHERE ${due} AND ${schemaPg.item.addressLeftAt} IS NULL AND NOT ${guarded})`.mapWith(Number),
        left: sql`count(*) FILTER (WHERE ${due} AND ${schemaPg.item.addressLeftAt} IS NOT NULL)`.mapWith(Number),
      })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          inArray(schemaPg.item.status, ['copied', 'updated', 'deleted_source']),
          or(isNotNull(schemaPg.item.addressDigest), isNotNull(schemaPg.item.addressDigestDue)),
        ),
      );
    return {
      changed: row?.changed ?? 0,
      waiting: row?.waiting ?? 0,
      unguarded: row?.unguarded ?? 0,
      left: row?.left ?? 0,
    };
  }

  async listShareGrants(
    tenantId: TenantId,
    mappingId: MappingId,
  ): Promise<ReadonlyArray<ShareGrantRow>> {
    const rows = await this.db
      .select()
      .from(schemaPg.shareGrant)
      .where(
        and(
          eq(schemaPg.shareGrant.tenantId, tenantId),
          eq(schemaPg.shareGrant.mappingId, mappingId),
        ),
      )
      // Checklist order: what still needs a decision first, then by what it
      // is on, so the same file's grants sit together.
      .orderBy(
        sql`CASE WHEN ${schemaPg.shareGrant.state} = 'open' THEN 0 ELSE 1 END`,
        schemaPg.shareGrant.onLabel,
        schemaPg.shareGrant.role,
      );
    return rows.map((r) => ({
      id: r.id,
      grantHash: r.grantHash,
      subject: r.subject,
      onLabel: r.onLabel,
      ...(r.grantee ? { grantee: r.grantee } : {}),
      role: r.role,
      viaLink: r.viaLink,
      raw: r.raw,
      verdict: r.verdict,
      verdictTarget: r.verdictTarget,
      state: r.state,
      ...(r.stateReason ? { stateReason: r.stateReason } : {}),
      ...(r.decidedBy ? { decidedBy: r.decidedBy } : {}),
      ...(r.decidedAt ? { decidedAt: r.decidedAt.toISOString() } : {}),
      scannedAt: r.scannedAt.toISOString(),
      // `!= null` and not truthiness: `isContainer: false` is a source SAYING
      // "not a folder", which is a different answer from NULL's "did not say"
      // and the whole reason migration 0053 left the column nullable.
      ...(r.itemKey != null ? { itemKey: r.itemKey } : {}),
      ...(r.parentKey != null ? { parentKey: r.parentKey } : {}),
      ...(r.isContainer != null ? { isContainer: r.isContainer } : {}),
    }));
  }

  async decideShareGrant(
    tenantId: TenantId,
    mappingId: MappingId,
    grantId: string,
    decision: {
      readonly state: 'applied' | 'done_manual' | 'skipped';
      readonly decidedBy: string;
      readonly reason?: string;
    },
  ): Promise<ShareGrantRow | undefined> {
    // state = 'open' in the WHERE is the guard: a settled row stays settled,
    // and two concurrent deciders cannot both win.
    const updated = await this.db
      .update(schemaPg.shareGrant)
      .set({
        state: decision.state,
        decidedBy: decision.decidedBy,
        decidedAt: new Date(),
        ...(decision.reason ? { stateReason: decision.reason } : {}),
      })
      .where(
        and(
          eq(schemaPg.shareGrant.id, grantId),
          eq(schemaPg.shareGrant.tenantId, tenantId),
          eq(schemaPg.shareGrant.mappingId, mappingId),
          eq(schemaPg.shareGrant.state, 'open'),
        ),
      )
      .returning();
    const r = updated[0];
    if (!r) return undefined;
    return {
      id: r.id,
      grantHash: r.grantHash,
      subject: r.subject,
      onLabel: r.onLabel,
      ...(r.grantee ? { grantee: r.grantee } : {}),
      role: r.role,
      viaLink: r.viaLink,
      raw: r.raw,
      verdict: r.verdict,
      verdictTarget: r.verdictTarget,
      state: r.state,
      ...(r.stateReason ? { stateReason: r.stateReason } : {}),
      ...(r.decidedBy ? { decidedBy: r.decidedBy } : {}),
      ...(r.decidedAt ? { decidedAt: r.decidedAt.toISOString() } : {}),
      scannedAt: r.scannedAt.toISOString(),
    };
  }

  async recordMove(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    toCollection: string,
    toNaturalKeyHash?: string,
    pairedBy: 'content' | 'identity' = 'content',
    ask = true,
  ): Promise<void> {
    const toKey = toNaturalKeyHash ?? null;
    await this.db
      .update(schemaPg.item)
      .set({
        movedToCollection: toCollection,
        // Its handle where it went is of that place alone (0092 T15).
        movedRef: sql`CASE WHEN ${schemaPg.item.movedToCollection} IS DISTINCT FROM ${toCollection}
          THEN NULL ELSE ${schemaPg.item.movedRef} END`,
        // How the pair was made (0042 T10): what Apply asks of the new copy.
        movedByIdentity: pairedBy === 'identity',
        // Present only for a RELOCATION — a key-changing move (ADR-0030).
        // Mail and calendar keep their key when they move and pass nothing.
        movedToNaturalKeyHash: toKey,
        // Cleared only when the DESTINATION changed. A pass re-observing a move
        // somebody has already closed must not reopen it — that would make the
        // queue impossible to empty, and a queue that never empties is one
        // people stop reading. But a move to somewhere NEW is a new
        // arrangement, and consent to the old one says nothing about it.
        //
        // "Somewhere new" now means EITHER the folder or the key: a file
        // renamed twice inside one folder never changes collection, so testing
        // the collection alone would leave the owner's decision about the first
        // name standing over a second one they have not seen.
        moveAcknowledgedAt: sql`CASE WHEN ${schemaPg.item.movedToCollection} IS DISTINCT FROM ${toCollection}
             OR ${schemaPg.item.movedToNaturalKeyHash} IS DISTINCT FROM ${toKey}
          THEN NULL ELSE ${schemaPg.item.moveAcknowledgedAt} END`,
        // Stamped on first recording, RE-stamped when the destination changed
        // (the same condition as the acknowledgement clear: a move somewhere
        // new is a new report), kept when a pass merely re-observes. This is
        // what lets the queue say how long a report has sat — updated_at
        // cannot, every pass touches it — and what ADR-0031's survived-a-pass
        // gate reads before an unattended apply.
        //
        // None where nobody is asked (0092 T23), which is how `listMoves` knows one. 0013 gave every
        // move of before a date, so no other row is without. One that was asked about stays so.
        movedRecordedAt: ask
          ? sql`CASE WHEN ${schemaPg.item.movedToCollection} IS DISTINCT FROM ${toCollection}
             OR ${schemaPg.item.movedToNaturalKeyHash} IS DISTINCT FROM ${toKey}
          THEN now() ELSE COALESCE(${schemaPg.item.movedRecordedAt}, now()) END`
          : sql`CASE WHEN ${schemaPg.item.movedToCollection} IS DISTINCT FROM ${toCollection}
             OR ${schemaPg.item.movedToNaturalKeyHash} IS DISTINCT FROM ${toKey}
          THEN NULL ELSE ${schemaPg.item.movedRecordedAt} END`,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
        ),
      );
  }

  async clearMove(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<void> {
    await this.db
      .update(schemaPg.item)
      .set({
        movedToCollection: null,
        movedRef: null,
        // The arrival key goes too, and this one matters: it is the
        // precondition for `applyRelocation`, so leaving it behind would let an
        // owner remove a target copy on the strength of a relocation the source
        // has since undone.
        movedToNaturalKeyHash: null,
        movedByIdentity: false,
        // The recording date describes the move that just ceased to exist; a
        // NEXT move to the same place must read as fresh, not pre-aged past
        // ADR-0031's gate.
        movedRecordedAt: null,
        // Goes with it. There is no longer anything to have agreed to, and a
        // stale acknowledgement would quietly suppress the NEXT move to the
        // same place.
        moveAcknowledgedAt: null,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
        ),
      );
  }

  /** Where an item that moved is now, by the source's handle for it there (`Ledger.recordMovedRef`). */
  async recordMovedRef(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    movedRef: string,
  ): Promise<void> {
    await this.db
      .update(schemaPg.item)
      .set({ movedRef, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          isNotNull(schemaPg.item.movedToCollection),
        ),
      );
  }

  /** The moves a pass asks about again (`Ledger.openMoves`), in the order of their keys. */
  async openMoves(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, withDecided = false) {
    const rows = await this.db
      .select({
        naturalKeyHash: schemaPg.item.naturalKeyHash,
        placeOf: schemaPg.item.placeOf,
        from: schemaPg.item.collection,
        to: schemaPg.item.movedToCollection,
        decidedAt: schemaPg.item.moveAcknowledgedAt,
      })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          isNotNull(schemaPg.item.movedToCollection),
          isNull(schemaPg.item.movedToNaturalKeyHash),
          ...(withDecided ? [] : [isNull(schemaPg.item.moveAcknowledgedAt)]),
          ne(schemaPg.item.status, 'tombstoned'),
        ),
      )
      .orderBy(asc(schemaPg.item.naturalKeyHash));
    return rows.map(({ naturalKeyHash, placeOf, from, to, decidedAt }) => ({
      naturalKeyHash,
      itemKeyHash: placeOf ?? naturalKeyHash,
      from,
      to: to ?? '',
      ...(decidedAt !== null ? { decided: true as const } : {}),
    }));
  }

  async listMoves(
    tenantId: TenantId,
    mappingId: MappingId,
    domain?: DiscoveryDomain,
  ): Promise<ItemMove[]> {
    const rows = await this.db
      .select({
        domain: schemaPg.item.domain,
        naturalKeyHash: schemaPg.item.naturalKeyHash,
        collection: schemaPg.item.collection,
        movedToCollection: schemaPg.item.movedToCollection,
        movedToNaturalKeyHash: schemaPg.item.movedToNaturalKeyHash,
        movedRecordedAt: schemaPg.item.movedRecordedAt,
        moveAcknowledgedAt: schemaPg.item.moveAcknowledgedAt,
        // What a decided move did on the new system (0159 §6 item 6).
        deletionAppliedAt: schemaPg.item.deletionAppliedAt,
        // WHAT IT IS CALLED (found 2026-11-19: a row read *Files /
        // renamed* beside a hash). Read from what this row already holds, by
        // `named`: the stored name, or a file's last path segment.
        naturalKey: schemaPg.item.naturalKey,
        displayName: schemaPg.item.displayName,
        // Whether both copies are of one file beyond doubt (`areOneFile`, 0058 T31).
        status: schemaPg.item.status,
        sourceRef: schemaPg.item.sourceRefHref,
        contentHash: schemaPg.item.contentHash,
        // And whether the file went on since, to a name under which something stood that is no copy of ours: no row is told as moved there.
        // (`item.` is written out: a column of the outer row comes without its table here, and inside it would be the other row's own.)
        wentOn: sql<boolean>`(item.domain = 'file' AND EXISTS (SELECT 1 FROM ${schemaPg.item} AS other
          WHERE other.tenant_id = item.tenant_id AND other.mapping_id = item.mapping_id AND other.domain = 'file'
            AND other.source_ref_href = item.source_ref_href AND other.status = 'adopted' AND other.moved_to_collection IS NULL))`,
      })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          isNotNull(schemaPg.item.movedToCollection),
          // Without a date nobody is asked about it (`recordMove`, 0092 T23).
          isNotNull(schemaPg.item.movedRecordedAt),
          ...(domain ? [eq(schemaPg.item.domain, domain)] : []),
        ),
      )
      // Open ones first: those are the ones somebody still has to look at.
      //
      // NULLS FIRST spelled out, because Postgres does the opposite by default
      // — ASC means NULLS LAST — so a bare ORDER BY put every already-decided
      // move at the top of the queue and buried the ones needing attention
      // underneath. The in-memory fake sorted the way the comment claimed, so
      // only the real database disagreed, which is how this was found.
      //
      // Then by natural key, so a list an operator is working through does not
      // reshuffle between reads.
      //
      // A relocation whose old copy a deletion removed is decided too
      // (`closedAt` below), so it sorts by the removal's time among them.
      .orderBy(
        sql`(CASE WHEN ${schemaPg.item.movedToNaturalKeyHash} IS NOT NULL
               THEN COALESCE(${schemaPg.item.moveAcknowledgedAt}, ${schemaPg.item.deletionAppliedAt})
               ELSE ${schemaPg.item.moveAcknowledgedAt} END) ASC NULLS FIRST,
            ${schemaPg.item.naturalKeyHash} ASC`,
      );

    // And, for a relocation, what it is called NOW: the name on the row its
    // new key names, the copy already made there, read for the whole queue at
    // once (`namesOfKeys`). With where that copy stands, and whether it is the
    // same file's.
    const newNames = await this.namesOfKeys(
      tenantId,
      mappingId,
      rows.flatMap((r) => (r.movedToNaturalKeyHash ? [r.movedToNaturalKeyHash] : [])),
    );

    const newCopyOf = (r: (typeof rows)[number]): { readonly to: string; readonly toDisplayName?: string; readonly sameFile?: true } => {
      const collection = r.movedToCollection ?? '';
      const now = r.movedToNaturalKeyHash ? newNames.get(`${r.domain}\u0000${r.movedToNaturalKeyHash}`) : undefined;
      if (now === undefined) return { to: collection };
      return {
        to: folderOnRow({ ...now, collection }),
        ...(now.name ? { toDisplayName: now.name } : {}),
        ...(areOneFile(r, now) && !r.wentOn ? { sameFile: true as const } : {}),
      };
    };

    // WHEN THE MOVE WAS DECIDED: its own answer, or, for a RELOCATION whose
    // old copy is already gone because a deletion removed it (`applyDeletion`
    // on Deletions, by one press or by *Delete all of these here too*), the
    // removal's time (workplan 0164). A relocation exists to remove that old
    // copy; once it is gone there is nothing left to apply, a keep would
    // keep nothing, and the pass already treats the row as decided
    // (`domain-sync.ts`: a row with `deletionAppliedAt` is skipped). Left
    // open, it waited on Moves for a press that could only say
    // `already_applied`, and counted toward `mass_relocation_suspected`.
    //
    // Read here and not written by `applyDeletion`: `listDeletions` tells a
    // relocation's removal from a deletion's by the move's time EQUAL to the
    // removal's, so writing it in the same statement would call the
    // deletion a move there; and rows removed before 2026-11-22 are closed
    // the same way, with no migration. A key-preserving move (mail,
    // calendar) is not touched: its "old copy" is its only copy, and what
    // to say about it is 0159 §6 item 6's follow-up.
    const closedAt = (r: (typeof rows)[number]): unknown =>
      r.moveAcknowledgedAt ??
      (r.movedToNaturalKeyHash && r.deletionAppliedAt ? r.deletionAppliedAt : undefined);

    return rows.map((r) => ({
      domain: r.domain as ItemMove['domain'],
      naturalKeyHash: r.naturalKeyHash,
      ...named(r),
      from: folderOnRow(r),
      ...newCopyOf(r),
      // Present only for a relocation; its absence is what tells a caller this
      // move cannot be applied (ADR-0030).
      ...(r.movedToNaturalKeyHash ? { toNaturalKeyHash: r.movedToNaturalKeyHash } : {}),
      ...(r.movedRecordedAt
        ? {
            recordedAt:
              r.movedRecordedAt instanceof Date
                ? r.movedRecordedAt.toISOString()
                : String(r.movedRecordedAt),
          }
        : {}),
      ...(closedAt(r)
        ? {
            acknowledgedAt: ((at) => (at instanceof Date ? at.toISOString() : String(at)))(
              closedAt(r),
            ),
          }
        : {}),
      // Only a decided move says what was decided: the old copy is gone from
      // the new system once a removal wrote `deletion_applied_at`, and is
      // where it was otherwise. The ledger closes the entry the same way for
      // both, which is why the screen could not tell them apart.
      ...(closedAt(r)
        ? { decided: r.deletionAppliedAt ? ('applied' as const) : ('kept' as const) }
        : {}),
    }));
  }

  /**
   * The name on each row these keys name, in THIS organisation's migration:
   * what a relocation's new copy is called, for `listMoves`, with what says
   * where it stands and which file it is of. Keyed by domain and key; a key no
   * row of the migration holds has no entry, and one whose row names nothing
   * (`nameOnRow`) has no name.
   *
   * By the statement's own tenant and migration, beside row security. The
   * appliance's ledger runs outside `withTenant`, and the managed jobs that
   * span organisations connect as a role the policies do not bind
   * (`docs/rls-guide.md`), so on those connections these filters are what keep
   * another organisation's name, or another migration's, off a row.
   *
   * One read for the whole queue rather than a subquery per row: no index
   * leads with the key without `item_type`, so a correlated lookup scans the
   * migration's rows once per move. Measured on Postgres 16, 1,000 moves in a
   * migration of 50,000 items: 5.0 s as a subquery per move, 18 ms as one read
   * (2026-11-19). A Map also cannot add a row to the queue, whatever the table
   * holds. (A subquery inside this file's one-table SELECTs has a second trap:
   * drizzle writes their columns without the table, so inside
   * `FROM item AS arrival` an outer column reads as the arrival's own.)
   */
  private async namesOfKeys(
    tenantId: TenantId,
    mappingId: MappingId,
    keys: readonly string[],
  ): Promise<ReadonlyMap<string, NewCopy>> {
    const names = new Map<string, NewCopy>();
    const unique = [...new Set(keys)];
    for (let at = 0; at < unique.length; at += NAMES_CHUNK) {
      const rows = await this.db
        .select({
          domain: schemaPg.item.domain,
          naturalKeyHash: schemaPg.item.naturalKeyHash,
          naturalKey: schemaPg.item.naturalKey,
          displayName: schemaPg.item.displayName,
          status: schemaPg.item.status,
          sourceRef: schemaPg.item.sourceRefHref,
          contentHash: schemaPg.item.contentHash,
        })
        .from(schemaPg.item)
        .where(
          and(
            eq(schemaPg.item.tenantId, tenantId),
            eq(schemaPg.item.mappingId, mappingId),
            inArray(schemaPg.item.naturalKeyHash, unique.slice(at, at + NAMES_CHUNK)),
          ),
        );
      for (const row of rows) names.set(`${row.domain}\u0000${row.naturalKeyHash}`, { ...row, name: nameOnRow(row) });
    }
    return names;
  }

  async resolveMove(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHash: string,
    action: MoveAction,
  ): Promise<boolean> {
    // Only 'keep' exists, and it is deliberately inert on both sides: it
    // records that a person looked. Making the target match the source means
    // removing the copy from where it currently sits, which hard rule 2
    // forbids outright without its own explicitly destructive path.
    if (action !== 'keep') return false;
    return (await this.keepMoves(tenantId, mappingId, [naturalKeyHash])) > 0;
  }

  /**
   * The one rule for leaving a moved item where it is, for one row and for
   * many (workplan 0164 T6): `resolveMove` asks it here too, so the press for
   * all of them cannot come to close what a row's own press would not. One
   * statement, so a piece is closed whole or not at all.
   */
  async keepMoves(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHashes: readonly string[],
  ): Promise<number> {
    if (naturalKeyHashes.length === 0) return 0;
    const rows = await this.db
      .update(schemaPg.item)
      .set({ moveAcknowledgedAt: sql`now()`, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          inArray(schemaPg.item.naturalKeyHash, [...naturalKeyHashes]),
          isNotNull(schemaPg.item.movedToCollection),
          // OPEN only. Re-stamping an already-decided move would report a
          // decision that did not happen and move its audit date forward.
          isNull(schemaPg.item.moveAcknowledgedAt),
          // And a relocation whose old copy a deletion already removed is
          // decided too (`listMoves`, workplan 0164): a keep from a page read
          // before the removal would keep nothing.
          or(isNull(schemaPg.item.movedToNaturalKeyHash), isNull(schemaPg.item.deletionAppliedAt)),
        ),
      )
      .returning({ naturalKeyHash: schemaPg.item.naturalKeyHash });

    return rows.length;
  }

  async recordAbsent(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<number> {
    const rows = await this.db
      .update(schemaPg.item)
      .set({ absentPasses: sql`${schemaPg.item.absentPasses} + 1`, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
        ),
      )
      .returning({ absentPasses: schemaPg.item.absentPasses });
    return rows[0]?.absentPasses ?? 0;
  }

  async recordReportedDeletion(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<boolean> {
    const rows = await this.db
      .update(schemaPg.item)
      .set({ deletionReportedAt: sql`now()`, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          // FIRST report only. A server may repeat a removal on every poll until
          // the sync token moves past it, and moving the timestamp forward each
          // time would erase the one date that matters: when we learned.
          isNull(schemaPg.item.deletionReportedAt),
        ),
      )
      .returning({ naturalKeyHash: schemaPg.item.naturalKeyHash });
    if (rows.length > 0) return true;

    // Either there is no such row, or it is already reported. Those are
    // different answers and the caller needs to tell them apart: the second is
    // still a deletion to report, the first is an object we never copied.
    const existing = await this.db
      .select({ reportedAt: schemaPg.item.deletionReportedAt })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
        ),
      )
      .limit(1);
    return existing.length > 0;
  }

  async recordTrashedDeletion(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<boolean> {
    const rows = await this.db
      .update(schemaPg.item)
      .set({ deletionTrashedAt: sql`now()`, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          // FIRST sighting only. An item stays in the bin until the owner empties
          // it, so every later pass sees it again; moving the date forward each
          // time would erase when the deletion actually happened.
          isNull(schemaPg.item.deletionTrashedAt),
        ),
      )
      .returning({ naturalKeyHash: schemaPg.item.naturalKeyHash });
    if (rows.length > 0) return true;

    // No row, or already recorded — two different answers, and the caller needs
    // them apart. Most of what sits in a bin was never migrated at all.
    const existing = await this.db
      .select({ trashedAt: schemaPg.item.deletionTrashedAt })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
        ),
      )
      .limit(1);
    return existing.length > 0;
  }

  async clearAbsent(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<void> {
    await this.db
      .update(schemaPg.item)
      .set({
        absentPasses: 0,
        // The report goes too. A UID can be deleted and re-created — a declined
        // invitation re-sent, a contact restored from a phone — and an item that
        // is demonstrably back must not keep carrying the source's claim that it
        // is gone. That claim is the strongest evidence in the system, so a
        // stale one is the most dangerous thing to leave lying around.
        deletionReportedAt: null,
        // And the bin sighting. A message dragged out of Deleted Items back into
        // the inbox is demonstrably not deleted; keeping the claim would tell an
        // owner they threw away something they are looking at.
        deletionTrashedAt: null,
        // The decision goes with the count. There is no longer anything to have
        // agreed to, and a stale acknowledgement would silently suppress the
        // report the NEXT time this item disappears.
        deletionAcknowledgedAt: null,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          // Only rows with something to clear. On a healthy corpus this is none
          // of them, and the partial index makes the no-op free rather than an
          // UPDATE per item per pass. The report has to be part of the test:
          // scoped to `absent_passes > 0` alone, a reported or trashed deletion —
          // both of which typically have a count of ZERO, because nothing had to
          // go missing for us to know — could never be cleared when the item
          // returned.
          or(
            gt(schemaPg.item.absentPasses, 0),
            isNotNull(schemaPg.item.deletionReportedAt),
            isNotNull(schemaPg.item.deletionTrashedAt),
            isNotNull(schemaPg.item.deletionAcknowledgedAt),
          ),
        ),
      );
  }

  async listDeletions(
    tenantId: TenantId,
    mappingId: MappingId,
    domain?: DiscoveryDomain,
    options: { readonly everyClaim?: boolean } = {},
  ): Promise<ItemDeletion[]> {
    // Whether the source's word on this row counts: an open claim on an item
    // it also holds elsewhere does not (`isAlsoElsewhere`, which this says in
    // SQL). A decided row keeps what it was decided on.
    const counts = options.everyClaim
      ? undefined
      : or(
          isNull(schemaPg.item.movedToCollection),
          isNotNull(schemaPg.item.movedToNaturalKeyHash),
          isNotNull(schemaPg.item.deletionAcknowledgedAt),
        );
    const rows = await this.db
      .select({
        domain: schemaPg.item.domain,
        naturalKeyHash: schemaPg.item.naturalKeyHash,
        collection: schemaPg.item.collection,
        absentPasses: schemaPg.item.absentPasses,
        deletionReportedAt: schemaPg.item.deletionReportedAt,
        deletionTrashedAt: schemaPg.item.deletionTrashedAt,
        deletionAcknowledgedAt: schemaPg.item.deletionAcknowledgedAt,
        movedToCollection: schemaPg.item.movedToCollection,
        movedToNaturalKeyHash: schemaPg.item.movedToNaturalKeyHash,
        // What a decided row did on the new system (0159 §6 item 6): set by
        // the two writes that remove a copy, and by nothing else.
        deletionAppliedAt: schemaPg.item.deletionAppliedAt,
        // Whether the removal was `applyRelocation`'s. That write closes the
        // MOVE in the same statement, from the same `now()`, so the two times
        // are equal to the microsecond; `applyDeletion` leaves the move alone,
        // and a move answered later carries a later time. Compared here, in
        // SQL, because a JavaScript Date keeps milliseconds only.
        removedByRelocation: sql<boolean>`(${schemaPg.item.movedToNaturalKeyHash} IS NOT NULL AND ${schemaPg.item.moveAcknowledgedAt} = ${schemaPg.item.deletionAppliedAt})`,
        // What it is called, from what the row holds (`named`): a row read
        // only its folder, so a file at the top of a drive read `/`.
        naturalKey: schemaPg.item.naturalKey,
        displayName: schemaPg.item.displayName,
      })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          // ANY kind of evidence puts a row in this queue. A reported or trashed
          // deletion usually has an absent count of ZERO — we were looking at the
          // item, or the source named it, so nothing had to go missing for us to
          // know — so a filter on the count alone would have hidden precisely the
          // deletions we are most sure about.
          or(
            gt(schemaPg.item.absentPasses, 0),
            and(
              or(isNotNull(schemaPg.item.deletionReportedAt), isNotNull(schemaPg.item.deletionTrashedAt)),
              ...(counts ? [counts] : []),
            ),
          ),
          // What was never copied has no copy to keep or to remove. A failure whose file is gone is
          // counted in the same way until it is over (0058 T21), and is asked for as a claim alone.
          ...(options.everyClaim ? [] : [or(ne(schemaPg.item.status, 'failed'), sql`coalesce(${schemaPg.item.targetRef}->>'id', '') <> ''`)]),
          ...(domain ? [eq(schemaPg.item.domain, domain)] : []),
        ),
      )
      // Open first, then the ones the source itself reported, then the ones found
      // in the owner's bin, then the ones missing longest.
      //
      // NULLS handling is spelled out on every key, and it is not the same on all
      // of them. On `deletion_acknowledged_at` NULLS FIRST means "still needs a
      // decision first": Postgres reads ASC as NULLS LAST, which would bury
      // everything open under everything already decided (0022 shipped that bug
      // and only the real database noticed). On the two evidence dates the
      // opposite is wanted — a row that HAS the evidence belongs above one that
      // does not — so those are DESC NULLS LAST. Left to defaults, DESC would put
      // NULLs first and invert both.
      .orderBy(
        sql`${schemaPg.item.deletionAcknowledgedAt} ASC NULLS FIRST, ${schemaPg.item.deletionReportedAt} DESC NULLS LAST, ${schemaPg.item.deletionTrashedAt} DESC NULLS LAST, ${schemaPg.item.absentPasses} DESC, ${schemaPg.item.naturalKeyHash} ASC`,
      );

    return rows.map((r) => {
      // The same rule for a row listed on its absences: what does not count is
      // not said either, or the queue would offer to act on it.
      const said =
        options.everyClaim === true ||
        r.deletionAcknowledgedAt !== null ||
        !isAlsoElsewhere({
          movedToCollection: r.movedToCollection ?? undefined,
          movedToNaturalKeyHash: r.movedToNaturalKeyHash ?? undefined,
        });
      const reportedAt = said && r.deletionReportedAt
        ? r.deletionReportedAt instanceof Date
          ? r.deletionReportedAt.toISOString()
          : String(r.deletionReportedAt)
        : undefined;
      const trashedAt = said && r.deletionTrashedAt
        ? r.deletionTrashedAt instanceof Date
          ? r.deletionTrashedAt.toISOString()
          : String(r.deletionTrashedAt)
        : undefined;
      return {
        domain: r.domain as ItemDeletion['domain'],
        naturalKeyHash: r.naturalKeyHash,
        ...named(r),
        collection: folderOnRow(r),
        absentPasses: r.absentPasses,
        // Reported and trashed both mean confirmed on sight: each is a POSITIVE
        // observation. Nothing about a second pass would make the source's own
        // 404 truer, or make the item less binned — it would only delay a report
        // the owner could already act on.
        confirmed:
          reportedAt !== undefined ||
          trashedAt !== undefined ||
          r.absentPasses >= DELETION_CONFIRMATIONS,
        // Ranked, not combined: "gone entirely" supersedes "in the bin", and both
        // supersede "we did not see it".
        evidence:
          reportedAt !== undefined
            ? ('reported' as const)
            : trashedAt !== undefined
              ? ('trashed' as const)
              : ('inferred' as const),
        ...(reportedAt ? { reportedAt } : {}),
        ...(trashedAt ? { trashedAt } : {}),
        ...(r.deletionAcknowledgedAt
          ? {
              acknowledgedAt:
                r.deletionAcknowledgedAt instanceof Date
                  ? r.deletionAcknowledgedAt.toISOString()
                  : String(r.deletionAcknowledgedAt),
            }
          : {}),
        // Only a decided row says what was decided. Kept unless a copy was
        // removed; and a removal that was a renamed item's old copy is never
        // called deleted, because the item is still on the new system.
        ...(r.deletionAcknowledgedAt
          ? {
              decided: !r.deletionAppliedAt
                ? ('kept' as const)
                : r.removedByRelocation === true
                  ? ('relocated' as const)
                  : ('applied' as const),
            }
          : {}),
      };
    });
  }

  async listEarlierExports(
    tenantId: TenantId,
    mappingId: MappingId,
    domain?: DiscoveryDomain,
  ): Promise<EarlierExport[]> {
    const rows = await this.db
      .select({
        domain: schemaPg.item.domain,
        naturalKeyHash: schemaPg.item.naturalKeyHash,
        collection: schemaPg.item.collection,
        exportedAs: schemaPg.item.supersededByNaturalKeyHash,
        markedAt: schemaPg.item.supersededAt,
        acknowledgedAt: schemaPg.item.deletionAcknowledgedAt,
        // The earlier copy's own name (`named`), beside its folder.
        naturalKey: schemaPg.item.naturalKey,
        displayName: schemaPg.item.displayName,
      })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          // A copy with the mark: our own (`copied`/`updated`), never removed.
          // A `superseded` row carries the same column for another reason (a
          // failure that closed) and is not a copy at all.
          inArray(schemaPg.item.status, ['copied', 'updated']),
          isNotNull(schemaPg.item.supersededByNaturalKeyHash),
          isNull(schemaPg.item.deletionAppliedAt),
          ...(domain ? [eq(schemaPg.item.domain, domain)] : []),
        ),
      )
      // Open first (NULLS FIRST, for the reason `listDeletions` spells out),
      // then the longest waiting.
      .orderBy(
        sql`${schemaPg.item.deletionAcknowledgedAt} ASC NULLS FIRST, ${schemaPg.item.supersededAt} ASC NULLS LAST, ${schemaPg.item.naturalKeyHash} ASC`,
      );
    const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));
    return rows.map((r) => ({
      domain: r.domain as EarlierExport['domain'],
      naturalKeyHash: r.naturalKeyHash,
      ...named(r),
      collection: r.collection,
      exportedAs: r.exportedAs ?? '',
      ...(r.markedAt ? { markedAt: iso(r.markedAt) } : {}),
      ...(r.acknowledgedAt ? { acknowledgedAt: iso(r.acknowledgedAt) } : {}),
    }));
  }

  async resolveDeletion(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHash: string,
    action: DeletionAction,
  ): Promise<boolean> {
    // 'keep' only, and it is inert on both sides: it records that a person
    // looked. 'apply' deliberately does NOT resolve here — it has to remove the
    // copy from the target before any row is touched, so it goes through
    // `applyDeletion` (via core's `applyDeletion`, which holds the rest of the
    // gates). Returning false for it keeps this method incapable of closing a
    // destructive decision that was never carried out.
    if (action !== 'keep') return false;
    return (await this.keepDeletions(tenantId, mappingId, [naturalKeyHash])) > 0;
  }

  /**
   * The one rule for keeping a vanished item's copy, for one row and for many
   * (workplan 0164 T6), as `keepMoves` is for a move.
   */
  async keepDeletions(
    tenantId: TenantId,
    mappingId: MappingId,
    naturalKeyHashes: readonly string[],
  ): Promise<number> {
    if (naturalKeyHashes.length === 0) return 0;
    const rows = await this.db
      .update(schemaPg.item)
      .set({ deletionAcknowledgedAt: sql`now()`, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          inArray(schemaPg.item.naturalKeyHash, [...naturalKeyHashes]),
          // CONFIRMED only, by either kind of evidence. An absence seen once is
          // being watched, not reported, so there is nothing for anyone to have
          // decided about yet — and letting it be closed early would retire the
          // very check that makes the claim trustworthy. A deletion the source
          // itself reported, or that is sitting in the owner's bin, needs no such
          // check — and refusing to let an owner close those would leave the most
          // certain entries as the only ones stuck in the queue.
          or(
            gte(schemaPg.item.absentPasses, DELETION_CONFIRMATIONS),
            isNotNull(schemaPg.item.deletionReportedAt),
            isNotNull(schemaPg.item.deletionTrashedAt),
            // An earlier export (0042 T8 (b), second half): known on sight,
            // like a report, and the owner's to keep. Our own copy only.
            and(
              isNotNull(schemaPg.item.supersededByNaturalKeyHash),
              inArray(schemaPg.item.status, ['copied', 'updated']),
            ),
          ),
          isNull(schemaPg.item.deletionAcknowledgedAt),
        ),
      )
      .returning({ naturalKeyHash: schemaPg.item.naturalKeyHash });

    return rows.length;
  }

  async applyDeletion(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<boolean> {
    const rows = await this.db
      .update(schemaPg.item)
      .set({
        // The headstone. See migration 0028 for why this value and not a new one.
        status: 'tombstoned',
        deletionAppliedAt: sql`now()`,
        // Closes the queue entry too: the decision has been made AND carried out,
        // and an entry that stayed open would invite a second removal of
        // something already gone.
        //
        // An entry already closed by a keep keeps its time (2026-11-22). Core
        // refuses a press on a kept row before anything is sent to the target
        // (`already_kept`), so a keep found here is one that landed while this
        // removal was already under way. It could not stop the removal: the
        // copy is removed before this row is written. So the row says what
        // happened, removed (`tombstoned`, applied), and the keep's own time
        // stays as it was written.
        deletionAcknowledgedAt: sql`COALESCE(${schemaPg.item.deletionAcknowledgedAt}, now())`,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          // POSITIVE EVIDENCE ONLY, enforced here as well as in `applyDeletion`
          // in core. Duplicated on purpose: this is the write that destroys the
          // record of an item being on the target, and a future caller that
          // forgets a check must not be able to reach it. Absence — however
          // often repeated — is never enough.
          or(
            isNotNull(schemaPg.item.deletionReportedAt),
            isNotNull(schemaPg.item.deletionTrashedAt),
          ),
          // Still open. A second apply on an already-tombstoned row would move
          // the audit date forward and report a removal that did not happen.
          isNull(schemaPg.item.deletionAppliedAt),
          // Only an item WE wrote. `copied` and `updated` are both ours — the
          // second is one we rewrote when the source changed. `adopted` bytes are
          // the customer's own and hard rule 2 is absolute about them;
          // `failed`/`left_behind` were never copied at all, so there is nothing
          // on the target to remove; `tombstoned` is already gone.
          or(eq(schemaPg.item.status, 'copied'), eq(schemaPg.item.status, 'updated')),
        ),
      )
      .returning({ naturalKeyHash: schemaPg.item.naturalKeyHash });

    return rows.length > 0;
  }

  async applyRelocation(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
  ): Promise<boolean> {
    const rows = await this.db
      .update(schemaPg.item)
      .set({
        // The same headstone a deletion leaves. What was removed is the same
        // thing — our copy — and `isOnTarget` must stop counting it either way.
        status: 'tombstoned',
        deletionAppliedAt: sql`now()`,
        moveAcknowledgedAt: sql`now()`,
        // And any DELETION entry the row also carried. A relocated item can be
        // in both queues at once — renamed, then the new name deleted — and a
        // confirmed deletion left open on a tombstoned row never leaves the
        // queue. It also goes on counting towards the mass-deletion breaker,
        // which would eventually refuse every apply in the domain on the
        // strength of decisions already carried out.
        deletionAcknowledgedAt: sql`CASE
          WHEN ${schemaPg.item.deletionReportedAt} IS NOT NULL
            OR ${schemaPg.item.deletionTrashedAt} IS NOT NULL
            OR COALESCE(${schemaPg.item.absentPasses}, 0) > 0
          THEN now() ELSE ${schemaPg.item.deletionAcknowledgedAt} END`,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.item.tenantId, tenantId),
          eq(schemaPg.item.mappingId, mappingId),
          eq(schemaPg.item.domain, domain),
          eq(schemaPg.item.naturalKeyHash, naturalKeyHash),
          // A RECORDED RELOCATION, enforced here as well as in core. This is
          // the write that destroys the record of a copy being on the target,
          // and a future caller that forgets a check must not be able to reach
          // it. No deletion evidence is required and none is expected — nothing
          // was deleted — so what stands in its place is this: the pass wrote
          // down where the item went, by key.
          //
          // KNOWN REDUNDANT, on purpose — do not count it as independently
          // tested. The EXISTS below compares `arrival.natural_key_hash` to
          // THIS row's `moved_to_natural_key_hash`; when that column is NULL
          // the comparison is never true and the row cannot match anyway, so
          // deleting this line changes no result for any database state. An
          // audit proved exactly that (it is an equivalent mutant — no test
          // can fail on its removal, by construction). It stays because the
          // rule it states must survive any future edit that weakens the
          // EXISTS, and because a reader should meet it before the subquery.
          isNotNull(schemaPg.item.movedToNaturalKeyHash),
          // Still open, so a second apply cannot move the audit date forward
          // and report a removal that did not happen.
          isNull(schemaPg.item.deletionAppliedAt),
          // AND NOT ALREADY DECIDED THE OTHER WAY. `keep` and `apply` are the
          // two answers to one question, and this is where that has to be
          // settled: core checks it, but two operators answering at once both
          // pass that check and only one of them can be right. The one that
          // wrote first wins, and the other is told what happened.
          isNull(schemaPg.item.moveAcknowledgedAt),
          // Only a copy WE wrote — the same ownership rule as applyDeletion.
          // `adopted` bytes were on the target before this migration existed.
          or(eq(schemaPg.item.status, 'copied'), eq(schemaPg.item.status, 'updated')),
          // THE ARRIVAL, RE-CHECKED UNDER THIS WRITE.
          //
          // Core checks it too, and that check is not enough on its own: it
          // happens two ledger round trips and a network call before this, so a
          // concurrent `applyDeletion` on the arrival can remove and tombstone
          // it in between — and both copies go. Gate 7 is meant to be the last
          // word, and it could only speak about the row being removed.
          //
          // Same conditions as core's: written by us, still on the target, same
          // bytes (or, for a pair made by id, the same document), and not this
          // row. Duplicated on purpose, in SQL, because a future caller that
          // forgets one must not be able to reach this write.
          sql`EXISTS (
            SELECT 1 FROM ${schemaPg.item} AS arrival
             WHERE arrival.tenant_id = ${tenantId}
               AND arrival.mapping_id = ${mappingId}
               AND arrival.domain = ${domain}
               AND arrival.natural_key_hash = ${schemaPg.item.movedToNaturalKeyHash}
               AND arrival.natural_key_hash <> ${schemaPg.item.naturalKeyHash}
               AND arrival.status IN ('copied', 'updated')
               AND (
                 -- Paired by bytes (ADR-0030): the new copy holds the same bytes.
                 (arrival.content_hash IS NOT NULL
                   AND arrival.content_hash <> ''
                   AND arrival.content_hash = ${schemaPg.item.contentHash})
                 -- Paired by the document's own id (0042 T10): a renamed Google
                 -- document whose two exports differ byte for byte. The new
                 -- copy is the same Drive document, written by this migration.
                 OR (${schemaPg.item.movedByIdentity}
                   AND arrival.source_ref_href IS NOT NULL
                   AND arrival.source_ref_href <> ''
                   AND arrival.source_ref_href = ${schemaPg.item.sourceRefHref})
               )
          )`,
        ),
      )
      .returning({ naturalKeyHash: schemaPg.item.naturalKeyHash });

    return rows.length > 0;
  }

  /**
   * The rows of a kind, a page at a time, in the order of their keys (`Ledger.rowsAfter`, workplan 0190).
   *
   * EACH TYPE OF ITEM IS ASKED BY ITSELF, AND THOSE FIVE ARE PUT IN ONE ORDER. The index on keys has the type before the key. So it has the rows of one type in this
   * order, and those of all types together not: then each page read every row of the kind and sorted them, and to go through 300,000 took minutes. (Which
   * kind of data a row is of its `domain` says. Of nearly all of them the type is the one that the column has by itself.)
   */
  async rowsAfter(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    after: string | undefined,
    most: number,
  ): Promise<ReadonlyArray<LedgerRecord>> {
    const ofType = (itemType: (typeof ITEM_TYPES)[number]) =>
      this.db
        .select()
        .from(schemaPg.item)
        .where(
          and(
            eq(schemaPg.item.tenantId, tenantId),
            eq(schemaPg.item.mappingId, mappingId),
            sql`${schemaPg.item}.item_type = ${itemType}`,
            eq(schemaPg.item.domain, domain),
            ...(after === undefined ? [] : [gt(schemaPg.item.naturalKeyHash, after)]),
          ),
        )
        .orderBy(asc(schemaPg.item.naturalKeyHash))
        .limit(most);
    const [first, second, ...others] = ITEM_TYPES;
    const rows = await unionAll(ofType(first), ofType(second), ...others.map(ofType)).orderBy(asc(schemaPg.item.naturalKeyHash)).limit(most);
    return rows.map((row) => this.mapRowToRecord(row));
  }

  /** Before the first copy goes (`Ledger.aboutToStartOver`; `start-over.ts`). */
  aboutToStartOver(tenantId: TenantId, mappingId: MappingId, domains: ReadonlyArray<DiscoveryDomain>): Promise<void> {
    return aboutToStartOver(this.db, tenantId, mappingId, domains, new Date());
  }

  /** The copy of this row went (`Ledger.forgetCopy`; `start-over.ts`). */
  forgetCopy(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    naturalKeyHash: string,
    was: Pick<LedgerRecord, 'targetId' | 'targetVersion'>,
    note: { readonly key: string; readonly value: string },
  ): Promise<boolean> {
    return forgetCopy(this.db, tenantId, mappingId, domain, naturalKeyHash, was, note);
  }

  /** At its end (`Ledger.draftAgain`; `start-over.ts`). */
  draftAgain(tenantId: TenantId, mappingId: MappingId, domains: ReadonlyArray<DiscoveryDomain>): Promise<void> {
    return draftAgain(this.db, tenantId, mappingId, domains, new Date());
  }

  /** A place was made in the new account (`Ledger.notePlaceMade`). Made again under one id, it is called what it is called now. */
  async notePlaceMade(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, made: PlaceMade): Promise<void> {
    const { targetId, name, depth, madeAs = null } = made;
    await this.db
      .insert(schemaPg.placeMade)
      .values({ tenantId, mappingId, domain, targetId, name, depth, madeAs })
      .onConflictDoUpdate({ target: [schemaPg.placeMade.mappingId, schemaPg.placeMade.domain, schemaPg.placeMade.targetId], set: { name, depth, madeAs } });
  }

  /** Those that this migration made, the deepest first (`Ledger.placesMade`). */
  async placesMade(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<ReadonlyArray<PlaceMade>> {
    const rows = await this.db
      .select({ targetId: schemaPg.placeMade.targetId, name: schemaPg.placeMade.name, depth: schemaPg.placeMade.depth, madeAs: schemaPg.placeMade.madeAs })
      .from(schemaPg.placeMade)
      .where(and(eq(schemaPg.placeMade.tenantId, tenantId), eq(schemaPg.placeMade.mappingId, mappingId), eq(schemaPg.placeMade.domain, domain)))
      .orderBy(desc(schemaPg.placeMade.depth), asc(schemaPg.placeMade.targetId));
    return rows.map(({ madeAs, ...place }) => ({ ...place, ...(madeAs !== null ? { madeAs } : {}) }));
  }

  /** It is not there any more, or not ours to remove (`Ledger.forgetPlaceMade`). */
  async forgetPlaceMade(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, targetId: string): Promise<void> {
    await this.db
      .delete(schemaPg.placeMade)
      .where(and(eq(schemaPg.placeMade.tenantId, tenantId), eq(schemaPg.placeMade.mappingId, mappingId), eq(schemaPg.placeMade.domain, domain), eq(schemaPg.placeMade.targetId, targetId)));
  }

  private mapRowToRecord(row: typeof schemaPg.item.$inferSelect): LedgerRecord {
    return {
      tenantId: row.tenantId as TenantId,
      itemType: row.domain as DiscoveryDomain,
      mappingId: row.mappingId as MappingId,
      naturalKeyHash: row.naturalKeyHash,
      contentHash: row.contentHash ?? '',
      targetId: (row.targetRef as { id?: string })?.id ?? '',
      ...nameTakenOf(row.targetRef),
      ...sentAtOfRow(row.targetRef),
      ...((row.targetRef as { in?: string })?.in !== undefined
        ? { targetCollection: (row.targetRef as { in: string }).in }
        : {}),
      createdAt: row.firstSeenAt instanceof Date 
        ? row.firstSeenAt.toISOString() 
        : (row.firstSeenAt ?? ''),
      sizeBytes: row.sizeBytes !== null && row.sizeBytes !== undefined ? Number(row.sizeBytes) : undefined,
      status: row.status as LedgerRecord['status'],
      // Carried so `classifyKnownItem` can see a parked item without
      // re-deriving it from a count that no longer encodes it.
      ...(row.parkedAt
        ? {
            parkedAt:
              row.parkedAt instanceof Date ? row.parkedAt.toISOString() : String(row.parkedAt),
          }
        : {}),
      // Left off the record entirely when NULL rather than mapped to '', so
      // "never recorded" stays distinguishable from "the server sent an empty
      // ETag". The sync loop treats only the former as unknown.
      ...(row.sourceVersion !== null && row.sourceVersion !== undefined
        ? { sourceVersion: row.sourceVersion }
        : {}),
      // Same treatment, and it matters more here: an absent target version
      // means "we cannot tell whether this copy is still ours", which the
      // writers read as "do not block the write". Mapping NULL to '' would
      // instead assert an ETag no server ever sent.
      ...(row.targetVersion !== null && row.targetVersion !== undefined
        ? { targetVersion: row.targetVersion }
        : {}),
      ...(row.collection ? { collection: row.collection } : {}),
      // Same treatment for the same reason, and here `''` really does mean "not
      // recorded": the column is NOT NULL, so every row written before
      // 2026-09-12 holds one. Mapping it to an empty string on the record would
      // make a caller's `record.naturalKey !== ''` heal check read a blank as a
      // value it had been given.
      ...(row.naturalKey ? { naturalKey: row.naturalKey } : {}),
      // Same rule: absent stays absent, so a round-tripped record cannot blank
      // a name the row already holds.
      ...(row.displayName ? { displayName: row.displayName } : {}),
      // The address table the copy was written under (ADR-0055); absent when
      // NULL, so a round-tripped record says nothing and keeps the column.
      ...(row.addressDigest ? { addressDigest: row.addressDigest } : {}),
      // And the change it waits for (0168 S3), by the same rule.
      ...(row.addressDigestDue ? { addressDigestDue: row.addressDigestDue } : {}),
      // And whether a pass left it after the switch (0075).
      ...(row.addressLeftAt ? { addressLeft: true } : {}),
      // Left off entirely when there is none, so "not recorded" stays
      // distinguishable from "recorded as empty".
      ...(row.sourceRefHref ? { sourceRef: row.sourceRefHref } : {}),
      ...(row.supersededByNaturalKeyHash
        ? { supersededByNaturalKeyHash: row.supersededByNaturalKeyHash }
        : {}),
      ...(row.placeOf ? { placeOf: row.placeOf } : {}),
      ...(row.movedToCollection ? { movedToCollection: row.movedToCollection } : {}),
      ...(row.movedRef ? { movedRef: row.movedRef } : {}),
      ...(row.movedToNaturalKeyHash
        ? { movedToNaturalKeyHash: row.movedToNaturalKeyHash }
        : {}),
      // Only when true, so every move paired by bytes reads as it always did.
      ...(row.movedByIdentity ? { movedByIdentity: true } : {}),
      ...(row.movedRecordedAt
        ? {
            movedRecordedAt:
              row.movedRecordedAt instanceof Date
                ? row.movedRecordedAt.toISOString()
                : String(row.movedRecordedAt),
          }
        : {}),
      ...(row.moveAcknowledgedAt
        ? {
            moveAcknowledgedAt:
              row.moveAcknowledgedAt instanceof Date
                ? row.moveAcknowledgedAt.toISOString()
                : String(row.moveAcknowledgedAt),
          }
        : {}),
      // NOT NULL with a default, so mapped unconditionally — same as
      // attemptCount. `find` was the only reader left without it, which made
      // the row look like it had never gone missing however many times it had.
      absentPasses: row.absentPasses,
      ...(row.deletionReportedAt
        ? {
            deletionReportedAt:
              row.deletionReportedAt instanceof Date
                ? row.deletionReportedAt.toISOString()
                : String(row.deletionReportedAt),
          }
        : {}),
      ...(row.deletionTrashedAt
        ? {
            deletionTrashedAt:
              row.deletionTrashedAt instanceof Date
                ? row.deletionTrashedAt.toISOString()
                : String(row.deletionTrashedAt),
          }
        : {}),
      ...(row.deletionAppliedAt
        ? {
            deletionAppliedAt:
              row.deletionAppliedAt instanceof Date
                ? row.deletionAppliedAt.toISOString()
                : String(row.deletionAppliedAt),
          }
        : {}),
      ...(row.deletionAcknowledgedAt
        ? {
            deletionAcknowledgedAt:
              row.deletionAcknowledgedAt instanceof Date
                ? row.deletionAcknowledgedAt.toISOString()
                : String(row.deletionAcknowledgedAt),
          }
        : {}),
      attemptCount: row.attemptCount,
      ...(row.lastError !== null && row.lastError !== undefined
        ? { lastError: row.lastError }
        : {}),
      // Through the guard, like every other read of this column: `text` with no
      // CHECK, so a value from another build must not arrive as a category the
      // screen has no sentence for.
      ...(isFailureCategory(row.lastErrorCategory)
        ? { lastErrorCategory: row.lastErrorCategory }
        : {}),
    };
  }
}
