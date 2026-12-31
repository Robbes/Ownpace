// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The Dropbox source, against a fake transport (workplan 0055). What these
 * hold, in order of what it would cost a customer if wrong:
 *
 *  1. The natural key is the DISPLAY path relative to the configured root —
 *     the same tree lands the same way whichever root carried it.
 *  2. The listing never carries bytes; `fetch` addresses by Dropbox's own id
 *     (stable across renames) via the header-argument download endpoint.
 *  3. Pagination (`has_more`/continue) is followed to the end — a partial
 *     listing read as the folder would count every unread file as absent.
 *  4. `removed` is never populated; the tombstone read below is the bin
 *     (`trashed`-class) evidence instead.
 */

import { describe, it, expect } from 'vitest';
import { DropboxFileSource } from './dropbox-file-source.ts';
import type { DropboxTransport } from './dropbox-file-source.types.ts';

const API = 'https://api.test/2';
const CONTENT = 'https://content.test/2';

/**
 * Served BY CURSOR, not by call count — the continue endpoint is one URL, so
 * the cursor in the BODY is the only address there is.
 *
 * Workplans 0058 and 0059 both found connectors certified healthy by mocks
 * answering what no server could: one invented a response field, the other
 * returned page two for a repeat of the identical request. A call-counting
 * fake here would pass whether or not `listAll` fed each page's cursor into
 * the next continue — which is the entire mechanism. So a continue carrying
 * cursor `c1` gets page 1, and one that reuses a stale cursor gets the page it
 * asked for, looping exactly as the real API would.
 */
function fakeDropbox(pages: Record<string, unknown[]>, bytes?: Uint8Array) {
  const calls: Array<{ url: string; body?: string; headers: Record<string, string> }> = [];
  let sharingCount = 0;
  const transport: DropboxTransport = async (url, init) => {
    calls.push({ url, headers: { ...init.headers }, ...(init.body ? { body: init.body } : {}) });
    const respond = (payload: unknown) => ({
      ok: true,
      status: 200,
      json: async () => payload,
      arrayBuffer: async () => (bytes ?? new Uint8Array()).buffer as ArrayBuffer,
      text: async () => '',
    });
    if (url.includes('/files/download')) return respond({});
    if (url.includes('/sharing/list_folders/continue')) {
      const queue = pages['sharing'] ?? [];
      return respond(queue[++sharingCount] ?? { entries: [] });
    }
    if (url.includes('/sharing/list_folders')) {
      const queue = pages['sharing'] ?? [];
      return respond(queue[0] ?? { entries: [] });
    }
    if (url.includes('/users/get_space_usage')) {
      return respond(
        (pages['space'] ?? [])[0] ?? { used: 0, allocation: { '.tag': 'individual', allocated: 0 } },
      );
    }
    if (url.includes('list_folder/continue')) {
      // `c1` → page 1 of the continue queue. A stale or missing cursor
      // therefore re-reads a page it has already had, which is a loop.
      const arg = JSON.parse(init.body ?? '{}') as { cursor?: string };
      const index = Number(String(arg.cursor ?? 'c1').replace(/^c/, '')) - 1;
      const queue = pages['continue'] ?? [];
      return respond(
        queue[Number.isNaN(index) ? 0 : index] ?? { entries: [], cursor: 'c', has_more: false },
      );
    }
    const arg = JSON.parse(init.body ?? '{}') as { path: string };
    const first = pages[arg.path] ?? [{ entries: [], cursor: 'c', has_more: false }];
    return respond(first[0]);
  };
  return { transport, calls };
}

const FILE = (path: string, over: Record<string, unknown> = {}) => ({
  '.tag': 'file',
  id: `id:${path}`,
  name: path.split('/').pop(),
  path_display: path,
  size: 42,
  server_modified: '2026-08-01T10:00:00Z',
  content_hash: `hash-${path}`,
  ...over,
});

