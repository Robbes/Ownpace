// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO A CALENDAR IS SHARED WITH, in one vocabulary for every source (workplan
 * 0171 T7): Google's access list, the people a CalDAV server says were invited
 * to a calendar, and Microsoft's calendar permissions.
 *
 * A right keeps the source's own word (`PermissionGrant.role`), and a row of
 * the sharing list has no field for anything beside it. So where a right is
 * not simply one person's, the role says so behind the word: `reader (group)`.
 * `calendarShareIn` reads the two apart again for the table that judges a row
 * (`mapGrant`).
 *
 * It knows a word only from the list below. Whatever is not on it is not
 * known, and a person decides: a right read wrong would give somebody more
 * than they had.
 */

import type { PermissionGrant } from './permissions.ts';

/** One entry of a calendar's own list of who it is shared with. */
export interface CalendarShare {
  /** Who: an address, or the name an account or a group has on that server. Absent where it names nobody. */
  readonly grantee?: string;
  /** What they may do, in the source's word, with `calendarRole`'s addition. */
  readonly role: string;
  /** Held by everybody, or by whoever has an address, rather than by somebody. */
  readonly viaLink?: boolean;
  /** The entry as the source gave it, less anything that opens the calendar and what people call the person. */
  readonly raw: string;
}

/**
 * What a right is when it is not one person's to have: a group's or a whole
 * domain's; an invitation nobody answered yet; or somebody the source does not
 * say more about.
 */
export const CALENDAR_SHARE_HOLDERS = ['group', 'domain', 'not answered', 'unknown'] as const;
export type CalendarShareHolder = (typeof CALENDAR_SHARE_HOLDERS)[number];

/** A right as a row carries it: the source's word, and whose it is where that is not one person's. */
export function calendarRole(word: string, holder?: CalendarShareHolder): string {
  return holder === undefined ? word : `${word} (${holder})`;
}

/**
 * What a right lets somebody do with a calendar. `part`: they see less than
 * what is in it, such as only when there is something. `unknown`: a word this
 * list does not hold.
 */
export type CalendarAccess = 'read' | 'write' | 'part' | 'unknown';

/** Every word the three kinds of source use, in small letters. */
const ACCESS: ReadonlyMap<string, CalendarAccess> = new Map<string, CalendarAccess>([
  // Google's access list. Its owner may also change who the calendar is
  // shared with, which no share of ours gives.
  ['freebusyreader', 'part'],
  ['reader', 'read'],
  ['writerwithoutprivateaccess', 'write'],
  ['writer', 'write'],
  ['owner', 'write'],
  // Microsoft's calendar permissions. `limitedRead` is the times, the titles
  // and the places, and nothing else of an event.
  ['freebusyread', 'part'],
  ['limitedread', 'part'],
  ['read', 'read'],
  ['write', 'write'],
  ['delegatewithoutprivateeventaccess', 'write'],
  ['delegatewithprivateeventaccess', 'write'],
  // CalDAV: an invited person's access, and the privilege that shows only
  // when somebody is free (RFC 4791 §6.1.1).
  ['read-write', 'write'],
  ['read-free-busy', 'part'],
]);

/**
 * How Microsoft names everybody in the organisation, on the one entry of a
 * calendar's permissions that has a name and no address.
 */
const EVERYBODY_AT_MICROSOFT = 'My Organization';

/** What a stored right says: what it lets somebody do, and whose it is where that is not one person's. */
export function calendarShareIn({ role, grantee }: Pick<PermissionGrant, 'role' | 'grantee'>): {
  readonly access: CalendarAccess;
  readonly holder?: CalendarShareHolder;
} {
  const holder = CALENDAR_SHARE_HOLDERS.find((one) => role.endsWith(` (${one})`));
  const word = holder === undefined ? role : role.slice(0, -` (${holder})`.length);
  const access = ACCESS.get(word.toLowerCase()) ?? 'unknown';
  if (holder !== undefined) return { access, holder };
  if (grantee === EVERYBODY_AT_MICROSOFT) return { access, holder: 'domain' };
  return grantee === undefined || grantee.trim() === '' ? { access, holder: 'unknown' } : { access };
}
