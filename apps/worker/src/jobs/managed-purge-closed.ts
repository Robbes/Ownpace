// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Erase the tenants whose window has run out (workplan 0085 T2/T8) — the
 * wiring half.
 *
 * The rules live in `@openmig/managed`'s `offboarding.ts`, which decides what is
 * purged, what survives and why, and tests that against a real database. THIS
 * FILE IS ONLY THE WIRING: the pool, the schedule, the quiesce check and the
 * log line.
 *
 * The pool is the system role's (`SYSTEM_DATABASE_URL`, `ownpace_system`,
 * workplan 0138 T3 step 2): it bypasses row security, which an erasure across
 * organisations needs, and is not a superuser. Managed migration 0033 (and
 * 0035, for `person_link`, which 0034 made after it) grants it DELETE on
 * every table in `PURGED_TABLES`, reading each only by the column that picks
 * the organisation's rows, and the few reads and updates the purge makes
 * besides; until step 2 this was the owner's connection.
 *
 * ## Why it refuses to purge a tenant with a run in flight
 *
 * `item` IS the idempotency ledger. Purging it while a pass is running tells
 * the next pass that nothing has been copied — and the next pass copies it all
 * again, **into the leaving customer's target**. Duplicating the mail of
 * somebody who just asked to be forgotten is the worst outcome this workplan
 * has, so the check is a precondition rather than a nicety, and a tenant that
 * cannot be quiesced is skipped and said out loud rather than forced.
 *
 * Closing stops the sync tick picking the organisation's migrations up: the
 * tick reads the organisation's status, `tenant.status`, and not only each
 * migration's own (workplan 0085 T2). A pass already under way stops starting
 * new items within about fifteen seconds and finishes the ones it has begun (it
 * re-reads between data types and, since 2026-09-29, from inside one), and the
 * credential builders refuse a closed organisation. So a run still in flight
 * here is one finishing the items it had begun before it heard the close, one
 * whose single item is a very large file, or a row a killed worker left behind.
 *
 * ## Why waiting was not enough on its own (T8's second half)
 *
 * Waiting is right for a pass that is genuinely running. It was also the ONLY
 * thing this job did, and that is the gap: a row saying `running` is a claim by
 * a process that may no longer exist. A worker killed between its last write
 * and its `finishRun` leaves one behind for ever, and this job then skipped
 * that tenant on every hourly attempt, indefinitely, past the date the customer
 * was given (T5) — with a warning and nothing else.
 *
 * So the row is no longer taken at its word. `quiescePlan` in `@openmig/shared`
 * decides from what the ORCHESTRATOR says: finished rows are landed and the
 * purge proceeds, live ones are asked to stop and waited for, and anything we
 * could not ask about blocks — because not knowing is not permission, and
 * duplicating a leaving customer's mailbox is worse than an erasure running
 * late. That asymmetry is the whole design and it is tested in
 * `quiesce.unit.test.ts`.
 */

// The rule for a host a tenant gives us, on before this run connects anywhere (0136 T1).
import './refuse-internal-addresses.ts';
import { z } from 'zod';
import { leavesAReference } from './what-a-run-leaves.ts';
import type { JobRunnerPort, RunContext } from './run-context.ts';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import * as schemaPg from '@openmig/ledger/schema-pg';
import type { PgDatabase } from '@openmig/ledger';
import { appEventSinkOn, auditExportOn, pgDriver } from '@openmig/ledger';
import { closureDisagreementSentence, findClosuresThatDisagree, purgeTenant } from '@openmig/managed';
import {
  log,
  summariseRevocations,
  quiescePlan,
  setAppEventSink, setAuditExportSink,
  type QuiescingRun,
} from '@openmig/shared';
import { HttpTokenRevoker } from '@openmig/connectors';
import { revokeStoredCredentials } from '@openmig/orchestration/revoke-stored-credentials';

// The system role, `ownpace_system`, which spans organisations and is not a
// superuser (workplan 0138 T3 step 2; managed migrations 0033 and 0035 grant
// it what this job sends and nothing else). Never DATABASE_URL, the database
// owner, which no run holds any more: there is no fallback to it.
const SYSTEM_DATABASE_URL = process.env.SYSTEM_DATABASE_URL?.trim();
if (!SYSTEM_DATABASE_URL) {
  throw new Error(
    'SYSTEM_DATABASE_URL is required: managed-purge-closed spans organisations as the system role, ownpace_system, ' +
      'and never as the database owner (DATABASE_URL), which no run holds. ' +
      'The worker service carries it (deploy/compose/managed.yml), and the bring-up readies the role before ' +
        'it starts the worker (system_role_ready, deploy/compose/bootstrap-managed.sh; workplan 0138 T3 step 2).',
  );
}
const pool = new Pool({ connectionString: SYSTEM_DATABASE_URL });
// Each audit event this task records, also as one JSON line on its output (0129 T4).
setAuditExportSink(auditExportOn(pgDriver(pool), { 'service.name': 'ownpace-worker' }));
// Its errors go to the operator's log page too (0129 T1), under the reference
// its failure carries in the plane (0134, open question 3 (a)).
setAppEventSink(appEventSinkOn(pgDriver(pool)));
const revoker = new HttpTokenRevoker();

