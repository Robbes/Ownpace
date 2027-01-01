// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FILE THAT LANDED, AND WHOSE ANSWER NOBODY HEARD (workplan 0149 T8, 2026-12-31).
 *
 * Nextcloud puts a large file together from its pieces, and a proxy in front of it stops waiting after a minute: 504.
 * The file is there all the same. Asked again, the server refuses, because something is in its place. That was our own
 * copy, and it went on record as one the person had already: what changed in it later never came over, and nobody could
 * have it removed. Of most servers this went for every file that takes longer than their proxy waits.
 *
 * Now what stands there is looked at: as many bytes, and the date that we gave it, and no version that was there before.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, fileNaturalKeyHash, type FileSource, type FileTargetWriter, type RawFileItem } from '@openmig/shared';
import { MemoryLedger } from '../../core/src/__testing__/memory.ts';
import { runFileSync } from '../../core/src/dav-sync.ts';
import { WebDAVTargetWriter } from './webdav-target-writer.ts';

const TENANT = asTenantId('01490008-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('01490008-e29b-41d4-a716-446655440002');
const FILES = '/remote.php/dav/files/ana/';
const OWN_DATE = '2025-04-10T08:30:00.000Z';
const TODAY = Date.parse('2026-12-31T22:00:00Z');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
  vi.stubGlobal('setTimeout', ((run: () => void) => (queueMicrotask(run), 0)) as unknown as typeof setTimeout);
});

interface Stored {
  readonly bytes: Uint8Array;
  readonly at: number;
  readonly etag: string;
}

/** What becomes of a write: heard of, or stored and then a 504, or stored and then the connection breaks, or lost with a 504. */
type Answer = 'heard' | '504' | 'cut off' | 'lost';

/** A Nextcloud behind a proxy: its files, the pieces of one that is being sent, and what is heard of the next writes. */
function nextcloud({ keepsDates = true }: { keepsDates?: boolean } = {}) {
  const files = new Map<string, Stored>();
  const uploads = new Map<string, Map<string, Uint8Array>>();
  let answers: Answer[] = [];
  let n = 0;
  const asked: string[] = [];
  const say = (status: number, body = '', headers: Record<string, string> = {}) => ({ status, body, headers });
  const store = (path: string, bytes: Uint8Array, seconds: string | undefined) =>
    void files.set(path, { bytes, at: keepsDates && seconds !== undefined ? Number(seconds) * 1000 : TODAY, etag: `v${(n += 1)}` });
  const stored = (answer: Answer, write: () => void, status: number, etag: () => string) => {
    if (answer !== 'lost') write();
    if (answer === 'cut off') throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }) });
    return answer === 'heard' ? say(status, '', { etag: `"${etag()}"` }) : say(504, '<html>504 Gateway Time-out</html>');
  };
  const described = (path: string, { bytes, at, etag }: Stored) =>
    `<d:response><d:href>${FILES}${path}</d:href><d:propstat><d:prop><d:resourcetype/><d:getcontentlength>${bytes.byteLength}</d:getcontentlength><d:getlastmodified>${new Date(at).toUTCString()}</d:getlastmodified><d:getetag>&quot;${etag}&quot;</d:getetag></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  const request = async ({ method, url, body, headers = {} }: { method: string; url: string; body?: unknown; headers?: Record<string, string> }) => {
    const path = decodeURIComponent(new URL(url).pathname);
    const header = (name: string) => Object.entries(headers).find(([key]) => key.toLowerCase() === name)?.[1];
    asked.push(`${method} ${path.replace(FILES, '').replace(/ownpace-[0-9a-f-]+/, 'pieces')}`);
    if (path.includes('/uploads/')) {
      const [folder, piece] = path.split('/uploads/ana/')[1]!.split('/');
      if (method === 'MKCOL') return uploads.set(folder!, new Map()), say(201);
      if (method === 'DELETE') return say(uploads.delete(folder!) ? 204 : 404);
      if (method === 'PUT') return uploads.get(folder!)!.set(piece!, new Uint8Array(await new Response(body as Uint8Array<ArrayBuffer>).arrayBuffer())), say(201);
      const to = decodeURIComponent(new URL(header('destination')!).pathname).replace(FILES, '');
      const pieces = uploads.get(folder!);
      if (!pieces) return say(404, '<s:message>File not found: .file</s:message>');
      const there = files.get(to);
      if (there && header('overwrite') === 'F') return say(412);
      if (header('if') !== undefined && !header('if')!.includes(`"${there?.etag}"`)) return say(412);
      const whole = Buffer.concat([...pieces].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, bytes]) => bytes));
      const answer = answers.shift() ?? 'heard';
      return stored(answer, () => (store(to, whole, header('x-oc-mtime')), uploads.delete(folder!)), there ? 204 : 201, () => files.get(to)!.etag);
    }
    const name = path.replace(FILES, '');
    const there = files.get(name);
    if (method === 'PROPFIND') {
      const under = [...files].filter(([at]) => (header('depth') === '0' ? at === name : true));
      if (header('depth') === '0' && under.length === 0 && name !== '') return say(404);
      return say(207, `<d:multistatus xmlns:d="DAV:">${under.map(([at, file]) => described(at, file)).join('')}</d:multistatus>`);
    }
    if (method === 'HEAD') return there ? say(200, '', { etag: `"${there.etag}"` }) : say(404);
    if (method === 'PUT') {
      const bytes = new Uint8Array(await new Response(body as Uint8Array<ArrayBuffer>).arrayBuffer());
      if (header('if-none-match') === '*' && there) return say(412);
      if (header('if-match') !== undefined && header('if-match') !== `"${there?.etag}"`) return say(412);
      return stored(answers.shift() ?? 'heard', () => store(name, bytes, header('x-oc-mtime')), there ? 204 : 201, () => files.get(name)!.etag);
    }
    return say(201);
  };
  return {
    files,
    asked,
    hears: (...next: Answer[]) => void (answers = next),
    /** Somebody puts a file there, by hand or in place of ours. */
    putsThere: (path: string, text: string, date = TODAY) => void files.set(path, { bytes: new TextEncoder().encode(text), at: date, etag: `v${(n += 1)}` }),
    text: (path: string) => new TextDecoder().decode(files.get(path)?.bytes),
    writer: (ledger: MemoryLedger) =>
      new WebDAVTargetWriter(
        { url: `https://cloud.example.org${FILES}`, username: 'ana', password: 'app-password', uploadChunkBytes: 8 },
        { ledger, tenantId: TENANT, mappingId: MAPPING, httpClient: { request } as never },
      ),
  };
}

