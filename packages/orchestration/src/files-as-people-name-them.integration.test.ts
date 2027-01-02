// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * FILES AS PEOPLE NAME THEM, into a real Nextcloud (0058 T14, 2026-12-31).
 *
 * The tests copied `plan.txt`. People have a file without a byte in it, one with a party
 * popper in its name, two that differ in a capital alone, a name of two hundred signs, and
 * names with the signs that mean something else in an address. So a tree of those goes from
 * one Nextcloud account to another: each file with the same bytes, the same name and its
 * date, the next pass with nothing to do, and the check with each file found.
 *
 * And from a source of this test's own, names as Google Drive and Dropbox hand them over
 * from a Mac: an accent as two signs, the letter and the mark. Nextcloud keeps the name as
 * one sign. To a person that is the same name, and it has to be to the check.
 *
 * And a file that its owner throws away for a folder of the same name, whose copy is in the way
 * there (0058 T20): what the server says of that is what this test is for.
 *
 * And the same photo in two folders, both of which got another name (0058 T25): each old copy is
 * told as moved to its own new place, and goes there when somebody asks for it.
 *
 * And a new file under the name of one whose copy was removed there on a press (0058 T26): it is copied, and the
 * one that was removed is not when it comes back.
 *
 * And a file that was saved anew in an old account at Nextcloud and then moved, while the one before it lies in the real bin
 * there (0058 T27): it is told as moved, and not as thrown away.
 *
 * And the old copies of a whole folder whose name got other capitals, all removed with one press (0058 T31): a real Nextcloud
 * keeps the two folders apart and says so, and what its owner changed there stays.
 *
 * UUID family: `00580014-e29b-41d4-a716-44665544XXXX`, built from two prefixes.
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, fileNaturalKeyHash, oldCopiesOf, orderOldCopies, readOldCopiesOrder, type FileFolder, type FileItem, type FileSource, type RawFileItem } from '@openmig/shared';
import { WebdavFileSource } from '../../connectors/src/webdav-source.ts';
import { applyDeletion, applyRelocation } from '../../core/src/apply-deletion.ts';
import { runFileSync } from '../../core/src/dav-sync.ts';
import { removeOldCopiesAsOrdered } from '../../core/src/old-copies.ts';
import { runVerification } from '../../core/src/verification.ts';
import { createRealVerificationDeps } from '../../core/src/verification-implementations.ts';
import { WebDAVTargetWriter } from '../../engines/src/webdav-target-writer.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { createLedgerVerificationReader } from '../../ledger/src/verification-queries.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { confirmedList } from '../../testing/src/the-confirmed-list.ts';
import { fileEndpointFromCreds } from './dav-endpoint.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

const NEXTCLOUD_WEBDAV_URL = process.env.NEXTCLOUD_WEBDAV_URL;
const ADMIN = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const ADMIN_PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';

