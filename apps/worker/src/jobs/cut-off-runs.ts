// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A RUN ROW WHOSE PROCESS IS GONE, CLOSED AS SOON AS THAT IS CERTAIN
 * (2026-12-23).
 *
 * A run closes its own row on every way out but one. Killed outright, by a
 * deploy that outlasts the worker's grace, a worker or a run out of memory, or
 * the runner's time limit, it writes nothing more, and its row said `running`.
 * The sync tick believed such a row for two hours (`STALE_RUN_AFTER_MS`): no
 * pass for that migration, and one of the passes the stack runs at once held by
 * a process that was gone.
 *
 * THE QUEUE KNOWS, AND IT IS WHO SAYS. A row names its job (`orchestrator_ref`,
 * the runner's id for it), and what the runner says of the job is certain about
 * the process:
 *
 * - **The job runs again** (its worker stopped or died). The queue hands a job
 *   to one attempt at a time, and starts the next only once the one before it
 *   has exited or its worker has not beaten for half a minute; a run's process
 *   ends itself the moment its worker dies (`run-in-child.ts`). So the next
 *   attempt closes the row of the one before it, when it opens its own
 *   (`run-delta-sync.ts`).
 * - **The job is over** (out of memory or time, which are not tried again;
 *   three attempts; a cancel). Nobody comes after it, so this closes the row:
 *   the tick asks after every open row, each minute. When a job that is over
 *   has no process left is `verdictOfStatus`'s to say.
 * - **Live, or nobody could say**: the row is left. One that names no job, or
 *   whose job cannot be asked after, is closed once it is older than any pass
 *   may be, from when the tick already started that migration's next pass
 *   beside it.
 *
 * IT ADDS NO SECOND PASS. One pass at a time per migration is the queue's rule
 * (its `singleton` key is the migration's id), and never was this row's: closing
 * the row lets the tick ask for the next pass, which the queue starts when no
 * other holds the key. The one gap is the queue's own. A worker that is alive
 * and cannot reach the database loses its claim after half a minute without a
 * beat, and hears so at the first beat that arrives, within fifteen seconds of
 * the connection's return; the queue starts the next attempt meanwhile, with
 * this or without it.
 *
 * TWO WORKERS CHANGE NOTHING: the claims of both are in the one queue. That is
 * why the moment used is not the worker's own start. With one worker every row
 * open then is dead; with two, the other one's passes are running.
 */

import type { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { RunStore, type PgDatabase } from '@openmig/ledger';
import * as schemaPg from '@openmig/ledger/schema-pg';
import { log, type OrchestratorVerdict } from '@openmig/shared';
import type { JobRunnerPort } from './run-context.ts';

interface OpenRow {
  readonly id: string;
  readonly mapping_id: string | null;
  readonly orchestrator_ref: string | null;
  /** Older than any run of it may be. */
  readonly too_old: boolean;
}

/**
 * Close every open run row whose process is gone, on the system role's pool,
 * across every organisation, and say how many. A row the runner could not be
 * asked about is left and said; the next tick asks again.
 */
export async function closeRunsCutOff(
  pool: Pick<Pool, 'query'>,
  runner: Pick<JobRunnerPort, 'verdict'>,
  staleAfterMs: number,
): Promise<number> {
  const { rows } = await pool.query<OpenRow>(
    `SELECT id, mapping_id, orchestrator_ref,
            COALESCE(started_at, created_at) <= now() - ($1::int * interval '1 millisecond') AS too_old
       FROM run WHERE status = 'running'`,
    [staleAfterMs],
  );
  // Each job once: its attempts share its id.
  const verdicts = new Map<string, OrchestratorVerdict>();
  const verdictOn = async (ref: string): Promise<OrchestratorVerdict> => {
    let said = verdicts.get(ref);
    if (said === undefined) {
      try {
        said = await runner.verdict(ref);
      } catch (err) {
        said = 'unknown';
        log.warn(`[sync-tick] could not ask the runner about run ${ref}, so its row is left as it is:`, err);
      }
      verdicts.set(ref, said);
    }
    return said;
  };

  const gone: OpenRow[] = [];
  for (const row of rows) {
    const said = row.orchestrator_ref === null ? 'unknown' : await verdictOn(row.orchestrator_ref);
    if (said === 'finished' || (said === 'unknown' && row.too_old)) gone.push(row);
  }
  if (gone.length === 0) return 0;

  const closed = new Set(await new RunStore(db(pool)).closeCutOff({ ids: gone.map((r) => r.id) }));
  for (const row of gone) {
    if (!closed.has(row.id)) continue;
    log.warn(
      `[sync-tick] mapping ${row.mapping_id}: run ${row.id} was cut off before it could close its row` +
        (row.orchestrator_ref === null ? '' : ` (job ${row.orchestrator_ref} is over)`) +
        ', so its row is closed as failed. The next pass carries on where it stopped.',
    );
  }
  return closed.size;
}

/** The ledger's schema over the pool, as the stores read through it. */
const db = (pool: Pick<Pool, 'query'>): PgDatabase =>
  drizzle(pool as Pool, { schema: schemaPg }) as unknown as PgDatabase;
