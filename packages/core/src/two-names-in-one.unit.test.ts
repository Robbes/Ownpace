// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * TWO NAMES THAT ARE ONE IN THE NEW ACCOUNT (0058 T19, 2026-12-31).
 *
 * Somebody renames *photos* to *Photos*. To Cirrux Drive that is the same folder, and in our books each
 * file in it was another one. What stood in its place was taken for the account's own: it was never
 * written to again, and the copy it really was went on the list of what was deleted. A file whose own name
 * changed so was refused, and told as deleted too. And of two folders *photos* and *Photos* beside each
 * other, a file that both have was passed over in the second without a word.
 *
 * Over the real pass and the real writers: Cirrux Drive's, against a Cirrux as strict as its page, and
 * WebDAV's, against a server that keeps an accent in one way, as a Nextcloud does, and one that does not.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, DELETION_CONFIRMATIONS, type FileSource, type FileTargetWriter, type RawFileItem } from '@openmig/shared';
import { CirruxDriveApi } from '../../connectors/src/cirrux-drive-api.ts';
import { CirruxDriveTarget } from '../../connectors/src/cirrux-drive-target.ts';
import { CirruxTokenProvider } from '../../connectors/src/cirrux-token-provider.ts';
import { FakeCirrux, MemoryRotatingGrantStore } from '../../connectors/src/__testing__/cirrux-fake.ts';
import { WebDAVTargetWriter, type HttpRequestOptions, type HttpResponse } from '../../engines/src/webdav-target-writer.ts';
import { runFileSync } from './dav-sync.ts';
import { someMayBeOne } from './two-names-in-one.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0058d019-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0058d019-e29b-41d4-a716-446655440002');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const folderOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/**
 * An old account whose files a test puts, renames and changes. It lists its folders in the order of a
 * dictionary, and with `sinceTheLastTime` only those files of a folder that came or changed since.
 */
function oldAccount(options: { readonly saysWhatAFolderHolds?: boolean; readonly sinceTheLastTime?: boolean } = {}) {
  const files = new Map<string, { readonly id: string; readonly text: string; readonly version: number }>();
  const cameAt = new Map<string, number>();
  let clock = 0;
  const cannotList = new Set<string>();
  let n = 0;
  const own = (folder: string) => [...files.keys()].filter((path) => folderOf(path) === folder).sort();
  const item = (path: string): RawFileItem['item'] => {
    const { id, text, version } = files.get(path)!;
    return { path, name: path.split('/').pop()!, isDirectory: false, size: text.length, modifiedAt: '2026-06-19T09:00:00Z', sourceRef: id, etag: `${id}.${version}`, mimeType: 'text/plain' };
  };
  const source = {
    listFolders: async () => ['', ...new Set([...files.keys()].map(folderOf).filter((folder) => folder !== ''))].sort().map((path) => ({ path })),
    listSince: async ({ path }: { path: string }, cursor?: { readonly value: string }) => {
      if (cannotList.has(path)) throw new Error('404 Not Found');
      const since = options.sinceTheLastTime ? Number(cursor?.value ?? 0) : 0;
      return { items: own(path).filter((one) => cameAt.get(one)! > since).map((one) => ({ item: item(one) })), nextCursor: { value: String(clock) } };
    },
    ...(options.saysWhatAFolderHolds === false ? {} : { listKeys: async ({ path }: { path: string }) => own(path) }),
    fetch: async (listed: RawFileItem['item']) => ({ item: listed, content: new TextEncoder().encode(files.get(listed.path)!.text) }),
  } as unknown as FileSource;
  return {
    source,
    cannotList,
    put(path: string, text: string): void {
      files.set(path, { id: `id-${(n += 1)}`, text, version: 1 });
      cameAt.set(path, (clock += 1));
    },
    change(path: string, text: string): void {
      files.set(path, { ...files.get(path)!, text, version: files.get(path)!.version + 1 });
      cameAt.set(path, (clock += 1));
    },
    remove: (path: string) => files.delete(path),
    /** A file, or a folder with everything in it. */
    rename(from: string, to: string): void {
      for (const [path, file] of [...files]) {
        if (path !== from && !path.startsWith(`${from}/`)) continue;
        files.delete(path);
        files.set(`${to}${path.slice(from.length)}`, file);
        cameAt.set(`${to}${path.slice(from.length)}`, (clock += 1));
      }
    },
  };
}

