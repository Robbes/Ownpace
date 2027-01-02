// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A RUN THAT FINDS AN ORDER TO START OVER CARRIES IT OUT, AND COPIES NOTHING (workplan 0190 T5).
 *
 * The order is on the passes' own queue, so it has what a pass has: one at a time for each migration, its hour, its row in the run history,
 * and the next one where it did not get to its end. `run-delta-sync` asks this first, once its row is open and before it asks anything of
 * a data type. What both editions do around core's part is in `@openmig/orchestration/starting-over`, and here is what is managed's own.
 *
 * THE ROW OF SUCH A RUN SAYS WHAT IT WAS (`STARTING_OVER_STAT`), from before it does anything, so that a run that is killed has said it too.
 * It has no seconds for a data type, no items, and no mark on any data type's status, for nothing was copied:
 *  - the usage figures, the cadence, Free's pace, the tick's back-off and the mail *needs you* leave it out (`notStartingOver`);
 *  - the passes at once, and the skip of a migration that has one going, count it, for it uses the machine and both accounts as they do.
 *
 * AND IT SAYS SO BEFORE IT LOOKS FOR THE OTHERS. Before the first copy goes the row says that this run takes copies out, and only then are the rows of the other
 * migrations into the same new account read (`othersWriteThere`). A pass does the same the other way round. So of a pass and a removal that begin in
 * the same moment at least one sees the other, and leaves.
 *
 * Nobody is mailed of it. Whoever ordered it reads on the migration's page how it goes, and why it ended.
 *
 * In a module of its own, as `stopping-a-pass.ts` is: `run-delta-sync` opens its pools when it is loaded, and this is handed one.
 */

import type { Pool } from 'pg';
import { OLD_COPIES_UNTIL_IN_A_PASS_MS, type OpenedForStartingOver, type StartOverDeps } from '@openmig/core';
import { log, loggableWords, startOverAsksOfAPass, type DiscoveryDomain, type MappingId, type TenantId } from '@openmig/shared';
import { PgCursorStore, PgLedger, RunStore, STARTING_OVER_STAT, anotherWritesThere, isBeforeEverySwitch, tenantScopedDb, withTenant, type RunStats } from '@openmig/ledger';
import { buildDepsFromMapping, buildDomainDepsFromMapping } from '@openmig/orchestration/build-deps-from-mapping';
import { openedAsItsPass, startOverInThePlaceOfAPass } from '@openmig/orchestration/starting-over';
import { whyAnOrderStops } from './stopping-a-pass.ts';
import { planeErrorFor, whatTheRowKeeps } from './what-a-run-leaves.ts';

/** Each kind by the builder that its pass has. By name, one for each, as the builder takes them. */
const OPENS: Readonly<Record<DiscoveryDomain, (pool: Pool, tenantId: TenantId, mappingId: MappingId) => Promise<OpenedForStartingOver>>> = {
  email: async (pool, t, m) => openedAsItsPass('email', await buildDepsFromMapping(pool, t, m)),
  calendar: async (pool, t, m) => openedAsItsPass('calendar', await buildDomainDepsFromMapping(pool, t, m, 'calendar')),
  contact: async (pool, t, m) => openedAsItsPass('contact', await buildDomainDepsFromMapping(pool, t, m, 'contact')),
  task: async (pool, t, m) => openedAsItsPass('task', await buildDomainDepsFromMapping(pool, t, m, 'task')),
  file: async (pool, t, m) => openedAsItsPass('file', await buildDomainDepsFromMapping(pool, t, m, 'file')),
};

/** What core is handed for a managed migration. Every read of the books is in the organisation's own scope. */
export function startOverDepsOf(pool: Pool, tenantId: TenantId, mappingId: MappingId): StartOverDeps {
  const db = tenantScopedDb(pool, tenantId);
  return {
    tenantId,
    mappingId,
    ledger: new PgLedger(db),
    cursors: new PgCursorStore(db),
    open: (domain) => OPENS[domain](pool, tenantId, mappingId),
    beforeEverySwitch: () => withTenant(pool, tenantId, (tx) => isBeforeEverySwitch(tx, tenantId, mappingId)),
    whyItStops: () => whyAnOrderStops(pool, tenantId, mappingId),
  };
}

