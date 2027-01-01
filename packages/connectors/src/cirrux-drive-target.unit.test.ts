// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * FILES INTO CIRRUX DRIVE, AGAINST A CIRRUX AS STRICT AS ITS PAGE (workplan
 * 0160 T5).
 *
 * Every behaviour the writer promises, over `FakeCirrux`
 * (`__testing__/cirrux-fake.ts`): folders by name under Cirrux's own rule, the
 * simple upload streamed with the source's modification time, an existing
 * file adopted and a case-variant refused, a changed file replaced under
 * `base_ctag` and encrypted in Cirrux's format, an edit in Cirrux kept, an
 * approved removal moved to the trash and never deleted, the storage pool read
 * before the first upload, a `429` waited out, and a file over 100 MB said to
 * wait, before a byte is read.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { classifyFailure, isAboutOneFolder, isDecisionError, loggableWords, statedFailureCategoryOf, type RawFileItem } from '@openmig/shared';
import { CirruxDriveApi } from './cirrux-drive-api.ts';
import { CirruxDriveTarget, cirruxNameKey, parseCirruxTargetVersion } from './cirrux-drive-target.ts';
import { CirruxTokenProvider } from './cirrux-token-provider.ts';
import { FakeCirrux, MemoryRotatingGrantStore } from './__testing__/cirrux-fake.ts';

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const bytes = (text: string) => new TextEncoder().encode(text);

interface Setup {
  chunkSize?: number;
  simpleMax?: number;
  prefix?: string;
  waits?: number[];
  now?: () => number;
  /** What Cirrux answers to every new folder, instead of making it. */
  toANewFolder?: { status: number; error: string; error_description: string };
}

function setup(p: Setup = {}) {
  const cirrux = new FakeCirrux({ refreshToken: 'rt-0', chunkSize: p.chunkSize ?? 64 });
  const store = new MemoryRotatingGrantStore('rt-0');
  const sleep = async (ms: number) => {
    p.waits?.push(ms);
  };
  const tokens = new CirruxTokenProvider({ clientId: 'test-client', store, fetchImpl: cirrux.fetch, sleep });
  const { toANewFolder } = p;
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) =>
    toANewFolder && init?.method === 'POST' && String(input).endsWith('/drive/folders')
      ? new Response(JSON.stringify(toANewFolder), { status: toANewFolder.status, headers: { 'content-type': 'application/json' } })
      : cirrux.fetch(input, init)) as typeof fetch;
  const api = new CirruxDriveApi({ tokens, fetchImpl, partFetch: cirrux.partFetch, sleep });
  const target = new CirruxDriveTarget({
    api,
    simpleUploadMaxBytes: p.simpleMax ?? 1000,
    ...(p.prefix ? { targetFolderPrefix: p.prefix } : {}),
    ...(p.now ? { now: p.now } : {}),
  });
  return { cirrux, target, store, api };
}

function raw(path: string, content: Uint8Array, over: Partial<RawFileItem['item']> = {}): RawFileItem {
  return {
    item: {
      path,
      name: path.split('/').pop()!,
      isDirectory: false,
      size: content.byteLength,
      modifiedAt: '2026-06-19T11:12:58+02:00',
      sourceRef: path,
      mimeType: 'text/plain',
      ...over,
    },
    content,
  };
}

/** The same file, handed over as a stream in small pieces, as a large file is. */
function streamed(path: string, content: Uint8Array): RawFileItem {
  return {
    item: { path, name: path.split('/').pop()!, isDirectory: false, size: content.byteLength, modifiedAt: '2026-06-19T09:00:00Z', sourceRef: path },
    body: {
      sizeBytes: content.byteLength,
      open: async () => {
        let at = 0;
        return new ReadableStream<Uint8Array>({
          pull(c) {
            if (at >= content.byteLength) return c.close();
            c.enqueue(content.slice(at, at + 13));
            at += 13;
          },
        });
      },
    },
  };
}

const posts = (cirrux: FakeCirrux, path: string) => cirrux.requests.filter((r) => r.method === 'POST' && r.path === path);

