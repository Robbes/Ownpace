// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE MORNING'S MAILS: THE SLOWER CADENCES (workplan 0157 T7, the wiring half),
 * THE GRACE PERIODS THAT END (workplan 0189 T22), THE QUESTION KEEP OR FINISH,
 * AND THE YEAR THAT NOBODY CONFIRMED (terms §8; workplan 0189 T21).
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
 * And it asks whether to keep a migration in which nothing is left to do, or
 * finish it (`the-keep-or-finish-email.ts`), at most once in 30 days. The two
 * other questions go on whatever becomes of this one. It is READ first, because
 * a step down to one look a day is left to its mail for a migration that is in
 * it, and it is SENT last, so that it can say so.
 *
 * And while invoices are made, it says which migrations stop because nobody
 * confirmed them for a year (`the-twelve-months-email.ts`): a month before, a
 * week before, and on the day. The day is recorded before the question above is
 * read, so a migration that stops is asked about in one mail, with its day in
 * it. The stop itself is the month task's (`managed-month-invoices.ts`).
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
 * own audit log; its migrations in which nothing is left to do, when that began
 * and what its owner last answered, which are on that log too; while invoices
 * are made, the latest choice behind each migration that holds a place, its
 * plans ordered and years paid ahead, and the day it stops, which it records
 * there; and, once there is something to say, its active owners and admins and
 * its notification settings.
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
import {
  announceStops,
  readStopped,
  readStops,
  recordAsked,
  recordStopsMailed,
  whomToTell,
  whyNobodyIsInvoiced,
} from '@openmig/managed';
import { createNotifier, log, renderEvent, type NotificationLocale, type NotificationMessage, loggableWords } from '@openmig/shared';
import { notifierFromEnv, smtpTransport } from '@openmig/connectors';
import { leavesAReference } from './what-a-run-leaves.ts';
import type { RunContext } from './run-context.ts';
import { activeOrganisations, openTaskPools } from './task-pools.ts';
import { graceMail, gracePeriodsToSay, recordGraceSaid } from './the-grace-that-ends-email.ts';
import {
  keepOrFinishMail,
  questionThisMorning,
  steppedToDaily,
  type AskedEachMonth,
  type QuestionThisMorning,
} from './the-keep-or-finish-email.ts';
import { claimSlowerSteps } from './the-slower-cadence-email.ts';
import { mailsOwed, mailsOwedAfter, stoppedMail, stopsMail } from './the-twelve-months-email.ts';

/** What one organisation's morning came to, for the run's summary. */
export type CadenceAnswer =
  /** On Free, outside the alpha: one pass a day whatever the cadence. */
  | 'free_pace'
  /** Nothing stepped down since it was last said. */
  | 'none'
  /** Claimed, and all of it left to the question keep or finish, whose mail goes the same morning. */
  | 'in_the_question'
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
 *
 * `asking`: the migrations the question keep or finish goes out about this
 * morning. A step of theirs to once a day is claimed here and said there, so
 * that nobody gets two mails about one migration at once.
 */
