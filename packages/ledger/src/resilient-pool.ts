// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A POOL WHOSE LOST CONNECTIONS END NOTHING (2026-12-24; workplan 0006 §AJ).
 *
 * PostgreSQL ends connections: it is restarted, an operator ends one, or the
 * network between drops it. `pg` says so with an `'error'` event: on the pool
 * for a connection nobody was using, on the client for one in use. Node ends a
 * process over an `'error'` that nobody listens to, so a database that was
 * back within seconds took the API with it, and every request it was
 * answering.
 *
 * Here both are listened to and said in one line. The next query opens another
 * connection; what ran on a lost one fails with the driver's own error, which
 * its caller gets. The line carries that error's words and never the error:
 * `pg-pool` hangs the client on it, with the settings it connected with.
 *
 * Every pool a process of ours makes is handed to {@link resilientPool}, held
 * by `scripts/a-lost-connection-that-ended-the-process.unit.test.ts`.
 */

import type { Pool } from 'pg';
import { log, loggableWords } from '@openmig/shared';

/**
 * The pools of this process that hold a connection now, for {@link closePools}.
 * No others: some are made for one request, and would otherwise be kept for
 * the life of the process.
 */
const holding = new Set<Pool>();

/** The pool, listened to. `whose` is what its lines call it. */
export function resilientPool<P extends Pool>(pool: P, whose: string): P {
  pool.on('error', (err) => {
    log.warn(`[pg] ${whose}: a connection nobody was using was lost (${loggableWords(err)}); the next query opens another.`);
  });
  const lostInUse = (err: Error): void => {
    log.warn(`[pg] ${whose}: a connection in use was lost (${loggableWords(err)}); what was asked on it has failed.`);
  };
  pool.on('acquire', (client) => client.on('error', lostInUse));
  pool.on('release', (_err, client) => client.removeListener('error', lostInUse));
  pool.on('connect', () => holding.add(pool));
  pool.on('remove', () => {
    if (pool.totalCount === 0) holding.delete(pool);
  });
  return pool;
}

/** Close every pool of this process that holds a connection, each once what runs on it has ended. */
export async function closePools(): Promise<void> {
  await Promise.all([...holding].filter((pool) => !pool.ending).map((pool) => pool.end()));
}
