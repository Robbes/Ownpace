// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * MICROSOFT'S NEW REFRESH TOKEN, KEPT WHERE THE GRANT IS, AND NOWHERE ELSE
 * (ADR-0052, amended 2026-12-22; 0006 §AG), against a real Postgres.
 *
 * Microsoft answers every redemption with a new refresh token and lets the old
 * one end on its own 90 days. A pass stores the successor on the row its token
 * was read from, under that row's lock, and only over the very token it
 * succeeded. Pinned here:
 *
 * - the migration's own grant takes the successor, and every other key of its
 *   record stays;
 * - the connection's grant takes it the same way;
 * - a grant moved on (a new consent, or another pass first) keeps its newer
 *   token, the row's ciphertext untouched;
 * - a grant WITHDRAWN is never written back, whether its secret is gone or
 *   only its withdrawal is recorded;
 * - named in another organisation, the row is not reached;
 * - two passes that redeemed the same token, storing at once on two pools:
 *   exactly one stores, and the row holds that one's successor.
 *
 * The pools are the database owner's, as the Cirrux store's test is: row
 * security does not hold on them, so each statement's own tenant filter is
 * what keeps another organisation's row out of reach.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Pool } from 'pg';
import { SecretStore, initSecretStore } from '@openmig/core/secret-store';
import { keepMicrosoftSuccessor, type MicrosoftGrantHome } from './microsoft-grant-keeper.ts';

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

// UUID family 52a5ee00-…, unused elsewhere in the repo.
const TENANT = '52a5ee00-e29b-41d4-a716-446655440001';
const OTHER_TENANT = '52a5ee00-e29b-41d4-a716-446655440002';
const SOURCE = '52a5ee00-e29b-41d4-a716-446655440011';
const TARGET = '52a5ee00-e29b-41d4-a716-446655440012';
const SOURCE_BOX = '52a5ee00-e29b-41d4-a716-446655440021';
const TARGET_BOX = '52a5ee00-e29b-41d4-a716-446655440022';
const MAPPING = '52a5ee00-e29b-41d4-a716-446655440031';

const MAPPING_HOME: MicrosoftGrantHome = { at: 'mapping', mappingId: MAPPING };
const CONNECTION_HOME: MicrosoftGrantHome = { at: 'connection', connectionId: SOURCE };