function migration(old: ReturnType<typeof oldAccount>, target: () => FileTargetWriter, ledger = new MemoryLedger()) {
  const cursors = new MemoryCursorStore();
  return {
    ledger,
    pass: () =>
      runFileSync({ tenantId: TENANT, mappingId: MAPPING, source: old.source, target: target(), ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true }),
    /** All that a person would read of it: what moved, what was deleted, and what failed. */
    async told(): Promise<string[]> {
      const named = async (key: string) => (await ledger.find(TENANT, MAPPING, 'file', key))?.naturalKey;
      return [
        ...(await Promise.all((await ledger.listMoves(TENANT, MAPPING, 'file')).map(async (move) => `moved: ${await named(move.naturalKeyHash)}`))),
        ...(await Promise.all((await ledger.listDeletions(TENANT, MAPPING, 'file')).map(async (gone) => `deleted: ${await named(gone.naturalKeyHash)}`))),
        ...(await ledger.listFailures(TENANT, MAPPING, 'file')).map(({ lastError }) => `not copied: ${lastError}`),
      ].sort();
    },
  };
}

function cirrux() {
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
    /** Each live file as Cirrux names it, with its text. */
    holds: () =>
      Object.fromEntries(
        [...fake.files.values()].filter((file) => !file.trashed).map((file) => [`${pathOf(file.folder_uuid)}${file.name}`, new TextDecoder().decode(file.bytes)] as const).sort(([a], [b]) => (a < b ? -1 : 1)),
      ),
  };
}

/** A WebDAV server. A Nextcloud keeps an accent in one way, whatever it is given; another one keeps what it is given. */
function webdav(ledger: MemoryLedger, options: { readonly keepsAccents: 'in one way' | 'as they come' }) {
  const ROOT = '/remote.php/dav/files/ana';
  const folders = new Set<string>([ROOT]);
  const files = new Map<string, { readonly text: string; readonly etag: string }>();
  const asked: string[] = [];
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
    if (method === 'MKCOL') return folders.has(at) ? say(405) : folders.has(parent) ? (folders.add(at), say(201)) : say(409);
    if (method === 'PUT') {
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
    const inIt = (path: string) => path.slice(0, path.lastIndexOf('/')) === at;
    return say(207, {}, `<d:multistatus xmlns:d="DAV:">${entry(at, true)}${[...folders].filter(inIt).map((one) => entry(one, true)).join('')}${[...files.keys()].filter(inIt).map((one) => entry(one, false)).join('')}</d:multistatus>`);
  };
  return {
    asked,
    has: (path: string, text: string) => files.set(`${ROOT}/${path}`, { text, etag: `"${(n += 1)}"` }),
    target: () =>
      new WebDAVTargetWriter({ url: `https://cloud.example${ROOT}`, username: 'ana', password: 'p' }, { ledger, tenantId: TENANT, mappingId: MAPPING, httpClient: { request } }) as unknown as FileTargetWriter,
    holds: () => Object.fromEntries([...files].map(([path, { text }]) => [path.slice(ROOT.length + 1), text] as const).sort(([a], [b]) => (a < b ? -1 : 1))),
  };
}

const passes = async (m: ReturnType<typeof migration>, times = DELETION_CONFIRMATIONS + 2) => {
  for (let i = 0; i < times; i += 1) await m.pass();
};
const NOTHING_TO_DO = { created: 0, updated: 0, adopted: 0, failed: 0 };

describe('at Cirrux Drive, a folder whose name changes in its capitals alone', () => {
  it('is the folder it was: nothing is copied again or told, and what changes in it still comes over', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('photos/a.txt', 'the first');
    old.put('photos/2025/b.txt', 'the second');
    const m = migration(old, there.target);
    await m.pass();
    old.rename('photos', 'Photos');
    expect(await m.pass()).toMatchObject(NOTHING_TO_DO);
    await passes(m);
    expect(await m.told()).toEqual([]);

    old.change('Photos/a.txt', 'the first, changed');
    old.put('Photos/c.txt', 'a new one');
    expect(await m.pass()).toMatchObject({ created: 1, updated: 1, adopted: 0 });
    expect(there.holds()).toEqual({ 'photos/2025/b.txt': 'the second', 'photos/a.txt': 'the first, changed', 'photos/c.txt': 'a new one' });
    expect(await m.pass()).toMatchObject(NOTHING_TO_DO);
  });

  it('and back again is that same folder as well', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('photos/a.txt', 'the first');
    const m = migration(old, there.target);
    await m.pass();
    for (const [from, to] of [['photos', 'Photos'], ['Photos', 'PHOTOS'], ['PHOTOS', 'photos']] as const) {
      old.rename(from, to);
      expect(await m.pass(), to).toMatchObject(NOTHING_TO_DO);
    }
    await passes(m);
    expect(await m.told()).toEqual([]);
    expect(there.holds()).toEqual({ 'photos/a.txt': 'the first' });
  });
});

