// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A SIGN-IN RECORDED, AND WHEN (workplan 0189 T15, F24; ledger migration
 * 0080).
 *
 * A person who signs in at their provider through a link gives a permission,
 * and the provider records it. What that permission allows was said once, on
 * the page the sign-in ended on, and kept nowhere. That page could be shown
 * once: its address is the callback's, and a callback's state is used up by
 * the first answer. Somebody who pulled to refresh, or came back to a tab
 * their phone had dropped, was told the sign-in could not be finished, just
 * after being told it had worked.
 *
 * So the sign-in now ends on the person's own page, whose address answers as
 * often as it is asked. For that page to say what the ending said, two facts
 * are kept with the grant, on the migration that holds its token:
 *
 * - **what the provider recorded** (`RecordedPermission`), so the page says
 *   it for as long as the grant stands, and not once;
 * - **when the person gave it**, so the page thanks them while that is
 *   recent, and the link page says *this account is connected* to somebody
 *   who comes back from the provider with another account still to connect.
 *
 * Both are the server's own record. Neither rides in an address: an address
 * is the reader's to write, and a page that thanked whoever asked it to would
 * say *it worked* to somebody whose sign-in never arrived.
 */

/**
 * What the permission a provider RECORDED allows (workplan 0144 T3 (c)).
 *
 * - `read-only`: every data scope the provider recorded is one it holds to
 *   reading.
 * - `allows-changes`: the link itself asked for a scope that also allows
 *   changes (mail, calendars, contacts), and the page before the button said so.
 * - `widened`: the link asked only for scopes the provider holds to reading,
 *   and its answer carries one that is not: a permission this account had
 *   already given the same application.
 *
 * Ownpace reads only, whichever it is. This is about what the provider would
 * allow, which the person is owed in the provider's own terms.
 */
export const RECORDED_PERMISSIONS = ['read-only', 'allows-changes', 'widened'] as const;
export type RecordedPermission = (typeof RECORDED_PERMISSIONS)[number];

/** A stored value as a recorded permission, or null: one this build does not know is said as none. */
export function recordedPermissionFrom(stored: unknown): RecordedPermission | null {
  return typeof stored === 'string' && (RECORDED_PERMISSIONS as readonly string[]).includes(stored)
    ? (stored as RecordedPermission)
    : null;
}

/**
 * How long after a sign-in a person's pages say the thanks: one hour. Long
 * enough for somebody who was called away and looks again, short enough that
 * the page of the next day says what it always says.
 */
export const THANKS_AFTER_A_SIGN_IN_MS = 60 * 60 * 1000;

/**
 * Whether a permission given at `grantedAt` is recent enough to thank for.
 * The server's clock on both sides, so a phone whose clock is wrong is
 * thanked as any other. A moment after `now` is not recent: it is a clock
 * that disagrees, and nothing is claimed on it.
 */
export function givenJustNow(grantedAt: Date | null | undefined, now: Date): boolean {
  if (!grantedAt) return false;
  const since = now.getTime() - grantedAt.getTime();
  return since >= 0 && since < THANKS_AFTER_A_SIGN_IN_MS;
}
