// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE EACH CALENDAR IS, as the three kinds of source read it (workplan 0171
 * T6).
 *
 * A calendar somebody else shares is left to its owner's migration, so each
 * source has to say which ones those are, and must say nothing where its
 * server does not: read as "yours", a colleague's calendar would be copied
 * without a word; read as "not yours", the account's own would stay behind.
 *
 *  - CalDAV: `DAV:owner` beside `DAV:current-user-principal`, in the listing
 *    that is asked for anyway, and only where a migration decides by it.
 *  - Google, whose CalDAV does not say: its Calendar API's list, beside it.
 *  - Microsoft: `isSharedWithMe` and `owner`, which Graph's listing holds.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { log, type CalendarFolder, type CalendarSource, type TokenProvider } from '@openmig/shared';
import { CalDAVSource } from './caldav-source.ts';
import type { HttpRequestOptions } from './dav-http.types.ts';
import { GoogleCalendarsWithOwners } from './google-calendar-owners.ts';
import type { DriveResponse } from './google-drive-source.types.ts';
import { GraphCalendarSource } from './graph-calendar-source.ts';
import { fakeGraphCalendars, type FakeCalendar } from './__testing__/graph-calendar-fake.ts';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** What a test reads of a listing: each calendar's name, and whose it is said to be. */
const whose = (folders: ReadonlyArray<CalendarFolder>) =>
  Object.fromEntries(folders.map((folder) => [folder.name, folder.ownership]));

