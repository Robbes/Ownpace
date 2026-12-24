// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL IN TWO FOLDERS, ONE OF THEM THROWN AWAY, at a real mail server
 * (workplan 0164, 2026-12-23).
 *
 * A mail sent to yourself is in *Inbox* and in *Sent*. It is copied once. Put
 * the *Inbox* one in the bin, and the bin alone was believed: the mail was
 * offered on *Deleted on the old system*, and removing it there removed the only
 * copy. The unit tests (`a-mail-alive-in-another-folder`) hold the rule to
 * mailboxes made for it. This holds it to Stalwart, read over IMAP, and to
 * copies in another mailbox of it, with a mail client of the test's own doing
 * what the person does.
 *
 * Three mails in *Inbox*, and one of them in *Sent* as well:
 *
 *  1. Each is copied once, and the second folder is on that one's row.
 *  2. That one is thrown away from *Inbox*, and so is a second. Of the third a
 *     copy is put in the bin, and it stays where it is. Only the second is
 *     offered: the press removes its copy, and is refused for the other two.
 *  3. Thrown away from *Sent* too, the first is still not offered, and its copy
 *     stays. Known, and the safe direction: what one row knows of a mail in two
 *     folders does not say which of the two is left.
 *
 * UUID family: `01640000-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, naturalKeyHash } from '@openmig/shared';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { ImapFlowSource } from '../../connectors/src/imapflow-source.ts';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import {
  purgeAllMailboxes,
  seedMailbox,
  withImapTestClient,
  type ImapTestClientConfig,
  type SeedMessage,
} from '../../testing/src/imap-test-client.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { applyDeletion } from './apply-deletion.ts';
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
  console.warn('[a-mail-in-two-folders] Skipping: Stalwart not available. Set STALWART_IMAP_HOST to enable.');
  describe.skip('a mail in two folders of a real mailbox (Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '01640000-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);

  const OLD: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'source@dev.local', password: 'source_password' };
  const NEW: ImapTestClientConfig = { ...OLD, user: 'target@dev.local', password: 'target_password' };

  const mail = (name: string): SeedMessage => ({ messageId: `<${name}@two-folders.dev.local>`, subject: name, body: name });
  /** In *Inbox* and in *Sent*. */
  const TO_MYSELF = mail('to-myself');
  /** In *Inbox* only, and thrown away. */
  const THROWN_AWAY = mail('thrown-away');
  /** In *Inbox* only, and still there when a copy of it is in the bin. */
  const COPY_BINNED = mail('copy-binned');
  const key = (m: SeedMessage): string => naturalKeyHash(m.messageId);

  /** The path of the folder with this role, by the server's own word (RFC 6154). */
  const folderOf = (at: ImapTestClientConfig, role: string): Promise<string> =>
    withImapTestClient(at, async (client) => {
      const boxes = await client.list();
      const found = boxes.find((box) => box.specialUse === role);
      if (!found) throw new Error(`${at.user} has no ${role} folder, only ${boxes.map((box) => box.path).join(', ')}`);
      return found.path;
    });

  /** The subjects a folder holds, in order of the alphabet. */
  const held = (at: ImapTestClientConfig, folder: string): Promise<string[]> =>
    withImapTestClient(at, async (client) => {
      const lock = await client.getMailboxLock(folder);
      try {
        const messages = await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true });
        return messages.map((m) => m.envelope?.subject ?? '').sort();
      } finally {
        lock.release();
      }
    });

  /** What the person does in the old mailbox: one mail to another folder, moved or copied. */
  const put = (m: SeedMessage, from: string, how: 'messageMove' | 'messageCopy', to: string): Promise<void> =>
    withImapTestClient(OLD, async (client) => {
      const lock = await client.getMailboxLock(from);
      try {
        const messages = await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true });
        const uid = messages.find((one) => one.envelope?.subject === m.subject)?.uid;
        if (uid === undefined) throw new Error(`${m.subject} is not in ${from}`);
        if (!(await client[how](String(uid), to, { uid: true }))) throw new Error(`the server refused ${how} of ${m.subject}`);
      } finally {
        lock.release();
      }
    });

  const emptyBoth = async (): Promise<void> => {
    for (const at of [OLD, NEW]) await withImapTestClient(at, purgeAllMailboxes);
  };

  describe('a mail in two folders of a real mailbox (Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);
    let sent = '';
    let bin = '';

    /** With a connection of its own to the new mailbox, as each pass and each press has. */
    async function withTarget<T>(fn: (target: ImapFlowDavMailTarget) => Promise<T>): Promise<T> {
      const target = new ImapFlowDavMailTarget({
        host: NEW.host,
        port: NEW.port,
        tls: true,
        username: NEW.user,
        password: NEW.password,
        rejectUnauthorized: false,
      });
      try {
        return await fn(target);
      } finally {
        await target.disconnect();
      }
    }

    const source = new ImapFlowSource({
      host: OLD.host,
      port: OLD.port,
      tls: true,
      auth: { user: OLD.user, password: OLD.password },
      authType: 'LOGIN',
      rejectUnauthorized: false,
    });
    const said = { tenantId: TENANT, mappingId: MAPPING, ledger, stillTheAuthority: async () => true };
    const pass = () =>
      withTarget((target) => runShadowPass({ ...said, sourceIsAuthorityOnExistence: true, source, target, cursors }));
    const press = (m: SeedMessage) => withTarget((target) => applyDeletion({ ...said, domain: 'email', target }, key(m)));
    const row = (m: SeedMessage) => ledger.find(TENANT, MAPPING, 'email', key(m));
    /** The mails *Deleted on the old system* still asks about: one that was answered stays listed, as history. */
    const offered = async () =>
      (await ledger.listDeletions(TENANT, MAPPING, 'email')).filter((d) => !d.acknowledgedAt).map((d) => d.naturalKeyHash);

    beforeAll(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'imap' }, target: { kind: 'imap' } });
      await emptyBoth();
      [sent, bin] = [await folderOf(OLD, '\\Sent'), await folderOf(OLD, '\\Trash')];
      await withImapTestClient(OLD, async (client) => {
        await seedMailbox(client, [TO_MYSELF, THROWN_AWAY, COPY_BINNED]);
        await seedMailbox(client, [TO_MYSELF], sent);
      });
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      await emptyBoth();
    }, 120_000);

    it('each mail is copied once, and the second folder is on the row of the one that has two', async () => {
      expect(await pass()).toMatchObject({ scanned: 4, created: 3 });
      expect(await held(NEW, 'INBOX')).toEqual(['copy-binned', 'thrown-away', 'to-myself']);
      expect(await row(TO_MYSELF)).toMatchObject({ collection: 'INBOX', movedToCollection: sent });
    }, 120_000);

    it('of what is in the bin, only the mail that is nowhere else is offered, and can be removed', async () => {
      await put(TO_MYSELF, 'INBOX', 'messageMove', bin);
      await put(THROWN_AWAY, 'INBOX', 'messageMove', bin);
      await put(COPY_BINNED, 'INBOX', 'messageCopy', bin);
      expect(await held(OLD, bin)).toEqual(['copy-binned', 'thrown-away', 'to-myself']);

      expect((await pass()).deletions).toEqual([
        expect.objectContaining({ naturalKeyHash: key(THROWN_AWAY), evidence: 'trashed', confirmed: true }),
      ]);
      expect(await offered()).toEqual([key(THROWN_AWAY)]);

      for (const alive of [TO_MYSELF, COPY_BINNED]) {
        expect(await press(alive), alive.subject).toMatchObject({ ok: false, code: 'not_confirmed' });
      }
      expect(await press(THROWN_AWAY)).toEqual({ ok: true, kind: 'binned' });
      expect(await held(NEW, 'INBOX')).toEqual(['copy-binned', 'to-myself']);
    }, 120_000);

    it('thrown away from its second folder too, it is still not offered, and its copy stays', async () => {
      await put(TO_MYSELF, sent, 'messageMove', bin);

      expect((await pass()).deletions).toBeUndefined();
      expect(await offered()).toEqual([]);
      expect(await press(TO_MYSELF)).toMatchObject({ ok: false, code: 'not_confirmed' });
      expect(await held(NEW, 'INBOX')).toEqual(['copy-binned', 'to-myself']);
    }, 120_000);
  });
}
