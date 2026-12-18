// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SITEMAP AND STRUCTURED DATA (ADR-0029; the owner, 2026-12-06: *"Add
 * `sitemap.xml` and structured data in alpha.31, right after the pricing
 * change? Yes."*).
 *
 * ADR-0029 made the site server-rendered and gave it `llms.txt` and a
 * `robots.txt` that welcomes assistants. What it lacked were the two things a
 * search engine reads before a page: a list of the pages, and what a page is
 * about as data. Both are built from what the build already holds, so neither
 * can say something the pages do not:
 *
 *  1. **`sitemap.xml` lists the pages `llms.txt` lists, and no other.** Every
 *     page the build writes with an address of its own, in both languages,
 *     less `UNLISTED`'s (the Alpha's conditions and guide, which no page a
 *     visitor reaches links). Each address is absolute on the site's own
 *     origin, and each `<url>` names the page in each language and
 *     `x-default`, as the page's own hreflang links do. No `lastmod`: the
 *     build has no true date for a page, and a made-up one is worse than none.
 *  2. **The public `robots.txt` names it.** A test build's disallows
 *     everything and names nothing.
 *  3. **The home page says who runs the site, and the pricing page what it
 *     sells, as JSON-LD in the page's language.** The pricing page's offers are
 *     `TIERS` (`prices.mjs`), never typed twice: EUR, VAT included, monthly and
 *     yearly as the cards show them, and no price the page does not show.
 *     Nothing past Large, which is *contact us*.
 *  4. **Nothing personal.** No person, no postal address, no tracking: the
 *     only address in the data is the support mailbox the footer shows, and
 *     every link is on the site's own origin.
 *  5. **A JSON-LD block is the only script a page carries, and it runs
 *     nothing.** See the last describe for the reading of the CSP.
 */

import { describe, it, expect } from 'vitest';

// The same guard-rail as site.unit.test.ts: prices.mjs refuses to resolve
// APP_URL without being told which app this build is for.
process.env.OWNPACE_APP_URL ??= 'https://app.ota.ownpace.eu';

interface Page {
  readonly locale: 'en' | 'nl';
  readonly key: string;
  readonly file: string;
  readonly address: string | null;
  readonly html: string;
}

interface Tier {
  readonly id: string;
  readonly monthly: number;
  readonly annual: number;
}

type Json = { readonly [k: string]: unknown };

async function site() {
  const build = (await import('./build.mjs')) as unknown as {
    rendered: Page[];
    sitemap: string;
    llms: string;
    robotsTxt: (isPublic: boolean) => string;
    build: (o: { alpha: boolean }) => { rendered: Page[]; sitemap: string };
    UNLISTED: readonly string[];
  };
  const prices = (await import('./prices.mjs')) as unknown as {
    TIERS: Tier[];
    SUPPORT_EMAIL: string;
    money: (cents: number, locale?: string) => string;
    freeTier: (t: Tier) => boolean;
  };
  const copy = (await import('./copy.mjs')) as unknown as {
    LOCALES: Array<'en' | 'nl'>;
    DEFAULT_LOCALE: 'en';
    COPY: Record<'en' | 'nl', { tierName: Record<string, string>; tierFree: string; vatIncluded: string }>;
  };
  const { PUBLIC_SITE_URL } = (await import('./security-txt.mjs')) as unknown as { PUBLIC_SITE_URL: string };
  return { ...build, ...prices, ...copy, PUBLIC_SITE_URL };
}

/** The `<url>` entries of a sitemap: each `<loc>` and its alternates by hreflang. */
function urlsOf(xml: string): Array<{ loc: string; alternates: Record<string, string> }> {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, body]) => ({
    loc: /<loc>([^<]*)<\/loc>/.exec(body!)![1]!,
    alternates: Object.fromEntries(
      [...body!.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g)].map(([, l, h]) => [l!, h!]),
    ),
  }));
}

/** Every `<script …>…</script>` a page carries, its opening tag's attributes and its body. */
const scriptsOf = (html: string) => elementsOf(html, 'script').map(({ attrs, body }) => ({ attrs, body }));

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

/** A page's JSON-LD, parsed, flattened out of `@graph`. */
function dataOf(html: string): Json[] {
  return scriptsOf(html)
    .filter((s) => s.attrs === ' type="application/ld+json"')
    .flatMap((s) => {
      const doc = JSON.parse(s.body) as Json;
      expect(doc['@context']).toBe('https://schema.org');
      return Array.isArray(doc['@graph']) ? (doc['@graph'] as Json[]) : [doc];
    });
}

