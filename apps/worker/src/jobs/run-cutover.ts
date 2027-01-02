// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Cutover Preparation Job
 *
 * Runs the two things that must happen BEFORE a cutover can be approved:
 * - a final delta sync, so the target is current
 * - the §20 verification gate, which must PASS
 *
 * On success the mapping lands in READY_FOR_CUTOVER and stops there. Approving
 * and executing the cutover are separate, explicitly-approved operator actions
 * (`approve` / `execute` in the cutover CLI, both gated on `--yes`) — this job
 * never performs them. See docs/architecture/solution-architecture.md §11.2 and
 * AGENTS.md hard rule 2.
 *
 * It used to march straight through READY_FOR_CUTOVER → CUTOVER_IN_PROGRESS →
 * COMPLETED with a comment saying "in real implementation, this would be a
 * manual step". That is an approval bypass, and the state machine rejects it:
 * against a real Postgres the second transition throws "Invalid transition from
 * READY_FOR_CUTOVER to CUTOVER_IN_PROGRESS", so the job could never have
 * succeeded — it would have run the delta sync and verification, then failed and
 * marked the cutover FAILED.
 *
 * It also used to fail its own second run. `initializeCutover` returns the
 * existing row untouched, and the job then wrote READY_FOR_CUTOVER
 * unconditionally — an edge the machine does not have out of
 * READY_FOR_CUTOVER. So the second press of "prepare" on a cutover that was
 * ready threw, the catch below marked it FAILED (that edge exists), and every
 * one of Trigger.dev's default three attempts then found FAILED, where the
 * same write is invalid too: a ready cutover, prepared twice, was a failed
 * one that nothing could retry. Now the job reads the ledger first and follows
 * `prepareTransition` (`@openmig/core`, a view of the state machine): no
 * ledger → create it; PREPARING or APPROVED → prepare (an approval is revoked
 * at the end, as the recorded APPROVED → READY_FOR_CUTOVER it always was);
 * READY_FOR_CUTOVER, FAILED or ROLLED_BACK (0009 T8) → record the way back to
 * PREPARING first, then prepare, so the trail shows the second attempt; a
 * cutover under way or a completed ledger → refuse, and write nothing. A refusal is not a failed
 * cutover and a gate verdict is not a fault, so neither is retried
 * (`preparationFailurePolicy`). A test migration (workplan 0162 T3) is
 * refused before the ledger is read: it is never switched over.
 *
 * Trigger: Manual (user-initiated)
 */

// The rule for a host a tenant gives us, on before this run connects anywhere (0136 T1).
import './refuse-internal-addresses.ts';
import { z } from 'zod';
import {
  asTenantId,
  asMappingId,
  A_TEST_IS_NOT_SWITCHED_OVER,
  A_RECENT_ONLY_MIGRATION_IS_NOT_SWITCHED_OVER,
  recentOnlyIsSwitchedOver,
  DISCOVERY_DOMAINS,
  type DiscoveryDomain,
} from '@openmig/shared';
import { leavesAReference, RunNotRetried } from './what-a-run-leaves.ts';
import type { RunContext } from './run-context.ts';
import { tenantCutoverStore, bindCutoverLedger, type CutoverStateStore } from '@openmig/ledger';
import {
  CutoverRefused,
  cutoverBeginRefusal,
  prepareTransition,
  passCounts,
  type CutoverState,
  type PassCounts,
  type VerificationResult,
} from '@openmig/core';
import { log as appLog, loggableWords, START_OVER_STANDS } from '@openmig/shared';
import { openTaskPools } from './task-pools.ts';
import { orderSince } from './an-order-in-the-way.ts';
import { finalSyncReport, type FinalSyncReport } from './final-sync.ts';
import { runCutoverGate, testMarkerOf } from './cutover-gate.ts';
import { readRecentOnly } from '@openmig/orchestration/build-deps-from-mapping';

// Job input schema
export const CutoverJobSchema = z.object({
  tenantId: z.string().uuid(),
  mappingId: z.string().uuid(),
  // One data type's cutover (0128 T5, slice 5c): its own ledger, its own
  // final sync and its own gate. Absent for the whole migration.
  domain: z.enum(DISCOVERY_DOMAINS).optional(),
  options: z.object({
    skipFinalSync: z.boolean().default(false),
    skipVerification: z.boolean().default(false),
    dnsDomain: z.string().optional(),
    targetMailServer: z.string().optional(),
  }).prefault({}),
});

