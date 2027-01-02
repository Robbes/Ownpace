// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The Google Drive source, against a fake transport (workplan 0042, first slice).
 *
 * No network. The connector's one seam is a function, so a test can be a literal
 * — the same shape `smtpTransport` uses for its settings.
 *
 * What these hold, in order of what they would cost a customer if wrong:
 *  1. A Google Doc is NOT silently skipped and NOT silently exported.
 *  2. A trashed file is not migrated (copying somebody's bin is not a migration).
 *  3. `removed` is never populated — the field that becomes destructive evidence.
 *  4. The listing carries no bytes (the memory property `ports.ts` records).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { classifyFailure, fileSharingLine, isDecisionError } from '@openmig/shared';
import { GoogleDriveSource, NativeFileRefused, isNativeEditorFile } from './google-drive-source.ts';
import { DRIVE_FOLDER, FakeDrive, reader } from './__testing__/drive-fake.ts';
import type { DriveTransport } from './google-drive-source.types.ts';

const BASE = 'https://drive.test/v3';

interface Call {
  readonly url: string;
}

const FOLDER = 'application/vnd.google-apps.folder';
/** The question for a folder's folders. Drive answers it with those alone, never with a file. */
const asksForFolders = (url: string): boolean => url.includes(encodeURIComponent(`mimeType='${FOLDER}'`));

/** A transport that answers from a table, and records what was asked. */
function fakeDrive(routes: Record<string, unknown>, bytes?: Uint8Array) {
  const calls: Call[] = [];
  const transport: DriveTransport = async (url) => {
    calls.push({ url });
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (asksForFolders(url)) {
      const said = (key === undefined ? { files: [] } : routes[key]) as { files?: ReadonlyArray<{ mimeType?: string }> };
      const folders = { ...said, files: (said.files ?? []).filter((one) => one.mimeType === FOLDER) };
      return { ok: true, status: 200, json: async () => folders, arrayBuffer: async () => new ArrayBuffer(0), text: async () => '' };
    }
    if (key === undefined) {
      return {
        ok: false,
        status: 404,
        json: async () => ({}),
        arrayBuffer: async () => new ArrayBuffer(0),
        text: async () => `no fake route for ${url}`,
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => routes[key],
      arrayBuffer: async () => (bytes ?? new Uint8Array()).buffer as ArrayBuffer,
      text: async () => '',
    };
  };
  return { transport, calls };
}

const BINARY = {
  id: 'file-1',
  name: 'report.pdf',
  mimeType: 'application/pdf',
  size: '2048',
  md5Checksum: 'abc123',
  modifiedTime: '2026-08-01T10:00:00Z',
};

const NATIVE_DOC = {
  id: 'doc-1',
  name: 'Notes',
  mimeType: 'application/vnd.google-apps.document',
  modifiedTime: '2026-08-01T10:00:00Z',
};

describe('isNativeEditorFile', () => {
  it('recognises Docs, Sheets and Slides but NOT folders', () => {
    // A folder shares the vnd.google-apps prefix and is emphatically not a
    // native editor file; treating it as one would refuse every folder.
    expect(isNativeEditorFile('application/vnd.google-apps.document')).toBe(true);
    expect(isNativeEditorFile('application/vnd.google-apps.spreadsheet')).toBe(true);
    expect(isNativeEditorFile('application/vnd.google-apps.folder')).toBe(false);
    expect(isNativeEditorFile('application/pdf')).toBe(false);
  });
});

describe('listSince', () => {
  it('lists a folder METADATA ONLY — no bytes', async () => {
    // The property ports.ts records WebDAV having broken: content in the listing
    // makes every download serial and holds a whole folder in memory at once.
    const { transport } = fakeDrive({ '/files?q=': { files: [BINARY] } });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const { items } = await source.listSince({ path: '' });

    expect(items).toHaveLength(1);
    expect(items[0]!.content, 'the listing must not carry bytes').toBeUndefined();
    expect(items[0]!.item.path).toBe('report.pdf');
    expect(items[0]!.item.sourceRef).toBe('file-1');
  });

  it('asks Drive to exclude trashed files', async () => {
    // Copying somebody's bin into their new system is not a migration, and the
    // filter has to be in the QUERY — filtering after the fact still pages
    // through every trashed file.
    const { transport, calls } = fakeDrive({ '/files?q=': { files: [] } });
    await new GoogleDriveSource(transport, { baseUrl: BASE }).listSince({ path: '' });

    expect(decodeURIComponent(calls[0]!.url)).toContain('trashed=false');
  });

  it('NEVER reports removals', async () => {
    // The most dangerous field in this connector's reach. Drive sets `removed`
    // for losing access and for scope changes, and resolveReportedRemovals
    // treats it as the one place a deletion is KNOWN — feeding ADR-0024's
    // destructive apply. This slice populates nothing.
    const { transport } = fakeDrive({ '/files?q=': { files: [BINARY] } });
    const result = await new GoogleDriveSource(transport, { baseUrl: BASE }).listSince({ path: '' });

    expect((result as { removed?: readonly string[] }).removed).toBeUndefined();
  });

  it('derives a path from the folder it was asked about', async () => {
    // A Drive file has no path — only an id and a name — so the path the ledger
    // keys on is COMPOSED here. This drives the two-step it takes: resolve the
    // folder name to an id, then list that id's children.
    //
    // The fake answers the two queries differently, which is the point: a
    // folders-only query carries `mimeType='...folder'` and a files query
    // carries `mimeType!=`.
    const transport: DriveTransport = async (url) => {
      const decoded = decodeURIComponent(url);
      const foldersQuery = decoded.includes("mimeType='application/vnd.google-apps.folder'");
      return {
        ok: true,
        status: 200,
        json: async () =>
          foldersQuery
            ? { files: [{ id: 'folder-9', name: 'Invoices', mimeType: 'application/vnd.google-apps.folder' }] }
            : { files: [BINARY] },
        arrayBuffer: async () => new ArrayBuffer(0),
        text: async () => '',
      };
    };

    const source = new GoogleDriveSource(transport, { baseUrl: BASE, rootFolderId: 'root' });
    const { items } = await source.listSince({ path: 'Invoices' });

    expect(items[0]!.item.path).toBe('Invoices/report.pdf');
  });
});

describe('fetch — native editor files', () => {
  it('REFUSES a Google Doc by default, naming why', async () => {
    // Not skipped (which would report "migrated" for a file nobody copied) and
    // not silently exported (which is lossy). Thrown per item, so the rest of
    // the folder still migrates.
    const { transport } = fakeDrive({ '/files/doc-1?fields=': NATIVE_DOC });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const item = {
      path: 'Notes',
      isDirectory: false,
      size: 0,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'doc-1',
    };

    await expect(source.fetch(item)).rejects.toThrow(NativeFileRefused);
    await expect(source.fetch(item)).rejects.toThrow(/has no file to copy/);
    // "Naming why" means naming the setting a person can change — by the
    // screen it lives on, now that it has one, rather than its config key.
    await expect(source.fetch(item)).rejects.toThrow(/Export format for Google files/);
  });

  it('exports a Google Doc when the owner chose an export policy', async () => {
    // T0 Q3: the owner chooses per migration. When they have, the refusal must
    // get out of the way — and the request must go to /export, not /alt=media,
    // which returns 403 for a native file.
    const bytes = new Uint8Array([1, 2, 3]);
    const { transport, calls } = fakeDrive(
      { '/files/doc-1?fields=': NATIVE_DOC, '/export': {} },
      bytes,
    );
    const source = new GoogleDriveSource(transport, {
      baseUrl: BASE,
      nativeFilePolicy: 'export-office',
    });

    const out = await source.fetch({
      path: 'Notes',
      isDirectory: false,
      size: 0,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'doc-1',
    });

    expect(out.content).toEqual(bytes);
    const exportCall = calls.find((c) => c.url.includes('/export'));
    expect(exportCall, 'a native file must be exported, never downloaded').toBeDefined();
    expect(decodeURIComponent(exportCall!.url)).toContain('wordprocessingml');
  });

  it('EXPORTS a Google Slide under export-office, though no two draws agree', async () => {
    // 0042 T3, measured 2026-09-16: a `.pptx` from `files.export` changes five
    // members' content between draws, so the container hash does not settle it.
    // It was refused from then until 2026-09-23, because copying it made every
    // later pass see a change nobody made. A rewrite follows Drive's modified
    // time since #1083, so that cannot happen, and the refusal went (ADR-0046,
    // amended; `a-deck-copied-once-not-nightly` in core proves it end to end).
    const slide = {
      id: 'slide-1',
      name: 'Kickoff',
      mimeType: 'application/vnd.google-apps.presentation',
      modifiedTime: '2026-08-01T10:00:00Z',
    };
    const { transport, calls } = fakeDrive({ '/files/slide-1?fields=': slide, '/export': {} });
    const source = new GoogleDriveSource(transport, {
      baseUrl: BASE,
      nativeFilePolicy: 'export-office',
    });

    const item = {
      path: 'Kickoff',
      isDirectory: false,
      size: 0,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'slide-1',
    };
    const out = await source.fetch(item);
    expect(out.content).toBeDefined();
    expect(
      calls.some((c) => c.url.includes('/export') && decodeURIComponent(c.url).includes('presentationml')),
      'the deck was not exported as a .pptx',
    ).toBe(true);
  });

  it('does NOT refuse a combination nobody has measured — a blank is not a red', async () => {
    // A Drawing under export-office exports as SVG, and nobody has run five
    // draws of it. It is still copied, and the line is drawn there on purpose:
    // refusing on absence of a measurement would turn off a path that was
    // deliberately built (see `a-document-that-arrived-without-its-extension`)
    // and would take `export-pdf` on Sheets and Slides with it — the escape
    // hatch, removed for want of a run nobody has done. `EXPORT_STABILITY`
    // records the blank so somebody can go and fill it; it does not act on it.
    const bytes = new Uint8Array([5, 5]);
    const drawing = {
      id: 'draw-1',
      name: 'Architecture',
      mimeType: 'application/vnd.google-apps.drawing',
      modifiedTime: '2026-08-01T10:00:00Z',
    };
    const { transport } = fakeDrive({ '/files/draw-1?fields=': drawing, '/export': {} }, bytes);
    const source = new GoogleDriveSource(transport, {
      baseUrl: BASE,
      nativeFilePolicy: 'export-office',
    });

    const out = await source.fetch({
      path: 'Architecture',
      isDirectory: false,
      size: 0,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'draw-1',
    });
    expect(out.content).toEqual(bytes);
  });

  it('exports a Google SHEET under export-office — the other measured-stable one', async () => {
    // The Sheet is why this policy survives at all. Measured container-only on
    // the same day the Slide was measured unstable, on the same tenant.
    const bytes = new Uint8Array([7, 7, 7]);
    const sheet = {
      id: 'sheet-1',
      name: 'Budget',
      mimeType: 'application/vnd.google-apps.spreadsheet',
      modifiedTime: '2026-08-01T10:00:00Z',
    };
    const { transport, calls } = fakeDrive(
      { '/files/sheet-1?fields=': sheet, '/export': {} },
      bytes,
    );
    const source = new GoogleDriveSource(transport, {
      baseUrl: BASE,
      nativeFilePolicy: 'export-office',
    });

    const out = await source.fetch({
      path: 'Budget',
      isDirectory: false,
      size: 0,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'sheet-1',
    });

    expect(out.content).toEqual(bytes);
    expect(decodeURIComponent(calls.find((c) => c.url.includes('/export'))!.url)).toContain(
      'spreadsheetml',
    );
  });

  it('EXPORTS a Google Doc under export-odf, by the same reasoning one format earlier', async () => {
    // `settings.xml` genuinely changes between draws (0042 T3). Refused with
    // the Slide from 2026-09-16 to 2026-09-23, and copied again since.
    const { transport, calls } = fakeDrive({ '/files/doc-1?fields=': NATIVE_DOC, '/export': {} });
    const source = new GoogleDriveSource(transport, {
      baseUrl: BASE,
      nativeFilePolicy: 'export-odf',
    });

    const out = await source.fetch({
      path: 'Notes',
      isDirectory: false,
      size: 0,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'doc-1',
    });
    expect(out.content).toBeDefined();
    expect(
      calls.some((c) => decodeURIComponent(c.url).includes('application/vnd.oasis.opendocument.text')),
    ).toBe(true);
  });

  it('downloads an ordinary file rather than exporting it', async () => {
    const bytes = new Uint8Array([9, 9]);
    const { transport, calls } = fakeDrive({ '/files/file-1': BINARY }, bytes);
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const out = await source.fetch({
      path: 'report.pdf',
      isDirectory: false,
      size: 2048,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'file-1',
    });

    expect(out.content).toEqual(bytes);
    expect(calls.some((c) => c.url.includes('alt=media'))).toBe(true);
    expect(calls.some((c) => c.url.includes('/export'))).toBe(false);
  });

  it('reports the size it actually received, not the one it was told', async () => {
    // Drive's `size` is metadata; the bytes are the truth, and contentHash is
    // computed over what is written.
    const bytes = new Uint8Array([1, 2, 3, 4, 5]);
    const { transport } = fakeDrive({ '/files/file-1': BINARY }, bytes);

    const out = await new GoogleDriveSource(transport, { baseUrl: BASE }).fetch({
      path: 'report.pdf',
      isDirectory: false,
      size: 2048,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'file-1',
    });

    expect(out.item.size).toBe(5);
  });

  it('refuses an item carrying no Drive id, rather than guessing', async () => {
    const { transport } = fakeDrive({});
    await expect(
      new GoogleDriveSource(transport, { baseUrl: BASE }).fetch({
        path: 'orphan.txt',
        isDirectory: false,
        size: 1,
        modifiedAt: '2026-08-01T10:00:00Z',
        sourceRef: '',
      }),
    ).rejects.toThrow(/No Drive file id/);
  });
});

describe('errors carry what the other end said', () => {
  it('includes the status and body verbatim (rule 9)', async () => {
    const transport: DriveTransport = async () => ({
      ok: false,
      status: 429,
      json: async () => ({}),
      arrayBuffer: async () => new ArrayBuffer(0),
      text: async () => 'Rate Limit Exceeded',
    });

    await expect(
      new GoogleDriveSource(transport, { baseUrl: BASE }).listSince({ path: '' }),
    ).rejects.toThrow(/429[\s\S]*Rate Limit Exceeded/);
  });
});

describe('listKeys — the complete key set move detection turns on', () => {
  // Route keys, by the query SHAPE the connector sends: `mimeType!=` (encoded
  // `!%3D`) lists files, `mimeType=` lists folders. Substring matching means
  // the more specific files key must be checked against a url that genuinely
  // differs, and these do.
  const ROOT_FOLDERS = `q='root'%20in%20parents%20and%20trashed%3Dfalse%20and%20mimeType%3D`;
  const ROOT_FILES = `q='root'%20in%20parents%20and%20trashed%3Dfalse%20and%20mimeType!%3D`;
  const SUB_FILES = `q='sub-1'%20in%20parents%20and%20trashed%3Dfalse%20and%20mimeType!%3D`;
  const SUBFOLDER = { id: 'sub-1', name: 'a', mimeType: 'application/vnd.google-apps.folder' };

  it('returns EXACTLY the paths listSince lists, native files included', async () => {
    // Parity is the whole contract: the loop hashes both sides into the same
    // natural key, and a composition that differs by so much as a prefix reads
    // an entire folder as absent — which two clean scans later is a corpus of
    // phantom deletions. The Doc matters too: listSince lists it (it fails at
    // fetch, per item), so a key set without it would count it absent.
    const { transport } = fakeDrive({
      [ROOT_FOLDERS]: { files: [SUBFOLDER] },
      [SUB_FILES]: { files: [BINARY, NATIVE_DOC] },
    });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const { items } = await source.listSince({ path: 'a' });
    const keys = await source.listKeys({ path: 'a' });

    expect(keys).toEqual(items.map((i) => i.item.path));
    expect(keys).toEqual(['a/report.pdf', 'a/Notes']);
  });

  it('answers from the listing listSince just made — no second files.list', async () => {
    // The detector must not double the connector's dominant API cost. One
    // files listing per folder per pass, with listKeys reading the memo.
    const { transport, calls } = fakeDrive({ [ROOT_FILES]: { files: [BINARY] } });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    await source.listSince({ path: '' });
    await source.listKeys({ path: '' });

    expect(calls.filter((c) => c.url.includes('mimeType!%3D'))).toHaveLength(1);
  });

  it('lists for itself when nothing was memoised, composing the same prefixed paths', async () => {
    // The degradation path: a changed call order costs one extra request and
    // must NOT cost the prefix — a bare name where a/`name` was recorded is
    // the parity failure above by another route.
    const { transport } = fakeDrive({
      [ROOT_FOLDERS]: { files: [SUBFOLDER] },
      [SUB_FILES]: { files: [BINARY] },
    });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    expect(await source.listKeys({ path: 'a' })).toEqual(['a/report.pdf']);
  });

  it('a consumed memo is GONE — a second listKeys asks Drive, not the cache', async () => {
    // Consume-once is what bounds staleness. Without the clear, any calling
    // pattern other than the loop's strict listSince-then-listKeys pairing
    // could be answered with an old listing — and a stale key set reads a
    // renamed file as still present, which is an absence swallowed silently.
    const routes: Record<string, unknown> = { [ROOT_FILES]: { files: [BINARY] } };
    const { transport } = fakeDrive(routes);
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    await source.listSince({ path: '' });
    await source.listKeys({ path: '' }); // consumes the memo

    routes[ROOT_FILES] = { files: [{ ...BINARY, name: 'renamed.pdf' }] };
    expect(await source.listKeys({ path: '' }), 'fresh, not the cache').toEqual(['renamed.pdf']);
  });

  it('never serves one pass an earlier pass\'s files', async () => {
    // The failure a listing cache invites. The memo is overwritten by every
    // listSince and consumed by every listKeys, so a rename between passes is
    // visible to the second pass's key set.
    const routes: Record<string, unknown> = { [ROOT_FILES]: { files: [BINARY] } };
    const { transport } = fakeDrive(routes);
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    await source.listSince({ path: '' });
    await source.listKeys({ path: '' });

    routes[ROOT_FILES] = { files: [{ ...BINARY, name: 'renamed.pdf' }] };
    await source.listSince({ path: '' });

    expect(await source.listKeys({ path: '' })).toEqual(['renamed.pdf']);
  });
});

describe('shared drives are not silently empty', () => {
  // Without `includeItemsFromAllDrives` + `supportsAllDrives`, a files.list
  // scoped to a shared-drive parent answers 200 WITH AN EMPTY ARRAY — not an
  // error. A rootFolderId naming a shared drive (which the setup docs
  // explicitly support) would then discover zero files and complete every
  // pass clean, having migrated nothing. These pin the parameters onto every
  // call shape the connector makes, so removing one is a red test rather
  // than a customer with an empty migration.

  it('every LISTING asks for shared-drive items', async () => {
    // Folder queries answer empty — a catch-all here feeds listFolders' walk
    // the same child forever, which is an OOM, not a test.
    const { transport, calls } = fakeDrive({
      'mimeType!%3D': { files: [BINARY] },
      'mimeType%3D': { files: [] },
    });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    await source.listFolders();
    await source.listSince({ path: '' });
    await source.listKeys({ path: '' });

    const listings = calls.filter((c) => c.url.includes('/files?q='));
    expect(listings.length).toBeGreaterThan(0);
    for (const c of listings) {
      expect(c.url, 'supportsAllDrives on every listing').toContain('supportsAllDrives=true');
      expect(c.url, 'includeItemsFromAllDrives on every listing').toContain(
        'includeItemsFromAllDrives=true',
      );
    }
  });

  it('the metadata read and the download carry supportsAllDrives — a shared-drive file 404s without it', async () => {
    const { transport, calls } = fakeDrive(
      { '?fields=id,name,mimeType': BINARY, 'alt=media': {} },
      new Uint8Array([1, 2, 3]),
    );
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    await source.fetch({
      path: 'report.pdf',
      isDirectory: false,
      size: 3,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'file-1',
    });

    const meta = calls.find((c) => c.url.includes('?fields=id,name,mimeType'));
    const media = calls.find((c) => c.url.includes('alt=media'));
    expect(meta!.url).toContain('supportsAllDrives=true');
    expect(media!.url).toContain('supportsAllDrives=true');
    // And NOT the listing-only parameter — files.get does not define it.
    expect(media!.url).not.toContain('includeItemsFromAllDrives');
  });

  it('the EXPORT url carries neither — files.export is addressed by id alone', async () => {
    const { transport, calls } = fakeDrive(
      { '?fields=id,name,mimeType': NATIVE_DOC, '/export?mimeType=': {} },
      new Uint8Array([1]),
    );
    const source = new GoogleDriveSource(transport, {
      baseUrl: BASE,
      nativeFilePolicy: 'export-pdf',
    });

    await source.fetch({
      path: 'Notes',
      isDirectory: false,
      size: 0,
      modifiedAt: '2026-08-01T10:00:00Z',
      sourceRef: 'doc-1',
    });

    const exp = calls.find((c) => c.url.includes('/export'));
    expect(exp, 'the export happened').toBeDefined();
    expect(exp!.url).not.toContain('supportsAllDrives');
  });
});

describe('listTrashedPaths — the bin as positive deletion evidence', () => {
  const ROOT_META = '/files/root?fields=id';
  const TRASH_LIST = 'trashed%3Dtrue%20and%20mimeType!%3D';

  it('names the ORIGINAL root-relative path, nested folders walked and cached', async () => {
    const { transport, calls } = fakeDrive({
      [ROOT_META]: { id: 'root-real' },
      [TRASH_LIST]: {
        files: [
          { id: 'f1', name: 'gone.pdf', parents: ['dir-b'] },
          { id: 'f2', name: 'also-gone.pdf', parents: ['dir-b'] },
          { id: 'f3', name: 'top.txt', parents: ['root-real'] },
        ],
      },
      '/files/dir-b?fields=id,name,parents': { id: 'dir-b', name: 'b', parents: ['dir-a'] },
      '/files/dir-a?fields=id,name,parents': { id: 'dir-a', name: 'a', parents: ['root-real'] },
    });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const paths = (await source.listTrashedPaths()).paths;

    expect([...paths].sort()).toEqual(['a/b/also-gone.pdf', 'a/b/gone.pdf', 'top.txt']);
    // The shared ancestry was walked ONCE: two files under dir-b, one lookup.
    expect(calls.filter((c) => c.url.includes('/files/dir-b?')).length).toBe(1);
  });

  it('excludes a file whose chain tops out somewhere other than the migration root', async () => {
    // Another drive, or above a scoped rootFolderId: never in this
    // migration's scope, so its disappearance is not this mapping's to report.
    const { transport } = fakeDrive({
      [TRASH_LIST]: { files: [{ id: 'f1', name: 'other.pdf', parents: ['elsewhere'] }] },
      '/files/elsewhere?fields=id,name,parents': { id: 'elsewhere', name: 'x' }, // no parents
    });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE, rootFolderId: 'scoped-id' });

    expect((await source.listTrashedPaths()).paths).toEqual([]);
  });

  it('skips ONLY the file behind a permanently-deleted ancestor — one orphan cannot silence the bin', async () => {
    const { transport } = fakeDrive({
      [ROOT_META]: { id: 'root-real' },
      [TRASH_LIST]: {
        files: [
          { id: 'f1', name: 'orphan.pdf', parents: ['vanished-dir'] },
          { id: 'f2', name: 'fine.pdf', parents: ['root-real'] },
        ],
      },
      // no route for vanished-dir → 404 → that chain is unresolvable
    });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    expect((await source.listTrashedPaths()).paths).toEqual(['fine.pdf']);
  });

  it('asks with the all-drives parameters and excludes folders in the QUERY', async () => {
    const { transport, calls } = fakeDrive({
      [ROOT_META]: { id: 'root-real' },
      [TRASH_LIST]: { files: [] },
    });
    await new GoogleDriveSource(transport, { baseUrl: BASE }).listTrashedPaths();

    const listing = calls.find((c) => c.url.includes(TRASH_LIST))!;
    expect(listing.url).toContain('supportsAllDrives=true');
    expect(listing.url).toContain('includeItemsFromAllDrives=true');
    expect(decodeURIComponent(listing.url)).toContain("trashed=true and mimeType!=");
  });
});

