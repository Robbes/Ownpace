// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FOLDER NAMED AFTER A MAIL ADDRESS (2026-12-30).
 *
 * Two members of a household bring their files to one Nextcloud, and each gets a
 * folder there named after the account they come from: `anna@gmail.com`. The app
 * fills that name in itself. Every file was copied, and the check then said that
 * not one had arrived, so nobody could switch over. Its listing compared the
 * server's path with our address, one of them with the `@` escaped and the other
 * not, and passed over every file as one that is not ours. A space and an accent
 * did it too, in a folder's name or in the user name at the Nextcloud.
 *
 * On the old side the address is typed by hand, and it may lead to a folder: the
 * guide says so. An `@` or a comma in it made the server's whole path the
 * folder. And a file that was deleted in such a folder was looked for in the bin
 * under a path without that folder, and so was never found there: Ownpace only
 * inferred from its absence that it was gone, and what is inferred is never
 * removed from the new account, also not when its owner asks.
 *
 * Real source, real pass, real writer, real check and real removal here, over a
 * made-up Nextcloud that keeps what it is given and spells a path as it does.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  asMappingId,
  asTenantId,
  fileContentHash,
  fileNaturalKeyHash,
  resetLogLevel,
  setLogLevel,
  type LedgerVerificationReader,
} from '@openmig/shared';
import { WebdavFileSource } from '../../connectors/src/webdav-source.ts';
import { WebDAVTargetWriter } from '../../engines/src/webdav-target-writer.ts';
import { applyDeletion } from '../../core/src/apply-deletion.ts';
import { runFileSync } from '../../core/src/dav-sync.ts';
import { runVerification } from '../../core/src/verification.ts';
import { createRealVerificationDeps } from '../../core/src/verification-implementations.ts';
import { MemoryCursorStore, MemoryLedger } from '../../core/src/__testing__/memory.ts';
import { fileEndpointFromCreds } from './dav-endpoint.ts';

const TENANT = asTenantId('7e550000-e29b-41d4-a716-4466554407a1');
const MAPPING = asMappingId('7e550000-e29b-41d4-a716-4466554407a2');
const CLOUD = 'https://cloud.example.test/remote.php/dav';

beforeEach(() => setLogLevel('error'));
afterEach(() => resetLogLevel());

/** How Nextcloud writes a path in an answer: everything escaped but letters, digits and `_-.~()/`. */
const asItWrites = (path: string, capitals: boolean): string =>
  path.replace(/[^A-Za-z0-9_\-.~()/]/gu, (c) =>
    [...new TextEncoder().encode(c)]
      .map((byte) => `%${byte.toString(16).padStart(2, '0')}`)
      .map((escaped) => (capitals ? escaped.toUpperCase() : escaped))
      .join(''),
  );

interface Asked {
  readonly method: string;
  readonly url: string;
  readonly headers?: Record<string, string>;
  readonly body?: unknown;
}