type CutoverJobPayload = z.infer<typeof CutoverJobSchema>;

/** What `prepareCutover` reports back. */
export interface CutoverPreparationResult {
  /** True when the mapping is now READY_FOR_CUTOVER. */
  ready: boolean;
  /** The cutover state after this run. */
  state: string;
  /** The cutover state this run found — undefined when it created the ledger. */
  from?: CutoverState;
  /**
   * How many times the ledger has entered PREPARING, counted from the trail
   * after this run's own reset (if any) — the same count the CLI's
   * `start-cutover` reports as "attempt N". 1 for a first preparation.
   */
  attempt: number;
  /** The final sync's counts, every data type added up. */
  finalSync?: PassCounts;
  /** And per data type, as the pass reported them (workplan 0128 T1). */
  finalSyncByDomain?: Readonly<Record<string, PassCounts>>;
  verification?: Pick<VerificationResult, 'overallStatus' | 'score' | 'totalDiscrepancies'>;
}

/**
 * Dependencies for the cutover preparation. Injected rather than constructed so
 * the job body can be driven against a real ledger in tests without a live
 * source/target.
 */
export interface CutoverPreparationDeps {
  tenantId: string;
  mappingId: string;
  /**
   * The data type this preparation is of (0128 T5, slice 5c), whose own
   * ledger the caller bound into `cutoverStore`; absent for the whole
   * migration. It decides which cutover may begin (`cutoverBeginRefusal`).
   */
  domain?: DiscoveryDomain;
  /**
   * The migration's test marker (workplan 0162 T3), when it is a test; the
   * task reads it from the migration's row (`testMarkerOf`). A test is never
   * switched over, so its preparation is refused before anything is read or
   * written.
   */
  testMarker?: string;
  /** Whether it copies only the last 90 days (workplan 0170 D8): refused as a test is. */
  recentOnly?: boolean;
  /**
   * Whether the migration is starting over, or did since this preparation began
   * (workplan 0190): its copies are being removed, so it is never ready. The task
   * reads it from the order itself (`orderSince`).
   */
  startedOver?: () => Promise<boolean>;
  cutoverStore: Pick<
    CutoverStateStore,
    'initializeCutover' | 'loadCutoverState' | 'transitionState' | 'getEventHistory' | 'loadLedgers'
  >;
  /** Where progress goes. The task passes the shared log, which writes to the container's output. */
  log: (message: string) => void;
  /**
   * The final sync: the pass the scheduler runs, over every data type the
   * migration has (`final-sync.ts`). Omit (or pass undefined) to skip it.
   */
  // All four counts, not two: this is the last pass before the owner stops
  // using the old system, and the one where knowing what it changed matters
  // most. It was narrowed to `created`/`skipped` here, before it was logged.
  runFinalSync?: () => Promise<FinalSyncReport>;
  /** The §20 verification gate. Omit to skip it. */
  runGate?: () => Promise<VerificationResult>;
}

/**
 * The §20 gate said no. A verdict, not a fault: the task records FAILED and
 * does not try again — three attempts would run three final syncs and three
 * verifications to be told the same thing, and leave three FAILED entries.
 */
export class CutoverGateFailed extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CutoverGateFailed';
  }
}

/**
 * The final sync did not finish every data type (workplan 0128 T1), so the
 * target is behind the source. A verdict like the gate's, and recorded the
 * same way: FAILED once, not retried, because a retry at once would ask the
 * same pass the same question.
 */
export class FinalSyncNotFinished extends CutoverGateFailed {
  constructor(message: string) {
    super(message);
    this.name = 'FinalSyncNotFinished';
  }
}

/**
 * What the task does with an error thrown by `prepareCutover`. Pure, so the
 * catch block's three answers are pinned without a runner.
 *
 * - A refusal (`CutoverRefused`) prepared nothing and wrote nothing: not a
 *   failed cutover, so it is not recorded as one, and not worth another
 *   attempt — the ledger would say the same thing.
 * - A gate verdict (`CutoverGateFailed`) is recorded as FAILED, once.
 * - Anything else — the source unreachable mid-sync, the ledger away — is
 *   recorded as FAILED and retried; the retry finds FAILED and
 *   `prepareTransition` takes it back to PREPARING, so the retry converges.
 */
export function preparationFailurePolicy(error: unknown): {
  readonly recordFailed: boolean;
  readonly retry: boolean;
} {
  if (error instanceof CutoverRefused) return { recordFailed: false, retry: false };
  if (error instanceof CutoverGateFailed) return { recordFailed: true, retry: false };
  return { recordFailed: true, retry: true };
}

