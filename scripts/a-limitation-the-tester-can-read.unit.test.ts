// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LIMITATION A TESTER CAN READ (workplan 0144 T2).
 *
 * What cannot come along, and what is built and not proven yet, was written
 * down for developers: a table in the feature matrix, in English, and the
 * app's verdicts on what has met a real account. A person who was invited met
 * each one only on the screen where it bites. The site's page *Known
 * limitations* says them beforehand, in both languages, and this holds the
 * page to the two lists:
 *
 * 1. **Every row of the matrix's open gaps has an answer** in
 *    `site/limitations.mjs`: words of its own, a limit on a *Leaving…* page,
 *    the list of sources with a tag, or `notForTesters` with the reason. An
 *    entry for a row that has gone fails too, so a gap that closes leaves the
 *    page in the same change.
 * 2. **Every source the app calls experimental is named on the page**, by a
 *    row of a *Leaving…* page or by an entry's `proofs`, and no entry names one
 *    the app calls proven. A tag taken away takes its line along.
 * 3. **Each entry is whole**: both languages, one way of being answered, a
 *    guide section that exists in both, a limit its *Leaving…* page explains,
 *    and the app's own words, letter for letter, wherever it quotes them.
 * 4. **The build says all of it**, in both languages: each source with the data
 *    types that wear the tag in that build, each entry with words, what is
 *    true during the Alpha only on an alpha build, and no reason that is not
 *    for a reader.
 *
 * It does not read whether a sentence is right. A row of the matrix that
 * changes its meaning under the same opening words needs a person.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { connectableTypes } from '../packages/shared/src/credential-fields.ts';
import { SOURCE_PROOFS } from '../packages/shared/src/front-door.ts';
import { SCOPE_MANIFEST } from '../packages/shared/src/scope-manifest.ts';
import { STRINGS } from '../apps/web/src/i18n/strings.ts';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string) => readFileSync(join(REPO_ROOT, p), 'utf8');
const LOCALES = ['en', 'nl'] as const;
type Locale = (typeof LOCALES)[number];

/** A site module, by address: `site/` is plain JavaScript the root project does not type. */
const site = async <T>(file: string): Promise<T> =>
  (await import(pathToFileURL(join(REPO_ROOT, 'site', file)).href)) as T;

interface Words {
  title: string;
  text?: string;
}
interface Limitation {
  id?: string;
  kind: 'experimental' | 'gap' | 'always' | 'alpha';
  matrixRow?: string;
  manifestRow?: string;
  proofs?: string[];
  newHome?: boolean;
  tile?: string;
  leaving?: { page: string; limit: string };
  experimental?: { page: string; types: string[] };
  notForTesters?: string;
  guide?: string;
  page?: string;
  en?: Words;
  nl?: Words;
}
interface LeavingPage {
  id: string;
  cards: string[];
  rows: Array<{ type: string; by?: string; experimental?: boolean }>;
  limits: Array<{ id: string }>;
}
type Rendered = Array<{ file: string; locale: Locale; key: string; html: string }>;

const limitations = async () => (await site<{ LIMITATIONS: Limitation[] }>('limitations.mjs')).LIMITATIONS;
const sources = () =>
  site<{ DOMAIN_OF: Record<string, string>; leavingPages: (o: { googleRestricted: boolean }) => LeavingPage[] }>(
    'sources.mjs',
  );
const copy = async () =>
  (
    await site<{
      COPY: Record<
        Locale,
        {
          files: Record<string, string>;
          dataTypes: Record<string, string>;
          leaving: { photos: string; and: string; experimental: string; experimentalWhy: string };
          limitations: {
            title: string;
            alphaTitle: string;
            viaExport: (types: string) => string;
            onlyViaExport: (types: string) => string;
          };
        }
      >;
    }>('copy.mjs')
  ).COPY;