describe('folders, by name, under Cirrux’s own rule', () => {
  it('creates a nested folder root first, and asks for each segment once a pass', async () => {
    const { cirrux, target } = setup();
    const id = await target.ensureDirectory({ path: 'Documents/Taxes/2026' });
    await target.ensureDirectory({ path: 'Documents/Taxes' });
    await target.ensureDirectory({ path: 'Documents/Taxes/2026' });
    expect(posts(cirrux, '/drive/folders').map((r) => (r.body as { name: string }).name)).toEqual(['Documents', 'Taxes', '2026']);
    expect(cirrux.folders.get(id)?.name).toBe('2026');
  });

  it('asks for the top folder too, with the listing its first file reads: a sign-in that ended is met there', async () => {
    const { cirrux, target } = setup();
    expect(await target.ensureDirectory({ path: '' })).toBe('');
    const listings = () => cirrux.requests.filter((r) => r.method === 'GET' && r.path === '/drive/files').length;
    expect(listings()).toBe(1);
    await target.upsertFile('', raw('plan.txt', bytes('plan')));
    expect(listings(), 'asked twice').toBe(1);

    const later = setup();
    later.cirrux.liveRefresh = undefined;
    const refused: unknown = await later.target.ensureDirectory({ path: '' }).then(
      () => undefined,
      (err: unknown) => err,
    );
    expect(classifyFailure((refused as Error).message, 'target', statedFailureCategoryOf(refused))).toBe('auth_expired');
  });

  it('finds the person’s own folder whatever its capitals and Unicode form, and makes no second one', async () => {
    const { cirrux, target } = setup();
    const photos = cirrux.addFolder('photos');
    const cafe = cirrux.addFolder('Café Notes'); // decomposed é
    expect(await target.ensureDirectory({ path: 'Photos' })).toBe(photos.uuid);
    expect(await target.ensureDirectory({ path: 'CAFÉ notes' })).toBe(cafe.uuid); // composed É
    expect(posts(cirrux, '/drive/folders')).toHaveLength(0);
  });

  it('a folder made between the listing and the create is found again, not made twice', async () => {
    const { cirrux, target } = setup();
    await target.ensureDirectory({ path: 'Shared' });
    // The listing of Shared is cached by the next call; the person makes the
    // folder just before ours is created.
    const shared = [...cirrux.folders.values()].find((f) => f.name === 'Shared')!;
    await target.findFileByNaturalKey('', 'Shared/x.txt');
    const theirs = cirrux.addFolder('Plans', shared.uuid);
    expect(await target.ensureDirectory({ path: 'Shared/plans' })).toBe(theirs.uuid);
  });

  it('refuses a name Cirrux would refuse, before asking', async () => {
    const { cirrux, target } = setup();
    await expect(target.ensureDirectory({ path: 'ok/..' })).rejects.toThrow(/does not take as a name/);
    await expect(target.ensureDirectory({ path: 'tab\there' })).rejects.toThrow(/control character/);
    await expect(target.ensureDirectory({ path: 'x'.repeat(256) })).rejects.toThrow(/255/);
    expect(posts(cirrux, '/drive/folders').map((r) => (r.body as { name: string }).name)).toEqual(['ok']);
    // Each about that folder alone, so the pass leaves it out and goes on.
    const refusal = await target.ensureDirectory({ path: 'Tax/re\nceipts' }).catch((e: unknown) => e);
    expect(isAboutOneFolder(refusal)).toBe(true);
    expect(loggableWords(refusal)).not.toMatch(/Tax|ceipts/);
    // A name Cirrux will not store (0160, T2b), said as one.
    const failure = await target.ensureDirectory({ path: 'tab\there' }).catch((e: unknown) => e);
    expect(statedFailureCategoryOf(failure)).toBe('format_refused');
  });

  it.each([
    [422, 'too_many_folders', 'No room for Tax returns here.', true],
    [500, 'server_error', 'Something went wrong.', false],
  ])('a new folder Cirrux answers %i to: about that folder alone when it refused it, not when it broke', async (status, error, says, aboutIt) => {
    const { target } = setup({ toANewFolder: { status, error, error_description: says } });

    const failure = (await target.ensureDirectory({ path: 'Tax returns' }).catch((e: unknown) => e)) as Error;

    expect(failure.message).toContain(says);
    expect(isAboutOneFolder(failure)).toBe(aboutIt);
    expect(loggableWords(failure)).not.toMatch(/tax returns/i);
  });

  it('a new folder whose name a file holds is about that folder alone', async () => {
    const { target } = setup({ toANewFolder: { status: 422, error: 'name_taken', error_description: 'Taken.' } });

    const failure = (await target.ensureDirectory({ path: 'Tax returns' }).catch((e: unknown) => e)) as Error;

    expect(failure.message).toContain('A file may hold the name');
    expect(isAboutOneFolder(failure)).toBe(true);
    expect(loggableWords(failure)).not.toMatch(/tax returns/i);
  });

  it('keys names the way Cirrux compares them: trimmed, composed, without capitals', () => {
    expect(cirruxNameKey('  Café.PDF ')).toBe(cirruxNameKey('café.pdf'));
  });
});

