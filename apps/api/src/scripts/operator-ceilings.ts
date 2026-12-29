// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * `operator.sh ceilings`: the room past the plan, given by the operator for
 * one organisation (workplan 0180 T4; ADR-0014, *Amendment 2026-11-30*).
 *
 *   ./deploy/compose/operator.sh ceilings <tenant-id>
 *   ./deploy/compose/operator.sh ceilings <tenant-id> <migrations> <data> [--until YYYY-MM-DD] [note]
 *   ./deploy/compose/operator.sh ceilings <tenant-id> --tier
 *
 * The owner decided on 2026-11-24 that there are four plans and that past
 * Large the answer is *contact us*: the owner quotes it. What the owner agrees
 * is set here. The first form says where the organisation stands: its agreed
 * plan, the room set past it, and the ceilings that apply. The second sets the
 * room, how many migrations may run at the same time and how much data may be
 * moved (`15TB`, `800GB`; a TB is 1,024 GB, `gb.ts`), through the day `--until`
 * names or until it is cleared. The third clears it, and the plan's ceilings
 * stand again. The room never lowers a ceiling: each one is the higher of the
 * plan's and the room's (`ceiling-override.ts`). While it stands, the room's
 * migrations are also how many the organisation may have that are not
 * finished, where that is more than the deployment's number
 * (`MAX_MIGRATIONS_PER_ORGANISATION`, `migration-cap.ts`): it is how one
 * organisation is given more during the Alpha, and the command says so.
 *
 * A script and not a route, for the reason `operator.ts` gives and
 * `operator-links.ts` follows: the request path may read `ceiling_override`
 * and never write it (managed migration 0069). It runs over the owner
 * connection, inside the organisation's own transaction, so FORCE row security
 * holds even this connection to the organisation it names. Each change writes
 * an audit row in the same transaction: room given to one customer is a
 * decision, and a decision nobody can find afterwards is one nobody made.
 */

