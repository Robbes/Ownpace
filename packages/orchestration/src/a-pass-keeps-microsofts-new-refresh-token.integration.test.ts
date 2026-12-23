// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASS BUILT FROM ITS ROWS STORES MICROSOFT'S NEW REFRESH TOKEN WHERE THE
 * GRANT IT READ IS KEPT (ADR-0052, amended 2026-12-22; 0006 §AG).
 *
 * `microsofts-new-refresh-token-kept` pins the store; this pins the binding:
 * the mail builder reads a migration's rows, merges the person's grant over
 * the account's, and must hand Microsoft's token provider a keeper bound to
 * the row the refresh token came from, the person's grant on the migration
 * when it has one, the account's own otherwise. `createTokenProvider` is
 * recorded; the keeper it was handed is called as the provider would call it,
 * and the rows are read back. The addresses are invented.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import type { TokenProviderConfig } from '@openmig/shared';
import { SecretStore, initSecretStore } from '@openmig/core/secret-store';

const configs: TokenProviderConfig[] = [];

vi.mock('@openmig/connectors', async (importOriginal) => {
  const real = await importOriginal<typeof import('@openmig/connectors')>();
  return {
    ...real,
    createTokenProvider: (config: TokenProviderConfig) => {
      configs.push(config);
      return real.createTokenProvider(config);
    },
  };
});

const { buildDepsFromMapping } = await import('./build-deps-from-mapping.ts');

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

// UUID family 52a5ee01-…, unused elsewhere in the repo.
const TENANT = '52a5ee01-e29b-41d4-a716-446655440001';
const SOURCE = '52a5ee01-e29b-41d4-a716-446655440011';
const TARGET = '52a5ee01-e29b-41d4-a716-446655440012';
const SOURCE_BOX = '52a5ee01-e29b-41d4-a716-446655440021';
const TARGET_BOX = '52a5ee01-e29b-41d4-a716-446655440022';
const MAPPING = '52a5ee01-e29b-41d4-a716-446655440031';

const ACCOUNTS_OWN = { clientId: 'entra-app', clientSecret: 'entra-secret', refreshToken: 'the-accounts-own' };

describe('a pass keeps Microsoft’s new refresh token where its grant is', () => {
  let pool: Pool;
  const seal = (creds: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(creds).encrypted);
  const decrypted = async (sql: string) =>
    SecretStore.decryptCredentials(String((await pool.query(sql, [MAPPING, SOURCE])).rows[0].ref));

  /** Build the mail pass, and the keeper its Microsoft token provider was handed. */
  const keeperOfThePass = async () => {
    configs.length = 0;
    const deps = await buildDepsFromMapping(pool, TENANT, MAPPING);
    await deps.close();
    const keepers = configs.map((c) => c.keepSuccessor).filter((k) => k !== undefined);
    expect(keepers.length, 'one Microsoft provider, handed a keeper').toBeGreaterThan(0);
    return keepers[0]!;
  };

  beforeAll(async () => {
    process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    initSecretStore();
    pool = new Pool({ connectionString: TEST_DATABASE_URL });
    await pool.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'Example Care BV', 'active') ON CONFLICT (id) DO NOTHING`, [
      TENANT,
    ]);
    await pool.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, secret_ref, config, status) VALUES
         ($1, $3, 'source', 'microsoft', 'account', $4, $5, 'connected'),
         ($2, $3, 'target', 'jmap', 'target', $6, $7, 'connected')
       ON CONFLICT (id) DO NOTHING`,
      [
        SOURCE,
        TARGET,
        TENANT,
        seal(ACCOUNTS_OWN),
        JSON.stringify({ type: 'microsoft', user: 'pat@contoso.example' }),
        seal({ user: 'pat@target.example.invalid', password: 'target-password' }),
        JSON.stringify({
          type: 'jmap',
          baseUrl: 'https://jmap.example.invalid',
          user: 'pat@target.example.invalid',
          auth: { kind: 'basic', passwordFromEnv: 'JMAP_PASSWORD' },
        }),
      ],
    );
    await pool.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES
         ($1, $3, $4, 'user', 'pat@contoso.example'),
         ($2, $3, $5, 'user', 'pat@target.example.invalid')
       ON CONFLICT (id) DO NOTHING`,
      [SOURCE_BOX, TARGET_BOX, TENANT, SOURCE, TARGET],
    );
    await pool.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
       VALUES ($1, $2, $3, $4, 'mirror', 'active') ON CONFLICT (id) DO NOTHING`,
      [MAPPING, TENANT, SOURCE_BOX, TARGET_BOX],
    );
  });

  beforeEach(async () => {
    await pool.query('UPDATE connection SET secret_ref = $1 WHERE id = $2', [seal(ACCOUNTS_OWN), SOURCE]);
    await pool.query('UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = NULL WHERE id = $1', [MAPPING]);
  });

  afterAll(async () => {
    await pool.query('DELETE FROM mailbox_mapping WHERE tenant_id = $1', [TENANT]);
    await pool.query('DELETE FROM mailbox WHERE tenant_id = $1', [TENANT]);
    await pool.query('DELETE FROM connection WHERE tenant_id = $1', [TENANT]);
    await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
    await pool.end();
  });

  it("the person's grant on the migration takes the successor, and the account's own token is left alone", async () => {
    await pool.query('UPDATE mailbox_mapping SET source_secret_ref = $1 WHERE id = $2', [
      seal({ tenantId: 'contoso.example', refreshToken: 'the-persons' }),
      MAPPING,
    ]);
    const keep = await keeperOfThePass();
    await keep('the-persons-next', 'the-persons');
    expect(await decrypted('SELECT source_secret_ref AS ref FROM mailbox_mapping WHERE id = $1 AND $2::uuid IS NOT NULL')).toEqual({
      tenantId: 'contoso.example',
      refreshToken: 'the-persons-next',
    });
    expect(await decrypted('SELECT secret_ref AS ref FROM connection WHERE id = $2 AND $1::uuid IS NOT NULL')).toEqual(ACCOUNTS_OWN);
  });

  it("without one, the account's own grant takes it", async () => {
    const keep = await keeperOfThePass();
    await keep('the-accounts-next', 'the-accounts-own');
    expect(await decrypted('SELECT secret_ref AS ref FROM connection WHERE id = $2 AND $1::uuid IS NOT NULL')).toEqual({
      ...ACCOUNTS_OWN,
      refreshToken: 'the-accounts-next',
    });
  });
});
