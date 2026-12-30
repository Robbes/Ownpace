// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * KEEP IT, OR FINISH IT? (terms §8, *Two commitments*; ADR-0014, *What it will
 * not do*; workplan 0189 T21, finding F30.)
 *
 * Terms §8: *"We do not bill you for inattention. If a migration is running
 * with nothing to do, we ask you periodically whether you want to keep this
 * migration or finish it; you answer in one click."* Until 2026-12-30 nothing
 * asked. The owner that day: *"Ja, bouw de twee beloften uit paragraaf 8"*,
 * and four answers on how: the first time 30 days after everything is copied,
 * then every month until there is an answer, three months of quiet after
 * *Houden*, in the app and by a mail of its own, for everybody, on Free and
 * during the Alpha too.
 *
 * This is the rule and its two records. The mail and its month are the morning
 * job's (`managed-cadence-email.ts` in the worker), and the screens read the
 * question from what waits for somebody (`GET /api/attention`).
 *
 * ## Which migrations
 *
 * One that holds a place in the plan (`holdsASlot`), in which nothing is left to
 * do:
 *
 * - **everything it copies is copied**, and it goes on looking for what is new;
 *   the last 90 days, where it copies only those;
 * - **it is kept copying after the switch**, by its owner's own choice;
 * - **it is paused.** It copies nothing at all, and a pause does not lower a
 *   bill (ADR-0014), so this is where forgetting costs the most.
 *
 * Not one that is still being copied, a draft that never started, one that is
 * switching over, a finished one, or a test migration. Nor one that stopped
 * until its owner acts (`onlyAPersonEnds`) or whose permission was taken back:
 * there something IS left to do, and those have a mail, a chip and a line in
 * the summary of their own. A question that says *everything is copied* over a
 * sign-in that ended would be the wrong one.
 *
 * ## Since when
 *
 * 30 days after the later of two moments. One is when the first copy finished,
 * the newest first pass among its data types (`FIRST_COPY_FINISHED_AT`), and
 * never the last pass. The other is the last time anything about its life was
 * changed: started, paused, resumed, a data type added, stopped or kept. So a
 * migration somebody started again today is not asked about today.
 *
 * *Keep* gives three months, and so does *Keep copying* on the Finish page,
 * which is the same answer to the same question. Months on the calendar.
 *
 * ## With a day on it
 *
 * Terms §8 promise a second thing: no bill beyond twelve months without a
 * confirmation. That rule is `twelve-months.ts`'s, and what it says stands on
 * the same card: the question then carries the day the migration stops
 * (`stopsFrom`), and it stands also where something is left to do (`a_year`).
 * *Keep* is the answer to both. The month's mail leaves such a migration to the
 * mails of that day.
 *
 * NOT A VISIT. The automatic cadence takes a look at the migration's page for
 * somebody checking (`migration_visit`). Here a look is no answer: the page is
 * where the question stands, and opening it must not take it away.
 *
 * ## The answer, and the record of the mail
 *
 * Both are rows on the organisation's own audit log, which only grows (ledger
 * 0077), is kept as long as the organisation (`retention.ts`), is in its
 * export and goes with it at erasure. *Keep* is recorded under who pressed it.
 * *Finish* needs no record here: the Finish page's own steps are recorded, and
 * a finished migration is asked nothing.
 */

import { sql } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger/db';
import {
  AN_OPEN_ORGANISATION_WHERE,
  FIRST_COPY_FINISHED_AT,
  MAPPING_STATUS_ACTION,
  PATH_ADDED_ACTION,
  PATH_PHASE_ACTION,
  PATH_STATUS_ACTION,
  PgLedger,
  readFailingUntilSomebodyActs,
  SLOT_HOLDING_STATES,
  STATES_A_STOP_RELEASES,
} from '@openmig/ledger';
import { copiesOnlyRecent, PASS_RUNNING_STATES, type NothingLeft, type TenantId, type WhyAsked } from '@openmig/shared';
import { holdsAtCeiling } from './data-ceiling.ts';
import { readBilledNow } from './pace.ts';
import type { ManagedTier } from './tier-calculator.ts';
import { MIGRATION_KEPT, oneAnswerAtATime, readStops } from './twelve-months.ts';

export { MIGRATION_KEPT };

