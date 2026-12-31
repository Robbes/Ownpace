// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The public site gets guards, because it is the one surface where being wrong
 * is visible to a stranger before anybody here notices.
 *
 * Four things are pinned, each for a failure that has a precedent in this
 * repository rather than for tidiness:
 *
 *  1. **The prices agree with ADR-0014.** Workplan 0088 T4 asks for a drift
 *     guard between the page and the invoice, and it cannot be an import —
 *     `site/` depends on nothing, deliberately (0086 T7). So the copy is
 *     guarded against the ADR's own table instead. A page quoting a price the
 *     ADR no longer says is the exact failure this exists to stop, and unlike
 *     most drift it is actionable by a customer.
 *
 *  2. **Both locales carry the same keys.** ADR-0013 makes the end-user
 *     surface bilingual EN+NL. A half-translated page is worse than an
 *     untranslated one, because a reader cannot tell which half is missing.
 *
 *  3. **Nothing leaks through the renderer unrendered.** `site/build.mjs`
 *     carries its own small Markdown subset. When a document grows a construct
 *     the subset does not cover, the page still renders — with `**bold**` or a
 *     raw table row sitting in the prose. That is silent, which is what makes
 *     it worth a test.
 *
 *  4. **The palette is the logo's palette.** `scripts/make-logo.py` draws the
 *     mark in one teal; a site whose green is not that green looks like
 *     somebody else's site.
 *
 * NOT asserted: wording, layout, or that the pages look good. Those need a
 * person to look — which is how the unstyled-UI defect of 2026-08-06 was
 * eventually found, and no assertion here would have caught it either.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import {
  readFileSync,
  writeFileSync,
  cpSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  existsSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// `prices.mjs` refuses to resolve APP_URL without being told which app it is
// building for, and `build.mjs` imports it at load. Set before any dynamic
// import below — a default here would put back the thing the refusal removes.
process.env.OWNPACE_APP_URL = 'https://app.ota.ownpace.eu';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const read = (p: string) => readFileSync(join(REPO, p), 'utf8');

/**
 * The text without its HTML comments, found by scanning rather than by a regular expression that
 * CodeQL reads as an incomplete HTML sanitizer: nothing is sanitized here, the pages are our own build. A
 * comment ends at the first `-->` after its `<!--`, as in Markdown, and one left open runs to the end.
 */
function withoutComments(text: string): string {
  let out = '';
  let at = 0;
  for (let open = text.indexOf('<!--'); open !== -1; open = text.indexOf('<!--', at)) {
    out += text.slice(at, open);
    const close = text.indexOf('-->', open + 4);
    if (close === -1) return out;
    at = close + 3;
  }
  return out + text.slice(at);
}

/**
 * Every `<name …>…</name>` element in `html`: where it starts and ends, its start tag's attributes as
 * written, and its body. Found the way an HTML parser ends such an element, in any case, rather than
 * by a regular expression (CodeQL's "bad HTML filtering regexp"): it runs from `<name` to the first
 * `</name` that white space, `/` or `>` follows, up to that tag's `>`.
 */
function elementsOf(html: string, name: string): { start: number; end: number; attrs: string; body: string }[] {
  const lower = html.toLowerCase();
  const found: { start: number; end: number; attrs: string; body: string }[] = [];
  for (let at = 0; ; ) {
    const start = tagAt(lower, `<${name}`, at);
    if (start === -1) return found;
    const open = endOfTag(html, start + name.length + 1);
    if (open === -1) return found;
    const close = tagAt(lower, `</${name}`, open + 1);
    if (close === -1) return found;
    const shut = endOfTag(html, close + name.length + 2);
    const end = shut === -1 ? html.length : shut + 1;
    found.push({ start, end, attrs: html.slice(start + name.length + 1, open), body: html.slice(open + 1, close) });
    at = end;
  }
}

/** The first `prefix` in `lower` from `at` that white space, `/`, `>` or the end follows: that tag, not a longer name. */
function tagAt(lower: string, prefix: string, at: number): number {
  for (let i = lower.indexOf(prefix, at); i !== -1; i = lower.indexOf(prefix, i + 1)) {
    const next = lower.charAt(i + prefix.length);
    if (next === '' || next === '/' || next === '>' || next.trim() === '') return i;
  }
  return -1;
}

/** Where a tag whose name ends just before `from` ends: its `>`, outside quoted attribute values. */
function endOfTag(html: string, from: number): number {
  let quote = '';
  for (let i = from; i < html.length; i++) {
    const c = html.charAt(i);
    if (quote !== '') {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '>') return i;
  }
  return -1;
}

/** `html` with each `<name …>…</name>` element in it replaced by a space. */
function withoutElements(html: string, name: string): string {
  let out = '';
  let at = 0;
  for (const e of elementsOf(html, name)) {
    out += `${html.slice(at, e.start)} `;
    at = e.end;
  }
  return out + html.slice(at);
}

/** One page the build renders, as `site/build.mjs` returns it. */
interface Page {
  readonly locale: string;
  readonly key: string;
  readonly file: string;
  readonly html: string;
}

/** What `site/build.mjs` renders at load, with the environment this file runs in. */
async function renderedPages(): Promise<Page[]> {
  const { rendered } = (await import('./build.mjs')) as unknown as { rendered: Page[] };
  return rendered;
}

/**
 * The pages a build renders when told it is for the alpha, or not, asked in
 * this process (workplan 0144 T1). The environment's own switch is held below,
 * in a child process, so these never depend on what the shell exported.
 */
async function buildFor(alpha: boolean): Promise<Page[]> {
  const m = (await import('./build.mjs')) as unknown as {
    build?: (opts: { alpha: boolean }) => { rendered: Page[] };
  };
  expect(typeof m.build, 'site/build.mjs does not export build({ alpha }), so an alpha build cannot be asked for').toBe(
    'function',
  );
  return m.build!({ alpha }).rendered;
}
const alphaBuild = (): Promise<Page[]> => buildFor(true);

/**
 * A price cell, in CENTS: `free`, or whole euros. Anything else is a broken
 * table and fails by name: a lenient parse read "free", "—" and a garbled cell
 * alike as zero, which is the one price that must never arrive by accident.
 */
function cents(cell: string, what: string): number {
  const value = cell === 'free' ? 0 : /^€\d+$/.test(cell) ? Number(cell.slice(1)) * 100 : Number.NaN;
  expect(Number.isNaN(value), `ADR-0014: ${what} reads "${cell}", which is neither "free" nor whole euros`).toBe(false);
  return value;
}

/** Parse ADR-0014's own tier table — the source this file is guarded against. */
function tiersFromAdr(): Map<string, { people: number; paths: number; data: string; monthly: number; annual: number }> {
  const adr = read('docs/adr/0014-cost-recovery-billing.md');
  // The table that holds NOW lives in the ADR's operative rules, amended in
  // place (ADR-0038); the narrative keeps the 2026-08-20 table as a record,
  // and a guard that read both would count ten rows.
  const start = adr.indexOf('\n## Operative rules');
  const operative = adr.slice(start, adr.indexOf('\n## ', start + 1));
  // Every row that opens with a bold name, whatever the name: a fifth plan
  // written back into the table is counted here rather than skipped.
  const rows = operative
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^\|\s*\*\*[^*|]+\*\*\s*\|/.test(l));
  expect(rows.length, "ADR-0014's operative rules no longer have a four-row tier table (the owner, 2026-11-24)").toBe(4);

  const out = new Map<string, { people: number; paths: number; data: string; monthly: number; annual: number }>();
  for (const row of rows) {
    const c = row
      .split('|')
      .slice(1, -1)
      .map((x) => x.trim());
    // | tier | people | paths at the same time | data moved | monthly | a year |
    const name = c[0]!.replace(/\*\*/g, '');
    const people = Number(c[1]);
    const paths = Number(c[2]);
    expect(Number.isInteger(people) && people > 0, `ADR-0014: ${name}'s people reads "${c[1]}"`).toBe(true);
    // Each person counts for twelve at the same time (the owner, 2026-12-06).
    expect(paths, `ADR-0014: ${name}'s paths are not its people × 12`).toBe(people * 12);
    out.set(name.toLowerCase(), {
      people,
      paths,
      data: c[3]!,
      monthly: cents(c[4]!, `${name}'s monthly`),
      annual: cents(c[5]!, `${name}'s year`),
    });
  }
  return out;
}

/**
 * FOUR PLANS (the owner decided on 2026-11-24; workplan 0180 T2, T6, T7):
 * Free, Small, Medium and Large. Extra large goes, past Large is *talk to us*
 * and the owner quotes it, so nothing past Large has a published price. In
 * Dutch copy the plans are Gratis, Klein, Middel and Groot; the ids and the
 * English names stay, and a request link carries the English name.
 */
