// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE WORKER'S PROCESS (ADR-0054; workplan 0167 T6): `node
 * apps/worker/src/runner/main.ts`, run by Node directly, as the API runs
 * `apps/api/src/index.ts`.
 *
 * It refuses to start, with one sentence on stderr and exit 1, unless the
 * switch names pg-boss (`OWNPACE_JOB_RUNNER` unset, empty or `pg-boss`; an old
 * `.env`'s `trigger` is refused since alpha.18, which removed Trigger.dev) and
 * the jobs' URL is set (`JOBS_DATABASE_URL`, the `ownpace_jobs` role through
 * PgBouncer), and unless the credentials' keys are well formed (it says
 * their ids, never the keys; workplan 0186 §4). Then it works the jobs (`./worker.ts`) until
 * SIGTERM or SIGINT, stops as `JobWorker#stop` says, and exits 0.
 */

import { log } from '@openmig/shared';
import { secretKeysAtStart } from '@openmig/core/secrets';
import { JobWorker, passesInFlightFrom, refusalToStart } from './worker.ts';

function refuse(why: string): never {
  process.stderr.write(`[worker] not started: ${why}\n`);
  process.exit(1);
}

const refusal = refusalToStart(process.env);
if (refusal !== null) refuse(refusal);

// The credentials' keys, by id and never by value (workplan 0186 §4), the line
// the api says too: the two must name the same ids. A malformed key, the same
// key twice, or a previous key without a current one is refused here.
try {
  log.info(`[worker] ${secretKeysAtStart(process.env)}`);
} catch (err) {
  refuse(err instanceof Error ? err.message : String(err));
}

let passesInFlight: number;
try {
  passesInFlight = passesInFlightFrom(process.env.MAX_PASSES_IN_FLIGHT);
} catch (err) {
  refuse(err instanceof Error ? err.message : String(err));
}

const worker = new JobWorker({ connectionString: process.env.JOBS_DATABASE_URL!.trim(), passesInFlight });

let exitCode = 0;
const stop = (why: string): void => {
  log.info(`[worker] ${why}: stopping.`);
  void worker
    .stop()
    .catch((err: unknown) => {
      log.error('[worker] did not stop cleanly:', err);
      exitCode = 1;
    })
    .finally(() => process.exit(exitCode));
};
process.once('SIGTERM', () => stop('SIGTERM'));
process.once('SIGINT', () => stop('SIGINT'));

try {
  // Returns quietly when a SIGTERM came while it started: the stop above exits 0.
  await worker.start();
} catch (err) {
  log.error('[worker] could not start:', err);
  exitCode = 1;
  stop('the start failed');
}
