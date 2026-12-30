// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * KEEP IT, OR FINISH IT? BY MAIL, ONCE A MONTH (terms §8; workplan 0189 T21;
 * the owner, 2026-12-30: *"Ja, bouw de twee beloften uit paragraaf 8"*).
 *
 * On which migrations the question stands, and what *Keep* gives, is the
 * managed edition's rule (`keep-or-finish.ts` in `@openmig/managed`), which the
 * screens read too. This is one organisation's half of the morning job
 * (`managed-cadence-email.ts`, which opens the scopes, asks whom to tell, and
 * sends), in that organisation's own scope:
 *
 * 1. **One mail, with every migration the question stands on.** Not one each:
 *    a family's migrations finish days apart, and a mail for each would be a
 *    mail every few days.
 * 2. **Once in 30 days while it stands.** The month is the organisation's and
 *    not a migration's: one that joins a week after the mail waits for the
 *    next, and stands in the app meanwhile. When it last went is read off the
 *    organisation's own audit log (`KEEP_OR_FINISH_ASKED`), where each
 *    migration that was in it has a line.
 * 3. **Owed until it went.** The record is written after the send, so a mail
 *    the server refused goes the next morning. With no channel, or nobody to
 *    send to, nothing is recorded: the question stands in the app all the same.
 * 4. **Not while a hold is on**, for everybody or for this organisation. The
 *    mail says that nothing changes without an answer, and under a hold nothing
 *    is copied.
 *
 * A STEP TO ONCE A DAY IS SAID HERE, not in a mail beside it. On *Automatic* a
 * migration nobody opened steps down to one look a day after 30 days in step
 * (0157 T7), which is the morning this question first stands. Two mails about
 * one migration would then arrive together, so the cadence's mail leaves such a
 * step to this one (`cadenceOfOrganisation`), which finds it by its claim.
 */

import { and, eq, inArray } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger';
import {
  ASKED_AFTER_DAYS,
  dayInWords,
  lastAskedByMail,
  readKeepOrFinish,
  readOpenPause,
  readOrganisationHold,
  tierNameIn,
  type KeepOrFinish,
} from '@openmig/managed';
import { migrationCadenceSaid } from '@openmig/managed/schema-managed';
import {
  renderEvent,
  type NothingLeft,
  type NotificationEvent,
  type NotificationLocale,
  type NotificationMessage,
} from '@openmig/shared';
import { whereTheAppIs } from './where-the-app-is.ts';

/** What this mail asks about: nothing is left to do, and no day is on it. One with a day has mails of its own (`the-twelve-months-email.ts`). */
export type AskedEachMonth = KeepOrFinish & { readonly why: NothingLeft };
const askedEachMonth = (one: KeepOrFinish): one is AskedEachMonth => one.why !== 'a_year' && one.stopsFrom === undefined;

/** What one organisation is to be asked this morning. */
export type QuestionThisMorning =
  /** The question stands on none of its migrations. */
  | { readonly kind: 'none' }
  /** It stands, and it went out less than 30 days ago. */
  | { readonly kind: 'asked_lately' }
  /** It stands, and a hold is on. */
  | { readonly kind: 'held' }
  | { readonly kind: 'ask'; readonly questions: readonly AskedEachMonth[] };

/** Whole days between two mornings, by their day in UTC: the job runs a few seconds earlier or later each time. */
const daysBetween = (from: Date, to: Date): number =>
  (Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()) -
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) /
  (24 * 60 * 60_000);

/** Which questions go out by mail this morning, in the organisation's own scope. */
export async function questionThisMorning(
  db: PgDatabase,
  tenantId: string,
  now: Date,
  stage: string | undefined = process.env.OWNPACE_STAGE,
): Promise<QuestionThisMorning> {
  const questions = (await readKeepOrFinish(db, tenantId, now, stage)).filter(askedEachMonth);
  if (questions.length === 0) return { kind: 'none' };
  const last = await lastAskedByMail(db, tenantId);
  if (last !== null && daysBetween(last, now) < ASKED_AFTER_DAYS) return { kind: 'asked_lately' };
  if ((await readOpenPause(db)) !== null || (await readOrganisationHold(db, tenantId)) !== null) return { kind: 'held' };
  return { kind: 'ask', questions };
}

/** Which of these stepped down to one look a day this morning, by the claim the cadence made of it. */
export async function steppedToDaily(
  db: PgDatabase,
  tenantId: string,
  mappingIds: readonly string[],
  now: Date,
): Promise<ReadonlySet<string>> {
  const rows = await db
    .select({ mappingId: migrationCadenceSaid.mappingId })
    .from(migrationCadenceSaid)
    .where(
      and(
        eq(migrationCadenceSaid.tenantId, tenantId),
        eq(migrationCadenceSaid.step, 'daily'),
        eq(migrationCadenceSaid.saidAt, now),
        inArray(migrationCadenceSaid.mappingId, [...mappingIds]),
      ),
    );
  return new Set(rows.map((r) => r.mappingId));
}

/** The mail, in the organisation's language. */
export function keepOrFinishMail(
  questions: readonly AskedEachMonth[],
  nowDaily: ReadonlySet<string>,
  locale: NotificationLocale,
): NotificationMessage {
  const app = whereTheAppIs();
  const [only, ...more] = questions;
  const plan = only?.plan ?? null;
  const event: Extract<NotificationEvent, { kind: 'keep_or_finish' }> = {
    kind: 'keep_or_finish',
    migrations: questions.map((one) => ({
      mapping: { id: one.mappingId, name: one.name },
      ...(one.person === undefined ? {} : { person: one.person }),
      why: one.why,
      since: dayInWords(one.since, locale),
      ...(nowDaily.has(one.mappingId) ? { nowDaily: true } : {}),
    })),
    ...(plan === null ? {} : { plan: tierNameIn(plan.id, locale) }),
    // One: its own page, where the question stands. Several: the page that lists them.
    ...(app === undefined || only === undefined
      ? {}
      : { url: more.length === 0 ? `${app}/mappings/${only.mappingId}` : `${app}/decisions` }),
  };
  return renderEvent(event, locale);
}
