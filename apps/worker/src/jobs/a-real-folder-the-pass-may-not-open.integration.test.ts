// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REAL MAIL FOLDER THE PASS MAY NOT OPEN (workplan 0055 T3 (e), the owner's
 * "2a"; 2026-12-23).
 *
 * A folder the old mailbox lists and will not open is skipped, and the rest is
 * copied. The managed pass left the folder out of what it reported, so mail was
 * marked complete with a folder nobody had read, and nothing said so. The unit
 * test (`a-mail-folder-the-pass-could-not-list`) holds that to a mailbox in
 * memory. This holds it to a mail server that refuses: Stalwart, where a
 * colleague lets somebody read one of their folders, takes the reading away and
 * leaves it in the list, and gives it back. The managed job runs whole, over
 * the accounts as the create door stores them.
 *
 *  1. While the folder may be read, its mail is copied with the rest, and the
 *     first copy is complete.
 *  2. While it is refused, the rest is copied. Mail is not complete: its line
 *     names the folder and what the server answered. The run's log and the
 *     operator's have what it answered too, and not the folder's name.
 *     Nothing in the folder is read as deleted, though a copy of its mail is in
 *     the reader's own bin: with a folder unread, the bin proves nothing.
 *  3. Read again, what came in meanwhile is copied, and the line is gone.
 *
 * UUID family: `0055a000-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SecretStore } from '@openmig/core/secret-store';
import { createPgDb, PgLedger } from '@openmig/ledger';
import { asMappingId, asTenantId, naturalKeyHash } from '@openmig/shared';
import {
  purgeAllMailboxes,
  seedMailbox,
  withImapTestClient,
  type ImapTestClientConfig,
  type SeedMessage,
} from '../../../../packages/testing/src/imap-test-client.ts';
import { asAppUser, asSystemRole, byName, NOTHING_ASKED } from '../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../packages/testing/src/seeded-migration.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!IMAP_HOST || !JMAP_URL) {
  console.warn('[a-real-folder-the-pass-may-not-open] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('a real mail folder the pass may not open (Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '0055a000-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);
  const HOST = byName(IMAP_HOST);

  const at = (user: string, password: string): ImapTestClientConfig => ({ host: IMAP_HOST, port: IMAP_PORT, user, password });
  const OLD = at('source@dev.local', 'source_password');
  const COLLEAGUE = at('shared@dev.local', 'shared_password');
  const NEW = at('target@dev.local', 'target_password');
  /** The colleague's folder, by a name no other file uses. */
  const FOLDER = 'What a colleague lets read';

  const mail = (name: string): SeedMessage => ({ messageId: `<${name}@may-not-open.dev.local>`, subject: name, body: name });
  const [OWN, OWN_LATER, THEIRS, THEIRS_LATER] = [mail('own'), mail('own-later'), mail('theirs'), mail('theirs-later')];
  const key = (m: SeedMessage): string => naturalKeyHash(m.messageId);
  /** A sign-in as the create door stores it. */
  const stored = (who: ImapTestClientConfig): string =>
    JSON.stringify(SecretStore.encryptCredentials({ username: who.user, password: who.password }).encrypted);

  /** What the colleague lets the reader do with the folder (RFC 4314): `l` is seeing it in the list, `r` is opening it. */
  const allow = (rights: 'lr' | 'l'): Promise<void> =>
    withImapTestClient(COLLEAGUE, async (client) => {
      // imapflow has no method for a folder's rights, so the command itself.
      const session = client as unknown as {
        exec(command: string, attributes: ReadonlyArray<{ type: string; value: string }>): Promise<{ next(): void }>;
      };
      const answer = await session.exec('SETACL', [
        { type: 'STRING', value: FOLDER },
        { type: 'STRING', value: OLD.user },
        { type: 'ATOM', value: rights },
      ]);
      answer.next();
    });

  /**
   * Every account this test uses, empty and without the folder: the colleague's
   * first, and with it what the reader is shown of it, then the copy of it, with
   * the folders it lies in.
   */
  async function clean(): Promise<void> {
    for (const who of [COLLEAGUE, OLD, NEW]) {
      await withImapTestClient(who, async (client) => {
        const folder = (await client.list()).find((box) => box.name === FOLDER);
        const path = folder?.path.split(folder.delimiter) ?? [];
        for (; path.length > 0; path.pop()) await client.mailboxDelete(path.join(folder?.delimiter));
        await purgeAllMailboxes(client);
      });
    }
  }

  describe('a real mail folder the pass may not open (Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    let pass: () => Promise<unknown>;
    /** The colleague's folder as the reader's own mailbox lists it. */
    let shared = '';

    const query = async <R>(text: string, values: unknown[]): Promise<R[]> => (await db.$pool.query(text, values)).rows as R[];
    /** Mail's status row, as the owner's screen reads it. */
    const status = async () =>
      (
        await query<Record<'state' | 'completed_at' | 'last_error' | 'failed_side' | 'last_error_reference', string | null>>(
          `SELECT state, completed_at, last_error, failed_side, last_error_reference
             FROM migration_status WHERE mapping_id = $1 AND domain = 'email'`,
          [MAPPING],
        )
      )[0];
    /** What the last run's log says of folders it could not list. */
    const loggedOfFolders = () =>
      query<{ message: string; detail: unknown }>(
        `SELECT e.message, e.detail FROM run_event e JOIN run r ON r.id = e.run_id
          WHERE r.mapping_id = $1 AND e.message LIKE '%could not be listed%'
            AND r.started_at = (SELECT max(started_at) FROM run WHERE mapping_id = $1)`,
        [MAPPING],
      );
    /** The mails with a copy in the new mailbox, by the ledger's own rows. */
    const copied = async () => {
      const rows = await Promise.all(
        [OWN, OWN_LATER, THEIRS, THEIRS_LATER].map(async (m) => [m.subject, (await ledger.find(TENANT, MAPPING, 'email', key(m)))?.status]),
      );
      return rows.filter(([, state]) => state === 'copied').map(([subject]) => subject);
    };

    beforeAll(async () => {
      await seedMigration(db.$pool, P, {
        source: {
          kind: 'imap',
          // The harness's IMAPS listener has a self-signed certificate: verification off, as its other suites set it.
          config: { type: 'imap-oauth2', host: HOST, port: IMAP_PORT, user: OLD.user, tlsVerify: false },
          secretRef: stored(OLD),
        },
        target: {
          kind: 'jmap',
          config: { type: 'jmap', baseUrl: JMAP_URL.replace(/\/+$/, ''), user: NEW.user },
          secretRef: stored(NEW),
        },
      });
      await db.$pool.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [TENANT, MAPPING]);

      await clean();
      await withImapTestClient(COLLEAGUE, (client) => seedMailbox(client, [THEIRS], FOLDER));
      await allow('lr');
      shared = await withImapTestClient(OLD, async (client) => {
        await seedMailbox(client, [OWN]);
        const paths = (await client.list()).map((box) => box.path);
        const found = paths.find((path) => path.endsWith(`/${FOLDER}`));
        if (!found) throw new Error(`${OLD.user} is not shown the colleague's folder, only ${paths.join(', ')}`);
        return found;
      });

      // The worker's environment, before the job is imported. The Alpha holds nobody at a ceiling.
      process.env.APP_DATABASE_URL = asAppUser(PG_CONNECTION_STRING);
      process.env.SYSTEM_DATABASE_URL = asSystemRole(PG_CONNECTION_STRING);
      process.env.OWNPACE_REACHABLE_HOSTS = HOST;
      process.env.OWNPACE_STAGE = 'alpha';
      const { runDeltaSyncRun } = await import('./run-delta-sync.ts');
      pass = () => runDeltaSyncRun({ tenantId: TENANT, mappingId: MAPPING }, NOTHING_ASKED);
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM app_event WHERE tenant_id = $1', [TENANT]);
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      await clean();
    }, 120_000);

    it('copies its mail with the rest while it may be read, and the first copy is complete', async () => {
      await pass();

      expect(await copied()).toEqual(['own', 'theirs']);
      expect(await status()).toMatchObject({ state: 'completed', last_error: null });
    }, 120_000);

    it('while it is refused, copies the rest, says which folder was not read, and reads nothing in it as deleted', async () => {
      await allow('l');
      await withImapTestClient(OLD, async (client) => {
        await seedMailbox(client, [OWN_LATER]);
        const bin = (await client.list()).find((box) => box.specialUse === '\\Trash');
        if (!bin) throw new Error(`${OLD.user} has no Trash`);
        await seedMailbox(client, [THEIRS], bin.path);
      });

      const printed = vi.spyOn(console, 'warn');
      await pass();
      const lines = printed.mock.calls.map((line) => line.map(String).join(' '));
      printed.mockRestore();

      expect(await copied()).toEqual(['own', 'own-later', 'theirs']);
      const said = await status();
      expect(said).toMatchObject({ state: 'in_progress', failed_side: 'source' });
      expect(said?.last_error?.startsWith(`Not read on the last pass: the folder "${shared}". The source answered: `), said?.last_error ?? '').toBe(true);
      expect(said?.last_error).toMatch(/NOPERM/);
      expect(said?.last_error).toMatch(/ The next pass asks for it again, and nothing in it is counted as deleted until it is read\.$/);
      expect(await loggedOfFolders()).toEqual([
        {
          message: expect.stringMatching(/^email: 1 collection\(s\) could not be listed, /),
          detail: {
            domain: 'email',
            unreadCollections: [{ error: expect.stringContaining('NOPERM'), reference: said?.last_error_reference }],
          },
        },
      ]);
      // The folder's name is on the owner's screen alone. The refusal's own text ends with the
      // command that was sent, `EXAMINE "<folder>"`, and until 2026-12-24 the run's log and the
      // operator's repeated it.
      const operators = [JSON.stringify(await loggedOfFolders()), ...lines];
      expect(operators.filter((line) => line.includes('could not be listed'))).toHaveLength(2);
      expect(operators.filter((line) => line.includes(FOLDER) || line.includes('EXAMINE'))).toEqual([]);

      expect(await ledger.listDeletions(TENANT, MAPPING, 'email')).toEqual([]);
    }, 120_000);

    it('read again, copies what came in meanwhile, and says nothing of the folder', async () => {
      await allow('lr');
      await withImapTestClient(COLLEAGUE, (client) => seedMailbox(client, [THEIRS_LATER], FOLDER));

      await pass();

      expect(await copied()).toEqual(['own', 'own-later', 'theirs', 'theirs-later']);
      expect(await status()).toMatchObject({ state: 'completed', last_error: null });
      expect(await loggedOfFolders()).toEqual([]);
      expect(await ledger.listDeletions(TENANT, MAPPING, 'email')).toEqual([]);
    }, 120_000);
  });
}
