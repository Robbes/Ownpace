// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE OPERATOR HEARS OF AN OWNER'S OWN CLOSE (workplan 0144 T8).
 *
 * Until an owner could close their organisation from the app, every close was
 * the operator's, who then knew which day two steps by hand were due: the
 * members' sign-in accounts removed at the identity provider, and their Google
 * addresses taken off Google's list of test users (Alpha conditions §10,
 * privacy §9). The purge deletes the rows that say who was a member, within
 * the hour at a window of 0, so the subjects go out now, while they can still
 * be read (`organisation_closed`, `packages/shared/src/notifications.ts`).
 *
 * NEVER IN THE CLOSE'S WAY. The organisation is closed when this runs, and
 * its owner has their answer whatever becomes of the mail: a failure is the
 * operator's to read in the log, by the organisation's id. What a lost mail
 * costs is time, not the step: the daily duty removes an account with no
 * membership once it is 30 days old (`idp-strays.sh`), and the box checks'
 * daily summary says on the day that an organisation was erased.
 *
 * At most three a day per organisation, kept in this process like the
 * invitations' (`invitation-mail.ts`): the relay also carries the sign-in
 * codes, and an owner who closes and reopens in turn must not spend them.
 */

import { signInAccountsOf } from '@openmig/managed';
import { log } from '@openmig/shared';
import { tellOperator } from '../../access-notify.ts';
import { createKnockLimiter, type KnockLimiter } from '../../knock-limit.ts';
import { withTenantDb, type getDbPool } from '../../middleware/auth.ts';

/** At most three of these mails a day per organisation. */
export const CLOSURE_MAILS_PER_DAY = { windowMs: 24 * 60 * 60 * 1000, max: 3 } as const;

let perOrganisation: KnockLimiter = createKnockLimiter(CLOSURE_MAILS_PER_DAY);

/** TEST SEAM ONLY: forget every count, so a test drives the real limit from zero. */
export function __forgetClosureMailsForTests(): void {
  perOrganisation = createKnockLimiter(CLOSURE_MAILS_PER_DAY);
}

/** Mail the operator that this organisation's owner closed it. Never throws. */
export async function mailTheOperatorOfAClose(
  pool: ReturnType<typeof getDbPool>,
  tenantId: string,
  close: { readonly windowDays: number; readonly purgeAfter: string },
): Promise<void> {
  try {
    if (!perOrganisation.take(tenantId)) {
      log.warn(`[close] organisation ${tenantId} was closed again today, and the operator was not mailed about it again`);
      return;
    }
    const told = await tellOperator({
      kind: 'organisation_closed',
      organisationId: tenantId,
      windowDays: close.windowDays,
      erasedFrom: close.purgeAfter.slice(0, 10),
      subjects: await withTenantDb(tenantId, pool, (db) => signInAccountsOf(db, tenantId)),
    });
    if (told === 'sent') return;
    log.warn(
      `[close] organisation ${tenantId} was closed by its owner, and the operator was not mailed (${told}). ` +
        "Once it is erased, its members' sign-in accounts and Google addresses are to be removed by hand: " +
        'operator runbook, Tenant offboarding, section 4.',
    );
  } catch (error) {
    log.error(`[close] organisation ${tenantId} was closed by its owner, and the operator could not be mailed:`, error);
  }
}
