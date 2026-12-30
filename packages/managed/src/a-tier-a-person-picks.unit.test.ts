// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TIER A PERSON PICKS (workplan 0157 T6): `tier-pick.ts`, and what it does
 * to the tier the month bills.
 *
 *  - a month in which a migration runs bills at least the pick standing when
 *    it began and every pick made during it: a raise counts at once, a lower
 *    pick from the next month, and Free is no floor;
 *  - in a month in which none runs a pick rests, but for a year paid ahead
 *    for it (the owner, 2026-12-29), which section 8 of the terms says too;
 *  - offered: every tier above the one this month bills, and the tier picked
 *    now while a lower pick waits; lower: every tier below the pick standing
 *    for the next month;
 *  - a pick is refused when its tier or price is not what is offered, and a
 *    pick above the agreed tier carries a yes;
 *  - the tier billed never falls below the pick, nor climbs past a yes;
 *  - on a real database, as the API and the tick read it: a pick of Small on
 *    Free bills Small at once, so the pace follows it.
 *
 * PGlite as `app_user`, both chains, each read in the organisation's own
 * transaction. The names are invented.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { pgliteDriver, runMigrations, withTenant } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import type { TenantId } from '@openmig/shared';
import { runManagedMigrations } from './migrate-managed.ts';
import { MANAGED_TIERS, type ManagedTier } from './tier-calculator.ts';
import { allowanceOf, PgDataAllowanceStore } from './data-ceiling.ts';
import { billedTierOf } from './billed-tier.ts';
import { leastMinutesBetweenPasses, paceTierNow, readBilledNow } from './pace.ts';
import { recordYear } from './year-credit.ts';
import { aRunningMigration } from './__testing__/a-running-migration.ts';
import {
  decidePick,
  monthStartOf,
  nextMonthStartOf,
  pickedFloorOf,
  pickFor,
  pickOffers,
  PgTierPickStore,
  type TierPickRow,
} from './tier-pick.ts';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const tier = (id: string): ManagedTier => MANAGED_TIERS.find((t) => t.id === id)!;
const ids = (tiers: readonly ManagedTier[] | readonly { id: string }[]) => tiers.map((t) => t.id);
const at = (iso: string) => new Date(iso);
const pick = (tierId: ManagedTier['id'], when: string): TierPickRow => ({ tierId, pickedAt: at(when) });

