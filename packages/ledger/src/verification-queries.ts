// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Ledger verification queries - moved from core to ledger
 * 
 * Provides read-only queries against the ledger for verification purposes.
 * All queries are Postgres-only (ADR-0016).
 */

import {
  addressTableDigest,
  guardsAnAddressRewrite,
  waitsForAnAddressChange,
  sourceStillDecides,
  type AddressChangesInLedger,
  type CopyOfTwoAccounts,
  type EmailUnderOneId,
  type SourceCountWindow,
  type TenantId,
  type MappingId,
} from '@openmig/shared';
import { readAddressChangeWaitsFor, readPathPhases } from './path-phases.ts';
import { whereCopiesStand } from './where-copies-stand.ts';
import { IS_MISSED_FOR_ITS_NAME, ITS_NAME_IS_TAKEN } from './a-taken-name.ts';
import { IS_LEFT_BEHIND } from './left-behind.ts';
import { ITS_FINGERPRINT } from './the-fingerprint-on-a-row.ts';
import type { OthersInto } from './a-copy-of-two-migrations.ts';
import { othersIntoTheSameAccount } from './others-into-the-same-account.ts';
import { createPgDb } from './db.ts';
import type { PgDatabase } from './db-types.ts';
import * as schema from './schema-pg.ts';
import { and, eq, exists, inArray, isNotNull, isNull, ne, not, notInArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DiscoveryDomain } from '@openmig/shared';

