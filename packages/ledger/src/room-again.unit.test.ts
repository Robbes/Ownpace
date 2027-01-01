// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT WAITED FOR ROOM IN THE NEW ACCOUNT GOES ALONG ONCE THERE IS SOME
 * (workplan 0110), on the in-process database, under row security as a pass
 * reads.
 *
 *  1. after a pass that found no room, the first one that writes gives the
 *     items that waited for a decision their tries back, and has every folder start over,
 *     as a press on *Try again* does;
 *  2. of that data type, of that cause, of that migration and that organisation
 *     alone, and never one that somebody left behind;
 *  3. not when nothing was written, and not after a pass that ended on anything
 *     else, or on nothing: a film that never fits is not tried for ever;
 *  4. and with nothing that waits, the cursors stay, so no pass lists it all again.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { MAX_ITEM_ATTEMPTS, type DiscoveryDomain, type FailureCategory, type MappingId, type TenantId } from '@openmig/shared';
import { withTenant } from './db.ts';
import type { LedgerDriver } from './driver.ts';
import { PgLedger } from './ledger.ts';
import { runMigrations } from './migrate.ts';
import { PgMigrationStatusStore } from './migration-status-store.ts';
import { pgliteDriver } from './pglite-driver.ts';
import { letInWhatWaitedForRoom } from './room-again.ts';

// UUID family 0110f011-…, unused elsewhere in the repo.
const P = '0110f011-e29b-41d4-a716-4466554400';
const TENANT = `${P}01` as TenantId;
const ANOTHER = `${P}02` as TenantId;
const MAPPING = `${P}11` as MappingId;
const BESIDE = `${P}12` as MappingId;
const ANOTHERS = `${P}13` as MappingId;

let driver: LedgerDriver;

async function query<T = unknown>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    conn.release();
  }
}