describe('the natural key', () => {
  it('is the display path RELATIVE to the configured root', async () => {
    const { transport } = fakeDropbox({
      '/Team/Docs': [
        { entries: [FILE('/Team/Docs/plan.pdf')], cursor: 'c', has_more: false },
      ],
    });
    const source = new DropboxFileSource(transport, {
      apiBaseUrl: API,
      contentBaseUrl: CONTENT,
      rootPath: 'Team', // normalised to '/Team'
    });

    const { items } = await source.listSince({ path: 'Docs' });

    expect(items).toHaveLength(1);
    expect(items[0]!.item.path).toBe('Docs/plan.pdf');
    expect(items[0]!.item.contentHash).toBe('hash-/Team/Docs/plan.pdf');
    expect(items[0]!.item.sourceRef).toBe('id:/Team/Docs/plan.pdf');
    expect(items[0]!.content, 'the listing must not carry bytes').toBeUndefined();
  });

  it('listKeys answers from the same listing listSince just made — consume once', async () => {
    const { transport, calls } = fakeDropbox({
      '': [{ entries: [FILE('/a.txt')], cursor: 'c', has_more: false }],
    });
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    await source.listSince({ path: '' });
    const listCallsBefore = calls.length;
    expect(await source.listKeys({ path: '' })).toEqual(['a.txt']);
    expect(calls.length, 'the memo answered — no second listing').toBe(listCallsBefore);
  });
});

describe('a file listed without its path or its id', () => {
  it('is handed over for the pass to record, not left out', async () => {
    // Without a path it has no key, and without an id nothing can fetch it.
    const { transport } = fakeDropbox({
      '': [
        {
          entries: [FILE('/a.txt'), FILE('/b.txt', { path_display: undefined }), FILE('/c.txt', { id: undefined })],
          cursor: 'c',
          has_more: false,
        },
      ],
    });
    const listed = await new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT }).listSince({ path: '' });
    expect(listed.items.map((i) => i.item.path)).toEqual(['a.txt']);
    expect(listed.unreadable).toBe(2);
    expect(listed.unreadableItems).toEqual([
      { ref: 'id:/b.txt', name: 'b.txt', error: expect.any(Error) },
      { ref: '/c.txt', name: 'c.txt', error: expect.any(Error) },
    ]);
  });
});

describe('the version an edit is detected by', () => {
  it('is Dropbox\'s content hash, and the server\'s last change only without one', async () => {
    // Absent until 2026-09-22 — while the header above already promised that
    // "changed ones are updated". They were not: with no version, a known file
    // was skipped on every pass.
    const { transport } = fakeDropbox({
      '': [
        {
          entries: [FILE('/a.txt'), FILE('/b.txt', { content_hash: undefined })],
          cursor: 'c',
          has_more: false,
        },
      ],
    });
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    const { items } = await source.listSince({ path: '' });

    expect(items.map((i) => i.item.etag)).toEqual([
      'hash:hash-/a.txt',
      'modified:2026-08-01T10:00:00Z',
    ]);
  });
});

describe('the date a copy is given', () => {
  it("is the file's own, which Dropbox keeps beside the moment it was put there", async () => {
    const { transport } = fakeDropbox({
      '': [{ entries: [FILE('/a.jpg', { client_modified: '2009-07-14T12:00:00Z' }), FILE('/b.jpg')], cursor: 'c', has_more: false }],
    });
    const { items } = await new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT }).listSince({ path: '' });

    expect(items.map((i) => i.item.contentModifiedAt)).toEqual(['2009-07-14T12:00:00Z', undefined]);
    // An edit and a window still go by the server's.
    expect(items.map((i) => i.item.modifiedAt)).toEqual(['2026-08-01T10:00:00Z', '2026-08-01T10:00:00Z']);
  });
});

describe('pagination', () => {
  it('follows has_more to the end — a partial listing is never the folder', async () => {
    const { transport, calls } = fakeDropbox({
      '': [{ entries: [FILE('/one.txt')], cursor: 'c1', has_more: true }],
      continue: [
        { entries: [FILE('/two.txt')], cursor: 'c2', has_more: true },
        { entries: [FILE('/three.txt')], cursor: 'c3', has_more: false },
      ],
    });
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    const { items } = await source.listSince({ path: '' });

    expect(items.map((i) => i.item.path)).toEqual(['one.txt', 'two.txt', 'three.txt']);
    // Each continue must carry the cursor the PREVIOUS page answered. The fake
    // serves by it, so reusing a stale one would re-read a page forever —
    // asserted because a call-counting fake passes either way (0058/0059).
    expect(JSON.parse(calls[1]!.body!).cursor).toBe('c1');
    expect(JSON.parse(calls[2]!.body!).cursor).toBe('c2');
  });
});

describe('listFolders', () => {
  it('walks ONE recursive listing and keeps only folders, root included', async () => {
    const { transport, calls } = fakeDropbox({
      '': [
        {
          entries: [
            { '.tag': 'folder', id: 'id:d', name: 'Docs', path_display: '/Docs' },
            FILE('/Docs/x.txt'),
            { '.tag': 'folder', id: 'id:d2', name: 'Old', path_display: '/Docs/Old' },
          ],
          cursor: 'c',
          has_more: false,
        },
      ],
    });
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    const folders = await source.listFolders();

    expect(folders.map((f) => f.path)).toEqual(['', 'Docs', 'Docs/Old']);
    expect(JSON.parse(calls[0]!.body!)).toMatchObject({ recursive: true });
  });
});