/**
 * Port for reading verification data from the ledger.
 * Used by the verification orchestrator to compare source vs target state.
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

  /** The names that hold a sign outside ASCII, each with its hash, as the shared port says. */
  namesOutsideAscii(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain
  ): Promise<ReadonlyArray<{ readonly naturalKey: string; readonly naturalKeyHash: string }>>;

  /** The copies of what another old account into the same new one has as well (0092 T41), as the shared port says. */
  copiesOfTwoAccounts(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<ReadonlyArray<CopyOfTwoAccounts>>;

  /** Where the copies stand, by their id there (0058 T19), as the shared port says. */
  whereCopiesStand(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): ReturnType<typeof whereCopiesStand>;

  /** Every copy of an item that has one in more than one folder (0092 T13), as the shared port says. */
  copiesInSeveralFolders(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain
  ): Promise<
    ReadonlyArray<{
      readonly itemKeyHash: string;
      readonly naturalKeyHash: string;
      readonly targetId: string;
      readonly targetCollection?: string;
    }>
  >;

  /** The emails of each Message-ID that several have (0092 T17), as the shared port says. */
  emailsUnderOneId(tenantId: TenantId, mappingId: MappingId): Promise<ReadonlyArray<EmailUnderOneId>>;

  /** The address table's part of one data type (ADR-0055), as the shared port says. */
  addressChangesOf(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<AddressChangesInLedger>;

  /** When the last completed pass started, and whether past the switch, as the shared port says. */
  sourceCountWindow(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<SourceCountWindow>;

  /** How many items the person chose to leave behind (`left_behind`), as the shared port says. */
  countLeftBehind(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<number>;

  /** How many files another file's name keeps out (0058 T23), as the shared port says. */
  countNamesTaken(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<number>;
}

/**
 * THE ROWS THE CHECK MEASURES BY: what belongs in the new account. One condition for the count, the
 * bytes, the samples and the keys. It was written out four times, and had come to differ from
 * `isOnTarget` in what it leaves out. Three statuses are settled, and none of them is missing:
 *
 *  - `left_behind`: the owner explicitly accepted migrating without it (§11.2). Counted, it would be
 *    missing forever, and block a cutover they already approved.
 *  - `superseded`: a name the document no longer has (0042 T8 (b)). The same document has its own row
 *    under its current name, so this one would be reported missing twice, and forever.
 *  - `tombstoned`: the owner had our copy removed (ADR-0024, ADR-0030). It counted until 2026-12-30:
 *    of seven files two copies were removed on the owner's word, and the check then said that two were
 *    missing, and that nobody could switch over. The nightly gate found it (0179 T11).
 *
 * And one is settled by the file that stands in its place (0058 T23): another file has its name in the new account, which
 * was left alone. Counted, it was there by its name, and where it was among the samples it was a copy that differs.
 *
 * Everything else, `failed` included, still counts, because a failed item IS missing and the operator
 * must see that.
 */
const BELONGS_IN_THE_NEW_ACCOUNT = and(
  notInArray(schema.item.status, ['left_behind', 'superseded', 'tombstoned']),
  not(ITS_NAME_IS_TAKEN),
)!;

/**
 * Configuration for creating a LedgerVerificationReader.
 */
export interface LedgerVerificationReaderConfig {
  /** Database connection string */
  connectionString: string;
}

/**
 * A reader over a database the CALLER owns.
 *
 * The `connectionString` form opens its own pool, which is right for a job that
 * ends. It is wrong — and, on PGlite, impossible — for the self-host appliance:
 * PGlite runs in-process and has no address, so there is nothing to put in a
 * connection string and no second connection to open. Give it the handle
 * instead, and it will not close what it did not open.
 */
export interface LedgerVerificationReaderHandle {
  db: PgDatabase;
  /** Which other migrations go into the same new account, where the database does not know: an appliance's. */
  othersInto?: OthersInto | undefined;
}

/** A reader that owns its connection pool and must be closed. */
export type DisposableLedgerVerificationReader = LedgerVerificationReader & {
  /** Release the pool this reader opened. */
  close(): Promise<void>;
};

/**
 * Create a LedgerVerificationReader backed by Postgres.
 *
 * It opens its OWN pool, so the caller must `close()` it. That used to be
 * impossible — the returned object had no disposer — and both callers (the
 * cutover job and the CLI) leaked a pool on every verification run. In the
 * long-lived worker that is one leaked pool per cutover attempt.
 */
export function createLedgerVerificationReader(
  config: LedgerVerificationReaderConfig | LedgerVerificationReaderHandle,
): DisposableLedgerVerificationReader {
  // `close()` releases only a pool this function opened. Closing a caller's
  // handle would, on the appliance, take its whole database down mid-run.
  const provided = 'db' in config ? config.db : undefined;
  const owned = provided ? undefined : createPgDb((config as LedgerVerificationReaderConfig).connectionString);
  const db = (provided ?? owned)!;
  const othersInto = 'db' in config ? config.othersInto : undefined;
  
  return {
    async close(): Promise<void> {
      await owned?.close();
    },
    async countItems(tenantId, mappingId, domain): Promise<number> {
      const result = await db
        .select({ 
          count: sql`count(*)`.mapWith(Number) 
        })
        .from(schema.item)
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            BELONGS_IN_THE_NEW_ACCOUNT,
          )
        );
      return result[0]?.count ?? 0;
    },
    
    async countLeftBehind(tenantId, mappingId, domain): Promise<number> {
      // What `countItems` leaves out as accepted (§11.2), counted apart so the
      // Check can put it on the recorded side beside the source's own figure,
      // which still holds it (the owner, 2026-11-24: "E yes").
      const result = await db
        .select({ count: sql`count(*)`.mapWith(Number) })
        .from(schema.item)
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            IS_LEFT_BEHIND,
          ),
        );
      return result[0]?.count ?? 0;
    },

    async countNamesTaken(tenantId, mappingId, domain): Promise<number> {
      const [counted] = await db
        .select({ count: sql`count(*)`.mapWith(Number) })
        .from(schema.item)
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            IS_MISSED_FOR_ITS_NAME,
          ),
        );
      return counted?.count ?? 0;
    },

    async totalSizeBytes(tenantId, mappingId, domain): Promise<number> {
      const result = await db
        .select({ 
          total: sql`coalesce(sum(size_bytes), 0)`.mapWith(Number) 
        })
        .from(schema.item)
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            BELONGS_IN_THE_NEW_ACCOUNT,
          )
        );
      return result[0]?.total ?? 0;
    },
    
    async getSamples(tenantId, mappingId, domain, count): Promise<Array<{ id: string; naturalKeyHash: string; contentHash: string }>> {
      const result = await db
        .select({
          id: schema.item.id,
          naturalKeyHash: schema.item.naturalKeyHash,
          contentHash: ITS_FINGERPRINT,
        })
        .from(schema.item)
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            BELONGS_IN_THE_NEW_ACCOUNT,
          )
        )
        .orderBy(schema.item.naturalKeyHash)
        .limit(count);
      
      return result.map((row) => ({
        id: row.id,
        naturalKeyHash: row.naturalKeyHash,
        contentHash: row.contentHash,
      }));
    },

    async getAllNaturalKeyHashes(tenantId, mappingId, domain): Promise<string[]> {
      const result = await db
        .select({
          naturalKeyHash: schema.item.naturalKeyHash,
        })
        .from(schema.item)
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            BELONGS_IN_THE_NEW_ACCOUNT,
          )
        );
      
      return result.map((row) => row.naturalKeyHash);
    },

    async namesOutsideAscii(tenantId, mappingId, domain) {
      return await db
        .select({ naturalKey: schema.item.naturalKey, naturalKeyHash: schema.item.naturalKeyHash })
        .from(schema.item)
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            BELONGS_IN_THE_NEW_ACCOUNT,
            sql`${schema.item.naturalKey} ~ '[^ -~]'`,
          )
        );
    },

    async copiesOfTwoAccounts(tenantId, mappingId, domain) {
      // A file goes by its path, and there is one of it there.
      if (domain === 'file') return [];
      const { others } = othersInto?.(mappingId, domain) ?? (await othersIntoTheSameAccount(db, tenantId, mappingId));
      if (others.length === 0) return [];
      const its = alias(schema.item, 'its');
      const id = (of: typeof schema.item | typeof its) => sql<string>`coalesce(${of.targetRef}->>'id', '')`;
      const within = (of: typeof schema.item | typeof its) => sql<string>`coalesce(${of.targetRef}->>'in', '')`;
      const item = (of: typeof schema.item | typeof its) => sql`coalesce(${of.placeOf}, ${of.naturalKeyHash})`;
      const itsOwnCopy = and(
        eq(schema.item.status, 'adopted'),
        inArray(its.status, ['copied', 'updated']),
        eq(id(its), id(schema.item)),
        eq(within(its), within(schema.item)),
      );
      const rows = await db
        .select({
          naturalKeyHash: schema.item.naturalKeyHash,
          targetId: id(schema.item),
          targetCollection: within(schema.item),
          theirs: sql<string | null>`max(CASE WHEN ${itsOwnCopy} THEN ${its.contentHash} END)`,
        })
        .from(schema.item)
        .innerJoin(
          its,
          and(
            eq(its.tenantId, schema.item.tenantId),
            inArray(its.mappingId, others.map((other) => other.id)),
            eq(its.domain, schema.item.domain),
            eq(item(its), item(schema.item)),
          ),
        )
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            sql`${id(schema.item)} <> ''`,
          ),
        )
        .groupBy(schema.item.id);
      // Of several emails with one Message-ID each account calls the one that it met first by that id alone (0092 T17). So the
      // same email can have two keys, and it is known by its copy.
      const byItsCopy =
        domain !== 'email'
          ? []
          : await db
              .select({ naturalKeyHash: schema.item.naturalKeyHash, targetId: id(schema.item), targetCollection: within(schema.item), theirs: its.contentHash })
              .from(schema.item)
              .innerJoin(
                its,
                and(eq(its.tenantId, schema.item.tenantId), inArray(its.mappingId, others.map((other) => other.id)), eq(its.domain, schema.item.domain), eq(id(its), id(schema.item))),
              )
              .where(
                and(eq(schema.item.tenantId, tenantId), eq(schema.item.mappingId, mappingId), eq(schema.item.domain, domain), sql`${id(schema.item)} <> ''`, itsOwnCopy, ne(item(its), item(schema.item))),
              );
      return [...new Map([...rows, ...byItsCopy].map((copy) => [copy.naturalKeyHash, copy])).values()].map(({ targetCollection, theirs, ...copy }) => ({
        ...copy,
        ...(targetCollection ? { targetCollection } : {}),
        ...(theirs ? { theirs } : {}),
      }));
    },

    whereCopiesStand: (tenantId, mappingId, domain) => whereCopiesStand(db, tenantId, mappingId, domain),

    async copiesInSeveralFolders(tenantId, mappingId, domain) {
      // The further copies, and the first copy of each item that has one.
      const further = alias(schema.item, 'further');
      const rows = await db
        .select({
          naturalKeyHash: schema.item.naturalKeyHash,
          placeOf: schema.item.placeOf,
          targetId: sql<string | null>`${schema.item.targetRef}->>'id'`,
          targetCollection: sql<string | null>`${schema.item.targetRef}->>'in'`,
        })
        .from(schema.item)
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            BELONGS_IN_THE_NEW_ACCOUNT,
            or(
              isNotNull(schema.item.placeOf),
              exists(
                db
                  .select({ one: sql`1` })
                  .from(further)
                  .where(
                    and(
                      eq(further.tenantId, tenantId),
                      eq(further.mappingId, mappingId),
                      eq(further.domain, domain),
                      eq(further.placeOf, schema.item.naturalKeyHash),
                    ),
                  ),
              ),
            ),
          ),
        )
        // The first copy before its further ones.
        .orderBy(sql`${schema.item.placeOf} ASC NULLS FIRST`, schema.item.naturalKeyHash);
      return rows.map(({ naturalKeyHash, placeOf, targetId, targetCollection }) => ({
        itemKeyHash: placeOf ?? naturalKeyHash,
        naturalKeyHash,
        targetId: targetId ?? '',
        ...(targetCollection ? { targetCollection } : {}),
      }));
    },

    async emailsUnderOneId(tenantId, mappingId) {
      // A row that was made from what the new account has keeps the id as it stands there, in its brackets.
      const messageId = sql<string>`btrim(${schema.item.naturalKey}, '<> ')`;
      const anEmail = and(
        eq(schema.item.tenantId, tenantId),
        eq(schema.item.mappingId, mappingId),
        eq(schema.item.domain, 'email'),
        isNull(schema.item.placeOf),
        ne(schema.item.status, 'superseded'),
      );
      const several = db.select({ messageId }).from(schema.item).where(anEmail).groupBy(messageId).having(sql`count(*) > 1`);
      const rows = await db
        .select({ messageId, naturalKeyHash: schema.item.naturalKeyHash, targetRef: schema.item.targetRef })
        .from(schema.item)
        .where(and(anEmail, inArray(messageId, several)))
        .orderBy(schema.item.naturalKeyHash);
      return rows.map(({ targetRef, ...email }) => {
        const { id, in: within, sent } = (targetRef ?? {}) as { id?: string; in?: string; sent?: number };
        return { ...email, targetId: id ?? '', ...(within ? { targetCollection: within } : {}), ...(typeof sent === 'number' ? { sentAt: sent } : {}) };
      });
    },

    async addressChangesOf(tenantId, mappingId, domain) {
      // The table as it is now, confirmed rows only (ADR-0055), named by the report.
      const rows = await db
        .select({
          oldKey: schema.addressChange.oldKey,
          oldAddress: schema.addressChange.oldAddress,
          newAddress: schema.addressChange.newAddress,
        })
        .from(schema.addressChange)
        .where(and(eq(schema.addressChange.tenantId, tenantId), eq(schema.addressChange.state, 'confirmed')));
      const digest = addressTableDigest(rows);
      // Every copy we wrote that carries a change or waits for one. A copy the
      // customer owns, one removed, or one never placed is not ours to stand
      // behind. A copy's digest is its own (0168 S4), so it is no longer
      // compared with the table's: the pass's own word, the change it found a
      // copy waits for, is what makes it older (S3), with a digest or without.
      const items = await db
        .select({
          naturalKeyHash: schema.item.naturalKeyHash,
          addressDigest: schema.item.addressDigest,
          addressDigestDue: schema.item.addressDigestDue,
          targetVersion: schema.item.targetVersion,
          addressLeftAt: schema.item.addressLeftAt,
        })
        .from(schema.item)
        .where(
          and(
            eq(schema.item.tenantId, tenantId),
            eq(schema.item.mappingId, mappingId),
            eq(schema.item.domain, domain),
            or(isNotNull(schema.item.addressDigest), isNotNull(schema.item.addressDigestDue)),
            inArray(schema.item.status, ['copied', 'updated', 'deleted_source']),
          ),
        );
      let changed = 0;
      const olderKeys: string[] = [];
      // Of those, the ones no pass and no press reaches: no version to guard
      // the write (S1; 0168, found on the way).
      const unguardedKeys: string[] = [];
      // And the ones left because their source changed after the switch,
      // which no press rewrites (0075; ADR-0055 decision 6, the owner's (b)).
      const leftKeys: string[] = [];
      for (const it of items) {
        if (waitsForAnAddressChange(it.addressDigest, it.addressDigestDue)) {
          olderKeys.push(it.naturalKeyHash);
          if (it.addressLeftAt !== null) leftKeys.push(it.naturalKeyHash);
          else if (!guardsAnAddressRewrite(it.targetVersion ?? undefined)) unguardedKeys.push(it.naturalKeyHash);
        } else if (it.addressDigest !== null) changed += 1;
      }
      // What the rest wait for, read as a pass reads it (D5).
      const waitsFor =
        olderKeys.length > unguardedKeys.length + leftKeys.length
          ? (await readAddressChangeWaitsFor(db, tenantId, mappingId))(domain)
          : undefined;
      return {
        digest,
        changed,
        olderKeys,
        ...(unguardedKeys.length > 0 ? { unguardedKeys } : {}),
        ...(leftKeys.length > 0 ? { leftKeys } : {}),
        ...(waitsFor !== undefined ? { waitsFor } : {}),
      };
    },

    async sourceCountWindow(tenantId, mappingId, domain): Promise<SourceCountWindow> {
      const [status] = await db
        .select({
          state: schema.migrationStatus.state,
          startedAt: schema.migrationStatus.startedAt,
          completedAt: schema.migrationStatus.completedAt,
          lastPassMetrics: schema.migrationStatus.lastPassMetrics,
        })
        .from(schema.migrationStatus)
        .where(
          and(
            eq(schema.migrationStatus.tenantId, tenantId),
            eq(schema.migrationStatus.mappingId, mappingId),
            eq(schema.migrationStatus.domain, domain),
          ),
        )
        .limit(1);
      const phases = await readPathPhases(db, tenantId, mappingId);
      const started = status ? lastCompletedPassStart(status) : undefined;
      return {
        ...(started !== undefined ? { lastCompletedPassStartedAt: started.toISOString() } : {}),
        // No phases read: not known to be past anything, so not past it.
        pastTheSwitch: phases !== null && !sourceStillDecides(phases, domain),
      };
    },
  };
}

