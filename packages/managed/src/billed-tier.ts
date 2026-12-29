// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The tier a month bills (workplan 0109 T6; ADR-0014: *"each month still
 * bills what it used, never above the agreed tier"*).
 *
 * What it used is the measured tier (`observedTier`, `currentTier`): the
 * month's peak of migrations at the same time, and the data moved in total,
 * as it counts (the alpha's does not, managed 0040). The agreed tier is the
 * highest the organisation said yes to (`allowanceOf`), Free until the first
 * yes. The month bills the lower of the two: paths fall by themselves, the
 * data sets a floor, and nothing climbs past a yes.
 *
 * When the measurement is past what the month bills, `beyond` says why, so the
 * Billing page can say it (the owner, 2026-10-04): data that bands bought
 * cover (*"tiers buy lanes; top-ups buy room"*, so a top-up keeps the tier);
 * more at the same time than the agreed tier runs; or more moved than its
 * ceiling, where new items wait for a yes. And, past Large since the owner's
 * decision of 2026-11-24, `room`: more ran or moved than the agreed tier
 * covers, within the room the operator gave the organisation past it
 * (`ceiling-override.ts`), which the owner quotes; the month still bills the
 * agreed tier here.
 *
 * A tier the person picked is the least the month bills (workplan 0157 T6;
 * ADR-0014, *Amendment 2026-10-04, evening*: *"The month bills the higher of
 * the picked tier and the derived one, and the automatic downgrade stops at
 * the picked tier"*). Which pick counts in which month is `pickedFloorOf`'s
 * (tier-pick.ts). A pick is a yes, so it is never above the agreed tier; were
 * one ever, the agreed tier would bill, as nothing climbs past a yes.
 */

import type { Allowance } from './data-ceiling.ts';
import { MANAGED_TIERS, deriveTier, type ManagedTier, type TenantTier } from './tier-calculator.ts';

/** Why the measurement is past the tier billed. */
export type BeyondTheTier = 'bands' | 'room' | 'paths' | 'data';

export interface BilledTier {
  /** The tier the month bills: what it used, never above the agreed tier, never below the pick. */
  readonly tier: ManagedTier;
  /** Empty when the measurement is the tier billed. */
  readonly beyond: readonly BeyondTheTier[];
  /** True when the pick decides it: what was used is below the tier picked. */
  readonly picked: boolean;
}

/**
 * The tier the month bills, from the measured tier (null past Large, the last
 * plan), the agreed allowance, the measurement behind it, and the least the
 * picks let the month bill (`pickedFloorOf(…).now`; null for none).
 */
export function billedTierOf(
  measured: ManagedTier | null,
  allowance: Allowance,
  peakPaths: number,
  gbCounted: number,
  picked: ManagedTier | null = null,
): BilledTier {
  const place = (t: ManagedTier | null) => (t ? MANAGED_TIERS.findIndex((m) => m.id === t.id) : MANAGED_TIERS.length);
  const agreed = allowance.tier;
  // The pick, never above the agreed tier.
  const floor = picked && place(picked) > place(agreed) ? agreed : picked;
  if (measured && place(measured) <= place(agreed)) {
    if (floor && place(floor) > place(measured)) return { tier: floor, beyond: [], picked: true };
    return { tier: measured, beyond: [], picked: false };
  }
  const why = new Set<BeyondTheTier>();
  if (gbCounted > agreed.dataGb && gbCounted <= allowance.ceilingGb) {
    // The bands alone cover it, or it takes the room's band under them.
    why.add(gbCounted <= agreed.dataGb + allowance.topUpGb ? 'bands' : 'room');
  }
  if (peakPaths > agreed.paths) why.add(peakPaths <= allowance.paths ? 'room' : 'paths');
  if (gbCounted > allowance.ceilingGb) why.add('data');
  const order: readonly BeyondTheTier[] = ['bands', 'room', 'paths', 'data'];
  return { tier: agreed, beyond: order.filter((w) => why.has(w)), picked: false };
}

/**
 * THE TIER A PATH BRINGS BACK (ADR-0014: the data floor is *"published in
 * advance, announced before it happens, and ended when the last path ends"*;
 * workplan 0189 T21, finding F30).
 *
 * A month in which no migration held a path used nothing, and bills nothing
 * (`observedTier`). The data is still counted, so the floor comes back with
 * the next path: from the moment a migration starts, the month bills the
 * data's tier again, never above the agreed one. That is said before it
 * happens: on the Billing page while nothing runs, and at *Start* before the
 * press.
 *
 * A plan somebody picked rests the same way, and comes back the same way (the
 * owner, 2026-12-29; `pickedFloorOf`, tier-pick.ts): `floor.quiet` is the
 * pick that counts while nothing runs, `floor.now` the one that counts once a
 * migration does.
 *
 * This is the tier both name: what the month bills once one path runs in it,
 * where that is more than it bills now. `by` says whose it is, so the page
 * can say it: `data` where what was copied brings that tier by itself, and
 * `picked` where only the plan chosen does. Null where a path changes
 * nothing: a path already ran this month, or the month already bills as much.
 * One path is asked about, so the paths axis adds nothing here: running more
 * at the same time than the tier runs is the question *Start* already asks.
 */
export interface BroughtBack {
  readonly tier: ManagedTier;
  readonly by: 'data' | 'picked';
}

/** No pick at all: what the floor is for an organisation that never picked. */
const NO_PICK = { now: null, quiet: null } as const;

export function tierAPathBringsBack(
  measured: TenantTier,
  allowance: Allowance,
  floor: { readonly now: ManagedTier | null; readonly quiet: ManagedTier | null } = NO_PICK,
): BroughtBack | null {
  if (measured.evidence.peakPaths > 0) return null;
  const gb = measured.evidence.gbMoved;
  const place = (t: ManagedTier) => MANAGED_TIERS.findIndex((m) => m.id === t.id);
  const now = billedTierOf(measured.tier, allowance, 0, gb, floor.quiet).tier;
  const used = deriveTier(1, gb).tier;
  const withAPath = billedTierOf(used, allowance, 1, gb, floor.now).tier;
  if (place(withAPath) <= place(now)) return null;
  const byTheData = billedTierOf(used, allowance, 1, gb, null).tier;
  return { tier: withAPath, by: place(byTheData) >= place(withAPath) ? 'data' : 'picked' };
}
