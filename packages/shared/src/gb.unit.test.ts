// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE UNIT FOR A SIZE (the owner, 2026-12-29: *"use the same: 1,024 MB is 1
 * GB"*). `gb.ts` says the rule; this holds its numbers, since everything about
 * a plan is weighed with them.
 */
import { describe, it, expect } from 'vitest';
import { BYTES_PER_GB, GB_PER_TB, MB_PER_GB, gbOf } from './gb.ts';

describe('one unit for a size', () => {
  it('counts 1,024 MB to a GB and 1,024 GB to a TB', () => {
    expect(MB_PER_GB).toBe(1024);
    expect(GB_PER_TB).toBe(1024);
    expect(BYTES_PER_GB).toBe(1024 * 1024 * 1024);
  });

  it('reads the meter in that unit, whatever it is handed', () => {
    expect(gbOf(BYTES_PER_GB)).toBe(1);
    expect(gbOf(BigInt(BYTES_PER_GB) * 150n)).toBe(150);
    // As Postgres hands a bigint over.
    expect(gbOf(String(BYTES_PER_GB * 2))).toBe(2);
    expect(gbOf(0)).toBe(0);
  });

  it('gives a mailbox the number a screen shows for it: 3.4 thousand million bytes is 3.2 GB', () => {
    expect(Math.round(gbOf(3_400_000_000) * 10) / 10).toBe(3.2);
  });
});
