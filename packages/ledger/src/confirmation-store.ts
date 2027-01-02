// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// Where a confirmation pass's findings land (workplan 0117 T2, slice 3).
//
// Slice 2 built the pass — it re-reads an item on the target and turns what the
// target did into a `TargetAnswer`. This is the place that answer goes, and the
// read that turns a stored answer back into a row somebody can look at.
//
// ## Evidence in, claim out
//
// What is WRITTEN is the target's answer (`item.confirmed_answer`, five
// values). What is READ is a `ConfirmedRow`, derived every time by `rowFor`
// from that answer plus the ledger's own status. The word is never stored.
//
// That asymmetry is the whole design and migration 0045 argues it at length:
// evidence does not go stale, an interpretation does, and this plan has already
// corrected its own interpretation once — slice 1 shipped seven row states and
// slice 2 found an eighth. Rows carrying slice 1's frozen word would still be
// telling somebody an item is `missing` where the truth was `unchecked`.
//
// ## Nothing here starts a run
//
// The run row is `RunStore`'s (kind `confirm`, trigger `manual` for one a
// person pressed). This module only records what was found and reads it back.

import {
  answerFromStored,
  needsTargetRead,
  rowFor,
  storedAnswerFor,
  type AddressChangeWaitsFor,
  type ConfirmedRow,
  type DiscoveryDomain,
  type LedgerRecord,
  type MappingId,
  type TargetAnswer,
  type TenantId,
} from '@openmig/shared';
import { and, asc, count, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { PgDatabase } from './db.ts';
import * as schemaPg from './schema-pg.ts';
import { IS_MISSED_FOR_ITS_NAME } from './a-taken-name.ts';
import { HAS_ITS_NAME } from './left-behind.ts';
import { ITS_FINGERPRINT } from './the-fingerprint-on-a-row.ts';

/**
 * The placeholder for a status that needs no target read.
 *
 * The same value `confirmation-pass.ts` passes for those statuses, and named
 * here for the same reason: `rowFor` does not look at the answer for any of
 * them, so this is not a claim about the target. It must never be STORED —
 * `record` is only called for items the pass actually consulted.
 */
const NOT_CONSULTED: TargetAnswer = { onTarget: false };

/**
 * An item a read-back that began at `since` is about: its copy was last written
 * before that (2026-12-23). The answers come from a listing of the target made
 * after `since`, so a copy written later may be in no listing, and asking about
 * it would read as `missing`. By when the copy was WRITTEN, as the usage meter
 * dates one: a first copy stamps `first_seen_at`, a later one `last_synced_at`.
 */
const writtenBefore = (since: Date) =>
  sql`coalesce(${schemaPg.item.lastSyncedAt}, ${schemaPg.item.firstSeenAt}) < ${since.toISOString()}::timestamptz`;

/** Of those, one it still has to ask the target about: never answered, or answered for an earlier read-back. */
const stillToRead = (since: Date) =>
  and(
    inArray(schemaPg.item.status, [...schemaPg.item.status.enumValues].filter(needsTargetRead)),
    or(isNull(schemaPg.item.confirmedAt), lt(schemaPg.item.confirmedAt, since)),
  );

/**
 * Whether the answer on a row is about an EARLIER copy than the one there is
 * (2026-12-24): the copy was written again after the target was asked. In the
 * same millisecond it is the copy that came later, since an answer is written
 * down only about a copy from before its read-back began ({@link writtenBefore}).
 */
const isAboutAnEarlierCopy = (r: { readonly lastSyncedAt: Date | null; readonly confirmedAt: Date | null }): boolean =>
  r.lastSyncedAt !== null && r.confirmedAt !== null && r.lastSyncedAt.getTime() >= r.confirmedAt.getTime();

/**
 * One item a pass has to decide about — what the pass needs, plus the id the
 * recorder writes back to.
 *
 * Structurally a `ConfirmableItem` (`@openmig/core`) with `itemId` added. Not
 * imported from there: the ledger is underneath core, and a package that owns
 * the rows should not have to depend on the one that reasons about them.
 */
export interface ConfirmableRow {
  readonly itemId: string;
  readonly naturalKeyHash: string;
  readonly status: LedgerRecord['status'];
  readonly contentHash: string | null;
}

/** One item's finding, as the pass produces it. */
export interface ConfirmationFinding {
  readonly itemId: string;
  readonly answer: TargetAnswer;
}

/** A row of the list, with enough to identify the item it speaks for. */
export interface ConfirmedListRow extends ConfirmedRow {
  readonly itemId: string;
  readonly domain: DiscoveryDomain;
  readonly collection: string;
  readonly naturalKey: string;
  /**
   * The name a PERSON calls it, or `null` when none was recorded — a file
   * (whose key IS its name), mail (whose Subject is not decoded yet), and every
   * row written before 2026-09-17. A reader falls back to `naturalKey`.
   */
  readonly displayName: string | null;
  /**
   * When the target was asked about THIS copy. `null` = never, and a copy
   * written again since it was last asked about has not been: the row is
   * `unchecked`.
   */
  readonly confirmedAt: Date | null;
}

/**
 * Records what a confirmation pass found.
 *
 * Assumes the caller has established the tenant context (`withTenant`), like
 * every other store in this package.
 */
export class ConfirmationStore {
  private readonly db: PgDatabase;

  constructor(db: PgDatabase) {
    this.db = db;
  }

  /**
   * Write down what the target said about one item.
   *
   * `confirmedAt` and `confirmedByRun` are set in the same statement as the
   * answer, so the three cannot drift apart: an answer whose age nobody knows
   * is not evidence a person can weigh. By the DATABASE's clock, which dates the
   * copies and the read-back's beginning that the age is compared with: a
   * process a few minutes ahead of it would have called an answer newer than a
   * copy written after it.
   *
   * NOT ABOUT A COPY WRITTEN AGAIN SINCE THE READ-BACK BEGAN (`since`,
   * 2026-12-24). A read-back reads for hours beside the passes, and the listing
   * and the hash its answer comes from are of the copy before: written down
   * after the later copy, it called that one *differs*, or *verified*, though
   * nobody had read it. Such an item is not one this read-back is about any
   * more ({@link writtenBefore}); it keeps what it had, and the next one reads
   * it.
   */
  async record(args: {
    tenantId: TenantId;
    runId: string;
    finding: ConfirmationFinding;
    at?: Date;
    /** When the read-back this answer belongs to began. */
    since?: Date;
  }): Promise<void> {
    await this.db
      .update(schemaPg.item)
      .set({
        confirmedAnswer: storedAnswerFor(args.finding.answer),
        confirmedAt: args.at ?? sql`now()`,
        confirmedByRun: args.runId,
      })
      .where(
        and(
          eq(schemaPg.item.tenantId, args.tenantId),
          eq(schemaPg.item.id, args.finding.itemId),
          ...(args.since ? [writtenBefore(args.since)] : []),
        ),
      );
  }

  /**
   * Every item of one domain, streamed in id order, for a pass to work through.
   *
   * KEYSET-PAGED, not `LIMIT/OFFSET` and not one big `SELECT`. D7(a) authorised
   * confirming EVERY item of a family file account, and the two obvious shapes
   * both fail on exactly that account: loading it whole exhausts memory, and
   * `OFFSET` re-walks the rows it already skipped, so the pass gets slower the
   * further it gets. Ordering by `id` and asking for the ones after the last
   * one seen is flat.
   *
   * It also means a pass that dies halfway has still written what it confirmed:
   * each page is its own query, and `record` commits per item.
   *
   * Ordered by `id` rather than by anything a person would recognise, because
   * the order only has to be STABLE — `natural_key` is not unique across
   * collections, and a page boundary on a non-unique column silently drops or
   * repeats rows.
   */
  async *itemsToConfirm(args: {
    tenantId: TenantId;
    mappingId: MappingId;
    domain: DiscoveryDomain;
    /** Rows per query. Only a memory/round-trip trade — the result is identical. */
    batch?: number;
    /**
     * Resume after this item id — the keyset cursor, made an argument.
     *
     * The loop below already keeps one; this exposes it so a caller can page
     * ACROSS scopes rather than inside one. `withTenant` is a transaction, and
     * a pass over a family-sized account runs for many minutes: streaming it
     * from a single scope would hold one connection open for all of them. The
     * worker therefore asks for one page per scope and hands the last id back,
     * which is only possible if the resume point is sayable.
     *
     * It was NOT sayable at first, and the caller passed one anyway — an extra
     * property on a spread, which TypeScript does not flag. Every page then
     * started from the beginning: the same five hundred rows, for ever.
     */
    after?: string;
    /** Only the items a read-back that began at this moment is about ({@link writtenBefore}). */
    since?: Date;
    /** Of those, only the ones it has not read yet: what a later part of it is handed. */
    onlyUnread?: boolean;
  }): AsyncIterable<ConfirmableRow> {
    const size = args.batch ?? 500;
    let after: string | undefined = args.after;
    for (;;) {
      const page = await this.db
        .select({
          id: schemaPg.item.id,
          naturalKeyHash: schemaPg.item.naturalKeyHash,
          status: schemaPg.item.status,
          contentHash: ITS_FINGERPRINT,
        })
        .from(schemaPg.item)
        .where(
          and(
            eq(schemaPg.item.tenantId, args.tenantId),
            eq(schemaPg.item.mappingId, args.mappingId),
            eq(schemaPg.item.domain, args.domain),
            ...(args.since ? [writtenBefore(args.since)] : []),
            ...(args.since && args.onlyUnread ? [stillToRead(args.since)] : []),
            ...(after ? [gt(schemaPg.item.id, after)] : []),
          ),
        )
        .orderBy(asc(schemaPg.item.id))
        .limit(size);
      if (page.length === 0) return;
      for (const r of page) {
        yield {
          itemId: r.id,
          naturalKeyHash: r.naturalKeyHash,
          status: r.status as LedgerRecord['status'],
          contentHash: r.contentHash || null,
        };
      }
      after = page[page.length - 1]!.id;
      if (page.length < size) return;
    }
  }

  /**
   * How far a read-back that began at `since` is, per data type: the items it
   * is about, and how many of them it still has to read. One count, in the
   * database: it is asked once as a part begins.
   */
  async progressSince(args: {
    tenantId: TenantId;
    mappingId: MappingId;
    since: Date;
  }): Promise<ReadonlyMap<DiscoveryDomain, { readonly items: number; readonly unread: number }>> {
    const rows = await this.db
      .select({
        domain: schemaPg.item.domain,
        items: count(),
        unread: sql<number>`count(*) FILTER (WHERE ${stillToRead(args.since)})`.mapWith(Number),
      })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, args.tenantId),
          eq(schemaPg.item.mappingId, args.mappingId),
          writtenBefore(args.since),
        ),
      )
      .groupBy(schemaPg.item.domain);
    return new Map(rows.map((r) => [r.domain, { items: r.items, unread: r.unread }]));
  }

  /**
   * The list, as rows a person may read.
   *
   * Every row goes through `rowFor` — slice 1's rule, and the reason the
   * derived word is not in the database. An item nobody has confirmed has a
   * NULL answer and is read as `unreachable`, which `rowFor` turns into
   * `unchecked`: *we did not look*, which is exactly true and is not the same
   * sentence as *it is gone*. So is an item whose answer is about an earlier
   * copy ({@link isAboutAnEarlierCopy}): nobody looked at the one there is now.
   *
   * ## Ordered and pageable, for the same reason `itemsToConfirm` is
   *
   * D7(a) authorised confirming EVERY item of a family file account, so this
   * read is over the same rows that pass walks and a single unbounded `SELECT`
   * would load all of them into the process serving the request. The keyset is
   * `id`, identical to `itemsToConfirm`'s and for the identical reason:
   * `natural_key` is not unique across collections, so a page boundary on it
   * silently drops or repeats rows.
   *
   * **The ordering is not only about paging.** This read has TWO consumers —
   * the list on screen and the full export — and D10 asks for both. Unordered,
   * PostgreSQL is free to return the same rows in a different sequence to each,
   * and a person reconciling the downloaded file against the page would watch
   * rows move between two documents that are supposed to be the same account.
   */
  async rowsFor(args: {
    tenantId: TenantId;
    mappingId: MappingId;
    /** Rows per query. Absent means every row — fine for a test, not for a read. */
    batch?: number;
    /** Resume after this item id, the same sayable keyset `itemsToConfirm` takes. */
    after?: string;
    /**
     * What a copy that waits for an address change waits for, per data type
     * (`readAddressChangeWaitsFor`; ADR-0055, workplan 0168 T5, S3), read once
     * by the caller for the whole walk. Given, each row is marked by the
     * change it carries and the one a pass found it waits for, and a copy that
     * waits is never a match. Absent, no row is marked.
     */
    addressWaitsFor?: (domain: string) => AddressChangeWaitsFor;
  }): Promise<ConfirmedListRow[]> {
    const base = this.db
      .select({
        id: schemaPg.item.id,
        domain: schemaPg.item.domain,
        collection: schemaPg.item.collection,
        naturalKey: schemaPg.item.naturalKey,
        // Beside the identifier, never instead of it: a UID says which row this
        // is and the name says which item a person is looking at.
        displayName: schemaPg.item.displayName,
        status: schemaPg.item.status,
        nameTaken: sql<boolean>`coalesce(${IS_MISSED_FOR_ITS_NAME}, false)`,
        confirmedAnswer: schemaPg.item.confirmedAnswer,
        confirmedAt: schemaPg.item.confirmedAt,
        // When the copy was written again: an answer from before that is not
        // about it.
        lastSyncedAt: schemaPg.item.lastSyncedAt,
        // Read for the CLAIM, not for the comparison: the pass already did the
        // comparing and stored its answer. What this column still carries is
        // the scheme that produced it, and that is what decides whether the row
        // says "by hash" or "by the container's parts" (0042 T7 (c)).
        contentHash: schemaPg.item.contentHash,
        // The address table the copy was written under (ADR-0055), and the
        // change a pass found it waits for (0168 S3).
        addressDigest: schemaPg.item.addressDigest,
        addressDigestDue: schemaPg.item.addressDigestDue,
        // Whether a rewrite of it could be guarded (0168, found on the way).
        targetVersion: schemaPg.item.targetVersion,
        // Left after the switch, its source changed (0075; ADR-0055 decision 6).
        addressLeftAt: schemaPg.item.addressLeftAt,
      })
      .from(schemaPg.item)
      .where(
        and(
          eq(schemaPg.item.tenantId, args.tenantId),
          eq(schemaPg.item.mappingId, args.mappingId),
          HAS_ITS_NAME,
          ...(args.after ? [gt(schemaPg.item.id, args.after)] : []),
        ),
      )
      .orderBy(asc(schemaPg.item.id));
    const rows = args.batch === undefined ? await base : await base.limit(args.batch);

    return rows.map((r) => {
      // NO STORED ANSWER MEANS ONE OF TWO DIFFERENT THINGS, and the first
      // version of this read collapsed them.
      //
      // For a status `needsTargetRead` WAIVES — `skipped`, `left_behind`,
      // `pending`, `failed`, and the rest — a pass never asks the target and so
      // never records anything. Those rows keep a NULL forever, and reading it
      // as `unreachable` made them all say **`unchecked`**: *we did not check*.
      // That is false. Nothing needed checking: the ledger already knows they
      // were never placed, which is what `rowFor` says when the answer is the
      // placeholder those statuses ignore.
      //
      // For a status that DOES need the read, a NULL means the pass has not
      // reached this item yet, and `unreachable` — *we could not tell* — is
      // exactly right. Never `{ onTarget: false }`, which would put `missing`
      // on the list for every item still waiting its turn.
      //
      // Getting this wrong is not cosmetic on the one document somebody deletes
      // their originals from: it turns a fact we hold into an admission we do
      // not, and inflates the "could not tell" pile with rows that were never
      // in question.
      const status = r.status as LedgerRecord['status'];
      // And an answer about an earlier copy is no answer about this one.
      const stale = isAboutAnEarlierCopy(r);
      const answer: TargetAnswer = r.confirmedAnswer && !stale
        ? answerFromStored(r.confirmedAnswer)
        : needsTargetRead(status)
          ? { unreachable: true }
          : NOT_CONSULTED;
      const row = rowFor({
        domain: r.domain as DiscoveryDomain,
        status,
        answer,
        contentHash: r.contentHash,
        nameTaken: r.nameTaken,
        ...(args.addressWaitsFor !== undefined
          ? {
              addressDigest: {
                item: r.addressDigest ?? null,
                due: r.addressDigestDue ?? null,
                waitsFor: args.addressWaitsFor(r.domain),
                targetVersion: r.targetVersion ?? null,
                left: r.addressLeftAt !== null,
              },
            }
          : {}),
      });
      return {
        ...row,
        itemId: r.id,
        domain: r.domain as DiscoveryDomain,
        collection: r.collection,
        naturalKey: r.naturalKey,
        displayName: r.displayName ?? null,
        confirmedAt: stale ? null : (r.confirmedAt ?? null),
      };
    });
  }
}
