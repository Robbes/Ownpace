// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * REMOVING A FOLDER, A CALENDAR OR AN ADDRESS BOOK THAT THIS TOOL MADE, WHILE IT IS EMPTY (workplan 0190, 2027-01-02).
 *
 * A DELETE of a collection takes along all that is in it (RFC 4918 §9.6.1), and says nothing of what that was. So each one is listed right
 * before, and the DELETE is held to what that listing saw. Between the two somebody can put something in it, and then the server has to refuse:
 *
 * - a folder goes with `If-Match` and the version that it was listed in. A folder's version at a Nextcloud changes with what is in it;
 * - a calendar or an address book goes with `If` and its sync token (RFC 6578 §5), which changes with each thing that is put in it.
 *
 * SERVERS BUILT ON SABRE/DAV, NEXTCLOUD AMONG THEM, TAKE NO `If-Match` FOR A FOLDER, as far as is known: they hold it against files
 * alone, and answer 412 for any folder, also where nothing changed. So after a 412 it is listed once more. Where it is still empty and in the same
 * version, it goes without the condition, and ONLY where the server keeps what it removes in a bin, for then whatever came in between the two
 * can be had back. Anywhere else it stays. This was read, and not yet tried at a real server.
 *
 * What this cannot see: a server that passes the condition by altogether. It removes what came in after the listing.
 *
 * AND ONLY THE ONE THAT WAS MADE. Its address can be that of another one by now: of a folder that its owner threw away and made again, or of an account that was
 * set up anew. So what was written down of it then is compared in the same look: the number that a Nextcloud gives each folder (`oc:id`, which it says
 * as `OC-FileId` where it makes one), and of a calendar or an address book the name that we gave it. Of a folder at any other server there is
 * nothing to compare: one that has the path of ours is taken for it, as long as it is empty.
 */

import { davRefusalBody, hasAnotherName, type PlaceRemoval, type RemovalKind } from '@openmig/shared';
import { firstElementText, hasResourceType, isCollection, parseMultiStatus, unescapeXml, type MultiStatusResponse } from './dav-multistatus.ts';
import { requestWithDavRetry } from './dav-retry.ts';
import { ifMatchFor, readVersion } from './dav-target-version.ts';

interface DavRequest {
  method: string;
  url: string;
  body?: string;
  headers?: Record<string, string>;
}
interface DavResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}
type Send = (request: DavRequest) => Promise<DavResponse>;

/** Whom is asked, and as who. */
export interface AtTheServer {
  readonly url: string;
  readonly authorization: string;
  readonly request: Send;
}

/** What lies in a collection: its address as the server writes it, and its answer. */
export interface Member {
  readonly href: string;
  readonly isCollection: boolean;
}

/** What a look found: why it stays, or the version that it is empty in and the condition that holds a removal to that. */
export type EmptyOr =
  | Extract<PlaceRemoval, { readonly stays: string }>
  | { readonly version: string | undefined; readonly condition: Record<string, string> | undefined };

/**
 * An address from the books that is to be removed as a whole. Not an empty one, nor one that is read as another place than it names: `..` is one
 * folder up, and a `?` ends the address.
 */
export function assertRemovablePlace(targetId: string, what: string): string[] {
  const parts = targetId.split('/').filter((part) => part !== '');
  const isNoName = (part: string): boolean => /^(?:\.|%2e){1,2}$/i.test(part);
  if (parts.length === 0 || parts.every((part) => part.trim() === '') || parts.some(isNoName)) {
    throw new Error(
      `Refusing to remove ${what}: what the books have for it is no address of one, and it could be read as the whole account. Nothing was changed.`,
    );
  }
  return parts;
}

/** One spelling of an address: without what a server may escape or not, and without the slash at its end. */
const oneSpelling = (address: string, from: string): string => decodeURIComponent(new URL(address, from).pathname).replace(/\/$/, '');

/**
 * A collection and ALL that lies in it, or undefined where the server says that it is not there. Of an answer that is not whole nothing is taken:
 * a folder that could not be read to its end is not an empty one.
 */