/** A file of the old account, handed over whole or as a stream. */
function file(text: string, { streamed = false, date = OWN_DATE }: { streamed?: boolean; date?: string } = {}): RawFileItem {
  const bytes = new TextEncoder().encode(text);
  const item = { path: 'film.mp4', name: 'film.mp4', isDirectory: false, size: bytes.byteLength, modifiedAt: date, sourceRef: 'a1' } as RawFileItem['item'];
  return streamed
    ? { item, body: { sizeBytes: bytes.byteLength, open: async () => new Blob([bytes]).stream() as ReadableStream<Uint8Array> } }
    : { item, content: bytes };
}
/** The writer lists a folder once, and does not see what somebody puts in it after that. */
const looksAtTheFolder = (writer: WebDAVTargetWriter) =>
  writer.upsertFile('', { item: { ...file('x').item, path: 'other.txt' }, content: new TextEncoder().encode('x') } as RawFileItem);
const KEY = fileNaturalKeyHash('film.mp4');
const row = (ledger: MemoryLedger) => ledger.find(TENANT, MAPPING, 'file', KEY);
const failed = (ledger: MemoryLedger, words: string, side: 'source' | 'target' = 'target') =>
  ledger.recordFailure(
    { tenantId: TENANT, mappingId: MAPPING, itemType: 'file', naturalKeyHash: KEY, contentHash: side === 'target' ? 'what it says' : '', targetId: '', createdAt: OWN_DATE, collection: '' },
    words,
    { side },
  );

/** Small enough for one request, streamed in one request, and in pieces. */
const WAYS = [
  ['in one request', 'short', false],
  ['as a stream', 'short', true],
  ['in pieces', 'a film that takes a while', true],
] as const;

