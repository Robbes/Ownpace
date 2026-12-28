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
 * The second batch added the two places (question 10 of the plan; the owner:
 * *"Account everywhere"*). Where somebody leaves is *the old account*, where
 * they go is *the new account*, and what acts there is *the provider*: it
 * refuses, answers, lists and keeps. The screens said *system*, *source*,
 * *destination*, *target* and *new home* for them, and in Dutch *systeem*,
 * *bron*, *bestemming* and *doel*. Both languages are held, because the
 * English had as many words as the Dutch.
 *
 * It grows with the task: *kopiëren* for what happens to mail joins it in the
 * change that brings the strings to it.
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

const ENGLISH: ReadonlyArray<readonly [string, string]> = Object.entries(STRINGS.en as Record<string, string>);

/** A text without its placeholders: `{source}` is a name the code fills in, not a word somebody reads. */
const read = (text: string): string => text.replace(/\{[^}]*\}/g, '');

/** The keys whose English says `word`, the listed ones left out. */
const sayingInEnglish = (word: RegExp, apart: ReadonlySet<string> = new Set()): string[] =>
  ENGLISH.filter(([key, text]) => !apart.has(key) && word.test(read(text))).map(([key]) => key);

/**
 * The Accounts page sorts accounts by what they are for, and asks it of a new
 * one: *Source or destination?*, under the headings *Sources* and
 * *Destinations*. Those are the page's own names for its two lists, kept by
 * the plan (F38: *"outside the heading Bestemmingen"*).
 */
const THE_ACCOUNTS_PAGE_ITS_TWO_LISTS = ['connections.role', 'connections.sources', 'connections.targets'];
/** The appliance's mapping file has fields called `source` and `target`, and the sentence names them. */
const THE_MAPPING_FILES_OWN_FIELDS = ['confirm.noMappings.more'];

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

describe('where somebody leaves is the old account, and where they go is the new account', () => {
  const KEPT = new Set([...THE_ACCOUNTS_PAGE_ITS_TWO_LISTS, ...THE_MAPPING_FILES_OWN_FIELDS]);

  it('says so often enough that an empty walk cannot pass', () => {
    expect(saying(/\b(het|uw|je) (oude|nieuwe) account\b/i).length).toBeGreaterThan(100);
    expect(sayingInEnglish(/\b(the|your) (old|new) account\b/i).length).toBeGreaterThan(100);
    expect(saying(/\b(oude|nieuwe) aanbieder\b/i).length).toBeGreaterThan(20);
    expect(sayingInEnglish(/\b(old|new) provider\b/i).length).toBeGreaterThan(20);
  });

  it('Dutch: never *het oude systeem*, *het nieuwe systeem*, *doelsysteem* or *nieuwe thuis*', () => {
    expect(saying(/\b(oude|nieuwe) systeem\b|doelsysteem|bronsysteem|nieuwe thuis/i)).toEqual([]);
  });

  it('Dutch: *bron*, *bestemming* and *doel* only where the Accounts page names its two lists', () => {
    expect(saying(/\bbron(nen)?\b|bronkant|bronaccount/i, KEPT)).toEqual([]);
    expect(saying(/bestemming(en)?\b/i, KEPT)).toEqual([]);
    expect(saying(/\bhet doel\b|doelaccount|doelserver|doelkant/i, KEPT)).toEqual([]);
    // The lists are really there, so the exceptions are not dead.
    expect((STRINGS.nl as Record<string, string>)['connections.targets']).toBe('Bestemmingen');
    expect((STRINGS.nl as Record<string, string>)['connections.sources']).toBe('Bronnen');
  });

  it('English: never *the old system*, *the new system* or *new home*', () => {
    expect(sayingInEnglish(/\b(old|new) system\b|\bnew home\b/i)).toEqual([]);
  });

  it('English: *source*, *destination* and *target* only where the Accounts page names its two lists', () => {
    expect(sayingInEnglish(/\bsources?\b/i, KEPT)).toEqual([]);
    expect(sayingInEnglish(/\bdestinations?\b/i, KEPT)).toEqual([]);
    expect(sayingInEnglish(/\btargets?\b/i, KEPT)).toEqual([]);
    expect((STRINGS.en as Record<string, string>)['connections.targets']).toBe('Destinations');
    expect((STRINGS.en as Record<string, string>)['connections.sources']).toBe('Sources');
  });
});
