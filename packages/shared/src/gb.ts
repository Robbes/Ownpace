// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE UNIT FOR A SIZE: 1,024 MB IS 1 GB (the owner, 2026-12-29: *"use the
 * same: 1,024 MB is 1 GB"*; ADR-0014, *Amendment 2026-12-29*; workplan 0189,
 * small finding q).
 *
 * Two units stood side by side. Every size a screen shows was counted in
 * steps of 1,024 (`formatBytes` in the web app), and everything about a plan
 * was counted in steps of 1,000: the table's data, the meter, the data limit
 * and the invoice's line. So one mailbox read *3,2 GB* where it was counted
 * and *3,4 GB* where it was weighed against the plan, on one screen, and a
 * person could not check the second number against the first.
 *
 * The owner chose the screens' unit for both. A plan's *150 GB* is therefore
 * 150 times 1,024 MB, and so on down to the byte: nobody gets less room than
 * the same words gave them before, and the number that decides a plan is the
 * number a screen shows.
 *
 * Every reader of the meter, and every place that writes a size about a plan,
 * takes the unit from here, so the two cannot drift apart again. The site's
 * own table repeats it (`site/prices.mjs`), and a test holds the two together.
 */

/** How many MB a GB is, and how many GB a TB is. */
export const UNITS_PER_STEP = 1024;

/** A TB in GB. */
export const GB_PER_TB = UNITS_PER_STEP;

/** A GB in MB. */
export const MB_PER_GB = UNITS_PER_STEP;

/** A GB in bytes: 1,024 times 1,024 times 1,024. */
export const BYTES_PER_GB = UNITS_PER_STEP ** 3;

/**
 * Bytes as GB, for the meter's readers. `Number` is exact far past any amount
 * a plan holds (2^53 bytes is about eight million TB).
 */
export function gbOf(bytes: number | bigint | string): number {
  return Number(bytes) / BYTES_PER_GB;
}
