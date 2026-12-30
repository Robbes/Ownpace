// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * NO LONGER THAN TWELVE MONTHS WITHOUT A YES (terms §8, *Two commitments*;
 * ADR-0014, *Amendment 2026-12-30*; workplan 0189 T21, finding F30).
 *
 * Terms §8: *"We do not bill beyond twelve months without your explicit
 * confirmation. When a migration has been running a year, we ask you to confirm
 * it again. A year paid ahead counts as that confirmation for its own twelve
 * months, not for the credit left after them."* Until 2026-12-30 nothing asked,
 * and nothing stopped. The owner that day: *"Ja, bouw de twee beloften uit
 * paragraaf 8"*, and on what happens without an answer: the copying stops, the
 * migration counts no more for the plan, what was copied stays, and nothing
 * stops on Free, where there is no bill.
 *
 * This is the rule, its records and the stop. The morning job says it
 * (`managed-cadence-email.ts` in the worker), the month task stops
 * (`managed-month-invoices.ts`), and both ask this only while invoices are made
 * (`whyNobodyIsInvoiced`). The screens read what was said (`readStops`), beside
 * the question *keep it, or finish it?* (`keep-or-finish.ts`), whose *Keep* is
 * the answer to this one too.
 *
 * ## What is a confirmation
 *
 * Every deliberate choice, the owner's words. About the migration: starting it,
 * also after a pause, *Keep*, and *Keep copying* after the switch. About all of
 * an organisation's migrations: ordering a plan, and a year paid ahead. Letting
 * a plan go is none. Nor is anything that happened by itself: a migration that
 * started because its person's grant landed counts from its first start, as
 * every one does, and a later start of that kind is nobody's choice.
 *
 * ## Months, as the bill is
 *
 * A month is billed on its first day, for the whole of it. So a choice stands
 * for the month it was made in and the eleven after it, which is twelve bills
 * at most. A year paid ahead stands for its own twelve (`halfFrom` to
 * `halfTo`), wherever they fall, and the credit left after them for none. All in
 * UTC, as the bill's months are.
 *
 * ## The day, said once and then fixed
 *
 * In the last month a migration is confirmed for, the morning job records the
 * day it stops: the first of the next month (`CONFIRMATION_DUE`). From then on
 * the question stands with that day on it, in the app and in three mails: that
 * morning, a week before, and once it stopped. The record is what the screens,
 * the mails and the stop all read, so they cannot name different days. Found
 * with less than seven days to go (a deployment that was down, a year that was
 * voided), it is the month after: nobody is stopped with a day's notice.
 *
 * A choice made since takes the day away, by the rule itself: the month it
 * names is then confirmed. A day whose month went by without a stop, because
 * that month cost nothing or nobody was there to run it, has lapsed, and it is
 * said again before it is done.
 *
 * ## The stop
 *
 * In the last hour of the month, or the first of the next, before that month's
 * highest count is taken and invoiced. Every place the migration holds is given
 * back. What had not been switched over is as it was before its first start
 * (`ready`), beside everything it copied, so *Review and start* goes on where it
 * was. What was kept copying after its switch has ended (`done`), and the
 * Finish page can keep it copying again. The migration's own status is what its
 * paths add up to.
 *
 * It is not what a person's *Pause* does: a pause keeps its place, and its
 * place is what is billed.
 */

import { sql } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger/db';
import {
  MAPPING_STATUS_ACTION,
  PATH_PHASE_ACTION,
  PgLedger,
  PgPathLifecycleStore,
  recordMappingStatusChange,
  SLOT_HOLDING_STATES,
  STATES_A_STOP_RELEASES,
  type MappingStatus,
} from '@openmig/ledger';
import { rollUpPhases, type DiscoveryDomain, type MappingId, type TenantId } from '@openmig/shared';
import { monthOf } from './billing-from.ts';
import { readBilledNow } from './pace.ts';
import type { ManagedTier } from './tier-calculator.ts';
import { monthStartOf, nextMonthStartOf } from './tier-pick.ts';
import { monthNumber, readYears, type YearBought } from './year-credit.ts';

/** How many months a choice stands for: the one it was made in, and the eleven after it. */
export const MONTHS_A_CHOICE_STANDS = 12;

/** The least days between the day it is first said and the day it stops. */
export const LEAST_DAYS_OF_NOTICE = 7;

