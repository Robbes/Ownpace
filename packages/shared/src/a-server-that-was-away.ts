// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHETHER AN ACCOUNT'S SERVER WAS AWAY, TOLD BY WHAT THREW (2026-12-30).
 *
 * A failure's category is read off its words (`classifyFailure`), and a server
 * that is away seldom gives a network's. undici says `fetch failed`, with the
 * code on its cause. A Nextcloud in maintenance answers 503, and what stands in
 * front of a server that is down answers 502 or 504. imapflow says *Connection
 * not available*. All of these read `unknown`: the page said that we did not
 * know what went wrong, the passes were slowed down, and a mail went out after
 * three of them. The owner had decided on 2026-09-08 that a network that does
 * not reach keeps its pace and heals by itself.
 *
 * So this reads the error and the causes under it, the first one that says
 * something deciding:
 *
 *  - an answer's status, wherever our clients put it: away for the gateway's
 *    three (RFC 9110 §15.6.3 to 5: 502, 503, 504) and for Cloudflare's four for
 *    an origin that is down, that takes no connection, that has no route to it
 *    or that does not answer in time (521 to 524). Any other status is a server
 *    that was there;
 *  - IMAP's `UNAVAILABLE` (RFC 5530: *"Temporary failure because a subsystem is
 *    down"*), which a mail server also gives a sign-in it cannot check just now;
 *  - a socket's code, undici's or imapflow's, for a connection that was not
 *    made, was cut off or ran out of time, and a `fetch` that got no answer.
 *
 * Not away: a certificate that did not verify, which somebody has to renew, and
 * our own refusals of a host inside our network and of an answer too large.
 *
 * NOT ASKED OF ONE ITEM'S OWN WRITE. A film that a proxy cuts off after a minute
 * is cut off on every pass while the server is there. This is asked of a pass
 * and of a folder that could not be opened (`networkIfAway` in `@openmig/core`),
 * and an item keeps its own words and its five tries.
 */

import { RemoteRefusal, whatHappened } from './remote-refusal.ts';

/** The statuses that say a server is not there just now, or that the one behind it is not. */
const AWAY_STATUSES: ReadonlySet<number> = new Set([502, 503, 504, 521, 522, 523, 524]);

/** Whether an answer's status is one of those: for a client that has the answer before it is an error. */
export function isAwayStatus(status: number): boolean {
  return AWAY_STATUSES.has(status);
}

/** Where our clients put a status into a message, each after a word that says so: never a bare number, which a name may hold. */
const A_STATUS_IN_WORDS: ReadonlyArray<RegExp> = [
  /\bstatus:? (\d{3})\b/i,
  /\bHTTP(?:\/\d(?:\.\d)?)? (\d{3})\b/,
  /\b(?:answered|returned|refused)(?: \w+){0,3} (\d{3})\b/,
  /\bAPI (\d{3})\b/,
  /\((\d{3})\)[:;]/,
  /: (\d{3}) - /,
];

/** imapflow's codes for a connection that was not made, was closed under a command or ran out of time. */
const AWAY_IN_IMAPFLOW: ReadonlySet<string> = new Set([
  'NoConnection',
  'EConnectionClosed',
  'ClosedAfterConnectTLS',
  'ClosedAfterConnectText',
  'CONNECT_TIMEOUT',
  'GREETING_TIMEOUT',
  'UPGRADE_TIMEOUT',
  'ETIMEOUT',
]);

/** The status one error says it was answered with, on itself or in its own words. */
function statusOf(thrown: unknown): number | undefined {
  const { status, message } = thrown as { readonly status?: unknown; readonly message?: unknown };
  if (typeof status === 'number' && status >= 400 && status <= 599) return status;
  if (typeof message !== 'string') return undefined;
  for (const said of A_STATUS_IN_WORDS) {
    const found = Number(said.exec(message)?.[1]);
    if (found >= 400 && found <= 599) return found;
  }
  return undefined;
}

/** Whether a mail server said that a part of it is down: the response code, on the error or in the words we kept of it. */
function saysUnavailable(thrown: unknown): boolean {
  const { serverResponseCode } = thrown as { readonly serverResponseCode?: unknown };
  if (typeof serverResponseCode === 'string') return serverResponseCode.toUpperCase() === 'UNAVAILABLE';
  return thrown instanceof RemoteRefusal && /\[UNAVAILABLE\]/i.test(thrown.providerWords ?? '');
}

/** Whether what was thrown is an account's server being away. */
export function serverWasAway(thrown: unknown): boolean {
  let at = thrown;
  for (let depth = 0; depth < 6 && typeof at === 'object' && at !== null; depth++) {
    const status = statusOf(at);
    if (status !== undefined) return isAwayStatus(status);
    if (saysUnavailable(at)) return true;
    const { code, name, message } = at as { readonly code?: unknown; readonly name?: unknown; readonly message?: unknown };
    if (typeof code === 'string' && AWAY_IN_IMAPFLOW.has(code)) return true;
    // `AbortSignal.timeout`'s, which has a name and no code.
    if (name === 'TimeoutError') return true;
    const happened = whatHappened(at).kind;
    if (happened === 'unreachable') return true;
    if (happened === 'certificate' || happened === 'insideOurNetwork' || happened === 'tooLarge') return false;
    // undici's word for a request that got no answer, with nothing under it that says more.
    if (message === 'fetch failed') return true;
    at = (at as { readonly cause?: unknown }).cause;
  }
  return false;
}
