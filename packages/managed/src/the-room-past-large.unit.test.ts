// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ROOM PAST LARGE (workplan 0180 T3, T4, T7; ADR-0014, *Amendment
 * 2026-11-30*): managed migration 0069 and `ceiling-override.ts`.
 *
 * The owner decided on 2026-11-24 that there are four plans, that past Large
 * the operator gives one organisation its room, and that an organisation that
 * picked Extra large during the Alpha becomes a pick of Large with room for 50
 * at the same time and 15 TB until the end of the Alpha. So:
 *
 *  - 0069, run over a database that holds picks and yeses of Extra large,
 *    moves each pick to Large at Large's price, keeps its id, who and when,
 *    gives each such organisation the room, with the former plan in its note,
 *    and deletes, drops and narrows nothing: a yes of Extra large stays as it
 *    was written, and the CHECKs still accept `xl`;
 *  - managed 0071 (workplan 0180 L1, alpha.32), which narrows those CHECKs,
 *    refuses a database that still holds such a yes, first and with the
 *    count, and changes nothing (`the-plans-refuse-extra-large` holds the
 *    narrowing itself);
 *  - the readers read that history as Large, with the room on top;
 *  - the table holds one row per organisation, which the organisation reads
 *    and nothing on the request path writes, within its ranges, and a room
 *    past its day is no room.
 *
 * PGlite as `app_user`, both chains; the first part stages the managed chain
 * before 0069, as `the-alphas-data-does-not-count` does before 0040, and then
 * runs it to 0070, the last file before 0071. The names are invented.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver, runMigrations, withTenant } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import type { TenantId } from '@openmig/shared';
import {
  MANAGED_ADVISORY_LOCK_KEY,
  MANAGED_BOOKKEEPING_TABLE,
  managedMigrationsDir,
  runManagedMigrations,
} from './migrate-managed.ts';
import { readCeilingOverride, readStandingRoom, standingRoom } from './ceiling-override.ts';
import { PgDataAllowanceStore, readAllowance, readCeiling } from './data-ceiling.ts';
import { PgTierPickStore } from './tier-pick.ts';
import { readBilledNow } from './pace.ts';
import { tierAPathBringsBack } from './billed-tier.ts';

// UUID family 0180a000-…, unused elsewhere in the repo.
const PICKED_XL = '0180a000-e29b-41d4-a716-446655440001' as TenantId;
const SAID_YES_XL = '0180a000-e29b-41d4-a716-446655440002' as TenantId;
const ON_LARGE = '0180a000-e29b-41d4-a716-446655440003' as TenantId;
const BOUGHT_XL_BAND = '0180a000-e29b-41d4-a716-446655440004' as TenantId;
const NOTHING = '0180a000-e29b-41d4-a716-446655440005' as TenantId;
const ROOMY = '0180a000-e29b-41d4-a716-446655440006' as TenantId;
const ENDED = '0180a000-e29b-41d4-a716-446655440007' as TenantId;

const PICKED_AT = '2026-10-21T09:00:00.000Z';
const NOW = new Date('2026-11-30T12:00:00Z');

let driver: LedgerDriver;

async function owner(statement: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  const conn = await driver.acquire();
  try {
    return ((await conn.query(statement, params)) as { rows: Record<string, unknown>[] }).rows;
  } finally {
    await conn.release();
  }
}

/** Every row of a table, as text, in a stable order: what "nothing was lost" is checked against. */
const snapshot = async (table: string) =>
  (await owner(`SELECT to_jsonb(t)::text AS row FROM ${table} t ORDER BY 1`)).map((r) => r.row);

