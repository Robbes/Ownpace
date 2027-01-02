// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Delta Sync Job
 *
 * Performs an incremental sync of changes since the last sync.
 * This job is typically run on a frequent schedule (e.g., every 5-15 minutes).
 *
 * Trigger: Scheduled (cron)
 */

// The rule for a host a tenant gives us, on before this run connects anywhere (0136 T1).
import './refuse-internal-addresses.ts';
import { z } from 'zod';
import { and, eq, gte } from 'drizzle-orm';
import {
  autoApplyRelocations,
  runShadowPass,
  runCalendarSync,
  runContactSync,
  runFileSync,
  runTaskSync,
  type FileSyncDeps,
  categoryOfAnAccountsFailure,
  copyingThe,
  failureSideOf,
  itemsHandled,
  OLD_COPIES_IN_ONE_PASS_MS,
  OLD_COPIES_UNTIL_IN_A_PASS_MS,
  passCounts,
  removeOldCopiesAsOrdered,
  textToKeep,
} from '@openmig/core';
import { budgetPauseToReason, bytesToCopyAgain, copiedAgain, HALT_IN_WORDS, isWindowedDomain, loggableWords, leftOutInTheLog, oldCopiesCutOff, oldCopiesUnderWay } from '@openmig/shared';
import {
  aRunRowForAMigrationGone,
  migrationIsGone,
  passStepBefore,
  whyThePassStops,
  whyThisDataTypeStops,
  type PassHalt,
  type PassSkip,
} from './stopping-a-pass.ts';
import { leavesAReference, planeErrorFor, planeErrorForEach, type RecordedFailure } from './what-a-run-leaves.ts';
import { signInWasReplaced, storedSignIns, turnsOf, type StoredSignIns } from './a-sign-in-replaced-meanwhile.ts';
import type { RunContext } from './run-context.ts';
import { startOverInThisRun } from './start-over-in-a-run.ts';
import { announceFirstCopy } from './the-first-copy-email.ts';
import { sayItNeedsYou, type WhyItFailed } from './the-needs-you-email.ts';
import type {
  TenantId,
  MappingId,
  BudgetPause,
  DeadlinePause,
  HaltPause,
  PassClock,
  PassMetrics,
  UnreadCollection,
} from '@openmig/shared';
import type { DeltaSyncOutput, DomainOutcome } from './final-sync.ts';
import { buildDepsFromMapping, buildDomainDepsFromMapping, readRecentOnly } from '@openmig/orchestration/build-deps-from-mapping';
import { planWindow, runWithWindow, type WindowedResult } from '@openmig/orchestration/recent-window-pass';
import type { CursorStore, PassWindow } from '@openmig/shared';
import { scannedNothingSaid, type ScannedNothing } from '@openmig/shared';
import { enabledDomains, describeAbsentDomains } from '@openmig/orchestration/enabled-domains';
import {
  withTenant,
  letInWhatWaitedForRoom,
  PgCursorStore,
  PgMigrationStatusStore,
  RunStore,
} from '@openmig/ledger';
import { PgBytesMovedStore, ceilingHoldReason, dataAmount, firstCopyGate, holdsAtCeiling, readCeiling } from '@openmig/managed';
import * as schemaPg from '@openmig/ledger/schema-pg';
import {
  log,
  passDeadlineFrom,
  passOrder,
  domainDeadline,
  domainFailedEvent,
  recordAppEvent,
} from '@openmig/shared';
import { openTaskPools } from './task-pools.ts';

/**
 * ADR-0031 (accepted 2026-08-16): apply open relocations unattended, after a
 * completed file pass, on mappings that opted in.
 *
 * The flag is read FRESH from the mapping row at execution time — the pass
 * is a window, and the mapping being switched off during it must win — and so
 * is the file data type's phase (2026-10-05): after cutover core applies
 * nothing, and this says so in the run log. All of
 * the deciding happens in core's `autoApplyRelocations` (the four ADR gates in
 * front of the same `applyRelocation` a human's button presses); this function
 * is the managed edition's attribution half: every removal lands an
 * `apply_receipt` row (action `relocation`, so the Moves screen answers from
 * it like any other apply) and an `audit_log` row, both naming
 * `system:auto-apply` — never a human who did not act.
 */
async function autoApplyOpenRelocations(
  tenantId: string,
  mappingId: string,
  runId: string,
  deps: Pick<FileSyncDeps, 'ledger' | 'target' | 'stillTheAuthority'>,
  passStartedAt: string,
): Promise<void> {
  const rows = await withTenant(pool, tenantId, (db) =>
    db
      .select({
        auto: schemaPg.mailboxMapping.autoApplyRelocations,
        prefix: schemaPg.mailboxMapping.targetFolderPrefix,
      })
      .from(schemaPg.mailboxMapping)
      .where(eq(schemaPg.mailboxMapping.id, mappingId)),
  );
  if (rows[0]?.auto !== true) return;

  const report = await autoApplyRelocations(
    {
      tenantId: tenantId as TenantId,
      mappingId: mappingId as MappingId,
      domain: 'file',
      ledger: deps.ledger,
      target: deps.target,
      autoApplyRelocations: true,
      // The file data type's phase, asked fresh at the apply through the
      // question the deps builder made from `readPathPhases` (2026-10-05):
      // after cutover the apply removes nothing. Read like the flag above,
      // at execution time, because the pass is a window and an execute
      // during it must win.
      stillTheAuthority: deps.stillTheAuthority,
      ...(rows[0]?.prefix ? { targetFolderPrefix: rows[0].prefix } : {}),
      onApplied: async ({ naturalKeyHash, kind }) => {
        await withTenant(pool, tenantId, async (db) => {
          // The receipt only: the audit row is written by core itself now
          // (workplan 0048), one writer for both editions.
          await db.insert(schemaPg.applyReceipt).values({
            tenantId,
            mappingId,
            naturalKeyHash,
            action: 'relocation',
            state: 'applied',
            finishedAt: new Date(),
            kind,
            reason: 'auto-applied by system:auto-apply (ADR-0031; this mapping opted in)',
          });
        });
      },
    },
    passStartedAt,
  );

  // The run log is where an owner reads what a pass did; silence here would
  // be exactly the silent tidying ADR-0031 forbids. After cutover the queue
  // was not read, so no count of it is given (2026-10-05).
  const line =
    report.stoppedCode === 'after_cutover'
      ? 'relocation auto-apply not run: after cutover the old account no longer decides what exists ' +
        '— nothing was removed, and the target keeps both copies of anything moved there'
      : report.stopped
        ? `relocation auto-apply: ${report.considered} open, ${report.applied.length} applied — stopped: ${report.stopped}`
        : `relocation auto-apply: ${report.applied.length} old copies removed automatically ` +
          `(system:auto-apply), ${report.leftForReview.length} left for review`;
  await withTenant(pool, tenantId, async (db) => {
    await new RunStore(db).logEvent(tenantId as TenantId, runId, 'info', line, {
      domain: 'file',
      autoApplied: report.applied.length,
      leftForReview: report.leftForReview.length,
    });
  });
}

/**
 * THE OLD COPIES THAT SOMEBODY ORDERED WITH ONE PRESS (0058 T31), after a file pass: this edition's half of core's
 * `removeOldCopiesAsOrdered`. Each removal has its receipt, as a press for one has, and the run log says how many.
 */
async function removeOrderedOldCopies(
  tenantId: string,
  mappingId: string,
  runId: string,
  deps: Pick<FileSyncDeps, 'ledger' | 'target' | 'stillTheAuthority' | 'cursors'>,
  passBegan: number,
): Promise<void> {
  if (!deps.cursors) return;
  const of = { cursors: deps.cursors, tenantId: tenantId as TenantId, mappingId: mappingId as MappingId };
  // Or one before this was cut off while it removed some: those are taken down, also where somebody stopped the order since.
  if ((await oldCopiesUnderWay(of)) === undefined && (await oldCopiesCutOff(of)) === undefined) return;
  const [row] = await withTenant(pool, tenantId, (db) =>
    db.select({ prefix: schemaPg.mailboxMapping.targetFolderPrefix }).from(schemaPg.mailboxMapping).where(eq(schemaPg.mailboxMapping.id, mappingId)),
  );
  const report = await removeOldCopiesAsOrdered(
    {
      ...of,
      domain: 'file',
      ledger: deps.ledger,
      target: deps.target,
      // Asked fresh, for each of them: after cutover none is removed.
      stillTheAuthority: deps.stillTheAuthority,
      ...(row?.prefix ? { targetFolderPrefix: row.prefix } : {}),
      whyItStops: () => whyThisDataTypeStops(pool, of.tenantId, of.mappingId, 'file'),
      onRemoved: async ({ naturalKeyHash, kind, since }) => {
        const receipt = schemaPg.applyReceipt;
        await withTenant(pool, tenantId, async (db) => {
          if (since !== undefined) {
            const its = and(eq(receipt.mappingId, mappingId), eq(receipt.naturalKeyHash, naturalKeyHash), eq(receipt.action, 'relocation'), eq(receipt.state, 'applied'));
            const written = await db.select({ id: receipt.id }).from(receipt).where(and(its, gte(receipt.finishedAt, new Date(since)))).limit(1);
            if (written.length > 0) return;
          }
          await db.insert(receipt).values({
            tenantId,
            mappingId,
            naturalKeyHash,
            action: 'relocation',
            state: 'applied',
            finishedAt: new Date(),
            kind,
            reason: 'removed by one press of its owner for all old copies (workplan 0058 T31)',
          });
        });
      },
    },
    Math.min(Date.now() + OLD_COPIES_IN_ONE_PASS_MS, passBegan + OLD_COPIES_UNTIL_IN_A_PASS_MS),
  );
  if (report === undefined) return;
  await withTenant(pool, tenantId, async (db) => {
    await new RunStore(db).logEvent(
      tenantId as TenantId,
      runId,
      'info',
      `old copies of files that moved: ${report.removed} removed by one press, ${report.stayed} left where they are` +
        (report.ended === 'goes_on' ? ', and the next pass goes on with the rest' : ''),
      { domain: 'file', removed: report.removed, leftForReview: report.stayed, ...(report.because !== undefined ? { because: report.because } : {}) },
    );
  });
}

