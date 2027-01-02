// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The managed sync tick (workplan 0022 T2) — the scheduled task (a pg-boss job
 * since alpha.18, a Trigger.dev task before)
 * that replaces the (now-retired) polling managed-scheduler as the thing that STARTS
 * syncs (owner decision 2026-08-01, 0020 T8: one execution plane; this
 * restores ADR-0004's original architecture, which the poller was always an
 * interim for).
 *
 * Every minute: enumerate `status = 'active'` mappings across ALL tenants,
 * of open organisations only (`tenant.status = 'active'`; a closed one gets
 * no pass, workplan 0085 T2), and leave out those of an organisation an
 * operator holds (workplan 0143 T2d)
 * (the system role's `SYSTEM_DATABASE_URL` connection bypasses RLS for this
 * trusted, system-level enumeration — the exact trust boundary the poller
 * documented; `ownpace_system` has BYPASSRLS and the grants this job's
 * statements need, and is not a superuser, workplan 0138 T3 step 2: until
 * then this was the owner's `DATABASE_URL`, a superuser, in every run),
 * evaluate each mapping's own `schedule` cron via `isSyncDue` (with none, the
 * automatic cadence: every hour for 14 days, then every 6 hours, then daily,
 * workplan 0157 T7; while its first copy is unfinished, the 15-minute floor
 * whatever the cron says: `FIRST_COPY_UNFINISHED`, workplan 0156 T5), and trigger
 * `run-delta-sync` for the due ones with the mapping's ENABLED domains passed
 * explicitly (the scheduler's scope_selection query — a job must never touch
 * a domain the owner did not select, the #207 lesson).
 *
 * No more at once than the box was sized for (workplan 0143 T1): the due
 * mappings start longest-waiting first, while fewer copying passes than
 * `MAX_PASSES_IN_FLIGHT` run on this stack and fewer than
 * `MAX_PASSES_PER_ORGANISATION` of the mapping's organisation
 * (`withinCapacity`). The rest wait for a later tick.
 *
 * Overlap safety, two layers:
 *  - a mapping with a `run` row currently `running` is skipped this tick;
 *  - `run-delta-sync` runs on a concurrency-1 queue partitioned by
 *    `concurrencyKey: mappingId`, so even a tick/start race serializes
 *    instead of overlapping. (If a duplicate does get queued behind a slow
 *    pass, the second run is a cheap idempotent delta — create-if-absent is
 *    the product's core property — so the failure mode is wasted work, never
 *    duplicated data.)
 *
 * A mapping with an INVALID cron schedule is synced on the DEFAULT cadence
 * and logged loudly every tick — silently skipping would dead-stop the
 * mapping and mask the bad value (hard rule 9). A mapping with no enabled
 * domains is skipped: no row in scope_selection means "not selected", never
 * "default to everything".
 *
 * AND A RUN FOR EACH ORDER TO START OVER (workplan 0190 T5), which comes in the
 * place of a pass: on the same queue, under the same hold, and among the same
 * passes at once. Such a migration is paused, so it is asked for apart
 * (`orders-to-start-over.ts`), it is due at once, and while its order waits for
 * its owner it gets no run at all. And while such an order takes copies out of a
 * new account, no other migration into that account gets a pass.
 */

// The rule for a host a tenant gives us, on before this run connects anywhere (0136 T1).
import './refuse-internal-addresses.ts';
import { z } from 'zod';
import { closeRunsCutOff } from './cut-off-runs.ts';
import { besideTheOrders, ordersToStartOver, startsARun } from './orders-to-start-over.ts';
import { leavesAReference } from './what-a-run-leaves.ts';
import type { RunContext } from './run-context.ts';
import { Pool } from 'pg';
import {
  goesOnAtOnce,
  log,
  mapWithConcurrency,
  PASS_HARD_LIMIT_MS,
  PASS_RUNNING_STATES,
  UNREAD_NOTE_PREFIX,
  setAppEventSink, setAuditExportSink,
  type DiscoveryDomain,
  type TenantId,
} from '@openmig/shared';
import {
  AN_OPEN_ORGANISATION_WHERE,
  A_PATH_KEPT_AFTER_A_CUTOVER_WHERE,
  CUTOVER_STILL_COPIES_WHERE,
  FIRST_COPY_FINISHED_AT,
  appEventSinkOn,
  auditExportOn,
  notStartingOver,
  pgDriver,
  type PgDatabase,
  resilientPool,
} from '@openmig/ledger';
import * as schemaPg from '@openmig/ledger/schema-pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import {
  ANOTHER_RUNNER_BEAT_MS,
  heldOrganisations,
  readOpenPause,
  readTickBeat,
  recordTickBeat,
  SYNC_TICK_BEAT,
  SYNC_TICK_BEAT_ON,
  BILLABLE_RUN_KINDS,
  paceTierNow,
  FREE_PASS_EVERY_MINUTES,
  holdsAtCeiling,
  leastMinutesBetweenPasses,
} from '@openmig/managed';
import {
  isSyncDue,
  DEFAULT_SYNC_SCHEDULE,
  AUTOMATIC_HOURLY_DAYS,
  automaticScheduleFor,
  automaticSince,
  defaultScheduleFor,
} from '@openmig/orchestration/sync-due';
import { enabledDomainsForMappings } from '@openmig/orchestration/enabled-domains';
import { DEFAULT_MAX_PASSES_PER_ORGANISATION, passCapFromEnv } from '@openmig/orchestration/pass-caps';
import {
  FAILURE_WINDOW_MINUTES,
  heldBackByFailures,
  minGapMinutes,
  SELF_HEALING_CATEGORIES,
} from '@openmig/orchestration/failing-backoff';

// The system role, `ownpace_system`, which spans organisations and is not a
// superuser (workplan 0138 T3 step 2; managed migration 0033 grants it what
// this job sends and nothing else). Never DATABASE_URL, the database owner,
// which no run holds any more: there is no fallback to it.
const SYSTEM_DATABASE_URL = process.env.SYSTEM_DATABASE_URL?.trim();
if (!SYSTEM_DATABASE_URL) {
  throw new Error(
    'SYSTEM_DATABASE_URL is required: managed-sync-tick spans organisations as the system role, ownpace_system, ' +
      'and never as the database owner (DATABASE_URL), which no run holds. ' +
      'The worker service carries it (deploy/compose/managed.yml), and the bring-up readies the role before ' +
        'it starts the worker (system_role_ready, deploy/compose/bootstrap-managed.sh; workplan 0138 T3 step 2).',
  );
}
const pool = resilientPool(new Pool({ connectionString: SYSTEM_DATABASE_URL }), 'managed-sync-tick');
// Each audit event this task records, also as one JSON line on its output (0129 T4).
setAuditExportSink(auditExportOn(pgDriver(pool), { 'service.name': 'ownpace-worker' }));
// Its errors go to the operator's log page too (0129 T1), under the reference
// its failure carries in the plane (0134, open question 3 (a)).
setAppEventSink(appEventSinkOn(pgDriver(pool)));

/**
 * How many mappings the tick may enqueue at once.
 *
 * Not a sync concurrency — enqueueing is a short API call, and the runs
 * themselves are serialized per mapping by the queue. This exists because the
 * enqueues used to be `await`ed one after another inside the loop, so the
 * tick's wall time was the number of due mappings times a round trip. On a
 * one-minute cron that is a countdown: cross sixty seconds and ticks overlap.
 *
 * Bounded rather than unbounded because the failure mode of `Promise.all` over
 * every due mapping is a burst against the trigger API that looks, to it, the
 * same as an attack.
 */
const ENQUEUE_CONCURRENCY = 8;

