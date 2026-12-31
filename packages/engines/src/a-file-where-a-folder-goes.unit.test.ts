// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FILE WHERE A FOLDER GOES, ON A WEBDAV SERVER (0058 T20, 2026-12-31).
 *
 * To *make this folder* a server answers 405 for a folder that is there and for a file alike, and both read
 * as *there already*. So the folder was taken for made, and every file for it was refused by itself. The
 * writer asks what stands there now, and only where it does not know: from the listing it has, or once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, isAboutOneFolder, resetLogLevel, setLogLevel, type Ledger } from '@openmig/shared';
import { WebDAVTargetWriter, type HttpRequestOptions, type HttpResponse } from './webdav-target-writer.ts';

const ROOT = '/remote.php/dav/files/ana';
const say = (status: number, body = ''): HttpResponse => ({ status, headers: {}, body, bodyBytes: new Uint8Array() }) as HttpResponse;
const entry = (at: string, kind: 'folder' | 'file' | 'unsaid') =>
  `<d:response><d:href>${encodeURI(at)}</d:href><d:propstat><d:prop>${kind === 'unsaid' ? '<d:getetag>"1"</d:getetag>' : `<d:resourcetype>${kind === 'folder' ? '<d:collection/>' : ''}</d:resourcetype>`}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
const all = (...entries: string[]) => say(207, `<d:multistatus xmlns:d="DAV:">${entries.join('')}</d:multistatus>`);

/** A server with folders and files, that a test makes answer otherwise. */
function server(folders: string[], files: string[], otherwise: (asked: string) => HttpResponse | undefined = () => undefined) {
  const has = { folders: new Set(['', ...folders]), files: new Set(files) };
  const asked: string[] = [];
  const request = async ({ method, url, headers = {} }: HttpRequestOptions): Promise<HttpResponse> => {
    const at = decodeURIComponent(new URL(url).pathname).slice(ROOT.length + 1).replace(/\/$/, '');
    const question = `${method}${headers['Depth'] === undefined ? '' : ` ${headers['Depth']}`} ${at}`;
    asked.push(question);
    const said = otherwise(question);
    if (said) return said;
    if (method === 'MKCOL') return has.folders.has(at) || has.files.has(at) ? say(405) : (has.folders.add(at), say(201));
    if (has.files.has(at)) return all(entry(`${ROOT}/${at}`, 'file'));
    if (!has.folders.has(at)) return say(404);
    const inIt = (one: string) => one !== at && one.split('/').slice(0, -1).join('/') === at;
    return all(entry(`${ROOT}/${at}/`, 'folder'), ...[...has.folders].filter(inIt).map((one) => entry(`${ROOT}/${one}/`, 'folder')), ...[...has.files].filter(inIt).map((one) => entry(`${ROOT}/${one}`, 'file')));
  };
  const writer = () =>
    new WebDAVTargetWriter(
      { url: `https://cloud.example${ROOT}`, username: 'ana', password: 'p' },
      { ledger: {} as Ledger, tenantId: asTenantId('0058e020-e29b-41d4-a716-446655440001'), mappingId: asMappingId('0058e020-e29b-41d4-a716-446655440002'), httpClient: { request } },
    );
  return { has, asked, writer };
}

const makes = async (writer: WebDAVTargetWriter, path: string): Promise<string> =>
  writer.ensureDirectory({ path } as never).then(
    (made) => `made ${made}`,
    (refused: Error) => (isAboutOneFolder(refused) ? refused.message : `not about the folder: ${refused.message}`),
  );
const IN_THE_WAY = /^The folder Notes cannot be made: a file has that name in the new account\./;

beforeEach(() => {
  setLogLevel('error');
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  resetLogLevel();
  vi.restoreAllMocks();
});

describe('a folder whose name a file has', () => {
  it.each([['Notes'], ['Notes/2026'], ['Notes/2026/April']])('is refused by the listing that is read anyway, with nothing asked for: %s', async (path) => {
    const s = server(['Work'], ['Notes']);
    expect(await makes(s.writer(), path)).toMatch(IN_THE_WAY);
    expect(s.asked).toEqual(['PROPFIND 1 ']);
  });

  it('is asked about by itself where the folder around it will not be listed', async () => {
    const s = server([], ['Notes'], (asked) => (asked === 'PROPFIND 1 ' ? say(500) : undefined));
    expect(await makes(s.writer(), 'Notes')).toMatch(IN_THE_WAY);
    expect(s.asked.filter((one) => one.startsWith('MKCOL'))).toEqual([]);
  });

  it('is refused where the file came after the listing', async () => {
    const s = server([], []);
    const writer = s.writer();
    expect(await makes(writer, 'Work')).toBe('made Work');
    s.has.files.add('Notes');
    expect(await makes(writer, 'Notes')).toMatch(IN_THE_WAY);
  });

  it('is made once its owner has taken the file away', async () => {
    const s = server([], ['Notes']);
    await makes(s.writer(), 'Notes');
    s.has.files.delete('Notes');
    expect(await makes(s.writer(), 'Notes')).toBe('made Notes');
  });
});

describe('a folder that is there', () => {
  it('is one, by the listing or asked about by itself', async () => {
    const listed = server(['Notes'], []);
    expect(await makes(listed.writer(), 'Notes')).toBe('made Notes');
    const unlisted = server(['Notes'], [], (asked) => (asked === 'PROPFIND 1 ' ? say(500) : undefined));
    expect(await makes(unlisted.writer(), 'Notes')).toBe('made Notes');
    for (const s of [listed, unlisted]) expect(s.asked.filter((one) => one.startsWith('MKCOL'))).toEqual([]);
  });

  it.each([
    ['made there after the listing', undefined],
    ['of which the server does not say what it is', all(entry(`${ROOT}/Notes`, 'unsaid'))],
    ['of which the server says nothing', say(207)],
    ['about which it will not answer', say(500)],
  ])('is one all the same, when it is %s', async (_what, said) => {
    const s = server([], [], (asked) => (asked === 'PROPFIND 0 Notes' ? said : undefined));
    const writer = s.writer();
    await makes(writer, 'Work');
    s.has.folders.add('Notes');
    expect(await makes(writer, 'Notes')).toBe('made Notes');
  });
});
