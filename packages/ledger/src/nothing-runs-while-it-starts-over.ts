// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * NOTHING SETS A MIGRATION RUNNING WHILE IT STARTS OVER (workplan 0190 T6).
 *
 * While an order to start over stands, copies go from the new account. A pass that copied beside it would put back what is being removed. Each door
 * says so first, in words (`START_OVER_STANDS`). This is the floor under them all, and under what nobody presses: a grant that lands, a
 * cutover from the command line, a rollback. It is asked where a status is recorded, where the data types move with it, and where one
 * of them moves by itself, in the transaction of that change. So a door that forgets to ask cannot start anything.
 */

import { forgetStartOverNames, START_OVER_STANDS, startOverStands, stopStartOver, type MappingId, type StartOverOf, type TenantId } from '@openmig/shared';
import type { PgDatabase } from './db.ts';
import { PgCursorStore } from './cursor-store.ts';
import { PgLedger } from './ledger.ts';

/** Whose order, in this transaction. With its rows, for an order that ends here (`forgetTheOneUnderWay`). */
export const startOverOf = (db: PgDatabase, tenantId: string, mappingId: string): StartOverOf => ({
  cursors: new PgCursorStore(db),
  tenantId: tenantId as TenantId,
  mappingId: mappingId as MappingId,
  ledger: new PgLedger(db),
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
const SWITCHED_OVER: readonly string[] = ['cutover', 'continuous', 'done'];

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
  if (SWITCHED_OVER.includes(from)) return void (await stopStartOver(startOverOf(db, tenantId, mappingId), new Date(), 'after_cutover'));
  await refuseWhileStartingOver(db, tenantId, mappingId);
  // It runs from here on, so what its last order knew by name is told by no page any more.
  await forgetStartOverNames(startOverOf(db, tenantId, mappingId));
}