export async function readWholeCollection(
  { url, authorization, request }: AtTheServer,
  properties: string,
): Promise<{ readonly itself: MultiStatusResponse; readonly members: readonly Member[] } | undefined> {
  const answer = await requestWithDavRetry(() =>
    request({
      method: 'PROPFIND',
      url,
      body: `<?xml version="1.0" encoding="utf-8"?><D:propfind xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:prop><D:resourcetype/>${properties}</D:prop></D:propfind>`,
      headers: { Depth: '1', 'Content-Type': 'application/xml', Authorization: authorization },
    }),
  );
  if (answer.status === 404 || answer.status === 410) return undefined;
  if (answer.status !== 207) {
    throw new Error(`PROPFIND on ${url} failed with status ${answer.status}: ${davRefusalBody(answer.body)}. So nobody knows whether it is empty, and nothing was removed.`);
  }
  const notWhole = (why: string): Error => new Error(`The list of what lies in ${url} ${why}, so nobody knows whether it is empty, and nothing was removed.`);
  const all = parseMultiStatus(answer.body);
  const begun = answer.body.match(/<(?:[\w.-]+:)?response[\s>]/gi)?.length ?? 0;
  if (!/<\/(?:[\w.-]+:)?multistatus\s*>\s*$/i.test(answer.body.slice(-200)) || begun !== all.length) throw notWhole('broke off');
  // One with a status and no properties is of something that the server did not show: an error of its own, or that there is more (507).
  if (all.some(({ xml }) => firstElementText(xml, 'propstat') === undefined)) throw notWhole('leaves something out');
  const asked = oneSpelling(url, url);
  const isItself = ({ href }: MultiStatusResponse): boolean => oneSpelling(unescapeXml(href), url) === asked;
  const itself = all.find(isItself);
  if (itself === undefined) throw notWhole('does not have the folder itself in it');
  return {
    itself,
    members: all.filter((one) => !isItself(one)).map(({ href, xml }) => ({ href: unescapeXml(href), isCollection: isCollection(xml) })),
  };
}

/** A folder of files, asked right before it goes. `idOf` is what the writer knows a folder in it by, and `madeAs` the number that it was made with. */
export async function lookIntoFolder(at: AtTheServer, idOf: (href: string) => string | undefined, madeAs?: string): Promise<EmptyOr> {
  const found = await readWholeCollection(at, `<D:getetag/>${madeAs === undefined ? '' : '<O:id xmlns:O="http://owncloud.org/ns"/>'}`);
  // A file that has its name by now is not the folder that was made.
  if (found === undefined || !isCollection(found.itself.xml)) return { stays: 'gone' };
  if (madeAs !== undefined && unescapeXml(firstElementText(found.itself.xml, 'id') ?? '').trim() !== madeAs) return { stays: 'another_one' };
  if (found.members.length > 0) {
    const places = found.members.map((one) => (one.isCollection ? idOf(one.href) : undefined));
    return places.every((id) => id !== undefined) ? { stays: 'not_empty', onlyPlaces: places } : { stays: 'not_empty' };
  }
  const version = readVersion({ status: 207, headers: { etag: unescapeXml(firstElementText(found.itself.xml, 'getetag') ?? '') } });
  const ifMatch = ifMatchFor(version);
  return { version, condition: ifMatch === undefined ? undefined : { 'If-Match': ifMatch } };
}

/** A calendar, a list of tasks or an address book, asked right before it goes. Whatever lies in it counts, of any kind. `wasCalled`: the name that we gave it. */
export async function lookIntoCollection(at: AtTheServer, kind: 'calendar' | 'addressbook', wasCalled?: string): Promise<EmptyOr> {
  // Its own properties are asked for as well: only beside one of those does a Nextcloud say that a calendar is in the bin (`readAddress`).
  const own = kind === 'calendar' ? '<C:supported-calendar-component-set/><D:current-user-principal/>' : '';
  const found = await readWholeCollection(at, `<D:displayname/><D:sync-token/>${own}`);
  if (found === undefined) return { stays: 'gone' };
  if (!hasResourceType(found.itself.xml, kind)) return { stays: hasResourceType(found.itself.xml, 'deleted-calendar') ? 'gone' : 'refused' };
  if (kind === 'calendar' && (await isTheDefaultCalendar(at, found.itself.xml))) return { stays: 'the_accounts_own' };
  if (hasAnotherName(unescapeXml(firstElementText(found.itself.xml, 'displayname') ?? ''), wasCalled)) return { stays: 'another_one' };
  if (found.members.length > 0) return { stays: 'not_empty' };
  const token = unescapeXml(firstElementText(found.itself.xml, 'sync-token') ?? '').trim();
  return { version: token, condition: /^[^\s<>]+$/.test(token) ? { If: `(<${token}>)` } : undefined };
}

