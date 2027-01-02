// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH MIGRATIONS HAVE AN ORDER TO START OVER, as the sync tick asks it every minute (workplan 0190 T5).
 *
 * The tick has passes run for running migrations alone, and an order pauses its migration. So it asks for the orders apart. Each one says what
 * it asks of a run, in the words of `startOverAsksOfAPass` (shared), which the run itself asks, and a test holds the two together. That
 * function reads one migration, and this is one statement for all of them, as everything the tick asks is.
 *
 * WHAT IT COSTS. One probe of the cursors' unique key (organisation, migration, key) for each migration, and two more at most for one that
 * has an order. No cursor of a folder is read: with three thousand migrations of a hundred folders each that is some fifteen milliseconds. Of an order that waits, its count is parsed each minute, which lists the copies that stay.
 *
 * IT READS A VIEW, and not the cursors (managed 0085): the role of the tick reads past row security, and this has the three entries of an order and no others.
 * In those nothing is called by its name.
 *
 * WHAT CANNOT BE READ IS NO ORDER (`pg_input_is_valid`, asked before each cast): a value that some other build wrote is passed by, as the
 * function passes it by, and never an error that stops every organisation's passes.
 *
 * WHO WAITS FOR WHOM (2027-01-02). While copies go from a new account no other migration copies into it, and none goes while another's pass still runs
 * there (`nothing-runs-while-it-starts-over.ts`, ledger). Each run sees to that itself. The tick asks the same questions beforehand
 * (`besideTheOrders`), so that it does not start each minute what would leave at once. Of two orders that both remove in one account it starts one: the one
 * whose newest run is longest ago. So they take turns, and one whose runs fail, or whose accounts do not answer, lets the other go first.
 *
 * In a module of its own, without the tick's pool, so that a test can ask it of a database.
 */