describe('a new file: the simple upload', () => {
  it('uploads into its folder with the source’s modification time, and records its version', async () => {
    const { cirrux, target } = setup();
    await target.ensureDirectory({ path: 'Receipts' });
    const result = await target.upsertFile('', raw('Receipts/april.txt', bytes('april receipts')));
    const file = cirrux.fileAt('Receipts/april.txt')!;
    expect(new TextDecoder().decode(file.bytes)).toBe('april receipts');
    expect(file.content_modified_at).toBe('2026-06-19T09:12:58.000Z');
    expect(file.content_type).toBe('text/plain');
    expect(result).toEqual({ targetId: file.uuid, created: true, targetVersion: `cirrux:0:${file.uuid}`, contentHash: sha(bytes('april receipts')) });
  });

  it('streams a file it was handed as a stream, and hashes what it sent', async () => {
    const { cirrux, target } = setup();
    const content = Uint8Array.from({ length: 401 }, (_, i) => (i * 7) % 256);
    const result = await target.upsertFile('', streamed('big.bin', content));
    expect(Buffer.from(cirrux.fileAt('big.bin')!.bytes).equals(Buffer.from(content))).toBe(true);
    expect(result.contentHash).toBe(sha(content));
  });

  it('adopts a file of the same name, and writes nothing', async () => {
    const { cirrux, target } = setup();
    const theirs = cirrux.addFile('notes.txt', bytes('theirs'));
    const result = await target.upsertFile('', raw('notes.txt', bytes('ours')));
    expect(result).toMatchObject({ targetId: theirs.uuid, created: false, adopted: true });
    expect(new TextDecoder().decode(cirrux.files.get(theirs.uuid)!.bytes)).toBe('theirs');
    expect(posts(cirrux, '/drive/files')).toHaveLength(0);
    // And says that it is another file (0058 T23).
    expect(result.nameTaken).toContain(result.targetId);
  });

  it('tells the same file from another one that is as large, and keeps the fingerprint of ours', async () => {
    const { cirrux, target } = setup();
    for (const name of ['same.txt', 'other.txt']) cirrux.addFile(name, bytes('the same words'));
    const same = await target.upsertFile('', raw('same.txt', bytes('the same words')));
    expect(same).toMatchObject({ adopted: true, contentHash: sha(bytes('the same words')) });
    expect(same).toMatchObject({ nameTaken: false });
    expect(await target.upsertFile('', raw('other.txt', bytes('some other word')))).toMatchObject({ adopted: true, nameTaken: expect.stringMatching(/, \d+ bytes, /) });
    expect(await target.upsertFile('', raw('other.txt', bytes('the sane words')))).toMatchObject({ adopted: true, nameTaken: expect.stringMatching(/, \d+ bytes, /) });
  });

  it('does not take a file still being uploaded in Cirrux as the copy, and writes nothing', async () => {
    const { cirrux, target } = setup();
    const uploading = cirrux.addFile('report.pdf', bytes('half'));
    uploading.upload_status = 'uploading';
    await expect(target.upsertFile('', raw('report.pdf', bytes('the whole report')))).rejects.toThrow(/still being uploaded/);
    expect(posts(cirrux, '/drive/files')).toHaveLength(0);
  });

  it('refuses a file whose name Cirrux takes for another’s: capitals do not count there', async () => {
    const { cirrux, target } = setup();
    const theirs = cirrux.addFile('report.pdf', bytes('theirs'));
    const failure = await target.upsertFile('', raw('Report.pdf', bytes('ours'))).catch((e: unknown) => e);
    expect(String(failure)).toMatch(/already holds “report\.pdf”/);
    expect(isDecisionError(failure)).toBe(true);
    // A name Cirrux will not store, not a refusal of the account (0160, T2b):
    // `target_refused` headed it with no space, an upload limit and permissions.
    expect(statedFailureCategoryOf(failure)).toBe('format_refused');
    expect(new TextDecoder().decode(cirrux.files.get(theirs.uuid)!.bytes)).toBe('theirs');
  });

  it('two source files that differ only in capitals: the first goes, the second is refused', async () => {
    const { target } = setup();
    await target.upsertFile('', raw('Plan.txt', bytes('one')));
    await expect(target.upsertFile('', raw('plan.txt', bytes('two')))).rejects.toThrow(/treats the two names as one/);
  });

  it('applies the mapping’s folder to folders and files alike', async () => {
    const { cirrux, target } = setup({ prefix: 'From Google' });
    await target.ensureDirectory({ path: 'Docs' });
    await target.upsertFile('', raw('Docs/a.txt', bytes('a')));
    expect(cirrux.fileAt('From Google/Docs/a.txt')).toBeDefined();
    expect(target.ownsTargetFolderPrefix).toBe(true);
  });

  it('waits out a 429 for its Retry-After, then uploads', async () => {
    const waits: number[] = [];
    const { cirrux, target } = setup({ waits });
    await target.ensureDirectory({ path: '' });
    cirrux.rateLimitNext = 2;
    cirrux.retryAfterSeconds = '3';
    await target.upsertFile('', raw('slow.txt', bytes('slow')));
    expect(waits).toEqual([3000, 3000]);
    expect(cirrux.fileAt('slow.txt')).toBeDefined();
  });
});

/** Bytes that differ chunk to chunk, so a part sent in the wrong place cannot decrypt to the same file. */
const pattern = (length: number) => Uint8Array.from({ length }, (_, i) => (i * 7 + (i >> 6)) & 0xff);

