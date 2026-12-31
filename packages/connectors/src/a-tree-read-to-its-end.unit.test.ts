// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TREE READ TO ITS END (2026-12-30).
 *
 * `WebdavFileSource.listFolders` asked what is in the top folder, and nothing
 * asked what is in the folders below it. The sync loop copies the folders this
 * names, so the files in a folder in a folder stayed in the old account: nothing
 * failed, nothing said so, and the check, which knows what was copied, could not
 * miss them. OneDrive's walk had the same hole until August (workplan 0058 T3),
 * and here a fixture of one level kept it out of sight.
 *
 * What these hold, over a made-up server that answers `Depth: 1`:
 *
 *  1. every folder is named, the top first and each before what is in it, and
 *     each is asked once, at the address the server gave it;
 *  2. a pass asks no more of a folder than it did before the walk: one listing
 *     to find what is in it, and one for its files and their keys together;
 *  3. a folder that will not open is named, says so when its files are asked
 *     for, and hides nothing beside it; what is about the account ends the walk;
 *  4. a connection's Test asks for the top and no more;
 *  5. a server that shows a folder inside itself is not walked for ever;
 *  6. an answer is read by its names, whatever prefix the server gives them.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { RemoteRefusal, isAboutOneFolder, pathAsItReads } from '@openmig/shared';
import { WebdavFileSource } from './webdav-source.ts';
import type { HttpRequestOptions } from './dav-http.types.ts';

const ROOT = '/remote.php/dav/files/anna';
const BASE = `https://cloud.example.test${ROOT}`;

/** The folders and files of the account, by path. */
let tree: string[];
/** What a folder answers instead of its contents: a status, or an error of the connection itself. */
let refusing: Map<string, number | Error>;
let asked: string[];
let sideBySide: { now: number; most: number };
/** How the server writes the address of what it names, and how it reads one. */
let spelled: (path: string) => string;
let read: (pathname: string) => string;

beforeEach(() => {
  tree = [];
  refusing = new Map();
  asked = [];
  sideBySide = { now: 0, most: 0 };
  spelled = (path) => `${ROOT}/${path.split('/').map(encodeURIComponent).join('/')}`;
  read = pathAsItReads;
});

const isFolder = (path: string): boolean => path.endsWith('/') || path === '';
const entry = (path: string): string =>
  `<d:response><d:href>${spelled(path)}</d:href><d:propstat><d:prop>` +
  `<d:resourcetype>${isFolder(path) ? '<d:collection/>' : ''}</d:resourcetype><d:getcontentlength>5</d:getcontentlength><d:getetag>"${path.length}"</d:getetag>` +
  '</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>';

/** What stands directly in a folder, itself first. */
let contents: (folder: string) => string[];
beforeEach(() => {
  contents = (folder) => [folder, ...tree.filter((path) => path !== folder && path.startsWith(folder) && !path.slice(folder.length).replace(/\/$/, '').includes('/'))];
});

const source = () =>
  new WebdavFileSource({ url: `${BASE}/`, username: 'anna', password: 'fixture-not-a-password' } as never, {
    httpClient: {
      request: async ({ method, url, headers }: HttpRequestOptions) => {
        const at = new URL(url);
        expect(at.origin + at.search + at.hash, 'asked elsewhere, or of an address that was cut short').toBe('https://cloud.example.test');
        const path = read(at.pathname).slice(ROOT.length + 1).replace(/\/?$/, '/').replace(/^\/$/, '');
        asked.push(`${method} ${headers?.Depth} /${path}`);
        sideBySide.now += 1;
        sideBySide.most = Math.max(sideBySide.most, sideBySide.now);
        await new Promise((resolve) => setImmediate(resolve));
        sideBySide.now -= 1;
        const refused = refusing.get(path);
        if (refused instanceof Error) throw refused;
        if (refused !== undefined) return { status: refused, headers: {}, body: 'no' };
        if (path !== '' && !tree.includes(path)) return { status: 404, headers: {}, body: 'no such folder' };
        return { status: 207, headers: {}, body: `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${contents(path).map(entry).join('')}</d:multistatus>` };
      },
    },
  } as never);