interface TickRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly schedule: string | null;
  readonly consecutive_failures: string | number;
  readonly any_self_healing: boolean;
  readonly last_started: Date | null;
  readonly running: boolean;
  /** When the oldest STALE `running` row for this mapping started, if any. */
  readonly stale_since: Date | null;
  /** Some data type it copies has not completed a pass (`FIRST_COPY_UNFINISHED`, 0156 T5). */
  readonly first_copy_unfinished: boolean;
  /** The newest first pass of the data types it copies (0157 T7); null when none finished. */
  readonly first_copy_done_at: Date | null;
}

/**
 * WHEN EACH MIGRATION WAS LAST VISITED (workplan 0157 T7, managed 0042): its
 * page opened, or *Sync now* pressed. The other half of what the automatic
 * cadence counts from. By organisation and migration both, as every read here
 * names the organisation itself: the system role bypasses row security.
 */
export const VISITS_SQL = `SELECT v.mapping_id, v.visited_at
         FROM migration_visit v
         JOIN unnest($1::uuid[], $2::uuid[]) AS asked(tenant_id, mapping_id)
           ON asked.tenant_id = v.tenant_id AND asked.mapping_id = v.mapping_id`;

/**
 * WHAT THE PASSES KEEP OF AN ORDER FOR OLD COPIES (workplan 0058 T32), for the migrations asked about: those whose last round got further with
 * it and had no time left, as far as the text says. `goesOnAtOnce` reads it. By organisation and migration both, for the system role reads past row
 * security, and from a view with this one entry (managed 0086), in which nothing is called by its name. `OFFSET 0` keeps it one probe of the
 * cursors' unique key for each migration, as in `orders-to-start-over.ts`.
 */
export const OLD_COPIES_THAT_GO_ON_SQL = `SELECT asked.mapping_id, o.cursor_value
         FROM unnest($1::uuid[], $2::uuid[]) AS asked(tenant_id, mapping_id)
        CROSS JOIN LATERAL (SELECT u.cursor_value FROM old_copies_under_way u
                             WHERE u.tenant_id = asked.tenant_id AND u.mapping_id = asked.mapping_id AND u.cursor_value LIKE '%"goesOnAt"%' OFFSET 0) o`;

/**
 * Whose last visit can change their step this tick: a migration on the
 * automatic cadence, not running, its first copy done, and in step at least
 * 14 days, or never finished one. Inside the first 14 days it looks hourly
 * whatever the visits, since they count from the later of the two.
 */
export function visitsThatCount(rows: readonly TickRow[], now: Date): TickRow[] {
  const hourlyUntil = now.getTime() - AUTOMATIC_HOURLY_DAYS * 24 * 60 * 60_000;
  return rows.filter(
    (m) =>
      m.schedule === null &&
      !m.running &&
      !m.first_copy_unfinished &&
      (m.first_copy_done_at === null || m.first_copy_done_at.getTime() <= hourlyUntil),
  );
}

/**
 * HOW LONG A `running` ROW IS BELIEVED — twice the runner's hard kill.
 *
 * A run row is opened when a pass starts and closed when it ends, and this
 * tick skips a mapping that has one open. That is right while a pass is
 * genuinely running and catastrophic afterwards: a pass killed outright — a
 * `maxDuration` kill, an OOM, a supervisor restart mid-pass — never reaches
 * the code that closes its row, so the row stays `running` for ever and this
 * tick skips that mapping on every future firing. The migration stops.
 * Silently. Nothing reaps it: `retention` deliberately never touches a
 * `running` run's rows, and until now nothing else looked.
 *
 * TWICE the ceiling rather than a little over it, because a row is the only
 * evidence a pass exists and cutting one loose while its process still runs
 * would let two passes touch one mapping at once. The queue's
 * `concurrencyKey: mappingId` still stands behind that (one running pass per
 * mapping, enforced by the runner), so the cost of being slow here is bounded
 * — one wasted cadence — while the cost of being fast is two writers.
 *
 * With the soft deadline in place a pass should end itself long before the
 * kill, so reaching this at all is news, and it is logged as such.
 *
 * SELDOM REACHED SINCE 2026-12-23. The row of a pass that was killed is closed
 * as soon as the queue says its job is over, or by the job's next attempt
 * (`cut-off-runs.ts`); this age is for a row the queue cannot be asked about.
 */
const STALE_RUN_AFTER_MS = 2 * PASS_HARD_LIMIT_MS;

/**
 * WHETHER A MIGRATION'S FIRST COPY IS UNFINISHED (workplan 0156 T5; the owner,
 * 2026-10-03, 0125 T8's (a)), as a SQL condition on `mailbox_mapping m`. True,
 * and `isSyncDue` runs the migration at the floor whatever its schedule; false,
 * and its schedule applies.
 *
 * The owner: *"the default frequency now seems to be 1 sync every 1 day; that
 * might be reasonable for the free tier and after all sync was done, like as a
 * default sync of only the new additions/changes, but not for the initial
 * bulk."* A pass stops itself at 50 minutes, and a migration made with no
 * schedule picked is stored as daily at 02:00, so a large first copy copied
 * for 50 minutes a day.
 *
 * THE RULE: some data type this migration copies has not completed a pass.
 * "Completed a pass" is `migration_status.completed_at`, and the reason it is
 * the signal and not the row's `state`:
 *
 *  - `markCompleted` is what sets it, and it is called only by a pass that
 *    reached the end: not one stopped at its deadline, at a ceiling, by a Pause,
 *    or with a collection it could not list (`run-delta-sync.ts`, "A PAUSED
 *    DOMAIN IS NOT A COMPLETED ONE"). No pass ever clears it. So a first copy
 *    cut short by the deadline reads empty (its `state` back at `in_progress`),
 *    and a finished one stays set through every later pass: a later pass that
 *    stops at its deadline, or fails, puts the state back, never this. One
 *    press clears it: *Copy everything* on a migration of only the last 90
 *    days (`reopenFirstCopy`; 2026-12-23), whose older items are a first copy
 *    like any other and run at the floor until they are in.
 *  - Items that could not be copied do not keep it empty. A pass that parks an
 *    item on the failure queue still reaches the end and is marked completed,
 *    with the item counted in `itemsFailed`. So a migration whose only open
 *    work is failed items is on its schedule, and does not run every quarter
 *    hour for ever (the owner's condition).
 *  - It is what the screens already call a first copy: `completedOnce` in
 *    `stage.ts`, *copying* until a data type's `lastSyncedAt`, which is this
 *    column renamed (`operating-contract.ts`).
 *
 * WHICH DATA TYPES COUNT: the ones its pass copies. Included in its scope
 * (`scope_selection.included`, the tick's `enabledDomainsForMappings`), not
 * stopped by its owner (0128 T4), and in a phase that runs passes (`$5`,
 * `PASS_RUNNING_STATES`): its own path row's, or the migration's where it has
 * none, as `readPathPhases` falls back. So a data type added later to a
 * finished migration counts until it has been copied once (it has no status
 * row yet, or an empty one), and one waiting to be started (`ready`, photos
 * waiting for a Takeout export), switched off or stopped does not hold the
 * migration at the floor for a copy no pass will make. Nor does one in or past
 * its cutover: its grace period copies on the schedule, as it did before.
 *
 * TWO WAITS STAY WAITS. Each is a data type that has not completed a pass but
 * that another pass a quarter hour later would not move:
 *
 *  - **A provider's daily download ceiling** (`paused_reason`, migration 0041):
 *    counted again once its window has reset (`windowResetsAt`), so a Gmail
 *    first copy carries on the minute its day's bytes are back, and not before.
 *    One with no reset time (the meter could not read its window) waits for
 *    the schedule's next pass, which clears it (`markInProgress`), rather than
 *    have a time invented for it. Read through `pg_input_is_valid`, so a value
 *    some other build wrote is a wait, never a cast that fails the tick for
 *    every organisation.
 *  - **A collection its source would not list, or its destination would not
 *    make** (`noteUnreadCollections`, 0055 T3 (e); the note begins with `$6`,
 *    `UNREAD_NOTE_PREFIX`). The pass skips it and the data type cannot complete
 *    until it is read, which a folder the account may not open, or a name the
 *    destination will not take, never is. A pass does not FAIL over it,
 *    so the failure ladder never spaces it out: the schedule is the only
 *    spacing it has. A data type whose pass THREW still counts: that pass fails
 *    the run, and `heldBackByFailures` widens the gap after this says due.
 *
 * Cheap: each read is by a unique key per data type of one migration
 * (`scope_selection`, `path_lifecycle` on `(mapping_id, domain)`,
 * `migration_status` on `(tenant_id, mapping_id, domain)`), at most five rows.
 * Each one filters by the migration's organisation itself, as every read in
 * this statement does: the system role bypasses row security.
 */
