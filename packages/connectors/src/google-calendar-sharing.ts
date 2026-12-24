// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO EACH GOOGLE CALENDAR IS SHARED WITH (workplan 0171 T7), for the sharing
 * report alone.
 *
 * Google's CalDAV leaves access control out, so its Calendar API is asked, as
 * it is for whose each calendar is (`google-calendar-owners.ts`), on the same
 * permission: first the account's own list of calendars, then the access list
 * of each one it owns. The access list of a calendar somebody else shares is
 * never asked for, since that sharing is not this account's to give.
 *
 * What an access list holds: a rule per person, group or domain, or for
 * everybody (`default`), with what they may do. The account itself is in it,
 * and the calendar too, under its own id, on one that is not a person's first.
 * Neither is somebody it is shared with.
 *
 * ## A refusal is said, and never read as "nobody"
 *
 * Where the Google Cloud project has no Calendar API, or Google refuses a
 * list for another reason that will not pass, the report says that it was not
 * read, and why. One calendar that is refused makes the whole answer so: the
 * others' lists beside it would read as all there is.
 */

import { calendarRole, googleCalendarSharingRefused, type Bilingual } from '@openmig/shared';
import type { CalendarFolder, CalendarShare, CalendarSource, ListOptions, SyncCursor } from '@openmig/shared';
import { driveRefusalBody, googleRefusalReason } from './drive-refusal.ts';
import {
  calendarIdIn,
  calendarsOfTheAccount,
  comesEveryTime,
  everyPageOf,
  ownershipOf,
  type Listed,
  type ListedCalendar,
} from './google-calendar-owners.ts';
import type { DriveTransport } from './google-drive-source.types.ts';
import { isGmailApiOff } from './receiving-addresses.ts';

/** Google's most per page of an access list. */
const RULES_PER_PAGE = '250';

/** One rule of a calendar's access list: only what `fields` asks for. */
interface AccessRule {
  readonly role?: string;
  readonly scope?: { readonly type?: string; readonly value?: string };
}

/** A source that will not say who its calendars are shared with, and why, in both languages. */
export class SharingNotSaid extends Error {
  readonly said: Bilingual;
  constructor(said: Bilingual) {
    super(said.en);
    this.name = 'SharingNotSaid';
    this.said = said;
  }
}

/** Google's calendars as the source inside reads them, each with whose it is and who it is shared with. */
export class GoogleCalendarsWithSharing implements CalendarSource {
  private readonly calendars: CalendarSource;
  private readonly get: DriveTransport;

  /** `get` is `googleDriveTransport`: the token on, and a stale one replaced once. */
  constructor(calendars: CalendarSource, get: DriveTransport) {
    this.calendars = calendars;
    this.get = get;
  }

  async listFolders(): Promise<ReadonlyArray<CalendarFolder>> {
    const folders = await this.calendars.listFolders();
    const listed = new Map(
      saidIn(await calendarsOfTheAccount(this.get, 'id,accessRole,dataOwner,primary')).map((one) => [one.id?.toLowerCase(), one]),
    );
    // The account's own address, as Google spells it.
    const me = [...listed.values()].find((one) => one.primary)?.id;
    const read: CalendarFolder[] = [];
    for (const folder of folders) {
      const one = listed.get(calendarIdIn(folder.path));
      const ownership = one && ownershipOf(one);
      const sharedWith = one?.id !== undefined && ownership?.owned ? await this.sharedWith(one.id, me) : undefined;
      read.push({ ...folder, ...(ownership ? { ownership } : {}), ...(sharedWith ? { sharedWith } : {}) });
    }
    return read;
  }

  listSince(folder: CalendarFolder, cursor?: SyncCursor, options?: ListOptions): ReturnType<CalendarSource['listSince']> {
    return this.calendars.listSince(folder, cursor, options);
  }

  /** The access list of one calendar, without the account and without the calendar itself. */
  private async sharedWith(id: string, me: string | undefined): Promise<ReadonlyArray<CalendarShare>> {
    const rules = saidIn(
      await everyPageOf<AccessRule>(
        this.get,
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/acl`,
        { maxResults: RULES_PER_PAGE, fields: 'nextPageToken,items(role,scope)' },
        'who a calendar is shared with',
      ),
    );
    const nobody = new Set([id.toLowerCase(), me?.toLowerCase()]);
    return rules
      .filter(({ role, scope }) => role !== 'none' && !(scope?.type === 'user' && nobody.has(scope.value?.toLowerCase())))
      .map(shareOf);
  }
}

function shareOf(rule: AccessRule): CalendarShare {
  const { type, value } = rule.scope ?? {};
  const role = rule.role ?? 'not stated';
  const raw = JSON.stringify(rule);
  if (type === 'default') return { role, viaLink: true, raw };
  const holder = type === 'user' ? undefined : type === 'group' || type === 'domain' ? type : 'unknown';
  return { ...(value ? { grantee: value } : {}), role: calendarRole(role, holder), raw };
}

/** The list Google gave, or its refusal thrown: `SharingNotSaid` for one that will come every time. */
function saidIn<T extends AccessRule | ListedCalendar>(list: Listed<T>): ReadonlyArray<T> {
  if ('items' in list) return list.items;
  const { status, body } = list.refused;
  if (!comesEveryTime(status, body)) {
    throw Object.assign(new Error(`Failed to list who a Google calendar is shared with (${status}): ${driveRefusalBody(body)}`), {
      status,
    });
  }
  // Google's own word for it and no more: its sentence names the project.
  const reason = googleRefusalReason(body);
  throw new SharingNotSaid(googleCalendarSharingRefused(`${status}${reason ? ` ${reason}` : ''}`, isGmailApiOff(body)));
}
