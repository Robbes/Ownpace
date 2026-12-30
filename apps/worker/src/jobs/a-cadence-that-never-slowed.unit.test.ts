// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CADENCE THAT NEVER SLOWED (2026-12-30; workplan 0157 T7).
 *
 * The owner decided on 2026-10-05 that a migration on *Automatic* looks every
 * hour for 14 days once everything is copied, then every 6 hours, and once a
 * day from 30 days on. It was built and it never happened. The days were
 * counted from `migration_status.completed_at`, taken for the moment the first
 * copy finished. `markCompleted` writes that column at the end of EVERY pass
 * that gets through, so each hourly pass set the count back to nothing. The
 * hourly passes went on for as long as a migration ran, and the mail that says
 * *we look less often* was never due.
 *
 * Every test of the cadence wrote `completed_at` by hand, 20 or 35 days back,
 * and none ran the pass that follows. So here a pass follows, by the store's
 * own `markCompleted`, and what is asked is what the product asks: the tick's
 * own statement, with the tick's own parameters, and the morning's own claim.
 *
 * On PGlite as `app_user`, with the managed tables.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgMigrationStatusStore, pgliteDriver, runMigrations, withTenant, type LedgerDriver } from '@openmig/ledger';
import { BILLABLE_RUN_KINDS, runManagedMigrations } from '@openmig/managed';
import { FAILURE_WINDOW_MINUTES, SELF_HEALING_CATEGORIES } from '@openmig/orchestration/failing-backoff';
import { automaticSince, automaticStep } from '@openmig/orchestration/sync-due';
import {
  PASS_RUNNING_STATES,
  UNREAD_NOTE_PREFIX,
  type DiscoveryDomain,
  type MappingId,
  type TenantId,
} from '@openmig/shared';
import { claimSlowerSteps } from './the-slower-cadence-email.ts';

// UUID family 0157c7e1-…, unused elsewhere in the repo.
const U = (n: string) => `0157c7e1-e29b-41d4-a716-4466554408${n}`;
const TENANT = U('01') as TenantId;
const CONN = U('11');
const BOX = U('21');
/** In step for 40 days, on a row an older build left: only `completed_at`. */
const LONG_IN_STEP = U('31') as MappingId;
/** In step for 20 days, its first copy finished by this build. */
const THREE_WEEKS = U('32') as MappingId;
/** Mail in step for 40 days, and files that finished their first copy yesterday. */
const FILES_JUST_IN = U('33') as MappingId;

const DAY = 24 * 60 * 60_000;

let driver: LedgerDriver;
let tick: typeof import('./managed-sync-tick.ts');

async function q<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(sql, params)).rows;
  } finally {
    await conn.release();
  }
}

/** A pass over this data type that gets through, as `run-delta-sync.ts` writes its end. */
const aPassGetsThrough = (mapping: MappingId, domain: DiscoveryDomain) =>
  withTenant(driver, TENANT, async (db) => {
    const store = new PgMigrationStatusStore(db);
    await store.initDomainStatus(TENANT, mapping, domain);
    await store.markInProgress(TENANT, mapping, domain);
    await store.markCompleted(TENANT, mapping, domain);
  });

/** Every moment the row keeps, moved back: what the days in between would have made of it. */
const daysPass = (mapping: MappingId, days: number) =>
  q(
    `UPDATE migration_status
        SET completed_at = completed_at - ($2::int * interval '1 day'),
            first_completed_at = first_completed_at - ($2::int * interval '1 day')
      WHERE mapping_id = $1`,
    [mapping, days],
  );