export const FIRST_COPY_UNFINISHED = `EXISTS (SELECT 1 FROM scope_selection s
                LEFT JOIN path_lifecycle p
                  ON p.tenant_id = s.tenant_id AND p.mapping_id = s.mapping_id AND p.domain = s.domain
                LEFT JOIN migration_status ms
                  ON ms.tenant_id = s.tenant_id AND ms.mapping_id = s.mapping_id AND ms.domain = s.domain
                WHERE s.tenant_id = m.tenant_id AND s.mapping_id = m.id AND s.included
                  AND p.stopped_at IS NULL
                  AND COALESCE(p.state, m.status) = ANY($5::text[])
                  AND ms.completed_at IS NULL
                  AND CASE WHEN ms.paused_reason IS NULL THEN true
                           WHEN ms.paused_reason->>'windowResetsAt' IS NULL THEN false
                           WHEN pg_input_is_valid(ms.paused_reason->>'windowResetsAt', 'timestamptz')
                             THEN (ms.paused_reason->>'windowResetsAt')::timestamptz <= now()
                           ELSE false END
                  AND NOT COALESCE(starts_with(ms.last_error, $6::text), false))`;

/**
 * WHETHER SOME DATA TYPE GOT THROUGH A PASS (2026-12-23), as a SQL condition on
 * a `run` row named `ok`: the pass kept the seconds of at least one data type
 * (`run.stats.domainSeconds`), which `run-delta-sync.ts` writes for a data type
 * whose pass returned and never for one that failed, as each one ends, so a pass
 * that was killed later has them too.
 *
 * What the back-off counts, and not what the row says. A pass goes on past a
 * data type that failed (0143 T5), and then closes its row `failed`, so the run
 * history, the operator's numbers and a deploy's proof all read a failure. The
 * ladder counted that word, so one data type that kept failing held the whole
 * migration to one pass a day: a calendar whose password had changed, and mail
 * that arrived a day late. The appliance never did: there a migration fails
 * when every data type of a pass did. So here too, by what the row already
 * keeps, and no row says less than it did. A migration none of whose data types
 * gets through is counted, and slowed, as before.
 */
const A_DATA_TYPE_GOT_THROUGH = `(jsonb_typeof(ok.stats -> 'domainSeconds') = 'object'
                                                             AND ok.stats -> 'domainSeconds' <> '{}'::jsonb)`;

/**
 * The mappings this tick considers, and what it believes about each.
 *
 * Exported so `a-run-row-that-outlived-its-pass.unit.test.ts` can read the two
 * clauses that decide whether a mapping is enqueued at all — the same reason
 * `managed-digest.ts` exports its predicates. A wrong clause here does not
 * throw; it silently stops somebody's migration, which is a defect only a
 * customer finds.
 *
 * `$1` is the staleness threshold in milliseconds, used TWICE and on purpose:
 * `running` and `stale_since` must partition the open rows between them. If
 * one used `<` and the other `<`, a row on the boundary would be both — or,
 * worse, neither, which is a mapping that is neither skipped nor reported.
 *
 * `$2` is `SELF_HEALING_CATEGORIES`, `$3` is `FAILURE_WINDOW_MINUTES`, `$4`
 * is `BILLABLE_RUN_KINDS` and `$5` is `PASS_RUNNING_STATES` — all passed in
 * rather than written into the SQL so each has ONE definition. A category
 * moved from one side of the self-healing split to the other, a ladder rung
 * that needs a longer window, a new run kind, or a new lifecycle that copies,
 * cannot then leave a stale literal behind here.
 *
 * `$6` is `UNREAD_NOTE_PREFIX`, read by `FIRST_COPY_UNFINISHED` (0156 T5),
 * which reads `$5` too, for the same reason: a data type copies in the phases
 * its migration does.
 *
 * `$5` is the one that had been a literal `'active'` since the
 * beginning. It is the managed twin of the appliance's `runsPasses`, and the
 * two must not drift: a state missing from one edition's gate is a migration
 * that copies for self-host customers and stands still for managed ones,
 * which is exactly the edition split hard rule 5 forbids.
 *
 * Beside it, the one state that runs for a while (0128 T2; the owner,
 * 2026-09-24, D1 (a)): a mapping in `cutover`, from execute until its
 * cutover's grace period ends, by `CUTOVER_STILL_COPIES_WHERE`, the SQL twin
 * of `runsPassesNow`. Any of its cutover ledger rows will do: the whole
 * migration's, or a data type's own (0128 T5, slice 4), since the pass moves
 * past each data type whose own window is closed. When the last window closes
 * the mapping drops out of this query by itself, and nothing has to remember
 * to unschedule it.
 */