/** What a visitor reads: the page without its scripts and tags. */
const seen = (html: string) =>
  withoutElements(html, 'script')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

/**
 * An attribute value as a reader gets it: `&amp;`, `&quot;` and `&#39;` decoded in one pass, so a
 * written `&amp;quot;` reads `&quot;`, not `"` (decoding `&amp;` first would decode it twice).
 */
const ENTITIES: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&#39;': "'" };
const unescaped = (value: string) => value.replace(/&amp;|&quot;|&#39;/g, (entity) => ENTITIES[entity] ?? entity);

/** Every string anywhere in a JSON value. */
const stringsIn = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(stringsIn) : v && typeof v === 'object' ? Object.values(v).flatMap(stringsIn) : [];

/** Every object anywhere in a JSON value. */
const objectsIn = (v: unknown): Json[] =>
  Array.isArray(v) ? v.flatMap(objectsIn) : v && typeof v === 'object' ? [v as Json, ...Object.values(v).flatMap(objectsIn)] : [];

describe('sitemap.xml', () => {
  it('is an XML document in the sitemap namespace, with the xhtml namespace for its alternates', async () => {
    const { sitemap } = await site();
    expect(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true);
    expect(sitemap).toContain(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    );
    expect(sitemap.trimEnd().endsWith('</urlset>')).toBe(true);
    // Every element closes, in order: the whole document is <url> blocks of a
    // <loc> and its <xhtml:link/>s, and nothing else (the browser parses the
    // written file as XML in test/ui/site.ui.test.ts).
    const inner = sitemap.slice(sitemap.indexOf('>', sitemap.indexOf('<urlset')) + 1, sitemap.lastIndexOf('</urlset>'));
    expect(inner.replace(/<url>\s*<loc>[^<&]*<\/loc>(\s*<xhtml:link rel="alternate" hreflang="[a-z-]+" href="[^"<&]*" \/>)+\s*<\/url>/g, '').trim()).toBe('');
    expect(sitemap, 'a lastmod the build has no true date for').not.toMatch(/lastmod|changefreq|priority/);
  });

  it('lists every page the build writes with an address, less the unlisted ones, in both languages, and nothing else', async () => {
    const { rendered, sitemap, UNLISTED, PUBLIC_SITE_URL } = await site();
    const listed = urlsOf(sitemap).map((u) => u.loc);
    const expected = rendered.filter((p) => p.address && !UNLISTED.includes(p.key)).map((p) => p.address!);
    expect([...listed].sort()).toEqual([...expected].sort());
    expect(new Set(listed).size, 'a page listed twice').toBe(listed.length);
    for (const loc of listed) expect(loc.startsWith(`${PUBLIC_SITE_URL}/`), loc).toBe(true);
    // The home page in both languages, the pricing page in both, and no 404 and no Alpha conditions.
    expect(listed).toEqual(expect.arrayContaining([`${PUBLIC_SITE_URL}/`, `${PUBLIC_SITE_URL}/nl/`, `${PUBLIC_SITE_URL}/pricing.html`, `${PUBLIC_SITE_URL}/nl/prijzen.html`]));
    expect(listed.filter((l) => /404|alpha/.test(l))).toEqual([]);
  });

  it('is the list llms.txt gives, page for page', async () => {
    const { sitemap, llms, PUBLIC_SITE_URL } = await site();
    // The site's own pages; the maintained documentation it lists after them is on GitHub.
    const inLlms = [...llms.matchAll(/^- \[[^\]]*\]\(([^)]+)\)/gm)].map((m) => m[1]!).filter((u) => u.startsWith(`${PUBLIC_SITE_URL}/`));
    expect(inLlms.length).toBeGreaterThan(0);
    expect(urlsOf(sitemap).map((u) => u.loc).sort()).toEqual(inLlms.sort());
  });

  it('pairs each page with itself in the other language and x-default, as the page’s own hreflang links do', async () => {
    const { rendered, sitemap, LOCALES } = await site();
    for (const { loc, alternates } of urlsOf(sitemap)) {
      const page = rendered.find((p) => p.address === loc)!;
      expect(Object.keys(alternates).sort()).toEqual([...LOCALES, 'x-default'].sort());
      for (const [lang, href] of Object.entries(alternates)) {
        expect(page.html, `${page.file}: the sitemap says ${lang} is ${href}, the page does not`).toContain(
          `<link rel="alternate" hreflang="${lang}" href="${href}" />`,
        );
        // The other language's page is listed too, with the same alternates.
        expect(urlsOf(sitemap).find((u) => u.loc === href)?.alternates, `${href} is not listed`).toEqual(alternates);
      }
      expect(alternates[page.locale]).toBe(loc);
    }
  });

  it('is the same list in an Alpha build: its guide and its gift page are not offered either', async () => {
    const { build, sitemap } = await site();
    expect(build({ alpha: true }).sitemap).toBe(sitemap);
  });
});

describe('robots.txt names the sitemap', () => {
  it('on the public site, by its absolute address; a test build disallows everything and names nothing', async () => {
    const { robotsTxt, PUBLIC_SITE_URL } = await site();
    expect(robotsTxt(true)).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${PUBLIC_SITE_URL}/sitemap.xml\n`);
    expect(robotsTxt(false)).toBe('User-agent: *\nDisallow: /\n');
  });
});

describe('structured data (JSON-LD)', () => {
  it('says who runs the site and what the site is on each home page, in its language', async () => {
    const { rendered, LOCALES, PUBLIC_SITE_URL } = await site();
    for (const locale of LOCALES) {
      const home = rendered.find((p) => p.locale === locale && p.key === 'home' && p.address)!;
      const data = dataOf(home.html);
      const org = data.find((d) => d['@type'] === 'Organization')!;
      const web = data.find((d) => d['@type'] === 'WebSite')!;
      expect(org, `${home.file} says no Organization`).toBeDefined();
      expect(web, `${home.file} says no WebSite`).toBeDefined();
      expect(org.name).toBe('Ownpace');
      expect(org['@id']).toBe(`${PUBLIC_SITE_URL}/#organization`);
      expect(web.url).toBe(home.address);
      expect(web.inLanguage).toBe(locale);
      expect(web.publisher).toEqual({ '@id': `${PUBLIC_SITE_URL}/#organization` });
      // The description is the page's own, in its language.
      const description = /<meta name="description" content="([^"]*)"/.exec(home.html)![1]!;
      expect(web.description).toBe(unescaped(description));
    }
  });

  it('gives the pricing page the four plans as offers, from TIERS, in EUR with VAT included, monthly and yearly', async () => {
    const { rendered, LOCALES, TIERS, COPY, freeTier } = await site();
    for (const locale of LOCALES) {
      const page = rendered.find((p) => p.locale === locale && p.key === 'pricing')!;
      const service = dataOf(page.html).find((d) => d['@type'] === 'Service')!;
      expect(service, `${page.file} says no Service`).toBeDefined();
      expect(service.inLanguage).toBe(locale);
      const offers = service.offers as Json[];
      expect(offers.map((o) => o.name), 'the plans, in order, in the page’s language').toEqual(TIERS.map((t) => COPY[locale].tierName[t.id]));
      TIERS.forEach((t, i) => {
        const offer = offers[i]!;
        expect(offer['@type']).toBe('Offer');
        expect(offer.url).toBe(page.address);
        expect(offer.priceCurrency).toBe('EUR');
        if (freeTier(t)) {
          expect(offer.price, `${t.id} is free`).toBe('0');
          expect(offer.priceSpecification).toBeUndefined();
          return;
        }
        expect(offer.price, `${t.id}: a paid plan's prices are in its priceSpecification`).toBeUndefined();
        expect(offer.priceSpecification).toEqual([
          {
            '@type': 'UnitPriceSpecification',
            price: (t.monthly / 100).toFixed(2),
            priceCurrency: 'EUR',
            valueAddedTaxIncluded: true,
            referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' },
          },
          {
            '@type': 'UnitPriceSpecification',
            price: (t.annual / 100).toFixed(2),
            priceCurrency: 'EUR',
            valueAddedTaxIncluded: true,
            referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'ANN' },
          },
        ]);
      });
    }
  });

  it('names no price the page does not show, and nothing past Large', async () => {
    const { rendered, LOCALES, TIERS, COPY, money } = await site();
    for (const locale of LOCALES) {
      const page = rendered.find((p) => p.locale === locale && p.key === 'pricing')!;
      const words = seen(page.html);
      expect(words, `${page.file} does not say prices include VAT`).toContain(COPY[locale].vatIncluded);
      const prices = objectsIn(dataOf(page.html)).filter((o) => 'price' in o).map((o) => String(o.price));
      expect(prices.length).toBeGreaterThan(0);
      for (const price of prices) {
        const cents = Math.round(Number(price) * 100);
        if (cents === 0) expect(words, `${page.file} says no "${COPY[locale].tierFree}"`).toContain(COPY[locale].tierFree);
        else expect(words, `${page.file}: the data says ${price}, the page shows no ${money(cents, locale)}`).toContain(money(cents, locale));
      }
      // Every price is one of TIERS' own: none for the case past Large.
      const own = new Set(TIERS.flatMap((t) => [t.monthly, t.annual]));
      for (const price of prices) expect(own.has(Math.round(Number(price) * 100)), price).toBe(true);
      expect((dataOf(page.html).find((d) => d['@type'] === 'Service')!.offers as Json[]).length).toBe(TIERS.length);
    }
  });

  it('is on the home and pricing pages only', async () => {
    const { rendered } = await site();
    for (const page of rendered) {
      const has = dataOf(page.html).length > 0;
      expect(has, page.file).toBe(Boolean(page.address) && (page.key === 'home' || page.key === 'pricing'));
    }
  });

  it('names nothing personal: no person, no postal address, no link off the site’s origin, one mailbox', async () => {
    const { rendered, SUPPORT_EMAIL, PUBLIC_SITE_URL } = await site();
    for (const page of rendered) {
      const data = dataOf(page.html);
      const types = objectsIn(data).map((o) => o['@type']).filter(Boolean);
      expect(types.filter((t) => t === 'Person' || t === 'PostalAddress' || t === 'Place'), page.file).toEqual([]);
      for (const o of objectsIn(data)) {
        for (const k of ['address', 'founder', 'employee', 'member', 'telephone', 'sameAs', 'legalName', 'taxID', 'vatID']) {
          expect(k in o, `${page.file}: ${k}`).toBe(false);
        }
      }
      for (const s of stringsIn(data)) {
        if (/^https?:\/\//.test(s)) expect(s === 'https://schema.org' || s.startsWith(`${PUBLIC_SITE_URL}/`), `${page.file}: ${s}`).toBe(true);
        if (s.includes('@') && !s.startsWith('@')) expect(s, page.file).toBe(SUPPORT_EMAIL);
      }
    }
  });
});

