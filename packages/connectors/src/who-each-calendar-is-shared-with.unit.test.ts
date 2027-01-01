// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO EACH CALENDAR IS SHARED WITH, as the three kinds of source say it
 * (workplan 0171 T7).
 *
 * Read for the sharing report and list alone. Two mistakes are guarded
 * against. A source that does not say is never "shared with nobody": then the
 * person whose calendar stops being shared at the switch is never told. And a
 * right is never read as more than it is: a group is no person, an invitation
 * nobody answered is no access, and somebody who only saw when a person is
 * busy did not see the events.
 *
 *  - CalDAV: the list of invited people that a server keeps on a calendar, in
 *    the listing that is asked for anyway, and only for the report.
 *  - Google: the access list of each calendar the account owns.
 *  - Microsoft: `calendarPermissions`, read since 2026-08-04, now with which
 *    calendar each right is on, and without the calendars of others.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { calendarSharingLine, log, missingCredentials, type CalendarFolder, type CalendarSource, type PermissionGrant, type PermissionListing } from '@openmig/shared';
import { CalDAVSource } from './caldav-source.ts';
import { scanCalendarSharing } from './calendar-sharing-scan.ts';
import type { HttpRequestOptions } from './dav-http.types.ts';
import { GoogleCalendarsWithSharing } from './google-calendar-sharing.ts';
import type { DriveResponse } from './google-drive-source.types.ts';
import { scanCalendarPermissions } from './graph-permission-scan.ts';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** What a test reads of a listing: which calendar, who, what they may do, and whether it is a link's. */
const rows = (listing: PermissionListing) =>
  listing.kind === 'listed'
    ? listing.grants.map((g) => [g.on, g.grantee ?? null, g.role, ...(g.viaLink ? ['link'] : [])])
    : `not read: ${listing.reason}`;
const grantsOf = (listing: PermissionListing): ReadonlyArray<PermissionGrant> => (listing.kind === 'listed' ? listing.grants : []);

