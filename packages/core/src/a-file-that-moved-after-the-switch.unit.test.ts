// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FILE THAT MOVED AFTER THE SWITCH IS NOT NEW (0058 T22, 2026-12-31).
 *
 * After the switch only what is new is copied. A copy goes by its file's path, though, so a file at another
 * path was a new one. Somebody who has switched tidies the old account up, puts *Photos* into a folder
 * *Old*, and every photo was copied once more. Where the source gives a file a number of its own, that says
 * that it is the same one: its row goes along, and its copy stays where it is.
 *
 * And a folder is made in the new account for what is new in it. All the folders that somebody makes in the
 * old account to put things away came along, empty.
 *
 * Over the real readers of Google Drive, OneDrive, Dropbox and Box, the real writer over WebDAV and the real
 * pass. With what gives no such number: a file server, and an export of photos.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  fileNaturalKeyHash,
  type FileSource,
  type RawFileItem,
  type TokenProvider,
} from '@openmig/shared';
import { ArchiveFileSource, BoxFileSource, DropboxFileSource, type DropboxTransport } from '@openmig/connectors';
import type { ArchiveReader } from './archive-reader.ts';
import { ADrive, DOCUMENT, FOLDER, MY_DRIVE } from '../../connectors/src/__testing__/a-drive.ts';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GoogleDriveSource } from '../../connectors/src/google-drive-source.ts';
import { GraphDriveSource } from '../../connectors/src/graph-drive-source.ts';
import { webdavFiles } from './__testing__/file-accounts.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, MemoryTarget } from './__testing__/memory.ts';
import { applyRelocation } from './apply-deletion.ts';
import { runFileSync } from './dav-sync.ts';
import { runShadowPass } from './reconcile.ts';

