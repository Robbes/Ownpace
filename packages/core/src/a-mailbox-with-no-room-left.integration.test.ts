// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAILBOX WITH NO ROOM LEFT, against a real mail server (workplan 0110; the
 * category is of 2026-12-23).
 *
 * A mailbox that is full answers in the words of a limit (`Quota exceeded`),
 * and read as one: the owner was told it resumes tomorrow by itself. It is a
 * category of its own now, `target_full`, which only a person ends. The unit
 * tests hold the rule to the words as RFC 5530 and RFC 8620 write them. This
 * holds the whole way to the words a server sends: Stalwart, a mailbox of
 * 64 KiB, and a mail pass into it over each of the two protocols Ownpace writes
 * mail with.
 *
 *  1. The mail is not copied and not lost: its row is `failed` with
 *     `target_full`, the mailbox holds what it held, and the pass, which could
 *     write nothing, ends as that (2026-12-30).
 *  2. Its owner makes room, and the next pass copies it by itself.
 *
 * The account is the harness's `small@dev.local`, which no other suite uses
 * (`testcontainers-setup.ts`). A mail of its owner's fills most of it. Each case
 * begins by asking the server for the same room with a mail client of its own,
 * so a quota that is not in force says so in its own words.
 *
 * UUID family: `01100000-e29b-41d4-a716-4466554401XX` and `…02XX`, built from
 * two prefixes.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  asMappingId,
  asTenantId,
  naturalKeyHash,
  type TargetWriter,
} from '@openmig/shared';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import {
  countMessages,
  purgeAllMailboxes,
  rfc822For,
  seedMailbox,
  withImapTestClient,
  type SeedMessage,
} from '../../testing/src/imap-test-client.ts';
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

if (!IMAP_HOST || !JMAP_URL) {
  console.warn('[a-mailbox-with-no-room-left] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('a mailbox with no room left (real Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  /** The harness's account whose mailbox holds 64 KiB. */
  const SMALL = { host: IMAP_HOST, port: IMAP_PORT, user: 'small@dev.local', password: 'small_password' };

  /** A mail of `kib` KiB, in lines of a length mail servers take. */
  const mailOf = (name: string, kib: number): SeedMessage => ({
    messageId: `<${name}@no-room.dev.local>`,
    subject: name,
    body: `${'0123456789'.repeat(6)}abc\r\n`.repeat(kib * 16),
    from: 'source@dev.local',
    to: SMALL.user,
  });
  /** Three quarters of the mailbox, and then a mail of more than what is left. */
  const ITS_OWN = mailOf('what-its-owner-keeps', 48);

  const DOORS: ReadonlyArray<readonly [string, string, () => Promise<TargetWriter & { disconnect(): Promise<void> }>]> = [
    [
      'JMAP',
      '01100000-e29b-41d4-a716-4466554401',
      async () => {
        const target = new JmapTargetWriter({ baseUrl: JMAP_URL, username: SMALL.user, password: SMALL.password });
        await target.connect();
        return target;
      },
    ],
    [
      'IMAP',
      '01100000-e29b-41d4-a716-4466554402',
      async () =>
        new ImapFlowDavMailTarget({
          host: IMAP_HOST,
          port: IMAP_PORT,
          tls: true,
          username: SMALL.user,
          password: SMALL.password,
          rejectUnauthorized: false,
        }),
    ],
  ];

  describe('a mailbox with no room left (real Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);

    const inbox = (): Promise<number> => withImapTestClient(SMALL, (client) => countMessages(client));
    const empty = async (): Promise<void> => {
      const { failed } = await withImapTestClient(SMALL, purgeAllMailboxes);
      expect(failed).toEqual({});
    };

    beforeAll(async () => {
      for (const [, prefix] of DOORS) {
        await seedMigration(db.$pool, prefix, { source: { kind: 'imap' }, target: { kind: 'imap' } });
      }
    }, 60_000);

    afterAll(async () => {
      for (const [, prefix] of DOORS) await db.$pool.query('DELETE FROM tenant WHERE id = $1', [`${prefix}01`]);
      await db.close();
      await empty();
    }, 60_000);

    it.each(DOORS)('over %s: the mail is filed as a mailbox that is full, and copied once there is room', async (door, prefix, open) => {
      const tenantId = asTenantId(`${prefix}01`);
      const mappingId = asMappingId(`${prefix}02`);
      const mail = mailOf(`from-the-old-mailbox-${door.toLowerCase()}`, 24);
      const source = new MemorySource();
      source.add({ folderPath: 'INBOX', messageId: mail.messageId, rfc822: rfc822For(mail) });
      /** One mail pass, with a connection of its own as each pass has. */
      const pass = async () => {
        const target = await open();
        try {
          return await runShadowPass({
            sourceIsAuthorityOnExistence: true,
            stillTheAuthority: async () => true,
            tenantId,
            mappingId,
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
      const row = () => ledger.find(tenantId, mappingId, 'email', naturalKeyHash(mail.messageId));

      await empty();
      await withImapTestClient(SMALL, (client) => seedMailbox(client, [ITS_OWN]));
      const asked = await withImapTestClient(SMALL, (client) => client.append('INBOX', Buffer.from(rfc822For(mailOf('asked', 24))))).then(
        () => 'taken',
        (err: unknown) => (err as { serverResponseCode?: string }).serverResponseCode,
      );
      expect(asked, 'the mailbox has room, so there is nothing to read here').toBe('OVERQUOTA');

      await expect(pass()).rejects.toThrow(/^email: the new account has no room left\. .*\(1 item to go in\)/);
      expect(await ledger.listFailures(tenantId, mappingId, 'email')).toMatchObject([
        { category: 'target_full', lastError: expect.stringMatching(/quota/i) },
      ]);
      expect(await row()).toMatchObject({ status: 'failed' });
      expect(await inbox(), 'the mailbox holds something it did not').toBe(1);

      // Its owner makes room: the mail that filled it goes.
      await empty();

      expect(await pass()).toMatchObject({ scanned: 1, created: 1 });
      expect(await ledger.listFailures(tenantId, mappingId, 'email')).toEqual([]);
      expect(await row()).toMatchObject({ status: 'copied' });
      expect(await inbox()).toBe(1);
    }, 120_000);
  });
}
