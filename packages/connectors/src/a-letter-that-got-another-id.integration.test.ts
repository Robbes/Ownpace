// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LETTER THAT GOT ANOTHER ID, at a real Stalwart (0092 T39, 2027-01-01).
 *
 * A JMAP id of a letter holds as long as the letter does, one would think. Stalwart makes it of the conversation and the
 * letter. Two letters of the inbox can be two conversations to it until the answer between them comes in, from *Sent*, a folder
 * that is copied later. Then the two become one, and the letters of one of them get another id. The one that we wrote down
 * is nobody's from then on.
 *
 * So three letters of one conversation are written in that order here, the server is given the time to tie them together, and
 * the one that got another id is marked as read under the id it had, and asked to be removed under it. On a press it stays, and where its
 * migration starts over it goes (workplan 0190, 2027-01-02).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { purgeAllMailboxes, withImapTestClient, type ImapTestClientConfig } from '../../testing/src/imap-test-client.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!IMAP_HOST || !JMAP_URL) {
  console.warn('[another-id] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('a letter that got another id (Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const AT: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'target@dev.local', password: 'target_password' };
  const writer = () => new JmapTargetWriter({ baseUrl: JMAP_URL, username: AT.user, password: AT.password });
  const RUN = `${process.pid}-${Date.now()}`;
  const id = (n: number): string => `<${n}.${RUN}@another-id.test>`;
  const letter = (n: number, answers?: number): RawMessage =>
    ({
      rfc822: new TextEncoder().encode(
        [
          `Message-ID: ${id(n)}`,
          ...(answers === undefined ? [] : [`In-Reply-To: ${id(answers)}`, `References: ${id(answers)}`]),
          `Date: Tue, 0${n} Dec 2026 10:00:00 +0000`,
          'From: Noor <noor@dev.local>',
          'To: Sam <sam@dev.local>',
          `Subject: ${answers === undefined ? '' : 'Re: '}The plans ${RUN}`,
          '',
          `Letter ${n}`,
          '',
        ].join('\r\n'),
      ),
    }) as RawMessage;
  /** What an IMAP client sees of them: the folder, the letter's number, and whether it was read. */
  const seen = (): Promise<string[]> =>
    withImapTestClient(AT, async (client) => {
      const all: string[] = [];
      for (const box of await client.list()) {
        if (box.flags.has('\\Noselect')) continue;
        const lock = await client.getMailboxLock(box.path);
        try {
          for (const one of await client.fetchAll('1:*', { uid: true, envelope: true, flags: true }, { uid: true })) {
            const n = [1, 2, 3].find((which) => one.envelope?.messageId === id(which));
            if (n) all.push(`${box.specialUse === '\\Trash' ? 'bin' : box.path} ${n}${one.flags?.has('\\Seen') ? ' read' : ''}`);
          }
        } finally {
          lock.release();
        }
      }
      return all.sort();
    });

  beforeAll(async () => withImapTestClient(AT, purgeAllMailboxes), 60_000);
  afterAll(async () => withImapTestClient(AT, purgeAllMailboxes), 60_000);

  describe('a letter that got another id since it was copied', () => {
    it('is still the one that is marked as read, and is not called gone', { timeout: 120_000 }, async () => {
      const first = writer();
      const inbox = await first.ensureMailbox({ path: 'INBOX', specialUse: 'inbox' });
      const sent = await first.ensureMailbox({ path: 'Sent', specialUse: 'sent' });
      // Two letters that came in, of which the second answers one that is not there yet: two conversations.
      const was = new Map([
        [1, (await first.upsertEmail(inbox, letter(1), [])).targetId],
        [3, (await first.upsertEmail(inbox, letter(3, 2), [])).targetId],
      ]);
      // And the answer between the two.
      await first.upsertEmail(sent, letter(2, 1), ['$seen']);

      const now = new Map<number, string>();
      for (let i = 0; i < 60; i += 1) {
        for await (const one of writer().listEntries()) {
          for (const n of was.keys()) if (`<${one.naturalKey.replace(/[<>]/g, '')}>` === id(n)) now.set(n, one.targetId);
        }
        if ([...was].some(([n, before]) => now.get(n) !== before)) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      const changed = [...was].filter(([n, before]) => now.get(n) !== before);
      process.stderr.write(`[another-id] of two letters of one conversation ${changed.length} got another id\n`);
      expect(changed).toHaveLength(1);

      const [n, before] = changed[0]!;
      const other = n === 1 ? 3 : 1;
      const next = writer();
      // Out of the box a Stalwart does not index the headers, and answers a search for one with an empty list. So by its size.
      const ours = { naturalKey: id(n), sizeBytes: (n === 1 ? letter(1) : letter(3, 2)).rfc822.byteLength };
      // Without the letter's own id there is nothing to go by.
      expect(await next.updateKeywords(inbox, before, { add: ['$seen'], remove: [] })).toEqual({ outOfReach: true });
      expect(await next.updateKeywords(inbox, before, { add: ['$seen'], remove: [] }, ours)).toBeUndefined();
      const answer = (await seen()).find((one) => one.includes(' 2'))!;
      expect(await seen()).toEqual([`INBOX ${n} read`, `INBOX ${other}`, answer].sort());
      // A removal is by the id alone. An earlier press that was sent does not make it gone, and it is not removed either.
      expect(await next.removeItem(before, { ...ours, otherCopies: [], goneCounts: true })).toEqual({});
      expect(await seen()).toEqual([`INBOX ${n} read`, `INBOX ${other}`, answer].sort());
      // Because its migration starts over, it is found by what it is, and goes to the bin.
      const startsOver = { ...ours, otherCopies: [], sentAt: Date.UTC(2026, 11, n, 10) / 1000, collection: 'INBOX', folder: { path: 'INBOX', specialUse: 'inbox' }, comesAgain: true } as const;
      expect(await next.removeItem(before, { ...startsOver, sentAt: startsOver.sentAt + 60, onlyLook: true }), 'of another moment').toEqual({ gone: true });
      expect(await next.removeItem(before, { ...startsOver, onlyLook: true })).toEqual({ kind: 'binned', nowAs: now.get(n) });
      expect(await seen(), 'a look leaves it where it is').toEqual([`INBOX ${n} read`, `INBOX ${other}`, answer].sort());
      expect(await next.removeItem(before, { ...startsOver, goneCounts: true })).toEqual({ kind: 'binned', nowAs: now.get(n) });
      expect(await seen()).toEqual([`INBOX ${other}`, answer, `bin ${n} read`].sort());
      // And the one that kept its id goes under that one, as any other.
      expect(await next.removeItem(was.get(other)!, { naturalKey: id(other), otherCopies: [] })).toEqual({ kind: 'binned' });
      expect(await seen()).toEqual([answer, `bin ${n} read`, `bin ${other}`].sort());
    });
  });
}