export const ACTIVE_MAPPINGS_SQL = `SELECT m.id, m.tenant_id, m.schedule,
              -- OF ITS PASSES ($4), never of any run (2026-12-23). A read-back
              -- is a run too, one that goes on for hours in parts, and it held
              -- the migration's next pass and reset its schedule. It is meant to
              -- run beside the copying and share the provider's rate (0117 D9).
              (SELECT max(r.started_at) FROM run r
                WHERE r.tenant_id = m.tenant_id AND r.mapping_id = m.id
                  -- Nor of a run for an order to start over (0190), which copied
                  -- nothing: on Free the first pass after it would wait a day.
                  -- Nor is one that failed a pass that failed, further down.
                  AND ${notStartingOver('r')}
                  AND r.kind = ANY($4::text[])) AS last_started,
              EXISTS (SELECT 1 FROM run r
                WHERE r.tenant_id = m.tenant_id AND r.mapping_id = m.id
                  AND r.kind = ANY($4::text[])
                  AND r.status = 'running'
                  AND r.started_at > now() - ($1::int * interval '1 millisecond')) AS running,
              (SELECT min(r.started_at) FROM run r
                WHERE r.tenant_id = m.tenant_id AND r.mapping_id = m.id
                  AND r.kind = ANY($4::text[])
                  AND r.status = 'running'
                  AND r.started_at <= now() - ($1::int * interval '1 millisecond')) AS stale_since,
              -- HOW LONG THIS HAS BEEN FAILING, and whether the cause is one
              -- that clears by itself (failing-backoff.ts). Both computed
              -- here rather than in a second pass: the tick already reads
              -- every active mapping, and a query per mapping is what 0082
              -- spent an afternoon removing.
              --
              -- BOTH scans are bounded by $3, and that bound is the point.
              -- "Failures since the last success" without one is a scan back
              -- to the beginning of history for a mapping that has never
              -- succeeded — which is the mapping this column exists to find.
              -- It would grow, once a minute, for ever: the exact shape 0023
              -- removed. Bounded, a mapping whose last success predates the
              -- window reads as never having succeeded, which is the answer
              -- the ladder wants anyway.
              --
              -- Only the kinds this tick's own cadence produces ($4). A failed
              -- discovery or verify is a real failure and belongs on the
              -- customer's screen, but it is not evidence that COPYING is
              -- broken, and counting it would hold back the first sync of a
              -- mapping whose discovery failed a dozen times before somebody
              -- fixed it. They are the billable kinds for the same reason they
              -- are the throttled ones: they are the passes that move data.
              --
              -- And only the passes in which NOTHING got through (2026-12-23),
              -- the appliance's rule: a pass that failed on one data type
              -- and copied another ends the count, as one that worked does
              -- (A_DATA_TYPE_GOT_THROUGH above). Its row still says 'failed'.
              (SELECT count(*) FROM run r
                WHERE r.tenant_id = m.tenant_id AND r.mapping_id = m.id
                  AND r.started_at > now() - ($3::int * interval '1 minute')
                  AND r.status = 'failed'
                  AND ${notStartingOver('r')}
                  AND r.kind = ANY($4::text[])
                  AND r.started_at > COALESCE(
                        (SELECT max(ok.started_at) FROM run ok
                          WHERE ok.tenant_id = m.tenant_id AND ok.mapping_id = m.id
                            AND ok.started_at > now() - ($3::int * interval '1 minute')
                            AND ok.kind = ANY($4::text[])
                            AND ${notStartingOver('ok')}
                            AND (ok.status = 'succeeded' OR ${A_DATA_TYPE_GOT_THROUGH})),
                        '-infinity'::timestamptz)) AS consecutive_failures,
              -- ANY domain, not every one: a mapping with one self-healing
              -- cause will move again shortly, and keeping its cadence costs
              -- one request per pass.
              EXISTS (SELECT 1 FROM migration_status ms
                WHERE ms.tenant_id = m.tenant_id AND ms.mapping_id = m.id
                  AND ms.last_error_category = ANY($2::text[])) AS any_self_healing,
              -- THE FIRST COPY IS NOT FINISHED (workplan 0156 T5; the owner,
              -- 2026-10-03): isSyncDue then runs this migration at the floor,
              -- whatever its schedule. See FIRST_COPY_UNFINISHED above.
              ${FIRST_COPY_UNFINISHED} AS first_copy_unfinished,
              -- WHAT THE AUTOMATIC CADENCE COUNTS FROM (workplan 0157 T7), for
              -- a migration with no schedule of its own: when its first copy
              -- finished, the newest first pass of the data types it copies.
              -- Never the newest pass, which starts the count again every time
              -- one gets through (FIRST_COPY_FINISHED_AT; 2026-12-30).
              -- The last visit is the other half (automaticSince), read apart
              -- (VISITS_SQL), so this statement keeps to the core tables.
              (SELECT max(${FIRST_COPY_FINISHED_AT}) FROM scope_selection s
                 JOIN migration_status ms
                   ON ms.tenant_id = s.tenant_id AND ms.mapping_id = s.mapping_id AND ms.domain = s.domain
                WHERE s.tenant_id = m.tenant_id AND s.mapping_id = m.id AND s.included) AS first_copy_done_at
         FROM mailbox_mapping m
        WHERE (m.status = ANY($5::text[])
               -- A cutover copies from execute until its grace period ends
               -- (0128 T2, D1 (a)): runsPassesNow, in SQL, while any of its
               -- ledger rows still copies (one per data type, slice 4).
               OR (m.status = 'cutover'
                   AND EXISTS (SELECT 1 FROM cutover_state c
                                WHERE c.tenant_id = m.tenant_id AND c.mapping_id = m.id
                                  AND ${CUTOVER_STILL_COPIES_WHERE}))
               -- A data type kept in the lane while another is past its
               -- cutover's grace period (0128 T5, slice 2b): the reader's
               -- anyRuns, for the one case the status cannot see.
               OR (${A_PATH_KEPT_AFTER_A_CUTOVER_WHERE}))
          -- A grant the person took back (0108 T8 (c), ledger migration 0063):
          -- nothing reads their account until they grant it again, so no pass
          -- is started for it. The pass's own re-read and the source builder
          -- refuse it as well; this is where it costs nothing.
          AND m.grant_withdrawn_at IS NULL
          -- A closed organisation (0085 T2; the owner, 2026-09-28): nothing
          -- uses the access it gave, so no pass is started for any of its
          -- migrations, in any of the three branches above. The close leaves
          -- each migration's status alone, so a reopen, which sets the
          -- organisation active again, is picked up here at the next tick.
          -- The pass's own re-read and the builders refuse it as well.
          AND ${AN_OPEN_ORGANISATION_WHERE}`;

export { STALE_RUN_AFTER_MS };

/**
 * AS MANY PASSES AS THE BOX WAS SIZED FOR (workplan 0143 T1 step 3, the alpha
 * minimum).
 *
 * The tick used to enqueue every due migration, so the passes running at once
 * were the migrations that fell due in the same minute, and nothing stood
 * between that number and the machine but the plane's own limit, 300 per
 * environment (0143, Status). Each pass is a container held to 512 MB
 * (`small-1x`, enforced by the supervisor), and the two stacks on the machine
 * have 20 GB between them (0143, open question 8).
 *
 * So the tick counts the copying passes already in flight, on this stack and
 * per organisation, and starts no more than the two caps leave room for:
 *
 *   MAX_PASSES_IN_FLIGHT         passes at once on this stack. Blank is 3, the
 *                                OTA stack's number; live's .env says 6 (0143,
 *                                open question 7).
 *   MAX_PASSES_PER_ORGANISATION  passes at once of one organisation. Blank is 2
 *                                (0143, open question 1).
 *
 * Each stack's tick counts only its own runs, since each stack has a database
 * and a plane of its own, so the two stacks' numbers together must fit the
 * machine. `managed.env.example` gives the formula.
 *
 * LONGEST-WAITING FIRST. With a cap, the order decides who waits, so it can no
 * longer be whatever Postgres returns: a migration that never ran goes first,
 * then the one whose newest run started longest ago.
 *
 * WHAT THE COUNT CANNOT SEE. A pass has no run row until a runner starts it
 * (`run-delta-sync.ts` opens it), so a pass this tick enqueued a minute ago
 * and the plane has not started yet is not counted. The next tick usually
 * picks the same migration again, since it is still due and has still waited
 * longest; that second pass waits behind the first on the migration's own
 * queue, so it is a spare delta and not one more pass in flight. A migration
 * that has waited longer and falls due in between can start beside it, so the
 * cap can be passed by the passes of the last minute that have not started.
 * The plane's own limit, set a little above the cap, is the backstop for that
 * (0143 T1). Passes somebody starts by hand (Sync now, `/start`, a cutover's
 * final sync) are counted once they run, and are not stopped here; the cap
 * on migrations per organisation bounds them (0143 T2a).
 */
export const DEFAULT_MAX_PASSES_IN_FLIGHT = 3;
// The organisation's cap is said on *Review and start* too, so the API reads
// it from the same place (`pass-caps.ts`).
export { DEFAULT_MAX_PASSES_PER_ORGANISATION, passCapFromEnv };

export interface PassCaps {
  /** Passes at once on this stack. */
  readonly inFlight: number;
  /** Passes at once of one organisation. */
  readonly perOrganisation: number;
}

