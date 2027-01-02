// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A ONEDRIVE WHOSE NAMES CHANGE PLACES (0058 T16, 2026-12-31).
 *
 * A copy goes by its file's path, and a pass went by what Microsoft had named as changed since the last
 * one. Of a folder that is renamed it names the folder alone, and nothing of what is in it. So when
 * *2025* was thrown away and *2025 (new)* became *2025*, none of its files had a copy there, and
 * nothing said so. A name that went from one file to another left the first one's bytes under it. And
 * a file that moved was never told as moved: its old copy stayed, beside the new one, without a word.
 *
 * Every pass reads the whole drive once in any case, to know its folders. It answers for the files as
 * well now. Over the real reader and the real pass, on a Graph that keeps its change feed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  DELETION_CONFIRMATIONS,
  type FileTargetWriter,
  type RawFileItem,
  type TokenProvider,
  type UpsertOptions,
} from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphDriveSource } from '../../connectors/src/graph-drive-source.ts';
import { runFileSync } from './dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0058d016-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0058d016-e29b-41d4-a716-446655440002');
const DRIVE = '/drive/root';
const tokenProvider = {
  getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }),
} as unknown as TokenProvider;

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function onedrive() {
  const graph = new FakeGraphDelta();
  graph.collection(DRIVE, 'drive');
  graph.put(DRIVE, { id: 'root', name: 'root', root: {}, folder: {} });
  vi.stubGlobal('fetch', graph.fetch);
  const held = new Map<string, { readonly text: string; readonly version: number }>();
  const target = {
    ensureDirectory: async (folder: { path: string }) => folder.path,
    findFileByNaturalKey: async () => undefined,
    upsertFile: async (_folder: string, { item, content }: RawFileItem, options?: UpsertOptions) => {
      const there = held.get(item.path);
      if (options?.overwrite && options.expectedTargetVersion !== `"${there?.version}"`) return { targetId: item.path, created: false, conflicted: true };
      if (!options?.overwrite && there) return { targetId: item.path, created: false, adopted: true };
      held.set(item.path, { text: new TextDecoder().decode(content), version: (there?.version ?? 0) + 1 });
      return { targetId: item.path, created: !there, targetVersion: `"${held.get(item.path)!.version}"` };
    },
  } as unknown as FileTargetWriter;
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  /** What the ledger calls a copy. */
  const named = async (key: string | undefined) => (key === undefined ? undefined : (await ledger.find(TENANT, MAPPING, 'file', key))?.naturalKey);
  return {
    graph,
    held: () => Object.fromEntries([...held].sort().map(([path, { text }]) => [path, text])),
    folder: (id: string, name: string, parent = 'root') => graph.put(DRIVE, { id, name, folder: {}, parentReference: { id: parent } }),
    file(id: string, name: string, parent: string, text: string): void {
      graph.put(DRIVE, { id, name, size: text.length, cTag: `c-${text}`, file: { hashes: { quickXorHash: `x-${text}` } }, lastModifiedDateTime: '2026-12-01T10:00:00Z', parentReference: { id: parent } });
      graph.routes.set(`${FAKE_GRAPH_BASE}/drive/items/${id}/content`, { status: 200, body: text, bodyBytes: new TextEncoder().encode(text), headers: {} });
    },
    remove: (id: string) => graph.remove(DRIVE, id),
    pass: () =>
      runFileSync({
        tenantId: TENANT,
        mappingId: MAPPING,
        source: new GraphDriveSource({ tenantId: 'tenant', tokenProvider }),
        target,
        ledger,
        cursors,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
      }),
    moves: async () => {
      const told = (await ledger.listMoves(TENANT, MAPPING, 'file')).filter((move) => move.acknowledgedAt === undefined);
      return (await Promise.all(told.map(async (move) => `${await named(move.naturalKeyHash)} to ${await named(move.toNaturalKeyHash)}`))).sort();
    },
    /** By name: two that are told in one pass stand in the order of the moment they were written down in. */
    deleted: async () => (await Promise.all((await ledger.listDeletions(TENANT, MAPPING, 'file')).map(async (d) => `${await named(d.naturalKeyHash)} (${d.evidence})`))).sort(),
  };
}

