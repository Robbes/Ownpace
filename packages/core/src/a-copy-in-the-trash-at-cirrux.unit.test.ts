// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A COPY IN THE TRASH AT CIRRUX DRIVE, WHOSE FILE CHANGES IN THE OLD ACCOUNT (0058 T23; 2027-01-01).
 *
 * Its owner threw it away there, so it stays away (arch §11.1). The first version of T23 took any copy that could not be
 * written over for one whose name another file has, and made this one again once that name was free, which it was.
 *
 * And an upload that was cut off: Cirrux lists it for a day, and it is no file of anybody's.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, fileNaturalKeyHash, type FileSource, type FileTargetWriter } from '@openmig/shared';
import { CirruxDriveApi } from '../../connectors/src/cirrux-drive-api.ts';
import { CirruxDriveTarget } from '../../connectors/src/cirrux-drive-target.ts';
import { CirruxTokenProvider } from '../../connectors/src/cirrux-token-provider.ts';
import { FakeCirrux, MemoryRotatingGrantStore } from '../../connectors/src/__testing__/cirrux-fake.ts';
import { runFileSync } from './dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0058d023-e29b-41d4-a716-446655440801');
const MAPPING = asMappingId('0058d023-e29b-41d4-a716-446655440802');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

function bed() {
  const fake = new FakeCirrux({ refreshToken: 'rt-0', chunkSize: 64 });
  const sleep = async () => undefined;
  const tokens = new CirruxTokenProvider({ clientId: 'test-client', store: new MemoryRotatingGrantStore('rt-0'), fetchImpl: fake.fetch, sleep });
  const api = new CirruxDriveApi({ tokens, fetchImpl: fake.fetch, partFetch: fake.partFetch, sleep });
  const old = new Map<string, { text: string; version: number; at: string }>();
  const source = {
    listFolders: async () => [{ path: '' }],
    listSince: async () => ({
      items: [...old].map(([path, { text, version, at }]) => ({ item: { path, name: path, isDirectory: false, size: text.length, modifiedAt: at, sourceRef: `id of ${path}`, etag: `v${version}`, mimeType: 'text/plain' } })),
      nextCursor: { value: 'x' },
    }),
    listKeys: async () => [...old.keys()],
    fetch: async (item: { path: string }) => ({ item, content: new TextEncoder().encode(old.get(item.path)!.text) }),
  } as unknown as FileSource;
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  return {
    fake, old, ledger,
    pass: (before = true) =>
      runFileSync({
        tenantId: TENANT, mappingId: MAPPING, source, target: new CirruxDriveTarget({ api, simpleUploadMaxBytes: 1000 }) as unknown as FileTargetWriter,
        ledger, cursors, sourceIsAuthorityOnExistence: before, stillTheAuthority: async () => before,
      }),
    live: () => Object.fromEntries([...fake.files.values()].filter(({ trashed }) => !trashed).map(({ name, bytes }) => [name, new TextDecoder().decode(bytes)])),
    row: (path: string) => ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash(path)),
  };
}

describe('a copy of ours that its owner threw in the trash at Cirrux Drive', () => {
  it.each([true, false])('stays there when its file changes in the old account (passes after that before the switch: %s)', async (before) => {
    const { fake, old, pass, live, row } = bed();
    old.set('letter.txt', { text: 'dear', version: 1, at: '2026-04-01T09:00:00Z' });
    await pass();
    expect(live()).toEqual({ 'letter.txt': 'dear' });
    for (const file of fake.files.values()) file.trashed = true;
    old.set('letter.txt', { text: 'dear Noor', version: 2, at: '2026-05-01T09:00:00Z' });
    await pass();
    expect(live()).toEqual({});
    for (let passes = 0; passes < 2; passes += 1) await pass(before);
    expect(live()).toEqual({});
    expect(await row('letter.txt')).not.toHaveProperty('nameTaken', true);
  });
});

it('a large file whose upload was cut off is no other file while Cirrux still lists the half of it, and it comes after that', async () => {
  const fake = new FakeCirrux({ refreshToken: 'rt-0', chunkSize: 64 });
  const sleep = async () => undefined;
  const tokens = new CirruxTokenProvider({ clientId: 'test-client', store: new MemoryRotatingGrantStore('rt-0'), fetchImpl: fake.fetch, sleep });
  const api = new CirruxDriveApi({ tokens, fetchImpl: fake.fetch, partFetch: fake.partFetch, sleep });
  const film = 'the film of the old account, '.repeat(60);
  const source = {
    listFolders: async () => [{ path: '' }],
    listSince: async () => ({ items: [{ item: { path: 'film.mov', name: 'film.mov', isDirectory: false, size: film.length, modifiedAt: '2026-04-01T09:00:00Z', sourceRef: '1', etag: 'v1', mimeType: 'video/quicktime' } }], nextCursor: { value: 'x' } }),
    listKeys: async () => ['film.mov'],
    fetch: async (item: object) => ({ item, content: new TextEncoder().encode(film) }),
  } as unknown as FileSource;
  const [ledger, cursors] = [new MemoryLedger(), new MemoryCursorStore()];
  const pass = () =>
    runFileSync({ tenantId: TENANT, mappingId: MAPPING, source, target: new CirruxDriveTarget({ api, simpleUploadMaxBytes: 1000 }) as unknown as FileTargetWriter, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true });
  const row = () => ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash('film.mov'));
  const theirs = fake.addFile('film.mov', new TextEncoder().encode('theirs'));
  await pass();
  expect((await row())?.nameTaken).toEqual(expect.any(String));
  theirs.name = 'mine.mov';
  const begun = (await api.uploadInit({ name: 'film.mov', contentType: 'video/quicktime', folderUuid: null, plaintextSizeBytes: film.length })) as { file_uuid: string };
  await pass();
  // Not the half of ours, and nothing is said of it: the row has the word that it had.
  expect(await row()).toMatchObject({ status: 'adopted', nameTaken: expect.stringContaining(theirs.uuid) });
  // After a day Cirrux throws the unfinished upload away.
  fake.files.delete(begun.file_uuid);
  await pass();
  expect(await row()).toMatchObject({ status: 'copied' });
});
