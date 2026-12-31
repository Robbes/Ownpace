// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * MAIL FOLDERS BY EVERY NAME PEOPLE GIVE THEM, at a real mail server
 * (0092 T7, 2026-12-31).
 *
 * People put folders in folders and call them what they like: *Reizen & vakantie*,
 * *Île d’Oléron*, *v1.2 concept*, *R&D*, *日本語*. On the wire an IMAP name with
 * anything but plain ASCII is written in modified UTF-7, in which an `&` begins an
 * escape and stands for itself only as `&-`. A name made on a Mac may hold its
 * accent as a letter of its own. Every test against the real server used folders
 * with plain names, one deep, or the ones the server makes.
 *
 * So this makes such a tree in the old account, a mail in each folder, and lets a
 * pass copy it, once over JMAP and once over IMAP. Each mail has to be in the folder
 * of the same name at the same place, read back over IMAP by the test's own client,
 * and the next pass has nothing to do and makes no second folder.
 *
 * UUID family: `00920001-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type TargetWriter } from '@openmig/shared';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import { ImapFlowSource, imapRefusalDetail } from '../../connectors/src/imapflow-source.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { listMailboxPaths, purgeAllMailboxes, seedMailbox, withImapTestClient, type ImapTestClientConfig } from '../../testing/src/imap-test-client.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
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
  console.warn('[mail-folders-by-every-name] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('mail folders by every name (Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00920001-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);

  const OLD: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'source@dev.local', password: 'source_password' };
  const NEW: ImapTestClientConfig = { ...OLD, user: 'target@dev.local', password: 'target_password' };

  /** One folder above them all, of this run's own, so that everything can be taken back by it. */
  const ROOT = `Mappen-${process.pid}-${Math.floor(Math.random() * 1e6)}`;
  /** Each folder by the names from the root down. */
  const FOLDERS: ReadonlyArray<readonly string[]> = [
    [ROOT],
    [ROOT, 'Reizen & vakantie'],
    [ROOT, 'Reizen & vakantie', '2024', 'Île d’Oléron'],
    [ROOT, 'R&D'],
    [ROOT, 'v1.2 concept'],
    [ROOT, 'Vragen? #2'],
    [ROOT, '日本語'],
    [ROOT, '[werk] (oud)'],
    [ROOT, "Anna's post"],
    [ROOT, 'a+b=c; d, e'],
    // As a Mac writes it: the letter, and then its accent.
    [ROOT, 'Cafe\u0301'],
  ];
  /** The server's separator, which the test asks for and does not assume. */
  let separator = '/';
  const pathOf = (names: readonly string[]): string => names.join(separator);
  const mailIn = (names: readonly string[]) => {
    const at = FOLDERS.indexOf(names);
    return { messageId: `<${ROOT}-${at}@folders.dev.local>`, subject: `mail ${at}`, body: `In ${names.join(' > ')}` };
  };

  /** Everything under this run's root, with the subjects each folder holds. */
  const tree = (at: ImapTestClientConfig): Promise<Record<string, string[]>> =>
    withImapTestClient(at, async (client) => {
      const held: Record<string, string[]> = {};
      for (const path of (await listMailboxPaths(client)).filter((p) => p.startsWith(ROOT))) {
        const lock = await client.getMailboxLock(path);
        try {
          held[path] = (await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true })).map((m) => m.envelope?.subject ?? '');
        } finally {
          lock.release();
        }
      }
      return held;
    });
  const whole = (): Record<string, string[]> => {
    const held: Record<string, string[]> = {};
    for (const names of FOLDERS) {
      // A folder above another is there too, whether or not it holds mail of its own.
      for (let depth = 1; depth <= names.length; depth += 1) held[pathOf(names.slice(0, depth))] ??= [];
      held[pathOf(names)] = [mailIn(names).subject];
    }
    return held;
  };

  /** The ones that a mail program which shows only the folders somebody is subscribed to leaves out. */
  const leftOutOfThunderbird = (at: ImapTestClientConfig): Promise<string[]> =>
    withImapTestClient(at, async (client) =>
      (await client.list()).filter((box) => box.path.startsWith(ROOT) && !box.subscribed).map((box) => box.path),
    );

  const withoutOurs = (at: ImapTestClientConfig): Promise<void> =>
    withImapTestClient(at, async (client) => {
      const ours = (await listMailboxPaths(client)).filter((p) => p.startsWith(ROOT)).sort((a, b) => b.length - a.length);
      for (const path of ours) {
        await client.mailboxDelete(path).catch((err: unknown) => {
          if (imapRefusalDetail(err) === undefined) throw err;
        });
      }
    });

  describe('mail folders by every name (Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);

    beforeAll(async () => {
      for (const at of [OLD, NEW]) await withImapTestClient(at, purgeAllMailboxes);
      await withImapTestClient(OLD, async (client) => {
        separator = (await client.list()).find((box) => box.delimiter)?.delimiter ?? '/';
        for (const names of FOLDERS) {
          await client.mailboxCreate([...names]);
          await seedMailbox(client, [mailIn(names)], pathOf(names));
        }
      });
      // What was made is what was meant, before anything is said of a copy of it.
      expect(await tree(OLD)).toEqual(whole());
    }, 120_000);

    beforeEach(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'imap' }, target: { kind: 'imap' } });
      await withoutOurs(NEW);
      await withImapTestClient(NEW, purgeAllMailboxes);
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      for (const at of [OLD, NEW]) {
        await withoutOurs(at);
        await withImapTestClient(at, purgeAllMailboxes);
      }
    }, 120_000);

    const source = () =>
      new ImapFlowSource({
        host: OLD.host,
        port: OLD.port,
        tls: true,
        auth: { user: OLD.user, password: OLD.password },
        authType: 'LOGIN',
        rejectUnauthorized: false,
      });

    it.each<[string, () => { readonly target: TargetWriter; readonly close: () => Promise<void> }]>([
      ['JMAP', () => ({ target: new JmapTargetWriter({ baseUrl: JMAP_URL, username: NEW.user, password: NEW.password }), close: async () => {} })],
      [
        'IMAP',
        () => {
          const target = new ImapFlowDavMailTarget({
            host: NEW.host,
            port: NEW.port,
            tls: true,
            username: NEW.user,
            password: NEW.password,
            rejectUnauthorized: false,
          });
          return { target, close: () => target.disconnect() };
        },
      ],
    ])('stand at the same place under the same name, over %s, and the next pass makes none again', async (_over, end) => {
      const pass = async () => {
        const { target, close } = end();
        try {
          return await runShadowPass({
            tenantId: TENANT,
            mappingId: MAPPING,
            ledger,
            cursors,
            source: source(),
            target,
            sourceIsAuthorityOnExistence: true,
            stillTheAuthority: async () => true,
          });
        } finally {
          await close();
        }
      };
      const first = await pass();
      expect(first.unreadCollections ?? []).toEqual([]);
      expect(first).toMatchObject({ created: FOLDERS.length, skipped: 0 });
      expect(await leftOutOfThunderbird(NEW)).toEqual([]);
      expect(await tree(NEW)).toEqual(whole());

      expect(await pass()).toMatchObject({ created: 0, adopted: 0 });
      expect(await tree(NEW)).toEqual(whole());
    }, 120_000);

    it('are said to be subscribed over JMAP, for this server does not take a new folder as one by itself', async () => {
      // RFC 8621 §2: it SHOULD. Were it to one day, saying so would do no harm.
      const target = new JmapTargetWriter({ baseUrl: JMAP_URL, username: NEW.user, password: NEW.password }) as unknown as {
        ensureConnected(): Promise<void>;
        accountId: string;
        apiRequest<T>(method: string, args: Record<string, unknown>): Promise<T>;
      };
      await target.ensureConnected();
      await target.apiRequest('Mailbox/set', {
        accountId: target.accountId,
        create: { said: { name: `${ROOT} said`, parentId: null, isSubscribed: true }, silent: { name: `${ROOT} silent`, parentId: null } },
      });
      expect(await leftOutOfThunderbird(NEW)).toEqual([`${ROOT} silent`]);
    }, 60_000);
  });
}
