// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * CLAIMS YOU CAN CHECK (workplan 0152 T8 (a), (b)).
 *
 * The site asks a stranger to believe three things: the software is open
 * source, it has no code that changes or deletes anything at a source, and
 * whatever cannot be moved is reported. The repository is public, and each
 * claim is held by something in it, so each claim links what holds it
 * (`site/proof.mjs`). This keeps the links honest:
 *
 * 1. **A link into the repository names a file that is in this tree.** A guard
 *    renamed or deleted is a claim that outlived its proof, and this fails on it.
 * 2. **Each claim links its own proof, in both languages:** the footer's *Open
 *    source* the repository and *Run it yourself* the self-host quickstart;
 *    the hero's fact *Nothing is deleted at the source*, by a link in its body
 *    that says it is code (*The test that checks this (code, on GitHub)*, the
 *    owner, 2026-10-18; its title opened a test file without saying so), and
 *    *the software has no code that changes or deletes anything at a source*
 *    (the card's words since 2026-10-05, workplan 0144 T3 (b)) the guard that
 *    counts every source connector's methods; the open-source sentence the
 *    repository. *Whatever cannot be moved* links the page of known limitations
 *    since 2026-12-24 (workplan 0144 T2): a page a visitor can read, in their
 *    language, and it links the scope manifest, by a link that says it is code.
 * 3. **The repository is the one the README clones,** so the site cannot point
 *    at a fork or an old name.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** A site module, by address: `site/` is plain JavaScript the root project does not type. */
const site = async <T>(file: string): Promise<T> =>
  (await import(pathToFileURL(join(REPO_ROOT, 'site', file)).href)) as T;

interface Proof {
  REPOSITORY_URL: string;
  PROOF: Record<string, string>;
  PROOF_LINKS: Record<string, string>;
}

const rendered = async () => {
  process.env.OWNPACE_APP_URL ??= 'https://app.ota.ownpace.eu';
  return (await site<{ rendered: Array<{ file: string; locale: string; key: string; html: string }> }>('build.mjs'))
    .rendered;
};

/** Every link on a page, with the words it is on. */
const linksOf = (html: string) =>
  [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: m[1]!,
    text: m[2]!.replace(/<[^>]+>/g, ''),
  }));

describe('the site links each claim to what holds it (0152 T8)', () => {
  it('links into the repository only files that are in this tree', async () => {
    const { REPOSITORY_URL, PROOF } = await site<Proof>('proof.mjs');
    for (const [name, path] of Object.entries(PROOF)) {
      expect(existsSync(join(REPO_ROOT, path)), `${name}: ${path} is not in the tree`).toBe(true);
    }
    let seen = 0;
    for (const page of await rendered()) {
      // A file, by its path on main. The repository's other pages (its security
      // advisories, which the privacy policy links) are not files.
      for (const { href } of linksOf(page.html).filter((l) => l.href.startsWith(`${REPOSITORY_URL}/blob/`))) {
        const path = /\/blob\/main\/(.+)$/.exec(href)?.[1];
        expect(path, `${page.file}: ${href} is not a file on main`).toBeDefined();
        expect(existsSync(join(REPO_ROOT, decodeURIComponent(path!))), `${page.file}: ${path} is not in the tree`).toBe(true);
        seen++;
      }
    }
    // The vacuity check: a site that linked nothing would pass the loop above.
    expect(seen).toBeGreaterThan(0);
  });

  it('links each claim to its own proof, in both languages, on every page’s footer and the home page', async () => {
    const { PROOF_LINKS } = await site<Proof>('proof.mjs');
    const pages = await rendered();
    const expectations: Record<'en' | 'nl', Array<[string, string]>> = {
      en: [
        ['The test that checks this', PROOF_LINKS.readsOnly!],
        ['the software has no code that changes or deletes anything at a source', PROOF_LINKS.readsOnly!],
        ['Whatever cannot be moved', '/known-limitations.html'],
        ['open source', PROOF_LINKS.repository!],
      ],
      nl: [
        ['De test die dit controleert', PROOF_LINKS.readsOnly!],
        ['de software heeft geen code die bij een bron iets wijzigt of verwijdert', PROOF_LINKS.readsOnly!],
        ['Wat niet mee kan', '/nl/bekende-beperkingen.html'],
        ['open source', PROOF_LINKS.repository!],
      ],
    };
    const footer: Record<'en' | 'nl', Array<[string, string]>> = {
      en: [
        ['Open source', PROOF_LINKS.repository!],
        ['Run it yourself', PROOF_LINKS.selfHost!],
      ],
      nl: [
        ['Open source', PROOF_LINKS.repository!],
        ['Draai het zelf', PROOF_LINKS.selfHost!],
      ],
    };
    for (const locale of ['en', 'nl'] as const) {
      const home = pages.find((p) => p.locale === locale && p.key === 'home' && !p.file.endsWith('404.html'))!;
      const body = linksOf(home.html.slice(home.html.indexOf('<main'), home.html.indexOf('</main>')));
      for (const [text, href] of expectations[locale]) {
        expect(body, `${home.file}: "${text}" does not link its proof`).toContainEqual({ href, text });
      }
      // The fact's proof is in its body, says it is code before anyone opens it,
      // and its heading is plain words (the owner, 2026-10-18).
      const facts = home.html.slice(home.html.indexOf('<div class="cards facts">'));
      const first = /<div class="card"><h2>([\s\S]*?)<\/h2><p>([\s\S]*?)<\/p><\/div>/.exec(facts);
      expect(first, `${home.file}: the first fact is not a card with a heading and a body`).not.toBeNull();
      expect(first![1], `${home.file}: the first fact's heading is a link`).not.toMatch(/<a\b/);
      expect(linksOf(first![2]!), `${home.file}: the first fact's body does not link its proof`).toEqual([
        { href: PROOF_LINKS.readsOnly!, text: expectations[locale][0]![0] },
      ]);
      expect(first![2], `${home.file}: the link to the proof does not say it is code`).toMatch(
        locale === 'en' ? /<\/a> \(code, on GitHub\)\.$/ : /<\/a> \(code, op GitHub\)\.$/,
      );
      // The page that card links holds the claim to the app's own list, and says that link is code.
      const limits = pages.find((p) => p.locale === locale && p.key === 'limitations')!;
      expect(limits.html, `${limits.file}: the app's list of what cannot move is not linked, or not said to be code`).toContain(
        locale === 'en'
          ? `<a href="${PROOF_LINKS.cannotMove}">The list the app uses for that</a> (code, on GitHub).`
          : `<a href="${PROOF_LINKS.cannotMove}">De lijst die de app daarvoor gebruikt</a> (code, op GitHub).`,
      );
      for (const page of pages.filter((p) => p.locale === locale)) {
        const foot = linksOf(page.html.slice(page.html.indexOf('<footer')));
        for (const [text, href] of footer[locale]) {
          expect(foot, `${page.file}: the footer's "${text}" does not link its proof`).toContainEqual({ href, text });
        }
      }
    }
  });

  it('points at the repository the README clones', async () => {
    const { REPOSITORY_URL } = await site<Proof>('proof.mjs');
    const readme = readFileSync(join(REPO_ROOT, 'README.md'), 'utf8');
    expect(readme, 'README.md clones another repository than the site links').toContain(`git clone ${REPOSITORY_URL}.git`);
  });
});
