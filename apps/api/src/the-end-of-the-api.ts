// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * HOW THE API ENDS (2026-12-24; workplan 0006 §AJ).
 *
 * `docker stop`, a deploy's own included, sends SIGTERM and kills whatever
 * still runs ten seconds later. In its image the API is process 1, and the
 * kernel hands process 1 no signal it has no handler for. It had none, and the
 * one it got with its first job closed the queue and then signalled the
 * process again, which for process 1 does nothing either. So every stop took
 * the whole ten seconds, went on taking requests all that time, and then cut
 * whatever ran.
 *
 * Asked once, by SIGTERM or SIGINT:
 *
 * 1. The port closes, and with it every connection on which nothing is being
 *    answered.
 * 2. A request that runs gets its answer, within {@link REQUESTS_END_WITHIN_MS},
 *    and its connection closes behind it. One that takes longer is cut off,
 *    and the log says how many were.
 * 3. What the process holds is closed: its connection to the job queue, and
 *    those to the database.
 * 4. The process exits by itself, with 0; with 1 when something failed to
 *    close, or had not closed {@link ENDS_WITHIN_MS} after the signal.
 *
 * A second signal ends it at once, with the code a shell gives a process that
 * a signal ended (143, or 130 for Ctrl-C). Asked while it still starts, it ends
 * at once too, with 0: nobody has asked it anything yet, and a migration that
 * was running is rolled back by the database, as at any lost connection, and
 * applied by the next start.
 */

import type { Server, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { constants } from 'node:os';
import { log } from '@openmig/shared';

/** How long a request that runs may take to end. Most take well under a second. */
export const REQUESTS_END_WITHIN_MS = 5_000;

/** After this the process ends whatever is still open: well before the ten seconds Docker waits. */
export const ENDS_WITHIN_MS = 8_000;

/** What the process holds, by the name the log calls it, and how it is closed. */
export type Held = readonly [what: string, close: () => Promise<unknown>];

export interface EndOptions {
  readonly requestsEndWithinMs?: number;
  readonly endsWithinMs?: number;
  /** The process, unless a test says otherwise. */
  readonly process?: {
    on(signal: 'SIGTERM' | 'SIGINT', listener: () => void): unknown;
    exit(code: number): unknown;
  };
}

/** End when asked. `serves` hands over the server once there is one: until then the process is still starting. */
export function endWhenAsked(held: readonly Held[], options: EndOptions = {}): { serves(server: Server): void } {
  const own = options.process ?? process;
  const requestsEndWithinMs = options.requestsEndWithinMs ?? REQUESTS_END_WITHIN_MS;
  const endsWithinMs = options.endsWithinMs ?? ENDS_WITHIN_MS;
  const connections = new Set<Socket>();
  const running = new Set<ServerResponse>();
  let server: Server | undefined;
  let asked = false;

  const requestsEnd = (of: Server): Promise<void> =>
    new Promise((resolve) => {
      const late = setTimeout(() => {
        log.warn(`[api] ${running.size} request(s) had not ended after ${requestsEndWithinMs / 1000} s, and were cut off.`);
        of.closeAllConnections();
      }, requestsEndWithinMs);
      of.close(() => {
        clearTimeout(late);
        resolve();
      });
      const answering = new Set<Socket>();
      for (const response of running) {
        answering.add(response.req.socket);
        // Said to the caller, so that nothing more is asked on it, and node closes it behind the answer.
        if (!response.headersSent) response.setHeader('Connection', 'close');
      }
      for (const connection of connections) if (!answering.has(connection)) connection.destroy();
    });

  const end = async (of: Server): Promise<void> => {
    let code = 0;
    const late = setTimeout(() => {
      log.warn(`[api] not everything had closed after ${endsWithinMs / 1000} s; ended all the same.`);
      own.exit(1);
    }, endsWithinMs);
    await requestsEnd(of);
    await Promise.all(
      held.map(async ([what, close]) => {
        try {
          await close();
        } catch (err) {
          code = 1;
          log.warn(`[api] ${what} did not close:`, err);
        }
      }),
    );
    clearTimeout(late);
    log.info('[api] ended.');
    own.exit(code);
  };

  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    own.on(signal, () => {
      if (asked) {
        log.warn(`[api] ${signal} again: ended at once.`);
        own.exit(128 + constants.signals[signal]);
        return;
      }
      asked = true;
      if (!server) {
        log.info(`[api] ${signal} while it was starting: ended.`);
        own.exit(0);
        return;
      }
      log.info(`[api] ${signal}: ending. No new requests; ${running.size} still running.`);
      void end(server);
    });
  }

  return {
    serves(served) {
      server = served;
      served.on('connection', (connection: Socket) => {
        connections.add(connection);
        connection.once('close', () => connections.delete(connection));
      });
      served.on('request', (request, response) => {
        running.add(response);
        response.once('close', () => {
          running.delete(response);
          // Its headers were out before the stop, so node keeps the connection.
          if (asked) request.socket.destroySoon();
        });
      });
    },
  };
}
