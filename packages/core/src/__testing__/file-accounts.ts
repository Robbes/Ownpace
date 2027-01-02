// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO NEW ACCOUNTS FOR FILES, each behind its real writer, which differ in what they call one name (0058
 * T19). Cirrux Drive counts no capitals, and writes an accent in one way. A Nextcloud does the second
 * alone. Another WebDAV server may do neither.
 */

import { withoutTrailing, type FileTargetWriter, type Ledger, type MappingId, type TenantId } from '@openmig/shared';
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
  /** What happens there just before it is asked something, and just after it did it (`around`). */
  const how: { around?: (when: 'before' | 'after', asked: string) => void | Promise<void> } = {};
  const asks = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const what = `${init?.method ?? 'GET'} ${input instanceof Request ? input.url : String(input)}`;
    await how.around?.('before', what);
    const answered = await fake.fetch(input, init);
    await how.around?.('after', what);
    return answered;
  }) as typeof fetch;
  const api = new CirruxDriveApi({ tokens, fetchImpl: asks, partFetch: fake.partFetch, sleep });
  const target = () => new CirruxDriveTarget({ api, simpleUploadMaxBytes: 1000 }) as unknown as FileTargetWriter;
  const pathOf = (uuid: string | null | undefined): string => {
    const folder = uuid ? fake.folders.get(uuid) : undefined;
    return folder ? `${pathOf(folder.parent_uuid)}${folder.name}/` : '';
  };
  return Object.assign(how, {
    fake,
    target,
    /** Its owner throws a file away there, and empties the trash as well. */
    loses: (path: string): void => {
      for (const [uuid, file] of fake.files) if (`${pathOf(file.folder_uuid)}${file.name}` === path) fake.files.delete(uuid);
    },
    /** Its owner throws a whole folder away there, with all that is in it. It is in the trash then. */
    throwsAway: (folder: string): void => {
      for (const [uuid] of fake.folders) if (pathOf(uuid) === `${folder}/`) fake.trashFolder(uuid);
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
  });
}

