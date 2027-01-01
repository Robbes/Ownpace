// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE FIRST WRITE TO AN ADDRESS, ONE AFTER THE OTHER (0092 T43, 2027-01-01).
 *
 * Two old accounts go to one new one, and both have a *cv.pdf*, or the same appointment. Each pass writes it with the
 * condition that nothing may be there yet (`If-None-Match: *`), so the second should hear that something is. A real
 * Nextcloud looks first and writes then. Of 24 events that two passes wrote at the same moment five were made twice, and
 * the second went over the first. With the same content that is nothing. With another one under that name one of the
 * two was gone, both passes had it on record as copied, and nobody heard of it.
 *
 * So whoever writes to an address where nothing is takes its turn for that address, as mail does for a letter (`inTurn`, T38).
 * The second then finds what the first put there, and says so. Only a write of one request: a large file goes up in
 * pieces, for an hour sometimes, and nothing stands at its address until the last request, which refuses to go over
 * anything by itself.
 */

import { inTurn } from '@openmig/shared';

export function firstWriteTo<T>(address: string, writer: string, write: () => Promise<T>, user = ''): Promise<T> {
  // By a name of its own, for a mail writer asks by the account's name whether others write to it.
  return inTurn({ account: `dav ${new URL(address).host}`, letter: oneAddress(address, user), writer }, write);
}

/**
 * A Nextcloud has somebody's files at two addresses, `/remote.php/webdav/` and `/remote.php/dav/files/` with their name, and
 * two connections can each have been given another one. In the address somebody typed, their name can have a sign in it that
 * we would write as a number, as the `@`.
 */
const oneAddress = (address: string, user: string): string => {
  const one = address.replace('/remote.php/webdav/', () => `/remote.php/dav/files/${encodeURIComponent(user)}/`);
  try {
    return decodeURIComponent(one);
  } catch {
    return one;
  }
};
