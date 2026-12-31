// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE CATEGORY OF A FAILURE THAT IS AN ACCOUNT'S, NOT ONE ITEM'S (2026-12-30;
 * workplan 0030 T2).
 *
 * A pass that failed, or a folder it could not open, is the account's failure,
 * and when the account's server is away it is the network's: nothing refused
 * anything, the passes keep their pace, and it is over when the server is back
 * (`serverWasAway`, which says what counts and why the words do not tell).
 *
 * One item is another matter. A film that a proxy cuts off after a minute is cut
 * off on every pass while its server is there, so an item is filed by its own
 * words (`categoryOfWhatThrew`), and waits for a person after five tries.
 */

import { classifyFailure, serverWasAway, type FailureCategory } from '@openmig/shared';
import { failureSideOf } from './failure-side.ts';
import { categoryOfWhatThrew } from './our-database-fault.ts';

/**
 * What its words read as when they say nothing of a server that is away, or say
 * it as a refusal: *Google refused the token request (503)*. Anything narrower
 * stands: a 503 that asks for less is `rate_limited`.
 */
const SAYS_NOTHING_OF_IT: ReadonlySet<FailureCategory> = new Set(['unknown', 'source_refused', 'target_refused']);

/** `network` where the account's server was away and the words say nothing narrower, else `undefined`. */
export function networkIfAway(thrown: unknown): FailureCategory | undefined {
  if (!serverWasAway(thrown)) return undefined;
  const words = thrown instanceof Error ? thrown.message : String(thrown);
  return SAYS_NOTHING_OF_IT.has(classifyFailure(words, failureSideOf(thrown))) ? 'network' : undefined;
}

/**
 * The category a pass or a folder is filed under, as what threw it says: what
 * `categoryOfWhatThrew` says of it, else {@link networkIfAway}, else `undefined`,
 * and its words decide. Handed to `classifyFailure` as `stated`.
 */
export function categoryOfAnAccountsFailure(thrown: unknown): FailureCategory | undefined {
  return categoryOfWhatThrew(thrown) ?? networkIfAway(thrown);
}