/**
 * When the last COMPLETED pass of one data type started, from its status row
 * (the owner, 2026-11-24: count what arrived before it). Undefined when none
 * has completed.
 *
 * - `completed`: `started_at` is that pass's own start (`markInProgress`
 *   writes it at the top of every pass).
 * - Any other state: a later pass has begun and `started_at` is ITS start, so
 *   the completed one's is the time it completed less the wall time it took
 *   (`last_pass_metrics.wallMs`). Both survive the later pass's start. The
 *   wall time is measured inside the pass, so this lands at or after the real
 *   start, never before what the pass listed.
 */
export function lastCompletedPassStart(status: {
  readonly state: string;
  readonly startedAt: Date | string;
  readonly completedAt: Date | string | null;
  readonly lastPassMetrics: unknown;
}): Date | undefined {
  const at = (v: Date | string): Date => (v instanceof Date ? v : new Date(v));
  if (status.completedAt === null) return undefined;
  if (status.state === 'completed') return at(status.startedAt);
  const wallMs = (status.lastPassMetrics as { wallMs?: unknown } | null)?.wallMs;
  if (typeof wallMs !== 'number' || !Number.isFinite(wallMs) || wallMs < 0) return undefined;
  return new Date(at(status.completedAt).getTime() - wallMs);
}
