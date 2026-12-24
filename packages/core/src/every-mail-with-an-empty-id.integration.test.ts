// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY MAIL WHOSE MESSAGE-ID IS EMPTY IS COPIED, from one real mailbox to
 * another (workplan 0006 §X, RSK-01 F23, 2026-12-01).
 *
 * Some programs send `Message-ID: <>`. That is nothing once its brackets are
 * off, so every mail that carried one had the same key: the first was copied,
 * and every other was recorded as already there. Nobody was told, and
 * verification passed. The unit tests hold the rule to what a mail server was
 * recorded to answer. This holds the promise to Stalwart, at both ends: what it
 * says of such a mail when it lists one, and what it keeps of the copy.
 *
 * Five mails in *Inbox*: two with `<>`, one with `< >`, one with no Message-ID
 * at all, and one with an id of its own.
 *
 *  1. The count that its owner reads before starting says that four of the five
 *     will be given an id.
 *  2. All five are copied. Those four get an id made from their own bytes, each
 *     another one, and the fifth keeps its own.
 *  3. A second pass copies nothing: each is known by the id it was given.
 *
 * UUID family: `00060023-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, isGeneratedMessageId, readMessageId } from '@openmig/shared';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { ImapFlowSource } from '../../connectors/src/imapflow-source.ts';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import {
  purgeAllMailboxes,
  rfc822For,
  withImapTestClient,
  type ImapTestClientConfig,
} from '../../testing/src/imap-test-client.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { discoverSource } from './discovery.ts';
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

if (!IMAP_HOST) {
  console.warn('[every-mail-with-an-empty-id] Skipping: Stalwart not available. Set STALWART_IMAP_HOST to enable.');
  describe.skip('every mail whose Message-ID is empty (real Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00060023-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);

  const OLD: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'source@dev.local', password: 'source_password' };
  const NEW: ImapTestClientConfig = { ...OLD, user: 'target@dev.local', password: 'target_password' };

  const ITS_OWN = '<an-id-of-its-own@empty-ids.dev.local>';
  /** Each mail by its subject, with what its `Message-ID:` line says; `undefined` is a mail without that line. */
  const MAILS: ReadonlyArray<readonly [subject: string, id: string | undefined]> = [
    ['brackets-1', '<>'],
    ['brackets-2', '<>'],
    ['brackets-and-a-space', '< >'],
    ['no-line-at-all', undefined],
    ['with-an-id', ITS_OWN],
  ];
  const SUBJECTS = MAILS.map(([subject]) => subject).sort();

  const rawOf = (subject: string, id: string | undefined): Buffer => {
    const raw = rfc822For({ messageId: id ?? '<>', subject, body: subject });
    return Buffer.from(id === undefined ? raw.replace('Message-ID: <>\r\n', '') : raw);
  };

  /** What a mailbox's *Inbox* holds, read with a mail client of the test's own: the id in each mail, by its subject. */
  const held = (at: ImapTestClientConfig): Promise<ReadonlyMap<string, string | undefined>> =>
    withImapTestClient(at, async (client) => {
      const lock = await client.getMailboxLock('INBOX');
      try {
        const mails = await client.fetchAll('1:*', { uid: true, envelope: true, source: true }, { uid: true });
        return new Map(mails.map((m) => [m.envelope?.subject ?? '', readMessageId(m.source ?? new Uint8Array())]));
      } finally {
        lock.release();
      }
    });

  const emptyBoth = async (): Promise<void> => {
    for (const at of [OLD, NEW]) await withImapTestClient(at, purgeAllMailboxes);
  };

  describe('every mail whose Message-ID is empty (real Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);

    const source = new ImapFlowSource({
      host: OLD.host,
      port: OLD.port,
      tls: true,
      auth: { user: OLD.user, password: OLD.password },
      authType: 'LOGIN',
      rejectUnauthorized: false,
    });

    /** One mail pass, with a connection of its own to the new mailbox as each pass has. */
    async function pass() {
      const target = new ImapFlowDavMailTarget({
        host: NEW.host,
        port: NEW.port,
        tls: true,
        username: NEW.user,
        password: NEW.password,
        rejectUnauthorized: false,
      });
      try {
        return await runShadowPass({
          sourceIsAuthorityOnExistence: true,
          stillTheAuthority: async () => true,
          tenantId: TENANT,
          mappingId: MAPPING,
          source,
          target,
          ledger,
          cursors,
        });
      } finally {
        await target.disconnect();
      }
    }

    beforeAll(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'imap' }, target: { kind: 'imap' } });
      await emptyBoth();
      await withImapTestClient(OLD, async (client) => {
        for (const [subject, id] of MAILS) await client.append('INBOX', rawOf(subject, id));
      });
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      await emptyBoth();
    }, 120_000);

    it('the count beforehand says how many will be given an id', async () => {
      expect(await discoverSource(source)).toMatchObject({ items: MAILS.length, generatedIdItems: MAILS.length - 1 });
    }, 120_000);

    it('each is copied, under an id of its own', async () => {
      expect(await pass()).toMatchObject({ scanned: MAILS.length, created: MAILS.length });

      const copies = await held(NEW);
      expect([...copies.keys()].sort()).toEqual(SUBJECTS);
      const given = MAILS.filter(([, id]) => id !== ITS_OWN).map(([subject]) => copies.get(subject));
      expect(given.every((id) => id !== undefined && isGeneratedMessageId(id)), String(given)).toBe(true);
      expect(new Set(given).size, 'two of them share one id').toBe(given.length);
      expect(copies.get('with-an-id')).toBe(ITS_OWN);
    }, 120_000);

    it('and a second pass copies none of them again', async () => {
      expect(await pass()).toMatchObject({ created: 0 });
      expect([...(await held(NEW)).keys()].sort()).toEqual(SUBJECTS);
    }, 120_000);
  });
}
