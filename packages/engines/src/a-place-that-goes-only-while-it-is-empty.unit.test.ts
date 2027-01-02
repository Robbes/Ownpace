// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * FOLDERS, CALENDARS AND ADDRESS BOOKS THAT WE MADE (workplan 0190, 2027-01-02): each is told once, as the server said that it made it, and goes again
 * only while nothing is in it. A DELETE takes along whatever is in a collection, so what could not be seen, or came in meanwhile, has to keep it.
 */
import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, canOnlyLook, hasPlaces, type Ledger, type PlaceMade } from '@openmig/shared';
import { CalDAVTargetWriter } from './caldav-target-writer.ts';
import { CardDAVTargetWriter } from './carddav-target-writer.ts';
import { WebDAVTargetWriter } from './webdav-target-writer.ts';
import { davAccount, type DavAccount, type DavAccountOptions } from './__testing__/dav-account.ts';

const DEPS = {
  ledger: { find: async () => undefined, recordIfAbsent: async () => undefined } as unknown as Ledger,
  tenantId: asTenantId('01900190-e29b-41d4-a716-446655440001' as never),
  mappingId: asMappingId('01900190-e29b-41d4-a716-446655440002' as never),
};
const NEXTCLOUD = '/remote.php/dav/files/ana';
const PLAIN = '/webdav';
const DAV = '/remote.php/dav';

function files(root: string, options: DavAccountOptions = {}, prefix?: string) {
  const account = davAccount(root, options);
  account.put(root, 'folder');
  const writer = new WebDAVTargetWriter(
    { url: `https://cloud.example${root}`, username: 'ana', password: 'p', ...(prefix !== undefined ? { targetFolderPrefix: prefix } : {}) },
    { ...DEPS, httpClient: account.client },
  );
  return { account, writer, told: listen(writer) };
}
function calendars(options: DavAccountOptions = {}, domain: 'calendar' | 'task' = 'calendar') {
  const account = davAccount(DAV, options);
  const writer = new CalDAVTargetWriter({ url: `https://cloud.example${DAV}`, username: 'ana', password: 'p' }, { ...DEPS, domain, httpClient: account.client });
  return { account, writer, told: listen(writer) };
}
function contacts(options: DavAccountOptions = {}) {
  const account = davAccount(DAV, options);
  const writer = new CardDAVTargetWriter({ url: `https://cloud.example${DAV}`, username: 'ana', password: 'p' }, { ...DEPS, httpClient: account.client });
  return { account, writer, told: listen(writer) };
}
function listen(writer: { tellWhatYouMake(tell: (made: PlaceMade) => Promise<void>): void }): PlaceMade[] {
  const told: PlaceMade[] = [];
  writer.tellWhatYouMake(async (made) => void told.push(made));
  return told;
}