/** One Nextcloud: its accounts' files by their whole path, and what was thrown away. */
function nextcloud(capitals = true) {
  const files = new Map<string, Uint8Array>();
  const folders = new Set<string>();
  const thrownAway: string[] = [];
  const asked: string[] = [];
  const write = (path: string) => asItWrites(path, capitals);
  const etag = (path: string) => `"${files.get(path)!.byteLength}-${path.length}"`;
  const xml = (status: string, rows: readonly string[]) => ({
    status: 207,
    headers: {},
    body: `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:nc="http://nextcloud.org/ns">${rows
      .map(([...row]) => row.join(''))
      .map((prop) => prop.replace('@@', status))
      .join('')}</d:multistatus>`,
  });
  const row = (path: string, folder: boolean): string =>
    `<d:response><d:href>${write(path)}${folder ? '/' : ''}</d:href><d:propstat><d:prop>` +
    `<d:resourcetype>${folder ? '<d:collection/>' : ''}</d:resourcetype>` +
    (folder ? '' : `<d:getcontentlength>${files.get(path)!.byteLength}</d:getcontentlength><d:getetag>${etag(path)}</d:getetag>`) +
    '</d:prop><d:status>@@</d:status></d:propstat></d:response>';
  const OK = 'HTTP/1.1 200 OK';
  const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/'));

  const request = async ({ method, url, headers = {}, body }: Asked) => {
    const path = decodeURIComponent(new URL(url).pathname).replace(/\/+$/, '');
    asked.push(`${method} ${path.replace('/remote.php/dav', '')}`);
    const answer = (status: number, more: Record<string, unknown> = {}) => ({ status, headers: {}, body: '', ...more });
    const bin = /\/dav\/trashbin\/([^/]+)\/trash$/.exec(path);
    if (bin) {
      const mine = `/remote.php/dav/files/${bin[1]}/`;
      return xml(OK, thrownAway.filter((at) => at.startsWith(mine)).map((at, n) =>
        `<d:response><d:href>${write(`${path}/${n}`)}</d:href><d:propstat><d:prop><nc:trashbin-original-location>` +
        `${at.slice(mine.length)}</nc:trashbin-original-location></d:prop><d:status>@@</d:status></d:propstat></d:response>`));
    }
    const isFolder = folders.has(path);
    if (method === 'PROPFIND') {
      if (!isFolder && !files.has(path)) return answer(404);
      const within = headers.Depth === '0' ? [] : [...folders].filter((f) => parentOf(f) === path).map((f) => row(f, true))
        .concat([...files.keys()].filter((f) => parentOf(f) === path).map((f) => row(f, false)));
      return xml(OK, [row(path, isFolder), ...within]);
    }
    if (method === 'MKCOL') {
      if (isFolder) return answer(405);
      if (!folders.has(parentOf(path))) return answer(409);
      folders.add(path);
      return answer(201);
    }
    if (method === 'PUT') {
      if (isFolder || !folders.has(parentOf(path))) return answer(409);
      if (files.has(path) && headers['If-None-Match'] === '*') return answer(412);
      files.set(path, new Uint8Array(await new Response(body as never).arrayBuffer()));
      return answer(201, { headers: { etag: etag(path) } });
    }
    if (!files.has(path)) return answer(404);
    if (method === 'DELETE') {
      files.delete(path);
      thrownAway.push(path);
      return answer(204);
    }
    const bytes = files.get(path)!;
    return answer(200, { headers: { etag: etag(path) }, body: new TextDecoder().decode(bytes), bodyBytes: bytes });
  };

  return {
    asked,
    client: { request: request as never },
    /** An account, with these files in it by their path in the account. */
    account(user: string, holds: Readonly<Record<string, string>> = {}) {
      const root = `/remote.php/dav/files/${user}`;
      for (const at of ['/remote.php/dav', '/remote.php/dav/files', root]) folders.add(at);
      for (const [path, text] of Object.entries(holds)) {
        path.split('/').slice(0, -1).forEach((_, n, all) => folders.add(`${root}/${all.slice(0, n + 1).join('/')}`));
        files.set(`${root}/${path}`, new TextEncoder().encode(text));
      }
    },
    /** Its owner throws a file away. */
    throwAway(user: string, path: string) {
      const at = `/remote.php/dav/files/${user}/${path}`;
      expect(files.delete(at), at).toBe(true);
      thrownAway.push(at);
    },
    /** What an account holds now, by path. */
    holds: (user: string): string[] =>
      [...files.keys()].filter((f) => f.startsWith(`/remote.php/dav/files/${user}/`)).map((f) => f.slice(`/remote.php/dav/files/${user}/`.length)).sort(),
  };
}

const PASSWORD = 'fixture-not-a-password';
const HERS = {
  'brief.txt': 'Dear Anna',
  'Mijn map/plan.txt': 'A plan',
  'Mijn map/foto’s/zee.jpg': 'The sea',
  // Four folders deep, by names that end an address where they are put into it as they read.
  'Vragen? #2/100% zeker/a&b/@thuis/antwoord.txt': 'Yes',
};
const KEYS = Object.keys(HERS);

interface Migration {
  /** The address of the old account's files, as somebody types it. */
  readonly from?: string;
  /** The user name at the new Nextcloud. */
  readonly user?: string;
  /** The folder its copies go to there. */
  readonly into?: string;
}