describe('a CalDAV server says whose each calendar is', () => {
  const HOME = '/remote.php/dav/calendars/bea/';
  const principal = (name: string) => `<d:href>/remote.php/dav/principals/users/${name}/</d:href>`;

  /** One collection as Nextcloud writes it, with what the listing asked about its owner. */
  const collection = (path: string, name: string, about: string, type = '<d:collection/><cal:calendar/>'): string => `
    <d:response><d:href>${path}</d:href><d:propstat><d:prop>
      <d:displayname>${name}</d:displayname><d:resourcetype>${type}</d:resourcetype>${about}
    </d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  const owned = (by: string, asks = 'bea', shown?: string): string =>
    `<d:owner>${principal(by)}</d:owner>
     <d:current-user-principal>${principal(asks)}</d:current-user-principal>
     ${shown === undefined ? '' : `<nc:owner-displayname>${shown}</nc:owner-displayname>`}`;
  const home = collection(HOME, '', owned('bea'), '<d:collection/>');

  function listing(responses: ReadonlyArray<string>, asks: { readonly readOwners?: boolean } = { readOwners: true }) {
    const asked: HttpRequestOptions[] = [];
    const source = new CalDAVSource(
      {
        url: `https://cloud.example.org${HOME}`,
        username: 'bea',
        password: 'pw',
        ...asks,
      },
      {
        httpClient: {
          request: async (o) => {
            asked.push(o);
            return {
              status: 207,
              headers: {},
              body: `<d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav" xmlns:nc="http://nextcloud.com/ns">${responses.join('')}</d:multistatus>`,
            };
          },
        },
      },
    );
    return { source, asked };
  }

  it("its owner is another person: somebody else's, and named as people know them", async () => {
    const { source } = listing([
      home,
      collection(`${HOME}personal/`, 'Personal', owned('bea', 'bea', 'Bea')),
      collection(`${HOME}team_shared_by_anna/`, 'Team (Anna)', owned('anna', 'bea', 'Anna de Vries &amp; co')),
      collection(`${HOME}rota_shared_by_carl/`, 'Rota', owned('carl')),
    ]);
    expect(whose(await source.listFolders())).toEqual({
      Personal: { owned: true },
      'Team (Anna)': { owned: false, owner: 'Anna de Vries & co' },
      // No name for people: the one in the address of the owner, as it is written there.
      Rota: { owned: false, owner: 'carl' },
    });
  });

  it("the same person written three ways is one person, and theirs is the account's own", async () => {
    const written = (href: string, name: string) =>
      collection(`${HOME}${name}/`, name, `<d:owner><d:href>${href}</d:href></d:owner><d:current-user-principal>${principal('Bea%20B')}</d:current-user-principal>`);
    const { source } = listing([
      written('https://cloud.example.org/remote.php/dav/principals/users/bea%20b', 'host'),
      written('/remote.php/dav/principals/users/BEA%20B/', 'capitals'),
      written(' /remote.php/dav/principals/users/bea b/ ', 'spaces'),
    ]);
    expect(whose(await source.listFolders())).toEqual({
      host: { owned: true },
      capitals: { owned: true },
      spaces: { owned: true },
    });
  });

  it('an address that is only a number names nobody, so the owner is not named', async () => {
    const at = (id: string) => `<d:href>/${id}/principal/</d:href>`;
    const about = (owner: string) => `<d:owner>${at(owner)}</d:owner><d:current-user-principal>${at('111')}</d:current-user-principal>`;
    const { source } = listing([
      collection(`${HOME}mine/`, 'Mine', about('111')),
      collection(`${HOME}theirs/`, 'Theirs', about('222')),
    ]);
    expect(whose(await source.listFolders())).toEqual({ Mine: { owned: true }, Theirs: { owned: false } });
  });

  it('only shared calendars: the calendar home itself shows that the comparison works', async () => {
    const { source } = listing([home, collection(`${HOME}team/`, 'Team', owned('anna', 'bea', 'Anna'))]);
    expect(whose(await source.listFolders())).toEqual({ Team: { owned: false, owner: 'Anna' } });
  });

  it('a server whose owners never compare with its callers says nothing, so its calendars are copied', async () => {
    const about = `<d:owner><d:href>/accounts/17/</d:href></d:owner><d:current-user-principal>${principal('bea')}</d:current-user-principal>`;
    const { source } = listing([
      collection(HOME, '', about, '<d:collection/>'),
      collection(`${HOME}personal/`, 'Personal', about),
    ]);
    expect(whose(await source.listFolders())).toEqual({ Personal: undefined });
  });

  it('a server that does not answer the question says nothing', async () => {
    const unknown = `</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>
      <d:propstat><d:prop><d:owner/><d:current-user-principal/><nc:owner-displayname/></d:prop>
      <d:status>HTTP/1.1 404 Not Found</d:status></d:propstat><d:propstat><d:prop>`;
    const nobody = '<d:owner/><d:current-user-principal><d:unauthenticated/></d:current-user-principal>';
    for (const about of [unknown, nobody, '']) {
      const { source } = listing([
        collection(HOME, '', about, '<d:collection/>'),
        collection(`${HOME}personal/`, 'Personal', about),
      ]);
      expect(whose(await source.listFolders()), about).toEqual({ Personal: undefined });
    }
  });

  it('one calendar without an owner is not said to be anybody’s, beside the ones that are', async () => {
    const { source } = listing([
      collection(`${HOME}personal/`, 'Personal', owned('bea')),
      collection(`${HOME}birthdays/`, 'Birthdays', `<d:current-user-principal>${principal('bea')}</d:current-user-principal>`),
    ]);
    expect(whose(await source.listFolders())).toEqual({ Personal: { owned: true }, Birthdays: undefined });
  });

  it('is asked only where a migration decides by it, and in the same one request', async () => {
    const answer = [home, collection(`${HOME}team/`, 'Team', owned('anna'))];
    const without = listing(answer, {});
    expect(whose(await without.source.listFolders())).toEqual({ Team: undefined });
    const withOwners = listing(answer);
    expect(whose(await withOwners.source.listFolders())).toEqual({ Team: { owned: false, owner: 'anna' } });

    const bodies = (of: ReadonlyArray<HttpRequestOptions>) => of.map((o) => String(o.body ?? ''));
    expect(withOwners.asked).toHaveLength(without.asked.length);
    expect(bodies(without.asked).join('')).not.toMatch(/owner|nextcloud\.com/);
    // Taken out again, the listing is the same request to the letter.
    const property = '\n          <D:owner/>\n          <D:current-user-principal/>\n          <NC:owner-displayname xmlns:NC="http://nextcloud.com/ns"/>';
    const taken = bodies(withOwners.asked).map((body) => body.split(property).join(''));
    expect(taken).toEqual(bodies(without.asked));
    expect(bodies(withOwners.asked).join('')).toContain(property);
  });
});

