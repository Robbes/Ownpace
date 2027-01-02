// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FOLDER THAT IS ANOTHER ONE BY NOW STAYS (workplan 0190 T10, 2027-01-02).
 *
 * What starting over does with that answer is in the test of this name of core. Here is how each writer tells that what has the id or the path of the one that we
 * made is that one: over JMAP by its name, for an account that is set up anew gives out the same small ids. At an IMAP server by the numbering that a mailbox has
 * from the day that it is made. In Cirrux, whose ids are nobody else's, by the name and the folder that it was made in, for then its owner gave it those.
 * Files and contacts over JMAP are in `folders-and-books-over-jmap-that-go-while-they-are-empty.unit.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MailFolder, PlaceMade, TargetPlaces } from '@openmig/shared';
import { CirruxDriveApi } from './cirrux-drive-api.ts';
import { CirruxDriveTarget } from './cirrux-drive-target.ts';
import { CirruxTokenProvider } from './cirrux-token-provider.ts';
import { FakeCirrux, MemoryRotatingGrantStore } from './__testing__/cirrux-fake.ts';
import { mailAccountOverImap, type MailAccountOverImap } from './__testing__/mail-account-over-imap.ts';
import { mailAccountOverJmap } from './__testing__/mail-account-over-jmap.ts';
import { ImapFlowDavMailTarget } from './imapflow-dav-target.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const TRIPS: MailFolder = { path: 'Trips', name: 'Trips', specialUse: 'normal' };
/** What a writer tells of what it makes. */
function listen(writer: TargetPlaces): PlaceMade[] {
  const told: PlaceMade[] = [];
  writer.tellWhatYouMake(async (made) => void told.push(made));
  return told;
}
/** The look and the removal, of what was written down. */
const both = async (writer: TargetPlaces, { targetId, ...was }: PlaceMade) => [await writer.removePlace(targetId, { was, onlyLook: true }), await writer.removePlace(targetId, { was })];
const ANOTHER = [{ stays: 'another_one' }, { stays: 'another_one' }];

beforeEach(() => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a mailbox over JMAP', () => {
  const made = async () => {
    const server = mailAccountOverJmap({ login: 'noor@example.com' });
    vi.stubGlobal('fetch', server.fetch);
    const writer = new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'noor@example.com', password: 'pw' });
    const told = listen(writer);
    await writer.ensureMailbox(TRIPS);
    return { server, writer, ours: told[0]! };
  };

  it('with another name stays, whether a letter is in it or not, and ours goes', async () => {
    const { server, writer, ours } = await made();
    server.rename(ours.targetId, 'Invoices 2027');
    expect(await both(writer, ours)).toEqual(ANOTHER);
    server.put('<a@mail.org>', ours.targetId);
    expect(await both(writer, ours)).toEqual(ANOTHER);
    expect(server.folders()).toContain(ours.targetId);
    const again = await made();
    expect(await both(again.writer, again.ours)).toEqual([{ removed: 'deleted' }, { removed: 'deleted' }]);
  });
});

describe('a mailbox at an IMAP server', () => {
  let account: MailAccountOverImap;
  let writer: ImapFlowDavMailTarget;
  const made = async () => {
    account = await mailAccountOverImap();
    writer = new ImapFlowDavMailTarget({ host: '127.0.0.1', port: account.port, tls: false, username: 'noor', password: 'app-password' });
    const told = listen(writer);
    await writer.ensureMailbox(TRIPS);
    return told[0]!;
  };
  afterEach(async () => {
    await writer.disconnect();
    await account.close();
  });
  const deletes = (): string[] => account.asked.filter((one) => one.startsWith('DELETE'));

  it('is told with its numbering, and goes by that', async () => {
    const ours = await made();
    expect(ours).toEqual({ targetId: 'Trips', name: 'Trips', depth: 0, madeAs: account.validityOf('Trips') });
    expect(await both(writer, ours)).toEqual([{ removed: 'deleted' }, { removed: 'deleted' }]);
    expect(deletes()).toHaveLength(1);
  });

  it('that somebody threw away and made anew stays, whether a letter is in it or not', async () => {
    const ours = await made();
    account.makesAnew('Trips');
    expect(await both(writer, ours)).toEqual(ANOTHER);
    account.put('Trips', '<a@mail.org>');
    expect(await both(writer, ours)).toEqual(ANOTHER);
    expect(deletes()).toEqual([]);
  });

  it('that is no mailbox any more, and holds others alone, is not the one that we made', async () => {
    const ours = await made();
    account.mailbox('Trips', '\\Noselect');
    expect(await both(writer, ours)).toEqual(ANOTHER);
  });

  it('goes by its name alone once somebody said that it may', async () => {
    const { targetId, name } = await made();
    account.makesAnew('Trips');
    expect(await writer.removePlace(targetId, { was: { name } })).toEqual({ removed: 'deleted' });
  });
});

describe('a folder in Cirrux', () => {
  const made = async () => {
    const cirrux = new FakeCirrux({ refreshToken: 'rt-0' });
    const tokens = new CirruxTokenProvider({ clientId: 'test-client', store: new MemoryRotatingGrantStore('rt-0'), fetchImpl: cirrux.fetch });
    const writer = new CirruxDriveTarget({ api: new CirruxDriveApi({ tokens, fetchImpl: cirrux.fetch }) });
    const told = listen(writer);
    await writer.ensureDirectory({ path: 'Trips/2024' } as never);
    const [trips, ours] = told as [PlaceMade, PlaceMade];
    const trashed = () => cirrux.requests.filter(({ path }) => path.endsWith('/trash')).length;
    return { cirrux, writer, trips, ours, its: cirrux.folders.get(ours.targetId)!, trashed };
  };

  it('is told with the one that it was made in, and goes while it is there by its name', async () => {
    const { writer, trips, ours } = await made();
    expect([trips.madeAs, ours.madeAs]).toEqual(['', trips.targetId]);
    for (const one of [ours, trips]) expect(await both(writer, one)).toEqual([{ removed: 'binned' }, { removed: 'binned' }]);
    expect(await both(writer, ours)).toEqual([{ stays: 'gone' }, { stays: 'gone' }]);
  });

  it('that its owner gave another name, or put in another folder, stays', async () => {
    const { cirrux, writer, ours, its, trashed } = await made();
    its.name = 'Our garden';
    expect(await both(writer, ours)).toEqual(ANOTHER);
    Object.assign(its, { name: '2024', parent_uuid: cirrux.addFolder('Old things').uuid });
    expect(await both(writer, ours)).toEqual(ANOTHER);
    expect(trashed()).toBe(0);
  });

  it('whose folder went away around it stays, and where Cirrux gives no answer about that one nothing is said', async () => {
    const { cirrux, writer, trips, ours, its } = await made();
    its.parent_uuid = cirrux.addFolder('Old things').uuid;
    cirrux.folders.get(trips.targetId)!.trashed = true;
    expect(await both(writer, ours)).toEqual(ANOTHER);
    const api = (writer as unknown as { api: CirruxDriveApi }).api;
    const list = api.listFolder.bind(api);
    vi.spyOn(api, 'listFolder').mockImplementation((folder) => (folder === trips.targetId ? Promise.reject(new Error('away')) : list(folder)));
    await expect(both(writer, ours)).rejects.toThrow('away');
  });
});
