// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH CAUSES ONLY A PERSON CAN END (the owner's two decisions of 2026-09-08
 * and 2026-12-02; here since 2026-12-23).
 *
 * Three parts of the product ask this of a failure's category: the back-off,
 * which slows a migration that only a person can put right
 * (`@openmig/orchestration/failing-backoff`, where the set stood and is still
 * named); the mail and the digest, which tell that person; and the screens,
 * which must not say *Kept in step* of a data type that has stopped until
 * somebody acts. One answer for the three, so a migration is never slowed for
 * a cause nobody is told of, or told of one that clears by itself.
 */

import type { FailureCategory } from './failure-category.ts';

/**
 * The causes that clear WITHOUT the person doing anything: by themselves, or,
 * for a fault of ours, once we have put it right.
 *
 * Derived from what each category means rather than from a hand-kept list of
 * the others: a category not named here is one whose remedy is a person, and
 * the union is checked against `FAILURE_CATEGORIES` by the guard so a new
 * category cannot be added and silently treated as needing a human — or,
 * worse, as healing itself.
 */
export const SELF_HEALING_CATEGORIES: ReadonlySet<FailureCategory> = new Set([
  // The provider asked us to slow down. It clears in minutes.
  'rate_limited',
  // A daily ceiling is spent. It clears tomorrow, and 0090 T4 already refuses
  // before the lockout rather than after. A destination with no room left is
  // `target_full`, and is not here: only a person clears that.
  'quota_exceeded',
  // The network did not reach. Transient by definition.
  'network',
  // A fault of ours: our own database, or a run's fault we keep as a sentence
  // of ours (workplan 0182 T10). Nothing the person does clears it, and the
  // migration carries on at once when we have put it right; the owner chose
  // the normal pace for it, as for a rate limit (their 3 (a), 2026-12-02).
  'fault_on_our_side',
]);

/** Whether only a person can end this cause: every category the set above does not name. */
export function onlyAPersonEnds(category: FailureCategory): boolean {
  return !SELF_HEALING_CATEGORIES.has(category);
}
