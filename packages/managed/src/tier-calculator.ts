// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The tier calculator — the THIRD copy of the numbers, and its evidence
 * (workplan 0109 T4).
 *
 * ADR-0014's table now exists three times: the ADR itself, `site/prices.mjs`
 * (guarded against the ADR by `site/site.unit.test.ts`), and this file — the
 * managed side cannot import `site/` (it depends on nothing in the workspace,
 * deliberately — 0086 T7), so this is a re-implementation whose agreement is
 * proved by test rather than by sharing: `tier-calculator.unit.test.ts`
 * parses the ADR's own Markdown with the same structurally-identical guard,
 * and holds this table to the site's row for row. The drift this project has
 * caught twice cannot arrive quietly in the one copy that costs money.
 *
 * ## What decides, and from where
 *
 * Two axes, higher wins (ADR-0014): the month's PEAK of slot-holding paths
 * (`occupancy_peak`, T2 — never current occupancy, which forgets what ran
 * last week) and CUMULATIVE first-copy data (`bytes_moved`, T3 — never a
 * live-row SUM, which tombstones would lower). `currentTier` performs T2's
 * documented true-up first — `recordCurrentOccupancy` — so a month in which
 * nobody pressed anything still counts a standing fleet at the moment it is
 * read. The answer carries its EVIDENCE (the peak, its date, the data moved)
 * because T5's invoice line is a tier name plus exactly that.
 *
 * Past the table the answer is null — "talk to us" — the same deliberate end
 * the site publishes. Since the owner decided on 2026-11-24 that there are four
 * plans, the table ends at Large: past it, the operator gives one organisation
 * its room (`ceiling-override.ts`, managed 0069), and the owner quotes it.
 *
 * ## Extra large, in rows written before it went
 *
 * The id `xl` named Extra large, the fifth plan, until the owner's decision of
 * 2026-11-24. It is no plan now: nothing derives it, offers it or writes it.
 * The CHECKs of managed 0037, 0044, 0049 and 0056 still accept it, so a row
 * written before stays readable, and every reader of a stored tier id goes
 * through `tierIdOfRecord`, which reads it as Large: the plan an organisation
 * that picked Extra large is on since managed 0069.
 */

import type { PgDatabase } from '@openmig/ledger/db';
import { GB_PER_TB as STEP_TO_TB, gbOf, type NotificationLocale, type TenantId } from '@openmig/shared';
import { PgOccupancyPeakStore } from './occupancy-peak.ts';
import { PgBytesMovedStore } from './bytes-moved.ts';

/**
 * A TB in GB: 1,024, as every size is counted since the owner's decision of
 * 2026-12-29 (`@openmig/shared`, `gb.ts`). Until then the table was decimal.
 */
export const GB_PER_TB = STEP_TO_TB;

/** The four plans' ids (the owner decided on 2026-11-24: Free, Small, Medium and Large). */
export type TierId = 'free' | 'small' | 'medium' | 'large';

/** The plans a yes, a draw or a withdrawal can name: every one but Free, which is where everybody starts. */
export type PaidTierId = Exclude<TierId, 'free'>;

/**
 * A tier id as a stored row may hold it: one of the four, or `xl`, Extra large,
 * in a row written before the owner's decision of 2026-11-24. Read it with
 * `tierIdOfRecord`; never write it.
 */
export type RecordedTierId = TierId | 'xl';

export interface ManagedTier {
  readonly id: TierId;
  readonly name: string;
  /** Migrations at the same time this tier fits. */
  readonly paths: number;
  /** Cumulative data ceiling, in GB. A GB is 1,024 MB and a TB 1,024 GB (`gb.ts`, the owner, 2026-12-29). */
  readonly dataGb: number;
  /** Per month, in euro CENTS (VAT included). There is no setup fee (ADR-0014, 2026-10-03). */
  readonly monthlyCents: number;
  /** A year paid ahead, in euro cents: six months' price (ADR-0014). */
  readonly annualCents: number;
}

/**
 * ADR-0014's four, in ascending order (the owner decided on 2026-11-24: Extra
 * large goes, and Large is the last). Numbers guarded against the ADR's own
 * table.
 */
