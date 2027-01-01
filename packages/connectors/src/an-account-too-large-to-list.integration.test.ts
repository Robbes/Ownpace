// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ACCOUNT THAT IS TOO LARGE TO LIST, at a real Stalwart (0092 T42, 2027-01-01).
 *
 * `an-account-too-large-to-list.unit.test.ts` says what is asked of such an account. Whether a real server answers it is its own
 * affair: out of the box a Stalwart does not index the headers, and a search for one gives an empty list, without a word. So
 * letters of several days are put there, over JMAP and by somebody else over IMAP, and another writer, for which six letters are too
 * many to list, finds every one of them.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { purgeAllMailboxes, withImapTestClient, type ImapTestClientConfig } from '../../testing/src/imap-test-client.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!IMAP_HOST || !JMAP_URL) {
  console.warn('[too-large-to-list] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('an account too large to list (Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const AT: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'target@dev.local', password: 'target_password' };
  const RUN = `${process.pid}-${Date.now()}`;
  const writer = () => new JmapTargetWriter({ baseUrl: JMAP_URL, username: AT.user, password: AT.password, listsUpTo: 2 });
  const id = (name: string): string => `<${name}.${RUN}@too-large.test>`;
  const bytes = (name: string): string => `Message-ID: ${id(name)}\r\nFrom: Noor <noor@dev.local>\r\nSubject: ${name}\r\n\r\n${name}\r\n`;
  const letter = (name: string, receivedAt: string): RawMessage => ({ rfc822: new TextEncoder().encode(bytes(name)), item: { receivedAt } }) as RawMessage;
  /** One of each of five days, the last a second before midnight. */
  const OURS = Array.from({ length: 5 }, (_, i) => [`ours-${i}`, `2026-03-0${i + 1}T${i === 4 ? '23:59:59' : `1${i}:20:30`}Z`] as const);

  beforeAll(async () => withImapTestClient(AT, purgeAllMailboxes), 60_000);
  afterAll(async () => withImapTestClient(AT, purgeAllMailboxes), 60_000);

  describe('an account that is too large to list', () => {
    it('has every letter found that is there, and no other', { timeout: 120_000 }, async () => {
      const first = writer();
      const inbox = await first.ensureMailbox({ path: 'INBOX', specialUse: 'inbox' });
      const sent = await first.ensureMailbox({ path: 'Sent', specialUse: 'sent' });
      for (const [name, at] of OURS) expect(await first.upsertEmail(inbox, letter(name, at), [])).toMatchObject({ created: true });
      // The same letter in somebody's other account came twenty minutes later, past midnight.
      await withImapTestClient(AT, async (client) => void (await client.append('INBOX', Buffer.from(bytes('theirs')), [], new Date('2026-03-06T00:10:00Z'))));

      const anew = writer();
      for (const [name, at] of [...OURS, ['theirs', '2026-03-05T23:50:00Z'] as const]) {
        expect(await anew.upsertEmail(inbox, letter(name, at), []), name).toMatchObject({ created: false, adopted: true });
        // Where another folder is to have a copy of its own, that one does not count (T13).
        expect(await writer().upsertEmail(sent, letter(name, at), [], { ownCopyHere: true }), name).toMatchObject({ created: true });
      }
      expect(await anew.upsertEmail(inbox, letter('new', '2026-03-03T12:00:00Z'), [])).toMatchObject({ created: true });
      process.stderr.write(`[too-large-to-list] a search for its Message-ID finds it: ${(await anew.findByNaturalKey(inbox, id('ours-0'))) !== undefined}\n`);

      const held = await withImapTestClient(AT, async (client) => {
        const lock = await client.getMailboxLock('INBOX');
        try {
          return (await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true })).map(({ envelope }) => envelope?.subject).sort();
        } finally {
          lock.release();
        }
      });
      expect(held).toEqual([...OURS.map(([name]) => name), 'theirs', 'new'].sort());
    });
  });
}
