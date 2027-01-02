// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION AS A PASS ASKS ABOUT IT: its phases (`readPathPhases`), and whether it is starting over (workplan 0190).
 *
 * Until 2027-01-02 the phases were all there was to ask. An order to start over pauses the migration, so they say that no pass runs. But
 * that is a status that somebody can change, and while the order stands nothing may be copied into an account that is being emptied. So
 * whoever asks before copying asks the order too, here, in the same transaction.
 *
 * And whether ANOTHER migration takes its copies out of the same new account (2027-01-02, `nothing-runs-while-it-starts-over.ts`). Asked last, and
 * only of a migration that would copy: for the others it changes nothing. `othersInto` is an appliance's, whose accounts are in its files.
 *
 * Apart from `readPathPhases`, which many readers ask that only want a phase: an order has up to three entries to read, and a count of a
 * large account is a large one.
 */

import { and, eq, inArray } from 'drizzle-orm';
import { haltFrom, START_OVER_ORDERED_KEY, startOverStands, startOverTakesOut, type PassPhases } from '@openmig/shared';
import type { OthersInto } from './a-copy-of-two-migrations.ts';
import type { PgDatabase } from './db.ts';
import { anotherTakesOut, anotherTakesOutNow, startOverOf } from './nothing-runs-while-it-starts-over.ts';
import { readPathPhases } from './path-phases.ts';
import * as schemaPg from './schema-pg.ts';

export async function readPassPhases(db: PgDatabase, tenantId: string, mappingId: string, othersInto?: OthersInto): Promise<PassPhases> {
  const phases = await readPathPhases(db, tenantId, mappingId);
  if (phases === null) return null;
  const startingOver = await startOverStands(startOverOf(db, tenantId, mappingId));
  const its = startingOver ? { ...phases, startingOver } : phases;
  if (haltFrom(its) !== null) return its;
  return (await anotherTakesOut(db, tenantId, mappingId, othersInto)) ? { ...its, anotherStartsOver: true } : its;
}

/**
 * Whether it has something to do and waits with it for another migration that starts over, for its page to say so. A pass waits for as long as that one's
 * order takes copies out. Of two orders into one account the one waits while a run of the other goes on.
 */
export async function waitsForAnother(db: PgDatabase, tenantId: string, mappingId: string, othersInto?: OthersInto): Promise<boolean> {
  const of = startOverOf(db, tenantId, mappingId);
  if (await startOverTakesOut(of)) return anotherTakesOutNow(db, tenantId, mappingId, othersInto);
  return haltFrom(await readPassPhases(db, tenantId, mappingId, othersInto)) === 'another_starts_over';
}

/** The same for all the migrations of an organisation, for its list, which is read every few seconds: one question where nobody ever started one over. */
export async function whoWaitsForAnother(db: PgDatabase, tenantId: string, mappingIds: readonly string[]): Promise<ReadonlySet<string>> {
  const { cursor } = schemaPg;
  const wait = new Set<string>();
  if (mappingIds.length === 0) return wait;
  const [ordered] = await db
    .select({ id: cursor.mappingId })
    .from(cursor)
    .where(and(eq(cursor.tenantId, tenantId), inArray(cursor.mappingId, [...mappingIds]), eq(cursor.folderPath, START_OVER_ORDERED_KEY)))
    .limit(1);
  if (ordered === undefined) return wait;
  for (const id of mappingIds) if (await waitsForAnother(db, tenantId, id)) wait.add(id);
  return wait;
}
