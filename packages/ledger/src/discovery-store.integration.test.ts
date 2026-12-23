// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// Integration tests for PgDiscoveryStore (workplan 0013 T2). Requires Postgres with the ledger
// schema + RLS (migration 0014) — run via `pnpm test:integration` (Testcontainers provides
// TEST_DATABASE_URL). Verifies upsert idempotency and cross-tenant RLS isolation (as the non-owner
// `app_user`, the way the discovery job runs in production).
//
// UUID family (discovery T2): d15c0000-e29b-41d4-a716-4466554400xx

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import { createPgDb, withTenant } from './db.ts';
import { PgDiscoveryStore } from './discovery-store.ts';
import * as schemaPg from './schema-pg.ts';
import { inArray } from 'drizzle-orm';
import type { TenantId, MappingId } from '@openmig/shared';

const TEST_DB_URL = process.env.TEST_DATABASE_URL;
if (!TEST_DB_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const TENANT_A = 'd15c0000-e29b-41d4-a716-446655440001' as TenantId;
const TENANT_B = 'd15c0000-e29b-41d4-a716-446655440002' as TenantId;
const MAPPING_A = 'd15c0000-e29b-41d4-a716-446655440011' as MappingId;
const MAPPING_B = 'd15c0000-e29b-41d4-a716-446655440012' as MappingId;

function appUserUrl(url: string): string {
  const u = new URL(url);
  u.username = 'app_user';
  u.password = 'app_password';
  return u.toString();
}

/** Seed the FK chain (connection → mailbox → mapping) for one tenant. */
async function seedTenant(
  db: ReturnType<typeof createPgDb>,
  tenantId: TenantId,
  mappingId: MappingId,
  suffix: string,
): Promise<void> {
  const connId = `d15c0000-e29b-41d4-a716-4466554401${suffix}`;
  const srcMb = `d15c0000-e29b-41d4-a716-4466554402${suffix}`;
  const tgtMb = `d15c0000-e29b-41d4-a716-4466554403${suffix}`;
  await db.insert(schemaPg.tenant).values({ id: tenantId, name: `T-${suffix}`, status: 'active', settings: {} }).onConflictDoNothing();
  await db.insert(schemaPg.connection).values({ id: connId, tenantId, role: 'source', kind: 'imap', displayName: 'src', config: {}, status: 'connected' }).onConflictDoNothing();
  await db.insert(schemaPg.mailbox).values({ id: srcMb, tenantId, connectionId: connId, kind: 'user', status: 'active' }).onConflictDoNothing();
  await db.insert(schemaPg.mailbox).values({ id: tgtMb, tenantId, connectionId: connId, kind: 'user', status: 'active' }).onConflictDoNothing();
  await db.insert(schemaPg.mailboxMapping).values({ id: mappingId, tenantId, sourceMailboxId: srcMb, targetMailboxId: tgtMb, mode: 'mirror', status: 'active' }).onConflictDoNothing();
}

describe('PgDiscoveryStore (0013 T2)', () => {
  let db: ReturnType<typeof createPgDb>;
  let appPool: Pool;

  beforeAll(async () => {
    db = createPgDb(TEST_DB_URL);
    appPool = new Pool({ connectionString: appUserUrl(TEST_DB_URL) });
    await seedTenant(db, TENANT_A, MAPPING_A, '01');
    await seedTenant(db, TENANT_B, MAPPING_B, '02');
  });

  afterAll(async () => {
    await appPool.end();
    await db.close();
  });

  beforeEach(async () => {
    await db
      .delete(schemaPg.migrationDiscovery)
      .where(inArray(schemaPg.migrationDiscovery.tenantId, [TENANT_A, TENANT_B]));
  });

  it('upserts idempotently: re-discovery overwrites the same row', async () => {
    const store = new PgDiscoveryStore(db);
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'email', {
      collections: 2,
      items: 10,
      bytes: 1000,
      perCollection: [{ name: 'INBOX', items: 8, bytes: 800 }, { name: 'Sent', items: 2, bytes: 200 }],
    });
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'email', { collections: 3, items: 25 });

    const rows = await store.getDiscovery(TENANT_A, MAPPING_A);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ domain: 'email', collections: 3, items: 25 });
    // The second pass had no bytes → the column is cleared.
    expect(rows[0]?.bytes).toBeUndefined();
  });

  it("round-trips Gmail's own count inside its All Mail row, and reads none for a pass without it", async () => {
    // The figure Confirm shows beside what will be copied (the owner,
    // 2026-11-24). It has no column: it travels inside `perCollection`, on the
    // collection it was read from, and the read totals it.
    const store = new PgDiscoveryStore(db);
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'email', {
      collections: 2,
      items: 12,
      sourceTotal: 30,
      perCollection: [
        { name: 'INBOX', items: 10 },
        { name: 'Archive', items: 2, sourceTotal: 30 },
      ],
    });
    let rows = await store.getDiscovery(TENANT_A, MAPPING_A);
    expect(rows[0]?.sourceTotal).toBe(30);
    expect(rows[0]?.items).toBe(12);

    // A source with no such folder: absent, never 0.
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'email', {
      collections: 1,
      items: 10,
      perCollection: [{ name: 'INBOX', items: 10 }],
    });
    rows = await store.getDiscovery(TENANT_A, MAPPING_A);
    expect(rows[0]).not.toHaveProperty('sourceTotal');
  });

  it('round-trips the generated-id count, and clears it when a later pass finds none', async () => {
    // This is the number that tells a customer how many of their messages we
    // had to give an ID to. Losing it in persistence would put us back to the
    // silent behaviour it exists to replace.
    const store = new PgDiscoveryStore(db);
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'email', {
      collections: 1,
      items: 40,
      generatedIdItems: 3,
      perCollection: [{ name: 'INBOX', items: 40, generatedIdItems: 3 }],
    });

    let rows = await store.getDiscovery(TENANT_A, MAPPING_A);
    expect(rows[0]?.generatedIdItems).toBe(3);
    expect(rows[0]?.perCollection?.[0]?.generatedIdItems).toBe(3);
    // A subset of the approved total, exactly as discoverSource reports it.
    expect(rows[0]?.items).toBe(40);

    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'email', { collections: 1, items: 43 });
    rows = await store.getDiscovery(TENANT_A, MAPPING_A);
    // Undefined, not a stale 3: the new pass found none.
    expect(rows[0]?.generatedIdItems).toBeUndefined();
  });

  it('stores multiple domains and returns them ordered by domain', async () => {
    const store = new PgDiscoveryStore(db);
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'email', { collections: 1, items: 5 });
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'file', { collections: 2, items: 9, bytes: 4096 });
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'calendar', { collections: 1, items: 3 });

    const rows = await store.getDiscovery(TENANT_A, MAPPING_A);
    expect(rows.map((r) => r.domain)).toEqual(['calendar', 'email', 'file']);
    expect(rows.find((r) => r.domain === 'file')?.bytes).toBe(4096);
  });

  it('records a verbatim error without clobbering prior counts', async () => {
    const store = new PgDiscoveryStore(db);
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'contact', { collections: 1, items: 7 });
    await store.recordDiscoveryError(TENANT_A, MAPPING_A, 'contact', 'CardDAV 401 Unauthorized');

    const rows = await store.getDiscovery(TENANT_A, MAPPING_A);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ domain: 'contact', items: 7, lastError: 'CardDAV 401 Unauthorized' });
  });

  it('leaves discoveredAt on the pass that took the counts, not on the one that failed', async () => {
    // `discoveredAt` means WHEN THESE COUNTS WERE TAKEN. Re-stamping it here
    // re-dated numbers the failing attempt never took — and the confirm screen
    // prints it as when the migration was last checked, so an owner whose
    // latest pass died on a rate-budget error read the older count as today's
    // (2026-09-08).
    const store = new PgDiscoveryStore(db);
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'file', { collections: 3, items: 95_734 });
    const counted = (await store.getDiscovery(TENANT_A, MAPPING_A)).find((r) => r.domain === 'file')
      ?.discoveredAt;
    expect(counted).toBeTruthy();

    // `now()` is transaction-scoped in Postgres, so the two writes need
    // separate statements AND a real gap for a moved timestamp to be visible.
    await new Promise((resolve) => setTimeout(resolve, 25));
    await store.recordDiscoveryError(TENANT_A, MAPPING_A, 'file', 'relation "rate_budget" does not exist');

    const after = (await store.getDiscovery(TENANT_A, MAPPING_A)).find((r) => r.domain === 'file');
    expect(after).toMatchObject({
      items: 95_734,
      lastError: 'relation "rate_budget" does not exist',
      discoveredAt: counted,
    });

    // A pass that succeeds afterwards DOES move it: the counts are new.
    await new Promise((resolve) => setTimeout(resolve, 25));
    await store.upsertDiscovery(TENANT_A, MAPPING_A, 'file', { collections: 3, items: 95_800 });
    const recounted = (await store.getDiscovery(TENANT_A, MAPPING_A)).find((r) => r.domain === 'file');
    expect(recounted?.discoveredAt).not.toBe(counted);
    expect(recounted?.lastError).toBeUndefined();
  });

  it('forgets the counts of the data types it is asked about, and no other’s (as app_user)', async () => {
    // Copy everything (workplan 0170 §5.3): mail, files and calendars were
    // counted over the last 90 days, contacts whole.
    const forget = (as: TenantId) =>
      withTenant(appPool, as, (txDb) =>
        new PgDiscoveryStore(txDb).forgetDiscovery(TENANT_A, MAPPING_A, ['email', 'file', 'calendar']),
      );
    const store = new PgDiscoveryStore(db);
    for (const domain of ['email', 'file', 'contact'] as const) {
      await store.upsertDiscovery(TENANT_A, MAPPING_A, domain, { collections: 1, items: 10 });
    }
    await store.upsertDiscovery(TENANT_B, MAPPING_B, 'email', { collections: 1, items: 10 });

    // Asked by another organisation, nothing goes.
    await forget(TENANT_B);
    expect(await store.getDiscovery(TENANT_A, MAPPING_A)).toHaveLength(3);

    await forget(TENANT_A);
    expect((await store.getDiscovery(TENANT_A, MAPPING_A)).map((r) => r.domain)).toEqual(['contact']);
    expect(await store.getDiscovery(TENANT_B, MAPPING_B)).toHaveLength(1);
  });

  it('enforces RLS: a tenant cannot see another tenant’s discovery (as app_user)', async () => {
    // Insert tenant A's discovery as app_user within tenant A's context (exercises the INSERT policy).
    await withTenant(appPool, TENANT_A, async (txDb) => {
      await new PgDiscoveryStore(txDb).upsertDiscovery(TENANT_A, MAPPING_A, 'email', { collections: 1, items: 42 });
    });

    // Tenant A sees its row…
    const asA = await withTenant(appPool, TENANT_A, (txDb) => new PgDiscoveryStore(txDb).getDiscovery(TENANT_A, MAPPING_A));
    expect(asA).toHaveLength(1);
    expect(asA[0]?.items).toBe(42);

    // …tenant B cannot (RLS filters it out).
    const asB = await withTenant(appPool, TENANT_B, (txDb) => new PgDiscoveryStore(txDb).getDiscovery(TENANT_A, MAPPING_A));
    expect(asB).toHaveLength(0);
  });

  it('enforces RLS: cross-tenant INSERT is rejected (as app_user)', async () => {
    // While in tenant B's context, try to write a row for tenant A → WITH CHECK fails.
    await expect(
      withTenant(appPool, TENANT_B, async (txDb) => {
        await new PgDiscoveryStore(txDb).upsertDiscovery(TENANT_A, MAPPING_A, 'email', { collections: 1, items: 1 });
      }),
    ).rejects.toThrow();

    // Nothing was written for tenant A.
    const rows = await new PgDiscoveryStore(db).getDiscovery(TENANT_A, MAPPING_A);
    expect(rows).toHaveLength(0);
  });
});