let allowanceBefore: unknown[];
let picksBefore: Record<string, unknown>[];

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  // Every managed migration before 0069, so the rows of Extra large exist first.
  await runManagedBefore('0069');
  for (const [id, name] of [
    [PICKED_XL, 'Picked XL BV'],
    [SAID_YES_XL, 'Said Yes BV'],
    [ON_LARGE, 'On Large BV'],
    [BOUGHT_XL_BAND, 'Band BV'],
    [NOTHING, 'Nothing BV'],
    [ROOMY, 'Roomy BV'],
    [ENDED, 'Ended BV'],
  ]) {
    await owner(`INSERT INTO tenant (id, name, status) VALUES ($1, $2, 'active')`, [id, name]);
  }
  // A pick of Extra large with its yes, as the Billing page recorded one before 2026-11-24.
  await owner(
    `INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1, 'xl', 80, 'member-1', $2)`,
    [PICKED_XL, PICKED_AT],
  );
  await owner(
    `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis, consented_at)
     VALUES ($1, 'tier', 'xl', 15000, 80, 'member-1', 'pick', $2)`,
    [PICKED_XL, PICKED_AT],
  );
  // A yes to Extra large at the data ceiling, with no pick.
  await owner(
    `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis)
     VALUES ($1, 'tier', 'xl', 15000, 80, 'member-2', 'data')`,
    [SAID_YES_XL],
  );
  // A pick of Large, which 0069 leaves alone.
  await owner(
    `INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1, 'large', 40, 'member-3', $2)`,
    [ON_LARGE, PICKED_AT],
  );
  // A band bought on Extra large, on Large: a band keeps its size and needs no room.
  await owner(
    `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis)
     VALUES ($1, 'tier', 'large', 6000, 40, 'member-4', 'data'), ($1, 'top_up', 'xl', 15000, 80, 'member-4', 'data')`,
    [BOUGHT_XL_BAND],
  );
  allowanceBefore = await snapshot('data_allowance');
  picksBefore = await owner(`SELECT id, tenant_id, picked_by, picked_at FROM tier_pick ORDER BY id`);

  // To the last file before 0071, which refuses the yeses of Extra large kept here.
  const applied = await runManagedBefore('0071');
  expect(applied).toContain('0069_four_plans_and_the_room_past_large.sql');
}, 180_000);

/** The managed chain's files before `stop`, applied; the names of those applied now. */
async function runManagedBefore(stop: string): Promise<readonly string[]> {
  const before = mkdtempSync(join(tmpdir(), `managed-before-${stop}-`));
  try {
    for (const file of readdirSync(managedMigrationsDir())) {
      if (file.endsWith('.sql') && file < stop) cpSync(join(managedMigrationsDir(), file), join(before, file));
    }
    const { applied } = await runMigrations({
      driver,
      logger: () => {},
      migrationsDir: before,
      bookkeepingTable: MANAGED_BOOKKEEPING_TABLE,
      advisoryLockKey: MANAGED_ADVISORY_LOCK_KEY,
    });
    return applied;
  } finally {
    rmSync(before, { recursive: true, force: true });
  }
}

afterAll(async () => {
  await driver?.end();
});