/** The last mail goes this many days before the stop, or fewer. */
export const LAST_MAIL_DAYS_BEFORE = 7;

/** The audit action *Keep* is recorded under (`keep-or-finish.ts`, which imports this file's reader). */
export const MIGRATION_KEPT = 'migration_kept';

/** The audit action the day it stops is recorded under, once, when it is first said. */
export const CONFIRMATION_DUE = 'confirmation_due';

/** The audit action each mail about it is recorded under, once it went. */
export const CONFIRMATION_MAILED = 'confirmation_mailed';

/** The audit action the stop is recorded under. */
export const MIGRATION_UNCONFIRMED = 'migration_unconfirmed';

/** Who is written down for what this rule does: nobody pressed anything. */
const BY = 'system:twelve-months';

/** The three mails: when it is first said, a week before, and once it stopped. */
export type StopMail = 'first' | 'last' | 'stopped';

const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;

/** What stands behind a migration's months. */
export interface ChoicesMade {
  /** The latest deliberate choice, about the migration or the organisation's plan. */
  readonly latest: Date | null;
  readonly years: readonly YearBought[];
}

/** Whether a month (`YYYY-MM`) has a deliberate choice of the last twelve months behind it, or is one of a year's own. */
export function isConfirmed(month: string, made: ChoicesMade): boolean {
  const at = monthNumber(month);
  if (made.latest !== null && at - monthNumber(monthOf(made.latest)) < MONTHS_A_CHOICE_STANDS) return true;
  return made.years.some((y) => monthNumber(y.halfFrom) <= at && at <= monthNumber(y.halfTo));
}

/** A migration that stops, unless somebody chooses. */
export interface Stop {
  readonly mappingId: string;
  readonly name: string | null;
  /** Whose migration it is, by the name the organisation gave them. */
  readonly person: string | undefined;
  readonly status: string;
  /** The latest deliberate choice behind it. */
  readonly lastChosen: Date;
  /** The first day of the first month it does not run in. */
  readonly stopsFrom: Date;
  /** The plan it counts for until then. */
  readonly plan: ManagedTier;
  /** The mails that went about this day. */
  readonly mailed: ReadonlySet<StopMail>;
}

/** A migration that holds a place, with what its audit log says of its choices and of this rule. */
interface Row {
  readonly id: string;
  readonly name: string | null;
  readonly person: string | null;
  readonly status: string;
  readonly started_at: Date | string;
  readonly chosen_at: Date | string | null;
  readonly due: readonly (string | null)[] | null;
  readonly mailed: readonly (string | null)[] | null;
}

const asDate = (v: Date | string): Date => (v instanceof Date ? v : new Date(v));
const rowsOf = <R>(result: unknown): R[] => (result as { rows: R[] }).rows;
const texts = (values: readonly string[]) => sql`${sql.param([...values])}::text[]`;

/** A day as the records keep it, `YYYY-MM-DD`, in UTC. */
const dayOf = (at: Date): string => at.toISOString().slice(0, 10);

/** A choice about the migration itself: a start somebody pressed, *Keep copying*, or *Keep*. */
const A_CHOICE = sql`(
     (action = ${MAPPING_STATUS_ACTION} AND detail ->> 'to' IN ('active', 'continuous') AND detail ->> 'via' IN ('start', 'update'))
  OR (action = ${PATH_PHASE_ACTION} AND detail ->> 'to' = 'continuous')
  OR action = ${MIGRATION_KEPT})`;

/** A path that holds one of the plan's places: `holdsASlot`, as `slotsHeld` counts it. */
const HOLDS_A_PLACE = sql`(pl.state = ANY(${texts(SLOT_HOLDING_STATES)})
  AND (pl.stopped_at IS NULL OR NOT (pl.state = ANY(${texts(STATES_A_STOP_RELEASES)}))))`;

/**
 * Every migration of this organisation that holds a place, whatever else is
 * true of it: what is billed is the place. In the order the mails list them.
 */
