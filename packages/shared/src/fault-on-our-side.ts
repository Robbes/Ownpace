// Copyright 2026 The Ownpace authors (Apache-2.0)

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
 *   `apps/worker/src/jobs/what-a-run-leaves.ts`).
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
  return (
    `Something went wrong ${doing} — this is a fault on our side, not something ` +
    `your input caused. Reference ${reference}: mention it when you contact us.`
  );
}
