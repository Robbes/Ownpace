// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * SEVERAL EMAILS UNDER ONE MESSAGE-ID, AT TWO REAL MAIL SERVERS (0092 T17, 2027-01-01).
 *
 * A scanner can give every scan the same Message-ID. Of three scans in one folder the first arrived, and nobody was told of the
 * others. Now their date tells them apart. `several-letters-under-one-id.unit.test.ts` holds the pass to mailboxes made
 * for it. What a real server does with a second email under an id that it has is its own affair: it may take it, refuse
 * it, or answer a search for the id with either of the two. And it has to say the date of each as the email itself does.
 *
 * So a person's weeks go from Dovecot to Stalwart, over JMAP and over IMAP, and from Stalwart to Dovecot: scans in the inbox and
 * filed, one of them in both, one read, one that comes later, one after the other thrown away, and one that is there twice. After each
 * step the new account holds what the old one does, folder by folder, a pass that knows nothing of the ones before
 * it copies nothing again, and the check that ends a migration finds each email and nothing extra.
 *
 * UUID family: `00920017-e29b-41d4-a716-4466554417XX`, built from a prefix.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type TargetReindexer, type TargetRemover, type TargetWriter } from '@openmig/shared';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import { ImapFlowSource } from '../../connectors/src/imapflow-source.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { createLedgerVerificationReader } from '../../ledger/src/verification-queries.ts';
