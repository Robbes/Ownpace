// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DROPBOX FOLDER WHOSE FILES SAY IT IN OTHER CAPITALS, IN THE NEW ACCOUNT (0055 T4, 2026-12-31).
 *
 * The folder is *Photos*, and Dropbox still names what is in it by *photos*, as it was called before. How
 * it is read is in connectors (`a-dropbox-folder-in-other-capitals.unit.test.ts`). Here the real reader
 * and the real pass go to a Nextcloud, to which the two are not one, and to Cirrux Drive, to which they
 * are. And both with a migration that began under the version before, which went by what Dropbox shows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, DELETION_CONFIRMATIONS, fileNaturalKeyHash, type FileFolder, type FileSource, type FileTargetWriter, type RawFileItem } from '@openmig/shared';
import { DropboxFileSource } from '../../connectors/src/dropbox-file-source.ts';
import type { DropboxTransport } from '../../connectors/src/dropbox-file-source.types.ts';
import { applyRelocation } from './apply-deletion.ts';
import { runFileSync } from './dav-sync.ts';
import { cirruxDrive, webdavFiles } from './__testing__/file-accounts.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('00550004-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00550004-e29b-41d4-a716-446655440002');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** What Dropbox shows as each file's path, with its text. The folders are Photos, and Summer in it. */
const ONE: Record<string, string> = { '/photos/a.txt': 'the first', '/Photos/b.txt': 'the second', '/photos/summer/c.txt': 'the third' };
const ITS_FOLDERS = ['/Photos', '/photos/Summer'];
const HOLDS = { 'Photos/a.txt': 'the first', 'Photos/b.txt': 'the second', 'Photos/Summer/c.txt': 'the third' };
const nameOf = (path: string) => path.split('/').pop()!;

function dropbox(FILES = ONE, FOLDERS = ITS_FOLDERS): FileSource {
  const entries = [
    ...FOLDERS.map((path) => ({ '.tag': 'folder', id: `id:${path}`, name: nameOf(path), path_display: path, path_lower: path.toLowerCase() })),
    ...Object.entries(FILES).map(([path, text]) => ({ '.tag': 'file', id: `id:${path}`, name: nameOf(path), path_display: path, path_lower: path.toLowerCase(), size: text.length, content_hash: text, server_modified: '2026-08-01T10:00:00Z' })),
  ];
  const transport: DropboxTransport = async (url, init) => {
    if (url.includes('/files/download')) {
      const { path: id } = JSON.parse(init.headers['Dropbox-API-Arg']!) as { path: string };
      const bytes = new TextEncoder().encode(FILES[id.slice(3)]);
      return { ok: true, status: 200, json: async () => ({}), arrayBuffer: async () => bytes.buffer as ArrayBuffer, text: async () => '' };
    }
    const { path, recursive } = JSON.parse(init.body ?? '{}') as { path: string; recursive: boolean };
    const listed = entries.filter(({ path_lower: lower }) => recursive || lower.slice(0, lower.lastIndexOf('/')) === path.toLowerCase());
    return { ok: true, status: 200, json: async () => ({ entries: listed, cursor: 'c', has_more: false }), arrayBuffer: async () => new ArrayBuffer(0), text: async () => '' };
  };
  return new DropboxFileSource(transport, { apiBaseUrl: 'https://api.test/2', contentBaseUrl: 'https://content.test/2' });
}

/** As the version before read it: each file by the path that Dropbox shows. */
function asItWasRead(FILES = ONE, FOLDERS = ITS_FOLDERS): FileSource {
  const real = dropbox(FILES, FOLDERS);
  return {
    refStaysWithFile: true,
    listFolders: async () => [{ path: '' }, ...FOLDERS.map((path) => ({ path: path.slice(1) }))],
    listSince: async (folder: FileFolder) => {
      const { items, nextCursor } = await real.listSince(folder);
      const shown = (raw: RawFileItem) => Object.keys(FILES).find((path) => path.toLowerCase() === `/${raw.item.path}`.toLowerCase())!.slice(1);
      return { items: items.map((raw) => ({ ...raw, item: { ...raw.item, path: shown(raw) } })), nextCursor };
    },
    fetch: (item: RawFileItem['item']) => real.fetch(item),
  } as unknown as FileSource;
}

function migration(ledger: MemoryLedger, target: () => FileTargetWriter) {
  const cursors = new MemoryCursorStore();
  const named = async (key: string | undefined) => (key === undefined ? undefined : (await ledger.find(TENANT, MAPPING, 'file', key))?.naturalKey);
  return {
    pass: (source: FileSource) =>
      runFileSync({ tenantId: TENANT, mappingId: MAPPING, source, target: target(), ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true }),
    moves: async () => (await Promise.all((await ledger.listMoves(TENANT, MAPPING, 'file')).map(async (move) => `${await named(move.naturalKeyHash)} to ${await named(move.toNaturalKeyHash)}`))).sort(),
    gone: () => ledger.listDeletions(TENANT, MAPPING, 'file'),
  };
}
const NOTHING_TO_DO = { created: 0, updated: 0, adopted: 0, failed: 0 };

