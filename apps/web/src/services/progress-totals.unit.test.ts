// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * OF ABOUT HOW MANY (workplan 0154 T2): the rules that turn a progress row's
 * counts into *"18,234 of ~19,000"*, its bar, and *"3.1 of ~3.4
 * GB"*. Each case is one sentence of the plan.
 */
import { describe, it, expect } from 'vitest';
import { allCopied, barWidth, bytesOfAbout, progressTotals, wholePercent } from './progress-totals.ts';

const GB = 1024 ** 3;
const MB = 1024 ** 2;

describe('the total a row is set against', () => {
  it('is what discovery found', () => {
    const totals = progressTotals({ itemsSynced: 18_234, itemsFound: 19_000 });
    expect(totals).toEqual({ kind: 'ofAbout', total: 19_000, copiedShare: 18_234 / 19_000, leftShare: 0 });
  });

  /**
   * ABOUT IS LITERAL. The source keeps changing after discovery counted it, and
   * everything that arrived came from it: the total grows with what arrived,
   * and the bar is never above 100%.
   */
  it('grows with what arrived when that passes it, so the bar stops at 100%', () => {
    const totals = progressTotals({ itemsSynced: 19_250, itemsFound: 19_000 });
    expect(totals).toMatchObject({ kind: 'ofAbout', total: 19_250, copiedShare: 1 });
  });

  it('counts what was left as it was among what arrived', () => {
    const totals = progressTotals({ itemsSynced: 18_700, itemsAdopted: 402, itemsFound: 19_000 });
    expect(totals).toMatchObject({ kind: 'ofAbout', total: 19_102 });
    if (totals.kind !== 'ofAbout') throw new Error('unreachable');
    expect(totals.copiedShare + totals.leftShare).toBe(1);
  });

  it('gives the left-as-they-are part its own share, after the copies', () => {
    const totals = progressTotals({ itemsSynced: 200, itemsAdopted: 402, itemsFound: 612 });
    expect(totals).toEqual({ kind: 'ofAbout', total: 612, copiedShare: 200 / 612, leftShare: 402 / 612 });
  });

  /** Hard rule 9: no count from discovery is no total, never *"of 0"*. */
  it('is not known when discovery has no count', () => {
    expect(progressTotals({ itemsSynced: 412 })).toEqual({ kind: 'notKnown' });
    expect(progressTotals({ itemsSynced: 0, itemsAdopted: 3 })).toEqual({ kind: 'notKnown' });
  });

  /** A counted zero is an answer: the source held none, and none arrived. */
  it('says none were found when discovery counted none and none arrived', () => {
    expect(progressTotals({ itemsSynced: 0, itemsFound: 0 })).toEqual({ kind: 'noneFound' });
    expect(progressTotals({ itemsSynced: 0, itemsAdopted: 0, itemsFound: 0 })).toEqual({ kind: 'noneFound' });
  });

  it('grows from a counted zero when items arrived since', () => {
    expect(progressTotals({ itemsSynced: 5, itemsFound: 0 })).toMatchObject({ kind: 'ofAbout', total: 5, copiedShare: 1 });
  });

  it('starts at an empty bar before anything arrived: a counted zero, not an unknown', () => {
    expect(progressTotals({ itemsSynced: 0, itemsFound: 2_000 })).toMatchObject({ kind: 'ofAbout', copiedShare: 0 });
  });
});

describe("the bar's value for a screen reader", () => {
  it('is whole percent, rounded down, so 99.6% is not announced as done', () => {
    expect(wholePercent(18_234 / 19_000)).toBe(95);
    expect(wholePercent(0.996)).toBe(99);
    expect(wholePercent(1)).toBe(100);
    expect(wholePercent(0)).toBe(0);
  });
});

describe("the bar's parts, as they are drawn", () => {
  /**
   * TWO DECIMALS, so the width drawn is the width read back. Unrounded, 210 of
   * 612 was 34.31372549019608%, which jsdom 31 read back as 34.3137%.
   */
  it('is a percent to two decimals', () => {
    expect(barWidth(0, 210 / 612)).toBe('34.31%');
    expect(barWidth(210 / 612, 210 / 612 + 402 / 612)).toBe('65.69%');
    expect(barWidth(0, 18_234 / 19_000)).toBe('95.97%');
  });

  /**
   * EDGES, NOT PARTS. Rounded on their own, 3.125% and 96.875% are 3.13% and
   * 96.88%, and the two parts would draw 100.01% of the bar.
   */
  it('rounds the edges, so the two parts meet and never pass 100%', () => {
    const totals = progressTotals({ itemsSynced: 1, itemsAdopted: 31, itemsFound: 32 });
    if (totals.kind !== 'ofAbout') throw new Error('unreachable');
    expect(barWidth(0, totals.copiedShare)).toBe('3.13%');
    expect(barWidth(totals.copiedShare, totals.copiedShare + totals.leftShare)).toBe('96.87%');
  });

  it('draws none as 0% and all of it as 100%', () => {
    expect(barWidth(0, 0)).toBe('0%');
    expect(barWidth(0, 1)).toBe('100%');
  });
});

