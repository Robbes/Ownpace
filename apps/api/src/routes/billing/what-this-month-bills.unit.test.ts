// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THIS MONTH BILLS (workplan 0109 T6; the owner, 2026-10-04: data counts
 * in total, for ever, and the alpha's data does not; the Billing page names
 * the tier the month bills, with what was used under it).
 *
 * `GET /api/billing/usage` and `GET /api/billing/ceiling` over a real database
 * with every migration applied:
 *  - the meter counts what moved after the alpha, and says what the alpha
 *    moved beside it;
 *  - the month bills what it used, never above the agreed tier, and a top-up
 *    keeps the tier: bands buy room, never lanes;
 *  - more at the same time than the agreed tier runs bills the agreed tier,
 *    and says so;
 *  - `holds` says whether the alpha is over.
 *
 * UUID family 0109fb00-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations, withTenant } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations, MANAGED_TIERS, addMonths, recordYear } from '@openmig/managed';
import { BYTES_PER_GB, type TenantId } from '@openmig/shared';

const TENANT = '0109fb00-e29b-41d4-a716-446655440001';
const GB = BYTES_PER_GB;
const small = MANAGED_TIERS.find((t) => t.id === 'small')!;

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'the-owner', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: billingRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/billing', billingRoutes);

/** As the owner: PGlite's raw connection bypasses row security, for seeding. */
async function owner(sql: string, params: unknown[] = []) {
  const conn = await driver.acquire();
  try {
    return await conn.query(sql, params);
  } finally {
    await conn.release();
  }
}

/** The meter: in total, and the alpha's share of it, in GB of 1,024 MB (`gb.ts`). */
const moved = (totalGb: number, alphaGb = 0) =>
  owner('INSERT INTO bytes_moved (tenant_id, bytes, alpha_bytes) VALUES ($1, $2, $3)', [
    TENANT,
    totalGb * GB,
    alphaGb * GB,
  ]);
/**
 * A path ran this month: the month's own mark, as the peak's recorder leaves
 * it. What was copied counts toward the tier only in a month with a path
 * (ADR-0014: the data floor is *"ended when the last path ends"*; workplan
 * 0189 T21).
 */
const aPathRanThisMonth = () =>
  owner(`INSERT INTO occupancy_peak (tenant_id, month, peak_paths, peak_at) VALUES ($1, $2, 1, now())`, [
    TENANT,
    new Date().toISOString().slice(0, 7) + '-01',
  ]);
const yes = (kind: 'tier' | 'top_up', tierId: string) =>
  owner(
    `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by)
     VALUES ($1, $2, $3, $4, 5, 'earlier')`,
    [TENANT, kind, tierId, MANAGED_TIERS.find((t) => t.id === tierId)!.dataGb],
  );

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await owner(`INSERT INTO tenant (id, name) VALUES ($1, 'Jansen thuis')`, [TENANT]);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  delete process.env.OWNPACE_STAGE;
  await owner('DELETE FROM data_allowance');
  await owner('DELETE FROM bytes_moved');
  await owner('DELETE FROM occupancy_peak');
  await owner('DELETE FROM tier_pick');
  await owner('DELETE FROM invoice');
});

afterEach(() => {
  delete process.env.OWNPACE_STAGE;
});

describe('the alpha\'s data', () => {
  it('does not count on the usage screen, and is said beside what does', async () => {
    await moved(700, 600);
    const res = await request(app).get('/api/billing/usage');
    expect(res.status).toBe(200);
    expect(res.body.evidence.gbMoved).toBe(100);
    expect(res.body.gbMovedInTheAlpha).toBe(600);
    // 100 GB fits Free; the 700 GB in total would have needed Medium.
    expect(res.body.tier.id).toBe('free');
    expect(res.body.billed).toEqual({ tier: expect.objectContaining({ id: 'free' }), beyond: [], picked: false });
  });

  it('does not count against the data ceiling, and is said beside it', async () => {
    await moved(700, 600);
    const res = await request(app).get('/api/billing/ceiling');
    expect(res.body.gbMoved).toBe(100);
    expect(res.body.gbMovedInTheAlpha).toBe(600);
    expect(res.body.state).toBe('under');
  });
});