describe('listOwnedShareGrants (workplan 0029, the Google half)', () => {
  const SHARES_LIST = "q='me'%20in%20owners";
  const sourceOf = (drive: FakeDrive, config: object = {}) => new GoogleDriveSource(drive.transport, { baseUrl: BASE, ...config });
  const grantsOf = async (drive: FakeDrive, config: object = {}) => {
    const listing = await sourceOf(drive, config).listOwnedShareGrants();
    if (listing.kind !== 'listed') throw new Error(listing.reason);
    return listing.grants;
  };
  const sharedWith = reader('x@example.com');

  it('maps Drive permissions to grants: owner row skipped, anyone flagged as a link', async () => {
    const drive = new FakeDrive([
      {
        id: 'f-1',
        name: 'budget.xlsx',
        permissions: [
          { type: 'user', role: 'writer', emailAddress: 'anna@example.nl' },
          { type: 'anyone', role: 'reader', allowFileDiscovery: false },
          { type: 'domain', role: 'commenter', domain: 'example.nl' },
          { type: 'user', role: 'reader', displayName: 'Jan' },
          { type: 'user', emailAddress: 'bea@example.nl' },
        ],
      },
      // Unshared: only the owner can reach it — nothing to act on.
      { id: 'f-2', name: 'private.txt' },
    ]);
    const grants = await grantsOf(drive);
    expect(grants).toHaveLength(5);
    const [person, link, domain, named, unnamed] = grants;
    expect(person).toMatchObject({
      subject: 'drive_item',
      on: 'budget.xlsx',
      role: 'writer',
      grantee: 'anna@example.nl',
    });
    expect(person!.viaLink).toBeUndefined();
    // "Anyone with the link" is the finding an owner most often does not
    // know about — it must never flatten into the list of names.
    expect(link).toMatchObject({ role: 'reader', viaLink: true });
    expect(link!.grantee).toBeUndefined();
    // A whole organisation, and a name without an address, are nobody that a press can share with,
    // and a right that Drive does not name is not one to read.
    expect(domain).toMatchObject({ role: 'commenter (domain)', grantee: 'example.nl' });
    expect(named).toMatchObject({ role: 'reader (no address)', grantee: 'Jan' });
    expect(unnamed).toMatchObject({ role: 'other', grantee: 'bea@example.nl' });
    // raw keeps Drive's own fields verbatim, file id included.
    expect(JSON.parse(person!.raw)).toMatchObject({ fileId: 'f-1', path: 'budget.xlsx', type: 'user', role: 'writer' });
    // The name the file was given, which a test migration's marker reads (0162).
    expect(new Set(grants.map((g) => g.ownName))).toEqual(new Set(['budget.xlsx']));
    // The query scopes to OWNED, untrashed files — outbound shares only.
    expect(drive.asked[0]).toContain("'me' in owners and trashed=false");
    expect(drive.asked[0]).toContain('permissions(');
  });

  /**
   * BY THE PATH THAT ITS COPY HAS (2027-01-01). A row had the bare name, and a
   * press for it shared whatever was called so at the top of the new account.
   */
  it('names each thing as a pass names its copy, with the folders it is in', async () => {
    const drive = new FakeDrive([
      { id: 'd-1', name: 'Work 2026/2027', mimeType: DRIVE_FOLDER, permissions: [sharedWith] },
      { id: 'd-2', name: 'Team', in: 'd-1', mimeType: DRIVE_FOLDER },
      { id: 'f-1', name: 'Plan.pdf', in: 'd-2', createdTime: '2020-01-01T00:00:00Z' },
      { id: 'f-2', name: 'Plan.pdf', in: 'd-2', createdTime: '2021-01-01T00:00:00Z', permissions: [sharedWith] },
      { id: 'f-3', name: 'Minutes', in: 'd-2', mimeType: 'application/vnd.google-apps.document', permissions: [sharedWith] },
      { id: 'f-4', name: 'Plan.pdf', permissions: [sharedWith] },
    ]);
    const source = sourceOf(drive, { nativeFilePolicy: 'export-office' });
    const passes = new Set<string>();
    for (const folder of await source.listFolders()) {
      passes.add(folder.path);
      for (const { item } of (await source.listSince(folder)).items) passes.add(item.path);
    }
    const grants = await grantsOf(drive, { nativeFilePolicy: 'export-office' });
    expect(grants.map((g) => g.on).sort()).toEqual(['Plan.pdf', 'Work 2026-2027', 'Work 2026-2027/Team/Minutes.docx', 'Work 2026-2027/Team/Plan (2).pdf']);
    for (const { on } of grants) expect([...passes], 'a name that no pass gives').toContain(on);
    // What it was called in the Drive is kept apart, and so is which thing it is.
    expect(grants.find((g) => g.itemKey === 'f-2')).toMatchObject({ ownName: 'Plan.pdf', parentKey: 'd-2', isContainer: false });
  });

  it('leaves out what no pass copies: in no folder, or outside the folder that the migration began at', async () => {
    const drive = new FakeDrive([
      { id: 'd-1', name: 'Work', mimeType: DRIVE_FOLDER, permissions: [sharedWith] },
      { id: 'f-1', name: 'Plan.pdf', in: 'd-1', permissions: [sharedWith] },
      { id: 'f-2', name: 'Will.pdf', permissions: [sharedWith] },
      { id: 'f-3', name: 'Lost.pdf', in: null, permissions: [sharedWith] },
    ]);
    expect((await grantsOf(drive)).map((g) => g.on).sort()).toEqual(['Will.pdf', 'Work', 'Work/Plan.pdf']);
    // The folder itself by its own name: whoever can open it can open all that is copied.
    expect((await grantsOf(drive, { rootFolderId: 'd-1' })).map((g) => [g.on, g.itemKey])).toEqual([
      ['Work', 'd-1'],
      ['Plan.pdf', 'f-1'],
    ]);
  });

  /** A pass reads two folders of one name as one (0042 T11), and who had the one never had what is in the other. */
  it('says of a folder that another one of its name is beside it, for the two are one in the new account', async () => {
    const photos = (id: string, more: object = {}) => ({ id, name: 'Photos', mimeType: DRIVE_FOLDER, ...more });
    const drive = new FakeDrive([
      photos('p-1', { permissions: [sharedWith, { type: 'domain', role: 'reader', domain: 'example.nl' }] }),
      photos('p-2'),
      { id: 'y-1', name: '2026', in: 'p-1', mimeType: DRIVE_FOLDER, permissions: [sharedWith] },
      { id: 'y-2', name: '2026', in: 'p-2', mimeType: DRIVE_FOLDER },
      { id: 'y-3', name: '2027', in: 'p-2', mimeType: DRIVE_FOLDER, permissions: [sharedWith] },
      // One of that name in another place is another one in the new account too.
      { id: 'c-1', name: 'Choir', mimeType: DRIVE_FOLDER },
      photos('p-3', { in: 'c-1', permissions: [sharedWith] }),
    ]);
    const said = (await grantsOf(drive)).map(({ on, role }) => `${on}: ${role}`);
    expect(said).toEqual([
      'Photos: reader (two of this name)',
      'Photos: reader (domain, two of this name)',
      'Photos/2026: reader (two of this name)',
      'Photos/2027: reader',
      'Choir/Photos: reader',
    ]);
    // What is in a folder is asked once, however many things in it are shared.
    const listed = drive.asked.filter((url) => url.includes("in parents") && url.includes(`mimeType='${DRIVE_FOLDER}'`));
    expect(new Set(listed).size).toBe(listed.length);
  });

  it('says that it copies what is somebody else’s, where it began at a shared drive or at a folder of theirs', async () => {
    const drive = new FakeDrive([
      { id: 'd-team', name: 'Team', mimeType: DRIVE_FOLDER, ownedByMe: false, driveId: 'd-team' },
      { id: 'd-hers', name: 'Hers', mimeType: DRIVE_FOLDER, ownedByMe: false },
      { id: 'd-mine', name: 'Mine', mimeType: DRIVE_FOLDER },
    ]);
    const of = async (rootFolderId?: string) => sourceOf(drive, rootFolderId === undefined ? {} : { rootFolderId }).listOwnedShareGrants();
    for (const root of ['d-team', 'd-hers']) expect(await of(root)).toEqual({ kind: 'listed', grants: [], fromOthers: true });
    for (const root of ['d-mine', undefined]) expect(await of(root)).toEqual({ kind: 'listed', grants: [] });
  });

  it('is no list where Drive did not answer for a folder on the way: what is in it is shared all the same', async () => {
    const things = [
      { id: 'd-1', name: 'Work', mimeType: DRIVE_FOLDER },
      { id: 'f-1', name: 'Plan.pdf', in: 'd-1', permissions: [sharedWith] },
      { id: 'f-2', name: 'Will.pdf', permissions: [sharedWith] },
    ];
    for (const when of [/files\/d-1\?/, /'d-1' in parents/]) {
      const drive = new FakeDrive(things);
      drive.refuses = { when, status: 503, body: 'busy' };
      expect(await sourceOf(drive).listOwnedShareGrants()).toMatchObject({ kind: 'not_discoverable', line: fileSharingLine('Google Drive', 'again') });
    }
    // One whose folder is gone for good is in no folder, and no pass copies it.
    const drive = new FakeDrive([{ id: 'f-3', name: 'Lost.pdf', in: 'd-gone', permissions: [sharedWith] }, things[2]!]);
    expect((await grantsOf(drive)).map((g) => g.on)).toEqual(['Will.pdf']);
  });

  it('asks for each folder on the way once, however many shared things are in it', async () => {
    const drive = new FakeDrive([
      { id: 'd-1', name: 'Work', mimeType: DRIVE_FOLDER },
      { id: 'd-2', name: 'Team', in: 'd-1', mimeType: DRIVE_FOLDER },
      { id: 'd-3', name: 'Press', in: 'd-1', mimeType: DRIVE_FOLDER },
      ...[1, 2, 3, 4, 5].map((n) => ({ id: `f-${n}`, name: `${n}.pdf`, in: n < 3 ? 'd-2' : 'd-3', permissions: [sharedWith] })),
    ]);
    expect(await grantsOf(drive)).toHaveLength(5);
    expect(new Set(drive.asked).size, 'the same question twice').toBe(drive.asked.length);
  });

  it('a hit cap answers not_discoverable — never a short list dressed as the whole one', async () => {
    const shared = (n: number) => ({
      id: `f-${n}`,
      name: `file-${n}`,
      shared: true,
      permissions: [{ type: 'user', role: 'reader', emailAddress: 'x@example.nl' }],
    });
    const { transport } = fakeDrive({
      [SHARES_LIST]: { files: [shared(1), shared(2), shared(3)] },
    });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const listing = await source.listOwnedShareGrants({ maxSharedItems: 2 });

    expect(listing.kind).toBe('not_discoverable');
    if (listing.kind !== 'not_discoverable') return;
    expect(listing.reason).toContain('more than 2');
    // And for the page, in one line (workplan 0052 T7).
    expect(listing.line).toEqual(fileSharingLine('Google Drive', { moreThan: 2 }));
  });

  it('a failed listing is a stated blind spot, not an empty inventory (hard rule 9)', async () => {
    // fakeDrive answers 404 to anything without a route.
    const { transport } = fakeDrive({});
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const listing = await source.listOwnedShareGrants();

    expect(listing.kind).toBe('not_discoverable');
    if (listing.kind !== 'not_discoverable') return;
    expect(listing.reason).toContain('This does not mean nothing is shared');
    // Google's own words: nobody knows that a 404 passes. An address in them is not repeated.
    expect(listing.line?.en).toBe('Who you shared files and folders with in Google Drive. The answer was: no fake route for …');
  });

  it('quotes the one sentence of Google’s answer on the page, and the whole of it in the report', async () => {
    const drive = new FakeDrive([]);
    const message = 'The domain administrators have disabled Drive apps.';
    drive.refuses = { when: /.*/, status: 403, body: JSON.stringify({ error: { code: 403, message, errors: [{ reason: 'domainPolicy' }] } }) };
    expect(await sourceOf(drive).listOwnedShareGrants()).toMatchObject({
      reason: expect.stringContaining(`domainPolicy — ${message}`) as unknown,
      line: {
        en: `Who you shared files and folders with in Google Drive. The answer was: ${message}`,
        nl: `Met wie u bestanden en mappen deelde in Google Drive. Het antwoord was: ${message}`,
      },
    });
  });

  it('tells a busy Drive from a sign-in that has ended, and from a folder that is gone', async () => {
    const asked = async (refuses: FakeDrive['refuses'], config: object = {}) => {
      const drive = new FakeDrive([]);
      if (refuses) drive.refuses = refuses;
      return sourceOf(drive, config).listOwnedShareGrants();
    };
    expect(await asked({ when: /in owners/, status: 503, body: 'busy' })).toMatchObject({ line: fileSharingLine('Google Drive', 'again') });
    expect(await asked({ when: /in owners/, status: 401, body: 'no' })).toMatchObject({ needs: 'signIn' });
    expect(await asked(undefined, { rootFolderId: 'd-gone' })).toMatchObject({ line: fileSharingLine('Google Drive', 'gone') });
    const ended = new GoogleDriveSource(
      async () => {
        throw new Error('Google refused the token request (400): {"error":"invalid_grant","error_description":"Token has been expired or revoked."}');
      },
      { baseUrl: BASE },
    );
    expect(await ended.listOwnedShareGrants()).toMatchObject({ needs: 'signIn', reason: expect.stringContaining('invalid_grant') });
  });
});