describe('the bytes, as one quantity', () => {
  it('reads both sides in the total’s unit', () => {
    expect(bytesOfAbout({ itemsSynced: 18_234, bytesTransferred: 3.1 * GB, bytesFound: 3.4 * GB }, 'en')).toEqual({
      done: '3.1',
      total: '3.4 GB',
    });
  });

  it('writes the decimals the way the reader’s language does', () => {
    expect(bytesOfAbout({ itemsSynced: 18_234, bytesTransferred: 3.1 * GB, bytesFound: 3.4 * GB }, 'nl')).toEqual({
      done: '3,1',
      total: '3,4 GB',
    });
  });

  it('gives a part too small for the total’s unit its own, rather than 0.0', () => {
    expect(bytesOfAbout({ itemsSynced: 40, bytesTransferred: 5 * MB, bytesFound: 3.4 * GB }, 'en')).toEqual({
      done: '5.0 MB',
      total: '3.4 GB',
    });
  });

  it('says 0 before anything arrived', () => {
    expect(bytesOfAbout({ itemsSynced: 0, bytesTransferred: 0, bytesFound: 38 * GB }, 'en')).toEqual({
      done: '0',
      total: '38.0 GB',
    });
  });

  it('grows with what arrived, as the items do', () => {
    expect(bytesOfAbout({ itemsSynced: 9, bytesTransferred: 3.6 * GB, bytesFound: 3.4 * GB }, 'en')).toEqual({
      done: '3.6',
      total: '3.6 GB',
    });
  });

  /** Nothing about bytes rather than a number nobody measured (hard rule 9). */
  it('is left out when either side was not measured', () => {
    // No size from discovery: the source has no cheap sizes.
    expect(bytesOfAbout({ itemsSynced: 612, bytesTransferred: 190_000 }, 'en')).toBeNull();
    // Copies with no size recorded for any of them.
    expect(bytesOfAbout({ itemsSynced: 612, bytesTransferred: 0, bytesFound: 4 * MB }, 'en')).toBeNull();
    // A row from before the bytes were read here.
    expect(bytesOfAbout({ itemsSynced: 612, bytesFound: 4 * MB }, 'en')).toBeNull();
    // Nothing found and nothing arrived: *"0 of ~0 B"* says nothing.
    expect(bytesOfAbout({ itemsSynced: 0, bytesTransferred: 0, bytesFound: 0 }, 'en')).toBeNull();
  });
});

/**
 * ALL OF THEM (workplan 0189 T18, small finding e; the owner, 2026-12-29).
 * *"412 of ~412"* says about beside two equal numbers. Once a first pass has
 * completed and nothing waits, the row says *All 412 copied*.
 */
describe('all of them', () => {
  const PASSED = '2026-12-29T10:00:00.000Z';

  it('is the total, once a first pass completed and the copies are all of it', () => {
    expect(allCopied({ itemsSynced: 412, itemsFound: 412, lastSyncedAt: PASSED }, true)).toBe(412);
  });

  it('and where more arrived than discovery found: the total grew with them', () => {
    expect(allCopied({ itemsSynced: 430, itemsFound: 412, lastSyncedAt: PASSED }, true)).toBe(430);
  });

  it('is not said while the first copy runs: no pass completed, and about is still literal', () => {
    expect(allCopied({ itemsSynced: 412, itemsFound: 412 }, true)).toBeUndefined();
  });

  it('nor where fewer arrived than were found', () => {
    expect(allCopied({ itemsSynced: 411, itemsFound: 412, lastSyncedAt: PASSED }, true)).toBeUndefined();
  });

  it('nor where some were left as they were: they are in the new account, and were not copied', () => {
    expect(allCopied({ itemsSynced: 400, itemsAdopted: 12, itemsFound: 412, lastSyncedAt: PASSED }, true)).toBeUndefined();
  });

  it('nor where something failed, is tried again or waits, or nobody counted that', () => {
    expect(allCopied({ itemsSynced: 412, itemsFound: 412, lastSyncedAt: PASSED }, false)).toBeUndefined();
  });

  it('nor of a total nobody took, or of none', () => {
    expect(allCopied({ itemsSynced: 412, lastSyncedAt: PASSED }, true)).toBeUndefined();
    expect(allCopied({ itemsSynced: 0, itemsFound: 0, lastSyncedAt: PASSED }, true)).toBeUndefined();
  });
});
