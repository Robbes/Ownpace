// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO NEW ACCOUNTS FOR FILES, each behind its real writer, which differ in what they call one name (0058
 * T19). Cirrux Drive counts no capitals, and writes an accent in one way. A Nextcloud does the second
 * alone. Another WebDAV server may do neither.
 */

import type { FileTargetWriter, Ledger, MappingId, TenantId } from '@openmig/shared';
import { CirruxDriveApi } from '../../../connectors/src/cirrux-drive-api.ts';
import { CirruxDriveTarget } from '../../../connectors/src/cirrux-drive-target.ts';
import { CirruxTokenProvider } from '../../../connectors/src/cirrux-token-provider.ts';
import { FakeCirrux, MemoryRotatingGrantStore } from '../../../connectors/src/__testing__/cirrux-fake.ts';
import { WebDAVTargetWriter, type HttpRequestOptions, type HttpResponse } from '../../../engines/src/webdav-target-writer.ts';

/** A Cirrux Drive as strict as its page, and what it holds. */
export function cirruxDrive() {
  const fake = new FakeCirrux({ refreshToken: 'rt-0', chunkSize: 64 });
  const sleep = async () => undefined;
  const tokens = new CirruxTokenProvider({ clientId: 'test-client', store: new MemoryRotatingGrantStore('rt-0'), fetchImpl: fake.fetch, sleep });
  const api = new CirruxDriveApi({ tokens, fetchImpl: fake.fetch, partFetch: fake.partFetch, sleep });
  const target = () => new CirruxDriveTarget({ api, simpleUploadMaxBytes: 1000 }) as unknown as FileTargetWriter;
  const pathOf = (uuid: string | null | undefined): string => {
    const folder = uuid ? fake.folders.get(uuid) : undefined;
    return folder ? `${pathOf(folder.parent_uuid)}${folder.name}/` : '';
  };
  return {
    target,
    /** Its owner throws a file away there, and empties the trash as well. */
    loses: (path: string): void => {
      for (const [uuid, file] of fake.files) if (`${pathOf(file.folder_uuid)}${file.name}` === path) fake.files.delete(uuid);
    },
    /** Its owner gives a file another name there. It stays the file it is, with the number it has. */
    renames: (path: string, name: string): void => {
      for (const file of fake.files.values()) if (`${pathOf(file.folder_uuid)}${file.name}` === path) file.name = name;
    },
    /** Each live file as Cirrux names it, with its text. */
    holds: () =>
      Object.fromEntries(
        [...fake.files.values()].filter((file) => !file.trashed).map((file) => [`${pathOf(file.folder_uuid)}${file.name}`, new TextDecoder().decode(file.bytes)] as const).sort(([a], [b]) => (a < b ? -1 : 1)),
      ),
  };
}

/** A WebDAV server. A Nextcloud keeps an accent in one way, whatever it is given; another one keeps what it is given. */
export function webdavFiles(
  migration: { readonly ledger: Ledger; readonly tenantId: TenantId; readonly mappingId: MappingId },
  options: { readonly keepsAccents: 'in one way' | 'as they come' },
) {
  const ROOT = '/remote.php/dav/files/ana';
  const folders = new Set<string>([ROOT]);
  const files = new Map<string, { readonly text: string; readonly etag: string }>();
  const asked: string[] = [];
  /** Folders that the server does not list, by their paths. What it is asked about one file it says. */
  const cannotList = new Set<string>();
  let n = 0;
  const say = (status: number, headers: Record<string, string> = {}, body = '') => ({ status, headers, body, bodyBytes: new Uint8Array() }) as HttpResponse;
  const entry = (at: string, collection: boolean) =>
    `<d:response><d:href>${encodeURI(at)}${collection ? '/' : ''}</d:href><d:propstat><d:prop><d:resourcetype>${collection ? '<d:collection/>' : ''}</d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  const request = async ({ method, url, body, headers = {} }: HttpRequestOptions): Promise<HttpResponse> => {
    const given = decodeURIComponent(new URL(url).pathname).replace(/\/$/, '');
    const at = options.keepsAccents === 'in one way' ? given.normalize('NFC') : given;
    const parent = at.slice(0, at.lastIndexOf('/'));
    asked.push(`${method} ${at.slice(ROOT.length)}`);
    const there = files.get(at);
    if (method === 'DELETE') return say(files.delete(at) ? 204 : 404);
    if (method === 'MKCOL') return folders.has(at) || there ? say(405) : folders.has(parent) ? (folders.add(at), say(201)) : say(409);
    if (method === 'PUT') {
      if (!folders.has(parent)) return say(409, {}, '<d:error xmlns:d="DAV:" xmlns:s="http://sabredav.org/ns"><s:message>Parent node does not exist</s:message></d:error>');
      const header = (name: string) => Object.entries(headers as Record<string, string>).find(([key]) => key.toLowerCase() === name)?.[1];
      if (header('if-none-match') === '*' && there) return say(412);
      if (header('if-match') !== undefined && header('if-match') !== there?.etag) return say(412);
      files.set(at, { text: new TextDecoder().decode(body as Uint8Array), etag: `"${(n += 1)}"` });
      return say(there ? 204 : 201, { etag: files.get(at)!.etag });
    }
    if (method === 'HEAD') return there ? say(200, { etag: there.etag }) : say(404);
    if (method !== 'PROPFIND') return say(405);
    if (there) return say(207, {}, `<d:multistatus xmlns:d="DAV:">${entry(at, false)}</d:multistatus>`);
    if (!folders.has(at)) return say(404);
    if (cannotList.has(at.slice(ROOT.length + 1))) return say(403);
    const inIt = (path: string) => path.slice(0, path.lastIndexOf('/')) === at;
    return say(207, {}, `<d:multistatus xmlns:d="DAV:">${entry(at, true)}${[...folders].filter(inIt).map((one) => entry(one, true)).join('')}${[...files.keys()].filter(inIt).map((one) => entry(one, false)).join('')}</d:multistatus>`);
  };
  return {
    asked,
    cannotList,
    has: (path: string, text: string) => files.set(`${ROOT}/${path}`, { text, etag: `"${(n += 1)}"` }),
    /** Its owner takes a file away there, or gives it another name. */
    loses: (path: string) => files.delete(`${ROOT}/${path}`),
    target: () =>
      new WebDAVTargetWriter({ url: `https://cloud.example${ROOT}`, username: 'ana', password: 'p' }, { ...migration, httpClient: { request } }) as unknown as FileTargetWriter,
    holds: () => Object.fromEntries([...files].map(([path, { text }]) => [path.slice(ROOT.length + 1), text] as const).sort(([a], [b]) => (a < b ? -1 : 1))),
    /** The folders that stand there, with something in them or not. */
    folders: () => [...folders].map((path) => path.slice(ROOT.length + 1)).filter((path) => path !== '').sort(),
  };
}