const TENANT = asTenantId('0058d022-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0058d022-e29b-41d4-a716-446655440002');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** What is in the old account: folders and files by their own number, each in another one or at the top. */
class Tree {
  readonly nodes = new Map<string, { readonly id: string; readonly name: string; readonly parent?: string; readonly text?: string; readonly at: string }>();
  #n = 0;
  folder(id: string, name: string, parent?: string): void {
    this.nodes.set(id, { id, name, ...(parent !== undefined ? { parent } : {}), at: this.#now() });
  }
  file(id: string, name: string, parent: string | undefined, text: string): void {
    this.nodes.set(id, { id, name, ...(parent !== undefined ? { parent } : {}), text, at: this.#now() });
  }
  goes(id: string): void {
    this.nodes.delete(id);
  }
  path(id: string): string {
    const { name, parent } = this.nodes.get(id)!;
    return parent === undefined ? name : `${this.path(parent)}/${name}`;
  }
  #now(): string {
    return `2026-12-01T00:00:${String((this.#n += 1)).padStart(2, '0')}.000Z`;
  }
}

const answer = (body: unknown, bytes = '') => ({
  ok: true,
  status: 200,
  json: async () => body,
  arrayBuffer: async () => new TextEncoder().encode(bytes).buffer as ArrayBuffer,
  text: async () => '',
});

/** The same account at each of the providers that number their files: how a pass reads it. */
const READ_FROM: Readonly<Record<string, (tree: Tree) => FileSource>> = {
  'Google Drive': (tree) => {
    const drive = new ADrive();
    for (const { id, name, parent = MY_DRIVE, text, at } of tree.nodes.values()) {
      drive.put({ id, name, ...(text === undefined ? { mimeType: FOLDER } : { content: text }), parents: [parent], createdTime: `2026-11-01T00:00:00.${String(id.length).padStart(3, '0')}Z`, modifiedTime: at });
    }
    return new GoogleDriveSource(drive.transport, { baseUrl: 'https://drive.test/v3' });
  },
  OneDrive: (tree) => {
    const graph = new FakeGraphDelta();
    graph.collection('/drive/root', 'drive');
    graph.put('/drive/root', { id: 'root', name: 'root', root: {}, folder: {} });
    for (const { id, name, parent = 'root', text } of tree.nodes.values()) {
      const kind = text === undefined ? { folder: {} } : { size: text.length, cTag: `c-${text}`, file: { hashes: { quickXorHash: `x-${text}` } } };
      graph.put('/drive/root', { id, name, ...kind, lastModifiedDateTime: '2026-12-01T10:00:00Z', parentReference: { id: parent } });
      if (text !== undefined) graph.routes.set(`${FAKE_GRAPH_BASE}/drive/items/${id}/content`, { status: 200, body: text, bodyBytes: new TextEncoder().encode(text), headers: {} });
    }
    vi.stubGlobal('fetch', graph.fetch);
    const token = { accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 };
    return new GraphDriveSource({ tenantId: 'tenant', tokenProvider: { getToken: () => Promise.resolve(token) } as unknown as TokenProvider });
  },
  Dropbox: (tree) => {
    const transport: DropboxTransport = async (url, init) => {
      if (url.includes('/files/download')) return answer({}, tree.nodes.get((JSON.parse(init.headers['Dropbox-API-Arg']!) as { path: string }).path)!.text);
      const { path = '', recursive } = JSON.parse(init.body ?? '{}') as { path?: string; recursive?: boolean };
      const entries = [...tree.nodes.values()]
        .map(({ id, name, text, at }) => ({ id, name, path_display: `/${tree.path(id)}`, path_lower: `/${tree.path(id)}`.toLowerCase(), ...(text === undefined ? { '.tag': 'folder' } : { '.tag': 'file', size: text.length, content_hash: `h:${text}`, server_modified: at }) }))
        .filter(({ path_lower: at }) => (recursive ? at.startsWith(`${path.toLowerCase()}/`) : at.slice(0, at.lastIndexOf('/')) === path.toLowerCase()));
      return answer({ entries, cursor: 'c', has_more: false });
    };
    return new DropboxFileSource(transport, { apiBaseUrl: 'https://api.test/2', contentBaseUrl: 'https://content.test/2', nativeFilePolicies: { paper: 'markdown' } });
  },
  Box: (tree) =>
    new BoxFileSource(
      async (url) => {
        const [, kind, id] = /\/(folders|files)\/([^/?]+)/.exec(url)!;
        if (kind === 'files') return answer({}, tree.nodes.get(id!)!.text);
        const inIt = id === 'trash' ? [] : [...tree.nodes.values()].filter(({ parent = '0' }) => parent === id);
        return answer({ entries: inIt.map(({ id, name, text, at }) => (text === undefined ? { type: 'folder', id, name } : { type: 'file', id, name, size: text.length, sha1: `s:${text}`, modified_at: at })) });
      },
      { baseUrl: 'https://box.test/2.0' },
    ),
};

function migration(source: () => FileSource) {
  const ledger = new MemoryLedger();
  // As the real ledger has it: a row that names no status is of a copy we made.
  const recordIfAbsent = ledger.recordIfAbsent.bind(ledger);
  ledger.recordIfAbsent = (record) => recordIfAbsent({ status: 'copied', ...record });
  const cursors = new MemoryCursorStore();
  const there = webdavFiles({ ledger, tenantId: TENANT, mappingId: MAPPING }, { keepsAccents: 'in one way' });
  /** What the new account's server refuses for a while. */
  const refuses = new Set<string>();
  const target = () => {
    const writer = there.target();
    const upsertFile = writer.upsertFile.bind(writer);
    writer.upsertFile = async (folder, raw, options) => {
      if (refuses.has(raw.item.path.split('/').at(-1)!)) throw new Error('PUT failed with status 403');
      return upsertFile(folder, raw, options);
    };
    return writer;
  };
  return {
    ledger,
    there,
    refuses,
    pass: (switched = false) =>
      runFileSync({ tenantId: TENANT, mappingId: MAPPING, source: source(), target: target(), ledger, cursors, sourceIsAuthorityOnExistence: !switched, stillTheAuthority: async () => !switched }),
    /** The row of a file, by its path in the old account: OneDrive's begin with a slash. */
    row: async (path: string) => (await ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash(path))) ?? ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash(`/${path}`)),
    /** Why each file was not copied that waits for somebody. */
    notCopied: async () => (await ledger.listFailures(TENANT, MAPPING, 'file')).map(({ lastError }) => lastError?.replaceAll('“/', '“')),
    removeTheOldCopyOf: async (path: string) =>
      applyRelocation(
        { tenantId: TENANT, mappingId: MAPPING, domain: 'file', ledger, target: target(), policy: 'apply_deletions', sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true } as Parameters<typeof applyRelocation>[0],
        (await ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash(path)))?.naturalKeyHash ?? fileNaturalKeyHash(`/${path}`),
      ),
    async answers(name: string, answer: 'retry' | 'accept'): Promise<void> {
      expect(await ledger.resolveFailure(TENANT, MAPPING, (await this.row(name))!.naturalKeyHash, answer)).toBe(true);
    },
  };
}

