// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASS MEETS A NAME THAT LEADS OUT OF ITS FOLDER, AND GOES ON (workplan 0042 T12, 2026-12-31).
 *
 * The writer makes no address with `.` or `..` in it (`a-name-that-leads-out-of-its-folder`, in
 * engines). Google Drive gives none any more (`names-that-are-no-path-in-a-drive`, in
 * connectors). Here such names come from a source that does give them, and the pass copies
 * everything else: the file is one that a person decides on, with its reason, and the folder is
 * left out. Nothing stands outside the folder that the copies go into.
 */

import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type FileFolder, type FileSource, type RawFileItem } from '@openmig/shared';
import { WebDAVTargetWriter, type HttpRequestOptions, type HttpResponse } from '../../engines/src/webdav-target-writer.ts';
import { runFileSync } from './dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const FILES = '/remote.php/dav/files/ana';

/** A server that keeps what it is given, at the address as it arrives. */
class AServer {
  readonly folders = new Set<string>([`${FILES}/`]);
  readonly files = new Map<string, string>();

  request = async ({ method, url, body }: HttpRequestOptions): Promise<HttpResponse> => {
    const at = decodeURIComponent(new URL(url).pathname);
    const say = (status: number, headers: Record<string, string> = {}, text = '') => ({ status, headers, body: text, bodyBytes: new Uint8Array() }) as HttpResponse;
    if (method === 'MKCOL') return this.folders.add(at.replace(/\/?$/, '/')) && say(201);
    if (method === 'PUT') return this.files.set(at, new TextDecoder().decode(body as Uint8Array)) && say(201, { etag: `"${this.files.size}"` });
    if (method === 'PROPFIND') {
      const folder = at.replace(/\/?$/, '/');
      if (!this.folders.has(folder)) return say(this.files.has(at) ? 207 : 404);
      return say(207, {}, `<d:multistatus xmlns:d="DAV:"><d:response><d:href>${folder}</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>`);
    }
    return say(404);
  };
}

describe('a pass over files, one of them and one folder with a name that leads out', () => {
  it('copies the rest, leaves the folder out, and says of the file why it is not there', async () => {
    const holds: Record<string, string[]> = {
      Shared: ['Shared/before.txt', 'Shared/../../Documents/will.txt', 'Shared/after.txt'],
      'Shared/..': ['Shared/../inside.txt'],
      Work: ['Work/plan.txt'],
    };
    const source = {
      listFolders: async (): Promise<FileFolder[]> => Object.keys(holds).map((path) => ({ path, name: path.split('/').at(-1)! })),
      listSince: async ({ path }: FileFolder) => ({
        items: holds[path]!.map((one) => ({ item: { path: one, name: one.split('/').at(-1), isDirectory: false, size: 5 }, content: new TextEncoder().encode('bytes') }) as unknown as RawFileItem),
        nextCursor: undefined,
      }),
      listKeys: async ({ path }: FileFolder) => holds[path]!,
    } as unknown as FileSource;
    const server = new AServer();
    const ledger = new MemoryLedger();
    const [tenantId, mappingId] = [asTenantId('00420012-e29b-41d4-a716-446655440001'), asMappingId('00420012-e29b-41d4-a716-446655440002')];
    const target = new WebDAVTargetWriter(
      { url: `https://cloud.example${FILES}`, username: 'ana', password: 'p', targetFolderPrefix: 'Old' },
      { ledger, tenantId, mappingId, httpClient: server },
    );
    const done = await runFileSync({ tenantId, mappingId, source, target, ledger, cursors: new MemoryCursorStore(), targetFolderPrefix: 'Old', sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true });

    expect([...server.files.keys()].sort()).toEqual([`${FILES}/Old/Shared/after.txt`, `${FILES}/Old/Shared/before.txt`, `${FILES}/Old/Work/plan.txt`]);
    expect([...server.folders].sort()).toEqual([`${FILES}/`, `${FILES}/Old/`, `${FILES}/Old/Shared/`, `${FILES}/Old/Work/`]);
    expect(done).toMatchObject({ created: 3, failed: 1 });
    expect(done.unreadCollections).toHaveLength(1);
    const [failed] = await ledger.listFailures(tenantId, mappingId);
    expect(failed).toMatchObject({ category: 'format_refused', needsDecision: true });
    expect(failed!.lastError).toContain('one folder up');
  });
});