describe('at Cirrux Drive, a file whose name changes in its capitals alone', () => {
  it('has its copy, and one that changed at the same time is written once more', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('report.txt', 'the report');
    old.put('plan.txt', 'the plan');
    const m = migration(old, there.target);
    await m.pass();
    old.rename('report.txt', 'Report.txt');
    old.rename('plan.txt', 'Plan.txt');
    old.change('Plan.txt', 'the plan, changed');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1, adopted: 0, failed: 0 });
    await passes(m);
    expect(await m.told()).toEqual([]);
    expect(there.holds()).toEqual({ 'plan.txt': 'the plan, changed', 'report.txt': 'the report' });
  });

  it('that moved from one folder to another of that same name is found at the end of the pass, once both were read', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('photos/a.txt', 'the first');
    old.put('photos/b.txt', 'the second');
    old.put('Photos/c.txt', 'the third');
    const m = migration(old, there.target);
    await m.pass();
    old.rename('photos/a.txt', 'Photos/a.txt');
    expect(await m.pass()).toMatchObject(NOTHING_TO_DO);
    await passes(m);
    expect(await m.told()).toEqual([]);
    expect(there.holds()).toEqual({ 'Photos/a.txt': 'the first', 'Photos/b.txt': 'the second', 'Photos/c.txt': 'the third' });
  });

  it('is left for the next pass while the folder that can tell cannot be read, and nothing is said of it', async () => {
    // One that names a file once: were its place in the listing kept, no pass would hear of this one again.
    const old = oldAccount({ sinceTheLastTime: true });
    const there = cirrux();
    old.put('photos/a.txt', 'the first');
    old.put('photos/b.txt', 'the second');
    old.put('Photos/c.txt', 'the third');
    const m = migration(old, there.target);
    await m.pass();
    old.rename('photos/a.txt', 'Photos/a.txt');
    old.cannotList.add('photos');
    expect(await m.pass()).toMatchObject(NOTHING_TO_DO);
    expect(await m.told()).toEqual([]);
    old.cannotList.clear();
    expect(await m.pass()).toMatchObject(NOTHING_TO_DO);
    await passes(m);
    expect(await m.told()).toEqual([]);
    old.change('Photos/a.txt', 'the first, changed');
    expect(await m.pass()).toMatchObject({ updated: 1 });
    expect(await m.told()).toEqual([]);
  });
});

