// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FOLDER A REAL SERVER WILL NOT MAKE (2026-12-24; workplan 0055 T3 (e)).
 *
 * The unit test of the same name holds the pass to the rule: a folder the
 * destination refuses for itself is left out, and every other one is copied and
 * kept in step. It scripts the refusal. This asks real servers for one, since
 * whether a pass can tell "not this folder" from "not now" rests on what each
 * of them answers, and on its writer reading that answer:
 *
 *  - Nextcloud keeps the name `.htaccess` to itself, for a folder as for a
 *    file. The folder inside it is not asked for.
 *  - Stalwart takes no folder name of more than 255 characters, and says so
 *    over JMAP and over IMAP in a different way each.
 *
 * Two passes each, with the refused folder in the middle. Before the change the
 * first ended there: the last folder was never asked for, on any pass.
 *
 * UUID family: `0055e2b0-e29b-41d4-a716-44665544XXXX`, built from prefixes.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  asMappingId,
  asTenantId,
  type FileFolder,
  type FileSource,
  type RawFileItem,
  type TargetWriter,
  type UnreadCollection,
} from '@openmig/shared';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { PgMigrationStatusStore } from '../../ledger/src/migration-status-store.ts';
import { WebDAVTargetWriter } from '../../engines/src/webdav-target-writer.ts';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import { imapRefusalDetail } from '../../connectors/src/imapflow-source.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { listMailboxPaths, withImapTestClient } from '../../testing/src/imap-test-client.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { MemorySource } from './__testing__/memory.ts';
import { runFileSync } from './dav-sync.ts';
import { runShadowPass } from './reconcile.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

const NEXTCLOUD_WEBDAV_URL = process.env.NEXTCLOUD_WEBDAV_URL;
const NEXTCLOUD_USER = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const NEXTCLOUD_PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';
const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
const JMAP_URL = process.env.STALWART_JMAP_URL;

const P = '0055e2b0-e29b-41d4-a716-44665544';
const FILES = `${P}01`;
const STAMP = `Ownpace-IT-refused-${process.pid}`;