/** Each build a site has: for the Alpha or not, and for a stack that asks Google once or not. */
const BUILDS = [true, false].flatMap((alpha) => [true, false].map((googleRestricted) => ({ alpha, googleRestricted })));
const named = (b: { alpha: boolean; googleRestricted: boolean }) =>
  `${b.alpha ? 'alpha' : 'no alpha'}, Google asks ${b.googleRestricted ? 'once' : 'per product'}`;
const built = async (options: { alpha: boolean; googleRestricted: boolean }): Promise<Rendered> => {
  process.env.OWNPACE_APP_URL ??= 'https://app.example.eu';
  const m = await site<{ build: (o: typeof options) => { rendered: Rendered } }>('build.mjs');
  return m.build(options).rendered;
};
const mainOf = (html: string) => html.slice(html.indexOf('<main'), html.indexOf('</main>'));
const pageIn = (pages: Rendered, locale: Locale) =>
  mainOf(pages.find((p) => p.key === 'limitations' && p.locale === locale)!.html);

/** The first cell of each row of the matrix's *The open gaps, in one place*. */
function openGaps(): string[] {
  const matrix = read('docs/feature-matrix.md');
  const start = matrix.indexOf('## The open gaps, in one place');
  const section = matrix.slice(start, matrix.indexOf('\n## ', start + 1));
  const rows = section.split('\n').filter((l) => l.startsWith('| '));
  // The header, and the row of dashes under it, which starts with `|---`.
  expect(rows[0], 'the table of open gaps has another header').toMatch(/^\| Gap \|/);
  return rows.slice(1).map((l) => l.slice(2, l.indexOf(' | ')).trim());
}

/** Every verdict the app holds as experimental: a card, a face of an account, and the two that are neither. */
function experimentalVerdicts(): Array<{ id: string; face?: string }> {
  const kinds = Object.entries(SOURCE_PROOFS.kinds)
    .filter(([, p]) => p.verdict === 'experimental')
    .map(([id]) => ({ id }));
  const faces = Object.entries(SOURCE_PROOFS.faces).flatMap(([id, of]) =>
    Object.entries(of)
      .filter(([, p]) => p?.verdict === 'experimental')
      .map(([face]) => ({ id, face })),
  );
  const others = (['wholeDomain', 'sharedMailbox'] as const)
    .filter((id) => SOURCE_PROOFS[id].verdict === 'experimental')
    .map((id) => ({ id }));
  return [...kinds, ...faces, ...others];
}

