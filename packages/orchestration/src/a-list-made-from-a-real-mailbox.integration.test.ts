// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LIST MADE FROM A REAL MAILBOX (ADR-0056, proposed; workplan 0188 T2, T4, T8).
 *
 * The unit tests hold the read of header lines to a stand-in for the mail
 * library, and the scan to a mailbox in memory. This holds both to Stalwart
 * over IMAP and to PostgreSQL as `app_user`: the mail source the migration
 * itself uses (`ImapFlowSource`), the one engine both editions run
 * (`scanCorrespondents`), and the ledger's own rows.
 *
 * Seeded into the old mailbox, by a mail client of the test's own: two mails
 * of one list, one mail of an account, one mail of a person who simply wrote,
 * one mail of a list from before the period, one mail in Junk, and twenty of
 * a mailbox's everyday mail, each with the line a provider stamps on all the
 * mail it takes in. Then:
 *
 *  1. the folder is read in parts, each message once, with the lines asked for
 *     and no other, a folded line whole, and nothing from before the period;
 *  2. a cursor of another numbering is refused with nothing read;
 *  3. the scan leaves one row for the list and one for the account, none for
 *     the person, none for Junk, none from before the period, and no link;
 *  4. a second scan counts nothing twice;
 *  5. the list knows which server stamps this mailbox's mail, and a sender
 *     opened is read again from its last message and offers what that
 *     message's own lines offer; once that message is deleted, nothing.
 *
 * NOT RUN where there is no container runtime: it needs Stalwart and
 * PostgreSQL from `pnpm test:integration`.
 *
 * UUID family: `01880008-e29b-41d4-a716-4466554400XX`. Senders are invented.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import {
  HEADER_LINES_READ,
  foldersToRead,
  periodStart,
  stampOf,
  waysOf,
  type MailFolder,
  type MappingId,
  type MessageRead,
  type TenantId,
} from '@openmig/shared';
import { createPgDb, giveConsent, markScanQueued, readCorrespondentList, readCorrespondents, withTenant } from '@openmig/ledger';
import * as schemaPg from '@openmig/ledger';
import { ImapFlowSource } from '../../connectors/src/imapflow-source.ts';
import { purgeAllMailboxes, withImapTestClient, type ImapTestClientConfig } from '../../testing/src/imap-test-client.ts';
import { ledgerScanStore, scanCorrespondents } from './correspondent-scan.ts';

const TEST_DB_URL = process.env.TEST_DATABASE_URL;
if (!TEST_DB_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);