describe('a folder a real server will not make', () => {
  const db = createPgDb(PG_CONNECTION_STRING);
  const ledger = new PgLedger(db);
  const cursors = new PgCursorStore(db);
  const status = new PgMigrationStatusStore(db);
  const prefixes = [FILES, `${P}02`, `${P}03`];

  /** The status row a pass leaves behind for these, as both editions write it. */
  async function rowAfter(prefix: string, domain: 'file' | 'email', unread: ReadonlyArray<UnreadCollection> | undefined) {
    const [tenantId, mappingId] = [asTenantId(`${prefix}01`), asMappingId(`${prefix}02`)];
    await status.initDomainStatus(tenantId, mappingId, domain);
    await status.noteUnreadCollections(tenantId, mappingId, domain, unread ?? []);
    return (await status.getStatus(tenantId, mappingId)).find((s) => s.domain === domain);
  }

  beforeAll(async () => {
    for (const prefix of prefixes) {
      await seedMigration(db.$pool, prefix, { source: { kind: 'webdav' }, target: { kind: 'nextcloud' } });
    }
  }, 60_000);

  afterAll(async () => {
    for (const prefix of prefixes) await db.$pool.query('DELETE FROM tenant WHERE id = $1', [`${prefix}01`]);
    await db.close();
  }, 60_000);

  describe.skipIf(!NEXTCLOUD_WEBDAV_URL)('files, into Nextcloud', () => {
    const base = `${(NEXTCLOUD_WEBDAV_URL ?? '').replace(/\/$/, '')}/files/${NEXTCLOUD_USER}/${STAMP}`;
    const authorization = `Basic ${Buffer.from(`${NEXTCLOUD_USER}:${NEXTCLOUD_PASSWORD}`).toString('base64')}`;
    const dav = async (method: string, path: string) =>
      (await fetch(path === '' ? base : `${base}/${path}`, { method, headers: { Authorization: authorization } })).status;

    beforeAll(async () => {
      expect(await dav('MKCOL', '')).toBe(201);
    }, 60_000);
    afterAll(async () => {
      expect(await dav('DELETE', '')).toBe(204);
    }, 60_000);

    it('is left out with what is inside it, and the folders after it are copied and kept in step', async () => {
      const holds = new Map([
        ['Work', ['Work/plan.txt']],
        ['.htaccess', ['.htaccess/rules.txt']],
        ['.htaccess/2024', ['.htaccess/2024/more.txt']],
        ['Zoo', ['Zoo/animals.txt']],
      ]);
      const file = (path: string): RawFileItem => ({
        item: { path, isDirectory: false, size: path.length, modifiedAt: '2026-12-01T09:00:00Z', mimeType: 'text/plain', sourceRef: path, etag: path },
        body: { sizeBytes: path.length, open: async () => new Blob([path]).stream() },
      });
      const source: FileSource = {
        listFolders: async (): Promise<FileFolder[]> => [...holds.keys()].map((path) => ({ path, name: path.split('/').pop()! })),
        listSince: async (folder) => {
          const items = holds.get(folder.path)!.map(file);
          return { items, nextCursor: { value: String(items.length) } };
        },
        fetch: async (item) => file(item.path),
      };
      const pass = () =>
        runFileSync({
          sourceIsAuthorityOnExistence: true,
          stillTheAuthority: async () => true,
          tenantId: asTenantId(`${FILES}01`),
          mappingId: asMappingId(`${FILES}02`),
          source,
          target: new WebDAVTargetWriter(
            { url: `${base}/`, username: NEXTCLOUD_USER, password: NEXTCLOUD_PASSWORD },
            { ledger, tenantId: asTenantId(`${FILES}01`), mappingId: asMappingId(`${FILES}02`) },
          ),
          ledger,
          cursors,
          concurrency: 1,
        });

      const first = await pass();
      expect(first).toMatchObject({ created: 2, failed: 0 });
      expect(first.unreadCollections?.map((u) => [u.collection, u.side])).toEqual([
        ['.htaccess', 'target'],
        ['.htaccess/2024', 'target'],
      ]);

      holds.get('Zoo')!.push('Zoo/keepers.txt');
      const second = await pass();
      expect(second).toMatchObject({ created: 1, failed: 0 });
      for (const path of ['Work/plan.txt', 'Zoo/animals.txt', 'Zoo/keepers.txt']) expect(await dav('GET', path), path).toBe(200);
      expect(await dav('PROPFIND', '.htaccess')).toBe(404);

      const said = await rowAfter(FILES, 'file', second.unreadCollections);
      expect(said?.lastError).toMatch(/^Not read on the last pass: 2 folders, .* The destination would not make them, and answered: /);
      expect(said?.failedSide).toBe('target');
      expect(['format_refused', 'target_refused']).toContain(said?.lastErrorCategory);
    }, 120_000);
  });

  describe.skipIf(!IMAP_HOST || !JMAP_URL)('mail, into Stalwart', () => {
    const account = { host: IMAP_HOST!, port: IMAP_PORT, user: 'target@dev.local', password: 'target_password' };
    const DOORS: ReadonlyArray<readonly [string, string, () => Promise<TargetWriter & { disconnect(): Promise<void> }>]> = [
      [
        'JMAP',
        `${P}02`,
        async () => {
          const target = new JmapTargetWriter({ baseUrl: JMAP_URL!, username: account.user, password: account.password });
          await target.connect();
          return target;
        },
      ],
      [
        'IMAP',
        `${P}03`,
        async () =>
          new ImapFlowDavMailTarget({
            host: account.host,
            port: account.port,
            tls: true,
            username: account.user,
            password: account.password,
            rejectUnauthorized: false,
          }),
      ],
    ];

    afterAll(async () => {
      await withImapTestClient(account, async (client) => {
        for (const path of (await listMailboxPaths(client)).filter((p) => p.startsWith(STAMP))) {
          await client.mailboxDelete(path).catch((err: unknown) => {
            if (imapRefusalDetail(err) === undefined) throw err;
          });
        }
      });
    }, 60_000);

    it.each(DOORS)('over %s: is left out, and the folder after it is copied and kept in step', async (door, prefix, open) => {
      const [before, after] = [`${STAMP}-${door}-a`, `${STAMP}-${door}-z`];
      const tooLong = `${STAMP}-${door}-${'m'.repeat(300)}`;
      const source = new MemorySource();
      const mail = (folderPath: string, n: number) => {
        const messageId = `<${STAMP}-${door}-${folderPath.length}-${n}-${folderPath.slice(-1)}@dev.local>`;
        source.add({ folderPath, messageId, rfc822: `Message-ID: ${messageId}\r\nFrom: source@dev.local\r\nSubject: ${n}\r\n\r\nbody\r\n` });
      };
      mail(before, 1);
      mail(tooLong, 1);
      mail(after, 1);
      const pass = async () => {
        const target = await open();
        try {
          return await runShadowPass({
            sourceIsAuthorityOnExistence: true,
            stillTheAuthority: async () => true,
            tenantId: asTenantId(`${prefix}01`),
            mappingId: asMappingId(`${prefix}02`),
            source,
            target,
            ledger,
            cursors,
            concurrency: 1,
          });
        } finally {
          await target.disconnect();
        }
      };

      const first = await pass();
      expect(first).toMatchObject({ created: 2 });
      expect(first.unreadCollections?.map((u) => [u.collection, u.side, u.category])).toEqual([
        [tooLong, 'target', 'target_refused'],
      ]);

      mail(after, 2);
      const second = await pass();
      expect(second).toMatchObject({ created: 1 });
      const there = (await withImapTestClient(account, listMailboxPaths)).filter((p) => p.startsWith(`${STAMP}-${door}`));
      expect(there.sort()).toEqual([before, after]);

      expect(await rowAfter(prefix, 'email', second.unreadCollections)).toMatchObject({
        failedSide: 'target',
        lastErrorCategory: 'target_refused',
        lastError: expect.stringContaining('The destination would not make it, and answered: '),
      });
    }, 120_000);
  });
});