describe('what this month bills', () => {
  it('keeps Small when a band bought covers the data: what was used reads Medium', async () => {
    await yes('tier', 'small');
    await yes('top_up', 'small');
    await moved(1000);
    await aPathRanThisMonth();
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.tier.id).toBe('medium');
    expect(res.body.billed).toEqual({
      tier: expect.objectContaining({ id: 'small', monthlyCents: small.monthlyCents }),
      beyond: ['bands'],
      picked: false,
    });
    expect(res.body.ceilingGb).toBe(2 * small.dataGb);
    expect(res.body.topUps).toBe(1);
  });

  it('bills the agreed tier when more ran at the same time than it runs, and says so', async () => {
    const month = new Date().toISOString().slice(0, 7) + '-01';
    // One more at the same time than Free runs.
    const peak = MANAGED_TIERS[0]!.paths + 1;
    await owner(`INSERT INTO occupancy_peak (tenant_id, month, peak_paths, peak_at) VALUES ($1, $2, $3, now())`, [
      TENANT,
      month,
      peak,
    ]);
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.evidence.peakPaths).toBe(peak);
    expect(res.body.tier.id).not.toBe('free');
    expect(res.body.billed).toEqual({ tier: expect.objectContaining({ id: 'free' }), beyond: ['paths'], picked: false });
  });

  /**
   * A MONTH IN WHICH NO MIGRATION RUNS COSTS NOTHING (ADR-0014; workplan 0189
   * T21, finding F30; the owner, 2026-12-27: *"The decision's rule"*). The
   * review's own case, on the page's own answer: nothing running, 200 GB
   * counted, Small once agreed.
   */
  it('bills nothing in a month in which nothing ran, and says what the next migration brings back', async () => {
    await yes('tier', 'small');
    await moved(200);
    const res = await request(app).get('/api/billing/usage');
    expect(res.status).toBe(200);
    // Still counted, and still shown: it counts again with the next path.
    expect(res.body.evidence).toMatchObject({ peakPaths: 0, gbMoved: 200 });
    expect(res.body.tier.id).toBe('free');
    expect(res.body.billed).toEqual({ tier: expect.objectContaining({ id: 'free' }), beyond: [], picked: false });
    // Announced before it happens: the tier a start brings back, with its price.
    expect(res.body.aPathBringsBack).toEqual(
      expect.objectContaining({ id: 'small', monthlyCents: small.monthlyCents, dataGb: small.dataGb }),
    );
  });

  it('bills by the data again in a month with a path, and then announces nothing', async () => {
    await yes('tier', 'small');
    await moved(200);
    await aPathRanThisMonth();
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.evidence).toMatchObject({ peakPaths: 1, gbMoved: 200 });
    expect(res.body.billed).toEqual({ tier: expect.objectContaining({ id: 'small' }), beyond: [], picked: false });
    expect(res.body.aPathBringsBack).toBeNull();
  });

  it('announces nothing where what was copied fits Free', async () => {
    await yes('tier', 'small');
    await moved(100);
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.billed.tier.id).toBe('free');
    expect(res.body.aPathBringsBack).toBeNull();
  });

  /**
   * A PLAN SOMEBODY CHOSE RESTS TOO, UNLESS IT IS FOR A YEAR (the owner,
   * 2026-12-29: *"a chosen plan, when for a year. continues during that
   * period."*; ADR-0014). Until then a pick billed every month until somebody
   * lowered it, nothing running or not: the bill that does not stop, by
   * another door.
   */
  const now = new Date();
  /** The tenth of the month before this one, UTC: a pick standing when this month began. */
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 10));
  const pickedOn = (tierId: string, at: Date) =>
    owner(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1, $2, $3, 'earlier', $4)`, [
      TENANT,
      tierId,
      MANAGED_TIERS.find((t) => t.id === tierId)!.monthlyCents / 100,
      at.toISOString(),
    ]);
  /** A year paid ahead, ordered at `at`, as the Billing page records one. */
  const aYearOf = (tierId: string, at: Date) => {
    const tier = MANAGED_TIERS.find((t) => t.id === tierId)!;
    return withTenant(driver, TENANT, (db) =>
      recordYear(db, TENANT as TenantId, { tier, cents: tier.annualCents, priceFrom: 'list' }, at, 'en'),
    );
  };

  it('lets a pick from an earlier month rest while nothing runs, and says a start brings it back', async () => {
    await yes('tier', 'medium');
    await pickedOn('medium', lastMonth);
    const res = await request(app).get('/api/billing/usage');
    expect(res.status).toBe(200);
    expect(res.body.billed).toEqual({
      tier: expect.objectContaining({ id: 'free' }),
      beyond: [],
      picked: false,
    });
    // No year keeps it.
    expect(res.body.pickForAYear).toBeNull();
    // Announced before it happens, and as what it is: the plan chosen, not what was copied.
    expect(res.body.aPathBringsBack).toEqual(expect.objectContaining({ id: 'medium', by: 'picked' }));
  });

  it('says the data where the data brings the plan back by itself', async () => {
    await yes('tier', 'small');
    await moved(200);
    await pickedOn('small', lastMonth);
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.billed.tier.id).toBe('free');
    expect(res.body.aPathBringsBack).toEqual(expect.objectContaining({ id: 'small', by: 'data' }));
  });

  it('bills the pick again in a month with a path', async () => {
    await yes('tier', 'medium');
    await pickedOn('medium', lastMonth);
    await aPathRanThisMonth();
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.billed).toMatchObject({ tier: { id: 'medium' }, picked: true });
    expect(res.body.aPathBringsBack).toBeNull();
  });

  it('lets a pick rest in the month it is made in too, and says that a start brings it', async () => {
    await yes('tier', 'medium');
    await pickedOn('medium', new Date());
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.billed).toMatchObject({ tier: { id: 'free' }, picked: false });
    expect(res.body.aPathBringsBack).toEqual(expect.objectContaining({ id: 'medium', by: 'picked' }));
  });

  it('keeps the pick billing through a year paid ahead for it, and says to which month', async () => {
    await yes('tier', 'medium');
    await pickedOn('medium', lastMonth);
    const year = await aYearOf('medium', lastMonth);
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.billed).toMatchObject({ tier: { id: 'medium' }, picked: true });
    expect(res.body.pickForAYear).toEqual({ id: 'medium', name: 'Medium', to: year.halfTo });
    expect(year.halfTo).toBe(addMonths(lastMonth.toISOString().slice(0, 7), 11));
    expect(res.body.aPathBringsBack).toBeNull();
  });

  it('keeps no more billing than the year was bought for: a higher pick rests above it', async () => {
    await yes('tier', 'medium');
    await pickedOn('medium', lastMonth);
    await aYearOf('small', lastMonth);
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.billed).toMatchObject({ tier: { id: 'small' }, picked: true });
    expect(res.body.pickForAYear).toMatchObject({ id: 'small' });
    expect(res.body.aPathBringsBack).toEqual(expect.objectContaining({ id: 'medium', by: 'picked' }));
  });

  it('names the pick a year keeps where what was used decides the month too: a quiet month after it still costs that', async () => {
    await yes('tier', 'medium');
    await moved(1000);
    await aPathRanThisMonth();
    await pickedOn('small', lastMonth);
    const year = await aYearOf('medium', lastMonth);
    const res = await request(app).get('/api/billing/usage');
    expect(res.body.billed).toMatchObject({ tier: { id: 'medium' }, picked: false });
    expect(res.body.pickForAYear).toEqual({ id: 'small', name: 'Small', to: year.halfTo });
  });

  it('says whether the alpha is over: nothing is billed during it', async () => {
    expect((await request(app).get('/api/billing/usage')).body.holds).toBe(true);
    process.env.OWNPACE_STAGE = 'alpha';
    expect((await request(app).get('/api/billing/usage')).body.holds).toBe(false);
  });
});
