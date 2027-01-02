// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FOLDER THAT IS ANOTHER ONE BY NOW STAYS, AND A CALENDAR (workplan 0190 T10, 2027-01-02).
 *
 * What starting over does with that answer is in the test of this name of core. Here is how the DAV writers tell. The address of a folder is its name, so another
 * one that its owner made there has all that ours had. A Nextcloud gives each a number and says it where it makes one, so that is written down and compared.
 * Any other server says nothing of the kind, and there an empty folder at the address of ours is taken for it. A calendar and an address book have a name beside
 * their address, and it has to be the one that we gave it.
 */
import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type Ledger, type PlaceMade, type TargetPlaces } from '@openmig/shared';
import { CalDAVTargetWriter, type HttpClient } from './caldav-target-writer.ts';
import { CardDAVTargetWriter } from './carddav-target-writer.ts';
import { WebDAVTargetWriter } from './webdav-target-writer.ts';
import { davAccount, type DavAccountOptions } from './__testing__/dav-account.ts';

const DEPS = {
  ledger: { find: async () => undefined, recordIfAbsent: async () => undefined } as unknown as Ledger,
  tenantId: asTenantId('01900190-e29b-41d4-a716-446655440001' as never),
  mappingId: asMappingId('01900190-e29b-41d4-a716-446655440002' as never),
};
const listen = (writer: TargetPlaces): PlaceMade[] => {
  const told: PlaceMade[] = [];
  writer.tellWhatYouMake(async (made) => void told.push(made));
  return told;
};
const both = async (writer: TargetPlaces, { targetId, ...was }: PlaceMade) => [await writer.removePlace(targetId, { was, onlyLook: true }), await writer.removePlace(targetId, { was })];
const ANOTHER = [{ stays: 'another_one' }, { stays: 'another_one' }];

describe('a folder of files', () => {
  /** One that we made in our own folder, at a Nextcloud or at a server that says no numbers. */
  async function made({ root = '/remote.php/dav/files/ana', ...options }: DavAccountOptions & { readonly root?: string } = {}) {
    const account = davAccount(root, { saysNumbers: true, ...options });
    account.put(root, 'folder');
    const writer = new WebDAVTargetWriter({ url: `https://cloud.example${root}`, username: 'ana', password: 'p', targetFolderPrefix: 'Old' }, { ...DEPS, httpClient: account.client });
    const told = listen(writer);
    await writer.ensureDirectory({ path: 'Trips', name: 'Trips' } as never);
    const [old, trips] = told as [PlaceMade, PlaceMade];
    const at = `${root}/Old/Trips`;
    const makesAnew = (): void => {
      account.drop(at);
      account.put(at, 'folder');
    };
    return { account, writer, old, trips, at, makesAnew, deletes: () => account.changing().filter((one) => one.startsWith('DELETE')) };
  }

  it('is told with the number that a Nextcloud gives it, and our own folder too, and both go by that', async () => {
    const { writer, old, trips } = await made();
    const number = expect.stringMatching(/^\d+ocabc$/) as string;
    expect([old, trips]).toEqual([{ targetId: '/Old', name: 'Old', depth: 0, madeAs: number }, { targetId: '/Old/Trips', name: 'Trips', depth: 1, madeAs: number }]);
    for (const one of [trips, old]) expect(await both(writer, one)).toEqual([{ removed: 'binned' }, { removed: 'binned' }]);
  });

  it('that its owner threw away and made once more stays, with something in it or not', async () => {
    const { account, writer, trips, at, makesAnew, deletes } = await made();
    makesAnew();
    expect(await both(writer, trips)).toEqual(ANOTHER);
    account.put(`${at}/a.txt`, 'file');
    expect(await both(writer, trips)).toEqual(ANOTHER);
    expect(deletes()).toEqual([]);
  });

  it('stays as well where that happened between the look and the removal, at a server that takes no condition for a folder', async () => {
    let makesAnew = (): void => undefined;
    const it_ = await made({ noIfMatchForFolders: true, meanwhile: (method, _path, times) => void (method === 'DELETE' && times === 1 && makesAnew()) });
    ({ makesAnew } = it_);
    expect(await it_.writer.removePlace(it_.trips.targetId, { was: it_.trips })).toEqual({ stays: 'another_one' });
    expect([it_.deletes().length, it_.account.has(it_.at)]).toEqual([1, true]);
  });

  it('goes where somebody was asked by its name and said so, and where its server says no number', async () => {
    const asked = await made();
    asked.makesAnew();
    expect(await asked.writer.removePlace('/Old/Trips', { was: { name: 'Trips' } })).toEqual({ removed: 'binned' });
    const plain = await made({ saysNumbers: false, root: '/webdav' });
    expect(plain.trips).not.toHaveProperty('madeAs');
    plain.makesAnew();
    expect(await both(plain.writer, plain.trips)).toEqual([{ removed: 'deleted' }, { removed: 'deleted' }]);
  });
});

const DAV = '/remote.php/dav';
const LOGIN = { url: `https://cloud.example${DAV}`, username: 'ana', password: 'p' };
const OLD = { path: '/old/work/', name: 'Work & home' } as never;
describe.each([
  ['a calendar', 'calendar', (httpClient: HttpClient) => new CalDAVTargetWriter(LOGIN, { ...DEPS, domain: 'calendar', httpClient }), (w: TargetPlaces) => (w as CalDAVTargetWriter).ensureCalendar(OLD)],
  ['an address book', 'addressbook', (httpClient: HttpClient) => new CardDAVTargetWriter(LOGIN, { ...DEPS, httpClient }), (w: TargetPlaces) => (w as CardDAVTargetWriter).ensureContactFolder(OLD)],
] as const)('%s', (_what, kind, writerAt, ensure) => {
  async function made(calledNow?: string) {
    const account = davAccount(DAV);
    const writer: TargetPlaces = writerAt(account.client);
    const told = listen(writer);
    await ensure(writer);
    const at = `${DAV}${told[0]!.targetId}`.replace(/\/$/, '');
    expect(account.has(at)).toBe(true);
    account.put(at, kind, calledNow);
    return { account, writer, at, ours: told[0]! };
  }

  it('with another name than we gave it stays, with something in it or not', async () => {
    const { account, writer, at, ours } = await made('Choir');
    expect(await both(writer, ours)).toEqual(ANOTHER);
    account.put(`${at}/a`, 'item');
    expect(await both(writer, ours)).toEqual(ANOTHER);
    expect(account.changing().some((one) => one.startsWith('DELETE'))).toBe(false);
  });

  it.each(['Work & home', undefined])('goes with the name that we gave it, or at a server that says none: %s', async (name) => {
    const { writer, ours } = await made(name);
    expect(await both(writer, ours)).toEqual([{ removed: 'deleted' }, { removed: 'deleted' }]);
  });
});
