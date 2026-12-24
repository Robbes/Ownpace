// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A MANAGED JOB NEEDS AROUND IT, for an integration test that runs one.
 *
 * A job in `apps/worker/src/jobs` opens its pools and switches on the rule for
 * the hosts a tenant names as it is IMPORTED. So a test sets the worker's
 * environment itself, with the addresses below, and imports the job after it
 * (`await import(…)`).
 */

/** The tier's own database, as `app_user`: the role of a tenant's work, which row security binds. */
export function asAppUser(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  url.username = 'app_user';
  url.password = 'app_password';
  return url.toString();
}

/** The same, as `ownpace_system`: the owner's connection with its role set at the start, so that nothing needs its password. */
export function asSystemRole(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  url.searchParams.set('options', '-c role=ownpace_system');
  return url.toString();
}

/**
 * A server of the harness by its name. It is inside this machine's own network
 * and so refused to a tenant's connection, until an operator admits it by name
 * (`OWNPACE_REACHABLE_HOSTS`, which takes no address), and the harness may
 * answer with the loopback one.
 */
export const byName = (host: string): string => host.replace(/^(127\.0\.0\.1|\[?::1\]?)$/, 'localhost');

const notAsked = (what: string) => () => Promise.reject(new Error(`this run ${what}, which it has no reason to`));

/** A run's context whose runner answers nothing: a pass or a count that asks it for something fails. */
export const NOTHING_ASKED = {
  runId: 'run_stand_in',
  runner: {
    name: 'pg-boss',
    enqueue: notAsked('put another run on a queue'),
    enqueueAndWait: notAsked('waited for another run'),
    verdict: notAsked('asked after another run'),
    cancel: notAsked('stopped another run'),
  },
} as const;
