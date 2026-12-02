// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAULT OF OUR OWN DATABASE, FILED AS OURS (workplan 0182 T9, T10; the
 * owner's words of 2026-12-02).
 *
 * A failure's category is read off its words (`classifyFailure`), unless its
 * throw site stated one, and our own database's words are a login's: our
 * database refusing our own role (`28P01`) says *password authentication
 * failed*, which reads `auth_expired`, whose remedy sends the reader to
 * reconnect an account that is fine. What threw it says better, so whatever
 * files a failure asks here first:
 *
 * - a pass's two catches, for the status row and the operator's event
 *   (`runOneDomain` in `packages/orchestration/src/orchestration.ts`, and the
 *   managed worker's `run-delta-sync.ts`);
 * - an item's row (`runDomainSync`, `domain-sync.ts`);
 * - the check's own fault on a data type (`runVerification`,
 *   `verification.ts`, T9).
 *
 * The worker's catch-alls file what they keep as a sentence of ours the same
 * way (`recordTaskFailure` in `apps/worker/src/jobs/what-a-run-leaves.ts`,
 * by `isAFaultOfOurs`, which asks this and our code's own errors besides).
 *
 * And what a failure filed so keeps as its text, our sentence with its
 * reference ({@link textToKeep}): the owner's "3 and 4: yes" of 2026-12-02.
 */

import {
  DOMAIN_CONFIG_KEY,
  faultOnOurSide,
  isCredentialRefusal,
  isOurDatabaseFailing,
  statedFailureCategoryOf,
  type DiscoveryDomain,
  type FailureCategory,
} from '@openmig/shared';
import { failureSideOf } from './failure-side.ts';

/**
 * Whether a thrown value is our own database failing, as `our-database.ts`
 * tells it (`isOurDatabaseFailing`), and not a refusal with our database's
 * error under it: never one that states its category or its side, which a
 * refusal does, nor one written for the person (`CredentialRefusalError`: a
 * closed organisation, a sign-in withdrawn). The same exclusions as the
 * worker's `isAFaultOfOurs` (0182 T6).
 */
export function isOurDatabasesFault(thrown: unknown): boolean {
  if (statedFailureCategoryOf(thrown) !== undefined || failureSideOf(thrown) !== undefined) return false;
  if (isCredentialRefusal(thrown)) return false;
  return isOurDatabaseFailing(thrown);
}

/**
 * The category a failure is filed under, as what threw it says: the one its
 * throw site stated (`statedFailureCategoryOf`), else `fault_on_our_side` for
 * our own database's fault ({@link isOurDatabasesFault}), else `undefined`,
 * and its words decide as before. Handed to `classifyFailure` as `stated`.
 */
export function categoryOfWhatThrew(thrown: unknown): FailureCategory | undefined {
  return statedFailureCategoryOf(thrown) ?? (isOurDatabasesFault(thrown) ? 'fault_on_our_side' : undefined);
}

/**
 * WHAT A FAILURE KEEPS AS ITS TEXT (workplan 0182 T10; the owner's "3 and 4:
 * yes", 2026-12-02).
 *
 * A data type's status row and an item's row keep a failure's text, which the
 * progress strip, the Failures page and a run's log show under its category's
 * remedy. A fault of ours kept its error's own words there, *password
 * authentication failed for user …* or a failed query and its parameters,
 * under the right advice. Filed `fault_on_our_side`, a failure now keeps the
 * sentence every fault on our side is said in (`faultOnOurSide`), with the
 * reference its error is logged under, as the worker's catch-alls keep a run's
 * (T6) and the check says a data type's (T9). Every other failure keeps its own
 * words, a target's or a source's refusal word for word.
 *
 * `ours.doing` completes the sentence, as a gerund ({@link copyingThe}).
 */
export function textToKeep(
  category: FailureCategory | undefined,
  message: string,
  ours: { readonly doing: string; readonly reference: string },
): string {
  return category === 'fault_on_our_side' ? faultOnOurSide(ours.doing, ours.reference) : message;
}

/**
 * What a pass was doing when it failed, as {@link textToKeep} says it: the data
 * type by the name the check's report gives it, `copying the contacts`.
 */
export function copyingThe(domain: DiscoveryDomain): string {
  return `copying the ${DOMAIN_CONFIG_KEY[domain]}`;
}