const paths = (folders: ReadonlyArray<{ readonly path: string }>): string[] => folders.map((f) => f.path);
/** One pass's questions: every folder, and of each its files and then its keys. */
async function pass(from = source()) {
  const folders = await from.listFolders();
  const files: string[] = [];
  const keys: string[] = [];
  const shut: string[] = [];
  for (const folder of folders) {
    try {
      files.push(...(await from.listSince(folder)).items.map((i) => i.item.path));
      keys.push(...(await from.listKeys(folder)));
    } catch {
      shut.push(folder.path);
    }
  }
  return { folders: paths(folders), files, keys, shut };
}

describe('the folders of an account, over WebDAV', () => {
  it('are all named, the top first and each before what is in it, with every file in them', async () => {
    tree = ['0.txt', 'a/', 'a/1.txt', 'a/b/', 'a/b/2.txt', 'a/b/c/', 'a/b/c/3.txt', 'a/b/c/d/', 'a/b/c/d/4.txt', 'z/', 'z/y/', 'z/y/5.txt'];
    const { folders, files, keys } = await pass();
    expect(folders).toEqual(['', 'a', 'z', 'a/b', 'z/y', 'a/b/c', 'a/b/c/d']);
    expect(files.sort()).toEqual(['0.txt', 'a/1.txt', 'a/b/2.txt', 'a/b/c/3.txt', 'a/b/c/d/4.txt', 'z/y/5.txt']);
    expect(keys.sort()).toEqual(files);
  });

  it('are asked for one level at a time, never all at once, and twice each in a pass', async () => {
    tree = ['a/', 'a/b/', 'a/b/c/', 'a/b/c/3.txt', 'z/'];
    await pass();
    expect(asked.every((question) => question.startsWith('PROPFIND 1 /'))).toBe(true);
    const times = Object.fromEntries([...new Set(asked)].map((q) => [q.slice('PROPFIND 1 '.length), asked.filter((a) => a === q).length]));
    expect(times).toEqual({ '/': 2, '/a/': 2, '/z/': 2, '/a/b/': 2, '/a/b/c/': 2 });
  });

  it('are asked for a few side by side where many stand beside each other', async () => {
    tree = Array.from({ length: 40 }, (_, n) => `${n}/`);
    const { folders } = await pass();
    expect(folders).toEqual(['', ...tree.map((path) => path.slice(0, -1))]);
    expect(sideBySide.most).toBe(4);
  });

  it.each(['Vragen? #2', '100% zeker', '50%20', 'a&b', 'Huis, tuin', 'anna@gmail.com', 'foto’s', 'één + twee', "O'Brien", 'a;b=c'])(
    'are asked for at their own address, and keep the name they have: %s',
    async (name) => {
      tree = [`${name}/`, `${name}/${name}/`, `${name}/${name}/${name}.txt`];
      const { folders, files, shut } = await pass();
      expect(folders).toEqual(['', name, `${name}/${name}`]);
      expect(files).toEqual([`${name}/${name}/${name}.txt`]);
      expect(shut).toEqual([]);
    },
  );

  it('are asked for at the address the server gave them, where no other names them', async () => {
    // Names of bytes that are no text. Put back into an address, `%E9` would be `%25E9`, and that is another name.
    tree = ['caf%E9/', 'caf%E9/men%FA/', 'caf%E9/men%FA/cr%E8me.txt', 'z/', 'z/5.txt'];
    spelled = (path) => `${ROOT}/${path}`;
    read = (pathname) => pathname;
    const files = ['z/5.txt', 'caf%E9/men%FA/cr%E8me.txt'];
    expect(await pass()).toEqual({ folders: ['', 'caf%E9', 'z', 'caf%E9/men%FA'], files, keys: files, shut: [] });
  });

  it('are asked for by their name where nobody walked, with the same care', async () => {
    tree = ['Vragen? #2/', 'Vragen? #2/100% zeker.txt'];
    const { items } = await source().listSince({ path: 'Vragen? #2', name: 'Vragen? #2' });
    expect(items.map((i) => i.item.path)).toEqual(['Vragen? #2/100% zeker.txt']);
  });

  it('are found where the server names whole addresses, and are asked of the server we know', async () => {
    tree = ['a/', 'a/b/', 'a/b/2.txt'];
    spelled = (path) => `http://10.0.0.7:8080${ROOT}/${path}`;
    expect(await pass()).toMatchObject({ folders: ['', 'a', 'a/b'], files: ['a/b/2.txt'], shut: [] });
  });

  it('are named once by a server that answers with everything below, whatever was asked', async () => {
    tree = ['a/', 'a/b/', 'a/b/2.txt'];
    contents = (folder) => [folder, ...tree.filter((path) => path !== folder && path.startsWith(folder))];
    expect((await pass()).folders).toEqual(['', 'a', 'a/b']);
  });
});

