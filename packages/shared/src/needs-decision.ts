// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FAILURE THAT IS A DECISION, NOT AN ERROR (found live 2026-09-11).
 *
 * Some items cannot be copied for a reason that will not change by trying
 * again: a Google Form has no bytes to download and the mapping's policy says
 * not to export one; a shortcut points at something else. The connector says
 * so by throwing, because per-item failure isolation is the right shape for
 * "this ONE item is not going" — but the sync loop could not tell that throw
 * from a network error, and treated it as one:
 *
 *   - it counted toward the consecutive-failure tripwire, so a folder holding
 *     25 Google Docs stopped the whole pass with "this is not an item-level
 *     problem" — when it was exactly that;
 *   - it was retried on every pass until `MAX_ITEM_ATTEMPTS`, so the failure
 *     queue said "5 tries" of a policy that answers the same way every time.
 *
 * An error carrying this marker is parked on first sight: recorded with its
 * reason, handed to a person, never retried automatically, and never counted
 * as evidence that the world is broken. It lives in `shared` because the
 * connector that throws it and the loop that reads it are in different
 * packages, and neither may import the other.
 */

/**
 * The property a decision-class error carries.
 *
 * READ IN THE PROCESS THAT THREW, and only there. It is a non-enumerable own
 * property on an Error, so it survives neither `structuredClone` nor
 * `JSON.stringify` — both drop an Error's custom properties anyway — and
 * nothing asks it to: the connector throws and the sync loop's own catch
 * reads, inside one pass. What has to outlive the pass is already durable in
 * the ledger, as the recorded `last_error` and an `attempt_count` parked at
 * the ceiling; this bit is how the loop decides to write that, not a second
 * copy of it.
 *
 * Non-enumerable so it stays out of anything that walks the error's own keys
 * on its way to a log line or a response body.
 */
export const NEEDS_DECISION_MARKER = 'needsDecision' as const;

export interface NeedsDecision {
  readonly [NEEDS_DECISION_MARKER]: true;
}

/** Mark an error as a decision. Returns the same object, typed. */
export function markNeedsDecision<E extends Error>(error: E): E & NeedsDecision {
  Object.defineProperty(error, NEEDS_DECISION_MARKER, {
    value: true,
    enumerable: false,
    configurable: false,
    writable: false,
  });
  return error as E & NeedsDecision;
}

/** `Symbol.for`, so two copies of this module still read each other's marks. */
const SAYS_NOTHING_OF_THE_REST = Symbol.for('ownpace.saysNothingOfTheRest');

/**
 * A failure of some items that says nothing of the others, though nobody has anything to decide (0092 T42): it is tried
 * again as any other, and is not one of those in a row that end the pass. The new account did not say what arrived on one
 * day, say, and a busy day has more than 25 letters.
 */
export function saysNothingOfTheRest<E extends Error>(error: E): E {
  Object.defineProperty(error, SAYS_NOTHING_OF_THE_REST, { value: true, enumerable: false });
  return error;
}

/** Whether `saysNothingOfTheRest` marked this. */
export function isOnlyAboutSome(thrown: unknown): boolean {
  return thrown instanceof Error && SAYS_NOTHING_OF_THE_REST in thrown;
}

/** Whether a thrown value asks for a person rather than a retry. */
export function isDecisionError(error: unknown): error is Error & NeedsDecision {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as Record<string, unknown>)[NEEDS_DECISION_MARKER] === true
  );
}