// Job input schema
const SYNC_DOMAINS = ['file', 'email', 'calendar', 'contact', 'task'] as const;

export const DeltaSyncJobSchema = z.object({
  tenantId: z.string().uuid(),
  mappingId: z.string().uuid(),
  domains: z.array(z.enum(SYNC_DOMAINS)).optional(),
  /**
   * Scan from the beginning instead of from the stored cursor — `true` for
   * every domain this pass runs, or a LIST to pick which.
   *
   * ## Why this exists at all
   *
   * There used to be a second task, `run-full-sync`, whose whole difference
   * from this one was that it passed no cursor store. Everything else about
   * it was this file, minus every improvement made since: no per-domain
   * `migration_status` rows, no pause handling, no deadline, no failure
   * category — and, because it called `runShadowPass` directly rather than
   * looping the domains, **it synced MAIL AND NOTHING ELSE**. A customer who
   * pressed a full re-sync on a mapping carrying calendars, contacts, files
   * and tasks got their mail copied and a success report. That is the same
   * defect `resolveDiscoveryJob` records from 2026-09-07, one layer down: the
   * mail path mistaken for the whole product.
   *
   * One job, one option. The cursors were the only real difference.
   *
   * ## Why a LIST and not a flag
   *
   * The operational question is almost never "redo everything". It is "tasks
   * came out wrong, redo those" — and a whole-mapping rescan to fix one
   * domain re-reads a mailbox that was already right, against a source with a
   * daily byte ceiling (workplan 0090) that the re-read spends for nothing.
   *
   * ## What it does NOT do
   *
   * It does not reset the stored cursors (owner's decision, 2026-09-08: "that
   * is a different decision"). `cursors` is the STORE, so withholding it makes
   * the pass both read no cursor and write none — the saved position is left
   * exactly where it was, and the next ordinary pass resumes from it. A full
   * scan is a thing this pass does, not a thing it leaves behind.
   */
  forceFullScan: z.union([z.boolean(), z.array(z.enum(SYNC_DOMAINS))]).optional(),
  /**
   * A person asked for this pass, by *Sync now* or on the way to the switch: it
   * takes every draft. Absent, the pass came by itself, and leaves a draft
   * alone until it has rested a day (0092 T19).
   */
  draftsToo: z.boolean().optional(),
});

export type DeltaSyncJobPayload = z.infer<typeof DeltaSyncJobSchema>;

// Its pools, from the one module that builds a per-tenant task's (0138 T1):
// the tenant pool on APP_DATABASE_URL, app_user, under row security, and the
// audit key's pool of one on the owner's URL. It points this process's sinks
// too: the operator's log page (0129 T1) at the tenant pool, the audit lines
// (0129 T4) at the key's pool, the one read app_user may not make.
const { tenant: pool } = openTaskPools();

// NOTHING ABOUT BILLING LIVES HERE ANY MORE (workplan 0121 T3).
//
// This file has shed three generations of it. First a `PRICING` literal, which
// duplicated the API's copy so two numbers in two packages had to agree. Then
// `resolveTenantPricing` plus two `usage_metric` upserts, which fixed that and
// left a billing write inside the per-domain `try` — where a constraint or an
// exhausted pool was reported to the customer as their mail failing to
// migrate. Now neither: compute DERIVES from the `run` row this task already
// opens and closes, so a pass records what it did and prices nothing.
//
// What it still owes billing is one field: `domainSeconds` in `run.stats`,
// which is where the per-domain grain went when the per-domain rows left.

// One running pass per mapping, ever: the queue is `singleton`, serialised by
// the mapping's id, which the sync tick and every door pass (the job catalog,
// `@openmig/scheduler/pg-boss`; 0022 T2). A slow pass serialises the next one
// instead of overlapping it.
//
// THE MACHINE A COPY PASS RUNS ON (workplan 0143 T1 step 2): half a CPU and
// 512 MB, of which V8 gets 410. Trigger.dev's `small-1x`, named on this task
// until alpha.18 (0167 T9); on pg-boss the catalog's `maxOldSpaceMb` caps each
// run's heap, and the worker container is sized per run from it. Measured
// 2026-09-28 on the owner's Dropbox pass: 307 MiB at its peak, copying a
// 409 MB file, and 120 to 160 MiB while it was not copying (0150, Status).

/**
 * This task's run, as the pg-boss worker serves it (ADR-0054; workplan 0167
 * T6), with the context `run-context.ts` describes.
 */