if (!IMAP_HOST) {
  console.warn('[a-list-made-from-a-real-mailbox] Skipping: Stalwart not available. Set STALWART_IMAP_HOST to enable.');
  describe.skip('a list made from a real mailbox (Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '01880008-e29b-41d4-a716-4466554400';
  const T = `${P}01` as TenantId;
  const MAPPING = `${P}11` as MappingId;
  const CONNECTION = `${P}21`;
  const SOURCE_MAILBOX = `${P}31`;
  const TARGET_MAILBOX = `${P}41`;

  const OLD: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'source@dev.local', password: 'source_password' };

  const NOW = new Date();
  const daysAgo = (days: number): Date => new Date(NOW.getTime() - days * 86_400_000);

  /** A message as a server holds it: its lines, an empty line, and a text nobody here reads. */
  const raw = (lines: ReadonlyArray<string>): Buffer =>
    Buffer.from([...lines, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', '', 'A text that the list never reads.', ''].join('\r\n'));

  const SHOP = (n: number): string[] => [
    'From: The Shop <news@shop.example>',
    'To: source@dev.local',
    `Subject: Offers of the week ${n}`,
    `Message-ID: <shop-${n}@who-writes.dev.local>`,
    'List-Id: Shop News <news.shop.example>',
    // Folded over two lines, as a real one is.
    `List-Unsubscribe: <https://shop.example/u/${n}>,`,
    ' <mailto:leave@shop.example?subject=unsubscribe>',
    'List-Unsubscribe-Post: List-Unsubscribe=One-Click',
    'Authentication-Results: mx.old.example; dkim=pass header.d=shop.example; dmarc=pass header.from=shop.example',
  ];
  const BANK = [
    'From: Bank <service@bank.example>',
    'To: source@dev.local',
    'Subject: Your statement',
    'Message-ID: <bank-1@who-writes.dev.local>',
    'Auto-Submitted: auto-generated',
    'Authentication-Results: mx.old.example; dkim=pass header.d=bank.example',
  ];
  const JAN = ['From: Jan <jan@family.example>', 'To: source@dev.local', 'Subject: Sunday', 'Message-ID: <jan-1@who-writes.dev.local>'];
  /** A mailbox's everyday mail: a person's, stamped by the old provider as all the mail it takes in is. */
  const EVERYDAY_COUNT = 20;
  const EVERYDAY = (n: number): string[] => [
    'From: Els <els@family.example>',
    'To: source@dev.local',
    `Subject: Sunday ${n}`,
    `Message-ID: <everyday-${n}@who-writes.dev.local>`,
    'Authentication-Results: mx.old.example; dkim=pass header.d=family.example',
  ];
  const LONG_AGO = [
    'From: An Old List <news@longago.example>',
    'To: source@dev.local',
    'Subject: From before the period',
    'Message-ID: <longago-1@who-writes.dev.local>',
    'List-Id: <news.longago.example>',
  ];
  const SPAM = [
    'From: Spam <news@spam.example>',
    'To: source@dev.local',
    'Subject: In Junk',
    'Message-ID: <spam-1@who-writes.dev.local>',
    'List-Id: <news.spam.example>',
    'List-Unsubscribe: <https://spam.example/u/1>',
  ];

  function appUserUrl(url: string): string {
    const u = new URL(url);
    u.username = 'app_user';
    u.password = 'app_password';
    return u.toString();
  }

  describe('a list made from a real mailbox (Stalwart)', () => {
    const db = createPgDb(TEST_DB_URL);
    const appPool = new Pool({ connectionString: appUserUrl(TEST_DB_URL) });
    const source = new ImapFlowSource({
      host: OLD.host,
      port: OLD.port,
      tls: true,
      auth: { user: OLD.user, password: OLD.password },
      authType: 'LOGIN',
      rejectUnauthorized: false,
    });
    const store = ledgerScanStore(appPool, T, MAPPING);
    let inbox: MailFolder;
    let junk: MailFolder | undefined;

    // A press, as the door marks it, and then the scan: a reading begins
    // only on a row a press marked (`beginScan`).
    const scan = async () => {
      await withTenant(appPool, T, (d) => markScanQueued(d, T, MAPPING, new Date()));
      return scanCorrespondents({ source, store, deadline: new Date(Date.now() + 10 * 60_000), ownAddress: OLD.user });
    };
    const senders = () => withTenant(appPool, T, (d) => readCorrespondents(d, T, MAPPING));

    beforeAll(async () => {
      await withImapTestClient(OLD, purgeAllMailboxes);
      const folders = await source.listFolders();
      inbox = folders.find((f) => f.specialUse === 'inbox') ?? { path: 'INBOX', specialUse: 'inbox' };
      junk = folders.find((f) => f.specialUse === 'junk');
      await withImapTestClient(OLD, async (client) => {
        // Each with the day the server would have received it on.
        await client.append(inbox.path, raw(SHOP(1)), [], daysAgo(30));
        await client.append(inbox.path, raw(BANK), [], daysAgo(20));
        await client.append(inbox.path, raw(SHOP(2)), [], daysAgo(10));
        await client.append(inbox.path, raw(JAN), [], daysAgo(5));
        await client.append(inbox.path, raw(LONG_AGO), [], daysAgo(500));
        for (let n = 0; n < EVERYDAY_COUNT; n += 1) await client.append(inbox.path, raw(EVERYDAY(n)), [], daysAgo(40 + n));
        if (junk) await client.append(junk.path, raw(SPAM), [], daysAgo(3));
      });

      await db.insert(schemaPg.tenant).values({ id: T, name: 'who-writes at a real mailbox', status: 'active', settings: {} }).onConflictDoNothing();
      await db
        .insert(schemaPg.connection)
        .values({ id: CONNECTION, tenantId: T, role: 'source', kind: 'imap', displayName: 'src', config: {}, status: 'connected' })
        .onConflictDoNothing();
      for (const id of [SOURCE_MAILBOX, TARGET_MAILBOX]) {
        await db
          .insert(schemaPg.mailbox)
          .values({ id, tenantId: T, connectionId: CONNECTION, externalId: id, kind: 'user', status: 'active' })
          .onConflictDoNothing();
      }
      await db
        .insert(schemaPg.mailboxMapping)
        .values({ id: MAPPING, tenantId: T, sourceMailboxId: SOURCE_MAILBOX, targetMailboxId: TARGET_MAILBOX, mode: 'mirror', status: 'active' })
        .onConflictDoNothing();
      await db.execute(sql`DELETE FROM correspondent_list WHERE tenant_id = ${T}::uuid`);
      await withTenant(appPool, T, (d) => giveConsent(d, T, MAPPING, { by: 'subject-of-the-person', notice: '2026-12-25' }));
    });

    afterAll(async () => {
      await withImapTestClient(OLD, purgeAllMailboxes);
      await db.delete(schemaPg.tenant).where(sql`id = ${T}::uuid`);
      await appPool.end();
      await db.close();
    });

    it('reads the folder in parts: each message once, the lines asked for and no other, and nothing from before the period', async () => {
      const read: MessageRead[] = [];
      let cursor: string | undefined;
      let parts = 0;
      for (;;) {
        const part = await source.readHeaderLines(inbox, {
          names: HEADER_LINES_READ,
          since: periodStart(NOW),
          limit: 10,
          ...(cursor !== undefined ? { cursor } : {}),
        });
        expect(part.cursorRefused).toBeUndefined();
        expect(part.messages.length).toBeLessThanOrEqual(10);
        read.push(...part.messages);
        cursor = part.nextCursor;
        parts += 1;
        if (!part.more) break;
        expect(parts, 'the reading never ended').toBeLessThan(10);
      }
      // Four and the everyday mail within the period, and the one of 500 days ago is not among them.
      expect(read).toHaveLength(4 + EVERYDAY_COUNT);
      expect(new Set(read.map((m) => m.ref)).size).toBe(4 + EVERYDAY_COUNT);
      expect(parts).toBeGreaterThanOrEqual(3);
      const asked = new Set(HEADER_LINES_READ.map((name) => name.toLowerCase()));
      for (const message of read) {
        for (const line of message.lines) expect(asked, `a line nobody asked for: ${line.name}`).toContain(line.name.toLowerCase());
        expect(message.receivedAt).toBeDefined();
      }
      const said = JSON.stringify(read);
      expect(said).not.toMatch(/Offers of the week|Your statement|Sunday|A text that the list never reads/);
      expect(said).not.toContain('longago.example');
      // A folded line arrives whole.
      const shop = read.find((m) => m.lines.some((l) => l.name.toLowerCase() === 'list-id' && l.value.includes('news.shop.example')))!;
      const unsubscribe = shop.lines.find((l) => l.name.toLowerCase() === 'list-unsubscribe')!.value;
      expect(unsubscribe).toContain('https://shop.example/u/');
      expect(unsubscribe).toContain('mailto:leave@shop.example');

      // Read to its end, the same cursor has nothing more to give.
      const again = await source.readHeaderLines(inbox, { names: HEADER_LINES_READ, since: periodStart(NOW), limit: 10, cursor: cursor! });
      expect(again.messages).toEqual([]);
      expect(again.more).toBe(false);
    });

    it('refuses a cursor of another numbering, having read nothing', async () => {
      // The folder's own numbering, from a cursor it just gave, and one beside it.
      const own = await source.readHeaderLines(inbox, { names: HEADER_LINES_READ, limit: 1 });
      const numbering = /^headers:(\d+):\d+$/.exec(own.nextCursor);
      expect(numbering, `the cursor has another form: ${own.nextCursor}`).not.toBeNull();
      const refused = await source.readHeaderLines(inbox, {
        names: HEADER_LINES_READ,
        limit: 50,
        cursor: `headers:${Number(numbering![1]) + 1}:0`,
      });
      expect(refused.cursorRefused).toBe(true);
      expect(refused.messages).toEqual([]);
      const foreign = await source.readHeaderLines(inbox, { names: HEADER_LINES_READ, limit: 50, cursor: 'graph-headers:2026-01-01T00:00:00Z|' });
      expect(foreign.cursorRefused).toBe(true);
      expect(foreign.messages).toEqual([]);
    });

    it('leaves one row for the list and one for the account, and none for a person, for Junk or from before the period', async () => {
      // Junk is not read: by the rule, wherever this server keeps it.
      const folders = await source.listFolders();
      expect(foldersToRead(folders).some((f) => f.specialUse === 'junk')).toBe(false);

      const outcome = await scan();
      expect(outcome.ended).toBe('finished');
      const rows = await senders();
      expect(rows.map((s) => s.senderKey).sort()).toEqual(['auto:bank.example', 'list:news.shop.example']);
      const shop = rows.find((s) => s.senderKey === 'list:news.shop.example')!;
      expect(shop).toMatchObject({ kind: 'list', domain: 'shop.example', messages: 2, lastConfirmed: true });
      expect(shop.offers).toEqual({ link: true, mail: true, oneClick: true });
      expect(Math.abs(shop.lastSeenAt!.getTime() - daysAgo(10).getTime())).toBeLessThan(36 * 3_600_000);
      expect(rows.find((s) => s.senderKey === 'auto:bank.example')).toMatchObject({ kind: 'automated', domain: 'bank.example', messages: 1 });
      // The rows hold no link: a way is read again at the press.
      const stored = await db.execute(sql`SELECT * FROM correspondent WHERE tenant_id = ${T}::uuid`);
      expect(JSON.stringify(stored.rows)).not.toMatch(/https?:\/\/|mailto:/);
      expect((await withTenant(appPool, T, (d) => readCorrespondentList(d, T, MAPPING)))!.scanState).toBe('finished');
    });

    it('counts nothing twice when the mailbox is read again', async () => {
      const outcome = await scan();
      expect(outcome.ended).toBe('finished');
      const rows = await senders();
      expect(Object.fromEntries(rows.map((s) => [s.senderKey, s.messages]))).toEqual({
        'auto:bank.example': 1,
        'list:news.shop.example': 2,
      });
    });

    it('reads a sender again from its last message, and nothing once that message is gone', async () => {
      const shop = (await senders()).find((s) => s.senderKey === 'list:news.shop.example')!;
      expect(shop.lastRef).not.toBeNull();
      // Which server stamps this mailbox's mail, from the counts the scan kept:
      // the one on 23 of the 24 messages read. Only its line confirms a sender.
      const list = (await withTenant(appPool, T, (d) => readCorrespondentList(d, T, MAPPING)))!;
      expect(list.messagesRead).toBe(4 + EVERYDAY_COUNT);
      expect(list.stampCounts).toEqual({ 'mx.old.example': 3 + EVERYDAY_COUNT });
      const stamp = stampOf(list.stampCounts, list.messagesRead);
      expect(stamp).toBe('mx.old.example');

      const message = await source.readHeaderLinesOf(shop.lastRef!, HEADER_LINES_READ);
      expect(message).not.toBeNull();
      const { ways, withheld } = waysOf(message, shop, stamp, 'imap');
      // And without a server that stamps the mailbox's mail, the same line confirms nothing.
      expect(waysOf(message, shop, null, 'imap')).toEqual({ ways: [], withheld: 'not_confirmed' });
      expect(withheld).toBeNull();
      expect(ways).toEqual([
        { kind: 'link', url: 'https://shop.example/u/2', host: 'shop.example' },
        expect.objectContaining({ kind: 'mail', address: 'leave@shop.example' }),
      ]);

      // The person deletes that mail in the old mailbox.
      await withImapTestClient(OLD, async (client) => {
        const lock = await client.getMailboxLock(inbox.path);
        try {
          // The reference names the message by the folder's own numbering: `imap:‹numbering›:‹uid›:‹folder›`.
          const uid = /^imap:\d+:(\d+):/.exec(shop.lastRef!)?.[1];
          if (uid === undefined) throw new Error('the reference has another form');
          if (!(await client.messageDelete(uid, { uid: true }))) throw new Error('the server refused to delete the seeded mail');
        } finally {
          lock.release();
        }
      });
      const gone = await source.readHeaderLinesOf(shop.lastRef!, HEADER_LINES_READ);
      expect(gone).toBeNull();
      expect(waysOf(gone, shop, stamp, 'imap')).toEqual({ ways: [], withheld: 'message_gone' });
    });
  });
}