describe('a folder of files', () => {
  it('is told as it is made, with those that it lies in and our own folder, and once', async () => {
    const { writer, told } = files(NEXTCLOUD, {}, 'Old/Drive');
    expect([hasPlaces(writer), canOnlyLook(writer)]).toEqual([true, true]);
    await writer.ensureDirectory({ path: 'Trips/2024', name: '2024' } as never);
    await writer.ensureDirectory({ path: 'Trips/2024', name: '2024' } as never);
    expect(told).toEqual([
      { targetId: '/Old', name: 'Old', depth: 0 },
      { targetId: '/Old/Drive', name: 'Drive', depth: 1 },
      { targetId: '/Old/Drive/Trips', name: 'Trips', depth: 2 },
      { targetId: '/Old/Drive/Trips/2024', name: '2024', depth: 3 },
    ]);
  });

  it('is not told where it was there, nor where another program made it in the same moment', async () => {
    const { account, writer, told } = files(NEXTCLOUD, { meanwhile: (method, path, _times, it) => void (method === 'MKCOL' && path.endsWith('/Trips/2024') && it.put(path, 'folder')) });
    account.put(`${NEXTCLOUD}/Trips`, 'folder');
    await writer.ensureDirectory({ path: 'Trips/2024', name: '2024' } as never);
    expect(account.changing()).toEqual([`MKCOL ${NEXTCLOUD}/Trips/2024`]);
    expect(told).toEqual([]);
    const ours = files(NEXTCLOUD, {}, 'Old');
    ours.account.put(`${NEXTCLOUD}/Old`, 'folder');
    await ours.writer.ensureDirectory({ path: '', name: '' } as never);
    expect(ours.account.changing()).toEqual([`MKCOL ${NEXTCLOUD}/Old`]);
    expect(ours.told).toEqual([]);
  });

  it('goes while it is empty, held to the version that it was listed in', async () => {
    const { account, writer } = files(PLAIN);
    account.put(`${PLAIN}/Trips & co`, 'folder');
    expect(await writer.removePlace('/Trips & co', { onlyLook: true })).toEqual({ removed: 'deleted' });
    expect(account.changing()).toEqual([]);
    expect(await writer.removePlace('/Trips & co')).toEqual({ removed: 'deleted' });
    expect(account.sent.at(-1)!.headers['If-Match']).toMatch(/^"v\d+"$/);
    expect(account.has(`${PLAIN}/Trips & co`)).toBe(false);
    expect(await writer.removePlace('/Trips & co')).toEqual({ stays: 'gone' });
  });

  it.each(['notes.txt', '.hidden'])('stays with %s in it', async (name) => {
    const { account, writer } = files(NEXTCLOUD);
    account.put(`${NEXTCLOUD}/Trips`, 'folder');
    account.put(`${NEXTCLOUD}/Trips/2024`, 'folder');
    account.put(`${NEXTCLOUD}/Trips/${name}`, 'file');
    for (const onlyLook of [true, false]) expect(await writer.removePlace('/Trips', { onlyLook })).toEqual({ stays: 'not_empty' });
    expect(account.changing()).toEqual([]);
  });

  it('says which folders lie in it where nothing else does', async () => {
    const { account, writer } = files(NEXTCLOUD);
    for (const path of ['Trips', 'Trips/2024', 'Trips/2025']) account.put(`${NEXTCLOUD}/${path}`, 'folder');
    expect(await writer.removePlace('/Trips')).toEqual({ stays: 'not_empty', onlyPlaces: ['/Trips/2024', '/Trips/2025'] });
  });

  // The race that all of this is about: a file put there after the look and before the DELETE.
  it.each([
    ['a server that holds a folder to its version', PLAIN, {}],
    ['a Nextcloud, which refuses the condition and is listed once more', NEXTCLOUD, { noIfMatchForFolders: true }],
    ['a server like it without a bin', PLAIN, { noIfMatchForFolders: true }],
  ])('keeps what somebody put in it meanwhile, at %s', async (_what, root, options) => {
    const { account, writer } = files(root, { ...options, meanwhile: (method, _path, times, it) => void (method === 'DELETE' && times === 1 && it.put(`${root}/Trips/new.txt`, 'file')) });
    account.put(`${root}/Trips`, 'folder');
    expect(await writer.removePlace('/Trips')).toEqual({ stays: 'not_empty' });
    expect(account.has(`${root}/Trips/new.txt`)).toBe(true);
  });

  it('goes at a Nextcloud without the condition that it takes for no folder, for it keeps what it removes in a bin', async () => {
    const { account, writer } = files(NEXTCLOUD, { noIfMatchForFolders: true });
    account.put(`${NEXTCLOUD}/Trips`, 'folder');
    expect(await writer.removePlace('/Trips')).toEqual({ removed: 'binned' });
    expect(account.sent.map(({ method, headers }) => [method, headers['If-Match'] !== undefined])).toEqual([['PROPFIND', false], ['DELETE', true], ['PROPFIND', false], ['DELETE', false]]);
  });

  it.each([
    ['refuses the condition', { noIfMatchForFolders: true }, 'deleted'],
    ['gives a weak version', { versions: 'weak' as const }, undefined],
    ['gives no version', { versions: 'none' as const }, undefined],
  ])('stays at a server without a bin that %s', async (_what, options, looked) => {
    const { account, writer } = files(PLAIN, options);
    account.put(`${PLAIN}/Trips`, 'folder');
    expect(await writer.removePlace('/Trips', { onlyLook: true })).toEqual(looked ? { removed: looked } : { stays: 'refused' });
    expect(await writer.removePlace('/Trips')).toEqual({ stays: 'refused' });
    expect(account.has(`${PLAIN}/Trips`)).toBe(true);
  });

  it('stays where something came and went between the two looks: nobody saw what', async () => {
    const { account, writer } = files(NEXTCLOUD, { noIfMatchForFolders: true, meanwhile: (method, path, _times, it) => void (method === 'DELETE' && it.edit(path)) });
    account.put(`${NEXTCLOUD}/Trips`, 'folder');
    expect(await writer.removePlace('/Trips')).toEqual({ stays: 'refused' });
  });

  it('sends a removal without a condition once, and not again after a while', async () => {
    const { account, writer } = files(NEXTCLOUD, { versions: 'none', answers: (method) => (method === 'DELETE' ? { status: 503 } : undefined) });
    account.put(`${NEXTCLOUD}/Trips`, 'folder');
    await expect(writer.removePlace('/Trips')).rejects.toThrow('status 503');
    expect(account.changing()).toHaveLength(1);
  });

  const LISTED = (body: string) => `<d:multistatus xmlns:d="DAV:"><d:response><d:href>${PLAIN}/Trips/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype><d:getetag>"v1"</d:getetag></d:prop></d:propstat></d:response>${body}`;
  it.each([
    ['breaks off', LISTED('<d:response><d:href>/webdav/Trips/no')],
    ['breaks off between two', LISTED('')],
    ['has one in it without an address', LISTED('<d:response><d:propstat><d:prop/></d:propstat></d:response></d:multistatus>')],
    ['says that there is more', LISTED(`<d:response><d:href>${PLAIN}/Trips/</d:href><d:status>HTTP/1.1 507 Insufficient Storage</d:status></d:response></d:multistatus>`)],
    ['does not have the folder in it', '<d:multistatus xmlns:d="DAV:"></d:multistatus>'],
  ])('throws on a list that %s', async (_what, body) => {
    const { account, writer } = files(PLAIN, { answers: (method) => (method === 'PROPFIND' ? { body } : undefined) });
    account.put(`${PLAIN}/Trips`, 'folder');
    await expect(writer.removePlace('/Trips')).rejects.toThrow(/nobody knows whether it is empty/);
    expect(account.changing()).toEqual([]);
  });

  it.each([401, 403])('throws where it may not be listed: HTTP %i', async (status) => {
    const { account, writer } = files(PLAIN, { answers: (method) => (method === 'PROPFIND' ? { status } : undefined) });
    account.put(`${PLAIN}/Trips`, 'folder');
    await expect(writer.removePlace('/Trips', { onlyLook: true })).rejects.toThrow(String(status));
  });

  it.each(['', '/', ' ', '//', '..', '/Trips/..', '/Trips/%2e%2e', './'])('is never the whole account: %j', async (id) => {
    const { account, writer } = files(NEXTCLOUD);
    await expect(writer.removePlace(id)).rejects.toThrow('Nothing was changed');
    expect(account.sent).toEqual([]);
  });

  it('is found by the path of the old one, with those above it, and what is left above it where it is gone', async () => {
    const { account, writer } = files(NEXTCLOUD, {}, 'Old');
    for (const path of ['Old', 'Old/Trips', 'Old/Trips/2024']) account.put(`${NEXTCLOUD}/${path}`, 'folder');
    const ids = async (path: string) => (await writer.placesOf({ path })).map(({ targetId, depth }) => [targetId, depth]);
    expect(await ids('Trips/2024')).toEqual([['/Old', 0], ['/Old/Trips', 1], ['/Old/Trips/2024', 2]]);
    expect(await ids('Trips/2025')).toEqual([['/Old', 0], ['/Old/Trips', 1]]);
    expect(await ids('')).toEqual([['/Old', 0]]);
    expect(account.changing()).toEqual([]);
  });
});

