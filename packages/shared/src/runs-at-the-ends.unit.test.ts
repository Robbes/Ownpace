// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A run of characters at either end of a text, read in one pass.
 *
 * `withoutTrailing`, `withoutLeading` and `withoutEither` answer exactly what
 * `replace(/X+$/, '')`, `replace(/^X+/, '')` and `replace(/^X+|X+$/g, '')`
 * answer, for a single character or a class of them, and in time that grows
 * with the text: a pattern ending `X+$` tries every start in a long run of X
 * that is not at the end, which is quadratic in the run.
 */

import { describe, it, expect } from 'vitest';
import { withoutEither, withoutLeading, withoutTrailing, withoutTrailingOnEachLine } from './runs-at-the-ends.ts';

/** A random text over a small alphabet, so runs of the characters tested are common. */
function randomText(alphabet: string, length: number, seed: { n: number }): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    seed.n = (seed.n * 1103515245 + 12345) % 2147483648;
    out += alphabet[seed.n % alphabet.length];
  }
  return out;
}

const ms = (f: () => unknown): number => {
  const start = performance.now();
  f();
  return performance.now() - start;
};

describe('the same answers as the patterns they replace', () => {
  const seed = { n: 7 };
  const cases: Array<[string, string, RegExp, RegExp, RegExp]> = [
    ['/', 'a/b ', /\/+$/, /^\/+/, /^\/+|\/+$/g],
    ['=', 'a=b', /=+$/, /^=+/, /^=+|=+$/g],
    ['-', 'a-b', /-+$/, /^-+/, /^-+|-+$/g],
  ];
  for (const [chars, alphabet, trailing, leading, either] of cases) {
    it(`for ${JSON.stringify(chars)}, over 20,000 random texts`, () => {
      for (let i = 0; i < 20_000; i++) {
        const text = randomText(alphabet, i % 17, seed);
        expect(withoutTrailing(text, chars), JSON.stringify(text)).toBe(text.replace(trailing, ''));
        expect(withoutLeading(text, chars), JSON.stringify(text)).toBe(text.replace(leading, ''));
        expect(withoutEither(text, chars), JSON.stringify(text)).toBe(text.replace(either, ''));
      }
    });
  }

  it('for a class given as a test, `[\\s:—-]` included', () => {
    const cls = (c: string) => /[\s:—-]/.test(c);
    for (let i = 0; i < 20_000; i++) {
      const text = randomText('a \t\n:—- ', i % 17, seed);
      expect(withoutTrailing(text, cls), JSON.stringify(text)).toBe(text.replace(/[\s:—-]+$/, ''));
    }
  });
});

describe('on each line, as a multiline pattern reads it', () => {
  it('answers what replace(/[ \\t]+$/gm) answers, every line terminator included', () => {
    const seed = { n: 11 };
    for (let i = 0; i < 20_000; i++) {
      const text = randomText('a \t\n\r\u2028\u2029', i % 19, seed);
      expect(withoutTrailingOnEachLine(text, ' \t'), JSON.stringify(text)).toBe(text.replace(/[ \t]+$/gm, ''));
    }
  });
});

/**
 * How much longer `f` takes on a run `GROWTH` times as long: the least time of five tries on a
 * run of `RUN` characters, against the least of five on one of `GROWTH × RUN`. Time that grows
 * with the text takes at most about `GROWTH` times as long; time quadratic in the run, about
 * `GROWTH²` times.
 *
 * Each is the least of its tries because load on the machine only ever adds to a try: the least
 * is the one nearest the work itself. A ratio of two times taken on one machine a moment apart
 * does not depend on how fast that machine is. The test used to hold each call on a 50,000
 * character run under 50 ms of wall clock, which a loaded machine missed: 90 ms once on a shared
 * CI runner, with the work itself well under a millisecond.
 */
const RUN = 500;
const GROWTH = 16;
/** Halfway between linear and quadratic, on a log scale: `GROWTH` ** 1.5, 64. */
const LINEAR_AT_MOST = GROWTH ** 1.5;

function growth(f: (text: string) => string, textOf: (run: number) => string): number {
  const least = (text: string): number => {
    f(text); // once untimed: a string built by concatenation is flattened when first read
    let best = Infinity;
    for (let i = 0; i < 5; i++) best = Math.min(best, ms(() => f(text)));
    return best;
  };
  const short = least(textOf(RUN));
  return least(textOf(GROWTH * RUN)) / short;
}

describe('in time that grows with the text', () => {
  it('a long run of the character that is not at the end', () => {
    expect(growth((t) => withoutTrailing(t, '/'), (n) => `${'/'.repeat(n)}a`)).toBeLessThan(LINEAR_AT_MOST);
    expect(growth((t) => withoutEither(t, '/'), (n) => `a${'/'.repeat(n)}a`)).toBeLessThan(LINEAR_AT_MOST);
    expect(growth((t) => withoutTrailing(t, (c) => /\s/.test(c)), (n) => `x${' '.repeat(n)}x`)).toBeLessThan(LINEAR_AT_MOST);
    expect(growth((t) => withoutTrailingOnEachLine(t, ' \t'), (n) => `x${' '.repeat(n)}x\n`)).toBeLessThan(LINEAR_AT_MOST);
  });

  it('the same measure reads a scan that backtracks as the pattern does as quadratic', () => {
    // So the measure above is seen to tell the two apart, and not to pass for want of resolution.
    // What `/\/+$/` does, written out rather than left to the engine, which a later engine may do
    // otherwise: from each start in the run, walk the rest of it to see whether it reaches the end.
    const backtracking = (text: string): string => {
      for (let start = 0; start < text.length; start++) {
        let end = start;
        while (end < text.length && text[end] === '/') end++;
        if (end > start && end === text.length) return text.slice(0, start);
      }
      return text;
    };
    expect(growth(backtracking, (n) => `${'/'.repeat(n)}a`)).toBeGreaterThan(LINEAR_AT_MOST);
  });
});