describe('a new file over the simple upload’s cap: the chunked upload, encrypted in Cirrux’s format', () => {
  it('goes in parts Cirrux decrypts back to the file, with its folder, type and modification time', async () => {
    const { cirrux, target } = setup({ simpleMax: 100, chunkSize: 64 });
    expect(target.refuseBeforeRead(raw('Films/movie.mp4', new Uint8Array(1000)).item)).toBeUndefined();
    const content = pattern(1000); // 16 chunks of 64 bytes, the last of 40
    const result = await target.upsertFile('', raw('Films/movie.mp4', content, { mimeType: 'video/mp4', modifiedAt: '2026-05-01T07:30:00Z' }));
    const file = cirrux.fileAt('Films/movie.mp4')!;
    expect(Buffer.from(file.bytes).equals(Buffer.from(content))).toBe(true);
    expect(file).toMatchObject({ upload_status: 'completed', content_type: 'video/mp4', content_modified_at: '2026-05-01T07:30:00.000Z', ctag: 0 });
    expect(result).toEqual({ targetId: file.uuid, created: true, targetVersion: `cirrux:0:${file.uuid}`, contentHash: sha(content) });
    // Asked as the page says: the init, part URLs ten at a time, one PUT a chunk, then complete.
    expect(posts(cirrux, '/drive/uploads')[0]!.body).toMatchObject({ name: 'movie.mp4', plaintext_size_bytes: 1000, content_type: 'video/mp4' });
    expect(posts(cirrux, `/drive/uploads/${file.uuid}/part_urls`).map((r) => (r.body as { part_numbers: number[] }).part_numbers)).toEqual([
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      [11, 12, 13, 14, 15, 16],
    ]);
    expect(cirrux.partPuts).toHaveLength(16);
    expect(posts(cirrux, '/drive/files')).toHaveLength(0);
  });

  it('streams: each part is sent before the source is read past it, never the whole file at once', async () => {
    const { cirrux, target } = setup({ simpleMax: 100, chunkSize: 64 });
    const content = pattern(64 * 20);
    let delivered = 0;
    const seenAt: number[] = [];
    cirrux.onPartPut = (n) => {
      seenAt[n] = delivered;
    };
    const body: RawFileItem = {
      item: { path: 'big.bin', name: 'big.bin', isDirectory: false, size: content.byteLength, modifiedAt: '2026-06-19T09:00:00Z', sourceRef: 'big.bin' },
      body: {
        sizeBytes: content.byteLength,
        open: async () =>
          new ReadableStream<Uint8Array>({
            pull(c) {
              if (delivered >= content.byteLength) return c.close();
              c.enqueue(content.slice(delivered, delivered + 13));
              delivered = Math.min(content.byteLength, delivered + 13);
            },
          }),
      },
    };
    await target.upsertFile('', body);
    expect(Buffer.from(cirrux.fileAt('big.bin')!.bytes).equals(Buffer.from(content))).toBe(true);
    for (let n = 1; n <= 20; n++) {
      // Part n is chunk n-1: by its PUT the source was read at most two chunks past it.
      expect(seenAt[n], `part ${n}`).toBeLessThanOrEqual((n + 2) * 64);
    }
    expect(seenAt[1]).toBeLessThan(content.byteLength / 4);
  });

  it('a simple upload Cirrux answers 413 goes the chunked way, and nothing was stored twice', async () => {
    const { cirrux, target } = setup({ simpleMax: 1000, chunkSize: 64 });
    cirrux.simpleUploadMaxBytes = 100;
    const content = pattern(300);
    await target.upsertFile('', raw('report.pdf', content));
    expect(Buffer.from(cirrux.fileAt('report.pdf')!.bytes).equals(Buffer.from(content))).toBe(true);
    expect(posts(cirrux, '/drive/uploads')).toHaveLength(1);
    expect([...cirrux.files.values()].filter((f) => f.name === 'report.pdf')).toHaveLength(1);
  });

  it('a part URL past its hour is asked for again once, and the part sent again', async () => {
    const { cirrux, target } = setup({ simpleMax: 100, chunkSize: 64 });
    cirrux.refuseNextPartPuts = 1;
    const content = pattern(200);
    await target.upsertFile('', raw('a.bin', content));
    const file = cirrux.fileAt('a.bin')!;
    expect(Buffer.from(file.bytes).equals(Buffer.from(content))).toBe(true);
    expect(posts(cirrux, `/drive/uploads/${file.uuid}/part_urls`)).toHaveLength(2);
  });

  it('a batch of part URLs fifty minutes old is asked for again before its next PUT', async () => {
    let clock = 0;
    const { cirrux, target } = setup({ simpleMax: 100, chunkSize: 64, now: () => clock });
    cirrux.onPartPut = () => {
      clock += 51 * 60_000;
    };
    await target.upsertFile('', raw('slow.bin', pattern(64 * 3)));
    const file = cirrux.fileAt('slow.bin')!;
    expect(posts(cirrux, `/drive/uploads/${file.uuid}/part_urls`).map((r) => (r.body as { part_numbers: number[] }).part_numbers)).toEqual([
      [1, 2, 3],
      [2, 3],
      [3],
    ]);
  });

  it('a part storage keeps refusing aborts the upload, and no file is left in Cirrux', async () => {
    const { cirrux, target } = setup({ simpleMax: 100, chunkSize: 64 });
    cirrux.refuseNextPartPuts = 2;
    await expect(target.upsertFile('', raw('gone.bin', pattern(200)))).rejects.toThrow(/refused a part of gone\.bin with 403/);
    expect([...cirrux.files.values()].some((f) => f.name === 'gone.bin')).toBe(false);
    expect(cirrux.requests.filter((r) => r.method === 'POST' && /\/drive\/uploads\/[0-9a-f-]+\/abort$/.test(r.path))).toHaveLength(1);
  });

  it('part URLs Cirrux answers without part_urls fail the file, abort the upload, and leave no file', async () => {
    // ERR-1 of 2026-11-21 named the `.then` in `partUrls`: the promise is
    // returned, so its throw reaches the pass, and nothing is sent to storage.
    const cirrux = new FakeCirrux({ refreshToken: 'rt-0', chunkSize: 64 });
    const sleep = async () => undefined;
    const tokens = new CirruxTokenProvider({ clientId: 'test-client', store: new MemoryRotatingGrantStore('rt-0'), fetchImpl: cirrux.fetch, sleep });
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) =>
      /\/part_urls$/.test(String(input)) ? Response.json({}) : cirrux.fetch(input, init)) as typeof fetch;
    const api = new CirruxDriveApi({ tokens, fetchImpl, partFetch: cirrux.partFetch, sleep });
    const target = new CirruxDriveTarget({ api, simpleUploadMaxBytes: 100 });
    await expect(target.upsertFile('', raw('gone.bin', pattern(200)))).rejects.toThrow(/answered \/drive\/uploads\/[0-9a-f-]+\/part_urls without part_urls/);
    expect(cirrux.partPuts).toHaveLength(0);
    expect([...cirrux.files.values()].some((f) => f.name === 'gone.bin')).toBe(false);
    expect(cirrux.requests.filter((r) => r.method === 'POST' && /\/drive\/uploads\/[0-9a-f-]+\/abort$/.test(r.path))).toHaveLength(1);
  });

  it('an upload Cirrux cannot decrypt is discarded by Cirrux, said in our words, and leaves no file', async () => {
    const { cirrux, api } = setup({ simpleMax: 100, chunkSize: 64 });
    const tampered = new CirruxDriveTarget({
      api: Object.assign(Object.create(Object.getPrototypeOf(api) as object) as CirruxDriveApi, api, {
        putPart: (url: string, part: Uint8Array, what: string) => {
          const flipped = Uint8Array.from(part);
          flipped[flipped.byteLength - 1]! ^= 0xff;
          return api.putPart(url, flipped, what);
        },
      }),
      simpleUploadMaxBytes: 100,
    });
    await expect(tampered.upsertFile('', raw('x.bin', pattern(150)))).rejects.toThrow(/could not decrypt the first part of x\.bin and discarded the upload/);
    expect([...cirrux.files.values()].some((f) => f.name === 'x.bin')).toBe(false);
  });

  it('a name taken by a file made since the listing is adopted, not uploaded twice', async () => {
    const { cirrux, target } = setup({ simpleMax: 100, chunkSize: 64 });
    await target.listEntries(); // the root's listing, read before the other file arrives
    const theirs = cirrux.addFile('late.bin', pattern(150));
    const result = await target.upsertFile('', raw('late.bin', pattern(150)));
    expect(result).toMatchObject({ targetId: theirs.uuid, adopted: true });
    expect(cirrux.partPuts).toHaveLength(0);
  });
});