/** The first question comes this many days after nothing was left to do. */
export const ASKED_AFTER_DAYS = 30;

/** An answer *Keep* gives this many months of quiet. */
export const QUIET_MONTHS_AFTER_KEEP = 3;

/** The audit action each migration is recorded under once its question went out by mail. */
export const KEEP_OR_FINISH_ASKED = 'keep_or_finish_asked';
const ASKED_BY = 'system:keep-or-finish';

/** One migration the question stands on. */
export interface KeepOrFinish {
  readonly mappingId: string;
  readonly name: string | null;
  /** Whose migration it is, by the name the organisation gave them. */
  readonly person: string | undefined;
  readonly why: WhyAsked;
  readonly since: Date;
  /** The plan the month bills while this counts for it; null where the month costs nothing. */
  readonly plan: ManagedTier | null;
  /** The day it stops without an answer, once that was said (`twelve-months.ts`); absent where none was. */
  readonly stopsFrom?: Date;
}

const DAY_MS = 24 * 60 * 60_000;

/** The moment three months after an answer, on the calendar (UTC): 30 November gives 28 February. */
export function answerAgainFrom(answeredAt: Date): Date {
  const month = answeredAt.getUTCMonth() + QUIET_MONTHS_AFTER_KEEP;
  const lastDay = new Date(Date.UTC(answeredAt.getUTCFullYear(), month + 1, 0)).getUTCDate();
  const again = new Date(answeredAt);
  again.setUTCDate(1);
  again.setUTCMonth(month);
  again.setUTCDate(Math.min(answeredAt.getUTCDate(), lastDay));
  return again;
}

/** A migration that holds a place, with the moments the rule goes by. */
interface Row {
  readonly id: string;
  readonly name: string | null;
  readonly person: string | null;
  readonly status: string;
  readonly override: unknown;
  readonly in_step: boolean;
  readonly copied_at: Date | string | null;
  readonly moved_at: Date | string | null;
  readonly changed_at: Date | string | null;
  readonly paused_at: Date | string | null;
  readonly kept_copying_at: Date | string | null;
  readonly kept_at: Date | string | null;
}

/** A time as Postgres hands it to node-postgres or PGlite: a Date, or text. */
const asDate = (v: Date | string | null): Date | null => (v === null ? null : v instanceof Date ? v : new Date(v));

/** The rows a statement answers in a scope: node-postgres carries them under `rows`. */
const rowsOf = <R>(result: unknown): R[] => (result as { rows: R[] }).rows;

const texts = (values: readonly string[]) => sql`${sql.param([...values])}::text[]`;

/**
 * Every migration of this organisation that holds a place, started and not a
 * test, with its permission standing. In the order the mails list them: by
 * person, then by name.
 *
 * `in_step` is the slower cadence's own reading (`the-slower-cadence-email.ts`):
 * every data type that runs passes has finished its first copy. `moved_at` is
 * when a path row last moved, for a migration from before its changes were on
 * the audit log (0109 T1).
 */
