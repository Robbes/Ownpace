// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE EACH GOOGLE CALENDAR IS (workplan 0171 T6).
 *
 * Google's CalDAV does not say: its guide names access control (RFC 3744)
 * among what it leaves out. Its Calendar API does, in the account's own list of
 * calendars, and answers it for the permission this source already has. So the
 * calendars are still read over CalDAV, and this asks beside it, once per
 * listing:
 *
 *  - `accessRole`, what the account may do with a calendar. `owner` is its own.
 *    Every other one is somebody else's: a colleague's, or one it follows,
 *    such as a country's public holidays.
 *  - `dataOwner`, the address of whoever a calendar belongs to, to show. Google
 *    sets it for every calendar but a person's first, whose id is their address.
 *
 * ## What it takes, and what happens without it
 *
 * The Google Cloud project has to have the Google Calendar API on, beside the
 * CalDAV API the calendars themselves are read with
 * (`docs/google-workspace-setup.md`). Where it is off, Google refuses every
 * time, so nothing is said of any calendar, all of them are copied as before,
 * and the log says why. A failure that passes by itself is not that: it fails
 * the listing, as any other request of the listing does, and the next pass
 * asks again. Read as "nobody said", it would copy a colleague's calendar for
 * one bad minute at Google, and nothing would take the copy away again.
 */

import { log } from '@openmig/shared';
import type { CalendarFolder, CalendarOwnership, CalendarSource, ListOptions, SyncCursor } from '@openmig/shared';
import { driveRefusalBody, googleRefusalReason } from './drive-refusal.ts';
import type { DriveTransport } from './google-drive-source.types.ts';
import { asksToSlowDown, rateLimitWaitMs } from './rate-limit-once.ts';

const CALENDAR_LIST = 'https://www.googleapis.com/calendar/v3/users/me/calendarList';

/** Google's most per page. More calendars than one page holds are followed to the end. */
const CALENDARS_PER_PAGE = '250';

/** One calendar of the account's list: only what `fields` asks for. */
export interface ListedCalendar {
  readonly id?: string;
  readonly accessRole?: string;
  readonly dataOwner?: string;
  /** Set on the account's first calendar alone, whose id is the account's address. */
  readonly primary?: boolean;
}

/** What Google answered: the whole list, or its refusal. */
export type Listed<T> = { readonly items: ReadonlyArray<T> } | { readonly refused: { readonly status: number; readonly body: string } };

/** How the ids end that Google gives a calendar that is not a person's first: no address of anybody's. */
const NOT_AN_ADDRESS = '.calendar.google.com';

export function ownershipOf({ id, accessRole, dataOwner }: ListedCalendar): CalendarOwnership | undefined {
  if (accessRole === undefined) return undefined;
  if (accessRole === 'owner') return { owned: true };
  const owner = dataOwner ?? (id?.includes('@') && !id.endsWith(NOT_AN_ADDRESS) ? id : undefined);
  return { owned: false, ...(owner ? { owner } : {}) };
}

/** The calendar a CalDAV path is of: `/caldav/v2/<its id>/events/`. Ids compare in one case, as addresses do. */
export function calendarIdIn(path: string): string | undefined {
  const id = /\/caldav\/v2\/([^/]+)\/events\/?$/.exec(path)?.[1];
  if (id === undefined) return undefined;
  try {
    return decodeURIComponent(id).toLowerCase();
  } catch {
    return undefined;
  }
}

/** Google's calendars as the source inside reads them, each with whose it is. */
export class GoogleCalendarsWithOwners implements CalendarSource {
  private readonly calendars: CalendarSource;
  private readonly get: DriveTransport;

  /** `get` is `googleDriveTransport`: the token on, and a stale one replaced once. */
  constructor(calendars: CalendarSource, get: DriveTransport) {
    this.calendars = calendars;
    this.get = get;
  }

  async listFolders(): Promise<ReadonlyArray<CalendarFolder>> {
    const folders = await this.calendars.listFolders();
    const whose = await this.readOwners();
    return folders.map((folder) => {
      const ownership = whose.get(calendarIdIn(folder.path) ?? '');
      return ownership ? { ...folder, ownership } : folder;
    });
  }

