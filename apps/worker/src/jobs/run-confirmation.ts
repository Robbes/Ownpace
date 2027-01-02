// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The confirmation pass a person started (workplan 0117 T2, slice 7).
 *
 * D7(a) made this *"a job the person starts and we report on rather than a wait
 * before the list appears."* The API's `POST .../confirm` enqueues this; the
 * job builds a reader per domain over the real target, runs the pass, and the
 * `run` row it opens is what the person reads. The same pair as
 * `run-verification`, and for the same reason: **target I/O stays in the
 * worker**, because the API must never hold connector credentials for the
 * minutes a scan takes (ADR-0026).
 *
 * ## The tenant scope, and why a long pass cannot hold one
 *
 * `withTenant` is a TRANSACTION — BEGIN, `SET LOCAL ROLE`, `SET LOCAL` tenant,
 * COMMIT — so it takes a connection for as long as its callback runs. Every
 * other job here wraps individual ledger calls in it, and that is not a style
 * choice: a pass over a family-sized account runs for many minutes, and one
 * transaction held open that long blocks vacuum, bloats the table and is what
 * an `idle_in_transaction_session_timeout` exists to kill.
 *
 * So the adapters below take a fresh scope per unit of work:
 *
 *   - **reads page.** One scope per page of 500 rows, which is the store's own
 *     keyset batch. Between pages the connection is back in the pool.
 *   - **writes batch.** Findings buffer and flush in one scope per batch, which
 *     turns one transaction per item into one per five hundred, or per minute.
 *
 * Batching has to answer to the pass's rule 3 — *what was confirmed before a
 * failure stays confirmed* — so the flush is in a `finally` around the pass,
 * not only at the end of a happy path. Fifty thousand items read before the
 * network dropped are fifty thousand real answers, and a buffer that only
 * flushed on success would throw the last batch of them away.
 *
 * ## One part of a read-back a job (2026-12-23)
 *
 * The queue gives this job an hour, and does not try one again that reached it:
 * some 36,000 items at ten reads a second. So a job reads for fifty minutes at
 * most, puts the next one on the queue, and ends; the next reads what is not
 * read since the read-back began (`read-back.ts` in shared, `runConfirmationOver`).
 * A large file it is still reading two minutes before the hour is left to it too.
 * Between two parts the queue hands out whatever waited longest, so one large
 * account does not keep another organisation's read-back waiting for days.
 *
 * **An operator's hold stops the next part too.** A hold is a drain: start
 * nothing new, and deploy once nothing runs. The doors refuse a press; a part
 * is started by no door, so it asks here, and while a hold is open it puts
 * itself back for a few minutes later and reads nothing. So one waits in the
 * queue for as long as the hold is open, and a deploy does not wait for it: it
 * counts no job that waits for its time (`deploy/compose/deploy-live.sh`).
 * A hold on this organisation alone (workplan 0143 T2d) stops it the same way.
 * A part that is reading when either begins ends by itself.
 */

// The rule for a host a tenant gives us, on before this run connects anywhere (0136 T1).
import './refuse-internal-addresses.ts';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { orderNow } from './an-order-in-the-way.ts';
import { leavesAReference } from './what-a-run-leaves.ts';
import type { RunContext } from './run-context.ts';
import { PgRateBudget, plainDb, withTenant } from '@openmig/ledger';
import { readOpenPause, readOrganisationHold } from '@openmig/managed';
import { openTaskPools } from './task-pools.ts';
import {
  DEFAULT_THROTTLE_CONFIG,
  DISCOVERY_DOMAINS,
  READ_BACK_PART_DEADLINE_MS,
  READ_BACK_PART_ENDS_BY_MS,
  START_OVER_STANDS,
  asMappingId,
  asTenantId,
  log,
} from '@openmig/shared';
import { enabledDomains } from '@openmig/orchestration/enabled-domains';
import { targetProviderKey } from '@openmig/orchestration/build-confirmation-readers';
import { managedOpener } from '@openmig/orchestration/build-reindexers';
import { runConfirmationOver } from '@openmig/orchestration/run-confirmation-pass';

