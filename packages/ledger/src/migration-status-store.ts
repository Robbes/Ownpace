// Copyright 2026 The Ownpace authors (Apache-2.0)
import {
  APP_EVENT_REFERENCE,
  classifyFailure,
  isFailureCategory,
  UNREAD_NOTE_PREFIX,
  unreadCollectionsNote,
  type UnreadCollection,
  type MigrationStatusStore,
  type MigrationStatus,
  type TenantId,
  type MappingId,
  type PassMetrics,
  isFailureSide,
  isPauseReason,
  type PauseReason,
  type SwitchedOffState,
  type DomainState,
  copiesOnlyRecent,
} from '@openmig/shared';
import type { PgDatabase } from './db.ts';
import { eq, and, inArray, isNotNull, like, sql } from 'drizzle-orm';
import * as schemaPg from './schema-pg.ts';
import type { DiscoveryDomain, FailureCategory, FailureSide } from '@openmig/shared';

/**
 * The item statuses `itemsSynced` counts, and the ones that make a
 * switched-off data type `stopped` rather than `skipped` (workplan 0125 T7).
 * One list, so the number on the status page and the number the startup line
 * gives are the same number.
 */
export const SYNCED_STATUSES = ['copied', 'updated', 'skipped'] as const;

/** A failure's four columns, emptied together: a side or a reference that outlived its cause would name nothing. */
const NO_FAILURE = { lastError: null, lastErrorCategory: null, failedSide: null, lastErrorReference: null } as const;

/** Rows from `db.execute`, which some drivers return bare and some under `rows`. */
function resultRows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  const rows = (result as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? (rows as T[]) : [];
}

/**
 * PostgreSQL implementation of MigrationStatusStore.
 * State is maintained (pending/in_progress/completed/failed/skipped/stopped),
 * while item counts are DERIVED from the item ledger records.
 */
export class PgMigrationStatusStore implements MigrationStatusStore {
  private readonly db: PgDatabase;

  constructor(db: PgDatabase) {
    this.db = db;
  }

  /** Ensure the tenant exists (idempotent). Called before scheduling mappings. */
  async ensureTenant(tenantId: TenantId, tenantName: string = 'Default tenant'): Promise<void> {
    await this.db
      .insert(schemaPg.tenant)
      .values({
        id: tenantId,
        name: tenantName,
        status: 'active',
        settings: {},
      })
      .onConflictDoNothing();
  }