/**
 * Carry out the order of this migration in this run, and close its row. False where there is none: then the row is still open, and the run is
 * an ordinary pass. Throws what the plane is to keep, as a pass does, with its row closed as failed.
 */
export async function startOverInThisRun(
  pool: Pool,
  run: { readonly tenantId: TenantId; readonly mappingId: MappingId; readonly runId: string; /** When the run began (milliseconds since 1970): its hour is counted from then. */ readonly began: number },
  depsOf: typeof startOverDepsOf = startOverDepsOf,
): Promise<boolean> {
  const { tenantId, mappingId, runId, began } = run;
  const inTheBooks = <T>(work: (runs: RunStore) => Promise<T>): Promise<T> => withTenant(pool, tenantId, (db) => work(new RunStore(db)));
  let stats: RunStats = { itemsProcessed: 0 };
  try {
    // A question that cannot be answered is not "there is none": then the run fails, and copies nothing.
    const asked = await withTenant(pool, tenantId, (db) => startOverAsksOfAPass({ cursors: new PgCursorStore(db), tenantId, mappingId }));
    if (asked === undefined) return false;
    stats = { [STARTING_OVER_STAT]: asked, ...stats };
    await inTheBooks((runs) => runs.noteProgress(runId, stats));
    const othersWriteThere = async (step: 'removal' | 'places'): Promise<boolean> => {
      // By the step it begins with, for that can be another one by now. And in two transactions: the row is committed before anybody else's is read.
      stats = { ...stats, [STARTING_OVER_STAT]: step };
      await inTheBooks((runs) => runs.noteProgress(runId, stats));
      return withTenant(pool, tenantId, (db) => anotherWritesThere(db, tenantId, mappingId));
    };
    const ran = await startOverInThePlaceOfAPass({ ...depsOf(pool, tenantId, mappingId), othersWriteThere }, began + OLD_COPIES_UNTIL_IN_A_PASS_MS);
    await inTheBooks(async (runs) => {
      await runs.logEvent(tenantId, runId, 'info', ran?.line ?? 'starting over: it was stopped before this run got to it. Nothing was copied', {
        [STARTING_OVER_STAT]: stats[STARTING_OVER_STAT],
        ...(ran?.did !== undefined ? { went: ran.did.went, stayed: ran.did.stayed, ended: ran.did.ended } : {}),
        ...(ran?.did?.because !== undefined ? { because: ran.did.because } : {}),
      });
      // Which the tick reads, and waits a while before the next one.
      const noAnswer = ran?.did?.ended === 'goes_on' && ran.did.because === 'no_answer' ? { noAnswer: true } : {};
      await runs.finishRun(runId, 'succeeded', { ...stats, errors: 0, ...noAnswer });
    });
    return true;
  } catch (err) {
    const where = { task: 'run-delta-sync', tenantId, mappingId };
    const kept = await whatTheRowKeeps(err, where, 'starting over');
    log.error(
      kept.recorded ? `[start-over] ${mappingId}: failed on our side (reference ${kept.recorded.reference})` : `[start-over] ${mappingId}: failed: ${loggableWords(err)}`,
    );
    // The row is closed whatever happened to the line before it: one that stays open holds the migration.
    await inTheBooks((runs) => runs.logEvent(tenantId, runId, 'error', `starting over failed: ${kept.text}`)).catch((unwritten: unknown) =>
      log.error(`[start-over] ${mappingId}: its line in the run's log could not be written:`, loggableWords(unwritten)),
    );
    await inTheBooks((runs) => runs.finishRun(runId, 'failed', { ...stats, errors: 1 })).catch((unwritten: unknown) =>
      log.error(`[start-over] ${mappingId}: its run row could not be closed:`, loggableWords(unwritten)),
    );
    throw await planeErrorFor(err, where, kept.recorded);
  }
}
