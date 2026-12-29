// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE MORNING'S MAILS: THE SLOWER CADENCES (workplan 0157 T7, the wiring half),
 * AND THE GRACE PERIODS THAT END (workplan 0189 T22).
 *
 * Every morning each active organisation is asked which of its migrations on
 * *Automatic* stepped down since it was last told, and is told in one mail:
 * *"Everything is in step, so we now look for changes less often"*, each
 * migration by its name and its person, now every 6 hours or once a day, and
 * how to choose more often. What is said, and once, lives in
 * `the-slower-cadence-email.ts`: Free's pace, whose step went down, the claim
 * that says each step once, and to whom. It is tested there against a real
 * database. THIS FILE IS ONLY THE WIRING: the list, each organisation's
 * scopes, the mail and the schedule.
 *
 * The same run asks each of them which of its migrations stop copying by
 * themselves before tomorrow is over, because a grace period ends and nobody
 * chose, and mails each once (`the-grace-that-ends-email.ts`). It is another
 * mail and another question: a failure of one never keeps an organisation from
 * the other. It stands here because this is the one job that asks every
 * organisation something each morning and always sends what it finds. The
 * summary, half an hour later, comes daily, weekly or not at all, as each
 * organisation chose.
 *
 * WHY IT CROSSES ORGANISATIONS, AND WHAT IT READS OF EACH (as workplan 0138 T2
 * split the digest). One question spans organisations: which ones are active.
 * `activeOrganisations` (task-pools.ts) answers it with ids, and nothing more.
 * Everything else is one organisation's, read and written in its own scope on
 * the tenant pool, `app_user`, under row security (`openTaskPools`): the tier
 * its month bills, its migrations on the automatic cadence with their data
 * types, last visit and person, the steps already said, which it claims and
 * clears; its migrations that still copy after a switch, with their data types
 * and person, a hold on it, and what was said of them, which it records on its
 * own audit log; and, once there is something to say, its active owners and
 * admins and its notification settings.
 *
 * Its pools are opened in its run and ended in `afterwards`, after a failure
 * is on the operator's log page, whose sink is on the tenant pool: a daily job
 * holds no pool between runs.
 */

// The rule for a host a tenant gives us, on before this run connects anywhere (0136 T1).
import './refuse-internal-addresses.ts';
import { z } from 'zod';
import type { Pool } from 'pg';
import { withTenant } from '@openmig/ledger';
import { whomToTell } from '@openmig/managed';
import { createNotifier, log, renderEvent, type NotificationLocale, type NotificationMessage, loggableWords } from '@openmig/shared';
import { notifierFromEnv, smtpTransport } from '@openmig/connectors';
import { leavesAReference } from './what-a-run-leaves.ts';
import type { RunContext } from './run-context.ts';
import { activeOrganisations, openTaskPools } from './task-pools.ts';
import { graceMail, gracePeriodsToSay, recordGraceSaid } from './the-grace-that-ends-email.ts';
import { claimSlowerSteps } from './the-slower-cadence-email.ts';

/** What one organisation's morning came to, for the run's summary. */
export type CadenceAnswer =
  /** On Free, outside the alpha: one pass a day whatever the cadence. */
  | 'free_pace'
  /** Nothing stepped down since it was last said. */
  | 'none'
  /** Claimed, and sent. */
  | 'sent'
  /** Claimed, and no channel is configured to send it on. */
  | 'no_channel'
  /** Claimed, and the organisation has no active owner or admin to send it to. */
  | 'no_recipients';

/** Sends one message. */
export type CadenceSend = (to: readonly string[], locale: NotificationLocale, message: NotificationMessage) => Promise<void>;

/**
 * One organisation's half: the claim in its own scope, and, once that has
 * committed, whom to tell in a second, then the mail. Exported so the tests
 * run it on a database of their own. `send` is absent where no channel is
 * configured: the steps are claimed all the same, as the first-copy email's
 * are, so a channel switched on later does not tell anyone then about today.
 */
export async function cadenceOfOrganisation(
  pool: Pool,
  organisation: string,
  now: Date,
  send: CadenceSend | undefined,
): Promise<CadenceAnswer> {
  const claim = await withTenant(pool, organisation, (db) => claimSlowerSteps(db, organisation, now));
  if (claim.kind !== 'claimed') return claim.kind;
  if (!send) return 'no_channel';
  const { to, locale } = await withTenant(pool, organisation, (db) => whomToTell(db, organisation));
  if (to.length === 0) return 'no_recipients';
  await send(to, locale, renderEvent({ kind: 'looking_less_often', migrations: claim.migrations }, locale));
  return 'sent';
}

/** What one organisation's grace periods that end came to, for the run's summary. */
export type GraceAnswer =
  /** No migration stops copying before tomorrow is over, or each was told. */
  | 'none'
  /** Something does, and a hold is on: nothing is copied, and nobody is told. */
  | 'held'
  | 'sent'
  /** No channel is configured to send it on. */
  | 'no_channel'
  /** The organisation has no active owner or admin to send it to. */
  | 'no_recipients';

