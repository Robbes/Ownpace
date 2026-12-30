// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE CALENDARS AND ADDRESS BOOKS THAT NEXTCLOUD KEEPS BY ITSELF, by the last part of their address:
 * the accounts of the server, the people somebody had to do with lately, and the birthdays it takes
 * from the contacts. Nobody put anything in them.
 *
 * So the old account does not offer them: the new one makes its own. And the check does not count
 * them. Until 2026-12-31 it did, and whoever took their contacts along to a Nextcloud read for every
 * birthday that a calendar item was "in the new account and not in the old one". One list for both
 * ends, because the two sources had one each and the writers had none.
 */
const KEPT_BY_NEXTCLOUD: ReadonlySet<string> = new Set([
  'z-server-generated--system',
  'z-app-generated--contactsinteraction--recent',
  'contact_birthdays',
]);

/** Whether Nextcloud keeps this collection by itself, by its address or by the last part of it. */
export function isKeptByNextcloud(path: string): boolean {
  const last = path.split('/').filter((part) => part !== '').at(-1);
  return last !== undefined && KEPT_BY_NEXTCLOUD.has(last);
}