import { START_OVER_COUNTED_KEY, START_OVER_ORDERED_KEY, START_OVER_REMOVED_KEY, type StartOverStep } from '@openmig/shared';
import { AN_OPEN_ORGANISATION_WHERE, STARTING_OVER_STAT, anotherWritesThere, migrationsBesideIt, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { heldBackByFailures, FAILURE_WINDOW_MINUTES } from '@openmig/orchestration/failing-backoff';
import { AFTER_NO_ANSWER_MS } from '@openmig/orchestration/starting-over';
import { BILLABLE_RUN_KINDS } from '@openmig/managed';

/** A migration with an order, as the tick weighs it. Its run's place among the others is by `last_started`, as a pass's is. */
export interface OrderRow {
  readonly id: string;
  readonly tenant_id: string;
  /**
   * What it asks of a run. `waits`: of none, for it waits for its owner. `over`: it waits, and a data type has switched over since, so a run
   * has to end it.
   */
  readonly step: StartOverStep | 'waits' | 'over';
  readonly running: boolean;
  /** When the newest run for an order of this migration started. */
  readonly last_started: Date | null;
  /** Whether that one got no answer from one of the two accounts. */
  readonly no_answer: boolean;
  /** Runs for an order that failed since the last one that did not. */
  readonly consecutive_failures: string | number;
}

const asJson = (value: string): string => `CASE WHEN pg_input_is_valid(${value}, 'jsonb') THEN ${value}::jsonb END`;
/** An entry that a pass keeps of a step, and that is of this one. */
const ofTheStep = (entry: string, at: string): string => `(jsonb_typeof(${entry} -> 'of') = 'string' AND jsonb_typeof(${entry} -> 'kinds') IN ('object', 'array') AND ${entry} ->> 'of' = ${at})`;

/**
 * `$1`, `$2` and `$3` are the three keys, `$4` the staleness threshold of a run's row, `$5` the kinds of a pass and `$6` the window that
 * failures are counted in: each from where it is defined, as `ACTIVE_MAPPINGS_SQL` takes its own.
 */
export const ORDERS_TO_START_OVER_SQL = `WITH ordered AS (
         SELECT m.id, m.tenant_id, m.status, o.said
           FROM mailbox_mapping m
           -- OFFSET 0 keeps each of these a probe for one migration. Without it the planner turns the two around once there are many
           -- cursors, and reads every one of them for the few that have this key.
           CROSS JOIN LATERAL (SELECT ${asJson('e.cursor_value')} AS said FROM order_to_start_over e
                                WHERE e.tenant_id = m.tenant_id AND e.mapping_id = m.id AND e.folder_path = $1 OFFSET 0) o
          WHERE ${AN_OPEN_ORGANISATION_WHERE}
       ), told AS (
         SELECT o.id, o.tenant_id, o.status, o.said,
                CASE WHEN ${ofTheStep('c.said', "o.said ->> 'at'")} THEN c.said END AS counted,
                CASE WHEN ${ofTheStep('r.said', "o.said -> 'confirmed' ->> 'at'")} THEN r.said END AS removed
           FROM ordered o
           LEFT JOIN LATERAL (SELECT ${asJson('e.cursor_value')} AS said FROM order_to_start_over e
                               WHERE e.tenant_id = o.tenant_id AND e.mapping_id = o.id AND e.folder_path = $2
                                 AND NOT o.said ? 'confirmed' AND NOT o.said ? 'stoppedAt' OFFSET 0) c ON true
           LEFT JOIN LATERAL (SELECT ${asJson('e.cursor_value')} AS said FROM order_to_start_over e
                               WHERE e.tenant_id = o.tenant_id AND e.mapping_id = o.id AND e.folder_path = $3
                                 AND o.said ? 'confirmed' OFFSET 0) r ON true
          WHERE jsonb_typeof(o.said -> 'at') = 'string' AND jsonb_typeof(o.said -> 'kinds') = 'array'
       ), asks AS (
         SELECT t.id, t.tenant_id, t.status,
                -- The places that somebody ticked at its end, until a run wrote that it went through them (startOverPlacesToRemove).
                CASE WHEN COALESCE(t.removed ? 'endedAt', false)
                          AND COALESCE(jsonb_typeof(t.said #> '{places,which}') = 'array' AND t.said #> '{places,which}' <> '[]'::jsonb, false)
                          AND t.removed #>> '{places,answeredAt}' IS DISTINCT FROM t.said #>> '{places,at}'
                          AND NOT COALESCE((t.said ->> 'stoppedAt') COLLATE "C" >= (t.said #>> '{places,at}') COLLATE "C", false) THEN 'places'
                     WHEN t.said ? 'stoppedAt' OR COALESCE(t.removed ? 'endedAt', false) OR COALESCE(t.counted ?& ARRAY['endedAt', 'because'], false) THEN NULL
                     WHEN t.said ? 'confirmed' THEN 'removal'
                     WHEN COALESCE(t.counted ? 'endedAt', false) THEN 'waits'
                     ELSE 'count' END AS step
           FROM told t
       )
       SELECT a.id, a.tenant_id,
              CASE WHEN a.step = 'waits'
                        AND (a.status IN ('cutover', 'continuous', 'done')
                             OR EXISTS (SELECT 1 FROM path_lifecycle p
                                         WHERE p.tenant_id = a.tenant_id AND p.mapping_id = a.id AND p.state IN ('cutover', 'continuous', 'done')))
                   THEN 'over' ELSE a.step END AS step,
              EXISTS (SELECT 1 FROM run r
                WHERE r.tenant_id = a.tenant_id AND r.mapping_id = a.id AND r.kind = ANY($5::text[]) AND r.status = 'running'
                  AND r.started_at > now() - ($4::int * interval '1 millisecond')) AS running,
              (SELECT max(r.started_at) FROM run r
                WHERE r.tenant_id = a.tenant_id AND r.mapping_id = a.id AND r.stats ? '${STARTING_OVER_STAT}') AS last_started,
              COALESCE((SELECT r.stats ? 'noAnswer' FROM run r
                WHERE r.tenant_id = a.tenant_id AND r.mapping_id = a.id AND r.stats ? '${STARTING_OVER_STAT}'
                ORDER BY r.started_at DESC NULLS LAST LIMIT 1), false) AS no_answer,
              (SELECT count(*) FROM run r
                WHERE r.tenant_id = a.tenant_id AND r.mapping_id = a.id AND r.stats ? '${STARTING_OVER_STAT}' AND r.status = 'failed'
                  AND r.started_at > now() - ($6::int * interval '1 minute')
                  AND r.started_at > COALESCE((SELECT max(ok.started_at) FROM run ok
                        WHERE ok.tenant_id = a.tenant_id AND ok.mapping_id = a.id AND ok.stats ? '${STARTING_OVER_STAT}' AND ok.status = 'succeeded'
                          AND ok.started_at > now() - ($6::int * interval '1 minute')), '-infinity'::timestamptz)) AS consecutive_failures
         FROM asks a
        WHERE a.step IS NOT NULL`;

/** Every order there is now, of every open organisation. */
export async function ordersToStartOver(db: Pick<Awaited<ReturnType<LedgerDriver['acquire']>>, 'query'>, staleAfterMs: number): Promise<readonly OrderRow[]> {
  const { rows } = await db.query<OrderRow>(ORDERS_TO_START_OVER_SQL, [
    START_OVER_ORDERED_KEY,
    START_OVER_COUNTED_KEY,
    START_OVER_REMOVED_KEY,
    staleAfterMs,
    [...BILLABLE_RUN_KINDS],
    FAILURE_WINDOW_MINUTES,
  ]);
  return rows;
}

/**
 * A run ends an order that waits after a switch, and goes by the same rows as this (`isBeforeEverySwitch`, ledger). Should one not end it, then
 * one run an hour, and not one a minute.
 */
const ENDED_ONCE_AN_HOUR_MS = 60 * 60_000;

/**
 * Whether the tick starts a run for it now: one that asks something of a run, and has none going. After one in which an account gave no
 * answer, a while later (`AFTER_NO_ANSWER_MS`). One whose runs keep failing is asked less
 * and less often, as a migration is whose passes do: by the same ladder, and never because a cause might clear by itself, for no data
 * type's status says why a run for an order failed.
 */
export const startsARun = (order: OrderRow, now: Date): boolean =>
  order.step !== 'waits' &&
  !order.running &&
  !(order.no_answer && order.last_started !== null && now.getTime() - order.last_started.getTime() < AFTER_NO_ANSWER_MS) &&
  !(order.step === 'over' && order.last_started !== null && now.getTime() - order.last_started.getTime() < ENDED_ONCE_AN_HOUR_MS) &&
  !heldBackByFailures({ consecutiveFailures: Number(order.consecutive_failures), anySelfHealing: false, lastStartedAt: order.last_started }, now);

/** What else goes into the new accounts that copies go from. */
export interface BesideTheOrders {
  /** The migrations that copy nothing until such an order is over. */
  readonly wait: ReadonlySet<string>;
  /** Of these orders, in the order that they are given: those that can start now. Of one account at most one that takes copies out. */
  readonly canStart: <T extends Pick<OrderRow, 'id' | 'step'>>(orders: readonly T[]) => T[];
}

const takesOut = ({ step }: Pick<OrderRow, 'step'>): boolean => step === 'removal' || step === 'places';

/** Asked once for each order that takes copies out, of every organisation. There are few: one is over in hours. */
export async function besideTheOrders(db: PgDatabase, orders: readonly OrderRow[]): Promise<BesideTheOrders> {
  const beside = new Map<string, readonly string[]>();
  const held = new Set<string>();
  for (const { id, tenant_id } of orders.filter(takesOut)) {
    beside.set(id, await migrationsBesideIt(db, tenant_id, id));
    if (await anotherWritesThere(db, tenant_id, id)) held.add(id);
  }
  return {
    wait: new Set([...beside.values()].flat()),
    canStart: (asked) => {
      const starts = new Set<string>();
      return asked.filter((order) => {
        if (!takesOut(order)) return true;
        if (held.has(order.id) || beside.get(order.id)?.some((other) => starts.has(other))) return false;
        starts.add(order.id);
        return true;
      });
    },
  };
}