describe('what does not go, and says why, before a byte is read', () => {
  it('a file over 2 GiB is not moved, with the reason', () => {
    const { target } = setup();
    const refused = target.refuseBeforeRead({ ...raw('huge.iso', new Uint8Array(1)).item, size: 2 * 1024 ** 3 + 1 });
    expect(String(refused)).toMatch(/takes files up to 2 GB each/);
    expect(statedFailureCategoryOf(refused)).toBe('too_large');
    expect(target.refuseBeforeRead({ ...raw('ok.iso', new Uint8Array(1)).item, size: 2 })).toBeUndefined();
  });

  it('says the file’s size as every screen counts it, 1,024 MB to a GB, and never as the limit itself', () => {
    // The owner, 2026-12-29: *"use the same: 1,024 MB is 1 GB"*. This sentence
    // counted the file by the thousand and named the limit twice, *2 GB (2
    // GiB)*: a file of 3 GB in the list beside it read 3.2 GB here.
    const { target } = setup();
    const said = (size: number) => String(target.refuseBeforeRead({ ...raw('huge.iso', new Uint8Array(1)).item, size }));
    expect(said(3 * 1024 ** 3)).toContain('huge.iso is 3.0 GB, and Cirrux Drive takes files up to 2 GB each, however');
    // One byte over the limit is not *2.0 GB*, beside *up to 2 GB*: it rounds up.
    expect(said(2 * 1024 ** 3 + 1)).toContain('huge.iso is 2.1 GB, and');
    expect(said(3 * 1024 ** 3)).not.toContain('GiB');
  });

  it('a file that would not fit in the workspace’s pool is refused before it is sent', async () => {
    const { cirrux, target } = setup();
    cirrux.poolBytes = 1100;
    cirrux.usedBytes = 1000;
    await target.upsertFile('', raw('small.txt', new Uint8Array(60)));
    // This pass's own upload counts against what was read: 40 bytes are left.
    const failure = await target.upsertFile('', raw('next.txt', new Uint8Array(60))).catch((e: unknown) => e);
    expect(String(failure)).toMatch(/has no room for it/);
    expect(statedFailureCategoryOf(failure)).toBe('target_full');
    expect(isDecisionError(failure)).toBe(true);
    expect(cirrux.requests.filter((r) => r.path === '/workspace/storage')).toHaveLength(1);
    expect(cirrux.fileAt('next.txt')).toBeUndefined();
  });

  it('Cirrux’s own storage_limit_exceeded says the same', async () => {
    const { cirrux, target } = setup();
    await target.upsertFile('', raw('first.txt', bytes('x')));
    cirrux.usedBytes = cirrux.poolBytes; // filled by something else since
    const failure = await target.upsertFile('', raw('second.txt', bytes('y'))).catch((e: unknown) => e);
    expect(String(failure)).toMatch(/has no room for it/);
    expect(statedFailureCategoryOf(failure)).toBe('target_full');
    // And by the API's own word, for whatever call hears it (2026-12-23; it
    // was a day's limit until then, which resumes by itself).
    expect(statedFailureCategoryOf((failure as Error).cause)).toBe('target_full');
  });
});