export async function cadenceOfOrganisation(
  pool: Pool,
  organisation: string,
  now: Date,
  send: CadenceSend | undefined,
  asking: ReadonlySet<string> = new Set(),
): Promise<CadenceAnswer> {
  const claim = await withTenant(pool, organisation, (db) => claimSlowerSteps(db, organisation, now));
  if (claim.kind !== 'claimed') return claim.kind;
  if (!send) return 'no_channel';
  const migrations = claim.migrations.filter((m) => !(m.step === 'daily' && asking.has(m.mapping.id)));
  if (migrations.length === 0) return 'in_the_question';
  const { to, locale } = await withTenant(pool, organisation, (db) => whomToTell(db, organisation));
  if (to.length === 0) return 'no_recipients';
  await send(to, locale, renderEvent({ kind: 'looking_less_often', migrations }, locale));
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

/** What one organisation's question keep or finish came to, for the run's summary. */
export type KeepAnswer = Exclude<QuestionThisMorning['kind'], 'ask'> | 'sent' | 'no_channel' | 'no_recipients';

/**
 * Whether the question goes out to one organisation this morning, and about
 * which of its migrations, in its own scope. Exported so the tests run it on a
 * database of their own.
 */
export async function questionOfOrganisation(pool: Pool, organisation: string, now: Date): Promise<QuestionThisMorning> {
  return withTenant(pool, organisation, (db) => questionThisMorning(db, organisation, now));
}

/**
 * The question sent to one organisation, in one mail, and recorded once it has
 * gone. `send` is absent where no channel is configured: it then stands in the
 * app alone, and stays to be sent.
 */
export async function askOrganisation(
  pool: Pool,
  organisation: string,
  questions: readonly AskedEachMonth[],
  now: Date,
  send: CadenceSend | undefined,
): Promise<KeepAnswer> {
  if (!send) return 'no_channel';
  const ids = questions.map((one) => one.mappingId);
  const { to, locale, nowDaily } = await withTenant(pool, organisation, async (db) => ({
    ...(await whomToTell(db, organisation)),
    nowDaily: await steppedToDaily(db, organisation, ids, now),
  }));
  if (to.length === 0) return 'no_recipients';
  await send(to, locale, keepOrFinishMail(questions, nowDaily, locale));
  await withTenant(pool, organisation, (db) => recordAsked(db, organisation, ids));
  return 'sent';
}

/** What a mail about a year nobody confirmed came to for one organisation, before its stop or after it. */
export type YearAnswer = 'none' | 'sent' | 'no_channel' | 'no_recipients';

/**
 * The mails before a stop to one organisation, one for each day something
 * stops on, each recorded once it has gone. `send` is absent where no channel is
 * configured: the day then stands in the app alone.
 */
export async function stopsOfOrganisation(
  pool: Pool,
  organisation: string,
  now: Date,
  send: CadenceSend | undefined,
): Promise<YearAnswer> {
  const owed = mailsOwed(await withTenant(pool, organisation, (db) => readStops(db, organisation, now)), now);
  if (owed.length === 0) return 'none';
  if (!send) return 'no_channel';
  const { to, locale } = await withTenant(pool, organisation, (db) => whomToTell(db, organisation));
  if (to.length === 0) return 'no_recipients';
  for (const mail of owed) {
    await send(to, locale, stopsMail(mail, locale));
    await withTenant(pool, organisation, (db) => recordStopsMailed(db, organisation, mail.stops, mail.mail));
  }
  return 'sent';
}

/** The mails to one organisation once its migrations stopped, one for each day they stopped on, each recorded once it has gone. */
export async function stoppedOfOrganisation(
  pool: Pool,
  organisation: string,
  send: CadenceSend | undefined,
): Promise<YearAnswer> {
  const owed = mailsOwedAfter(await withTenant(pool, organisation, (db) => readStopped(db, organisation)));
  if (owed.length === 0) return 'none';
  if (!send) return 'no_channel';
  const { to, locale } = await withTenant(pool, organisation, (db) => whomToTell(db, organisation));
  if (to.length === 0) return 'no_recipients';
  for (const stopped of owed) {
    await send(to, locale, stoppedMail(stopped, locale));
    await withTenant(pool, organisation, (db) => recordStopsMailed(db, organisation, stopped, 'stopped'));
  }
  return 'sent';
}

/**
 * What a morning came to, over every organisation: its slower cadences, its
 * grace periods that end, its question, and, while invoices are made, the
 * mails about a year nobody confirmed.
 */
export type Morning = Record<CadenceAnswer | 'failed', number> & {
  readonly tenants: number;
  readonly grace: Readonly<Record<GraceAnswer | 'failed', number>>;
  readonly keep: Readonly<Record<KeepAnswer | 'failed', number>>;
  readonly stops: Readonly<Record<YearAnswer | 'failed', number>>;
  readonly stopped: Readonly<Record<YearAnswer | 'failed', number>>;
};

/**
 * Every organisation's morning, each thing asked and answered on its own. One
 * that cannot be read, or whose mail is refused, is said and passed: it keeps
 * neither the others nor the next organisation from an answer (hard rule 9).
 * Exported so the tests run it on a database of their own.
 *
 * `invoicing`: whether this month is invoiced (`whyNobodyIsInvoiced`). While it
 * is not, nothing is said of a year nobody confirmed: there is no bill.
 */
export async function theMorning(
  pool: Pool,
  organisations: readonly string[],
  now: Date,
  send: CadenceSend | undefined,
  invoicing = false,
): Promise<Morning> {
  const counts: Record<CadenceAnswer | 'failed', number> = {
    free_pace: 0,
    none: 0,
    in_the_question: 0,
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
  const keep: Record<KeepAnswer | 'failed', number> = {
    none: 0,
    asked_lately: 0,
    held: 0,
    sent: 0,
    no_channel: 0,
    no_recipients: 0,
    failed: 0,
  };
  const stops: Record<YearAnswer | 'failed', number> = { none: 0, sent: 0, no_channel: 0, no_recipients: 0, failed: 0 };
  const stopped: Record<YearAnswer | 'failed', number> = { none: 0, sent: 0, no_channel: 0, no_recipients: 0, failed: 0 };
  /** Said by the organisation's id, for whoever runs this deployment, and passed. */
  const couldNotAsk = (organisation: string, err: unknown): void => {
    keep.failed++;
    log.error(
      `[cadence-email] organisation ${organisation}: whether to keep a migration with nothing left to do could not be read or asked:`,
      loggableWords(err),
    );
  };
  for (const organisation of organisations) {
    // The day first: from then on the question carries it, and its mail is below.
    let dayKnown = false;
    if (invoicing) {
      try {
        await withTenant(pool, organisation, (db) => announceStops(db, organisation, now));
        dayKnown = true;
      } catch (err) {
        stops.failed++;
        log.error(
          `[cadence-email] organisation ${organisation}: which migrations stop because nobody confirmed them could not be read or recorded:`,
          loggableWords(err),
        );
      }
    }
    // Read first, because the slower cadence leaves a step to its mail.
    let question: QuestionThisMorning | undefined;
    try {
      question = await questionOfOrganisation(pool, organisation, now);
    } catch (err) {
      couldNotAsk(organisation, err);
    }
    const asked = question?.kind === 'ask' ? question.questions : [];
    try {
      // Each organisation as itself, on the tenant pool.
      counts[await cadenceOfOrganisation(pool, organisation, now, send, new Set(asked.map((one) => one.mappingId)))]++;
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
    if (question !== undefined && question.kind !== 'ask') keep[question.kind]++;
    if (question?.kind === 'ask') {
      try {
        const answer = await askOrganisation(pool, organisation, question.questions, now, send);
        keep[answer]++;
        // Terms §8 promise that it is asked, and this morning nobody was.
        if (answer !== 'sent') {
          log.warn(
            `[cadence-email] organisation ${organisation}: a migration has nothing left to do, and nobody was mailed about it (${answer})`,
          );
        }
      } catch (err) {
        couldNotAsk(organisation, err);
      }
    }
    if (!dayKnown) continue;
    for (const [counted, what, tell] of [
      [stops, 'a migration stops because nobody confirmed it for a year', () => stopsOfOrganisation(pool, organisation, now, send)],
      [stopped, 'a migration stopped because nobody confirmed it for a year', () => stoppedOfOrganisation(pool, organisation, send)],
    ] as const) {
      try {
        const answer = await tell();
        counted[answer]++;
        if (answer === 'no_channel' || answer === 'no_recipients') {
          log.warn(`[cadence-email] organisation ${organisation}: ${what}, and nobody was mailed (${answer})`);
        }
      } catch (err) {
        counted.failed++;
        log.error(
          `[cadence-email] organisation ${organisation}: which migrations stop, or stopped, unconfirmed could not be read or said:`,
          loggableWords(err),
        );
      }
    }
  }
  return { tenants: organisations.length, ...counts, grace, keep, stops, stopped };
}

/**
 * Whether this month is invoiced, as the month task reads it. A value that is
 * not a month is that task's to refuse, every hour and loudly; here it is said
 * and read as *no*, so that the morning's other mails go.
 */
function thisMonthIsInvoiced(now: Date): boolean {
  try {
    return whyNobodyIsInvoiced(process.env.OWNPACE_BILLING_FROM, process.env.OWNPACE_STAGE, now) === null;
  } catch (err) {
    log.error('[cadence-email] nothing is said of a year nobody confirmed:', loggableWords(err));
    return false;
  }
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
          'and a grace period that ends, or a migration with nothing left to do, stays to be said.',
      );
    }

    // The one question across organisations.
    const organisations = await activeOrganisations();
    const now = new Date();
    const result = await theMorning(pools.tenant, organisations, now, send, thisMonthIsInvoiced(now));
    log.info('[cadence-email]', result);
    return result;
  },
);
