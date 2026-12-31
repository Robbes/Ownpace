// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FILE THAT BECAME A FOLDER, AND THE OTHER WAY ROUND (0058 T20, 2026-12-31).
 *
 * Somebody throws a file *Notes* away and makes a folder *Notes*. In a Nextcloud the copy of that file
 * stands where the folder goes. What happened: the folder was taken for one that is there, each file for it
 * was tried five times, *Parent node does not exist*, and more than 25 of them ended the whole pass, with
 * nothing copied of the folders after it. Now the folder is left out, the line of the data type says why
 * and what to do, and it comes by itself once the file has another name or is gone.
 *
 * And in a Google Drive, where a file and a folder of one name lie beside each other, both arrive (0042 T13).
 *
 * Over the real pass and the real writers, to a server that says what a Nextcloud says.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, DELETION_CONFIRMATIONS, unreadCollectionsNote, type FileSource, type FileTargetWriter, type RawFileItem } from '@openmig/shared';
import { ADrive, FOLDER, type Kept } from '../../connectors/src/__testing__/a-drive.ts';
import { GoogleDriveSource } from '../../connectors/src/google-drive-source.ts';
import { runFileSync } from './dav-sync.ts';
import { cirruxDrive, webdavFiles } from './__testing__/file-accounts.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0058f020-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0058f020-e29b-41d4-a716-446655440002');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const folderOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/** An old account that is what these paths say, each with its text. */
function oldAccount(...holds: string[]) {
  const files = new Map(holds.map((path) => [path, `text of ${path}`]));
  const own = (folder: string) => [...files.keys()].filter((path) => folderOf(path) === folder).sort();
  const item = (path: string): RawFileItem['item'] => ({ path, name: path.split('/').pop()!, isDirectory: false, size: files.get(path)!.length, modifiedAt: '2026-06-19T09:00:00Z', sourceRef: `/dav/${path}`, etag: files.get(path)! });
  const foldersOf = (path: string): string[] => (folderOf(path) === '' ? [] : [...foldersOf(folderOf(path)), folderOf(path)]);
  const source = {
    listFolders: async () => ['', ...new Set([...files.keys()].flatMap(foldersOf))].sort().map((path) => ({ path })),
    listSince: async ({ path }: { path: string }) => ({ items: own(path).map((one) => ({ item: item(one) })), nextCursor: { value: 'read' } }),
    listKeys: async ({ path }: { path: string }) => own(path),
    fetch: async (listed: RawFileItem['item']) => ({ item: listed, content: new TextEncoder().encode(files.get(listed.path)!) }),
  } as unknown as FileSource;
  return { files, source, put: (...paths: string[]) => paths.forEach((path) => files.set(path, `text of ${path}`)), remove: (...paths: string[]) => paths.forEach((path) => files.delete(path)) };
}

function migration(source: () => FileSource, target: () => FileTargetWriter, ledger = new MemoryLedger()) {
  const cursors = new MemoryCursorStore();
  return {
    ledger,
    pass: () => runFileSync({ tenantId: TENANT, mappingId: MAPPING, source: source(), target: target(), ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true }),
    failures: () => ledger.listFailures(TENANT, MAPPING, 'file'),
    async moved(): Promise<string[]> {
      const named = async (key: string) => (await ledger.find(TENANT, MAPPING, 'file', key))?.naturalKey;
      return Promise.all((await ledger.listMoves(TENANT, MAPPING, 'file')).map(async (move) => `${await named(move.naturalKeyHash)} → ${await named(move.toNaturalKeyHash!)}`));
    },
  };
}
const nextcloud = (ledger: MemoryLedger) => webdavFiles({ ledger, tenantId: TENANT, mappingId: MAPPING }, { keepsAccents: 'in one way' });

