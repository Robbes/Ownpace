// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FOLDER A REAL SERVER WILL NOT MAKE (2026-12-24; workplan 0055 T3 (e)).
 *
 * The unit test of the same name holds the pass to the rule: a folder the
 * destination refuses for itself is left out, and every other one is copied and
 * kept in step. It scripts the refusal. This asks a real Nextcloud for one,
 * since whether a pass can tell "not this folder" from "not now" rests on what
 * the server answers, and on the writer reading that answer. It keeps the name
 * `.htaccess` to itself, for a folder as for a file. The folder inside it is
 * not asked for.
 *
 * Two passes, with the refused folder in the middle. Before the change the
 * first ended there: the last folder was never asked for, on any pass.
 *
 * Mail has a file of its own (`a-mail-folder-the-destination-will-not-make`):
 * this one also runs on a second major of Nextcloud, where no mail server is
 * started.
 *
 * UUID family: `0055e2b0-e29b-41d4-a716-44665544XXXX`, built from a prefix.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  asMappingId,
  asTenantId,
  type FileFolder,
  type FileSource,
  type RawFileItem,
} from '@openmig/shared';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { PgMigrationStatusStore } from '../../ledger/src/migration-status-store.ts';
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
const NEXTCLOUD_USER = process.env.NEXTCLOUD_USERNAME || 'testadmin';
const NEXTCLOUD_PASSWORD = process.env.NEXTCLOUD_PASSWORD || 'testadmin_password';

const FILES = '0055e2b0-e29b-41d4-a716-4466554401';
const STAMP = `Ownpace-IT-refused-${process.pid}`;

describe('a folder a real server will not make', () => {
  const db = createPgDb(PG_CONNECTION_STRING);
  const ledger = new PgLedger(db);
  const cursors = new PgCursorStore(db);
  const status = new PgMigrationStatusStore(db);

  beforeAll(async () => {
    await seedMigration(db.$pool, FILES, { source: { kind: 'webdav' }, target: { kind: 'nextcloud' } });
  }, 60_000);

  afterAll(async () => {
    await db.$pool.query('DELETE FROM tenant WHERE id = $1', [`${FILES}01`]);
    await db.close();
  }, 60_000);

  describe.skipIf(!NEXTCLOUD_WEBDAV_URL)('files, into Nextcloud', () => {
    const base = `${(NEXTCLOUD_WEBDAV_URL ?? '').replace(/\/$/, '')}/files/${NEXTCLOUD_USER}/${STAMP}`;
    const authorization = `Basic ${Buffer.from(`${NEXTCLOUD_USER}:${NEXTCLOUD_PASSWORD}`).toString('base64')}`;
    const dav = async (method: string, path: string) =>
      (await fetch(path === '' ? base : `${base}/${path}`, { method, headers: { Authorization: authorization } })).status;
    /** What stands in the folder these passes write into, by name: asked about the refused name itself, Nextcloud answers 500. */
    const inside = async () => {
      const answer = await fetch(`${base}/`, { method: 'PROPFIND', headers: { Authorization: authorization, Depth: '1' } });
      expect(answer.status).toBe(207);
      const names = [...(await answer.text()).matchAll(/<(?:\w+:)?href>([^<]*)</gi)].map(([, href]) =>
        decodeURIComponent(href!).replace(/\/$/, '').split('/').pop()!,
      );
      return names.filter((name) => name !== STAMP).sort();
    };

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
      expect(await inside()).toEqual(['Work', 'Zoo']);

      // The status row such a pass leaves behind, as both editions write it.
      const [tenantId, mappingId] = [asTenantId(`${FILES}01`), asMappingId(`${FILES}02`)];
      await status.initDomainStatus(tenantId, mappingId, 'file');
      await status.noteUnreadCollections(tenantId, mappingId, 'file', second.unreadCollections ?? []);
      const [said] = await status.getStatus(tenantId, mappingId);
      expect(said?.lastError).toMatch(/^Not read on the last pass: 2 folders, .* The destination would not make them, and answered: /);
      expect(said?.failedSide).toBe('target');
      expect(said?.lastErrorCategory).toBe('format_refused');
    }, 120_000);
  });
});
