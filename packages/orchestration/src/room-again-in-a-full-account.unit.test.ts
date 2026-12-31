// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ROOM AGAIN IN AN ACCOUNT THAT WAS FULL, ON THE APPLIANCE (workplan 0110).
 *
 * What is let in, and when, is `letInWhatWaitedForRoom`'s
 * (`room-again.unit.test.ts` in the ledger). The hosted runner asks it where a
 * data type's pass ends (`a-full-account-told-to-its-organisation`). This holds
 * the appliance's runner to the same: it asks before the data type's row is
 * written, which forgets that the pass before found no room. Asked after, it
 * would never let anything in.
 *
 * Through the real `runAllDomains`, on the in-process database, with the real
 * status store. Only the calendar's own pass is stood in for.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PgMigrationStatusStore, createPgliteDb, runMigrations, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { MAX_ITEM_ATTEMPTS, log, parseMappingConfig, type MappingId, type TenantId } from '@openmig/shared';
import { phasesOfTheMigration } from '@openmig/shared';

const next = vi.hoisted(() => ({ created: 1, updated: 0 }));
vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  runCalendarSync: async () => ({
    collectionsListed: 1,
    scanned: 1,
    created: next.created,
    skipped: 0,
    adopted: 0,
    updated: next.updated,
    failed: 0,
    moved: 0,
    deletions: [],
  }),
}));
const { runAllDomains } = await import('./orchestration.ts');

const P = '0110f0a1-e29b-41d4-a716-4466554400';
const TENANT = `${P}01` as TenantId;
const MAPPING = `${P}31` as MappingId;
const PASSWORD_ENV = 'A_PASSWORD_FOR_THE_ROOM_AGAIN_TEST';
const dav = {
  type: 'caldav',
  url: 'https://cloud.example.invalid/remote.php/dav',
  user: 'someone',
  auth: { kind: 'login', passwordFromEnv: PASSWORD_ENV },
};

let driver: LedgerDriver;
let ledgerDb: PgDatabase;
async function query<T = unknown>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    conn.release();
  }
}
const tries = async () => (await query<{ n: number }>(`SELECT attempt_count AS n FROM item WHERE status = 'failed'`)).map((r) => r.n);

beforeAll(async () => {
  process.env[PASSWORD_ENV] = 'not-a-real-password';
  ({ driver, db: ledgerDb } = await createPgliteDb({}));
  await runMigrations({ driver, logger: () => {} });
  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'fixture', 'active')`, [TENANT]);
  await query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config) VALUES ($1, $2, 'source', 'caldav', 'fixture', 'connected', '{}')`,
    [`${P}11`, TENANT],
  );
  await query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [`${P}21`, TENANT, `${P}11`]);
  await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, 'active')`, [MAPPING, TENANT, `${P}21`]);
}, 120_000);
afterAll(async () => {
  delete process.env[PASSWORD_ENV];
  await driver?.end();
});
/** The passes before this one found no room, until an appointment had used up its tries. */
beforeEach(async () => {
  await query('DELETE FROM item');
  await query('DELETE FROM migration_status');
  await query(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, attempt_count, last_error, last_error_category)
     VALUES ($1, $2, 'calendar', 'work', 'dentist', 'dentist', 'failed', $3, 'status 507', 'target_full')`,
    [TENANT, MAPPING, MAX_ITEM_ATTEMPTS],
  );
  const statuses = new PgMigrationStatusStore(ledgerDb);
  await statuses.initDomainStatus(TENANT, MAPPING, 'calendar');
  // Copied once before, so this pass owes no last 90 days first (workplan 0170).
  await statuses.markCompleted(TENANT, MAPPING, 'calendar');
  await statuses.markFailed(TENANT, MAPPING, 'calendar', 'status 507', 'target', '0110f0a1', 'target_full');
});
afterEach(() => vi.restoreAllMocks());

const pass = () =>
  runAllDomains(
    parseMappingConfig({ tenantId: TENANT, mappingId: MAPPING, source: dav, target: dav, domains: { calendar: { enabled: true, source: dav, target: dav } } }),
    new PgMigrationStatusStore(ledgerDb),
    phasesOfTheMigration('active'),
    async () => ({ anyRuns: true, grantWithdrawnAt: null, phaseOf: phasesOfTheMigration('active') }),
    { ledgerDb },
  );

describe("the appliance's pass over a data type whose new account was full", () => {
  it.each([
    ['made an item', { created: 1, updated: 0 }],
    ['changed a copy', { created: 0, updated: 1 }],
  ])('that %s: what waited is tried again, and it says so', async (_what, wrote) => {
    Object.assign(next, wrote);
    const said = vi.spyOn(log, 'info').mockImplementation(() => {});

    await pass();

    expect(await tries()).toEqual([0]);
    expect(said.mock.calls.map((c) => c.join(' ')).filter((l) => l.includes('there is room in the new account again'))).toEqual([
      expect.stringContaining('so 1 item(s) that did not fit there before are tried again on the next pass'),
    ]);
    expect(await query(`SELECT state, last_error_category FROM migration_status WHERE domain = 'calendar'`)).toEqual([{ state: 'completed', last_error_category: null }]);
  });

  it('that wrote nothing: it goes on waiting', async () => {
    Object.assign(next, { created: 0, updated: 0 });
    await pass();
    expect(await tries()).toEqual([MAX_ITEM_ATTEMPTS]);
  });
});
