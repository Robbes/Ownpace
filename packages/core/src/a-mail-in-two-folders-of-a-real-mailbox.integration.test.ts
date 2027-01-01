// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL IN TWO FOLDERS, ONE OF THEM THROWN AWAY, at a real mail server
 * (workplan 0164, 2026-12-23; 0092 T13, 2026-12-31).
 *
 * A mail sent to yourself is in *Inbox* and in *Sent*. It was copied once, into
 * *Inbox*. Put that one in the bin, and the bin alone was believed: the mail was
 * offered on *Deleted on the old system*, and removing it there removed the only
 * copy. Since 2026-12-31 each folder gets its copy, and each copy goes the way
 * of its own mail. The unit tests (`a-mail-in-two-folders`) hold the pass to
 * mailboxes made for it. This holds it to Stalwart, read over IMAP, and to
 * copies in another mailbox of it, written over IMAP and over JMAP, whose writer
 * knows a mail by its Message-ID in the whole account. A mail client of the
 * test's own does what the person does.
 *
 * Three mails in *Inbox*, and one of them in *Sent* as well:
 *
 *  1. Each folder has its copies, and the next pass makes no more.
 *  2. The one in two folders is thrown away from *Inbox*, and so is a second. Of
 *     the third a copy is put in the bin, and it stays where it is. The first two
 *     are offered: the presses remove those copies from *Inbox*, and the one in
 *     *Sent* stays. For the third the press is refused.
 *  3. Thrown away from *Sent* too, that copy is offered as well, and goes.
 *  4. A mail that was a draft when it was copied arrives as it was sent (0092 T16).
 *  5. One that somebody wrote to a moment ago waits, when nobody asked for the pass (0092 T19).
 *  6. One that a second old mailbox has as well has one copy for both, which stays until it is thrown away
 *     there too (0092 T24).
 *  7. Three letters that share one Message-ID in one folder all arrive, once (0092 T17).
 *
 * UUID family: `01640000-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, naturalKeyHash, oldMovesAskedKey, placeKeyHash, type ReconcileDeps, type TargetWriter } from '@openmig/shared';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { ImapFlowSource } from '../../connectors/src/imapflow-source.ts';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import {
  purgeAllMailboxes,
  rfc822For,
  seedMailbox,
  withImapTestClient,
  type ImapTestClientConfig,
  type SeedMessage,
} from '../../testing/src/imap-test-client.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { confirmedList } from '../../testing/src/the-confirmed-list.ts';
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
const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!IMAP_HOST || !JMAP_URL) {
  console.warn('[a-mail-in-two-folders] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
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
  /** A second old mailbox, for the case that brings two to the new one. */
  const OLD_TOO: ImapTestClientConfig = { ...OLD, user: 'shared@dev.local', password: 'shared_password' };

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

  /** What the person does in an old mailbox: one mail to another folder, moved or copied, or gone for good. */
  const put = (m: SeedMessage, from: string, how: 'messageMove' | 'messageCopy' | 'messageDelete', to: string, at = OLD): Promise<void> =>
    withImapTestClient(at, async (client) => {
      const lock = await client.getMailboxLock(from);
      try {
        const messages = await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true });
        const uid = messages.find((one) => one.envelope?.subject === m.subject)?.uid;
        if (uid === undefined) throw new Error(`${m.subject} is not in ${from}`);
        const done = how === 'messageDelete' ? client.messageDelete(String(uid), { uid: true }) : client[how](String(uid), to, { uid: true });
        if (!(await done)) throw new Error(`the server refused ${how} of ${m.subject}`);
      } finally {
        lock.release();
      }
    });

  const emptyBoth = async (): Promise<void> => {
    for (const at of [OLD, NEW]) await withImapTestClient(at, purgeAllMailboxes);
  };

  /** The two writers of a mail account, each with a connection of its own, as each pass and each press has. */
  const WRITERS = {
    IMAP: async <T>(fn: (target: ImapFlowDavMailTarget) => Promise<T>): Promise<T> => {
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
    },
    JMAP: async <T>(fn: (target: JmapTargetWriter) => Promise<T>): Promise<T> => {
      const target = new JmapTargetWriter({ baseUrl: JMAP_URL, username: NEW.user, password: NEW.password });
      try {
        return await fn(target);
      } finally {
        await target.disconnect();
      }
    },
  } as const;

  describe.each(['IMAP', 'JMAP'] as const)('a mail in two folders of a real mailbox (Stalwart), copied over %s', (protocol) => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);
    let sent = '';
    let bin = '';
    let sentThere = '';

    const withTarget = <T>(fn: (target: ImapFlowDavMailTarget | JmapTargetWriter) => Promise<T>): Promise<T> => WRITERS[protocol](fn);
    const reads = ({ host, port, user, password }: ImapTestClientConfig) =>
      new ImapFlowSource({ host, port, tls: true, auth: { user, password }, authType: 'LOGIN', rejectUnauthorized: false });
    const source = reads(OLD);
    const said = { tenantId: TENANT, mappingId: MAPPING, ledger, stillTheAuthority: async () => true };
    const pass = (more: Partial<ReconcileDeps> = {}) =>
      withTarget((target) => runShadowPass({ ...said, sourceIsAuthorityOnExistence: true, source, target, cursors, ...more }));
    const press = (copy: string) => withTarget((target) => applyDeletion({ ...said, domain: 'email', target }, copy));
    const inSent = () => placeKeyHash(key(TO_MYSELF), sent);
    /** The mails *Deleted on the old system* still asks about: one that was answered stays listed, as history. */
    const offered = async () =>
      (await ledger.listDeletions(TENANT, MAPPING, 'email')).filter((d) => !d.acknowledgedAt).map((d) => d.naturalKeyHash).sort();

    beforeAll(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'imap' }, target: { kind: 'imap' } });
      await emptyBoth();
      [sent, bin, sentThere] = [await folderOf(OLD, '\\Sent'), await folderOf(OLD, '\\Trash'), await folderOf(NEW, '\\Sent')];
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

    it('each folder has its copies, and the next pass makes no more', async () => {
      expect(await pass()).toMatchObject({ scanned: 4, created: 4, moved: 0 });
      expect(await held(NEW, 'INBOX')).toEqual(['copy-binned', 'thrown-away', 'to-myself']);
      expect(await held(NEW, sentThere)).toEqual(['to-myself']);
      expect(await ledger.find(TENANT, MAPPING, 'email', inSent())).toMatchObject({ collection: sent, placeOf: key(TO_MYSELF) });
      // Both copies of the one in two folders are there, says the confirmed list too (0117 T2).
      expect(await withTarget((email) => confirmedList({ pool: db.$pool, tenantId: TENANT, mappingId: MAPPING, targets: { email } }))).toEqual({ email: { verified: 4 } });

      expect(await pass()).toMatchObject({ created: 0, moved: 0 });
      // Nor one that knows nothing of the passes before it: the account says what it holds.
      await db.$pool.query('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
      await cursors.clear(TENANT, MAPPING);
      expect(await pass()).toMatchObject({ scanned: 4, created: 0, adopted: 4 });
      expect(await held(NEW, 'INBOX')).toEqual(['copy-binned', 'thrown-away', 'to-myself']);
      expect(await held(NEW, sentThere)).toEqual(['to-myself']);
      // As copies of ours again, which is what a press may remove.
      await db.$pool.query(`UPDATE item SET status = 'copied' WHERE tenant_id = $1`, [TENANT]);
    }, 120_000);

    it('of what is in the bin, each copy whose own folder lost its mail is offered, and no other', async () => {
      await put(TO_MYSELF, 'INBOX', 'messageMove', bin);
      await put(THROWN_AWAY, 'INBOX', 'messageMove', bin);
      await put(COPY_BINNED, 'INBOX', 'messageCopy', bin);
      expect(await held(OLD, bin)).toEqual(['copy-binned', 'thrown-away', 'to-myself']);

      await pass();
      expect(await offered()).toEqual([key(TO_MYSELF), key(THROWN_AWAY)].sort());
      for (const alive of [key(COPY_BINNED), inSent()]) {
        expect(await press(alive), alive).toMatchObject({ ok: false, code: 'not_confirmed' });
      }
      for (const gone of [TO_MYSELF, THROWN_AWAY]) expect(await press(key(gone)), gone.subject).toEqual({ ok: true, kind: 'binned' });
      expect(await held(NEW, 'INBOX')).toEqual(['copy-binned']);
      expect(await held(NEW, sentThere)).toEqual(['to-myself']);
    }, 120_000);

    it('thrown away from its second folder too, that copy is offered as well, and goes', async () => {
      await put(TO_MYSELF, sent, 'messageMove', bin);

      await pass();
      expect(await offered()).toEqual([inSent()]);
      expect(await press(inSent())).toEqual({ ok: true, kind: 'binned' });
      expect(await held(NEW, sentThere)).toEqual([]);
      expect(await held(NEW, 'INBOX')).toEqual(['copy-binned']);
    }, 120_000);

    it('one that was a draft when it was copied arrives as it was sent, and is not told as moved', async () => {
      const [drafts, draftsThere] = [await folderOf(OLD, '\\Drafts'), await folderOf(NEW, '\\Drafts')];
      const draft: SeedMessage = { ...mail('being-written'), subject: 'half of it' };
      await withImapTestClient(OLD, (client) => seedMailbox(client, [draft], drafts));
      expect(await pass()).toMatchObject({ created: 1 });
      expect(await held(NEW, draftsThere)).toEqual(['half of it']);

      // Sent, as a mail client does it: out of *Drafts*, and in *Sent* under the Message-ID it had.
      await withImapTestClient(OLD, async (client) => {
        const lock = await client.getMailboxLock(drafts);
        try {
          expect(await client.messageDelete('1:*', { uid: true })).toBe(true);
        } finally {
          lock.release();
        }
        await seedMailbox(client, [{ ...draft, subject: 'all of it' }], sent);
      });
      expect(await pass()).toMatchObject({ created: 1, moved: 0 });
      expect(await held(NEW, sentThere)).toEqual(['all of it']);
      expect(await ledger.openMoves(TENANT, MAPPING, 'email')).toEqual([]);
      expect(await pass()).toMatchObject({ created: 0, moved: 0 });
    }, 120_000);

    it('a draft of a moment ago waits when nobody asked for the pass, and goes along when somebody did', async () => {
      const [drafts, draftsThere] = [await folderOf(OLD, '\\Drafts'), await folderOf(NEW, '\\Drafts')];
      const [now, rested] = [
        { ...mail('of-now'), subject: 'of now' },
        { ...mail('of-three-days-ago'), subject: 'of three days ago' },
      ];
      await withImapTestClient(OLD, async (client) => {
        await seedMailbox(client, [now], drafts);
        // The date a server keeps for a message is the one it was saved on, which a client may give.
        await client.append(drafts, Buffer.from(rfc822For(rested)), ['\\Draft'], new Date(Date.now() - 3 * 24 * 60 * 60 * 1000));
      });
      const byItself = { draftsRest: true };
      expect(await pass(byItself)).toMatchObject({ created: 1, draftsWaiting: 1 });
      expect(await held(NEW, draftsThere)).toContain('of three days ago');
      expect(await held(NEW, draftsThere)).not.toContain('of now');
      // The next one sees it again, though nothing happened in the folder since.
      expect(await pass(byItself)).toMatchObject({ created: 0, draftsWaiting: 1 });

      const asked = await pass();
      expect(asked).toMatchObject({ created: 1 });
      expect(asked.draftsWaiting).toBeUndefined();
      expect(await held(NEW, draftsThere)).toContain('of now');
      expect(await pass(byItself)).toMatchObject({ created: 0 });
    }, 120_000);

    it('one that a second old mailbox has as well is not removed for the first alone (0092 T24)', async () => {
      const both = mail('to-both-addresses');
      const [second, itsBin] = [asMappingId(`${P}08`), await folderOf(OLD_TOO, '\\Trash')];
      await withImapTestClient(OLD_TOO, purgeAllMailboxes);
      try {
        await db.$pool.query(
          `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, 'source', 'imap', 'the second', '{}'::jsonb, 'connected')`,
          [`${P}07`, TENANT],
        );
        await db.$pool.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, status) VALUES ($1, $2, $3, 'user', 'active')`, [`${P}09`, TENANT, `${P}07`]);
        await db.$pool.query(
          `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status) VALUES ($1, $2, $3, $4, 'mirror', 'active')`,
          [second, TENANT, `${P}09`, `${P}06`],
        );
        for (const at of [OLD, OLD_TOO]) await withImapTestClient(at, (client) => seedMailbox(client, [both]));
        const passOfTheSecond = () => pass({ mappingId: second, source: reads(OLD_TOO) });

        expect(await pass()).toMatchObject({ created: 1 });
        expect(await passOfTheSecond()).toMatchObject({ created: 0, adopted: 1 });
        const copies = async () => (await held(NEW, 'INBOX')).filter((subject) => subject === both.subject).length;
        expect(await copies()).toBe(1);

        await put(both, 'INBOX', 'messageMove', bin);
        await pass();
        await passOfTheSecond();
        expect(await offered()).toEqual([key(both)]);
        expect(await press(key(both))).toMatchObject({ ok: false, code: 'another_migrations_too' });
        expect(await copies()).toBe(1);

        await put(both, 'INBOX', 'messageMove', itsBin, OLD_TOO);
        await passOfTheSecond();
        expect(await press(key(both))).toEqual({ ok: true, kind: 'binned' });
        expect(await copies()).toBe(0);
      } finally {
        await withImapTestClient(OLD_TOO, purgeAllMailboxes);
      }
    }, 120_000);

    it('one that could not be copied is on the list no more, once it was thrown away (0092 T28)', async () => {
      const [binned, gone] = [mail('refused-and-binned'), mail('refused-and-gone')];
      const refused = [key(binned), key(gone)].sort();
      await withImapTestClient(OLD, (client) => seedMailbox(client, [binned, gone]));
      /** The new account, as if it takes every mail but these two. */
      const refusing = (target: TargetWriter): TargetWriter =>
        new Proxy(target, {
          get(writer, name) {
            if (name === 'upsertEmail') {
              return async (...sent: Parameters<TargetWriter['upsertEmail']>) => {
                if (refused.includes(naturalKeyHash(sent[1].item.messageId))) throw new Error('this message is not allowed here');
                return writer.upsertEmail(...sent);
              };
            }
            const value: unknown = Reflect.get(writer, name);
            return typeof value === 'function' ? (value.bind(writer) as unknown) : value;
          },
        });
      const notCopied = async () => (await ledger.listFailures(TENANT, MAPPING, 'email')).map((failure) => failure.naturalKeyHash).sort();
      await withTarget((target) => runShadowPass({ ...said, sourceIsAuthorityOnExistence: true, source, target: refusing(target), cursors }));
      expect(await notCopied(), 'or this says nothing').toEqual(refused);

      await put(binned, 'INBOX', 'messageMove', bin);
      await put(gone, 'INBOX', 'messageDelete', '');
      expect(await pass()).toMatchObject({ created: 0 });
      expect(await notCopied(), 'the bin has the one, and of the other nobody said a word').toEqual([key(gone)]);
      expect(await pass()).toMatchObject({ created: 0 });
      expect(await notCopied()).toEqual([]);
      expect((await offered()).filter((copy) => refused.includes(copy)), 'nor is anybody asked about a copy that never was').toEqual([]);
    }, 120_000);

    it('letters that share one Message-ID in one folder all arrive, each once', async () => {
      const scan = (page: string): SeedMessage => ({ ...mail('scan'), subject: `page ${page}`, body: `page ${page}` });
      await withImapTestClient(OLD, (client) => seedMailbox(client, [scan('1'), scan('2')], sent));
      expect(await pass()).toMatchObject({ created: 2, adopted: 0 });
      expect(await held(NEW, sentThere)).toEqual(['all of it', 'page 1', 'page 2']);
      await withImapTestClient(OLD, (client) => seedMailbox(client, [scan('3')], sent));
      expect(await pass()).toMatchObject({ created: 1, adopted: 0 });
      expect(await pass()).toMatchObject({ created: 0 });
      // And a pass that knows nothing of the ones before it finds each of them.
      await db.$pool.query('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
      await cursors.clear(TENANT, MAPPING);
      expect(await pass()).toMatchObject({ created: 0 });
      expect(await held(NEW, sentThere)).toEqual(['all of it', 'page 1', 'page 2', 'page 3']);
    }, 120_000);

    it('one that its owner filed elsewhere in the new account is asked for once, when it is flagged in the old one (0092 T29)', async () => {
      const [stays, filed, gone] = [mail('stays-there'), mail('filed-there'), mail('gone-there')];
      const three = [stays, filed, gone].map((one) => one.subject);
      await withImapTestClient(OLD, (client) => seedMailbox(client, [stays, filed, gone]));
      expect(await pass()).toMatchObject({ created: 3 });
      await put(filed, 'INBOX', 'messageMove', sentThere, NEW);
      await put(gone, 'INBOX', 'messageDelete', '', NEW);
      /** The mails of this case in a folder, with a star before those that are flagged. */
      const flagged = (at: ImapTestClientConfig, folder: string, flag = false): Promise<string[]> =>
        withImapTestClient(at, async (client) => {
          const lock = await client.getMailboxLock(folder);
          try {
            const ours = (await client.fetchAll('1:*', { uid: true, envelope: true, flags: true }, { uid: true })).filter((m) => three.includes(m.envelope?.subject ?? ''));
            if (flag) for (const { uid } of ours) await client.messageFlagsAdd(String(uid), ['\\Flagged'], { uid: true });
            return ours.map((m) => `${m.flags?.has('\\Flagged') ? '* ' : ''}${m.envelope?.subject}`).sort();
          } finally {
            lock.release();
          }
        });
      expect(await flagged(OLD, 'INBOX', true)).toEqual(['filed-there', 'gone-there', 'stays-there']);

      // Over JMAP a mail has one id, wherever it is filed. Over IMAP it has another number in each folder.
      const { keywordsUpdated, keywordsLeft } = await pass();
      expect({ keywordsUpdated, keywordsLeft }).toEqual(protocol === 'JMAP' ? { keywordsUpdated: 2, keywordsLeft: 1 } : { keywordsUpdated: 1, keywordsLeft: 2 });
      expect(await flagged(NEW, 'INBOX')).toEqual(['* stays-there']);
      expect(await flagged(NEW, sentThere)).toEqual([protocol === 'JMAP' ? '* filed-there' : 'filed-there']);

      const quiet = await pass();
      expect(quiet).toMatchObject({ created: 0 });
      expect([quiet.keywordsUpdated, quiet.keywordsLeft], 'and it is not asked for again').toEqual([undefined, undefined]);
    }, 120_000);

    it('of one in three folders, in a migration that an earlier version began, the one in between gets its copy too (0092 T30)', async () => {
      const three = mail('in-three');
      await withImapTestClient(OLD, async (client) => {
        for (const folder of ['INBOX', sent, 'Werk']) await seedMailbox(client, [three], folder);
      });
      // The versions before knew one row for a mail, and told the other folders as where it had moved to.
      const own = Object.assign(ledger, { placesOf: undefined }) as { placesOf?: unknown };
      await pass();
      delete own.placesOf;
      expect(await held(NEW, 'INBOX')).toContain('in-three');
      await cursors.forget(TENANT, MAPPING, oldMovesAskedKey('email'));

      await pass();
      await pass();
      for (const folder of ['INBOX', sentThere, 'Werk']) expect((await held(NEW, folder)).filter((subject) => subject === 'in-three'), folder).toEqual(['in-three']);
      expect(await pass()).toMatchObject({ scanned: 0, created: 0 });
    }, 120_000);
  });
}