describe('at a Nextcloud', () => {
  it('all its files are in the one folder', async () => {
    const ledger = new MemoryLedger();
    const there = webdavFiles({ ledger, tenantId: TENANT, mappingId: MAPPING }, { keepsAccents: 'in one way' });
    const m = migration(ledger, there.target);
    expect(await m.pass(dropbox())).toMatchObject({ created: 3, failed: 0 });
    expect(there.holds()).toEqual(HOLDS);
    expect(await m.pass(dropbox())).toMatchObject(NOTHING_TO_DO);
  });

  it('what stood beside it gets a copy in it, and the old one is told as moved', async () => {
    const ledger = new MemoryLedger();
    const there = webdavFiles({ ledger, tenantId: TENANT, mappingId: MAPPING }, { keepsAccents: 'in one way' });
    const m = migration(ledger, there.target);
    await m.pass(asItWasRead());
    expect(Object.keys(there.holds()), 'or this says nothing').toEqual(['Photos/b.txt', 'photos/a.txt', 'photos/summer/c.txt']);
    expect(await m.pass(dropbox())).toMatchObject({ created: 2, updated: 0, adopted: 0, failed: 0 });
    for (let i = 0; i <= DELETION_CONFIRMATIONS; i += 1) expect(await m.pass(dropbox())).toMatchObject(NOTHING_TO_DO);
    expect(there.holds()).toMatchObject(HOLDS);
    expect(await m.moves()).toEqual(['photos/a.txt to Photos/a.txt', 'photos/summer/c.txt to Photos/Summer/c.txt']);
    expect(await m.gone()).toEqual([]);
  });
});

describe('one photo in two folders, each of which Dropbox showed in other capitals', () => {
  const PHOTOS = { '/baby/a.jpg': 'the photo', '/book/a.jpg': 'the photo', '/baby/b.jpg': 'another one' };
  const IN = ['/Baby', '/Book'];
  const EACH_TO_ITSELF = ['baby/a.jpg to Baby/a.jpg', 'baby/b.jpg to Baby/b.jpg', 'book/a.jpg to Book/a.jpg'];

  async function begun() {
    const ledger = new MemoryLedger();
    const there = webdavFiles({ ledger, tenantId: TENANT, mappingId: MAPPING }, { keepsAccents: 'in one way' });
    const m = migration(ledger, there.target);
    await m.pass(asItWasRead(PHOTOS, IN));
    expect(Object.keys(there.holds()).sort(), 'or this says nothing').toEqual(['baby/a.jpg', 'baby/b.jpg', 'book/a.jpg']);
    return { ledger, there, moves: m.moves, gone: m.gone, pass: () => m.pass(dropbox(PHOTOS, IN)) };
  }

  it('is told as moved to its own place in each, and not to the other one', async () => {
    const m = await begun();
    for (let i = 0; i <= DELETION_CONFIRMATIONS; i += 1) {
      await m.pass();
      expect([await m.moves(), await m.gone()], `pass ${i + 1}`).toEqual([EACH_TO_ITSELF, []]);
    }
  });

  it('a version before had told it the wrong way round, and as deleted: the next pass puts that right', async () => {
    const m = await begun();
    await m.pass();
    const row = (path: string) => [TENANT, MAPPING, 'file', fileNaturalKeyHash(path)] as const;
    await m.ledger.recordMove(...row('baby/a.jpg'), 'Book', fileNaturalKeyHash('Book/a.jpg'));
    for (const path of ['book/a.jpg', 'baby/b.jpg']) {
      await m.ledger.clearMove(...row(path));
      for (let i = 0; i < DELETION_CONFIRMATIONS; i += 1) await m.ledger.recordAbsent(...row(path));
    }
    expect([await m.moves(), (await m.gone()).length], 'or this says nothing').toEqual([['baby/a.jpg to Book/a.jpg'], 2]);
    await m.pass();
    expect([await m.moves(), await m.gone()]).toEqual([EACH_TO_ITSELF, []]);
  });

  it('whoever answered it keeps that answer, and is not asked about it once more', async () => {
    const m = await begun();
    await m.pass();
    const row = [TENANT, MAPPING, 'file', fileNaturalKeyHash('baby/a.jpg')] as const;
    await m.ledger.recordMove(...row, 'Book', fileNaturalKeyHash('Book/a.jpg'));
    await m.ledger.resolveMove(...[TENANT, MAPPING, fileNaturalKeyHash('baby/a.jpg')] as const, 'keep');
    await m.pass();
    expect((await m.ledger.find(...row))?.moveAcknowledgedAt).toBeDefined();
  });

  it('each old copy can go, though the photo is in more places than one, and the photos stay', async () => {
    const m = await begun();
    // Among enough others, or so much at once looks like something that went wrong (ADR-0024, gate 6).
    const others = Object.fromEntries(Array.from({ length: 20 }, (_, n) => [`/Book/other ${n}.jpg`, `other ${n}`]));
    const more = { ...PHOTOS, ...others };
    await migration(m.ledger, m.there.target).pass(dropbox(more, IN));
    for (const path of ['baby/a.jpg', 'book/a.jpg', 'baby/b.jpg']) {
      const pressed = await applyRelocation(
        { tenantId: TENANT, mappingId: MAPPING, domain: 'file', ledger: m.ledger, target: m.there.target() as never, stillTheAuthority: async () => true },
        fileNaturalKeyHash(path),
      );
      expect(pressed, `${path} ${JSON.stringify(pressed)}`).toMatchObject({ ok: true });
    }
    expect(Object.entries(m.there.holds()).filter(([path]) => !path.includes('other')).sort()).toEqual([['Baby/a.jpg', 'the photo'], ['Baby/b.jpg', 'another one'], ['Book/a.jpg', 'the photo']]);
  });
});

describe('at Cirrux Drive', () => {
  it('the files are where they were, and nothing is said of them', async () => {
    const ledger = new MemoryLedger();
    const there = cirruxDrive();
    const m = migration(ledger, there.target);
    await m.pass(asItWasRead());
    for (let i = 0; i <= DELETION_CONFIRMATIONS; i += 1) expect(await m.pass(dropbox())).toMatchObject(NOTHING_TO_DO);
    expect(Object.values(there.holds()).sort()).toEqual(['the first', 'the second', 'the third']);
    expect(await m.moves()).toEqual([]);
    expect(await m.gone()).toEqual([]);
  });
});