describe('four plans, and past Large we talk (the owner, 2026-11-24)', () => {
  type Copy = Record<'en' | 'nl', { tierName: Record<string, string>; tierStart: (name: string) => string }>;
  /**
   * The visible words of a page: no markup, no script, no attribute. A script's
   * tags match in any case, and its end tag with whatever a browser takes after
   * the name (`</SCRIPT >`, `</script foo>`): CodeQL's js/bad-tag-filter.
   */
  const words = (html: string) =>
    withoutElements(html, 'script').replace(/<[^>]+>/g, ' ');

  it('reads a page without its scripts, whatever the case of their tags', () => {
    const read = words('<p>a</p><SCRIPT>no</SCRIPT ><script type="module">no</script foo>b');
    expect(read).not.toContain('no');
    expect(read.split(/\s+/).filter(Boolean)).toEqual(['a', 'b']);
  });

  it('publishes Free, Small, Medium and Large, and no page names Extra large or five tiers', async () => {
    const { TIERS } = await import('./prices.mjs');
    expect(TIERS.map((t: { id: string }) => t.id)).toEqual(['free', 'small', 'medium', 'large']);
    for (const page of await renderedPages()) {
      expect(page.html, `${page.file} names Extra large`).not.toMatch(/Extra large|Extra groot|Extra-large/i);
      expect(words(page.html), `${page.file} counts five tiers`).not.toMatch(/\bfive (tiers|plans)\b|\bvijf (de )?pakketten\b/i);
    }
  });

  /**
   * ONE ENGLISH WORD FOR A PAKKET (workplan 0189 T8; the owner, 2026-12-28:
   * *"Pick English word for 'pakket': plan"*). The pricing page opened with
   * *Plans are counted in people* and said *You may choose a higher tier*
   * eight lines on. The app says *plan* since that day, and so does every
   * English page here. A page's style sheet has a class called `tier`, which
   * nobody reads, so the words are taken without it.
   *
   * The conditions and the privacy text are the owner's, and a legal text
   * changes only with the owner's yes. Asked, the owner answered that day:
   * *"Yes, site and conditions as well. Keep all on 1.0 though."* So the two
   * legal pages are walked like the others, and their version is still 1.0.
   */
  it('says plan on every English page, the conditions and the privacy text too, and never tier or package for it', async () => {
    const read = (html: string) => words(withoutElements(html, 'style'));
    const english = [...(await renderedPages()), ...(await alphaBuild())].filter((p) => !p.file.startsWith('nl/'));
    expect(english.length).toBeGreaterThan(20);
    expect(english.map((p) => p.file)).toEqual(expect.arrayContaining(['terms.html', 'privacy.html', 'pricing.html']));
    for (const page of english) {
      expect(read(page.html), `${page.file} says tier`).not.toMatch(/\btiers?\b/i);
      expect(read(page.html), `${page.file} says package`).not.toMatch(/\bpackages?\b/i);
    }
    const pricing = read(english.find((p) => p.file === 'pricing.html')!.html);
    expect(pricing).toMatch(/You may choose a higher plan\./);
    expect(pricing).toMatch(/Plans buy capacity; top-ups buy room\./);
    expect(read(english.find((p) => p.file === 'index.html')!.html)).toMatch(/All four plans, in full/);
    // The meta description is what a search result shows.
    expect(english.find((p) => p.file === 'pricing.html')!.html).toMatch(/<meta name="description" content="Four plans, published in full/);
    // A tag becomes a space and a line may break anywhere, so the words are compared with one space between them.
    const said = (file: string) => read(english.find((p) => p.file === file)!.html).replace(/\s+/g, ' ');
    expect(said('terms.html')).toContain('Your plan is derived from what you use');
    expect(said('terms.html')).toContain('Version: 1.0');
    expect(said('privacy.html')).toContain('the organisation and plan you named');
    expect(said('privacy.html')).toContain('Version: 1.0');
  });

  it("puts the end of the scale at Large's own numbers, and names no price past it", async () => {
    const { TIERS, BEYOND } = await import('./prices.mjs');
    const large = TIERS[TIERS.length - 1]!;
    expect(large.id).toBe('large');
    expect(BEYOND).toEqual({ people: large.people, paths: large.paths, dataGb: large.dataGb });
    // 6 TB is 6,144 GB: a TB is 1,024 of them (the owner, 2026-12-29).
    expect(BEYOND).toEqual({ people: 10, paths: 120, dataGb: 6144 });
    const pages = await renderedPages();
    for (const [file, opening] of [
      ['pricing.html', 'More than 10 people, 120 migrations at once or 6 TB'],
      ['nl/prijzen.html', 'Meer dan 10 personen, 120 migraties tegelijk of 6 TB'],
    ] as const) {
      const html = pages.find((p) => p.file === file)!.html;
      const at = html.indexOf(opening);
      expect(at, `${file} does not say where the scale ends`).toBeGreaterThan(-1);
      const sentence = html.slice(at, html.indexOf('</p>', at));
      expect(sentence, `${file} puts a price on what is past Large`).not.toMatch(/€|\bfrom\b|\bvanaf\b|\bper month\b|\bper maand\b/i);
    }
  });

  it("names each plan in the page's language, and keeps the English name in the request link", async () => {
    const { TIERS } = await import('./prices.mjs');
    const { COPY } = (await import('./copy.mjs')) as unknown as { COPY: Copy };
    expect(COPY.en.tierName).toEqual(Object.fromEntries(TIERS.map((t: { id: string; name: string }) => [t.id, t.name])));
    expect(COPY.nl.tierName).toEqual({ free: 'Gratis', small: 'Klein', medium: 'Middel', large: 'Groot' });
    const pages = await renderedPages();
    const html = (file: string) => pages.find((p) => p.file === file)!.html;
    for (const t of TIERS as Array<{ id: string; name: string }>) {
      const dutch = COPY.nl.tierName[t.id]!;
      expect(html('pricing.html')).toContain(`<h2>${t.name}</h2>`);
      expect(html('nl/prijzen.html')).toContain(`<h2>${dutch}</h2>`);
      expect(html('nl/prijzen.html')).toContain(COPY.nl.tierStart(dutch));
      // The request form matches `?tier=` against the English name, whatever the page.
      expect(html('nl/prijzen.html')).toContain(`tier=${encodeURIComponent(t.name)}`);
    }
  });

  it('says no English plan name in the words of a Dutch page, the legal texts apart', async () => {
    const legal = /^nl\/(privacy|voorwaarden|alpha)\.html$/;
    const dutch = (await renderedPages()).filter((p) => p.locale === 'nl' && !legal.test(p.file));
    expect(dutch.length).toBeGreaterThan(5);
    for (const page of dutch) {
      expect(words(page.html), `${page.file} names a plan in English`).not.toMatch(/\b(Free|Small|Medium|Large)\b/);
    }
  });
});

describe('the published prices agree with the decision that set them', () => {
  it('matches ADR-0014 tier for tier', async () => {
    const { TIERS, size } = await import('./prices.mjs');
    const adr = tiersFromAdr();

    expect(TIERS.length).toBe(adr.size);
    for (const t of TIERS) {
      const a = adr.get(t.name.toLowerCase());
      expect(a, `ADR-0014 has no row for "${t.name}"`).toBeDefined();
      const where = `${t.name}: site/prices.mjs disagrees with ADR-0014`;
      expect(t.people, `${where} on people`).toBe(a!.people);
      expect(t.paths, `${where} on paths at the same time`).toBe(a!.paths);
      expect(t.monthly, `${where} on the monthly`).toBe(a!.monthly);
      expect(t.annual, `${where} on the year`).toBe(a!.annual);
      expect(t, `${t.name}: a setup fee is back in site/prices.mjs (ADR-0014 dropped them)`).not.toHaveProperty('setup');
      // The ADR writes "750 GB" / "2 TB"; size() must produce the same string.
      expect(size(t.dataGb), `${where} on the data ceiling`).toBe(a!.data);
    }
  });

  it('counts each plan in people, and each person for twelve at the same time (the owner, 2026-12-06)', async () => {
    const { TIERS, PATHS_PER_PERSON } = await import('./prices.mjs');
    expect(PATHS_PER_PERSON).toBe(12);
    expect(TIERS.map((t: { people: number }) => t.people)).toEqual([1, 2, 5, 10]);
    for (const t of TIERS) expect(t.paths, `${t.name}: paths are not people × ${PATHS_PER_PERSON}`).toBe(t.people * PATHS_PER_PERSON);
  });

  it('prices a year at six months, in every tier (ADR-0014, 2026-10-03)', async () => {
    const { TIERS, total } = await import('./prices.mjs');
    for (const t of TIERS) {
      expect(t.annual, `${t.name}: a year is not six months' price`).toBe(t.monthly * 6);
      expect(total(t, 3)).toBe(t.monthly * 3);
      expect(Number.isInteger(t.monthly) && Number.isInteger(t.annual), `${t.name}: a price that is not whole cents`).toBe(true);
    }
  });

  /**
   * WHERE THE SERVICE RUNS, FROM THE STACK'S ONE SETTING (workplan 0176 D16 (a);
   * the owner, 2026-11-26: *"P16: a"*). Until then the home page named the
   * country by hand, and a case here held it to the privacy policy's §7, where
   * it is stated as a fact (0152, 2026-11-19). The home page now takes it from
   * `OWNPACE_COUNTRY`, as a person's link page does, and the build refuses a
   * country the policy does not say the service runs in: should the machine
   * move, the policy changes first. The country is read here from the policy's
   * own sentence and named by its code from the list, so that no file but the
   * policy names it.
   */
  const POLICY = {
    en: ['site/legal/privacy.md', 'run on a machine we administer ourselves, in '],
    nl: ['site/legal/privacy.nl.md', 'machine die we zelf beheren, in '],
  } as const;
  const flat = (text: string) => text.replace(/\s+/g, ' ');
  /** Where the policy says the machine is, per language, as its sentence names it. */
  const policySays = (locale: 'en' | 'nl'): string => {
    const [file, words] = POLICY[locale];
    const at = flat(read(file)).indexOf(words);
    expect(at, `${file} no longer says where the machine is, in the words this case reads`).toBeGreaterThan(-1);
    return flat(read(file)).slice(at + words.length).split('.')[0]!;
  };
  /** The code of the country the policy names, by the list's own English names. */
  const policyCountry = (): string => {
    const english = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
    const named = policySays('en').replace(/^the /, '');
    const codes: string[] = [];
    for (let a = 65; a <= 90; a++) {
      for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        if (english.of(code) === named && Intl.getCanonicalLocales(`und-${code}`)[0] === `und-${code}`) codes.push(code);
      }
    }
    expect(codes, `no code of the list is named "${named}"`).toHaveLength(1);
    return codes[0]!;
  };
  type Build = (opts: { country?: string }) => { rendered: Page[] };
  const buildWith = async (country: string | undefined): Promise<Page[]> => {
    const { build } = (await import('./build.mjs')) as unknown as { build: Build };
    return build({ country }).rendered;
  };
  const home = (pages: Page[], locale: 'en' | 'nl') =>
    pages.find((p) => p.locale === locale && p.key === 'home' && !p.file.endsWith('404.html'))!.html;
  const SAYS = { en: 'Ownpace runs in ', nl: 'Ownpace draait in ' } as const;
  const OPEN_SOURCE = { en: 'the software is <a', nl: 'de software is <a' } as const;

  it('names no country on the home page when the stack sets none, and still says the software is open source (0176 D16 (a))', async () => {
    for (const unset of [undefined, '', '   ']) {
      const pages = await buildWith(unset);
      for (const locale of ['en', 'nl'] as const) {
        expect(home(pages, locale), `${locale}: OWNPACE_COUNTRY=${JSON.stringify(unset)} names a country`).not.toContain(SAYS[locale]);
        expect(home(pages, locale), `${locale}: the open source link went with the country`).toMatch(
          locale === 'en' ? /The software is <a href="[^"]+">open source<\/a>/ : /De software is <a href="[^"]+">open source<\/a>/,
        );
      }
    }
  });

  it('names the country the stack sets, in each language as the privacy policy names it, and in the EU only of a member', async () => {
    const code = policyCountry();
    const { EU_MEMBERS } = (await import('./country.mjs')) as unknown as { EU_MEMBERS: Set<string> };
    // Set the way an operator writes it: in another case, with spaces.
    const pages = await buildWith(` ${code.toLowerCase()} `);
    for (const locale of ['en', 'nl'] as const) {
      const where = policySays(locale);
      const eu = EU_MEMBERS.has(code) ? (locale === 'en' ? ', in the EU' : ', in de EU') : '';
      const and = locale === 'en' ? ', and ' : ', en ';
      const cards = home(pages, locale).match(new RegExp(SAYS[locale], 'g')) ?? [];
      expect(cards, `${locale}: the home page says where it runs ${cards.length} times`).toHaveLength(1);
      expect(home(pages, locale)).toContain(`${SAYS[locale]}${where}${eu}${and}${OPEN_SOURCE[locale]}`);
    }
  });

  it('refuses a country the privacy policy does not say the service runs in, naming the policy', async () => {
    const code = policyCountry();
    const other = ['DE', 'BE', 'FR'].find((c) => c !== code)!;
    await expect(buildWith(other)).rejects.toThrow(/site\/legal\/privacy\.md/);
  });

  it('refuses a value that is no country, naming the setting', async () => {
    for (const value of ['Germany', 'EU', 'UK', 'XX']) {
      await expect(buildWith(value), value).rejects.toThrow('OWNPACE_COUNTRY');
    }
  });

  it('says what each tier is in the page’s language, and as a fact, never as "most people" (0152 T1 (b))', async () => {
    const { TIERS } = await import('./prices.mjs');
    const { COPY } = (await import('./copy.mjs')) as unknown as {
      COPY: Record<'en' | 'nl', { tierText: Record<string, { who: string }> }>;
    };
    const pages = await renderedPages();
    const html = (file: string) => pages.find((p) => p.file === file)!.html;
    for (const [locale, other, file] of [
      ['en', 'nl', 'pricing.html'],
      ['nl', 'en', 'nl/prijzen.html'],
    ] as const) {
      for (const t of TIERS) {
        const own = COPY[locale].tierText[t.id];
        expect(own?.who, `${locale}: ${t.name} has no subtitle`).toBeTruthy();
        expect(html(file), `${file}: ${t.name}'s subtitle is not its own language's`).toContain(own!.who);
        // The defect this replaces: the Dutch page printed English tier text.
        expect(html(file), `${file}: ${t.name}'s subtitle is in ${other}`).not.toContain(COPY[other].tierText[t.id]!.who);
      }
    }
    // Nothing counts who picks what, so no page says what most people do.
    for (const page of pages) {
      expect(page.html, `${page.file} claims what most people choose`).not.toMatch(/most people|meeste mensen|meest gekozen/i);
    }
    // Each plan leads with its people (the owner, 2026-12-06): one person, two
    // people, a family of up to five, up to ten.
    expect(Object.values(COPY.en.tierText).map((t) => t.who)).toEqual([
      'One person, at a pass a day',
      'Two people, at full pace',
      'A family of up to five',
      'Up to ten people',
    ]);
    expect(Object.values(COPY.nl.tierText).map((t) => t.who)).toEqual([
      'Eén persoon, één ronde per dag',
      'Twee personen, op volle snelheid',
      'Een gezin van maximaal vijf personen',
      'Tot tien personen',
    ]);
    expect(html('index.html')).toContain(
      '<strong>Small</strong>, for two people moving everything at full pace: €5 a month, or €30 for a year, for 24 migrations at once and 500 GB.',
    );
    expect(html('nl/index.html')).toContain(
      '<strong>Klein</strong>, voor twee personen die alles op volle snelheid migreren: €5 per maand, of €30 voor een jaar, voor 24 migraties tegelijk en 500 GB.',
    );
  });

  it('never promises a year back, says what is left of it pays later months, and that closing ends it (ADR-0014, 2026-10-04, 2026-10-12)', async () => {
    const { rendered } = (await import('./build.mjs')) as unknown as {
      rendered: Array<{ file: string; html: string }>;
    };
    // The owner chose no refund of a year, that credit left at its end keeps
    // paying later months, and that closing the account ends what is left
    // ("(i) with A"). A page that promised a year back, or a year that renews
    // by itself, would sell what terms §8 refuses.
    const page = (file: string) => rendered.find((p) => p.file === file)!.html;
    expect(page('pricing.html')).toContain('the credit is not refunded.');
    expect(page('pricing.html')).toContain('pays for the months that follow, at the full monthly price, until it runs out');
    expect(page('pricing.html')).toContain('Close your account and what is left ends with it.');
    expect(page('nl/prijzen.html')).toContain('krijgt u het tegoed niet terug.');
    expect(page('nl/prijzen.html')).toContain('betaalt de maanden daarna, tegen de volle maandprijs, tot het op is');
    expect(page('nl/prijzen.html')).toContain('Sluit u uw account, dan vervalt wat er over is.');
    for (const p of rendered.filter((p) => !/^(nl\/)?(privacy|terms|voorwaarden|alpha)\.html$/.test(p.file))) {
      expect(p.html, `${p.file} promises a year back`).not.toMatch(/\b(is|are) refunded\b|\bkrijgt u terug\b|\b(wordt|worden) terugbetaald\b/i);
      expect(p.html, `${p.file} says a year renews by itself`).not.toMatch(/\ba year renews\b|\bwordt (automatisch|vanzelf) verlengd\b/i);
    }
  });

  it('writes cents as a price, and refuses a price that is not whole cents', async () => {
    const { money } = await import('./prices.mjs');
    expect(money(500)).toBe('€5');
    expect(money(250)).toBe('€2.50');
    expect(money(24000)).toBe('€240');
    expect(money(605)).toBe('€6.05');
    expect(() => money(2.5)).toThrow(/whole cents/);
  });

  /**
   * The reader's decimals (the UX sweep, 2026-10-17): a comma in Dutch, as the
   * app writes it. Held in `site/calculator.unit.test.ts` until the estimate
   * went (2026-12-06); `money` lives in `prices.mjs` since.
   */
  it('writes a decimal comma in Dutch and a point in English, and whole euros bare', async () => {
    const { money, size } = await import('./prices.mjs');
    expect(money(250, 'nl')).toBe('€2,50');
    expect(money(605, 'nl')).toBe('€6,05');
    expect(money(500, 'nl')).toBe('€5');
    expect(money(250, 'en')).toBe('€2.50');
    expect(size(1536, 'nl')).toBe('1,5 TB');
    expect(size(1536, 'en')).toBe('1.5 TB');
    expect(size(1536)).toBe('1.5 TB');
    expect(size(150, 'nl')).toBe('150 GB');
  });

  it('writes a size in the page’s decimals: 1.5 TB in English, 1,5 TB in Dutch', async () => {
    const { size } = await import('./prices.mjs');
    // A TB is 1,024 GB, as a GB is 1,024 MB (the owner, 2026-12-29): the
    // table's 1.5 TB is 1,536 GB and its 6 TB 6,144.
    expect(size(1536)).toBe('1.5 TB');
    expect(size(1536, 'en')).toBe('1.5 TB');
    expect(size(1536, 'nl')).toBe('1,5 TB');
    expect(size(6144, 'nl')).toBe('6 TB');
    expect(size(150, 'nl')).toBe('150 GB');
    // A thousand GB is not yet a TB.
    expect(size(1000, 'nl')).toBe('1000 GB');
  });

  it('says "free" for the free tier, and never "€0", on every page (ADR-0014, 2026-09-24)', async () => {
    const { rendered } = (await import('./build.mjs')) as unknown as {
      rendered: Array<{ file: string; html: string }>;
    };
    // "€0" reads as a price that could be billed. A free tier is free.
    for (const page of rendered) {
      expect(page.html, `${page.file} shows a price of €0`).not.toMatch(/€0(?![\d.,])/);
    }
    // The plan's name in the page's language (the owner, 2026-11-24): Gratis in Dutch.
    const card = (file: string) => {
      const html = rendered.find((p) => p.file === file)!.html;
      const at = html.indexOf(file.startsWith('nl/') ? '<h2>Gratis</h2>' : '<h2>Free</h2>');
      expect(at, `${file} has no Free card`).toBeGreaterThan(-1);
      return html.slice(at, html.indexOf('</div>\n', html.indexOf('<ul>', at)));
    };
    expect(card('pricing.html')).toContain('<div class="price">Free</div>');
    expect(card('pricing.html')).toContain('No invoice, no card');
    expect(card('pricing.html')).toContain('moves you to Small');
    expect(card('nl/prijzen.html')).toContain('<div class="price">Gratis</div>');
    expect(card('nl/prijzen.html')).toContain('Geen factuur, geen kaart');
    // The landing page's line says what free covers, where it used to say
    // "From €6 for the first month".
    expect(rendered.find((p) => p.file === 'index.html')!.html).toContain(
      'Free: for one person, 12 migrations at the same time and up to 150 GB, at one pass a day.',
    );
    expect(rendered.find((p) => p.file === 'nl/index.html')!.html).toContain(
      'Gratis: voor één persoon, 12 migraties tegelijk en tot 150 GB, met één ronde per dag.',
    );
    // And no page still names the tier Free replaced, or a setup fee.
    for (const page of rendered.filter((p) => !/^(nl\/)?(privacy|terms|voorwaarden|alpha)\.html$/.test(p.file))) {
      expect(page.html, `${page.file} still names Tiny`).not.toMatch(/\bTiny\b/);
      expect(page.html, `${page.file} still quotes a setup fee`).not.toMatch(/one-off setup|setup fee is|eenmalige inrichting/i);
    }
    // And no page still says there is nothing to gain by going one at a time.
    for (const page of rendered) {
      expect(page.html, `${page.file} still says rationing gains nothing`).not.toMatch(
        /nothing to gain by rationing|niets te winnen met zuinig/,
      );
    }
  });

  it('says out loud that prices include VAT, wherever a price is shown (0111 T8)', async () => {
    // Toward a consumer a displayed price IS the final price; the pages now
    // say so instead of leaving it implicit. Deliberately no rate in the
    // copy — which country's VAT sits inside the price is decided per
    // invoice by the treatment machinery, and a number here would drift the
    // day OSS activates or a rate changes.
    const { rendered } = (await import('./build.mjs')) as unknown as {
      rendered: Array<{ file: string; html: string }>;
    };
    const { COPY } = (await import('./copy.mjs')) as unknown as {
      COPY: Record<string, { vatIncluded: string }>;
    };

    // The two surfaces that show prices today, named so a regression fails
    // with a file, not a count (the estimate went on 2026-12-06).
    const MUST_LABEL = ['index.html', 'pricing.html', 'nl/index.html', 'nl/prijzen.html'];
    for (const file of MUST_LABEL) {
      const page = rendered.find((p) => p.file === file);
      expect(page, `${file}: page missing from the build`).toBeDefined();
      const locale = file.startsWith('nl/') ? 'nl' : 'en';
      expect(
        page!.html,
        `${file}: shows prices without saying they include VAT`,
      ).toContain(COPY[locale]!.vatIncluded);
    }

    // And the structural rule, so a FUTURE page with a tier table cannot
    // ship unlabeled: anything rendering the tier cards carries the sentence
    // in its own language.
    for (const page of rendered) {
      if (!/class="tiers"/.test(page.html)) continue;
      const locale = page.file.startsWith('nl/') ? 'nl' : 'en';
      expect(
        page.html,
        `${page.file}: renders tier prices without the VAT-included label`,
      ).toContain(COPY[locale]!.vatIncluded);
    }
  });

  it('never says both that prices include VAT and that VAT is added (0152 T6 (a))', async () => {
    // The pricing page said both: "All prices include VAT." in its label and
    // "VAT is added where it applies." in its last paragraph (#1317 took the
    // second out). A reader cannot know which one holds, and toward a consumer
    // only the first is allowed: the displayed price is the final price.
    const { rendered } = (await import('./build.mjs')) as unknown as {
      rendered: Array<{ file: string; html: string }>;
    };
    const ADDED = /VAT is added|plus VAT|excluding VAT|excl\.? VAT|btw komt erbij|exclusief btw|excl\.? btw/i;
    const both = rendered
      .filter((p) => /include VAT|inclusief btw/i.test(p.html) && ADDED.test(p.html))
      .map((p) => `${p.file}: ${p.html.match(ADDED)![0]}`);
    expect(both, 'these pages say prices include VAT and also that VAT is added').toEqual([]);
  });
});