import type { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import { withTenant } from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger';
import {
  GB_PER_TB,
  OVERRIDE_DATA_GB_MAX,
  OVERRIDE_DATA_GB_MIN,
  OVERRIDE_PATHS_MAX,
  OVERRIDE_PATHS_MIN,
  lastDayOf,
  readAllowance,
  readCeilingOverride,
  standingRoom,
  type Allowance,
  type CeilingOverride,
} from '@openmig/managed';
import type { TenantId } from '@openmig/shared';
import { changedBy } from './operator-links.ts';

/** The audit actions a change writes: names from code, as the log page reads them. */
export const OVERRIDE_SET_ACTION = 'ceilings.override_set';
export const OVERRIDE_CLEARED_ACTION = 'ceilings.override_cleared';

export const CEILINGS_USAGE = `Usage:
  operator:ceilings <tenant-id>                                                 where it stands
  operator:ceilings <tenant-id> <migrations> <data> [--until YYYY-MM-DD] [note]  set the room past its plan
  operator:ceilings <tenant-id> --tier                                          the plan's ceilings again

  <migrations> is how many may run at the same time (${OVERRIDE_PATHS_MIN}-${OVERRIDE_PATHS_MAX});
  <data> is a size with its unit: 15TB, 800GB (${OVERRIDE_DATA_GB_MIN} GB to ${OVERRIDE_DATA_GB_MAX} GB). A TB is ${GB_PER_TB} GB.`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DATA = /^(\d+(?:\.\d+)?)(TB|GB)$/i;

export type CeilingsCommand =
  | { readonly kind: 'show'; readonly tenantId: string }
  | {
      readonly kind: 'set';
      readonly tenantId: string;
      readonly paths: number;
      /** Whole GB, of 1,024 MB each. */
      readonly dataGb: number;
      /** The end of the named day, UTC; null keeps it until it is cleared. */
      readonly until: Date | null;
      readonly note: string | null;
    }
  | { readonly kind: 'clear'; readonly tenantId: string };

/**
 * `15TB` or `800GB` as whole GB, a TB being 1,024 of them, or undefined for
 * anything else. A part of a TB is the nearest whole GB (`1.1TB` is 1126):
 * by 1,024 few tenths of a TB are whole, and the command says back what it
 * set. A GB is typed whole.
 */
export function dataGbOf(text: string): number | undefined {
  const found = DATA.exec(text);
  if (!found) return undefined;
  const typed = Number(found[1]);
  if (found[2]!.toUpperCase() === 'TB') return Math.round(typed * GB_PER_TB);
  return Number.isInteger(typed) ? typed : undefined;
}

/**
 * Read the command's arguments, or say what is wrong with them. Nothing is
 * read from the database until they are right.
 */
export function parseCeilingsCommand(args: readonly string[], now: Date = new Date()): CeilingsCommand | { error: string } {
  const [tenantId, what, data, ...rest] = args;
  if (!tenantId || !UUID.test(tenantId)) {
    return { error: `ceilings needs an organisation's id, a uuid.\n\n${CEILINGS_USAGE}` };
  }
  const id = tenantId.toLowerCase();
  if (what === undefined) return { kind: 'show', tenantId: id };
  if (what === '--tier') {
    if (data !== undefined) return { error: `--tier takes nothing after it.\n\n${CEILINGS_USAGE}` };
    return { kind: 'clear', tenantId: id };
  }
  const paths = /^\d+$/.test(what) ? Number(what) : NaN;
  if (!Number.isInteger(paths) || paths < OVERRIDE_PATHS_MIN || paths > OVERRIDE_PATHS_MAX) {
    return {
      error: `The migrations at the same time are a whole number from ${OVERRIDE_PATHS_MIN} to ${OVERRIDE_PATHS_MAX}, not "${what}".\n\n${CEILINGS_USAGE}`,
    };
  }
  const dataGb = data === undefined ? undefined : dataGbOf(data);
  if (dataGb === undefined || dataGb < OVERRIDE_DATA_GB_MIN || dataGb > OVERRIDE_DATA_GB_MAX) {
    return {
      error: `The data is a size with its unit, whole GB from ${OVERRIDE_DATA_GB_MIN} GB to ${OVERRIDE_DATA_GB_MAX} GB (15TB, 800GB), not "${data ?? ''}".\n\n${CEILINGS_USAGE}`,
    };
  }
  let until: Date | null = null;
  let noteParts = rest;
  if (rest[0] === '--until') {
    const day = rest[1];
    const start = day && DAY.test(day) ? new Date(`${day}T00:00:00.000Z`) : undefined;
    if (!start || Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== day) {
      return { error: `--until takes a day, YYYY-MM-DD, not "${day ?? ''}".\n\n${CEILINGS_USAGE}` };
    }
    // Through the whole of the named day: "until Friday" includes Friday.
    until = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    if (until.getTime() <= now.getTime()) {
      return { error: `--until ${day} has already passed: the room would never apply.` };
    }
    noteParts = rest.slice(2);
  }
  const note = noteParts.join(' ').trim() || null;
  if (note && note.length > 200) return { error: 'The note is at most 200 characters.' };
  return { kind: 'set', tenantId: id, paths, dataGb, until, note };
}

/** Where an organisation stands: what `ceilings <tenant-id>` prints. */
export interface CeilingsStanding {
  readonly name: string;
  /** The agreed plan and its bands, with the room while it stands: the ceilings that apply. */
  readonly allowance: Allowance;
  /** The override on record, whether or not it still stands. */
  readonly override: CeilingOverride | undefined;
}

async function standing(db: PgDatabase, tenantId: string, now: Date): Promise<CeilingsStanding> {
  const found = (await db.execute(sql`SELECT name FROM public.tenant WHERE id = ${tenantId}::uuid`)) as unknown as {
    rows: Array<{ name: string }>;
  };
  const name = found.rows[0]?.name;
  if (name === undefined) {
    throw new Error(`No organisation ${tenantId}. operator.sh check lists the ones there are.`);
  }
  return {
    name,
    allowance: await readAllowance(db, tenantId as TenantId, now),
    override: await readCeilingOverride(db, tenantId),
  };
}

/** Run a command over the owner connection, in the organisation's own transaction. */
export async function runCeilingsCommand(
  pool: Pool,
  command: CeilingsCommand,
  by: string = changedBy(),
  now: Date = new Date(),
): Promise<CeilingsStanding> {
  return withTenant(pool, command.tenantId, async (db) => {
    // First, so an id that names nothing writes nothing.
    await standing(db, command.tenantId, now);
    if (command.kind === 'set') {
      await db.execute(sql`
        INSERT INTO public.ceiling_override (tenant_id, paths, data_gb, until, set_by, note)
        VALUES (${command.tenantId}::uuid, ${command.paths}, ${command.dataGb},
                ${command.until?.toISOString() ?? null}::timestamptz, ${by}, ${command.note})
        ON CONFLICT (tenant_id) DO UPDATE
          SET paths = EXCLUDED.paths, data_gb = EXCLUDED.data_gb, until = EXCLUDED.until,
              set_by = EXCLUDED.set_by, set_at = now(), note = EXCLUDED.note
      `);
      await db.execute(sql`
        INSERT INTO audit_log (tenant_id, actor, action, entity, detail)
        VALUES (${command.tenantId}::uuid, 'operator', ${OVERRIDE_SET_ACTION}, 'tenant',
                ${JSON.stringify({ paths: command.paths, dataGb: command.dataGb, until: command.until?.toISOString() ?? null })}::jsonb)
      `);
    } else if (command.kind === 'clear') {
      const removed = (await db.execute(sql`
        DELETE FROM public.ceiling_override WHERE tenant_id = ${command.tenantId}::uuid RETURNING paths, data_gb
      `)) as unknown as { rows: Array<{ paths: number; data_gb: number }> };
      if (removed.rows.length > 0) {
        await db.execute(sql`
          INSERT INTO audit_log (tenant_id, actor, action, entity, detail)
          VALUES (${command.tenantId}::uuid, 'operator', ${OVERRIDE_CLEARED_ACTION}, 'tenant',
                  ${JSON.stringify({ paths: Number(removed.rows[0]!.paths), dataGb: Number(removed.rows[0]!.data_gb) })}::jsonb)
        `);
      }
    }
    return standing(db, command.tenantId, now);
  });
}

/**
 * What the room also does, said wherever the command prints a standing room
 * (2026-12-25): the create door reads it (`capOfOrganisation`).
 */
export const ROOM_ALSO_RAISES_THE_CAP = (paths: number): string =>
  `While it stands, the organisation may also have ${paths} migrations that are not finished, ` +
  'where that is more than this deployment’s number (MAX_MIGRATIONS_PER_ORGANISATION).';

/**
 * A data ceiling in the table's words: `15 TB`, `1.5 TB`, `800 GB`. In TB where
 * that is a number with one decimal at most, else in GB: a ceiling set before
 * a TB was 1,024 GB (`1500`) reads as the GB it is.
 */
const size = (gb: number): string =>
  gb >= GB_PER_TB && Number.isInteger((gb * 10) / GB_PER_TB) ? `${gb / GB_PER_TB} TB` : `${gb} GB`;

/** What `ceilings` prints about an organisation. */
export function describeCeilings(s: CeilingsStanding, now: Date = new Date()): string[] {
  const { allowance, override } = s;
  const plan = allowance.tier;
  const bands = allowance.topUps > 0 ? `, and ${allowance.topUps} band${allowance.topUps === 1 ? '' : 's'} bought` : '';
  const lines = [
    `${s.name}: on ${plan.name}, ${plan.paths} migrations at the same time and ${size(plan.dataGb)} of data${bands}.`,
  ];
  if (allowance.room) {
    const until = allowance.room.until ? `through ${lastDayOf(allowance.room.until)}, UTC` : 'until cleared';
    lines.push(`Room set past it, ${until}: ${allowance.room.paths} at the same time and ${size(allowance.room.dataGb)}.`);
    lines.push(ROOM_ALSO_RAISES_THE_CAP(allowance.room.paths));
  }
  lines.push(
    `Applies now: ${allowance.paths} migrations at the same time and ${size(allowance.ceilingGb)} of data, the higher of the plan's and the room's.`,
  );
  if (override) {
    lines.push(
      `Set by ${override.setBy} on ${override.setAt.toISOString().slice(0, 10)}` + (override.note ? `: ${override.note}` : '.'),
    );
    if (!standingRoom(override, now)) lines.push('It has ended; the plan’s ceilings apply.');
  }
  return lines;
}
