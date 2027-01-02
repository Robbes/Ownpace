// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * NOTHING SETS A MIGRATION RUNNING WHILE IT STARTS OVER (workplan 0190 T6).
 *
 * While an order to start over stands, copies go from the new account. A pass that copied beside it would put back what is being removed. Each door
 * says so first, in words (`START_OVER_STANDS`). This is the floor under them all, and under what nobody presses: a grant that lands, a
 * cutover from the command line, a rollback. It is asked where a status is recorded, where the data types move with it, and where one
 * of them moves by itself, in the transaction of that change. So a door that forgets to ask cannot start anything.
 *
 * AND NO OTHER MIGRATION COPIES INTO THAT ACCOUNT WHILE COPIES GO FROM IT (2027-01-02). A pass lists the new account once, and goes by that list for
 * the hour that it can take. What another migration takes out meanwhile is on the list still. So the pass found it there already, wrote that
 * down, and asked about it no more: it was in neither account, and no later pass brought it. The removal cannot know, for it asks the
 * books, and the pass had not written it down yet.
 *
 * So the two never run beside each other, and who comes first is settled without a lock. None could be held for an hour: the hosted
 * edition reaches its database through a pooler that hands out a connection for one transaction. **Each writes down that it is there, and looks
 * only after that is committed.** Then of two that begin in the same moment at least one sees the other.
 *
 *  - The ORDER is what a pass looks for, from its confirmation on, and not the run that carries it out: between two runs of a long removal no
 *    pass begins either. It asks as it begins, with its own row open, and every fifteen seconds while it copies (`readPassPhases`).
 *  - A run that takes copies out says so on its row, and looks for the rows of others. While a pass still runs, it leaves. That pass has
 *    seen the order by then and stops, and the next tick tries again.
 *  - Somebody can press *Stop* while a run is removing one. Then the order is over, and the run has not ended. So a pass looks for such a run too.
 *
 * Not for an order that is counted, or waits for its owner: then nothing goes (`startOverTakesOut`).
 */

import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import {
  beforeEverySwitch, DISCOVERY_DOMAINS, forgetStartOverNames, PASS_HARD_LIMIT_MS, START_OVER_STANDS, startOverStands, startOverTakesOut, stopStartOver,
  type MappingId, type StartOverOf, type StartOverStep, type TenantId,
} from '@openmig/shared';
import type { OthersInto } from './a-copy-of-two-migrations.ts';
import type { PgDatabase } from './db.ts';
import { PgCursorStore } from './cursor-store.ts';
import { PgLedger } from './ledger.ts';
import { othersIntoTheSameAccount } from './others-into-the-same-account.ts';
import { readPathPhases } from './path-phases.ts';
import { STARTING_OVER_STAT } from './run-store.ts';
import * as schemaPg from './schema-pg.ts';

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
  // It runs from here on, so what its last order knew by name is told by no page any more.
  await forgetStartOverNames(startOverOf(db, tenantId, mappingId));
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
  const { pathLifecycle } = schemaPg;
  const [switched] = await db
    .select({ domain: pathLifecycle.domain })
    .from(pathLifecycle)
    .where(and(eq(pathLifecycle.tenantId, tenantId), eq(pathLifecycle.mappingId, mappingId), inArray(pathLifecycle.state, [...SWITCHED_OVER])))
    .limit(1);
  return switched === undefined;
}

/**
 * The other migrations into the new account of this one, whichever old account they bring there, and whatever kinds. By the whole account and not by
 * the kinds that two have in common: those can be changed while a pass runs, and then it is not known which it still copies.
 *
 * `othersInto`: of an appliance, whose accounts are in its files.
 */
export async function migrationsBesideIt(db: PgDatabase, tenantId: string, mappingId: string, othersInto?: OthersInto): Promise<readonly string[]> {
  const it = mappingId as MappingId;
  const others = othersInto
    ? DISCOVERY_DOMAINS.flatMap((domain) => othersInto(it, domain, true).others)
    : (await othersIntoTheSameAccount(db, tenantId as TenantId, it, true)).others;
  return [...new Set(others.map(({ id }) => id))];
}

/** What a run of the passes' own queue does in the new account: the step of its order, or null, and then it copies. */
const DOES_THERE = sql<string | null>`${schemaPg.run.stats}->>${STARTING_OVER_STAT}::text`;
const TAKES_OUT: readonly (string | null)[] = ['removal', 'places'] satisfies readonly StartOverStep[];

/**
 * What the runs of these migrations do there now. Of every kind that writes, and none that reads back or checks. A row that is older than any run can be is of
 * one that was killed, as the tick has it.
 */
async function goingOn(db: PgDatabase, tenantId: string, which: readonly string[]): Promise<readonly (string | null)[]> {
  if (which.length === 0) return [];
  const { run } = schemaPg;
  const rows = await db
    .select({ does: DOES_THERE })
    .from(run)
    .where(
      and(
        eq(run.tenantId, tenantId),
        inArray(run.mappingId, [...which]),
        inArray(run.kind, ['initial_copy', 'incremental']),
        eq(run.status, 'running'),
        gt(run.startedAt, new Date(Date.now() - 2 * PASS_HARD_LIMIT_MS)),
      ),
    );
  return rows.map(({ does }) => does);
}

const isTakenOut = (does: readonly (string | null)[]): boolean => does.some((one) => TAKES_OUT.includes(one));

/** Whether another migration takes its copies out of the new account of this one: then a pass of this one copies nothing. */
export async function anotherTakesOut(db: PgDatabase, tenantId: string, mappingId: string, othersInto?: OthersInto): Promise<boolean> {
  const beside = await migrationsBesideIt(db, tenantId, mappingId, othersInto);
  for (const other of beside) if (await startOverTakesOut(startOverOf(db, tenantId, other))) return true;
  return isTakenOut(await goingOn(db, tenantId, beside));
}

/** Whether a run of another one does so at this moment. Of two orders the one that has no run waits for the one that has. */
export async function anotherTakesOutNow(db: PgDatabase, tenantId: string, mappingId: string, othersInto?: OthersInto): Promise<boolean> {
  return isTakenOut(await goingOn(db, tenantId, await migrationsBesideIt(db, tenantId, mappingId, othersInto)));
}

/**
 * Whether a run of another migration writes into the new account of this one: a pass, or one that takes copies out. Then a run that would take
 * copies out does not begin. Asked with its own row open, which says what it does.
 */
export async function anotherWritesThere(db: PgDatabase, tenantId: string, mappingId: string, othersInto?: OthersInto): Promise<boolean> {
  const does = await goingOn(db, tenantId, await migrationsBesideIt(db, tenantId, mappingId, othersInto));
  return does.includes(null) || isTakenOut(does);
}
