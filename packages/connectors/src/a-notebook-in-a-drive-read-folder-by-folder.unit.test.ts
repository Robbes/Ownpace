// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A NOTEBOOK AND A SHORTCUT WHERE A DRIVE IS READ FOLDER BY FOLDER (0058 T18, 2026-12-31).
 *
 * Where the read of a whole OneDrive names no root, its folders are walked one by one, and each folder's
 * files come from a delta of its own. A shortcut to a folder that somebody else shares can say that it is
 * a folder, and Microsoft refuses to list what is in it: *"requesting the children collection for a remote
 * item will result in an error from the server."* One such shortcut would end the whole walk. And a section
 * of a notebook that changes later comes alone, in a notebook that has no folder's path.
 *
 * What a pass makes of them is in `packages/core/src/a-notebook-that-is-no-file.unit.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { statedFailureCategoryOf, type RawFileItem, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from './__testing__/graph-delta-fake.ts';
import { GraphDriveSource, OneDriveNoFile } from './graph-drive-source.ts';

const DRIVE = '/drive/root';
const tokenProvider = {
  getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }),
} as unknown as TokenProvider;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const at = (id: string, name: string, parent: string, what: object) => ({ id, name, size: 1, lastModifiedDateTime: '2026-12-01T10:00:00Z', parentReference: { id: parent }, ...what });
const PLAN = at('a', 'plan.txt', 'd', { file: {} });
const NOTEBOOK = at('n', 'Notes', 'root', { package: { type: 'oneNote' } });
const SECTION = at('s1', 'Meetings.one', 'n', { file: {} });
const SHORTCUT = at('x', 'Team photos', 'root', { folder: { childCount: 15 }, remoteItem: { id: 'far', folder: { childCount: 15 } } });
const DOCUMENTS = at('d', 'Documents', 'root', { folder: { childCount: 1 } });

/** A drive that names no root in its feed. What is asked of it and not listed here is a 404. */
function withoutARoot() {
  const graph = new FakeGraphDelta();
  graph.collection(DRIVE, 'drive');
  for (const entry of [DOCUMENTS, PLAN, NOTEBOOK, SECTION, SHORTCUT]) graph.put(DRIVE, entry);
  const children = (path: string, value: object[]) => graph.routes.set(`${FAKE_GRAPH_BASE}${path}/children`, { status: 200, body: JSON.stringify({ value }), headers: {} });
  children(DRIVE, [DOCUMENTS, NOTEBOOK, SHORTCUT]);
  children('/drive/items/d', [PLAN]);
  graph.collection(`${DRIVE}:/Documents:`, 'drive');
  graph.put(`${DRIVE}:/Documents:`, PLAN);
  vi.stubGlobal('fetch', graph.fetch);
  return graph;
}

const source = () => new GraphDriveSource({ tenantId: 'tenant', tokenProvider });
const names = (items: ReadonlyArray<RawFileItem>) => items.map(({ item }) => item.path).sort();

describe('a drive that is read folder by folder', () => {
  it('is read to its end past a shortcut, which is no folder of it, and past a notebook', async () => {
    const graph = withoutARoot();
    expect((await source().listFolders()).map(({ path }) => path)).toEqual(['', '/Documents']);
    expect(graph.asked.filter((url) => url.endsWith('/children'))).toEqual([`${FAKE_GRAPH_BASE}${DRIVE}/children`, `${FAKE_GRAPH_BASE}/drive/items/d/children`]);
  });

  it('lists each of the two once, where it stands, and says nothing of the sections', async () => {
    withoutARoot();
    const drive = source();
    await drive.listFolders();
    const root = await drive.listSince({ path: '' });
    expect(names(root.items)).toEqual(['/Notes', '/Team photos']);
    expect(root).not.toHaveProperty('unreadable');
    expect(names((await drive.listSince({ path: '/Documents' })).items)).toEqual(['/Documents/plan.txt']);
  });

  it('says nothing of a section that changes later either, which then comes without its notebook', async () => {
    const graph = withoutARoot();
    const first = source();
    await first.listFolders();
    const { nextCursor } = await first.listSince({ path: '' });
    graph.put(DRIVE, { ...SECTION, size: 2 });
    const next = source();
    await next.listFolders();
    const later = await next.listSince({ path: '' }, nextCursor);
    expect(names(later.items)).toEqual([]);
    expect(later).not.toHaveProperty('unreadable');
    expect(later.listedElsewhere, 'the read did answer').toBe(1);
  });

  it('knows a notebook that came after its folders were read', async () => {
    const graph = withoutARoot();
    const drive = source();
    await drive.listFolders();
    graph.put(DRIVE, at('n2', 'New notes', 'root', { package: { type: 'oneNote' } }));
    graph.put(DRIVE, at('s2', 'Ideas.one', 'n2', { file: {} }));
    const root = await drive.listSince({ path: '' });
    expect(names(root.items)).toEqual(['/New notes', '/Notes', '/Team photos']);
    expect(root).not.toHaveProperty('unreadable');
  });

  it('asks nothing for them, and says of the old account that it will not hand them over', async () => {
    const graph = withoutARoot();
    const drive = source();
    await drive.listFolders();
    const { items } = await drive.listSince({ path: '' });
    const before = graph.asked.length;
    for (const { item } of items) {
      const refusal = await drive.fetch(item).then(() => undefined, (error: unknown) => error);
      expect(refusal, item.path).toBeInstanceOf(OneDriveNoFile);
      expect(statedFailureCategoryOf(refusal)).toBe('source_refused');
    }
    expect(graph.asked).toHaveLength(before);
  });
});

describe('the folders a test of the account counts', () => {
  it('are those of this drive: a shortcut is none', async () => {
    withoutARoot();
    expect(await source().listTopLevelFolders()).toEqual({ folders: [{ path: '/Documents', name: 'Documents' }], truncated: false });
  });
});
