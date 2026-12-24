// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A Nextcloud's calendars, for tests without one: the listing that says whose
 * each is and who it is shared with, and what a calendar's share asks of it
 * (workplan 0171 T7). It holds no events.
 *
 * As strict as the real one where being kind would hide a mistake. A share is
 * a POST with an XML type, and anything else is no share. A person it does not
 * know, an address where an account's name belongs, the owner themselves and
 * somebody the account may not share with are passed over in silence, and the
 * answer is 200 all the same. An account is found by its name whatever the
 * capitals, and before Nextcloud 35 by its mail address as well (`before35`);
 * the answer is then under the name it was asked for, and only the account's
 * own `principal-URL` says what it is called. A search for an address finds
 * the ones it is a part of too, which
 * a Nextcloud's does not and another sabre/dav's can, so whoever asks has to
 * compare the whole of it. A group is shown by its bare name, which can be
 * somebody's as well. A calendar in the bin keeps its address, and is a calendar
 * like any other until one of its own properties is asked for too (`ITS_OWN`).
 * Sharing somebody else's is refused.
 *
 * The real one is asked the same in
 * `a-calendar-shared-again-at-nextcloud.integration.test.ts` (`apps/api`),
 * which runs where a Nextcloud does.
 */

import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { HttpClient, HttpRequestOptions, HttpResponse } from '../dav-http.types.ts';

export interface FakeAccount {
  /** The account's name, which is what it signs in with. */
  readonly name: string;
  readonly email?: string;
  /** It exists, and this server lets nobody share with it. */
  readonly notToShareWith?: boolean;
}

export interface FakeCalendar {
  readonly owner: string;
  /** The last part of its address. */
  readonly at: string;
  /** What people call it; its address where it has no other name. */
  readonly shown?: string;
  readonly inTheBin?: boolean;
  /** Who it is shared with, by their principal (`users/anna`, `groups/board`). */
  readonly shares: Map<string, 'read' | 'read-write'>;
}

/**
 * What a calendar keeps itself, where the server answers the rest for every one
 * alike: what it is, whose it is and who it is shared with. Only beside one of
 * these does a real Nextcloud say that a calendar is in the bin (seen on one,
 * 2026-12-24).
 */
const ITS_OWN = /<(?:[A-Za-z]+:)?(?:displayname|supported-calendar-component-set|deleted-at)[\s/>]/;

export const FAKE_CLOUD = 'https://cloud.example.org';
const DAV = '/remote.php/dav';
const PASSWORD = 'not-a-real-password';

export const calendarOf = (
  owner: string,
  at: string,
  shares: Record<string, 'read' | 'read-write'> = {},
  shown?: string,
): FakeCalendar => ({ owner, at, ...(shown ? { shown } : {}), shares: new Map(Object.entries(shares)) });

