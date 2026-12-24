// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Who somebody is at a Nextcloud (ADR-0032; workplans 0104 and 0171 T7).
 *
 * The sharing list has a person by the word the old system had for them, which
 * is mostly an address. A share in an account there, of a file
 * (`nextcloud-ocs.ts`) or of a calendar (`nextcloud-calendar-share.ts`), is
 * made under the account's own name, and this finds it.
 *
 * ## The server's yes to a name is not enough
 *
 * A Nextcloud before 35 finds an account by its mail address wherever it is
 * asked for a name (`userExists`, read in the code of 34.0.7), takes the first
 * where several have that address, and answers as if the address was the name:
 *
 *  - a calendar goes to the right account, and is listed under another name
 *    than the one that was asked for;
 *  - a file's share is kept under the address, which is no account's name. So
 *    the person never gets it, and the answer is 200 all the same.
 *
 * Since 35 both answer that there is nobody by that name.
 *
 * So the account is asked for its own name (`DAV:principal-URL`, which a
 * server has to give, RFC 3744 §4.2). Where that is another one than was asked
 * for, and where there is nobody by that name, an address is looked up as an
 * address: each account's whole address is compared, since a search may match
 * a part of one, and several are seen as several. One answer, whatever the
 * version.
 */

import { davElement, firstPlainTextOf, textsOf } from '@openmig/shared';
import type { HttpClient, HttpResponse } from './dav-http.types.ts';

const PREFIX = /^[A-Za-z][\w-]*:/;
const itself = (rest: string): boolean => (rest === '' || /^\s/.test(rest)) && !rest.endsWith('/');
/** An element of a DAV answer by its name, whatever prefix the server gives it. */
export const davNamed = (name: string) => davElement(name, PREFIX, { optionalPrefix: true, after: itself });
export const RESPONSE = davNamed('response');
export const HREF = davNamed('href');
const EMAIL = davNamed('email-address');
const PRINCIPAL_URL = davNamed('principal-URL');

export const xmlDecoded = (text: string): string =>
  text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');
const xmlEncoded = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** An account's name from its address, `…/principals/users/<name>/`; undefined for any other address. */
export function accountIn(href: string | undefined): string | undefined {
  const name = /\/principals\/users\/([^/]+)\/?$/.exec(xmlDecoded(href ?? '').trim())?.[1];
  if (name === undefined) return undefined;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** Account names are one name whatever their capitals, as Nextcloud reads them. */
export const sameAccount = (a: string | undefined, b: string | undefined): boolean =>
  a !== undefined && b !== undefined && a.toLowerCase() === b.toLowerCase();

/** Whose sign-in goes with a question, and what sends it. */
export interface DavSignIn {
  readonly username: string;
  readonly password: string;
  readonly httpClient: HttpClient;
}

/** One DAV question, asked as that account. */
export function askDav(
  { username, password, httpClient }: DavSignIn,
  { method, url, body, depth }: { readonly method: string; readonly url: string; readonly body: string; readonly depth?: string },
): Promise<HttpResponse> {
  return httpClient.request({
    method,
    url,
    body: `<?xml version="1.0" encoding="utf-8"?>\n${body}`,
    headers: {
      Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`,
      'Content-Type': 'application/xml; charset=utf-8',
      ...(depth === undefined ? {} : { Depth: depth }),
    },
  });
}

/** A status that is about the sign-in or the server, and says nothing of what was asked. */
export const isServersOwn = (status: number): boolean => status === 401 || status === 429 || status >= 500;

export interface WhoIsThere {
  /** The accounts it can be, each by its own name there: nobody, the one, or several that have the address. */
  readonly accounts: ReadonlyArray<string>;
  /** This server takes an address for an account's name, so nothing may be shared under the address itself. */
  readonly takesAddresses: boolean;
  /** Set where the server's answer was about itself or the sign-in: what it answered, and to which question. */
  readonly unanswered?: { readonly status: number; readonly asking: string };
}

/** Which account a person is, given the name of one or the address that one has. `accounts` ends in `/principals/users/`. */
export async function whoIsThere(signIn: DavSignIn, accounts: string, person: string): Promise<WhoIsThere> {
  const asked = person.trim();
  const byName = await askDav(signIn, {
    method: 'PROPFIND',
    url: `${accounts}${encodeURIComponent(asked)}/`,
    body: '<D:propfind xmlns:D="DAV:"><D:prop><D:principal-URL/></D:prop></D:propfind>',
    depth: '0',
  });
  if (isServersOwn(byName.status)) {
    return { accounts: [], takesAddresses: false, unanswered: { status: byName.status, asking: 'for an account by its name' } };
  }
  const called = byName.status === 207 ? accountIn(firstPlainTextOf(textsOf(byName.body, PRINCIPAL_URL)[0] ?? '', HREF, true)) : undefined;
  if (called !== undefined && sameAccount(called, asked)) return { accounts: [called], takesAddresses: false };
  const takesAddresses = called !== undefined;
  if (!asked.includes('@')) return { accounts: [], takesAddresses };

  const byAddress = await askDav(signIn, {
    method: 'REPORT',
    url: new URL('../../', accounts).href,
    body:
      '<D:principal-property-search xmlns:D="DAV:"><D:property-search><D:prop><S:email-address xmlns:S="http://sabredav.org/ns"/></D:prop>' +
      `<D:match>${xmlEncoded(asked)}</D:match></D:property-search>` +
      '<D:prop><S:email-address xmlns:S="http://sabredav.org/ns"/></D:prop><D:apply-to-principal-collection-set/></D:principal-property-search>',
    depth: '0',
  });
  if (isServersOwn(byAddress.status)) {
    return { accounts: [], takesAddresses, unanswered: { status: byAddress.status, asking: 'for an account by its address' } };
  }
  const found = (byAddress.status === 207 ? textsOf(byAddress.body, RESPONSE) : [])
    .filter((response) => sameAccount(xmlDecoded(firstPlainTextOf(response, EMAIL, true) ?? '').trim(), asked))
    .map((response) => accountIn(firstPlainTextOf(response, HREF, true)))
    .filter((name) => name !== undefined);
  return { accounts: [...new Set(found)], takesAddresses };
}