const placesHeldSql = (tenantId: string) => sql`
  WITH life AS (
    SELECT detail ->> 'mappingId' AS mapping_id,
           max(at) FILTER (WHERE ${A_CHOICE}) AS chosen_at,
           array_agg(detail ->> 'until') FILTER (WHERE action = ${CONFIRMATION_DUE}) AS due,
           array_agg((detail ->> 'until') || ' ' || (detail ->> 'kind')) FILTER (WHERE action = ${CONFIRMATION_MAILED}) AS mailed
      FROM audit_log
     WHERE tenant_id = ${tenantId}
       AND action = ANY(${texts([MAPPING_STATUS_ACTION, PATH_PHASE_ACTION, MIGRATION_KEPT, CONFIRMATION_DUE, CONFIRMATION_MAILED])})
     GROUP BY 1)
  SELECT m.id, m.name, m.status, p.display_name AS person,
         COALESCE(min(pl.first_activated_at), m.created_at) AS started_at,
         life.chosen_at, life.due, life.mailed
    FROM mailbox_mapping m
    JOIN scope_selection s ON s.tenant_id = m.tenant_id AND s.mapping_id = m.id AND s.included
    JOIN path_lifecycle pl ON pl.tenant_id = s.tenant_id AND pl.mapping_id = s.mapping_id AND pl.domain = s.domain
    LEFT JOIN person_migration pm ON pm.tenant_id = m.tenant_id AND pm.mapping_id = m.id
    LEFT JOIN person p ON p.tenant_id = pm.tenant_id AND p.id = pm.person_id
    LEFT JOIN life ON life.mapping_id = m.id::text
   WHERE m.tenant_id = ${tenantId}
   GROUP BY m.id, m.name, m.status, m.created_at, p.display_name, life.chosen_at, life.due, life.mailed
  HAVING bool_or${HOLDS_A_PLACE}
   ORDER BY p.display_name NULLS LAST, m.name, m.id`;

/**
 * The latest plan ordered: a yes to one, or a pick of one that is paid for.
 * An order before a withdrawal needs no leaving out. The organisation was back
 * on Free from then on, so a month that bills a plan has a later one.
 */
async function latestOrder(db: PgDatabase, tenantId: string): Promise<Date | null> {
  const [row] = rowsOf<{ at: Date | string | null }>(
    await db.execute(sql`
      SELECT GREATEST((SELECT max(consented_at) FROM data_allowance WHERE tenant_id = ${tenantId}),
                      (SELECT max(picked_at) FROM tier_pick WHERE tenant_id = ${tenantId} AND tier_id <> 'free')) AS at`),
  );
  return row?.at == null ? null : asDate(row.at);
}

/** Each migration that holds a place, beside every choice behind it. */
async function placesHeld(db: PgDatabase, tenantId: string): Promise<ReadonlyArray<{ readonly row: Row; readonly made: ChoicesMade & { readonly latest: Date } }>> {
  const rows = rowsOf<Row>(await db.execute(placesHeldSql(tenantId)));
  if (rows.length === 0) return [];
  const years = await readYears(db, tenantId as TenantId);
  const order = await latestOrder(db, tenantId);
  return rows.map((row) => {
    const at = [asDate(row.started_at), ...(row.chosen_at === null ? [] : [asDate(row.chosen_at)]), ...(order === null ? [] : [order])];
    return { row, made: { latest: new Date(Math.max(...at.map((d) => d.getTime()))), years } };
  });
}

/** The plan the month that begins on `day` bills with what runs now, or null where it bills nothing. */
async function planOfTheMonth(db: PgDatabase, tenantId: string, day: Date): Promise<ManagedTier | null> {
  const { tier } = (await readBilledNow(db, tenantId as TenantId, day)).billed;
  return tier.id === 'free' ? null : tier;
}

const stopOf = (row: Row, made: ChoicesMade & { readonly latest: Date }, stopsFrom: Date, plan: ManagedTier): Stop => ({
  mappingId: row.id,
  name: row.name,
  person: row.person ?? undefined,
  status: row.status,
  lastChosen: made.latest,
  stopsFrom,
  plan,
  mailed: new Set(
    (row.mailed ?? []).flatMap((m) => (m?.startsWith(`${dayOf(stopsFrom)} `) ? [m.slice(11) as StopMail] : [])),
  ),
});

/**
 * The day that was said and still stands: this month or later, and its month
 * not confirmed since. Undefined where none does.
 */
function dayThatStands(row: Row, made: ChoicesMade, now: Date): Date | undefined {
  const from = monthStartOf(now).getTime();
  return (row.due ?? [])
    .flatMap((day) => (day === null ? [] : [new Date(`${day}T00:00:00Z`)]))
    .filter((day) => day.getTime() >= from && !isConfirmed(monthOf(day), made))
    .sort((a, b) => a.getTime() - b.getTime())[0];
}