if (!NEXTCLOUD_WEBDAV_URL) {
  console.warn('[files-as-people-name-them] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('files as people name them (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  /** One migration for the tree at Nextcloud, one for the Mac's, each of an organisation of its own. */
  const migration = (prefix: string) => ({ prefix, tenantId: asTenantId(`${prefix}01`), mappingId: asMappingId(`${prefix}02`) });
  type Migration = ReturnType<typeof migration>;
  const FROM_NEXTCLOUD = migration('00580014-e29b-41d4-a716-4466554400');
  const FROM_A_MAC = migration('00580014-e29b-41d4-a716-4466554401');
  const OF_ONE_NAME = migration('00580014-e29b-41d4-a716-4466554402');
  const TAKEN_AWAY = migration('00580014-e29b-41d4-a716-4466554403');
  const IN_TWO_FOLDERS = migration('00580014-e29b-41d4-a716-4466554404');
  const REMOVED = migration('00580014-e29b-41d4-a716-4466554405');
  const SAVED_ANEW = migration('00580014-e29b-41d4-a716-4466554406');
  const WITH_ONE_PRESS = migration('00580014-e29b-41d4-a716-4466554407');
  const DAV = NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '');

  const RUN = randomUUID().slice(0, 8);
  const OLD = `names-old-${RUN}`;
  const NEW = `names-new-${RUN}`;
  /** Long and mixed, for the password policy app Nextcloud ships enabled. */
  const PASSWORD = `${randomBytes(18).toString('base64url')}-Aa1`;

  const everyByte = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
  /** A tree at Nextcloud, by the names it takes, with what each file holds. */
  const TREE: Readonly<Record<string, Buffer>> = {
    'leeg.txt': Buffer.alloc(0),
    '🎉 Feest!.txt': Buffer.from('party'),
    'Foto.jpg': Buffer.from('a capital'),
    'foto.jpg': Buffer.from('none'),
    'rapport': Buffer.from('a file by the name of a folder, but for its end'),
    'rapport 2/rapport.txt': Buffer.from('and one in it'),
    '100% zeker, 50%20 en %zz.txt': Buffer.from('per cent'),
    'a+b=c & d;e,f.txt': Buffer.from('plus'),
    'vraag? nee! #3 ~ [oud] (1) {x} $5 @home.txt': Buffer.from('signs'),
    "Anna's “eigen” ’t map/het 'boek'.txt": Buffer.from('quotes'),
    'tijd 12:30 <a> "b" | c * d.txt': Buffer.from('what Windows refuses'),
    '.verborgen': Buffer.from('hidden'),
    '.map/.ook': Buffer.from('hidden in hidden'),
    'einde met een punt.': Buffer.from('dot'),
    'Île d’Oléron/Übergröße.txt': Buffer.from('accents, each as one sign'),
    '日本語/ファイル.txt': Buffer.from('no letter of ours'),
    'مرحبا.txt': Buffer.from('from right to left'),
    [`${'lang'.repeat(50)}.txt`]: Buffer.from('two hundred signs'),
    '1/2/3/4/5/6/7/8/9/10/diep.txt': Buffer.from('deep'),
    'alle bytes.bin': everyByte,
  };
  /** As a Mac names them: the accent is a sign of its own, after its letter. */
  const FROM_THE_MAC: Readonly<Record<string, Buffer>> = {
    'Financie\u0308n 2026.xlsx': Buffer.from('figures'),
    'Reu\u0308nie/foto\u2019s van Rene\u0301.jpg': Buffer.from('faces'),
    'Reu\u0308nie/gewoon.txt': Buffer.from('plain, in a folder that is not'),
    'zonder.txt': Buffer.from('plain'),
  };
  const WRITTEN = '2019-05-04T18:30:00.000Z';

  const basic = (user: string): string =>
    `Basic ${Buffer.from(`${user}:${user === ADMIN ? ADMIN_PASSWORD : PASSWORD}`).toString('base64')}`;

  /** One call to Nextcloud's user API as the test admin; it throws when the server does not take it. */
  async function asAdmin(method: string, path: string, form?: Record<string, string>): Promise<void> {
    const answer = await fetch(`${new URL(DAV).origin}/ocs/v2.php/cloud/users${path}?format=json`, {
      method,
      headers: {
        Authorization: basic(ADMIN),
        'OCS-APIRequest': 'true',
        Accept: 'application/json',
        ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      ...(form ? { body: new URLSearchParams(form).toString() } : {}),
    });
    const body = await answer.text();
    if (answer.status !== 200 || !body.includes('"status":"ok"')) {
      throw new Error(`Nextcloud's user API answered ${method} ${path || '/'} with ${answer.status}: ${body.slice(0, 300)}`);
    }
  }

  /** A WebDAV call of the test's own, in one of the two accounts. */
  const dav = (user: string, method: string, path: string, more: { body?: Buffer; headers?: Record<string, string> } = {}): Promise<Response> =>
    fetch(`${DAV}/files/${encodeURIComponent(user)}/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method,
      headers: { Authorization: basic(user), ...more.headers },
      ...(more.body === undefined ? {} : { body: new Uint8Array(more.body) }),
    });

  /** What the new account gives for each file, by the name it has at the old one: `the same`, or what differs. */
  async function compared(tree: Readonly<Record<string, Buffer>>, into = ''): Promise<Record<string, string>> {
    const said: Record<string, string> = {};
    for (const [path, bytes] of Object.entries(tree)) {
      const answer = await dav(NEW, 'GET', `${into}${path}`);
      const held = Buffer.from(await answer.arrayBuffer());
      const date = new Date(answer.headers.get('last-modified') ?? 0).toISOString();
      said[path] =
        answer.status !== 200 ? `answered ${answer.status}` : !held.equals(bytes) ? `${bytes.length} bytes became ${held.length}` : date !== WRITTEN ? `dated ${date}` : 'the same';
    }
    return said;
  }
  const allTheSame = (tree: Readonly<Record<string, Buffer>>): Record<string, string> => Object.fromEntries(Object.keys(tree).map((path) => [path, 'the same']));

  describe('files as people name them (real Nextcloud)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);

    /** The new account's end, as a deployment puts it together from what was typed. */
    const writer = ({ tenantId, mappingId }: Migration, targetFolderPrefix: string) => {
      const { url } = fileEndpointFromCreds('target', { url: DAV }, { username: NEW, password: PASSWORD }, 'nextcloud');
      return new WebDAVTargetWriter(
        { url, username: NEW, password: PASSWORD, targetFolderPrefix },
        { ledger, tenantId, mappingId },
      );
    };
    const run = (one: Migration, source: FileSource, targetFolderPrefix: string) =>
      runFileSync({
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        tenantId: one.tenantId,
        mappingId: one.mappingId,
        source,
        target: writer(one, targetFolderPrefix),
        ledger,
        cursors,
        targetFolderPrefix,
      });
    const refusals = async ({ tenantId, mappingId }: Migration) => (await ledger.listFailures(tenantId, mappingId)).map((f) => `${f.displayName ?? f.naturalKeyHash}: ${f.lastError}`);
    /** A pass in which nothing may fail. */
    const pass = async (one: Migration, source: FileSource, targetFolderPrefix: string) => {
      const done = await run(one, source, targetFolderPrefix);
      expect(await refusals(one)).toEqual([]);
      return done;
    };
    const check = async (one: Migration, targetFolderPrefix: string) =>
      (
        await runVerification(
          createRealVerificationDeps({
            tenantId: one.tenantId,
            mappingId: one.mappingId,
            config: {
              checksumSamplePercentage: 100,
              minSampleSize: 50,
              maxSampleSize: 1000,
              requiredMatchPercentage: 1,
              maxDiscrepancyPercentage: 0,
              verifyMail: false,
              verifyCalendar: false,
              verifyContacts: false,
              verifyFiles: true,
              verifyTasks: false,
            },
            verificationReader: createLedgerVerificationReader({ db }),
            targetReindexers: { files: writer(one, targetFolderPrefix) },
          }),
        )
      ).files;
    /** And what the confirmed list says of them (0117 T2). */
    const list = async (one: Migration, targetFolderPrefix: string) =>
      (await confirmedList({ pool: db.$pool, tenantId: one.tenantId, mappingId: one.mappingId, targets: { file: writer(one, targetFolderPrefix) } })).file;

    /** An old account that names its files as a Mac does. */
    const mac: FileSource = {
      listFolders: async (): Promise<FileFolder[]> => [{ path: '' }, { path: 'Reu\u0308nie' }],
      listSince: async (folder) => ({
        items: Object.entries(FROM_THE_MAC)
          .filter(([path]) => path.split('/').slice(0, -1).join('/') === folder.path)
          .map(([path, bytes]): RawFileItem => ({
            item: { path, name: path.split('/').at(-1)!, isDirectory: false, size: bytes.length, etag: `v-${path}`, modifiedAt: WRITTEN, sourceRef: path },
          })),
        nextCursor: { value: 'end' } as never,
      }),
      fetch: async (item: FileItem): Promise<RawFileItem> => ({ item, content: new Uint8Array(FROM_THE_MAC[item.path]!) }),
    };

    beforeAll(async () => {
      for (const { prefix } of [FROM_NEXTCLOUD, FROM_A_MAC, OF_ONE_NAME, TAKEN_AWAY, IN_TWO_FOLDERS, REMOVED, SAVED_ANEW, WITH_ONE_PRESS]) {
        await seedMigration(db.$pool, prefix, { source: { kind: 'webdav' }, target: { kind: 'nextcloud' } });
      }
      for (const user of [OLD, NEW]) {
        await asAdmin('POST', '', { userid: user, password: PASSWORD });
        // Its first request makes the account's files, and Nextcloud's own examples in them.
        expect((await dav(user, 'PROPFIND', '')).status, user).toBe(207);
      }
      const refused: string[] = [];
      expect((await dav(OLD, 'MKCOL', 'Boom')).status).toBe(201);
      const made = new Set<string>();
      for (const [path, bytes] of Object.entries(TREE)) {
        const folders = path.split('/').slice(0, -1);
        for (let depth = 1; depth <= folders.length; depth += 1) {
          const folder = `Boom/${folders.slice(0, depth).join('/')}`;
          if (made.has(folder)) continue;
          made.add(folder);
          const answer = await dav(OLD, 'MKCOL', folder);
          if (answer.status !== 201) refused.push(`${folder}: ${answer.status} ${(await answer.text()).replace(/\s+/g, ' ').slice(0, 200)}`);
        }
        const answer = await dav(OLD, 'PUT', `Boom/${path}`, { body: bytes, headers: { 'X-OC-Mtime': String(Date.parse(WRITTEN) / 1000) } });
        if (answer.status !== 201) refused.push(`${path}: ${answer.status} ${(await answer.text()).replace(/\s+/g, ' ').slice(0, 200)}`);
      }
      expect(refused).toEqual([]);
    }, 180_000);

    afterAll(async () => {
      for (const { tenantId } of [FROM_NEXTCLOUD, FROM_A_MAC, OF_ONE_NAME, TAKEN_AWAY, IN_TWO_FOLDERS, REMOVED, SAVED_ANEW, WITH_ONE_PRESS]) await db.$pool.query('DELETE FROM tenant WHERE id = $1', [tenantId]);
      await db.close();
      for (const user of [OLD, NEW]) await asAdmin('DELETE', `/${encodeURIComponent(user)}`);
    }, 120_000);

    it('go from one account to another as they were, and the next pass finds nothing left to do', async () => {
      const source = () => new WebdavFileSource({ url: `${DAV}/files/${OLD}/Boom/`, username: OLD, password: PASSWORD } as never);
      const first = await pass(FROM_NEXTCLOUD, source(), 'Boom');
      expect(await compared(TREE, 'Boom/')).toEqual(allTheSame(TREE));
      expect(first).toMatchObject({ created: Object.keys(TREE).length, failed: 0 });
      expect(await pass(FROM_NEXTCLOUD, source(), 'Boom')).toMatchObject({ created: 0, updated: 0, failed: 0, moves: [], deletions: [] });
      expect(await check(FROM_NEXTCLOUD, 'Boom')).toMatchObject({
        status: 'PASS',
        sourceCount: Object.keys(TREE).length,
        targetCount: Object.keys(TREE).length,
        missingOnTarget: 0,
        extraOnTarget: 0,
        checksumMismatches: 0,
      });
      expect(await list(FROM_NEXTCLOUD, 'Boom')).toEqual({ verified: Object.keys(TREE).length });
    }, 240_000);

    it('go over by the names a Mac gives them, and are found again by the check', async () => {
      const first = await pass(FROM_A_MAC, mac, 'Mac');
      expect(await compared(FROM_THE_MAC, 'Mac/')).toEqual(allTheSame(FROM_THE_MAC));
      expect(first).toMatchObject({ created: Object.keys(FROM_THE_MAC).length, failed: 0 });
      expect(await pass(FROM_A_MAC, mac, 'Mac')).toMatchObject({ created: 0, updated: 0, failed: 0, moves: [], deletions: [] });
      expect(await check(FROM_A_MAC, 'Mac')).toMatchObject({
        status: 'PASS',
        sourceCount: Object.keys(FROM_THE_MAC).length,
        targetCount: Object.keys(FROM_THE_MAC).length,
        missingOnTarget: 0,
        extraOnTarget: 0,
        checksumMismatches: 0,
      });
      expect(await list(FROM_A_MAC, 'Mac')).toEqual({ verified: Object.keys(FROM_THE_MAC).length });
    }, 240_000);

    it('stay the files they are when the old account writes their accents the other way (0058 T19)', async () => {
      const [CHANGED, asTheMac] = ['Reu\u0308nie/gewoon.txt'.normalize('NFC'), (path: string) => path.normalize('NFD')];
      const now: Readonly<Record<string, Buffer>> = {
        ...Object.fromEntries(Object.entries(FROM_THE_MAC).map(([path, bytes]) => [path.normalize('NFC'), bytes])),
        [CHANGED]: Buffer.from('plain, and changed since'),
      };
      expect(Object.keys(now).filter((path) => path in FROM_THE_MAC), 'or this says nothing').toEqual(['zonder.txt']);
      const own = (folder: FileFolder) => Object.keys(now).filter((path) => path.split('/').slice(0, -1).join('/') === folder.path);
      const source: FileSource = {
        listFolders: async () => [{ path: '' }, { path: 'Reu\u0308nie'.normalize('NFC') }],
        listSince: async (folder) => ({
          items: own(folder).map((path): RawFileItem => ({
            item: { path, name: path.split('/').at(-1)!, isDirectory: false, size: now[path]!.length, etag: path === CHANGED ? 'v-2' : `v-${asTheMac(path)}`, modifiedAt: WRITTEN, sourceRef: asTheMac(path) },
          })),
          nextCursor: { value: 'end' } as never,
        }),
        listKeys: async (folder) => own(folder),
        fetch: async (item: FileItem): Promise<RawFileItem> => ({ item, content: new Uint8Array(now[item.path]!) }),
      };
      // Each is the copy it was, and the one that changed is written over where it stands.
      expect(await pass(FROM_A_MAC, source, 'Mac')).toMatchObject({ created: 0, adopted: 0, updated: 1, failed: 0, moves: [], deletions: [] });
      expect(await pass(FROM_A_MAC, source, 'Mac')).toMatchObject({ created: 0, adopted: 0, updated: 0, failed: 0, moves: [], deletions: [] });
      expect(await compared(now, 'Mac/')).toEqual(allTheSame(now));
      expect(await ledger.listDeletions(FROM_A_MAC.tenantId, FROM_A_MAC.mappingId, 'file')).toEqual([]);
      const count = Object.keys(now).length;
      expect(await check(FROM_A_MAC, 'Mac')).toMatchObject({ status: 'PASS', sourceCount: count, targetCount: count, missingOnTarget: 0, extraOnTarget: 0, checksumMismatches: 0 });
      expect(await list(FROM_A_MAC, 'Mac')).toEqual({ verified: count });
    }, 240_000);

    it('and a folder with the name of a file that was copied waits for that file alone, and comes once it is gone (0058 T20)', async () => {
      let now: Readonly<Record<string, Buffer>> = { Notes: Buffer.from('a file'), 'Zoo/ape.txt': Buffer.from('ape') };
      const folderOf = (path: string) => path.split('/').slice(0, -1).join('/');
      const own = (folder: FileFolder) => Object.keys(now).filter((path) => folderOf(path) === folder.path);
      const source: FileSource = {
        listFolders: async () => [...new Set(['', ...Object.keys(now).map(folderOf)])].sort().map((path) => ({ path })),
        listSince: async (folder) => ({
          items: own(folder).map((path): RawFileItem => ({
            item: { path, name: path.split('/').at(-1)!, isDirectory: false, size: now[path]!.length, etag: `v-${path}`, modifiedAt: WRITTEN, sourceRef: path },
          })),
          nextCursor: { value: 'end' } as never,
        }),
        listKeys: async (folder) => own(folder),
        fetch: async (item: FileItem): Promise<RawFileItem> => ({ item, content: new Uint8Array(now[item.path]!) }),
      };
      const IN = 'One name';
      expect(await pass(OF_ONE_NAME, source, IN)).toMatchObject({ created: 2, failed: 0 });
      now = { 'Notes/a.txt': Buffer.from('in a'), 'Notes/2026/b.txt': Buffer.from('in b'), 'Zoo/ape.txt': Buffer.from('ape'), 'Zoo/bee.txt': Buffer.from('bee') };
      for (const created of [1, 0]) {
        const said = await pass(OF_ONE_NAME, source, IN);
        expect(said).toMatchObject({ created, failed: 0 });
        expect(said.unreadCollections?.map(({ collection }) => collection)).toEqual(['Notes', 'Notes/2026']);
        expect(said.unreadCollections?.[0]?.error).toContain('The folder Notes cannot be made: a file has that name in the new account.');
      }
      expect((await dav(NEW, 'DELETE', `${IN}/Notes`)).status).toBe(204);
      expect(await pass(OF_ONE_NAME, source, IN)).toMatchObject({ created: 2, failed: 0 });
      expect(await compared(now, `${IN}/`)).toEqual(allTheSame(now));
      // And the other way round: a file with the name of a folder that stands there.
      const zoo = { 'Zoo/ape.txt': Buffer.from('ape'), 'Zoo/bee.txt': Buffer.from('bee') };
      now = { 'Notes/a.txt': Buffer.from('in a'), 'Notes/2026/b.txt': Buffer.from('in b'), Zoo: Buffer.from('a file') };
      expect(await run(OF_ONE_NAME, source, IN)).toMatchObject({ created: 0, failed: 1 });
      expect(await refusals(OF_ONE_NAME)).toEqual([expect.stringContaining('Zoo cannot be copied: a folder has that name in the new account.')]);
      expect(await compared(zoo, `${IN}/`)).toEqual(allTheSame(zoo));
    }, 240_000);

    /** A source that gives each file a number, as Dropbox, OneDrive and Google Drive do, and has a bin. */
    const byNumber = (files: ReadonlyMap<string, { path: string; text: string }>, bin: ReadonlySet<string> = new Set()): FileSource => {
      const folderOf = (path: string) => path.split('/').slice(0, -1).join('/');
      const own = (folder: FileFolder) => [...files].filter(([, { path }]) => folderOf(path) === folder.path);
      return {
        refStaysWithFile: true,
        listFolders: async () => [...new Set(['', ...[...files.values()].map(({ path }) => folderOf(path))])].sort().map((path) => ({ path })),
        listSince: async (folder) => ({
          items: own(folder).map(([number, { path, text }]): RawFileItem => ({
            item: { path, name: path.split('/').at(-1)!, isDirectory: false, size: text.length, etag: `v-${text}`, modifiedAt: WRITTEN, sourceRef: number },
          })),
          nextCursor: { value: 'end' } as never,
        }),
        listKeys: async (folder) => own(folder).map(([, { path }]) => path),
        listTrashedPaths: async () => ({ paths: [...bin], unnameable: 0 }),
        fetch: async (item: FileItem): Promise<RawFileItem> => ({ item, content: new Uint8Array(Buffer.from(files.get(item.sourceRef!)!.text)) }),
      };
    };

    it('and the same photo in two folders, both of which got another name: each old copy is told with its own new one, and goes when it is asked to (0058 T25)', async () => {
      /** Each file by the number that its provider gave it. Enough others, or so many moves at once look like something that went wrong. */
      const files = new Map<string, { path: string; text: string }>([
        ['n1', { path: 'baby/a.jpg', text: 'the photo' }],
        ['n2', { path: 'book/a.jpg', text: 'the photo' }],
        ['n3', { path: 'baby/list.txt', text: 'the first list' }],
        ...Array.from({ length: 20 }, (_, n) => [`o${n}`, { path: `others/${n}.txt`, text: `other ${n}` }] as const),
      ]);
      const source = byNumber(files);
      const IN = 'Two folders';
      const { tenantId, mappingId } = IN_TWO_FOLDERS;
      expect(await pass(IN_TWO_FOLDERS, source, IN)).toMatchObject({ created: 23, failed: 0 });
      for (const file of files.values()) file.path = file.path.replace(/^ba/, 'Ba').replace(/^bo/, 'Bo');
      files.get('n3')!.text = 'another list';
      for (const created of [3, 0]) {
        expect(await pass(IN_TWO_FOLDERS, source, IN)).toMatchObject({ created, failed: 0 });
        const moves = await Promise.all(
          (await ledger.listMoves(tenantId, mappingId, 'file')).map(async ({ naturalKeyHash, toNaturalKeyHash }) => {
            const [from, to] = await Promise.all([naturalKeyHash, toNaturalKeyHash!].map((key) => ledger.find(tenantId, mappingId, 'file', key)));
            return `${from?.naturalKey} to ${to?.naturalKey}`;
          }),
        );
        expect(moves.sort()).toEqual(['baby/a.jpg to Baby/a.jpg', 'baby/list.txt to Baby/list.txt', 'book/a.jpg to Book/a.jpg']);
        expect(await ledger.listDeletions(tenantId, mappingId, 'file')).toEqual([]);
      }
      const old = ['baby/a.jpg', 'baby/list.txt', 'book/a.jpg'];
      for (const path of old) {
        const asked = { tenantId, mappingId, domain: 'file' as const, ledger, target: writer(IN_TWO_FOLDERS, IN), stillTheAuthority: async () => true };
        expect(await applyRelocation(asked, fileNaturalKeyHash(path)), path).toMatchObject({ ok: true });
      }
      for (const path of old) expect((await dav(NEW, 'GET', `${IN}/${path}`)).status, path).toBe(404);
      const now = Object.fromEntries([...files.values()].map(({ path, text }) => [path, Buffer.from(text)]));
      expect(await compared(now, `${IN}/`)).toEqual(allTheSame(now));
      expect(await pass(IN_TWO_FOLDERS, source, IN)).toMatchObject({ created: 0, updated: 0, failed: 0 });
    }, 240_000);

    it('and the old copies of a folder whose name got other capitals all go with one press, and the one that its owner changed there stays (0058 T31)', async () => {
      // Every other one is a long text. An Apache in front compresses what it says of those, and marks their version.
      const name = (n: number) => `${n}.${n % 2 === 0 ? 'txt' : 'jpg'}`;
      const files = new Map<string, { path: string; text: string }>(Array.from({ length: 25 }, (_, n) => [`p${n}`, { path: `foto's/${name(n)}`, text: `photo ${n} `.repeat(400) }] as const));
      const source = byNumber(files);
      const IN = 'With one press';
      const { tenantId, mappingId } = WITH_ONE_PRESS;
      expect(await pass(WITH_ONE_PRESS, source, IN)).toMatchObject({ created: 25, failed: 0 });
      for (const file of files.values()) file.path = file.path.replace(/^f/, 'F');
      expect(await pass(WITH_ONE_PRESS, source, IN)).toMatchObject({ created: 25, failed: 0 });

      const deps = { tenantId, mappingId, domain: 'file' as const, ledger, target: writer(WITH_ONE_PRESS, IN), stillTheAuthority: async () => true };
      expect(await applyRelocation(deps, fileNaturalKeyHash("foto's/0.txt"))).toMatchObject({ ok: false, code: 'mass_relocation_suspected' });
      expect((await dav(NEW, 'PUT', `${IN}/foto's/3.jpg`, { body: Buffer.from('somebody drew on it') })).status).toBe(204);

      const of = { cursors, tenantId, mappingId };
      const rows = oldCopiesOf(await ledger.listMoves(tenantId, mappingId, 'file'));
      expect(rows.map(({ from, to }) => `${from} to ${to}`)).toEqual(Array(25).fill("foto's to Foto's"));
      await orderOldCopies(of, rows, new Date());
      expect(await removeOldCopiesAsOrdered({ ...deps, cursors }, Date.now() + 120_000)).toMatchObject({ removed: 24, stayed: 1, ended: 'done' });
      expect(await readOldCopiesOrder(of)).toMatchObject({ count: 25, removed: 24, stayed: [{ code: 'edited_on_target', count: 1 }], state: 'done' });

      for (let n = 0; n < 25; n += 1) expect((await dav(NEW, 'GET', `${IN}/foto's/${name(n)}`)).status, name(n)).toBe(n === 3 ? 200 : 404);
      const now = Object.fromEntries([...files.values()].map(({ path, text }) => [path, Buffer.from(text)]));
      expect(await compared(now, `${IN}/`)).toEqual(allTheSame(now));
      expect(await pass(WITH_ONE_PRESS, source, IN)).toMatchObject({ created: 0, updated: 0, failed: 0 });
    }, 240_000);

    it('and a new file under the name of one that was removed there on a press is copied, and the one that was removed is not when it comes back (0058 T26)', async () => {
      const REPORT = 'Work/report.pdf';
      // Enough others, or a fifth of them gone at once looks like something that went wrong.
      const files = new Map<string, { path: string; text: string }>([
        ['n1', { path: REPORT, text: 'the report of May' }],
        ...Array.from({ length: 20 }, (_, n) => [`o${n}`, { path: `others/${n}.txt`, text: `other ${n}` }] as const),
      ]);
      const bin = new Set<string>();
      const source = byNumber(files, bin);
      const IN = 'Removed';
      const { tenantId, mappingId } = REMOVED;
      const there = async () => {
        const answer = await dav(NEW, 'GET', `${IN}/${REPORT}`);
        return answer.status === 200 ? answer.text() : answer.status;
      };
      expect(await pass(REMOVED, source, IN)).toMatchObject({ created: 21, failed: 0 });
      const ofMay = files.get('n1')!;
      files.delete('n1');
      bin.add(REPORT);
      await pass(REMOVED, source, IN);
      const asked = { tenantId, mappingId, domain: 'file' as const, ledger, target: writer(REMOVED, IN), stillTheAuthority: async () => true };
      expect(await applyDeletion(asked, fileNaturalKeyHash(REPORT))).toMatchObject({ ok: true });
      expect(await there()).toBe(404);
      // It comes back from the bin.
      files.set('n1', ofMay);
      bin.clear();
      expect(await pass(REMOVED, source, IN)).toMatchObject({ created: 0, failed: 0, reappearedAfterRemoval: 1 });
      expect(await there()).toBe(404);
      files.delete('n1');
      files.set('n2', { path: REPORT, text: 'the report of June' });
      expect(await pass(REMOVED, source, IN)).toMatchObject({ created: 1, failed: 0 });
      expect(await there()).toBe('the report of June');
      expect(await pass(REMOVED, source, IN)).toMatchObject({ created: 0, updated: 0, failed: 0 });
    }, 240_000);

    it('and one that was saved anew in the old account and then moved is told as moved, while the one before it lies in the bin there (0058 T27)', async () => {
      const IN = 'Agenda';
      const source = () => new WebdavFileSource({ url: `${DAV}/files/${OLD}/${IN}/`, username: OLD, password: PASSWORD } as never);
      const { tenantId, mappingId } = SAVED_ANEW;
      const [WORK, ARCHIVE] = ['Werk/agenda.txt', 'Archief/agenda.txt'] as const;
      const asked = async (method: string, path: string, more: { body?: Buffer; headers?: Record<string, string> } = {}) => (await dav(OLD, method, path === '' ? IN : `${IN}/${path}`, more)).status;
      const told = async () => ({
        moved: (await ledger.listMoves(tenantId, mappingId, 'file')).map((one) => one.naturalKeyHash),
        deleted: (await ledger.listDeletions(tenantId, mappingId, 'file')).map((one) => [one.naturalKeyHash, one.evidence]),
      });
      for (const folder of ['', 'Werk', 'Archief']) expect(await asked('MKCOL', folder), folder).toBe(201);
      expect(await asked('PUT', WORK, { body: Buffer.from('May') })).toBe(201);
      for (let n = 0; n < 8; n += 1) expect(await asked('PUT', `Werk/${n}.txt`, { body: Buffer.from(`other ${n}`) })).toBe(201);
      expect(await pass(SAVED_ANEW, source(), IN)).toMatchObject({ created: 9, failed: 0 });
      // As many programs save a file: the old one goes to the bin, and a new one gets its name.
      expect(await asked('DELETE', WORK)).toBe(204);
      expect(await asked('PUT', WORK, { body: Buffer.from('June, and longer') })).toBe(201);
      for (const updated of [1, 0]) expect(await pass(SAVED_ANEW, source(), IN)).toMatchObject({ created: 0, updated, failed: 0 });
      expect(await told()).toEqual({ moved: [], deleted: [] });

      expect(await asked('MOVE', WORK, { headers: { Destination: `${DAV}/files/${encodeURIComponent(OLD)}/${IN}/${ARCHIVE}` } })).toBe(201);
      for (const created of [1, 0]) {
        expect(await pass(SAVED_ANEW, source(), IN)).toMatchObject({ created, failed: 0 });
        expect(await told()).toEqual({ moved: [fileNaturalKeyHash(WORK)], deleted: [] });
      }
      // And thrown away, it lies there itself.
      expect(await asked('DELETE', ARCHIVE)).toBe(204);
      await pass(SAVED_ANEW, source(), IN);
      expect((await told()).deleted).toContainEqual([fileNaturalKeyHash(ARCHIVE), 'trashed']);
    }, 240_000);

    it('and one that its owner threw away in the new account is fetched once for a change, and not made again (0092 T29)', async () => {
      const files: Record<string, { text: string; version: number }> = { 'report.txt': { text: 'May', version: 1 }, 'photo.txt': { text: 'a photo', version: 1 } };
      const fetched: string[] = [];
      /** An old account with no cursor of its own: it lists everything each time. */
      const source: FileSource = {
        listFolders: async () => [{ path: '' }],
        listSince: async () => ({
          items: Object.entries(files).map(([path, { text, version }]): RawFileItem => ({
            item: { path, name: path, isDirectory: false, size: text.length, etag: `v-${version}`, modifiedAt: WRITTEN, sourceRef: path },
          })),
          nextCursor: { value: 'end' } as never,
        }),
        listKeys: async () => Object.keys(files),
        fetch: async (item: FileItem): Promise<RawFileItem> => (fetched.push(item.path), { item, content: new Uint8Array(Buffer.from(files[item.path]!.text)) }),
      };
      const IN = 'Taken away';
      expect(await pass(TAKEN_AWAY, source, IN)).toMatchObject({ created: 2, failed: 0 });
      expect((await dav(NEW, 'DELETE', `${IN}/report.txt`)).status).toBe(204);

      for (const [version, text] of ['June', 'July'].entries()) {
        files['report.txt'] = { text, version: version + 2 };
        fetched.length = 0;
        expect(await pass(TAKEN_AWAY, source, IN)).toMatchObject({ created: 0, updated: 0, goneFromTarget: 1 });
        const quiet = await pass(TAKEN_AWAY, source, IN);
        expect(quiet).toMatchObject({ created: 0, updated: 0, failed: 0 });
        expect(quiet.goneFromTarget).toBeUndefined();
        expect(fetched).toEqual(['report.txt']);
      }
      expect((await dav(NEW, 'GET', `${IN}/report.txt`)).status).toBe(404);
      expect(await compared({ 'photo.txt': Buffer.from('a photo') }, `${IN}/`)).toEqual({ 'photo.txt': 'the same' });
    }, 240_000);
  });
}
