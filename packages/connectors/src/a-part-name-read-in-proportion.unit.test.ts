// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PART'S NAME, READ IN PROPORTION TO IT (JS-04, an outside, read-only
 * check).
 *
 * `takeoutPartsBeside` built a pattern from the stem of an archive's own file
 * name, `^<stem>-(\d+)\.zip$` (case-insensitive), to find the other parts in
 * its folder. `partNumberOf` compares the stem a unit at a time instead, the
 * way such a pattern compares letters, and reads the rest with one fixed
 * pattern. These hold it to the pattern it replaced, built here as the
 * reference, on a table of examples and on generated names, letters outside
 * ASCII included, and hold its time in proportion to the name.
 */
import { describe, it, expect } from 'vitest';
import { partNumberOf } from './takeout-archive-reader.ts';

function before(candidate: string, stem: string): number | undefined {
  const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const found = new RegExp(`^${escaped}-(\\d+)\\.zip$`, 'i').exec(candidate);
  return found ? Number(found[1]) : undefined;
}

describe("a part's number beside its stem", () => {
  it.each([
    ['takeout-20261130T101010Z-001.zip', 'takeout-20261130T101010Z', 1],
    ['TAKEOUT-20261130t101010z-012.ZIP', 'takeout-20261130T101010Z', 12],
    ['takeout-20261130T101010Z-3.zip', 'takeout-20261130T101010Z', 3],
    ['takeout-20261130T101010Z-.zip', 'takeout-20261130T101010Z', undefined],
    ['takeout-20261130T101010Z-001.zip.part', 'takeout-20261130T101010Z', undefined],
    ['other-20261130T101010Z-001.zip', 'takeout-20261130T101010Z', undefined],
    ['takeout-20261130T101010Z-001-002.zip', 'takeout-20261130T101010Z', undefined],
    ['a.b-001.zip', 'a.b', 1],
    ['axb-001.zip', 'a.b', undefined],
    ['(x)+-001.zip', '(x)+', 1],
    ['Fotos-Été-001.zip', 'fotos-été', 1],
    ['ſ-001.zip', 's', undefined],
    ['K-001.zip', 'k', undefined],
  ])('%j beside %j is part %j', (candidate, stem, expected) => {
    expect(partNumberOf(candidate, stem)).toBe(expected);
    expect(before(candidate, stem)).toBe(expected);
  });

  it('agrees with the pattern it replaced on generated names', () => {
    let state = 9;
    const next = (n: number): number => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state % n;
    };
    const units = ['a', 'A', 's', 'S', 'ſ', 'k', 'K', 'K', 'é', 'É', 'ß', 'ı', 'I', '.', '-', '0', '1', '.zip', '.ZIP', '+', '\\'];
    const word = (max: number): string => Array.from({ length: next(max) }, () => units[next(units.length)]!).join('');
    for (let i = 0; i < 20_000; i += 1) {
      const stem = word(5);
      const candidate = next(2) === 0 ? word(9) : `${word(3)}${stem}${word(5)}`;
      expect([candidate, stem, partNumberOf(candidate, stem)]).toEqual([candidate, stem, before(candidate, stem)]);
    }
  });

  it.each([
    ['a long stem', 'a'.repeat(100_000), `${'a'.repeat(100_000)}-${'1'.repeat(100)}x`],
    ['a long number', 'a', `a-${'1'.repeat(100_000)}.zipx`],
  ])('reads %s in proportion to the name', (_what, stem, candidate) => {
    const started = performance.now();
    expect(partNumberOf(candidate, stem)).toBeUndefined();
    expect(performance.now() - started).toBeLessThan(1500);
  });
});