describe('both locales are complete', () => {
  it('has the same keys in every locale', async () => {
    const { COPY, LOCALES } = await import('./copy.mjs');
    const keysOf = (o: Record<string, unknown>, prefix = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        v && typeof v === 'object' && !Array.isArray(v)
          ? keysOf(v as Record<string, unknown>, `${prefix}${k}.`)
          : [`${prefix}${k}`],
      );

    const [first, ...rest] = LOCALES as string[];
    const base = keysOf(COPY[first as keyof typeof COPY]).sort();
    for (const l of rest) {
      const other = keysOf(COPY[l as keyof typeof COPY]).sort();
      const missing = base.filter((k) => !other.includes(k));
      const extra = other.filter((k) => !base.includes(k));
      expect(missing, `locale "${l}" is missing keys present in "${first}"`).toEqual([]);
      expect(extra, `locale "${l}" has keys "${first}" does not`).toEqual([]);
    }
  });

  it('ships a Dutch translation of each legal document', () => {
    // `alpha` is drafted before the build renders it (workplan 0139 T2, T10),
    // Dutch first; the pair is held to the same shape from the first draft.
    for (const f of ['privacy', 'terms', 'alpha']) {
      const en = read(`site/legal/${f}.md`);
      const nl = read(`site/legal/${f}.nl.md`);
      // Section numbering is kept identical on purpose, so the two can be
      // diffed when either changes. Compare the count of `## N.` headings.
      const count = (s: string) => (s.match(/^## \d+\./gm) ?? []).length;
      expect(count(nl), `${f}.nl.md has a different number of numbered sections`).toBe(count(en));
    }
  });

  /**
   * DUTCH SAYS *MIGRATIE*, NEVER *VERHUIZING* (workplan 0152 D6; the owner,
   * 2026-09-28: "dutch know 'één migratie en 4 migraties'. So we use 'migratie'
   * in instead of 'verhuizing'"). Every form: *verhuizing*, *verhuist*,
   * *verhuisd*, *verhuizen*.
   *
   * Asked of the built pages, so a page title from `build.mjs` counts as much as
   * a sentence in `copy.mjs` or `pages/nl/`. The legal texts are asked too: they
   * were excused by name until they followed D6 (the owner, 2026-09-29), and
   * nothing is excused now.
   */
  it('says no form of verhuizen on any Dutch page the site writes (0152 D6)', async () => {
    // Both builds: the pages only an alpha build writes (the tester guide,
    // 0144 T1) are Dutch the product speaks too.
    const dutch = [...(await renderedPages()), ...(await alphaBuild())].filter((p) =>
      p.file.startsWith('nl/'),
    );
    // Vacuity: the home page, how it works, pricing, the
    // three legal texts that said it longest, and the tester guide.
    expect(dutch.map((p) => p.file)).toEqual(
      expect.arrayContaining([
        'nl/index.html',
        'nl/hoe-het-werkt.html',
        'nl/prijzen.html',
        'nl/privacy.html',
        'nl/voorwaarden.html',
        'nl/alpha.html',
        'nl/alpha-handleiding.html',
      ]),
    );
    for (const page of dutch) {
      expect(page.html.match(/\S*verhui[sz]\S*/gi) ?? [], `${page.file} says a form of verhuizen`).toEqual([]);
    }
  });

  /**
   * THE DUTCH PAGES WRITE DUTCH (the UX sweep, 2026-10-17). The Dutch pricing
   * page linked "talk to us" in English, wrote its prices and sizes with an
   * English decimal point (€2.50, 1.5 TB) where the app and the Gmail line on
   * the estimate wrote a comma, and How it works called e-mail "post", which
   * the owner retired (GLOSSARY). What a reader sees is asked: the page's text,
   * without its scripts and their config, whose numbers are code.
   */
  it('writes Dutch on every Dutch page: its own link words, a decimal comma, and e-mail for mail', async () => {
    const dutch = [...(await renderedPages()), ...(await alphaBuild())].filter((p) => p.file.startsWith('nl/'));
    const seen = (html: string) =>
      withoutElements(html.split('<main')[1] ?? '', 'script').replace(/<[^>]+>/g, ' ');
    for (const page of dutch) {
      expect(seen(page.html), `${page.file} says "talk to us"`).not.toMatch(/talk to us/i);
      expect(seen(page.html).match(/€\d+\.\d+/g) ?? [], `${page.file} writes a price the English way`).toEqual([]);
      expect(seen(page.html).match(/\d\.\d+ ?[GT]B\b/g) ?? [], `${page.file} writes a size the English way`).toEqual([]);
      // But the name of a header line, which the privacy policy must give as it is (§4.7, RFC 8058): no word for mail.
      const prose = seen(page.html).replaceAll('List-Unsubscribe-Post', '');
      expect(prose.match(/\bpost\b/gi) ?? [], `${page.file} says "post" for e-mail`).toEqual([]);
    }
    const prijzen = dutch.find((p) => p.file === 'nl/prijzen.html')!.html;
    expect(prijzen).toContain('<a href="mailto:support@ownpace.eu">Neem contact met ons op</a>');
    expect(prijzen).toContain('<div class="price">€2,50 <span>per maand</span></div>');
    expect(prijzen).toContain('<strong>1,5 TB</strong> aan gemigreerde gegevens');
  });

  /**
   * NO ESTIMATE PAGE (the owner, 2026-12-06): it put a family that only leaves
   * Google on Large, and was too complex. Plans are counted in people, so the
   * pricing page says what a person costs, and How it works' first step sends
   * a reader there. The old addresses answer 301 in nginx (`www-nginx.unit.test.ts`).
   */
  it('writes no estimate, links none, and How it works’ first step sends a reader to the pricing page', async () => {
    const pages = [...(await renderedPages()), ...(await alphaBuild())];
    const html = (file: string) => pages.find((p) => p.file === file)!.html;
    expect(pages.map((p) => p.file)).not.toContain('estimate.html');
    expect(pages.map((p) => p.file)).not.toContain('nl/schatting.html');
    for (const page of pages) {
      expect(page.html, `${page.file} links the estimate`).not.toMatch(/estimate\.html|schatting\.html/);
      expect(page.html, `${page.file} still runs the estimate's script`).not.toContain('<script>');
      expect(page.html, `${page.file} still carries the estimate's configuration`).not.toContain('calc-config');
    }
    expect(html('how-it-works.html')).toContain('<a href="./pricing.html">The pricing page</a> says what it costs');
    expect(html('nl/hoe-het-werkt.html')).toContain('<a href="./prijzen.html">De prijzenpagina</a> laat zien wat het kost');
  });

  /**
   * ENGLISH SAYS "SWITCH", NOT "CUT OVER" (the UX sweep, 2026-10-17). The pages
   * moved to "switch"; the home and How it works descriptions, which a search
   * result and a link preview show, still said "cut over" and "the cutover".
   * Asked of the whole page, its <head> included. The hero's "No big-bang
   * cutover" was excused as the owner's words (0144 P5) until the owner chose
   * new ones (2026-10-18), so nothing is excused now.
   */
  it('says "switch" for the moment you move over, on every English page and in its description', async () => {
    const english = [...(await renderedPages()), ...(await alphaBuild())].filter((p) => !p.file.startsWith('nl/'));
    expect(english.map((p) => p.file)).toEqual(expect.arrayContaining(['index.html', 'how-it-works.html']));
    for (const page of english) {
      const said = page.html.match(/\bcut[- ]?over\w*/gi) ?? [];
      expect(said, `${page.file} says "cut over" where the site says "switch"`).toEqual([]);
    }
    const description = (file: string) =>
      english.find((p) => p.file === file)!.html.match(/<meta name="description" content="([^"]*)"/)![1];
    expect(description('index.html')).toContain('and switch when you are ready.');
    expect(description('how-it-works.html')).toBe('What a migration looks like from the first connection to the switch.');
  });

  /**
   * THE HOME PAGE'S FIRST PARAGRAPH, AND ITS SOURCE PROMISE, IN THE OWNER'S
   * WORDS (the UX sweep; the owner, 2026-10-18). The hero's paragraph ended
   * "No big-bang cutover" in English and "Geen deadline in het weekend. Geen
   * big bang." in Dutch, an English phrase carried over word for word. And the
   * Dutch home made one promise two ways: the facts said "Bij de bron wordt
   * niets verwijderd", the card further down "Aan de bron wordt nooit iets
   * verwijderd", above a body that opens "Nooit." The owner chose words for
   * both, and the card's body stays theirs. *Bij de bron* went on 2026-12-31:
   * the place is *het oude account* since they said *"Account everywhere"*
   * (2026-12-27), and the site was the last to say it another way.
   *
   * The paragraph was written again on 2026-12-27 (workplan 0189 T9, F39). The
   * owner's paragraph of 2026-10-18 joined two thoughts with a long dash and
   * said what there is not twice: *"— and keeps the copy in step until you
   * decide to switch over. No weekend deadline. No switching everything in one
   * go. Your old account stays exactly where it is"*, in Dutch *"— en houdt die
   * kopie bij tot u besluit over te stappen. Geen weekend waarin alles af moet.
   * Niet alles in één keer. Uw oude account blijft precies waar het is"*. The
   * owner, asked that day what happens to a sentence of their own where the
   * style note asks for another shape: *"Change them, list them"*. It says
   * what a person can do, once, and keeps the stress on *you*.
   */
  it("writes the hero's first paragraph as one thought at a time, and the promise about the old account one way, in both languages", async () => {
    const pages = await renderedPages();
    const home = (file: string) => pages.find((p) => p.file === file)!.html;
    const en = home('index.html');
    const nl = home('nl/index.html');

    expect(en).toContain(
      'After that it keeps the copy up to date until <em>you</em> decide to switch over. ' +
        'You can take weeks over it and do one thing at a time. ' +
        'Your old account stays as it is for as long as you keep it.</p>',
    );
    expect(nl).toContain(
      'Daarna houdt Ownpace die kopie bij, tot <em>u</em> besluit over te stappen. ' +
        'U kunt er weken over doen, stap voor stap. ' +
        'Uw oude account blijft zoals het is, zolang u het aanhoudt.</p>',
    );
    for (const [file, html] of [['index.html', en], ['nl/index.html', nl]] as const) {
      expect(html.match(/big[- ]bang/gi) ?? [], `${file} says "big bang"`).toEqual([]);
    }
    // The Dutch paragraph says it in Dutch; the strip's "Geen deadline." is
    // other words of the owner's, and stays.
    const lede = nl.match(/<p class="lede">([\s\S]*?)<\/p>/)![1]!;
    expect(lede.match(/\bdeadline\b/gi) ?? [], "nl/index.html's first paragraph says \"deadline\"").toEqual([]);

    // Every heading on the Dutch home that promises nothing is deleted in the
    // old account says it the one way, link or not; there are two (facts, card).
    const promises = [...nl.matchAll(/<h([23])>([\s\S]*?)<\/h\1>/g)]
      .map((m) => m[2]!.replace(/<[^>]+>/g, '').trim())
      .filter((h) => /verwijderd/i.test(h));
    expect(promises.length, 'the Dutch home no longer promises it in its facts and in its card').toBe(2);
    for (const h of promises) expect(h.replace(/\.$/, '')).toBe('In uw oude account wordt niets verwijderd');
    expect(nl).toContain('<h3>In uw oude account wordt niets verwijderd</h3><p>Nooit. Het is uw vangnet, en Ownpace laat het zoals het is.');
  });
});

/**
 * EVERY PAGE'S HEADINGS GO DOWN ONE LEVEL AT A TIME (the UX sweep, 2026-10-17).
 * The home page's three facts, the pricing page's tier cards and the estimate's
 * tier were h3s straight under the page's h1, so a screen reader's list of
 * headings showed them under nothing (axe's heading-order, on six pages). Asked
 * of every page both builds write, from <main> on, so the header is not counted.
 */
describe('every page’s headings go down one level at a time', () => {
  it('never skips a level below the h1, on any page of either build', async () => {
    const pages = [...(await renderedPages()), ...(await alphaBuild())];
    expect(pages.map((p) => p.file)).toEqual(expect.arrayContaining(['index.html', 'pricing.html', 'nl/prijzen.html']));
    for (const page of pages) {
      const levels = [...(page.html.split('<main')[1] ?? '').matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
      expect(levels[0], `${page.file} does not open on its h1`).toBe(1);
      const skips = levels.flatMap((h, i) => (i > 0 && h > levels[i - 1]! + 1 ? [`h${levels[i - 1]} → h${h}`] : []));
      expect(skips, `${page.file} skips a heading level`).toEqual([]);
    }
  });
});

describe('the renderer covers what the documents actually use', () => {
  it('leaves no Markdown unrendered in any built page', async () => {
    // The alpha build too, whose guide is the one page with explicit heading
    // ids and a build-time address (0144 T1).
    const pages = [...(await renderedPages()), ...(await alphaBuild())];
    expect(pages.map((p) => p.file)).toContain('nl/alpha-handleiding.html');
    for (const page of pages) {
      const body = page.html.split('<main')[1] ?? '';
      // An explicit heading id, `## Hulp {#hulp}`, is an attribute, never text,
      // and a `[[TOKEN]]` the build fills in is never left for a reader.
      expect(body, `${page.file}: an explicit heading id was left in the text`).not.toMatch(/\{#[a-z0-9-]*\}/);
      expect(body, `${page.file}: a [[TOKEN]] was left unfilled`).not.toMatch(/\[\[[A-Z_]+\]\]/);
      // Each of these means a construct reached the output as source text.
      expect(body, `${page.file}: unrendered bold`).not.toMatch(/\*\*\S/);
      expect(body, `${page.file}: unrendered table row`).not.toMatch(/\n\|.*\|/);
      expect(body, `${page.file}: unrendered heading`).not.toMatch(/\n#{1,4} /);
      expect(body, `${page.file}: unrendered link`).not.toMatch(/\]\(\S+\)/);
      // The code-span parking marker must never survive into a page, and its
      // index must never be resolved against a number that came from prose.
      expect(body, `${page.file}: parking marker leaked`).not.toContain(String.fromCharCode(0));
      expect(body, `${page.file}: a placeholder resolved to nothing`).not.toContain('undefined');
    }
  });
});

/**
 * THE LEGAL PAGES READ ON A PHONE (the UX sweep). The texts are the owner's and
 * their sources stay as they are (`a-version-the-tester-accepted` hashes them);
 * everything here is how `markdown()` renders them. Before: privacy's tables cut
 * off their last column at 390 pixels, "Version: 1.0 Last updated: 2026-10-11"
 * ran on as one line and split the date at its last dash, support@ownpace.eu
 * was text to copy by hand, and 13 to 15 sections had no list to jump from.
 */
describe('the legal pages read on a phone (the UX sweep)', () => {
  const LEGAL = ['privacy.html', 'nl/privacy.html', 'terms.html', 'nl/voorwaarden.html', 'alpha.html', 'nl/alpha.html'];
  const main = (p: Page): string => p.html.split('<main')[1]?.split('</main>')[0] ?? '';
  const find = (pages: Page[], file: string): Page => {
    const found = pages.find((p) => p.file === file);
    expect(found, `${file} is not among the pages`).toBeDefined();
    return found!;
  };

  it('opens each legal page with a list of its sections, one link per section, and not the tester guide', async () => {
    const pages = await alphaBuild();
    const { COPY } = (await import('./copy.mjs')) as unknown as { COPY: Record<string, { tocTitle: string }> };
    for (const file of LEGAL) {
      const p = find(pages, file);
      const html = main(p);
      const toc = /<nav class="toc" aria-labelledby="toc-title"><p id="toc-title" class="toc-title">([^<]*)<\/p><ol>([\s\S]*?)<\/ol><\/nav>/.exec(html);
      expect(toc, `${file} has no list of its sections`).not.toBeNull();
      expect(toc![1], `${file}: the list's title is not the page's language`).toBe(COPY[p.locale]!.tocTitle);
      const sections = [...html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map((m) => ({
        href: `#${m[1]}`,
        text: m[2]!.replace(/<[^>]+>/g, ''),
      }));
      const links = [...toc![2]!.matchAll(/<li><a href="([^"]+)">([\s\S]*?)<\/a><\/li>/g)].map((m) => ({
        href: m[1]!,
        text: m[2]!,
      }));
      expect(sections.length, `${file} has too few sections for this case to mean anything`).toBeGreaterThan(10);
      expect(links, `${file}: the list is not one link per section, in order`).toEqual(sections);
      // Before the first section, so a reader sees it before scrolling past it.
      expect(html.indexOf('<nav class="toc"'), `${file}: the list comes after a section`).toBeLessThan(
        html.indexOf('<h2 '),
      );
    }
    for (const file of ['alpha-guide.html', 'nl/alpha-handleiding.html']) {
      expect(main(find(pages, file)), `${file}: the tester guide's words are approved as they are`).not.toContain(
        'class="toc"',
      );
    }
  });

  it('puts "Version:" and "Last updated:" on lines of their own, and keeps a date on one line', async () => {
    const pages = await renderedPages();
    const header = {
      'alpha.html': ['Apply to:', 'Version:', 'Last updated:'],
      'nl/alpha.html': ['Gelden voor:', 'Versie:', 'Laatst bijgewerkt:'],
      'privacy.html': ['Applies to:', 'Version:', 'Last updated:'],
      'nl/privacy.html': ['Geldt voor:', 'Versie:', 'Laatst bijgewerkt:'],
    } as const;
    for (const [file, labels] of Object.entries(header)) {
      const html = main(find(pages, file));
      const [first, ...rest] = labels;
      expect(html, `${file}: the header's first line`).toContain(`<p><strong>${first}</strong>`);
      for (const label of rest) {
        expect(html, `${file}: "${label}" runs on from the line above`).toContain(`<br /><strong>${label}</strong>`);
      }
      expect(html, `${file}: the date can break at its dashes`).toMatch(
        /<strong>(Last updated|Laatst bijgewerkt):<\/strong> <span class="nowrap">\d{4}-\d{2}-\d{2}<\/span>/,
      );
    }
  });

  it('links support@ownpace.eu wherever a legal page writes it, and leaves an address in code as code', async () => {
    const pages = await renderedPages();
    const { SUPPORT_EMAIL } = (await import('./prices.mjs')) as unknown as { SUPPORT_EMAIL: string };
    for (const file of LEGAL) {
      // Outside the header and the footer, which link it already.
      const html = main(find(pages, file)).replace(/<a [^>]*>[\s\S]*?<\/a>/g, '');
      expect(html, `${file}: the support address is text to copy by hand`).not.toContain(SUPPORT_EMAIL);
      expect(main(find(pages, file)), `${file}: no link to the support address`).toContain(
        `<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`,
      );
    }
    for (const p of pages) {
      expect(main(p), `${p.file}: an address in code became a link`).not.toMatch(/<code>[^<]*<a /);
    }
  });

  it('labels every cell of a legal table with its column, so a phone can stack the rows', async () => {
    const pages = await renderedPages();
    for (const file of ['privacy.html', 'nl/privacy.html']) {
      const html = main(find(pages, file));
      const tables = [...html.matchAll(/<table role="table">([\s\S]*?)<\/table>/g)].map((m) => m[1]!);
      expect(tables.length, `${file} has no table this case can read`).toBeGreaterThan(1);
      for (const table of tables) {
        const heads = [...table.matchAll(/<th role="columnheader">([\s\S]*?)<\/th>/g)].map((m) =>
          m[1]!.replace(/<[^>]+>/g, ''),
        );
        const rows = [...table.matchAll(/<tr role="row">([\s\S]*?)<\/tr>/g)].slice(1);
        expect(rows.length, `${file}: a table with no rows`).toBeGreaterThan(0);
        for (const row of rows) {
          const labels = [...row[1]!.matchAll(/<td role="cell" data-label="([^"]*)">/g)].map((m) => m[1]);
          expect(labels, `${file}: a row's cells do not carry their columns`).toEqual(heads.slice(0, labels.length));
          expect(labels.length, `${file}: a cell without its column`).toBe(
            [...row[1]!.matchAll(/<td\b/g)].length,
          );
        }
      }
    }
  });
});

/**
 * THE LEAVING… PAGES NAME THINGS AS THE APP DOES (the UX sweep). They said "the
 * Microsoft 365 button" for a button the app calls *Connect with Microsoft*,
 * "postbus" where the app and the glossary say *postvak* (Microsoft's own
 * Dutch) or *mailbox*, and "eigen app" two days after the owner made it
 * *eigen oauth-app* (GLOSSARY.md, 2026-10-14).
 */
describe('the Leaving… pages name things as the app does (the UX sweep)', () => {
  it("names the Microsoft button by the app's own words, in both languages", async () => {
    const connect = read('apps/web/src/i18n/strings/connect.ts');
    const names = [...connect.matchAll(/'account\.microsoft\.connect': '([^']+)'/g)].map((m) => m[1]!);
    expect(names.length, 'connect.ts no longer has an English and a Dutch name for the button').toBe(2);
    const [en, nl] = names;
    const pages = await renderedPages();
    for (const [file, name] of [
      ['leaving-microsoft-365.html', en],
      ['nl/weg-bij-microsoft-365.html', nl],
    ] as const) {
      const html = pages.find((p) => p.file === file)?.html ?? '';
      expect(html, `${file} does not name the button the app shows`).toContain(`<em>${name}</em>`);
      expect(html, `${file} names a button the app does not have`).not.toMatch(/Microsoft 365 button|Microsoft 365-knop/);
    }
  });

  // The Leaving… pages only: "postbus" is the right Dutch for a P.O. Box, which
  // the owner's legal texts may one day carry, and those words are theirs.
  it('says no "postbus" and no bare "eigen app" on a Dutch Leaving… page', async () => {
    const leaving = (await renderedPages()).filter((x) => x.locale === 'nl' && /^leaving/.test(x.key));
    expect(leaving.length, 'no Dutch Leaving… page was rendered, so this case checks nothing').toBeGreaterThan(0);
    for (const p of leaving) {
      const text = p.html.replace(/<[^>]+>/g, ' ');
      expect(text, `${p.file} says postbus, where the app says postvak or mailbox`).not.toMatch(/postbus/i);
      expect(text, `${p.file} says eigen app, where the owner says eigen oauth-app`).not.toMatch(/eigen app\b/i);
    }
  });
});

/**
 * THE TESTER GUIDE IS THE ALPHA'S, AND ONLY THE ALPHA'S (workplan 0144 T1).
 *
 * The owner, 2026-10-03: *"Agreed, write the Dutch version on the site"*. One
 * page, Dutch first, `nl/alpha-handleiding.html`, with its translation at
 * `alpha-guide.html`, outside the nav as the Alpha conditions are.
 *
 * Unlike the conditions, it is rendered ONLY when the site is built for the
 * alpha: `OWNPACE_STAGE=alpha`, the one setting the API and the web build read
 * for it (0131 T1). The conditions are rendered in every build because the
 * acceptance screen links them; the guide is a how-to for people taking part,
 * and a build without the setting leaves it out, so it leaves the site when
 * the alpha ends (0144 §3 T1). These cases hold what §3 asks of it: both
 * files with the setting and neither without it, the six section ids, every
 * link resolving, nothing in the nav, and the conditions linked as what binds.
 */
describe('the tester guide is rendered for the alpha only (workplan 0144 T1)', () => {
  const GUIDE = { en: 'alpha-guide.html', nl: 'nl/alpha-handleiding.html' } as const;
  /** The six sections, in order, by their stable ids: §3's points 1 to 6. */
  const SECTIONS = {
    nl: ['wat-de-alpha-is', 'voordat-u-begint', 'zo-begint-u', 'wat-experimenteel-is', 'hulp', 'stoppen'],
    en: ['what-the-alpha-is', 'before-you-start', 'how-to-start', 'what-is-experimental', 'help', 'stopping'],
  } as const;
  /** The words that say the guide binds nobody, and the conditions do. */
  const NOT_A_CONTRACT = { nl: /geen contract/, en: /not a contract/ } as const;

  const page = (pages: Page[], file: string): Page => {
    const found = pages.find((p) => p.file === file);
    expect(found, `${file} is not among the pages: ${pages.map((p) => p.file).join(', ')}`).toBeDefined();
    return found!;
  };
  const body = (p: Page): string => p.html.split('<main')[1]?.split('</main>')[0] ?? '';

  it('an alpha build writes it in both languages, under the key "guide"', async () => {
    const pages = await alphaBuild();
    for (const [locale, file] of Object.entries(GUIDE)) {
      const p = page(pages, file);
      expect(p.locale).toBe(locale);
      expect(p.key).toBe('guide');
    }
  });

  it('a build that is not for the alpha writes neither, and still writes the conditions', async () => {
    const pages = await buildFor(false);
    expect(pages.map((p) => p.file)).toEqual(expect.arrayContaining(['alpha.html', 'nl/alpha.html']));
    for (const file of Object.values(GUIDE)) {
      expect(pages.map((p) => p.file), `${file} is written without the alpha setting`).not.toContain(file);
    }
  });

  it('carries the six sections, in order, each a heading with its stable id', async () => {
    const pages = await alphaBuild();
    for (const [locale, ids] of Object.entries(SECTIONS)) {
      const html = body(page(pages, GUIDE[locale as keyof typeof GUIDE]));
      const found = [...html.matchAll(/<h2 id="([^"]+)">/g)].map((m) => m[1]);
      expect(found, `the ${locale} guide's sections`).toEqual([...ids]);
    }
  });

  it('links the Alpha conditions in its own language, and says it is not a contract', async () => {
    const pages = await alphaBuild();
    for (const [locale, file] of Object.entries(GUIDE)) {
      const html = body(page(pages, file));
      // `./alpha.html` beside the guide is the conditions in the same language:
      // `alpha.html` in English at the root, `nl/alpha.html` in Dutch.
      expect(html, `the ${locale} guide does not link the conditions`).toContain('href="./alpha.html"');
      const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      expect(text, `the ${locale} guide does not say it is not a contract`).toMatch(
        NOT_A_CONTRACT[locale as keyof typeof NOT_A_CONTRACT],
      );
    }
  });

  /**
   * How long the copy before an update is kept (0134, 2026-11-08): the
   * conditions §6 bind, and both Alpha mails say 7 days. The guide says it in
   * the owner's own Dutch of 2026-11-08, the English following it, so not in
   * §6's sentence; it holds §6's number of days, so a change to §6's days fails
   * here until the guide follows.
   */
  it("says how long the copy before an update is kept, with the Alpha conditions' days", async () => {
    const SENTENCE = {
      nl: 'Wij bewaren deze tot de update succesvol is doorgevoerd, en nooit langer dan 7 dagen.',
      en: 'We keep it until the update has been applied successfully, and never longer than 7 days.',
    } as const;
    const CONDITIONS = {
      nl: {
        file: 'site/legal/alpha.nl.md',
        days: /dat die update werkt, en nooit langer dan (\d+) dagen\./,
        guide: /nooit langer dan (\d+) dagen\./,
      },
      en: {
        file: 'site/legal/alpha.md',
        days: /that update is shown to work, and never longer than (\d+) days\./,
        guide: /never longer than (\d+) days\./,
      },
    } as const;
    const pages = await alphaBuild();
    for (const locale of ['nl', 'en'] as const) {
      const { file, days, guide } = CONDITIONS[locale];
      const conditions = read(file).replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
      const kept = days.exec(conditions)?.[1];
      expect(kept, `${file} no longer says how long the copy before an update is kept`).toBeDefined();
      expect(guide.exec(SENTENCE[locale])?.[1], `the ${locale} guide's days are not ${file}'s`).toBe(kept);
      const text = body(page(pages, GUIDE[locale])).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      expect(text, `the ${locale} guide does not say how long the copy before an update is kept`).toContain(
        SENTENCE[locale],
      );
    }
  });

  /**
   * Who sends a family member's link (0144 T1; 0176 step B). The member sends
   * two things, the link and the message that comes with it, so the guide
   * says *Stuur ze zelf … Wij sturen ze nooit* and *Send both yourself … We
   * never send them*. It said *hem* and *it* there, as if one thing were
   * sent. The fix was put to the owner with the three passages of 2026-11-30
   * that had no read, and accepted on 2026-12-19 (0144's Status). The home
   * page's block for families speaks of the link alone and keeps *We never
   * send it*; its own case above holds that.
   */
  it('says the member sends the link and its message, and we never send them', async () => {
    const SENDS = {
      nl: {
        says: 'Stuur ze zelf, zoals u die persoon altijd bereikt. Wij sturen ze nooit.',
        old: 'Wij sturen hem nooit.',
      },
      en: {
        says: 'Send both yourself, the way you always reach that person. We never send them.',
        old: 'We never send it.',
      },
    } as const;
    const pages = await alphaBuild();
    for (const locale of ['nl', 'en'] as const) {
      const text = body(page(pages, GUIDE[locale])).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      expect(text, `the ${locale} guide does not say who sends the link and its message`).toContain(
        SENDS[locale].says,
      );
      expect(text, `the ${locale} guide speaks of one thing sent, where the member sends two`).not.toContain(
        SENDS[locale].old,
      );
    }
  });

  it('links nothing that does not answer: a page the alpha build writes, an app route, or the support address', async () => {
    const pages = await alphaBuild();
    const { APP_URL, SUPPORT_EMAIL } = (await import('./prices.mjs')) as unknown as {
      APP_URL: string;
      SUPPORT_EMAIL: string;
    };
    // The app's top-level routes, read from the route table as text.
    const routes = new Set(
      [...read('apps/web/src/AppRoutes.tsx').matchAll(/\bpath="(\/[^"]*)"/g)].map((m) => m[1]!),
    );
    expect(routes, 'AppRoutes.tsx no longer has the routes this reads').toContain('/request-access');
    const files = new Set(pages.map((p) => p.file));

    for (const file of Object.values(GUIDE)) {
      const html = body(page(pages, file));
      const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!));
      const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));
      expect(hrefs.length, `${file} links nothing, so this case would pass over nothing`).toBeGreaterThan(1);
      for (const href of hrefs) {
        const why = `${file} links ${href}`;
        if (href.startsWith('#')) {
          expect(ids.has(href.slice(1)), `${why}, an id the page does not have`).toBe(true);
        } else if (href.startsWith('mailto:')) {
          expect(href, `${why}, which is not the support address`).toBe(`mailto:${SUPPORT_EMAIL}`);
        } else if (href.startsWith(`${APP_URL}/`)) {
          const path = new URL(href).pathname;
          expect(routes.has(path), `${why}, and the app has no route ${path}`).toBe(true);
        } else if (/^[a-z]+:/i.test(href)) {
          throw new Error(`${why}: an address outside the site, the app and the support mailbox`);
        } else {
          // Relative to the page, as the site's nginx resolves it.
          const target = new URL(href, `https://site.invalid/${file}`).pathname.slice(1).replace(/#.*$/, '');
          expect(files.has(target), `${why}, a file the alpha build does not write`).toBe(true);
        }
      }
    }
  });

  it('is left out of the nav of every page, its own included', async () => {
    const pages = await alphaBuild();
    // The nav's links are root-relative: `/alpha-guide.html`, `/nl/alpha-handleiding.html`.
    const guideHrefs = Object.values(GUIDE).map((file) => `/${file}`);
    for (const p of pages) {
      // The header's nav and the phone's menu (0152 T2). The language switch
      // sits beside them, and is the one header link a page has to its own
      // other language, so the guide links the other guide there.
      const nav = [...p.html.matchAll(/<nav class="(?:site|menu)"[^>]*>([\s\S]*?)<\/nav>/g)].map((m) => m[1]!).join('');
      expect(nav, `${p.file} has no nav`).not.toBe('');
      const links = [...nav.matchAll(/<a (?![^>]*class="lang")[^>]*href="([^"]+)"/g)].map((m) => m[1]!);
      for (const href of guideHrefs) {
        expect(links, `${p.file} has the guide in its nav`).not.toContain(href);
      }
    }
  });

  it('the setting is the one the API and the web build read, and only "alpha" turns it on', () => {
    // In a child process, so the environment is the build's, as a deploy runs
    // it. --check renders to memory and lists every page it would write.
    const listed = (stage: string | undefined): string => {
      const env: NodeJS.ProcessEnv = { ...process.env, OWNPACE_APP_URL: 'https://app.ota.ownpace.eu' };
      delete env.OWNPACE_STAGE;
      if (stage !== undefined) env.OWNPACE_STAGE = stage;
      const r = spawnSync('node', [join(HERE, 'build.mjs'), '--check'], { env, encoding: 'utf8' });
      expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
      return r.stdout;
    };
    for (const stage of ['alpha', ' Alpha ', 'ALPHA']) {
      const out = listed(stage);
      for (const file of Object.values(GUIDE)) {
        expect(out, `OWNPACE_STAGE=${JSON.stringify(stage)} does not render ${file}`).toContain(`  ${file} `);
      }
    }
    for (const stage of [undefined, '', 'beta', 'alpha2']) {
      const out = listed(stage);
      expect(out, `the vacuity check: ${JSON.stringify(stage)} renders the conditions`).toContain('  nl/alpha.html ');
      for (const file of Object.values(GUIDE)) {
        expect(out, `OWNPACE_STAGE=${JSON.stringify(stage)} renders ${file}`).not.toContain(`  ${file} `);
      }
    }
  });
});

