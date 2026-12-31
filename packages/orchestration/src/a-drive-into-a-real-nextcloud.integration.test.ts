// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A GOOGLE DRIVE WHOSE NAMES ARE NO PATH, into a real Nextcloud (workplan 0042 T11,
 * 2026-12-31): two files of one name in one folder, two folders of one name, a slash in a
 * folder's name. Every file has a place of its own there, with its own bytes, the next pass
 * has nothing to do, and the check finds each.
 *
 * And a migration as the versions before left it. Those wrote two such files over each other,
 * often at the same moment, and then took the copy for changed by its owner. So the name can
 * hold either file's bytes and counts as not ours. Both files arrive beside it.
 *
 * The Drive is this repository's own stand-in, since no test may sign in at Google. The
 * source, the ledger, the pass, the writer and the check are the real ones.
 *
 * UUID family: `0042b011-e29b-41d4-a716-44665544XXXX`, built from two prefixes.
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId } from '@openmig/shared';
import { ADrive, FOLDER, type Kept } from '../../connectors/src/__testing__/a-drive.ts';
import { GoogleDriveSource } from '../../connectors/src/google-drive-source.ts';
import { runFileSync } from '../../core/src/dav-sync.ts';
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
  console.warn('[a-drive-into-a-real-nextcloud] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('a Google Drive whose names are no path (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const DAV = NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '');
  const migration = (prefix: string, into: string) => ({ prefix, into, tenantId: asTenantId(`${prefix}01`), mappingId: asMappingId(`${prefix}02`) });
  const FRESH = migration('0042b011-e29b-41d4-a716-4466554400', 'Drive');
  const FROM_BEFORE = migration('0042b011-e29b-41d4-a716-4466554401', 'Drive from before');
  type Migration = typeof FRESH;

  const USER = `drive-new-${randomUUID().slice(0, 8)}`;
  /** Long and mixed, for the password policy app Nextcloud ships enabled. */
  const PASSWORD = `${randomBytes(18).toString('base64url')}-Aa1`;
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

  const dav = (method: string, path: string, body?: string): Promise<Response> =>
    fetch(`${DAV}/files/${USER}/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method,
      headers: { Authorization: basic(USER), ...(method === 'PROPFIND' ? { Depth: '1' } : {}) },
      ...(body === undefined ? {} : { body }),
    });
  /** Every file under a folder of the new account, by its path in it, with what it holds. */
  async function heldIn(folder: string, below = ''): Promise<Record<string, string>> {
    const held: Record<string, string> = {};
    const listing = await dav('PROPFIND', `${folder}/${below}`.replace(/\/$/, ''));
    expect(listing.status, `${folder}/${below}`).toBe(207);
    for (const [, href] of (await listing.text()).matchAll(/<d:href>([^<]+)<\/d:href>/g)) {
      const path = decodeURIComponent(href!).split(`/files/${USER}/${folder}/`)[1] ?? '';
      if (path === '' || path === below) continue;
      if (path.endsWith('/')) Object.assign(held, await heldIn(folder, path));
      else held[path] = await (await dav('GET', `${folder}/${path}`)).text();
    }
    return held;
  }

  const day = (n: number): string => `2026-08-${String(n).padStart(2, '0')}T10:00:00.000Z`;
  const file = (id: string, name: string, born: number, ...parents: string[]): Kept => ({
    id, name, createdTime: day(born), modifiedTime: day(born), content: `the bytes of ${id}`, ...(parents.length ? { parents } : {}),
  });
  const folder = (id: string, name: string, ...parents: string[]): Kept => ({ id, name, mimeType: FOLDER, createdTime: day(1), ...(parents.length ? { parents } : {}) });

  describe('a Google Drive whose names are no path (real Nextcloud)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);
    const writer = ({ tenantId, mappingId, into }: Migration) => {
      const { url } = fileEndpointFromCreds('target', { url: DAV }, { username: USER, password: PASSWORD }, 'nextcloud');
      return new WebDAVTargetWriter({ url, username: USER, password: PASSWORD, targetFolderPrefix: into }, { ledger, tenantId, mappingId });
    };
    const pass = async (one: Migration, drive: ADrive) => {
      const done = await runFileSync({
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        tenantId: one.tenantId,
        mappingId: one.mappingId,
        source: new GoogleDriveSource(drive.transport, { baseUrl: 'https://drive.test/v3' }),
        target: writer(one),
        ledger,
        cursors,
        targetFolderPrefix: one.into,
      });
      const failed = await ledger.listFailures(one.tenantId, one.mappingId);
      expect(failed.map((f) => `${f.displayName ?? f.naturalKeyHash}: ${f.lastError}`)).toEqual([]);
      return done;
    };

    beforeAll(async () => {
      for (const { prefix } of [FRESH, FROM_BEFORE]) {
        await seedMigration(db.$pool, prefix, { source: { kind: 'google_drive' }, target: { kind: 'nextcloud' } });
      }
      await asAdmin('POST', '', { userid: USER, password: PASSWORD });
      expect((await dav('PROPFIND', '')).status).toBe(207);
    }, 120_000);

    afterAll(async () => {
      for (const { tenantId } of [FRESH, FROM_BEFORE]) await db.$pool.query('DELETE FROM tenant WHERE id = $1', [tenantId]);
      await db.close();
      await asAdmin('DELETE', `/${encodeURIComponent(USER)}`);
    }, 120_000);

    it('arrives whole: each file at a path of its own, once, and the check finds them', async () => {
      const drive = new ADrive(
        file('b', 'scan.pdf', 5), file('a', 'scan.pdf', 3), file('c', 'scan (2).pdf', 7),
        folder('f1', 'Foto'), folder('f2', 'Foto'), folder('g', '2024', 'f2'), folder('t', 'Belasting 2024/2025'),
        file('d', 'zee.jpg', 1, 'f1'), file('e', 'zee.jpg', 2, 'f2'), file('h', 'bos.jpg', 2, 'g'), file('i', 'aangifte.pdf', 3, 't'),
        // Names that lead out of their folder in an address (T12): these would be written beside it.
        file('j', '../../Elders/brief.txt', 4, 't'), folder('up', '..'), file('k', 'los.txt', 5, 'up'),
      );
      expect(await pass(FRESH, drive)).toMatchObject({ created: 9, updated: 0, failed: 0 });
      const whole = {
        'scan.pdf': 'the bytes of a', 'scan (3).pdf': 'the bytes of b', 'scan (2).pdf': 'the bytes of c',
        'Foto/zee.jpg': 'the bytes of d', 'Foto/zee (2).jpg': 'the bytes of e', 'Foto/2024/bos.jpg': 'the bytes of h',
        'Belasting 2024-2025/aangifte.pdf': 'the bytes of i',
        'Belasting 2024-2025/__/__/Elders/brief.txt': 'the bytes of j', '__/los.txt': 'the bytes of k',
      };
      expect(await heldIn(FRESH.into)).toEqual(whole);
      for (const outside of ['Elders', 'los.txt']) expect((await dav('PROPFIND', outside)).status, outside).toBe(404);
      expect(await pass(FRESH, drive)).toMatchObject({ created: 0, updated: 0, failed: 0, moves: [], deletions: [] });
      expect(await heldIn(FRESH.into)).toEqual(whole);

      const { files } = await runVerification(
        createRealVerificationDeps({
          tenantId: FRESH.tenantId,
          mappingId: FRESH.mappingId,
          config: {
            checksumSamplePercentage: 100, minSampleSize: 50, maxSampleSize: 1000, requiredMatchPercentage: 1, maxDiscrepancyPercentage: 0,
            verifyMail: false, verifyCalendar: false, verifyContacts: false, verifyFiles: true, verifyTasks: false,
          },
          verificationReader: createLedgerVerificationReader({ db }),
          targetReindexers: { files: writer(FRESH) },
        }),
      );
      expect(files).toMatchObject({ status: 'PASS', sourceCount: 9, targetCount: 9, missingOnTarget: 0, extraOnTarget: 0, checksumMismatches: 0 });
      expect(await confirmedList({ pool: db.$pool, tenantId: FRESH.tenantId, mappingId: FRESH.mappingId, targets: { file: writer(FRESH) } })).toEqual({ file: { verified: 9 } });
    }, 240_000);

    it('gets both files beside a copy that holds either of them, as the versions before could leave it', async () => {
      const drive = new ADrive(file('b', 'scan.pdf', 5));
      await pass(FROM_BEFORE, drive);
      expect(await heldIn(FROM_BEFORE.into)).toEqual({ 'scan.pdf': 'the bytes of b' });
      await db.$pool.query(`UPDATE item SET status = 'adopted' WHERE mapping_id = $1`, [FROM_BEFORE.mappingId]);
      drive.put(file('a', 'scan.pdf', 3));

      expect(await pass(FROM_BEFORE, drive)).toMatchObject({ created: 2, updated: 0, failed: 0 });
      const both = { 'scan.pdf': 'the bytes of b', 'scan (1).pdf': 'the bytes of a', 'scan (2).pdf': 'the bytes of b' };
      expect(await heldIn(FROM_BEFORE.into)).toEqual(both);
      for (let again = 0; again < 3; again += 1) {
        expect(await pass(FROM_BEFORE, drive)).toMatchObject({ created: 0, updated: 0, failed: 0, moves: [], deletions: [] });
      }
      expect(await heldIn(FROM_BEFORE.into)).toEqual(both);
    }, 240_000);
  });
}
