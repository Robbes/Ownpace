// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Write one chunk of a streamed response, WAITING when the socket is full,
 * and never waiting on a client that has gone. One helper for both editions'
 * confirmed-list export (`streamConfirmedListCsv`'s `write`).
 *
 * `res.write` answering false means the kernel buffer is full and Node is now
 * holding the rest in memory. Ignoring that on a family-sized account undoes
 * the export's paging exactly: the rows would be read a page at a time and
 * then pile up unsent, which is the memory failure with an extra step. So a
 * full socket is waited on, and the export goes out at the speed the client
 * reads it.
 *
 * WAITED ON FOR `drain`, `close` OR `error`, and that is the fix (an outside,
 * read-only check of 2026-12-01, RSK-01 F3). Each edition had its own copy,
 * which waited for `drain` alone, and a client that goes away mid-download
 * never drains: the wait never ended, the export never settled, and the
 * handler's catch, the one place a download that died is logged, never ran.
 * Now the client leaving rejects the write with `ResponseClosed`, and the
 * handler logs it and lets the response go.
 */

/** The client closed the connection before everything was written. */
export class ResponseClosed extends Error {
  constructor() {
    super('the client closed the connection before the response was written');
    this.name = 'ResponseClosed';
  }
}

/** Just enough of an HTTP response (Node's, or Express's on top of it). */
export interface BackpressuredResponse {
  readonly destroyed: boolean;
  write(chunk: string): boolean;
  once(event: 'drain' | 'close', listener: () => void): unknown;
  once(event: 'error', listener: (err: Error) => void): unknown;
  off(event: 'drain' | 'close', listener: () => void): unknown;
  off(event: 'error', listener: (err: Error) => void): unknown;
}

/**
 * Write `chunk`; resolve once the socket can take more, reject with
 * `ResponseClosed` if the client goes first, or with the response's error.
 * A response already destroyed is not written to at all.
 */
export function writeWithBackpressure(res: BackpressuredResponse, chunk: string): Promise<void> {
  if (res.destroyed) return Promise.reject(new ResponseClosed());
  if (res.write(chunk)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onDrain = (): void => {
      settle();
      resolve();
    };
    const onClose = (): void => {
      settle();
      reject(new ResponseClosed());
    };
    const onError = (err: Error): void => {
      settle();
      reject(err);
    };
    // Whichever comes first ends the wait, and takes the other two listeners
    // with it: an export waits thousands of times on one response.
    const settle = (): void => {
      res.off('drain', onDrain);
      res.off('close', onClose);
      res.off('error', onError);
    };
    res.once('drain', onDrain);
    res.once('close', onClose);
    res.once('error', onError);
  });
}
