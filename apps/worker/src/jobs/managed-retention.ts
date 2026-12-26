// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Managed ledger retention (workplan 0082 T2) — the wiring half.
 *
 * The rules live in `@openmig/ledger`'s `pruneRunEvents`, which decides what is
 * safe to delete and tests that against a real database without a container.
 * THIS FILE IS ONLY THE WIRING: the pool, the schedule and the log line.
 *
 * Nightly, and off the hour. Retention is the least urgent job in the system —
 * nothing is waiting on it — so it runs when the sync ticks are quietest and
 * never competes with the :00 boundary that everything else is drawn to.
 *
 * It runs unpartitioned across all tenants on the system role's connection
 * (`SYSTEM_DATABASE_URL`, `ownpace_system`, workplan 0138 T3 step 2), the same
 * trust boundary the sync tick documents: this is system-level housekeeping
 * over a table whose rows are already scoped by the runs they belong to. The
 * role bypasses row security, is not a superuser, and may delete what this
 * prunes and read what picks it (managed migration 0033); until step 2 this
 * was the owner's connection, a superuser.
 *
 * THE RUN PRUNE IS THE EXCEPTION, and it is partitioned deliberately (0121 T5).
 * Under the retired metered model a run row was billing evidence, and what
 * made deleting it safe was the invoice freeze: the generator wrote the
 * measured quantities onto the invoice, so an issued bill did not re-read the
 * ledger. A tier bill reads the recorded peak and the first-copy meter, never
 * the runs, so the clamp now keeps the runs for the metered usage history
 * rather than for a bill. It stays PER TENANT: tenant A billed through July
 * and tenant B through May do not share a safe point. So this loops, and each
 * tenant is pruned only as far as its own newest ISSUED invoice for a month
 * that is OVER (0111 decision 6: invoiced in advance, an issued invoice can
 * name a month still running) — a tenant with none is skipped entirely,
 * keeping all of its runs and none of anybody else's.
 */

// The rule for a host a tenant gives us, on before this run connects anywhere (0136 T1).
import './refuse-internal-addresses.ts';
import { z } from 'zod';
import { leavesAReference } from './what-a-run-leaves.ts';
import type { RunContext } from './run-context.ts';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schemaPg from '@openmig/ledger/schema-pg';
import { sql } from 'drizzle-orm';
import {
  pruneRunEvents,
  pruneRuns,
  pruneAppEvents,
  pruneCorrespondentLists,
  retentionDaysFromEnv,
  runRetentionDaysFromEnv,
  appEventSinkOn, auditExportOn,
  pgDriver,
  type PgDatabase,
  resilientPool,
} from '@openmig/ledger';
import { pruneDeclinedAccessRequests } from '@openmig/managed';
import { log, setAppEventSink, setAuditExportSink } from '@openmig/shared';

// The system role, `ownpace_system`, which spans organisations and is not a
// superuser (workplan 0138 T3 step 2; managed migration 0033 grants it what
// this job sends and nothing else). Never DATABASE_URL, the database owner,
// which no run holds any more: there is no fallback to it.
const SYSTEM_DATABASE_URL = process.env.SYSTEM_DATABASE_URL?.trim();
if (!SYSTEM_DATABASE_URL) {
  throw new Error(
    'SYSTEM_DATABASE_URL is required: managed-retention spans organisations as the system role, ownpace_system, ' +
      'and never as the database owner (DATABASE_URL), which no run holds. ' +
      'The worker service carries it (deploy/compose/managed.yml), and the bring-up readies the role before ' +
        'it starts the worker (system_role_ready, deploy/compose/bootstrap-managed.sh; workplan 0138 T3 step 2).',
  );
}
const pool = resilientPool(new Pool({ connectionString: SYSTEM_DATABASE_URL }), 'managed-retention');
// Each audit event this task records, also as one JSON line on its output (0129 T4).
setAuditExportSink(auditExportOn(pgDriver(pool), { 'service.name': 'ownpace-worker' }));
// Its errors go to the operator's log page too (0129 T1), under the reference
// its failure carries in the plane (0134, open question 3 (a)).
setAppEventSink(appEventSinkOn(pgDriver(pool)));

/**
 * What a run of this schedule reads of its payload: nothing (ADR-0054;
 * workplan 0167 T6). Its schedule hands it an empty one (`worker.ts`); until
 * alpha.18, Trigger.dev handed it a `ScheduledTaskPayload`, which no run read.
 */
export const RetentionJobSchema = z.strictObject({});

/**
 * This task's run, as the pg-boss worker serves it (ADR-0054; workplan 0167
 * T6), with the context `run-context.ts` describes.
 */
