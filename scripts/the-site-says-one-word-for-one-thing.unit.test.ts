// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SITE SAYS ONE WORD FOR ONE THING, AS THE APP DOES (workplan 0189 T8 and
 * T24, finding F38).
 *
 * The owner chose the words on 2026-12-27 (*"Account everywhere"*, *"Yes,
 * kopiëren"*), and the app and its guides have said them since the day after:
 * *het oude account* and *het nieuwe account*, *de oude aanbieder* and *de
 * nieuwe aanbieder*, *verbinden*, *kopiëren*. The site was left for a round of
 * its own. It said *uw nieuwe thuis*, *bestemming*, *bij de bron*, *koppelen*
 * and *gemigreerd* for the same five things, in English *new home*,
 * *destination* and *the source*. The owner met the first on the page of known
 * limitations on 2026-12-31: *"i thought we had different naming?"*
 *
 * The pages are read as a visitor meets them, built four ways: for the Alpha
 * or not, for a stack that asks Google once or not. A title, a description, a
 * picture's words and a label a screen reader says are among what is read.
 *
 * WHAT STAYS. The legal texts are not read: they are version 1.0, and their
 * *bestemming*, *bron* and *koppelen* change only with a version of theirs. A
 * person migrates, and so does an account. And the pricing page counts in
 * *gemigreerde gegevens* and *data moved*, the conditions' own words for what
 * a plan holds, as Billing does in the app.
 */

import { describe, it, expect } from 'vitest';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

type Locale = 'en' | 'nl';
interface Page {
  readonly file: string;
  readonly locale: Locale;
  readonly key: string;
  readonly html: string;
}
interface Line {
  readonly where: string;
  readonly key: string;
  readonly text: string;
}

const LEGAL = ['privacy', 'terms', 'alpha'];

/** What a page says: its words and the words of its attributes, a line for each block. */
function linesOf({ file, key, html }: Page): Line[] {
  const said = html
    .replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<symbol[\s\S]*?<\/symbol>|<!--[\s\S]*?-->/g, ' ')
    .replace(/<[a-z]+\b[^>]*? (?:content|alt|aria-label)="([^"]*)"[^>]*>/g, '\n$1\n')
    .replace(/<\/?(?:p|li|h[1-6]|div|t[dhr]|title|desc|text|d[dt]|section|[uo]l)\b[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, '’');
  return said
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((text) => ({ where: file, key, text }));
}

/** Every line of every page that is not a legal text, in one language, however the site is built. */
async function theSiteIn(locale: Locale): Promise<Line[]> {
  process.env.OWNPACE_APP_URL ??= 'https://app.example.eu';
  const { build } = (await import(pathToFileURL(join(ROOT, 'site', 'build.mjs')).href)) as {
    build: (options: { alpha: boolean; googleRestricted: boolean }) => { rendered: Page[] };
  };
  const lines = [true, false].flatMap((alpha) =>
    [true, false].flatMap((googleRestricted) =>
      build({ alpha, googleRestricted })
        .rendered.filter((page) => page.locale === locale && !LEGAL.includes(page.key))
        .flatMap(linesOf),
    ),
  );
  return [...new Map(lines.map((line) => [`${line.where} ${line.text}`, line])).values()];
}

/** Where the site says `word`, `but` for a phrase that is about something else. */
const saying = (lines: readonly Line[], word: RegExp, but = /(?!)/g): string[] =>
  lines.filter(({ text }) => word.test(text.replace(but, ''))).map(({ where, text }) => `${where}: ${text.slice(0, 160)}`);

describe('the site says one word for one thing', async () => {
  const nl = await theSiteIn('nl');
  const en = await theSiteIn('en');

  it('reads every page in both languages, so an empty walk cannot pass', () => {
    for (const lines of [nl, en]) {
      expect(new Set(lines.map(({ key }) => key)).size).toBeGreaterThan(12);
      expect(lines.length).toBeGreaterThan(350);
    }
    expect(saying(nl, /\b(oude|nieuwe) (account|aanbieder)\b/).length).toBeGreaterThan(30);
    expect(saying(en, /\b(old|new) (account|provider)\b/).length).toBeGreaterThan(30);
  });

  it('Dutch: het oude en het nieuwe account, de oude en de nieuwe aanbieder', () => {
    expect(saying(nl, /\bnieuwe? thuis\b|\bbestemming(en)?\b|\b(oude|nieuwe) (systeem|server)\b/i)).toEqual([]);
    expect(saying(nl, /\bdoel(map|account|server|systeem)?\b/i, /schiet zijn doel voorbij/g)).toEqual([]);
    expect(saying(nl, /\bbron(nen|account|systeem)?\b/i)).toEqual([]);
  });

  it('English: the old and the new account, the old and the new provider', () => {
    expect(saying(en, /\bnew home\b|\b(destination|target)s?\b|\b(old|new) (system|server)\b/i)).toEqual([]);
    expect(saying(en, /\bsources?\b/i, /open[- ]source/gi)).toEqual([]);
  });

  it('Dutch: een account wordt verbonden', () => {
    expect(saying(nl, /koppel/i)).toEqual([]);
    expect(saying(nl, /\bverbind(t|en|ing)?\b/i).length).toBeGreaterThan(8);
  });

  it('what happens to mail and files is copying', () => {
    const elsewhere = (lines: readonly Line[]) => lines.filter(({ key }) => key !== 'pricing');
    // The home page's sentence about the plans, in the pricing page's words.
    const WHAT_A_PLAN_HOLDS = /de gegevens die u in totaal hebt gemigreerd/g;
    expect(
      saying(elsewhere(nl), /gemigreerd|\b(Ownpace|ronde)( \S+){0,3} migreert\b|\bblijft( u daarna)? migreren\b/i, WHAT_A_PLAN_HOLDS),
    ).toEqual([]);
    expect(saying(elsewhere(en), /\bOwnpace moves\b|\bpass moves\b|\balready moved\b|\bcould not be moved\b/i)).toEqual([]);
  });

  it('nobody is *hen* or *hun* when it is one provider', () => {
    expect(saying(nl, /\baan hen betaalt\b/)).toEqual([]);
    expect(saying(en, /\bpaid to them\b|\bpay them for\b/)).toEqual([]);
  });
});