describe('a CalDAV server says who was invited to a calendar', () => {
  const HOME = '/remote.php/dav/calendars/bea/';
  const principal = (name: string) => `<d:href>/remote.php/dav/principals/users/${name}/</d:href>`;
  const whose = (by: string) =>
    `<d:owner>${principal(by)}</d:owner><d:current-user-principal>${principal('bea')}</d:current-user-principal>`;

  /**
   * One collection as Nextcloud answers it: what it has in one propstat, and
   * every property it was asked for and does not have, empty, in a 404 one.
   */
  const collection = (path: string, name: string, has: string, hasNot = '', owner = 'bea', type = '<d:collection/><cal:calendar/>') => `
    <d:response><d:href>${path}</d:href>
      <d:propstat><d:prop><d:displayname>${name}</d:displayname><d:resourcetype>${type}</d:resourcetype>
        ${whose(owner)}${has}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>
      <d:propstat><d:prop>${hasNot}</d:prop><d:status>HTTP/1.1 404 Not Found</d:status></d:propstat>
    </d:response>`;
  /** The properties Nextcloud does not have, as it lists them back. */
  const NOT_THERE = '<cs:invite/><d:invite/><cs:publish-url/>';
  const home = collection(HOME, '', '', `<oc:invite/>${NOT_THERE}`, 'bea', '<d:collection/>');
  const calendar = (path: string, name: string, invited: string, hasNot = NOT_THERE) =>
    collection(`${HOME}${path}/`, name, invited, hasNot);
  const invited = (href: string, access: string, name = '', answered = '<oc:invite-accepted/>') =>
    `<oc:user><d:href>${href}</d:href>${name ? `<oc:common-name>${name}</oc:common-name>` : ''}${answered}<oc:access><oc:${access}/></oc:access></oc:user>`;
  const list = (...people: string[]) => (people.length === 0 ? '<oc:invite/>' : `<oc:invite>${people.join('')}</oc:invite>`);

  function server(responses: ReadonlyArray<string>, asks: { readonly readOwners?: boolean; readonly readSharing?: boolean } = { readSharing: true }) {
    const asked: HttpRequestOptions[] = [];
    const source = new CalDAVSource(
      { url: `https://cloud.example.org${HOME}`, username: 'bea', password: 'pw', ...asks },
      {
        httpClient: {
          request: async (o) => {
            asked.push(o);
            return {
              status: 207,
              headers: {},
              body: `<d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav" xmlns:oc="http://owncloud.org/ns" xmlns:cs="http://calendarserver.org/ns/">${responses.join('')}</d:multistatus>`,
            };
          },
        },
      },
    );
    return { source, asked, scan: () => scanCalendarSharing(() => source, ['bea', 'bea@example.org']) };
  }

  it('each person with what they may do, on the calendar the migration copies', async () => {
    const { scan } = server([
      home,
      calendar(
        'family',
        'Family',
        list(invited('principal:principals/users/anna', 'read-write', 'Anna'), invited('principal:principals/users/carl%20d', 'read')),
      ),
      calendar('work', 'Work', list()),
    ]);
    const listing = await scan();
    expect(rows(listing)).toEqual([
      ['Family', 'anna', 'read-write'],
      ['Family', 'carl d', 'read'],
    ]);
    // Which calendar: the path the pass keeps with every event it copies from
    // it, and the calendar's own name, which a test migration's marker is read in.
    expect(grantsOf(listing).map((g) => [g.subject, g.itemKey, g.ownName, g.parentKey])).toEqual([
      ['calendar', `${HOME}family/`, 'Family', undefined],
      ['calendar', `${HOME}family/`, 'Family', undefined],
    ]);
    // What is kept of the entry is its account and its access, and not what people call her.
    expect(grantsOf(listing)[0]!.raw).toBe(
      '<d:href>principal:principals/users/anna</d:href><oc:invite-accepted/><oc:access><oc:read-write/></oc:access>',
    );
  });

  it('shared with nobody is an answer, and it is only read off a server that keeps such a list', async () => {
    const nobody = server([home, calendar('family', 'Family', list()), calendar('work', 'Work', list())]);
    await expect(nobody.scan()).resolves.toEqual({ kind: 'listed', grants: [] });

    // A server that does not know the property, whichever way it says so.
    for (const hasNot of [`<oc:invite/>${NOT_THERE}`, '']) {
      const silent = server([home, calendar('family', 'Family', '', hasNot)]);
      const listing = await silent.scan();
      expect(rows(listing)).toContain('does not say who a calendar is shared with');
      expect(rows(listing)).toContain('This does not mean nothing is shared');
      expect(listing).toMatchObject({ reasonNl: expect.stringContaining('zegt niet met wie een agenda gedeeld is') as unknown });
    }
  });

  it("Apple's own list is on a shared calendar alone, so one that has it speaks for the ones that do not", async () => {
    const apple = `<cs:invite><cs:organizer><d:href>mailto:bea@example.org</d:href></cs:organizer>
      <cs:user><d:href>MAILTO:Dora@example.org</d:href><cs:invite-accepted/><cs:access><cs:read-write/></cs:access></cs:user></cs:invite>`;
    const { scan } = server([
      home,
      calendar('family', 'Family', apple, '<oc:invite/><d:invite/>'),
      calendar('work', 'Work', '', `<oc:invite/>${NOT_THERE}`),
    ]);
    expect(rows(await scan())).toEqual([['Family', 'Dora@example.org', 'read-write']]);
  });

  it('a calendar whose list the server refuses to give makes the whole answer "not read"', async () => {
    const refused = `<d:response><d:href>${HOME}work/</d:href>
      <d:propstat><d:prop><d:displayname>Work</d:displayname><d:resourcetype><d:collection/><cal:calendar/></d:resourcetype>${whose('bea')}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>
      <d:propstat><d:prop><oc:invite/></d:prop><d:status>HTTP/1.1 403 Forbidden</d:status></d:propstat></d:response>`;
    const { scan } = server([home, calendar('family', 'Family', list(invited('principal:principals/users/anna', 'read'))), refused]);
    expect(rows(await scan())).toContain('not read: ');
  });

  it('the standard’s own shape, a group, a team, an unanswered invitation, and the ones that have no access', async () => {
    const sharee = (href: string, access: string, status: string, name = '') =>
      `<d:sharee><d:href>${href}</d:href>${name ? `<d:prop><d:displayname>${name}</d:displayname></d:prop>` : ''}<d:share-access><d:${access}/></d:share-access><d:${status}/></d:sharee>`;
    const { scan } = server([
      home,
      calendar(
        'family',
        'Family',
        `<d:invite>${[
          sharee('mailto:bea@example.org', 'shared-owner', 'invite-accepted'),
          sharee('mailto:anna@example.org', 'read', 'invite-accepted', 'Anna'),
          sharee('mailto:carl@example.org', 'read-write', 'invite-noresponse'),
          sharee('mailto:dora@example.org', 'read', 'invite-declined'),
          sharee('mailto:emma@example.org', 'read', 'invite-invalid'),
          sharee('mailto:finn@example.org', 'no-access', 'invite-accepted'),
        ].join('')}</d:invite>`,
        '<oc:invite/><cs:invite/><cs:publish-url/>',
      ),
      calendar(
        'club',
        'Club',
        list(
          invited('principal:principals/groups/board', 'read', 'Board'),
          invited('principal:principals/circles/x7Tz', 'read-write', 'Walking club'),
          invited('/123456789/principal/', 'read', 'Gina'),
          invited('urn:uuid:0e3b', 'read'),
          invited('principal:principals/users/hugo', 'read-write-noschedule'),
        ),
      ),
    ]);
    expect(rows(await scan())).toEqual([
      ['Family', 'anna@example.org', 'read'],
      ['Family', 'carl@example.org', 'read-write (not answered)'],
      ['Club', 'Board', 'read (group)'],
      ['Club', 'Walking club', 'read-write (group)'],
      // An address that names no account and no address of anybody's: the name
      // the server gives, and that nobody knows who it is.
      ['Club', 'Gina', 'read (unknown)'],
      ['Club', null, 'read (unknown)'],
      ['Club', 'hugo', 'read-write-noschedule'],
    ]);
  });

  it('a public link is said, and its address, which opens the calendar, is kept nowhere', async () => {
    const published = '<cs:publish-url><d:href>https://cloud.example.org/remote.php/dav/public-calendars/s3cr3tT0ken</d:href></cs:publish-url>';
    const { scan } = server([home, calendar('club', 'Club', `${list()}${published}`, '<cs:invite/><d:invite/>')]);
    const listing = await scan();
    expect(rows(listing)).toEqual([['Club', null, 'read', 'link']]);
    expect(JSON.stringify(listing)).not.toContain('s3cr3tT0ken');
  });

  it("no row for a calendar somebody else shares, nor for the account's own access to its own", async () => {
    const { scan } = server([
      home,
      calendar('family', 'Family', list(invited('principal:principals/users/BEA', 'read-write'), invited('mailto:Bea@example.org', 'read'))),
      collection(`${HOME}rota_shared_by_anna/`, 'Rota', list(invited('principal:principals/users/carl', 'read')), NOT_THERE, 'anna'),
    ]);
    await expect(scan()).resolves.toEqual({ kind: 'listed', grants: [] });
  });

  it('a server that does not say whose a calendar is cannot say whose sharing it is either', async () => {
    const nobodys = `<d:response><d:href>${HOME}family/</d:href><d:propstat><d:prop><d:displayname>Family</d:displayname>
      <d:resourcetype><d:collection/><cal:calendar/></d:resourcetype>${list(invited('principal:principals/users/anna', 'read'))}</d:prop>
      <d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
    const listing = await server([nobodys]).scan();
    expect(rows(listing)).toContain('not read: ');
    // It will not say it later either, so nobody is told to try again.
    expect(listing).not.toHaveProperty('line');
  });

  it('nor is somebody whose sign-in is not complete', async () => {
    vi.spyOn(log, 'warn').mockImplementation(() => {});
    const listing = await scanCalendarSharing(() => {
      throw missingCredentials({ subject: 'caldav source', subjectNl: 'De CalDAV-bron', missing: ['password'], detailEn: 'It is needed.', detailNl: 'Dat is nodig.' });
    }, ['bea']);
    expect(listing.kind).toBe('not_discoverable');
    expect(listing).not.toHaveProperty('line');
  });

  it('an account the server lists no calendar of is not one that shares nothing', async () => {
    expect(rows(await server([home]).scan())).toContain('not read: ');
  });

  it('two calendars of one name are told apart, so neither is lost under the other', async () => {
    const { scan } = server([
      home,
      calendar('team', 'Team', list(invited('principal:principals/users/anna', 'read'))),
      calendar('team%202', 'Team', list(invited('principal:principals/users/anna', 'read'))),
    ]);
    const listing = await scan();
    expect(rows(listing)).toEqual([
      ['Team (team)', 'anna', 'read'],
      ['Team (team 2)', 'anna', 'read'],
    ]);
    expect(grantsOf(listing).map((g) => g.ownName)).toEqual(['Team', 'Team']);
  });

  it("the calendar's own name is never read from the people it is shared with", async () => {
    const people = `<d:invite><d:sharee><d:href>mailto:anna@example.org</d:href><d:prop><d:displayname>Anna</d:displayname></d:prop>
      <d:share-access><d:read/></d:share-access><d:invite-accepted/></d:sharee></d:invite>`;
    const listedFirst = `<d:response><d:href>${HOME}family/</d:href><d:propstat><d:prop>${people}${whose('bea')}
      <d:resourcetype><d:collection/><cal:calendar/></d:resourcetype><d:displayname>Family</d:displayname></d:prop>
      <d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
    expect(rows(await server([home, listedFirst]).scan())).toEqual([['Family', 'anna@example.org', 'read']]);
  });

  it('is asked for the report alone, and in the same requests', async () => {
    const answer = [home, calendar('family', 'Family', list(invited('principal:principals/users/anna', 'read')))];
    const requests: number[] = [];
    for (const asks of [{}, { readOwners: true }]) {
      const pass = server(answer, asks);
      const folders = await pass.source.listFolders();
      expect(folders.map((f) => f.sharedWith)).toEqual([undefined]);
      expect(pass.asked.map((o) => String(o.body ?? '')).join('')).not.toMatch(/invite|publish-url/);
      requests.push(pass.asked.length);
    }
    const report = server(answer);
    await report.scan();
    expect(requests).toEqual([report.asked.length, report.asked.length]);
    const body = report.asked.map((o) => String(o.body ?? '')).join('');
    for (const property of [
      '<OC:invite xmlns:OC="http://owncloud.org/ns"/>',
      '<CS:invite xmlns:CS="http://calendarserver.org/ns/"/>',
      '<D:invite/>',
      '<CS:publish-url xmlns:CS="http://calendarserver.org/ns/"/>',
      '<D:owner/>',
    ]) {
      expect(body).toContain(property);
    }
  });

  it('a server that did not answer is "not read just now", and nothing of what it said is shown or logged by name', async () => {
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => {});
    const source = new CalDAVSource(
      { url: `https://cloud.example.org${HOME}`, username: 'bea', password: 'pw', readSharing: true },
      { httpClient: { request: async () => ({ status: 503, headers: {}, body: '<html>Anna de Vries, room 12</html>' }) } },
    );
    vi.useFakeTimers();
    const scanned = scanCalendarSharing(() => source, ['bea']);
    await vi.advanceTimersByTimeAsync(120_000);
    const listing = await scanned;
    expect(rows(listing)).toContain('could not be read just now');
    expect(listing).toMatchObject({ reasonNl: expect.stringContaining('zojuist niet worden gelezen') as unknown });
    // And for the page, in one line (workplan 0052 T7).
    expect(listing).toMatchObject({ line: calendarSharingLine('again') });
    expect(JSON.stringify(listing)).not.toContain('Anna de Vries');
    expect(warn).toHaveBeenCalled();
  });

  it('a sign-in that has ended is one to make again, and an answer that does not pass is nothing to try later', async () => {
    vi.spyOn(log, 'warn').mockImplementation(() => {});
    const after = (thrown: unknown) =>
      scanCalendarSharing(
        () => ({
          listFolders: async () => {
            throw thrown;
          },
        }),
        ['bea'],
      );
    const refused = await after(Object.assign(new Error('the calendar server answered (401): no'), { status: 401 }));
    expect(refused).toMatchObject({ needs: 'signIn' });
    const forbidden = await after(Object.assign(new Error('the calendar server answered (403): no'), { status: 403 }));
    expect(forbidden).not.toHaveProperty('needs');
    for (const listing of [refused, forbidden]) {
      expect(listing).not.toHaveProperty('line');
      expect(JSON.stringify(listing)).not.toMatch(/Try again later|later opnieuw/);
    }
  });
});

