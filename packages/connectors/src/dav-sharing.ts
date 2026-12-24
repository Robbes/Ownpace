// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO EACH CALENDAR IS SHARED WITH, from the listing that names them (workplan
 * 0171 T7).
 *
 * A calendar server that lets people share keeps, on the calendar, the list of
 * the people invited to it. Three names are in use for it: `CS:invite`, of the
 * calendar sharing Apple published and sabre/dav follows; `oc:invite`, at
 * Nextcloud; and `DAV:invite`, of the draft that would make it a standard. A
 * calendar with a public address says that address in `CS:publish-url`. All
 * are properties of the calendars that are listed anyway, so asking costs no
 * request. It is asked for the sharing report alone.
 *
 * ## An empty list is an answer, and no list is none
 *
 * Nextcloud and sabre/dav answer with an empty list for a calendar shared with
 * nobody. Apple's document puts the property on a shared calendar only, so
 * there a calendar without one is shared with nobody, and what shows that the
 * server keeps such lists is a calendar of the same listing that has one.
 * Where none has, nothing is said of any of them, also where the truth is that
 * nothing is shared: a list nobody has seen is not an empty one. A server that
 * refuses the property for a calendar, rather than not having it, says nothing
 * of that calendar either.
 */

import {
  calendarRole,
  davElement,
  firstPlainTextOf,
  firstTextOf,
  textsOf,
  withoutElements,
  type CalendarShare,
  type CalendarShareHolder,
} from '@openmig/shared';

/** What the listing asks for besides its own properties and whose each calendar is. */
export const SHARING_PROPERTIES = `
          <OC:invite xmlns:OC="http://owncloud.org/ns"/>
          <CS:invite xmlns:CS="http://calendarserver.org/ns/"/>
          <D:invite/>
          <CS:publish-url xmlns:CS="http://calendarserver.org/ns/"/>`;

const PREFIX = /^[A-Za-z][\w-]*:/;
/** The end of an element's name: a longer name that starts alike, or an empty element, is not it. */
const itself = (rest: string): boolean => (rest === '' || /^\s/.test(rest)) && !rest.endsWith('/');
const named = (name: string) => davElement(name, PREFIX, { optionalPrefix: true, after: itself });

/** Whether `xml` has the element at all: with something in it, or empty, as `<oc:invite/>` is. */
function has(xml: string, name: string): boolean {
  const { opens } = davElement(name, PREFIX, { optionalPrefix: true, after: (rest) => /^(?:\s|\/|$)/.test(rest) });
  for (const [, tag] of xml.matchAll(/<([^<>]*)>/g)) if (opens(tag ?? '')) return true;
  return false;
}

const PROPSTAT = named('propstat');
const STATUS = named('status');
const INVITE = named('invite');
const PUBLISH_URL = named('publish-url');
const HREF = named('href');
/** One invited person: Apple's and Nextcloud's name for it, and the standard's. */
const PEOPLE = [named('user'), named('sharee')];
const ACCESS = [named('access'), named('share-access')];
const NAMES = [named('common-name'), named('displayname')];

type Decode = (text: string) => string;

/** What the server gave of one response's sharing, before the whole listing is seen. */
interface Said {
  /** The list it named, by its entries; absent where it named none. */
  readonly invited?: ReadonlyArray<string>;
  readonly published: boolean;
  /** It would not give one of the two, which is not the same as not having it. */
  readonly refused: boolean;
}

/** `HTTP/1.1 200 OK`: the properties of this propstat are there. */
const wentWell = (status: string | undefined): boolean => /\s2\d\d(?:\s|$)/.test(status ?? '');
const isNotThere = (status: string | undefined): boolean => /\s404(?:\s|$)/.test(status ?? '');

function saidIn(response: string): Said {
  let invited: ReadonlyArray<string> | undefined;
  let published = false;
  let refused = false;
  for (const propstat of textsOf(response, PROPSTAT)) {
    const status = firstPlainTextOf(propstat, STATUS);
    if (wentWell(status)) {
      // One server can name the same people under two of the three names.
      if (has(propstat, 'invite') && !invited?.length) {
        invited = textsOf(propstat, INVITE).map(entriesOf).find((people) => people.length > 0) ?? [];
      }
      if (firstTextOf(propstat, PUBLISH_URL) !== undefined) published = true;
    } else if (!isNotThere(status) && (has(propstat, 'invite') || has(propstat, 'publish-url'))) {
      refused = true;
    }
  }
  return { ...(invited === undefined ? {} : { invited }), published, refused };
}