/** The ledger in memory, with the default its table has: a row is a copy, unless its writer says otherwise. */
class Ledger extends MemoryLedger {
  override recordIfAbsent(record: Parameters<MemoryLedger['recordIfAbsent']>[0]): ReturnType<MemoryLedger['recordIfAbsent']> {
    return super.recordIfAbsent({ status: 'copied', ...record });
  }
}

/** A migration of files, as a deployment puts one together, from a typed address into one Nextcloud account. */
function migration(cloud: ReturnType<typeof nextcloud>, { from = `${CLOUD}/files/old/`, user = 'family', into }: Migration = {}) {
  const ledger = new Ledger();
  const cursors = new MemoryCursorStore();
  const target = fileEndpointFromCreds('target', { url: CLOUD }, { username: user, password: PASSWORD }, 'nextcloud');
  const writer = () =>
    new WebDAVTargetWriter(
      { url: target.url, username: user, password: PASSWORD, ...(into === undefined ? {} : { targetFolderPrefix: into }) },
      { ledger, tenantId: TENANT, mappingId: MAPPING, httpClient: cloud.client },
    );
  const pass = () =>
    runFileSync({
      tenantId: TENANT,
      mappingId: MAPPING,
      source: new WebdavFileSource({ url: from, username: 'old', password: PASSWORD } as never, { httpClient: cloud.client }),
      target: writer(),
      ledger,
      cursors,
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      ...(into === undefined ? {} : { targetFolderPrefix: into }),
    });
  const check = (keys: readonly string[]) =>
    runVerification(
      createRealVerificationDeps({
        tenantId: TENANT,
        mappingId: MAPPING,
        config: {
          checksumSamplePercentage: 100,
          minSampleSize: 10,
          maxSampleSize: 1000,
          requiredMatchPercentage: 0.99,
          maxDiscrepancyPercentage: 0.01,
          verifyMail: false,
          verifyCalendar: false,
          verifyContacts: false,
          verifyFiles: true,
          verifyTasks: false,
        },
        verificationReader: {
          countItems: async () => keys.length,
          totalSizeBytes: async () => 0,
          getAllNaturalKeyHashes: async () => keys.map(fileNaturalKeyHash),
          getSamples: async () =>
            Object.entries(HERS).map(([key, text]) => ({ id: key, naturalKeyHash: fileNaturalKeyHash(key), contentHash: fileContentHash(new TextEncoder().encode(text)) })),
        } as unknown as LedgerVerificationReader,
        targetReindexers: { files: writer() },
      }),
    );
  return {
    pass,
    check,
    deletions: () => ledger.listDeletions(TENANT, MAPPING),
    remove: (key: string) =>
      applyDeletion(
        { tenantId: TENANT, mappingId: MAPPING, domain: 'file', ledger, target: writer(), stillTheAuthority: async () => true },
        fileNaturalKeyHash(key),
      ),
  };
}

describe('files that go to a folder, or an account, with more than letters in its name', () => {
  it.each<[string, Migration]>([
    ['a folder with an ordinary name', { into: 'Google' }],
    ['a folder named after a mail address, as the app names one', { into: 'anna@gmail.com' }],
    ['a folder with a space in its name', { into: 'Van Google' }],
    ['a folder with an accent in its name', { into: 'Financiën' }],
    ['a folder in a folder', { into: 'Oud & nieuw/anna@gmail.com' }],
    ['an account whose user name is a mail address', { user: 'family@example.test' }],
    ['an account whose user name has a space', { user: 'Familie Jansen' }],
    ['an account whose user name has an apostrophe', { user: "o'brien" }],
    ['both', { user: 'family@example.test', into: 'anna@gmail.com' }],
  ])('are all found again by the check: %s', async (_what, to) => {
    for (const capitals of [true, false]) {
      const cloud = nextcloud(capitals);
      cloud.account('old', HERS);
      cloud.account(to.user ?? 'family', { 'was here.txt': 'theirs' });
      const m = migration(cloud, to);

      expect(await m.pass()).toMatchObject({ created: KEYS.length, failed: 0 });
      const at = to.into === undefined ? '' : `${to.into}/`;
      expect(cloud.holds(to.user ?? 'family')).toEqual([...KEYS.map((key) => `${at}${key}`), 'was here.txt'].sort());

      const result = await m.check(KEYS);
      expect(result.files).toMatchObject({ sourceCount: KEYS.length, targetCount: KEYS.length, missingOnTarget: 0 });
      expect(result.files.issues.filter((issue) => issue.severity === 'ERROR')).toEqual([]);
      expect(result.canProceedToCutover).toBe(true);
    }
  });

  it('are still reported when one is really gone from there', async () => {
    const cloud = nextcloud();
    cloud.account('old', HERS);
    cloud.account('family');
    const m = migration(cloud, { into: 'anna@gmail.com' });
    await m.pass();
    cloud.throwAway('family', 'anna@gmail.com/brief.txt');
    expect((await m.check(KEYS)).files).toMatchObject({ sourceCount: KEYS.length, targetCount: KEYS.length - 1, missingOnTarget: 1 });
  });
});

