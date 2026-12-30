// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TREE IN A REAL NEXTCLOUD, FROM ONE ACCOUNT TO ANOTHER (2026-12-30).
 *
 * Three mistakes stood in the reading and the checking of files over WebDAV, and
 * the unit tests beside this one say each of them:
 *
 *  - a folder in a folder was never looked into, so its files stayed behind and
 *    nothing said so (`a-tree-read-to-its-end`, in the connectors);
 *  - with an `@`, a space or an accent in the user name or in the folder the
 *    copies go to, the check passed over every file as one that is not ours, and
 *    said that not one had arrived;
 *  - in an account whose address leads to a folder, a file that was deleted was
 *    never found in the bin, and so could not be deleted in the new account
 *    (`a-folder-named-after-a-mail-address`, for both).
 *
 * All three rest on how a server writes a path. Those tests write it as Nextcloud
 * is known to. This one asks a Nextcloud: two accounts of its own, each with a
 * mail address for a user name, the old one's address typed by hand with its `@`
 * as it is, and a folder for the copies named as the app names one.
 *
 * UUID family: `00580000-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, fileNaturalKeyHash } from '@openmig/shared';
import { WebdavFileSource } from '../../connectors/src/webdav-source.ts';
import { applyDeletion } from '../../core/src/apply-deletion.ts';
import { runFileSync } from '../../core/src/dav-sync.ts';
import { runVerification } from '../../core/src/verification.ts';
import { createRealVerificationDeps } from '../../core/src/verification-implementations.ts';
import { WebDAVTargetWriter } from '../../engines/src/webdav-target-writer.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { createLedgerVerificationReader } from '../../ledger/src/verification-queries.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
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
  console.warn('[a-tree-in-a-real-nextcloud] Skipping: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
  describe.skip('a tree, from one Nextcloud account to another (real Nextcloud)', () => {
    it('skipped - Nextcloud not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00580000-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);
  const DAV = NEXTCLOUD_WEBDAV_URL.replace(/\/$/, '');

  const RUN = randomUUID().slice(0, 8);
  const OLD = `old-${RUN}@example.test`;
  const NEW = `new-${RUN}@example.test`;
  /** Long and mixed, for the password policy app Nextcloud ships enabled. */
  const PASSWORD = `${randomBytes(18).toString('base64url')}-Aa1`;
  /** The folder for the copies: a space, and a mail address as the app names one. */
  const INTO = 'Van anna@gmail.com';

  /** What the old account holds in its folder *Mijn brieven*, by the name each file has there. */
  const HERS: Readonly<Record<string, string>> = {
    'brief.txt': 'Dear Anna',
    'Vakantie/plan.txt': 'A plan',
    'Vakantie/foto’s/2024/zee.txt': 'The sea',
    'Vragen? #2/100% zeker/a&b.txt': 'Yes',
  };
  const KEYS = Object.keys(HERS).sort();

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

  /** A WebDAV call of the test's own, in one of the two accounts: its status and its text. */
  async function dav(user: string, method: string, path: string, body?: string): Promise<{ status: number; text: string }> {
    const answer = await fetch(`${DAV}/files/${encodeURIComponent(user)}/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method,
      headers: { Authorization: basic(user) },
      ...(body === undefined ? {} : { body }),
    });
    return { status: answer.status, text: await answer.text() };
  }

  describe('a tree, from one Nextcloud account to another (real Nextcloud)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);

    /** The new account's end, as a deployment puts it together from what was typed. */
    const writer = () => {
      const { url } = fileEndpointFromCreds('target', { url: DAV }, { username: NEW, password: PASSWORD }, 'nextcloud');
      return new WebDAVTargetWriter(
        { url, username: NEW, password: PASSWORD, targetFolderPrefix: INTO },
        { ledger, tenantId: TENANT, mappingId: MAPPING },
      );
    };

    const pass = () =>
      runFileSync({
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        tenantId: TENANT,
        mappingId: MAPPING,
        // The address of a folder, typed by hand: its `@` and its space as they are.
        source: new WebdavFileSource({ url: `${DAV}/files/${OLD}/Mijn brieven/`, username: OLD, password: PASSWORD } as never),
        target: writer(),
        ledger,
        cursors,
        targetFolderPrefix: INTO,
      });

    const check = () =>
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
          verificationReader: createLedgerVerificationReader({ db }),
          targetReindexers: { files: writer() },
        }),
      );

    /** What the new account holds in that folder, by the names our own end reads them by. */
    const arrived = async (): Promise<string[]> => {
      const names: string[] = [];
      for await (const entry of writer().listEntries()) names.push(entry.naturalKey);
      return names.sort();
    };

    beforeAll(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'webdav' }, target: { kind: 'nextcloud' } });
      for (const user of [OLD, NEW]) {
        await asAdmin('POST', '', { userid: user, password: PASSWORD });
        // Its first request makes the account's files.
        expect((await dav(user, 'PROPFIND', '')).status, user).toBe(207);
      }
      const made = new Set<string>();
      for (const [path, text] of [...Object.entries(HERS).map(([key, text]) => [`Mijn brieven/${key}`, text] as const), ['elsewhere.txt', 'not asked for'] as const]) {
        const folders = path.split('/').slice(0, -1);
        for (let depth = 1; depth <= folders.length; depth += 1) {
          const folder = folders.slice(0, depth).join('/');
          if (made.has(folder)) continue;
          made.add(folder);
          expect((await dav(OLD, 'MKCOL', folder)).status, folder).toBe(201);
        }
        expect((await dav(OLD, 'PUT', path, text)).status, path).toBe(201);
      }
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      for (const user of [OLD, NEW]) await asAdmin('DELETE', `/${encodeURIComponent(user)}`);
    }, 120_000);

    it('goes over whole, however deep a file stands, and the next pass finds nothing left to do', async () => {
      const first = await pass();
      expect(first).toMatchObject({ created: KEYS.length, failed: 0 });
      expect(first.unreadCollections ?? []).toEqual([]);
      expect(await arrived()).toEqual(KEYS);
      for (const key of KEYS) expect(await dav(NEW, 'GET', `${INTO}/${key}`), key).toEqual({ status: 200, text: HERS[key] });
      expect(await pass()).toMatchObject({ created: 0, failed: 0, drift: 0, moves: [], deletions: [] });
    }, 120_000);

    it('is all found again by the check, and nobody is kept from switching over', async () => {
      const result = await check();
      expect(result.files).toMatchObject({ sourceCount: KEYS.length, targetCount: KEYS.length, missingOnTarget: 0 });
      expect(result.files.issues.filter((issue) => issue.severity === 'ERROR')).toEqual([]);
      expect(result.canProceedToCutover).toBe(true);
    }, 120_000);

    it('loses a file in the new account when it was thrown away in the old one and its owner says so', async () => {
      const gone = 'Vakantie/foto’s/2024/zee.txt';
      expect((await dav(OLD, 'DELETE', `Mijn brieven/${gone}`)).status).toBe(204);
      // Of the same name as one that stays, and not in the folder the address leads to.
      expect((await dav(OLD, 'PUT', 'brief.txt', 'another letter')).status).toBe(201);
      expect((await dav(OLD, 'DELETE', 'brief.txt')).status).toBe(204);

      const { deletions } = await pass();
      expect(deletions).toMatchObject([{ naturalKeyHash: fileNaturalKeyHash(gone), evidence: 'trashed', confirmed: true }]);
      expect(await arrived()).toEqual(KEYS);

      const removed = await applyDeletion(
        { tenantId: TENANT, mappingId: MAPPING, domain: 'file', ledger, target: writer(), stillTheAuthority: async () => true },
        fileNaturalKeyHash(gone),
      );
      expect(removed).toMatchObject({ ok: true });
      expect(await arrived()).toEqual(KEYS.filter((key) => key !== gone));
    }, 120_000);
  });
}