export const runDeltaSyncRun = leavesAReference(
  'run-delta-sync',
  async (payload: unknown, context: RunContext) => {
    // Type assertion since schemaTask validates the payload
    const typedPayload = payload as DeltaSyncJobPayload;
    
    // SECURITY: Fail closed if tenantId missing
    if (!typedPayload.tenantId) {
      throw new Error('tenantId is required in job payload');
    }

    log.info('Starting delta sync', {
      tenantId: typedPayload.tenantId,
      mappingId: typedPayload.mappingId,
      domains: typedPayload.domains,
    });

    const tenantId = typedPayload.tenantId as TenantId;
    const mappingId = typedPayload.mappingId as MappingId;
    // No explicit domain list means "the mapping's OWN selection", never "all
    // four" — scope_selection is the owner's call, and enabledDomains is the
    // same query the sync tick uses, so a manual run and a scheduled one
    // cannot disagree (the #207 lesson, relearned live 2026-08-11: the API's
    // "run now" enqueue passes no domains, and the old all-four default built
    // calendar DAV deps from an email-only mapping's IMAP connection).
    // Resolved even when the caller named its own domains, because the run log
    // below has to tell "the owner did not select this" apart from "this run
    // was asked for less", and only scope_selection knows which is which.
    const selected = await enabledDomains(pool, tenantId, mappingId);
    // SMALL FIRST (workplan 0143 T5): contacts, calendars and tasks, then mail
    // and files, whatever order the mapping or the caller listed them in, so a
    // large mailbox's first copy no longer holds back everything behind it.
    const domains = passOrder(typedPayload.domains ?? [...selected]);

    /**
     * Does THIS domain scan from the beginning this pass?
     *
     * Withholding `cursors` is the whole mechanism: the domain sync reads a
     * previous position only `if (cursors)` and saves one only `if (cursors)`,
     * so a full scan reads everything and leaves the saved position untouched.
     */
    const scansFromTheBeginning = (domain: string): boolean =>
      typedPayload.forceFullScan === true ||
      (Array.isArray(typedPayload.forceFullScan) && typedPayload.forceFullScan.includes(
        domain as (typeof SYNC_DOMAINS)[number],
      ));

    /**
     * WHEN THIS PASS STOPS TAKING NEW WORK.
     *
     * Computed once, here, for the whole pass. Each data type is handed its
     * share of what is left of it (`domainDeadline`, in the loop below), never
     * the whole of it and never past it: five domains each given the whole
     * budget is five times the budget, and the runner's kill does not care how
     * the time was divided. What the deadline bounds is THIS RUN.
     *
     * From now rather than from the run row's `started_at`: the difference is
     * a database round trip, and anchoring to the later of the two is the
     * direction that runs OVER the budget.
     */
    const passBegan = Date.now();
    const deadline = passDeadlineFrom(passBegan);

    /**
     * A PASS FOR A MIGRATION THAT IS GONE ends here, without an error (the
     * owner's choice of 2026-12-06, for alpha.30; `migrationIsGone`). The
     * tick queued it, and the migration's owner deleted the migration before
     * it started: there is nothing left to copy, and nothing failed. It used
     * to fail at its run row's reference to the migration, on every retry,
     * and leave a failed job for a migration nobody has any more. Nothing was
     * opened, so nothing is closed. A caller waiting for this pass reads the
     * stop it would have made before its first data type: the migration no
     * longer runs, so a final sync that asked for a data type is not finished
     * (`finalSyncReport`).
     */
    const endsBeforeItsRow = (stoppedBecause: PassHalt, line: string) => {
      log.info(line, { tenantId, mappingId });
      const report: DeltaSyncOutput = {
        asked: domains,
        domains: {},
        ...(domains[0] !== undefined ? { stoppedBefore: domains[0] } : {}),
        stoppedBecause,
      };
      return { success: true, tenantId: typedPayload.tenantId, mappingId: typedPayload.mappingId, ...report };
    };
    const endsForAMigrationGone = () =>
      endsBeforeItsRow(
        'no_longer_runs',
        '[delta-sync] pass not started: this migration was deleted after the pass was queued — ' +
          'nothing failed, and there is nothing left to copy',
      );
    if (await migrationIsGone(pool, tenantId, mappingId)) return endsForAMigrationGone();
    /**
     * NOR DOES ONE BEGIN WHILE ANOTHER MIGRATION TAKES ITS COPIES OUT of the
     * same new account (workplan 0190). The tick starts none then, and *Sync
     * now* refuses, so this is a pass that was queued before, or one that
     * *Start* asked for. It leaves no row: a row is a pass to the cadence, and
     * on Free the next one would come a day after it. Asked once more with the
     * row open, before each data type: of a pass and a removal that begin in the
     * same moment at least one sees the other.
     */
    if ((await whyThePassStops(pool, tenantId, mappingId)) === 'another_starts_over') {
      return endsBeforeItsRow('another_starts_over', `[delta-sync] pass not started: ${HALT_IN_WORDS.another_starts_over} — nothing failed`);
    }

    // Open the run-ledger row up front so an in-flight run is visible in the UI
    // and a crash leaves a `running` row rather than no trace at all.
    // The runner's own id for this run, as the runner handed it
    // (run-context.ts). Absent rather than wrong if the shape ever changes
    // again: an absent handle degrades to the age-based path, a wrong one
    // points the quiesce at somebody else's run.
    const orchestratorRef = context.runId;
    let runId: string;
    try {
      runId = await withTenant(pool, tenantId, async (db) => {
        const runs = new RunStore(db);
        // THE ROW THIS JOB'S EARLIER ATTEMPT LEFT, WHERE IT WAS KILLED
        // (2026-12-23): closed here, in the transaction that opens this one's.
        // Left open it held the migration, and a place among the passes at
        // once, for two hours beside the attempt that took its place. Certain,
        // because the queue hands a job to one attempt at a time
        // (`cut-off-runs.ts`), and only this job's rows are touched.
        if (orchestratorRef) {
          for (const id of await runs.closeCutOff({ tenantId, mappingId, orchestratorRef })) {
            log.warn(`[delta-sync] mapping ${mappingId}: run ${id}, an earlier attempt of this job, was cut off; its row is closed as failed.`);
          }
        }
        return runs.startRun({
          tenantId,
          mappingId,
          kind: 'incremental',
          trigger: 'schedule',
          // The orchestrator's own id for this run. It used to be left unset —
          // "wire it when the v4 task model lands" — and v4 is what we run now
          // (the pg-boss job's id, as the worker forked the run, never
          // guessed; run-context.ts).
          //
          // It is not bookkeeping. Without a handle, a row that says `running`
          // is an unfalsifiable claim: the erasure quiesce (0085 T8) cannot ask
          // whether the process behind it still exists, so it can only wait, and
          // a row left behind by a killed worker blocks a promised erasure for
          // ever. This is what makes the question answerable.
          ...(orchestratorRef ? { orchestratorRef } : {}),
        });
      });
    } catch (error) {
      // Deleted after the question above and before this insert: the
      // insert's own refusal says it is gone, and the pass ends the same way.
      if (aRunRowForAMigrationGone(error)) return endsForAMigrationGone();
      // Anything else leaves as it did before this catch: through
      // `planeErrorFor`, which the task's wrapper would have called, and
      // which hands an error it made through unchanged. No data type has
      // run yet, so no failure is left behind it.
      throw await planeErrorFor(error, { task: 'run-delta-sync', tenantId, mappingId });
    }

    /**
     * AN ORDER TO START OVER COMES IN THE PLACE OF THIS PASS (workplan 0190 T5; `start-over-in-a-run.ts`). Asked before anything is asked of a data
     * type, and whatever the migration's status says: while the order stands nothing may be copied into an account that is being emptied.
     * Its run closes its own row. A caller that waits for a pass, as a cutover's final sync does, reads that none of its data types
     * had a turn, and why.
     */
    if (await startOverInThisRun(pool, { tenantId, mappingId, runId, began: passBegan })) {
      const report: DeltaSyncOutput = {
        asked: domains,
        domains: {},
        ...(domains[0] !== undefined ? { stoppedBefore: domains[0] } : {}),
        stoppedBecause: 'starting_over',
      };
      return { success: true, tenantId: typedPayload.tenantId, mappingId: typedPayload.mappingId, runId, ...report };
    }

    let itemsProcessed = 0;

    /**
     * What each data type did, and where the pass stopped if it stopped early:
     * returned, so a caller that waits for this pass can read it. The cutover's
     * final sync is one (workplan 0128 T1, `final-sync.ts`): it must know which
     * data types this pass did not finish before it calls a target current.
     */
    const outcomes: Record<string, DomainOutcome> = {};
    const passedOver: Record<string, PassSkip> = {};
    let stoppedBefore: string | undefined;
    let stoppedBecause: PassHalt | undefined;

    /**
     * THE DATA TYPES THAT FAILED THIS PASS, in the order it took them (workplan
     * 0143 T5, 2026-11-19): a pass goes on with the data types it has not
     * started yet, and one that fails no longer ends it.
     *
     * A failure used to end the pass where it happened: the data type's catch
     * re-threw, so every data type after a failing one never had its turn, pass
     * after pass. On the test environment a calendar that failed every pass
     * meant mail that never arrived, although mail itself never failed. Now
     * each failure is recorded where it happens, as it always was, and kept
     * here; the pass goes on to the next data type, and once every one has had
     * its turn the pass fails with all of them named (`planeErrorForEach`).
     *
     * Only a failure stopped being a stop. A pass told to stop (paused, its
     * grant withdrawn, its organisation closed) still takes no new data type;
     * a data type its owner stopped is still moved past; and one that stopped
     * at its share of the time, the day's budget or the data ceiling is still
     * paused, not failed.
     */
    const failures: Array<RecordedFailure & { readonly domain: string }> = [];

    const whyItFailed = ({ error, recorded }: RecordedFailure): WhyItFailed => {
      const side = failureSideOf(error);
      return { category: recorded.category, ...(side !== undefined ? { side } : {}) };
    };

    /**
     * DOES SOMEBODY HAVE TO HEAR OF IT? (2026-12-23.) Asked on both ways out of
     * a pass in which a data type failed, once its run row is closed: the rows
     * are what tells a cause that is new from one that was told. Never allowed
     * to change what the pass fails with, as the first copy's mail is not: a
     * mail that did not go is owed by the next pass that fails.
     */
    const sayWhatNeedsAPerson = async (): Promise<void> => {
      if (failures.length === 0) return;
      try {
        const said = await sayItNeedsYou(pool, tenantId, mappingId, runId);
        log.info(`[needs-you] ${mappingId}: ${said}`);
      } catch (err) {
        log.error(
          `[needs-you] ${mappingId}: could not tell its organisation that it stopped:`,
          loggableWords(err),
        );
      }
    };

    /** The data types that start over with a sign-in that was stored while they ran: once each. */
    const startsOver = new Set<(typeof domains)[number]>();

    /**
     * REFUSED ON A SIGN-IN THAT WAS REPLACED WHILE IT RAN? (2026-12-30,
     * `a-sign-in-replaced-meanwhile.ts`.) Then this data type has its turn
     * again, once, in this pass, and the run log says why. Asked of a data type
     * whose sign-in was refused, and of no other failure.
     *
     * A question that cannot be asked is answered no, and the refusal is said as
     * it always was: it must never be lost to a fault of ours.
     */
    const hasANewSignIn = async (
      domain: (typeof domains)[number],
      beganWith: StoredSignIns | undefined,
      side: ReturnType<typeof failureSideOf>,
    ): Promise<boolean> => {
      if (beganWith === undefined || startsOver.has(domain)) return false;
      try {
        if (!signInWasReplaced(beganWith, await storedSignIns(pool, tenantId, mappingId), side)) return false;
        startsOver.add(domain);
        const line =
          `${domain}: the sign-in this pass was using was replaced while it ran, and is no longer let in, so ` +
          'this data type starts over with the new one — nothing failed';
        log.info(`[delta-sync] ${line}`);
        await withTenant(pool, tenantId, async (db) => {
          await new RunStore(db).logEvent(tenantId, runId, 'info', line, { domain });
        });
      } catch (err) {
        log.error(
          `[delta-sync] ${domain}: could not ask, or not note, whether its sign-in was replaced:`,
          loggableWords(err),
        );
      }
      return startsOver.has(domain);
    };

    /**
     * Seconds per domain for THIS run, closed over by the domain loop and
     * handed to `finishRun` below.
     *
     * The per-domain grain compute used to have when it was upserted per
     * domain per pass. It rides in `run.stats` — a jsonb on a row that is
     * written regardless — so keeping it costs no rows, and
     * `deriveComputeForPeriod` can fold it in the database with
     * `jsonb_each_text` rather than reading a month of runs into a process.
     */
    const domainSeconds: Record<string, number> = {};

    /**
     * Notes on the open row which data types got through so far (2026-12-23).
     *
     * A pass that is killed never reaches `finishRun`, so its row said nothing
     * of the mail it had copied for half an hour, and the back-off counted it as
     * a pass in which nothing got through: the sixth such row in a sequence made
     * the next pass wait four hours, the twelfth a day. Nothing is billed for
     * the note, since the usage figures count a row by its `finished_at`, which
     * nobody writes for a pass that was killed.
     *
     * Best-effort, like the close below: a note that does not land must not be
     * what the data type that just finished fails with.
     */
    const noteWhatGotThrough = async (): Promise<void> => {
      try {
        await withTenant(pool, tenantId, async (db) => {
          await new RunStore(db).noteProgress(runId, { domainSeconds });
        });
      } catch (noteErr) {
        log.warn('Failed to note on the run row which data types got through:', noteErr);
      }
    };

    /**
     * WHERE EACH DATA TYPE'S PASS SPENT ITS TIME (2026-09-28), beside
     * `domainSeconds` in `run.stats`. The loop measures it (`PassMetrics`)
     * and this runner used to drop it: `markCompleted` was called without it,
     * and nothing else read it. So a Dropbox pass that copied nothing for 40
     * of its 50 minutes left no record of where they went. Durations and
     * counts only, never a name (§17), on a row that is written regardless,
     * and one per pass, where the status row keeps only the last.
     */
    const domainMetrics: Record<string, PassMetrics> = {};

    /**
     * The run row closes EXACTLY ONCE, whichever way this task leaves.
     *
     * It used to close on the success path and in the catch, with no net
     * between them — and a `run` row left at `running` is not merely untidy:
     * `managed-sync-tick` skips any mapping that has one, so the mapping stops
     * being enqueued at all. Silently, and for ever, because nothing reaps a
     * stale row (retention deliberately excludes `running`).
     *
     * BE HONEST ABOUT WHAT THIS COVERS. A `finally` runs when the task returns
     * or throws — including an abort that unwinds as an exception. It does NOT
     * run when the process is killed outright, which is what a `maxDuration`
     * kill or an OOM does. That case is why the soft deadline exists (so the
     * kill is not reached), why the row is closed for the pass once its process
     * is certainly gone (`cut-off-runs.ts`, since 2026-12-23), AND why
     * `managed-sync-tick` treats a long-stale `running` row as not running.
     */
    let runClosed = false;
    const closeRun = async (outcome: 'succeeded' | 'failed', errors: number): Promise<void> => {
      if (runClosed) return;
      runClosed = true;
      // Why each data type failed (2026-12-23): its category and side, never the
      // words. `migration_status` keeps only the last pass's, and whether a cause
      // is new, or has stood for three passes, is a question about several
      // (`the-needs-you-email.ts`). And, in the same write, that nobody was told
      // (2026-12-24): `sayWhatNeedsAPerson` takes that off once somebody is, or
      // when nobody has to be, so a worker that stops before it leaves it owed.
      const why =
        failures.length > 0
          ? { failed: Object.fromEntries(failures.map((f) => [f.domain, whyItFailed(f)])), notTold: true }
          : {};
      try {
        await withTenant(pool, tenantId, async (db) => {
          await new RunStore(db).finishRun(runId, outcome, { itemsProcessed, errors, domainSeconds, domainMetrics, ...why });
        });
      } catch (finishErr) {
        // Best-effort — never mask the real error with a bookkeeping one.
        log.error(`Failed to close run row as ${outcome}:`, finishErr);
      }
    };

    try {
      if (domains.length === 0) {
        // Mirrors the tick's rule: no scope_selection rows means "not
        // selected", never "default to everything". Say so in the run log
        // rather than closing a silent empty success.
        await withTenant(pool, tenantId, async (db) => {
          await new RunStore(db).logEvent(tenantId, runId, 'info',
            'no domains are selected for this mapping (scope_selection is empty) — nothing to sync');
        });
      }

      // Account for the domains that are NOT about to run, before any of them
      // do. A run log that lists only what ran leaves the absences unexplained
      // (see describeAbsentDomains).
      for (const line of describeAbsentDomains(selected, domains)) {
        await withTenant(pool, tenantId, async (db) => {
          await new RunStore(db).logEvent(tenantId, runId, 'info', line);
        });
      }
      // THE FIRST COPY, ASKED ABOUT ONCE (workplan 0154 T7): the data types
      // with no completed pass when this one began, and whether it completed
      // one of them. Only then is the person's first copy worth asking about.
      // `completed_at` alone: the status read's counts over the item table are
      // not wanted for a yes or no.
      const unfinishedAtStart = new Set(
        await withTenant(pool, tenantId, async (db) =>
          (
            await db
              .select({ domain: schemaPg.migrationStatus.domain, completedAt: schemaPg.migrationStatus.completedAt })
              .from(schemaPg.migrationStatus)
              .where(
                and(
                  eq(schemaPg.migrationStatus.tenantId, tenantId),
                  eq(schemaPg.migrationStatus.mappingId, mappingId),
                ),
              )
          )
            .filter((r) => r.completedAt !== null)
            .map((r) => r.domain),
        ).then((completed) => domains.filter((d) => !completed.includes(d))),
      );
      let finishedAFirstCopy = false;
      // The 90-day setting (workplan 0170 §5.1), read once for the run, as the
      // appliance reads its mapping file once per firing.
      const recentOnly = await readRecentOnly(pool, tenantId, mappingId);
      // Everything of the person's in? Asked only by a pass that finished a
      // first copy, once its data types are marked, and never allowed to fail
      // the pass: a pass that copied everything is no less done for a mail
      // that did not go. Asked on the way out of a failed pass too, since a
      // data type that threw after another finished its first copy must not
      // be why the person never hears.
      const sayTheFirstCopy = async (): Promise<void> => {
        if (!finishedAFirstCopy) return;
        try {
          const said = await announceFirstCopy(pool, tenantId, mappingId);
          log.info(`[first-copy] ${mappingId}: ${said}`);
        } catch (err) {
          log.error(
            `[first-copy] ${mappingId}: could not say the first copy is in:`,
            loggableWords(err),
          );
        }
      };
      for (const domain of turnsOf(domains, startsOver)) {
        // THE MAPPING MAY HAVE BEEN PAUSED SINCE THIS RUN WAS ENQUEUED.
        //
        // The tick never enqueues a paused mapping, but a run already in the
        // queue — or already copying — knows nothing of the PATCH that paused
        // it. Re-read here, between domains, before anything is built for the
        // next one; and INSIDE each domain's pass as well, by its own clock,
        // through `passStops.whyItStops` below.
        //
        // This comment used to end "between domains and not per item: each
        // domain pass already stops itself at its own deadline". That was the
        // defect (2026-09-29): the owner pressed Pause during a file pass and
        // it went on writing into the target for most of an hour, because its
        // own deadline was fifty minutes out. A deadline bounds how long a pass
        // may run; it says nothing about whether it still should.
        //
        // AND THE PERSON MAY HAVE TAKEN THEIR GRANT BACK (0108 T8 (c)): the
        // same re-read, and a line of its own, because what brings the
        // migration back is a new grant, not the owner's Resume.
        //
        // AND THE ORGANISATION MAY HAVE BEEN CLOSED (0085 T2): the same
        // re-read, asked first. A pass the tick enqueued just before the close,
        // or a retry, has no run row the close could cancel; it stops here,
        // before any credential is built, and ends without an error, so the
        // plane does not retry it.
        //
        // AND THIS DATA TYPE MAY NO LONGER RUN while the others do (0128 T5):
        // its own cutover past its grace period, ended, or stopped by its owner
        // (0128 T4), each said as what it is. Then the pass moves
        // on to the next one rather than stopping, so files are not stopped
        // with mail. Until a data type can have a phase of its own, this never
        // happens: every data type's phase is the migration's.
        const step = await passStepBefore(pool, tenantId, mappingId, domain);
        if ('skip' in step) {
          const line =
            step.skip === 'stopped_by_its_owner'
              ? `skipped ${domain}: you stopped this data type — nothing failed, its copies stay, and resuming continues where it stopped`
              : `skipped ${domain}: this data type no longer runs passes (its own cutover is past its grace period, or it has ended) — nothing failed`;
          log.info(`[delta-sync] ${line}`);
          await withTenant(pool, tenantId, async (db) => {
            await new RunStore(db).logEvent(tenantId, runId, 'info', line, { domain });
          });
          passedOver[domain] = step.skip;
          continue;
        }
        if ('halt' in step) {
          const halt = step.halt;
          // Said of the stop, and not of the pass, once a data type before it
          // has failed (0143 T5, 2026-11-19). While a failure still ended the
          // pass, none could stand above this line in the same run, and
          // "nothing failed" was true of all of it.
          const notAFailure =
            failures.length === 0
              ? 'nothing failed'
              : `the stop itself is not a failure (failed before it: ${failures.map((f) => f.domain).join(', ')})`;
          const line =
            halt === 'organisation_closed'
              ? `pass stopped before ${domain}: this organisation was closed — ${notAFailure}, and no new work starts with the access it gave; if it is reopened, the next pass continues from the cursors`
              : halt === 'organisation_held'
                ? `pass stopped before ${domain}: we paused copying for this organisation while we check something — ${notAFailure}, everything copied stays, and the next pass continues from the cursors once copying resumes`
                : halt === 'starting_over'
                  ? `pass stopped before ${domain}: this migration is starting over — ${notAFailure}, and what it copied is counted or removed in the place of a pass`
                  : halt === 'another_starts_over'
                  ? `pass stopped before ${domain}: another migration is starting over and takes its copies out of the same new account — ${notAFailure}, and the next pass continues from the cursors once that is done`
                  : halt === 'grant_withdrawn'
                  ? `pass stopped before ${domain}: the person being migrated withdrew their permission — ${notAFailure}, and this migration copies nothing until they grant it again`
                  : `pass stopped before ${domain}: this migration no longer runs passes (paused, finished, or past its cutover's grace period) — ${notAFailure}, the next pass continues from the cursors when it runs again`;
          log.info(`[delta-sync] ${line}`);
          await withTenant(pool, tenantId, async (db) => {
            await new RunStore(db).logEvent(tenantId, runId, 'info', line, { domain });
          });
          stoppedBefore = domain;
          stoppedBecause = halt;
          break;
        }

        log.info(`Running delta sync for domain: ${domain}`);

        // What is stored of the two sign-ins as this data type begins, asked
        // again if it is refused on one.
        let beganWith: StoredSignIns | undefined;
        try {
          // EVERY domain opens and closes its own migration_status row, email
          // included. That row is what the mapping list's "last sync" column
          // reads and what the metering below prices, and until 2026-08-11 the
          // email branch wrote neither: a comment here claimed
          // buildDepsFromMapping managed the email status itself, which was
          // simply not true (nothing in @openmig/core or the ledger touches
          // that table). Live on the machine, an email-only mapping syncing
          // cleanly every 15 minutes reported "last sync: 9 days ago" —
          // the run history and the mapping list disagreeing about the same
          // passes, with the stale one shown on the screen an owner checks
          // first. `initDomainStatus` is idempotent and makes the row exist
          // before markInProgress, whose UPDATE would otherwise hit nothing.
          await withTenant(pool, tenantId, async (db) => {
            const status = new PgMigrationStatusStore(db);
            await status.initDomainStatus(tenantId, mappingId, domain);
            await status.markInProgress(tenantId, mappingId, domain);
          });

          // What the metering below bills — see the comment there for why the
          // pass measures itself rather than reading a window back off the
          // status row. Taken after the row is opened so the two agree.
          const domainPassStartedAt = new Date();

          // ITS SHARE OF WHAT IS LEFT, not the whole pass (workplan 0143 T5, the
          // owner's (c)): the time left divided by the types left, this one
          // included. The last type gets whatever remains, and time an earlier
          // one did not use flows to the ones after it. A mailbox and a drive
          // share what the small types leave, about half each.
          const typesLeft = domains.length - domains.indexOf(domain);
          const typeDeadline = domainDeadline(deadline, Date.now(), typesLeft);

          // WHEN IT STOPS, AND WHETHER IT HAS BEEN TOLD TO (2026-09-29): its
          // deadline, and the question the re-read above answers, asked again
          // from inside this data type's pass at most once every
          // PASS_REREAD_EVERY_MS. So a Pause, a grant taken back, a closed
          // organisation or this data type stopped by its owner stops the pass
          // after what it is copying at that moment, not at its deadline.
          // Spread into every pass below as one object, so a data type cannot
          // be handed its deadline without its question.
          // THE HOLD AT THE DATA CEILING (workplan 0109 T6, ADR-0014's
          // amendment of 2026-10-03). Every step up is consented and paid for:
          // at the ceiling, new first copies wait for the customer's yes to a
          // move up or a top-up, while updates to what is already copied carry
          // on. Read fresh for each data type, after the one before it added
          // its bytes to the meter (below). Not during the alpha (the owner,
          // 2026-10-03: "A"), where nothing is charged and no yes is taken:
          // this process learns the stage from OWNPACE_STAGE, which
          // the worker service carries (managed.yml).
          const ceiling = holdsAtCeiling(process.env.OWNPACE_STAGE)
            ? await withTenant(pool, tenantId, (db) => readCeiling(db, tenantId))
            : null;
          //
          // A MIGRATION THAT STARTED OVER GETS BACK WHAT IT HAD (workplan 0190 §4),
          // also at the ceiling: those bytes were counted when they were copied
          // first, so they take no room now (ADR-0014, "nobody pays twice for one
          // item"). So many bytes of this data type, and not more.
          const again = ceiling
            ? ((await withTenant(pool, tenantId, (db) => bytesToCopyAgain({ cursors: new PgCursorStore(db), tenantId, mappingId })))[domain] ?? 0)
            : 0;
          // What the earlier part of this data type's pass copied: its last 90 days
          // (`withWindow` below). Each part counts from nothing, and the room, and
          // what may be copied again, are for both.
          let inTheEarlierPart = 0;
          const allowed = ceiling ? firstCopyGate(ceiling, again) : undefined;
          const passStops: PassClock = {
            deadline: typeDeadline,
            whyItStops: () => whyThisDataTypeStops(pool, tenantId, mappingId, domain),
            ...(allowed ? { firstCopyAllowed: (bytes: number) => allowed(inTheEarlierPart + bytes) } : {}),
          };

          // Whether this domain rescans from scratch — per domain, so "redo the
          // tasks" does not re-read a mailbox that was already right.
          const fullScan = scansFromTheBeginning(domain);

          /**
           * THE LAST 90 DAYS FIRST (workplan 0170 §3), by the rule the
           * appliance's `runAllDomains` runs too (`recent-window-pass.ts`): a
           * windowed data type's first copy reads its last 90 days, then the
           * rest in the same pass; a 90-day migration reads its window only.
           * The record lives in the cursor store, so it is read from the
           * builder's own even on a full rescan, which passes none.
           */
          let firstCopyOwed = false;
          const withWindow = async <R extends WindowedResult & { readonly firstCopyBytes?: number }>(
            cursors: CursorStore | undefined,
            run: (window: PassWindow | undefined) => Promise<R>,
          ): Promise<R> => {
            const plan = await planWindow({
              tenantId,
              mappingId,
              domain,
              cursors,
              ...(recentOnly ? { recentOnly } : {}),
              copiedOnce: () => Promise.resolve(!unfinishedAtStart.has(domain)),
            });
            const ran = await runWithWindow({
              tenantId,
              mappingId,
              domain,
              cursors,
              plan,
              run: async (window) => {
                const part = await run(window);
                inTheEarlierPart += part.firstCopyBytes ?? 0;
                return part;
              },
            });
            firstCopyOwed = ran.firstCopyOwed;
            return ran.result;
          };

          // Before the builders read them: a sign-in stored in between is then
          // one more try, and never one that is missed.
          beganWith = await storedSignIns(pool, tenantId, mappingId);

          // Build + run + close the deps per domain, on this job's pool (0138
          // T1 part 2). Literal domain args pick the right overload.
          // THE FIELDS THE LOG LINE NEEDS, NAMED. This type listed only the
          // counts the job happened to read, so `updated` and `adopted` —
          // present on every result it is assigned from — were invisible to
          // everything below it, and the run log could not say that a pass
          // had carried the owner's edits across.
          let result: {
            collectionsListed: number;
            /** What a pass that scanned no item found, for its line below. */
            scannedNothing?: ScannedNothing;
            scanned: number;
            created: number;
            updated: number;
            adopted: number;
            skipped: number;
            firstCopyBytes?: number;
            /** New first copies that waited at the data ceiling (0109 T6). */
            heldAtCeiling?: number;
            /** Drafts left to rest, for a later pass (0092 T19). Mail only. */
            draftsWaiting?: number;
            /**
             * Changes at the old system after cutover, left as the new system
             * has them (the owner, 2026-10-05: "Stop overwriting"). Absent on
             * the mail branch: mail carries no version, so it is never rewritten.
             */
            changedAfterCutover?: number;
            /**
             * The address table's counts (ADR-0055; workplan 0168 S5),
             * carried and said as `changedAfterCutover` is; `metrics` carries
             * them to the data type's lastPass. Contact, calendar and task
             * only, and only with a table.
             */
            addressChanged?: number;
            addressChangesWaiting?: number;
            addressChangesUnguarded?: number;
            addressChangesLeft?: number;
            goneFromTarget?: number;
            /**
             * Rewrites not sent because the copy still lists guests the target
             * would mail (workplan 0160). Calendar and task only.
             */
            keptForGuests?: number;
            /** Calendars somebody else shares, left to their owner's migration (workplan 0171 T6). */
            leftToTheirOwner?: number;
            budgetPause?: BudgetPause;
            deadlinePause?: DeadlinePause;
            haltPause?: HaltPause;
            /** Collections the pass could not list and skipped (0055 T3 (e)). */
            unreadCollections?: ReadonlyArray<UnreadCollection>;
            /** Where the pass spent its time; kept in `run.stats` (see `domainMetrics`). */
            metrics?: PassMetrics;
          };
          if (domain === 'email') {
            // SECURITY: Build deps with tenant scoping: the builder's queries filter by tenant,
            // and every one runs in the tenant's scope on this job's app_user pool, where
            // row security binds it too (workplan 0138 T1).
            const deps = await buildDepsFromMapping(pool, tenantId, mappingId);
            try {
              const pass = await withWindow(deps.cursors, (window) =>
                runShadowPass({
                  ...deps,
                  ...passStops,
                  ...(typedPayload.draftsToo ? {} : { draftsRest: true }),
                  ...(fullScan ? { cursors: undefined } : {}),
                  ...(window ? { window } : {}),
                }),
              );
              result = {
                // Carried, not dropped: the mail branch reshapes the pass's
                // result by hand, and every field left out of this literal is
                // a fact the summary below cannot state.
                collectionsListed: pass.collectionsListed,
                ...(pass.scannedNothing ? { scannedNothing: pass.scannedNothing } : {}),
                scanned: pass.scanned,
                created: pass.created,
                // The two this literal left out, directly under the comment
                // saying every field left out is a fact the summary cannot
                // state — and the summary could not state them.
                updated: pass.updated,
                adopted: pass.adopted,
                skipped: pass.skipped,
                ...(pass.budgetPause ? { budgetPause: pass.budgetPause } : {}),
                ...(pass.deadlinePause ? { deadlinePause: pass.deadlinePause } : {}),
                ...(pass.haltPause ? { haltPause: pass.haltPause } : {}),
                ...(pass.firstCopyBytes !== undefined
                  ? { firstCopyBytes: pass.firstCopyBytes }
                  : {}),
                ...(pass.heldAtCeiling ? { heldAtCeiling: pass.heldAtCeiling } : {}),
                ...(pass.draftsWaiting ? { draftsWaiting: pass.draftsWaiting } : {}),
                ...(pass.metrics ? { metrics: pass.metrics } : {}),
                // The folders it could not list (0055 T3 (e)): read below, before
                // mail is called done. Left out here until 2026-12-23, so a
                // mailbox with a folder nobody could read was marked completed.
                ...(pass.unreadCollections ? { unreadCollections: pass.unreadCollections } : {}),
              };
            } finally {
              await deps.close();
            }
          } else if (domain === 'calendar') {
            const deps = await buildDomainDepsFromMapping(pool, tenantId, mappingId, 'calendar');
            try {
              result = await withWindow(deps.cursors, (window) =>
                runCalendarSync({
                  ...deps,
                  ...passStops,
                  ...(fullScan ? { cursors: undefined } : {}),
                  ...(window ? { window } : {}),
                }),
              );
            } finally { await deps.close(); }
          } else if (domain === 'contact') {
            const deps = await buildDomainDepsFromMapping(pool, tenantId, mappingId, 'contact');
            try {
              result = await runContactSync({ ...deps, ...passStops, ...(fullScan ? { cursors: undefined } : {}) });
            } finally { await deps.close(); }
          } else if (domain === 'task') {
            // The managed half of the seventh fan-out (workplan 0113). This
            // file had the same bare `else` as orchestration's runOneDomain,
            // and THIS is the one that ran on the owner's machine: the task
            // domain built file deps, ran runFileSync, copied nothing, and was
            // marked completed. The two dispatchers are separate code with
            // identical shape, so a fix to one is not a fix to the other —
            // `a-domain-the-dispatchers-forgot.unit.test.ts` now holds them
            // together.
            const deps = await buildDomainDepsFromMapping(pool, tenantId, mappingId, 'task');
            try {
              result = await runTaskSync({ ...deps, ...passStops, ...(fullScan ? { cursors: undefined } : {}) });
            } finally { await deps.close(); }
          } else if (domain === 'file') {
            const deps = await buildDomainDepsFromMapping(pool, tenantId, mappingId, 'file');
            // Captured BEFORE the pass: ADR-0031's survived-a-pass gate keeps
            // a move this pass records from being auto-applied by this pass.
            const passStartedAt = new Date().toISOString();
            try {
              result = await withWindow(deps.cursors, (window) =>
                runFileSync({
                  ...deps,
                  ...passStops,
                  ...(fullScan ? { cursors: undefined } : {}),
                  ...(window ? { window } : {}),
                }),
              );
              // Not after a pass that was told to stop: applying a relocation
              // removes the old copy on the target, which is exactly the kind
              // of write a Pause, a withdrawn grant or a closed organisation
              // forbids. Said in the run log, as the apply says what it did.
              //
              // ASKED AGAIN HERE, not read off the pass's answer alone (review,
              // 2026-09-29). The pass asks at its gates, at most once every
              // PASS_REREAD_EVERY_MS, and the last gate is before the last
              // item: a Pause pressed during the last large upload, or in the
              // seconds after the last asking, is one it never hears, and its
              // `haltPause` stays empty. Read alone, that let this apply remove
              // old copies on the target after the owner said stop. So the
              // question is asked once more, the read `passStops` asks, right
              // before the one write that comes after the pass: one
              // transaction per file pass.
              const toldToStop =
                result.haltPause?.reason ?? (await whyThisDataTypeStops(pool, tenantId, mappingId, 'file'));
              if (toldToStop === null) {
                // What a person ordered first, and then what goes by itself.
                await removeOrderedOldCopies(tenantId, mappingId, runId, deps, passBegan);
                await autoApplyOpenRelocations(tenantId, mappingId, runId, deps, passStartedAt);
              } else {
                const told = HALT_IN_WORDS[toldToStop];
                await withTenant(pool, tenantId, async (db) => {
                  await new RunStore(db).logEvent(tenantId, runId, 'info',
                    `relocation auto-apply: not run — this pass was told to stop (${told}), and ` +
                      'removing an old copy on the target is work too', { domain: 'file' });
                });
              }
            } finally { await deps.close(); }
          } else {
            // NOT a fallback — a refusal, and the managed twin of the same
            // line in orchestration.runOneDomain. This chain used to END at
            // the file branch with no condition, which is how a task became a
            // file and still reached markCompleted below. A throw leaves the
            // domain in_progress and puts the reason in the run log.
            throw new Error(
              `no sync pass is implemented for the '${domain}' domain — it is in ` +
                'DISCOVERY_DOMAINS and selected for this mapping, but this dispatcher has no ' +
                "branch for it. Add one beside the others rather than letting it fall through " +
                "to another domain's pass.",
            );
          }

          /**
           * A PAUSED DOMAIN IS NOT A COMPLETED ONE.
           *
           * `markCompleted` says so in its own comment — it is "the one state
           * that positively asserts the domain finished", which is why it
           * clears `lastError` on that basis. A domain that stopped at the
           * day's byte ceiling or at this pass's deadline has NOT finished:
           * its cursors are exactly where they were and the next pass carries
           * on from them, so calling it completed would put a "last synced"
           * time on the customer's screen for a migration still half-copied.
           *
           * It stays `in_progress`, which is literally true — the domain is in
           * progress ACROSS PASSES — and the next pass that does finish it
           * marks it completed then.
           *
           * The byte ceiling has been reaching this line since 0090 T4 with
           * nobody reading its pause: `budgetPause` is produced by the loop,
           * carried through the result, and consumed by nothing. So a mail
           * pass that stopped at Gmail's daily ceiling was marked completed
           * and logged "N created, M skipped" as though it had finished the
           * mailbox. Handling only the deadline here would have added a
           * second silence beside the first.
           *
           * And a domain its pass was TOLD to stop (2026-09-29) — paused, its
           * grant taken back, its organisation closed, or stopped by its owner
           * while it copied — is not completed either, and is read first: it is
           * the reason a person gave, and the one they will look for. Its row
           * stays `in_progress` too, as the deadline's does; the migration's
           * own lifecycle is what the screen shows for a paused one. No
           * `markPaused` either: that reason is the owner's own act, not a
           * ceiling or a hold they need telling about.
           */
          const pause = result.haltPause
            ? {
                why:
                  `stopped while copying after ${result.haltPause.ranForMs}ms, because ` +
                  HALT_IN_WORDS[result.haltPause.reason] +
                  (result.haltPause.collectionsNotReached
                    ? `, with ${result.haltPause.collectionsNotReached} collection(s) not reached`
                    : ''),
                then: 'the next pass continues from them when it runs again',
                detail: { haltPause: result.haltPause },
              }
            : result.deadlinePause
            ? {
                why:
                  `stopped at its share of this pass's time after ${result.deadlinePause.ranForMs}ms` +
                  (result.deadlinePause.collectionsNotReached
                    ? `, with ${result.deadlinePause.collectionsNotReached} collection(s) not reached`
                    : ''),
                then: 'the next scheduled pass continues from them',
                detail: { deadlinePause: result.deadlinePause },
              }
            : result.budgetPause
              ? {
                  why:
                    `stopped at the day's download budget for ${result.budgetPause.provider} ` +
                    `(${result.budgetPause.spentBytes} of ${result.budgetPause.ceilingBytes} bytes)` +
                    (result.budgetPause.windowResetsAt
                      ? `, which resets at ${result.budgetPause.windowResetsAt}`
                      : ''),
                  then: 'the next scheduled pass continues from them',
                  detail: { budgetPause: result.budgetPause },
                }
              : undefined;

          // Before the status is written, so a pass that stops at its deadline
          // keeps its measurements too: that is the pass they are wanted for.
          if (result.metrics) domainMetrics[domain] = result.metrics;
          /**
           * A COLLECTION THE PASS COULD NOT LIST IS NOT A FINISHED ONE EITHER
           * (0055 T3 (e), the owner's "2a").
           *
           * The pass skipped it and carried on, so the rest of the data type
           * was copied, but the data type has not finished: the collection is
           * asked for again on the next pass. So it stays `in_progress`, as a
           * pause does, and the status row names the collection instead
           * (`noteUnreadCollections`, below).
           */
          const unread = result.unreadCollections ?? [];
          // And one whose new items waited at the data ceiling has not
          // finished either: they are copied on the pass after the yes.
          const held = result.heldAtCeiling ?? 0;
          // ROOM AGAIN IN AN ACCOUNT THAT WAS FULL (2026-12-30; workplan 0110):
          // what waited there for somebody to decide is tried again. Before the
          // status is written, which forgets that the pass before found no room.
          const letIn = await withTenant(pool, tenantId, (db) =>
            letInWhatWaitedForRoom(db, tenantId, mappingId, domain, result.created + result.updated),
          );
          if (letIn > 0) {
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'info',
                `${domain}: there is room in the new account again, so ${letIn} item(s) that did not fit there ` +
                  'before are tried again on the next pass.',
                { domain, letIn },
              );
            });
          }
          // And one whose last 90 days are not all in yet has not either: its
          // older items wait for the pass that finishes them (workplan 0170).
          if (!pause && unread.length === 0 && held === 0 && !firstCopyOwed) {
            const marked = await withTenant(pool, tenantId, async (db) => {
              const statuses = new PgMigrationStatusStore(db);
              // A window's end is the end only while the migration is 90 days
              // only: *Copy everything* may have been pressed while it ran.
              if (recentOnly && isWindowedDomain(domain)) {
                return statuses.markWindowCompleted(tenantId, mappingId, domain, result.metrics);
              }
              await statuses.markCompleted(tenantId, mappingId, domain, result.metrics);
              return true;
            });
            if (marked && unfinishedAtStart.has(domain)) finishedAFirstCopy = true;
            if (!marked) {
              await withTenant(pool, tenantId, async (db) => {
                await new RunStore(db).logEvent(
                  tenantId,
                  runId,
                  'info',
                  `${domain}: the last 90 days are in, and Copy everything was pressed while they were ` +
                    'copied, so the first copy goes on: the next pass copies what is older. Nothing failed.',
                  { domain },
                );
              });
            }
          } else if (pause) {
            /**
             * The customer's half of the same fact — but only for the ceiling.
             *
             * A deadline pause happens on EVERY pass of a large migration by
             * design, so putting it on the customer's screen would train
             * people to scroll past a notice that is then in the way on the
             * day the ceiling or an operator hold fires. It is reported in
             * full in the run log below, where an engineer looks. The ceiling
             * is the opposite: hours long, invisible, and indistinguishable
             * from a dead migration.
             */
            if (result.budgetPause) {
              const reason = budgetPauseToReason(result.budgetPause);
              await withTenant(pool, tenantId, async (db) => {
                await new PgMigrationStatusStore(db).markPaused(
                  tenantId,
                  mappingId,
                  domain,
                  reason,
                );
              });
            }
            // And on the run, in the words the reader needs: WHICH clock ran
            // out, and that nothing failed. 'info' rather than 'warn' — a
            // scheduled pause is the system working, and colouring it as a
            // problem is how an owner comes to distrust a migration that is
            // fine (hard rule 9 cuts both ways).
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'info',
                `${domain}: ${pause.why}. Nothing failed and nothing is owed a retry; the ` +
                  `cursors stayed where they are and ${pause.then}.`,
                { domain, ...pause.detail },
              );
            });
          }
          if (held > 0 && ceiling) {
            // The customer's half, with both prices: the hold is theirs to
            // lift, so it is on their screen, unlike the deadline. Not over a
            // stop they were told about first (a Pause, a withdrawn grant) or
            // the day's download budget, whose own sentence says when it
            // resets; the next pass that holds says it then.
            if (!result.haltPause && !result.budgetPause) {
              await withTenant(pool, tenantId, async (db) => {
                await new PgMigrationStatusStore(db).markPaused(
                  tenantId,
                  mappingId,
                  domain,
                  ceilingHoldReason(ceiling, held),
                );
              });
            }
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'info',
                `${domain}: ${held} new item(s) wait at the organisation's data ceiling of ` +
                  `${dataAmount(ceiling.allowance.ceilingGb, 'en', 0)}, for its yes to a move up or a top-up on the ` +
                  'Billing page. Changes to what was already copied carried on, nothing failed, ' +
                  'and the cursors stayed where they are, so the pass after the yes copies them.',
                { domain, heldAtCeiling: held, ceilingGb: ceiling.allowance.ceilingGb },
              );
            });
          }
          if (result.draftsWaiting) {
            const drafts = result.draftsWaiting;
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'info',
                `${domain}: ${drafts} draft(s) somebody wrote to within the last day were left for a later pass, ` +
                  'which copies each once it has rested a day. Sync now takes them along as they are. Nothing failed.',
                { domain, draftsWaiting: drafts },
              );
            });
          }
          if (result.changedAfterCutover) {
            // Said in the run log, as the appliance's log says it: a divergence
            // left in place on purpose is still one an operator can ask about.
            const changed = result.changedAfterCutover;
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'info',
                `${domain}: ${changed} item(s) changed in the old account after cutover and were left ` +
                  'as the new account has them: after cutover a change there no longer overwrites a copy ' +
                  'here. Nothing failed; new items are still copied.',
                { domain, changedAfterCutover: changed },
              );
            });
          }
          // The address table's counts (ADR-0055; workplan 0168 S5), in the run
          // log as the change after cutover is: counts only, never an address.
          const waiting = result.addressChangesWaiting ?? 0;
          const unguarded = result.addressChangesUnguarded ?? 0;
          const left = result.addressChangesLeft ?? 0;
          const gone = result.goneFromTarget ?? 0;
          if (waiting > 0) {
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'info',
                `${domain}: ${waiting} item(s) wait for a change of the address table past the cutover, and ` +
                  'were left as the new account has them. They change only when somebody presses Apply the ' +
                  'new addresses here too on the migration. Nothing failed.',
                { domain, addressChangesWaiting: waiting },
              );
            });
          }
          if (unguarded > 0) {
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'warn',
                `${domain}: ${unguarded} item(s) were not changed for a new address: no version was recorded ` +
                  'to guard the write, so an edit somebody made in the new account could not be told apart from ' +
                  'our copy. They keep the old address, and are checked as copied.',
                { domain, addressChangesUnguarded: unguarded },
              );
            });
          }
          if (left > 0) {
            // Changed at the source after the switch (the owner, 2026-11-23;
            // ADR-0055 decision 6): left, never waiting for the press.
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'info',
                `${domain}: ${left} item(s) were changed in the old account after the switch, and are not ` +
                  'updated, the new address included. Apply the new addresses here too leaves them as they ' +
                  'are. Nothing failed.',
                { domain, addressChangesLeft: left },
              );
            });
          }
          if (gone > 0) {
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'warn',
                `${domain}: ${gone} item(s) were to be rewritten, but their copies are no longer in the new ` +
                  'account: somebody deleted them there. They were not made again, and count as missing there.',
                { domain, goneFromTarget: gone },
              );
            });
          }
          if (result.keptForGuests) {
            // Said in the run log too: a copy left unchanged on purpose is a
            // divergence the owner can see and decide about (workplan 0160).
            const kept = result.keptForGuests;
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'warn',
                `${domain}: ${kept} item(s) changed in the old account, but their copies in the new ` +
                  'account still list guests, and the new provider emails each guest a change takes off. They were ' +
                  'left as they are and nobody was emailed. Nothing failed; the change was not applied.',
                { domain, keptForGuests: kept },
              );
            });
          }
          if (result.leftToTheirOwner) {
            // Said every pass, as the appliance's log says it: what is not
            // copied on purpose. How many, and never which.
            const theirs = result.leftToTheirOwner;
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(
                tenantId,
                runId,
                'info',
                `${domain}: ${theirs} calendar(s) somebody else shares with this account were left to their ` +
                  "owner's migration. Nothing failed. To copy one anyway, tick it on the migration, under " +
                  '*Calendars shared with this account*. One shared after the count is listed after the next ' +
                  'count: pause, then Review and start.',
                { domain, leftToTheirOwner: theirs },
              );
            });
          }
          // After the pause's own write, which clears the last error, so the
          // note it would have cleared stands; and on every pass that returned,
          // so a note an earlier pass wrote goes once the collection is read.
          //
          // AND WHAT AN EARLIER PASS FAILED ON IS OVER (2026-12-30), unless
          // this one was told to stop, which may have asked nothing yet. A
          // finish and a pause cleared it already. A pass that stopped at its
          // own deadline did not, and every pass of a large first copy does:
          // a failure of its first day stood on the owner's pages until the
          // last item was in, and a person's link asked again for a password
          // that worked.
          await withTenant(pool, tenantId, async (db) => {
            const statuses = new PgMigrationStatusStore(db);
            if (!result.haltPause) await statuses.forgetTheLastFailure(tenantId, mappingId, domain);
            await statuses.noteUnreadCollections(tenantId, mappingId, domain, unread);
          });
          if (unread.length > 0) {
            // The operator's half: how many, what was answered without a name
            // in it and each answer's reference, and never a collection's name,
            // which is the owner's (the engine's log line and event carry none
            // either).
            const said = leftOutInTheLog(unread);
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(tenantId, runId, 'warn', `${domain}: ${said.sentence}`, {
                domain,
                unreadCollections: said.answers,
              });
            });
          }
          outcomes[domain] = {
            created: result.created,
            updated: result.updated,
            adopted: result.adopted,
            skipped: result.skipped,
            // The stop it was told to make first, as `pause` reads it, with its
            // reason: a cutover's final sync names a paused migration and a data
            // type its owner stopped differently (`final-sync.ts`).
            ...(result.haltPause
              ? { stopped: 'halt' as const, haltedBecause: result.haltPause.reason }
              : result.deadlinePause ? { stopped: 'deadline' as const } : result.budgetPause ? { stopped: 'budget' as const }
              : held > 0 ? { stopped: 'ceiling' as const } : {}),
          };
          // The data axis (0109 T3): this pass's first-copy bytes join the
          // tenant's lifetime meter. Managed-side by construction — the
          // engine's number is a neutral pass statistic; pricing it is this
          // runner's affair (hard rule 5). Zero adds nothing, and a crash
          // before this line under-counts, never double-counts: the ledger
          // makes the retried pass re-create nothing. During the alpha the
          // bytes are the alpha's too, and never count (managed 0040; the
          // owner, 2026-10-04).
          //
          // Less what a migration that started over copies for the second time
          // (workplan 0190 §4): that was counted when it was copied first. In one
          // transaction with the meter, so neither is written without the other. A
          // pass that is killed before this line counts nothing, as above, and then
          // it takes nothing off what may be copied again either.
          const firstCopyBytes = result.firstCopyBytes ?? 0;
          if (firstCopyBytes > 0) {
            const inTheAlpha = !holdsAtCeiling(process.env.OWNPACE_STAGE);
            await withTenant(pool, tenantId, async (db) => {
              const copiedForTheFirstTime = await copiedAgain({ cursors: new PgCursorStore(db), tenantId, mappingId }, domain, firstCopyBytes);
              await new PgBytesMovedStore(db).add(tenantId, copiedForTheFirstTime, { inTheAlpha });
            });
          }
          // Every item the pass HANDLED, not only the two kinds it used to
          // count — see `itemsHandled` for why an edit carried across was
          // missing from this total.
          itemsProcessed += itemsHandled(result);
          // "completed" only when it did. The counts are the same either way —
          // the pass really copied them — but a line that says a paused domain
          // completed is the same untruth as the status row would have been,
          // just somewhere a customer cannot see it, which makes it worse to
          // debug rather than better.
          // A DOMAIN THAT FOUND COLLECTIONS AND GOT NOTHING OUT OF THEM SAYS SO
          // (live 2026-09-11, diagnosed 2026-09-12).
          //
          // `calendar: 0 created, 0 skipped` was the whole of what this pass
          // ever said about a wedged domain, and it reads identically to a
          // source with nothing in it. It was five calendars, found and
          // enumerated, yielding no item at all — a defect — and nothing in
          // the run log, the status row or the stats could tell the two apart.
          //
          // So the sentence names the collections when the pass listed some
          // and scanned nothing, and it is a WARN: this is the shape of three
          // separate defects now (the task domain that built file deps, E2E
          // #168's `tasks 0/4`, and this), and each time the silence is what
          // let it stand.
          // Not for a pass that stopped before its first item (any of the three
          // stops above, and most plainly one it was told to make): it did not
          // find nothing, it did not look, and a WARN saying the listing may be
          // failing would send somebody after a defect that is not there.
          //
          // AND A PASS THAT READ SINCE ITS CURSORS AND FOUND NOTHING NEW IS
          // NOT THAT (live 2026-12-25). The rule asked two numbers, the
          // collections listed and the items scanned, so every quiet pass of
          // a source that answers what changed said in red that its listing
          // was failing: a Microsoft account's contacts, the day after they
          // were copied. The pass says which it was
          // (`a-pass-that-scanned-nothing.ts`); the warning is for a data type
          // that got nothing out of any collection, each read from the
          // beginning. A pass that stopped says neither, and that is the
          // pass's own rule too: it did not find nothing, it did not look.
          const foundNothing = scannedNothingSaid(result.scannedNothing);
          const foundNothingIn = foundNothing?.level === 'warn';
          const line = foundNothing
            ? `${domain}: ${passCounts(result)} — ${foundNothing.words}`
            : `${domain}: ${passCounts(result)}`;
          log.info(
            `${domain} sync ${pause ? 'paused' : unread.length > 0 ? `ended with ${unread.length} collection(s) unread` : 'completed'}: ${passCounts(result)}`,
          );
          if (foundNothingIn) log.warn(`[delta-sync] ${line}`);
          await withTenant(pool, tenantId, async (db) => {
            await new RunStore(db).logEvent(tenantId, runId, foundNothingIn ? 'warn' : 'info',
              line,
              {
                domain,
                created: result.created,
                updated: result.updated,
                adopted: result.adopted,
                skipped: result.skipped,
                collectionsListed: result.collectionsListed,
                scanned: result.scanned,
              });
          });

          /**
           * Where this domain's pass spent its wall time — recorded, not
           * metered (workplan 0121 T3).
           *
           * ## Nothing is written to `usage_metric` any more
           *
           * Two upserts used to happen HERE, inside this `try`, one line above
           * the `catch` below that logs `Domain <domain> sync failed` and
           * calls `markFailed`. So a billing write that threw — a constraint,
           * an exhausted pool, a lock — was reported to the customer as their
           * mail migration failing. A billing concern could break a migration.
           *
           * Compute now DERIVES from the `run` row this task already opens and
           * closes (`deriveComputeForPeriod`), the way storage and egress
           * already derive from the `item` ledger. There is no write, so there
           * is no failure mode, no row growth, and no second record of one
           * fact that could disagree with the first.
           *
           * What is kept is the GRAIN. A run covers every domain of a mapping,
           * so its duration alone cannot say where the time went — and the
           * owner asked for exactly that, to judge whether the pricing is
           * fair. These seconds ride into `run.stats` at `finishRun`, which is
           * one jsonb field on a row that exists regardless: the per-domain
           * split at ZERO extra rows.
           */
          domainSeconds[domain] =
            (domainSeconds[domain] ?? 0) +
            (Date.now() - domainPassStartedAt.getTime()) / 1000;
          await noteWhatGotThrough();
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          // Recorded for the operator's log page (0129 T1): metadata only, and
          // this line carries the same reference, so the page finds the message.
          const failed = domainFailedEvent({
            tenantId,
            mappingId,
            domain,
            message: errorMessage,
            side: failureSideOf(error),
            // The category the throw site stated, which wins over the message
            // (workplan 0160), or our own database's fault, told by what threw
            // it (0182 T10), or an account's server that was away (0030 T2):
            // the same one `markFailed` stores below.
            stated: categoryOfAnAccountsFailure(error),
          });
          // Not a failure where only the sign-in it was using is refused: it has
          // its turn again with the one stored now, and nobody is told of anything.
          if (failed.category === 'auth_expired' && (await hasANewSignIn(domain, beganWith, failureSideOf(error)))) {
            continue;
          }
          log.error(`Domain ${domain} sync failed [ref ${failed.reference}]:`, loggableWords(error));
          // What the run log and the status row keep (0182 T10; the owner's
          // "3 and 4: yes", 2026-12-02): for a fault of ours, our sentence
          // with the event's reference, whose error the line above logged
          // under it; a refusal's own words, as before. The same function the
          // appliance's loop asks (orchestration's runOneDomain).
          const kept = textToKeep(failed.category, errorMessage, { doing: copyingThe(domain), reference: failed.reference });
          // Record the failure in the run log (hard rule 9), as kept above,
          // before surfacing it. Best-effort: a logging failure must not
          // replace the real error with a logging error.
          try {
            await withTenant(pool, tenantId, async (db) => {
              await new RunStore(db).logEvent(tenantId, runId, 'error',
                `${domain} sync failed: ${kept}`, { domain });
            });
          } catch (logErr) {
            log.error('Failed to write run event:', logErr);
          }
          // Mark the domain failed (best-effort) before surfacing the error.
          // Email is no longer excluded: it now owns its status row like every
          // other domain, and a failed email pass that left the row reading
          // `in_progress` forever would be the same silence this job just
          // stopped telling about "last sync".
          try {
            await withTenant(pool, tenantId, async (db) => {
              // With the side the pass tagged (0094 T5, second slice) and
              // the event's reference (0129 T1) — the same call
              // orchestration's runOneDomain makes.
              await new PgMigrationStatusStore(db).markFailed(
                tenantId,
                mappingId,
                domain,
                kept,
                failureSideOf(error),
                failed.reference,
                categoryOfAnAccountsFailure(error),
              );
            });
          } catch (statusErr) {
            log.error('Failed to mark domain status failed:', statusErr);
          }
          await recordAppEvent(failed);
          // KEPT, AND THE PASS GOES ON TO THE NEXT DATA TYPE (0143 T5,
          // 2026-11-19). This re-threw here, which ended the pass, and no data
          // type after this one had its turn. It is surfaced after the loop
          // instead, once every data type has had one: the pass still fails
          // (hard rule 9 — no masking), under this event's reference and
          // category, and without its words, which the lines above keep (0134,
          // open question 3 (a); what-a-run-leaves.ts).
          failures.push({
            domain,
            error,
            recorded: { doing: `${domain} sync`, reference: failed.reference, category: failed.category ?? 'unknown' },
          });
        }
      }

      // EVERY DATA TYPE HAS HAD ITS TURN, AND THE PASS NOW ANSWERS FOR THE ONES
      // THAT FAILED (0143 T5, 2026-11-19). It fails, so the runner records the
      // failure and retries it as it always did: the run row closes failed,
      // counting each data type that failed, and the run's error names every
      // one of them, in the order the pass took them, each with the reference
      // and category recorded above. A first copy this pass finished is said
      // on the way out, once for the pass however many failed (0154 T7), after
      // the row is closed, as on the way out of a pass that succeeded.
      const [firstFailed, ...alsoFailed] = failures;
      if (firstFailed !== undefined) {
        await closeRun('failed', failures.length);
        await sayTheFirstCopy();
        await sayWhatNeedsAPerson();
        throw planeErrorForEach([firstFailed, ...alsoFailed]);
      }

      log.info('Delta sync completed successfully');

      await closeRun('succeeded', 0);
      await sayTheFirstCopy();

      const report: DeltaSyncOutput = {
        asked: domains,
        domains: outcomes,
        ...(Object.keys(passedOver).length > 0 ? { passedOver } : {}),
        ...(stoppedBefore !== undefined ? { stoppedBefore } : {}),
        ...(stoppedBecause !== undefined ? { stoppedBecause } : {}),
      };
      return {
        success: true,
        tenantId: typedPayload.tenantId,
        mappingId: typedPayload.mappingId,
        runId,
        ...report,
      };
    } catch (error) {
      // Close the run row as failed so history shows the failure instead of a
      // row stuck in `running` forever, counting what ended the pass and each
      // data type that failed before it. Not for the pass's own error from
      // above, which closed the row itself and asked who must hear.
      if (!runClosed) {
        await closeRun('failed', failures.length + 1);
        await sayWhatNeedsAPerson();
      }
      // A deliberate stop fails ONCE; everything else still retries. And
      // neither carries the words. The rules and the reasons are on
      // `planeErrorFor`, which hands the pass's own error from above through,
      // and names the data types that failed before whatever else ended the
      // pass, so none drops out of the plane's error (0143 T5, 2026-11-19).
      throw await planeErrorFor(error, { task: 'run-delta-sync', tenantId, mappingId }, undefined, failures);
    } finally {
      // The net. A no-op on both paths above, and the only thing standing
      // between an unexpected exit and a mapping that never syncs again.
      // Recorded as failed rather than succeeded: leaving by a route this
      // function does not know about is not a success, and a run wrongly
      // called failed costs a re-list the ledger makes free, while one
      // wrongly called successful costs the truth.
      await closeRun('failed', 1);
    }
  },
);
