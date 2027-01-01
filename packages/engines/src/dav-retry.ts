// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Retry a DAV write while the server is merely busy.
 *
 * Nextcloud's default SQLite is a SINGLE-WRITER database. Under concurrent
 * writes it answers
 *
 *   500 … SQLSTATE[HY000]: General error: 5 database is locked
 *
 * and the lock is transient by nature — it clears the moment the other write
 * commits. Every DAV target writer had its own copy of this retry, all three
 * identical, all three weaker than they needed to be: 3 attempts, a linear
 * 250 ms step, and 5xx only.
 *
 * The seed script's retry was measured against exactly this failure — a stub
 * modelling a single-writer backend served the real Nextcloud lock document to
 * every overlapping write, and 200/200 fixtures landed through 27 locks with 5
 * attempts and doubling backoff plus jitter. This is that, shared, so the
 * product path is no weaker than the test scaffolding that proved it.
 *
 * 423 (WebDAV Locked) and 429 join 5xx: all three mean "come back", not "your
 * request is wrong". Everything else — 401, 403, 412, 415 — returns on the
 * first response, because retrying those only delays the answer. So does 501,
 * the one 5xx that is not "busy": Not Implemented says the server does not do
 * this at all. Cirrux answers an MKCOL for an address book with it, and was
 * asked five times before the writer heard it (workplan 0160). And 507:
 * Insufficient Storage is a destination with no room left, which nothing this
 * writer repeats can change, and which *"MUST NOT be repeated until it is
 * requested by a separate user action"* (RFC 4918 §11.5). Until 2026-12-23 a
 * full account was sent every file five times over. 412 in particular is a
 * precondition doing its job, never something to repeat, and never a success
 * either:
 *
 * - on a create (`If-None-Match: *`) something is already at that href, and
 *   whose it is nothing in a 412 says. The writers ask the server, and adopt
 *   only what it names (workplan 0149 T1);
 * - on a rewrite or a removal (`If-Match`) the copy is no longer the version
 *   we recorded: somebody changed it, and it is theirs (T3).
 *
 * The two PUTs share one case this helper makes: a PUT that landed behind a
 * 5xx, whose retry is then refused with 412. That copy is ours, and
 * `landed-unheard.ts` has it proven. Without a proof it is recorded as
 * adopted, or the rewrite as a conflict, which errs on the safe side: it is
 * never rewritten and never removed. A DELETE that landed the same way reads as
 * already gone, because the HEAD after its 412 finds nothing.
 */

import { aboutThese, wouldNotMakeIt } from '@openmig/shared';

/** The minimum an HTTP response needs for a retry decision. */
export interface RetryableResponse {
  status: number;
}

export interface DavRetryOptions {
  /** Total attempts including the first. */
  readonly attempts?: number;
  /** First backoff step; each subsequent wait doubles it. */
  readonly baseBackoffMs?: number;
  /** Told of every try that ended without a clear answer, the last one too (`landed-unheard.ts`). */
  readonly unheard?: () => void;
}

const DEFAULT_ATTEMPTS = 5;
const DEFAULT_BASE_BACKOFF_MS = 200;

/** True when the status says "busy, try again", as opposed to "no". */
export function isTransientDavStatus(status: number): boolean {
  return (status >= 500 && status !== 501 && status !== 507) || status === 423 || status === 429;
}

/**
 * True when the status does not say what became of the request: whoever answered gave up, and the server behind
 * it may have gone on. A 423 or a 429 is no such answer: nothing was done.
 */
export function saysNeither(status: number): boolean {
  return status >= 500 && isTransientDavStatus(status);
}

/**
 * The error for a collection the server would not make. A status that says
 * "busy" and outlasted every retry says nothing about that one collection;
 * every other is the server's answer about it, and marked as one
 * (`wouldNotMakeIt`), so a pass leaves out the collection and not the rest.
 *
 * Either way the operator's log is told which `names` the words hold.
 */
export function collectionRefused(status: number, message: string, names: ReadonlyArray<string | undefined>): Error {
  const refused = new Error(message);
  return isTransientDavStatus(status) ? aboutThese(refused, names) : wouldNotMakeIt(refused, names);
}

/**
 * Run `send` until it returns a non-transient status or attempts run out.
 *
 * Returns the last response either way — callers already inspect `status` and
 * raise their own domain-specific errors, so throwing here would take that
 * decision away from them.
 */
export async function requestWithDavRetry<R extends RetryableResponse>(
  send: () => Promise<R>,
  options: DavRetryOptions = {},
): Promise<R> {
  const attempts = options.attempts ?? DEFAULT_ATTEMPTS;
  const base = options.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS;

  const heard = async (): Promise<R> => {
    try {
      const answer = await send();
      if (saysNeither(answer.status)) options.unheard?.();
      return answer;
    } catch (err) {
      options.unheard?.();
      throw err;
    }
  };

  let response = await heard();
  for (let attempt = 1; attempt < attempts; attempt++) {
    if (!isTransientDavStatus(response.status)) return response;
    // Jitter so writers that collided do not all wake in the same millisecond
    // and collide again — the difference between backing off and rescheduling
    // the same pile-up.
    await new Promise((resolve) => setTimeout(resolve, base * 2 ** (attempt - 1) + Math.random() * base));
    response = await heard();
  }
  return response;
}
