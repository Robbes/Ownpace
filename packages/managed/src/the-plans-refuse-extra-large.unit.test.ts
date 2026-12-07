// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE PLANS' CHECKS REFUSE EXTRA LARGE (workplan 0180 L1; the owner's *"1
 * yes"* of 2026-12-06): managed 0071, over a database that holds no row of
 * `xl`, as the operator's read of live and of a copy is to show before
 * alpha.32's deploy.
 *
 * 0069 left the CHECKs of `data_allowance`, `tier_pick`, `contract_withdrawal`
 * and `credit_draw` accepting `xl`; 0071 narrows each to the plans the code
 * offers, under the same name. A database that still holds `xl` is refused by
 * 0071 first, with the count, and keeps its CHECKs
 * (`the-room-past-large.unit.test.ts`, over the rows 0069 kept).
 *
 * PGlite as `app_user`, both chains. The names are invented.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import type { TenantId } from '@openmig/shared';
import { runManagedMigrations } from './migrate-managed.ts';

// UUID family 0180b000-…, unused elsewhere in the repo.
const TENANT = '0180b000-e29b-41d4-a716-446655440001' as TenantId;

let driver: LedgerDriver;

async function owner(statement: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  const conn = await driver.acquire();
  try {
    return ((await conn.query(statement, params)) as { rows: Record<string, unknown>[] }).rows;
  } finally {
    await conn.release();
  }
}

let applied: readonly string[];

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  ({ applied } = await runManagedMigrations({ driver, logger: () => {} }));
  await owner(`INSERT INTO tenant (id, name, status) VALUES ($1, 'Four Plans BV', 'active')`, [TENANT]);
}, 180_000);

afterAll(async () => {
  await driver?.end();
});

const NARROWED = {
  contract_withdrawal_tier_check: ['small', 'medium', 'large'],
  credit_draw_tier_check: ['small', 'medium', 'large'],
  data_allowance_tier_check: ['small', 'medium', 'large'],
  tier_pick_tier_check: ['free', 'small', 'medium', 'large'],
} as const;

describe('managed 0071 over a database that holds no Extra large', () => {
  it('applies', () => {
    expect(applied).toContain('0071_the_plans_refuse_extra_large.sql');
  });

  it('narrows each of the four CHECKs, under its own name, to the plans the code offers', async () => {
    const checks = await owner(
      `SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname = ANY($1::text[]) ORDER BY conname`,
      [Object.keys(NARROWED)],
    );
    expect(checks.map((c) => c.conname)).toEqual(Object.keys(NARROWED));
    for (const c of checks) {
      const def = String(c.def);
      expect(def, String(c.conname)).not.toContain("'xl'");
      const offered = [...def.matchAll(/'([a-z]+)'::text/g)].map((m) => m[1]);
      expect(offered, String(c.conname)).toEqual(NARROWED[c.conname as keyof typeof NARROWED]);
    }
  });

  it('refuses a pick and a yes of Extra large, and takes one of Large', async () => {
    await expect(
      owner(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by) VALUES ($1, 'xl', 80, 'member-1')`, [TENANT]),
    ).rejects.toThrow(/tier_pick_tier_check/);
    await expect(
      owner(
        `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis)
         VALUES ($1, 'tier', 'xl', 15000, 80, 'member-1', 'data')`,
        [TENANT],
      ),
    ).rejects.toThrow(/data_allowance_tier_check/);
    await owner(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by) VALUES ($1, 'large', 40, 'member-1')`, [
      TENANT,
    ]);
    expect(await owner(`SELECT tier_id FROM tier_pick WHERE tenant_id = $1`, [TENANT])).toEqual([{ tier_id: 'large' }]);
  });

  it('applies once: a second run of the chain applies nothing', async () => {
    expect((await runManagedMigrations({ driver, logger: () => {} })).applied).toEqual([]);
  });
});
