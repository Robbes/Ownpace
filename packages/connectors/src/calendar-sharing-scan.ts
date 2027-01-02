// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The rights on the calendars one migration copies, for the sharing report and
 * list (workplan 0171 T7): from a source that says who each calendar is shared
 * with (`readSharing`), as Google's and a CalDAV server's does.
 *
 * ONLY WHAT IS THIS ACCOUNT'S TO GIVE. A calendar somebody else shares has no
 * row here, whether it is left to its owner's migration or copied as one's own
 * copy, and neither has the account's own access to its own calendar.
 *
 * ALL OF IT OR "NOT READ". One calendar whose sharing the source does not say,
 * or of which it does not say whose it is, makes the whole answer a blind
 * spot, as it does for Microsoft (`graph-permission-scan.ts`): the shares on
 * the others would read as all there are.
 */

import {
  CALENDAR_SHARING_NOT_SAID,
  calendarSharingLine,
  calendarSharingNotReadNow,
  isCredentialRefusal,
  log,
  loggableWords,
  notReadListing,
  notReadSaid,
  whatHappened,
  whyNotRead,
  type CalendarFolder,
  type CalendarSource,
  type PermissionListing,
} from '@openmig/shared';
import { plain } from './dav-sharing.ts';
import { SharingNotSaid } from './google-calendar-sharing.ts';

/**
 * `open` builds the source, which a stored sign-in that is not complete
 * refuses. `account` is every name the account itself goes by: its mailbox,
 * and the name it signs in with.
 */
export async function scanCalendarSharing(
  open: () => Pick<CalendarSource, 'listFolders'>,
  account: ReadonlyArray<string>,
): Promise<PermissionListing> {
  let calendars: ReadonlyArray<CalendarFolder>;
  try {
    calendars = await open().listFolders();
  } catch (err) {
    log.warn('[calendar-sharing] who the calendars are shared with was not read:', loggableWords(err));
    return notRead(err);
  }
  // No calendar at all is no answer either: a server asked at the wrong place
  // lists none (`CalDAVSource` reads its 404 so).
  const unsaid = calendars.some(
    ({ ownership, sharedWith }) => ownership?.owned === undefined || (ownership.owned && sharedWith === undefined),
  );
  if (unsaid || calendars.length === 0) return notReadListing(notReadSaid(CALENDAR_SHARING_NOT_SAID));
  const own = calendars.filter(({ ownership }) => ownership?.owned);
  const itself = new Set(account.map((name) => name.trim().toLowerCase()));
  return {
    kind: 'listed',
    grants: own.flatMap((calendar) =>
      (calendar.sharedWith ?? [])
        .filter(({ grantee }) => grantee === undefined || !itself.has(grantee.toLowerCase()))
        .map((share) => ({
          subject: 'calendar' as const,
          on: labelOf(calendar, own),
          ...(calendar.name ? { ownName: calendar.name } : {}),
          // Its path at the source, which the pass keeps with every event it
          // copies from it: how a press finds the calendar at the destination.
          itemKey: calendar.path,
          ...share,
        })),
    ),
  };
}

/**
 * How a row names its calendar: by its name, and where another of the
 * account's calendars has the same one, by the end of its path too. A row is
 * known by what it is on, who and what (`shareGrantHash`), so two calendars of
 * one name shared with one person would be one row, and one of them lost.
 */
function labelOf({ name, path }: CalendarFolder, all: ReadonlyArray<CalendarFolder>): string {
  const last = plain(path.split('/').filter((part) => part !== '' && part !== 'events').at(-1) ?? path);
  if (!name) return last;
  return all.filter((other) => other.name === name).length > 1 ? `${name} (${last})` : name;
}

/**
 * Why, in our words and never the server's: its address is one a person typed.
 * A provider that would not say, and a sign-in that is not complete, are the
 * same later. So the page's line for those is the one of its kind of account,
 * which whoever asked knows. Only a server that is busy, away or slow is one to
 * try again, and a sign-in that has ended is one to make again.
 */
function notRead(err: unknown): PermissionListing {
  if (err instanceof SharingNotSaid) return notReadListing(notReadSaid(err.said));
  if (isCredentialRefusal(err)) return notReadListing(notReadSaid(err.refusal));
  const what = whatHappened(err);
  const status = what.kind === 'answered' ? what.status : (err as { status?: unknown } | null)?.status;
  const why = whyNotRead(err);
  const now = notReadSaid(calendarSharingNotReadNow(why === 'again', typeof status === 'number' ? status : undefined));
  if (why === 'signIn') return { ...notReadListing(now), needs: 'signIn' };
  return notReadListing(now, why === 'again' ? calendarSharingLine('again') : undefined);
}