describe('the months a pick counts in', () => {
  const OCT_20 = at('2026-10-20T12:00:00Z');

  it('has no floor without a pick', () => {
    expect(pickedFloorOf([], OCT_20)).toEqual({ now: null, quiet: null, next: null, nextFrom: at('2026-11-01T00:00:00Z') });
  });

  it('counts a raise at once, and in the months after', () => {
    const picks = [pick('small', '2026-10-05T09:00:00Z')];
    expect(pickedFloorOf(picks, OCT_20).now?.id).toBe('small');
    expect(pickedFloorOf(picks, OCT_20).next?.id).toBe('small');
    expect(pickedFloorOf(picks, at('2027-02-01T00:00:00Z')).now?.id).toBe('small');
  });

  it('counts a lower pick from the next month: the month it was made in keeps the higher one', () => {
    const picks = [pick('large', '2026-09-10T09:00:00Z'), pick('small', '2026-10-05T09:00:00Z')];
    const october = pickedFloorOf(picks, OCT_20);
    expect(october.now?.id).toBe('large');
    expect(october.next?.id).toBe('small');
    expect(pickedFloorOf(picks, at('2026-11-01T00:00:00Z')).now?.id).toBe('small');
  });

  it('bills a month at least every pick made during it, even one lowered again since', () => {
    const picks = [pick('large', '2026-10-03T09:00:00Z'), pick('free', '2026-10-04T09:00:00Z')];
    expect(pickedFloorOf(picks, OCT_20)).toMatchObject({ now: tier('large'), next: null });
    expect(pickedFloorOf(picks, at('2026-11-02T00:00:00Z')).now).toBeNull();
  });

  it('takes Free as no floor, from the month after', () => {
    const picks = [pick('medium', '2026-08-01T09:00:00Z'), pick('free', '2026-09-30T23:59:59Z')];
    expect(pickedFloorOf(picks, at('2026-09-30T23:59:59Z')).now?.id).toBe('medium');
    expect(pickedFloorOf(picks, at('2026-10-01T00:00:00Z')).now).toBeNull();
  });

  it('reads months in UTC, and reads no pick made after the moment asked', () => {
    expect(monthStartOf(at('2026-10-31T23:30:00-02:00')).toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(nextMonthStartOf(at('2026-12-15T00:00:00Z')).toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(pickedFloorOf([pick('large', '2026-10-21T00:00:00Z')], OCT_20).now).toBeNull();
  });

  it('reads the picks in the order they were made, whatever order they came in', () => {
    const picks = [pick('small', '2026-10-05T09:00:00Z'), pick('large', '2026-09-10T09:00:00Z')];
    expect(pickedFloorOf(picks, at('2026-11-05T00:00:00Z')).now?.id).toBe('small');
  });
});

/**
 * A CHOSEN PLAN IN A MONTH IN WHICH NOTHING RUNS (the owner, 2026-12-29: *"a
 * chosen plan, when for a year. continues during that period."*; ADR-0014,
 * *Amendment 2026-12-29, a chosen plan*; workplan 0189 T21).
 *
 * A month in which no migration held a path bills nothing, whatever was
 * copied before (#2663). A plan somebody picked still billed in such a month,
 * until they thought of lowering it: the same bill that does not stop, by
 * another door. Asked, the owner let it rest too, but for a plan chosen for a
 * year paid ahead, which runs for that year.
 *
 * So the floor has two readings: `now`, once a migration held a path in the
 * month, and `quiet`, while none did. One rule makes the second: what a year
 * keeps of the first.
 */
describe('a pick in a month in which no migration runs', () => {
  const NOV_20 = at('2026-11-20T12:00:00Z');
  const standing = [pick('medium', '2026-10-05T09:00:00Z')];

  it('rests: it is no floor while nothing runs, and is one again with a migration', () => {
    const floor = pickedFloorOf(standing, NOV_20);
    expect(floor.quiet).toBeNull();
    expect(floor.now?.id).toBe('medium');
    expect(floor.next?.id).toBe('medium');
  });

  it('rests in the month it is made in too: a month in which nothing runs costs nothing, with no exception', () => {
    const floor = pickedFloorOf([pick('small', '2026-11-05T09:00:00Z')], NOV_20);
    expect(floor.quiet).toBeNull();
    expect(floor.now?.id).toBe('small');
  });

  it('continues through the twelve months of a year paid ahead for it, the one it was ordered in included', () => {
    expect(pickedFloorOf(standing, NOV_20, tier('medium')).quiet?.id).toBe('medium');
    // A year above the plan is ordered with its pick, in one press.
    expect(pickedFloorOf([pick('large', '2026-11-05T09:00:00Z')], NOV_20, tier('large')).quiet?.id).toBe('large');
  });

  it('continues no higher than the plan the year was bought for, and no higher than the pick', () => {
    expect(pickedFloorOf(standing, NOV_20, tier('small')).quiet?.id).toBe('small');
    expect(pickedFloorOf([pick('small', '2026-10-05T09:00:00Z')], NOV_20, tier('large')).quiet?.id).toBe('small');
    // A raise by the month above a year's plan rests above it.
    expect(pickedFloorOf([...standing, pick('large', '2026-11-05T09:00:00Z')], NOV_20, tier('medium')).quiet?.id).toBe('medium');
  });

  it('is no floor once the pick is dropped, with a year or without: a year is credit, and a month on Free pays nothing', () => {
    const dropped = [...standing, pick('free', '2026-10-25T09:00:00Z')];
    expect(pickedFloorOf(dropped, NOV_20, tier('medium')).quiet).toBeNull();
    expect(pickedFloorOf([], NOV_20, tier('medium')).quiet).toBeNull();
  });

  // The owner, 2026-12-30: *"Ja, laat de regels staan en voeg de zin toe"*, and *"Ja, voeg 'tot u het
  // verlaagt' toe"*. Section 8 said that a month on Free pays nothing, and left out the month that a
  // year keeps. Its last words are the case above: a pick that is lowered or dropped is no floor.
  it.each([
    [
      'terms.md',
      'If you chose a higher plan yourself for that year, that plan applies in every month of the year, ' +
        'also in a month in which no migration runs, until you lower it.',
    ],
    [
      'terms.nl.md',
      'Hebt u voor dat jaar zelf een hoger pakket gekozen, dan geldt dat pakket in elke maand van het jaar, ' +
        'ook in een maand waarin geen migratie loopt, tot u het verlaagt.',
    ],
  ])('continues for its year in the terms too: %s, section 8', (file, sentence) => {
    const text = readFileSync(join(repoRoot, 'site/legal', file), 'utf8');
    const section = text.slice(text.indexOf('\n## 8. '), text.indexOf('\n## 9. ')).replace(/\s+/g, ' ');
    expect(section.length, `${file} has no section 8`).toBeGreaterThan(200);
    expect(section).toContain(sentence);
  });

  it('says which of the two counts for a month as it was measured', () => {
    const floor = pickedFloorOf(standing, NOV_20);
    expect(pickFor(floor, 0)).toBeNull();
    expect(pickFor(floor, 1)?.id).toBe('medium');
  });
});

describe('what may be picked', () => {
  const none = pickedFloorOf([], at('2026-10-20T12:00:00Z'));

  it('offers every tier above the one this month bills, and nothing to lower without a pick', () => {
    expect(ids(pickOffers(tier('free'), none).raise)).toEqual(['small', 'medium', 'large']);
    expect(ids(pickOffers(tier('medium'), none).raise)).toEqual(['large']);
    expect(pickOffers(tier('free'), none).lower).toEqual([]);
  });

  it('offers nothing above Large, the last plan since the owner’s decision of 2026-11-24', () => {
    expect(pickOffers(tier('large'), none).raise).toEqual([]);
  });

  it('offers every tier below the pick standing for the next month, down to Free', () => {
    const floor = pickedFloorOf([pick('large', '2026-10-05T09:00:00Z')], at('2026-10-20T12:00:00Z'));
    expect(ids(pickOffers(tier('large'), floor).lower)).toEqual(['free', 'small', 'medium']);
  });

  it('offers nothing at or below a pick that rests: a raise starts above the plan chosen', () => {
    // Nothing runs, so the month bills Free while Medium is the plan chosen.
    // Offered from the tier billed, the page would sell Small and Medium as a
    // raise to somebody who has Medium.
    const floor = pickedFloorOf([pick('medium', '2026-09-10T09:00:00Z')], at('2026-10-20T12:00:00Z'));
    const offers = pickOffers(tier('free'), floor);
    expect(ids(offers.raise)).toEqual(['large']);
    expect(ids(offers.lower)).toEqual(['free', 'small']);
  });

  it('offers the tier picked now again while a lower pick waits, to keep it', () => {
    const floor = pickedFloorOf(
      [pick('large', '2026-09-10T09:00:00Z'), pick('small', '2026-10-05T09:00:00Z')],
      at('2026-10-20T12:00:00Z'),
    );
    const offers = pickOffers(tier('large'), floor);
    expect(ids(offers.raise)).toEqual(['large']);
    expect(ids(offers.lower)).toEqual(['free']);
  });
});

describe('a pick, checked against what is offered', () => {
  const none = pickedFloorOf([], at('2026-10-20T12:00:00Z'));
  const onFree = allowanceOf([]);
  const onMedium = allowanceOf([{ kind: 'tier', tierId: 'medium', bandGb: tier('medium').dataGb }]);

  it('takes a raise at its monthly price, at once, with the yes it carries above the agreed tier', () => {
    expect(decidePick(pickOffers(tier('free'), none), onFree, { tierId: 'small', priceEur: 5 })).toEqual({
      ok: true,
      pick: { tierId: 'small', priceEur: 5 },
      from: 'now',
      yes: { kind: 'tier', tierId: 'small', bandGb: tier('small').dataGb, priceEur: 5 },
    });
  });

  it('carries no yes for a tier already agreed', () => {
    const decision = decidePick(pickOffers(tier('free'), none), onMedium, { tierId: 'small', priceEur: 5 });
    expect(decision).toMatchObject({ ok: true, from: 'now', yes: null });
  });

  it('takes a lower pick from the next month, with no yes', () => {
    const floor = pickedFloorOf([pick('large', '2026-10-05T09:00:00Z')], at('2026-10-20T12:00:00Z'));
    const offers = pickOffers(tier('large'), floor);
    expect(decidePick(offers, onMedium, { tierId: 'free', priceEur: 0 })).toEqual({
      ok: true,
      pick: { tierId: 'free', priceEur: 0 },
      from: 'next_month',
      yes: null,
    });
  });

  it('refuses a price that is not the monthly shown, and a tier not offered', () => {
    const offers = pickOffers(tier('medium'), none);
    expect(decidePick(offers, onMedium, { tierId: 'large', priceEur: 39 })).toEqual({
      ok: false,
      reason: 'offer_changed',
    });
    for (const tierId of ['small', 'medium', 'free', 'gold']) {
      expect(decidePick(offers, onMedium, { tierId, priceEur: 0 }), tierId).toEqual({
        ok: false,
        reason: 'offer_changed',
      });
    }
  });

  it('refuses Extra large at its old price and at any other: no plan offers it (the owner, 2026-11-24)', () => {
    for (const billed of ['free', 'medium', 'large']) {
      const offers = pickOffers(tier(billed), none);
      for (const priceEur of [80, 40, 0]) {
        expect(decidePick(offers, onMedium, { tierId: 'xl', priceEur }), `${billed}, €${priceEur}`).toEqual({
          ok: false,
          reason: 'offer_changed',
        });
      }
    }
  });
});

describe('the tier billed, with a pick', () => {
  const smallYes = { kind: 'tier', tierId: 'small', bandGb: tier('small').dataGb } as const;

  it('is the pick when what was used is below it, and says so', () => {
    expect(billedTierOf(tier('free'), allowanceOf([smallYes]), 1, 10, tier('small'))).toEqual({
      tier: tier('small'),
      beyond: [],
      picked: true,
    });
  });

  it('is what was used when that is at or above the pick', () => {
    const agreedMedium = allowanceOf([{ kind: 'tier', tierId: 'medium', bandGb: tier('medium').dataGb }]);
    expect(billedTierOf(tier('medium'), agreedMedium, 8, 10, tier('small'))).toEqual({
      tier: tier('medium'),
      beyond: [],
      picked: false,
    });
  });

  it('never climbs past a yes, a pick above the agreed tier included', () => {
    expect(billedTierOf(tier('free'), allowanceOf([smallYes]), 1, 10, tier('large')).tier.id).toBe('small');
  });

  it('keeps saying why when what was used is past the agreed tier', () => {
    // 30 at once, past Small's 24 (two people since 2026-12-06).
    expect(billedTierOf(tier('medium'), allowanceOf([smallYes]), 30, 10, tier('small'))).toEqual({
      tier: tier('small'),
      beyond: ['paths'],
      picked: false,
    });
  });
});

// UUID family 01576000-…, unused elsewhere in the repo.
const PICKS_SMALL = '01576000-e29b-41d4-a716-446655440001' as TenantId;
const PICKED_ELSEWHERE = '01576000-e29b-41d4-a716-446655440002' as TenantId;
/** Picked Small last month, and nothing runs. */
const RESTS = '01576000-e29b-41d4-a716-446655440003' as TenantId;

describe('a pick on a real database, as the API and the tick read it', () => {
  let driver: LedgerDriver;
  const NOW = new Date();

  async function owner(sql: string, params: unknown[] = []): Promise<void> {
    const conn = await driver.acquire();
    try {
      await conn.query(sql, params);
    } finally {
      await conn.release();
    }
  }

  beforeAll(async () => {
    driver = pgliteDriver({ role: 'app_user' });
    await runMigrations({ driver, logger: () => {} });
    await runManagedMigrations({ driver, logger: () => {} });
    await owner(`INSERT INTO tenant (id, name) VALUES ($1, 'Picks Small BV'), ($2, 'Picked Elsewhere BV'), ($3, 'Rests BV')`, [
      PICKS_SMALL,
      PICKED_ELSEWHERE,
      RESTS,
    ]);
    await withTenant(driver, PICKED_ELSEWHERE, (db) =>
      new PgTierPickStore(db).record(PICKED_ELSEWHERE, { tierId: 'large', priceEur: 40 }, 'someone@example.invalid', NOW),
    );
  }, 120_000);

  afterAll(async () => {
    await driver?.end();
  });

  it('bills Free, at one pass a day, before the pick', async () => {
    const before = await withTenant(driver, PICKS_SMALL, (db) => readBilledNow(db, PICKS_SMALL, NOW));
    expect(before.billed).toMatchObject({ tier: { id: 'free' }, picked: false });
    expect(leastMinutesBetweenPasses(before.billed.tier, undefined)).toBe(1440);
  });

  it('bills Small at once after a pick of Small with its yes, in a month with a migration, so the pace is a paid tier’s', async () => {
    // A pick rests in a month in which nothing runs (the owner, 2026-12-29), so this organisation has a migration.
    await aRunningMigration(owner, PICKS_SMALL, 'a');
    await withTenant(driver, PICKS_SMALL, async (db) => {
      await new PgTierPickStore(db).record(PICKS_SMALL, { tierId: 'small', priceEur: 5 }, 'someone@example.invalid', NOW);
      await new PgDataAllowanceStore(db).record(
        PICKS_SMALL,
        { kind: 'tier', tierId: 'small', bandGb: tier('small').dataGb, priceEur: 5 },
        'someone@example.invalid',
        'pick',
      );
    });
    const after = await withTenant(driver, PICKS_SMALL, (db) => readBilledNow(db, PICKS_SMALL, NOW));
    expect(after.billed).toMatchObject({ tier: { id: 'small' }, picked: true });
    expect(after.allowance.tier.id).toBe('small');
    expect(after.floor.now?.id).toBe('small');
    expect(leastMinutesBetweenPasses(after.billed.tier, undefined)).toBe(0);
  });

  /**
   * A CHOSEN PLAN IN A MONTH IN WHICH NOTHING RUNS (the owner, 2026-12-29),
   * as the Billing page, the month's invoice and the tick read it.
   */
  const LAST_MONTH = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() - 1, 10));
  const pickSmall = (when: Date) =>
    withTenant(driver, RESTS, (db) =>
      new PgTierPickStore(db).record(RESTS, { tierId: 'small', priceEur: 5 }, 'someone@example.invalid', when),
    );

  it('lets a pick rest while nothing runs, and keeps a paid plan’s pace for the start', async () => {
    await pickSmall(LAST_MONTH);
    await withTenant(driver, RESTS, (db) =>
      new PgDataAllowanceStore(db).record(
        RESTS,
        { kind: 'tier', tierId: 'small', bandGb: tier('small').dataGb, priceEur: 5 },
        'someone@example.invalid',
        'pick',
      ),
    );
    const read = await withTenant(driver, RESTS, (db) => readBilledNow(db, RESTS, NOW));
    // The month bills nothing, and Small is still the plan chosen.
    expect(read.billed).toMatchObject({ tier: { id: 'free' }, picked: false });
    expect(read.floor.now?.id).toBe('small');
    expect(read.kept).toBeNull();
    // A migration that starts runs at the pace of the plan it brings back, not at Free's.
    const pace = await withTenant(driver, RESTS, (db) => paceTierNow(db, RESTS, NOW));
    expect(pace.id).toBe('small');
    expect(leastMinutesBetweenPasses(pace, undefined)).toBe(0);
  });

  it('keeps the pick billing through a year paid ahead for it, in a month in which nothing runs', async () => {
    const year = await withTenant(driver, RESTS, (db) =>
      recordYear(db, RESTS, { tier: tier('small'), cents: tier('small').annualCents, priceFrom: 'list' }, LAST_MONTH, 'en'),
    );
    const read = await withTenant(driver, RESTS, (db) => readBilledNow(db, RESTS, NOW));
    expect(read.floor.quiet?.id).toBe('small');
    expect(read.billed).toMatchObject({ tier: { id: 'small' }, picked: true });
    expect(read.kept).toEqual({ tier: tier('small'), to: year.halfTo });
    // The tick asks the pace without reading a year, and gets the same plan.
    expect((await withTenant(driver, RESTS, (db) => paceTierNow(db, RESTS, NOW))).id).toBe('small');
  });

  it("reads only the organisation's own picks", async () => {
    const picks = await withTenant(driver, PICKS_SMALL, (db) => new PgTierPickStore(db).picks(PICKS_SMALL));
    expect(picks.map((p) => p.tierId)).toEqual(['small']);
    const theirs = await withTenant(driver, PICKS_SMALL, (db) => new PgTierPickStore(db).picks(PICKED_ELSEWHERE));
    expect(theirs).toEqual([]);
  });

  /** What the database said to a statement run as the organisation, or null when it ran. */
  const refusal = (statement: string): Promise<string | null> =>
    withTenant(driver, PICKS_SMALL, (db) => db.execute(sql.raw(statement))).then(
      () => null,
      (e: Error & { cause?: Error }) => `${e.message} ${e.cause?.message ?? ''}`,
    );

  it('takes no pick back: the request path may not update or delete one', async () => {
    expect(await refusal(`UPDATE tier_pick SET tier_id = 'large'`)).toMatch(/permission denied/);
    expect(await refusal(`DELETE FROM tier_pick`)).toMatch(/permission denied/);
  });

  it('refuses a tier the table does not have', async () => {
    await expect(
      owner(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by) VALUES ($1, 'gold', 1, 'x')`, [
        PICKS_SMALL,
      ]),
    ).rejects.toThrow(/tier_pick_tier_check/);
  });
});