/** The stand-in behind a real address on this machine, for code that is given one and not a client. */
export async function onLoopback(cloud: HttpClient): Promise<{ readonly origin: string; readonly close: () => Promise<void> }> {
  const server = createServer((req, res) => {
    const parts: Buffer[] = [];
    req.on('data', (part: Buffer) => parts.push(part));
    req.on('end', () => {
      const headers = Object.fromEntries(Object.entries(req.headers).map(([name, value]) => [name, String(value)]));
      const body = Buffer.concat(parts).toString();
      void cloud.request({ url: `${FAKE_CLOUD}${req.url}`, method: req.method ?? 'GET', headers, body }).then((answer) => {
        res.writeHead(answer.status, answer.headers);
        res.end(answer.body);
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

export class FakeNextcloudCalendars implements HttpClient {
  readonly requests: HttpRequestOptions[] = [];
  readonly password = PASSWORD;
  private readonly accounts: ReadonlyArray<FakeAccount>;
  private readonly calendars: ReadonlyArray<FakeCalendar>;
  /** Set for a CalDAV server that is no Nextcloud: it keeps no list of who a calendar is shared with. */
  private readonly keepsNoList: boolean;
  /** Set for a Nextcloud before 35, which takes a mail address wherever it is asked for an account's name. */
  private readonly before35: boolean;

  constructor(
    accounts: ReadonlyArray<FakeAccount>,
    calendars: ReadonlyArray<FakeCalendar>,
    options: { readonly keepsNoList?: boolean; readonly before35?: boolean } = {},
  ) {
    this.accounts = accounts;
    this.calendars = calendars;
    this.keepsNoList = options.keepsNoList ?? false;
    this.before35 = options.before35 ?? false;
  }

  /** The requests that would change something. */
  get shared(): ReadonlyArray<HttpRequestOptions> {
    return this.requests.filter(({ method }) => method === 'POST');
  }

  request = (options: HttpRequestOptions): Promise<HttpResponse> => {
    this.requests.push(options);
    return Promise.resolve(this.answer(options));
  };

  private answer({ url, method, headers = {}, body }: HttpRequestOptions): HttpResponse {
    const header = (name: string) => Object.entries(headers).find(([key]) => key.toLowerCase() === name)?.[1] ?? '';
    const [who, password] = Buffer.from(header('authorization').replace(/^Basic /, ''), 'base64').toString().split(':');
    const me = this.accounts.find(({ name }) => name === who);
    if (!me || password !== PASSWORD) return error(401, 'NotAuthenticated');
    const { pathname } = new URL(url);
    if (!pathname.startsWith(DAV)) return error(404, 'NotFound');
    const path = pathname.slice(DAV.length).split('/').filter((part) => part !== '').map(decodeURIComponent);
    const xml = String(body ?? '');

    if (method === 'REPORT') {
      if (header('depth') !== '0' || !/principal-property-search/.test(xml)) return error(400, 'BadRequest');
      const wanted = unescaped(/<[A-Za-z]+:match>([^<]*)</.exec(xml)?.[1] ?? '').toLowerCase();
      return multistatus(this.accounts.filter((one) => one.email?.toLowerCase().includes(wanted)).map((one) => this.principal(one, xml)));
    }
    if (path[0] === 'principals' && path[1] === 'users' && path.length === 3 && method === 'PROPFIND') {
      const account = this.called(path[2]!);
      return account ? multistatus([this.principal(account, xml, path[2]!)]) : error(404, 'NotFound');
    }
    if (method === 'PROPFIND' && path.length === 0) return multistatus([responseOf(`${DAV}/`, xml, {})]);
    if (method === 'PROPFIND' && path[0] === 'calendars' && path[1] === me.name && path.length === 2) {
      if (header('depth') !== '1') return error(400, 'BadRequest');
      const home = responseOf(`${DAV}/calendars/${encodeURIComponent(me.name)}/`, xml, {
        resourcetype: '<d:resourcetype><d:collection/></d:resourcetype>',
        ...this.whose(me.name, me.name),
      });
      // Their own, and the ones shared with them, under an address in their own home.
      const theirs = this.calendars.filter(({ owner, shares }) => owner === me.name || shares.has(`users/${me.name}`));
      return multistatus([home, ...theirs.map((one) => this.collection(one, xml, me.name))]);
    }
    const calendar = this.calendars.find(({ owner, at }) => path[0] === 'calendars' && path[1] === owner && path[2] === at && path.length === 3);
    // Another account's calendars are not there for this one.
    if (!calendar || path[1] !== me.name) return error(404, 'NotFound');
    if (method === 'PROPFIND') return multistatus([this.collection(calendar, xml, me.name)]);
    if (method === 'POST') return this.share(calendar, header('content-type'), xml);
    return error(405, 'MethodNotAllowed');
  }

  private share(calendar: FakeCalendar, type: string, xml: string): HttpResponse {
    if (!/application\/xml|text\/xml/.test(type) || !/<[a-z]+:share[\s>]/i.test(xml) || this.keepsNoList) return error(501, 'NotImplemented');
    for (const [, set] of xml.matchAll(/<[a-z]+:set>([\s\S]*?)<\/[a-z]+:set>/gi)) {
      const [, name] = /<[a-z]+:href>principal:principals\/users\/([^<]*)<\/[a-z]+:href>/i.exec(set ?? '') ?? [];
      const account = this.called(decodeURIComponent(name ?? ''));
      if (!account || account.notToShareWith || account.name === calendar.owner) continue;
      calendar.shares.set(`users/${account.name}`, /<[a-z]+:read-write\s*\/>/i.test(set ?? '') ? 'read-write' : 'read');
    }
    return { status: 200, headers: { 'x-sabre-status': 'everything-went-well' }, body: '' };
  }

  /** The account a name is asked for. */
  private called(name: string): FakeAccount | undefined {
    const by = (of: (one: FakeAccount) => string | undefined) => this.accounts.find((one) => of(one)?.toLowerCase() === name.toLowerCase());
    return by((one) => one.name) ?? (this.before35 ? by((one) => one.email) : undefined);
  }

  private principal(account: FakeAccount, asked: string, askedFor = account.name): string {
    return responseOf(`${DAV}/principals/users/${encodeURIComponent(askedFor)}/`, asked, {
      displayname: `<d:displayname>${account.name}</d:displayname>`,
      // As sabre/dav writes it: the account's own name, with its spaces as they are.
      'principal-URL': `<d:principal-URL><d:href>${DAV}/principals/users/${account.name}/</d:href></d:principal-URL>`,
      ...(account.email ? { 'email-address': `<s:email-address>${account.email}</s:email-address>` } : {}),
    });
  }

  private whose(owner: string, asks: string): Record<string, string> {
    const principal = (name: string) => `<d:href>${DAV}/principals/users/${encodeURIComponent(name)}/</d:href>`;
    return {
      owner: `<d:owner>${principal(owner)}</d:owner>`,
      'current-user-principal': `<d:current-user-principal>${principal(asks)}</d:current-user-principal>`,
    };
  }

  private collection(calendar: FakeCalendar, asked: string, asks: string): string {
    const own = calendar.owner === asks;
    const shown = calendar.shown ?? calendar.at;
    const people = [...calendar.shares].map(
      ([principal, access]) =>
        `<oc:user><d:href>principal:principals/${principal}</d:href><oc:common-name>${principal.split('/').at(-1)}</oc:common-name><oc:invite-accepted/><oc:access><oc:${access}/></oc:access></oc:user>`,
    );
    return responseOf(`${DAV}/calendars/${encodeURIComponent(asks)}/${own ? calendar.at : `${calendar.at}_shared_by_${calendar.owner}`}/`, asked, {
      displayname: `<d:displayname>${own ? shown : `${shown} (${calendar.owner})`}</d:displayname>`,
      resourcetype: `<d:resourcetype><d:collection/>${calendar.inTheBin && ITS_OWN.test(asked) ? '<nc:deleted-calendar/>' : '<cal:calendar/>'}</d:resourcetype>`,
      ...(calendar.inTheBin ? { 'deleted-at': '<nc:deleted-at>1798126106</nc:deleted-at>' } : {}),
      'supported-calendar-component-set': '<cal:supported-calendar-component-set><cal:comp name="VEVENT"/></cal:supported-calendar-component-set>',
      ...this.whose(calendar.owner, asks),
      ...(this.keepsNoList ? {} : { invite: people.length > 0 ? `<oc:invite>${people.join('')}</oc:invite>` : '<oc:invite/>' }),
    });
  }
}

const unescaped = (text: string) => text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

/** One response with what it has of the properties that were asked for, and the others in a 404. */
function responseOf(href: string, asked: string, has: Readonly<Record<string, string>>): string {
  const prop = /<[A-Za-z]+:prop>(?![\s\S]*<[A-Za-z]+:prop>)([\s\S]*?)<\/[A-Za-z]+:prop>/.exec(asked)?.[1] ?? '';
  const names = [...prop.matchAll(/<(?:[A-Za-z]+:)?([\w-]+)[^>]*\/>/g)].map(([, name]) => name!);
  const propstat = (inside: string[], status: string) =>
    inside.length === 0 ? '' : `<d:propstat><d:prop>${inside.join('')}</d:prop><d:status>HTTP/1.1 ${status}</d:status></d:propstat>`;
  return `<d:response><d:href>${href}</d:href>${propstat(names.filter((n) => has[n]).map((n) => has[n]!), '200 OK')}${propstat(
    names.filter((n) => !has[n]).map((n) => `<x:${n} xmlns:x="unknown"/>`),
    '404 Not Found',
  )}</d:response>`;
}

const multistatus = (responses: ReadonlyArray<string>): HttpResponse => ({
  status: 207,
  headers: { 'content-type': 'application/xml; charset=utf-8' },
  body: `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav" xmlns:s="http://sabredav.org/ns" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.com/ns">${responses.join('')}</d:multistatus>`,
});

const error = (status: number, kind: string): HttpResponse => ({
  status,
  headers: { 'content-type': 'application/xml; charset=utf-8' },
  body: `<?xml version="1.0" encoding="utf-8"?><d:error xmlns:d="DAV:" xmlns:s="http://sabredav.org/ns"><s:exception>Sabre\\DAV\\Exception\\${kind}</s:exception><s:message>${kind}</s:message></d:error>`,
});