/**
 * THE PAGE ABOUT A RECOMMENDATION (workplans 0172 and 0177): what a
 * recommendation is in the Alpha, and what the door of a code says, under the
 * same name, in both languages; for alpha builds only and outside the nav, as
 * the guide is. Its two addresses are 0172's and stay. The site carries no
 * form (`form-action 'none'`), so the page sends the reader to the app's door,
 * `/code`, in the page's language (0177 D9). The app links the page from the door and the
 * giver's page, as *Read more about a recommendation*
 * (`apps/web/src/services/recommendation-page-link.ts`), and that link is a
 * file this build writes.
 */
describe('the page about a recommendation is rendered for the alpha only (workplans 0172, 0177)', () => {
  const PAGE = { en: 'gift.html', nl: 'nl/cadeau.html' } as const;
  const SECTIONS = {
    nl: ['wat-een-aanbeveling-is', 'wat-het-kost', 'uw-code-gebruiken', 'wat-we-bewaren'],
    en: ['what-a-recommendation-is', 'what-it-costs', 'using-your-code', 'what-we-keep'],
  } as const;

  it('an alpha build writes it in both languages; any other build writes neither', async () => {
    const alpha = await alphaBuild();
    for (const [locale, file] of Object.entries(PAGE)) {
      const p = alpha.find((x) => x.file === file);
      expect(p, `${file} is not written by an alpha build`).toBeDefined();
      expect(p!.locale).toBe(locale);
      expect(p!.key).toBe('gift');
    }
    const plain = (await buildFor(false)).map((p) => p.file);
    for (const file of Object.values(PAGE)) expect(plain, `${file} is written without the alpha`).not.toContain(file);
  });

  it('carries its sections, sends the reader to the door, and says what the door says: let in at once, and nothing about a key', async () => {
    const pages = await alphaBuild();
    for (const locale of ['en', 'nl'] as const) {
      const html = pages.find((p) => p.file === PAGE[locale])!.html;
      const main = html.split('<main')[1]?.split('</main>')[0] ?? '';
      const ids = [...main.matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1]);
      expect(ids, `the ${locale} page's sections`).toEqual([...SECTIONS[locale]]);
      // The door of a code, `/code`, in the page's language (0177 D9).
      expect(main).toMatch(new RegExp(`href="https?://[^"/]+/code\\?locale=${locale}"`));
      expect(main).not.toContain('[[REDEEM]]');
      expect(main).not.toMatch(/<form/);
      const text = main.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      expect(text).toContain(
        locale === 'en' ? 'With that code you are let in to the Alpha at once.' : 'Met die code wordt u meteen toegelaten tot de Alpha.',
      );
      // The door's three steps, as the card numbers them (0177 R9).
      expect(text).toMatch(locale === 'en' ? /Answer one question/ : /Beantwoord één vraag/);
      // What it costs, and to whom, now and after the Alpha (R7, D5).
      expect(text).toContain(locale === 'en' ? 'You pay that provider for it, not Ownpace.' : 'Daarvoor betaalt u die aanbieder, niet Ownpace.');
      // No sentence says what a recommendation is not (D1), and the owner decides nothing per request any more (D6).
      expect(text).not.toMatch(/not a key|geen sleutel|we read every request|we lezen elke aanvraag/);
      expect(text).not.toMatch(/warm introduction|warme introductie/);
    }
  });

  it('is named for what it is, in its title and description too (0177 D1)', async () => {
    const pages = await alphaBuild();
    for (const locale of ['en', 'nl'] as const) {
      const html = pages.find((p) => p.file === PAGE[locale])!.html;
      const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '';
      const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
      expect(title).toBe(locale === 'en' ? 'A recommendation for the Alpha — Ownpace' : 'Een aanbeveling voor de Alpha — Ownpace');
      for (const words of [title, description]) {
        expect(words, `the ${locale} page's head`).not.toMatch(/\b(gifts?|cadeau\w*|places?|plaats|plek)\b/i);
      }
    }
  });

  it('is the file the app links as Read more, in each language', async () => {
    const pages = await alphaBuild();
    const source = read('apps/web/src/services/recommendation-page-link.ts');
    for (const locale of ['en', 'nl'] as const) {
      const file = new RegExp(`\\b${locale}: '([^']+)'`).exec(source)?.[1];
      expect(file, `recommendation-page-link.ts names no file for ${locale}`).toBeDefined();
      const p = pages.find((x) => x.file === file);
      expect(p, `the app links ${file}, which an alpha build does not write`).toBeDefined();
      expect(p!.locale).toBe(locale);
      expect(p!.key).toBe('gift');
    }
  });

  it('is left out of the nav of every page', async () => {
    const pages = await alphaBuild();
    for (const p of pages) {
      const nav = [...p.html.matchAll(/<nav class="(?:site|menu)"[^>]*>([\s\S]*?)<\/nav>/g)].map((m) => m[1]!).join('');
      const links = [...nav.matchAll(/<a (?![^>]*class="lang")[^>]*href="([^"]+)"/g)].map((m) => m[1]!);
      for (const file of Object.values(PAGE)) expect(links, `${p.file} has the page in its nav`).not.toContain(`/${file}`);
    }
  });
});