describe('at Cirrux Drive, two files of the old account that are one there', () => {
  const refused = (path: string, other: string) =>
    `not copied: “${path}” was not copied. To the new account its name is the same as “${other}”, and that file has its copy there: capitals, or accents written ` +
    'in another way, make no difference. Give one of the two another name in the old account and try again, or leave this one behind.';

  it('in two folders beside each other: the second is not copied, and says so, and the others in it are', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('Photos/a.txt', 'one');
    old.put('photos/a.txt', 'another');
    old.put('photos/b.txt', 'a third');
    const m = migration(old, there.target);
    expect(await m.pass()).toMatchObject({ created: 2, adopted: 0, failed: 1, needsDecision: 1 });
    await passes(m);
    expect(await m.told()).toEqual([refused('photos/a.txt', 'Photos/a.txt')]);
    expect((await m.ledger.listFailures(TENANT, MAPPING, 'file'))[0]).toMatchObject({ category: 'format_refused', attempts: 1, needsDecision: true });
    expect(there.holds()).toEqual({ 'Photos/a.txt': 'one', 'Photos/b.txt': 'a third' });
  });

  it('each time it happens in one pass, also of what this pass copied itself', async () => {
    const old = oldAccount();
    const there = cirrux();
    // The second pair is copied after the first one had us read where our copies stand.
    for (const year of ['2024', '2025']) {
      old.put(`${year}/Photos/a.txt`, `one of ${year}`);
      old.put(`${year}/photos/a.txt`, `another of ${year}`);
    }
    const m = migration(old, there.target);
    expect(await m.pass()).toMatchObject({ created: 2, adopted: 0, failed: 2 });
    expect(await m.told()).toEqual([refused('2024/photos/a.txt', '2024/Photos/a.txt'), refused('2025/photos/a.txt', '2025/Photos/a.txt')]);
  });

  it('beside one that took over the copy in this same pass', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('photos/a.txt', 'one');
    const m = migration(old, there.target);
    await m.pass();
    old.rename('photos', 'PHOTOS');
    old.put('Photos/a.txt', 'another');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 0, adopted: 0, failed: 1 });
    expect(await m.told()).toEqual([refused('Photos/a.txt', 'PHOTOS/a.txt')]);
    expect(there.holds()).toEqual({ 'photos/a.txt': 'one' });
  });

  it('that both want the place of one that went away, which a folder still to be read has to say', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('photos/a.txt', 'the first');
    old.put('photos/b.txt', 'the second');
    const m = migration(old, there.target);
    await m.pass();
    old.rename('photos/a.txt', 'photos/c.txt');
    old.put('Photos/A.txt', 'one');
    old.put('Photos/a.txt', 'another');
    expect(await m.pass()).toMatchObject({ created: 1, updated: 1, adopted: 0, failed: 1 });
    expect((await m.told()).filter((line) => line.startsWith('not'))).toEqual([refused('Photos/a.txt', 'Photos/A.txt')]);
    expect(there.holds()).toEqual({ 'photos/a.txt': 'one', 'photos/b.txt': 'the second', 'photos/c.txt': 'the first' });
  });

  it('in one folder, where the listing has both at once', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('Report.txt', 'one');
    old.put('report.txt', 'another');
    const m = migration(old, there.target);
    expect(await m.pass()).toMatchObject({ created: 1, adopted: 0, failed: 1 });
    expect(await m.told()).toEqual([refused('report.txt', 'Report.txt')]);
    expect(there.holds()).toEqual({ 'Report.txt': 'one' });
  });

  it('are both copied once their owner gave one another name, and tried again', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('Report.txt', 'one');
    old.put('report.txt', 'another');
    const m = migration(old, there.target);
    await m.pass();
    old.rename('Report.txt', 'Report 2024.txt');
    const [failed] = await m.ledger.listFailures(TENANT, MAPPING, 'file');
    await m.ledger.resolveFailure(TENANT, MAPPING, failed!.naturalKeyHash, 'retry');
    expect(await m.pass()).toMatchObject({ created: 1, failed: 0 });
    await passes(m);
    expect(there.holds()).toEqual({ 'Report 2024.txt': 'one', 'Report.txt': 'another' });
    expect((await m.told()).filter((line) => !line.startsWith('moved')), 'nothing failed, and nothing is gone').toEqual([]);
  });

  it('and one that is there from an export, which cannot say what a folder holds, is refused as well', async () => {
    const old = oldAccount({ saysWhatAFolderHolds: false });
    const there = cirrux();
    old.put('Photos/a.txt', 'one');
    old.put('photos/a.txt', 'another');
    const m = migration(old, there.target);
    expect(await m.pass()).toMatchObject({ created: 1, adopted: 0, failed: 1 });
    expect(await m.pass()).toMatchObject({ created: 0, adopted: 0 });
    expect(await m.told()).toEqual([refused('photos/a.txt', 'Photos/a.txt')]);
  });

  it('nor does an export say that the other one is gone: then too it is said, and not waited for', async () => {
    const old = oldAccount({ saysWhatAFolderHolds: false });
    const there = cirrux();
    old.put('photos/a.txt', 'one');
    old.put('photos/b.txt', 'two');
    old.put('Photos/c.txt', 'three');
    const m = migration(old, there.target);
    await m.pass();
    old.rename('photos/a.txt', 'Photos/a.txt');
    expect(await m.pass()).toMatchObject({ created: 0, adopted: 0, failed: 1 });
    expect(await m.told()).toContain(refused('Photos/a.txt', 'photos/a.txt'));
  });

  it('is said of a copy that is there, and not of one that its owner had removed while the pass ran', async () => {
    const old = oldAccount();
    const there = cirrux();
    old.put('photos/a.txt', 'one');
    const m = migration(old, there.target);
    await m.pass();
    old.put('Photos/a.txt', 'another');
    const stood = m.ledger.whereCopiesStand.bind(m.ledger);
    vi.spyOn(m.ledger, 'whereCopiesStand').mockImplementation(async (...asked) => {
      const copies = await stood(...asked);
      const row = (await m.ledger.find(TENANT, MAPPING, 'file', copies[0]!.naturalKeyHash))!;
      await m.ledger.recordUpdate({ ...row, status: 'tombstoned' });
      return copies;
    });
    expect(await m.pass()).toMatchObject({ failed: 0 });
  });
});

