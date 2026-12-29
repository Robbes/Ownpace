// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A ROTATED TOKEN KEEPS WHAT ITS GRANT RECORDED (workplan 0189 T15, F24;
 * ledger 0080; ADR-0052's keeper).
 *
 * Microsoft answers every redemption with a new refresh token, and a pass
 * stores it over the one it redeemed. It is the same grant: what the provider
 * recorded for it, and when the person gave it, are still true, and their
 * own page still says the first.
 *
 * The database cannot tell that statement from a build that does not know the
 * two columns storing a NEW sign-in, so it empties both whenever the token is
 * replaced and neither is named (0080's trigger). The keeper therefore writes
 * them back, under the row's lock, in the same transaction. Held here on
 * PGlite with the real chain: without the writing back, the first case reads
 * nothing where it expects *read-only*.
 *
 * And nothing is invented: a grant with neither fact has neither afterwards,
 * and a token that moved on or was withdrawn is left exactly as it is.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { SecretStore, initSecretStore } from '@openmig/core/secret-store';
import { keepMicrosoftSuccessor, type MicrosoftGrantHome } from './microsoft-grant-keeper.ts';

// UUID family 0189ee00-…, unused elsewhere in the repo.
const TENANT = '0189ee00-e29b-41d4-a716-446655440001';
const SOURCE = '0189ee00-e29b-41d4-a716-446655440011';
const SOURCE_BOX = '0189ee00-e29b-41d4-a716-446655440021';
const MAPPING = '0189ee00-e29b-41d4-a716-446655440031';
const HOME: MicrosoftGrantHome = { at: 'mapping', mappingId: MAPPING };
const GIVEN = '2026-12-29T10:00:00.000Z';

let driver: LedgerDriver;

const seal = (creds: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(creds).encrypted);

async function sql<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, values)).rows as T[];
  } finally {
    conn.release();
  }
}

interface Held {
  readonly token: string | null;
  readonly permission: string | null;
  readonly at: string | null;
}

async function held(): Promise<Held> {
  const [row] = await sql<{ ref: string | null; permission: string | null; at: Date | string | null }>(
    'SELECT source_secret_ref AS ref, source_grant_permission AS permission, source_granted_at AS at FROM mailbox_mapping WHERE id = $1',
    [MAPPING],
  );
  return {
    token: row!.ref ? (SecretStore.decryptCredentials(row!.ref).refreshToken ?? null) : null,
    permission: row!.permission,
    at: row!.at === null ? null : new Date(row!.at).toISOString(),
  };
}

/** A sign-in stored as this build stores one: the token with both facts, in one statement. */
async function aSignIn(refreshToken: string, permission: string | null, at: string | null): Promise<void> {
  await sql(
    `UPDATE mailbox_mapping
        SET source_secret_ref = $2, source_grant_permission = $3, source_granted_at = $4::timestamptz, grant_withdrawn_at = NULL
      WHERE id = $1`,
    [MAPPING, seal({ tenantId: 'contoso.example', refreshToken }), permission, at],
  );
}

beforeAll(async () => {
  process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  initSecretStore();
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql(`INSERT INTO tenant (id, name) VALUES ($1, 'a rotated token')`, [TENANT]);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1, $2, 'source', 'microsoft', 'Microsoft', '{"type":"microsoft"}'::jsonb, 'connected')`,
    [SOURCE, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', 'pat@contoso.example')`,
    [SOURCE_BOX, TENANT, SOURCE],
  );
  await sql(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, mode, status) VALUES ($1, $2, $3, 'mirror', 'active')`,
    [MAPPING, TENANT, SOURCE_BOX],
  );
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  await sql(
    'UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = NULL WHERE id = $1',
    [MAPPING],
  );
});

describe('a rotated token keeps what its grant recorded', () => {
  it.each(['read-only', 'allows-changes', 'widened'])('%s, and the moment it was given', async (permission) => {
    await aSignIn('granted-1', permission, GIVEN);

    expect(await keepMicrosoftSuccessor(driver, TENANT, HOME, 'granted-1', 'granted-2')).toBe('stored');

    expect(await held()).toEqual({ token: 'granted-2', permission, at: GIVEN });
  });

  it('twice over: the second rotation finds them where the first left them', async () => {
    await aSignIn('granted-1', 'read-only', GIVEN);
    expect(await keepMicrosoftSuccessor(driver, TENANT, HOME, 'granted-1', 'granted-2')).toBe('stored');
    expect(await keepMicrosoftSuccessor(driver, TENANT, HOME, 'granted-2', 'granted-3')).toBe('stored');
    expect(await held()).toEqual({ token: 'granted-3', permission: 'read-only', at: GIVEN });
  });

  it('the moment alone, where no provider recorded a permission', async () => {
    await aSignIn('granted-1', null, GIVEN);
    expect(await keepMicrosoftSuccessor(driver, TENANT, HOME, 'granted-1', 'granted-2')).toBe('stored');
    expect(await held()).toEqual({ token: 'granted-2', permission: null, at: GIVEN });
  });

  it('and invents neither for a grant that has none', async () => {
    await aSignIn('granted-1', null, null);
    expect(await keepMicrosoftSuccessor(driver, TENANT, HOME, 'granted-1', 'granted-2')).toBe('stored');
    expect(await held()).toEqual({ token: 'granted-2', permission: null, at: null });
  });
});

describe('a token that is not the one redeemed is left as it is', () => {
  it('a grant that moved on keeps its own facts', async () => {
    await aSignIn('a-new-consent', 'widened', GIVEN);
    expect(await keepMicrosoftSuccessor(driver, TENANT, HOME, 'granted-1', 'stale-successor')).toBe('moved_on');
    expect(await held()).toEqual({ token: 'a-new-consent', permission: 'widened', at: GIVEN });
  });

  it('a grant withdrawn is not written back, and holds nothing', async () => {
    await aSignIn('granted-1', 'read-only', GIVEN);
    await sql('UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = now() WHERE id = $1', [MAPPING]);
    expect(await keepMicrosoftSuccessor(driver, TENANT, HOME, 'granted-1', 'granted-2')).toBe('gone');
    expect(await held()).toEqual({ token: null, permission: null, at: null });
  });
});