describe.each(WAYS)('a file that goes up %s', (_way, text, streamed) => {
  it.each(['504', 'cut off'] as const)('and landed behind a %s is ours', async (answer) => {
    const cloud = nextcloud();
    const ledger = new MemoryLedger();
    cloud.hears(answer);
    const made = await cloud.writer(ledger).upsertFile('', file(text, { streamed }), { sourceVersion: 's1' });
    expect(made).toMatchObject({ targetId: 'film.mp4', created: true, targetVersion: cloud.files.get('film.mp4')!.etag });
    expect(made.adopted).toBeUndefined();
    expect(await row(ledger)).not.toMatchObject({ status: 'adopted' });
    expect(cloud.asked.filter((said) => said.startsWith('DELETE')), 'the server took the pieces away itself').toEqual([]);
  });

  it.each(['504', 'cut off'] as const)('and is written over behind a %s, stays ours', async (answer) => {
    const cloud = nextcloud();
    const writer = cloud.writer(new MemoryLedger());
    const first = await writer.upsertFile('', file(text, { streamed }));
    cloud.hears(answer);
    const again = await writer.upsertFile('', file(`${text}!`, { streamed, date: '2026-01-02T03:04:05Z' }), { overwrite: true, expectedTargetVersion: first.targetVersion! });
    expect(again).toMatchObject({ updated: true, targetVersion: cloud.files.get('film.mp4')!.etag });
    expect(again.conflicted).toBeUndefined();
    expect(cloud.text('film.mp4')).toBe(`${text}!`);
  });

  it('is sent again when the try before it was lost', async () => {
    const cloud = nextcloud();
    cloud.hears('lost', 'lost');
    expect(await cloud.writer(new MemoryLedger()).upsertFile('', file(text, { streamed }))).toMatchObject({ created: true });
    expect(cloud.text('film.mp4')).toBe(text);
  });

  it('and that somebody else put there meanwhile, stays theirs', async () => {
    const cloud = nextcloud();
    const writer = cloud.writer(new MemoryLedger());
    await looksAtTheFolder(writer);
    cloud.putsThere('film.mp4', 'z'.repeat(text.length));
    cloud.hears('lost');
    expect(await writer.upsertFile('', file(text, { streamed }))).toMatchObject({ created: false, adopted: true });
    expect(cloud.text('film.mp4')).toBe('z'.repeat(text.length));
  });

  it('and that was there already when we came, stays theirs, though it is the same', async () => {
    const cloud = nextcloud();
    const writer = cloud.writer(new MemoryLedger());
    await looksAtTheFolder(writer);
    cloud.putsThere('film.mp4', text, Date.parse(OWN_DATE));
    expect(await writer.upsertFile('', file(text, { streamed }))).toMatchObject({ created: false, adopted: true });
  });

  it('and whose change never arrived is not taken for changed, though its size and date are the same', async () => {
    const cloud = nextcloud();
    const writer = cloud.writer(new MemoryLedger());
    const first = await writer.upsertFile('', file(text, { streamed }));
    cloud.hears('lost', 'lost', 'lost', 'lost', 'lost');
    const changed = file(`${text.slice(0, -1)}?`, { streamed });
    await expect(writer.upsertFile('', changed, { overwrite: true, expectedTargetVersion: first.targetVersion! })).rejects.toThrow('504');
    expect(cloud.text('film.mp4')).toBe(text);
  });

  it('and that was edited in the new account, is not written over', async () => {
    const cloud = nextcloud();
    const writer = cloud.writer(new MemoryLedger());
    const first = await writer.upsertFile('', file(text, { streamed }));
    cloud.putsThere('film.mp4', 'q'.repeat(text.length + 1));
    cloud.hears('lost');
    expect(await writer.upsertFile('', file(`${text}!`, { streamed }), { overwrite: true, expectedTargetVersion: first.targetVersion! })).toMatchObject({ conflicted: true });
    expect(cloud.text('film.mp4')).toBe('q'.repeat(text.length + 1));
  });
});

describe('a file of which the pass before heard nothing', () => {
  const GAVE_UP = 'MOVE failed for film.mp4 (assembling 4 pieces, Nextcloud chunked upload) with status 504: Gateway Time-out';

  it('and that landed after that pass, is ours', async () => {
    const cloud = nextcloud();
    const ledger = new MemoryLedger();
    await failed(ledger, GAVE_UP);
    cloud.putsThere('film.mp4', 'a film', Date.parse(OWN_DATE));
    const made = await cloud.writer(ledger).upsertFile('', file('a film'));
    expect(made).toMatchObject({ created: true, targetVersion: 'v1' });
    expect(cloud.asked.filter((said) => said.startsWith('PUT'))).toEqual([]);
  });

  it.each([
    ['with other words in it', 'a flim', Date.parse('2025-04-11T00:00:00Z'), GAVE_UP],
    ['of another size', 'a film of another size', Date.parse(OWN_DATE), GAVE_UP],
    ['put there by hand after a clear refusal', 'a film', Date.parse(OWN_DATE), 'PUT failed for film.mp4 with status 413: too large'],
  ])('stays somebody else’s: %s', async (_what, text, at, words) => {
    const cloud = nextcloud();
    const ledger = new MemoryLedger();
    await failed(ledger, words);
    cloud.putsThere('film.mp4', text, at);
    expect(await cloud.writer(ledger).upsertFile('', file('a film'))).toMatchObject({ created: false, adopted: true });
  });

  it('and whose change landed after that pass, stays ours', async () => {
    const cloud = nextcloud();
    const ledger = new MemoryLedger();
    const writer = cloud.writer(ledger);
    const first = await writer.upsertFile('', file('a film'));
    cloud.putsThere('film.mp4', 'a longer film', Date.parse('2026-01-02T03:04:05Z'));
    await ledger.recordFailure((await row(ledger))!, GAVE_UP, { side: 'target' });
    const again = await cloud.writer(ledger).upsertFile('', file('a longer film', { date: '2026-01-02T03:04:05Z' }), { overwrite: true, expectedTargetVersion: first.targetVersion! });
    expect(again).toMatchObject({ updated: true, targetVersion: 'v2' });
  });
});