/** A WebDAV server. A Nextcloud keeps an accent in one way, whatever it is given; another one keeps what it is given. */
export function webdavFiles(
  migration: { readonly ledger: Ledger; readonly tenantId: TenantId; readonly mappingId: MappingId },
  options: {
    readonly keepsAccents: 'in one way' | 'as they come';
    /** A server on a disk that takes `Photos` and `photos` for one, and drops a dot or a space at the end of a name. */
    readonly onAWindowsDisk?: true;
    /** One that drops a dot or a space at the end of a name, and keeps capitals apart. */
    readonly dropsAnEnd?: true;
    /** One with names of its own over a disk that counts no capitals: two names, each with a version, and one file beneath them. */
    readonly overADiskWithoutCapitals?: true;
    /** One that passes `If-None-Match` and `If-Match` by, as some small servers do: it writes and removes whatever is there. */
    readonly looksAtNoCondition?: true;
    /** One that takes a file's version from what is in it, so the same content has the same version. */
    readonly versionOfContent?: true;
    /** One that tells a file's version as it is written, and not when it is asked for it later. */
    readonly tellsNoVersionLater?: true;
    /** What happens there just before it is asked something, and just after it did it: somebody works in it, or nobody hears the answer. */
    readonly meanwhile?: (when: 'before' | 'after', asked: string) => void | Promise<void>;
  },
) {
  const ROOT = '/remote.php/dav/files/ana';
  const folders = new Set<string>([ROOT]);
  /** The number that each folder got as it was made, as a Nextcloud gives one. Made again under its name, a folder has another. */
  const numbers = new Map<string, string>();
  let lastNumber = 0;
  const makes = (at: string): string => {
    folders.add(at);
    numbers.set(at, `${(lastNumber += 1)}ocabc`);
    return numbers.get(at)!;
  };
  const files = new Map<string, { readonly text: string; readonly etag: string }>();
  /** What went to its bin, which is not among its files. */
  const binned: string[] = [];
  const asked: string[] = [];
  /** Folders that the server does not list, by their paths. What it is asked about one file it says. */
  const cannotList = new Set<string>();
  /** Files of which it answers 503, whatever it is asked, or `everything`. */
  const answersNothing = new Set<string>();
  let n = 0;
  const say = (status: number, headers: Record<string, string> = {}, body = '') => ({ status, headers, body, bodyBytes: new Uint8Array() }) as HttpResponse;
  const entry = (at: string, collection: boolean) =>
    `<d:response><d:href>${encodeURI(at)}${collection ? '/' : ''}</d:href><d:propstat><d:prop><d:resourcetype>${collection ? '<d:collection/>' : ''}</d:resourcetype>${numbers.has(at) ? `<oc:id xmlns:oc="http://owncloud.org/ns">${numbers.get(at)!}</oc:id>` : ''}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  const request = async (options_: HttpRequestOptions): Promise<HttpResponse> => {
    const what = `${options_.method} ${decodeURIComponent(new URL(options_.url).pathname).slice(ROOT.length + 1)}`;
    await options.meanwhile?.('before', what);
    const answered = answer(options_);
    await options.meanwhile?.('after', what);
    return answered;
  };
  const answer = ({ method, url, body, headers = {} }: HttpRequestOptions): HttpResponse => {
    const given = decodeURIComponent(new URL(url).pathname).replace(/\/$/, '');
    const sent = options.keepsAccents === 'in one way' ? given.normalize('NFC') : given;
    const onDisk = (path: string) => (options.onAWindowsDisk ? path.toUpperCase() : path).split('/').map((part) => withoutTrailing(part, '. ')).join('/');
    const standing = (path: string) => [...folders, ...files.keys()].find((one) => onDisk(one) === onDisk(path)) ?? path;
    const at = options.onAWindowsDisk || options.dropsAnEnd ? standing(`${standing(sent.slice(0, sent.lastIndexOf('/')))}${sent.slice(sent.lastIndexOf('/'))}`) : sent;
    const parent = at.slice(0, at.lastIndexOf('/'));
    const header = (name: string) =>
      options.looksAtNoCondition ? undefined : Object.entries(headers as Record<string, string>).find(([key]) => key.toLowerCase() === name)?.[1];
    asked.push(`${method} ${at.slice(ROOT.length)}`);
    const beneath = options.overADiskWithoutCapitals ? [...files.keys()].filter((one) => one !== at && one.toLowerCase() === at.toLowerCase()) : [];
    // It finds the file on its disk, and has one name more for it from then on.
    if (beneath.length > 0 && !files.has(at) && method === 'HEAD') files.set(at, { text: files.get(beneath[0]!)!.text, etag: `"${(n += 1)}"` });
    const there = files.get(at);
    if (answersNothing.has(at.slice(ROOT.length + 1)) || answersNothing.has('everything')) return say(503);
    // As a server does: with a version that is not the file's, or for a file that is gone, it removes nothing.
    if (method === 'DELETE') {
      if (header('if-match') !== undefined && header('if-match') !== there?.etag) return say(412);
      for (const one of beneath) files.delete(one);
      // A folder goes with all that is in it. It takes no `If-Match` for one (Sabre/DAV), which is the 412 above.
      if (folders.has(at) && at !== ROOT) {
        for (const one of [...files.keys()].filter((file) => file.startsWith(`${at}/`))) {
          binned.push(files.get(one)!.text);
          files.delete(one);
        }
        for (const one of [...folders]) if (one === at || one.startsWith(`${at}/`)) folders.delete(one);
        return say(204);
      }
      if (there) binned.push(there.text);
      return say(files.delete(at) ? 204 : 404);
    }
    if (method === 'MKCOL') return folders.has(at) || there ? say(405) : folders.has(parent) ? say(201, { 'oc-fileid': makes(at) }) : say(409);
    if (method === 'PUT') {
      if (!folders.has(parent)) return say(409, {}, '<d:error xmlns:d="DAV:" xmlns:s="http://sabredav.org/ns"><s:message>Parent node does not exist</s:message></d:error>');
      if (header('if-none-match') === '*' && there) return say(412);
      if (header('if-match') !== undefined && header('if-match') !== there?.etag) return say(412);
      const text = new TextDecoder().decode(body as Uint8Array);
      files.set(at, { text, etag: options.versionOfContent ? `"${text}"` : `"${(n += 1)}"` });
      for (const one of beneath) files.set(one, { text, etag: files.get(one)!.etag });
      return say(there ? 204 : 201, { etag: files.get(at)!.etag });
    }
    if (method === 'HEAD') return there ? say(200, options.tellsNoVersionLater ? {} : { etag: there.etag }) : say(404);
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
    answersNothing,
    /** Its owner throws a whole folder away there, with all that is in it. */
    throwsAway: (folder: string): void => {
      const goes = (at: string): boolean => at === `${ROOT}/${folder}` || at.startsWith(`${ROOT}/${folder}/`);
      for (const held of [files, folders]) for (const at of [...held.keys()]) if (goes(at)) held.delete(at);
    },
    has: (path: string, text: string) => files.set(`${ROOT}/${path}`, { text, etag: `"${(n += 1)}"` }),
    binned,
    /** Its owner makes a folder. */
    makes: (folder: string) => void makes(`${ROOT}/${folder}`),
    /** The number that a folder has: another one of its name, made later, has another. */
    numberOf: (folder: string) => numbers.get(`${ROOT}/${folder}`),
    /** The version that a file is in, which another one has as soon as somebody writes there. */
    versionOf: (path: string) => files.get(`${ROOT}/${path}`)?.etag,
    /** Its owner takes a file away there, or gives it another name. */
    loses: (path: string) => files.delete(`${ROOT}/${path}`),
    target: () =>
      new WebDAVTargetWriter({ url: `https://cloud.example${ROOT}`, username: 'ana', password: 'p' }, { ...migration, httpClient: { request } }) as unknown as FileTargetWriter,
    holds: () => Object.fromEntries([...files].map(([path, { text }]) => [path.slice(ROOT.length + 1), text] as const).sort(([a], [b]) => (a < b ? -1 : 1))),
    /** The folders that stand there, with something in them or not. */
    folders: () => [...folders].map((path) => path.slice(ROOT.length + 1)).filter((path) => path !== '').sort(),
  };
}