/**
 * T4a's revocation, now shared with the appliance (0085 T9) rather than
 * private to this job — and reading the column that is actually written. It
 * used to read `encrypted_credentials`, which nothing has written for a long
 * time, so every connection reported `no_credential` and Google's revocation
 * never ran. See revoke-stored-credentials.ts.
 */
const revokeCredentials = (tenantId: string) =>
  revokeStoredCredentials(pool, tenantId, revoker);


/** Tenants closed long enough ago that their window has expired. */
interface DueRow {
  readonly id: string;
}

interface LiveRunRow {
  readonly id: string;
  readonly orchestrator_ref: string | null;
  readonly status: 'queued' | 'running';
  readonly since: Date;
}

/**
 * Ask the orchestrator what it actually thinks about each live row: the
 * runner this run is on (`run-context.ts`), which says `live`, `finished` or
 * `unknown`, each identified positively.
 *
 * Never throws: an orchestrator we cannot reach is a `unknown` verdict, which
 * `quiescePlan` treats as "do not purge" rather than as "nothing is running".
 * Getting that backwards would turn an outage into a data incident.
 */
async function verdictsFor(rows: readonly LiveRunRow[], runner: JobRunnerPort): Promise<QuiescingRun[]> {
  return Promise.all(
    rows.map(async (r): Promise<QuiescingRun> => {
      const base = {
        id: r.id,
        orchestratorRef: r.orchestrator_ref,
        status: r.status,
        since: r.since,
      };
      if (!r.orchestrator_ref) return { ...base, verdict: 'unknown' };
      try {
        return { ...base, verdict: await runner.verdict(r.orchestrator_ref) };
      } catch (error) {
        log.warn(
          `[purge] could not ask the orchestrator about run ${r.id} (${r.orchestrator_ref}): ` +
            `${error instanceof Error ? error.message : String(error)}. Treating as unknown, ` +
            'which blocks the purge rather than risking one under a live pass.',
        );
        return { ...base, verdict: 'unknown' };
      }
    }),
  );
}

/**
 * What a run of this schedule reads of its payload: nothing (ADR-0054;
 * workplan 0167 T6). Its schedule hands it an empty one (`worker.ts`); until
 * alpha.18, Trigger.dev handed it a `ScheduledTaskPayload`, which no run read.
 */
export const PurgeClosedJobSchema = z.strictObject({});

/**
 * This task's run, as the pg-boss worker serves it (ADR-0054; workplan 0167
 * T6), with the context `run-context.ts` describes.
 */
