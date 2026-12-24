// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL FOLDER A REAL SERVER WILL NOT MAKE (2026-12-24; workplan 0055 T3 (e)).
 *
 * What `a-folder-the-destination-will-not-make` asks a real Nextcloud, asked of
 * a real mail server. Stalwart takes no folder name of more than 255 characters,
 * and says so over JMAP and over IMAP in a different way each: its writer has to
 * read either as "not this folder", and never as "not now".
 *
 * Two passes over each, with the refused folder in the middle. Before the change
 * the first ended there: the last folder was never asked for, on any pass.
 *
 * UUID family: `0055e2b1-e29b-41d4-a716-44665544XXXX`, built from prefixes.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  asMappingId,
  asTenantId,
  type TargetWriter,
  type UnreadCollection,
} from '@openmig/shared';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { PgMigrationStatusStore } from '../../ledger/src/migration-status-store.ts';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import { imapRefusalDetail } from '../../connectors/src/imapflow-source.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { listMailboxPaths, withImapTestClient } from '../../testing/src/imap-test-client.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { MemorySource } from './__testing__/memory.ts';
import { runShadowPass } from './reconcile.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
const JMAP_URL = process.env.STALWART_JMAP_URL;

const P = '0055e2b1-e29b-41d4-a716-44665544';
const STAMP = `Ownpace-IT-refused-mail-${process.pid}`;

describe('a mail folder a real server will not make', () => {
  const db = createPgDb(PG_CONNECTION_STRING);
  const ledger = new PgLedger(db);
  const cursors = new PgCursorStore(db);
  const status = new PgMigrationStatusStore(db);
  const prefixes = [`${P}01`, `${P}02`];

  /** The status row a pass leaves behind for these, as both editions write it. */
  async function rowAfter(prefix: string, unread: ReadonlyArray<UnreadCollection> | undefined) {
    const [tenantId, mappingId] = [asTenantId(`${prefix}01`), asMappingId(`${prefix}02`)];
    await status.initDomainStatus(tenantId, mappingId, 'email');
    await status.noteUnreadCollections(tenantId, mappingId, 'email', unread ?? []);
    return (await status.getStatus(tenantId, mappingId)).find((s) => s.domain === 'email');
  }

  beforeAll(async () => {
    for (const prefix of prefixes) {
      await seedMigration(db.$pool, prefix, { source: { kind: 'imap' }, target: { kind: 'imap' } });
    }
  }, 60_000);

  afterAll(async () => {
    for (const prefix of prefixes) await db.$pool.query('DELETE FROM tenant WHERE id = $1', [`${prefix}01`]);
    await db.close();
  }, 60_000);

  describe.skipIf(!IMAP_HOST || !JMAP_URL)('mail, into Stalwart', () => {
    const account = { host: IMAP_HOST!, port: IMAP_PORT, user: 'target@dev.local', password: 'target_password' };
    const DOORS: ReadonlyArray<readonly [string, string, () => Promise<TargetWriter & { disconnect(): Promise<void> }>]> = [
      [
        'JMAP',
        `${P}01`,
        async () => {
          const target = new JmapTargetWriter({ baseUrl: JMAP_URL!, username: account.user, password: account.password });
          await target.connect();
          return target;
        },
      ],
      [
        'IMAP',
        `${P}02`,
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

      expect(await rowAfter(prefix, second.unreadCollections)).toMatchObject({
        failedSide: 'target',
        lastErrorCategory: 'target_refused',
        lastError: expect.stringContaining('The destination would not make it, and answered: '),
      });
    }, 120_000);
  });
});