describe('a folder that will not open', () => {
  beforeEach(() => {
    tree = ['a/', 'a/b/', 'a/b/2.txt', 'shut/', 'shut/in/', 'shut/in/3.txt', 'z/', 'z/y/', 'z/y/5.txt'];
  });

  it.each([403, 404, 410, 423])('is named, says so when its files are asked for, and hides nothing beside it: %s', async (status) => {
    refusing.set('shut/', status);
    const from = source();
    const folders = await from.listFolders();
    expect(paths(folders)).toEqual(['', 'a', 'shut', 'z', 'a/b', 'z/y']);
    // It would answer now. What it said to the walk stands for this pass, because what is in it was not named.
    refusing.clear();
    asked = [];
    const refusal = await from.listSince({ path: 'shut', name: 'shut' }).then(
      () => undefined,
      (err: unknown) => err,
    );
    expect(refusal).toBeInstanceOf(RemoteRefusal);
    expect((refusal as RemoteRefusal).status).toBe(status);
    expect(isAboutOneFolder(refusal), 'three of these beside each other are not the server failing').toBe(true);
    expect(asked).toEqual([]);
    // And the next pass asks again.
    const files = ['shut/in/3.txt', 'a/b/2.txt', 'z/y/5.txt'].sort((a, b) => a.localeCompare(b));
    expect(await pass(from)).toMatchObject({ files, shut: [] });
  });

  it('is named too when the server fails on it, and that may be the server', async () => {
    refusing.set('shut/', 503);
    const from = source();
    expect(paths(await from.listFolders())).toContain('shut');
    const refusal = await from.listSince({ path: 'shut', name: 'shut' }).catch((err: unknown) => err);
    expect((refusal as RemoteRefusal).status).toBe(503);
    expect(isAboutOneFolder(refusal)).toBe(false);
  });

  it('ends the walk as the third in a row on which the server failed, and does not ask the rest', async () => {
    tree = Array.from({ length: 200 }, (_, n) => `${n}/`);
    for (const path of tree) refusing.set(path, 500);
    await expect(source().listFolders()).rejects.toThrow('status 500');
    expect(asked.length).toBeLessThan(10);
  });

  it('does not, when others answered in between', async () => {
    tree = Array.from({ length: 60 }, (_, n) => `${n}/`);
    tree.forEach((path, n) => n % 10 === 0 && refusing.set(path, 500));
    expect(await source().listFolders()).toHaveLength(61);
  });

  it.each<[string, number | Error]>([
    ['a sign-in that ended', 401],
    ['a server that asks to slow down', 429],
    ['a connection that broke', new TypeError('fetch failed')],
  ])('ends the walk at once for %s', async (_what, refused) => {
    refusing.set('shut/', refused);
    await expect(source().listFolders()).rejects.toThrow(refused instanceof Error ? 'fetch failed' : `status ${refused}`);
  });

  it('ends it when it is the top', async () => {
    refusing.set('', 403);
    await expect(source().listFolders()).rejects.toThrow('status 403');
  });
});

describe('what else is asked of the folders', () => {
  it('is the top alone for a connection’s Test', async () => {
    tree = ['a/', 'a/b/', 'z/', '0.txt'];
    const { folders, truncated } = await source().listTopLevelFolders();
    expect(paths(folders)).toEqual(['', 'a', 'z']);
    expect(truncated).toBe(false);
    expect(asked).toEqual(['PROPFIND 1 /']);
  });

  it('ends at sixty-four levels, where a server shows a folder inside itself', async () => {
    contents = (folder) => [folder, `${folder}again/`];
    tree = Array.from({ length: 80 }, (_, n) => 'again/'.repeat(n + 1));
    await expect(source().listFolders()).rejects.toThrow('deeper than 64 levels');
    expect(asked).toHaveLength(65);
  });
});