describe('at a Nextcloud, a folder with the name of a file that was copied', () => {
  /** More files than a pass may see refused in a row before it stops. */
  const INSIDE = Array.from({ length: 30 }, (_, n) => `Notes/${String(n).padStart(2, '0')}.txt`);
  async function becameAFolder() {
    const old = oldAccount('Notes', 'Zoo/ape.txt');
    const ledger = new MemoryLedger();
    const there = nextcloud(ledger);
    const m = migration(() => old.source, there.target, ledger);
    await m.pass();
    old.remove('Notes');
    old.put(...INSIDE, 'Notes/2026/plan.txt', 'Zoo/bee.txt');
    return { old, there, m };
  }

  it('is left out by itself: everything else is copied, and no file is tried in vain', async () => {
    const { there, m } = await becameAFolder();
    const said = await m.pass();
    expect(said).toMatchObject({ created: 1, failed: 0 });
    expect(said.unreadCollections?.map(({ collection, side }) => [collection, side])).toEqual([['Notes', 'target'], ['Notes/2026', 'target']]);
    expect(await m.failures()).toEqual([]);
    expect(Object.keys(there.holds())).toEqual(['Notes', 'Zoo/ape.txt', 'Zoo/bee.txt']);
    expect(there.asked.filter((one) => one.startsWith('PUT /Notes'))).toEqual(['PUT /Notes']);
  });

  it('is told with its reason and what to do, on the line of the data type', async () => {
    const { m } = await becameAFolder();
    const { note, category, side } = unreadCollectionsNote('file', (await m.pass()).unreadCollections!)!;
    expect(note).toContain('The folder Notes cannot be made: a file has that name in the new account. Rename or remove that file there, and the folder comes by itself.');
    expect([category, side]).toEqual(['format_refused', 'target']);
  });

  it.each([1, DELETION_CONFIRMATIONS + 4])('comes by itself once that file is gone there, after %i passes that could not', async (times) => {
    const { there, m } = await becameAFolder();
    for (let i = 0; i < times; i += 1) await m.pass();
    there.loses('Notes');
    expect(await m.pass()).toMatchObject({ created: INSIDE.length + 1, failed: 0 });
    expect(Object.keys(there.holds())).toEqual([...INSIDE, 'Notes/2026/plan.txt', 'Zoo/ape.txt', 'Zoo/bee.txt'].sort());
    expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
  });
});

describe('at a Nextcloud, a file with the name of a folder that is there', () => {
  it('is not copied, and says so at once, for a person to decide', async () => {
    const old = oldAccount('Notes/a.txt', 'Zoo/ape.txt');
    const ledger = new MemoryLedger();
    const there = nextcloud(ledger);
    const m = migration(() => old.source, there.target, ledger);
    await m.pass();
    old.remove('Notes/a.txt');
    old.put('Notes');
    expect(await m.pass()).toMatchObject({ created: 0, failed: 1 });
    expect(await m.pass()).toMatchObject({ created: 0, failed: 0 });
    const [refused] = await m.failures();
    expect(refused).toMatchObject({ category: 'format_refused', needsDecision: true, attempts: 1 });
    expect(refused!.lastError).toContain('Notes cannot be copied: a folder has that name in the new account.');
    expect(Object.keys(there.holds())).toEqual(['Notes/a.txt', 'Zoo/ape.txt']);
  });
});

describe('from a Google Drive, where a file and a folder of one name lie beside each other', () => {
  const day = (n: number) => `2026-08-${String(n).padStart(2, '0')}T10:00:00.000Z`;
  const file = (id: string, name: string, born: number, parent?: string): Kept => ({ id, name, content: `text of ${id}`, createdTime: day(born), modifiedTime: day(born), ...(parent ? { parents: [parent] } : {}) });
  const folder = (id: string, name: string, born: number): Kept => ({ id, name, mimeType: FOLDER, createdTime: day(born) });
  const sourceOf = (drive: ADrive) => () => new GoogleDriveSource(drive.transport, { baseUrl: 'https://drive.test/v3' });

  it.each([['a Nextcloud', nextcloud], ['Cirrux Drive', () => cirruxDrive()]] as const)('both arrive in %s, the file with a number', async (_which, account) => {
    const ledger = new MemoryLedger();
    const there = account(ledger);
    const drive = new ADrive(file('note', 'Notes', 1), folder('notes', 'Notes', 2), file('a', 'a.txt', 3, 'notes'));
    const m = migration(sourceOf(drive), there.target, ledger);
    expect(await m.pass()).toMatchObject({ created: 2, failed: 0 });
    expect(there.holds()).toEqual({ 'Notes (1)': 'text of note', 'Notes/a.txt': 'text of a' });
    expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
  });

  it('a folder made later has the name, and the file it was copied from moves aside: told, and the rest by itself', async () => {
    const ledger = new MemoryLedger();
    const there = nextcloud(ledger);
    const drive = new ADrive(file('note', 'Notes', 1), file('b', 'b.txt', 1));
    const m = migration(sourceOf(drive), there.target, ledger);
    await m.pass();
    drive.put(folder('notes', 'Notes', 2));
    drive.put(file('a', 'a.txt', 3, 'notes'));
    expect((await m.pass()).unreadCollections?.map(({ collection }) => collection)).toEqual(['Notes']);
    expect(await m.moved()).toEqual(['Notes → Notes (1)']);
    // Its owner takes the old copy away, there or on *Moved in the old account*.
    there.loses('Notes');
    expect(await m.pass()).toMatchObject({ created: 1, failed: 0 });
    expect(there.holds()).toEqual({ 'Notes (1)': 'text of note', 'Notes/a.txt': 'text of a', 'b.txt': 'text of b' });
  });
});
