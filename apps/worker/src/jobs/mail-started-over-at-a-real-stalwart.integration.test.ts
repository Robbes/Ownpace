// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * MAIL THAT IS STARTED OVER, THE WHOLE STORY, FROM A STALWART MAILBOX OVER IMAP INTO ANOTHER OVER JMAP (workplan 0190). By the managed job itself,
 * with the builders, the ledger and the writers of a deployment, and nothing stood in for:
 *
 *  1. It copies. Then somebody puts a letter of their own beside the copies, reads one, and throws one away in the old account.
 *  2. They order it, and it is counted: how many go, and how many stay and why. Nothing has gone.
 *  3. They confirm the number. The copies go to the bin, the one they read as well. What is theirs and what is the only one left stay.
 *  4. The migration is a draft. Started again, all is back though the copies of before lie in the bin, and nothing is there twice or counted twice.
 *
 * UUID family: `0190a506-…`, built from a prefix.
 */

process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ensureMailbox, listMailboxPaths, purgeAllMailboxes, seedMailbox, withImapTestClient, type ImapTestClientConfig } from '../../../../packages/testing/src/imap-test-client.ts';
import { createPgDb } from '@openmig/ledger';
import { asAppUser, asSystemRole, byName } from '../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../packages/testing/src/seeded-migration.ts';
import { migration, stored, told } from './__testing__/a-migration-to-start-over.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL ?? '';
/** A letter by reading what lies there: a search for a header finds one only once a Stalwart has listed its words, a moment later. */
async function uidOf(client: Parameters<Parameters<typeof withImapTestClient>[1]>[0], messageId: string): Promise<string> {
  for await (const { uid, envelope } of client.fetch('1:*', { uid: true, envelope: true })) if (envelope?.messageId === messageId) return String(uid);
  throw new Error(`no ${messageId} there`);
}

if (!PG_CONNECTION_STRING) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const JMAP_URL = process.env.STALWART_JMAP_URL;
const RUN = randomUUID().slice(0, 8);

beforeAll(() => {
  // The worker's environment, before its job is imported. The Alpha holds nobody at a ceiling.
  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG_CONNECTION_STRING));
  vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG_CONNECTION_STRING));
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  const hosts = IMAP_HOST && JMAP_URL ? [...new Set([new URL(JMAP_URL).hostname, IMAP_HOST])] : [];
  vi.stubEnv('OWNPACE_REACHABLE_HOSTS', hosts.map((host) => byName(host)).join(','));
});
afterAll(() => void vi.unstubAllEnvs());

