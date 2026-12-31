// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Pure resolution of a sync/cutover API request into the task id + id-only
 * payload to enqueue on pg-boss. Kept free of the producer and router imports
 * so it is cheaply unit-testable. Payloads carry ids only — never message
 * content (§12/§17); the worker loads connections/credentials filtered by
 * tenant, and as `app_user`, under row security, since workplan 0138 T1.
 */

/**
 * Resolve the sync task. There is ONE, and a full scan is an option on it.
 *
 * ## What the second task was, and what it cost
 *
 * `run-full-sync` existed because a full pass passes no cursor store. That
 * was its only real difference; everything else about it was `run-delta-sync`
 * as of a much earlier release — no per-domain `migration_status`, no pause
 * handling, no deadline, no failure category. And because it called
 * `runShadowPass` directly instead of looping the mapping's domains, **it
 * synced mail and nothing else.** A customer who pressed a full re-sync on a
 * mapping carrying calendars, contacts, files and tasks had their mail copied
 * and was told it succeeded.
 *
 * That is the defect `resolveDiscoveryJob` below records from 2026-09-07, one
 * layer down and with the same cause: the mail path taken for the whole
 * product. Deleting the task is the fix — two copies of a 592-line job is how
 * one of them silently stopped being the product.
 *
 * ## `forceFullScan` may name domains
 *
 * `true` rescans every domain the pass runs. A LIST rescans only those, which
 * is the question people actually ask — "the tasks came out wrong, do those
 * again" — and avoids re-reading a mailbox that was already right against a
 * source with a daily byte ceiling (workplan 0090).
 *
 * It does not reset the stored cursors (owner's decision, 2026-09-08). The
 * job withholds the cursor STORE for the chosen domains, so the pass reads no
 * saved position and writes none: the saved position survives, and the next
 * ordinary pass resumes from it.
 *
 * ## `draftsToo` is a person's press
 *
 * A pass that nobody asked for leaves a draft alone until it has rested a day
 * (0092 T19). *Sync now* takes every draft, and so does the last pass before
 * the switch, which is the same press.
 */
export function resolveSyncJob(
  tenantId: string,
  mappingId: string,
  opts: { type?: 'full' | 'delta'; forceFullScan?: boolean | readonly string[]; draftsToo?: boolean },
): { taskId: 'run-delta-sync'; payload: Record<string, unknown> } {
  const domains = Array.isArray(opts.forceFullScan) ? [...opts.forceFullScan] : undefined;
  const everything = opts.type === 'full' || opts.forceFullScan === true;
  return {
    taskId: 'run-delta-sync',
    payload: {
      tenantId,
      mappingId,
      // Absent means absent — an explicit `false` would read as a choice
      // somebody made, and the job's schema marks the field optional.
      ...(domains ? { forceFullScan: domains } : everything ? { forceFullScan: true } : {}),
      ...(opts.draftsToo ? { draftsToo: true } : {}),
    },
  };
}

/**
 * Resolve the cutover task + payload from the request options.
 *
 * The task prepares and verifies a cutover and stops at READY_FOR_CUTOVER; it
 * does not execute one, so there is no grace period for it to carry.
 */
export function resolveCutoverJob(
  tenantId: string,
  mappingId: string,
  opts: { skipFinalSync?: boolean; skipVerification?: boolean; domain?: string },
): { taskId: 'run-cutover'; payload: Record<string, unknown> } {
  return {
    taskId: 'run-cutover',
    payload: {
      tenantId,
      mappingId,
      // One data type's cutover (0128 T5, slice 5c); absent for the whole migration.
      ...(opts.domain !== undefined ? { domain: opts.domain } : {}),
      options: {
        skipFinalSync: opts.skipFinalSync === true,
        skipVerification: opts.skipVerification === true,
      },
    },
  };
}

/**
 * Resolve the preflight (discovery) task + payload.
 *
 * THE POINT OF THIS FUNCTION IS THE `domains` KEY IT DOES NOT WRITE.
 *
 * The route used to fill an omitted list in with every domain the product
 * carries. That default is wrong here for the reason `resolveSyncJob`'s
 * payload has never carried one: only `scope_selection` knows which domains
 * the owner ticked, and it is the job — the one thing that can read it — that
 * must decide. A copy of the list made at the API is a copy that can be
 * stale, and it silently overrode the owner's choice rather than deferring to
 * it.
 *
 * What that cost, live on 2026-09-07: a migration carrying calendars,
 * contacts, files and tasks — everything BUT mail — showed an Email row on
 * its preflight reading `Unsupported target type: undefined`, because the
 * mail arm went looking for a mail target this mapping was never given. Four
 * real rows and one that could only ever fail.
 *
 * A caller that names domains still gets exactly those, so a narrower
 * re-count stays possible; it just cannot happen by accident.
 */