  async initDomainStatus(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<void> {
    // Idempotent upsert: insert if not exists, otherwise no-op
    // Using raw SQL to ensure correct handling of composite unique constraint
    await this.db.execute(
      sql`INSERT INTO migration_status (id, tenant_id, mapping_id, domain, state, started_at, updated_at)
          VALUES (gen_random_uuid(), ${tenantId}, ${mappingId}, ${domain}, 'pending', now(), now())
          ON CONFLICT (tenant_id, mapping_id, domain) DO NOTHING`
    );
  }

  async markInProgress(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<void> {
    await this.db
      .update(schemaPg.migrationStatus)
      .set({
        state: 'in_progress',
        // THIS PASS's start, not the row's. `initDomainStatus` writes
        // started_at once (INSERT ... ON CONFLICT DO NOTHING) and until
        // 2026-08-11 nothing ever wrote it again, so `completedAt -
        // startedAt` — which is how usage-metering prices compute time —
        // measured the AGE OF THE ROW instead of the duration of the pass.
        // Live on the machine that read as 24.3 billable hours for a demo
        // that had done a few seconds of work. A number that grows on its
        // own with the calendar is not a measurement, and this one had a
        // price attached to it.
        startedAt: sql`now()`,
        updatedAt: sql`now()`,
        // A pass has STARTED, so whatever paused the last one is not this
        // one's state. Cleared here rather than only where a pause is written,
        // because this is the one call every pass makes first: a domain whose
        // ceiling reset overnight would otherwise still be showing yesterday's
        // "waiting for the daily limit" while it copies.
        pausedReason: null,
      })
      .where(
        and(
          eq(schemaPg.migrationStatus.tenantId, tenantId),
          eq(schemaPg.migrationStatus.mappingId, mappingId),
          eq(schemaPg.migrationStatus.domain, domain),
        ),
      );
  }

  async markCompleted(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    metrics?: PassMetrics,
  ): Promise<void> {
    await this.db
      .update(schemaPg.migrationStatus)
      .set({
        state: 'completed',
        completedAt: sql`now()`,
        // WHEN IT FIRST DID, which no later pass moves (migration 0081): the
        // automatic cadence counts its days from it (0157 T7), and counted
        // them from `completed_at` until 2026-12-30, which every pass that
        // gets through writes. A row without an end is being finished for the
        // first time, or again after *Copy everything*, whatever moment an
        // older build left here. A row from before the column has an end and
        // no first one, and gives the end it has.
        firstCompletedAt: sql`CASE WHEN ${schemaPg.migrationStatus.completedAt} IS NULL THEN now()
                                   ELSE COALESCE(${schemaPg.migrationStatus.firstCompletedAt}, ${schemaPg.migrationStatus.completedAt}) END`,
        updatedAt: sql`now()`,
        // The previous pass's error does not survive a clean one. Until
        // 2026-08-09 it did, and `/status` on the Windows appliance answered:
        //
        //   "domain": "email", "state": "completed",
        //   "itemsSynced": 500, "itemsFailed": 0,
        //   "lastError": "JMAP target password/token not found in environment"
        //
        // 500 of 500 copied, nothing failed, and a credential error printed
        // beside it -- from a pass hours earlier, before the credentials were
        // set. Nothing in the report says the error is historical, so the only
        // reading available to an operator is that something is still wrong.
        // A stale error next to a success is worse than no error at all: it
        // sends someone to fix what is already fixed (hard rule 9 -- a failure
        // must be reported as itself, and this one was reporting as a live
        // failure long after it stopped being one).
        //
        // Cleared HERE and not in markSwitchedOff: 'completed' is the one state
        // that positively asserts the domain finished, so 'there is no last
        // error' is true rather than merely unknown. Per-item failures are
        // unaffected -- they live in the failure queue and are counted in
        // itemsFailed, not here.
        lastError: null,
        // Cleared with the prose it describes. A category that outlived its
        // failure would read as a current problem on a screen showing none.
        lastErrorCategory: null,
        // And the side (0094 T5): a side that outlived its failure would send
        // somebody to rotate a credential that works.
        failedSide: null,
        // And the reference (0061): quoting it would send somebody looking for
        // a failure that is over.
        lastErrorReference: null,
        // No terminal state is also a live pause (migration 0041). Cleared
        // here, in markFailed and in markSwitchedOff as well as at the top of the
        // next pass, so that a row can never carry both and let a screen
        // render "finished" and "waiting" at once.
        pausedReason: null,
        // Only when the caller measured a pass. Writing nulls over a previous
        // pass's numbers would blank the dashboard on any path that completes
        // without measuring.
        ...(metrics ? { lastPassMetrics: metrics } : {}),
      })
      .where(
        and(
          eq(schemaPg.migrationStatus.tenantId, tenantId),
          eq(schemaPg.migrationStatus.mappingId, mappingId),
          eq(schemaPg.migrationStatus.domain, domain),
        ),
      );
  }

  /**
   * A 90-day migration's pass that reached the end of its window, completed,
   * unless *Copy everything* was pressed while it ran (2026-12-23): then the
   * end it reached is no longer the end, and the data type stays
   * `in_progress` for the pass that copies what is older. Answers whether it
   * marked it.
   *
   * The setting is read under a lock that press waits for, in the
   * transaction that marks, so the press falls before the reading or after
   * the mark, and `reopenFirstCopy` then takes the mark back.
   */
  async markWindowCompleted(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    metrics?: PassMetrics,
  ): Promise<boolean> {
    const [row] = await this.db
      .select({ override: schemaPg.mailboxMapping.sourceConfigOverride })
      .from(schemaPg.mailboxMapping)
      .where(and(eq(schemaPg.mailboxMapping.tenantId, tenantId), eq(schemaPg.mailboxMapping.id, mappingId)))
      .for('share');
    if (!copiesOnlyRecent(row?.override)) return false;
    await this.markCompleted(tenantId, mappingId, domain, metrics);
    return true;
  }

  /**
   * COPY EVERYTHING: these data types' first copy is open again (workplan
   * 0170 §5.3; 2026-12-23).
   *
   * A migration of only the last 90 days is completed by the pass that has
   * its window, and `completed_at` is what everything else reads as *the
   * first copy is done*. Broadened, it is not: the older items come next.
   * Left standing, that word had the page say *Kept in step*, and even *Ready
   * to switch*, while nothing older had been copied, the tick run what is a
   * first copy at the migration's own pace, and the person never told when it
   * was done, since only a pass that finishes a first copy asks
   * (`the-first-copy-email.ts`).
   *
   * `in_progress`, as a first copy between two passes reads: never `pending`,
   * which with no completed pass means that nothing was ever copied. A state
   * other than `completed` stands: the last pass's word, or its owner's.
   */
  async reopenFirstCopy(
    tenantId: TenantId,
    mappingId: MappingId,
    domains: ReadonlyArray<DiscoveryDomain>,
  ): Promise<void> {
    await this.db
      .update(schemaPg.migrationStatus)
      .set({
        state: sql`CASE WHEN ${schemaPg.migrationStatus.state} = 'completed' THEN 'in_progress' ELSE ${schemaPg.migrationStatus.state} END`,
        completedAt: null,
        // The pass that finishes it is the first again (migration 0081).
        firstCompletedAt: null,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.migrationStatus.tenantId, tenantId),
          eq(schemaPg.migrationStatus.mappingId, mappingId),
          inArray(schemaPg.migrationStatus.domain, [...domains]),
        ),
      );
  }

  /**
   * The domain stopped on purpose, and here is why (migration 0041).
   *
   * NOT `markCompleted`. That call asserts the domain finished — it says so in
   * its own comment above, which is the whole basis for clearing the last
   * error there. A domain that stopped at the day's download ceiling has
   * finished nothing: its cursors are where they were, and the next scheduled
   * pass carries on from them.
   *
   * The state is left ALONE, at the `in_progress` that `markInProgress` wrote
   * at the top of this pass. That is literally true of a migration that is in
   * progress across passes, and it is what stops a "last synced" time from
   * appearing beside a half-copied mailbox.
   *
   * The failure trio is cleared for exactly the reason `markCompleted` clears
   * it: reaching here means the pass RETURNED — `markFailed`, the one writer
   * of a failure's line, is only called when a pass threw. So an error still
   * standing here is from a pass that has since been superseded by a clean
   * one, and a stale error beside a scheduled pause reads as the cause of it.
   * The one other writer, `noteUnreadCollections`, runs after this in the same
   * pass, so a collection this pass left out is still named.
   */
  async markPaused(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    reason: PauseReason,
  ): Promise<void> {
    await this.db
      .update(schemaPg.migrationStatus)
      .set({
        pausedReason: reason,
        updatedAt: sql`now()`,
        lastError: null,
        lastErrorCategory: null,
        failedSide: null,
        lastErrorReference: null,
      })
      .where(
        and(
          eq(schemaPg.migrationStatus.tenantId, tenantId),
          eq(schemaPg.migrationStatus.mappingId, mappingId),
          eq(schemaPg.migrationStatus.domain, domain),
        ),
      );
  }

  /**
   * The pass ended by itself and threw nothing, so what an earlier pass failed
   * on is over (2026-12-30).
   *
   * For the ends that are neither a finish nor a pause: a pass that stopped at
   * its own deadline, as every pass of a large first copy does, and one that
   * has the last 90 days and leaves the older items to the next. `markCompleted`
   * and `markPaused` clear the failure for the same reason. These two did not,
   * so the line of a failure from a first copy's first day stood through every
   * pass that worked after it, until the last: on the migration's page, on
   * Accounts, and on a person's own link, which asks for the password again
   * while the line says that the sign-in ended (`person-grant-subject.ts`).
   *
   * Not for a pass that was told to stop. It may have stopped before it asked
   * either side anything, and then it proves nothing about them.
   *
   * Only a row that carries a failure is written, so a pass over a healthy
   * data type leaves its row as it was.
   */
  async forgetTheLastFailure(tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain): Promise<void> {
    await this.db
      .update(schemaPg.migrationStatus)
      .set({ ...NO_FAILURE, updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.migrationStatus.tenantId, tenantId),
          eq(schemaPg.migrationStatus.mappingId, mappingId),
          eq(schemaPg.migrationStatus.domain, domain),
          isNotNull(schemaPg.migrationStatus.lastError),
        ),
      );
  }

