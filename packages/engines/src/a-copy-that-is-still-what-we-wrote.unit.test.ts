// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHETHER A FILE'S NEW COPY IS STILL WHAT WE WROTE (0058 T31, 2027-01-02), as the WebDAV writer says it.
 *
 * Before the old copy of a file that moved is removed, the new one has to be there. That was all that was asked. Somebody can have worked on it
 * since, or put a file of their own in its place, and then the old copy is the only one left that holds what came over. So its version is
 * held against the one that was recorded when it was written.
 */
import { describe, expect, it } from 'vitest';
import { canSayHowItStands, canSayNamesAreApart } from '@openmig/shared';
import { WebDAVTargetWriter, type HttpRequestOptions, type HttpResponse } from './webdav-target-writer.ts';

const FILE = 'Job/cv.pdf';
function writer(status: number, etag?: string, inFront: (etag: string, sent: HttpRequestOptions) => string = (same) => same) {
  const asked: string[] = [];
  const conditions: (string | undefined)[] = [];
  const request = async (sent: HttpRequestOptions): Promise<HttpResponse> => {
    asked.push(`${sent.method} ${decodeURIComponent(new URL(sent.url).pathname)}`);
    conditions.push(sent.headers?.['If-Match']);
    return { status, headers: etag === undefined ? {} : { ETag: inFront(etag, sent) }, body: '', bodyBytes: new Uint8Array() } as HttpResponse;
  };
  const made = new WebDAVTargetWriter({ url: 'https://cloud.example/dav', username: 'ana', password: 'p', targetFolderPrefix: 'Old' }, { httpClient: { request } } as unknown as ConstructorParameters<typeof WebDAVTargetWriter>[1]);
  return { asked, conditions, made };
}

