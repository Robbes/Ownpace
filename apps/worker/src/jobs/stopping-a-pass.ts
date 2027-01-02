// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE TWO RULES ABOUT STOPPING A PASS (live findings 2026-09-11).
 *
 * Both were learnt the same afternoon, on one migration: a pass that would not
 * stop when it should, and a pass that stopped and would not stay stopped.
 * The second rule is `planeErrorFor`'s now (`what-a-run-leaves.ts`), because
 * every task's error goes through it on its way out (workplan 0134, open
 * question 3 (a)). The first is here.
 *
 * They live HERE, and not in `run-delta-sync.ts` where they are used, for a
 * reason the guard `an-integration-test-is-handed-its-database.unit.test.ts`
 * makes concrete: that module opens its pools at import (`openTaskPools`,
 * from `APP_DATABASE_URL` and, for the audit key, `DATABASE_URL`) and throws
 * without them. A test that has been handed a database — which is the only
 * kind this repository allows — then cannot import it without setting both
 * itself, and "the fix is always to pass the handle, never to set
 * `DATABASE_URL` from a test". So the rules sit in a module with
 * no import side effects at all: `mappingStillRuns` takes the pool it should
 * use, and the tests hand it one.
 */

import type { Pool } from 'pg';
import { haltFrom, stepFrom, stopReasonOf } from '@openmig/shared';
import type { TenantId, MappingId, PassHalt, PassStep, PassStopReason } from '@openmig/shared';
import { organisationIsOpen, readPassPhases, readPathPhases, withTenant } from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger';
import { readOpenPause, readOrganisationHold } from '@openmig/managed';

/**
 * The decision itself lives in `@openmig/shared` (`path-phase.ts`) since
 * 2026-09-29, beside `pathRunsNow`, because the appliance asks it too now and
 * cannot import this worker; a second copy written out for it is the second
 * reading of the lifecycle this file's comments refuse. Re-exported so every
 * caller here (`final-sync.ts`, `run-delta-sync.ts`, the tests) reads it
 * where it always did.
 */
export { haltFrom, stepFrom, type PassHalt, type PassSkip, type PassStep } from '@openmig/shared';

/**
 * Is this mapping still one a pass may run for?
 *
 * Read BETWEEN DOMAINS, because the tick's answer is only current at the
 * moment it enqueued: a run already in the queue — or already copying — knows
 * nothing of the PATCH that paused it. And, since 2026-09-29, from INSIDE one
 * too, through `whyThisDataTypeStops` below: between domains alone let a
 * Pause pressed during a file pass wait for that pass's own deadline.
 *
 * The predicate is the reader's `anyRuns` (0128 T5, slice 2b): `runsPassesNow`,
 * the same function the lifecycle module defines for every other caller, asked
 * with the cutover's windows (0128 T2), any of which will do (one per data
 * type since slice 4), or of a path kept in the lane when its rows add up to
 * the migration's status. So the pass stops exactly when the tick would not
 * have started it: a cutover's pass runs until its last grace period ends,
 * and not after, unless a data type of it is kept.
 * `PASS_RUNNING_STATES` is the same two states as
 * a VALUE, and that form exists for `managed-sync-tick`'s SQL, "the query
 * that cannot call a function" — this is TypeScript and can, so it does.
 * Reaching for the array here would make a second reading of the lifecycle
 * that nothing keeps in step with the first.
 *
 * A mapping that is GONE answers false: no row is not a running row.
 *
 * Exported because it is the whole condition on which a pass abandons work it
 * was asked to do, and `a-pause-nobody-could-press.integration.test.ts` runs
 * it against real rows.
 */
export async function mappingStillRuns(
  db: Pool,
  tenantId: TenantId,
  mappingId: MappingId,
): Promise<boolean> {
  return (await whyThePassStops(db, tenantId, mappingId)) === null;
}