describe("Microsoft's new refresh token, kept where the grant is", () => {
  let worker: Pool;
  let other: Pool;

  const seal = (creds: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(creds).encrypted);
  const mappingRow = async () =>
    (
      await worker.query('SELECT source_secret_ref, grant_withdrawn_at FROM mailbox_mapping WHERE id = $1', [MAPPING])
    ).rows[0] as { source_secret_ref: string | null; grant_withdrawn_at: Date | null };
  const connectionRef = async () =>
    String((await worker.query('SELECT secret_ref FROM connection WHERE id = $1', [SOURCE])).rows[0].secret_ref);
  const personGrants = async (refreshToken: string) => {
    await worker.query('UPDATE mailbox_mapping SET source_secret_ref = $1, grant_withdrawn_at = NULL WHERE id = $2', [
      seal({ tenantId: 'contoso.example', refreshToken }),
      MAPPING,
    ]);
  };

  beforeAll(async () => {
    process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    initSecretStore();
    worker = new Pool({ connectionString: TEST_DATABASE_URL });
    other = new Pool({ connectionString: TEST_DATABASE_URL });
    await worker.query(
      `INSERT INTO tenant (id, name) VALUES ($1, 'successor-kept'), ($2, 'successor-elsewhere')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT, OTHER_TENANT],
    );
    await worker.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, secret_ref, config, status) VALUES
         ($1, $3, 'source', 'microsoft', 'Microsoft', $4, '{"type":"microsoft"}'::jsonb, 'connected'),
         ($2, $3, 'target', 'jmap', 'Target', $5, '{"type":"jmap"}'::jsonb, 'connected')
       ON CONFLICT (id) DO NOTHING`,
      [
        SOURCE,
        TARGET,
        TENANT,
        seal({ clientId: 'entra-app', clientSecret: 'entra-secret', refreshToken: 'the-accounts-own' }),
        seal({ user: 'pat@target.example.invalid', password: 'target-password' }),
      ],
    );
    await worker.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES
         ($1, $3, $4, 'user', 'pat@contoso.example'),
         ($2, $3, $5, 'user', 'pat@target.example.invalid')
       ON CONFLICT (id) DO NOTHING`,
      [SOURCE_BOX, TARGET_BOX, TENANT, SOURCE, TARGET],
    );
    await worker.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
       VALUES ($1, $2, $3, $4, 'mirror', 'active') ON CONFLICT (id) DO NOTHING`,
      [MAPPING, TENANT, SOURCE_BOX, TARGET_BOX],
    );
  });

  afterAll(async () => {
    await worker.query('DELETE FROM mailbox_mapping WHERE tenant_id = $1', [TENANT]);
    await worker.query('DELETE FROM mailbox WHERE tenant_id = $1', [TENANT]);
    await worker.query('DELETE FROM connection WHERE tenant_id = $1', [TENANT]);
    await worker.query('DELETE FROM tenant WHERE id IN ($1, $2)', [TENANT, OTHER_TENANT]);
    await worker.end();
    await other.end();
  });

  it("the migration's own grant takes the successor, and every other key of its record stays", async () => {
    await personGrants('granted-1');
    expect(await keepMicrosoftSuccessor(worker, TENANT, MAPPING_HOME, 'granted-1', 'granted-2')).toBe('stored');
    const row = await mappingRow();
    expect(SecretStore.decryptCredentials(String(row.source_secret_ref))).toEqual({
      tenantId: 'contoso.example',
      refreshToken: 'granted-2',
    });
  });

  it("the connection's grant takes it the same way, its client keys untouched", async () => {
    expect(await keepMicrosoftSuccessor(worker, TENANT, CONNECTION_HOME, 'the-accounts-own', 'the-accounts-next')).toBe(
      'stored',
    );
    expect(SecretStore.decryptCredentials(await connectionRef())).toEqual({
      clientId: 'entra-app',
      clientSecret: 'entra-secret',
      refreshToken: 'the-accounts-next',
    });
  });

  it('a grant that moved on keeps its newer token, its ciphertext untouched', async () => {
    await personGrants('a-new-consent');
    const before = (await mappingRow()).source_secret_ref;
    expect(await keepMicrosoftSuccessor(worker, TENANT, MAPPING_HOME, 'granted-1', 'stale-successor')).toBe('moved_on');
    expect((await mappingRow()).source_secret_ref).toBe(before);
  });

  it('a grant withdrawn is never written back: neither its emptied secret nor a withdrawal recorded beside one', async () => {
    await worker.query(
      `UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = '2026-12-22T21:00:00Z' WHERE id = $1`,
      [MAPPING],
    );
    expect(await keepMicrosoftSuccessor(worker, TENANT, MAPPING_HOME, 'a-new-consent', 'after-withdrawal')).toBe('gone');
    expect((await mappingRow()).source_secret_ref).toBeNull();

    await personGrants('held');
    await worker.query(`UPDATE mailbox_mapping SET grant_withdrawn_at = '2026-12-22T21:00:00Z' WHERE id = $1`, [MAPPING]);
    const before = (await mappingRow()).source_secret_ref;
    expect(await keepMicrosoftSuccessor(worker, TENANT, MAPPING_HOME, 'held', 'after-withdrawal')).toBe('gone');
    expect((await mappingRow()).source_secret_ref).toBe(before);
  });

  it('named in another organisation, the row is not reached', async () => {
    await personGrants('theirs');
    const before = (await mappingRow()).source_secret_ref;
    expect(await keepMicrosoftSuccessor(worker, OTHER_TENANT, MAPPING_HOME, 'theirs', 'crossed-over')).toBe('gone');
    expect((await mappingRow()).source_secret_ref).toBe(before);
  });

  it('two passes that redeemed one token, storing at once: exactly one stores, and the row holds its successor', async () => {
    await personGrants('shared');
    const results = await Promise.all([
      keepMicrosoftSuccessor(worker, TENANT, MAPPING_HOME, 'shared', 'from-the-mail-pass'),
      keepMicrosoftSuccessor(other, TENANT, MAPPING_HOME, 'shared', 'from-the-calendar-pass'),
    ]);
    expect([...results].sort()).toEqual(['moved_on', 'stored']);
    const winner = results[0] === 'stored' ? 'from-the-mail-pass' : 'from-the-calendar-pass';
    expect(SecretStore.decryptCredentials(String((await mappingRow()).source_secret_ref)).refreshToken).toBe(winner);
  });
});