describe('a changed file: replaced under base_ctag, encrypted in Cirrux’s format', () => {
  async function copied(p: Parameters<typeof setup>[0] = {}) {
    const s = setup(p);
    const first = await s.target.upsertFile('', raw('plan.txt', bytes('version one')));
    return { ...s, first };
  }

  it('replaces the content, keeps the uuid and the modification time, and records the new version', async () => {
    const { cirrux, target, first } = await copied({ chunkSize: 16 });
    const next = Uint8Array.from({ length: 70 }, (_, i) => 65 + (i % 26)); // 5 chunks of 16
    const result = await target.upsertFile('', raw('plan.txt', next, { modifiedAt: '2026-07-01T08:00:00Z' }), {
      overwrite: true,
      expectedTargetVersion: first.targetVersion!,
    });
    const file = cirrux.files.get(first.targetId)!;
    expect(Buffer.from(file.bytes).equals(Buffer.from(next))).toBe(true);
    expect(file.ctag).toBe(1);
    expect(file.content_modified_at).toBe('2026-07-01T08:00:00.000Z');
    expect(result).toEqual({ targetId: first.targetId, created: false, updated: true, targetVersion: `cirrux:1:${first.targetId}`, contentHash: sha(next) });
    const init = posts(cirrux, `/drive/files/${first.targetId}/replace`)[0]!;
    expect(init.body).toMatchObject({ plaintext_size_bytes: 70, base_ctag: 0 });
    expect(cirrux.partPuts).toHaveLength(5);
  });

  it('leaves a copy somebody edited in Cirrux alone: version_conflict, nothing staged, theirs from now on', async () => {
    const { cirrux, target, first } = await copied();
    cirrux.editInCirrux(first.targetId, bytes('their edit'));
    const result = await target.upsertFile('', raw('plan.txt', bytes('version two')), {
      overwrite: true,
      expectedTargetVersion: first.targetVersion!,
    });
    expect(result).toEqual({ targetId: first.targetId, created: false, conflicted: true });
    expect(new TextDecoder().decode(cirrux.files.get(first.targetId)!.bytes)).toBe('their edit');
    expect(cirrux.partPuts).toHaveLength(0);
  });

  it('leaves a copy somebody put in the trash in the trash', async () => {
    const { cirrux, target, first } = await copied();
    cirrux.files.get(first.targetId)!.trashed = true;
    const result = await target.upsertFile('', raw('plan.txt', bytes('version two')), {
      overwrite: true,
      expectedTargetVersion: first.targetVersion!,
    });
    expect(result.conflicted).toBe(true);
    expect(posts(cirrux, `/drive/files/${first.targetId}/replace`)).toHaveLength(0);
  });

  // THE COPY DELETED IN CIRRUX (workplan 0160, T2b): the owner deleted the
  // copy and emptied the trash, and the writer threw. The pass made the copied
  // row a failed one, so *Live progress* counted no copy and one failure more.
  it('a copy deleted in Cirrux for good is gone from the target: nothing written, nothing thrown', async () => {
    const { cirrux, target, first } = await copied();
    cirrux.files.delete(first.targetId);
    const result = await target.upsertFile('', raw('plan.txt', bytes('version two')), {
      overwrite: true,
      expectedTargetVersion: first.targetVersion!,
    });
    expect(result).toEqual({ targetId: first.targetId, created: false, goneFromTarget: true });
    expect(posts(cirrux, `/drive/files/${first.targetId}/replace`)).toHaveLength(0);
    expect(posts(cirrux, '/drive/files')).toHaveLength(1);
  });

  it('an ADOPTED copy, never written by us, is replaced under the version just read, never without one', async () => {
    const { cirrux, target } = setup();
    const theirs = cirrux.addFile('plan.txt', bytes('version one'));
    cirrux.editInCirrux(theirs.uuid, bytes('version one, edited'));
    const adopted = await target.upsertFile('', raw('plan.txt', bytes('version one')));
    expect(adopted).toMatchObject({ targetId: theirs.uuid, adopted: true });
    expect(adopted.targetVersion).toBeUndefined();
    await target.upsertFile('', raw('plan.txt', bytes('version two')), { overwrite: true });
    const init = posts(cirrux, `/drive/files/${theirs.uuid}/replace`)[0]!;
    expect(init.body).toMatchObject({ base_ctag: 1 });
  });

  it('finds the file by its uuid when somebody renamed it in Cirrux', async () => {
    const { cirrux, target, first } = await copied();
    cirrux.files.get(first.targetId)!.name = 'plan (renamed).txt';
    await target.upsertFile('', raw('plan.txt', bytes('version two')), { overwrite: true, expectedTargetVersion: first.targetVersion! });
    expect(new TextDecoder().decode(cirrux.files.get(first.targetId)!.bytes)).toBe('version two');
  });

  it('a changed file over 100 MB is replaced through the same parts, under the same base_ctag', async () => {
    const { cirrux, target, first } = await copied({ simpleMax: 50, chunkSize: 16 });
    const next = pattern(51);
    const result = await target.upsertFile('', raw('plan.txt', next), { overwrite: true, expectedTargetVersion: first.targetVersion! });
    expect(Buffer.from(cirrux.files.get(first.targetId)!.bytes).equals(Buffer.from(next))).toBe(true);
    expect(result).toMatchObject({ targetId: first.targetId, updated: true, targetVersion: `cirrux:1:${first.targetId}` });
    expect(posts(cirrux, `/drive/files/${first.targetId}/replace`)[0]!.body).toMatchObject({ base_ctag: 0, plaintext_size_bytes: 51 });
  });

  it('a part Cirrux’s storage refuses aborts the staged replace, and the file stays as it was', async () => {
    const { cirrux, target, first, api } = await copied({ chunkSize: 16 });
    const failing = new CirruxDriveTarget({
      api: Object.assign(Object.create(Object.getPrototypeOf(api) as object) as CirruxDriveApi, api, {
        putPart: async () => {
          throw new Error('storage said no');
        },
      }),
      simpleUploadMaxBytes: 1000,
    });
    await expect(
      failing.upsertFile('', raw('plan.txt', new Uint8Array(40)), { overwrite: true, expectedTargetVersion: first.targetVersion! }),
    ).rejects.toThrow(/storage said no/);
    expect(posts(cirrux, `/drive/files/${first.targetId}/replace/abort`)).toHaveLength(1);
    expect(new TextDecoder().decode(cirrux.files.get(first.targetId)!.bytes)).toBe('version one');
    // And nothing is left staged in front of the file.
    await target.upsertFile('', raw('plan.txt', bytes('version two')), { overwrite: true, expectedTargetVersion: first.targetVersion! });
    expect(new TextDecoder().decode(cirrux.files.get(first.targetId)!.bytes)).toBe('version two');
  });

  it('bytes Cirrux cannot decrypt are refused by Cirrux and said in our words, and the file stays', async () => {
    const { cirrux, first, api } = await copied({ chunkSize: 16 });
    const tampered = new CirruxDriveTarget({
      api: Object.assign(Object.create(Object.getPrototypeOf(api) as object) as CirruxDriveApi, api, {
        putPart: (url: string, part: Uint8Array, what: string) => {
          const flipped = Uint8Array.from(part);
          flipped[flipped.byteLength - 1]! ^= 0xff;
          return api.putPart(url, flipped, what);
        },
      }),
      simpleUploadMaxBytes: 1000,
    });
    await expect(
      tampered.upsertFile('', raw('plan.txt', new Uint8Array(10)), { overwrite: true, expectedTargetVersion: first.targetVersion! }),
    ).rejects.toThrow(/could not decrypt the first part/);
    expect(new TextDecoder().decode(cirrux.files.get(first.targetId)!.bytes)).toBe('version one');
  });

  it('records a version the next pass can read back', async () => {
    const { first } = await copied();
    expect(parseCirruxTargetVersion(first.targetVersion)).toEqual({ ctag: 0, uuid: first.targetId });
    expect(parseCirruxTargetVersion('"an-etag"')).toBeUndefined();
  });
});