export const ConfirmationJobSchema = z.object({
  tenantId: z.string().uuid(),
  mappingId: z.string().uuid(),
  /**
   * Domains to confirm. Absent means every domain the mapping actually
   * migrates — resolved from `scope_selection` below rather than named by the
   * caller, so a stale copy of the scope cannot ask us to confirm a domain the
   * owner switched off. Same rule `resolveSyncJob` states for a sync.
   *
   * The enum walks `DISCOVERY_DOMAINS` rather than listing the five by hand:
   * 0113 T1's rule, and its guard fails the build for a second copy. A sixth
   * domain that this schema silently rejected would be a domain the pass never
   * confirms, reported as an account with nothing in it.
   */
  domains: z.array(z.enum(DISCOVERY_DOMAINS)).optional(),
  /**
   * The read-back this job is a part of: the id of the job that began it, so
   * absent on that one, which is what the route enqueues (2026-12-23). An id
   * only, as every payload carries: what is left to read is read off the ledger.
   */
  readBackId: z.string().min(1).max(100).optional(),
});

export type ConfirmationJobPayload = z.infer<typeof ConfirmationJobSchema>;

/** How long a part waits to ask again while an operator's hold is open. */
export const HELD_AGAIN_SECONDS = 5 * 60;

/** Longer than a job's attempts take together, an hour each, with what they wait for. */
const ONE_NEXT_PART_WITHIN_SECONDS = 24 * 60 * 60;

// Its pools, from the one module that builds a per-tenant task's (0138 T1):
// the tenant pool on APP_DATABASE_URL, app_user, under row security, and the
// audit key's pool of one on the owner's URL. It points this process's sinks
// too: the operator's log page (0129 T1) at the tenant pool, the audit lines
// (0129 T4) at the key's pool, the one read app_user may not make.
const { tenant: pool } = openTaskPools();

/**
 * This task's run, as the pg-boss worker serves it (ADR-0054; workplan 0167
 * T6), with the context `run-context.ts` describes.
 */