const COLLECTIONS = [
  ['a calendar', () => calendars(), '/calendars/ana/work/', 'calendar', `${DAV}/calendars/ana/work`, (w: ReturnType<typeof calendars>['writer']) => w.ensureCalendar({ path: '/old/work/', name: 'Work' } as never)],
  ['a list of tasks', () => calendars({}, 'task'), '/calendars/ana/work/', 'calendar', `${DAV}/calendars/ana/work`, (w: ReturnType<typeof calendars>['writer']) => w.ensureCalendar({ path: '/old/work/', name: 'Work' } as never)],
  ['an address book', () => contacts(), '/addressbooks/users/ana/work/', 'addressbook', `${DAV}/addressbooks/users/ana/work`, (w: ReturnType<typeof contacts>['writer']) => w.ensureContactFolder({ path: '/old/work/', name: 'Work' } as never)],
] as const;

describe.each(COLLECTIONS)('%s', (_what, make, id, kind, at, ensure) => {
  const made = make as (options?: DavAccountOptions) => ReturnType<typeof calendars>;
  const withOne = (options: DavAccountOptions = {}): { account: DavAccount; writer: ReturnType<typeof calendars>['writer'] } => {
    const start = kind === 'calendar' ? calendars(options) : (contacts(options) as unknown as ReturnType<typeof calendars>);
    start.account.put(at, kind, 'Work');
    return start;
  };

  it('is told as it is made, and not where it was there', async () => {
    const first = made();
    await (ensure as (w: unknown) => Promise<string>)(first.writer);
    expect(first.told).toEqual([{ targetId: id, name: 'Work', depth: 0 }]);
    const second = withOne();
    const told = listen(second.writer);
    await (ensure as (w: unknown) => Promise<string>)(second.writer);
    expect(told).toEqual([]);
  });

  it('goes while it is empty, held to its sync token, and nobody is mailed', async () => {
    const { account, writer } = withOne();
    expect(await writer.removePlace(id, { onlyLook: true })).toEqual({ removed: 'deleted' });
    expect(account.changing()).toEqual([]);
    expect(await writer.removePlace(id)).toEqual({ removed: 'deleted' });
    expect(account.sent.at(-1)!.headers).toMatchObject({ If: expect.stringMatching(/^\(<http:.*>\)$/), 'Schedule-Reply': 'F' });
    expect(await writer.removePlace(id)).toEqual({ stays: 'gone' });
  });

  it('stays with anything in it, of any kind, also what somebody put there meanwhile', async () => {
    const full = withOne();
    full.account.put(`${at}/a.ics`, 'item');
    expect(await full.writer.removePlace(id)).toEqual({ stays: 'not_empty' });
    expect(full.account.changing()).toEqual([]);

    const race = withOne({ meanwhile: (method, _path, _times, it) => void (method === 'DELETE' && it.put(`${at}/new.ics`, 'item')) });
    expect(await race.writer.removePlace(id)).toEqual({ stays: 'not_empty' });
    expect(race.account.has(`${at}/new.ics`)).toBe(true);
  });

  it('stays where the server gives no sync token, or refuses to be held to it', async () => {
    const none = withOne({ noSyncToken: true });
    for (const onlyLook of [true, false]) expect(await none.writer.removePlace(id, { onlyLook })).toEqual({ stays: 'refused' });
    expect(none.account.changing()).toEqual([]);
    for (const status of [412, 403]) {
      const no = withOne({ answers: (method) => (method === 'DELETE' ? { status } : undefined) });
      expect(await no.writer.removePlace(id)).toEqual({ stays: 'refused' });
      expect(no.account.changing(), 'never once more without it').toHaveLength(1);
    }
  });

  it('is found where its copies are, and else by its name, and nothing is made for that', async () => {
    const { account, writer } = withOne();
    account.put(at.replace('work', 'other'), kind, 'Renamed');
    expect(await writer.placesOf({ path: '/old/work/', name: 'Work' })).toEqual([{ targetId: id, name: 'Work', depth: 0 }]);
    expect(await writer.placesOf({ path: '/old/work/', name: 'Work' }, [id.replace('work', 'other')])).toEqual([{ targetId: id.replace('work', 'other'), name: 'Renamed', depth: 0 }]);
    account.put(at.replace(/work$/, '').replace(/\/$/, ''), 'folder');
    expect(await writer.placesOf({ path: '/old/garden/', name: 'Garden' })).toEqual([]);
    expect(account.changing()).toEqual([]);
  });

  it.each(['', '/', '/calendars/ana/..', '/calendars/ana/%2E./', '/calendars/ana/work?x'])('is never the whole account: %j', async (bad) => {
    const { account, writer } = withOne();
    await expect(writer.removePlace(bad)).rejects.toThrow('Nothing was changed');
    expect(account.sent).toEqual([]);
  });

  it('is no other kind of thing that is at that address', async () => {
    const { account, writer } = withOne();
    account.put(at, 'folder');
    expect(await writer.removePlace(id)).toEqual({ stays: 'refused' });
  });
});