describe('Google says who each calendar is shared with', () => {
  const folder = (id: string, name: string): CalendarFolder => ({ path: `/caldav/v2/${encodeURIComponent(id)}/events/`, name });
  const COURSE = 'c_188abc@group.calendar.google.com';
  const json = (body: unknown, status = 200): DriveResponse => ({
    ok: status === 200,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
    arrayBuffer: async () => new ArrayBuffer(0),
    headers: { get: () => null },
  });
  const refusal = (reason: string, message = 'No.') => ({ error: { code: 403, message, errors: [{ reason, message }] } });
  const BEA = { id: 'Bea@example.com', accessRole: 'owner', primary: true };

  /** The calendars CalDAV lists, and Google's answer to each address it is asked. */
  function google(folders: ReadonlyArray<CalendarFolder>, answers: Readonly<Record<string, DriveResponse | ReadonlyArray<DriveResponse>>>) {
    const inside = { listFolders: async () => folders, listSince: vi.fn() } as unknown as CalendarSource;
    const asked: URL[] = [];
    const left = new Map(Object.entries(answers).map(([path, answer]) => [path, Array.isArray(answer) ? [...(answer as DriveResponse[])] : [answer as DriveResponse]]));
    const source = new GoogleCalendarsWithSharing(inside, async (address) => {
      const url = new URL(address);
      asked.push(url);
      const next = left.get(decodeURIComponent(url.pathname.replace('/calendar/v3/', '')))?.shift();
      if (next === undefined) throw new Error('asked for something no test expects');
      return next;
    });
    return { asked, scan: () => scanCalendarSharing(() => source, ['bea@example.com']) };
  }
  const LIST = 'users/me/calendarList';
  const acl = (id: string) => `calendars/${id}/acl`;
  const rule = (type: string, value: string | undefined, role: string) => ({ role, scope: { type, ...(value ? { value } : {}) } });

  it('each rule of the access list of each calendar the account owns', async () => {
    const { scan, asked } = google(
      [folder('bea@example.com', 'Bea'), folder(COURSE, 'Course'), folder('anna@example.com', 'Anna')],
      {
        [LIST]: json({ items: [BEA, { id: COURSE, accessRole: 'owner', dataOwner: 'bea@example.com' }, { id: 'anna@example.com', accessRole: 'reader' }] }),
        [acl('Bea@example.com')]: json({
          items: [
            rule('user', 'bea@example.com', 'owner'),
            rule('user', 'carl@example.com', 'freeBusyReader'),
            rule('domain', 'example.com', 'freeBusyReader'),
          ],
        }),
        [acl(COURSE)]: [
          json({ items: [rule('user', 'BEA@example.com', 'owner'), rule('user', COURSE, 'owner'), rule('user', 'dora@example.com', 'writer')], nextPageToken: 'two' }),
          json({
            items: [
              rule('user', 'emma@example.com', 'none'),
              rule('group', 'staff@example.com', 'reader'),
              rule('default', undefined, 'reader'),
              rule('user', 'finn@example.com', 'writerWithoutPrivateAccess'),
              rule('somethingNew', 'gina@example.com', 'reader'),
            ],
          }),
        ],
      },
    );
    const listing = await scan();
    expect(rows(listing)).toEqual([
      ['Bea', 'carl@example.com', 'freeBusyReader'],
      ['Bea', 'example.com', 'freeBusyReader (domain)'],
      ['Course', 'dora@example.com', 'writer'],
      ['Course', 'staff@example.com', 'reader (group)'],
      ['Course', null, 'reader', 'link'],
      ['Course', 'finn@example.com', 'writerWithoutPrivateAccess'],
      ['Course', 'gina@example.com', 'reader (unknown)'],
    ]);
    expect(new Set(grantsOf(listing).map((g) => g.itemKey))).toEqual(
      new Set([`/caldav/v2/bea%40example.com/events/`, `/caldav/v2/${encodeURIComponent(COURSE)}/events/`]),
    );
    // Never the list of a calendar somebody else shares: that is theirs.
    expect(asked.map((url) => url.pathname).filter((path) => path.includes('anna'))).toEqual([]);
    const pages = asked.filter((url) => url.pathname.includes('c_188abc'));
    expect(pages.map((url) => url.searchParams.get('pageToken'))).toEqual([null, 'two']);
    expect(pages[0]!.searchParams.get('fields')).toBe('nextPageToken,items(role,scope)');
  });

  it("an account signed in under another spelling of its address is still no row of its own calendar's", async () => {
    const { scan } = google([folder('bea@example.com', 'Bea')], {
      [LIST]: json({ items: [{ id: 'bea@example.com', accessRole: 'owner', primary: true }] }),
      [acl('bea@example.com')]: json({ items: [rule('user', 'bea@example.com', 'owner'), rule('user', 'carl@example.com', 'reader')] }),
    });
    const spelled = await scan();
    expect(rows(spelled)).toEqual([['Bea', 'carl@example.com', 'reader']]);
  });

  it('Google refusing is "not read" with why, and never "shared with nobody"', async () => {
    vi.spyOn(log, 'warn').mockImplementation(() => {});
    const off = refusal('accessNotConfigured', 'Google Calendar API has not been used in project 1234 before or it is disabled.');
    for (const answers of [
      { [LIST]: json(off, 403) },
      { [LIST]: json({ items: [BEA] }), [acl('Bea@example.com')]: json(off, 403) },
    ]) {
      const listing = await google([folder('bea@example.com', 'Bea')], answers).scan();
      expect(rows(listing)).toContain('Google Calendar API');
      expect(rows(listing)).toContain('403 accessNotConfigured');
      expect(rows(listing)).toContain('This does not mean nothing is shared');
      expect(listing).toMatchObject({ reasonNl: expect.stringContaining('Google Calendar API') as unknown });
      // Google's sentence names the project, and is not repeated.
      expect(JSON.stringify(listing)).not.toContain('1234');
    }
    const refused = await google([folder('bea@example.com', 'Bea')], {
      [LIST]: json({ items: [BEA] }),
      [acl('Bea@example.com')]: json(refusal('forbidden'), 403),
    }).scan();
    expect(rows(refused)).toContain('Google did not say who each calendar is shared with (403 forbidden)');
    expect(rows(refused)).not.toContain('Google Calendar API');
  });

  it('one bad minute at Google is said as one, and nothing is kept of the calendars that did answer', async () => {
    vi.spyOn(log, 'warn').mockImplementation(() => {});
    const { scan } = google([folder('bea@example.com', 'Bea'), folder(COURSE, 'Course')], {
      [LIST]: json({ items: [BEA, { id: COURSE, accessRole: 'owner' }] }),
      [acl('Bea@example.com')]: json({ items: [rule('user', 'carl@example.com', 'reader')] }),
      [acl(COURSE)]: json({}, 500),
    });
    expect(rows(await scan())).toContain('could not be read just now (status 500)');
  });
});

