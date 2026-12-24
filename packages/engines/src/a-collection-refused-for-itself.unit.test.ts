// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SERVER THAT WILL NOT MAKE ONE COLLECTION, AND ONE THAT IS IN TROUBLE
 * (2026-12-24; workplan 0055 T3 (e)).
 *
 * A pass leaves out the folder, calendar or address book a destination refuses
 * and goes on; it ends after three in a row that may be the destination itself.
 * Only the writer can say which of the two an answer was, so each DAV writer
 * marks a refusal it was given (`wouldNotMakeIt`), and none that said "busy"
 * until its retries ran out.
 *
 * And it says which names its words hold: the pass knows a calendar by its
 * name, while a DAV refusal gives the address made from it, the account, and
 * the account's other calendars. None of those is for the operator's log.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  classifyFailure,
  isAboutOneFolder,
  loggableWords,
  resetLogLevel,
  setLogLevel,
  statedFailureCategoryOf,
  type Ledger,
} from '@openmig/shared';
import { CalDAVTargetWriter, type HttpClient } from './caldav-target-writer.ts';
import { CardDAVTargetWriter } from './carddav-target-writer.ts';
import { WebDAVTargetWriter } from './webdav-target-writer.ts';

const TENANT = asTenantId('02b00000-e29b-41d4-a716-4466554402cc');
const MAPPING = asMappingId('02b00000-e29b-41d4-a716-4466554402dd');
const BASE = 'https://dav.example.net';
const USER = 'sam@example.com';
const ledger = { find: async () => undefined, recordIfAbsent: async () => undefined } as unknown as Ledger;

beforeEach(() => {
  setLogLevel('error');
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  resetLogLevel();
});

type Answer = { status: number; body?: string; headers?: Record<string, string> };

const properties = (href: string, prop: string) =>
  `<d:response><d:href>${href}</d:href><d:propstat><d:prop>${prop}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
const listing = (...responses: string[]): Answer => ({
  status: 207,
  body:
    '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav" ' +
    `xmlns:card="urn:ietf:params:xml:ns:carddav">${responses.join('')}</d:multistatus>`,
});

/** What the server says to a new collection, by its path where that matters. */
type Made = Answer | ((path: string) => Answer);

/**
 * An account with two collections of its own, on a server that answers `made`
 * to every new one, and `home` when asked where the account's own are.
 */
function account(made: Made, home?: Answer): HttpClient {
  const theirs = (kind: string) =>
    ['Jansen family', 'Choir'].map((name, i) =>
      properties(
        `/home/${i}/`,
        `<d:resourcetype><d:collection/><${kind}/></d:resourcetype><d:displayname>${name}</d:displayname>`,
      ),
    );
  return {
    async request(o) {
      const path = decodeURIComponent(new URL(o.url).pathname);
      const answer = ((): Answer => {
        if (o.method === 'MKCOL' || o.method === 'MKCALENDAR') return typeof made === 'function' ? made(path) : made;
        if (path === '/.well-known/caldav' || path === '/.well-known/carddav')
          return listing(properties('/', '<d:current-user-principal><d:href>/principal/</d:href></d:current-user-principal>'));
        if (path === '/principal/' && home) return home;
        if (path === '/principal/')
          return listing(
            properties(
              path,
              '<cal:calendar-home-set><d:href>/home/</d:href></cal:calendar-home-set>' +
                '<card:addressbook-home-set><d:href>/home/</d:href></card:addressbook-home-set>',
            ),
          );
        if (path === '/home/') {
          const kind = String(o.body).includes('caldav') ? 'cal:calendar' : 'card:addressbook';
          return listing(properties(path, '<d:resourcetype><d:collection/></d:resourcetype>'), ...theirs(kind));
        }
        return { status: 404 };
      })();
      return { status: answer.status, body: answer.body ?? '', headers: answer.headers ?? {} };
    },
  };
}

const config = { url: BASE, username: USER, password: 'app-password' };
const deps = (made: Made, home?: Answer) => ({
  ledger,
  tenantId: TENANT,
  mappingId: MAPPING,
  httpClient: account(made, home),
});

const WRITERS: ReadonlyArray<readonly [string, (made: Made, home?: Answer) => Promise<unknown>]> = [
  ['a folder', (made) => new WebDAVTargetWriter(config, deps(made)).ensureDirectory({ path: 'Tax returns/2024' } as never)],
  [
    'a calendar',
    (made, home) =>
      new CalDAVTargetWriter(config, { ...deps(made, home), domain: 'calendar' }).ensureCalendar({
        name: 'Tax returns',
        path: '/calendars/owner/x/',
        components: ['VEVENT'],
      } as never),
  ],
  [
    'an address book',
    (made) =>
      new CardDAVTargetWriter(config, deps(made)).ensureContactFolder({ name: 'Tax returns', path: '/books/owner/x/' } as never),
  ],
];

async function refusalOf(write: Promise<unknown>): Promise<Error> {
  const settled = write.then(
    () => undefined,
    (err: unknown) => err,
  );
  await vi.runAllTimersAsync(); // the waits between the tries at a busy server
  const failure = await settled;
  expect(failure, 'it was made').toBeInstanceOf(Error);
  return failure as Error;
}

const categoryOf = (failure: Error) => classifyFailure(failure.message, 'target', statedFailureCategoryOf(failure));

describe.each(WRITERS)('%s the server will not make', (_what, write) => {
  it.each([
    [403, 'Maximum number of collections reached', 'target_refused'],
    [400, 'that name is not allowed', 'target_refused'],
    [507, 'Insufficient Storage', 'target_full'],
  ] as const)('is an answer about that one: %i %s', async (status, body, category) => {
    const failure = await refusalOf(write({ status, body }));

    expect(isAboutOneFolder(failure)).toBe(true);
    expect(categoryOf(failure)).toBe(category);
    expect(failure.message).toContain(body);
  });

  it.each([503, 423, 429])('is not, while the server says %i to every try: that may be the server', async (status) => {
    expect(isAboutOneFolder(await refusalOf(write({ status, body: 'try again later' })))).toBe(false);
  });

  it.each([403, 503])('leaves no name in the operator’s words for it (%i)', async (status) => {
    const failure = await refusalOf(write({ status, body: 'refused' }));

    expect(failure.message).toMatch(/tax.returns/i);
    expect(loggableWords(failure)).not.toMatch(/tax|sam@|Jansen|Choir/i);
    expect(loggableWords(failure)).toContain(`status ${status}`);
  });
});

describe('a calendar refused where we asked, on a server that would not say where the account keeps its own', () => {
  it('is not an answer about that one: it was never asked for at the right place', async () => {
    const [, makeACalendar] = WRITERS[1]!;
    const failure = await refusalOf(makeACalendar({ status: 404 }, { status: 500, body: 'the database is away' }));

    expect(failure.message).toContain("Looking for this account's own calendars failed too");
    expect(isAboutOneFolder(failure)).toBe(false);
    expect(loggableWords(failure)).not.toMatch(/tax|sam@|Jansen|Choir/i);
  });
});

describe('a calendar the server says it made, and that is nowhere', () => {
  it('is an answer about that one too, with no name in the operator’s words', async () => {
    const [, makeACalendar] = WRITERS[1]!;
    const failure = await refusalOf(makeACalendar((path) => ({ status: path.startsWith('/home/') ? 201 : 404 })));

    expect(failure.message).toContain('was answered 201, but no calendar is there');
    expect(isAboutOneFolder(failure)).toBe(true);
    expect(loggableWords(failure)).not.toMatch(/tax|sam@|Jansen|Choir/i);
  });
});