/**
 * THE ONLY SCRIPT ELEMENT IS A DATA BLOCK, AND THE CSP STAYS AS IT IS.
 *
 * The site is served with `default-src 'none'` and no `script-src`
 * (`deploy/compose/www-nginx.conf`, held by `www-nginx.unit.test.ts`): no
 * script runs. A `<script type="application/ld+json">` does not ask it to.
 * HTML's *prepare the script element* stops at the type, before any fetch or
 * policy check, for a type that is not a JavaScript MIME type, `module` or
 * `importmap`: the element is a DATA BLOCK, which the browser never executes
 * and so never puts to `script-src`. So the policy needs no exception for it,
 * and none is made.
 *
 * What has to hold instead is that a block stays a data block: its type
 * exactly `application/ld+json` and nothing else on the tag (no `src`, no
 * event handler), and a body that is JSON whose every `<` is escaped, so no
 * text in it can close the element early and start markup or a script of
 * its own. Asked of every page of both builds.
 */
describe('a JSON-LD block is the only script a page carries, and it runs nothing', () => {
  it('every <script> is exactly type="application/ld+json", parses as JSON, and holds no "<"', async () => {
    const { rendered, build } = await site();
    for (const page of [...rendered, ...build({ alpha: true }).rendered]) {
      for (const s of scriptsOf(page.html)) {
        expect(s.attrs, `${page.file} carries a script that is not a data block`).toBe(' type="application/ld+json"');
        expect(s.body, `${page.file}: a "<" in a data block could end it`).not.toContain('<');
        expect(() => JSON.parse(s.body), page.file).not.toThrow();
      }
      // Counted apart from the pairs above, so an unclosed or odd tag is not skipped.
      expect((page.html.match(/<script\b/gi) ?? []).length, page.file).toBe(scriptsOf(page.html).length);
      expect(page.html, `${page.file} has an event handler`).not.toMatch(/\son[a-z]+\s*=/i);
    }
  });
});
