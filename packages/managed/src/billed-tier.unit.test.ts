// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The tier a month bills (workplan 0109 T6; ADR-0014: what it used, never
 * above the agreed tier), and why, when the measurement is past it.
 */

import { describe, it, expect } from 'vitest';
import { allowanceOf, type AllowanceGrant } from './data-ceiling.ts';
import { billedTierOf, tierAPathBringsBack } from './billed-tier.ts';
import { MANAGED_TIERS, deriveTier, observedTier, type ManagedTier } from './tier-calculator.ts';
import { pickFor } from './tier-pick.ts';

const tier = (id: string) => MANAGED_TIERS.find((t) => t.id === id)!;
const small = tier('small');
const onSmall: AllowanceGrant = { kind: 'tier', tierId: 'small', bandGb: small.dataGb };
const band: AllowanceGrant = { kind: 'top_up', tierId: 'small', bandGb: small.dataGb };

/** The month as measured, then billed. */
function billed(grants: AllowanceGrant[], peakPaths: number, gb: number) {
  return billedTierOf(deriveTier(peakPaths, gb).tier, allowanceOf(grants), peakPaths, gb);
}

describe('the tier a month bills', () => {
  it('is what it used, when that is within the agreed tier', () => {
    expect(billed([onSmall], 3, 500)).toEqual({ tier: small, beyond: [], picked: false });
  });

  it('falls with what was used: a quiet month on an agreed Medium bills what it used, with no pick', () => {
    expect(billed([{ kind: 'tier', tierId: 'medium', bandGb: tier('medium').dataGb }], 1, 100).tier.id).toBe('free');
  });

  it('keeps Small when bands bought cover the data: top-ups buy room, never a tier', () => {
    // Small and one band: a ceiling of 1,500 GB. 1,000 GB measures as Medium.
    expect(deriveTier(2, 1000).tier?.id).toBe('medium');
    expect(billed([onSmall, band], 2, 1000)).toEqual({ tier: small, beyond: ['bands'], picked: false });
  });

  it('never climbs past the agreed tier when more ran at the same time than it runs', () => {
    // Fourteen at once, on Free's twelve: what an organisation still running from the alpha may show.
    expect(billed([], 14, 10)).toEqual({ tier: tier('free'), beyond: ['paths'], picked: false });
  });

  it('never climbs past the agreed tier when more was moved than its ceiling', () => {
    expect(billed([onSmall], 1, 800)).toEqual({ tier: small, beyond: ['data'], picked: false });
  });

  it('bills the agreed tier past the end of the table, and says why', () => {
    const large = tier('large');
    expect(billed([{ kind: 'tier', tierId: 'large', bandGb: large.dataGb }], large.paths + 1, 10)).toEqual({
      tier: large,
      beyond: ['paths'],
      picked: false,
    });
  });
});

/**
 * A MONTH IN WHICH NO MIGRATION RUNS COSTS NOTHING (ADR-0014: the data floor
 * is *"ended when the last path ends"*; workplan 0189 T21, finding F30; the
 * owner, 2026-12-27: *"The decision's rule"*).
 *
 * A family that moved 200 GB and finished would have been invoiced Small
 * every month, on a page that says finishing lowers the bill. Measured as
 * `readBilledNow` measures it, with the month's recorded peak and the paths
 * held now.
 */
describe('a month in which no migration runs costs nothing (ADR-0014; workplan 0189 T21, F30)', () => {
  const free = tier('free');
  const month = (
    grants: AllowanceGrant[],
    peakRecorded: number,
    pathsNow: number,
    gb: number,
    picked: ManagedTier | null = null,
  ) => {
    const measured = observedTier(peakRecorded, pathsNow, gb);
    return billedTierOf(measured.tier, allowanceOf(grants), measured.evidence.peakPaths, gb, picked);
  };

  it('everything finished and more than Free’s data counted bills Free: the review’s own case', () => {
    expect(month([onSmall], 0, 0, 200)).toEqual({ tier: free, beyond: [], picked: false });
  });

  it('whatever was agreed, and however much was copied, past the table too', () => {
    const large = tier('large');
    const onLarge: AllowanceGrant = { kind: 'tier', tierId: 'large', bandGb: large.dataGb };
    expect(month([onLarge], 0, 0, 5000)).toEqual({ tier: free, beyond: [], picked: false });
    expect(month([onLarge], 0, 0, large.dataGb + 1)).toEqual({ tier: free, beyond: [], picked: false });
    // And with nothing ever agreed: there is nothing to be past.
    expect(month([], 0, 0, 200)).toEqual({ tier: free, beyond: [], picked: false });
  });

  it('bills by the data again in a month with a path: one that ran earlier, or one held now', () => {
    expect(month([onSmall], 1, 0, 200)).toEqual({ tier: small, beyond: [], picked: false });
    expect(month([onSmall], 0, 1, 200)).toEqual({ tier: small, beyond: [], picked: false });
  });

  /**
   * A PLAN SOMEBODY CHOSE RESTS TOO (the owner, 2026-12-29: *"a chosen plan,
   * when for a year. continues during that period."*). Until then this case
   * read *still bills a tier the person picked*. Which pick counts in a month
   * in which nothing runs is `pickedFloorOf`'s `quiet` (tier-pick.ts): none
   * for a pick by the month, and what a year paid ahead keeps of it.
   */
  it('bills nothing for a pick that rests, and the pick where it continues', () => {
    const standingSmall = { now: small, quiet: null };
    const forAYear = { now: small, quiet: small };
    expect(month([onSmall], 0, 0, 200, pickFor(standingSmall, 0))).toEqual({ tier: free, beyond: [], picked: false });
    expect(month([onSmall], 0, 0, 200, pickFor(forAYear, 0))).toEqual({ tier: small, beyond: [], picked: true });
    // With a migration in the month the pick counts, whichever it is.
    expect(month([onSmall], 1, 0, 10, pickFor(standingSmall, 1))).toEqual({ tier: small, beyond: [], picked: true });
  });
});