/**
 * The migrations of this organisation that stop on a day that was said, unless
 * somebody chooses. In its own scope (`withTenant`). It writes nothing.
 */
export async function readStops(db: PgDatabase, tenantId: string, now: Date): Promise<readonly Stop[]> {
  const stops: Stop[] = [];
  const plans = new Map<number, ManagedTier | null>();
  for (const { row, made } of await placesHeld(db, tenantId)) {
    const day = dayThatStands(row, made, now);
    if (day === undefined) continue;
    if (!plans.has(day.getTime())) plans.set(day.getTime(), await planOfTheMonth(db, tenantId, day));
    // Nothing stops in a month that costs nothing.
    const plan = plans.get(day.getTime()) ?? null;
    if (plan !== null) stops.push(stopOf(row, made, day, plan));
  }
  return stops;
}

/**
 * What is said for the first time now, recorded with the day it stops: every
 * migration whose next month nobody confirmed, while that month bills a plan.
 * In the organisation's own transaction.
 */
export async function announceStops(db: PgDatabase, tenantId: string, now: Date): Promise<readonly Stop[]> {
  const next = nextMonthStartOf(now);
  const day = next.getTime() - now.getTime() >= LEAST_DAYS_OF_NOTICE * DAY_MS ? next : nextMonthStartOf(next);
  const unconfirmed = (await placesHeld(db, tenantId)).filter(
    ({ row, made }) => !isConfirmed(monthOf(next), made) && !isConfirmed(monthOf(day), made) && dayThatStands(row, made, now) === undefined,
  );
  if (unconfirmed.length === 0) return [];
  const plan = await planOfTheMonth(db, tenantId, day);
  if (plan === null) return [];
  const ledger = new PgLedger(db);
  for (const { row } of unconfirmed) {
    await ledger.recordAuditEvent(tenantId as TenantId, {
      actor: BY,
      action: CONFIRMATION_DUE,
      entity: 'mapping',
      detail: { mappingId: row.id, until: dayOf(day) },
    });
  }
  return unconfirmed.map(({ row, made }) => stopOf(row, made, day, plan));
}

/** That a mail about their stop went, for each migration in it. */
export async function recordStopsMailed(
  db: PgDatabase,
  tenantId: string,
  stops: ReadonlyArray<Pick<Stop, 'mappingId' | 'stopsFrom'>>,
  mail: StopMail,
): Promise<void> {
  const ledger = new PgLedger(db);
  for (const { mappingId, stopsFrom } of stops) {
    await ledger.recordAuditEvent(tenantId as TenantId, {
      actor: BY,
      action: CONFIRMATION_MAILED,
      entity: 'mapping',
      detail: { mappingId, until: dayOf(stopsFrom), kind: mail },
    });
  }
}

/** One answer or one stop at a time, to the end of its transaction, so neither misses the other. */
export const oneAnswerAtATime = (tenantId: string) =>
  sql`SELECT pg_advisory_xact_lock(hashtextextended(${`confirmation:${tenantId}`}, 0))`;

/**
 * The stop, for each migration whose day has come: asked an hour ahead, so the
 * last run of a month does it before the next month is counted. In the
 * organisation's own transaction. What it returns is as it was before the stop.
 */
export async function stopWhatNobodyConfirmed(db: PgDatabase, tenantId: string, now: Date): Promise<readonly Stop[]> {
  await db.execute(oneAnswerAtATime(tenantId));
  const at = new Date(now.getTime() + HOUR_MS);
  const whoseDayHasCome = async () =>
    (await readStops(db, tenantId, at)).filter((stop) => stop.stopsFrom.getTime() <= at.getTime());
  const come = await whoseDayHasCome();
  if (come.length === 0) return [];
  // A press on Start or Pause holds the migration's row until it is recorded.
  // So wait for one that is on its way, then ask again: it may be a choice.
  await db.execute(sql`
    SELECT id FROM mailbox_mapping
     WHERE tenant_id = ${tenantId} AND id::text = ANY(${texts(come.map((stop) => stop.mappingId))})
     ORDER BY id FOR NO KEY UPDATE`);
  const still = await whoseDayHasCome();
  for (const stop of still) await giveBackItsPlaces(db, tenantId, stop);
  return still;
}