describe('the call to action leads somewhere the service can answer', () => {
  /**
   * Until 2026-08-22 every "Request access" button on this site was a
   * `mailto:`, so the first step of becoming a customer was composing an email
   * in whatever client the visitor's browser opened, and the first record of
   * them was somebody's inbox. It now points at the app's request-access page
   * (workplan 0093).
   *
   * The form is on the APP and must stay there: this site is served with
   * `default-src 'none'; … form-action 'none'`, which is what makes it a
   * document rather than an application. A `<form>` appearing in these pages
   * would be broken by that CSP, silently — the browser refuses the submission
   * and nothing is logged anywhere the owner reads.
   */
  it('sends "request access" to the app, not to an inbox', async () => {
    const { rendered } = (await import('./build.mjs')) as unknown as {
      rendered: Array<{ file: string; html: string }>;
    };
    const { REQUEST_ACCESS_URL, SUPPORT_EMAIL } = (await import('./prices.mjs')) as unknown as {
      REQUEST_ACCESS_URL: string;
      SUPPORT_EMAIL: string;
    };

    const landings = rendered.filter((p) => /(^|\/)index\.html$/.test(p.file));
    expect(landings.length, 'no landing page was rendered').toBeGreaterThan(0);

    for (const page of landings) {
      expect(page.html, `${page.file}: the call to action no longer reaches the app`).toContain(
        REQUEST_ACCESS_URL,
      );
      // The footer's support address is a support address and stays. What must
      // not come back is a `mailto:` wearing a button.
      const buttons = [...page.html.matchAll(/<a class="btn[^"]*" href="([^"]+)"/g)].map(
        (m) => m[1]!,
      );
      expect(
        buttons.filter((href) => href.startsWith('mailto:')),
        `${page.file}: a call-to-action button is a mailto: again`,
      ).toEqual([]);
      expect(page.html, `${page.file}: the support address should still be in the footer`).toContain(
        SUPPORT_EMAIL,
      );
    }
  });

  it('has no form of its own, which its CSP would silently refuse to submit', async () => {
    const { rendered } = (await import('./build.mjs')) as unknown as {
      rendered: Array<{ file: string; html: string }>;
    };
    const nginx = read('deploy/compose/www-nginx.conf');
    expect(nginx, 'the site CSP no longer forbids form submission — check why').toContain(
      "form-action 'none'",
    );
    for (const page of rendered) {
      expect(page.html, `${page.file}: a <form> under form-action 'none' cannot submit`).not.toMatch(
        /<form[\s>]/,
      );
    }
  });
});

describe('the header is short, and no page is left without a link to it (workplan 0152 T2, T5 (b), T6 (c))', () => {
  /**
   * The links of a page's header nav (`site`, on a wide screen) or its phone
   * menu (`menu`), each by the text it shows: a Leaving… link's tile is hidden
   * from a screen reader and is not its text, and its *Leaving* is for a screen
   * reader only and is not drawn (`scripts/leaving-pages-say-what-the-app-says`
   * holds those words).
   */
  const navLinks = (html: string, which: 'site' | 'menu') => {
    const nav = new RegExp(`<nav class="${which}"[^>]*>([\\s\\S]*?)</nav>`).exec(html)?.[1];
    expect(nav, `no <nav class="${which}">`).toBeDefined();
    return [...nav!.matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
      href: m[1]!,
      text: m[2]!
        .replace(/<span class="tile[^"]*" aria-hidden="true">[^<]*<\/span>/g, '')
        .replace(/<span class="sr-only">[^<]*<\/span>/g, '')
        .replace(/<[^>]+>/g, ''),
    }));
  };

  it('lists Home, How it works, Pricing, the six Leaving… pages, About Ownpace and Sign in, in both, on every page', async () => {
    const { SIGN_IN_URL, APP_URL } = (await import('./prices.mjs')) as unknown as {
      SIGN_IN_URL: string;
      APP_URL: string;
    };
    expect(SIGN_IN_URL, 'Sign in is built from the app this build is for').toBe(`${APP_URL}/login`);
    const leaving: Record<string, string[]> = {
      en: ['Google', 'Microsoft 365', 'Apple iCloud', 'Dropbox', 'Box', 'Another mail provider'],
      nl: ['Google', 'Microsoft 365', 'Apple iCloud', 'Dropbox', 'Box', 'Een andere mailaanbieder'],
    };
    const expected: Record<string, string[]> = {
      en: ['Home', 'How it works', 'Pricing', ...leaving.en!, 'About Ownpace', 'Sign in'],
      nl: ['Home', 'Hoe het werkt', 'Prijzen', ...leaving.nl!, 'Over Ownpace', 'Aanmelden'],
    };
    for (const page of await renderedPages()) {
      const wide = navLinks(page.html, 'site');
      expect(wide.map((l) => l.text), `${page.file}: the header's pages`).toEqual(expected[page.locale]);
      // In the page's language: the app's sign-in reads ?locale= (the UX sweep),
      // so a Dutch reader whose browser is English still signs in in Dutch.
      expect(wide.at(-1)!.href, `${page.file}: Sign in goes to the app's sign-in`).toBe(
        `${SIGN_IN_URL}?locale=${page.locale}`,
      );
      // The phone's menu is the same list, so neither can drift from the other.
      expect(navLinks(page.html, 'menu'), `${page.file}: the phone's menu differs from the header`).toEqual(wide);
      // The language switch stays in the header, outside the folded menu.
      expect(page.html, `${page.file}: no language switch in the header`).toMatch(
        /<\/nav>\s*<a class="lang" href="[^"]+" lang="(en|nl)">/,
      );
    }
  });

  it('keeps every page one link away: pricing from home, Privacy and Terms from the footer', async () => {
    const pages = await renderedPages();
    const { COPY, localeRoot } = (await import('./copy.mjs')) as unknown as {
      COPY: Record<string, { files: Record<string, string> }>;
      localeRoot: (l: string) => string;
    };
    const href = (locale: string, key: string) => {
      const file = COPY[locale]!.files[key]!;
      return `${localeRoot(locale)}/${file === 'index.html' ? '' : file}`;
    };
    for (const locale of ['en', 'nl']) {
      const own = pages.filter((p) => p.locale === locale);
      const linksOn = (key: string) => {
        const html = own.find((p) => p.key === key)!.html;
        // Outside the header: a link a page carries in its body or its footer.
        const body = html.slice(html.indexOf('</header>'));
        return [...body.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
      };
      expect(linksOn('home'), `${locale}: the home page's What it costs has no button to the pricing page`).toContain(
        href(locale, 'pricing'),
      );
      expect(COPY[locale]!.files, `${locale}: a file name for the estimate is back`).not.toHaveProperty('calculator');
      for (const key of ['privacy', 'terms']) {
        expect(linksOn('home'), `${locale}: the footer lost ${key}`).toContain(href(locale, key));
      }
    }
  });
});