/**
 * WHAT STOPS EVERY MIGRATION OF THE ORGANISATION, whatever their own state:
 * its close (0085 T2), or an operator's hold on it alone (workplan 0143 T2d,
 * managed migration 0075). Asked before the migration's own phases, inside the
 * organisation's own transaction.
 *
 * The close first, because it outlasts a hold: lifting the hold of a closed
 * organisation starts nothing. And neither is one of the migration's facts, so
 * a lift and a reopen both give back what ran before.
 *
 * The hold stops a pass that is copying, within `PASS_REREAD_EVERY_MS`, and
 * the platform's hold does not. That one is a drain before an update, which
 * can wait for a pass to finish. This one is for when copying on is what must
 * not happen to one person's data. What was copied stays, and the next pass
 * after the lift goes on from there.
 *
 * A hold that cannot be read is not "no hold" (hard rule 9): it throws, and
 * the pass fails and is tried again, as it does when its phases cannot be read.
 */
async function whatStopsTheOrganisation(tx: PgDatabase, tenantId: TenantId): Promise<'organisation_closed' | 'organisation_held' | null> {
  if (!(await organisationIsOpen(tx, tenantId))) return 'organisation_closed';
  return (await readOrganisationHold(tx, tenantId)) ? 'organisation_held' : null;
}

/**
 * `mappingStillRuns`, saying which of the four it is, because the run log and
 * the cutover's refusal owe the owner different sentences: *paused* is
 * something they did, *withdrawn* is something somebody else did, and it needs
 * a new grant rather than a press of Resume, *closed* is undone only by a
 * reopen, and *held* is ours, and only we lift it.
 *
 * The close is asked FIRST, in the same transaction as the migration's phases:
 * it is the organisation's, it stops every one of its migrations whatever
 * their own state, and a Resume would not lift it. A pass the tick enqueued in
 * the minute before the close has no run row for the close to cancel, and a
 * retry has none either; this is where both stop, before anything is built.
 * A withdrawal is checked AFTER the lifecycle: a paused migration whose grant
 * was also withdrawn is stopped either way, and the pause is the older fact.
 * An order to start over (workplan 0190) is asked with the phases, and before
 * them (`haltFrom`): it is what paused the migration, and it holds a pass also
 * where the status says something else by now.
 */
export async function whyThePassStops(
  db: Pool,
  tenantId: TenantId,
  mappingId: MappingId,
): Promise<PassHalt | null> {
  return withTenant(
    db,
    tenantId,
    async (tx) =>
      (await whatStopsTheOrganisation(tx, tenantId)) ?? haltFrom(await readPassPhases(tx, tenantId, mappingId)),
  );
}

/**
 * What stops a run that carries out an order to start over (workplan 0190), or null while it goes on: what stops a pass of any migration of
 * the organisation, the migration itself gone, or the grant taken back, which ends the order. Never that the migration is paused, for the
 * order is what paused it. And a hold stops it too, for what it removes is somebody's data as much as what a pass writes.
 *
 * THE HOLD ON EVERYBODY AS WELL, for which a pass does not stop (`whatStopsTheOrganisation`). It comes before an update, and with it the copy of the database
 * that an update can be rolled back to. A removal that went on while that copy is made would leave books that still have what it took out, and
 * after a rollback no pass puts that back. Nothing is lost by waiting: the run after the lift goes on where this one was.
 */
export async function whyAnOrderStops(
  db: Pool,
  tenantId: TenantId,
  mappingId: MappingId,
): Promise<'organisation_closed' | 'organisation_held' | 'platform_held' | 'no_longer_there' | 'grant_withdrawn' | null> {
  return withTenant(db, tenantId, async (tx) => {
    const halt = await whatStopsTheOrganisation(tx, tenantId);
    if (halt) return halt;
    if ((await readOpenPause(tx)) !== null) return 'platform_held';
    const phases = await readPathPhases(tx, tenantId, mappingId);
    if (phases === null) return 'no_longer_there';
    return phases.grantWithdrawnAt === null ? null : 'grant_withdrawn';
  });
}

/**
 * What a pass does before one data type (workplan 0128 T5): `stepFrom`, from
 * the organisation's status and the migration's phases read in one
 * transaction. See `PassStep` (shared) for the three answers.
 */
