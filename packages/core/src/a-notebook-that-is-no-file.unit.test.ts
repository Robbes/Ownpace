// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A NOTEBOOK IS NO FILE, AND NEITHER IS A SHORTCUT (0058 T18, 2026-12-31).
 *
 * A OneNote notebook stands in a OneDrive as a *package*, and a folder that somebody else shares as a
 * shortcut, with a `remoteItem`. *"Only driveItem objects with the file property can be downloaded"*,
 * says Microsoft, and neither has one. We took both for files. Each was asked for on five passes, and
 * then its owner read Graph's words. Where the listing names the sections of a notebook, each of them
 * was said to be a file without a folder. And twenty-five in a row ended the pass, for the files as well.
 *
 * Over the real reader and the real pass, on a Graph that keeps its change feed and refuses the bytes
 * of what is no file.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, type FileTargetWriter, type RawFileItem, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphDriveSource } from '../../connectors/src/graph-drive-source.ts';
import { runFileSync } from './dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0058d018-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0058d018-e29b-41d4-a716-446655440002');
const DRIVE = '/drive/root';
const AT = '2026-12-01T10:00:00Z';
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
  const asked: string[] = [];
  vi.stubGlobal('fetch', (...args: Parameters<typeof graph.fetch>) => {
    const bytesOf = /\/drive\/items\/([^/]+)\/content$/.exec(String(args[0]));
    if (bytesOf) asked.push(bytesOf[1]!);
    return graph.fetch(...args);
  });
  const written: string[] = [];
  const target = {
    ensureDirectory: async (folder: { path: string }) => folder.path,
    findFileByNaturalKey: async () => undefined,
    upsertFile: async (_folder: string, { item }: RawFileItem) => {
      written.push(item.path);
      return { targetId: item.path, created: true };
    },
  } as unknown as FileTargetWriter;
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const put = (id: string, name: string, parent: string, what: Record<string, unknown>) =>
    graph.put(DRIVE, { id, name, size: 1, lastModifiedDateTime: AT, parentReference: { id: parent }, ...what });
  return {
    /** Whose bytes were asked for, in the order of asking. */
    asked,
    written,
    ledger,
    folder: (id: string, name: string, parent = 'root') => put(id, name, parent, { folder: {} }),
    file(id: string, name: string, parent = 'root', what: Record<string, unknown> = { file: { mimeType: 'text/plain' } }): void {
      put(id, name, parent, { cTag: `c-${id}`, ...what });
      graph.routes.set(`${FAKE_GRAPH_BASE}/drive/items/${id}/content`, { status: 200, body: id, bodyBytes: new TextEncoder().encode(id), headers: {} });
    },
    notebook: (id: string, name: string, parent = 'root', type = 'oneNote') => put(id, name, parent, { package: { type } }),
    shortcut: (id: string, name: string, what: Record<string, unknown> = {}) =>
      put(id, name, 'root', { remoteItem: { id: `far-${id}`, folder: { childCount: 15 }, parentReference: { driveId: 'somebody-elses' } }, ...what }),
    pass: () =>
      runFileSync({
        tenantId: TENANT,
        mappingId: MAPPING,
        source: new GraphDriveSource({ tenantId: 'tenant', tokenProvider }),
        target,
        ledger,
        cursors,
        concurrency: 1,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
      }),
    lines: async () => (await ledger.listFailures(TENANT, MAPPING, 'file')).map(({ lastError }) => lastError).sort(),
  };
}

