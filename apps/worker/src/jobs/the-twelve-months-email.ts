// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION STOPS UNLESS SOMEBODY CHOOSES, BY MAIL (terms §8, *We do not bill
 * beyond twelve months without your explicit confirmation*; workplan 0189 T21;
 * the owner, 2026-12-30, on when: a month before, a week before, and on the day
 * itself).
 *
 * On which day a migration stops, and what is a confirmation, is the managed
 * edition's rule (`twelve-months.ts` in `@openmig/managed`), which records the
 * day and which the screens read too. This is one organisation's half of the
 * morning job (`managed-cadence-email.ts`): which mail each stop is owed this
 * morning, and the mails themselves.
 *
 * - **One mail for all of an organisation's migrations that stop on one day**,
 *   and one for all that stopped on one.
 * - **Each once**: the first when the day is said, about a month ahead, and the
 *   last from a week before. A first mail that could not go until that last
 *   week is the last one too, so nobody gets the same mail two days running.
 * - **Owed until it went.** Each is recorded after the send. The day stands in
 *   the app from the morning it was said, whether its mail went or not.
 */

import {
  dayInWords,
  LAST_MAIL_DAYS_BEFORE,
  tierNameIn,
  type Stop,
  type StopMail,
  type Stopped,
} from '@openmig/managed';
import { renderEvent, type NotificationLocale, type NotificationMessage } from '@openmig/shared';
import { whereTheAppIs } from './where-the-app-is.ts';

const DAY_MS = 24 * 60 * 60_000;

/** Which mail about its stop a migration is owed at this moment; undefined for none. */
export function mailOwed(stop: Pick<Stop, 'stopsFrom' | 'mailed'>, now: Date): Extract<StopMail, 'first' | 'last'> | undefined {
  if (stop.mailed.has('last')) return undefined;
  if (stop.stopsFrom.getTime() - now.getTime() <= LAST_MAIL_DAYS_BEFORE * DAY_MS) return 'last';
  return stop.mailed.has('first') ? undefined : 'first';
}

/** One mail's migrations: the same mail, about the same day. */
export interface StopsInOneMail {
  readonly mail: Extract<StopMail, 'first' | 'last'>;
  readonly stops: readonly [Stop, ...Stop[]];
}

/** What goes in one mail together: all that has the same key, in the order it came. */
function together<T>(all: readonly T[], keyOf: (one: T) => string): readonly (readonly [T, ...T[]])[] {
  const mails = new Map<string, [T, ...T[]]>();
  for (const one of all) {
    const mail = mails.get(keyOf(one));
    if (mail === undefined) mails.set(keyOf(one), [one]);
    else mail.push(one);
  }
  return [...mails.values()];
}

/** The mails owed this morning before a stop, one for each day that something stops on. */
export function mailsOwed(stops: readonly Stop[], now: Date): readonly StopsInOneMail[] {
  return (['first', 'last'] as const).flatMap((mail) =>
    together(
      stops.filter((stop) => mailOwed(stop, now) === mail),
      (stop) => stop.stopsFrom.toISOString(),
    ).map((ofOneDay) => ({ mail, stops: ofOneDay })),
  );
}

/** The mails owed after a stop, one for each day that something stopped on. */
export const mailsOwedAfter = (stopped: readonly Stopped[]): readonly (readonly [Stopped, ...Stopped[]])[] =>
  together(
    stopped.filter((one) => !one.told),
    (one) => one.stopsFrom.toISOString(),
  );

const whose = (one: { readonly mappingId: string; readonly name: string | null; readonly person: string | undefined }) => ({
  mapping: { id: one.mappingId, name: one.name },
  ...(one.person === undefined ? {} : { person: one.person }),
});

/** The mail before a stop, in the organisation's language. */
export function stopsMail({ stops }: StopsInOneMail, locale: NotificationLocale): NotificationMessage {
  const app = whereTheAppIs();
  const [first] = stops;
  return renderEvent(
    {
      kind: 'stops_unless_confirmed',
      migrations: stops.map((stop) => ({ ...whose(stop), confirmed: dayInWords(stop.lastChosen, locale) })),
      stops: dayInWords(first.stopsFrom, locale),
      plan: tierNameIn(first.plan.id, locale),
      // One: its own page, where the question stands. Several: the page that lists them.
      ...(app === undefined ? {} : { url: stops.length === 1 ? `${app}/mappings/${first.mappingId}` : `${app}/decisions` }),
    },
    locale,
  );
}

/** The mail once they stopped, in the organisation's language. */
export function stoppedMail(stopped: readonly [Stopped, ...Stopped[]], locale: NotificationLocale): NotificationMessage {
  const app = whereTheAppIs();
  const [first] = stopped;
  const afterTheSwitch = (one: Stopped) => one.status === 'done';
  // One: the page it goes on from. Several: all migrations.
  const page = stopped.length > 1 ? '/mappings' : `/mappings/${first.mappingId}${afterTheSwitch(first) ? '/finish' : ''}`;
  return renderEvent(
    {
      kind: 'stopped_unconfirmed',
      migrations: stopped.map((one) => ({ ...whose(one), ...(afterTheSwitch(one) ? { afterTheSwitch: true } : {}) })),
      stopped: dayInWords(first.stopsFrom, locale),
      ...(app === undefined ? {} : { url: `${app}${page}` }),
    },
    locale,
  );
}
