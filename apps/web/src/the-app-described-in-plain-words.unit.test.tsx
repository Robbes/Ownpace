// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE APP DESCRIBED IN PLAIN WORDS (workplan 0189 T22, finding F34).
 *
 * A link to the app pasted into a chat shows what `index.html` says of itself:
 * its title and its description. A relative who is sent their link reads that
 * before anything else. It said *"Ownpace - Sovereign Data Migration"* and
 * *"Sovereign data migration for families and SMBs. Move from US cloud
 * services to EU targets."*, which is how a builder describes the product and
 * not how the site does.
 *
 * It says the product's name, and one sentence in each language, in the
 * site's own words (`site/build.mjs`, the home page's title and description).
 * One file answers every address in both languages, so both sentences are in
 * it. A screen names its own tab once it is drawn (`tab-title.tsx`).
 *
 * Read as a browser does, with `DOMParser`, as the test beside this one reads
 * the robots tag.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const INDEX = join(import.meta.dirname, '..', 'index.html');
const EN = 'Move your mail, contacts, calendar and files to a European provider, at your own pace.';
const NL = 'Neem uw e-mail, contacten, agenda en bestanden mee naar een Europese aanbieder, in uw eigen tempo.';

describe('what a link to the app shows of it', () => {
  const page = new DOMParser().parseFromString(readFileSync(INDEX, 'utf8'), 'text/html');
  const meta = (selector: string) => page.querySelector(selector)?.getAttribute('content') ?? null;

  it('is called by its name, and nothing after it', () => {
    expect(page.title).toBe('Ownpace');
    expect(meta('meta[property="og:title"]')).toBe('Ownpace');
  });

  it('is described in one sentence in each language, in the site’s words', () => {
    expect(meta('meta[name="description"]')).toBe(`${EN} ${NL}`);
    // What a chat reads first where it is there.
    expect(meta('meta[property="og:description"]')).toBe(`${EN} ${NL}`);
  });

  it('says none of the builder’s words', () => {
    const head = page.head.innerHTML;
    for (const word of ['Sovereign', 'SMB', 'EU targets', 'US cloud']) expect(head, word).not.toContain(word);
  });
});