describe('listTopLevelFolders — the probe’s cheap question (2026-09-02)', () => {
  // The owner's whole-Dropbox Test: `listFolders` is one recursive listing of
  // everything under the root, which took longer than the browser waits. A
  // probe asks the top level, non-recursive, and stops at a cap.
  const folder = (n: number) => ({
    '.tag': 'folder',
    id: `id:${n}`,
    name: `F${n}`,
    path_display: `/F${n}`,
  });

  it('asks the top level non-recursively, keeps only folders, root included', async () => {
    const { transport, calls } = fakeDropbox({
      '': [
        {
          entries: [folder(1), FILE('/x.txt'), folder(2)],
          cursor: 'c',
          has_more: false,
        },
      ],
    });
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    const { folders, truncated } = await source.listTopLevelFolders();

    expect(folders.map((f) => f.path)).toEqual(['', 'F1', 'F2']);
    expect(truncated).toBe(false);
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0]!.body!)).toMatchObject({ path: '', recursive: false, limit: 1000 });
  });

  it('stops at its page cap and says the count is a floor, instead of walking on', async () => {
    const page = (n: number, more: boolean) => ({
      entries: [folder(n)],
      cursor: `c${n}`,
      has_more: more,
    });
    const pages = () => ({
      '': [page(1, true)],
      // `c1` → continue index 0, and so on: four pages at the top level.
      continue: [page(2, true), page(3, true), page(4, false)],
    });

    const capped = fakeDropbox(pages());
    const atCap = await new DropboxFileSource(capped.transport, {
      apiBaseUrl: API,
      contentBaseUrl: CONTENT,
    }).listTopLevelFolders(2);
    expect(atCap.folders.map((f) => f.path)).toEqual(['', 'F1', 'F2']);
    expect(atCap.truncated).toBe(true);
    expect(capped.calls).toHaveLength(2);

    // Uncapped by the default, the same top level is four pages and no floor.
    const whole = fakeDropbox(pages());
    const all = await new DropboxFileSource(whole.transport, {
      apiBaseUrl: API,
      contentBaseUrl: CONTENT,
    }).listTopLevelFolders();
    expect(all.folders).toHaveLength(5);
    expect(all.truncated).toBe(false);
    expect(whole.calls).toHaveLength(4);
    // And never recursive: the pass's walk is `listFolders`, not this.
    for (const call of [...capped.calls, ...whole.calls]) {
      expect(JSON.parse(call.body!)).not.toMatchObject({ recursive: true });
    }
  });
});

describe('spaceUsage — how much the Dropbox holds (2026-09-02)', () => {
  it('asks users/get_space_usage with the null argument the endpoint demands, and answers bytes plus the allocation', async () => {
    const { transport, calls } = fakeDropbox({
      space: [{ used: 48_000_000, allocation: { '.tag': 'individual', allocated: 2_000_000_000 } }],
    });
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    await expect(source.spaceUsage()).resolves.toEqual({
      bytes: 48_000_000,
      allocated: 2_000_000_000,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(`${API}/users/get_space_usage`);
    expect(calls[0]!.body).toBe('null');
  });

  it('an answer without a figure is a refusal, never a zero', async () => {
    const { transport } = fakeDropbox({ space: [{ allocation: { '.tag': 'individual' } }] });
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });
    await expect(source.spaceUsage()).rejects.toThrow('without a `used` figure');
  });
});

describe('fetch', () => {
  it("downloads by Dropbox's own id, in the header argument the endpoint demands", async () => {
    const bytes = new TextEncoder().encode('file bytes');
    const { transport, calls } = fakeDropbox({}, bytes);
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    const raw = await source.fetch({
      path: 'Docs/plan.pdf',
      isDirectory: false,
      size: 10,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'id:abc123',
    });

    expect(new TextDecoder().decode(raw.content!)).toBe('file bytes');
    const call = calls[0]!;
    expect(call.url).toBe(`${CONTENT}/files/download`);
    expect(JSON.parse(call.headers['Dropbox-API-Arg']!)).toEqual({ path: 'id:abc123' });
  });

  it('refuses an item with no recorded id instead of guessing by path', async () => {
    const { transport } = fakeDropbox({});
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    await expect(
      source.fetch({
        path: 'x.txt',
        isDirectory: false,
        size: 1,
        modifiedAt: '2026-08-01T10:00:00Z',
        sourceRef: '',
      }),
    ).rejects.toThrow(/No Dropbox file id/);
  });
});