it('a calendar that lies in the bin of a Nextcloud, where it keeps its address, is gone', async () => {
  const body = `<d:multistatus xmlns:d="DAV:" xmlns:nc="http://nextcloud.com/ns"><d:response><d:href>${DAV}/calendars/ana/work/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/><nc:deleted-calendar/></d:resourcetype></d:prop></d:propstat></d:response></d:multistatus>`;
  const { account, writer } = calendars({ answers: (method) => (method === 'PROPFIND' ? { status: 207, body } : undefined) });
  expect(await writer.removePlace('/calendars/ana/work/')).toEqual({ stays: 'gone' });
  expect(account.changing()).toEqual([]);
});

describe("the account's own", () => {
  it('is the calendar that the server puts invitations in, and the one that a Nextcloud makes by itself', async () => {
    const { account, writer } = calendars({ defaultCalendar: `${DAV}/calendars/ana/work` });
    for (const name of ['work', 'personal', 'contact_birthdays']) {
      account.put(`${DAV}/calendars/ana/${name}`, 'calendar');
      expect(await writer.removePlace(`/calendars/ana/${name}/`), name).toEqual({ stays: 'the_accounts_own' });
    }
    expect(account.changing()).toEqual([]);
  });

  it('is asked of the server again where it is out of order, and nothing goes meanwhile', async () => {
    const { account, writer } = calendars({ answers: (method, path) => (path.endsWith('/inbox') ? { status: 401 } : undefined) });
    account.put(`${DAV}/calendars/ana/work`, 'calendar');
    await expect(writer.removePlace('/calendars/ana/work/')).rejects.toThrow('which calendar');
    expect(account.changing()).toEqual([]);
  });

  it('is the address book that a Nextcloud makes by itself', async () => {
    const { account, writer } = contacts();
    account.put(`${DAV}/addressbooks/users/ana/contacts`, 'addressbook');
    expect(await writer.removePlace('/addressbooks/users/ana/contacts/')).toEqual({ stays: 'the_accounts_own' });
  });
});
