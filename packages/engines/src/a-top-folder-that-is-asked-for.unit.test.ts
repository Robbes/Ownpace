// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TOP FOLDER THAT IS ASKED FOR (2026-12-30).
 *
 * An account's top folder is always there, so this writer asked the server
 * nothing when it was made ready. A password the server no longer takes was
 * then first met by a file's own write. A pass counts that against the file,
 * and goes on; met where a folder is made ready, it ends the pass and says that
 * the sign-in ended (`a-new-account-that-no-longer-lets-us-in.unit.test.ts` in
 * `@openmig/core`). So the top folder is asked for as well:
 *
 *  1. with the listing that the first file written into it asks for anyway, so
 *     a pass asks the server nothing more than it did;
 *  2. a password that is refused is said there, in words that read as a sign-in
 *     that ended, with a folder set for the migration or without one;
 *  3. so is a server that is away, as one in maintenance is: a file is counted no
 *     try for it either (`a-new-account-whose-server-is-away.unit.test.ts`);
 *  4. a server that will not list its top folder, or fails at it, is no reason
 *     to stop: its files are asked about one by one, as before.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WebDAVTargetWriter } from './webdav-target-writer.ts';
import type { HttpClient, HttpRequestOptions } from './webdav-target-writer.ts';
import { classifyFailure, resetLogLevel, serverWasAway, setLogLevel } from '@openmig/shared';
import type { FileFolder, Ledger, MappingId, RawFileItem, TenantId } from '@openmig/shared';

const TOP = { id: '', path: '', name: '' } as unknown as FileFolder;
const EMPTY_LISTING = `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:"><d:response>
  <d:href>/remote.php/dav/files/anna/</d:href>
  <d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>
</d:response></d:multistatus>`;

beforeEach(() => setLogLevel('error'));
afterEach(() => resetLogLevel());

/** A server that answers each method its own way, and what it was asked. */
function server(answers: Record<string, { status: number; body?: string }>) {
  const asked: string[] = [];
  const httpClient: HttpClient = {
    request: async (options: HttpRequestOptions) => {
      const depth = options.headers?.Depth;
      asked.push(`${options.method}${depth === undefined ? '' : ` ${depth}`} ${new URL(options.url).pathname}`);
      const answer = answers[`${options.method} ${depth ?? ''}`.trim()] ?? answers[options.method ?? ''] ?? { status: 404 };
      return { status: answer.status, body: answer.body ?? '', headers: {} };
    },
  };
  const ledger = { find: async () => undefined, recordIfAbsent: async (r: unknown) => ({ created: true, record: r }) } as unknown as Ledger;
  const writer = (targetFolderPrefix?: string) =>
    new WebDAVTargetWriter(
      { url: 'https://dav.example/remote.php/dav/files/anna', username: 'anna', password: 'p', ...(targetFolderPrefix ? { targetFolderPrefix } : {}) },
      { ledger, tenantId: 'aa' as unknown as TenantId, mappingId: 'bb' as unknown as MappingId, httpClient },
    );
  return { asked, writer };
}

const file = (path: string): RawFileItem =>
  ({ item: { path, name: path, isDirectory: false, size: 4, modifiedAt: '2026-12-01T00:00:00Z' }, content: new Uint8Array([1, 2, 3, 4]) }) as unknown as RawFileItem;

const endedBy = async (made: Promise<string>): Promise<string> =>
  made.then(
    () => 'it was made ready',
    (err: Error) => err.message,
  );

describe('the top folder of a WebDAV account', () => {
  it('is asked for with the listing its first file asks for, and once', async () => {
    const s = server({ 'PROPFIND 1': { status: 207, body: EMPTY_LISTING }, PUT: { status: 201 } });
    const writer = s.writer();
    expect(await writer.ensureDirectory(TOP)).toBe('');
    expect(s.asked).toEqual(['PROPFIND 1 /remote.php/dav/files/anna/']);

    await writer.upsertFile('', file('plan.txt'));
    await writer.ensureDirectory(TOP);
    await writer.upsertFile('', file('notes.txt'));
    expect(s.asked.filter((a) => a.startsWith('PROPFIND'))).toEqual(['PROPFIND 1 /remote.php/dav/files/anna/']);
    expect(s.asked.filter((a) => a.startsWith('PUT'))).toHaveLength(2);
  });

  it.each([
    ['without a folder for the migration', undefined],
    ['with one', 'Ownpace'],
  ])('says that the sign-in is refused, %s', async (_what, prefix) => {
    const s = server({ PROPFIND: { status: 401, body: 'No public access to this resource.' }, MKCOL: { status: 401, body: 'No public access to this resource.' } });
    const said = await endedBy(s.writer(prefix).ensureDirectory(TOP));
    expect(said).toContain('401');
    expect(classifyFailure(said, 'target')).toBe('auth_expired');
  });

  it('says that the server is away, after the tries that every request there has', async () => {
    vi.useFakeTimers();
    try {
      const s = server({ PROPFIND: { status: 503, body: 'System in maintenance mode.' } });
      const made = s.writer().ensureDirectory(TOP).then(
        () => undefined,
        (err: Error) => err,
      );
      await vi.runAllTimersAsync();
      const thrown = await made;
      expect(thrown?.message).toBe('PROPFIND on the top folder failed with status 503: System in maintenance mode.');
      expect(serverWasAway(thrown)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['will not be listed', { 'PROPFIND 1': { status: 403 }, 'PROPFIND 0': { status: 207, body: EMPTY_LISTING } }],
    ['is not told about at all', { PROPFIND: { status: 403 } }],
    ['fails at it', { PROPFIND: { status: 501 } }],
  ])('is ready when it %s: each file is asked about on its own', async (_what, answers) => {
    const s = server({ ...answers, PUT: { status: 201 } });
    expect(await endedBy(s.writer().ensureDirectory(TOP))).toBe('it was made ready');
  });
});