describe('what the new account had before', () => {
  it('is taken as it is, also under other capitals, and is not written to', async () => {
    const old = oldAccount();
    const there = cirrux();
    const first = migration(old, there.target);
    old.put('Photos/a.txt', 'what the account had');
    await first.pass();
    // Another migration, which knows nothing of that one.
    old.rename('Photos', 'photos');
    old.change('photos/a.txt', 'the old account’s');
    const second = migration(old, there.target, new MemoryLedger());
    expect(await second.pass()).toMatchObject({ created: 0, adopted: 1, failed: 0 });
    expect(there.holds()).toEqual({ 'Photos/a.txt': 'what the account had' });
  });
});

const DECOMPOSED = 'Cafe\u0301';
const COMPOSED = 'Caf\u00e9';

describe('a name whose accent is written in another way', () => {
  it('is the same file at a Nextcloud, where a folder and a file were given the other one', async () => {
    const old = oldAccount();
    const ledger = new MemoryLedger();
    const there = webdav(ledger, { keepsAccents: 'in one way' });
    old.put(`${DECOMPOSED}/menu.txt`, 'the menu');
    old.put(`${DECOMPOSED}.txt`, 'the address');
    const m = migration(old, there.target, ledger);
    expect(await m.pass()).toMatchObject({ created: 2 });
    old.rename(DECOMPOSED, COMPOSED);
    old.rename(`${DECOMPOSED}.txt`, `${COMPOSED}.txt`);
    expect(await m.pass()).toMatchObject(NOTHING_TO_DO);
    await passes(m);
    expect(await m.told()).toEqual([]);
    old.change(`${COMPOSED}/menu.txt`, 'the menu, changed');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1 });
    expect(there.holds()).toEqual({ [`${COMPOSED}.txt`]: 'the address', [`${COMPOSED}/menu.txt`]: 'the menu, changed' });
  });

  it('is one of two at a Nextcloud, where the old account has both: the second says so', async () => {
    const old = oldAccount();
    const ledger = new MemoryLedger();
    const there = webdav(ledger, { keepsAccents: 'in one way' });
    old.put(`${DECOMPOSED}.txt`, 'one');
    old.put(`${COMPOSED}.txt`, 'another');
    const m = migration(old, there.target, ledger);
    expect(await m.pass()).toMatchObject({ created: 1, adopted: 0, failed: 1 });
    expect(await m.told()).toHaveLength(1);
    expect(Object.values(there.holds())).toEqual(['one']);
  });

  it('is a file of its own at a server that keeps the two apart, and costs a question only there', async () => {
    const old = oldAccount();
    const ledger = new MemoryLedger();
    const there = webdav(ledger, { keepsAccents: 'as they come' });
    old.put(`${DECOMPOSED}.txt`, 'one');
    old.put(`${COMPOSED}.txt`, 'another');
    old.put('plain.txt', 'a third');
    const m = migration(old, there.target, ledger);
    expect(await m.pass()).toMatchObject({ created: 3, failed: 0 });
    expect(there.holds()).toEqual({ [`${DECOMPOSED}.txt`]: 'one', [`${COMPOSED}.txt`]: 'another', 'plain.txt': 'a third' });
    expect(there.asked.filter((one) => one.startsWith('PROPFIND')), 'the top, and the one that has a twin').toEqual(['PROPFIND ', `PROPFIND /${COMPOSED}.txt`]);
  });

  it('capitals are another file at a Nextcloud, as they always were', async () => {
    const old = oldAccount();
    const ledger = new MemoryLedger();
    const there = webdav(ledger, { keepsAccents: 'in one way' });
    old.put('Report.txt', 'one');
    old.put('report.txt', 'another');
    const m = migration(old, there.target, ledger);
    expect(await m.pass()).toMatchObject({ created: 2, failed: 0 });
    expect(there.holds()).toEqual({ 'Report.txt': 'one', 'report.txt': 'another' });
  });
});

describe('files that may be one go one at a time', () => {
  it.each([
    [['a.txt', 'b.txt'], false],
    [['a.txt', 'A.txt'], true],
    [[`${DECOMPOSED}.txt`, `${COMPOSED}.txt`], true],
    [[], false],
  ])('%j: %s', (paths, together) => {
    expect(someMayBeOne(paths)).toBe(together);
  });
});
