// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE GUIDES SAY ONE WORD FOR ONE THING, AS THE SCREENS DO (workplan 0189 T8,
 * finding F38).
 *
 * The app shows the guides in `docs/guides` (`Docs.tsx` inlines them), so a
 * person reads a guide and a screen side by side. The screens say *the old
 * account* and *the new account* for the two places, *copied* for what
 * happens to mail and files, and in Dutch *verbinden* for connecting an
 * account (`apps/web/src/i18n/one-word-for-one-thing.unit.test.ts`). The
 * guides said *source*, *target* and *destination*, in Dutch *bron*, *doel*
 * and *bestemming*, and *gemigreerd* for a copied file. A guide that says
 * *wat al in het doel staat* beside a screen that says *het nieuwe account*
 * makes the reader wonder whether those are two things.
 *
 * WHAT STAYS. The Accounts page sorts accounts under *Sources* and
 * *Destinations* and asks *Source or destination?* of a new one. Those are
 * the page's own names for its two lists, and a guide that sends a reader
 * there quotes them. A person migrates, and an account is migrated: *het
 * account dat u migreert*, *the account being migrated*. And *loskoppelen*
 * is another act than connecting, with a button of that name.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The Accounts page's own names for its two lists, as a guide quotes them. */
const THE_ACCOUNTS_PAGE_ITS_TWO_LISTS = [
  '**Source or destination?**',
  '**Sources**',
  '**Destinations**',
  '**Bron of bestemming?**',
  '**Bronnen**',
  '**Bestemmingen**',
];

interface Line {
  readonly where: string;
  readonly text: string;
}

/** Every line of prose in a language's guides: no code block, no link target, no anchor, no quoted list name. */
function prose(lang: 'en' | 'nl'): Line[] {
  const dir = join(ROOT, 'docs', 'guides', lang);
  const out: Line[] = [];
  for (const name of readdirSync(dir).filter((file) => file.endsWith('.md'))) {
    let code = false;
    readFileSync(join(dir, name), 'utf8')
      .split('\n')
      .forEach((line, index) => {
        if (line.startsWith('```')) {
          code = !code;
          return;
        }
        if (code) return;
        let text = line.replace(/\]\([^)]*\)/g, ']').replace(/\{#[^}]*\}/g, '');
        for (const label of THE_ACCOUNTS_PAGE_ITS_TWO_LISTS) text = text.split(label).join('');
        out.push({ where: `${lang}/${name}:${index + 1}`, text });
      });
  }
  return out;
}

/** Where the prose says `word`. */
const saying = (lines: ReadonlyArray<Line>, word: RegExp): string[] =>
  lines.filter((line) => word.test(line.text)).map((line) => `${line.where}: ${line.text.trim().slice(0, 120)}`);

describe('the guides say one word for one thing', () => {
  const en = prose('en');
  const nl = prose('nl');

  it('reads every guide in both languages, so an empty walk cannot pass', () => {
    expect(en.length).toBeGreaterThan(800);
    expect(nl.length).toBeGreaterThan(800);
    expect(saying(en, /\bthe (old|new) account\b/i).length).toBeGreaterThan(40);
    expect(saying(nl, /\bhet (oude|nieuwe) account\b/i).length).toBeGreaterThan(40);
  });

  it('English: the two places are the old account and the new account', () => {
    expect(saying(en, /\b(sources?|targets?|destinations?)\b/i)).toEqual([]);
    expect(saying(en, /\b(old|new) system\b|\bnew home\b|\byour (old|new) server\b/i)).toEqual([]);
  });

  it('Dutch: geen bron, doel of bestemming voor de twee plekken', () => {
    expect(saying(nl, /\b(bron|bronnen|bestemming|bestemmingen)\b/i)).toEqual([]);
    expect(saying(nl, /\b(het|een|elk|ander|uw) doel\b|[a-z]-doel\b|\bdoel(account|server|postvak|systeem)\b/i)).toEqual([]);
    expect(saying(nl, /\bbron(kant|koppeling|account|systeem)\b|[a-z]-bron\b/i)).toEqual([]);
    expect(saying(nl, /\b(oude|nieuwe) systeem\b|\bnieuwe? thuis\b|\buw nieuwe server\b/i)).toEqual([]);
  });

  it('what happens to mail and files is copying: no item is said to be migrated', () => {
    expect(saying(nl, /gemigreerd/i)).toEqual([]);
    expect(saying(nl, /\b(ronde|dienst blijft) migre/i)).toEqual([]);
    expect(saying(en, /\b(is|are|was|were|not|looks) migrated\b|\bmigrates? (as|like)\b|\bdo migrate\b|\banything migrates\b/i)).toEqual([]);
  });

  it('Dutch: an account is verbonden, and only a Drive is losgekoppeld', () => {
    // Another act, a pair of files, and Dropbox's own word for a shared folder an account has added.
    const ANOTHER_THING = /loskoppel|los te koppelen|koppel dan Cirrux Drive los|aan elkaar gekoppeld|gekoppelde gedeelde map|niet is gekoppeld/gi;
    const connecting = nl.map((line) => ({ ...line, text: line.text.replace(ANOTHER_THING, '') }));
    expect(saying(connecting, /koppel/i)).toEqual([]);
    expect(saying(nl, /^## Verbinden\s*$/).length).toBeGreaterThan(10);
  });
});
