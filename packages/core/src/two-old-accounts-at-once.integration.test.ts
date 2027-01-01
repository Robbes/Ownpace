// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO OLD ACCOUNTS WITH THE SAME MAIL, COPIED INTO ONE NEW ACCOUNT AT THE SAME TIME, at real mail servers
 * (0092 T38, 2027-01-01).
 *
 * `two-old-accounts-at-once.unit.test.ts` holds the passes to a server made for it. Whether a letter that one connection
 * put in a folder is seen by another that has the folder open is the server's own affair: it tells of new mail when it
 * sees fit (RFC 3501 §7.3.1). So two passes write here at the same time to Stalwart, over JMAP and over IMAP, and to
 * Dovecot, and every letter is there once. Some of them are in a folder that the new account has not got, and that both
 * passes come to make. Some have their Message-ID on a line of its own, as Microsoft 365 writes its long ones. And some lie
 * in another folder in each, as a mail does that somebody wrote from their first address to their second: those are there twice.
 * Then the check before the switch reads back every letter for each of the two accounts (T41).
 *
 * The old accounts are in memory: nothing here is about them.
 *
 * UUID family: `00920038-e29b-41d4-a716-4466554438XX`, built from a prefix.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type TargetReindexer, type TargetWriter } from '@openmig/shared';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { startDovecotWithDots, type DovecotWithDots } from '../../testing/src/dovecot-with-dots.ts';