/** A failed item, by its name, for this cause and after this many tries. */
const failed = (name: string, category: FailureCategory, tries: number, over: { tenant?: TenantId; mapping?: MappingId; domain?: DiscoveryDomain; parked?: boolean } = {}) =>
  query(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, attempt_count, last_error, last_error_category, parked_at)
     VALUES ($1, $2, $3, 'INBOX', $4, $4, 'failed', $5, 'the provider’s words', $6, ${over.parked ? 'now()' : 'NULL'})`,
    [over.tenant ?? TENANT, over.mapping ?? MAPPING, over.domain ?? 'email', name, tries, category],
  );

/** Every failed item, with the tries it has had. */
const tries = async () =>
  Object.fromEntries(
    (await query<{ natural_key: string; attempt_count: number; parked: boolean }>(
      `SELECT natural_key, attempt_count, parked_at IS NOT NULL AS parked FROM item WHERE status = 'failed' ORDER BY natural_key`,
    )).map((r) => [r.natural_key, r.parked ? 'parked' : r.attempt_count]),
  );
/** How many folders have a cursor of their own. One that starts over keeps what it had under another key (0092 T45). */
const cursors = async () => (await query<{ n: number }>('SELECT count(*)::int AS n FROM cursor WHERE left(folder_path, 1) <> chr(1)'))[0]!.n;

/** The pass before this one failed on `category`; without one, it got through. */
async function thePassBefore(category?: FailureCategory, domain: DiscoveryDomain = 'email'): Promise<void> {
  await withTenant(driver, TENANT, async (db) => {
    const store = new PgMigrationStatusStore(db);
    await store.initDomainStatus(TENANT, MAPPING, domain);
    await store.markInProgress(TENANT, MAPPING, domain);
    if (category) await store.markFailed(TENANT, MAPPING, domain, 'the provider’s words', 'target', '0110f011', category);
    else await store.markCompleted(TENANT, MAPPING, domain);
    // And the pass that is ending now has begun.
    await store.markInProgress(TENANT, MAPPING, domain);
  });
}
const aPassThatWrote = (written: number, domain: DiscoveryDomain = 'email') =>
  withTenant(driver, TENANT, (db) => letInWhatWaitedForRoom(db, TENANT, MAPPING, domain, written));

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  for (const [n, tenant, mappings] of [
    [1, TENANT, [MAPPING, BESIDE]],
    [2, ANOTHER, [ANOTHERS]],
  ] as const) {
    await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'fixture', 'active')`, [tenant]);
    await query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config) VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}')`,
      [`${P}2${n}`, tenant],
    );
    await query(`INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $2, $3, 'src', 'a@example.org')`, [
      `${P}3${n}`,
      tenant,
      `${P}2${n}`,
    ]);
    for (const mapping of mappings) {
      await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, 'active')`, [mapping, tenant, `${P}3${n}`]);
    }
  }
}, 120_000);
afterAll(async () => {
  await driver?.end();
});
beforeEach(async () => {
  for (const table of ['item', 'cursor', 'migration_status']) await query(`DELETE FROM ${table}`);
  await query(`INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value) VALUES (gen_random_uuid(), $1, $2, 'INBOX', 'c7')`, [
    TENANT,
    MAPPING,
  ]);
});

describe('the first pass that writes after one that found no room', () => {
  it('gives what waited there its tries back, and a full listing to be seen in', async () => {
    await failed('letter one', 'target_full', MAX_ITEM_ATTEMPTS);
    await failed('letter two', 'target_full', MAX_ITEM_ATTEMPTS + 1);
    await failed('letter three', 'target_full', 2);
    await thePassBefore('target_full');

    expect(await aPassThatWrote(1)).toBe(2);
    expect(await tries()).toEqual({ 'letter one': 0, 'letter two': 0, 'letter three': 0 });
    expect(await cursors()).toBe(0);
  });

  it('and nothing else: no other cause, data type, migration or organisation, and not what somebody left behind', async () => {
    await failed('letter', 'target_full', MAX_ITEM_ATTEMPTS);
    await failed('left behind', 'target_full', MAX_ITEM_ATTEMPTS);
    expect(await withTenant(driver, TENANT, (db) => new PgLedger(db).resolveFailure(TENANT, MAPPING, 'left behind', 'accept'))).toBe(true);
    await failed('refused', 'target_refused', MAX_ITEM_ATTEMPTS);
    await failed('a form', 'policy_refused', 1, { parked: true });
    await failed('a film', 'target_full', MAX_ITEM_ATTEMPTS, { domain: 'file' });
    await failed('beside', 'target_full', MAX_ITEM_ATTEMPTS, { mapping: BESIDE });
    await failed('another’s', 'target_full', MAX_ITEM_ATTEMPTS, { tenant: ANOTHER, mapping: ANOTHERS });
    await thePassBefore('target_full');

    expect(await aPassThatWrote(3)).toBe(1);
    expect(await tries()).toEqual({
      letter: 0,
      refused: MAX_ITEM_ATTEMPTS,
      'a form': 'parked',
      'a film': MAX_ITEM_ATTEMPTS,
      beside: MAX_ITEM_ATTEMPTS,
      'another’s': MAX_ITEM_ATTEMPTS,
    });
  });
});

describe('what leaves them waiting', () => {
  const WAITS = { letter: MAX_ITEM_ATTEMPTS };
  beforeEach(() => failed('letter', 'target_full', MAX_ITEM_ATTEMPTS));

  it('a pass that wrote nothing', async () => {
    await thePassBefore('target_full');
    expect(await aPassThatWrote(0)).toBe(0);
    expect(await tries()).toEqual(WAITS);
    expect(await cursors()).toBe(1);
  });

  it.each([
    ['got through', undefined],
    ['failed on a sign-in that ended', 'auth_expired'],
    ['was refused for another reason', 'target_refused'],
  ] as const)('a pass before it that %s', async (_what, category) => {
    await thePassBefore(category);
    expect(await aPassThatWrote(1)).toBe(0);
    expect(await tries()).toEqual(WAITS);
    expect(await cursors()).toBe(1);
  });

  it('a pass before it of another data type that found no room, and a data type no pass has begun', async () => {
    await thePassBefore('target_full', 'file');
    expect(await aPassThatWrote(1)).toBe(0);
    expect(await tries()).toEqual(WAITS);
  });
});

it('with nothing that waits for a decision, the cursors stay where they are', async () => {
  await failed('letter', 'target_full', 2);
  await thePassBefore('target_full');
  expect(await aPassThatWrote(1)).toBe(0);
  expect(await tries()).toEqual({ letter: 2 });
  expect(await cursors()).toBe(1);
});