const NOTHING = { created: 0, updated: 0, failed: 0 };

describe.each(Object.entries(READ_FROM))('after the switch, at %s', (_name, readFrom) => {
  /** Photos with two in it and a letter beside it, copied, and then the switch. */
  const switched = async () => {
    const old = new Tree();
    old.folder('photos', 'Photos');
    old.file('beach', 'beach.jpg', 'photos', 'a beach');
    old.file('sea', 'sea.jpg', 'photos', 'the sea');
    old.file('letter', 'letter.txt', undefined, 'Dear Jan');
    const m = migration(() => readFrom(old));
    expect(await m.pass()).toMatchObject({ created: 3, failed: 0 });
    const copied = { 'Photos/beach.jpg': 'a beach', 'Photos/sea.jpg': 'the sea', 'letter.txt': 'Dear Jan' };
    expect(m.there.holds()).toEqual(copied);
    return { old, m, copied };
  };

  it('a folder that is put into another one is not copied once more, and no empty folder is made for it', async () => {
    const { old, m, copied } = await switched();
    old.folder('away', 'Old');
    old.folder('photos', 'Photos', 'away');
    old.file('letter', 'letter to Jan.txt', 'away', 'Dear Jan');
    for (const _again of [1, 2, 3]) expect(await m.pass(true)).toMatchObject({ ...NOTHING, skipped: 3 });
    expect(m.there.holds()).toEqual(copied);
    expect(m.there.folders()).toEqual(['Photos']);
    expect(await m.ledger.listMoves(TENANT, MAPPING)).toEqual([]);
    // Its row is under the name it has now, for whoever reads the lists, and says where the copy stands.
    const row = await m.row('Old/letter to Jan.txt');
    expect([row?.naturalKey, row?.collection, row?.targetId.split('/').at(-1)]).toEqual([expect.stringMatching(/^\/?Old\/letter to Jan\.txt$/), expect.stringMatching(/^\/?Old$/), 'letter.txt']);
    expect(await m.row('letter.txt')).toBeUndefined();
  });

  it('what is new there arrives, at its place, and its folder with it', async () => {
    const { old, m, copied } = await switched();
    old.folder('away', 'Old');
    old.folder('photos', 'Photos', 'away');
    await m.pass(true);
    old.file('hill', 'hill.jpg', 'photos', 'a hill');
    expect(await m.pass(true)).toMatchObject({ created: 1, failed: 0 });
    expect(m.there.holds()).toEqual({ ...copied, 'Old/Photos/hill.jpg': 'a hill' });
    expect(await m.pass(true)).toMatchObject(NOTHING);
  });

  it('one that is changed on the way stays as it was copied, and is counted as one that changed', async () => {
    const { old, m, copied } = await switched();
    old.file('letter', 'letter to Jan.txt', undefined, 'Dear Jan, once more');
    for (const _again of [1, 2]) expect(await m.pass(true)).toMatchObject({ ...NOTHING, changedAfterCutover: 1 });
    expect(m.there.holds()).toEqual(copied);
  });

  it('what its owner threw away in the new account, by hand or here, does not come back under another name', async () => {
    const { old, m } = await switched();
    m.there.loses('letter.txt');
    const { naturalKeyHash: sea } = (await m.row('Photos/sea.jpg'))!;
    expect(await m.ledger.recordReportedDeletion(TENANT, MAPPING, 'file', sea)).toBe(true);
    expect(await m.ledger.applyDeletion(TENANT, MAPPING, 'file', sea)).toBe(true);
    m.there.loses('Photos/sea.jpg');
    old.file('letter', 'letter to Jan.txt', undefined, 'Dear Jan');
    old.file('sea', 'the sea.jpg', 'photos', 'the sea');
    for (const _again of [1, 2]) expect(await m.pass(true)).toMatchObject({ ...NOTHING, reappearedAfterRemoval: 1 });
    expect(m.there.holds()).toEqual({ 'Photos/beach.jpg': 'a beach' });
  });

  it('nor does one that its owner had removed, whose first name the new account had refused (0092 T35)', async () => {
    const { old, m, copied } = await switched();
    old.file('plan', 'wrong.txt', undefined, 'a plan');
    m.refuses.add('wrong.txt');
    expect(await m.pass()).toMatchObject({ created: 0, failed: 1 });
    old.file('plan', 'right.txt', undefined, 'a plan');
    expect(await m.pass()).toMatchObject({ created: 1, failed: 0 });
    const { naturalKeyHash } = (await m.row('right.txt'))!;
    expect(await m.ledger.recordReportedDeletion(TENANT, MAPPING, 'file', naturalKeyHash)).toBe(true);
    expect(await m.ledger.applyDeletion(TENANT, MAPPING, 'file', naturalKeyHash)).toBe(true);
    m.there.loses('right.txt');
    old.file('plan', 'right.txt', 'photos', 'a plan');
    for (const _again of [1, 2]) expect(await m.pass(true)).toMatchObject(NOTHING);
    expect(m.there.holds()).toEqual(copied);
  });

  it('one that was not copied, for the new account had a file of that name, arrives once it gets another name', async () => {
    const old = new Tree();
    old.file('letter', 'letter.txt', undefined, 'Dear Jan');
    const m = migration(() => readFrom(old));
    m.there.has('letter.txt', 'a letter of their own');
    expect(await m.pass()).toMatchObject({ created: 0, adopted: 1 });
    await m.pass(true);
    old.file('letter', 'letter to Jan.txt', undefined, 'Dear Jan');
    expect(await m.pass(true)).toMatchObject({ created: 1, failed: 0 });
    expect(await m.pass(true)).toMatchObject(NOTHING);
    expect(m.there.holds()).toEqual({ 'letter.txt': 'a letter of their own', 'letter to Jan.txt': 'Dear Jan' });
  });

  it('one that was left behind stays behind, and one that could not be copied yet arrives where it is now', async () => {
    const { old, m, copied } = await switched();
    old.file('plan', 'plan.txt', undefined, 'a plan');
    old.file('list', 'list.txt', undefined, 'a list');
    m.refuses.add('plan.txt').add('list.txt');
    expect(await m.pass(true)).toMatchObject({ created: 0, failed: 2 });
    await m.answers('plan.txt', 'accept');
    old.file('plan', 'the plan.txt', undefined, 'a plan');
    old.file('list', 'the list.txt', undefined, 'a list');
    expect(await m.pass(true)).toMatchObject({ created: 1, failed: 0, leftBehind: 1 });
    expect(await m.pass(true)).toMatchObject({ ...NOTHING, leftBehind: 1 });
    expect(m.there.holds()).toEqual({ ...copied, 'the list.txt': 'a list' });
    // Nobody is asked about its old name any more, and it goes on by its number.
    expect(await m.notCopied()).toEqual([]);
    old.file('list', 'my list.txt', undefined, 'a list');
    expect(await m.pass(true)).toMatchObject({ ...NOTHING, leftBehind: 1 });
  });

  it('a folder whose name a file has there is left out while something in it is new, and none of its files is tried', async () => {
    const { old, m, copied } = await switched();
    old.folder('letters', 'letter.txt');
    if (_name === 'Google Drive') {
      // Only there can a file and a folder have one name. Its reader sees to it (0042 T13).
      old.goes('letters');
      return;
    }
    old.goes('letter');
    expect((await m.pass(true)).unreadCollections ?? [], 'nothing is in it').toEqual([]);
    old.file('first', 'first.txt', 'letters', 'new');
    old.file('second', 'second.txt', 'letters', 'new too');
    for (const _again of [1, 2]) {
      const said = await m.pass(true);
      expect(said).toMatchObject(NOTHING);
      expect(said.unreadCollections?.map(({ error }) => error)).toEqual([expect.stringContaining('a file has that name in the new account')]);
    }
    expect(m.there.holds()).toEqual(copied);
    m.there.loses('letter.txt');
    expect(await m.pass(true)).toMatchObject({ created: 2, failed: 0 });
  });

  it('a new file under the name that one had which moved: told, for the copy there is the other one’s', async () => {
    const { old, m, copied } = await switched();
    old.folder('away', 'Old');
    old.file('letter', 'letter.txt', 'away', 'Dear Jan');
    await m.pass(true);
    // And in one go with that: the first one moves on, before anybody looked.
    old.file('letter', 'letter to Jan.txt', 'away', 'Dear Jan');
    old.file('other', 'letter.txt', undefined, 'Dear Piet');
    expect(await m.pass(true)).toMatchObject({ created: 0, failed: 1 });
    expect(await m.pass(true)).toMatchObject({ created: 0, needsDecision: 1 });
    expect(await m.notCopied()).toEqual([
      '“letter.txt” was not copied. In the new account that name belongs to the copy of “Old/letter to Jan.txt”, which was made before that file ' +
        'was moved. Give this file another name in the old account, or that copy another name in the new one, and try again. Or leave this one behind.',
    ]);
    expect(m.there.holds()).toEqual(copied);

    // Its owner gives that copy another name, and says so.
    m.there.loses('letter.txt');
    m.there.has('letter to Jan.txt', 'Dear Jan');
    await m.answers('letter.txt', 'retry');
    expect(await m.pass(true)).toMatchObject({ created: 1, failed: 0 });
    expect(m.there.holds()).toEqual({ ...copied, 'letter.txt': 'Dear Piet', 'letter to Jan.txt': 'Dear Jan' });
    expect(await m.pass(true)).toMatchObject(NOTHING);
  });

  it('and by the name that the other one has now, also where that changes in the same pass', async () => {
    const { old, m } = await switched();
    // Listed in this order: where the other one was last, where its copy stands, and where it is now.
    old.folder('a', 'A');
    old.folder('b', 'B');
    old.folder('c', 'C');
    old.file('list', 'list.txt', 'b', 'a list');
    expect(await m.pass(true)).toMatchObject({ created: 1 });
    old.file('list', 'list.txt', 'a', 'a list');
    await m.pass(true);
    old.file('list', 'list.txt', 'c', 'a list');
    old.file('other', 'list.txt', 'b', 'another list');
    await m.pass(true);
    expect(await m.notCopied()).toEqual([expect.stringMatching(/^“B\/list\.txt” was not copied\. .* the copy of “C\/list\.txt”/)]);
  });

  it('the old one put away and a new one in its place, in one go: the same', async () => {
    const { old, m, copied } = await switched();
    old.folder('away', 'Old');
    old.file('letter', 'letter.txt', 'away', 'Dear Jan');
    old.file('other', 'letter.txt', undefined, 'Dear Piet');
    expect(await m.pass(true)).toMatchObject({ created: 0, updated: 0, failed: 1 });
    expect(await m.notCopied()).toEqual([expect.stringMatching(/^“letter\.txt” was not copied\. .* the copy of “Old\/letter\.txt”/)]);
    expect(m.there.holds()).toEqual(copied);
    expect(m.there.folders()).toEqual(['Photos']);
  });

  it('a new file under the name that one had which moved and was then deleted: told too, for it is another file', async () => {
    const { old, m, copied } = await switched();
    old.file('letter', 'letter to Jan.txt', undefined, 'Dear Jan');
    await m.pass(true);
    old.goes('letter');
    old.file('other', 'letter.txt', undefined, 'Dear Piet');
    expect(await m.pass(true)).toMatchObject({ created: 0, failed: 1 });
    expect(await m.notCopied()).toEqual([expect.stringContaining('that name belongs to the copy of “letter to Jan.txt”')]);
    expect(m.there.holds()).toEqual(copied);
  });

  it('one that had moved before the switch too has two copies, and gets no third', async () => {
    const { old, m, copied } = await switched();
    old.folder('away', 'Old');
    old.file('letter', 'letter.txt', 'away', 'Dear Jan');
    expect(await m.pass()).toMatchObject({ created: 1, moved: 1 });
    const asks = async () => (await m.ledger.listMoves(TENANT, MAPPING)).map(({ naturalKeyHash, from, to, acknowledgedAt }) => ({ naturalKeyHash, from, to, acknowledgedAt }));
    const asked = await asks();
    expect(asked).toHaveLength(1);
    old.file('letter', 'letter to Jan.txt', undefined, 'Dear Jan');
    for (const _again of [1, 2]) expect(await m.pass(true)).toMatchObject(NOTHING);
    expect(m.there.holds()).toEqual({ ...copied, 'Old/letter.txt': 'Dear Jan' });
    // What was asked about the first one stays asked, as it was.
    expect(await asks()).toEqual(asked);
  });

  it('one whose old copy was removed when it moved, before the switch, is not taken for one that its owner had removed', async () => {
    const { old, m } = await switched();
    // Another file with the same words takes its place in the old account, and its old copy is removed.
    old.goes('letter');
    old.folder('away', 'Old');
    old.file('twin', 'letter.txt', 'away', 'Dear Jan');
    expect(await m.pass()).toMatchObject({ created: 1, moved: 1 });
    expect(await m.removeTheOldCopyOf('letter.txt')).toMatchObject({ ok: true });
    expect(Object.keys(m.there.holds())).toEqual(['Old/letter.txt', 'Photos/beach.jpg', 'Photos/sea.jpg']);
    // Then it comes back from the bin there, under a name of its own.
    old.file('letter', 'letter to Jan.txt', undefined, 'Dear Jan');
    expect(await m.pass(true)).toMatchObject({ created: 1, reappearedAfterRemoval: 0 });
    expect(Object.keys(m.there.holds())).toContain('letter to Jan.txt');
    expect(await m.row('letter to Jan.txt')).toMatchObject({ status: 'copied' });
    expect(await m.pass(true)).toMatchObject(NOTHING);
  });

  it('one that gets the name of a file that could not be copied and is gone keeps its one copy', async () => {
    const { old, m, copied } = await switched();
    old.file('plan', 'plan.txt', undefined, 'a plan');
    m.refuses.add('plan.txt');
    expect(await m.pass()).toMatchObject({ created: 0, failed: 1 });
    old.goes('plan');
    for (const _again of [1, 2, 3]) await m.pass();
    expect(await m.notCopied()).toEqual([]);
    m.refuses.clear();
    old.file('letter', 'plan.txt', undefined, 'Dear Jan');
    for (const _again of [1, 2]) expect(await m.pass(true)).toMatchObject(NOTHING);
    expect(m.there.holds()).toEqual(copied);
  });

  it('before the switch it is copied where it went, and told as moved, as it was', async () => {
    const { old, m, copied } = await switched();
    old.folder('away', 'Old');
    old.folder('empty', 'Empty');
    old.file('letter', 'letter.txt', 'away', 'Dear Jan');
    expect(await m.pass()).toMatchObject({ created: 1, moved: 1 });
    expect(m.there.holds()).toEqual({ ...copied, 'Old/letter.txt': 'Dear Jan' });
    expect(m.there.folders()).toEqual(['Empty', 'Old', 'Photos']);
  });
});