import { purgeAllMailboxes, withImapTestClient, type ImapTestClientConfig } from '../../testing/src/imap-test-client.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, verificationReaderOf } from './__testing__/memory.ts';
import { runShadowPass } from './reconcile.ts';
import { createRealVerificationDeps } from './verification-implementations.ts';
import { runVerification } from './verification.ts';

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!IMAP_HOST || !JMAP_URL) {
  console.warn('[two-old-accounts-at-once] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('two old accounts at once (Stalwart, Dovecot)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00920038-e29b-41d4-a716-4466554438';
  const TENANT = asTenantId(`${P}01`);
  const OLD = [asMappingId(`${P}02`), asMappingId(`${P}03`)];
  const STALWART: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'target@dev.local', password: 'target_password' };

  let dovecot: DovecotWithDots | undefined;
  const atDovecot = (): ImapTestClientConfig => dovecot!.account('at-once@dots.test');

  beforeAll(async () => {
    dovecot = await startDovecotWithDots();
  }, 180_000);
  afterAll(async () => {
    await dovecot?.stop();
  });

  /** What the account holds: each letter as its folder and its Message-ID, in the order of the alphabet. */
  const held = (at: ImapTestClientConfig): Promise<string[]> =>
    withImapTestClient(at, async (client) => {
      const all: string[] = [];
      for (const box of await client.list()) {
        if (box.flags.has('\\Noselect') || box.flags.has('\\NonExistent')) continue;
        // Dovecot's folders stand under INBOX, and have a dot where Stalwart's have a slash.
        const folder = box.path.replace(/^INBOX\./, '').split(box.delimiter).join('/');
        const lock = await client.getMailboxLock(box.path);
        try {
          for (const one of await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true })) all.push(`${folder} ${one.envelope?.messageId}`);
        } finally {
          lock.release();
        }
      }
      return all.sort();
    });

  const overImap = (at: ImapTestClientConfig) => {
    const target = new ImapFlowDavMailTarget({ host: at.host, port: at.port, tls: at.tls ?? true, username: at.user, password: at.password, rejectUnauthorized: false });
    return { target, done: () => target.disconnect() };
  };
  const NEW_ACCOUNTS: ReadonlyArray<readonly [string, () => ImapTestClientConfig, () => { target: TargetWriter; done: () => Promise<void> }]> = [
    ['Stalwart, over JMAP', () => STALWART, () => ({ target: new JmapTargetWriter({ baseUrl: JMAP_URL, username: STALWART.user, password: STALWART.password }), done: () => Promise.resolve() })],
    ['Stalwart, over IMAP', () => STALWART, () => overImap(STALWART)],
    ['Dovecot, over IMAP', atDovecot, () => overImap(atDovecot())],
  ];

  describe.each(NEW_ACCOUNTS)('two old accounts at once: %s', (name, at, write) => {
    it('has every letter once', { timeout: 120_000 }, async () => {
      await withImapTestClient(at(), purgeAllMailboxes);
      const SHARED = 40;
      const FOLDER = `${name.replace(/\W+/g, ' ')}/Administratie`;
      const ledger = new MemoryLedger();
      for (const [n, id] of OLD.entries()) ledger.accountsOf.set(id, { from: `old-${n}`, to: 'new' });
      const all = new Set<string>();
      const begun = OLD.map(() => {
        let now!: () => void;
        return { at: new Promise<void>((resolve) => (now = resolve)), now: () => now() };
      });
      let waited = 0;
      const passes = OLD.map(async (mappingId, n) => {
        const source = new MemorySource();
        const add = (folderPath: string, id: string, gap = ' '): void => {
          all.add(`${folderPath} <${id}@at-once.test>`);
          source.add({ folderPath, messageId: `<${id}@at-once.test>`, rfc822: `Received: from a by mx${n}.at-once.test; Tue, 01 Dec 2026 10:00:00 +0000\r\nMessage-ID:${gap}<${id}@at-once.test>\r\nDate: Tue, 01 Dec 2026 10:00:00 +0000\r\nSubject: ${id}\r\n\r\n${id}\r\n` });
        };
        for (let i = 0; i < SHARED; i += 1) {
          add(i < 10 ? FOLDER : 'INBOX', `both-${i}`, i % 4 === 0 ? '\r\n ' : ' ');
          if (i % 8 === n) add('INBOX', `own-${n}-${i}`);
        }
        // Each comes in while the other pass writes: last, and not before that one has read what the account holds. A server that
        // took 0.8 s to make a folder held one pass up until the other was done, and then it is the open case of T40.
        for (let i = 0; i < 8; i += 1) add(n === 0 ? `${FOLDER}/To my other address` : 'INBOX', `from-one-to-the-other-${i}`);
        const { target, done } = write();
        const upsertEmail = target.upsertEmail.bind(target);
        target.upsertEmail = async (...args) => {
          if (/^Message-ID:\s+<from-one-to-the-other-/m.test(new TextDecoder().decode(args[1].rfc822))) {
            waited += 1;
            await begun[1 - n]!.at;
          }
          const landed = await upsertEmail(...args);
          begun[n]!.now();
          return landed;
        };
        try {
          return await runShadowPass({ tenantId: TENANT, mappingId, source, target, ledger, cursors: new MemoryCursorStore(), concurrency: 4, sourceIsAuthorityOnExistence: true, stillTheAuthority: () => Promise.resolve(true) });
        } finally {
          await done();
        }
      });
      const [one, other] = await Promise.all(passes);
      // Once none of them did, for the letters had got a line above their Message-ID.
      expect(waited, 'letters that waited for the other pass').toBe(16);
      expect(await held(at())).toEqual([...all].sort());
      // Each letter of both was brought by one of the two, and the other found it there.
      expect(one!.created + other!.created).toBe(all.size);
      expect(one!.adopted + other!.adopted).toBe(SHARED);

      // And each can switch over (T41): held to the bytes of its own copies, and not to those of the other one's.
      const config = { checksumSamplePercentage: 100, minSampleSize: 1, maxSampleSize: 1_000, requiredMatchPercentage: 1, maxDiscrepancyPercentage: 0 };
      const types = { verifyMail: true, verifyCalendar: false, verifyContacts: false, verifyFiles: false, verifyTasks: false };
      let found = 0;
      for (const mappingId of OLD) {
        const { target, done } = write();
        try {
          const { mail, canProceedToCutover } = await runVerification(
            createRealVerificationDeps({
              tenantId: TENANT,
              mappingId,
              config: { ...config, ...types },
              verificationReader: verificationReaderOf(ledger),
              targetReindexers: { mail: target as unknown as TargetReindexer },
            }),
          );
          expect(mail).toMatchObject({ missingOnTarget: 0, checksumMismatches: 0, checksumUnavailable: mail.cameAlong ?? 0 });
          expect(canProceedToCutover).toBe(true);
          found += mail.cameAlong ?? 0;
        } finally {
          await done();
        }
      }
      expect(found).toBe(SHARED);
    });
  });

  describe.each(NEW_ACCOUNTS.slice(1))('a folder that is open while mail comes in: %s', (name, at) => {
    it('shows it once the server was asked for news', { timeout: 60_000 }, async () => {
      await withImapTestClient(at(), purgeAllMailboxes);
      const letter = (n: number): Buffer => Buffer.from(`Message-ID: <${n}@news.test>\r\nSubject: ${n}\r\n\r\n${n}\r\n`);
      await withImapTestClient(at(), async (client) => {
        await client.append('INBOX', letter(1), []);
        const lock = await client.getMailboxLock('INBOX');
        try {
          const newer = async (than: number): Promise<number> => (await client.fetchAll(`${than + 1}:*`, { uid: true, envelope: true }, { uid: true })).filter((one) => one.uid > than).length;
          const [first] = await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true });
          await withImapTestClient(at(), async (other) => void (await other.append('INBOX', letter(2), [])));
          const atOnce = await newer(first!.uid);
          await client.noop();
          const asked = await newer(first!.uid);
          process.stderr.write(`[two-old-accounts-at-once] ${name}: new mail of another connection is seen by the next FETCH: ${atOnce === 1}; after NOOP: ${asked === 1}\n`);
          expect(asked).toBe(1);
        } finally {
          lock.release();
        }
      });
    });
  });
}