describe('files read from an address that somebody typed', () => {
  it.each([
    ['the account itself', 'old', '', 'old/'],
    ['a user name that is a mail address, with its @ as it is', 'old@example.test', '', 'old@example.test/'],
    ['the same, escaped', 'old@example.test', '', 'old%40example.test/'],
    ['a folder, with a comma and a space in its name', 'old', 'Huis, tuin/', 'old/Huis, tuin/'],
    ['a folder with an accent in its name, and no slash at the end', 'old', 'Financiën/', 'old/Financiën'],
  ])('keep the names they have there: %s', async (_what, user, folder, typed) => {
    for (const capitals of [true, false]) {
      const cloud = nextcloud(capitals);
      cloud.account(user, { ...Object.fromEntries(KEYS.map((key) => [`${folder}${key}`, HERS[key as keyof typeof HERS]])), 'elsewhere.txt': 'not asked for' });
      cloud.account('family');
      const m = migration(cloud, { from: `${CLOUD}/files/${typed}` });

      const expected = folder === '' ? [...KEYS, 'elsewhere.txt'] : KEYS;
      expect(await m.pass()).toMatchObject({ created: expected.length, failed: 0 });
      expect(cloud.holds('family')).toEqual([...expected].sort());
      // Nothing was asked of an address that does not exist.
      expect(cloud.asked.filter((a) => a.includes('remote.php'))).toEqual([]);
      expect(await m.pass()).toMatchObject({ created: 0, failed: 0, moves: [], deletions: [] });
    }
  });
});

describe('a file deleted in a folder that the address leads to', () => {
  it.each([
    ['the account itself', '', 'old/'],
    ['a folder', 'letters/', 'old/letters/'],
    ['a folder in a folder, with a space and an accent', 'Mijn map/Financiën/', 'old/Mijn%20map/Financiën/'],
  ])('is found in the bin, and goes from the new account when its owner says so: %s', async (_what, folder, typed) => {
    const cloud = nextcloud();
    cloud.account('old', { [`${folder}brief.txt`]: 'Dear Anna', [`${folder}plan.txt`]: 'A plan' });
    cloud.account('family');
    const m = migration(cloud, { from: `${CLOUD}/files/${typed}` });
    await m.pass();

    cloud.throwAway('old', `${folder}brief.txt`);
    expect((await m.pass()).deletions).toMatchObject([{ naturalKeyHash: fileNaturalKeyHash('brief.txt'), evidence: 'trashed', confirmed: true }]);
    expect(cloud.holds('family')).toEqual(['brief.txt', 'plan.txt']);
    expect(await m.remove('brief.txt')).toMatchObject({ ok: true });
    expect(cloud.holds('family')).toEqual(['plan.txt']);
  });

  it('is not taken for a file of the same name that was thrown away elsewhere in the account', async () => {
    const cloud = nextcloud();
    cloud.account('old', { 'letters/brief.txt': 'Dear Anna', 'letters/plan.txt': 'A plan', 'brief.txt': 'another letter' });
    cloud.account('family');
    const m = migration(cloud, { from: `${CLOUD}/files/old/letters/` });
    await m.pass();
    // Hers is renamed in the folder, and the other one goes into the bin.
    cloud.throwAway('old', 'brief.txt');
    expect((await m.pass()).deletions).toEqual([]);
    expect(await m.deletions()).toEqual([]);
  });
});