  listSince(folder: CalendarFolder, cursor?: SyncCursor, options?: ListOptions): ReturnType<CalendarSource['listSince']> {
    return this.calendars.listSince(folder, cursor, options);
  }

  /** The whole list, by calendar id; empty where Google will not say. */
  private async readOwners(): Promise<ReadonlyMap<string, CalendarOwnership>> {
    const list = await calendarsOfTheAccount(this.get, 'id,accessRole,dataOwner');
    if ('refused' in list) return refusedToSay(list.refused.status, list.refused.body);
    const whose = new Map<string, CalendarOwnership>();
    for (const listed of list.items) {
      const ownership = ownershipOf(listed);
      if (listed.id !== undefined && ownership) whose.set(listed.id.toLowerCase(), ownership);
    }
    return whose;
  }
}

/** The account's own list of calendars, with the fields a reader needs. */
export function calendarsOfTheAccount(get: DriveTransport, fields: string): Promise<Listed<ListedCalendar>> {
  return everyPageOf<ListedCalendar>(
    get,
    CALENDAR_LIST,
    {
      maxResults: CALENDARS_PER_PAGE,
      // One that is hidden in Google's own list is still a calendar the pass reads.
      showHidden: 'true',
      fields: `nextPageToken,items(${fields})`,
    },
    'whose each calendar is',
  );
}

/** Every page of one Calendar API list. `reading` completes the sentence of a list that never ends. */
export async function everyPageOf<T>(
  get: DriveTransport,
  address: string,
  asking: Readonly<Record<string, string>>,
  reading: string,
): Promise<Listed<T>> {
  const all: T[] = [];
  const asked = new Set<string>();
  for (let page: string | undefined = ''; page !== undefined; ) {
    const query = new URLSearchParams({ ...asking, ...(page ? { pageToken: page } : {}) });
    const { status, body } = await ask(get, `${address}?${query.toString()}`);
    if (status !== 200) return { refused: { status, body } };
    const { items, nextPageToken } = JSON.parse(body) as { items?: ReadonlyArray<T>; nextPageToken?: string };
    all.push(...(items ?? []));
    // A token handed back twice would page the same results forever.
    if (nextPageToken !== undefined && asked.has(nextPageToken)) {
      throw new Error(`Google answered the same page twice while listing ${reading}.`);
    }
    if (nextPageToken !== undefined) asked.add(nextPageToken);
    page = nextPageToken;
  }
  return { items: all };
}

/** One request, a rate limit waited out once (`rate-limit-once.ts`, as every Google source does). */
async function ask(get: DriveTransport, url: string): Promise<{ readonly status: number; readonly body: string }> {
  const first = await get(url);
  const body = await first.text();
  const waitMs = asksToSlowDown(first.status, body) ? rateLimitWaitMs(first.headers?.get('retry-after')) : undefined;
  if (waitMs === undefined) return { status: first.status, body };
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  const second = await get(url);
  return { status: second.status, body: await second.text() };
}

/** Whether a refusal will come every time, rather than pass by itself. */
export function comesEveryTime(status: number, body: string): boolean {
  return (status === 400 || status === 403 || status === 404) && !asksToSlowDown(status, body);
}

/**
 * What a refusal means: nothing said, for one that will come every time, or a
 * failure of this listing, for one that passes.
 */
function refusedToSay(status: number, body: string): ReadonlyMap<string, CalendarOwnership> {
  if (!comesEveryTime(status, body)) {
    throw new Error(`Failed to list whose each Google calendar is (${status}): ${driveRefusalBody(body)}`);
  }
  // Google's own word for it and no more: its sentence names the project.
  const reason = googleRefusalReason(body);
  log.warn(
    `[google-calendar] Google did not say whose each calendar is (${status}${reason ? ` ${reason}` : ''}), so every ` +
      'calendar is copied, also one that somebody else shares. It says so once the Google Calendar API is on in the ' +
      'Google Cloud project (docs/google-workspace-setup.md).',
  );
  return new Map();
}
