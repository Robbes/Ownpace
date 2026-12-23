// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL SERVER'S ANSWERS, HELD TO WHAT THEY MAY TAKE (workplan 0136,
 * 2026-12-23).
 *
 * `tenantFetch` holds the answers of a DAV or JMAP server to the allowance of
 * the work under way (`@openmig/shared/what-an-answer-may-take`). imapflow
 * opens its own socket, so its connection is held here, in the same words:
 * closed when the work is ended, and, where bytes are counted, when they are
 * used up.
 *
 * imapflow's own limits hold ONE answer, and stand at 1 GB, which is right for
 * a pass that reads whole messages. A Test reads none: names of folders, and
 * the sizes of messages. So a counted connection gets small ones, and the count
 * holds all its answers together, however many short lines they are.
 */

import type { ImapFlow, ImapFlowOptions } from 'imapflow';
import { AnswerTooLarge, type Allowance } from '@openmig/shared/what-an-answer-may-take';

const MB = 1024 * 1024;

/** One line or one literal of an answer, and one answer whole. */
const ONE_PIECE = MB;
const ONE_ANSWER = 2 * MB;

/** How often the bytes are counted, from imapflow's own counter. */
const COUNT_EVERY_MS = 100;

/** imapflow's codes for an answer past one of its limits. */
const PAST_A_LIMIT: ReadonlySet<unknown> = new Set([
  'LineTooLarge',
  'LiteralTooLarge',
  'ResponseTooLarge',
  'TooManyTokens',
]);

/** imapflow's options for a connection within this allowance: none of them where bytes are not counted. */
export function imapLimitsWithin(
  allowance: Allowance | undefined,
): Pick<
  ImapFlowOptions,
  'maxLineLength' | 'maxLiteralSize' | 'maxResponseSize' | 'maxResponseTokens' | 'disableCompression'
> {
  if (!allowance?.counts) return {};
  return {
    maxLineLength: ONE_PIECE,
    maxLiteralSize: ONE_PIECE,
    maxResponseSize: ONE_ANSWER,
    maxResponseTokens: 20_000,
    // Counted as it comes off the socket, so not as something larger packed small.
    disableCompression: true,
  };
}

/** Why a connection was closed, for the ones closed here. */
const closedFor = new WeakMap<ImapFlow, Error>();

/**
 * Why this connection ended, when it ended for its allowance. imapflow refuses
 * what was under way with *Connection not available*, or with its own words for
 * the limit that was passed, and neither says anything to the person who
 * pressed Test.
 */
export function endedForItsAllowance(client: ImapFlow, failure: unknown): Error | undefined {
  if (PAST_A_LIMIT.has((failure as { readonly code?: unknown } | null)?.code)) return new AnswerTooLarge(ONE_ANSWER);
  return closedFor.get(client);
}

/** Hold a connection to the allowance, from before it is opened until it is closed. */
export function heldToItsAllowance(client: ImapFlow, allowance: Allowance): void {
  const close = (why: Error): void => {
    if (!closedFor.has(client)) closedFor.set(client, why);
    client.close();
  };
  const ended = (): void => close(allowance.signal.reason as Error);

  let taken = 0;
  const count = (): void => {
    const more = client.stats().received - taken;
    try {
      allowance.take(more);
      taken += more;
    } catch (why) {
      allowance.giveBack(taken);
      close(why as Error);
    }
  };
  const counting = allowance.counts ? setInterval(count, COUNT_EVERY_MS) : undefined;
  counting?.unref();

  allowance.signal.addEventListener('abort', ended);
  client.once('close', () => {
    clearInterval(counting);
    allowance.signal.removeEventListener('abort', ended);
  });
  // Past a limit with nothing under way: what is asked next is told why.
  client.on('error', (error: unknown) => {
    const why = endedForItsAllowance(client, error);
    if (why !== undefined && !closedFor.has(client)) closedFor.set(client, why);
  });
}