const placesHeldSql = (tenantId: string) => sql`
  WITH life AS (
    SELECT detail ->> 'mappingId' AS mapping_id,
           max(at) FILTER (WHERE action <> ${MIGRATION_KEPT}) AS changed_at,
           max(at) FILTER (WHERE action = ${MAPPING_STATUS_ACTION} AND detail ->> 'to' = 'paused') AS paused_at,
           max(at) FILTER (WHERE action IN (${MAPPING_STATUS_ACTION}, ${PATH_PHASE_ACTION}) AND detail ->> 'to' = 'continuous')
             AS kept_copying_at,
           max(at) FILTER (WHERE action = ${MIGRATION_KEPT}) AS kept_at
      FROM audit_log
     WHERE tenant_id = ${tenantId}
       AND action = ANY(${texts([MAPPING_STATUS_ACTION, PATH_PHASE_ACTION, PATH_STATUS_ACTION, PATH_ADDED_ACTION, MIGRATION_KEPT])})
     GROUP BY 1)
  SELECT m.id, m.name, m.status, m.source_config_override AS override, p.display_name AS person,
         bool_and(ms.completed_at IS NOT NULL
                  OR pl.stopped_at IS NOT NULL
                  OR NOT (COALESCE(pl.state, m.status) = ANY(${texts(PASS_RUNNING_STATES)}))) AS in_step,
         max(${sql.raw(FIRST_COPY_FINISHED_AT)}) AS copied_at,
         max(pl.updated_at) AS moved_at,
         life.changed_at, life.paused_at, life.kept_copying_at, life.kept_at
    FROM mailbox_mapping m
    JOIN scope_selection s ON s.tenant_id = m.tenant_id AND s.mapping_id = m.id AND s.included
    LEFT JOIN path_lifecycle pl
      ON pl.tenant_id = s.tenant_id AND pl.mapping_id = s.mapping_id AND pl.domain = s.domain
    LEFT JOIN migration_status ms
      ON ms.tenant_id = s.tenant_id AND ms.mapping_id = s.mapping_id AND ms.domain = s.domain
    LEFT JOIN person_migration pm ON pm.tenant_id = m.tenant_id AND pm.mapping_id = m.id
    LEFT JOIN person p ON p.tenant_id = pm.tenant_id AND p.id = pm.person_id
    LEFT JOIN life ON life.mapping_id = m.id::text
   WHERE m.tenant_id = ${tenantId}
     AND m.status IN ('active', 'paused', 'continuous')
     AND m.test_marker IS NULL
     AND m.grant_withdrawn_at IS NULL
     AND ${sql.raw(AN_OPEN_ORGANISATION_WHERE)}
   GROUP BY m.id, m.name, m.status, m.source_config_override, p.display_name,
            life.changed_at, life.paused_at, life.kept_copying_at, life.kept_at
  -- It holds a place: holdsASlot, as slotsHeld counts it.
  HAVING bool_or(pl.state = ANY(${texts(SLOT_HOLDING_STATES)})
                 AND (pl.stopped_at IS NULL OR NOT (pl.state = ANY(${texts(STATES_A_STOP_RELEASES)}))))
   ORDER BY p.display_name NULLS LAST, m.name, m.id`;

/** Why nothing is left to do in it, and since when; null while something is. */
function nothingLeft(row: Row): { readonly why: NothingLeft; readonly since: Date } | null {
  if (row.status === 'paused') {
    const since = asDate(row.paused_at) ?? asDate(row.moved_at);
    return since === null ? null : { why: 'paused', since };
  }
  const copied = asDate(row.copied_at);
  if (!row.in_step || copied === null) return null;
  if (row.status === 'continuous') {
    return { why: 'kept_copying', since: asDate(row.kept_copying_at) ?? asDate(row.moved_at) ?? copied };
  }
  return { why: copiesOnlyRecent(row.override) ? 'recent_copied' : 'copied', since: copied };
}

/**
 * When the question stands from: the later of 30 days after nothing was left
 * to do or was last changed, and three months after an answer. Null while
 * something is left to do.
 */
function asksFrom(row: Row): Date | null {
  const nothing = nothingLeft(row);
  if (nothing === null) return null;
  const changed = asDate(row.changed_at) ?? asDate(row.moved_at);
  const answers = [asDate(row.kept_at), asDate(row.kept_copying_at)].filter((d): d is Date => d !== null);
  return new Date(
    Math.max(
      nothing.since.getTime() + ASKED_AFTER_DAYS * DAY_MS,
      ...(changed === null ? [] : [changed.getTime() + ASKED_AFTER_DAYS * DAY_MS]),
      ...answers.map((at) => answerAgainFrom(at).getTime()),
    ),
  );
}

/** The plan this month bills, where it bills one: never on Free, nor during the Alpha. */
async function planThatCounts(
  db: PgDatabase,
  tenantId: string,
  now: Date,
  stage: string | undefined,
): Promise<ManagedTier | null> {
  if (!holdsAtCeiling(stage)) return null;
  const { tier } = (await readBilledNow(db, tenantId as TenantId, now)).billed;
  return tier.id === 'free' ? null : tier;
}

/**
 * The questions that stand on this organisation's migrations now. In its own
 * scope (`withTenant`). It writes nothing, and it prices nothing where there is
 * nothing to ask.
 */