export async function passStepBefore(
  db: Pool,
  tenantId: TenantId,
  mappingId: MappingId,
  domain: string,
): Promise<PassStep> {
  return withTenant(db, tenantId, async (tx) => {
    // The organisation first, as `whyThePassStops` asks it (0085 T2, 0143 T2d).
    const halt = await whatStopsTheOrganisation(tx, tenantId);
    return halt ? { halt } : stepFrom(await readPassPhases(tx, tenantId, mappingId), domain);
  });
}

/**
 * THE QUESTION A DATA TYPE'S PASS ASKS FROM INSIDE (2026-09-29): has it been
 * told to stop, and why? `passStepBefore`'s answer, said as the one reason the
 * loop needs, or null to go on.
 *
 * The owner pressed Pause while a file pass was writing into a Nextcloud
 * target, and the writes went on for most of an hour: this file's re-read ran
 * between data types only, and inside one the pass stopped for nothing short
 * of its own deadline. `run-delta-sync` now hands each data type's pass this
 * question beside its deadline (`PassClock.whyItStops`), and the loop asks it
 * at most once every `PASS_REREAD_EVERY_MS`. So all seven doors that stop a
 * pass between data types — a Pause, an order to start over, another
 * migration's that takes copies out of the same new account, a grant taken
 * back, a closed organisation, an operator's hold on it, a data type its owner
 * stopped — stop
 * it inside one too, the way its deadline does.
 *
 * The same read as `passStepBefore`, deliberately, rather than a narrower one:
 * one reading of the lifecycle, asked from two places, cannot disagree with
 * itself. Handed its pool like everything here, so
 * `a-pause-nobody-could-press.integration.test.ts` runs it against real rows.
 */
export async function whyThisDataTypeStops(
  db: Pool,
  tenantId: TenantId,
  mappingId: MappingId,
  domain: string,
): Promise<PassStopReason | null> {
  return stopReasonOf(await passStepBefore(db, tenantId, mappingId, domain));
}

/**
 * A MIGRATION DELETED WHILE ITS PASS WAITED IN THE QUEUE (the owner's choice
 * of 2026-12-06, for alpha.30).
 *
 * The sync tick queues a pass for a migration as soon as one is due, and a
 * pass that is queued has no run row yet. When the migration's owner deleted
 * it before the pass started, the pass opened its run row for a migration that
 * no longer existed: the insert failed at the row's reference to it
 * (`run_mapping_id_fkey`), so did each of the job's retries, and the plane was
 * left with a failed job for a migration nobody has any more. The managed
 * smoke met it first, as a race of its own (E2E (managed) #659 and #661; its
 * take-back now waits for the pass, #2332). The product had the same race, and
 * such a pass now ends without an error: nothing is left for it to copy, and
 * nothing failed.
 *
 * Asked once, before the run row is opened, of the reader every other gate
 * asks: no row is a migration that is gone, as `haltFrom` reads it. Deleted
 * after this read and before the insert, the insert's own refusal says the
 * same (`aRunRowForAMigrationGone`), and the pass ends the same way.
 */
export async function migrationIsGone(
  db: Pool,
  tenantId: TenantId,
  mappingId: MappingId,
): Promise<boolean> {
  return withTenant(db, tenantId, async (tx) => (await readPathPhases(tx, tenantId, mappingId)) === null);
}

/**
 * Was the run row refused because its migration is gone? The foreign key from
 * `run` to `mailbox_mapping` (23503, `run_mapping_id_fkey`), and nothing else:
 * any other refusal still fails the pass. Read through the causes, because
 * drizzle wraps the driver's error and keeps it as `cause`
 * (`access-requests.ts` learnt the same), and no deeper than a few of them.
 */
export function aRunRowForAMigrationGone(error: unknown): boolean {
  let e: unknown = error;
  for (let depth = 0; depth < 5 && typeof e === 'object' && e !== null; depth += 1) {
    const { code, constraint } = e as { code?: unknown; constraint?: unknown };
    if (code === '23503' && constraint === 'run_mapping_id_fkey') return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}