import { startDovecotWithDots, type DovecotWithDots } from '../../testing/src/dovecot-with-dots.ts';
import { purgeAllMailboxes, withImapTestClient, type ImapTestClientConfig } from '../../testing/src/imap-test-client.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { applyDeletion } from './apply-deletion.ts';
import { runShadowPass } from './reconcile.ts';
import { createRealVerificationDeps } from './verification-implementations.ts';
import { runVerification } from './verification.ts';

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
  console.warn('[several-emails-under-one-id] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('several emails under one Message-ID (Dovecot, Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00920017-e29b-41d4-a716-4466554417';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);
  const RUN = `${process.pid}-${Math.floor(Math.random() * 1e6)}`;

  const STALWART: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'source@dev.local', password: 'source_password' };
  const STALWART_NEW: ImapTestClientConfig = { ...STALWART, user: 'target@dev.local', password: 'target_password' };
  const FILED = 'Administratie';

  /** Each was sent at a second of its own. */
  const letter = (id: string, subject: string, second = 0): Buffer =>
    Buffer.from(
      [
        `Message-ID: <${id}@one-id.dev.local>`,
        `Date: Tue, 01 Dec 2026 10:00:0${second} +0000`,
        'From: Scanner <scanner@dev.local>',
        'To: Jan <jan@dev.local>',
        `Subject: ${subject}`,
        '',
        `This is ${subject}.`,
        '',
      ].join('\r\n'),
      'utf8',
    );
  const scan = (n: number): Buffer => letter('scan', `scan ${n}`, n);

  /** What the person does in the old account. */
  const put = (at: ImapTestClientConfig, folder: string, ...letters: Buffer[]): Promise<void> =>
    withImapTestClient(at, async (client) => {
      if (folder !== 'INBOX') await client.mailboxCreate(folder);
      for (const one of letters) await client.append(folder, one, [], new Date('2026-12-01T10:00:00Z'));
    });
  const inFolder = <T>(at: ImapTestClientConfig, folder: string, subject: string, act: (uid: string, client: Parameters<Parameters<typeof withImapTestClient>[1]>[0]) => Promise<T>) =>
    withImapTestClient(at, async (client) => {
      const lock = await client.getMailboxLock(folder);
      try {
        const messages = await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true });
        const uid = messages.find((one) => one.envelope?.subject === subject)?.uid;
        if (uid === undefined) throw new Error(`${subject} is not in ${folder}`);
        return await act(String(uid), client);
      } finally {
        lock.release();
      }
    });
  /** The path of an account's bin, by the server's own word (RFC 6154). Made where there is none yet. */
  const binOf = (at: ImapTestClientConfig): Promise<string> =>
    withImapTestClient(at, async (client) => {
      const marked = async () => (await client.list()).find((box) => box.specialUse === '\\Trash')?.path;
      const there = await marked();
      if (there !== undefined) return there;
      await client.mailboxCreate('Trash');
      const bin = await marked();
      if (bin === undefined) throw new Error(`${at.user} has no bin`);
      return bin;
    });

  /** What an account holds, bin aside: each letter as its folder and subject, starred with a `*` where it was read. */
  const held = (at: ImapTestClientConfig): Promise<string[]> =>
    withImapTestClient(at, async (client) => {
      const all: string[] = [];
      for (const box of await client.list()) {
        if (box.flags.has('\\Noselect') || box.flags.has('\\NonExistent') || box.specialUse === '\\Trash') continue;
        const lock = await client.getMailboxLock(box.path);
        try {
          for (const one of await client.fetchAll('1:*', { uid: true, envelope: true, flags: true }, { uid: true })) {
            // Dovecot's folders stand under INBOX with a dot, Stalwart's do not.
            all.push(`${box.path.replace(/^INBOX\./, '')}: ${one.envelope?.subject}${one.flags?.has('\\Seen') ? ' *' : ''}`);
          }
        } finally {
          lock.release();
        }
      }
      return all.sort();
    });

  type End = TargetWriter & TargetReindexer & TargetRemover;

  describe('several emails under one Message-ID (Dovecot, Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);
    let dovecot: DovecotWithDots;
    /** Any name is an account at that Dovecot, so every test has one of its own. */
    let turn = 0;
    const atDovecot = () => dovecot.account(`one-id-${turn}-${RUN}@dots.test`);

    beforeAll(async () => {
      dovecot = await startDovecotWithDots();
    }, 300_000);
    beforeEach(async () => {
      turn += 1;
      await seedMigration(db.$pool, P, { source: { kind: 'imap' }, target: { kind: 'imap' } });
      for (const at of [STALWART, STALWART_NEW]) await withImapTestClient(at, purgeAllMailboxes);
    }, 120_000);
    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      for (const at of [STALWART, STALWART_NEW]) await withImapTestClient(at, purgeAllMailboxes);
      await dovecot?.stop();
    }, 120_000);

    const overImap = (at: ImapTestClientConfig): { target: End; close: () => Promise<void> } => {
      const target = new ImapFlowDavMailTarget({
        host: at.host,
        port: at.port,
        tls: at.tls ?? true,
        username: at.user,
        password: at.password,
        rejectUnauthorized: false,
      });
      return { target, close: () => target.disconnect() };
    };
    const overJmap = (at: ImapTestClientConfig): { target: End; close: () => Promise<void> } => ({
      target: new JmapTargetWriter({ baseUrl: JMAP_URL, username: at.user, password: at.password }),
      close: async () => {},
    });

    describe.each([
      ['from Dovecot to Stalwart, over JMAP', atDovecot, () => STALWART_NEW, overJmap],
      ['from Dovecot to Stalwart, over IMAP', atDovecot, () => STALWART_NEW, overImap],
      ['from Stalwart to Dovecot', () => STALWART, atDovecot, overImap],
    ] as const)('%s', (_way, from, to, end) => {
      const using = async <T>(run: (target: End) => Promise<T>): Promise<T> => {
        const { target, close } = end(to());
        try {
          return await run(target);
        } finally {
          await close();
        }
      };
      const said = { tenantId: TENANT, mappingId: MAPPING, ledger, stillTheAuthority: async () => true };
      const pass = () =>
        using((target) =>
          runShadowPass({
            ...said,
            cursors,
            source: new ImapFlowSource({
              host: from().host,
              port: from().port,
              tls: from().tls ?? true,
              auth: { user: from().user, password: from().password },
              authType: 'LOGIN',
              rejectUnauthorized: false,
            }),
            target,
            sourceIsAuthorityOnExistence: true,
          }),
        );
      const nothingFailed = async () => expect((await ledger.listFailures(TENANT, MAPPING)).map((f) => f.lastError)).toEqual([]);
      const offered = async () => (await ledger.listDeletions(TENANT, MAPPING, 'email')).filter((d) => !d.acknowledgedAt);
      const theyAreTheSame = async (after: string) => expect(await held(to()), after).toEqual(await held(from()));

      it('each arrives, and what happens to one of them happens to its own copy', async () => {
        const old = from();
        await put(old, 'INBOX', scan(1), scan(2), scan(3), letter('lunch', 'lunch on Friday'));
        await put(old, FILED, scan(4), scan(1));

        expect(await pass()).toMatchObject({ created: 6, adopted: 0 });
        await nothingFailed();
        await theyAreTheSame('the first pass');
        expect(await pass(), 'and the next one has nothing to do').toMatchObject({ created: 0, adopted: 0, moved: 0 });

        await inFolder(old, 'INBOX', 'scan 2', (uid, client) => client.messageFlagsAdd(uid, ['\\Seen'], { uid: true }));
        await pass();
        await theyAreTheSame('one was read');

        await put(old, 'INBOX', scan(5));
        expect(await pass(), 'one that comes later').toMatchObject({ created: 1, adopted: 0 });
        await theyAreTheSame('one came later');

        // A pass that knows nothing of the ones before it: the new account says what it holds.
        await db.$pool.query('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
        await cursors.clear(TENANT, MAPPING);
        expect(await pass()).toMatchObject({ created: 0, adopted: 7 });
        await theyAreTheSame('the ledger was lost');
        expect(await pass()).toMatchObject({ created: 0, adopted: 0 });
        // As copies of ours again, which is what a press may remove.
        await db.$pool.query(`UPDATE item SET status = 'copied' WHERE tenant_id = $1`, [TENANT]);

        // Each is asked about as it is thrown away, and none that is still there: also where the same one lies in another
        // folder as well. A press takes that copy alone.
        const bin = await binOf(old);
        for (const [folder, subject] of [['INBOX', 'scan 3'], ['INBOX', 'scan 1'], [FILED, 'scan 4'], ['INBOX', 'scan 2']] as const) {
          await inFolder(old, folder, subject, (uid, client) => client.messageMove(uid, bin, { uid: true }));
          await pass();
          const gone = await offered();
          expect(gone.map(({ collection }) => collection.replace(/^INBOX\./, '')), `${subject} was thrown away`).toEqual([folder]);
          expect(await using((target) => applyDeletion({ ...said, domain: 'email', target }, gone[0]!.naturalKeyHash))).toMatchObject({ ok: true });
          await theyAreTheSame(`${subject} was thrown away, and its copy too`);
        }
        expect(await pass(), 'and none of them comes back').toMatchObject({ created: 0 });
        expect(await offered()).toEqual([]);

        await nothingFailed();
        const count = (await held(to())).length;
        const { mail } = await using((target) =>
          runVerification(
            createRealVerificationDeps({
              tenantId: TENANT,
              mappingId: MAPPING,
              config: {
                checksumSamplePercentage: 100,
                minSampleSize: count,
                maxSampleSize: 1000,
                requiredMatchPercentage: 1,
                maxDiscrepancyPercentage: 0,
                verifyMail: true,
                verifyCalendar: false,
                verifyContacts: false,
                verifyFiles: false,
                verifyTasks: false,
              },
              verificationReader: createLedgerVerificationReader({ connectionString: PG_CONNECTION_STRING }),
              targetReindexer: target,
            }),
          ),
        );
        // The four that were removed lie in the new account's bin, and the check lists that too: as what is
        // there and not in the old account. That is a remark, and says nothing against the copies.
        expect(mail).toMatchObject({ missingOnTarget: 0, checksumMismatches: 0, extraOnTarget: 4, status: 'WARN' });
      }, 300_000);

      it('the very same email twice in one folder has one copy, as it always had', async () => {
        await put(from(), 'INBOX', scan(6), scan(6));
        for (let i = 0; i < 3; i += 1) expect(await pass()).toMatchObject({ created: i === 0 ? 1 : 0 });
        await nothingFailed();
        expect(await held(to())).toEqual(['INBOX: scan 6']);
      }, 180_000);

      it('each copy says when its email was sent, as the email itself does', async () => {
        await put(from(), 'INBOX', scan(1), scan(2));
        await pass();
        const at = Date.UTC(2026, 11, 1, 10) / 1000;
        const listed = await using(async (target) => {
          const all: Array<number | undefined> = [];
          for await (const { sentAt } of target.listEntries()) all.push(sentAt);
          return all.sort();
        });
        expect(listed).toEqual([at + 1, at + 2]);

        // And asked about one copy, as a pass does for a row of an earlier release.
        const { rows } = await db.$pool.query<{ natural_key_hash: string }>('SELECT natural_key_hash FROM item WHERE tenant_id = $1', [TENANT]);
        const asked = await using(async (target) => {
          const all: Array<number | undefined> = [];
          for (const { natural_key_hash: key } of rows) {
            const row = (await ledger.find(TENANT, MAPPING, 'email', key))!;
            expect(row.sentAt, 'the row says it too').toBeDefined();
            all.push(await target.sentAtOfCopy!(row.targetCollection ?? row.collection!, row.targetId, row.targetVersion === undefined ? undefined : { expectedTargetVersion: row.targetVersion }));
          }
          return all.sort();
        });
        expect(asked).toEqual([at + 1, at + 2]);
      }, 180_000);
    });
  });
}
