// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO IS MAILED THAT AN ORGANISATION WAS CLOSED: the operator, of an owner's
 * own close, and the organisation's own people, of every close from a screen.
 *
 * ## The operator hears of an owner's own close (workplan 0144 T8)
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
 *
 * ## The organisation's own people hear of it (workplan 0189 T22, F34)
 *
 * Its active owners and admins, in its language. One of them pressed, and the
 * others have to know while it can still be undone. And from the erasure on
 * nobody can open the app, so what only they can end is in the mail. The
 * operator's close, for somebody who asked, mails them too: the support page
 * printed the sentences for the operator to pass on by hand. `operator.sh
 * close` still does, because it runs beside the service and sends no mail.
 *
 * It says the days as the close promised them, by the close's own function
 * (`erasureTimelineText`), each day in words. As many a day as the operator's,
 * counted apart. It is never in the close's way either: an owner's answer does
 * not wait for it, and the support page's, which says whether it went, waits
 * only so long (`CLOSURE_MAIL_DEADLINE_MS`).
 */

import { eq } from 'drizzle-orm';
import { tenant } from '@openmig/ledger/schema-pg';
import { dayInWords, signInAccountsOf, whomToTell } from '@openmig/managed';
import { erasureTimelineText, log, privacyPolicyUrl } from '@openmig/shared';
import { alphaFrom, appUrl, tell, tellOperator, type TellOutcome } from '../../access-notify.ts';
import type { ClosedAccount } from '../../close-account.ts';
import { createKnockLimiter, type KnockLimiter } from '../../knock-limit.ts';
import { withTenantDb, type getDbPool } from '../../middleware/auth.ts';

/** At most three of these mails a day per organisation. */
export const CLOSURE_MAILS_PER_DAY = { windowMs: 24 * 60 * 60 * 1000, max: 3 } as const;

let perOrganisation: KnockLimiter = createKnockLimiter(CLOSURE_MAILS_PER_DAY);
/** The organisation's own, counted apart: the operator's must not use them up. */
let toTheOrganisation: KnockLimiter = createKnockLimiter(CLOSURE_MAILS_PER_DAY);

/** TEST SEAM ONLY: forget every count, so a test drives the real limit from zero. */
export function __forgetClosureMailsForTests(): void {
  perOrganisation = createKnockLimiter(CLOSURE_MAILS_PER_DAY);
  toTheOrganisation = createKnockLimiter(CLOSURE_MAILS_PER_DAY);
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

/** What became of the organisation's own mail, which the operator's page says. */
export type OrganisationTold =
  | TellOutcome
  /** It has no active owner or admin: nobody ever signed in to it. */
  | 'nobody'
  /** Three went today already. */
  | 'limited';

/**
 * Mail the organisation's own people that it is closed, and say what became of
 * it. `closedBy` is the address of the member who pressed, and absent when the
 * operator closed it. Never throws.
 */
export async function mailTheOrganisationOfItsClose(
  pool: ReturnType<typeof getDbPool>,
  tenantId: string,
  close: ClosedAccount,
  closedBy?: string,
): Promise<OrganisationTold> {
  const told = await tellTheOrganisation(pool, tenantId, close, closedBy).catch((error: unknown): OrganisationTold => {
    log.error(`[close] organisation ${tenantId} was closed, and its own people could not be mailed:`, error);
    return 'failed';
  });
  if (told !== 'sent') log.warn(`[close] organisation ${tenantId} was closed, and its own people were not mailed (${told})`);
  return told;
}

/**
 * How long the support page's close waits for that mail, because its answer
 * says what became of it. The app stops waiting for an answer at thirty
 * seconds, and a mail server that hangs takes two minutes by the mail library's
 * own limit. The operator would then read that nothing answered, of a close
 * that stands.
 */
export const CLOSURE_MAIL_DEADLINE_MS = 15_000;

/**
 * The same mail, for the answer that waits for it: given up on at
 * {@link CLOSURE_MAIL_DEADLINE_MS}, and then `failed`, so that the operator
 * writes them. Giving up does not stop the send (`sendReportMail`): the log
 * says it when the mail went after all, and they heard it twice.
 */
export async function mailTheOrganisationOfItsCloseInTime(
  pool: ReturnType<typeof getDbPool>,
  tenantId: string,
  close: ClosedAccount,
): Promise<OrganisationTold> {
  const telling = mailTheOrganisationOfItsClose(pool, tenantId, close);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<'given up'>((resolve) => {
    timer = setTimeout(() => resolve('given up'), CLOSURE_MAIL_DEADLINE_MS);
  });
  const told = await Promise.race([telling, deadline]);
  clearTimeout(timer);
  if (told !== 'given up') return told;
  const seconds = CLOSURE_MAIL_DEADLINE_MS / 1000;
  log.warn(`[close] organisation ${tenantId}: no word of the mail to its own people within ${seconds} seconds, so the operator was told that it did not go`);
  void telling.then((late) => {
    if (late === 'sent') log.warn(`[close] organisation ${tenantId}: the mail to its own people went after all`);
  });
  return 'failed';
}

async function tellTheOrganisation(
  pool: ReturnType<typeof getDbPool>,
  tenantId: string,
  close: ClosedAccount,
  closedBy: string | undefined,
): Promise<OrganisationTold> {
  const { name, to, locale } = await withTenantDb(tenantId, pool, async (db) => {
    const [organisation] = await db.select({ name: tenant.name }).from(tenant).where(eq(tenant.id, tenantId));
    return { name: organisation?.name, ...(await whomToTell(db, tenantId)) };
  });
  if (name === undefined || to.length === 0) return 'nobody';
  if (!toTheOrganisation.take(tenantId)) return 'limited';
  const day = (at: Date): string => dayInWords(at, locale);
  const purgeAfter = new Date(close.purgeAfter);
  const app = appUrl();
  return tell(
    to,
    locale,
    {
      kind: 'your_organisation_closed',
      organisation: name,
      ...(closedBy === undefined ? {} : { closedBy }),
      windowDays: close.windowDays,
      erasedFrom: day(purgeAfter),
      completes: erasureTimelineText(
        {
          purgeAfter,
          backupsExpireAt: new Date(close.backupsExpireAt),
          windowDays: close.windowDays,
          backupRetentionDays: close.backupRetentionDays,
        },
        locale,
        { alpha: alphaFrom(process.env), day },
      ),
      privacyPolicy: privacyPolicyUrl(locale, process.env),
      access: close.outlivingAccess[locale],
      ...(app === null ? {} : { url: `${app}/tenants` }),
    },
    `closed organisation ${tenantId}`,
  );
}