export async function readKeepOrFinish(
  db: PgDatabase,
  tenantId: string,
  now: Date,
  stage: string | undefined = process.env.OWNPACE_STAGE,
): Promise<readonly KeepOrFinish[]> {
  const standing: Array<Omit<KeepOrFinish, 'plan'>> = [];
  for (const row of rowsOf<Row>(await db.execute(placesHeldSql(tenantId)))) {
    const from = asksFrom(row);
    if (from === null || from.getTime() > now.getTime()) continue;
    // It stopped until its owner acts: something is left to do, and it is said.
    if ((await readFailingUntilSomebodyActs(db, tenantId, row.id)).length > 0) continue;
    const { why, since } = nothingLeft(row)!;
    standing.push({ mappingId: row.id, name: row.name, person: row.person ?? undefined, why, since });
  }
  // The ones that stop on a day that was said: the same card, with that day on it.
  const stops = await readStops(db, tenantId, now);
  if (standing.length === 0 && stops.length === 0) return [];
  const plan = standing.length === 0 ? null : await planThatCounts(db, tenantId, now, stage);
  const byId = new Map(stops.map((stop) => [stop.mappingId, stop]));
  const alsoStanding = new Set(standing.map((one) => one.mappingId));
  return [
    ...standing.map((one) => {
      const stop = byId.get(one.mappingId);
      return stop === undefined ? { ...one, plan } : { ...one, plan: stop.plan, stopsFrom: stop.stopsFrom };
    }),
    ...stops
      .filter((stop) => !alsoStanding.has(stop.mappingId))
      .map(({ mappingId, name, person, lastChosen, plan: counts, stopsFrom }) => ({
        mappingId,
        name,
        person,
        why: 'a_year' as const,
        since: lastChosen,
        plan: counts,
        stopsFrom,
      })),
  ];
}

/** What a press on *Keep* came to. */
export type KeptOutcome =
  | { readonly kind: 'not_found' }
  /** No question stands on it: answered already, or something is left to do. Nothing was written. */
  | { readonly kind: 'nothing_asked'; readonly askedAgainFrom: Date | null }
  /** From when it is asked again; null where something is left to do, and only a year without a choice asks. */
  | { readonly kind: 'kept'; readonly askedAgainFrom: Date | null };

/**
 * *Keep*: the answer, on the organisation's own audit log under who gave it, and
 * the day it is asked again. In the organisation's own transaction.
 */
export async function keepMigration(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  actor: string,
  now: Date,
): Promise<KeptOutcome> {
  // The stop waits for an answer that is on its way, and an answer for the stop.
  await db.execute(oneAnswerAtATime(tenantId));
  const [row] = rowsOf<Row>(await db.execute(placesHeldSql(tenantId))).filter((r) => r.id === mappingId);
  const stops = (await readStops(db, tenantId, now)).some((stop) => stop.mappingId === mappingId);
  if (row === undefined && !stops) {
    const [there] = rowsOf<{ id: string }>(
      await db.execute(sql`SELECT id FROM mailbox_mapping WHERE tenant_id = ${tenantId} AND id = ${mappingId}`),
    );
    return there === undefined ? { kind: 'not_found' } : { kind: 'nothing_asked', askedAgainFrom: null };
  }
  const from = row === undefined ? null : asksFrom(row);
  if (!stops && (from === null || from.getTime() > now.getTime())) return { kind: 'nothing_asked', askedAgainFrom: from };
  await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
    actor,
    action: MIGRATION_KEPT,
    entity: 'mapping',
    detail: { mappingId },
  });
  return { kind: 'kept', askedAgainFrom: from === null ? null : answerAgainFrom(now) };
}

/** When the question last went out by mail to this organisation, for any of its migrations. */
export async function lastAskedByMail(db: PgDatabase, tenantId: string): Promise<Date | null> {
  const at = await new PgLedger(db).latestAuditEventAt(tenantId as TenantId, { action: KEEP_OR_FINISH_ASKED });
  return at === undefined ? null : new Date(at);
}

/** That the question went out by mail, for each migration in it. */
export async function recordAsked(db: PgDatabase, tenantId: string, mappingIds: readonly string[]): Promise<void> {
  const ledger = new PgLedger(db);
  for (const mappingId of mappingIds) {
    await ledger.recordAuditEvent(tenantId as TenantId, {
      actor: ASKED_BY,
      action: KEEP_OR_FINISH_ASKED,
      entity: 'mapping',
      detail: { mappingId },
    });
  }
}