async function migration(id: MappingId, name: string, domains: readonly DiscoveryDomain[]) {
  await q(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name) VALUES ($1,$2,$3,'active',$4)`,
    [id, TENANT, BOX, name],
  );
  for (const domain of domains) {
    await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [
      TENANT,
      id,
      domain,
    ]);
  }
}

/** What the tick reads as the end of this migration's first copy, by its own statement. */
async function whatTheTickReads(mapping: MappingId): Promise<Date | null> {
  const rows = await q<{ id: string; first_copy_done_at: Date | string | null }>(tick.ACTIVE_MAPPINGS_SQL, [
    tick.STALE_RUN_AFTER_MS,
    [...SELF_HEALING_CATEGORIES],
    FAILURE_WINDOW_MINUTES,
    [...BILLABLE_RUN_KINDS],
    [...PASS_RUNNING_STATES],
    UNREAD_NOTE_PREFIX,
  ]);
  const at = rows.find((r) => r.id === mapping)?.first_copy_done_at ?? null;
  return at === null ? null : new Date(at);
}

const stepNow = async (mapping: MappingId) => {
  const now = new Date();
  return automaticStep(automaticSince(false, await whatTheTickReads(mapping), null), now);
};

const days = (at: Date | null) => (at === null ? null : Math.round((Date.now() - at.getTime()) / DAY));

beforeAll(async () => {
  // Importing the tick opens a pool at import; it is never used here.
  process.env.SYSTEM_DATABASE_URL ??= 'postgres://unused:unused@localhost:5432/none';
  process.env.APP_DATABASE_URL ??= 'postgres://unused:unused@tick.test.invalid/none';
  tick = await import('./managed-sync-tick.ts');

  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await q(`INSERT INTO tenant (id, name, status) VALUES ($1, 'Familie Jansen', 'active')`, [TENANT]);
  await q(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','gmail','family','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await q(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','family@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  await migration(LONG_IN_STEP, 'Long in step', ['email']);
  await migration(THREE_WEEKS, 'Three weeks', ['email']);
  await migration(FILES_JUST_IN, 'Files just in', ['email', 'file']);

  // The row an older build left: the end of its last pass, and nothing else.
  await q(
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at)
     VALUES ($1,$2,'email','completed', now() - interval '40 days')`,
    [TENANT, LONG_IN_STEP],
  );
  await aPassGetsThrough(LONG_IN_STEP, 'email');

  await aPassGetsThrough(THREE_WEEKS, 'email');
  await daysPass(THREE_WEEKS, 20);
  await aPassGetsThrough(THREE_WEEKS, 'email');

  await aPassGetsThrough(FILES_JUST_IN, 'email');
  await daysPass(FILES_JUST_IN, 39);
  await aPassGetsThrough(FILES_JUST_IN, 'email');
  await aPassGetsThrough(FILES_JUST_IN, 'file');
  await daysPass(FILES_JUST_IN, 1);
  await aPassGetsThrough(FILES_JUST_IN, 'email');
  await aPassGetsThrough(FILES_JUST_IN, 'file');
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

describe('a migration on Automatic whose passes go on getting through', () => {
  it('is looked at once a day after 40 days in step, though a pass got through just now', async () => {
    expect(days(await whatTheTickReads(LONG_IN_STEP))).toBe(40);
    expect(await stepNow(LONG_IN_STEP)).toBe('daily');
  });

  it('is looked at every 6 hours after 20 days', async () => {
    expect(days(await whatTheTickReads(THREE_WEEKS))).toBe(20);
    expect(await stepNow(THREE_WEEKS)).toBe('six-hourly');
  });

  it('counts from the last of its data types to finish a first copy', async () => {
    expect(days(await whatTheTickReads(FILES_JUST_IN))).toBe(1);
    expect(await stepNow(FILES_JUST_IN)).toBe('hourly');
  });

  it('says both slower steps in the morning, and nothing of the one whose files are just in', async () => {
    const claimed = await withTenant(driver, TENANT, (db) => claimSlowerSteps(db, TENANT, new Date(), 'alpha'));
    expect(claimed.kind).toBe('claimed');
    expect(claimed.kind === 'claimed' ? claimed.migrations.map((m) => [m.mapping.name, m.step]) : []).toEqual([
      ['Long in step', 'daily'],
      ['Three weeks', 'six-hourly'],
    ]);
  });

  it('keeps saying when a pass last got through, which the screens show as the last sync', async () => {
    const rows = await q<{ recent: boolean }>(
      `SELECT completed_at > now() - interval '1 hour' AS recent FROM migration_status WHERE mapping_id = ANY($1::uuid[])`,
      [[LONG_IN_STEP, THREE_WEEKS, FILES_JUST_IN]],
    );
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.recent)).toBe(true);
  });
});
