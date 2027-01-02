// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH COLLECTION A CALENDAR, A LIST OF TASKS OR AN ADDRESS BOOK GOES INTO (0092 T21, 2026-12-31).
 *
 * Its address was made from its name at every pass, in lower case and with plain letters and digits
 * alone (`collectionSlug`). So two calendars called *Work* were one in the new account, and so were all
 * those whose names have no plain letter in them, as in another script. One that was renamed halfway
 * went on in a second calendar. And a list of tasks with the name of a calendar went into that calendar,
 * which takes no task at a Nextcloud, so each of them failed.
 *
 * What this migration did before comes first now: a collection goes where its copies are. Without
 * any it goes by its name, as it did, so that *Personal* joins the *Personal* that the account has.
 * And where another collection of the old account has that address, or what is there cannot take
 * it, it gets an address of its own, under the name it has.
 */

import { createHash } from 'node:crypto';
import type { CollectionPlace } from '@openmig/shared';
import { collectionSlug } from './dav-collection-path.ts';
import { isNamed, type CollectionAt } from './dav-home-set.ts';
import { firstElementText, hasResourceType, parseMultiStatus, unescapeXml } from './dav-multistatus.ts';

/** What is at an address: nothing, what cannot take this collection, or one that can, by the name it shows. */
export type AtAddress = 'nothing' | 'other' | { readonly displayName?: string };

/** A collection of the old account, as far as its place in the new one goes. */
export interface NamedFolder {
  readonly name?: string;
  readonly path: string;
}

/** The address chosen, and whether the collection is there or has to be made. */
export interface ChosenPlace {
  readonly path: string;
  readonly there: boolean;
}

/**
 * The last part of an address of its own. It comes from the collection's own address in the old
 * account, so it is the same on every pass, whatever order the collections come in.
 */
export function slugOfItsOwn(slug: string, path: string): string {
  return `${slug}-${createHash('sha256').update(path).digest('hex').slice(0, 8)}`;
}

/** One spelling of an address, for a comparison: a server may escape a character that we wrote as it is. */
function oneSpelling(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** Whether another collection of the old account has this address. */
export function isTaken(path: string, place: CollectionPlace | undefined): boolean {
  if (!place?.taken?.size) return false;
  const asked = oneSpelling(path);
  return [...place.taken].some((taken) => oneSpelling(taken) === asked);
}

/**
 * Whether a collection of the new account goes by the folder's name: by its address or by the name it
 * shows. By that name alone where an address keeps nothing of it, as of one in another script.
 */
export function goesByItsName(there: CollectionAt, folder: NamedFolder): boolean {
  const slug = collectionSlug(folder.name, folder.path, '');
  if (slug !== '') return isNamed(there, slug);
  return (there.displayName ?? '').trim().toLowerCase() === (folder.name ?? '').trim().toLowerCase();
}

/**
 * What a Depth-0 answer says is at an address. The collection's own properties have to be asked for
 * (`davProperties`): only beside one of those does a Nextcloud say that a calendar is in the bin.
 * An answer that says nothing of what it is counts as the collection it was asked about.
 */
export function readAddress(body: string, kind: 'calendar' | 'addressbook', takes: (xml: string) => boolean = () => true): AtAddress {
  const xml = parseMultiStatus(body)[0]?.xml;
  if (xml === undefined) return {};
  const says = firstElementText(xml, 'resourcetype');
  if ((says !== undefined && !hasResourceType(xml, kind)) || !takes(xml)) return 'other';
  const displayName = unescapeXml(firstElementText(xml, 'displayname') ?? '').trim();
  return displayName === '' ? {} : { displayName };
}

const isUsable = (there: AtAddress): there is Exclude<AtAddress, string> => typeof there !== 'string';

/**
 * What a refusal of that question says of the address. Of one that this migration has filled
 * (`mustKnow`) alone 404 and 410 say that it is gone. A server that will not be asked this way of its
 * own calendar still has it, and one in trouble, or that refuses the sign-in, says nothing: that is
 * its answer, and nothing is made elsewhere meanwhile.
 *
 * `or throw` is for one that nobody filled, where nothing is made (`TargetPlaces.placesOf`): a server that
 * refuses the question has nothing there, and one that gives no answer is no word on it.
 */
export function unanswered(status: number, mustKnow: boolean | 'or throw', refused: () => Error): AtAddress {
  if (mustKnow === 'or throw') {
    if (status === 401 || status === 429 || (status >= 500 && status !== 501)) throw refused();
    return 'nothing';
  }
  if (!mustKnow || status === 404 || status === 410) return 'nothing';
  if (status === 401 || (status >= 500 && status !== 501)) throw refused();
  return {};
}

export async function placeFor(
  folder: NamedFolder,
  place: CollectionPlace | undefined,
  look: {
    readonly fallback: string;
    readonly pathOf: (slug: string) => string;
    /** `mustKnow`: an address that cannot be asked about is an error, and not nothing. */
    readonly at: (path: string, mustKnow: boolean) => Promise<AtAddress>;
  },
): Promise<ChosenPlace> {
  const slug = collectionSlug(folder.name, folder.path, look.fallback);
  for (const home of place?.homes ?? []) if (isUsable(await look.at(home, true))) return { path: home, there: true };
  const path = look.pathOf(slug);
  const own = slugOfItsOwn(slug, folder.path);
  const there = isTaken(path, place) ? 'other' : await look.at(path, false);
  if (there === 'nothing') return { path, there: false };

  // What is there can be another one's without a copy that says so. So an address of its own, from an
  // earlier pass, goes before the one of its name.
  const atItsOwn = await look.at(look.pathOf(own), false);
  if (isUsable(atItsOwn)) return { path: look.pathOf(own), there: true };
  if (isUsable(there) && goesByItsName({ ...there, path }, folder)) return { path, there: true };

  // Its owner may have thrown that one away, and a Nextcloud keeps it at its address for a while.
  let free: AtAddress = atItsOwn;
  let address = look.pathOf(own);
  for (let n = 2; free === 'other' && n < 10; n += 1) {
    address = look.pathOf(`${own}-${n}`);
    free = await look.at(address, false);
  }
  return { path: address, there: isUsable(free) };
}
