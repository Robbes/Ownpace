// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A 500 is a BUG, not a refusal — and it must not answer with the bug
 * (workplan 0079).
 *
 * Eleven routes answered `{ error: 'list_failed', reason: String(error) }`.
 * Two things were wrong with that, and the create route's own comment had
 * already said both:
 *
 *  1. **It hands internals to a browser.** `String(error)` on a driver failure
 *     can carry a connection string, a query, a host. That is the reason the
 *     create route stopped doing it (workplan 0068), and eleven other places
 *     went on doing it.
 *  2. **It gives the person nothing to act on.** A stringified error is not a
 *     sentence anyone can use, and it does not connect the red box in front of
 *     them to the stack sitting in the log.
 *
 * The fix for both is the one 0068 T10c asked for and only ever applied to
 * create: a short reference shared by the log line and the response. The
 * message stays safe, and quoting the reference finds the detail. Reference
 * `e133a809` is how the create-route 500 was diagnosed at all — this is that,
 * everywhere.
 *
 * In the one shape every refusal answers (workplan 0182 §3, T3's last group):
 * `error`, the code, and `message`, the sentence with its reference, through
 * the writer's 500 case (`writeFault`), which only this file takes. The
 * reference stays inside the sentence, where the web and a report have
 * always read it, and the log line is as it was.
 */

import type { Response } from 'express';
import { StartingOver } from '@openmig/ledger';
import { START_OVER_STANDS, faultOnOurSide, log, loggableError, newReference, recordAppEvent } from '@openmig/shared';
import { writeFault, writeRefusal } from './write-refusal.ts';

/**
 * Log a fault under a new reference, record it for the operator's log page,
 * and hand back the sentence a person is told of it: the one `serverFault`
 * answers with a 500.
 *
 * Its own function for the doors that answer a fault with another status, or
 * keep what they said on a row the person reads later: the four whose job
 * could not be queued and Start's first pass (`enqueueFailedSentence` in
 * `enqueue-unless-held.ts`; workplan 0006 §Y). One sentence, so a fault reads
 * the same wherever it is said, and its reference finds its log line.
 *
 * `doing` completes both "…failed" in the log and "Something went wrong …" in
 * the sentence, so it reads as a gerund: `'listing connections'`. A fault of
 * one migration names it, `mappingId`, on the log line and in the event, and
 * never in the sentence.
 */
export function faultSentence(
  res: Response,
  code: string,
  doing: string,
  error: unknown,
  mappingId?: string,
): string {
  const ref = newReference();
  const of = mappingId ? ` (mapping ${mappingId})` : '';
  // The shared log reads every error through `loggableError` (workplan 0168);
  // it is read here too, so a log put in its place, as the tests put one,
  // is handed the same.
  log.error(`[api] ${doing} failed${of} [ref ${ref}]:`, loggableError(error));
  // And on the operator's log page (0129 T1), searchable by the same
  // reference: the code as the event, the organisation when the request had
  // one, and never the error's text. Not awaited: `recordAppEvent` never
  // throws, and the answer to the person must not wait on the log.
  const tenantId: unknown = res.locals?.tenantId;
  void recordAppEvent({
    level: 'error',
    event: `api.${code}`,
    reference: ref,
    ...(typeof tenantId === 'string' && tenantId ? { tenantId } : {}),
    ...(mappingId ? { mappingId } : {}),
  });
  // The sentence every fault on our side is said in, the worker's stored
  // faults included (workplan 0182 T6), written for a tester.
  return faultOnOurSide(doing, ref);
}

/** Log the fault with a reference and answer a 500 with a safe sentence carrying it. */
export function serverFault(res: Response, code: string, doing: string, error: unknown): void {
  // No fault: somebody had the migration start over in the moment before this press (workplan 0190 T6). Nothing of it was kept.
  if (error instanceof StartingOver) return void writeRefusal(res, 409, START_OVER_STANDS);
  writeFault(res, { error: code, message: faultSentence(res, code, doing, error) });
}

/**
 * A 500 whose sentence is the fix: the server lacks a setting only its
 * operator can give it (a verifier for tokens, the payment provider's key,
 * half a VIES requester pair). Said as it is, with no reference: there is no
 * log line to look up, and "something went wrong on our side" would replace
 * the only words that say what to do. Each call is named, with its reason, in
 * `every-500-carries-a-reference.unit.test.ts`; a new one is a deliberate edit
 * there.
 */
export function configurationFault(res: Response, code: string, sentence: string): void {
  writeFault(res, { error: code, message: sentence });
}