/**
 * Prepare a cutover: final sync, verification gate, stop at READY_FOR_CUTOVER.
 *
 * Reads the ledger first and follows `prepareTransition`, so a second run
 * converges: a ready cutover is re-verified and ready again, a failed attempt
 * is retried, and a cutover under way or a closed ledger is refused with
 * nothing written. Throws `CutoverGateFailed` on a failed gate (the task
 * records FAILED) and `CutoverRefused` when there is nothing to prepare (the
 * task records nothing). Never transitions past READY_FOR_CUTOVER.
 */
export async function prepareCutover(
  deps: CutoverPreparationDeps,
): Promise<CutoverPreparationResult> {
  const tenantId = asTenantId(deps.tenantId);
  const mappingId = asMappingId(deps.mappingId);

  // A test migration is never switched over (workplan 0162 §2 (e), T3), so
  // its cutover is never prepared: no ledger is made, no final sync runs and
  // no gate is asked, and READY_FOR_CUTOVER is never reached. A refusal, not
  // a failed cutover, so nothing is recorded and nothing is retried.
  if (deps.testMarker !== undefined) {
    deps.log(`${A_TEST_IS_NOT_SWITCHED_OVER.en} Nothing was changed.`);
    throw new CutoverRefused(A_TEST_IS_NOT_SWITCHED_OVER.en, 'Nothing was changed.');
  }
  if (!recentOnlyIsSwitchedOver(deps.recentOnly === true)) {
    deps.log(`${A_RECENT_ONLY_MIGRATION_IS_NOT_SWITCHED_OVER.en} Nothing was changed.`);
    throw new CutoverRefused(A_RECENT_ONLY_MIGRATION_IS_NOT_SWITCHED_OVER.en, 'Nothing was changed.');
  }

  if (await deps.startedOver?.()) {
    deps.log(`${START_OVER_STANDS.message} Nothing was changed.`);
    throw new CutoverRefused(START_OVER_STANDS.message, 'Nothing was changed.');
  }

  // The whole migration's preparation does not begin once a data type has a
  // cutover of its own (0128 T5, slice 5b), nor a data type's own while the
  // whole migration's is under way (5c). A refusal, not a failed cutover.
  const refused = cutoverBeginRefusal(await deps.cutoverStore.loadLedgers(tenantId, mappingId), deps.domain);
  if (refused) {
    deps.log(`${refused.refuse} ${refused.hint}`);
    throw new CutoverRefused(refused.refuse, refused.hint);
  }

  // Read before anything is written, and decide from what is there.
  const existing = await deps.cutoverStore.loadCutoverState(tenantId, mappingId);
  const decision = prepareTransition(existing ? (existing.currentState ?? existing.state) : undefined);

  if ('refuse' in decision) {
    deps.log(`${decision.refuse} ${decision.hint}`);
    throw new CutoverRefused(decision.refuse, decision.hint);
  }

  let attempt = 1;
  let from: CutoverState | undefined;
  if ('initialize' in decision) {
    deps.log('Initializing cutover...');
    await deps.cutoverStore.initializeCutover({
      tenantId,
      mappingId,
      startedBy: 'trigger-job',
    });
  } else {
    from = decision.from;
    // Counted from the trail, the way start-cutover counts it: every entry
    // into PREPARING is an attempt at preparation.
    const events = await deps.cutoverStore.getEventHistory(tenantId, mappingId);
    const entries = events.filter((e) => e.toState === 'PREPARING').length;
    if (decision.resetFirst) {
      attempt = entries + 1;
      const reason =
        decision.from === 'FAILED'
          ? `Retrying the preparation after a failed attempt (attempt ${attempt})`
          : decision.from === 'ROLLED_BACK'
            ? `Attempting the cutover again after a rollback (attempt ${attempt})`
            : 'Re-preparing: the final sync and the gate run again, so the earlier ready ' +
              `verdict no longer describes the data (attempt ${attempt})`;
      await deps.cutoverStore.transitionState(tenantId, mappingId, 'PREPARING', {
        retriedBy: 'trigger-job',
        retriedAt: new Date().toISOString(),
        attempt,
        reason,
      });
      deps.log(`Cutover ${decision.from} -> PREPARING (attempt ${attempt}): ${reason}.`);
    } else {
      attempt = Math.max(entries, 1);
      deps.log(`Cutover ledger exists (${decision.from}); preparing (attempt ${attempt}).`);
    }
  }

  const result: CutoverPreparationResult = { ready: false, state: 'PREPARING', from, attempt };

  if (deps.runFinalSync) {
    deps.log(
      deps.domain === undefined
        ? 'Running the final sync over every data type the migration has...'
        : `Running the final sync of ${deps.domain}...`,
    );
    const sync = await deps.runFinalSync();
    result.finalSync = sync.total;
    result.finalSyncByDomain = sync.byDomain;
    const lines = [
      ...Object.entries(sync.byDomain).map(([domain, counts]) => `${domain}: ${passCounts(counts)}`),
      ...sync.passedOver,
    ];
    deps.log(`Final sync: ${lines.length > 0 ? lines.join('; ') : 'no data type is selected for this migration'}`);
    if (sync.notFinished.length > 0) {
      throw new FinalSyncNotFinished(
        `The final sync did not finish: ${sync.notFinished.join('; ')}. The target is behind the ` +
          'source, so this cutover is not ready. Prepare it again once the passes have caught up.',
      );
    }
  } else {
    deps.log('Final delta sync SKIPPED at the caller\'s request.');
  }

  if (deps.runGate) {
    deps.log('Running verification checks...');
    const verification = await deps.runGate();
    result.verification = {
      overallStatus: verification.overallStatus,
      score: verification.score,
      totalDiscrepancies: verification.totalDiscrepancies,
    };
    deps.log(
      `Verification ${verification.overallStatus} (score ${verification.score.toFixed(3)}, ` +
        `${verification.totalItemsSource} source / ${verification.totalItemsTarget} target, ` +
        `${verification.totalDiscrepancies} discrepancies)`,
    );

    if (verification.overallStatus === 'FAIL' || !verification.canProceedToCutover) {
      // Surface the failure verbatim; the task marks the cutover FAILED, once.
      throw new CutoverGateFailed(
        `Cutover verification failed: status=${verification.overallStatus}, ` +
          `score=${verification.score.toFixed(3)}, discrepancies=${verification.totalDiscrepancies}. ` +
          verification.recommendations.join('; '),
      );
    }
  } else {
    // Skipping the gate is a caller decision, but it must never read as a pass.
    deps.log(
      'Verification SKIPPED at the caller\'s request — this cutover has NOT been verified.',
    );
  }

  // Asked again: an order that came while the final sync or the gate ran.
  if (await deps.startedOver?.()) throw new CutoverGateFailed(START_OVER_STANDS.message);

  // Valid from PREPARING and from APPROVED — the two states a `prepare`
  // decision leaves the ledger in — so no state check is needed here: the
  // decision above already made this edge exist.
  const ready = await deps.cutoverStore.transitionState(tenantId, mappingId, 'READY_FOR_CUTOVER', {
    readyAt: new Date().toISOString(),
    verifiedBy: 'trigger-job',
    attempt,
  });
  result.ready = true;
  result.state = ready.currentState ?? ready.state;

  // Deliberately the end of the road. Approval and execution are separate
  // operator actions; this job does not switch DNS and does not complete the
  // cutover (see the file header).
  deps.log('Cutover READY_FOR_CUTOVER — awaiting operator approval ("approve --yes", then "execute --yes").');

  return result;
}

