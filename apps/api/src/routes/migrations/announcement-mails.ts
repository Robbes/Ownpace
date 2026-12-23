// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * HOW MANY ANNOUNCEMENT MAILS AN ORGANISATION MAY SEND IN A DAY (workplan
 * 0104, 2026-12-23).
 *
 * The announcement of the shares carried by hand (`announceByHandShares`)
 * mails people who have no account here, in the presser's own words, from the
 * address the sign-in codes and the invitations also use. An organisation
 * announces each data type once, to the people it shared with, so fifty a day
 * is more than a family or a small company needs, and it is the most that one
 * organisation can spend of that address's good name.
 *
 * Counted in this process, as the invitation mails are
 * (`routes/tenants/invitation-mail.ts`): a restart forgets the day, which
 * costs at most one more day's number and needs no table.
 */

import type { AnnouncementLimits } from '@openmig/core';
import { createKnockLimiter, type KnockLimiter } from '../../knock-limit.ts';

/** Fifty a day for each organisation, over all its migrations. */
export const ANNOUNCEMENT_MAILS_PER_DAY = { windowMs: 24 * 60 * 60 * 1000, max: 50 } as const;

let perOrganisation: KnockLimiter = createKnockLimiter(ANNOUNCEMENT_MAILS_PER_DAY);

/** TEST SEAM ONLY: forget every count. */
export function __forgetAnnouncementMailsForTests(): void {
  perOrganisation = createKnockLimiter(ANNOUNCEMENT_MAILS_PER_DAY);
}

/** What this organisation may still send. */
export function announcementLimits(tenantId: string): AnnouncementLimits {
  return {
    perDay: ANNOUNCEMENT_MAILS_PER_DAY.max,
    take: (mails) => perOrganisation.take(tenantId, undefined, mails),
  };
}

/** Seconds until the organisation's day starts again; 0 when it has not begun. */
export function announcementsAgainAfterSeconds(tenantId: string): number {
  return perOrganisation.retryAfterSeconds(tenantId);
}