/** Whether the server itself puts invitations in this calendar (`schedule-default-calendar-URL`, RFC 6638 §9.2). One that does not say has none. */
async function isTheDefaultCalendar({ url, authorization, request }: AtTheServer, itself: string): Promise<boolean> {
  const hrefIn = (xml: string, property: string): string | undefined => {
    const href = unescapeXml(firstElementText(firstElementText(xml, property) ?? '', 'href') ?? '').trim();
    return href !== '' && new URL(href, url).origin === new URL(url).origin ? new URL(href, url).toString() : undefined;
  };
  const ask = async (of: string, property: string): Promise<string | undefined> => {
    const answer = await requestWithDavRetry(() =>
      request({
        method: 'PROPFIND',
        url: of,
        body: `<?xml version="1.0" encoding="utf-8"?><D:propfind xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:prop><C:${property}/></D:prop></D:propfind>`,
        headers: { Depth: '0', 'Content-Type': 'application/xml', Authorization: authorization },
      }),
    );
    if (answer.status === 207) return hrefIn(answer.body, property);
    if (answer.status === 401 || answer.status >= 500) {
      throw new Error(`The target did not say which calendar is the account's own (HTTP ${answer.status}). Nothing was removed.`);
    }
    return undefined;
  };
  const principal = hrefIn(itself, 'current-user-principal');
  const inbox = principal === undefined ? undefined : await ask(principal, 'schedule-inbox-URL');
  const its = inbox === undefined ? undefined : await ask(inbox, 'schedule-default-calendar-URL');
  return its !== undefined && oneSpelling(its, url) === oneSpelling(url, url);
}

/** Look, and then remove what is empty, held to that. See the top of this file. */
export async function removeWhileEmpty(
  { url, authorization, request }: AtTheServer,
  how: {
    readonly look: () => Promise<EmptyOr>;
    readonly kind: RemovalKind;
    /** Whether what this server removes can be had back. Only then does something go that the server could not be held to. */
    readonly keptInABin: boolean;
    readonly onlyLook?: boolean;
  },
): Promise<PlaceRemoval> {
  const found = await how.look();
  if ('stays' in found) return found;
  if (found.condition === undefined && !how.keptInABin) return { stays: 'refused' };
  if (how.onlyLook) return { removed: how.kind };

  // No guest is mailed for a calendar that goes (RFC 6638 §8.1). Elsewhere nobody knows the header.
  const remove = (condition: Record<string, string> = {}) =>
    request({ method: 'DELETE', url, headers: { Authorization: authorization, 'Schedule-Reply': 'F', ...condition } });
  let answer: DavResponse;
  if (found.condition !== undefined) {
    answer = await requestWithDavRetry(() => remove(found.condition));
    if (answer.status === 412) {
      const now = await how.look();
      if ('stays' in now) return now;
      if (!how.keptInABin || now.version !== found.version) return { stays: 'refused' };
      answer = await remove();
    }
  } else {
    // Sent once, and not again after a while: by then the look that it rests on is old.
    answer = await remove();
  }

  const { status } = answer;
  if (status === 404 || status === 410) return { stays: 'gone' };
  // A 207 says that a part of it did not go (RFC 4918 §9.6.1), and of an empty one there are no parts.
  if (status === 207 || status === 401 || status === 408 || status === 423 || status === 429 || status >= 500 || status < 200) {
    throw new Error(`DELETE ${url} failed with status ${status}: ${davRefusalBody(answer.body)}`);
  }
  return status < 300 ? { removed: how.kind } : { stays: 'refused' };
}
