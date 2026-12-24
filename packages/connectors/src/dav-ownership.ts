// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE EACH CALENDAR IS, from the listing that names them (workplan 0171
 * §4.2).
 *
 * A server that keeps calendars several people can see says whose each one is:
 * `DAV:owner` is the principal a resource belongs to (RFC 3744 §5.1), and
 * `DAV:current-user-principal` the one that is asking (RFC 5397). A calendar
 * where the two differ is somebody else's. Both are properties of the
 * collections that are listed anyway, so asking costs no request.
 *
 * ## A difference counts only once the comparison is seen to work
 *
 * RFC 5397 leaves a server free to answer with any one of several addresses
 * for the same person, and a server that names its owners one way and its
 * callers another would make every calendar somebody else's: a migration that
 * leaves everything behind. So the answer has to hold something that is this
 * account's own by the same comparison, and one always does where it works:
 * the calendar home itself is listed with its calendars. Where nothing is,
 * nothing is said, and every calendar is copied, as before.
 */

import type { CalendarOwnership } from '@openmig/shared';
import { davElement, firstPlainTextOf, firstTextOf, withoutTrailing } from '@openmig/shared';

/**
 * What the listing asks for besides its own properties. The third is
 * Nextcloud's, for the name of a calendar's owner as their colleagues know
 * them; Nextcloud's own calendar library asks for the same one.
 */
export const OWNERSHIP_PROPERTIES = `
          <D:owner/>
          <D:current-user-principal/>
          <NC:owner-displayname xmlns:NC="http://nextcloud.com/ns"/>`;

/** The end of an element's name: a longer name that starts alike, or an empty element, is not it. */
const itself = (rest: string): boolean => (rest === '' || /^\s/.test(rest)) && !rest.endsWith('/');
const named = (name: string) => davElement(name, /^[A-Za-z][\w-]*:/, { optionalPrefix: true, after: itself });

const OWNER = named('owner');
const ME = named('current-user-principal');
const OWNER_NAME = named('owner-displayname');
const HREF = named('href');

type Decode = (text: string) => string;

/** The principal a property names: its path alone, decoded, with no slash at its end. */
function principalIn(response: string, property: typeof OWNER, decode: Decode): string | undefined {
  const value = firstTextOf(response, property);
  const href = value === undefined ? undefined : firstPlainTextOf(value, HREF, true);
  if (href === undefined) return undefined;
  try {
    const { pathname } = new URL(decode(href).trim(), 'https://dav.invalid/');
    return withoutTrailing(decodeURIComponent(pathname), '/') || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether two principals are one person, whichever way their name is
 * capitalised. Reading two people as one copies a calendar as before; reading
 * one person as two leaves theirs behind.
 */
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/**
 * How to name the owner: as the server names them to people, or by their name
 * on it where the address holds one (`…/principals/users/<name>/`). Not the
 * address itself: on another server that is a number, which tells nobody
 * anything.
 */
function ownerNamed(response: string, owner: string, decode: Decode): string | undefined {
  const name = firstPlainTextOf(response, OWNER_NAME, true);
  const shown = name === undefined ? '' : decode(name).trim();
  return shown || /\/principals\/(?:users?\/)?([^/]+)$/.exec(owner)?.[1];
}

/**
 * Whose each response of one listing is, in order; undefined where the server
 * does not say, and for all of them where its answer cannot be compared.
 */
export function ownershipIn(
  responses: ReadonlyArray<string>,
  decode: Decode,
): ReadonlyArray<CalendarOwnership | undefined> {
  const owners = responses.map((response) => principalIn(response, OWNER, decode));
  const me = responses.map((response) => principalIn(response, ME, decode)).find((principal) => principal !== undefined);
  if (me === undefined || !owners.some((owner) => owner !== undefined && same(owner, me))) {
    return responses.map(() => undefined);
  }
  return owners.map((owner, at) => {
    if (owner === undefined) return undefined;
    if (same(owner, me)) return { owned: true };
    const name = ownerNamed(responses[at] ?? '', owner, decode);
    return { owned: false, ...(name ? { owner: name } : {}) };
  });
}
