// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PROVIDER REFUSED THIS SERVICE'S OWN APPLICATION (2026-12-30).
 *
 * An account connected with a button brings no application of its own: it uses
 * the service's (ADR-0041). When the provider no longer accepts that one, every
 * such account fails at once and none of them is at fault.
 * `packages/connectors/src/token-refusal.ts` tells it apart from a sign-in that
 * ended, and throws this, which also states its category (`fault_on_our_side`,
 * `stated-failure-category.ts`).
 *
 * The category decides who is told and how often a migration is tried. This
 * class decides one thing more: a pass is not run again after five seconds, as
 * it is for another fault of ours, because the provider's answer is the same
 * then (`what-a-run-leaves.ts` in the worker).
 *
 * In `shared`, since the connector that throws it and the worker that reads it
 * are in different packages. Told by its name, as the runner tells its own
 * verdicts, so two copies of this module still know each other's.
 */
const NAME = 'OurApplicationRefused';

export class OurApplicationRefused extends Error {
  override name = NAME;
}

/** How far along a `cause` chain it is looked for, as a stated category is. */
const CAUSE_DEPTH = 8;

/** Whether this is a provider refusing our own application, itself or as the cause of what was thrown. */
export function isOurApplicationRefused(thrown: unknown): boolean {
  let current: unknown = thrown;
  for (let depth = 0; depth < CAUSE_DEPTH && current instanceof Error; depth += 1) {
    if (current.name === NAME) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
