// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FILE KEEPS ITS DATE (0058 T12, 2026-12-31).
 *
 * Nextcloud dates a file the moment it is written, unless the write says otherwise
 * (`X-OC-Mtime`), and this writer said nothing. So after a migration every file was
 * from the day of the copy. Somebody who sorts by date, or looks for *that letter of
 * last spring*, finds nothing by it any more, and nothing told them so. The writer
 * for Cirrux Drive did pass the date on.
 *
 * As with the type (`a-type-the-big-files-lost.unit.test.ts`), what is held is the
 * property and not one path: whatever the size of a file, and whether it is new or
 * changed, the write that makes it carries its date. A date that is none is not sent:
 * a source without one says 1 January 1970, and Nextcloud refuses the file for that.
 */

import { describe, expect, it } from 'vitest';
import { bodyOfBytes, dateForTheCopy } from '@openmig/shared';
import { WebDAVTargetWriter } from './webdav-target-writer.ts';
import type { HttpClient, HttpRequestOptions, HttpResponse } from './webdav-target-writer.ts';

const CHUNK = 64;
const SPRING = '2024-04-02T18:30:15.400Z';
const IN_SECONDS = '1712082615';

/** Every request that writes the file itself, or puts it together from its pieces, with the date it carries. */
async function written(
  item: Record<string, unknown>,
  how: { readonly bytes: number; readonly streamed?: boolean; readonly rewrite?: boolean },
): Promise<string[]> {
  const requests: string[] = [];
  const client: HttpClient = {
    request: async (options: HttpRequestOptions): Promise<HttpResponse> => {
      if (options.body instanceof ReadableStream) await new Response(options.body).arrayBuffer();
      const piece = options.method === 'PUT' && options.url.includes('/dav/uploads/');
      if ((options.method === 'PUT' && !piece) || options.method === 'MOVE') {
        requests.push(`${options.method} ${options.headers?.['X-OC-Mtime'] ?? 'no date'}`);
      }
      return { status: 201, body: '', headers: {} };
    },
  };
  const writer = new WebDAVTargetWriter(
    { url: 'https://dav.example.invalid/remote.php/dav/files/me', username: 'me', password: 'pw', uploadChunkBytes: CHUNK },
    { httpClient: client } as never,
  );
  const bytes = new Uint8Array(how.bytes);
  await (writer as never as { uploadFile: (raw: unknown, overwrite: boolean) => Promise<unknown> }).uploadFile(
    { item: { path: 'Brieven/lente.pdf', size: how.bytes, ...item }, ...(how.streamed ? { body: bodyOfBytes(bytes) } : { content: bytes }) },
    how.rewrite ?? false,
  );
  return requests;
}

describe('a file keeps its date', () => {
  it.each([
    ['a small file', { bytes: CHUNK - 1 }, 'PUT'],
    ['a small file handed over as a stream', { bytes: CHUNK - 1, streamed: true }, 'PUT'],
    ['a file large enough to go up in pieces', { bytes: CHUNK * 3 }, 'MOVE'],
    ['a large file handed over as a stream', { bytes: CHUNK * 3, streamed: true }, 'MOVE'],
    ['a file that changed in the old account', { bytes: CHUNK - 1, rewrite: true }, 'PUT'],
    ['a large file that changed there', { bytes: CHUNK * 3, rewrite: true }, 'MOVE'],
  ] as const)('%s', async (_what, how, method) => {
    expect(await written({ modifiedAt: SPRING }, how)).toEqual([`${method} ${IN_SECONDS}`]);
  });

  it("has the file's own date, where the source keeps apart when it was uploaded", async () => {
    const uploaded = { modifiedAt: '2026-12-24T10:00:00Z', contentModifiedAt: SPRING };
    expect(await written(uploaded, { bytes: 10 })).toEqual([`PUT ${IN_SECONDS}`]);
  });

  it.each([
    ['the first day of 1970, which a source says of a file it has no date for', new Date(0).toISOString()],
    ['a day before it', '1969-07-20T20:17:40Z'],
    ['a word that is no date', 'gisteren'],
    ['nothing', undefined],
  ])('is sent without one for %s', async (_what, modifiedAt) => {
    expect(await written({ modifiedAt }, { bytes: 10 })).toEqual(['PUT no date']);
    expect(await written({ modifiedAt }, { bytes: CHUNK * 3 })).toEqual(['MOVE no date']);
  });

  it('falls back to the date of its last change where its own is none', () => {
    expect(dateForTheCopy({ modifiedAt: SPRING, contentModifiedAt: new Date(0).toISOString() })?.toISOString()).toBe(SPRING);
    expect(dateForTheCopy({ modifiedAt: SPRING, contentModifiedAt: '' })?.toISOString()).toBe(SPRING);
    expect(dateForTheCopy({ modifiedAt: 'gisteren' })).toBeUndefined();
  });
});
