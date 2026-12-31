// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A NEXTCLOUD ACCOUNT WITH NO ROOM LEFT, against a real one (workplan 0110;
 * the category is of 2026-12-23).
 *
 * A destination that is full answered in the words of a daily limit and read as
 * one, so the owner was told it resumes tomorrow by itself. It is a category of
 * its own now, `target_full`, which only a person ends. The unit tests
 * (`a-destination-that-is-full`, in the shared package and in the engines) hold
 * the rule to the answer as it is written down. This holds the whole way to the
 * answer a server gives: an account whose quota is used up, a files pass into
 * it, and the row the owner's list of failures reads.
 *
 *  1. Neither file is copied and neither is lost: the pass, which could write
 *     nothing, ends as that (2026-12-30), each row is `failed` with
 *     `target_full` and the server's 507, and nothing stands at its path. One
 *     file goes as a single request, the other in pieces, which Nextcloud
 *     measures by the length of the whole file.
 *  2. Once there is room, the next pass copies both by itself, byte for byte,
 *     and no failure is left.
 *
 * The full account is one of its own: made through Nextcloud's user API as the
 * test admin, and removed at the end. Its quota is set to nothing only after
 * its first request, which is when Nextcloud lays down the account's example
 * files. The first thing the first case asks is that a write of the test's own
 * is answered 507, so a quota that did not take says so in its own words.
 *
 * Files only: Nextcloud keeps calendars and contacts outside the quota.
 *
 * UUID family: `01100000-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  asMappingId,
  asTenantId,
  fileNaturalKeyHash,
  type FileFolder,
  type FileSource,
  type RawFileItem,
} from '@openmig/shared';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { WebDAVTargetWriter } from '../../engines/src/webdav-target-writer.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { runFileSync } from './dav-sync.ts';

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
  console.warn('[a-nextcloud-with-no-room-left] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('a Nextcloud account with no room left (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '01100000-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);

  const ACCOUNT = `full-${randomUUID().slice(0, 8)}`;
  /** Long and mixed, for the password policy app Nextcloud ships enabled. */
  const PASSWORD = `${randomBytes(18).toString('base64url')}-Aa1`;
  const FILES_URL = `${NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '')}/files/${ACCOUNT}`;
  const FOLDER = 'From the old drive';

  const basic = (user: string, password: string): string =>
    `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

  /** One call to Nextcloud's user API as the test admin; it throws when the server does not take it. */
  async function asAdmin(method: string, path: string, form?: Record<string, string>): Promise<void> {
    const answer = await fetch(`${new URL(NEXTCLOUD_WEBDAV_URL!).origin}/ocs/v2.php/cloud/users${path}?format=json`, {
      method,
      headers: {
        Authorization: basic(ADMIN, ADMIN_PASSWORD),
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
  const quota = (value: string): Promise<void> => asAdmin('PUT', `/${ACCOUNT}`, { key: 'quota', value });

  /** A WebDAV call of the test's own, as the account that is full: its status and its bytes. */
  async function dav(method: string, path: string, body?: string): Promise<{ status: number; bytes: Buffer }> {
    const url = path === '' ? `${FILES_URL}/` : `${FILES_URL}/${path.split('/').map(encodeURIComponent).join('/')}`;
    const answer = await fetch(url, {
      method,
      headers: { Authorization: basic(ACCOUNT, PASSWORD) },
      ...(body === undefined ? {} : { body }),
    });
    return { status: answer.status, bytes: Buffer.from(await answer.arrayBuffer()) };
  }

  /** The pieces are small, and the second file is two and a half of them. */
  const PIECE = 64 * 1024;
  const LETTER = new TextEncoder().encode('a letter from the old drive\n');
  const FILM = new Uint8Array(PIECE * 2.5).map((_, i) => (i * 31 + (i >> 8)) % 251);

  const file = (name: string, content: Uint8Array): RawFileItem => ({
    item: {
      path: `${FOLDER}/${name}`,
      isDirectory: false,
      size: content.byteLength,
      modifiedAt: '2026-12-01T09:00:00Z',
      mimeType: 'application/octet-stream',
      sourceRef: `old-drive:${name}`,
      etag: `${name}-1`,
    },
    body: { sizeBytes: content.byteLength, open: async () => new Blob([Buffer.from(content)]).stream() },
  });
  const FILES = [file('letter.txt', LETTER), file('film.bin', FILM)] as const;

  /** The old drive: one folder with the two files. */
  const source: FileSource = {
    listFolders: async (): Promise<FileFolder[]> => [{ path: FOLDER, name: FOLDER }],
    listSince: async () => ({ items: FILES, nextCursor: { value: String(FILES.length) } }),
    fetch: async (item) => FILES.find((f) => f.item.path === item.path)!,
  };

  describe('a Nextcloud account with no room left (real Nextcloud)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);

    /** One files pass, with a writer of its own as each pass has. */
    const pass = () =>
      runFileSync({
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        tenantId: TENANT,
        mappingId: MAPPING,
        source,
        target: new WebDAVTargetWriter(
          { url: `${FILES_URL}/`, username: ACCOUNT, password: PASSWORD, uploadChunkBytes: PIECE },
          { ledger, tenantId: TENANT, mappingId: MAPPING },
        ),
        ledger,
        concurrency: 1,
      });

    const rowOf = (f: RawFileItem) => ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash(f.item.path));

    beforeAll(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'webdav' }, target: { kind: 'nextcloud' } });

      await asAdmin('POST', '', { userid: ACCOUNT, password: PASSWORD });
      // Its first request makes the account's files; the folder is made while there is room for it.
      expect((await dav('PROPFIND', '')).status).toBe(207);
      expect((await dav('MKCOL', FOLDER)).status).toBe(201);
      await quota('0 B');
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      await asAdmin('DELETE', `/${ACCOUNT}`);
    }, 120_000);

    it('neither file is lost: each is filed as a destination that is full', async () => {
      const own = await dav('PUT', `${FOLDER}/own.txt`, 'a write of the test’s own');
      expect(own.status, 'the account has room, so there is nothing to read here').toBe(507);

      await expect(pass()).rejects.toThrow(/^file: the new account has no room left\. .*\(2 items to go in\)/);

      const failures = await ledger.listFailures(TENANT, MAPPING, 'file');
      expect(failures.map((f) => f.category)).toEqual(['target_full', 'target_full']);
      for (const failure of failures) expect(failure.lastError).toMatch(/\b507\b/);
      for (const f of FILES) {
        expect(await rowOf(f), f.item.path).toMatchObject({ status: 'failed' });
        expect((await dav('GET', f.item.path)).status, `something stands at ${f.item.path}`).toBe(404);
      }
    }, 120_000);

    it('with room again, the next pass copies both, and no failure is left', async () => {
      await quota('none');

      const result = await pass();

      expect(result).toMatchObject({ scanned: FILES.length, created: FILES.length, failed: 0 });
      expect(await ledger.listFailures(TENANT, MAPPING, 'file')).toEqual([]);
      for (const [f, content] of [[FILES[0], LETTER], [FILES[1], FILM]] as const) {
        expect(await rowOf(f), f.item.path).toMatchObject({ status: 'copied' });
        const held = await dav('GET', f.item.path);
        expect(held.status).toBe(200);
        expect(held.bytes.equals(Buffer.from(content)), `${f.item.path} is not the file of the old drive`).toBe(true);
      }
    }, 120_000);
  });
}