/** The copying passes running on this stack when the tick counts. */
export interface PassesInFlight {
  readonly total: number;
  /** By organisation; one that is absent has none running. */
  readonly byOrganisation: ReadonlyMap<string, number>;
}

/** What the choice reads of a due migration. */
export interface Waiting {
  readonly id: string;
  readonly tenant_id: string;
  /** When its newest run started; null when it never ran. */
  readonly last_started: Date | null;
  /**
   * Takes its organisation's later turns (workplan 0157 T3): it copies only
   * files, and its organisation runs at Free's pace. Absent is false.
   */
  readonly last?: boolean;
}

/**
 * The copying passes in flight, per organisation: open run rows of the kinds a
 * pass writes (`$2`, `BILLABLE_RUN_KINDS`), younger than the staleness window
 * (`$1`, `STALE_RUN_AFTER_MS`). A row older than that is a pass that was
 * killed and holds no memory, and counting it would take a slot for ever: the
 * defect `STALE_RUN_AFTER_MS` exists for, in a new place. The drain's count
 * under a hold uses the same window, over every kind. The partial index on
 * running rows (`ix_run_active`, ledger migration 0023) serves it.
 */
export const PASSES_IN_FLIGHT_SQL = `SELECT tenant_id::text AS tenant_id, count(*)::int AS running
         FROM run
        WHERE status = 'running'
          AND started_at > now() - ($1::int * interval '1 millisecond')
          AND kind = ANY($2::text[])
        GROUP BY tenant_id`;

/**
 * Which due migrations the tick starts now, and which wait for a free pass:
 * how many, for the log, and their ids, for their own pages.
 *
 * Longest-waiting first, taking each while this stack and its organisation
 * both have room, and passing over one whose organisation has none. The id
 * breaks a tie, so the same migrations get the same answer every tick. Pure,
 * so `a-tick-that-knows-the-box-size` can drive it without a database, a
 * runner or a queue.
 */
export function withinCapacity<T extends Waiting>(
  due: readonly T[],
  running: PassesInFlight,
  caps: PassCaps,
): { readonly chosen: T[]; readonly heldForCapacity: number; readonly waiting: readonly string[] } {
  let total = running.total;
  const byOrganisation = new Map(running.byOrganisation);
  const chosen: T[] = [];
  const waiting: string[] = [];
  for (const m of inOrganisationOrder([...due].sort(longestWaitingFirst))) {
    const own = byOrganisation.get(m.tenant_id) ?? 0;
    if (total >= caps.inFlight || own >= caps.perOrganisation) {
      waiting.push(m.id);
      continue;
    }
    chosen.push(m);
    total += 1;
    byOrganisation.set(m.tenant_id, own + 1);
  }
  return { chosen, heldForCapacity: waiting.length, waiting };
}

/**
 * SMALL KINDS FIRST, FILES LAST, ON FREE (workplan 0157 T3; the owner,
 * 2026-10-04: *"The free should first do all small sets, and stick to files
 * last"*).
 *
 * Within a pass the kinds already run in `PASS_ORDER`, files last. Between one
 * organisation's migrations due the same day, one that copies only files
 * (an export's included: its photos are files) goes after the others: on Free
 * each runs once a day, so the order is the day's. It matters when more of
 * them are due than the organisation's passes at once.
 *
 * Within the organisation only. The places the longest-waiting order gives
 * each organisation stay its own, and it decides which of its migrations takes
 * them: the non-files ones first, each kind still longest-waiting first. So no
 * other organisation waits longer for it, and none goes sooner.
 */
export function inOrganisationOrder<T extends Waiting>(sorted: readonly T[]): T[] {
  const byOrganisation = new Map<string, T[]>();
  for (const m of sorted) {
    const own = byOrganisation.get(m.tenant_id);
    if (own) own.push(m);
    else byOrganisation.set(m.tenant_id, [m]);
  }
  // A stable sort: each group keeps the longest-waiting order it came in.
  for (const own of byOrganisation.values()) own.sort((a, b) => Number(a.last ?? false) - Number(b.last ?? false));
  const taken = new Map<string, number>();
  return sorted.map((m) => {
    const i = taken.get(m.tenant_id) ?? 0;
    taken.set(m.tenant_id, i + 1);
    return byOrganisation.get(m.tenant_id)![i]!;
  });
}