/** With its row held, so `stop.status` is what it still is. */
async function giveBackItsPlaces(db: PgDatabase, tenantId: string, stop: Stop): Promise<void> {
  const paths = rowsOf<{ domain: string; state: string; holds: boolean }>(
    await db.execute(sql`
      SELECT pl.domain, pl.state, ${HOLDS_A_PLACE} AS holds
        FROM path_lifecycle pl
        JOIN scope_selection s ON s.tenant_id = pl.tenant_id AND s.mapping_id = pl.mapping_id AND s.domain = pl.domain AND s.included
       WHERE pl.tenant_id = ${tenantId} AND pl.mapping_id = ${stop.mappingId}`),
  );
  const store = new PgPathLifecycleStore(db);
  const after: string[] = [];
  for (const path of paths) {
    const to = path.state === 'continuous' ? 'done' : 'ready';
    if (path.holds) await store.moveTo(tenantId as TenantId, stop.mappingId as MappingId, path.domain as DiscoveryDomain, to);
    after.push(path.holds ? to : path.state);
  }
  const status = (rollUpPhases(after) ?? 'paused') as MappingStatus;
  if (status !== stop.status) {
    await db.execute(
      sql`UPDATE mailbox_mapping SET status = ${status}, updated_at = now() WHERE tenant_id = ${tenantId} AND id = ${stop.mappingId}`,
    );
    await recordMappingStatusChange(db, tenantId, {
      mappingId: stop.mappingId,
      from: stop.status,
      to: status,
      actor: BY,
      via: 'unconfirmed',
    });
  }
  await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
    actor: BY,
    action: MIGRATION_UNCONFIRMED,
    entity: 'mapping',
    detail: { mappingId: stop.mappingId, until: dayOf(stop.stopsFrom) },
  });
}

/** A migration that stopped because nobody confirmed it, and that nobody took up again. */
export interface Stopped {
  readonly mappingId: string;
  readonly name: string | null;
  readonly person: string | undefined;
  /** `paused`, or `done` where it had been kept copying after its switch. */
  readonly status: string;
  /** The day it stopped, as it was said. */
  readonly stopsFrom: Date;
  /** Whether its mail went. */
  readonly told: boolean;
}

/**
 * The migrations of this organisation that stopped because nobody confirmed
 * them, until somebody starts one again, keeps it copying or changes anything
 * about its life. In its own scope.
 */
export async function readStopped(db: PgDatabase, tenantId: string): Promise<readonly Stopped[]> {
  const rows = rowsOf<{ id: string; name: string | null; person: string | null; status: string; until: string; told: boolean }>(
    await db.execute(sql`
      WITH ended AS (
        SELECT DISTINCT ON (detail ->> 'mappingId') detail ->> 'mappingId' AS mapping_id, detail ->> 'until' AS until, at
          FROM audit_log
         WHERE tenant_id = ${tenantId} AND action = ${MIGRATION_UNCONFIRMED}
         ORDER BY detail ->> 'mappingId', at DESC)
      SELECT m.id, m.name, m.status, p.display_name AS person, ended.until,
             EXISTS (SELECT 1 FROM audit_log a
                      WHERE a.tenant_id = ${tenantId} AND a.action = ${CONFIRMATION_MAILED} AND a.detail ->> 'mappingId' = ended.mapping_id
                        AND a.detail ->> 'until' = ended.until AND a.detail ->> 'kind' = 'stopped') AS told
        FROM ended
        JOIN mailbox_mapping m ON m.tenant_id = ${tenantId} AND m.id::text = ended.mapping_id
        LEFT JOIN person_migration pm ON pm.tenant_id = m.tenant_id AND pm.mapping_id = m.id
        LEFT JOIN person p ON p.tenant_id = pm.tenant_id AND p.id = pm.person_id
       WHERE NOT EXISTS (
               SELECT 1 FROM audit_log a
                WHERE a.tenant_id = ${tenantId} AND a.action = ANY(${texts([MAPPING_STATUS_ACTION, PATH_PHASE_ACTION])})
                  AND a.detail ->> 'mappingId' = ended.mapping_id
                  AND a.detail ->> 'via' IS DISTINCT FROM 'unconfirmed' AND a.at > ended.at)
       ORDER BY p.display_name NULLS LAST, m.name, m.id`),
  );
  return rows.map((r) => ({
    mappingId: r.id,
    name: r.name,
    person: r.person ?? undefined,
    status: r.status,
    stopsFrom: new Date(`${r.until}T00:00:00Z`),
    told: r.told,
  }));
}
