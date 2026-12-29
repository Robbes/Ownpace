// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ROOM PAST LARGE, GIVEN BY THE OPERATOR FOR ONE ORGANISATION (workplan
 * 0180 T4; ADR-0014, *Amendment 2026-11-30*).
 *
 * The owner decided on 2026-11-24 that there are four plans, Free, Small,
 * Medium and Large, and that past Large the answer is *contact us*: the owner
 * quotes it. What the owner agrees is given here, for one organisation, as an
 * override of its two ceilings: how many migrations may run at the same time,
 * and how much data may be moved. It stands until a day, or until it is
 * cleared, as the operator's number of live grant links does
 * (`grant-link-allowance.ts`, managed 0028): an override past its day is no
 * override, and the plan's ceilings stand again without anybody having to
 * remember to take it back.
 *
 * ## Room past the plan, never less than it
 *
 * While it stands, each ceiling is the higher of the plan's and the
 * override's: the room never lowers what the organisation agreed to or paid
 * for. Bands bought (a top-up) sit on top of the higher data ceiling, as they
 * sit on top of the plan's (`allowanceOf`). Four readers take it:
 *
 *  - the path ceiling (`path-ceiling.ts`): a start that takes slots is
 *    refused only past the room;
 *  - the data ceiling (`data-ceiling.ts`): new first copies wait only past it;
 *  - the grant-link limit (`grant-link-allowance.ts`): an organisation may hold
 *    as many live grant links as it may run migrations at the same time;
 *  - the cap on unfinished migrations (`capOfOrganisation` in the API's
 *    `migration-cap.ts`, 2026-12-25): an organisation may have as many as the
 *    room's migrations at the same time, where that is more than the
 *    deployment's number. The room alone, never the plan (the owner, *"A"*).
 *
 * During the Alpha the path and data ceilings hold nothing (`holdsAtCeiling`),
 * so there the room shows on the Billing page, in the grant-link limit and in
 * how many migrations the organisation may make.
 *
 * ## Who writes it
 *
 * The operator, over the owner connection (`operator.sh ceilings`), inside the
 * organisation's own transaction, with an audit row in the same transaction;
 * and managed 0069 once, for an organisation that picked Extra large during
 * the Alpha: Large, with room for 50 at the same time and 15 TB until the end
 * of the Alpha, so nobody loses room they picked. The request path reads it
 * and never writes it: `app_user` is granted SELECT and nothing else.
 *
 * Read inside the organisation's own transaction (`withTenant`), under its
 * policy. The system role may read the organisation's id alone, for the purge,
 * so the tick reads no room: the month bills the agreed plan.
 */

import { sql } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger/db';

/** The fewest and the most migrations at the same time an override may set (the table's CHECK says the same). */
export const OVERRIDE_PATHS_MIN = 1;
export const OVERRIDE_PATHS_MAX = 1000;

/** The least and the most data an override may set, in GB: 1 GB to a million GB (the CHECK says the same numbers). */
export const OVERRIDE_DATA_GB_MIN = 1;
export const OVERRIDE_DATA_GB_MAX = 1_000_000;

/** The operator's override for one organisation, as the table holds it. */
export interface CeilingOverride {
  /** Migrations at the same time. */
  readonly paths: number;
  /** The data ceiling, in GB of 1,024 MB (the table's unit, `gb.ts`). */
  readonly dataGb: number;
  /** When it stops applying by itself; null keeps it until it is cleared. */
  readonly until: Date | null;
  readonly setBy: string;
  readonly setAt: Date;
  readonly note: string | null;
}

/** The room an override gives while it stands: what the ceilings read. */
export interface Room {
  readonly paths: number;
  readonly dataGb: number;
  readonly until: Date | null;
}

/** The room an override gives at `now`, or null: none set, or past its day. */
export function standingRoom(
  override: Pick<CeilingOverride, 'paths' | 'dataGb' | 'until'> | undefined,
  now: Date = new Date(),
): Room | null {
  if (!override) return null;
  if (override.until !== null && override.until.getTime() <= now.getTime()) return null;
  return { paths: override.paths, dataGb: override.dataGb, until: override.until };
}

type Row = Record<string, unknown>;

/** The organisation's override, whether or not it still stands. */
export async function readCeilingOverride(db: PgDatabase, tenantId: string): Promise<CeilingOverride | undefined> {
  const found = (await db.execute(sql`
    SELECT paths, data_gb, until, set_by, set_at, note
      FROM public.ceiling_override
     WHERE tenant_id = ${tenantId}::uuid
  `)) as unknown as { rows: Row[] };
  const row = found.rows[0];
  if (!row) return undefined;
  return {
    paths: Number(row.paths),
    dataGb: Number(row.data_gb),
    until: row.until === null || row.until === undefined ? null : new Date(String(row.until)),
    setBy: String(row.set_by),
    setAt: new Date(String(row.set_at)),
    note: row.note === null || row.note === undefined ? null : String(row.note),
  };
}

/** The room the organisation has now: its override while it stands, else null. */
export async function readStandingRoom(db: PgDatabase, tenantId: string, now: Date = new Date()): Promise<Room | null> {
  return standingRoom(await readCeilingOverride(db, tenantId), now);
}