/**
 * ANNOUNCED BEFORE IT HAPPENS (ADR-0014: the data floor is *"published in
 * advance, announced before it happens, and ended when the last path ends"*;
 * workplan 0189 T21).
 *
 * The floor ends with the last path, so it comes back with the next one: a
 * month that billed nothing bills the data's tier again from the moment a
 * migration starts in it. The Billing page says so while nothing runs, and
 * *Start* says so before the press. This is the tier both name, or nothing
 * where a path changes nothing on the data's account.
 */
describe('the tier a path brings back, said before it starts (ADR-0014; workplan 0189 T21)', () => {
  const medium = tier('medium');
  const onMedium: AllowanceGrant = { kind: 'tier', tierId: 'medium', bandGb: medium.dataGb };
  const quiet = (gb: number) => observedTier(0, 0, gb);

  it('is the data’s tier, in a month in which nothing ran yet', () => {
    expect(tierAPathBringsBack(quiet(200), allowanceOf([onSmall]))).toEqual({ tier: small, by: 'data' });
    expect(tierAPathBringsBack(quiet(1000), allowanceOf([onMedium]))).toEqual({ tier: medium, by: 'data' });
  });

  it('is never above the agreed tier: nothing climbs past a yes', () => {
    // 1,000 GB measures as Medium, and Small is what was said yes to.
    expect(tierAPathBringsBack(quiet(1000), allowanceOf([onSmall]))).toEqual({ tier: small, by: 'data' });
    // Nothing ever agreed: the month bills Free with a path too, so there is nothing to announce.
    expect(tierAPathBringsBack(quiet(200), allowanceOf([]))).toBeNull();
  });

  it('is nothing where the data fits Free, or a path already ran this month', () => {
    expect(tierAPathBringsBack(quiet(100), allowanceOf([onSmall]))).toBeNull();
    expect(tierAPathBringsBack(observedTier(1, 0, 200), allowanceOf([onSmall]))).toBeNull();
    expect(tierAPathBringsBack(observedTier(0, 1, 200), allowanceOf([onSmall]))).toBeNull();
  });

  it('is nothing where a pick that continues already bills that much, and the tier above a lower one', () => {
    const continues = (t: ManagedTier) => ({ now: t, quiet: t });
    expect(tierAPathBringsBack(quiet(200), allowanceOf([onSmall]), continues(small))).toBeNull();
    expect(tierAPathBringsBack(quiet(1000), allowanceOf([onMedium]), continues(small))).toEqual({ tier: medium, by: 'data' });
  });

  /**
   * A pick that rests comes back the same way (the owner, 2026-12-29): the
   * month bills nothing while nothing runs, and the plan chosen again from the
   * first migration that starts. Said before the press, as the data's is, and
   * said as what it is: the plan the person chose, not what they copied.
   */
  it('is the plan chosen, where that rests and is more than the data brings', () => {
    const rests = (t: ManagedTier) => ({ now: t, quiet: null });
    // Nothing copied, Medium chosen: a start bills Medium, by the pick.
    expect(tierAPathBringsBack(quiet(0), allowanceOf([onMedium]), rests(medium))).toEqual({ tier: medium, by: 'picked' });
    // 200 GB copied brings Small by itself. Medium is the pick's.
    expect(tierAPathBringsBack(quiet(200), allowanceOf([onMedium]), rests(medium))).toEqual({ tier: medium, by: 'picked' });
    // 1,000 GB brings Medium by itself, with Small chosen: that is the data's.
    expect(tierAPathBringsBack(quiet(1000), allowanceOf([onMedium]), rests(small))).toEqual({ tier: medium, by: 'data' });
    // Both bring the same tier: the data's, which holds whatever is chosen.
    expect(tierAPathBringsBack(quiet(200), allowanceOf([onSmall]), rests(small))).toEqual({ tier: small, by: 'data' });
  });
});

describe("the month, with the operator's room past the plan (workplan 0180 T4)", () => {
  const large = tier('large');
  const onLarge: AllowanceGrant = { kind: 'tier', tierId: 'large', bandGb: large.dataGb };
  const room = { paths: 150, dataGb: 15000, until: null };
  const withRoom = (grants: AllowanceGrant[], peakPaths: number, gb: number) =>
    billedTierOf(deriveTier(peakPaths, gb).tier, allowanceOf(grants, room), peakPaths, gb);

  it('bills the agreed plan, and says the room covers what ran past it', () => {
    expect(withRoom([onLarge], 140, 10)).toEqual({ tier: large, beyond: ['room'], picked: false });
  });

  it('says the room covers data past the plan, once the bands bought do not', () => {
    expect(withRoom([onLarge], 3, 9000)).toEqual({ tier: large, beyond: ['room'], picked: false });
    expect(withRoom([onLarge, { kind: 'top_up', tierId: 'large', bandGb: 6000 }], 3, 9000)).toEqual({
      tier: large,
      beyond: ['bands'],
      picked: false,
    });
  });

  it('says it once when both axes are in the room, and past it says paths or data as before', () => {
    expect(withRoom([onLarge], 140, 9000).beyond).toEqual(['room']);
    expect(withRoom([onLarge], 151, 10).beyond).toEqual(['paths']);
    expect(withRoom([onLarge], 3, 15001).beyond).toEqual(['data']);
  });
});