describe('managed 0069 over a database that holds Extra large', () => {
  it('moves each pick of Extra large to a pick of Large, at Large’s €40, keeping its id, who and when', async () => {
    const [moved] = await owner(`SELECT tier_id, price_eur, picked_by, picked_at FROM tier_pick WHERE tenant_id = $1`, [PICKED_XL]);
    expect(moved).toMatchObject({ tier_id: 'large', price_eur: 40, picked_by: 'member-1' });
    expect(new Date(String(moved!.picked_at)).toISOString()).toBe(PICKED_AT);
    expect(await owner(`SELECT id, tenant_id, picked_by, picked_at FROM tier_pick ORDER BY id`)).toEqual(picksBefore);
    expect(await owner(`SELECT 1 FROM tier_pick WHERE tier_id = 'xl'`)).toEqual([]);
    // The pick of Large stands as it was.
    expect(await owner(`SELECT tier_id, price_eur FROM tier_pick WHERE tenant_id = $1`, [ON_LARGE])).toEqual([
      { tier_id: 'large', price_eur: 40 },
    ]);
  });

  it('gives each organisation that picked Extra large the room until the end of the Alpha, with the former plan in its note', async () => {
    const [room] = await owner(`SELECT paths, data_gb, until, set_by, note FROM ceiling_override WHERE tenant_id = $1`, [PICKED_XL]);
    expect(room).toMatchObject({ paths: 50, data_gb: 15000, until: null, set_by: 'managed migration 0069' });
    expect(String(room!.note)).toMatch(/^was xl until the four plans \(2026-11-24\)/);
    expect(String(room!.note)).toContain('€80 a month');
    expect(String(room!.note)).toContain('until the end of the Alpha');
  });

  it('gives the same to an organisation whose yes named Extra large, and none to anybody else', async () => {
    const [yes] = await owner(`SELECT paths, data_gb, note FROM ceiling_override WHERE tenant_id = $1`, [SAID_YES_XL]);
    expect(yes).toMatchObject({ paths: 50, data_gb: 15000 });
    expect(String(yes!.note)).toMatch(/^was xl until the four plans \(2026-11-24\): a yes to Extra large/);
    for (const other of [ON_LARGE, BOUGHT_XL_BAND, NOTHING]) {
      expect(await owner(`SELECT 1 FROM ceiling_override WHERE tenant_id = $1`, [other]), other).toEqual([]);
    }
  });

  it('keeps every yes as it was written: no row of data_allowance is moved or lost', async () => {
    expect(await snapshot('data_allowance')).toEqual(allowanceBefore);
    expect(await owner(`SELECT count(*)::int AS n FROM data_allowance WHERE tier_id = 'xl'`)).toEqual([{ n: 3 }]);
  });

  it('keeps the CHECKs accepting xl, so history stays readable', async () => {
    await owner(
      `INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by) VALUES ($1, 'xl', 80, 'history')`,
      [NOTHING],
    );
    await owner(`DELETE FROM tier_pick WHERE tenant_id = $1 AND picked_by = 'history'`, [NOTHING]);
    const checks = await owner(
      `SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname IN ('data_allowance_tier_check', 'tier_pick_tier_check', 'contract_withdrawal_tier_check', 'credit_draw_tier_check')
        ORDER BY conname`,
    );
    expect(checks).toHaveLength(4);
    for (const c of checks) expect(String(c.def), String(c.conname)).toContain("'xl'");
  });

  it('applies once: a second run to 0070 applies nothing', async () => {
    expect(await runManagedBefore('0071')).toEqual([]);
  });

  it('is followed by 0071, which refuses these yeses of Extra large first, with the count, and changes nothing', async () => {
    const constraints = `SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname LIKE '%_tier_check' ORDER BY conname`;
    const checksBefore = await owner(constraints);
    const refused = await runManagedMigrations({ driver, logger: () => {} }).then(
      () => null,
      (e: unknown) => e as Error & { cause?: Error },
    );
    expect(refused, '0071 applied over rows of xl').not.toBeNull();
    expect(`${refused!.message} ${refused!.cause?.message ?? ''}`).toMatch(
      /managed 0071 refused, nothing changed: rows still hold the plan xl \(data_allowance 3, tier_pick 0, contract_withdrawal 0, credit_draw 0\)/,
    );
    expect(await owner(constraints)).toEqual(checksBefore);
    expect(await snapshot('data_allowance')).toEqual(allowanceBefore);
    expect(await owner(`SELECT 1 FROM ${MANAGED_BOOKKEEPING_TABLE} WHERE version LIKE '0071%'`)).toEqual([]);
  });
});

describe('the readers, over what 0069 left', () => {
  it('read a yes of Extra large as Large, with the room on top: 15 TB, and Large’s own 120 at the same time', async () => {
    const a = await withTenant(driver, PICKED_XL, (db) => readAllowance(db, PICKED_XL, NOW));
    expect(a.tier.id).toBe('large');
    // The room 0069 set is 50 at the same time; since 2026-12-06 Large runs
    // 120 (ten people), and a room never lowers a ceiling, so Large's applies.
    expect(a.paths).toBe(120);
    expect(a.ceilingGb).toBe(15000);
    expect(a.room).toEqual({ paths: 50, dataGb: 15000, until: null });
    const grants = await withTenant(driver, SAID_YES_XL, (db) => new PgDataAllowanceStore(db).grants(SAID_YES_XL));
    expect(grants).toEqual([{ kind: 'tier', tierId: 'large', bandGb: 15000 }]);
  });

  it('read a band bought on Extra large at its size, on top of the plan', async () => {
    const c = await withTenant(driver, BOUGHT_XL_BAND, (db) => readCeiling(db, BOUGHT_XL_BAND, NOW));
    // Large's 6 TB is 6,144 GB since a TB is 1,024 of them (the owner, 2026-12-29); the band keeps the number it was bought with.
    expect(c.allowance).toMatchObject({ tier: { id: 'large' }, topUps: 1, topUpGb: 15000, ceilingGb: 6144 + 15000, room: null });
  });

  it('read the moved pick as Large, the least a month with a migration bills', async () => {
    const picks = await withTenant(driver, PICKED_XL, (db) => new PgTierPickStore(db).picks(PICKED_XL));
    expect(picks.map((p) => p.tierId)).toEqual(['large']);
    const billed = await withTenant(driver, PICKED_XL, (db) => readBilledNow(db, PICKED_XL, NOW));
    // The plan chosen is Large. Nothing runs here, so it rests this month (the
    // owner, 2026-12-29), and the first migration that starts brings it back.
    expect(billed.floor.now?.id).toBe('large');
    expect(billed.billed.tier.id).toBe('free');
    expect(tierAPathBringsBack(billed.measured, billed.allowance, billed.floor)).toEqual({
      tier: expect.objectContaining({ id: 'large' }),
      by: 'picked',
    });
    expect(billed.allowance.tier.id).toBe('large');
  });
});