export const runConfirmationRun = leavesAReference(
  'run-confirmation',
  async (payload: ConfirmationJobPayload, context: RunContext) => {
    // From when the job began, which is what the queue's hour is counted from.
    const begun = Date.now();
    const tenantId = asTenantId(payload.tenantId);
    const mappingId = asMappingId(payload.mappingId);
    // Every attempt of a job has the job's id, so one that takes over from a
    // killed one is the same read-back too.
    const readBackId = payload.readBackId ?? context.runId ?? randomUUID();
    /** The next part, on this migration's own lane: it starts once this job has ended. */
    const nextPart = (startAfterSeconds?: number) =>
      context.runner.enqueue(
        'run-confirmation',
        { ...payload, readBackId },
        {
          serializeBy: `confirm:${mappingId}`,
          tags: [`tenant:${tenantId}`, `mapping:${mappingId}`],
          ...(startAfterSeconds !== undefined ? { startAfterSeconds } : {}),
          // One next part a job, however many of its attempts ask: an attempt that
          // was killed as it closed its row had asked for it already.
          ...(context.runId !== undefined
            ? { idempotency: { key: `after:${context.runId}`, ttlSeconds: ONE_NEXT_PART_WITHIN_SECONDS } }
            : {}),
        },
      );

    // A read that fails is not "no hold" (hard rule 9): it fails the job, which is tried again.
    const held = await withTenant(pool, tenantId, async (db) => {
      // The organisation's own first, as the doors say it (`enqueueUnlessHeld`).
      if (await readOrganisationHold(db, tenantId)) return 'organisation_held' as const;
      return (await readOpenPause(db)) ? ('platform_held' as const) : null;
    });
    if (held !== null) {
      await nextPart(HELD_AGAIN_SECONDS);
      log.info(
        `[run-confirmation] ${mappingId}: an operator hold is open${held === 'organisation_held' ? ' on this organisation' : ''}, ` +
          `so this part asks again in ${HELD_AGAIN_SECONDS / 60} minutes`,
      );
      return { started: false as const, reason: held };
    }

    // Queued, or to go on, for a migration that is starting over (workplan 0190):
    // its copies are being counted or removed, so what this would say of them is
    // over as soon as it is said. Nothing is read, and no next part is asked for.
    if ((await orderNow(pool, tenantId, mappingId)).stands) {
      log.info(`[run-confirmation] ${mappingId}: this migration is starting over, so nothing is read back`);
      return { started: false as const, reason: START_OVER_STANDS.error };
    }

    const enabled = await enabledDomains(pool, tenantId, mappingId);
    const wanted = (payload.domains ?? [...enabled]).filter((d) => enabled.has(d));
    // A later part goes on, and closes the read-back: its earlier parts have rows.
    if (wanted.length === 0 && payload.readBackId === undefined) {
      // Nothing the owner migrates, so nothing to confirm. Not a failure and
      // not a run row: a run that confirmed nothing because there was nothing
      // to confirm would read on the page as a pass that found an empty
      // account.
      log.info(`[run-confirmation] ${mappingId}: no enabled domains — nothing to confirm`);
      return { started: false as const, reason: 'no_enabled_domains' };
    }

    // D9: the SAME rate budget a migration for this tenant uses. Built
    // unconditionally, because *"no custom limits" never meant "no limits"* —
    // and this is the half of D9 that a person actually feels, the reason a
    // confirmation queues behind their copying instead of racing it.
    //
    // The provider key names the TARGET, never this pass and never this
    // mapping: a per-mapping label would hand the confirmation a private
    // bucket, which is the second allowance D9 refuses, and it would look
    // correct while being false.
    //
    // No byte meter: a ceiling is a number somebody published, and none is for
    // any target this product writes to. The pass then runs to the end rather
    // than pausing, which is right for a server with no ceiling and would be
    // dangerous for one that has it.
    const provider = await targetProviderKey(pool, tenantId, mappingId);
    if (!provider) {
      // No target connection to name. Nothing can be read off a target that is
      // not there, so this is a mapping that cannot be confirmed rather than
      // one to confirm unbudgeted.
      log.error(`[run-confirmation] ${mappingId}: no target connection — nothing to read`);
      return { started: false as const, reason: 'no_target_connection' };
    }

    // A plain handle, not a `withTenant` scope: the budget is a token bucket
    // consulted per request for the pass's whole lifetime, so a scope would
    // hold one transaction open for all of it — and a scope's handle is dead
    // once it commits anyway. Its own table is keyed by the (tenant, provider)
    // columns it writes itself, has no row security by design (ledger 0024),
    // and its tenant is bound at construction precisely so no caller supplies
    // one (0082 T5). On this job's pool (0138 T1 part 2): it used to open a
    // second pool from the same URL, which nothing ever closed.
    const rate = new PgRateBudget(plainDb(pool), {
      tenantId,
      requestsPerSecond: DEFAULT_THROTTLE_CONFIG.requestsPerSecond,
    });

    // The MANAGED opener: this edition's answer to "how do I open one
    // domain's target", built from connection rows. The builder itself is
    // edition-agnostic (owner decision 2026-09-11, option (b)) — the appliance
    // hands it a config-built opener and gets the same readers.
    // The whole pass — readers, recorder, run row, release — is
    // `runConfirmationOver`, shared with the appliance (owner decision
    // 2026-09-11, option (b)). What this job supplies is what an EDITION owns:
    // where the ledger lives (a pg `Pool`), how a target is opened (from
    // connection rows), and how the next part starts (on this queue).
    const result = await runConfirmationOver({
      source: pool,
      tenantId,
      mappingId,
      open: managedOpener(pool, tenantId, mappingId),
      wanted,
      budget: { tenantId, provider, rate },
      trigger: 'manual',
      readBackId,
      deadline: begun + READ_BACK_PART_DEADLINE_MS,
      endsBy: begun + READ_BACK_PART_ENDS_BY_MS,
      carryOn: async () => void (await nextPart()),
      ...(context.runId !== undefined ? { orchestratorRef: context.runId } : {}),
    });
    log.info(
      `[run-confirmation] ${mappingId}: ${result.tally.verified} of ${result.tally.total} ` +
        `verified, ${result.recorded} recorded` +
        (result.paused ? ` — paused at the day's ceiling` : '') +
        // The access ended while it ran (0139 T7): the run row says
        // `cancelled`, and nothing is thrown, so the plane does not retry what
        // the builders would only refuse.
        (result.stoppedBecause !== undefined
          ? ` — stopped before its next ${result.stoppedBefore ?? ''} item: ` +
            (result.stoppedBecause === 'grant_withdrawn' ? 'the grant was taken back' : 'the organisation was closed')
          : '') +
        (result.outOfTime === 'continues' ? ' — its time is up, and the next part reads on' : '') +
        (result.outOfTime === 'nothing_read' ? ' — its time was up before the first item, so the read-back ends' : ''),
    );
    return {
      started: true as const,
      runId: result.runId,
      tally: result.tally,
      ...(result.outOfTime !== undefined ? { outOfTime: result.outOfTime } : {}),
    };
  },
);