/**
 * One organisation's grace periods that end: what there is to say in its own
 * scope, then whom to tell, then a mail for each migration, recorded once it
 * has gone. Exported so the tests run it on a database of their own. `send` is
 * absent where no channel is configured, and then it stays to be said.
 */
export async function graceOfOrganisation(
  pool: Pool,
  organisation: string,
  now: Date,
  send: CadenceSend | undefined,
): Promise<GraceAnswer> {
  const { toSay, held } = await withTenant(pool, organisation, (db) => gracePeriodsToSay(db, organisation, now));
  if (toSay.length === 0) return 'none';
  if (held) return 'held';
  if (!send) return 'no_channel';
  const { to, locale } = await withTenant(pool, organisation, (db) => whomToTell(db, organisation));
  if (to.length === 0) return 'no_recipients';
  for (const one of toSay) {
    await send(to, locale, graceMail(one, now, locale));
    await withTenant(pool, organisation, (db) => recordGraceSaid(db, organisation, one));
  }
  return 'sent';
}

/** What a morning came to, over every organisation: its slower cadences, and its grace periods that end. */
export type Morning = Record<CadenceAnswer | 'failed', number> & {
  readonly tenants: number;
  readonly grace: Readonly<Record<GraceAnswer | 'failed', number>>;
};

/**
 * Every organisation's morning: both questions, each asked and answered on its
 * own. One that cannot be read, or whose mail is refused, is said and passed:
 * it keeps neither the other question nor the next organisation from an answer
 * (hard rule 9). Exported so the tests run it on a database of their own.
 */
export async function theMorning(
  pool: Pool,
  organisations: readonly string[],
  now: Date,
  send: CadenceSend | undefined,
): Promise<Morning> {
  const counts: Record<CadenceAnswer | 'failed', number> = {
    free_pace: 0,
    none: 0,
    sent: 0,
    no_channel: 0,
    no_recipients: 0,
    failed: 0,
  };
  const grace: Record<GraceAnswer | 'failed', number> = {
    none: 0,
    held: 0,
    sent: 0,
    no_channel: 0,
    no_recipients: 0,
    failed: 0,
  };
  for (const organisation of organisations) {
    try {
      // Each organisation as itself, on the tenant pool.
      counts[await cadenceOfOrganisation(pool, organisation, now, send)]++;
    } catch (err) {
      counts.failed++;
      log.error(
        `[cadence-email] organisation ${organisation}: its slower cadences could not be read, claimed or sent:`,
        loggableWords(err),
      );
    }
    try {
      const answer = await graceOfOrganisation(pool, organisation, now, send);
      grace[answer]++;
      // Its copying stops soon and nobody was told: by the organisation's id,
      // for whoever runs this deployment.
      if (answer !== 'none' && answer !== 'sent') {
        log.warn(`[cadence-email] organisation ${organisation}: a grace period ends, and nobody was mailed (${answer})`);
      }
    } catch (err) {
      grace.failed++;
      log.error(
        `[cadence-email] organisation ${organisation}: the grace periods that end could not be read or said:`,
        loggableWords(err),
      );
    }
  }
  return { tenants: organisations.length, ...counts, grace };
}

/**
 * What a run of this schedule reads of its payload: nothing (ADR-0054;
 * workplan 0167 T6). Its schedule hands it an empty one (`worker.ts`); until
 * alpha.18, Trigger.dev handed it a `ScheduledTaskPayload`, which no run read.
 */
export const CadenceEmailJobSchema = z.strictObject({});

/**
 * This task's run, as the pg-boss worker serves it (ADR-0054; workplan 0167
 * T6), with the context `run-context.ts` describes.
 */
export const managedCadenceEmailRun = leavesAReference(
  'managed-cadence-email',
  async (_payload: unknown, _context: RunContext, afterwards) => {
    // This run's pools (0138 T1, T2): the tenant pool on APP_DATABASE_URL,
    // app_user, under row security, and the audit key's pool of one. Opened
    // first, so even the list's refusal reaches the log page, and ended once
    // the run is over, after its failure is recorded.
    const pools = openTaskPools();
    afterwards(() => pools.end());
    const channel = notifierFromEnv(process.env, (m) => log.warn(m));
    let send: CadenceSend | undefined;
    if (channel.config.enabled) {
      const from = channel.config.settings.from;
      // ONE transport for the whole run, as the digest's: each organisation
      // gets its own envelope, recipients and language.
      const transport = smtpTransport(channel.config.smtp);
      send = (to, locale, message) => createNotifier(transport, { from, to, locale }).notify(message);
    } else {
      // Said every morning, as the digest says it: an operator who believes
      // these are sent when no SMTP is configured is who rule 9 protects.
      log.warn(
        `[cadence-email] not sending: ${channel.config.reason}. Each step is claimed all the same, ` +
          'and a grace period that ends stays to be said.',
      );
    }

    // The one question across organisations.
    const organisations = await activeOrganisations();
    const result = await theMorning(pools.tenant, organisations, new Date(), send);
    log.info('[cadence-email]', result);
    return result;
  },
);
