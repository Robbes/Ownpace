// Copyright 2026 The Ownpace authors (Apache-2.0)

/** The sentence's words around its reference, which {@link referenceInFaultOnOurSide} reads it back between. */
const BEFORE_THE_REFERENCE = ' — this is a fault on our side, not something your input caused. Reference ';
const AFTER_THE_REFERENCE = ': mention it when you contact us.';

/**
 * THE SENTENCE A FAULT ON OUR SIDE IS SAID IN (workplan 0182 T6).
 *
 * One sentence wherever a fault of ours reaches a person, so it reads the same
 * wherever it is said and its reference finds the error in the log and the
 * fault on the operator's log page:
 *
 * - the API's answers to a fault (`faultSentence` in
 *   `apps/api/src/server-fault.ts`, which `serverFault` answers a 500 with);
 * - what the worker stores for a run that failed on our side, which the Check
 *   page and an apply receipt read back (`whatTheRowKeeps` in
 *   `apps/worker/src/jobs/what-a-run-leaves.ts`);
 * - what a data type's or an item's row keeps for a failure filed
 *   `fault_on_our_side` (`textToKeep` in `@openmig/core`, workplan 0182 T10).
 *
 * Written for a tester (the owner, 2026-10-14): what to do with the reference,
 * which is to mention it to us. Where it leads, the log, is ours; the sentence
 * used to send the reader there.
 *
 * `doing` completes "Something went wrong …", so it reads as a gerund:
 * `'listing connections'`. It names what was being done, never a migration or
 * anything the error said.
 */
export function faultOnOurSide(doing: string, reference: string): string {
  return `Something went wrong ${doing}${BEFORE_THE_REFERENCE}${reference}${AFTER_THE_REFERENCE}`;
}

/**
 * The reference a sentence {@link faultOnOurSide} wrote carries, or `undefined`
 * for any other text (workplan 0182 T10). A failure filed `fault_on_our_side`
 * keeps the sentence, and its remedy asks the reader to send it to us with the
 * reference, so a screen that shows the sentence hands the reference on to
 * *Send it to us*. Read only from the sentence whole, never from a provider's
 * text that says *Reference*.
 */
export function referenceInFaultOnOurSide(text: string): string | undefined {
  if (!text.startsWith('Something went wrong ') || !text.endsWith(AFTER_THE_REFERENCE)) return undefined;
  const at = text.lastIndexOf(BEFORE_THE_REFERENCE);
  if (at < 0) return undefined;
  const reference = text.slice(at + BEFORE_THE_REFERENCE.length, text.length - AFTER_THE_REFERENCE.length);
  return /^[0-9a-f]{8}$/.test(reference) ? reference : undefined;
}