describe('a folder of OneDrive that takes the name another one had', () => {
  it('has every file of its own in the new account, under that name, and each is told where it was', async () => {
    const m = onedrive();
    m.folder('old', '2025');
    m.folder('new', '2025 (new)');
    m.file('a', 'report.txt', 'old', 'the old report');
    m.file('b', 'photo.jpg', 'new', 'a photo');
    m.file('c', 'report.txt', 'new', 'the new report');
    await m.pass();
    expect(Object.keys(m.held())).toEqual(['/2025 (new)/photo.jpg', '/2025 (new)/report.txt', '/2025/report.txt']);

    m.remove('a');
    m.remove('old');
    m.folder('new', '2025');
    await m.pass();
    expect(m.held()).toMatchObject({ '/2025/photo.jpg': 'a photo', '/2025/report.txt': 'the new report' });
    expect(await m.moves()).toContain('/2025 (new)/photo.jpg to /2025/photo.jpg');
    expect(await m.deleted(), 'a file stands under that name').not.toContain('/2025/report.txt (reported)');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
  });
});

describe('a file of OneDrive', () => {
  it('that takes the name another one had is what stands there, and is not offered for deletion', async () => {
    const m = onedrive();
    m.folder('d', 'Work');
    m.file('a', 'plan.txt', 'd', 'the first plan');
    m.file('b', 'plan-2.txt', 'd', 'the second plan');
    await m.pass();
    m.remove('a');
    m.file('b', 'plan.txt', 'd', 'the second plan');
    for (let i = 0; i <= DELETION_CONFIRMATIONS; i += 1) await m.pass();
    expect(m.held()['/Work/plan.txt']).toBe('the second plan');
    expect(await m.deleted()).not.toContain('/Work/plan.txt (reported)');
  });

  it('that moved is told as moved, once, and its old copy waits for its owner', async () => {
    const m = onedrive();
    m.folder('d', 'Work');
    m.folder('e', 'Home');
    m.file('a', 'plan.txt', 'd', 'the plan');
    m.file('b', 'notes.txt', 'd', 'the notes');
    await m.pass();
    m.file('a', 'plan.txt', 'e', 'the plan');
    expect(await m.pass()).toMatchObject({ created: 1, failed: 0, deletions: [] });
    for (let i = 0; i <= DELETION_CONFIRMATIONS; i += 1) await m.pass();
    expect(await m.moves()).toEqual(['/Work/plan.txt to /Home/plan.txt']);
    expect(await m.deleted()).toEqual([]);
    expect(Object.keys(m.held())).toEqual(['/Home/plan.txt', '/Work/notes.txt', '/Work/plan.txt']);
  });

  it('that moved, and was then deleted, is told on sight, under each name that it has a copy of', async () => {
    const m = onedrive();
    m.folder('d', 'Work');
    m.folder('e', 'Home');
    m.file('a', 'plan.txt', 'd', 'the plan');
    m.file('b', 'notes.txt', 'd', 'the notes');
    await m.pass();
    m.file('a', 'plan.txt', 'e', 'the plan');
    await m.pass();
    m.remove('a');
    await m.pass();
    // Microsoft names it by its number, which both names had. So both copies are of what is gone (0058 T25).
    expect(await m.deleted()).toEqual(['/Home/plan.txt (reported)', '/Work/plan.txt (reported)']);
    expect(await m.moves()).toEqual([]);
  });

  it('that is deleted is told on sight, as Microsoft names it', async () => {
    const m = onedrive();
    m.folder('d', 'Work');
    m.file('a', 'plan.txt', 'd', 'the plan');
    m.file('b', 'notes.txt', 'd', 'the notes');
    await m.pass();
    m.remove('a');
    await m.pass();
    expect(await m.deleted()).toEqual(['/Work/plan.txt (reported)']);
  });
});