describe('an approved removal: the trash, and never a permanent delete', () => {
  it('moves a copy we wrote to the trash, restorable, and reports it binned', async () => {
    const { cirrux, target } = setup();
    const first = await target.upsertFile('', raw('old.txt', bytes('old')));
    expect(await target.removeItem(first.targetId, { expectedTargetVersion: first.targetVersion! })).toEqual({ kind: 'binned' });
    expect(cirrux.files.get(first.targetId)!.trashed).toBe(true);
    expect(cirrux.requests.some((r) => r.method === 'DELETE')).toBe(false);
  });

  it('leaves a copy somebody edited since', async () => {
    const { cirrux, target } = setup();
    const first = await target.upsertFile('', raw('old.txt', bytes('old')));
    cirrux.editInCirrux(first.targetId, bytes('edited'));
    expect(await target.removeItem(first.targetId, { expectedTargetVersion: first.targetVersion! })).toEqual({ conflicted: true });
    expect(cirrux.files.get(first.targetId)!.trashed).toBe(false);
  });

  it('removes nothing without a recorded version, and does not ask Cirrux', async () => {
    const { cirrux, target } = setup();
    const theirs = cirrux.addFile('theirs.txt', bytes('x'));
    expect(await target.removeItem(theirs.uuid)).toEqual({ unversioned: true });
    expect(cirrux.requests).toHaveLength(0);
  });

  it('a copy already in the trash is binned, and one gone for good is deleted', async () => {
    const { cirrux, target } = setup();
    const first = await target.upsertFile('', raw('a.txt', bytes('a')));
    cirrux.files.get(first.targetId)!.trashed = true;
    expect(await target.removeItem(first.targetId, { expectedTargetVersion: first.targetVersion! })).toEqual({ kind: 'binned' });
    cirrux.files.delete(first.targetId);
    expect(await target.removeItem(first.targetId, { expectedTargetVersion: first.targetVersion! })).toEqual({ kind: 'deleted' });
  });

  it('has no code that sends a permanent delete', () => {
    for (const file of ['cirrux-drive-api.ts', 'cirrux-drive-target.ts']) {
      const code = readFileSync(join(import.meta.dirname, file), 'utf8')
        .split('\n')
        .filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l))
        .join('\n');
      expect(code, `${file} sends a DELETE`).not.toMatch(/['"]DELETE['"]/);
    }
  });
});

