// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Run a confirmation pass — once, for both editions (workplan 0117 T2).
 *
 * `runConfirmationPass` (`@openmig/core`) decides; this is everything around
 * it: the readers over the real target, the ledger adapter that records what
 * was found, the run row, and the release. The managed worker had all of it
 * inline when slice 7 shipped, because managed was the only edition that could
 * start a pass.
 *
 * It is here now for the reason the fan-out is (2026-09-11, owner option (b)):
 * the appliance runs the same pass, and a second copy of this wiring is how
 * one edition quietly stops being the product.
 *
 * **Everything edition-specific is two arguments** — the ledger `source` (a pg
 * `Pool` for managed, a `LedgerDriver` for the appliance, PGlite included) and
 * the `OpenTarget` that builds one domain's target. Both already exist.
 *
 * ## The tenant scope, and why a long pass cannot hold one
 *
 * `withTenant` is a TRANSACTION — BEGIN, `SET LOCAL ROLE`, `SET LOCAL` tenant,
 * COMMIT — so it takes a connection for as long as its callback runs. A pass
 * over a family-sized account runs for many minutes, and one transaction held
 * open that long blocks vacuum, bloats the table and is what an
 * `idle_in_transaction_session_timeout` exists to kill. So:
 *
 *   - **reads page.** One scope per page of 500 rows, which is the store's own
 *     keyset batch. Between pages the connection is back in the pool.
 *   - **writes batch.** Findings buffer and flush in one scope per batch, which
 *     turns one transaction per item into one per five hundred, or per minute.
 *
 * Batching has to answer to the pass's rule 3 — *what was confirmed before a
 * failure stays confirmed* — so the flush is in a `finally`, not only at the
 * end of a happy path. Fifty thousand items read before the network dropped are
 * fifty thousand real answers, and a buffer that only flushed on success would
 * throw the last batch of them away.
 *
 * On the way out of a pass that did not throw, the pass flushes itself, as the
 * last step of its work and before it closes the run row: the `finally` alone
 * ran after the row already said `succeeded`, so a list read when the run
 * landed could miss the last batch, and a write that failed there was only
 * logged (an outside, read-only check of 2026-12-01, RSK-01 F13).
 *
 * ## One part of a read-back (2026-12-23)
 *
 * Each call runs ONE PART (`read-back.ts` in shared; the pass's rule 6), and
 * what a part needs to know of the ones before it is read here, from the ledger
 * and never from the caller: the run rows that carry the read-back's id say
 * when it began and which data types it reads, and the items say which of them
 * are still to be read. So a part whose process was killed goes on where it was
 * when the queue starts it again, and is not read from its first item.
 *
 * **The row opens before the target is asked anything.** Listing a large
 * destination takes minutes, in which the screen said nothing of the press and
 * a second press found nothing to join. A target that cannot be listed is then
 * a row that says so, too.
 */

import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { and, desc, eq, sql } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import {
  ConfirmationStore,
  RunStore,
  accessEndedNow,
  createLedgerVerificationReader,
  withTenant,
  type LedgerDriver,
  type OthersInto,
  type PgDatabase,
} from '@openmig/ledger';
import {
  recordedCopies,
  runConfirmationPass,
  type ConfirmationRecorder,
  type ConfirmationRunLog,
  type ConfirmableRowRef,
  type ConfirmationRunResult,
  type ConfirmedFinding,
  type TargetBudget,
} from '@openmig/core';
import {
  DISCOVERY_DOMAINS,
  GRANT_WITHDRAWN,
  READ_BACK_PART_DEADLINE_MS,
  isAccessEndedRefusal,
  isCredentialRefusal,
  log,
  readBackPartOf,
  type AccessEnded,
  type DiscoveryDomain,
  type MappingId,
  type ReadBackPart,
  type TenantId,
  loggableWords,
} from '@openmig/shared';

import { buildConfirmationReaders, type ConfirmationReaders } from './build-confirmation-readers.ts';
import type { OpenTarget } from './target-fan-out.ts';

/** One page of rows, and one page of writes. The store's own keyset batch. */
const BATCH = 500;

/**
 * And no answer is held longer than this. A process that is killed writes
 * nothing more, and a page of large files is hours of reading (2026-12-23).
 */
const HELD_AT_MOST_MS = 60_000;

/**
 * The ledger side of the pass, with a tenant scope per unit of work.
 *
 * `flush()` is exposed rather than left to a destructor: the pass calls it
 * before it closes its run row, and the caller again in a `finally`, so a pass
 * that dies keeps what it had already found (rule 3).
 */
export function confirmationRecorder(
  source: Pool | LedgerDriver,
  tenantId: TenantId,
  /** Which items a part is handed: those its read-back is about, and, past the first part, of those the unread. */
  of: { readonly since?: Date; readonly onlyUnread?: boolean } = {},
): ConfirmationRecorder & { flush(): Promise<void> } {
  let pending: Array<{
    runId: string;
    finding: { itemId: string; answer: ConfirmedFinding['answer'] };
  }> = [];
  let writtenAt = Date.now();

  const flush = async (): Promise<void> => {
    writtenAt = Date.now();
    if (pending.length === 0) return;
    // Taken before the await so a concurrent `record` cannot land in the batch
    // being written and then be dropped by the reset below.
    const batch = pending;
    pending = [];
    await withTenant(source, tenantId, async (db: PgDatabase) => {
      const store = new ConfirmationStore(db);
      for (const { runId, finding } of batch) {
        await store.record({ tenantId, runId, finding, ...(of.since ? { since: of.since } : {}) });
      }
    });
  };

  return {
    async *itemsToConfirm(args: {
      tenantId: TenantId;
      mappingId: MappingId;
      domain: DiscoveryDomain;
    }): AsyncIterable<ConfirmableRowRef> {
      // The store pages internally; this re-pages OUTSIDE the scope so the
      // connection is released between pages. `after` is the same keyset
      // cursor, kept here because the scope does not survive the page.
      let after: string | undefined;
      for (;;) {
        const page: ConfirmableRowRef[] = await withTenant(
          source,
          tenantId,
          async (db: PgDatabase) => {
            const rows: ConfirmableRowRef[] = [];
            for await (const row of new ConfirmationStore(db).itemsToConfirm({
              ...args,
              ...of,
              batch: BATCH,
              ...(after ? { after } : {}),
            })) {
              rows.push(row);
              if (rows.length >= BATCH) break;
            }
            return rows;
          },
        );
        if (page.length === 0) return;
        for (const row of page) yield row;
        after = page[page.length - 1]!.itemId;
        if (page.length < BATCH) return;
      }
    },

    async record(args) {
      pending.push({ runId: args.runId, finding: args.finding });
      if (pending.length >= BATCH || Date.now() - writtenAt >= HELD_AT_MOST_MS) await flush();
    },

    flush,
  };
}

/** The run row, opened and closed in its own short scopes. */
export function confirmationRunLog(
  source: Pool | LedgerDriver,
  tenantId: TenantId,
): ConfirmationRunLog {
  return {
    startRun: (input) =>
      withTenant(source, tenantId, (db: PgDatabase) => new RunStore(db).startRun(input)),
    finishRun: (runId, outcome, stats) =>
      withTenant(source, tenantId, (db: PgDatabase) =>
        new RunStore(db).finishRun(runId, outcome, stats),
      ),
    // Its own scope, like the other two, and for the same reason this whole
    // module exists: a pass runs for half an hour, and a connection held open
    // across it to report on it is a connection the pass itself cannot use.
    noteProgress: (runId, stats) =>
      withTenant(source, tenantId, (db: PgDatabase) =>
        new RunStore(db).noteProgress(runId, stats),
      ),
  };
}

/**
 * A whole read-back in this process, one part after the other until none asks
 * for another: the appliance's, which has no queue to hand a next part to
 * (2026-12-23). Nothing kills its parts, and they keep to the same hour all the
 * same, so a `running` row says as much here as on the managed edition.
 */
export async function readEverythingBack(
  args: Omit<Parameters<typeof runConfirmationOver>[0], 'readBackId' | 'deadline' | 'endsBy' | 'carryOn' | 'othersInto'> & {
    // Asked for, and not left out: this one is the appliance's, and its database does not know.
    readonly othersInto: OthersInto;
  },
): Promise<void> {
  const readBackId = randomUUID();
  const now = args.now ?? Date.now;
  let another: boolean;
  do {
    another = false;
    await runConfirmationOver({
      ...args,
      readBackId,
      deadline: now() + READ_BACK_PART_DEADLINE_MS,
      carryOn: async () => {
        another = true;
      },
    });
  } while (another);
}

/** A part, opened: its run row, and what it is to read. */
interface OpenedPart {
  readonly runId: string;
  readonly readBack: ReadBackPart;
  /** The data types to open: those it reads, less the ones an earlier part finished. */
  readonly toOpen: readonly DiscoveryDomain[];
  /** Another part, or an attempt of this one, came before it. */
  readonly later: boolean;
}

/**
 * Open this part's run row, with what the read-back's earlier rows say of it.
 *
 * Every other read-back row of the migration still `running` is closed first,
 * as cut off: one part at a time per migration is the queue's rule (its key is
 * `confirm:<mappingId>`; the appliance keeps its own register), so whatever
 * opened one of them is gone.
 */
async function openPart(args: {
  source: Pool | LedgerDriver;
  tenantId: TenantId;
  mappingId: MappingId;
  wanted: readonly DiscoveryDomain[];
  readBackId: string;
  trigger: 'manual' | 'schedule' | 'event';
  orchestratorRef?: string;
}): Promise<OpenedPart> {
  const { tenantId, mappingId } = args;
  return withTenant(args.source, tenantId, async (db: PgDatabase) => {
    const runs = new RunStore(db);
    for (const id of await runs.closeCutOff({ tenantId, mappingId, kind: 'confirm' })) {
      log.warn(`[confirm] ${mappingId}: run ${id} was cut off before it could close its row, so it is closed as failed.`);
    }

    const [newest] = await db
      .select({ stats: schema.run.stats })
      .from(schema.run)
      .where(
        and(
          eq(schema.run.tenantId, tenantId),
          eq(schema.run.mappingId, mappingId),
          eq(schema.run.kind, 'confirm'),
          sql`${schema.run.stats} -> 'readBack' ->> 'id' = ${args.readBackId}`,
        ),
      )
      .orderBy(desc(schema.run.createdAt))
      .limit(1);
    const begun = readBackPartOf(newest?.stats);

    // By the database's clock, which dates the copies it is compared with. The
    // next whole millisecond, since that is all a date here holds, and past
    // this one, since that is all the embedded database counts in: a copy
    // written in the same millisecond was written before the read-back began.
    const clock = (await db.execute(sql`SELECT extract(epoch FROM now()) * 1000 AS ms`)) as unknown as { rows: Array<{ ms: string | number }> };
    const since = begun?.since ?? new Date(Math.floor(Number(clock.rows[0]!.ms)) + 1).toISOString();

    // A data type its owner switched off meanwhile is read no further.
    const reads = args.wanted.filter((d) => begun?.domains?.includes(d) ?? true);
    const progress =
      begun === undefined ? undefined : await new ConfirmationStore(db).progressSince({ tenantId, mappingId, since: new Date(since) });
    const readBack: ReadBackPart = {
      id: args.readBackId,
      since,
      before: reads.reduce((n, d) => n + (progress?.get(d)?.items ?? 0) - (progress?.get(d)?.unread ?? 0), 0),
      ...(begun?.domains ? { domains: reads } : {}),
    };
    const runId = await runs.startRun({
      tenantId,
      mappingId,
      kind: 'confirm',
      trigger: args.trigger,
      ...(args.orchestratorRef !== undefined ? { orchestratorRef: args.orchestratorRef } : {}),
      stats: { readBack },
    });
    return {
      runId,
      readBack,
      toOpen: progress === undefined ? reads : reads.filter((d) => (progress.get(d)?.unread ?? 0) > 0),
      later: begun !== undefined,
    };
  });
}

/** What one part of a read-back answers to whoever ran it. */
export interface ConfirmationOutcome {
  readonly runId: string;
  readonly tally: { readonly verified: number; readonly total: number };
  readonly recorded: number;
  readonly paused: boolean;
  /** Set when the access ended while the pass ran, and why (workplan 0139 T7). */
  readonly stoppedBecause?: AccessEnded['because'];
  readonly stoppedBefore?: DiscoveryDomain;
  /** Set when the part stopped at its deadline, and whether a next one was asked for (the pass's rule 6). */
  readonly outOfTime?: ConfirmationRunResult['outOfTime'];
}

/**
 * Run one part of a read-back: open its row, build the readers, run the pass,
 * record what it found, release everything.
 *
 * The whole of a confirmation, minus the things an edition owns: where the
 * ledger lives, how a target is opened, and how a next part is started.
 */
export async function runConfirmationOver(args: {
  source: Pool | LedgerDriver;
  tenantId: TenantId;
  mappingId: MappingId;
  open: OpenTarget;
  /** Domains to confirm. Absent means every domain that can be read. */
  wanted?: readonly DiscoveryDomain[];
  /** The tenant's budget for the target's provider, when one is known (D9). */
  budget?: TargetBudget;
  trigger?: 'manual' | 'schedule' | 'event';
  /** The read-back this is a part of: every part, and every attempt of one, is handed the same id. */
  readBackId: string;
  /** When this part stops taking new items, epoch ms: `READ_BACK_PART_DEADLINE_MS` after its job began. */
  deadline: number;
  /** When it ends whatever it is reading, epoch ms, where its job is killed soon after: `READ_BACK_PART_ENDS_BY_MS`. */
  endsBy?: number;
  now?: () => number;
  /** Start the next part. Called only when this one stopped at its deadline, having read something. */
  carryOn: () => Promise<void>;
  /** The runner's own id for this job, for the run row (`orchestrator_ref`). */
  orchestratorRef?: string;
  /** Which other migrations go into the same new account, where the database does not know: an appliance's (0092 T41). */
  othersInto?: OthersInto | undefined;
}): Promise<ConfirmationOutcome> {
  const { source, tenantId, mappingId } = args;
  const runs = confirmationRunLog(source, tenantId);
  const opened = await openPart({
    source,
    tenantId,
    mappingId,
    wanted: args.wanted ?? DISCOVERY_DOMAINS,
    readBackId: args.readBackId,
    trigger: args.trigger ?? 'manual',
    ...(args.orchestratorRef !== undefined ? { orchestratorRef: args.orchestratorRef } : {}),
  });
  const { runId } = opened;
  let readBack = opened.readBack;

  let readers: ConfirmationReaders;
  try {
    // The data types an earlier part read have to be there for this one. Left
    // out, as the first part leaves one out that has no target, their items
    // would stay unread and the read-back would call itself done.
    const known = readBack.domains !== undefined;
    readers = await buildConfirmationReaders({
      open: args.open,
      recorded: (domain) =>
        withTenant(source, tenantId, (db: PgDatabase) => recordedCopies(createLedgerVerificationReader({ db, othersInto: args.othersInto }), tenantId, mappingId, domain)),
      wanted: opened.toOpen,
      ...(args.budget ? { budget: args.budget } : {}),
      ...(known ? { mustList: true } : {}),
    });
    const lost = known ? opened.toOpen.filter((d) => !readers.domains.includes(d)) : [];
    if (lost.length > 0) {
      await readers.close().catch(() => {});
      throw new Error(`the ${lost.join(' and ')} target this read-back was reading could not be opened`);
    }
    if (!known) {
      readBack = { ...readBack, domains: readers.domains };
      await runs.noteProgress(runId, { readBack });
    }
  } catch (err) {
    // The row was opened above, so it closes here (the pass's rule 1).
    if (isAccessEndedRefusal(err)) {
      // The builders' refusal: closed, or taken back, before this part could
      // begin. The same end as while it runs (rule 5), and nothing to try again.
      const stoppedBecause: AccessEnded['because'] =
        isCredentialRefusal(err) && err.refusal.code === GRANT_WITHDRAWN ? 'grant_withdrawn' : 'organisation_closed';
      await runs.finishRun(runId, 'cancelled', { itemsProcessed: 0, errors: 0, stoppedBecause, readBack });
      return { runId, tally: { verified: 0, total: 0 }, recorded: 0, paused: false, stoppedBecause };
    }
    await runs.finishRun(runId, 'failed', {
      itemsProcessed: 0,
      errors: 1,
      message: err instanceof Error ? err.message : String(err),
      readBack,
    });
    throw err;
  }

  const ledger = confirmationRecorder(source, tenantId, { since: new Date(readBack.since), onlyUnread: opened.later });
  try {
    const result = await runConfirmationPass({
      tenantId,
      mappingId,
      domains: readers.domains,
      readerFor: readers.readerFor,
      ledger,
      runs,
      runId,
      part: {
        readBack,
        deadline: args.deadline,
        ...(args.endsBy !== undefined ? { endsBy: args.endsBy } : {}),
        ...(args.now ? { now: args.now } : {}),
        carryOn: args.carryOn,
      },
      ...(readers.meter ? { meter: readers.meter } : {}),
      // Asked before each item the pass hands the target (0139 T7): the
      // readers above were built before the pass began, so a close or a grant
      // taken back while it runs is not seen by the builders that refuse one.
      // Both editions ask; the appliance's one organisation is always open and
      // nobody grants it access through a link, so there it never stops
      // anything.
      accessEnded: accessEndedNow(source, tenantId, mappingId),
    });
    return {
      runId: result.runId,
      tally: result.tally,
      recorded: result.recorded,
      paused: result.budgetPause !== undefined,
      ...(result.stoppedBecause ? { stoppedBecause: result.stoppedBecause } : {}),
      ...(result.stoppedBefore ? { stoppedBefore: result.stoppedBefore } : {}),
      ...(result.outOfTime ? { outOfTime: result.outOfTime } : {}),
    };
  } finally {
    // Rule 3: whatever was confirmed before a failure stays confirmed. A pass
    // that finished has flushed already, before it closed its run row (RSK-01
    // F13), and this finds nothing left; it is here for the pass that threw
    // first, so the throw keeps the last partial batch. `close()` is here so a
    // throw does not strand one connection per domain.
    await ledger.flush().catch((err: unknown) => {
      log.error(
        `[confirm] ${mappingId}: could not write the last batch of findings: ` +
          loggableWords(err),
      );
    });
    await readers.close().catch(() => {});
  }
}
