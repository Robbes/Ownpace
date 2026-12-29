// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * OF ABOUT HOW MANY (workplan 0154 T2): the rules that turn a progress row's
 * counts into *"18,234 of ~19,000"*, its bar, and *"3.1 of ~3.4
 * GB"*. Each case is one sentence of the plan.
 */
import { describe, it, expect } from 'vitest';
import { allCopied, barWidth, bytesOfAbout, copiedSize, progressTotals, wholePercent } from './progress-totals.ts';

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

/** *412 of ~412* said *about* beside two equal numbers (workplan 0189 T18, small finding e). */
describe('all of it copied', () => {
  const row = { domain: 'email', itemsSynced: 412, itemsFound: 412, lastSyncedAt: '2026-12-29T09:00:00.000Z' } as const;

  it('is said once a first full pass is in, and the copies are as many as were found, or more', () => {
    expect(allCopied(row)).toBe(true);
    expect(allCopied({ ...row, itemsSynced: 430 })).toBe(true);
  });

  it('is not said before that pass, however equal the numbers are', () => {
    expect(allCopied({ ...row, lastSyncedAt: undefined })).toBe(false);
  });

  it('is not said while something is missing, was left as it was, or failed', () => {
    expect(allCopied({ ...row, itemsSynced: 411 })).toBe(false);
    expect(allCopied({ ...row, itemsAdopted: 3 })).toBe(false);
    // The total grew with what arrived, so the numbers are equal with one still missing.
    expect(allCopied({ ...row, itemsSynced: 430, itemsFailed: 1 })).toBe(false);
  });

  it('is not said where nobody counted, or where nothing was found', () => {
    expect(allCopied({ ...row, itemsFound: undefined })).toBe(false);
    expect(allCopied({ ...row, itemsSynced: 0, itemsFound: 0 })).toBe(false);
  });

  it('is not said of only the last 90 days, except of a data type that is copied whole', () => {
    expect(allCopied(row, true)).toBe(false);
    expect(allCopied({ ...row, domain: 'contact' }, true)).toBe(true);
  });

  it('has a size of its own, where both sides were measured', () => {
    const files = { itemsSynced: 120, itemsFound: 120, bytesFound: 3.3 * GB, bytesTransferred: 3.4 * GB };
    expect(copiedSize(files, 'en')).toBe('3.4 GB');
    expect(copiedSize(files, 'nl')).toBe('3,4 GB');
    expect(copiedSize({ ...files, bytesFound: undefined }, 'en')).toBeNull();
    expect(copiedSize({ ...files, bytesTransferred: 0 }, 'en')).toBeNull();
  });
});