describe('Microsoft 365 says who each calendar is shared with', () => {
  it('which calendar each right is on, no calendar of somebody else, and not the mailbox itself', async () => {
    const asked: string[] = [];
    const page = (value: unknown) => ({ status: 200, headers: {}, body: JSON.stringify({ value }) });
    const listing = await scanCalendarPermissions(
      'pat@example.org',
      async () => 't',
      {
        request: async ({ url }) => {
          asked.push(url);
          if (!url.includes('calendarPermissions')) {
            return page([
              { id: 'A=1', name: 'Calendar', isSharedWithMe: false },
              { id: 'B', name: 'Anna', isSharedWithMe: true },
              { id: 'C', name: 'Team' },
            ]);
          }
          return url.includes('/calendars/A%3D1/')
            ? page([
                { role: 'freeBusyRead', emailAddress: { name: 'My Organization' } },
                { role: 'write', emailAddress: { address: 'Pat@example.org' } },
                { role: 'read', emailAddress: { address: 'carl@example.org' } },
              ])
            : page([{ role: 'write', emailAddress: { address: 'dora@example.org' } }]);
        },
      },
      { applicationPermissions: true },
    );
    expect(rows(listing)).toEqual([
      ['pat@example.org — Calendar', 'My Organization', 'freeBusyRead'],
      ['pat@example.org — Calendar', 'carl@example.org', 'read'],
      ['pat@example.org — Team', 'dora@example.org', 'write'],
    ]);
    // The path the pass keeps with every event it copies from the calendar.
    expect(grantsOf(listing).map((g) => g.itemKey)).toEqual(['/calendars/A=1', '/calendars/A=1', '/calendars/C']);
    expect(asked[0]).toBe('https://graph.microsoft.com/v1.0/users/pat%40example.org/calendars?$select=id,name,isSharedWithMe');
    expect(asked.some((url) => url.includes('/calendars/B/'))).toBe(false);
  });
});
