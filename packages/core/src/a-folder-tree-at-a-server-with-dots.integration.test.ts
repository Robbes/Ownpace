// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FOLDER TREE BETWEEN A SERVER WITH DOTS AND ONE WITH SLASHES, at two real mail
 * servers (0092 T7, 2026-12-31).
 *
 * At a server that separates with a dot and keeps every folder under `INBOX.`, a
 * folder *2024* in a folder *Werk* is `INBOX.Werk.2024`. As the old account it gave
 * a new one folders by that name. As the new account it refused `Werk/2024`, and the
 * mail in it stayed behind on every pass. The unit cases
 * (`a-server-that-separates-with-a-dot.unit.test.ts`) hold each rule against a
 * made-up server. Here Dovecot and Stalwart say whether those rules are right:
 *
 *  1. from Dovecot to Stalwart, over JMAP and over IMAP, and from Stalwart to
 *     Dovecot: each mail is in the folder of the same name at the same place, read
 *     back by the test's own client;
 *  2. the next pass has nothing to do, and makes no second folder;
 *  3. a mail deleted in the old account goes from the folder it was put in, on its
 *     owner's word, and no other one does;
 *  4. sent mail is in the new account's own folder for it, whatever each server calls
 *     that (T10): *Sent* at the one, *Sent Items* at the other. And a folder that lies
 *     in it goes with it.
 *
 * UUID family: `00920002-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, naturalKeyHash, type TargetWriter } from '@openmig/shared';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import { ImapFlowSource, imapRefusalDetail } from '../../connectors/src/imapflow-source.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { startDovecotWithDots, type DovecotWithDots } from '../../testing/src/dovecot-with-dots.ts';
import { listMailboxPaths, purgeAllMailboxes, seedMailbox, withImapTestClient, type ImapTestClientConfig } from '../../testing/src/imap-test-client.ts';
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
const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!IMAP_HOST || !JMAP_URL) {
  console.warn('[a-folder-tree-at-a-server-with-dots] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('a folder tree between a server with dots and one with slashes (Dovecot, Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00920002-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);

  const SLASHES: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'source@dev.local', password: 'source_password' };
  const SLASHES_NEW: ImapTestClientConfig = { ...SLASHES, user: 'target@dev.local', password: 'target_password' };

  /** One folder above them all, of this run's own, so that everything can be taken back by it. */
  const RUN = `${process.pid}-${Math.floor(Math.random() * 1e6)}`;
  const ROOT = `Punten-${RUN}`;
  /** Each folder by the names from the root down. The names hold no dot: at a server with dots none can. */
  const FOLDERS: ReadonlyArray<readonly string[]> = [
    [ROOT],
    [ROOT, 'Werk'],
    [ROOT, 'Werk', '2024'],
    [ROOT, 'Reizen & vakantie', 'Île d’Oléron'],
  ];
  const mailIn = (names: readonly string[]) => {
    const at = FOLDERS.indexOf(names);
    return { messageId: `<${ROOT}-${at}@dots.test>`, subject: `mail ${at}`, body: `In ${names.join(' > ')}` };
  };
  /** Where a folder is at each server, in the server's own words. */
  const withDots = (names: readonly string[]): string => `INBOX.${names.join('.')}`;
  const withSlashes = (names: readonly string[]): string => names.join('/');

  /** The subjects in every folder under this run's root, by the server's own name for it. */
  const tree = (at: ImapTestClientConfig): Promise<Record<string, string[]>> =>
    withImapTestClient(at, async (client) => {
      const held: Record<string, string[]> = {};
      // A name that only leads to others is no folder, and cannot be opened: Dovecot lists one
      // for *Reizen & vakantie*, which nobody made. Stalwart makes it with the folder in it.
      const folders = (await client.list()).filter((box) => box.path.includes(ROOT) && !box.flags.has('\\Noselect'));
      for (const { path } of folders) {
        const lock = await client.getMailboxLock(path);
        try {
          const all = await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true });
          if (all.length > 0) held[path] = all.map((m) => m.envelope?.subject ?? '');
        } finally {
          lock.release();
        }
      }
      return held;
    });
  /** The tree as it should be, in one server's words. A folder without a mail of its own is left out. */
  const whole = (inItsWords: (names: readonly string[]) => string): Record<string, string[]> =>
    Object.fromEntries(FOLDERS.map((names) => [inItsWords(names), [mailIn(names).subject]]));

  /** The folder that the server marks as the one for sent mail, by its own name. */
  const sentAt = (at: ImapTestClientConfig): Promise<string> =>
    withImapTestClient(at, async (client) => {
      const marked = (await client.list()).filter((box) => box.flags.has('\\Sent'));
      expect(marked.map((box) => box.path), 'one folder for sent mail').toHaveLength(1);
      return marked[0]!.path;
    });

  const withoutOurs = (at: ImapTestClientConfig): Promise<void> =>
    withImapTestClient(at, async (client) => {
      const ours = (await listMailboxPaths(client)).filter((p) => p.includes(ROOT)).sort((a, b) => b.length - a.length);
      for (const path of ours) {
        await client.mailboxDelete(path).catch((err: unknown) => {
          if (imapRefusalDetail(err) === undefined) throw err;
        });
      }
    });

  describe('a folder tree between a server with dots and one with slashes (Dovecot, Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);
    let dovecot: DovecotWithDots;
    let dots: ImapTestClientConfig;

    beforeAll(async () => {
      dovecot = await startDovecotWithDots();
      dots = dovecot.account(`old-${RUN}@dots.test`);
      for (const at of [SLASHES, SLASHES_NEW]) await withImapTestClient(at, purgeAllMailboxes);
      await dovecot.prepare(async () => {
        for (const [at, inItsWords] of [[dots, withDots], [SLASHES, withSlashes]] as const) {
          await withImapTestClient(at, async (client) => {
            for (const names of FOLDERS) {
              await client.mailboxCreate([...names]);
              await seedMailbox(client, [mailIn(names)], inItsWords(names));
            }
          });
          // Each server calls its folders what this test says it does.
          expect(await tree(at)).toEqual(whole(inItsWords));
        }
      });
    }, 300_000);

    beforeEach(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'imap' }, target: { kind: 'imap' } });
      await withoutOurs(SLASHES_NEW);
      await withImapTestClient(SLASHES_NEW, purgeAllMailboxes);
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      for (const at of [SLASHES, SLASHES_NEW]) {
        await withoutOurs(at);
        await withImapTestClient(at, purgeAllMailboxes);
      }
      await dovecot?.stop();
    }, 120_000);

    const source = (at: ImapTestClientConfig) =>
      new ImapFlowSource({
        host: at.host,
        port: at.port,
        tls: at.tls ?? true,
        auth: { user: at.user, password: at.password },
        authType: 'LOGIN',
        rejectUnauthorized: false,
      });
    const overImap = (at: ImapTestClientConfig) => {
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
    const overJmap = (at: ImapTestClientConfig) => ({
      target: new JmapTargetWriter({ baseUrl: JMAP_URL, username: at.user, password: at.password }),
      close: async () => {},
    });

    it.each<
      [
        string,
        {
          readonly from: () => ImapTestClientConfig;
          readonly to: () => ImapTestClientConfig;
          readonly end: (at: ImapTestClientConfig) => { readonly target: TargetWriter; readonly close: () => Promise<void> };
          readonly before: (names: readonly string[]) => string;
          readonly after: (names: readonly string[]) => string;
        },
      ]
    >([
      ['from the one with dots, over JMAP', { from: () => dots, to: () => SLASHES_NEW, end: overJmap, before: withDots, after: withSlashes }],
      ['from the one with dots, over IMAP', { from: () => dots, to: () => SLASHES_NEW, end: overImap, before: withDots, after: withSlashes }],
      [
        'to the one with dots',
        { from: () => SLASHES, to: () => dovecot.account(`new-${RUN}@dots.test`), end: overImap, before: withSlashes, after: withDots },
      ],
      [
        'between two with dots',
        { from: () => dots, to: () => dovecot.account(`next-${RUN}@dots.test`), end: overImap, before: withDots, after: withDots },
      ],
    ])('keeps its shape %s, on the next pass and when a mail goes', async (_way, { from, to, end, before, after }) => {
      const at = to();
      const using = async <T>(run: (target: TargetWriter) => Promise<T>): Promise<T> => {
        const { target, close } = end(at);
        try {
          return await run(target);
        } finally {
          await close();
        }
      };
      const pass = () =>
        using((target) =>
          runShadowPass({
            tenantId: TENANT,
            mappingId: MAPPING,
            ledger,
            cursors,
            source: source(from()),
            target,
            sourceIsAuthorityOnExistence: true,
            stillTheAuthority: async () => true,
          }),
        );

      const first = await pass();
      expect(first.unreadCollections ?? []).toEqual([]);
      expect(await tree(at)).toEqual(whole(after));

      const next = await pass();
      expect(next.created).toBe(0);
      expect(await tree(at)).toEqual(whole(after));

      // Deleted in the old account, and its owner says that it goes from the new one too.
      const gone = FOLDERS[2]!;
      const key = naturalKeyHash(mailIn(gone).messageId);
      expect(await ledger.find(TENANT, MAPPING, 'email', key)).toMatchObject({ collection: before(gone), status: 'copied' });
      expect(await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', key)).toBe(true);
      const outcome = await using((target) =>
        applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger, target, stillTheAuthority: async () => true }, key),
      );
      expect(outcome).toMatchObject({ ok: true });
      const left = whole(after);
      delete left[after(gone)];
      expect(await tree(at)).toEqual(left);
    }, 240_000);

    it.each<[string, () => ImapTestClientConfig, () => ImapTestClientConfig, typeof overImap | typeof overJmap]>([
      ['from the one with dots, over JMAP', () => dovecot.account(`sent-jmap-${RUN}@dots.test`), () => SLASHES_NEW, overJmap],
      ['from the one with dots, over IMAP', () => dovecot.account(`sent-imap-${RUN}@dots.test`), () => SLASHES_NEW, overImap],
      ['to the one with dots', () => SLASHES, () => dovecot.account(`sent-new-${RUN}@dots.test`), overImap],
    ])("puts sent mail in the new account's own folder for it, and a folder in it with it, %s", async (way, from, to, end) => {
      const [old, at] = [from(), to()];
      const theirs = await sentAt(old);
      const ours = await sentAt(at);
      expect(ours).not.toBe(theirs);
      // Letters of this way alone: two of them go into one account, with one ledger.
      const letter = (which: string) => ({
        messageId: `<${`${ROOT} ${which} ${way}`.replace(/\W+/g, '-')}@dots.test>`,
        subject: `${which} ${way}`,
        body: 'Hello.',
      });
      const older = (folder: string): string => `${folder}${folder.startsWith('INBOX.') ? '.' : '/'}${ROOT}-2023`;
      await withImapTestClient(old, async (client) => {
        await seedMailbox(client, [letter('sent')], theirs);
        await client.mailboxCreate(older(theirs));
        await seedMailbox(client, [letter('sent in 2023')], older(theirs));
      });
      const { target, close } = end(at);
      try {
        await runShadowPass({
          tenantId: TENANT,
          mappingId: MAPPING,
          ledger,
          // No cursors: a folder of this name was read before, in another account.
          source: source(old),
          target,
          sourceIsAuthorityOnExistence: true,
          stillTheAuthority: async () => true,
        });
      } finally {
        await close();
      }
      const subjects = (folder: string) =>
        withImapTestClient(at, async (client) => {
          const lock = await client.getMailboxLock(folder);
          try {
            return (await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true })).map((m) => m.envelope?.subject);
          } finally {
            lock.release();
          }
        });
      expect(await subjects(ours)).toContain(`sent ${way}`);
      expect(await subjects(older(ours))).toContain(`sent in 2023 ${way}`);
      // And no second folder beside it, by the old account's name for it.
      const name = theirs.split(/[./]/).at(-1)!;
      expect((await withImapTestClient(at, listMailboxPaths)).filter((path) => path.split(/[./]/).includes(name))).toEqual([]);
    }, 240_000);
  });
}