const entriesOf = (list: string): string[] => PEOPLE.flatMap((person) => textsOf(list, person));

/** The first element inside `xml`, by its name without the prefix: `<oc:read-write/>` is `read-write`. */
const firstNameIn = (xml: string): string | undefined => /<(?:[A-Za-z][\w-]*:)?([A-Za-z][\w-]*)/.exec(xml)?.[1]?.toLowerCase();
/** The first of the names that gives a text, decoded and trimmed. */
function textIn(entry: string, names: ReadonlyArray<ReturnType<typeof named>>, decode: Decode): string | undefined {
  for (const name of names) {
    const text = decode(firstPlainTextOf(entry, name, true) ?? '').trim();
    if (text !== '') return text;
  }
  return undefined;
}

/** A percent-encoded text, or the text itself where it is none. */
export function plain(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Who an entry is: `mailto:` is their address; `…/principals/users/<name>` the
 * name of their account; a group or a team, by the name the server shows. Any
 * other address says who it is to that server alone, so the name beside it is
 * given, and that it is not known whose it is.
 */
function whoIn(entry: string, decode: Decode): { readonly grantee?: string; readonly holder?: CalendarShareHolder } {
  const href = decode(firstPlainTextOf(entry, HREF, true) ?? '').trim();
  const shown = textIn(entry, NAMES, decode);
  if (/^mailto:/i.test(href)) return { grantee: plain(href.slice('mailto:'.length)).trim() };
  const [, kind, name] = /(?:^|[:/])principals\/([^/]+)\/([^/]+)\/?$/.exec(href) ?? [];
  if (kind !== undefined && name !== undefined) {
    if (kind === 'users' || kind === 'user') return { grantee: plain(name) };
    if (kind === 'groups' || kind === 'group' || kind === 'circles') return { grantee: shown ?? plain(name), holder: 'group' };
  }
  return { ...(shown === undefined ? {} : { grantee: shown }), holder: 'unknown' };
}

/** Access that is none: the owner's own entry, and somebody who may not open it. */
const NO_SHARE = new Set(['no-access', 'not-shared', 'shared-owner']);

/**
 * The entry as it is stored, for whoever asks what the server said: without
 * what people call the person. A row says who it is by address or account, and
 * nobody was told that more of them is kept (the privacy policy, §4.6).
 */
const evidenceOf = (entry: string): string =>
  NAMES.reduce((kept, name) => withoutElements(kept, name.opens, name.closes), entry).trim();

/** One entry as a share, or undefined for one that lets nobody else in. */
function shareIn(entry: string, decode: Decode): CalendarShare | undefined {
  if (has(entry, 'invite-declined') || has(entry, 'invite-invalid')) return undefined;
  const access = ACCESS.map((element) => firstTextOf(entry, element)).find((text) => text !== undefined);
  const word = access === undefined ? undefined : firstNameIn(access);
  if (word !== undefined && NO_SHARE.has(word)) return undefined;
  const { grantee, holder } = whoIn(entry, decode);
  return {
    ...(grantee ? { grantee } : {}),
    role: calendarRole(word ?? 'not stated', holder ?? (has(entry, 'invite-noresponse') ? 'not answered' : undefined)),
    raw: evidenceOf(entry),
  };
}

/** A calendar with a public address. The address opens it, so it is kept out of what is stored. */
const PUBLIC_LINK: CalendarShare = { role: 'read', viaLink: true, raw: '<publish-url/>' };

/** One response without the list of who is invited, for a reader of the calendar's own name. */
export const withoutItsSharing = (response: string): string => withoutElements(response, INVITE.opens, INVITE.closes);

/**
 * Who each response of one listing is shared with, in order; undefined where
 * the server does not say, and for all of them where it keeps no such list.
 */
export function sharingIn(
  responses: ReadonlyArray<string>,
  decode: Decode,
): ReadonlyArray<ReadonlyArray<CalendarShare> | undefined> {
  const said = responses.map(saidIn);
  if (!said.some(({ invited }) => invited !== undefined)) return responses.map(() => undefined);
  return said.map(({ invited, published, refused }) => {
    if (refused) return undefined;
    const people = (invited ?? []).map((entry) => shareIn(entry, decode)).filter((share) => share !== undefined);
    return published ? [...people, PUBLIC_LINK] : people;
  });
}