export const managedPurgeClosedRun = leavesAReference(
  'managed-purge-closed',
  async (_payload: unknown, context: RunContext) => {
    const db = drizzle(pool, { schema: schemaPg }) as unknown as PgDatabase;
    const now = new Date();

    // The dates live in `tenant_closure` since ADR-0036, so this is a join
    // rather than two columns. The `status = 'closed'` half is kept, and is not
    // redundant. `closeTenant` writes the status first and the closure row
    // second, and the close and the reopen each run in one transaction, so the
    // two agree once either has committed. A tenant where they disagree was
    // changed some other way; requiring both means it is skipped by this job
    // rather than purged by it, and named just below. It also leaves out a
    // tenant whose purge has already begun (`deleting`).
    const { rows } = await pool.query<DueRow>(
      `SELECT t.id
         FROM tenant t
         JOIN tenant_closure c ON c.tenant_id = t.id
        WHERE t.status = 'closed' AND c.purge_after <= $1`,
      [now],
    );

    // The ones that query passes by because their two halves disagree, each
    // named (0006 §AF, question 7). Apart from the erasures and never in
    // their way: a check that fails says so, and the purge goes on.
    let disagreeing: number | null = null;
    try {
      const found = await findClosuresThatDisagree(db);
      disagreeing = found.length;
      for (const d of found) log.warn(`[purge] ${closureDisagreementSentence(d)}`);
    } catch (error) {
      log.warn(
        '[purge] could not read which organisations have a status and a closure that disagree: ' +
          `${error instanceof Error ? error.message : String(error)}. The erasures go on.`,
      );
    }

    let purged = 0;
    let skippedRunning = 0;
    let landed = 0;
    let needsAttention = 0;
    const failed: string[] = [];

    for (const row of rows) {
      // What the ledger still calls live, and what the orchestrator says about
      // each. `since` is when it actually started, falling back to when it was
      // created for a row that never did.
      const live = await pool.query<LiveRunRow>(
        `SELECT id, orchestrator_ref, status, COALESCE(started_at, created_at) AS since
           FROM run
          WHERE tenant_id = $1 AND status IN ('running', 'queued')`,
        [row.id],
      );

      const plan = quiescePlan(await verdictsFor(live.rows, context.runner), now);

      // Ask the live ones to stop. This is the "active" in active quiescing —
      // waiting was all this job did before, and a pass nobody has asked to
      // stop has no reason to.
      for (const runId of plan.cancel) {
        const ref = live.rows.find((r) => r.id === runId)?.orchestrator_ref;
        if (!ref) continue;
        try {
          await context.runner.cancel(ref);
          log.info(`[purge] asked the orchestrator to cancel run ${runId} (${ref}) for ${row.id}.`);
        } catch (error) {
          log.warn(
            `[purge] could not cancel run ${runId} (${ref}): ` +
              `${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }

      // Land the rows that cannot be live, with the reason on the row rather
      // than only in this log — whoever reads that run next needs to know why
      // it says cancelled.
      for (const stale of plan.landStale) {
        await pool.query(
          `UPDATE run SET status = 'cancelled', finished_at = now(),
                  stats = COALESCE(stats, '{}'::jsonb) || jsonb_build_object('quiesceReason', $2::text)
            WHERE id = $1`,
          [stale.id, stale.reason],
        );
        landed++;
        log.info(`[purge] ${stale.reason} (run ${stale.id}, tenant ${row.id})`);
      }

      if (!plan.mayPurge) {
        skippedRunning++;
        if (plan.needsAttention) needsAttention++;
        // Loud, because a tenant that never quiesces would otherwise sit past
        // its promised window in silence — and the promise was to the person
        // who asked to be forgotten. `needsAttention` separates the two cases
        // that look identical in a log and are not: waiting for a pass that
        // will end, and blocking on an orchestrator we cannot reach.
        const how = plan.needsAttention
          ? 'BLOCKED WITHOUT KNOWING — the orchestrator could not be asked, so this will not ' +
            'resolve on its own and needs a person'
          : 'still in flight; cancellation requested, will retry next pass';
        log.warn(
          `[purge] tenant ${row.id} is past its erasure window: ${how}. ` +
            plan.blockedBy.join('; '),
        );
        continue;
      }

      try {
        // OUTSIDE the transaction, and BEFORE it: revocation needs the
        // connection rows the purge is about to delete, and it makes network
        // calls that must not hold a database transaction open while a
        // provider decides how long to take.
        const revocations = await revokeCredentials(row.id);

        // One transaction: a half-purged tenant is worse than an un-purged one,
        // because it is neither a customer nor gone and nothing expects it.
        await db.execute(sql`BEGIN`);
        await db.execute(sql`UPDATE tenant SET status = 'deleting' WHERE id = ${row.id}::uuid`);
        const result = await purgeTenant(db, row.id, now, revocations);
        await db.execute(sql`COMMIT`);
        purged++;
        const rev = summariseRevocations(result.revocations);
        // The tenant id is logged because at this point it identifies nothing —
        // the row it named is gone. The erasure record holds only its hash.
        log.info(
          `[purge] erased tenant ${row.id}: ${Object.values(result.counts).reduce((a, b) => a + b, 0)} rows removed, ` +
            `${result.invoiceNumbers.length} invoice copy(ies) deleted with their numbers kept, ` +
            `${result.retainedInvoiceIds.length} invoice(s) the books do not hold retained and detached, ` +
            `credentials revoked ${rev.revoked}/${result.revocations.length}.`,
        );
        if (rev.failed > 0) {
          // Warn, not info. A credential we deleted but could not revoke may
          // still be live at the provider, and the customer is the only one who
          // can finish the job — so this is the line that has to be visible
          // when somebody asks what actually happened.
          log.warn(
            `[purge] tenant ${row.id}: ${rev.failed} credential(s) could not be revoked at the provider. ` +
              'Our copy is deleted; the access may still be live until the customer withdraws it. ' +
              'Reasons are in the erasure record.',
          );
        }
      } catch (err) {
        await db.execute(sql`ROLLBACK`).catch(() => undefined);
        failed.push(row.id);
        log.error(`[purge] tenant ${row.id}: erasure failed and was rolled back:`, err);
      }
    }

    const summary = {
      due: rows.length,
      purged,
      skippedRunning,
      landedStale: landed,
      needsAttention,
      failed: failed.length,
      // null when the check itself could not be read.
      disagreeing,
    };
    log.info('[purge]', summary);
    return summary;
  },
);
