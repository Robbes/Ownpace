// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EACH TIER AT ITS OWN PACE (workplan 0157 T2; ADR-0014, *Amendment
 * 2026-10-04, evening*).
 *
 * The owner, 2026-10-04: Free runs each migration at one pass a day, *"the
 * first right after the preflight"*; the paid tiers look as often as every 15
 * minutes. So a migration of an organisation the month bills as Free is due 24
 * hours after its last pass STARTED, its first copy included, where a paid
 * tier's first copy runs pass after pass (0156 T5). A migration that never ran
 * is due at once whatever the tier, so the first pass still follows the
 * preflight.
 *
 * WHAT THIS DECIDES, AND WHAT IT DOES NOT. It says how many minutes at least
 * lie between two passes of an organisation's migrations: a number, which
 * `isSyncDue` takes beside its other facts, so `orchestration` never learns
 * what a tier is (AGENTS.md hard rule 5). The tick (`managed-sync-tick.ts`)
 * asks it, and so does *Sync now*, which refuses a press on Free while the
 * pace has not come round.
 *
 * THE TIER IS THE ONE THE MONTH BILLS WHILE A MIGRATION RUNS (`paceTierNow`,
 * over `billedTierOf`): what was used, never above the agreed tier, and never
 * below a tier the person picked (0157 T6).
 * An organisation that said yes to Small but uses what Free holds is billed
 * Free and runs at Free's pace; one billed Small, by what it used or by its
 * pick, runs at a paid tier's. The pace follows what is paid for, from the
 * moment a pick is made.
 *
 * NOT DURING THE ALPHA (the owner, 2026-10-04: *"No, alpha is free for
 * everything that testers want to do. So also the higher tiers are free for
 * them."*): every tier runs at a paid tier's pace while the stage is `alpha`,
 * as the data ceiling does not hold then either. The stage is read as
 * `holdsAtCeiling` reads it, so the two cannot disagree on when the alpha is.
 */

import type { PgDatabase } from '@openmig/ledger/db';
import { PgPathLifecycleStore } from '@openmig/ledger';
import type { TenantId } from '@openmig/shared';
import { allowanceOf, holdsAtCeiling, PgDataAllowanceStore, type Allowance } from './data-ceiling.ts';
import { billedTierOf, tierAPathBringsBack, type BilledTier } from './billed-tier.ts';
import { PgBytesMovedStore } from './bytes-moved.ts';
import { PgOccupancyPeakStore, type OccupancyPeak } from './occupancy-peak.ts';
import { observedTier, type ManagedTier, type TenantTier } from './tier-calculator.ts';
import { pickedFloorOf, PgTierPickStore, type PickedFloor } from './tier-pick.ts';

/** Free's pace: one pass a day, measured from when the last one started. */
export const FREE_PASS_EVERY_MINUTES = 24 * 60;

/**
 * The least minutes between two passes of a migration, for the tier the month
 * bills and the stage this deployment runs. 0 is no floor beyond the schedule's
 * own and the 15-minute one every migration has.
 */
export function leastMinutesBetweenPasses(billed: ManagedTier, stage: string | undefined): number {
  if (!holdsAtCeiling(stage)) return 0;
  return billed.id === 'free' ? FREE_PASS_EVERY_MINUTES : 0;
}

/** Decimal GB, the tier table's unit, as every reader of the meter divides it. */
const BYTES_PER_GB = 1e9;

/** What this month bills an organisation, with the agreement and the picks it was read from. */
export interface BilledNow {
  readonly billed: BilledTier;
  /** The highest tier said yes to, and the data ceiling. */
  readonly allowance: Allowance;
  /** The least the picks let this month and the next bill. */
  readonly floor: PickedFloor;
  /**
   * What was used: the tier the higher of the month's recorded peak and the
   * paths held now, and the data counted, derive (`observedTier`), with the
   * axis that decided it. The invoice's line quotes it (0111 slice 4).
   */
  readonly measured: TenantTier;
  /** The month's recorded peak, with the moment it was set; null when nothing raised it. */
  readonly peak: OccupancyPeak | null;
}

/**
 * The tier this month bills the organisation, read as the Billing page reads
 * it (`routes/billing`: `observedTier`, then `billedTierOf`), and writing
 * nothing: the tick asks it every minute, and asking prices nothing.
 *
 * Every store filters by the organisation itself, so this is right in the
 * organisation's own transaction (`withTenant`, the API) and over the system
 * role's connection, which bypasses row security (the tick, granted in managed
 * migrations 0041 and 0044).
 *
 * The operator's room past the plan (`ceiling-override.ts`, managed 0069) is
 * not read here: it changes no tier and no price, as the month bills the
 * agreed tier and the owner quotes the room, and the system role is granted
 * none of it. `allowance.room` is therefore null in what this returns; the
 * Billing page reads the room itself for what it says beside the tier.
 */
export async function readBilledNow(db: PgDatabase, tenantId: TenantId, now: Date): Promise<BilledNow> {
  const grants = await new PgDataAllowanceStore(db).grants(tenantId);
  const picks = await new PgTierPickStore(db).picks(tenantId);
  const peak = await new PgOccupancyPeakStore(db).forMonth(tenantId, now);
  const pathsNow = await new PgPathLifecycleStore(db).slotsHeld(tenantId);
  // What counts toward the tier: the alpha's data does not (managed 0040).
  const gb = Number(await new PgBytesMovedStore(db).counted(tenantId)) / BYTES_PER_GB;
  const measured = observedTier(peak?.peakPaths ?? 0, pathsNow, gb);
  const allowance = allowanceOf(grants);
  const floor = pickedFloorOf(picks, now);
  return {
    billed: billedTierOf(measured.tier, allowance, measured.evidence.peakPaths, gb, floor.now),
    allowance,
    floor,
    measured,
    peak,
  };
}

/** The tier this month bills the organisation (`readBilledNow`), and only that. */
export async function billedTierNow(db: PgDatabase, tenantId: TenantId, now: Date): Promise<ManagedTier> {
  return (await readBilledNow(db, tenantId, now)).billed.tier;
}

/**
 * THE TIER THE PACE FOLLOWS (workplan 0189 T21): the tier the month bills
 * while a migration runs in it.
 *
 * A pace is a running migration's. A month in which no migration held a path
 * bills the first tier, whatever was copied before (`observedTier`, ADR-0014:
 * the data floor is *"ended when the last path ends"*), and a migration that
 * starts in it brings the data's tier back (`tierAPathBringsBack`). So in such
 * a month the tier the month bills is not the tier a migration would run at.
 * Asked with it, the doors refused an hourly schedule and held a first pass
 * for a day, for an organisation whose start bills Small.
 *
 * Every reader of the pace asks this: the tick, *Sync now*, the doors that
 * set a schedule or start a pass, and the mails that say the pace. Where a
 * migration already ran this month, or a start changes nothing, it is the
 * tier the month bills.
 */
export async function paceTierNow(db: PgDatabase, tenantId: TenantId, now: Date): Promise<ManagedTier> {
  const read = await readBilledNow(db, tenantId, now);
  return tierAPathBringsBack(read.measured, read.allowance, read.floor.now) ?? read.billed.tier;
}

/** When the pace lets a migration run its next pass: its last start plus the floor. */
export function nextPassByPace(lastStartedAt: Date, leastMinutes: number): Date {
  return new Date(lastStartedAt.getTime() + leastMinutes * 60_000);
}