it('a Google document that is asked for in another format after the switch comes in it, as before', async () => {
  const drive = new ADrive({ id: 'doc', name: 'Minutes', mimeType: DOCUMENT, content: 'x', createdTime: '2026-11-01T00:00:00.000Z', modifiedTime: '2026-12-01T00:00:00.000Z' });
  let nativeFilePolicy: 'export-office' | 'export-pdf' = 'export-office';
  const m = migration(() => new GoogleDriveSource(drive.transport, { baseUrl: 'https://drive.test/v3', nativeFilePolicy }));
  await m.pass();
  nativeFilePolicy = 'export-pdf';
  expect(await m.pass(true)).toMatchObject({ created: 1, failed: 0 });
  expect(Object.keys(m.there.holds())).toEqual(['Minutes.docx', 'Minutes.pdf']);
});

it('a file server gives a file no number, so there it is copied once more, as before', async () => {
  let now: Record<string, string> = { 'letter.txt': 'Dear Jan' };
  const folderOf = (path: string) => path.split('/').slice(0, -1).join('/');
  const source = {
    listFolders: async () => [...new Set(['', ...Object.keys(now).map(folderOf)])].map((path) => ({ path })),
    listSince: async ({ path: folder }: { path: string }) => ({
      items: Object.keys(now)
        .filter((path) => folderOf(path) === folder)
        .map((path) => ({ item: { path, name: path.split('/').at(-1)!, isDirectory: false, size: now[path]!.length, etag: 'v1', sourceRef: `/dav/${path}` } })),
      nextCursor: { value: 'x' },
    }),
    fetch: async (item: RawFileItem['item']) => ({ item, content: new TextEncoder().encode(now[item.path]) }),
  } as unknown as FileSource;
  const m = migration(() => source);
  await m.pass();
  now = { 'Old/letter.txt': 'Dear Jan' };
  expect(await m.pass(true)).toMatchObject({ created: 1, failed: 0 });
  expect(m.there.holds()).toEqual({ 'letter.txt': 'Dear Jan', 'Old/letter.txt': 'Dear Jan' });
});