describe('reading back, for verification', () => {
  it('lists every live file under the mapping’s folder, keyed as the ledger keys them', async () => {
    const { cirrux, target } = setup({ prefix: 'Moved' });
    await target.ensureDirectory({ path: 'a/b' });
    await target.upsertFile('', raw('a/b/one.txt', bytes('1')));
    await target.upsertFile('', raw('two.txt', bytes('22')));
    const gone = await target.upsertFile('', raw('gone.txt', bytes('3')));
    cirrux.files.get(gone.targetId)!.trashed = true;
    const entries = [];
    for await (const e of target.listEntries()) entries.push(e);
    expect(entries.map((e) => [e.naturalKey, e.sizeBytes]).sort()).toEqual([
      ['a/b/one.txt', 1],
      ['two.txt', 2],
    ]);
  });

  it('hashes a sampled file as Cirrux stores it, and says nothing for one it does not download', async () => {
    const { target } = setup();
    const r = await target.upsertFile('', raw('x.txt', bytes('xyz')));
    expect(await target.contentHashFor({ naturalKey: 'x.txt', targetId: r.targetId, mailboxId: '', sizeBytes: 3 })).toBe(sha(bytes('xyz')));
    expect(await target.contentHashFor({ naturalKey: 'x.txt', targetId: r.targetId, mailboxId: '', sizeBytes: 3 }, 'container-parts')).toBeUndefined();
  });

  it('answers whether a copy is there: live yes, trashed or gone no', async () => {
    const { cirrux, target } = setup();
    const r = await target.upsertFile('', raw('x.txt', bytes('x')));
    expect(await target.hasItem(r.targetId)).toBe(true);
    cirrux.files.get(r.targetId)!.trashed = true;
    expect(await target.hasItem(r.targetId)).toBe(false);
    cirrux.files.delete(r.targetId);
    expect(await target.hasItem(r.targetId)).toBe(false);
  });
});
