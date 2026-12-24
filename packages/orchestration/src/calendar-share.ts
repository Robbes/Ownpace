// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * SHARING A CALENDAR AGAIN ON THIS MIGRATION'S NEW SYSTEM (workplan 0171 T7),
 * for both editions: whether its calendars can be shared from here at all, and
 * one press of one row of the sharing list.
 *
 * The gates in front of it are the queue's (`applyShareGrant`, `@openmig/core`),
 * and what is asked of the server is the connector's
 * (`shareNextcloudCalendar`). This says which calendar there, and how much.
 */

import { shareNextcloudCalendar, type CalendarShareOutcome, type HttpClient } from '@openmig/connectors';
import type { CalendarTarget } from '@openmig/core';
import type { CalendarAtTarget } from '@openmig/ledger';
import { calendarShareIn, type CalendarShareRefusal, type ShareGrantRow } from '@openmig/shared';
import type { DavEndpoint } from './dav-factories.ts';

/** What every calendar's address at a Nextcloud goes through, whoever set the address up. */
const NEXTCLOUD_DAV = /\/remote\.php\/dav(?:\/|$)/;

/**
 * Where a migration's calendars go, as far as sharing one again depends on it
 * (`mapGrant`): to a Nextcloud, or anywhere else. `kind` is the connection's on
 * managed and the target's type in a mapping file, where a Nextcloud's
 * calendars are a `caldav` target known by its address.
 */
export function calendarTargetOf(
  target: { readonly kind: string; readonly config: Readonly<Record<string, unknown>> } | undefined,
): CalendarTarget {
  if (target?.kind === 'nextcloud') return 'nextcloud';
  const address = target?.config.url ?? target?.config.baseUrl;
  return target?.kind === 'caldav' && typeof address === 'string' && NEXTCLOUD_DAV.test(address) ? 'nextcloud' : 'other';
}

/** Why what the migration keeps does not say which one calendar to share. */
const NOT_ONE_CALENDAR: Readonly<Record<Exclude<CalendarAtTarget['kind'], 'at'>, CalendarShareRefusal>> = {
  notCopied: 'calendarNotCopied',
  inSeveral: 'calendarInSeveral',
  withAnother: 'calendarWithAnother',
};

export interface CalendarSharing {
  /** The target the calendars were copied to, as the pass that copied them opens it. */
  readonly endpoint: DavEndpoint;
  readonly httpClient: HttpClient;
  /** Where each calendar of the source is there (`readCalendarsAtTarget`). */
  readonly calendarAt: (collection: string) => CalendarAtTarget;
}

/** Share the calendar one row names, with the person it names, or with the one somebody typed. */
export async function shareCalendarRow(
  { endpoint, httpClient, calendarAt }: CalendarSharing,
  row: ShareGrantRow,
  shareWith?: string,
): Promise<CalendarShareOutcome> {
  const there: CalendarAtTarget = row.itemKey === undefined ? { kind: 'notCopied' } : calendarAt(row.itemKey);
  if (there.kind !== 'at') {
    const why = NOT_ONE_CALENDAR[there.kind];
    return { ok: false, reason: `what was copied does not say which one calendar it is there (${there.kind})`, said: { kind: 'calendar', why } };
  }
  return shareNextcloudCalendar(
    { ...endpoint, httpClient },
    {
      calendar: there.path,
      shareWith: shareWith ?? row.grantee ?? '',
      // Anything the table does not know as write access is asked read-only.
      access: calendarShareIn(row).access === 'write' ? 'write' : 'read',
    },
  );
}