it('a photo that an export has in two albums is two files, and both come after the switch as well', async () => {
  const bytes = new TextEncoder().encode('a beach');
  const inAlbums = (...placeIn: string[]) => ({ path: 'beach.jpg', contentHash: 'hash of a beach', sizeBytes: bytes.length, placeIn, metadata: {}, kind: 'photo' });
  let photo = inAlbums('Summer', 'Best of');
  const reader = { provider: 'google-takeout', open: async () => ({}), items: async function* () { yield photo; }, content: async () => bytes } as unknown as ArchiveReader;
  const m = migration(() => new ArchiveFileSource(reader, { provider: 'google-takeout', path: '/x' } as never));
  const photos = () => Object.keys(m.there.holds()).filter((path) => path.endsWith('.jpg'));
  await m.pass(true);
  expect(photos()).toEqual(['Best of/beach.jpg', 'Summer/beach.jpg']);
  photo = inAlbums('Summer', 'Best of', 'Sea');
  await m.pass(true);
  expect(photos()).toEqual(['Best of/beach.jpg', 'Sea/beach.jpg', 'Summer/beach.jpg']);
});

it('a mail folder that somebody makes after the switch is made for a new mail, and not for what was put into it', async () => {
  const letter = (id: string) => ({ messageId: id, rfc822: `Message-ID: ${id}\r\nSubject: x\r\n\r\nbody` });
  const source = new MemorySource();
  const target = new MemoryTarget();
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const pass = (switched = false) =>
    runShadowPass({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: !switched, stillTheAuthority: async () => !switched });
  source.add({ folderPath: 'INBOX', ...letter('<a@example.org>') });
  await pass();
  source.expunge('<a@example.org>', 'INBOX');
  source.add({ folderPath: 'Put away', ...letter('<a@example.org>') });
  await pass(true);
  await pass(true);
  expect(target.mailboxNames()).toEqual(['INBOX']);
  source.add({ folderPath: 'Put away', ...letter('<b@example.org>') });
  expect(await pass(true)).toMatchObject({ created: 1 });
  expect([...target.mailboxNames()].sort()).toEqual(['INBOX', 'Put away']);
});
