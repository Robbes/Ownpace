// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REAL MAILBOX COUNTED WITHOUT ITS TRASH AND SPAM (workplan 0162, 2026-12-23).
 *
 * The count before *Start* took in every mail of the account, those in Trash
 * and Spam with it, and no pass copies those: it promised more than arrived.
 * They are counted apart now, each folder with the role it is left out for. The
 * unit test (`the-count-leaves-out-trash-and-spam`) holds that to folders made
 * for it, with their roles written on them. Here a folder's role is what the
 * mail server says of it: Stalwart, read by the managed job itself, over the
 * account as the create door stores it.
 *
 * Two mails in *Inbox*; one in Trash, one in a folder inside Trash (a folder
 * thrown away whole, which has no role of its own), and one in Spam. The count
 * says two, and the other three by folder and role, as the wizard reads them.
 *
 * UUID family: `01620000-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SecretStore } from '@openmig/core/secret-store';
import { createPgDb, PgDiscoveryStore } from '@openmig/ledger';
import { asMappingId, asTenantId } from '@openmig/shared';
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

if (!IMAP_HOST) {
  console.warn('[a-real-mailbox-counted] Skipping: Stalwart not available. Set STALWART_IMAP_HOST to enable.');
  describe.skip('a real mailbox counted without Trash and Spam (Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '01620000-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);
  const HOST = byName(IMAP_HOST);

  const ACCOUNT: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'source@dev.local', password: 'source_password' };
  const THROWN_AWAY_WHOLE = 'A folder thrown away';
  const mail = (name: string): SeedMessage => ({ messageId: `<${name}@counted.dev.local>`, subject: name, body: name });
  /** A sign-in as the create door stores it. */
  const stored = (username: string, password: string): string =>
    JSON.stringify(SecretStore.encryptCredentials({ username, password }).encrypted);

  describe('a real mailbox counted without Trash and Spam (Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    let count: () => Promise<unknown>;
    /** The names of the folders with these roles, by the server's own word (RFC 6154). */
    let trash = '';
    let spam = '';

    /** The account empty, and without the folder this test makes in its Trash. */
    const empty = (): Promise<void> =>
      withImapTestClient(ACCOUNT, async (client) => {
        await purgeAllMailboxes(client);
        for (const box of await client.list()) {
          if (box.name === THROWN_AWAY_WHOLE) await client.mailboxDelete(box.path);
        }
      });

    beforeAll(async () => {
      await seedMigration(db.$pool, P, {
        source: {
          kind: 'imap',
          // The harness's IMAPS listener has a self-signed certificate: verification off, as its other suites set it.
          config: { type: 'imap-oauth2', host: HOST, port: IMAP_PORT, user: ACCOUNT.user, tlsVerify: false },
          secretRef: stored(ACCOUNT.user, ACCOUNT.password),
        },
        // A count reads the old mailbox alone. Nobody is at this address, so one that asked it would fail.
        target: {
          kind: 'jmap',
          config: { type: 'jmap', baseUrl: 'https://nobody.invalid', user: 'nobody@example.invalid' },
          secretRef: stored('nobody@example.invalid', 'placeholder'),
        },
      });

      await empty();
      await withImapTestClient(ACCOUNT, async (client) => {
        const boxes = await client.list();
        const withRole = (role: string) => {
          const found = boxes.find((box) => box.specialUse === role);
          if (!found) throw new Error(`${ACCOUNT.user} has no ${role} folder, only ${boxes.map((box) => box.path).join(', ')}`);
          return found;
        };
        const [bin, junk] = [withRole('\\Trash'), withRole('\\Junk')];
        [trash, spam] = [bin.name, junk.name];
        await seedMailbox(client, [mail('first'), mail('second')]);
        await seedMailbox(client, [mail('thrown-away')], bin.path);
        await seedMailbox(client, [mail('thrown-away-with-its-folder')], `${bin.path}${bin.delimiter}${THROWN_AWAY_WHOLE}`);
        await seedMailbox(client, [mail('unwanted')], junk.path);
      });

      // The worker's environment, before the job is imported.
      process.env.APP_DATABASE_URL = asAppUser(PG_CONNECTION_STRING);
      process.env.SYSTEM_DATABASE_URL = asSystemRole(PG_CONNECTION_STRING);
      process.env.OWNPACE_REACHABLE_HOSTS = HOST;
      const { runDiscoveryRun } = await import('./run-discovery.ts');
      count = () => runDiscoveryRun({ tenantId: TENANT, mappingId: MAPPING, domains: ['email'] }, NOTHING_ASKED);
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      await empty();
    }, 120_000);

    it('counts the two mails that will come along, and says by folder and role what is left out', async () => {
      expect(await count()).toEqual({ outcomes: [{ domain: 'email', ok: true }] });

      const [counted] = await new PgDiscoveryStore(db).getDiscovery(TENANT, MAPPING);
      expect(counted).toMatchObject({ domain: 'email', items: 2, excludedItems: 3 });
      const holdingMail = (counted?.perCollection ?? []).filter((folder) => folder.items > 0);
      expect(holdingMail.map((folder) => `${folder.name}: ${folder.items}, ${folder.excluded ?? 'copied'}`).sort()).toEqual(
        [`INBOX: 2, copied`, `${trash}: 1, trash`, `${THROWN_AWAY_WHOLE}: 1, trash`, `${spam}: 1, junk`].sort(),
      );
    }, 120_000);
  });
}
