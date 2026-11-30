// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LISTED HOST, READ IN PROPORTION TO ITS NAME (JS-04, an outside, read-only
 * check).
 *
 * `OWNPACE_REACHABLE_HOSTS` was checked with a pattern that repeated a group
 * holding quantifiers of its own. The name is now split at its dots and each
 * label matched alone. These hold `isListedName` to the pattern it replaced,
 * kept here as the reference, on a table of examples and on generated names,
 * and hold its time in proportion to the name: each crafted name below is
 * 100,000 characters, and the bound is generous.
 */
import { describe, it, expect } from 'vitest';
import { isListedName, reachableHostsFrom } from './reachable-host.ts';

const BEFORE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.?$/i;
const LONG = 100_000;

describe('a host name the allow list takes', () => {
  it.each([
    ['stalwart', true],
    ['mail.example.org', true],
    ['Mail.Example.ORG.', true],
    ['a-b.c-d', true],
    [`${'a'.repeat(63)}.org`, true],
    [`${'a'.repeat(64)}.org`, false],
    ['-a.org', false],
    ['a-.org', false],
    ['a..org', false],
    ['.org', false],
    ['org..', false],
    ['.', false],
    ['*.example.org', false],
    ['example.org:443', false],
    ['exa_mple.org', false],
  ])('%j is one: %s', (name, expected) => {
    expect(isListedName(name)).toBe(expected);
    expect(BEFORE.test(name)).toBe(expected);
  });

  it('agrees with the pattern it replaced on generated names', () => {
    let state = 3;
    const next = (n: number): number => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state % n;
    };
    const alphabet = ['a', 'Z', '0', '-', '.', '_', '*', 'a'.repeat(30), '-'.repeat(30)];
    for (let i = 0; i < 20_000; i += 1) {
      const name = Array.from({ length: next(10) }, () => alphabet[next(alphabet.length)]!).join('');
      expect([name, isListedName(name)]).toEqual([name, BEFORE.test(name)]);
    }
  });

  it.each([
    ['one long label', `${'a'.repeat(LONG)}!`],
    ['many labels', `${'a.'.repeat(LONG / 2)}!`],
    ['labels with hyphens', `${'a-a.'.repeat(LONG / 4)}!`],
    ['labels of sixty characters', `${`${'a'.repeat(60)}.`.repeat(Math.floor(LONG / 61))}!`],
  ])('reads %s in proportion to the name', (_what, name) => {
    const started = performance.now();
    expect(() => reachableHostsFrom(name)).toThrow(/is not a host name/);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});
