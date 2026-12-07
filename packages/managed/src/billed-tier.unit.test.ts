// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The tier a month bills (workplan 0109 T6; ADR-0014: what it used, never
 * above the agreed tier), and why, when the measurement is past it.
 */

import { describe, it, expect } from 'vitest';
import { allowanceOf, type AllowanceGrant } from './data-ceiling.ts';
import { billedTierOf } from './billed-tier.ts';
import { MANAGED_TIERS, deriveTier } from './tier-calculator.ts';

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