describe('listOrphanedFiles — the coverage question (workplan 0058)', () => {
  it('reports files the account owns that NO walk from the root can reach', async () => {
    // Drive is the one provider where a file genuinely floats: delete a parent
    // without deleting its contents and the file stays owned, intact, and
    // reachable by search only. `listFolders` walks DOWN, so a pass never sees
    // it — not migrated, and until this existed nothing said so.
    const { transport } = fakeDrive({
      '/files?q=': {
        files: [
          { id: 'f1', name: 'floating.pdf' }, // no parents at all
          { id: 'f2', name: 'filed.pdf', parents: ['some-folder'] },
        ],
      },
    });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const result = await source.listOrphanedFiles();

    expect(result.files).toEqual([{ id: 'f1', name: 'floating.pdf' }]);
    expect(result.capped).toBe(false);
  });

  it('asks only about files this account OWNS', async () => {
    // A file shared WITH the account has parents the account cannot see, so it
    // would read as orphaned for everyone on every pass. Those are the
    // documented shared-with-me case, not a coverage gap.
    const { transport, calls } = fakeDrive({ '/files?q=': { files: [] } });

    await new GoogleDriveSource(transport, { baseUrl: BASE }).listOrphanedFiles();

    expect(decodeURIComponent(calls[0]!.url)).toContain("'me' in owners");
  });

  it('says when the answer was capped rather than passing a partial list off as all', async () => {
    const { transport } = fakeDrive({
      '/files?q=': {
        files: [
          { id: 'f1', name: 'a.pdf' },
          { id: 'f2', name: 'b.pdf' },
        ],
      },
    });
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const result = await source.listOrphanedFiles({ maxItems: 1 });

    expect(result.files).toHaveLength(1);
    expect(result.capped, 'a short list read as the whole one is the failure here').toBe(true);
  });
});

