// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIZE THAT IS COUNTED IN GB (the owner, 2026-12-29: *"use the same: 1,024
 * MB is 1 GB"*; workplan 0189, small finding q). One rule for the six places
 * that write a plan's data, and the same unit as `formatBytes`, so one
 * mailbox reads the same on every line of a screen.
 */
import { describe, it, expect } from 'vitest';
import { planSize } from './plan-size.ts';
import { formatBytes } from './bytes.ts';

const plain = (n: number) => String(n);
const dutch = (n: number) => new Intl.NumberFormat('nl').format(n);

describe('a size counted in GB', () => {
  it('says GB below a TB, and TB from 1,024 GB on, with one decimal', () => {
    expect(planSize(150, plain)).toBe('150 GB');
    expect(planSize(500, plain)).toBe('500 GB');
    expect(planSize(1023, plain)).toBe('1023 GB');
    expect(planSize(1024, plain)).toBe('1 TB');
    expect(planSize(1536, plain)).toBe('1.5 TB');
    expect(planSize(6144, plain)).toBe('6 TB');
    // What the thousand made a TB is not one: it reads as the GB it is.
    expect(planSize(1000, plain)).toBe('1000 GB');
  });

  it('writes the number as the page does', () => {
    expect(planSize(1536, dutch)).toBe('1,5 TB');
    expect(planSize(3.2, dutch)).toBe('3,2 GB');
  });

  it('says MB below a GB only where it is asked to, and never none for something', () => {
    expect(planSize(0.5, plain, true)).toBe('512 MB');
    expect(planSize(0.0001, plain, true)).toBe('1 MB');
    expect(planSize(0, plain, true)).toBe('0 GB');
    expect(planSize(0.5, plain)).toBe('0.5 GB');
  });

  it('agrees with the size a screen shows for the same bytes', () => {
    const bytes = 3_400_000_000;
    expect(formatBytes(bytes, 'nl')).toBe('3,2 GB');
    expect(planSize(bytes / 1024 ** 3, dutch)).toBe('3,2 GB');
  });
});