function longestWaitingFirst(a: Waiting, b: Waiting): number {
  const aStarted = a.last_started?.getTime() ?? Number.NEGATIVE_INFINITY;
  const bStarted = b.last_started?.getTime() ?? Number.NEGATIVE_INFINITY;
  if (aStarted !== bStarted) return aStarted < bStarted ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * What a run of this schedule reads of its payload: nothing (ADR-0054;
 * workplan 0167 T6). Its schedule hands it an empty one (`worker.ts`); until
 * alpha.18, Trigger.dev handed it a `ScheduledTaskPayload`, which no run read.
 */
export const SyncTickJobSchema = z.strictObject({});

/**
 * Whether the shared beat is fresh (within `ANOTHER_RUNNER_BEAT_MS`) and
 * differs from `ownBeat`, or `ownBeat` was never written: a tick on another
 * runner wrote it (0167 T6, the pg-boss tick's second rule). This runner
 * writes both at one moment, so a shared beat it wrote is equal to its own;
 * one that differs is somebody else's, whether it is newer or older. Older is
 * the case that matters: the two ticks' order within a minute is jitter, and
 * after a hold the other tick's shared beat is older than this one's own until
 * that tick writes again. Compared in the database, as `readTickBeat`
 * compares; a read that fails fails the tick.
 */
export async function sharedBeatWrittenByAnother(
  db: Pick<Pool, 'query'>,
  now: Date,
  ownBeat: string,
): Promise<boolean> {
  const { rows } = await db.query<{ anothers: boolean }>(
    `SELECT shared.beat_at > $1::timestamptz - ($2::int * interval '1 millisecond')
            AND shared.beat_at IS DISTINCT FROM own.beat_at AS anothers
       FROM sync_tick_beat shared
       LEFT JOIN sync_tick_beat own ON own.task = $4
      WHERE shared.task = $3`,
    [now.toISOString(), ANOTHER_RUNNER_BEAT_MS, SYNC_TICK_BEAT, ownBeat],
  );
  return rows[0]?.anothers === true;
}

/**
 * This task's run, as the pg-boss worker serves it (ADR-0054; workplan 0167
 * T6), with the context `run-context.ts` describes.
 */
export const managedSyncTickRun = leavesAReference(
  'managed-sync-tick',
  async (_payload: unknown, context: RunContext) => {
    const now = new Date();
    // The tick runs on a one-minute cron, so its own duration is the number
    // that decides whether it still fits (workplan 0083). 0082 fixed three
    // things that made it slow and could argue only from reading the code —
    // this is what makes the next such claim measurable instead. Logged every
    // tick rather than sampled: it is one line, and the interesting value is
    // the tail, which sampling is exactly what loses.
    const startedAt = Date.now();

    /**
     * NO PASS WHILE THE OTHER RUNNER'S TICK BEATS (ADR-0054; workplan 0167
     * T6, and T9).
     *
     * Each runner serialises a migration's passes on its own queue, and only
     * there, so two runners at once, Trigger.dev and pg-boss, could start two
     * passes on one migration: two writers. Trigger.dev was removed in
     * alpha.18, and this tick runs on pg-boss alone; it still reads the
     * Trigger.dev tick's beat, so a plane somebody started from an older tree,
     * on the same database, makes this tick hold rather than write beside it.
     * The procedures stop one before starting the other; this makes a slip
     * loud rather than harmful. The tick
     * beats as its runner, `SYNC_TICK_BEAT_ON`, besides the shared beat, and
     * holds, as under an operator's hold, while the other runner's tick has
     * beaten within `ANOTHER_RUNNER_BEAT_MS`. Holding, it writes its own beat
     * and not the shared one, so two left running start no pass and the
     * status page's *Scheduled syncs*, which reads the shared beat, goes down.
     *
     * On pg-boss it also holds while the shared beat is fresh and differs from
     * its own: a Trigger.dev tick from before the interlock (alpha.14's,
     * alpha.15's) writes the shared beat and no beat of its runner, and only
     * that says it is still running (`sharedBeatWrittenByAnother`).
     *
     * Asked first, before the operator's hold, so the status page says so
     * while the hold is still on, before anybody lifts it. A read that fails
     * fails the tick, as the hold's own read does: not knowing is not leave
     * to start passes.
     */
    const ownBeat = SYNC_TICK_BEAT_ON[context.runner.name];
    const otherRunner = 'trigger';
    const otherBeat = SYNC_TICK_BEAT_ON[otherRunner];
    const otherRunnerBeats = (await readTickBeat(drizzle(pool), now, otherBeat, ANOTHER_RUNNER_BEAT_MS)) === 'up';
    // The pg-boss half's second rule (0167 T6): a Trigger.dev tick from before
    // the interlock (alpha.14's, alpha.15's) writes the shared beat and no beat
    // of its runner, so the rule above cannot see it. The pg-boss tick also
    // holds while the shared beat is fresh and differs from its own: somebody
    // else wrote it. Its own two beats are written at one time, so they are
    // equal when this runner wrote both, and only then.
    const sharedBeatIsAnothers =
      !otherRunnerBeats && (await sharedBeatWrittenByAnother(pool, now, ownBeat));
    if (otherRunnerBeats || sharedBeatIsAnothers) {
      const summary = { anotherRunner: otherRunner, triggered: 0, ms: Date.now() - startedAt };
      const whose = otherRunnerBeats
        ? `the ${otherRunner} runner's tick beat within the last ${ANOTHER_RUNNER_BEAT_MS / 1000} s (${otherBeat})`
        : `the shared tick beat (${SYNC_TICK_BEAT}) differs from this runner's own (${ownBeat}) and is within the ` +
          `last ${ANOTHER_RUNNER_BEAT_MS / 1000} s, so a tick on another runner wrote it`;
      log.warn(
        `[sync-tick] holding: ${whose}, so this one, on ${context.runner.name}, starts no ` +
          'pass: two runners at once would start two passes on one migration. Stop one of them. Until then ' +
          'this tick beats as its own runner only, and Scheduled syncs reads as stopped.',
        summary,
      );
      await recordTickBeat(drizzle(pool), new Date(), ownBeat);
      return summary;
    }

    // ROWS WHOSE PROCESS IS GONE, CLOSED FIRST (`cut-off-runs.ts`; 2026-12-23):
    // before a hold counts what is still in flight, and before a migration is
    // skipped, or a place taken, for a pass that was killed. Where this fails it
    // costs what it would have saved, never the tick: a row is still not
    // believed past `STALE_RUN_AFTER_MS`.
    let closedCutOff = 0;
    try {
      closedCutOff = await closeRunsCutOff(pool, context.runner, STALE_RUN_AFTER_MS);
    } catch (err) {
      log.error('[sync-tick] could not close the run rows whose process is gone; the next tick tries again:', err);
    }

    /**
     * AN OPERATOR HOLD STOPS THIS TICK STARTING ANYTHING (managed migration
     * 0023).
     *
     * A drain is: start nothing new, let what is running finish, deploy, lift
     * the hold. So the check is here, before the enumeration, and it stops
     * only the ENQUEUE — passes already in flight are untouched, which is
     * what makes this a drain rather than a kill.
     *
     * `run` rows are counted and reported rather than assumed away: "how much
     * is still in flight" is the one number that tells an operator whether the
     * drain has finished, and having to go and count it in SQL is how somebody
     * ends up deploying over a live pass.
     *
     * Read through the system role's pool, which bypasses RLS — the same
     * trust boundary the mapping enumeration below documents, and the reason
     * no `app.current_user` is set here.
     */
    const hold = await readOpenPause(drizzle(pool));
    if (hold) {
      // The SAME staleness window the enumeration uses. A `running` row from
      // a pass that was killed outright never closes (see STALE_RUN_AFTER_MS),
      // and counting those here would show a drain that never finishes — an
      // operator waiting for a zero that cannot arrive, or deploying over a
      // live pass because they stopped believing the number.
      const { rows: inFlight } = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM run
          WHERE status = 'running'
            AND started_at > now() - ($1::int * interval '1 millisecond')`,
        [STALE_RUN_AFTER_MS],
      );
      const stillRunning = Number(inFlight[0]?.count ?? '0');
      const summary = {
        heldSince: hold.startedAt,
        stillRunning,
        triggered: 0,
        ms: Date.now() - startedAt,
      };
      log.info(
        `[sync-tick] holding: no new passes are being started (since ${hold.startedAt})` +
          (hold.message ? ` — "${hold.message}"` : '') +
          `. ${stillRunning} pass(es) still in flight; the drain is done when that reaches 0.`,
        summary,
      );
      // It ran, and held: a beat all the same (workplan 0142 T2), and its
      // runner's own (0167 T6), at one time. The hold is shown to testers on
      // its own, with the operator's sentence.
      const heldAt = new Date();
      await recordTickBeat(drizzle(pool), heldAt);
      await recordTickBeat(drizzle(pool), heldAt, ownBeat);
      return summary;
    }

    // The caps, read every tick, so a changed value holds from the next
    // minute: a run reads its environment when it starts. Read before the
    // enumeration, so a value that is not a number stops the tick before it
    // starts anything.
    const caps: PassCaps = {
      inFlight: passCapFromEnv(
        'MAX_PASSES_IN_FLIGHT',
        process.env.MAX_PASSES_IN_FLIGHT,
        DEFAULT_MAX_PASSES_IN_FLIGHT,
      ),
      perOrganisation: passCapFromEnv(
        'MAX_PASSES_PER_ORGANISATION',
        process.env.MAX_PASSES_PER_ORGANISATION,
        DEFAULT_MAX_PASSES_PER_ORGANISATION,
      ),
    };

    const { rows: active } = await pool.query<TickRow>(ACTIVE_MAPPINGS_SQL, [
      STALE_RUN_AFTER_MS,
      [...SELF_HEALING_CATEGORIES],
      FAILURE_WINDOW_MINUTES,
      [...BILLABLE_RUN_KINDS],
      [...PASS_RUNNING_STATES],
      UNREAD_NOTE_PREFIX,
    ]);

    /**
     * AN OPERATOR'S HOLD ON ONE ORGANISATION (workplan 0143 T2d; managed
     * migration 0075): its migrations are left out here, before anything below
     * counts, orders or starts them, and every other organisation's go on.
     *
     * After the enumeration, so a hold begun while it ran is seen, and no
     * migration of a held organisation starts on a list read before it. In a
     * statement of its own beside the query above, and not a condition in it:
     * the hold is the managed edition's, and that query's words are the
     * ledger's. A read that fails is not "nobody is held" (hard rule 9): it
     * fails this tick, and the next minute's tries again.
     */
    const held = await heldOrganisations(drizzle(pool));
    // And a migration with an order to start over gets no pass, whatever its
    // status says: a run for the order, or none (0190). Asked after the
    // enumeration, as the hold is, so that an order given while it ran is seen.
    // A read that fails fails the tick: it is not "there is no order".
    const orders = await ordersToStartOver(pool, STALE_RUN_AFTER_MS);
    const ordered = new Set(orders.map(({ id }) => id));
    // The ledger's schema, as the stores read through it (`managed-retention.ts` does the same).
    const db = drizzle(pool, { schema: schemaPg }) as unknown as PgDatabase;
    // Nor does another migration into an account that copies go from, until they
    // are gone (0190); and none of those orders begins beside its pass.
    const beside = await besideTheOrders(db, orders);
    const startsOver = beside.canStart(orders.filter((order) => !held.has(order.tenant_id) && startsARun(order, now)).sort(longestWaitingFirst));
    const notHeld = active.filter((m) => !held.has(m.tenant_id));
    const onHold = active.length - notHeld.length;
    const notOrdered = notHeld.filter((m) => !ordered.has(m.id));
    const rows = notOrdered.filter((m) => !beside.wait.has(m.id));
    if (onHold > 0) {
      // The count, never which ones: whose they are is on the support page.
      log.info(
        `[sync-tick] ${onHold} active migration(s) get no pass: an operator holds their organisation. ` +
          'Every other organisation goes on, and theirs run again once the hold is lifted.',
      );
    }

    let notDue = 0;
    let heldBack = 0;
    let heldByPace = 0;
    let skippedRunning = 0;
    let staleRuns = 0;
    let skippedNoDomains = 0;

    // EACH TIER AT ITS OWN PACE (workplan 0157 T2): the least minutes between
    // two passes, by the tier each organisation's month bills (`pace.ts`).
    // Read only where it can matter: outside the alpha, where every tier runs
    // at a paid tier's pace (the owner, 2026-10-04), and for an organisation
    // with a migration that started a pass within Free's day, since the floor
    // holds nothing older back. The order below reads a few more (0157 T3).
    const stage = process.env.OWNPACE_STAGE;
    const paceByOrganisation = new Map<string, number>();
    const readPace = async (tenantIds: Iterable<string>): Promise<void> => {
      if (!holdsAtCeiling(stage)) return;
      const toRead = [...new Set(tenantIds)].filter((t) => !paceByOrganisation.has(t));
      await mapWithConcurrency(toRead, ENQUEUE_CONCURRENCY, async (tenantId) => {
        try {
          const paced = await paceTierNow(db, tenantId as TenantId, now);
          paceByOrganisation.set(tenantId, leastMinutesBetweenPasses(paced, stage));
        } catch (err) {
          // Open, and loud: a tier that cannot be read runs at a paid tier's
          // pace this tick, so no migration stands still over a read that
          // failed. The cost is passes Free would not have run.
          paceByOrganisation.set(tenantId, 0);
          log.error(
            `[sync-tick] organisation ${tenantId}: could not read the tier its month bills, ` +
              "so its migrations run at a paid tier's pace this tick:",
            err,
          );
        }
      });
    };
    const freeDayAgo = now.getTime() - FREE_PASS_EVERY_MINUTES * 60_000;
    await readPace(
      rows
        .filter((m) => !m.running && m.last_started !== null && m.last_started.getTime() > freeDayAgo)
        .map((m) => m.tenant_id),
    );

    // The last visits, where they can change a migration's step (0157 T7).
    // A read that fails is said every tick, and those migrations look every
    // hour meanwhile, as if just visited: none slows down over a read that
    // failed. The cost is passes the automatic cadence would have saved.
    const visitedAt = new Map<string, Date>();
    const visitsToRead = visitsThatCount(rows, now);
    if (visitsToRead.length > 0) {
      try {
        const { rows: visits } = await pool.query<{ mapping_id: string; visited_at: Date }>(VISITS_SQL, [
          visitsToRead.map((m) => m.tenant_id),
          visitsToRead.map((m) => m.id),
        ]);
        for (const v of visits) visitedAt.set(v.mapping_id, v.visited_at);
      } catch (err) {
        for (const m of visitsToRead) visitedAt.set(m.id, now);
        log.error(
          `[sync-tick] could not read when ${visitsToRead.length} migration(s) were last visited, ` +
            'so they look for changes every hour this tick:',
          err,
        );
      }
    }

    // WHOSE ORDER FOR OLD COPIES GOES ON (workplan 0058 T32): the next pass of
    // these follows at the floor, as one of a first copy does. A read that fails
    // leaves them to their schedule this tick, and the next one asks again.
    const ofOldCopies = new Map<string, string>();
    const free = rows.filter((m) => !m.running);
    if (free.length > 0) {
      try {
        const { rows: kept } = await pool.query<{ mapping_id: string; cursor_value: string }>(OLD_COPIES_THAT_GO_ON_SQL, [
          free.map((m) => m.tenant_id),
          free.map((m) => m.id),
        ]);
        for (const one of kept) ofOldCopies.set(one.mapping_id, one.cursor_value);
      } catch (err) {
        log.error('[sync-tick] could not read which orders for old copies go on, so those wait for their schedule this tick:', err);
      }
    }

    // Phase 1 — decide, in memory. No I/O in here, so the set of due mappings
    // is evaluated against ONE `now` rather than drifting as the loop runs.
    const due: TickRow[] = [];
    for (const m of rows) {
      if (m.running) {
        skippedRunning++;
        continue;
      }
      // Not skipped, and not silent either. A stale row means a pass died
      // without closing its books, and the mapping has been standing still
      // since — so say how long, once per tick, rather than quietly resuming
      // and leaving nobody any the wiser about the pass that vanished.
      if (m.stale_since) {
        staleRuns++;
        log.warn(
          `[sync-tick] mapping ${m.id}: a run has been 'running' since ` +
            `${m.stale_since.toISOString()}, longer than ${STALE_RUN_AFTER_MS}ms — treating it as ` +
            'dead and enqueueing this mapping again. A run row is closed by the pass that opened ' +
            'it, so one this old means the pass was killed rather than finished.',
        );
      }

      // An explicit schedule is the owner's decision and is used as written.
      // The absent one is the automatic cadence (0157 T7): every hour for 14
      // days from the first copy or the last visit, then every 6 hours, then
      // daily from 30 days, offset per migration so the ones that never chose
      // a cadence do not all fire in the same minute.
      const schedule =
        m.schedule ??
        automaticScheduleFor(
          m.id,
          automaticSince(m.first_copy_unfinished, m.first_copy_done_at, visitedAt.get(m.id) ?? null),
          now,
        );
      // Until its first copy is finished, at the floor whatever the schedule
      // (0156 T5): after the `running` skip above, so never beside a pass
      // that still runs, and before the back-off and the caps below, so both
      // still hold.
      // And never sooner than its tier's pace allows (0157 T2).
      const leastMinutes = paceByOrganisation.get(m.tenant_id) ?? 0;
      const sooner = { firstCopyUnfinished: m.first_copy_unfinished, oldCopiesGoOn: goesOnAtOnce(ofOldCopies.get(m.id), m.last_started) };
      const facts = { ...sooner, leastMinutesBetweenPasses: leastMinutes };
      let readable = schedule;
      let isDue: boolean;
      try {
        isDue = isSyncDue(schedule, m.last_started, now, facts);
      } catch (err) {
        // Loud, every tick, and the mapping keeps syncing on the default
        // cadence while somebody fixes the value.
        log.error(
          `[sync-tick] mapping ${m.id}: invalid schedule ${JSON.stringify(m.schedule)} — ` +
            `using the default (${DEFAULT_SYNC_SCHEDULE}) until it is fixed:`,
          err
        );
        readable = defaultScheduleFor(m.id);
        isDue = isSyncDue(readable, m.last_started, now, facts);
      }
      if (!isDue) {
        notDue++;
        // Waiting for its tier's pace alone, so due by every other rule:
        // counted, so the summary says why a Free migration did not run.
        if (
          leastMinutes > 0 &&
          isSyncDue(readable, m.last_started, now, sooner)
        ) {
          heldByPace++;
        }
        continue;
      }

      // Due by the schedule, and still not attempted: this mapping has been
      // failing for a cause that will not clear by itself, so it is asked less
      // often (`failing-backoff.ts`). Said out loud every time, because a
      // mapping that is quietly attempted less is exactly the kind of thing
      // nobody finds later.
      const failing = {
        consecutiveFailures: Number(m.consecutive_failures),
        anySelfHealing: m.any_self_healing,
        lastStartedAt: m.last_started,
      };
      if (heldBackByFailures(failing, now)) {
        heldBack++;
        log.info(
          `[sync-tick] mapping ${m.id}: due, but held back — ` +
            `${failing.consecutiveFailures} consecutive failed pass(es) with no self-healing ` +
            `cause, so attempts are spaced at least ${minGapMinutes(failing)} minutes apart. ` +
            'It stays active and resumes on its own as soon as a pass succeeds.',
        );
        continue;
      }

      due.push(m);
    }

    // Phase 2 — one query for every due mapping's scope, instead of one per
    // mapping inside the loop.
    const domainsByMapping = await enabledDomainsForMappings(
      pool,
      due.map((m) => ({ id: m.id, tenantId: m.tenant_id }))
    );

    const eligible: (TickRow & { readonly domains: DiscoveryDomain[] })[] = [];
    for (const m of due) {
      // Absent from the map means no included rows: no scope_selection row is
      // "not selected", never "default to everything".
      const domains = [...(domainsByMapping.get(m.id) ?? [])];
      if (domains.length === 0) {
        skippedNoDomains++;
        continue;
      }
      eligible.push({ ...m, domains });
    }

    // On Free, an organisation's files-only migrations take its later turns
    // (0157 T3). Only where more than one of its migrations is due, since the
    // order of one is no order; their tier is read now if phase 1 did not.
    const dueByOrganisation = new Map<string, number>();
    for (const m of eligible) dueByOrganisation.set(m.tenant_id, (dueByOrganisation.get(m.tenant_id) ?? 0) + 1);
    await readPace([...dueByOrganisation].filter(([, n]) => n > 1).map(([tenantId]) => tenantId));
    // With the runs for an order to start over, which name no data types: the
    // order says of which kinds it is.
    const toPlace: (Waiting & { readonly domains?: DiscoveryDomain[] })[] = [
      ...eligible.map((m) => ({
        ...m,
        last: (paceByOrganisation.get(m.tenant_id) ?? 0) > 0 && m.domains.every((d) => d === 'file'),
      })),
      ...startsOver,
    ];

    // Phase 3 — no more than the box was sized for (workplan 0143 T1 step 3):
    // count the copying passes in flight, and take the longest-waiting of the
    // eligible while the caps leave room. After phase 2, so a migration with
    // nothing selected never takes a slot.
    const { rows: counted } = await pool.query<{ tenant_id: string; running: number }>(
      PASSES_IN_FLIGHT_SQL,
      [STALE_RUN_AFTER_MS, [...BILLABLE_RUN_KINDS]],
    );
    const byOrganisation = new Map(counted.map((c) => [c.tenant_id, Number(c.running)] as const));
    const inFlight: PassesInFlight = {
      total: [...byOrganisation.values()].reduce((sum, n) => sum + n, 0),
      byOrganisation,
    };
    const capacity = withinCapacity(toPlace, inFlight, caps);
    const toEnqueue = capacity.chosen;
    if (capacity.heldForCapacity > 0) {
      // The count, never the migrations: which ones wait changes every
      // minute, and the order that decides it is the code above.
      log.info(
        `[sync-tick] ${capacity.heldForCapacity} due migration(s) wait for a free pass: ` +
          `${inFlight.total} of at most ${caps.inFlight} already run on this stack, ` +
          `at most ${caps.perOrganisation} per organisation ` +
          '(MAX_PASSES_IN_FLIGHT, MAX_PASSES_PER_ORGANISATION). ' +
          'The longest-waiting start first, on a later tick.',
      );
    }

    // Phase 4 — enqueue concurrently, bounded. A failure to enqueue ONE
    // mapping must not cost the others their turn: before this the loop threw
    // out of the whole tick, so a single bad mapping stopped every mapping
    // after it in the list, once a minute, invisibly.
    let triggered = 0;
    const failures: string[] = [];
    await mapWithConcurrency(toEnqueue, ENQUEUE_CONCURRENCY, async (m) => {
      try {
        // On the migration's own queue, one pass at a time per migration, by
        // the runner this tick runs on (run-context.ts).
        await context.runner.enqueue(
          'run-delta-sync',
          { tenantId: m.tenant_id, mappingId: m.id, ...(m.domains ? { domains: m.domains } : {}) },
          {
            serializeBy: m.id,
            tags: [`tenant:${m.tenant_id}`, `mapping:${m.id}`],
          }
        );
        triggered++;
      } catch (err) {
        failures.push(m.id);
        log.error(`[sync-tick] mapping ${m.id}: could not enqueue this pass:`, err);
      }
    });

    const summary = {
      active: active.length,
      // Of those, the ones an operator holds with their organisation (0143 T2d).
      onHold,
      // Of those, the ones whose first copy is unfinished, so on the floor
      // whatever their schedule (0156 T5): the number that says why a daily
      // migration ran a pass every hour today.
      firstCopies: rows.filter((m) => m.first_copy_unfinished).length,
      // Orders to start over that asked for a run now (0190), and the migrations
      // that wait until one of them has taken its copies out.
      startingOver: startsOver.length,
      waitForAnother: notOrdered.length - rows.length,
      triggered,
      notDue,
      // Of those, the ones due by every rule but their tier's pace (0157 T2).
      heldByPace,
      heldBack,
      heldForCapacity: capacity.heldForCapacity,
      inFlight: inFlight.total,
      skippedRunning,
      staleRuns,
      // Rows of passes that were killed, closed this tick (2026-12-23).
      closedCutOff,
      skippedNoDomains,
      failedToEnqueue: failures.length,
      ms: Date.now() - startedAt,
    };
    // Said loudly when the tick is approaching the interval it runs on. A tick
    // that takes longer than its own period does not fail — it overlaps, and
    // the fan-out gets least predictable exactly when there is most of it. By
    // the time that is visible in behaviour it is hard to attribute, so it is
    // announced while there is still headroom.
    if (summary.ms >= 30_000) {
      log.warn(
        `[sync-tick] took ${summary.ms}ms of its 60000ms period — at 60000ms ticks begin to ` +
          'overlap. Enumerated ' + `${summary.active} active mappings, enqueued ${summary.triggered}.`
      );
    }
    log.info('[sync-tick]', summary);
    // The beat, at the END of a run that completed (workplan 0142 T2): one
    // written first would say "ran" for a tick that then threw on its
    // enumeration. A mapping that failed to enqueue is counted above, and does
    // not stop it. And its runner's own (0167 T6), at the same time, so the
    // shared beat is never the newer of the two when this runner wrote both.
    const beatAt = new Date();
    await recordTickBeat(drizzle(pool), beatAt);
    await recordTickBeat(drizzle(pool), beatAt, ownBeat);
    // WHO WAITS THEIR TURN (2026-12-23), by id, beside the counts and never in
    // the log: the runner keeps what a run returns, and the API reads the
    // newest tick's to say so on each one's own pages (`apps/api/src/job-runner.ts`).
    // A person who had pressed Start saw a migration that did not move, and
    // only the line above said why. A tick that holds everything names none.
    return { ...summary, waiting: capacity.waiting };
  },
);