describe('a limitation a tester can read (0144 T2)', () => {
  it('answers every open gap of the matrix, and names none that is not there', async () => {
    const rows = openGaps();
    expect(rows.length, 'the matrix has no open gaps to read').toBeGreaterThan(5);
    const gaps = (await limitations()).filter((l) => l.kind === 'gap');
    for (const gap of gaps) {
      expect(gap.matrixRow, 'a gap that names no row of the matrix').toBeTruthy();
      expect(
        rows.filter((r) => r.startsWith(gap.matrixRow!)),
        `"${gap.matrixRow}" opens no row of the matrix's open gaps, or more than one: has the gap closed?`,
      ).toHaveLength(1);
    }
    for (const row of rows) {
      expect(
        gaps.some((g) => row.startsWith(g.matrixRow!)),
        `an open gap the site's page does not answer: "${row}". Say it in site/limitations.mjs, or give the reason it is not for a tester.`,
      ).toBe(true);
    }
  });

  it('names every source the app calls experimental, and none it calls proven', async () => {
    const entries = await limitations();
    const { DOMAIN_OF, leavingPages } = await sources();
    const pages = [true, false].flatMap((googleRestricted) => leavingPages({ googleRestricted }));
    /** Said by a *Leaving…* page: a tagged row by this card, or a tagged row of a page that speaks for it. */
    const onAPage = (id: string, face?: string) =>
      pages.some((p) =>
        p.rows.some(
          (r) =>
            r.experimental === true &&
            (face === undefined || DOMAIN_OF[r.type] === face) &&
            (r.by === id || (face === undefined && p.cards.includes(id))),
        ),
      );
    const byAnEntry = new Set(entries.flatMap((l) => l.proofs ?? []));
    const verdicts = experimentalVerdicts();
    expect(verdicts.length, 'the app calls nothing experimental').toBeGreaterThan(0);
    for (const { id, face } of verdicts) {
      expect(
        byAnEntry.has(id) || onAPage(id, face),
        `${id}${face ? `'s ${face}` : ''} is experimental in the app, and the site's page does not say so`,
      ).toBe(true);
    }
    for (const id of byAnEntry) {
      expect(
        verdicts.some((v) => v.id === id),
        `site/limitations.mjs still calls ${id} experimental, and the app does not`,
      ).toBe(true);
    }
  });

  it('gives each entry one answer, whole in both languages', async () => {
    const entries = await limitations();
    const { leavingPages } = await sources();
    const pages = leavingPages({ googleRestricted: false });
    const ids = entries.flatMap((l) => (l.id ? [l.id] : []));
    expect(new Set(ids).size, 'two entries share an id').toBe(ids.length);
    for (const l of entries) {
      const what = l.id ?? l.matrixRow ?? l.proofs?.join(', ') ?? '(nameless)';
      const spoken = l.nl !== undefined || l.en !== undefined;
      expect(
        [spoken, l.experimental !== undefined, l.notForTesters !== undefined].filter(Boolean),
        `${what}: words, the list of tagged sources and a reason are three answers, and it needs one`,
      ).toHaveLength(1);
      if (l.notForTesters !== undefined) {
        expect(l.notForTesters.trim().length, `${what}: kept from testers with no reason`).toBeGreaterThan(20);
      }
      if (l.leaving) {
        const page = pages.find((p) => p.id === l.leaving!.page);
        expect(page?.limits.map((x) => x.id), `${what}: ${l.leaving.page} explains no ${l.leaving.limit}`).toContain(
          l.leaving.limit,
        );
      }
      if (l.experimental) {
        const page = pages.find((p) => p.id === l.experimental!.page);
        const tagged = page?.rows.filter((r) => r.experimental).map((r) => r.type) ?? [];
        expect(l.experimental.types.length, `${what}: says nothing is experimental`).toBeGreaterThan(0);
        for (const type of l.experimental.types) {
          expect(tagged, `${what}: ${l.experimental.page}'s ${type} wears no tag, so the list does not say this`).toContain(type);
        }
      }
      if (l.manifestRow) {
        const said = [...SCOPE_MANIFEST.partial, ...SCOPE_MANIFEST.doesNotMigrate].map((r) => r.item);
        expect(said, `${what}: the app's own list no longer keeps "${l.manifestRow}" back`).toContain(l.manifestRow);
      }
      if (!spoken) continue;
      for (const locale of LOCALES) {
        expect(l[locale]?.title, `${what}: no title in ${locale}`).toBeTruthy();
        // A line that is only a link to a Leaving… page has a title and no more.
        if (l.id !== undefined) expect(l[locale]?.text, `${what}: no words in ${locale}`).toBeTruthy();
        else expect(l.leaving, `${what}: words nothing can link to, for want of an id`).toBeDefined();
        const app = new Set(Object.values(STRINGS[locale] as Record<string, string>));
        for (const [, quoted] of (l[locale]?.text ?? '').matchAll(/<em>([^<]*)<\/em>/g)) {
          expect(app.has(quoted!), `${what}: the app says "${quoted}" nowhere in ${locale}`).toBe(true);
        }
        if (l.guide) {
          const [slug, section] = l.guide.split('#');
          expect(read(`docs/guides/${locale}/${slug}.md`), `${what}: ${l.guide} is no guide section in ${locale}`).toContain(
            `{#${section}}`,
          );
        }
      }
    }
  });

  it('keeps from testers only a source no screen offers, where it says so', async () => {
    const offered = connectableTypes('source');
    const kept = (await limitations()).filter((l) => l.kind === 'experimental' && l.notForTesters !== undefined);
    expect(kept.length, 'nothing is kept back any more: this case can go').toBeGreaterThan(0);
    for (const id of kept.flatMap((l) => l.proofs ?? [])) {
      expect(offered, `${id} is an account a person can leave now, so the page has to say it is experimental`).not.toContain(id);
    }
  });

  it('is named in the app, where the tag’s fold links it, by the title it has', async () => {
    const COPY = await copy();
    for (const locale of LOCALES) {
      expect(COPY[locale].limitations.title, `${locale}: the app calls the page something else`).toBe(
        (STRINGS[locale] as Record<string, string>)['frontDoor.experimental.more'],
      );
    }
  });

  it('gives the app’s own answer about a very large file and about trash and spam, and the app’s name and letter for a file server', async () => {
    const entries = await limitations();
    const large = entries.find((l) => l.id === 'largest-file')!;
    const trash = entries.find((l) => l.id === 'trash-and-spam')!;
    const server = entries.find((l) => l.id === 'webdav-source')!;
    const tiles = read('apps/web/src/components/ProviderTile.tsx');
    const names = /webdav: \{ en: '([^']+)', nl: '([^']+)' \}/.exec(tiles);
    expect(names, 'ProviderTile.tsx names no file server').not.toBeNull();
    expect([server.en!.title, server.nl!.title]).toEqual([names![1], names![2]]);
    expect(/source: \{[\s\S]*?\bwebdav: '(.)'/.exec(tiles)?.[1], 'the file server’s tile is not the app’s').toBe(server.tile);
    // The size is the stack's own, which the site does not know; the rest is said as the app says it.
    const without: Record<Locale, [string, string]> = {
      en: ['larger than {size}', 'that is too large'],
      nl: ['groter is dan {size}', 'te groot is'],
    };
    for (const locale of LOCALES) {
      const strings = STRINGS[locale] as Record<string, string>;
      expect(trash[locale]!.text, `${locale}: not what the app says of trash and spam`).toBe(strings['limits.trashAndSpam']);
      const app = strings['limits.file'] ?? '';
      expect(app, `${locale}: the app says nothing of a file that is too large`).toContain(without[locale][0]);
      expect(large[locale]!.text!.replace(/<\/?em>/g, ''), `${locale}: not what the app says`).toContain(
        app.replace(without[locale][0], without[locale][1]),
      );
    }
  });

  // SAID IN BOTH PLACES (workplan 0189 T18, small finding c). These five stood
  // on this page alone, which a person reads weeks before they start, or
  // never. The app's list before *Start* names each now, and the entry here
  // says which row: the case above then fails when that row leaves the list.
  it('names the row of the app’s own list for each thing that stays behind, in the same sentence where a column holds it', async () => {
    const entries = await limitations();
    const rows = Object.fromEntries(SCOPE_MANIFEST.doesNotMigrate.map((r) => [r.item, r]));
    const FIVE: Record<string, string> = {
      'mail-settings': 'Mailbox settings',
      'calendar-settings': 'Calendar colours and notifications',
      'file-history': 'Earlier versions and comments',
      'drive-loose-files': 'Single files shared with you in Drive',
      'dropbox-team-folders': 'Team folders in a business Dropbox',
    };
    for (const [id, row] of Object.entries(FIVE)) {
      const entry = entries.find((l) => l.id === id);
      expect(entry?.manifestRow, `${id}: names no row of the app's list`).toBe(row);
      expect(rows[row], `${row}: not under Does not migrate`).toBeDefined();
    }
    // Word for word where the app's line holds the site's sentence whole.
    const plain = (text: string) => text.replace(/<\/?em>/g, '');
    const site = (id: string, locale: Locale) => plain(entries.find((l) => l.id === id)![locale]!.text!);
    expect(site('file-history', 'en')).toBe(rows['Earlier versions and comments']!.detail);
    expect(site('drive-loose-files', 'en')).toContain(rows['Single files shared with you in Drive']!.detail);
    expect(site('drive-loose-files', 'nl')).toContain(rows['Single files shared with you in Drive']!.nl!.detail);
    expect(site('drive-loose-files', 'en')).toContain(rows['Single files shared with you in Drive']!.more!);
    expect(site('drive-loose-files', 'nl')).toContain(rows['Single files shared with you in Drive']!.nl!.more!);
    expect(site('dropbox-team-folders', 'en')).toContain(rows['Team folders in a business Dropbox']!.more!);
    expect(site('dropbox-team-folders', 'nl')).toContain(rows['Team folders in a business Dropbox']!.nl!.more!);
  });

  it.each(BUILDS.map((b) => [named(b), b] as const))('is built with all of it in both languages (%s)', async (_name, options) => {
    const entries = await limitations();
    const COPY = await copy();
    const { leavingPages } = await sources();
    const pages = await built(options);
    for (const locale of LOCALES) {
      const html = pageIn(pages, locale);
      const L = COPY[locale].leaving;
      expect(html, `${locale}: the tag's own explanation is not on the page`).toContain(`<p>${L.experimentalWhy}</p>`);
      expect(html, `${locale}: the tag itself is not on the page`).toContain(`<span class="tag">${L.experimental}</span>`);

      // Each source with the data types that wear the tag in THIS build, and no other.
      const lower = (type: string) => (type === 'photos' ? L.photos : COPY[locale].dataTypes[type]!).toLowerCase();
      const joined = (names: string[]) =>
        names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} ${L.and} ${names[names.length - 1]}`;
      for (const page of leavingPages(options)) {
        const row = new RegExp(`<li class="move" data-source="${page.id}">([\\s\\S]*?)</li>`).exec(html)?.[1];
        const tagged = page.rows.filter((r) => r.experimental);
        expect(row !== undefined, `${locale}: ${page.id} is ${row ? 'listed' : 'not listed'}`).toBe(tagged.length > 0);
        if (row === undefined) continue;
        const direct = joined(tagged.filter((r) => r.by !== 'archive').map((r) => lower(r.type)));
        const exported = joined(tagged.filter((r) => r.by === 'archive').map((r) => lower(r.type)));
        const said = /<p class="to">([\s\S]*?)<\/p>/.exec(row)?.[1];
        expect(said, `${locale}: ${page.id}'s data types with a tag`).toBe(
          [
            direct ? `${direct.charAt(0).toUpperCase()}${direct.slice(1)}.` : '',
            // *Too* is said only after something: Google's line has nothing but its export since 2026-12-31.
            exported ? COPY[locale].limitations[direct ? 'viaExport' : 'onlyViaExport'](exported) : '',
          ]
            .filter(Boolean)
            .join(' '),
        );
      }

      for (const l of entries) {
        if (l.notForTesters !== undefined) {
          expect(html, `${locale}: the page shows a reason that is not for a reader`).not.toContain(l.notForTesters);
        }
        if (l[locale] === undefined) continue;
        const here = l.kind !== 'alpha' || options.alpha;
        const text = l[locale]!.text ?? l[locale]!.title;
        expect(html.includes(text), `${locale}: ${l.id ?? l[locale]!.title} is ${here ? 'missing' : 'said outside the Alpha'}`).toBe(here);
        if (l.id !== undefined) {
          expect((html.match(new RegExp(` id="${l.id}"`, 'g')) ?? []).length, `${locale}: ${l.id}'s anchor`).toBe(here ? 1 : 0);
        }
      }
      expect(html.includes(`<h3>${COPY[locale].limitations.alphaTitle}</h3>`), `${locale}: the Alpha's heading`).toBe(options.alpha);
    }
  });
});