/**
 * This task's run, as the pg-boss worker serves it (ADR-0054; workplan 0167
 * T6), with the context `run-context.ts` describes.
 */
export const runCutoverRun = leavesAReference(
  'run-cutover',
  async (payload: unknown, context: RunContext, afterwards) => {
    const { tenantId, mappingId, domain, options } = payload as CutoverJobPayload;

    appLog.info('Starting cutover preparation', { tenantId, mappingId, domain, options });

    // This run's pools, from the one module that builds a per-tenant task's
    // (0138 T1): the tenant pool on APP_DATABASE_URL, app_user, under row
    // security, and the audit key's pool of one on the owner's URL. It points
    // the sinks too: the operator's log page (0129 T1) at the tenant pool, the
    // audit lines (0129 T4) at the key's, the one read app_user may not make.
    const pools = openTaskPools();
    // Ended once the run is over, never leaked across runs, and, when it
    // failed, only after leavesAReference has put the failure on the log page,
    // which is on this pool: ended in this function's own `finally`, it was
    // gone before the event was written. The key's pool closes its own
    // connection a second after its last read.
    afterwards(() => pools.end());
    const pool = pools.tenant;
    // Every ledger call inside `withTenant`: cutover_state and cutover_event
    // are row-secured since migration 0055, and a session that is not a
    // superuser sees them only with the tenant context set. A bare
    // `drizzle(pool)` store worked here only because the bundled deployments
    // connect as a superuser; on an operator's own Postgres it would read
    // nothing (docs/rls-guide.md).
    // One data type's preparation writes its own ledger (0128 T5, slice 5c).
    const wholeLedger = tenantCutoverStore(pool, asTenantId(tenantId));
    const cutoverStore = domain === undefined ? wholeLedger : bindCutoverLedger(wholeLedger, domain);

    try {
      // A test migration's marker, from its own row, where it never changes
      // (workplan 0162 T3): its preparation is refused at once.
      const testMarker = await testMarkerOf(pool, tenantId, mappingId);
      return await prepareCutover({
        tenantId,
        mappingId,
        ...(domain !== undefined ? { domain } : {}),
        ...(testMarker !== undefined ? { testMarker } : {}),
        // And whether it copies only the last 90 days (workplan 0170 D8).
        recentOnly: (await readRecentOnly(pool, tenantId, mappingId)) !== undefined,
        startedOver: await orderSince(pool, tenantId, mappingId),
        cutoverStore,
        // The shared log, not `ctx.logger`: Trigger.dev v4's TaskRunContext
        // carries run metadata only (task/attempt/run/queue/environment/...) and
        // has no logger, so every `await ctx.logger.log(...)` in this file threw
        // "Cannot read properties of undefined (reading 'log')" on the FIRST
        // statement of the job — including the one in the catch block, which
        // then replaced the real error and skipped the FAILED transition. Nor
        // the SDK's `logger`, which writes into Trigger.dev's own database
        // (0134, open question 3 (a)).
        log: (message) => appLog.info(message),
        runFinalSync: options.skipFinalSync
          ? undefined
          : async () => {
              // The pass the scheduler runs, on the migration's own queue, so a
              // scheduled pass already under way finishes first rather than
              // running beside this one (final-sync.ts). Through the run's own
              // runner (run-context.ts), by the pass's task name, so its task
              // file, which opens a database pool when imported, is never
              // loaded here.
              // One data type's final sync is that data type's pass alone.
              // Drafts too: no pass comes after it to take the ones that rest.
              const pass = await context.runner.enqueueAndWait(
                'run-delta-sync',
                { tenantId, mappingId, draftsToo: true, ...(domain !== undefined ? { domains: [domain] } : {}) },
                {
                  serializeBy: mappingId,
                  tags: [`tenant:${tenantId}`, `mapping:${mappingId}`, 'cutover-final-sync'],
                },
              );
              if (!pass.ok) {
                // A verdict, not a fault: the pass has already been retried by
                // its own task, and trying this whole preparation again would
                // run it three times more against the source's daily quota.
                const why = pass.error instanceof Error ? pass.error.message : JSON.stringify(pass.error);
                throw new FinalSyncNotFinished(
                  `The final sync failed after its own retries: ${why}. Nothing was marked ready; ` +
                    'prepare again once the cause is fixed.',
                );
              }
              return finalSyncReport(pass.output);
            },
        runGate: options.skipVerification
          ? undefined
          : () => runCutoverGate(pool, tenantId, mappingId, domain),
      });
    } catch (error) {
      const err = error as Error;
      const policy = preparationFailurePolicy(error);

      if (!policy.recordFailed) {
        // Nothing was prepared and nothing was written — see the policy.
        const hint = error instanceof CutoverRefused && error.hint ? ` ${error.hint}` : '';
        appLog.warn(`Cutover preparation refused: ${loggableWords(err)}${hint}`, { tenantId, mappingId });
        throw new RunNotRetried(err.message);
      }

      appLog.error(`Cutover preparation failed: ${loggableWords(err)}`, { tenantId, mappingId });

      // Record the failure. Best-effort: a mapping with no cutover row (the very
      // first step failed) has nothing to transition, and that must not mask the
      // real error.
      try {
        await cutoverStore.transitionState(asTenantId(tenantId), asMappingId(mappingId), 'FAILED', {
          failedAt: new Date().toISOString(),
          failureReason: err.message,
        });
      } catch (transitionErr) {
        appLog.error('Could not mark cutover FAILED', { error: transitionErr });
      }

      // A verdict is an answer; a fault is worth another go (and the retry
      // converges: it finds FAILED and takes it back to PREPARING).
      if (!policy.retry) throw new RunNotRetried(err.message);
      throw error;
    }
  },
);