  /**
   * Another sign-in was stored on this side of these migrations, so a failure
   * that said the sign-in there had ended is answered (2026-12-30).
   *
   * It is about a password or a permission that is no longer there. Left on the
   * row, it outlived it for as long as the first pass with the new one ran:
   * `markInProgress` keeps the failure before it, and renews `updated_at`, by
   * which a person's link tells a failure from before their grant from one
   * after it. So the link asked them again for the password they had just
   * typed, for the hour or the days that pass and the ones after it took.
   *
   * ONLY `auth_expired`, AND ONLY ON THE SIDE IT NAMES. Another cause is not
   * known to be mended by a sign-in, and one the pass could not place may be
   * the other account's. Both stay until a pass says otherwise.
   *
   * The state goes back to `in_progress`, as a data type between two passes
   * reads. `failed` without a cause would say that something is wrong and not
   * what; the pass that is asked for next says how it is.
   */
  async signedInAgain(
    tenantId: TenantId,
    mappingIds: ReadonlyArray<MappingId>,
    side: FailureSide,
  ): Promise<void> {
    if (mappingIds.length === 0) return;
    await this.db
      .update(schemaPg.migrationStatus)
      .set({
        ...NO_FAILURE,
        state: sql`CASE WHEN ${schemaPg.migrationStatus.state} = 'failed' THEN 'in_progress' ELSE ${schemaPg.migrationStatus.state} END`,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.migrationStatus.tenantId, tenantId),
          inArray(schemaPg.migrationStatus.mappingId, [...mappingIds]),
          eq(schemaPg.migrationStatus.lastErrorCategory, 'auth_expired'),
          eq(schemaPg.migrationStatus.failedSide, side),
        ),
      );
  }

  /**
   * Name the collections this pass could not list, or clear what an earlier
   * pass said about them (0055 T3 (e), the owner's "2a"). See the port.
   *
   * Written where a failure's line is written, with the first collection's
   * category, its side and its reference, because that is
   * where the owner's screen shows what went wrong and the category's
   * sentence is the way out. The state is left alone: the pass did not finish
   * the data type, and the `in_progress` it began with is true across passes.
   */
  async noteUnreadCollections(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    unread: ReadonlyArray<UnreadCollection>,
  ): Promise<void> {
    const row = and(
      eq(schemaPg.migrationStatus.tenantId, tenantId),
      eq(schemaPg.migrationStatus.mappingId, mappingId),
      eq(schemaPg.migrationStatus.domain, domain),
    );
    const said = unreadCollectionsNote(domain, unread);
    if (!said) {
      // Only a note: a failure's line is the provider's prose, and clearing it
      // is for the pass's end to say (`markCompleted`, `markPaused`,
      // `forgetTheLastFailure`). The prefix is ours and
      // holds neither `%` nor `_`, so it matches itself and nothing else.
      await this.db
        .update(schemaPg.migrationStatus)
        .set({
          lastError: null,
          lastErrorCategory: null,
          failedSide: null,
          lastErrorReference: null,
          updatedAt: sql`now()`,
        })
        .where(and(row, like(schemaPg.migrationStatus.lastError, `${UNREAD_NOTE_PREFIX}%`)));
      return;
    }
    await this.db
      .update(schemaPg.migrationStatus)
      .set({
        lastError: said.note,
        lastErrorCategory: said.category,
        // The source, which would not list it, or the destination, which would not make it.
        failedSide: said.side,
        // One of the wrong shape is dropped rather than refused by the CHECK,
        // as `markFailed` does, which would lose the note itself.
        lastErrorReference: APP_EVENT_REFERENCE.test(said.reference) ? said.reference : null,
        updatedAt: sql`now()`,
      })
      .where(row);
  }

  async markFailed(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
    error: string,
    side?: FailureSide,
    reference?: string,
    stated?: FailureCategory,
  ): Promise<void> {
    await this.db
      .update(schemaPg.migrationStatus)
      .set({
        state: 'failed',
        lastError: error,
        // Which side, when the pass could tell (0094 T5, second slice). NULL
        // is written explicitly rather than left: the previous failure's side
        // must not survive into a failure that could not name one.
        failedSide: side ?? null,
        // Classified HERE, at the moment of failure (workplan 0110 T3): this
        // is where the connector's message is freshest and has travelled
        // nowhere. Stored rather than derived on read, so that editing the
        // matcher later cannot silently change the answer a customer was
        // already given. The prose is kept verbatim beside it — the category
        // is the actionable twin, not a replacement.
        //
        // THE SIDE GOES IN WITH IT (2026-09-17). A refusal reads the same in
        // prose wherever it happened, so the classifier could not tell a
        // source refusal from a target one and called every one of them
        // `target_refused` — sending a customer whose SOURCE would not hand a
        // file over to go and check the destination that had done nothing.
        // This is the one call site where both facts are in hand at once,
        // which is why the category is derived here rather than anywhere the
        // message later travels to. The two are written in the same statement
        // and cannot disagree.
        //
        // AND THE CATEGORY THE THROW SITE STATED (workplan 0160), which wins
        // over the matcher as it does for an item (0125 T4): a refusal this
        // code wrote, such as a Cirrux account whose Drive was disconnected,
        // names `auth_expired` itself, in a sentence no rule reads as one.
        // Our own database's fault comes stated too, `fault_on_our_side`
        // (workplan 0182 T10): its words read `auth_expired`.
        lastErrorCategory: classifyFailure(error, side, stated),
        // The reference the failure was recorded under (0061, 0129 T1), what
        // a person quotes. NULL written explicitly, like the side: a previous
        // failure's reference must not stand beside this one. One of the
        // wrong shape is dropped here rather than refused by the CHECK, which
        // would lose the failure itself.
        lastErrorReference: reference !== undefined && APP_EVENT_REFERENCE.test(reference) ? reference : null,
        // See markCompleted: a failure is not a scheduled pause, and a row
        // carrying both would say the domain is fine and broken at once.
        pausedReason: null,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(schemaPg.migrationStatus.tenantId, tenantId),
          eq(schemaPg.migrationStatus.mappingId, mappingId),
          eq(schemaPg.migrationStatus.domain, domain),
        ),
      );
  }

  async markSwitchedOff(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<SwitchedOffState> {
    // ONE STATEMENT counts, decides and writes, so the word and the number come
    // from the same moment: a copy removed between a count and a write cannot
    // leave `stopped` over nothing. An upsert, so no caller has to remember to
    // create the row first. `paused_reason` is cleared for the reason
    // markCompleted gives: a data type nobody is copying is not one waiting
    // for a window to reset.
    const statuses = sql.join(
      SYNCED_STATUSES.map((s) => sql`${s}`),
      sql`, `,
    );
    const result = await this.db.execute(sql`
      WITH copies AS (
        SELECT count(*)::int AS n
          FROM item
         WHERE tenant_id = ${tenantId}::uuid
           AND mapping_id = ${mappingId}::uuid
           AND domain = ${domain}
           AND status IN (${statuses})
      )
      INSERT INTO migration_status (id, tenant_id, mapping_id, domain, state, started_at, updated_at)
      SELECT gen_random_uuid(), ${tenantId}::uuid, ${mappingId}::uuid, ${domain},
             CASE WHEN copies.n > 0 THEN 'stopped' ELSE 'skipped' END, now(), now()
        FROM copies
      ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE
         SET state = EXCLUDED.state,
             paused_reason = NULL,
             updated_at = now()
      RETURNING state, (SELECT n FROM copies) AS copies
    `);
    const [row] = resultRows<{ state: string; copies: number | string }>(result);
    return row?.state === 'stopped'
      ? { state: 'stopped', copies: Number(row.copies) }
      : { state: 'skipped' };
  }

  async markSwitchedOn(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<void> {
    await this.db
      .update(schemaPg.migrationStatus)
      .set({ state: 'pending', updatedAt: sql`now()` })
      .where(
        and(
          eq(schemaPg.migrationStatus.tenantId, tenantId),
          eq(schemaPg.migrationStatus.mappingId, mappingId),
          eq(schemaPg.migrationStatus.domain, domain),
          // Only what a switch-off wrote. A data type that completed, failed or
          // is mid-pass keeps the state its last pass gave it.
          eq(schemaPg.migrationStatus.state, 'stopped'),
          // And never one its owner stopped (0128 T4): the appliance switches
          // on every data type its file names at each start-up, and that is
          // not a resume. Only the resume door clears the stop, first.
          sql`NOT EXISTS (SELECT 1 FROM path_lifecycle p
                           WHERE p.mapping_id = ${mappingId}::uuid AND p.domain = ${domain}
                             AND p.stopped_at IS NOT NULL)`,
        ),
      );
  }

  /**
   * A data type its owner stopped (0128 T4): `stopped`, even with nothing
   * copied yet, where a switch-off says `skipped` for none. An upsert, as
   * `markSwitchedOff` is, and `paused_reason` cleared for the same reason.
   */
  async markStoppedByOwner(
    tenantId: TenantId,
    mappingId: MappingId,
    domain: DiscoveryDomain,
  ): Promise<void> {
    await this.db.execute(sql`
      INSERT INTO migration_status (id, tenant_id, mapping_id, domain, state, started_at, updated_at)
      VALUES (gen_random_uuid(), ${tenantId}::uuid, ${mappingId}::uuid, ${domain}, 'stopped', now(), now())
      ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE
         SET state = 'stopped',
             paused_reason = NULL,
             updated_at = now()`);
  }

  async getStatus(
    tenantId: TenantId,
    mappingId: MappingId,
  ): Promise<MigrationStatus[]> {
    // Join migration_status with item to derive counts
    const rows = await this.db
      .select({
        status: schemaPg.migrationStatus,
        itemsSynced: sql<number>`COUNT(CASE WHEN ${inArray(schemaPg.item.status, [...SYNCED_STATUSES])} THEN 1 END)`,
        itemsFailed: sql<number>`COUNT(CASE WHEN ${schemaPg.item.status} = 'failed' THEN 1 END)`,
        bytesTransferred: sql<number | null>`COALESCE(SUM(CASE WHEN ${inArray(schemaPg.item.status, [...SYNCED_STATUSES])} THEN ${schemaPg.item.sizeBytes} ELSE 0 END), 0)`,
        // GREATEST passes over a null: a copy never written again has no
        // `last_synced_at`, and its first time is when it was made.
        lastItemAt: sql<string | Date | null>`MAX(GREATEST(${schemaPg.item.firstSeenAt}, ${schemaPg.item.lastSyncedAt}))`,
        // Its owner stopped it (0128 T4): the stop on its path, not the word a
        // pass wrote. A pass already copying this data type when it was
        // stopped finishes it and writes `completed`; the strip must still say
        // `stopped` (D6: a stop is kept beside the phase, not in pass state).
        stoppedByOwner: sql<boolean>`EXISTS (
          SELECT 1 FROM path_lifecycle p
            JOIN scope_selection s ON s.mapping_id = p.mapping_id AND s.domain = p.domain AND s.included
           WHERE p.mapping_id = ${schemaPg.migrationStatus.mappingId}
             AND p.domain = ${schemaPg.migrationStatus.domain}
             AND p.stopped_at IS NOT NULL)`,
      })
      .from(schemaPg.migrationStatus)
      .leftJoin(
        schemaPg.item,
        and(
          eq(schemaPg.item.tenantId, schemaPg.migrationStatus.tenantId),
          eq(schemaPg.item.mappingId, schemaPg.migrationStatus.mappingId),
          eq(schemaPg.item.domain, schemaPg.migrationStatus.domain),
        ),
      )
      .where(
        and(
          eq(schemaPg.migrationStatus.tenantId, tenantId),
          eq(schemaPg.migrationStatus.mappingId, mappingId),
        ),
      )
      .groupBy(
        schemaPg.migrationStatus.id,
        schemaPg.migrationStatus.tenantId,
        schemaPg.migrationStatus.mappingId,
        schemaPg.migrationStatus.domain,
        schemaPg.migrationStatus.state,
        schemaPg.migrationStatus.startedAt,
        schemaPg.migrationStatus.updatedAt,
        schemaPg.migrationStatus.completedAt,
        schemaPg.migrationStatus.lastError,
        schemaPg.migrationStatus.lastErrorCategory,
        schemaPg.migrationStatus.failedSide,
        schemaPg.migrationStatus.lastErrorReference,
        schemaPg.migrationStatus.lastPassMetrics,
        schemaPg.migrationStatus.pausedReason,
      )
      .orderBy(schemaPg.migrationStatus.domain);

    return rows.map((row) => ({
      id: row.status.id,
      tenantId: row.status.tenantId as TenantId,
      mappingId: row.status.mappingId as MappingId,
      domain: row.status.domain as DiscoveryDomain,
      state: (row.stoppedByOwner === true ? 'stopped' : row.status.state) as DomainState,
      itemsSynced: Number(row.itemsSynced),
      itemsFailed: Number(row.itemsFailed),
      bytesTransferred: Number(row.bytesTransferred ?? 0),
      ...(row.status.lastPassMetrics
        ? { lastPassMetrics: row.status.lastPassMetrics as PassMetrics }
        : {}),
      startedAt: row.status.startedAt instanceof Date
        ? row.status.startedAt.toISOString()
        : row.status.startedAt,
      updatedAt: row.status.updatedAt instanceof Date
        ? row.status.updatedAt.toISOString()
        : row.status.updatedAt,
      completedAt: row.status.completedAt instanceof Date
        ? row.status.completedAt.toISOString()
        : row.status.completedAt ?? undefined,
      ...(row.lastItemAt ? { lastItemAt: new Date(row.lastItemAt).toISOString() } : {}),
      lastError: row.status.lastError ?? undefined,
      // Read back through the guard rather than cast: the column is `text`
      // with no CHECK (the values are product vocabulary, revisable without a
      // lock), so a value written by an older or newer build must not become
      // a category the UI has no sentence for.
      ...(isFailureCategory(row.status.lastErrorCategory)
        ? { lastErrorCategory: row.status.lastErrorCategory }
        : {}),
      // Through the guard for the same reason, though here the CHECK already
      // holds the column to two values: the guard is what the type rests on.
      ...(isFailureSide(row.status.failedSide) ? { failedSide: row.status.failedSide } : {}),
      // The reference a person quotes (0061). The CHECK holds its shape; the
      // test here is what the type rests on, as for the side.
      ...(row.status.lastErrorReference && APP_EVENT_REFERENCE.test(row.status.lastErrorReference)
        ? { lastErrorReference: row.status.lastErrorReference }
        : {}),
      // Through the guard, never cast: `jsonb` accepts whatever the writer
      // put there, and a reason from an older or newer build must not reach a
      // screen with no sentence for it (migration 0041).
      ...(isPauseReason(row.status.pausedReason)
        ? { pausedReason: row.status.pausedReason }
        : {}),
      // Whose stop it is (0128 T4, slice 3c): the screens say *stopped by you*
      // for this one, and *switched off* for one the mapping file turned off.
      ...(row.stoppedByOwner === true ? { stoppedByOwner: true as const } : {}),
    }));
  }
}