describe("storageUsage — how much the Drive holds, as Google says it (2026-09-02)", () => {
  it('reads My Drive and its bin apart, with the limit when stated, and says native files are not in it', async () => {
    const { transport, calls } = fakeDrive({
      '/about?fields=storageQuota': {
        storageQuota: { usage: '2000000000', usageInDrive: '1900000000', usageInDriveTrash: '5', limit: '16106127360' },
      },
    });
    const usage = await new GoogleDriveSource(transport, { baseUrl: BASE }).storageUsage();
    expect(usage).toEqual({
      bytes: 1_900_000_000,
      trashBytes: 5,
      limitBytes: 16_106_127_360,
      nativeFilesExcluded: true,
    });
    // One request, no walk.
    expect(calls).toHaveLength(1);
  });

  it('an account without a stated limit reads as unlimited: no limit field, zero when Google leaves a figure out', async () => {
    const { transport } = fakeDrive({ '/about?fields=storageQuota': { storageQuota: { usageInDrive: '10' } } });
    const usage = await new GoogleDriveSource(transport, { baseUrl: BASE }).storageUsage();
    expect(usage).toEqual({ bytes: 10, trashBytes: 0, nativeFilesExcluded: true });
  });
});

describe('a rate limit is waited out once, not failed (workplan 0143 T10)', () => {
  // One Google project serves every tester, so its quota is shared, and a rate
  // limit clears by itself. Drive failed one on first sight: an item, or a
  // whole listing, for a limit that was gone a second later.
  //
  // The clock is fake, so no case sleeps, and a wait that should not happen is
  // left pending rather than slept through: a regression fails at once.
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const STUCK = 'still asking';

  /** How the work settled once the clock has moved `advanceMs` (a little, by default), or `STUCK`. */
  async function settled<T>(work: Promise<T>, advanceMs = 50): Promise<T | typeof STUCK> {
    let outcome: { readonly value: T } | { readonly error: unknown } | undefined;
    work.then(
      (value) => {
        outcome = { value };
      },
      (error: unknown) => {
        outcome = { error };
      },
    );
    await vi.advanceTimersByTimeAsync(advanceMs);
    if (outcome === undefined) return STUCK;
    if ('error' in outcome) throw outcome.error;
    return outcome.value;
  }

  interface Answer {
    readonly status: number;
    readonly body?: unknown;
    readonly retryAfter?: string;
  }

  /** Answers per URL fragment, in order; the last one repeats. Records every URL asked, but for the folders: it has none. */
  function answering(routes: Record<string, Answer | Answer[]>) {
    const calls: string[] = [];
    const queues = new Map(Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]));
    const transport: DriveTransport = async (url) => {
      const none = asksForFolders(url);
      if (!none) calls.push(url);
      const key = [...queues.keys()].find((k) => url.includes(k));
      const queue = key === undefined ? undefined : queues.get(key)!;
      const a: Answer = none ? { status: 200, body: { files: [] } } : queue === undefined ? { status: 404, body: `no fake route for ${url}` } : queue.length > 1 ? queue.shift()! : queue[0]!;
      const text = typeof a.body === 'string' ? a.body : JSON.stringify(a.body ?? {});
      return {
        ok: a.status >= 200 && a.status < 300,
        status: a.status,
        headers: { get: (name: string) => (name.toLowerCase() === 'retry-after' ? (a.retryAfter ?? null) : null) },
        json: async () => JSON.parse(text) as unknown,
        arrayBuffer: async () => new TextEncoder().encode(text).buffer as ArrayBuffer,
        text: async () => text,
      };
    };
    return { transport, calls };
  }

  /** Google's JSON refusal, the shape every Google API refuses in. */
  const refusal = (status: number, reason: string, message: string) => ({
    error: { code: status, message, errors: [{ message, domain: 'usageLimits', reason }] },
  });

  /** A limit per minute, in words the quota rule reads as a daily one. */
  const PER_MINUTE =
    "Quota exceeded for quota metric 'Queries' and limit 'Queries per minute per user' of service 'drive.googleapis.com'";

  const REPORT = { path: 'report.pdf', isDirectory: false, size: 2048, modifiedAt: '2026-08-01T10:00:00Z', sourceRef: 'file-1' };

  const now = (answer: Answer): Answer => ({ ...answer, retryAfter: '0' });

  it('asks a listing again after a 429, and the listing arrives', async () => {
    const { transport, calls } = answering({
      '/files?q=': [now({ status: 429, body: refusal(429, 'rateLimitExceeded', PER_MINUTE) }), { status: 200, body: { files: [BINARY] } }],
    });

    const listed = await settled(new GoogleDriveSource(transport, { baseUrl: BASE }).listSince({ path: '' }));

    if (listed === STUCK) throw new Error('the listing is still waiting');
    expect(listed.items.map((i) => i.item.path)).toEqual(['report.pdf']);
    expect(calls.filter((url) => url.includes('/files?q='))).toHaveLength(2);
  });

  it('waits one second for a 503 that does not say how long', async () => {
    const { transport, calls } = answering({
      '/files?q=': [{ status: 503, body: 'backend error' }, { status: 200, body: { files: [BINARY] } }],
    });
    const listing = new GoogleDriveSource(transport, { baseUrl: BASE }).listSince({ path: '' });

    expect(await settled(listing, 999)).toBe(STUCK);
    expect(calls).toHaveLength(1);
    const listed = await settled(listing, 1);
    if (listed === STUCK) throw new Error('the listing is still waiting after a second');
    expect(listed.items).toHaveLength(1);
    expect(calls).toHaveLength(2);
  });

  it.each(['rateLimitExceeded', 'userRateLimitExceeded'])(
    'reads Google’s 403 %s as a rate limit, and downloads the file on the second ask',
    async (reason) => {
      const bytes = new Uint8Array([4, 2]);
      const { transport, calls } = answering({
        '/files/file-1?fields=': { status: 200, body: BINARY },
        'alt=media': [now({ status: 403, body: refusal(403, reason, 'Rate Limit Exceeded') }), { status: 200, body: 'xx' }],
      });
      const drive: DriveTransport = async (url, init) => {
        const response = await transport(url, init);
        return url.includes('alt=media') && response.ok ? { ...response, arrayBuffer: async () => bytes.buffer as ArrayBuffer } : response;
      };

      const out = await settled(new GoogleDriveSource(drive, { baseUrl: BASE }).fetch(REPORT));

      if (out === STUCK) throw new Error('the download is still waiting');
      expect(out.content).toEqual(bytes);
      expect(calls.filter((url) => url.includes('alt=media'))).toHaveLength(2);
    },
  );

  it('reports a rate limit that holds as one: Google’s words kept, not a daily quota, not a reconnect', async () => {
    const { transport, calls } = answering({
      '/files/file-1?fields=': { status: 200, body: BINARY },
      'alt=media': now({ status: 403, body: refusal(403, 'userRateLimitExceeded', PER_MINUTE) }),
    });

    const failure = String(
      await settled(
        new GoogleDriveSource(transport, { baseUrl: BASE })
          .fetch(REPORT)
          .then(() => 'copied', (error: Error) => error.message),
      ),
    );

    expect(calls.filter((url) => url.includes('alt=media'))).toHaveLength(2);
    expect(failure).toContain(`userRateLimitExceeded — ${PER_MINUTE}`);
    expect(classifyFailure(failure, 'source')).toBe('rate_limited');
    expect(failure).not.toMatch(/reconnect/i);
  });

  it('asks a refusal only once, and still quotes Google’s words', async () => {
    const { transport, calls } = answering({
      '/files/file-1?fields=': { status: 200, body: BINARY },
      'alt=media': {
        status: 403,
        body: refusal(403, 'cannotExportFile', 'This file cannot be exported by the user.'),
      },
    });

    const failure = await settled(
      new GoogleDriveSource(transport, { baseUrl: BASE })
        .fetch(REPORT)
        .catch((error: Error) => error),
    );

    expect(calls.filter((url) => url.includes('alt=media'))).toHaveLength(1);
    expect(String(failure)).toContain('cannotExportFile — This file cannot be exported by the user.');
    // Read once to learn it was no rate limit, and still an answer for a person.
    expect(isDecisionError(failure)).toBe(true);
  });

  it('does not sleep through a window longer than a minute', async () => {
    const { transport, calls } = answering({
      '/files?q=': { status: 429, body: refusal(429, 'rateLimitExceeded', PER_MINUTE), retryAfter: '3600' },
    });

    const failure = String(
      await settled(
        new GoogleDriveSource(transport, { baseUrl: BASE })
          .listSince({ path: '' })
          .then(() => 'listed', (error: Error) => error.message),
      ),
    );

    expect(calls).toHaveLength(1);
    expect(failure).toContain('429');
    expect(classifyFailure(failure, 'source')).toBe('rate_limited');
  });
});

