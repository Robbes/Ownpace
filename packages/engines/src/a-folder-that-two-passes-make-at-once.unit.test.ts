// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FOLDER THAT TWO PASSES MAKE AT THE SAME MOMENT (0092 T38, 2027-01-01).
 *
 * Two old accounts go to one new one, and both have a folder *Work*. A Nextcloud looks whether it is there and then makes it, and
 * where another request made it between the two it answers 403, *Could not create directory*. Seen at a real one, in
 * `two-old-accounts-at-once-at-a-nextcloud.integration.test.ts`. That pass left the folder out, and everything in it. Now the
 * writer looks whether it is there after all. The server here takes its time between its look and its making, as that one does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, isAboutOneFolder, resetLogLevel, setLogLevel, type Ledger } from '@openmig/shared';
import { WebDAVTargetWriter, type HttpRequestOptions, type HttpResponse } from './webdav-target-writer.ts';

const ROOT = '/remote.php/dav/files/ana';
const say = (status: number, body = ''): HttpResponse => ({ status, headers: {}, body, bodyBytes: new Uint8Array() }) as HttpResponse;
const folders = (...at: string[]) =>
  say(207, `<d:multistatus xmlns:d="DAV:">${at.map((one) => `<d:response><d:href>${encodeURI(`${ROOT}/${one}/`)}</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`).join('')}</d:multistatus>`);
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** `seenAfter`: how long after it was made another request sees a folder. `absent`: what it says of one that is not there. */
function nextcloud({ seenAfter = 0, mayMake = true, refusal = 403, absent = (_at: string) => say(404) }: { seenAfter?: number; mayMake?: boolean; refusal?: number; absent?: (at: string) => HttpResponse } = {}) {
  const onDisk = new Set(['']);
  const seen = new Set(['']);
  const asked: string[] = [];
  const request = async ({ method, url, headers = {} }: HttpRequestOptions): Promise<HttpResponse> => {
    const at = decodeURIComponent(new URL(url).pathname).slice(ROOT.length + 1).replace(/\/$/, '');
    asked.push(`${method} ${at}`);
    if (method === 'MKCOL') {
      if (seen.has(at)) return say(405);
      await wait(20);
      if (!mayMake || onDisk.has(at)) return say(refusal, `<d:error xmlns:d="DAV:" xmlns:s="http://sabredav.org/ns"><s:exception>Sabre\\DAV\\Exception\\Forbidden</s:exception><s:message>Could not create directory ${at}</s:message></d:error>`);
      onDisk.add(at);
      if (seenAfter > 0) setTimeout(() => seen.add(at), seenAfter);
      else seen.add(at);
      return say(201);
    }
    if (!seen.has(at)) return absent(at);
    return folders(at, ...(headers['Depth'] === '1' ? [...seen].filter((one) => one !== at && one.split('/').slice(0, -1).join('/') === at) : []));
  };
  const writer = (targetFolderPrefix?: string) =>
    new WebDAVTargetWriter(
      { url: `https://cloud.example${ROOT}`, username: 'ana', password: 'p', ...(targetFolderPrefix ? { targetFolderPrefix } : {}) },
      { ledger: {} as Ledger, tenantId: asTenantId('00920038-e29b-41d4-a716-446655443901'), mappingId: asMappingId('00920038-e29b-41d4-a716-446655443902'), httpClient: { request } as never },
    );
  return { asked, writer };
}

beforeEach(() => {
  setLogLevel('error');
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  resetLogLevel();
  vi.restoreAllMocks();
});

it.each([
  ['and the other one sees it at once', 0],
  ['and the other one sees it a moment later', 200],
])('is there for both, %s', async (_what, seenAfter) => {
  const { writer } = nextcloud({ seenAfter });
  expect(await Promise.all([writer(), writer()].map((one) => one.ensureDirectory({ path: 'Work/2026' } as never)))).toEqual(['Work/2026', 'Work/2026']);
});

it('is there for both where each brings its files into it (targetFolderPrefix)', async () => {
  const { writer } = nextcloud();
  await expect(Promise.all([writer('Old'), writer('Old')].map((one) => one.ensureDirectory({ path: 'Work' } as never)))).resolves.toHaveLength(2);
});

const refusalOf = (writer: WebDAVTargetWriter, path: string): Promise<unknown> => writer.ensureDirectory({ path } as never).then(() => undefined, (err: unknown) => err);
const inside = (at: string, propstat: string) => say(207, `<d:multistatus xmlns:d="DAV:"><d:response><d:href>${encodeURI(`${ROOT}/${at}`)}</d:href>${propstat}</d:response></d:multistatus>`);

describe('a folder that nobody may make', () => {
  it('is still refused, and that is about this folder alone', async () => {
    const { asked, writer } = nextcloud({ mayMake: false });
    const refused = await refusalOf(writer(), 'Work');
    expect(isAboutOneFolder(refused)).toBe(true);
    expect(String(refused)).toContain('MKCOL failed for Work with status 403');
    expect(asked).toEqual(['PROPFIND ', 'MKCOL Work', 'PROPFIND Work', 'PROPFIND Work']);
  });

  it.each([
    ['that it is not there', (at: string) => inside(at, '<d:status>HTTP/1.1 404 Not Found</d:status>')],
    ['not what it is', (at: string) => inside(at, '<d:propstat><d:prop><d:getetag>"1"</d:getetag></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>')],
    ['that it is a file', (at: string) => inside(at, '<d:propstat><d:prop><d:resourcetype/></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>')],
  ])('is not taken for made where the server answers, and says %s', async (_what, absent) => {
    expect(isAboutOneFolder(await refusalOf(nextcloud({ mayMake: false, absent }).writer(), 'Work'))).toBe(true);
    await expect(nextcloud({ mayMake: false, absent }).writer('Old').ensureDirectory({ path: 'Work' } as never)).rejects.toThrow('Could not create the target folder Old');
  });

  it('is waited for three times, and no more where there are many', async () => {
    const { asked, writer } = nextcloud({ mayMake: false });
    const one = writer();
    const began = Date.now();
    for (let n = 0; n < 40; n += 1) expect(isAboutOneFolder(await refusalOf(one, `Work ${n}`))).toBe(true);
    expect(Date.now() - began).toBeLessThan(40 * 200);
    expect(asked.filter((line) => line.startsWith('PROPFIND Work'))).toHaveLength(40 + 3);
  });

  // The sign-in has ended; there is no room. Nothing of that is another pass that makes the folder.
  it.each([401, 409, 507])('is not looked for after another answer than that one: %i', async (refusal) => {
    const { asked, writer } = nextcloud({ mayMake: false, refusal });
    expect(await refusalOf(writer(), 'Work')).toBeInstanceOf(Error);
    expect(asked.filter((line) => line === 'PROPFIND Work')).toEqual([]);
  });
});
