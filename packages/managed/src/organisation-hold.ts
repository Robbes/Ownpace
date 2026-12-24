// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A HOLD ON ONE ORGANISATION (workplan 0143 T2d; managed migration 0075).
 *
 * The platform's hold (`platform-pause.ts`) stops everybody. This one stops
 * one organisation's migrations, because of a report or a mistake of ours that
 * touches their data alone, while everybody else goes on. It is begun and
 * ended by an appointed operator, on the support page
 * (`POST` and `DELETE /api/support/tenants/{tenantId}/hold`).
 *
 * ## What it stops
 *
 * - The sync tick starts no pass of theirs, and the two nightly jobs that read
 *   each organisation's accounts pass them by (`heldOrganisations`,
 *   `readOrganisationHold`).
 * - A pass that is copying stops at its next look, within seconds
 *   (`stopping-a-pass.ts` in the worker). The platform's hold lets a pass
 *   finish, because an update can wait for it; this one is for when copying
 *   on is what must not happen. Everything copied stays, and the next pass
 *   after the lift goes on from there.
 * - Every door that would start work refuses with 409 `organisation_held` and
 *   the operator's sentence (`enqueue-unless-held.ts` in the API).
 *
 * A check, a count or a removal that was asked for before it is still done, also
 * when it waits for its turn: those jobs do not ask for a hold, as they do not
 * for the platform's. The part of a read-back that is running ends by itself,
 * and the next one waits (`run-confirmation.ts` in the worker).
 *
 * ## What it changes
 *
 * Nothing but its own row. The organisation stays `active` and each migration
 * keeps its own status, so a lift has nothing to put back.
 *
 * ## Who may do what
 *
 * The database decides: 0075's policies let the organisation read its own open
 * hold, an operator every row, and only an appointed operator begin or end
 * one, in their own name. The functions that write run in the organisation's
 * own context (`withTenant`) with `app.current_user` naming that operator.
 *
 * Nothing here reads a malformed answer as an empty one (hard rule 9): a
 * result without rows throws, because "not held" is an answer that starts
 * work.
 */

import { sql } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger/db';
import { holdMessage, isoTime } from './hold-row.ts';

/** The audit action a hold on an organisation is recorded under (0143 T2d). */
export const ORGANISATION_HELD_ACTION = 'tenant.held';

/** The audit action a hold's lift is recorded under (0143 T2d). */
export const ORGANISATION_HOLD_LIFTED_ACTION = 'tenant.hold_lifted';

/** The open hold on an organisation, as anything reading it needs it. */
export interface OrganisationHold {
  /** ISO. */
  readonly startedAt: string;
  /**
   * The operator's own words, or undefined when they typed none. Shown to the
   * organisation's members as it was typed; the reader supplies a sentence of
   * its own when it is absent.
   */
  readonly message?: string;
}

type Row = Record<string, unknown>;

/** The rows a statement answered, or a throw: never an empty list in place of an answer that has none. */
function rowsOf(result: unknown, what: string): Row[] {
  const rows = (result as { rows?: unknown } | null)?.rows;
  if (!Array.isArray(rows)) throw new Error(`${what}: the database answered no rows`);
  return rows as Row[];
}

const asHold = (row: Row): OrganisationHold => ({
  startedAt: isoTime(row.started_at),
  ...(typeof row.message === 'string' && row.message !== '' ? { message: row.message } : {}),
});

/**
 * The hold that is on for this organisation, or null. In the organisation's
 * own context: anybody of the organisation, a pass and an operator alike read
 * its open hold, and nobody reads another's.
 */
export async function readOrganisationHold(db: PgDatabase, tenantId: string): Promise<OrganisationHold | null> {
  const [row] = rowsOf(
    await db.execute(
      sql`SELECT started_at, message
            FROM organisation_hold
           WHERE tenant_id = ${tenantId}::uuid AND ended_at IS NULL`,
    ),
    `reading the hold on organisation ${tenantId}`,
  );
  return row === undefined ? null : asHold(row);
}

/**
 * Every organisation with a hold open, by id: for the sync tick, which reads
 * the whole platform as the system role (`ownpace_system`, past row security).
 * As `app_user`, outside an organisation, it answers none, so it is never asked
 * there.
 */
export async function heldOrganisations(db: PgDatabase): Promise<ReadonlySet<string>> {
  const what = 'reading which organisations are held';
  const rows = rowsOf(await db.execute(sql`SELECT tenant_id FROM organisation_hold WHERE ended_at IS NULL`), what);
  return new Set(
    rows.map((row) => {
      if (typeof row.tenant_id !== 'string') throw new Error(`${what}: an organisation without an id`);
      return row.tenant_id;
    }),
  );
}

/**
 * Hold this organisation, as the operator `app.current_user` names. Answers
 * the hold it began, or null where one is open already: the index allows one,
 * and the operator's new sentence was then not kept, which the caller says.
 */
export async function holdOrganisation(
  db: PgDatabase,
  tenantId: string,
  input: { readonly by: string; readonly message?: string },
): Promise<OrganisationHold | null> {
  const [row] = rowsOf(
    await db.execute(
      sql`INSERT INTO organisation_hold (tenant_id, message, started_by)
          VALUES (${tenantId}::uuid, ${holdMessage(input.message)}, ${input.by})
          ON CONFLICT (tenant_id) WHERE ended_at IS NULL DO NOTHING
          RETURNING started_at, message`,
    ),
    `holding organisation ${tenantId}`,
  );
  return row === undefined ? null : asHold(row);
}

/**
 * Lift the organisation's hold, as the operator `app.current_user` names.
 * Answers the hold it ended, or null where none was open.
 *
 * It never ends before it began, which the table refuses: a clock that was put
 * back in between, or a hold begun while this transaction was already open,
 * then ends in the moment it began, rather than not at all.
 */
export async function liftOrganisationHold(
  db: PgDatabase,
  tenantId: string,
  by: string,
): Promise<OrganisationHold | null> {
  const [row] = rowsOf(
    await db.execute(
      sql`UPDATE organisation_hold
             SET ended_at = greatest(now(), started_at), ended_by = ${by}
           WHERE tenant_id = ${tenantId}::uuid AND ended_at IS NULL
       RETURNING started_at, message`,
    ),
    `lifting the hold on organisation ${tenantId}`,
  );
  return row === undefined ? null : asHold(row);
}