if (!IMAP_HOST || !JMAP_URL) console.warn('[mail-started-over] Skipping the mail: needs Stalwart (STALWART_IMAP_HOST, STALWART_JMAP_URL).');
describe.skipIf(!IMAP_HOST || !JMAP_URL)('mail that is started over, from an IMAP mailbox into a JMAP one (Stalwart)', () => {
  const PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
  const JMAP = new URL(JMAP_URL ?? 'http://localhost');
  JMAP.hostname = byName(JMAP.hostname);
  const at = (user: string, password: string): ImapTestClientConfig => ({ host: IMAP_HOST!, port: PORT, user, password });
  const OLD = at('source@dev.local', 'source_password');
  const NEW = at(process.env.STALWART_JMAP_USERNAME || 'target@dev.local', process.env.STALWART_JMAP_PASSWORD || 'target_password');
  const FOLDER = `Over ${RUN}`;
  const letter = (name: string) => ({ messageId: `<${name}-${RUN}@over.dev.local>`, subject: name, body: `this is ${name}` });
  const [ONE, TWO, THROWN, THEIRS] = ['one', 'two', 'thrown-away', 'of-their-own'].map(letter) as [ReturnType<typeof letter>, ReturnType<typeof letter>, ReturnType<typeof letter>, ReturnType<typeof letter>];
  const mail = migration(createPgDb(PG_CONNECTION_STRING), '0190a506-e29b-41d4-a716-4466554400', 'email', () => import('./run-delta-sync.ts'));

  /** Which letters lie in the folder, by their ids, each as often as it is there. */
  const inTheFolder = (who: ImapTestClientConfig): Promise<string[]> =>
    withImapTestClient(who, async (client) => {
      const path = (await listMailboxPaths(client)).find((one) => one.endsWith(FOLDER));
      if (path === undefined) return [];
      const ids: string[] = [];
      const lock = await client.getMailboxLock(path);
      try {
        if (client.mailbox && client.mailbox.exists > 0) for await (const one of client.fetch('1:*', { envelope: true })) ids.push(one.envelope?.messageId ?? '');
      } finally {
        lock.release();
      }
      return ids.sort();
    });
  const ids = (...letters: { messageId: string }[]) => letters.map(({ messageId }) => messageId).sort();
  const empty = async () => {
    for (const who of [OLD, NEW]) {
      await withImapTestClient(who, async (client) => {
        await purgeAllMailboxes(client);
        for (const path of await listMailboxPaths(client)) if (path.endsWith(FOLDER)) await client.mailboxDelete(path);
      });
    }
  };

  beforeAll(async () => {
    await empty();
    await withImapTestClient(OLD, async (client) => {
      await ensureMailbox(client, FOLDER);
      await seedMailbox(client, [ONE, TWO, THROWN], FOLDER);
    });
    await seedMigration(mail.db.$pool, '0190a506-e29b-41d4-a716-4466554400', {
      // The harness's IMAPS listener has a self-signed certificate: verification off, as its other suites set it.
      source: { kind: 'imap', config: { type: 'imap-oauth2', host: byName(IMAP_HOST!), port: PORT, user: OLD.user, tlsVerify: false }, secretRef: stored(OLD.user, OLD.password) },
      target: {
        kind: 'jmap',
        config: { host: JMAP.hostname, port: Number(JMAP.port), useSsl: false, type: 'jmap', baseUrl: JMAP.origin, user: NEW.user },
        secretRef: stored(NEW.user, NEW.password),
      },
    });
    await mail.seeded();
  }, 180_000);
  afterAll(async () => {
    await mail.forget();
    await empty();
  }, 120_000);

  it('removes what it copied, read or not, leaves their own and the only one left, and brings back what lies in the bin by then', async () => {
    await mail.pass();
    expect(await inTheFolder(NEW)).toEqual(ids(ONE, TWO, THROWN));
    const meter = await mail.metered();

    await withImapTestClient(NEW, async (client) => {
      const path = (await listMailboxPaths(client)).find((one) => one.endsWith(FOLDER))!;
      await seedMailbox(client, [THEIRS], path);
      const lock = await client.getMailboxLock(path);
      try {
        await client.messageFlagsAdd(await uidOf(client, ONE.messageId), ['\\Seen', '\\Flagged'], { uid: true });
      } finally {
        lock.release();
      }
    });
    await withImapTestClient(OLD, async (client) => {
      const lock = await client.getMailboxLock(FOLDER);
      try {
        await client.messageDelete(await uidOf(client, THROWN.messageId), { uid: true });
      } finally {
        lock.release();
      }
    });
    expect(await inTheFolder(OLD)).toEqual(ids(ONE, TWO));

    const counted = await mail.order();
    expect([counted.state, told(counted.counted!.kinds)]).toEqual(['counted', { goes: 2, only_copy: 1 }]);
    expect(await inTheFolder(NEW), 'a count changes nothing').toEqual(ids(ONE, TWO, THROWN, THEIRS));

    const ended = await mail.confirm(counted);
    expect([ended.state, ended.because, told(ended.removed!.kinds)]).toEqual(['ended', undefined, { goes: 2, only_copy: 1 }]);
    expect(await inTheFolder(NEW)).toEqual(ids(THROWN, THEIRS));
    expect(await mail.rows(), 'a draft again').toBe(0);

    await mail.start();
    await mail.pass();
    await mail.pass();
    // In the folder, each once: the copies of before lie in this account's bin, and that is not "there already".
    expect(await inTheFolder(NEW)).toEqual(ids(ONE, TWO, THROWN, THEIRS));
    expect(await mail.metered(), 'what was copied once is not counted again').toBe(meter);
  }, 300_000);
});