describe('Google says whose each calendar is', () => {
  const folder = (id: string, name: string): CalendarFolder => ({
    path: `/caldav/v2/${encodeURIComponent(id)}/events/`,
    name,
  });
  const COURSE = 'c_188abc@group.calendar.google.com';
  const HOLIDAYS = 'en.dutch#holiday@group.v.calendar.google.com';

  const json = (body: unknown, status = 200, headers: Record<string, string> = {}): DriveResponse => ({
    ok: status === 200,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
    arrayBuffer: async () => new ArrayBuffer(0),
    headers: { get: (name) => headers[name.toLowerCase()] ?? null },
  });
  const refusal = (reason: string, message = 'No.') => ({ error: { code: 403, message, errors: [{ reason, message }] } });

  /** The calendars CalDAV lists, and Google's answers beside them, in order. */
  function google(folders: ReadonlyArray<CalendarFolder>, answers: ReadonlyArray<DriveResponse | Error>) {
    const listSince = vi.fn(async () => ({ items: [], nextCursor: { value: 'next' } }));
    const inside = { listFolders: async () => folders, listSince } as unknown as CalendarSource;
    const asked: URL[] = [];
    const left = [...answers];
    const source = new GoogleCalendarsWithOwners(inside, async (url) => {
      asked.push(new URL(url));
      const next = left.shift();
      if (next === undefined) throw new Error('asked once too often');
      if (next instanceof Error) throw next;
      return next;
    });
    return { source, asked, listSince };
  }

  const MINE = folder('bea@example.com', 'Bea');
  const ROLES = ['writer', 'reader', 'freeBusyReader', 'writerWithoutPrivateAccess'];

  it("a calendar it owns is its own; every other one is somebody else's, with the owner's address", async () => {
    const { source, asked } = google(
      [MINE, folder(COURSE, 'Course'), folder('anna@example.com', 'Anna'), folder('dirk@mycalendar.google.com', 'Dirk'), folder('team@group.calendar.google.com', 'Team'), folder(HOLIDAYS, 'Holidays')],
      [
        json({
          items: [
            { id: 'Bea@Example.com', accessRole: 'owner' },
            { id: COURSE, accessRole: 'owner', dataOwner: 'bea@example.com' },
            // A person's first calendar has no `dataOwner`: its id is their address.
            { id: 'anna@example.com', accessRole: 'reader' },
            { id: 'dirk@mycalendar.google.com', accessRole: 'reader' },
            { id: 'team@group.calendar.google.com', accessRole: 'writer', dataOwner: 'carl@example.com' },
            { id: HOLIDAYS, accessRole: 'reader' },
          ],
        }),
      ],
    );
    expect(whose(await source.listFolders())).toEqual({
      Bea: { owned: true },
      Course: { owned: true },
      Anna: { owned: false, owner: 'anna@example.com' },
      Dirk: { owned: false, owner: 'dirk@mycalendar.google.com' },
      Team: { owned: false, owner: 'carl@example.com' },
      // One it follows. Its id is no address of anybody's, so nobody is named.
      Holidays: { owned: false },
    });
    expect(asked).toHaveLength(1);
    expect(`${asked[0]!.origin}${asked[0]!.pathname}`).toBe('https://www.googleapis.com/calendar/v3/users/me/calendarList');
    expect(Object.fromEntries(asked[0]!.searchParams)).toEqual({
      maxResults: '250',
      showHidden: 'true',
      fields: 'nextPageToken,items(id,accessRole,dataOwner)',
    });
  });

  it('any role but the owner’s is somebody else’s calendar, and no role says nothing', async () => {
    for (const accessRole of ROLES) {
      const { source } = google([folder(COURSE, 'Course')], [json({ items: [{ id: COURSE, accessRole }] })]);
      expect(whose(await source.listFolders()), accessRole).toEqual({ Course: { owned: false } });
    }
    const silent = google([folder(COURSE, 'Course'), MINE], [json({ items: [{ id: COURSE }] })]);
    expect(whose(await silent.source.listFolders())).toEqual({ Course: undefined, Bea: undefined });
  });

  it('reads every page of a long list, and stops at a page handed back twice', async () => {
    const { source, asked } = google(
      [MINE, folder(COURSE, 'Course')],
      [
        json({ items: [{ id: 'bea@example.com', accessRole: 'owner' }], nextPageToken: 'two' }),
        json({ items: [{ id: COURSE, accessRole: 'reader' }] }),
      ],
    );
    expect(whose(await source.listFolders())).toEqual({ Bea: { owned: true }, Course: { owned: false } });
    expect(asked.map((url) => url.searchParams.get('pageToken'))).toEqual([null, 'two']);

    const page = json({ items: [], nextPageToken: 'again' });
    await expect(google([MINE], [page, page, page]).source.listFolders()).rejects.toThrow('the same page twice');
  });

  it('the Calendar API not turned on: nothing is said, everything is copied, and the log says why', async () => {
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => {});
    for (const [answer, words] of [
      [json(refusal('accessNotConfigured', 'Google Calendar API has not been used in project 1234 before.'), 403), '403 accessNotConfigured'],
      [json(refusal('insufficientPermissions'), 403), '403 insufficientPermissions'],
      [json({}, 404), '(404)'],
      [json({}, 400), '(400)'],
    ] as const) {
      warn.mockClear();
      const { source } = google([MINE, folder(COURSE, 'Course')], [answer]);
      expect(whose(await source.listFolders()), words).toEqual({ Bea: undefined, Course: undefined });
      expect(warn).toHaveBeenCalledTimes(1);
      const said = String(warn.mock.calls[0]![0]);
      expect(said).toContain(words);
      expect(said).toContain('docs/google-workspace-setup.md');
      // Neither a calendar's name nor the number of the project.
      expect(said).not.toMatch(/Bea|Course|1234/);
    }
  });

  it('a failure that passes fails the listing, so a bad minute never copies a colleague’s calendar', async () => {
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => {});
    for (const answer of [json(refusal('backendError'), 500), json({}, 401), json({}, 502), new TypeError('fetch failed')]) {
      await expect(google([MINE], [answer]).source.listFolders()).rejects.toThrow();
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it('a rate limit is waited out once, and a second one fails the listing', async () => {
    vi.useFakeTimers();
    const limited = json(refusal('rateLimitExceeded'), 403);
    const answered = json({ items: [{ id: COURSE, accessRole: 'reader' }] });
    const once = google([folder(COURSE, 'Course')], [limited, answered]);
    const listed = once.source.listFolders();
    await vi.advanceTimersByTimeAsync(999);
    expect(once.asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(whose(await listed)).toEqual({ Course: { owned: false } });

    const twice = google([folder(COURSE, 'Course')], [json({}, 429, { 'retry-after': '3' }), json({}, 429)]);
    const failed = expect(twice.source.listFolders()).rejects.toThrow('(429)');
    await vi.advanceTimersByTimeAsync(3_000);
    await failed;
  });

  it('reads the events as before', async () => {
    const { source, listSince } = google([MINE], []);
    const since = new Date(0);
    await expect(source.listSince(MINE, { value: 'from' }, { since })).resolves.toEqual({ items: [], nextCursor: { value: 'next' } });
    expect(listSince).toHaveBeenCalledWith(MINE, { value: 'from' }, { since });
  });
});

describe('Microsoft says whose each calendar is', () => {
  const token = async () => ({ accessToken: 't', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 });
  function outlook(calendars: ReadonlyArray<Omit<FakeCalendar, 'events'>>) {
    const fake = fakeGraphCalendars(calendars.map((calendar) => ({ ...calendar, events: [] })));
    const tokens = { getToken: token, refresh: token } as unknown as TokenProvider;
    return { source: new GraphCalendarSource(tokens, 'tenant', undefined, { httpClient: fake.client }), fake };
  }

  it('by its own mark, with the address of the person who shared it, and the same request as before', async () => {
    const bea = { name: 'Bea', address: 'bea@example.com' };
    const { source, fake } = outlook([
      { id: 'A', name: 'Calendar', isSharedWithMe: false, owner: bea },
      { id: 'B', name: 'Anna', isSharedWithMe: true, owner: { name: 'Anna de Vries', address: 'anna@example.com' } },
      { id: 'C', name: 'Carl', isSharedWithMe: true, owner: { name: 'Carl' } },
      { id: 'D', name: 'Dora', isSharedWithMe: true },
      // A holiday calendar the person added: theirs, though they cannot write in it.
      { id: 'E', name: 'Holidays', canEdit: false, isSharedWithMe: false, owner: bea },
    ]);
    expect(whose(await source.listFolders())).toEqual({
      Calendar: { owned: true },
      Anna: { owned: false, owner: 'anna@example.com' },
      Carl: { owned: false, owner: 'Carl' },
      Dora: { owned: false },
      Holidays: { owned: true },
    });
    expect(fake.requests.map((request) => request.url)).toEqual(['https://graph.microsoft.com/v1.0/me/calendars']);
  });

  it('without the mark nothing is said, whoever is named as the owner', async () => {
    const { source } = outlook([{ id: 'A', name: 'Calendar', owner: { address: 'somebody@example.com' } }]);
    expect(whose(await source.listFolders())).toEqual({ Calendar: undefined });
  });
});
