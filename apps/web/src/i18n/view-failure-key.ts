// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The same thirteen failure categories, in the migrated person's words (0122 T4).
 *
 * ## Why this is not `FAILURE_KEY`
 *
 * `failure-key.ts` exists so the customer and the operator they phone read the
 * SAME sentence, and that argument is right for those two. It does not extend
 * to a third reader, because those sentences are addressed to somebody who can
 * act: *"On the Connections page, press Reconnect or Replace credentials"*,
 * *"The provider's own message is below"*. The person holding a progress link has no Connections page, no
 * account to reach one with, and no message below — the prose never crosses to
 * them (`viewRowFor` in `@openmig/shared`).
 *
 * Handing them a remedy they cannot perform is worse than saying less: it reads
 * as an instruction, and the only thing it can produce is a phone call that
 * starts with the wrong question.
 *
 * So these say the same FACT and point at the right person. Exhaustive by type,
 * like the map they are not, so a fourteenth category cannot reach this page
 * with nothing to say. A fault of ours (`fault_on_our_side`, 2026-12-02) asks
 * nothing of anybody this reader knows: the fault is ours to put right. A full
 * destination (`target_full`, 2026-12-23) is the one this reader can often act
 * on alone: the account is theirs, and so is what fills it.
 *
 * The two refusals added on 2026-09-17 are the clearest case this file has for
 * existing. `failure.sourceRefused` tells an operator to look at the SOURCE
 * account; this reader has no operator's view of either account, so theirs says
 * which of their two accounts it was and stops — the fact, without an
 * instruction they cannot carry out.
 */

import type { FailureCategory, FailureSide } from '@openmig/shared';
import type { StringKey } from './strings.ts';

export const VIEW_FAILURE_KEY: Record<FailureCategory, StringKey> = {
  auth_expired: 'view.failure.authExpired',
  rate_limited: 'view.failure.rateLimited',
  quota_exceeded: 'view.failure.quotaExceeded',
  policy_refused: 'view.failure.policyRefused',
  too_large: 'view.failure.tooLarge',
  internal_address: 'view.failure.internalAddress',
  fault_on_our_side: 'view.failure.faultOnOurSide',
  source_refused: 'view.failure.sourceRefused',
  target_full: 'view.failure.targetFull',
  target_refused: 'view.failure.targetRefused',
  format_refused: 'view.failure.formatRefused',
  network: 'view.failure.network',
  unknown: 'view.failure.unknown',
};

/**
 * Which side, as this reader thinks of it: their old account and their new one.
 *
 * `failure.side.*` said "the source side" and "the destination side" until the
 * owner's words of 2026-10-18 (now *your old account* and *the destination*),
 * written for the person running the migration. Both accounts here belong to
 * the reader, and telling them WHICH is the single most useful thing on the
 * line.
 */
export const VIEW_SIDE_KEY: Record<FailureSide, StringKey> = {
  source: 'view.failure.side.source',
  target: 'view.failure.side.target',
};