describe("the operator's room, as the table holds it", () => {
  beforeAll(async () => {
    await owner(
      `INSERT INTO ceiling_override (tenant_id, paths, data_gb, until, set_by, note)
       VALUES ($1, 40, 10000, '2027-01-01T00:00:00Z', 'operator.sh fixture', 'quoted past Large'),
              ($2, 40, 10000, '2026-11-01T00:00:00Z', 'operator.sh fixture', 'a week of room')`,
      [ROOMY, ENDED],
    );
  });

  it('is read by its own organisation, and by nobody else', async () => {
    const own = await withTenant(driver, ROOMY, (db) => readCeilingOverride(db, ROOMY));
    const other = await withTenant(driver, NOTHING, (db) => readCeilingOverride(db, ROOMY));
    expect(own).toMatchObject({ paths: 40, dataGb: 10000, setBy: 'operator.sh fixture', note: 'quoted past Large' });
    expect(own!.until?.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(other).toBeUndefined();
  });

  it('stands until its day, and is no room after it', async () => {
    expect(await withTenant(driver, ROOMY, (db) => readStandingRoom(db, ROOMY, NOW))).toEqual({
      paths: 40,
      dataGb: 10000,
      until: new Date('2027-01-01T00:00:00Z'),
    });
    expect(await withTenant(driver, ENDED, (db) => readStandingRoom(db, ENDED, NOW))).toBeNull();
    const ended = await withTenant(driver, ENDED, (db) => readAllowance(db, ENDED, NOW));
    expect(ended).toMatchObject({ tier: { id: 'free' }, paths: 12, ceilingGb: 150, room: null });
    // At its last moment it still stands; at the moment named, it does not.
    const until = new Date('2027-01-01T00:00:00Z');
    expect(standingRoom({ paths: 40, dataGb: 10000, until }, new Date(until.getTime() - 1))).not.toBeNull();
    expect(standingRoom({ paths: 40, dataGb: 10000, until }, until)).toBeNull();
    expect(standingRoom({ paths: 40, dataGb: 10000, until: null }, new Date('2099-01-01T00:00:00Z'))).not.toBeNull();
    expect(standingRoom(undefined, NOW)).toBeNull();
  });

  it('cannot be written as app_user, even for its own organisation', async () => {
    for (const statement of [
      `INSERT INTO ceiling_override (tenant_id, paths, data_gb, set_by) VALUES ('${NOTHING}', 500, 500000, 'me')`,
      `UPDATE ceiling_override SET paths = 500`,
      `DELETE FROM ceiling_override`,
    ]) {
      const as = statement.includes(NOTHING) ? NOTHING : ROOMY;
      const refused = await withTenant(driver, as, (db) => db.execute(statement as never)).then(
        () => null,
        (e: unknown) => e as Error & { cause?: Error },
      );
      expect(`${refused?.message} ${refused?.cause?.message ?? ''}`, statement).toMatch(/permission denied/);
    }
    expect((await withTenant(driver, ROOMY, (db) => readCeilingOverride(db, ROOMY)))?.paths).toBe(40);
  });

  it('refuses numbers out of range, and a note too long to be one', async () => {
    for (const [paths, data, note] of [
      [0, 100, null],
      [1001, 100, null],
      [10, 0, null],
      [10, 1_000_001, null],
      [10, 100, 'x'.repeat(201)],
    ] as const) {
      await expect(
        owner(`INSERT INTO ceiling_override (tenant_id, paths, data_gb, set_by, note) VALUES ($1, $2, $3, 'o', $4)`, [
          NOTHING,
          paths,
          data,
          note,
        ]),
        `${paths} ${data}`,
      ).rejects.toThrow(/check constraint/i);
    }
  });
});