describe('a OneNote notebook in a OneDrive', () => {
  it('is one line for its owner, whatever is in it, and every file around it is copied', async () => {
    const m = onedrive();
    m.folder('d', 'Documents');
    m.file('a', 'plan.txt', 'd');
    m.notebook('n', 'Anna @ Work', 'd');
    m.file('s1', 'Meetings.one', 'n');
    m.file('s2', 'Open Notebook.onetoc2', 'n');
    m.folder('g', 'Projects', 'n');
    m.file('s3', 'House.one', 'g');
    m.file('z', 'zebra.txt', 'd');

    const first = await m.pass();
    expect(m.written).toEqual(['/Documents/plan.txt', '/Documents/zebra.txt']);
    expect(first).toMatchObject({ created: 2, needsDecision: 1 });
    expect(await m.lines()).toEqual([
      '"Anna @ Work" is a OneNote notebook. Microsoft hands it over as no file, so nothing in it was copied. ' +
        'To keep its notes, export them from OneNote, for example as a PDF. Accept leaving the notebook behind here.',
    ]);
    const [line] = await m.ledger.listFailures(TENANT, MAPPING, 'file');
    expect(line).toMatchObject({ category: 'source_refused', attempts: 1, needsDecision: true });
    expect(m.asked, 'its bytes were never asked for').toEqual(['a', 'z']);
  });

  it('is not tried again on the next passes, nor after its notes have changed', async () => {
    const m = onedrive();
    m.file('a', 'plan.txt');
    m.notebook('n', 'Notes');
    await m.pass();
    m.file('s1', 'Meetings.one', 'n');
    m.notebook('n', 'Notes');
    await m.pass();
    await m.pass();
    expect(m.asked).toEqual(['a']);
    expect(await m.ledger.listFailures(TENANT, MAPPING, 'file')).toMatchObject([{ attempts: 1, needsDecision: true }]);
  });

  it('never stops a pass, however many there are: thirty notebooks, and then a file', async () => {
    const m = onedrive();
    for (let i = 0; i < 30; i += 1) m.notebook(`n${i}`, `Class ${String(i).padStart(2, '0')}`);
    m.file('z', 'zz-after-them.txt');
    expect(await m.pass()).toMatchObject({ created: 1, needsDecision: 30 });
    expect(m.written).toEqual(['/zz-after-them.txt']);
  });

  it('and another kind of package, which Microsoft says to expect, is told as what it is', async () => {
    const m = onedrive();
    m.notebook('p', 'Something new', 'root', 'whatComesNext');
    await m.pass();
    expect(await m.lines()).toEqual([
      '"Something new" is something that OneDrive keeps in a form of its own and hands over as no file, so it was not copied. Accept leaving it behind.',
    ]);
    expect(m.asked).toEqual([]);
  });
});

describe('a shortcut in a OneDrive to what somebody else shares', () => {
  it.each([
    ['as Microsoft shows one', {}],
    ['that says it is a folder as well', { folder: { childCount: 15 } }],
  ])('%s, is a line of its own that says what to do, and no empty folder', async (_which, what) => {
    const m = onedrive();
    m.file('a', 'plan.txt');
    m.shortcut('s', 'Team photos', what);
    await m.pass();
    expect(m.written).toEqual(['/plan.txt']);
    expect(await m.lines()).toEqual([
      '"Team photos" is a shortcut to something that somebody else shares. It is no file or folder of this OneDrive, so there is nothing to copy. ' +
        'To bring it along, copy it into this OneDrive first. Otherwise accept leaving the shortcut behind.',
    ]);
    expect(m.asked).toEqual(['a']);
    const folders = await new GraphDriveSource({ tenantId: 'tenant', tokenProvider }).listFolders();
    expect(folders.map(({ path }) => path)).toEqual(['']);
  });
});

describe('a file of OneDrive', () => {
  it.each([
    ['that Graph lists without saying that it is one', {}],
    ['that is shared from another drive, and is a file here as well', { file: {}, remoteItem: { id: 'far' } }],
  ])('%s, is asked for, and copied', async (_which, what) => {
    const m = onedrive();
    m.file('a', 'plan.txt', 'root', what);
    expect(await m.pass()).toMatchObject({ created: 1, failed: 0 });
    expect(m.asked).toEqual(['a']);
  });

  it('in a folder that nothing leads to is still told, as a file without a place', async () => {
    const m = onedrive();
    m.notebook('n', 'Notes');
    m.folder('lost', 'Lost', 'nobody-knows');
    m.file('a', 'plan.txt', 'lost');
    await m.pass();
    expect(await m.lines()).toContain('OneDrive listed this file without its name or without the folder it is in, so it was not copied.');
  });
});