describe('listTrashedPaths — the tombstones (deletion evidence follow-up)', () => {
  it('asks WITH include_deleted and returns only tombstones, root-relative', async () => {
    const { transport, calls } = fakeDropbox({
      '/Team': [
        {
          entries: [
            FILE('/Team/kept.txt'),
            { '.tag': 'deleted', name: 'gone.txt', path_display: '/Team/Docs/gone.txt' },
            { '.tag': 'deleted', name: 'Old', path_display: '/Team/Old' },
          ],
          cursor: 'c',
          has_more: false,
        },
      ],
    });
    const source = new DropboxFileSource(transport, {
      apiBaseUrl: API,
      contentBaseUrl: CONTENT,
      rootPath: '/Team',
    });

    const trashed = (await source.listTrashedPaths()).paths;

    expect(trashed).toEqual(['Docs/gone.txt', 'Old']);
    expect(JSON.parse(calls[0]!.body!)).toMatchObject({ include_deleted: true, recursive: true });
  });

  it('the ordinary listing still never asks for tombstones', async () => {
    const { transport, calls } = fakeDropbox({
      '': [{ entries: [], cursor: 'c', has_more: false }],
    });
    await new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT }).listSince({
      path: '',
    });

    expect(JSON.parse(calls[0]!.body!).include_deleted).toBeUndefined();
  });
});

describe('listSharedFolders — the browse behind rootPath (0049/0051, Dropbox turn)', () => {
  it('pages to the end; only a MOUNTED folder carries the path that goes in rootPath', async () => {
    const { transport, calls } = fakeDropbox({
      sharing: [
        {
          entries: [{ shared_folder_id: '11', name: 'Team Docs', path_lower: '/team docs' }],
          cursor: 'more',
        },
        {
          entries: [{ shared_folder_id: '22', name: 'Unmounted' }],
        },
      ],
    });
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    const folders = await source.listSharedFolders();

    expect(folders).toEqual([
      { id: '11', name: 'Team Docs', path: '/team docs' },
      { id: '22', name: 'Unmounted' },
    ]);
    expect(calls[1]!.url).toBe(`${API}/sharing/list_folders/continue`);
    expect(JSON.parse(calls[1]!.body!)).toEqual({ cursor: 'more' });
  });
});