export function resolveDiscoveryJob(
  tenantId: string,
  mappingId: string,
  opts: { domains?: readonly string[] },
): { taskId: 'run-discovery'; payload: Record<string, unknown> } {
  return {
    taskId: 'run-discovery',
    payload: {
      tenantId,
      mappingId,
      // Spread, not `domains: opts.domains` — an explicit `undefined` would
      // survive JSON.stringify as a missing key here but reads as a value
      // somebody chose, and the job's schema marks the field optional rather
      // than nullable. Absent means absent.
      ...(opts.domains ? { domains: [...opts.domains] } : {}),
    },
  };
}

/**
 * How long a request for the same count joins the one already started.
 *
 * Long enough to cover a preflight in flight and the reloads it provokes; short
 * enough that coming back to the screen later counts again. A changed
 * migration counts again at once, because its `updatedAt` is in the key.
 */
export const DISCOVERY_JOIN_WINDOW = '15m';

/**
 * The same window in seconds, as the pg-boss runner takes it (0167 T6). The
 * enqueue reads `DISCOVERY_JOIN_WINDOW` itself (`durationSeconds`); this is the
 * number its test holds the two to.
 */
export const DISCOVERY_JOIN_WINDOW_SECONDS = 15 * 60;

/**
 * How a preflight is enqueued: ONE count per migration at a time, and a
 * request for a count already under way JOINS it (2026-09-22).
 *
 * The confirm screen enqueues a preflight when it opens, and its slow message
 * says *"reload to check again"*. The route enqueued with nothing to tell one
 * request from the next, so every reload started ANOTHER full count, running
 * beside the first, against the same provider. On the owner's first Microsoft
 * run that was one more walk of a OneDrive per reload, each at a request per
 * folder, and the counts the screen showed were re-stamped mid-flight by a
 * count that had just begun.
 *
 * Two keys, for two different questions:
 *
 *  - `idempotencyKey`: *is this the same count?* The migration, its last
 *    change, and the domains asked for. A reload asks the same question, so
 *    the runner hands back the run already started instead of a new one,
 *    for `DISCOVERY_JOIN_WINDOW`. A migration edited since asks a new
 *    question, because the answer may differ.
 *  - `concurrencyKey`: *may two counts of this migration run at once?* Never.
 *    The discovery task's queue allows one run per key, so a count that
 *    genuinely differs waits for the running one instead of racing it, which
 *    is how `run-delta-sync` has always kept one pass per mapping.
 */
export function discoveryTriggerOptions(
  tenantId: string,
  mappingId: string,
  opts: { updatedAt: Date; domains?: readonly string[] },
): {
  tags: string[];
  concurrencyKey: string;
  idempotencyKey: string;
  idempotencyKeyTTL: string;
} {
  // Sorted, so the same set asked in another order is the same count.
  const asked = opts.domains ? [...opts.domains].sort().join(',') : 'its-own';
  return {
    tags: [`tenant:${tenantId}`, `mapping:${mappingId}`],
    concurrencyKey: mappingId,
    idempotencyKey: `discovery:${mappingId}:${opts.updatedAt.toISOString()}:${asked}`,
    idempotencyKeyTTL: DISCOVERY_JOIN_WINDOW,
  };
}

/**
 * Resolve the confirmation task + payload (workplan 0117 T2, D7(a)).
 *
 * NO `domains` in the payload, and that is the same rule `resolveSyncJob`
 * states one function above: the job resolves the mapping's own
 * `scope_selection`, because naming them here would let a stale copy of the
 * scope confirm a domain the owner had switched off — and a confirmed list is
 * the document somebody deletes their originals on the strength of.
 *
 * Ids only, like every payload here: the worker loads connections and
 * credentials filtered by tenant (§12/§17), and as `app_user`, under row
 * security, since workplan 0138 T1.
 */
export function resolveConfirmationJob(
  tenantId: string,
  mappingId: string,
): { taskId: 'run-confirmation'; payload: Record<string, unknown> } {
  return { taskId: 'run-confirmation', payload: { tenantId, mappingId } };
}
