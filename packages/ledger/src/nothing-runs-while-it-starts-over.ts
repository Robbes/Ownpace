// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * NOTHING SETS A MIGRATION RUNNING WHILE IT STARTS OVER (workplan 0190 T6).
 *
 * While an order to start over stands, copies go from the new account. A pass that copied beside it would put back what is being removed. Each door
 * says so first, in words (`START_OVER_STANDS`). This is the floor under them all, and under what nobody presses: a grant that lands, a
 * cutover from the command line, a rollback. It is asked where a status is recorded, where the data types move with it, and where one
 * of them moves by itself, in the transaction of that change. So a door that forgets to ask cannot start anything.
 */

import { and, eq, inArray } from 'drizzle-orm';
import { beforeEverySwitch, START_OVER_STANDS, startOverStands, stopStartOver, type MappingId, type StartOverOf, type TenantId } from '@openmig/shared';
import type { PgDatabase } from './db.ts';
import { PgCursorStore } from './cursor-store.ts';
import { readPathPhases } from './path-phases.ts';
import { pathLifecycle } from './schema-pg.ts';

/** Whose order, in this transaction. */
export const startOverOf = (db: PgDatabase, tenantId: string, mappingId: string): StartOverOf => ({
  cursors: new PgCursorStore(db),
  tenantId: tenantId as TenantId,
  mappingId: mappingId as MappingId,
});

/** Something would have this migration run, while it is starting over. The doors answer it with `START_OVER_STANDS` (409). */
export class StartingOver extends Error {
  constructor() {
    super(START_OVER_STANDS.message);
    this.name = 'StartingOver';
  }
}

/** Throws while an order stands. */
export async function refuseWhileStartingOver(db: PgDatabase, tenantId: string, mappingId: string): Promise<void> {
  if (await startOverStands(startOverOf(db, tenantId, mappingId))) throw new StartingOver();
}

const RUNNING: readonly string[] = ['active', 'cutover', 'continuous'];
const SWITCHED_OVER = ['cutover', 'continuous', 'done'] as const;

/**
 * Before a migration, or one of its data types, goes from one state to another. Into one that runs is refused while an order stands. From one
 * that has switched over the order is over by that switch, whoever did or did not look since: it ends here, and the change goes on.
 */
export async function askBeforeItRuns(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  { from, to }: { readonly from: string | null; readonly to: string },
): Promise<void> {
  // `from` is null for a migration that is being made, and nobody can have ordered anything of it.
  if (from === null || from === to || !RUNNING.includes(to)) return;
  if ((SWITCHED_OVER as readonly string[]).includes(from)) return void (await stopStartOver(startOverOf(db, tenantId, mappingId), new Date(), 'after_cutover'));
  await refuseWhileStartingOver(db, tenantId, mappingId);
}

/**
 * WHETHER NO DATA TYPE OF IT HAS SWITCHED OVER, for the doors, and for a run before each copy. Only then may it start over.
 *
 * The phases say it, as they do for every gate, and the own row of each data type has to say it as well. The phases leave out a data type that is
 * switched off in an appliance's file, and where the rows and the migration's status do not agree, they go by the status: as after a pause that an
 * operator wrote by hand. In both cases what had switched over by itself counted as not switched over, and its copies, which are in use, could go.
 */
export async function isBeforeEverySwitch(db: PgDatabase, tenantId: string, mappingId: string): Promise<boolean> {
  if (!beforeEverySwitch(await readPathPhases(db, tenantId, mappingId))) return false;
  const [switched] = await db
    .select({ domain: pathLifecycle.domain })
    .from(pathLifecycle)
    .where(and(eq(pathLifecycle.tenantId, tenantId), eq(pathLifecycle.mappingId, mappingId), inArray(pathLifecycle.state, [...SWITCHED_OVER])))
    .limit(1);
  return switched === undefined;
}
