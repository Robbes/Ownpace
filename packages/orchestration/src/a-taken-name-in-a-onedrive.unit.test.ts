// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A NAME THAT BECAME FREE, WHERE THE OLD ACCOUNT IS A ONEDRIVE (0058 T23; 2027-01-01).
 *
 * Microsoft says once what was deleted since a link. A pass that finds a taken name free reads that folder from its
 * beginning, and the first version threw the link away for that. So of a file that was deleted right then it only saw that
 * it was not there, which is no word to remove a copy on. Through the real source, against its change feed.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GraphDriveSource } from '@openmig/connectors';
import { runFileSync } from '@openmig/core';
import { PgCursorStore, PgLedger } from '@openmig/ledger';
import { fileNaturalKeyHash, type OAuth2Token, type TokenProvider } from '@openmig/shared';
import { clean, down, inDb, migration, newAccount, oldAccount, ONE, TENANT, up } from './__testing__/accounts-with-files.ts';

const GRAPH = 'https://graph.microsoft.com/v1.0/me';
const realFetch = globalThis.fetch;
beforeAll(up, 120_000);
afterAll(down);
beforeEach(async () => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  await clean();
});
afterEach(() => {
  globalThis.fetch = realFetch;
  vi.restoreAllMocks();
});

/** A OneDrive with files at the top, as Graph's root delta and its change feed answer. */
function oneDrive() {
  let clock = 1;
  const entries = new Map<string, { id: string; name: string; text: string; at: number; deleted?: true }>();
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const itemOf = (e: { id: string; name: string; text: string; at: number; deleted?: true }) =>
    e.deleted
      ? { id: e.id, deleted: {} }
      : { id: e.id, name: e.name, size: e.text.length, eTag: `v${e.at}`, cTag: `v${e.at}`, lastModifiedDateTime: '2026-04-01T09:00:00Z', file: { mimeType: 'text/plain' }, parentReference: { id: 'root-id', path: '/drive/root:' } };
  const root = { id: 'root-id', name: 'root', folder: { childCount: 0 }, root: {} };
  const asked: string[] = [];
  const answer = async (input: string | URL | Request): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    asked.push(`${url.pathname}${url.search}`);
    const link = `${GRAPH}/drive/root/delta?token=${clock}`;
    if (url.searchParams.has('token')) {
      const since = Number(url.searchParams.get('token'));
      return json({ value: [...entries.values()].filter((e) => e.at > since).map(itemOf), '@odata.deltaLink': link });
    }
    if (url.pathname.endsWith('/me/drive/root/delta')) return json({ value: [root, ...[...entries.values()].filter((e) => !e.deleted).map(itemOf)], '@odata.deltaLink': link });
    const content = /\/me\/drive\/items\/([^/]+)\/content$/.exec(url.pathname);
    if (content) return new Response(entries.get(content[1]!)!.text, { status: 200 });
    throw new Error(`not served: ${url.href}`);
  };
  return {
    answer, asked,
    put: (id: string, name: string, text: string) => void entries.set(id, { id, name, text, at: (clock += 1) }),
    throwAway: (id: string) => void entries.set(id, { ...entries.get(id)!, at: (clock += 1), deleted: true }),
  };
}

const tokenProvider = {
  getToken: async () => ({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() / 1000 + 3600 }) as OAuth2Token,
  refresh: vi.fn(), isTokenValid: () => true, getTokenStatus: vi.fn(),
} as unknown as TokenProvider;

function bed() {
  const [drive, to] = [oneDrive(), newAccount()];
  globalThis.fetch = drive.answer as typeof fetch;
  const { writer } = migration(oldAccount(), to);
  const pass = () =>
    inDb((db) => {
      const ledger = new PgLedger(db);
      return runFileSync({
        tenantId: TENANT, mappingId: ONE, source: new GraphDriveSource({ tokenProvider, tenantId: 't' }), target: writer(ledger), ledger, cursors: new PgCursorStore(db), concurrency: 3,
        sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true,
      });
    });
  const evidence = async (path: string) =>
    (await inDb((db) => new PgLedger(db).listDeletions(TENANT, ONE, 'file', { everyClaim: true }))).find(({ naturalKeyHash }) => naturalKeyHash === fileNaturalKeyHash(path))?.evidence;
  return { drive, to, pass, evidence };
}

describe('what was deleted in a OneDrive', () => {
  it('is its own word, where no name became free (this is how it should be)', async () => {
    const { drive, pass, evidence } = bed();
    drive.put('1', 'cv.pdf', 'the cv of the old account');
    drive.put('2', 'old.txt', 'old');
    expect(await pass()).toMatchObject({ created: 2 });
    drive.throwAway('2');
    for (let passes = 0; passes < 3; passes += 1) await pass();
    expect(await evidence('/old.txt')).toBe('reported');
  });

  it('is its own word as well where a taken name became free since the pass before', async () => {
    const { drive, to, pass, evidence } = bed();
    drive.put('1', 'cv.pdf', 'the cv of the old account');
    drive.put('2', 'old.txt', 'old');
    to.put('cv.pdf', 'theirs');
    expect(await pass()).toMatchObject({ created: 1, adopted: 1, namesTaken: 1 });
    drive.throwAway('2');
    to.rename('cv.pdf', 'mine.pdf');
    for (let passes = 0; passes < 3; passes += 1) await pass();
    expect(to.says('cv.pdf')).toBe('the cv of the old account');
    expect(await evidence('/old.txt')).toBe('reported');
  });

  it('and ever after, where they kept theirs under another name and threw the taken one away', async () => {
    const { drive, to, pass, evidence } = bed();
    drive.put('1', 'cv.pdf', 'the cv of the old account');
    drive.put('2', 'old.txt', 'old');
    to.put('cv.pdf', 'theirs');
    await pass();
    drive.throwAway('1');
    to.rename('cv.pdf', 'mine.pdf');
    for (let passes = 0; passes < 5; passes += 1) await pass();
    drive.throwAway('2');
    for (let passes = 0; passes < 5; passes += 1) await pass();
    expect(await evidence('/old.txt')).toBe('reported');
  });
});