/**
 * SERVERS THAT ARE NOT A NEXTCLOUD. The namespace is what an element is in, and
 * the prefix is the server's own. Each of these was answered, and read as an
 * account with nothing in it, or as files with no size and no version.
 */
describe('another server’s answer', () => {
  const reads = async (body: string) => {
    const from = new WebdavFileSource({ url: 'https://dav.example.test/home/', username: 'anna', password: 'fixture-not-a-password' } as never, {
      httpClient: { request: async () => ({ status: 207, headers: {}, body }) },
    } as never);
    const folders = paths(await from.listFolders());
    const { items } = await from.listSince({ path: '', name: '' });
    return { folders, files: items.map(({ item }) => [item.path, item.size, item.etag, item.modifiedAt]) };
  };
  const FILE = ['a&b.txt', 734_003_200, 'abc', '2026-01-02T03:04:05.000Z'];

  it('is read as Apache writes it: a prefix for the answer, and another for a file’s own', async () => {
    const own = 'xmlns:lp1="DAV:" xmlns:lp2="http://apache.org/dav/props/"';
    const answer =
      '<?xml version="1.0" encoding="utf-8"?>\n<D:multistatus xmlns:D="DAV:" xmlns:ns0="DAV:">\n' +
      `<D:response ${own}>\n<D:href>/home/</D:href>\n<D:propstat>\n<D:prop>\n<lp1:resourcetype><D:collection/></lp1:resourcetype>\n` +
      '<lp1:getetag>"1"</lp1:getetag>\n</D:prop>\n<D:status>HTTP/1.1 200 OK</D:status>\n</D:propstat>\n</D:response>\n' +
      `<D:response ${own}>\n<D:href>/home/map/</D:href>\n<D:propstat>\n<D:prop>\n<lp1:resourcetype><D:collection/></lp1:resourcetype>\n` +
      '</D:prop>\n<D:status>HTTP/1.1 200 OK</D:status>\n</D:propstat>\n</D:response>\n' +
      `<D:response ${own}>\n<D:href>/home/a&amp;b.txt</D:href>\n<D:propstat>\n<D:prop>\n<lp1:resourcetype/>\n` +
      '<lp1:creationdate>2026-01-02T03:04:05Z</lp1:creationdate>\n<lp1:getcontentlength>734003200</lp1:getcontentlength>\n' +
      '<lp1:getlastmodified>Fri, 02 Jan 2026 03:04:05 GMT</lp1:getlastmodified>\n<lp1:getetag>"abc"</lp1:getetag>\n' +
      '<D:getcontenttype>text/plain</D:getcontenttype>\n</D:prop>\n<D:status>HTTP/1.1 200 OK</D:status>\n</D:propstat>\n' +
      '<D:propstat>\n<D:prop>\n<D:displayname/>\n</D:prop>\n<D:status>HTTP/1.1 404 Not Found</D:status>\n</D:propstat>\n</D:response>\n</D:multistatus>\n';
    expect(await reads(answer)).toEqual({ folders: ['', 'map'], files: [FILE] });
  });

  it('is read with no prefix at all, and with one nobody expected', async () => {
    for (const p of ['', 'a:', 'ns0:', 'DAV-1.x:']) {
      const xmlns = p === '' ? 'xmlns="DAV:"' : `xmlns:${p.slice(0, -1)}="DAV:"`;
      const of = (path: string, props: string) =>
        `<${p}response><${p}href>/home/${path}</${p}href><${p}propstat><${p}prop>${props}</${p}prop><${p}status>HTTP/1.1 200 OK</${p}status></${p}propstat>` +
        // A name that only begins as one we read does.
        `<${p}responsedescription>collection</${p}responsedescription></${p}response>`;
      const folder = `<${p}resourcetype><${p}collection/></${p}resourcetype>`;
      const file =
        `<${p}resourcetype/><${p}getcontentlength>734003200</${p}getcontentlength><${p}getetag>"abc"</${p}getetag>` +
        `<${p}getlastmodified>Fri, 02 Jan 2026 03:04:05 GMT</${p}getlastmodified><${p}displayname>the collection</${p}displayname>`;
      expect(await reads(`<${p}multistatus ${xmlns}>${of('', folder)}${of('map/', folder)}${of('a%26b.txt', file)}</${p}multistatus>`), p || 'none').toEqual({
        folders: ['', 'map'],
        files: [FILE],
      });
    }
  });
});