describe('how a copy stands at a WebDAV server', () => {
  it.each([
    ['written', 'the version that was recorded', 200, '"abc"', 'abc'],
    ['changed', 'another version', 200, '"def"', 'abc'],
    ['changed', 'another version, and a weak one', 200, 'W/"def"', 'abc'],
    ['gone', 'nothing there', 404, undefined, 'abc'],
    ['gone', 'nothing there any more', 410, undefined, 'abc'],
    ['unknown', 'no version there', 200, undefined, 'abc'],
    ['unknown', 'none recorded', 200, '"abc"', undefined],
    ['unknown', 'a weak one recorded, which proves nothing', 200, 'W/"abc"', 'W/abc'],
    ['unknown', 'the same one, weak now', 200, 'W/"abc"', 'abc'],
  ])('%s: %s', async (stands, _what, status, etag, recorded) => {
    const { asked, made } = writer(status, etag);
    expect(canSayHowItStands(made)).toBe(true);
    expect(await made.standsAs(FILE, recorded)).toBe(stands);
    expect(asked, 'one question, in the folder that it was told to write in').toEqual([`HEAD /dav/Old/${FILE}`]);
  });

  it('is asked for as it is, for an Apache in front marks the version of an answer that it compresses', async () => {
    // What `fetch` asks for by itself, where nothing else is said.
    const marks = (etag: string, { headers }: HttpRequestOptions) =>
      (headers?.['Accept-Encoding'] ?? 'gzip, deflate').includes('gzip') ? etag.replace(/"$/, '-gzip"') : etag;
    expect(await writer(200, '"abc"', marks).made.standsAs(FILE, 'abc')).toBe('written');
  });

  it.each([401, 423, 503])('and where the server cannot say it, that is no answer: HTTP %i', async (status) => {
    await expect(writer(status).made.standsAs(FILE, 'abc')).rejects.toThrow('could not say how');
  });
});

describe('a removal looks at the copy first, for some servers pass `If-Match` by', () => {
  it.each([
    ['gone already', 404, undefined, 'abc', { kind: 'deleted' }],
    ['worked on there', 200, '"def"', 'abc', { conflicted: true }],
  ])('%s: nothing is sent', async (_what, status, etag, recorded, answer) => {
    const { asked, made } = writer(status, etag);
    expect(await made.removeItem(FILE, { expectedTargetVersion: recorded })).toEqual(answer);
    expect(asked).toEqual([`HEAD /dav/Old/${FILE}`]);
  });

  it.each([
    ['as it was written', '"abc"'],
    ['in a version that the server does not tell now', undefined],
    ['in one that a front server made weak', 'W/"abc"'],
  ])('%s: then the server is asked to remove it, in that version and in no other', async (_what, etag) => {
    const { asked, conditions, made } = writer(200, etag);
    expect(await made.removeItem(FILE, { expectedTargetVersion: 'abc' })).toMatchObject({ kind: expect.any(String) });
    expect(asked).toEqual([`HEAD /dav/Old/${FILE}`, `DELETE /dav/Old/${FILE}`]);
    expect(conditions).toEqual([undefined, '"abc"']);
  });

  it.each([405, 501])('where the server knows no HEAD, its own check decides as it did before: HTTP %i', async (status) => {
    const { asked, conditions, made } = writer(status);
    await made.removeItem(FILE, { expectedTargetVersion: 'abc' }).catch(() => undefined);
    expect(asked).toEqual([`HEAD /dav/Old/${FILE}`, `DELETE /dav/Old/${FILE}`]);
    expect(conditions).toEqual([undefined, '"abc"']);
    // Whether a NEW copy stands is another question: that it cannot be asked is a no there.
    await expect(made.standsAs(FILE, 'abc')).rejects.toThrow('could not say how');
  });

  it('with no version on its row nothing is asked and nothing goes', async () => {
    const { asked, made } = writer(200, '"abc"');
    expect(await made.removeItem(FILE)).toEqual({ unversioned: true });
    expect(asked).toEqual([]);
  });
});

describe('whether a server keeps two names apart that differ in capitals alone', () => {
  /** A server with these files, which takes a name by `same`. */
  function disk(files: readonly string[], same: (name: string) => string = (name) => name, refuses?: string) {
    const asked: string[] = [];
    const request = async ({ url }: HttpRequestOptions): Promise<HttpResponse> => {
      const path = decodeURIComponent(new URL(url).pathname).slice('/dav/Old/'.length);
      asked.push(path);
      const status = path === refuses ? 403 : files.some((one) => same(one) === same(path)) ? 200 : 404;
      return { status, headers: {}, body: '', bodyBytes: new Uint8Array() } as HttpResponse;
    };
    const made = new WebDAVTargetWriter({ url: 'https://cloud.example/dav', username: 'ana', password: 'p', targetFolderPrefix: 'Old' }, { httpClient: { request } } as unknown as ConstructorParameters<typeof WebDAVTargetWriter>[1]);
    return { asked, made };
  }
  const FILES = ['Trip/photo.JPG', 'Trip/map.pdf', 'Trip/7', 'cv.md'];

  it('it does where nothing answers to a name that nobody gives a file, and that is asked once for a folder', async () => {
    const { asked, made } = disk(FILES);
    expect(canSayNamesAreApart(made)).toBe(true);
    expect(await made.keepsNamesApart('Trip/photo.JPG')).toBe(true);
    expect(await made.keepsNamesApart('Trip/map.pdf')).toBe(true);
    expect(asked).toEqual(['Trip/photo.JPG', 'Trip/pHoTo.jPg']);
    expect(await made.keepsNamesApart('cv.md')).toBe(true);
    expect(asked.slice(2)).toEqual(['cv.md', 'cV.mD']);
  });

  it('and that is so where several ask at once, for files go a few at a time', async () => {
    const { asked, made } = disk(FILES);
    expect(await Promise.all(['Trip/photo.JPG', 'Trip/map.pdf', 'cv.md'].map((path) => made.keepsNamesApart(path)))).toEqual([true, true, true]);
    expect([...asked].sort()).toEqual(['Trip/pHoTo.jPg', 'Trip/photo.JPG', 'cV.mD', 'cv.md']);

    // A name without a letter to turn goes by what another file of its folder is asking at that moment.
    const beside = disk(FILES);
    expect(await Promise.all(['Trip/photo.JPG', 'Trip/7'].map((path) => beside.made.keepsNamesApart(path)))).toEqual([true, true]);
    expect(beside.asked).toEqual(['Trip/photo.JPG', 'Trip/pHoTo.jPg']);

    // What was heard for the first says nothing of the folder here, so the next asks for itself, and the third has its answer.
    const other = disk(FILES, (name) => name.toUpperCase(), 'Trip/gone.jpg');
    expect(await Promise.all(['Trip/gone.jpg', 'Trip/photo.JPG', 'Trip/map.pdf'].map((path) => other.made.keepsNamesApart(path)))).toEqual([undefined, false, false]);
    expect(other.asked).toEqual(['Trip/gone.jpg', 'Trip/photo.JPG', 'Trip/pHoTo.jPg']);
  });

  it('it does not where the file itself does', async () => {
    const { made } = disk(FILES, (name) => name.toUpperCase());
    expect(await made.keepsNamesApart('Trip/photo.JPG')).toBe(false);
    expect(await made.keepsNamesApart('Trip/7'), 'and then that is known of the folder').toBe(false);
  });

  it('where the file itself is not there nothing can go with it, and that says nothing of the others', async () => {
    const { asked, made } = disk(FILES, (name) => name.toUpperCase());
    expect(await made.keepsNamesApart('Trip/gone.jpg')).toBe(true);
    expect(asked).toEqual(['Trip/gone.jpg']);
    expect(await made.keepsNamesApart('Trip/photo.JPG')).toBe(false);
  });

  it.each([
    ['its name has too few letters to turn', 'Trip/7', undefined],
    ['the server does not say it', 'Trip/map.pdf', 'Trip/mAp.PdF'],
  ])('and it is not to be told where %s, nor kept', async (_what, path, refuses) => {
    const { asked, made } = disk(FILES, undefined, refuses);
    expect(await made.keepsNamesApart(path)).toBeUndefined();
    asked.length = 0;
    expect(await made.keepsNamesApart('Trip/photo.JPG')).toBe(true);
    expect(asked).toHaveLength(2);
  });
});