describe('the site is drawn in the logo’s colours', () => {
  it('uses the palette scripts/make-logo.py draws the mark in', () => {
    const build = read('site/build.mjs');
    const logo = read('scripts/make-logo.py');
    const teal = /const TEAL = '(#[0-9A-Fa-f]{6})'/.exec(build)?.[1];
    const mint = /const MINT = '(#[0-9A-Fa-f]{6})'/.exec(build)?.[1];
    expect(teal, 'site/build.mjs no longer declares TEAL').toBeDefined();
    expect(mint, 'site/build.mjs no longer declares MINT').toBeDefined();

    const asPy = (hex: string) =>
      `(0x${hex.slice(1, 3)}, 0x${hex.slice(3, 5)}, 0x${hex.slice(5, 7)})`.toUpperCase();
    expect(logo.toUpperCase(), 'the site teal is not the logo teal').toContain(asPy(teal!));
    expect(logo.toUpperCase(), 'the site mint is not the logo mint').toContain(asPy(mint!));
  });
});

/**
 * WARM PAPER, ALWAYS LIGHT (the owner, 2026-10-05, option C of four). The site
 * followed a device set to dark into a dark green, which the owner read as the
 * site having turned greenish. It has no dark version now, and tells the
 * browser so, so a browser in dark mode draws its controls light as well. And
 * the paper still reads: each colour the page sets text in clears WCAG's
 * contrast for normal text (4.5:1) on the paper and on its panels, the body
 * text AAA (7:1), and the buttons' white on the teal too.
 */
describe('the site is warm paper, always light (the owner, 2026-10-05)', () => {
  it('has no dark version, and tells the browser it is light, on every page', async () => {
    expect(read('site/build.mjs')).not.toMatch(/prefers-color-scheme/);
    expect(read('site/hero.mjs')).not.toMatch(/prefers-color-scheme/);
    const pages = await renderedPages();
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      expect(page.html, page.file).toContain('<meta name="color-scheme" content="light" />');
      expect(page.html, page.file).toContain('<meta name="theme-color" content="#FAF9F5" />');
      expect(page.html, page.file).toMatch(/:root \{\s*color-scheme: light;/);
      expect(page.html, page.file).toContain('--bg: #FAF9F5;');
    }
  });

  it('sets its text in colours that read on the paper and on its panels', async () => {
    const css = (await renderedPages())[0]!.html;
    const token = (name: string): string => {
      const m = new RegExp(`--${name}: (#[0-9A-Fa-f]{6});`).exec(css);
      expect(m, `the page's :root no longer sets --${name}`).not.toBeNull();
      return m![1]!;
    };
    const luminance = (hex: string): number => {
      const [r, g, b] = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const contrast = (a: string, b: string): number => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    const [ink, muted, teal, bg, panel, field] = ['ink', 'muted', 'teal', 'bg', 'panel', 'field'].map(token);
    for (const [fg, on, least, what] of [
      [ink, bg, 7, 'the text on the paper'],
      [ink, panel, 7, 'the text on a panel'],
      [muted, bg, 4.5, 'the muted text on the paper'],
      [muted, panel, 4.5, 'the muted text on a panel'],
      [muted, field, 4.5, 'the muted text in a field'],
      [teal, bg, 4.5, 'a link on the paper'],
      [teal, panel, 4.5, 'a link on a panel'],
      ['#ffffff', teal, 4.5, "a button's white on the teal"],
    ] as const) {
      expect(contrast(fg!, on!), `${what}: ${fg} on ${on}`).toBeGreaterThanOrEqual(least);
    }
  });

  it('fades no text with opacity, so the colour a reader sees is a colour checked above (the UX sweep)', async () => {
    // The footer's version number, which testers are asked to quote, was the
    // muted colour at 70% (about 3:1), and the estimate's sizes that were not
    // counted were faded to 45% (about 1.9:1). Both are --muted now: a field
    // that counts for nothing is disabled rather than faded. An invisible
    // control (opacity 0, the pay switch's radios) is not text a reader sees.
    const css = (await renderedPages())[0]!.html;
    expect(css.match(/[^{}]*\{[^}]*opacity:\s*0?\.\d+[^}]*\}/g) ?? [], 'a rule fades its text').toEqual([]);
    expect(css).toContain('footer.site .build { font-size: 0.8rem; }');
  });
});