/**
 * WORKPLAN 0170 §4.2: a listing under a window. Drive filters on the server,
 * `modifiedTime >= …` in `q`, for files and never for the folders a window's
 * files go into; and a windowed listing is never the memo `listKeys` answers
 * from (`ListOptions`), since it is not the folder's key set.
 */
describe('a listing under a window (workplan 0170)', () => {
  const SINCE = new Date('2026-08-26T00:00:00Z');
  const WINDOW_TERM = `modifiedTime >= '2026-08-26T00:00:00'`;
  const ENCODED_WINDOW_TERM = encodeURIComponent(WINDOW_TERM);
  const ROOT_FOLDERS = `q='root'%20in%20parents%20and%20trashed%3Dfalse%20and%20mimeType%3D`;
  const SUB_FILES = `q='sub-1'%20in%20parents%20and%20trashed%3Dfalse%20and%20mimeType!%3D`;
  const SUBFOLDER = { id: 'sub-1', name: 'a', mimeType: 'application/vnd.google-apps.folder' };
  const OLD = { ...BINARY, id: 'old-1', name: 'old.pdf', modifiedTime: '2025-01-01T10:00:00Z' };
  const NEW = { ...BINARY, id: 'new-1', name: 'new.pdf', modifiedTime: '2026-11-01T10:00:00Z' };
  /** Drive's answer, by query: the window's files to a windowed `q`, every file otherwise. */
  const drive = () =>
    fakeDrive({
      // First, so a windowed `q` matches it before the plain one it extends.
      [`${SUB_FILES}${encodeURIComponent(`'application/vnd.google-apps.folder'`)}${encodeURIComponent(' and ')}${ENCODED_WINDOW_TERM}`]:
        { files: [NEW] },
      [ROOT_FOLDERS]: { files: [SUBFOLDER] },
      [SUB_FILES]: { files: [OLD, NEW] },
    });
  const fileQueries = (calls: ReadonlyArray<Call>) =>
    calls.map((c) => decodeURIComponent(c.url)).filter((u) => u.includes('mimeType!='));

  it('without `since` asks for every file, as it always did', async () => {
    const { transport, calls } = drive();
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const { items } = await source.listSince({ path: 'a' });

    expect(items.map((i) => i.item.path)).toEqual(['a/old.pdf', 'a/new.pdf']);
    expect(fileQueries(calls).every((u) => !u.includes('modifiedTime >='))).toBe(true);
  });

  it('with `since` asks Drive for the window in `q`, for the files and never the folders', async () => {
    const { transport, calls } = drive();
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const { items } = await source.listSince({ path: 'a' }, undefined, { since: SINCE });

    expect(items.map((i) => i.item.path)).toEqual(['a/new.pdf']);
    expect(fileQueries(calls)[0]).toContain(`and ${WINDOW_TERM}`);
    // Then the folder whole, for the names of the files in it alone (0042 T11).
    expect(fileQueries(calls)).toHaveLength(2);
    expect(fileQueries(calls)[1]).not.toContain('modifiedTime >=');
    const folderQueries = calls
      .map((c) => decodeURIComponent(c.url))
      .filter((u) => u.includes(`mimeType='application/vnd.google-apps.folder'`));
    expect(folderQueries.length).toBeGreaterThan(0);
    expect(folderQueries.every((u) => !u.includes('modifiedTime >='))).toBe(true);
  });

  it('a windowed listing is never the memo `listKeys` answers from: the older file is still a key', async () => {
    const { transport, calls } = drive();
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    // A full listing first, whose memo the windowed one must clear, not leave.
    await source.listSince({ path: 'a' });
    await source.listSince({ path: 'a' }, undefined, { since: SINCE });
    const before = fileQueries(calls).length;

    expect(await source.listKeys({ path: 'a' })).toEqual(['a/old.pdf', 'a/new.pdf']);
    const after = fileQueries(calls);
    expect(after.length, 'listKeys listed for itself').toBe(before + 1);
    expect(after.at(-1), 'and in full').not.toContain('modifiedTime >=');
  });

  it('the cursor claims nothing: read back without a window, the older file is listed', async () => {
    const { transport } = drive();
    const source = new GoogleDriveSource(transport, { baseUrl: BASE });

    const { nextCursor } = await source.listSince({ path: 'a' }, undefined, { since: SINCE });
    const after = await source.listSince({ path: 'a' }, nextCursor);

    expect(after.items.map((i) => i.item.path)).toEqual(['a/old.pdf', 'a/new.pdf']);
  });

  it('writes the window as Drive documents a date-time: UTC, whole seconds', async () => {
    const { driveQueryTime } = await import('./google-drive-source.ts');
    expect(driveQueryTime(new Date('2026-08-26T07:08:09.123Z'))).toBe('2026-08-26T07:08:09');
  });
});
