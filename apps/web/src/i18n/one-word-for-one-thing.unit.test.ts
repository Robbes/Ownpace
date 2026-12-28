// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE WORD FOR ONE THING (workplan 0189 T8, finding F38).
 *
 * A review of the screens found one act under three words on one screen
 * (*koppelen*, *verbinden*, *aanmelden*), the test phase under two names on one
 * page (*de Alpha*, *de Alpha-fase*), and one person called *zij*. The glossary
 * has a row for each now (`GLOSSARY.md`). This holds the Dutch the dictionary
 * says, and the informal twins of a person's pages, to those rows, so that the
 * word that went does not come back in the next sentence somebody writes.
 *
 * Each rule names the keys it leaves alone and why. A key added to a list is
 * a decision somebody reads in review, which is the point of the list.
 *
 * It grows with the task: the old and the new place, and *kopiëren* for what
 * happens to mail, join it in the changes that bring the strings to them.
 */
import { describe, it, expect } from 'vitest';
import { STRINGS } from './strings.ts';
import { NL_JE } from './informal.ts';

const DUTCH: ReadonlyArray<readonly [string, string]> = [
  ...Object.entries(STRINGS.nl as Record<string, string>),
  ...Object.entries(NL_JE as Record<string, string>).map(([key, text]) => [`je · ${key}`, text] as const),
];

/** The keys whose Dutch says `word`, the listed ones left out. */
const saying = (word: RegExp, apart: ReadonlySet<string> = new Set()): string[] =>
  DUTCH.filter(([key, text]) => !apart.has(key.replace(/^je · /, '')) && word.test(text)).map(([key]) => key);

describe('the Dutch says one word for one thing', () => {
  it('reads the dictionary and the informal twins, so an empty walk cannot pass', () => {
    expect(DUTCH.length).toBeGreaterThan(2000);
    expect(saying(/\bverbonden\b|\bverbinding\b/).length).toBeGreaterThan(5);
  });

  it('an account is *verbonden*, never *gekoppeld*', () => {
    const ANOTHER_SENSE = new Set([
      // An address change tied to a person: not an account joined to Ownpace.
      'addresses.peopleFailed',
      // A moved item matched to its old self.
      'autoApply.why',
      // The appliance's mounted folder.
      'confirm.noMappings.more',
      // The tester guide's part, by its own title on the site: *Als u Google koppelt*.
      'alpha.google.lead',
      'alpha.google.guide',
    ]);
    // *Loskoppelen* is another act: taking Cirrux Drive off an account.
    const koppelen = /(?<!los)(?<!losge)(?<!los te )\b(ge)?koppel(d|t|en|ing|ingen)?\b/i;
    expect(saying(koppelen, ANOTHER_SENSE)).toEqual([]);
  });

  it('the test phase is *de Alpha*, on every screen', () => {
    expect(saying(/Alpha-fase/)).toEqual([]);
  });

  it('one person is never *zij zelf*, and tries things *in* their own tempo', () => {
    expect(saying(/\bZij zelf\b/)).toEqual([]);
    expect(saying(/\bop (uw|je) eigen tempo\b/)).toEqual([]);
  });
});