describe("the 'Dropbox' root alias — the whole account, not a subfolder (2026-09-25)", () => {
  // The web view calls the account root "Dropbox", and the desktop client
  // syncs it under a folder of that name. Typed into rootPath as a literal
  // path it asks the API for a subfolder that does not exist: every listing
  // 409s with path/not_found while the Test button — rooted at '' because
  // the connection config carries no rootPath — passes. The alias must
  // therefore mean the API root, exactly like ''.
  const alias = (rootPath: string) => {
    const seen: string[] = [];
    const transport: DropboxTransport = async (_url, init) => {
      seen.push((JSON.parse(init.body ?? '{}') as { path: string }).path);
      return {
        ok: true,
        status: 200,
        json: async () => ({ entries: [], cursor: 'c', has_more: false }),
        arrayBuffer: async () => new ArrayBuffer(0),
        text: async () => '',
      };
    };
    return { transport, seen, rootPath };
  };

  for (const spelling of ['Dropbox', 'dropbox', '/Dropbox', '/Dropbox/', ' Dropbox ']) {
    it(`"${spelling}" is the account root — the API is asked for ''`, async () => {
      const { transport, seen, rootPath } = alias(spelling);
      const source = new DropboxFileSource(transport, {
        apiBaseUrl: API,
        contentBaseUrl: CONTENT,
        rootPath,
      });
      await source.listSince({ path: '' });
      expect(seen[0]).toBe('');
    });
  }

  it('does NOT alias a real folder named like the account', async () => {
    // A team folder legitimately named "Dropbox stuff" must stay addressable.
    const { transport, seen, rootPath } = alias('/Dropbox stuff');
    const source = new DropboxFileSource(transport, {
      apiBaseUrl: API,
      contentBaseUrl: CONTENT,
      rootPath,
    });
    await source.listSince({ path: '' });
    expect(seen[0]).toBe('/Dropbox stuff');
  });

  it('a 409 on the configured root says the root is the problem, in fixable words', async () => {
    const notFound = {
      '.tag': 'error',
      error: { '.tag': 'path', path: { '.tag': 'not_found' } },
      error_summary: 'path/not_found/',
    };
    const transport: DropboxTransport = async () => ({
      ok: false,
      status: 409,
      json: async () => notFound,
      arrayBuffer: async () => new ArrayBuffer(0),
      text: async () => JSON.stringify(notFound),
    });
    const source = new DropboxFileSource(transport, {
      apiBaseUrl: API,
      contentBaseUrl: CONTENT,
      rootPath: '/Team',
    });
    await expect(source.listSince({ path: '' })).rejects.toThrow(
      /root folder configured.*does not exist.*Leave the root path empty/s,
    );
  });

  it("a 409 on a SUBFOLDER stays Dropbox's own words — no root hint", async () => {
    const notFound = {
      '.tag': 'error',
      error: { '.tag': 'path', path: { '.tag': 'not_found' } },
      error_summary: 'path/not_found/',
    };
    const transport: DropboxTransport = async (_url, init) => {
      const { path } = JSON.parse(init.body ?? '{}') as { path: string };
      if (path === '/Team/Docs')
        return {
          ok: false,
          status: 409,
          json: async () => notFound,
          arrayBuffer: async () => new ArrayBuffer(0),
          text: async () => JSON.stringify(notFound),
        };
      return {
        ok: true,
        status: 200,
        json: async () => ({ entries: [], cursor: 'c', has_more: false }),
        arrayBuffer: async () => new ArrayBuffer(0),
        text: async () => '',
      };
    };
    const source = new DropboxFileSource(transport, {
      apiBaseUrl: API,
      contentBaseUrl: CONTENT,
      rootPath: '/Team',
    });
    const message = await source.listSince({ path: 'Docs' }).then(
      () => '',
      (e: unknown) => String(e),
    );
    expect(message).toContain('409');
    expect(message, 'a deleted subfolder is not a mis-rooting').not.toContain(
      'root folder configured',
    );
  });
});

/**
 * WORKPLAN 0170 §4.2: a listing under a window. `list_folder` has no date
 * filter, so the source lists whole and hands an older file back as
 * `unmarked`; and the `listKeys` memo never holds a windowed listing, which is
 * not the folder's key set (`ListOptions`).
 */
describe('a listing under a window (workplan 0170)', () => {
  const SINCE = new Date('2026-08-26T00:00:00Z');
  const folder = () =>
    fakeDropbox({
      '': [
        {
          entries: [
            FILE('/old.txt', { server_modified: '2025-01-01T10:00:00Z' }),
            FILE('/new.txt', { server_modified: '2026-11-01T10:00:00Z' }),
          ],
          cursor: 'c',
          has_more: false,
        },
      ],
    });

  it('without `since` lists every file, as it always did, and sets nothing aside', async () => {
    const { transport } = folder();
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    const listed = await source.listSince({ path: '' });

    expect(listed.items.map((i) => i.item.path)).toEqual(['old.txt', 'new.txt']);
    expect(listed.unmarked).toBeUndefined();
  });

  it('with `since` keeps the window and hands the older file back as `unmarked`', async () => {
    const { transport } = folder();
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    const listed = await source.listSince({ path: '' }, undefined, { since: SINCE });

    expect(listed.items.map((i) => i.item.path)).toEqual(['new.txt']);
    expect(listed.unmarked?.map((i) => i.item.path)).toEqual(['old.txt']);
  });

  it('a windowed listing is never the memo `listKeys` answers from: the older file is still a key', async () => {
    const { transport, calls } = folder();
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    // A full listing first, whose memo the windowed one must clear, not leave.
    await source.listSince({ path: '' });
    await source.listSince({ path: '' }, undefined, { since: SINCE });
    const before = calls.length;

    expect(await source.listKeys({ path: '' })).toEqual(['old.txt', 'new.txt']);
    expect(calls.length, 'listKeys listed for itself').toBeGreaterThan(before);
  });

  it('the cursor claims nothing: read back without a window, the older file is listed', async () => {
    const { transport } = folder();
    const source = new DropboxFileSource(transport, { apiBaseUrl: API, contentBaseUrl: CONTENT });

    const { nextCursor } = await source.listSince({ path: '' }, undefined, { since: SINCE });
    const after = await source.listSince({ path: '' }, nextCursor);

    expect(after.items.map((i) => i.item.path)).toEqual(['old.txt', 'new.txt']);
  });
});