export const managedRetentionRun = leavesAReference(
  'managed-retention',
  async (_payload: unknown, _context: RunContext) => {
    const db = drizzle(pool, { schema: schemaPg }) as unknown as PgDatabase;
    const now = new Date();
    const days = retentionDaysFromEnv(process.env.LEDGER_RETENTION_DAYS);
    const result = await pruneRunEvents(db, now, { olderThanDays: days });

    // Only invoices that have LEFT DRAFT count as proof, and only for months
    // that are over. A draft is not a record of anything yet; `void` is
    // excluded because a voided period may yet be billed again; and invoiced
    // in advance (0111 decision 6), an issued invoice can name a month still
    // running, whose end is no safe point at all. A month a year's credit paid
    // (0111 T11, managed 0056) is billed as surely as one invoiced, and makes
    // no invoice: its draw is the proof, once the month is over. A year's own
    // invoice names its twelve months, so it counts only once they are over.
    const runDays = runRetentionDaysFromEnv(process.env.LEDGER_RUN_RETENTION_DAYS);
    const billed = (await db.execute(sql`
      SELECT tenant_id, MAX(through)::text AS through FROM (
        SELECT tenant_id::text AS tenant_id, period_end::date AS through
          FROM invoice
         WHERE tenant_id IS NOT NULL
           AND status IN ('sent', 'paid', 'overdue')
           AND period_end < (now() AT TIME ZONE 'UTC')::date
        UNION ALL
        SELECT tenant_id::text AS tenant_id, (month + interval '1 month' - interval '1 day')::date AS through
          FROM credit_draw
         WHERE (month + interval '1 month')::date <= (now() AT TIME ZONE 'UTC')::date
      ) AS months
       GROUP BY tenant_id
    `)) as unknown as { rows?: { tenant_id: string; through: string }[] };

    let runsDeleted = 0;
    let runsMoreRemaining = false;
    for (const row of billed.rows ?? []) {
      // `period_end` is a DATE string and the period includes its last day, so
      // the safe instant is the START of the following day — the same half-open
      // window `billingWindow` uses, for the same reason (0121 T3, defect 3).
      const safeUpTo = new Date(`${row.through}T00:00:00.000Z`);
      safeUpTo.setUTCDate(safeUpTo.getUTCDate() + 1);
      const pruned = await pruneRuns(db, now, {
        olderThanDays: runDays,
        safeUpTo,
        tenantId: row.tenant_id,
      });
      runsDeleted += pruned.deleted;
      runsMoreRemaining = runsMoreRemaining || pruned.moreRemaining;
    }
    log.info(
      `[retention] deleted ${runsDeleted} runs across ${(billed.rows ?? []).length} invoiced tenant(s), ` +
        `window ${runDays}d, each clamped to its newest issued invoice` +
        (runsMoreRemaining ? '; the batch ceiling stopped this pass, the next continues.' : '.'),
    );

    if (result.moreRemaining) {
      // Said out loud rather than left to look like a quiet success: the first
      // pass over a database that has never been pruned will hit the ceiling,
      // and an operator watching should see that it is working through a
      // backlog rather than that it found nothing.
      log.info(
        `[retention] deleted ${result.deleted} run events older than ${result.cutoff.toISOString()}; ` +
          'the batch ceiling stopped this pass with more still eligible — the next run continues.',
      );
    } else {
      log.info(
        `[retention] deleted ${result.deleted} run events older than ${result.cutoff.toISOString()}; nothing left.`,
      );
    }
    // The application's own errors and warnings (0129 T3): one month, the
    // owner's number, the same on both editions.
    const events = await pruneAppEvents(db, now);
    log.info(
      `[retention] deleted ${events.deleted} application events older than ${events.cutoff.toISOString()}` +
        (events.moreRemaining ? '; the batch ceiling stopped this pass, the next continues.' : '.'),
    );
    // A declined access request, 30 days after the decision (0139 T6, the
    // owner's number). Counts only: the rows are people's names and addresses.
    const declined = await pruneDeclinedAccessRequests(db, now);
    log.info(
      `[retention] deleted ${declined.deleted} access request(s) declined before ${declined.cutoff.toISOString()}.`,
    );

    // A list of who writes to a mailbox, 90 days after that mailbox's mail
    // migration finished (workplan 0188 §10 D7, the owner's number). A count
    // only: the rows are the names of who writes to somebody.
    const lists = await pruneCorrespondentLists(db, now);
    log.info(
      `[retention] deleted ${lists.deleted} list(s) of who writes, whose mail migration finished before ${lists.cutoff.toISOString()}.`,
    );

    return {
      deleted: result.deleted,
      moreRemaining: result.moreRemaining || runsMoreRemaining || events.moreRemaining,
      days,
      runsDeleted,
      runDays,
      appEventsDeleted: events.deleted,
      declinedRequestsDeleted: declined.deleted,
      correspondentListsDeleted: lists.deleted,
    };
  },
);