export const MANAGED_TIERS: ReadonlyArray<ManagedTier> = [
  // Free since 2026-09-24, and free means no billing: no invoice, no payment
  // method, no top-up (ADR-0014's operative rules). It was called Tiny until
  // the price list of 2026-09-29 came into force (0152 T6 (d)).
  // Counted in people since 2026-12-06 (the owner): each person is twelve at
  // the same time, so one person leaving Google and Microsoft both (up to ten)
  // fits Free. Free is one person, Small two, Medium a family of up to five,
  // and Large up to ten; the people are ADR-0014's column, and the site's.
  { id: 'free', name: 'Free', paths: 12, dataGb: 150, monthlyCents: 0, annualCents: 0 },
  { id: 'small', name: 'Small', paths: 24, dataGb: 500, monthlyCents: 500, annualCents: 3000 },
  { id: 'medium', name: 'Medium', paths: 60, dataGb: 1.5 * GB_PER_TB, monthlyCents: 1200, annualCents: 7200 },
  { id: 'large', name: 'Large', paths: 120, dataGb: 6 * GB_PER_TB, monthlyCents: 4000, annualCents: 24000 },
];

/**
 * The plan a stored tier id stands for now. `xl`, Extra large, reads as Large:
 * an organisation that picked it is on Large since managed 0069, with the
 * operator's room past it until the end of the Alpha. An id that is no plan,
 * now or before, is refused by name, never guessed.
 */
export function tierIdOfRecord(id: string): TierId {
  if (id === 'xl') return 'large';
  const tier = MANAGED_TIERS.find((t) => t.id === id);
  if (!tier) throw new Error(`'${id}' names no plan, current or retired`);
  return tier.id;
}

/** `tierIdOfRecord`, for a row that names a paid plan: a yes, a draw, a year, a withdrawal. */
export function paidTierIdOfRecord(id: string): PaidTierId {
  const tier = tierIdOfRecord(id);
  if (tier === 'free') throw new Error(`a paid plan was expected, and the row names Free`);
  return tier;
}

/**
 * Each plan's name in Dutch copy (the owner decided on 2026-11-24): Gratis,
 * Klein, Middel and Groot. The ids and the English names (`name`) stay. The
 * site (`copy.mjs`) and the app (`access.tier.*`) spell the same four; a mail
 * takes them from here.
 */
export const TIER_NAMES_NL: Readonly<Record<TierId, string>> = Object.freeze({
  free: 'Gratis',
  small: 'Klein',
  medium: 'Middel',
  large: 'Groot',
});

/** A plan's name in a mail's language. */
export function tierNameIn(id: TierId, locale: NotificationLocale): string {
  if (locale === 'nl') return TIER_NAMES_NL[id];
  return MANAGED_TIERS.find((t) => t.id === id)!.name;
}

export interface TierDerivation {
  /** null past the end of the table: the published answer is "talk to us". */
  readonly tier: ManagedTier | null;
  /** Which axis forced the answer — the invoice highlights it (ADR-0014's words). */
  readonly decidedBy: 'paths' | 'data' | 'both';
}

/**
 * The smallest tier that fits both axes; you are on the higher of them.
 *
 * The site's estimate derived the same until it was removed (the owner,
 * 2026-12-06); the site derives no tier now, and only its table is held to
 * this one.
 */
export function deriveTier(paths: number, gb: number): TierDerivation {
  const byPaths = MANAGED_TIERS.findIndex((t) => t.paths >= paths);
  const byData = MANAGED_TIERS.findIndex((t) => t.dataGb >= gb);
  if (byPaths === -1 || byData === -1) {
    return { tier: null, decidedBy: byPaths === -1 ? (byData === -1 ? 'both' : 'paths') : 'data' };
  }
  const i = Math.max(byPaths, byData);
  return {
    tier: MANAGED_TIERS[i]!,
    decidedBy: byPaths === byData ? 'both' : byPaths > byData ? 'paths' : 'data',
  };
}

