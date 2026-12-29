// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIZE THAT IS COUNTED IN GB, AS A PLAN'S DATA IS (the owner, 2026-12-29:
 * *"use the same: 1,024 MB is 1 GB"*; workplan 0189, small finding q).
 *
 * What a plan holds, what was copied toward it and what a data limit stands
 * at reach a page as a number of GB. Six places wrote that number out, each
 * with its own copy of the rule, and each by the thousand: *1 TB = 1000 GB*.
 * The sizes of things a person can count themselves (`formatBytes`) go by
 * 1,024. So one mailbox read 3,2 GB on one line and 3,4 GB on the next.
 *
 * One rule now, in the one unit (`@openmig/shared`, `gb.ts`): TB from 1,024
 * GB, with one decimal, and GB below that. `withMb` says MB below a GB, for
 * the line that counts what was copied, so a migration that has just begun
 * does not read *0 GB*.
 */
import { GB_PER_TB, MB_PER_GB } from '@openmig/shared';

export function planSize(gb: number, number: (n: number) => string, withMb = false): string {
  if (gb >= GB_PER_TB) return `${number(Math.round((gb / GB_PER_TB) * 10) / 10)} TB`;
  if (withMb) {
    const mb = Math.round(gb * MB_PER_GB);
    if (gb > 0 && mb < MB_PER_GB) return `${number(Math.max(1, mb))} MB`;
  }
  return `${number(Math.round(gb * 10) / 10)} GB`;
}
