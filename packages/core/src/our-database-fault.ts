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
 */

import {
  isCredentialRefusal,
  isOurDatabaseFailing,
  statedFailureCategoryOf,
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