/**
 * WHAT A MONTH USED: THE DATA FLOOR ENDS WHEN THE LAST PATH ENDS (ADR-0014,
 * *Paths fall; data does not*; workplan 0189 T21, finding F30; the owner,
 * 2026-12-27: *"The decision's rule"*).
 *
 * The data axis only rises, so it sets a floor under the tier. The decision
 * bounds that floor: *"published in advance, announced before it happens, and
 * ended when the last path ends."* The code had no such end. `deriveTier` was
 * asked with the data counted for ever and no path at all, and answered the
 * data's tier: an organisation that copied 200 GB and finished everything was
 * measured as Small in every month after, and billed it, where it had said
 * yes to Small once.
 *
 * So a month in which no migration held a path used nothing, and derives as a
 * month with nothing copied does: the first tier, by both axes. `peakPaths`
 * is the month's whole peak, a path held now included, so one migration that
 * ran on the first day keeps the floor for that month. The data is not
 * forgotten: `bytes_moved` counts for ever, the evidence still carries it,
 * and the next month with a path derives from it again.
 *
 * `deriveTier` itself is left as the table's rule. What something WOULD use,
 * with no month behind it, is not a month's measurement.
 */
function tierAMonthUsed(peakPaths: number, gbMoved: number): TierDerivation {
  return peakPaths === 0 ? deriveTier(0, 0) : deriveTier(peakPaths, gbMoved);
}

export interface TierEvidence {
  /** The month's recorded peak of slot-holding paths, after the true-up. */
  readonly peakPaths: number;
  /** When the peak was set — "6 paths at the same time on 12 August". */
  readonly peakAt?: string;
  /** Cumulative first-copy data, in GB of 1,024 MB (`gb.ts`). */
  readonly gbMoved: number;
}

export interface TenantTier extends TierDerivation {
  readonly evidence: TierEvidence;
}

/**
 * The tenant's tier for the CURRENT month, with the evidence an invoice
 * quotes.
 *
 * Runs T2's true-up first: a standing fleet in a quiet month raised no mark,
 * and the moment somebody asks is the moment that gap closes. The data axis
 * reads the meter's lifetime total — never a live-row SUM. Call it inside
 * `withTenant`, like every store here.
 *
 * For a PAST month there is no true-up to run (the recorder writes only the
 * month it is called in): read `PgOccupancyPeakStore.forMonth` directly and
 * derive with the meter total as of period close — T5's scheduled close is
 * where that belongs.
 */
/**
 * The read-only twin of `currentTier`, for surfaces that LOOK without pricing.
 *
 * `currentTier` trues the month up — it writes the peak it is about to read —
 * because it runs at a moment that prices something. The operator's support
 * screen must give the same answer while writing nothing: an operator looking
 * must not move a billing mark, and under the operator subject the tenant-RLS
 * write would be refused anyway. So the caller hands in what the support view
 * serves — the recorded peak (0 when nothing raised the mark), the live count
 * of slot-holding paths, and the meter — and this derives from the higher of
 * the two peaks, which is exactly the number the true-up would have written.
 *
 * A month with no path at all derives the first tier, whatever was copied
 * before (`tierAMonthUsed`), here as in `currentTier`.
 *
 * `evidence.peakPaths` is that EFFECTIVE peak. `peakAt` is deliberately not
 * set: when the live count is the higher number, the moment it becomes the
 * month's mark is when something records it, and this function records
 * nothing. `support-routes.unit.test.ts` pins the parity with `currentTier`
 * over a real database, which is the guard that matters — a drift between the
 * screen and the invoice is the confusion this whole surface exists to
 * prevent.
 */
export function observedTier(peakRecorded: number, pathsNow: number, gbMoved: number): TenantTier {
  const peakPaths = Math.max(peakRecorded, pathsNow);
  return {
    ...tierAMonthUsed(peakPaths, gbMoved),
    evidence: { peakPaths, gbMoved },
  };
}

export async function currentTier(db: PgDatabase, tenantId: TenantId): Promise<TenantTier> {
  const peaks = new PgOccupancyPeakStore(db);
  await peaks.recordCurrentOccupancy(tenantId);
  const now = new Date();
  const peak = await peaks.forMonth(tenantId, now);
  // What counts: the alpha's data does not (managed 0040).
  const bytes = await new PgBytesMovedStore(db).counted(tenantId);
  // In the one unit every size has (`gbOf`): a GB is 1,024 MB.
  const gbMoved = gbOf(bytes);
  const peakPaths = peak?.peakPaths ?? 0;
  return {
    ...tierAMonthUsed(peakPaths, gbMoved),
    evidence: {
      peakPaths,
      ...(peak?.peakAt ? { peakAt: peak.peakAt } : {}),
      gbMoved,
    },
  };
}