it('a file that we never got from the old account, and that somebody copied over by hand, is theirs', async () => {
  const cloud = nextcloud();
  const ledger = new MemoryLedger();
  await failed(ledger, 'fetch failed', 'source');
  cloud.putsThere('film.mp4', 'short', Date.parse(OWN_DATE));
  expect(await cloud.writer(ledger).upsertFile('', file('short'), { sourceVersion: 's1' })).toMatchObject({ created: false, adopted: true });
});

describe('and the last of several tries is the one that counts', () => {
  it('what landed unheard at a later one is ours, though the first could not read it', async () => {
    const cloud = nextcloud();
    const ledger = new MemoryLedger();
    await failed(ledger, 'fetch failed', 'source');
    await failed(ledger, 'PUT failed for film.mp4 with status 504');
    cloud.putsThere('film.mp4', 'short', Date.parse(OWN_DATE));
    expect(await cloud.writer(ledger).upsertFile('', file('short'), { sourceVersion: 's1' })).toMatchObject({ created: true });
  });

  it('what was refused first, and could not be read at the next, is theirs when somebody copied it over', async () => {
    const cloud = nextcloud();
    const ledger = new MemoryLedger();
    await failed(ledger, 'PUT failed for film.mp4 with status 403');
    await failed(ledger, 'fetch failed', 'source');
    cloud.putsThere('film.mp4', 'short', Date.parse(OWN_DATE));
    expect(await cloud.writer(ledger).upsertFile('', file('short'), { sourceVersion: 's1' })).toMatchObject({ created: false, adopted: true });
  });
});

it('a large file whose reading broke off on the way, and that somebody copied over by hand, is theirs', async () => {
  // Over the real pass: a large one is sent while it is read, and the old account’s connection breaks.
  const cloud = nextcloud();
  const ledger = new MemoryLedger();
  const text = 'a film that takes a while';
  let breaks = true;
  const stream = () => (breaks ? new ReadableStream<Uint8Array>({ pull: (to) => to.error(new TypeError('fetch failed')) }) : new Blob([text]).stream());
  const source = {
    listFolders: async () => [{ path: '', name: '' }],
    listSince: async () => ({ items: [{ item: file(text).item }], nextCursor: { value: 'x' } }),
    fetch: async (raw: RawFileItem) => ({ ...raw, body: { sizeBytes: text.length, open: async () => stream() } }),
  } as unknown as FileSource;
  const pass = () => runFileSync({ tenantId: TENANT, mappingId: MAPPING, source, target: cloud.writer(ledger) as unknown as FileTargetWriter, ledger, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true });
  await pass();
  expect(await row(ledger)).toMatchObject({ status: 'failed' });
  cloud.putsThere('film.mp4', text, Date.parse(OWN_DATE));
  breaks = false;
  await pass();
  expect(await row(ledger)).toMatchObject({ status: 'adopted' });
});

it('at a server that keeps no dates nothing is proven, and the copy counts as theirs, as it always did', async () => {
  const cloud = nextcloud({ keepsDates: false });
  cloud.hears('504');
  expect(await cloud.writer(new MemoryLedger()).upsertFile('', file('short'))).toMatchObject({ created: false, adopted: true });
});

it('a write that is heard of asks nothing more', async () => {
  const cloud = nextcloud();
  await cloud.writer(new MemoryLedger()).upsertFile('', file('short'));
  expect(cloud.asked.filter((said) => said.startsWith('PUT') || said.startsWith('PROPFIND film'))).toEqual(['PUT film.mp4']);
});