/**
 * A LEGAL PAGE THAT SAYS IT IS A DRAFT IS NOT PUBLISHED (workplan 0139 T2).
 *
 * `--public` already refuses a page with an unfilled placeholder. It did not
 * refuse one with every placeholder filled whose *Version* line still read
 * "draft for legal review — not yet published": an indexable page saying of
 * itself that it is not published. The build now refuses that too, naming the
 * file, and reads the version line only, outside HTML comments.
 *
 * `--public --check` refuses it as well. A check before a deploy runs
 * `--public --check` and reads its placeholder count; when that check passed a
 * site the build then refused, the deploy learnt it only after the app had
 * moved (the review of 0139 T2).
 *
 * Run against a COPY of `site/` with fixture legal files, in a child process:
 * the refusal lives where the build is run directly, and fixtures can say draft
 * where the real texts no longer do (final since the owner's final-text pull
 * request, 2026-10-05; the last case holds them to it). A copy also keeps these
 * builds out of the real `site/dist`.
 */
describe('a public build refuses a legal page whose version line says draft', () => {
  const SITE = HERE;
  let copy = '';
  const LEGAL_DOCS = [
    ['privacy.md', 'Privacy policy', 'Version'],
    ['privacy.nl.md', 'Privacyverklaring', 'Versie'],
    ['terms.md', 'Terms of service', 'Version'],
    ['terms.nl.md', 'Servicevoorwaarden', 'Versie'],
  ] as const;

  /** A legal page with every placeholder filled, and the given version line. */
  const page = (title: string, versionLine: string, body = 'Contact: support@ownpace.eu.') =>
    `<!-- a fixture -->\n\n# ${title}\n\n${versionLine}\n**Last updated:** 2026-09-28\n\n## 1. Who\n\n${body}\n`;

  /** Writes all four legal files final, except the overrides. */
  function legal(overrides: Partial<Record<(typeof LEGAL_DOCS)[number][0], string>> = {}) {
    for (const [file, title, label] of LEGAL_DOCS) {
      writeFileSync(join(copy, 'legal', file), overrides[file] ?? page(title, `**${label}:** 2.0`));
    }
  }

  function build(opts: { public: boolean; check?: boolean }) {
    rmSync(join(copy, 'dist'), { recursive: true, force: true });
    const args = [...(opts.public ? ['--public'] : []), ...(opts.check ? ['--check'] : [])];
    const r = spawnSync('node', [join(copy, 'build.mjs'), ...args], {
      cwd: copy,
      env: {
        ...process.env,
        OWNPACE_APP_URL: opts.public ? 'https://app.ownpace.eu' : 'https://app.ota.ownpace.eu',
      },
      encoding: 'utf8',
    });
    return {
      status: r.status,
      out: `${r.stdout}\n${r.stderr}`,
      wrote: existsSync(join(copy, 'dist', 'index.html')),
    };
  }

  /** The two counts `--check` prints, read as a caller before a deploy reads them. */
  const counts = (out: string) => ({
    placeholders: /^\[site\] \d+ pages across \d+ locales, (\d+) unfilled placeholder\(s\)$/m.exec(out)?.[1],
    draftLines: /^\[site\] (\d+) legal page\(s\) marked draft on their version line/m.exec(out)?.[1],
  });

  beforeAll(() => {
    copy = realpathSync(mkdtempSync(join(tmpdir(), 'site-public-')));
    cpSync(SITE, copy, {
      recursive: true,
      filter: (src) => !src.split(sep).includes('dist') && !src.split(sep).includes('node_modules'),
    });
  });
  afterAll(() => {
    if (copy) rmSync(copy, { recursive: true, force: true });
  });

  it('builds --public when every version line is final, so the refusal is a check and not a ban', () => {
    legal();
    const r = build({ public: true });
    expect(r.status, r.out).toBe(0);
    expect(r.wrote).toBe(true);
    expect(readFileSync(join(copy, 'dist', 'robots.txt'), 'utf8')).toContain('Allow: /');
  });

  it('refuses --public for a draft version line, naming that file and writing nothing', () => {
    legal({ 'terms.nl.md': page('Servicevoorwaarden', '**Versie:** 2.0 (concept)') });
    const r = build({ public: true });
    expect(r.status, 'the build published a page that says it is a draft').not.toBe(0);
    expect(r.wrote, 'the refused build still wrote dist/').toBe(false);
    expect(r.out).toContain('site/legal/terms.nl.md');
    expect(r.out).toContain('**Versie:** 2.0 (concept)');
    for (const other of ['privacy.md', 'privacy.nl.md', 'site/legal/terms.md:']) {
      expect(r.out, `the refusal names ${other}, whose version line is final`).not.toContain(
        other.includes('/') ? other : `site/legal/${other}`,
      );
    }
  });

  it.each([
    ['draft', 'privacy.md', 'Privacy policy', '**Version:** 2.0 (Draft for legal review)'],
    ['concept', 'privacy.md', 'Privacy policy', '**Version:** 2.0 CONCEPT'],
    ['not yet published', 'privacy.md', 'Privacy policy', '**Version:** 2.0 (not yet published)'],
    ['nog niet gepubliceerd', 'privacy.nl.md', 'Privacyverklaring', '**Versie:** 2.0 (Nog niet gepubliceerd)'],
    ['ontwerp', 'privacy.nl.md', 'Privacyverklaring', '**Versie:** 2.0 (Ontwerpversie)'],
    ['voorlopig', 'privacy.nl.md', 'Privacyverklaring', '**Versie:** 2.0, voorlopig'],
  ] as const)('refuses --public when the version line says "%s", in any case', (_word, file, title, line) => {
    legal({ [file]: page(title, line) });
    const r = build({ public: true });
    expect(r.status, r.out).not.toBe(0);
    expect(r.out).toContain(`site/legal/${file}`);
  });

  it('reads the version line only: the word elsewhere on the page is not a draft', () => {
    legal({
      'privacy.md': page('Privacy policy', '**Version:** 2.0', 'This is not a draft, and no concept.'),
    });
    const r = build({ public: true });
    expect(r.status, r.out).toBe(0);
  });

  it("reads it outside HTML comments: a briefing's old draft line above the final one is not the page's", () => {
    // The lawyer's briefing is an HTML comment at the top of each document, and
    // may quote an earlier version line. The build must read the page's own.
    const briefing = '<!--\n  History, for the lawyer:\n  **Version:** 9 (draft for legal review)\n-->\n\n';
    legal({ 'privacy.md': briefing + page('Privacy policy', '**Version:** 2.0') });
    const r = build({ public: true });
    expect(r.status, `the build read a version line inside a comment\n${r.out}`).toBe(0);
    expect(r.wrote).toBe(true);
  });

  it('and a final-looking line in a comment does not hide a draft version line above it', () => {
    const below = '\n<!--\n**Version:** 2.0\n-->\n';
    legal({ 'privacy.md': page('Privacy policy', '**Version:** 2.0 (draft)') + below });
    const r = build({ public: true });
    expect(r.status, r.out).not.toBe(0);
    expect(r.out).toContain('site/legal/privacy.md: **Version:** 2.0 (draft)');
  });

  it('refuses --public for a legal page with no version line, since it cannot be told from a draft', () => {
    legal({ 'terms.md': page('Terms of service', '**Applies to:** the service') });
    const r = build({ public: true });
    expect(r.status, r.out).not.toBe(0);
    expect(r.out).toContain('site/legal/terms.md');
  });

  it('refuses a legal page in SOURCE that is not in the nav, as the conditions may be (0139 T10)', () => {
    // The build renders pages outside PAGE_KEYS (the 404 page). A legal
    // document added to SOURCE and rendered that way is still refused: the
    // refusal reads SOURCE's legal/ entries, not the nav's.
    const file = join(copy, 'build.mjs');
    const original = readFileSync(file, 'utf8');
    const patched = original.replace(
      /export const SOURCE = \{\n {2}en: \{/,
      "export const SOURCE = {\n  en: { alpha: 'legal/alpha.md',",
    );
    expect(patched, 'the fixture no longer finds SOURCE in site/build.mjs').not.toBe(original);
    const alpha = join(copy, 'legal', 'alpha.md');
    const alphaOriginal = readFileSync(alpha, 'utf8');
    try {
      writeFileSync(file, patched);
      writeFileSync(alpha, page('Alpha conditions', '**Version:** 0.2 (draft for legal review)'));
      legal();
      const r = build({ public: true });
      expect(r.status, r.out).not.toBe(0);
      expect(r.out).toContain('site/legal/alpha.md: **Version:** 0.2 (draft for legal review)');
    } finally {
      writeFileSync(file, original);
      writeFileSync(alpha, alphaOriginal);
    }
  });

  it('still builds a test site from drafts, since that is what a test host is for', () => {
    legal({
      'privacy.md': page('Privacy policy', '**Version:** 2.0 (draft)'),
      'terms.nl.md': page('Servicevoorwaarden', '**Versie:** 2.0 (concept)'),
    });
    const r = build({ public: false });
    expect(r.status, r.out).toBe(0);
    expect(r.wrote).toBe(true);
    expect(readFileSync(join(copy, 'dist', 'robots.txt'), 'utf8')).toContain('Disallow: /');
  });

  it('--public --check refuses what --public refuses: it counts the draft lines and exits non-zero', () => {
    legal({ 'terms.md': page('Terms of service', '**Version:** 2.0 (draft for legal review)') });
    const r = build({ public: true, check: true });
    expect(r.status, `--public --check passed a site --public refuses\n${r.out}`).not.toBe(0);
    expect(r.wrote, '--check wrote dist/').toBe(false);
    // The placeholder count is still printed, in the shape a caller reads.
    expect(counts(r.out), r.out).toEqual({ placeholders: '0', draftLines: '1' });
    expect(r.out).toContain('site/legal/terms.md: **Version:** 2.0 (draft for legal review)');
  });

  it('--public --check passes with every version line final, and says 0', () => {
    legal();
    const r = build({ public: true, check: true });
    expect(r.status, r.out).toBe(0);
    expect(counts(r.out), r.out).toEqual({ placeholders: '0', draftLines: '0' });
    // The placeholder count stays the last line, where a caller is told to look.
    expect(r.out.trim().split('\n').at(-1)).toMatch(/unfilled placeholder\(s\)$/);
  });

  it('--check without --public counts the draft lines and passes, as a test build does', () => {
    legal({ 'privacy.nl.md': page('Privacyverklaring', '**Versie:** 2.0 (concept)') });
    const r = build({ public: false, check: true });
    expect(r.status, r.out).toBe(0);
    expect(counts(r.out).draftLines, r.out).toBe('1');
    expect(r.out).toContain('site/legal/privacy.nl.md');
  });

  it("publishes today's real texts: the owner's final-text pull request took the draft words off", () => {
    // Until 2026-10-05 --public refused every one of the four, as intended: they
    // said "not yet published". The owner's final-text pull request (workplan
    // 0139) dropped the words, so the real texts are what a public build now
    // writes, with nothing to fill and nothing marked draft. A text that says
    // draft again turns this red, before a deploy finds it.
    for (const [file] of LEGAL_DOCS) writeFileSync(join(copy, 'legal', file), read(`site/legal/${file}`));
    const r = build({ public: true });
    expect(r.status, r.out).toBe(0);
    expect(r.wrote).toBe(true);
    const check = build({ public: true, check: true });
    expect(check.status, check.out).toBe(0);
    expect(counts(check.out), check.out).toEqual({ placeholders: '0', draftLines: '0' });
  });
});

describe('the pricing page opens on yearly, and compares only prices on sale now (workplan 0152 T6 (e), D10)', () => {
  const pricing = async () =>
    (await renderedPages()).filter((p) => p.key === 'pricing').map((p) => ({ file: p.file, html: p.html }));

  it('opens on yearly, with a switch a keyboard and a screen reader can use', async () => {
    for (const { file, html } of await pricing()) {
      // A real radio group under a visible label: a fieldset, its legend, two labelled inputs.
      expect(html, `${file}: no labelled switch`).toMatch(/<fieldset class="pay-switch"><legend>[^<]+<\/legend>/);
      expect(html, `${file}: the page does not open on yearly`).toContain(
        '<input type="radio" name="pay" id="pay-year" value="year" checked /><label for="pay-year">',
      );
      expect(html).toMatch(/<input type="radio" name="pay" id="pay-month" value="month" \/><label for="pay-month">/);
      expect(html, `${file}: the switch sits inside a form, which the site's CSP refuses`).not.toMatch(/<form\b/);
    }
  });

  it('shows each paid tier a year as twelve months, with the year’s total in bold beside it, and its monthly price', async () => {
    const { TIERS, money } = (await import('./prices.mjs')) as unknown as {
      TIERS: Array<{ id: string; name: string; monthly: number; annual: number }>;
      money: (cents: number, locale?: string) => string;
    };
    const { COPY } = (await import('./copy.mjs')) as unknown as {
      COPY: Record<'en' | 'nl', { payYearTotal: (m: string) => string; payHalf: string }>;
    };
    for (const { file, html } of await pricing()) {
      const locale = file.startsWith('nl/') ? 'nl' : 'en';
      const cards = html.split(/<div class="tier(?: featured)?">/).slice(1);
      expect(cards).toHaveLength(TIERS.length);
      for (const [i, t] of TIERS.entries()) {
        const card = cards[i]!;
        if (t.monthly === 0) {
          expect(card, `${file}: Free has a yearly view`).not.toContain('when-year');
          continue;
        }
        const year = /<div class="when-year">([\s\S]*?)<\/div>\s*<div class="when-month">/.exec(card)?.[1];
        expect(year, `${file}: ${t.name} has no yearly view`).toBeDefined();
        // The per-month figure and the year's total, in the same card, never one without the other.
        expect(year, `${file}: ${t.name}'s year per month`).toContain(`<div class="price">${money(t.annual / 12, locale)} <span>`);
        expect(year, `${file}: ${t.name}'s yearly total is not beside it`).toContain(
          `<div class="price-year">${COPY[locale].payYearTotal(money(t.annual, locale))}</div>`,
        );
        expect(year).toContain(COPY[locale].payHalf);
        expect(card, `${file}: ${t.name}'s monthly price`).toContain(`<div class="price">${money(t.monthly, locale)} <span>`);
      }
    }
  });

  /**
   * NO PLAN IS DRAWN AS THE CHOSEN ONE (workplan 0189, small finding p; the
   * owner, 2026-12-28: *"Yearly, nothing pre-chosen"*). The page opened on
   * yearly, which D10 decided and which stays, and drew Small with a coloured
   * edge and the only filled button. The page itself says *"We do not steer
   * you either way."* So every card is drawn alike, and so is every card's
   * button.
   */
  it('draws no plan as the chosen one: every card and every card’s button has one shape (0189, small finding p)', async () => {
    const { TIERS } = (await import('./prices.mjs')) as unknown as { TIERS: Array<{ id: string }> };
    for (const { file, html } of await pricing()) {
      const cards = [...html.matchAll(/<div class="(tier(?: [^"]*)?)">/g)].map((m) => m[1]!);
      expect(cards, `${file}: a card is drawn apart from the others`).toEqual(TIERS.map(() => 'tier'));
      const buttons = [...html.matchAll(/<p class="start"><a class="([^"]+)"/g)].map((m) => m[1]!);
      expect(buttons).toHaveLength(TIERS.length);
      expect(new Set(buttons).size, `${file}: the cards' buttons differ: ${buttons.join(' | ')}`).toBe(1);
    }
  });

  it('strikes no price through and calls none a former price', async () => {
    for (const { file, html } of await pricing()) {
      expect(html, `${file} strikes a price through`).not.toMatch(/<s>|<s\s|<del\b|<strike\b|line-through/);
      expect(html, `${file} names a former price`).not.toMatch(/\bwas €|\bnow only\b|\bvoorheen\b|\bnu slechts\b|van €\d[^<]*voor €/i);
      expect(html, `${file} counts down`).not.toMatch(/limited time|for a limited|tijdelijk|alleen vandaag|only today/i);
    }
  });
});

describe('the pricing page asks its rules as questions (workplan 0152 T6 (b))', () => {
  it('puts every rule under its heading in a question, answered word for word by its paragraph, in both languages', async () => {
    const { COPY } = (await import('./copy.mjs')) as unknown as {
      COPY: Record<'en' | 'nl', { pricingRules: { heading: string; questions: Array<[string, string]> } }>;
    };
    const pages = await renderedPages();
    for (const [locale, file, source] of [
      ['en', 'pricing.html', 'site/pages/en/pricing.md'],
      ['nl', 'nl/prijzen.html', 'site/pages/nl/prijzen.md'],
    ] as const) {
      const { heading, questions } = COPY[locale].pricingRules;
      // The leads in the source, in order: every bold-led paragraph under the heading.
      const md = read(source);
      const section = md.slice(md.indexOf(`## ${heading}`), md.indexOf('\n## ', md.indexOf(`## ${heading}`) + 1));
      const leads = [...section.matchAll(/^\*\*([^*]+)\*\*/gm)].map((m) => m[1]!);
      expect(leads.length, `${source}: the rules under "${heading}" are gone`).toBeGreaterThan(8);
      const html = pages.find((p) => p.file === file)!.html;
      const asked = [...html.matchAll(/<details class="qa"><summary>([^<]+)<\/summary><p><strong>([^<]+)<\/strong>/g)].map(
        (m) => ({ question: m[1]!, lead: m[2]! }),
      );
      expect(asked.map((a) => a.lead), `${file}: not every rule became a question, in order`).toEqual(leads);
      expect(asked.map((a) => [a.lead, a.question])).toEqual(questions);
      // A question is a question.
      for (const a of asked) expect(a.question, `${file}: "${a.question}"`).toMatch(/\?$/);
    }
  });

  it('keeps the exception to "finishing lowers your bill" within three answers of it', async () => {
    const html = (await renderedPages()).find((p) => p.file === 'pricing.html')!.html;
    const answers = [...html.matchAll(/<details class="qa">[\s\S]*?<\/details>/g)].map((m) => m[0]);
    const finishing = answers.findIndex((a) => a.includes('Finishing lowers your bill'));
    const unless = answers.findIndex((a) => a.includes('Unless you ask us to keep copying'));
    expect(finishing).toBeGreaterThan(-1);
    expect(unless - finishing, 'the exception drifted away from the answer it qualifies').toBeGreaterThan(0);
    expect(unless - finishing).toBeLessThan(4);
  });
});

/**
 * ONE NAME FOR THE COUNT BEFORE A MIGRATION (the owner, 2026-10-18).
 *
 * The site promised "the free preflight" and "de gratis voorcontrole"; the app
 * never says either. Its screen says the count happens *when you review the
 * migration*, *wanneer u de migratie controleert* (`strings/connect.ts`), and
 * the in-app guide said "at the preflight". A visitor who looks for the
 * preflight in the app finds nothing by that name. So the site and the guides
 * say the app's words, and neither old name reaches a visitor.
 *
 * NOT the legal texts: privacy §4.3 still says preflight, and changes only with
 * the next legal version (`site/legal/README.md`). Code names and comments,
 * which a visitor does not read, keep theirs.
 */
describe('the count before a migration has the app’s name (the owner, 2026-10-18)', () => {
  const OLD_NAMES = /preflight|voorcontrole/i;
  const LEGAL = ['privacy', 'terms', 'alpha'];
  /** What a visitor reads: the page without its scripts, styles and tags. */
  const visible = (html: string): string =>
    withoutComments(withoutElements(withoutElements(html, 'script'), 'style')).replace(/<[^>]+>/g, ' ');

  it('says neither old name on any page but the legal texts', async () => {
    const pages = (await renderedPages()).filter((p) => !LEGAL.includes(p.key));
    expect(pages.map((p) => p.key), 'the vacuity check: the pricing page is among the pages read').toContain('pricing');
    for (const p of pages) {
      expect(visible(p.html).match(OLD_NAMES)?.[0], `${p.file} says ${visible(p.html).match(OLD_NAMES)?.[0]}`).toBeUndefined();
    }
    // The app's own phrase for the same step.
    const app = read('apps/web/src/i18n/strings/connect.ts');
    expect(app, 'the app no longer names the count by its review').toContain('when you review the migration');
    expect(app, 'the app no longer names the count by its review').toContain('wanneer u de migratie controleert');
  });

  it('says neither in the app’s guides, which the app shows as they are', () => {
    for (const locale of ['en', 'nl']) {
      const guides = readdirSync(join(REPO, 'docs/guides', locale)).filter((f) => f.endsWith('.md'));
      expect(guides.length).toBeGreaterThan(0);
      for (const guide of guides) {
        const said = read(`docs/guides/${locale}/${guide}`).match(OLD_NAMES)?.[0];
        expect(said, `docs/guides/${locale}/${guide} says ${said}`).toBeUndefined();
      }
    }
  });
});

/**
 * THE HOME PAGE SAYS HOW IT GOES FOR A FAMILY MEMBER (workplan 0176 D17 (b);
 * the owner, 2026-11-26: a short block on the home page, with step A).
 *
 * A member who migrates for a family member reads the home page before they
 * make a link, and the family member then reads the link page. So the block
 * says who does what, in four cards, and only what a person's two pages do
 * once step A is merged:
 *
 *  - never *one link*: until step C a person gives permission on one link and
 *    follows the copying on another;
 *  - never the member's name on that page: step B gives the sender a name;
 *  - no picture: the site shows no screen of a person's pages yet.
 *
 * It stands once on each home page, after the app's page for a person and
 * before Where to, in the home page's own form: a heading, one paragraph and
 * cards. What the family member does is said with *kopiëren*, as their own
 * pages say it (D1); what the member does keeps *migreren*.
 */
describe('the home page says how it goes for a family member (workplan 0176 D17 (b))', () => {
  type ForFamily = { title: string; lede: string; cards: ReadonlyArray<readonly [string, string]> };
  type Words = { forFamily: ForFamily; appScreen: { caption: string }; whereTitle: string };
  const LOCALES = ['en', 'nl'] as const;

  const copy = async (): Promise<Record<(typeof LOCALES)[number], Words>> =>
    ((await import('./copy.mjs')) as unknown as { COPY: Record<(typeof LOCALES)[number], Words> }).COPY;

  /** The home page of a language, as the build renders it. */
  const homeOf = async (locale: string): Promise<Page> => {
    const home = (await renderedPages()).find((p) => p.locale === locale && p.key === 'home');
    expect(home, `no home page in ${locale}`).toBeDefined();
    return home!;
  };

  /** The block as the page draws it: from its heading up to Where to's. */
  const blockOf = (html: string, c: Words): string => {
    const at = html.indexOf(`<h2>${c.forFamily.title}</h2>`);
    expect(at, `the home page has no heading “${c.forFamily.title}”`).toBeGreaterThan(-1);
    return html.slice(at, html.indexOf(`<h2>${c.whereTitle}</h2>`, at));
  };

  /** What a visitor reads of it: no tags, one space between words. */
  const said = (block: string): string => block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  it('stands once, after the app’s page and before Where to, as a heading, one paragraph and four cards', async () => {
    const COPY = await copy();
    for (const locale of LOCALES) {
      const c = COPY[locale];
      expect(c.forFamily, `site/copy.mjs has no forFamily in ${locale}`).toBeDefined();
      const { html, file } = await homeOf(locale);
      const heading = `<h2>${c.forFamily.title}</h2>`;
      expect(html.split(heading).length - 1, `${file} shows the block more or less than once`).toBe(1);

      const at = html.indexOf(heading);
      const app = html.indexOf(`<figcaption>${c.appScreen.caption}</figcaption>`);
      expect(app, `${file}: the app's page is gone`).toBeGreaterThan(-1);
      expect(app, `${file}: the block comes before the app's page`).toBeLessThan(at);
      expect(html.indexOf(`<h2>${c.whereTitle}</h2>`), `${file}: the block comes after Where to`).toBeGreaterThan(at);

      const block = blockOf(html, c);
      expect(block).toContain(`<p>${c.forFamily.lede}</p>`);
      expect(c.forFamily.cards).toHaveLength(4);
      expect(block.match(/<div class="card">/g) ?? []).toHaveLength(4);
      for (const [title, words] of c.forFamily.cards) {
        expect(block).toContain(`<div class="card"><h3>${title}</h3><p>${words}</p></div>`);
      }
    }
    expect(COPY.nl.forFamily.lede).not.toBe(COPY.en.forFamily.lede);
  });

  it('says who does what: the member tells first and sends the link, the family member gives permission, follows and stops', async () => {
    const COPY = await copy();
    const WHO_DOES_WHAT = {
      en: [
        /tell them first/i,
        /make a link for that person/,
        /We never send it\./,
        /type their own password, on their own page/,
        /you never see it/,
        /the same link is their own page/,
        /how far the copying is, and nothing from their account/,
        /stop the copying there/,
      ],
      nl: [
        /vertelt het eerst zelf/i,
        /maakt u een link voor die persoon/,
        /Wij sturen hem nooit\./,
        /typt zelf het wachtwoord, op de eigen pagina/,
        /u ziet het nooit/,
        /dezelfde link de eigen pagina/,
        /hoe ver het kopiëren is, en niets uit het account/,
        /het kopiëren ook stoppen/,
      ],
    } as const;
    for (const locale of LOCALES) {
      const { html } = await homeOf(locale);
      const text = said(blockOf(html, COPY[locale]));
      for (const fact of WHO_DOES_WHAT[locale]) expect(text, `${locale}: the block no longer says ${fact}`).toMatch(fact);
    }
  });

  it('promises nothing that is not built: not the member by name, and no picture', async () => {
    const COPY = await copy();
    for (const locale of LOCALES) {
      const { html, file } = await homeOf(locale);
      const block = blockOf(html, COPY[locale]);
      const text = said(block);
      // Step C made it one link (workplan 0176 T4). Until then this block might not say so, and this
      // test held it to that. Now it says that the same link is their own page.
      expect(text, `${file} no longer says that it is the same link`).toMatch(/\b(the same|dezelfde) link\b/i);
      // Step B gives the sender a name. Until then the link page shows the member's address.
      expect(text.match(/\b(your name|by name|uw naam|bij naam|met naam)\b/i)?.[0], `${file} promises a name`).toBeUndefined();
      // No screen of a person's pages is photographed for the site yet.
      expect(block.match(/<(img|picture|figure|svg)\b/)?.[0], `${file} shows a picture in the block`).toBeUndefined();
    }
  });

  it('says kopiëren of what the family member sees, and keeps migreren for the member', async () => {
    const COPY = await copy();
    const { forFamily } = COPY.nl;
    // The heading and the paragraph are about the member, who migrates.
    expect(`${forFamily.title} ${forFamily.lede}`).toMatch(/migre/i);
    // The two cards about the family member are theirs, and say what their pages say.
    const theirs = forFamily.cards.slice(2).map(([title, words]) => `${title} ${words}`).join(' ');
    expect(theirs.match(/\S*migr\S*/gi) ?? [], 'a card about the family member says a form of migreren').toEqual([]);
    expect(theirs).toMatch(/kopiëren/);
  });
});
