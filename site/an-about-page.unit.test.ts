// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ABOUT OWNPACE SAYS WHAT IS SO, IN BOTH LANGUAGES (the owner, 2026-12-30).
 *
 * The owner: *"Now add a page that explains, like 'About' on the www. It can be
 * about ownpace and myself and why it was created, aswel how people can help
 * out and that one can run it themself."* The words are the owner's own. What
 * they say of themselves is theirs, and no test can hold it. The rest of the page
 * makes claims this repository can answer for, and asks strangers for help. It also says who owns
 * what, which stood in five places that nobody reads together: the licence, the
 * notice, the trademark policy, the terms and the Alpha conditions (the owner:
 * *"Add the part on 'Yesterday's page about who owns what' on the page about
 * Ownpace, not with a separate page."*). So this holds, on the site the build
 * really writes:
 *
 *  1. The page is there in every language of the site, and every page's footer
 *     and the home page lead to it.
 *  2. Both languages have the same parts: headings, cards and ways to help.
 *  3. It asks for people with exactly the providers whose every row the site
 *     tags experimental. One that has met a real account since is no longer
 *     asked for, and none is asked for that works.
 *  4. What it says of the Alpha is on an Alpha build's page alone: the way to
 *     take part, and that it costs nothing.
 *  5. What it calls the app's own way to report something is the app's name for it.
 *  6. The ways to help lead somewhere: to the request page, the known
 *     limitations, the choice of issue forms, how we work, and how to report a
 *     security hole.
 *  7. What it says of the licence is in `LICENSE`: which one it is, that it goes
 *     along with the software, and that somebody's own changes may be closed off.
 *  8. What it says of the name is in `TRADEMARK.md`: that one may say so when one
 *     runs it, *powered by Ownpace* included, and that a product of one's own gets
 *     a name of its own.
 *  9. The two periods before the service stops are the terms' and the Alpha
 *     conditions' own. The Alpha sets the terms' period aside, and a page that
 *     named only the longer one would promise what is not so.
 * 10. It says that it is a summary, and links what goes before it.
 * 11. It shows the maker, from the site itself, with a name for whoever cannot see
 *     the picture. The file is small, and says nothing of where, when or with what
 *     it was taken.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { en, nl } from '../apps/web/src/i18n/strings/report.ts';
// The build asks which app its buttons reach; the OTA's, as `site.unit.test.ts` sets it.
process.env.OWNPACE_APP_URL ??= 'https://app.ota.ownpace.eu';

interface Page {
  readonly locale: string;
  readonly key: string;
  readonly file: string;
  readonly html: string;
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { build } = (await import('./build.mjs')) as unknown as { build: (o: { alpha: boolean }) => { rendered: Page[] } };
const { PROOF_LINKS } = (await import('./proof.mjs')) as unknown as { PROOF_LINKS: Record<string, string> };
const { leavingPages } = (await import('./sources.mjs')) as unknown as {
  leavingPages: (o: { googleRestricted: boolean }) => { id: string; rows: { experimental: boolean }[] }[];
};
const { COPY } = (await import('./copy.mjs')) as unknown as { COPY: Record<string, { leaving: { names: Record<string, string> } }> };

const inAlpha = build({ alpha: true }).rendered;
const afterAlpha = build({ alpha: false }).rendered;
const locales = [...new Set(inAlpha.map((p) => p.locale))].sort();
const page = (from: readonly Page[], locale: string, key: string): Page => {
  const found = from.find((p) => p.locale === locale && p.key === key && !p.file.endsWith('404.html'));
  if (found === undefined) throw new Error(`the site build renders no page "${key}" in "${locale}"`);
  return found;
};
/** The page's own part, without the header, the footer and the line every Alpha page opens with. */
const main = (p: Page): string =>
  /<main id="main">([\s\S]*?)<\/main>/.exec(p.html)![1]!.replace(/<div class="visitor-line">[\s\S]*?<\/div>/, '');
const words = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const fileOf = (p: Page): string => p.file.split('/').pop()!;
/** A file of the repository, on one line. */
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replace(/\s+/g, ' ');
/** What the page says, in that language. */
const said = (locale: string): string => words(main(page(inAlpha, locale, 'about')));

describe('About Ownpace', () => {
  it('is there in every language, and every footer and the home page lead to it (1)', () => {
    expect(locales).toEqual(['en', 'nl']);
    for (const p of inAlpha) {
      const footer = /<footer class="site">([\s\S]*?)<\/footer>/.exec(p.html)?.[1] ?? '';
      expect(footer, `${p.file} does not lead to it`).toContain(fileOf(page(inAlpha, p.locale, 'about')));
    }
    for (const locale of locales) {
      expect(main(page(inAlpha, locale, 'home'))).toContain(fileOf(page(inAlpha, locale, 'about')));
    }
  });

  it('has the same parts in both languages (2)', () => {
    const parts = locales.map((l) => {
      const html = main(page(inAlpha, l, 'about'));
      return ['<h2 ', '<div class="card">', '<li>', '<p>'].map((tag) => html.split(tag).length - 1);
    });
    // Four things with an owner, and six ways to help.
    expect(parts[0]).toEqual([6, 2, 4 + 6, parts[1]![3]]);
    expect(parts[1]).toEqual(parts[0]);
  });

  it('asks for people with exactly the providers nothing of which is proven (3)', () => {
    const pages = leavingPages({ googleRestricted: false }).filter((p) => p.id !== 'mail');
    const unproven = pages.filter((p) => p.rows.every((r) => r.experimental)).map((p) => p.id);
    expect(unproven.length).toBeGreaterThan(1);
    for (const locale of locales) {
      const names = COPY[locale]!.leaving.names;
      const ask = [...main(page(inAlpha, locale, 'about')).matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => words(m[1]!)).filter((t) => t.includes(names[unproven[0]!]!));
      expect(ask, `${locale}: one way to help names them`).toHaveLength(1);
      for (const p of pages) {
        expect(ask[0]!.includes(names[p.id]!), `${locale}: ${p.id}`).toBe(unproven.includes(p.id));
      }
    }
  });

  it('speaks of the Alpha on an Alpha build alone (4)', () => {
    for (const locale of locales) {
      expect(words(main(page(inAlpha, locale, 'about'))).match(/Alpha/g)).toHaveLength(3);
      const after = main(page(afterAlpha, locale, 'about'));
      expect(words(after)).not.toMatch(/Alpha/i);
      expect(after.split('<li>').length - 1).toBe(4 + 5); // one way to help less
      expect(words(after)).toMatch(/(at least 90 days before|minstens 90 dagen van tevoren)\. (The above is a summary|Bovenstaande is een samenvatting)\./);
      expect(after).not.toContain('[[');
    }
  });

  it('names the app’s way to report something as the app does (5)', () => {
    expect(main(page(inAlpha, 'en', 'about'))).toContain(`<em>${en['report.title']}</em>`);
    expect(main(page(inAlpha, 'nl', 'about'))).toContain(`<em>${nl['report.title']}</em>`);
  });

  it('leads each way to help somewhere (6)', () => {
    for (const locale of locales) {
      const html = main(page(inAlpha, locale, 'about'));
      expect(html).toMatch(new RegExp(`href="https://[^"]+/request-access\\?locale=${locale}"`));
      expect(html).toContain(`./${fileOf(page(inAlpha, locale, 'limitations'))}`);
      for (const link of ['issues', 'contributing', 'security', 'selfHost']) {
        expect(html, `${locale}: no link to ${link}`).toContain(`href="${PROOF_LINKS[link]}"`);
      }
    }
    expect(existsSync(join(ROOT, '.github/ISSUE_TEMPLATE/config.yml'))).toBe(true);
    expect(read('CONTRIBUTING.md')).toContain('What you contribute stays yours');
  });

  it('says of the licence what the licence says (7)', () => {
    const licence = read('LICENSE');
    expect(licence).toContain('Apache License Version 2.0');
    expect(licence).toContain('You must give any other recipients of the Work or Derivative Works a copy of this License');
    // "Closed off": what somebody changes may go out on terms of their own.
    expect(licence).toContain('may provide additional or different license terms and conditions for use, reproduction, or distribution of Your modifications');
    expect(said('en')).toContain('All code is open source (Apache 2.0) and it stays that way, that of the service we run for you included.');
    expect(said('en')).toContain('share it and sell it. But keep the licence with it.');
    expect(said('nl')).toContain('Alle code is open source (Apache 2.0) en dat blijft ook zo, ook die van de dienst die wij voor u draaien.');
    expect(said('nl')).toContain('delen en verkopen. Maar laat de licentie erbij.');
  });

  it('says of the name what the trademark policy says (8)', () => {
    const policy = read('TRADEMARK.md');
    expect(policy).toContain('say truthfully that you are running Ownpace, for example *powered by Ownpace*.');
    expect(policy).toContain('Name a **fork or derived product** "Ownpace" or something confusingly similar — ship your fork proudly, under your own name.');
    expect(said('en')).toMatch(/You may say that you run or use Ownpace, for example with powered by Ownpace ?\. But your own product or service gets a name of its own\./);
    expect(said('nl')).toMatch(/U mag zeggen dat u Ownpace draait of gebruikt, bijvoorbeeld met powered by Ownpace ?\. Maar uw eigen product of dienst krijgt een eigen naam\./);
  });

  it('names both periods before the service stops, the terms’ and the Alpha’s (9)', () => {
    const terms = /at least (\d+) days' notice/.exec(read('site/legal/terms.md').split('## 11.')[1]!)![1]!;
    const alpha = /at least (\d+) days in advance/.exec(read('site/legal/alpha.md').split('## 5.').pop()!)![1]!;
    expect(said('en')).toContain(`at least ${terms} days before. During the Alpha that is at least ${alpha} days.`);
    expect(said('nl')).toContain(`minstens ${terms} dagen van tevoren. Tijdens de Alpha is dat minstens ${alpha} dagen.`);
  });

  it('says that it is a summary, and links what goes before it (10)', () => {
    for (const locale of locales) {
      const html = main(page(inAlpha, locale, 'about'));
      expect(words(html)).toMatch(/(The above is a summary|Bovenstaande is een samenvatting)\./);
      for (const link of [PROOF_LINKS.license, PROOF_LINKS.trademark, `./${fileOf(page(inAlpha, locale, 'terms'))}`]) {
        expect(html, `${locale}: no link to ${link}`).toContain(`href="${link}"`);
      }
    }
  });

  it('shows the maker from the site itself, by name, in a small file that says nothing more (11)', () => {
    for (const locale of locales) {
      const shown = main(page(inAlpha, locale, 'about')).match(/<img [^>]*>/g) ?? [];
      expect(shown, locale).toHaveLength(1);
      expect(shown[0]).toContain('src="/people/maker.webp"');
      expect(shown[0]).toContain(`alt="${/Ik ben ([A-Z][a-z]+ [A-Z][a-z]+)\./.exec(said('nl'))![1]!}"`);
    }
    const picture = readFileSync(join(ROOT, 'site/people/maker.webp'));
    expect(picture.length).toBeLessThan(40_000);
    for (const chunk of ['EXIF', 'XMP ']) expect(picture.includes(chunk), chunk).toBe(false);
  });
});
