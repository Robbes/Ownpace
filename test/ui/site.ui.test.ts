// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The public site, in a real browser.
 *
 * WHY THIS EXISTS AND WHY IT IS HERE. `site/site.unit.test.ts` checks the
 * generator's OUTPUT as text — prices against ADR-0014, locale parity, nothing
 * unrendered. None of that would have caught the defect this suite's sibling
 * exists for: `managed-ui.ui.test.ts` was written after a UI shipped completely
 * unstyled in BOTH editions, past a packaging test asserting `<!doctype html>`
 * and an e2e smoke asserting the screens boot — both true of a blank page.
 *
 * The public site is the surface where that failure would be worst, because
 * the reader is a stranger who does not know it is supposed to look like
 * anything. So the same discipline: load it in Chromium and check the things a
 * person would notice.
 *
 * NOT COVERED, and named rather than implied: whether the pages read well,
 * whether the Dutch is good Dutch, and whether the design is any good. Those
 * need a person, and the record of a person looking is in workplan 0091 T2.
 *
 * NOTE ON SCOPE: this serves `site/dist` from a throwaway HTTP server rather
 * than through nginx, because the pages use absolute asset paths (`/brand/…`)
 * which `file://` cannot resolve. It therefore proves the HTML and the CSS —
 * NOT `deploy/compose/www-nginx.conf`, whose headers and caching are still
 * unverified by anything.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer, type Server } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import type * as Axe from 'axe-core';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = join(REPO, 'site', 'dist');

/** Same convention as `managed-ui.ui.test.ts`: the image's browser, or the one on PATH. */
const EXPLICIT_CHROMIUM = process.env.E2E_CHROMIUM ?? '/opt/pw-browsers/chromium';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};

let browser: Browser;
let server: Server;
let base: string;

/**
 * A throwaway server: a page `pages` holds, by its path, or else a file of
 * `site/dist`. The site build serves from `dist` alone; the Alpha build below
 * serves its pages from memory, with the assets the site build wrote.
 */
async function serve(
  pages: ReadonlyMap<string, string> = new Map(),
  headers: Readonly<Record<string, string>> = {},
): Promise<{ server: Server; origin: string }> {
  const server = createServer((req, res) => {
    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
    const path = (req.url ?? '/').split('?')[0]!;
    const wanted = path.endsWith('/') ? `${path}index.html` : path;
    const page = pages.get(wanted);
    if (page !== undefined) {
      res.writeHead(200, { 'content-type': TYPES['.html']! });
      res.end(page);
      return;
    }
    const file = join(DIST, wanted);
    if (!file.startsWith(DIST) || !existsSync(file)) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address();
  return { server, origin: `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}` };
}

beforeAll(async () => {
  // Build first: a stale dist would let this suite pass against a site nobody
  // is shipping, which is the same class of lie it exists to prevent.
  // OWNPACE_APP_URL has no default and the build refuses without it, so that
  // a site cannot be produced without saying which app its call to action
  // points at. A test build says so explicitly rather than inheriting whatever
  // the runner happens to have exported, and so does its stage: this is the
  // build of every deployment that is not the Alpha, which has its own
  // describe below (0152 T1 (a)).
  execFileSync('node', [join(REPO, 'site', 'build.mjs')], {
    stdio: 'pipe',
    env: { ...process.env, OWNPACE_APP_URL: 'https://app.ota.ownpace.eu', OWNPACE_STAGE: '' },
  });
  expect(existsSync(join(DIST, 'index.html')), 'site/build.mjs produced no index.html').toBe(true);

  ({ server, origin: base } = await serve());

  browser = await chromium.launch({
    ...(existsSync(EXPLICIT_CHROMIUM) ? { executablePath: EXPLICIT_CHROMIUM } : {}),
  });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await new Promise<void>((r) => server?.close(() => r()));
});

async function open(path: string, width = 1200, origin = base): Promise<{ page: Page; failed: string[] }> {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const failed: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(`${origin}${path}`, { waitUntil: 'networkidle' });
  return { page, failed };
}

describe('the public site renders', () => {
  it('IS STYLED — the defect that reached production, on the page a stranger sees', async () => {
    const { page } = await open('/');
    // Not "a stylesheet exists" but "the layout actually happened": an
    // unstyled page has no constrained content column and no button padding.
    const measured = await page.evaluate(() => {
      const wrap = document.querySelector('.wrap') as HTMLElement | null;
      const btn = document.querySelector('.btn-primary') as HTMLElement | null;
      const cs = btn ? getComputedStyle(btn) : null;
      return {
        wrapWidth: wrap?.getBoundingClientRect().width ?? 0,
        btnPadding: cs ? parseFloat(cs.paddingLeft) : 0,
        btnRadius: cs ? parseFloat(cs.borderTopLeftRadius) : 0,
      };
    });
    expect(measured.wrapWidth, 'the content column is unconstrained — CSS did not apply').toBeLessThan(1200);
    expect(measured.btnPadding, 'the call to action has no padding — CSS did not apply').toBeGreaterThan(8);
    expect(measured.btnRadius, 'the call to action has square corners — CSS did not apply').toBeGreaterThan(2);
    await page.close();
  }, 60_000);

  it('loads every asset it asks for, on every page', async () => {
    for (const path of ['/', '/pricing.html', '/privacy.html', '/nl/', '/nl/prijzen.html']) {
      const { page, failed } = await open(path);
      const brokenImages = await page.evaluate(() =>
        [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src),
      );
      expect(failed, `${path} requested something that 4xx'd`).toEqual([]);
      expect(brokenImages, `${path} has a broken image`).toEqual([]);
      await page.close();
    }
  }, 90_000);

  it('does not scroll sideways on a phone', async () => {
    for (const path of ['/', '/pricing.html', '/privacy.html', '/nl/privacy.html', '/accessibility.html', '/nl/toegankelijkheid.html', '/known-limitations.html', '/nl/bekende-beperkingen.html', '/about.html', '/nl/over-ownpace.html']) {
      const { page } = await open(path, 390);
      const overflows = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflows, `${path} scrolls horizontally at 390px`).toBe(false);
      // Nor does a table inside it (the UX sweep): privacy's tables cut their
      // last column mid-word, scrollable only by a swipe nobody was told about.
      // On a phone the rows stack instead, each cell under its column's name.
      const tables = await page.$$eval('.scroll', (all) =>
        all.map((s) => ({ wide: s.scrollWidth > s.clientWidth + 1, label: getComputedStyle(s.querySelector('td')!, '::before').content })),
      );
      if (path.includes('privacy')) expect(tables.length, `${path} has no table to measure`).toBeGreaterThan(1);
      for (const t of tables) {
        expect(t.wide, `${path}: a table is wider than a 390 pixel screen`).toBe(false);
        expect(t.label, `${path}: a stacked cell does not say its column`).not.toMatch(/^(none|normal)$/);
      }
      await page.close();
    }
    // The narrowest phone the reflow rule asks for: a long Dutch word
    // ("verwerkingsverantwoordelijke") breaks rather than widening the page.
    const { page } = await open('/nl/privacy.html', 320);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
      '/nl/privacy.html scrolls horizontally at 320px',
    ).toBe(false);
    await page.close();
  }, 90_000);

  it('lines the tier prices up, which is the one page where it shows', async () => {
    const { page } = await open('/pricing.html');
    // Each card's first price on screen: the switch hides one of a paid card's two.
    const baselines = () =>
      page.evaluate(() => {
        const tops = [...document.querySelectorAll('.tier')].map((tier) => {
          const shown = [...tier.querySelectorAll('.price')].find((e) => e.getClientRects().length > 0);
          return shown ? Math.round(shown.getBoundingClientRect().top) : -1;
        });
        return { cards: tops.length, baselines: new Set(tops).size, hidden: tops.filter((t) => t < 0).length };
      });
    const yearly = await baselines();
    // Four plans, Free, Small, Medium and Large (ADR-0014, amended 2026-11-30).
    expect(yearly.cards, 'the pricing page lost a tier').toBe(4);
    expect(yearly.hidden, 'a card shows no price').toBe(0);
    expect(yearly.baselines, 'the tier prices sit at different heights').toBe(1);
    await page.click('label[for="pay-month"]');
    expect((await baselines()).baselines, 'on monthly the tier prices sit at different heights').toBe(1);
    await page.close();
  }, 60_000);

  it('asks the pricing rules as questions, each answer closed until it is opened from the keyboard (0152 T6 (b))', async () => {
    const { page } = await open('/pricing.html');
    const questions = await page.$$eval('details.qa > summary', (s) => s.map((e) => e.textContent));
    expect(questions.length, 'the pricing page has no questions').toBeGreaterThan(8);
    const shown = () => page.evaluate((sel) => {
      const p = [...document.querySelectorAll('details.qa')].find((d) => d.querySelector('summary')?.textContent === sel)?.querySelector('p');
      return p?.checkVisibility({ visibilityProperty: true }) ?? false;
    }, 'Does pausing lower it?');
    expect(await shown(), 'an answer is open before anybody asks').toBe(false);
    // By its words, not its place: a rule added above it moves it down the list.
    await page.locator('details.qa > summary', { hasText: 'Does pausing lower it?' }).focus();
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Does pausing lower it?');
    await page.keyboard.press('Enter');
    expect(await shown(), 'Enter does not open the answer').toBe(true);
    await page.close();
  }, 60_000);

  it('opens the prices on yearly, and shows monthly by a click or the keyboard (0152 T6 (e), D10)', async () => {
    const { page } = await open('/pricing.html');
    const small = () =>
      page.evaluate(() => {
        const card = [...document.querySelectorAll('.tier')].find((t) => t.querySelector('h2')?.textContent === 'Small')!;
        const shown = (sel: string) =>
          [...card.querySelectorAll(sel)].filter((e) => e.getClientRects().length > 0).map((e) => e.textContent?.trim());
        return { price: shown('.price'), year: shown('.price-year') };
      });
    expect(await small(), 'the page does not open on yearly').toEqual({ price: ['€2.50 a month'], year: ['€30 a year'] });
    await page.click('label[for="pay-month"]');
    expect(await small(), 'Monthly does not show the monthly price').toEqual({ price: ['€5 a month'], year: [] });
    // The keyboard: Tab reaches the checked radio, and an arrow moves the choice.
    await page.click('label[for="pay-year"]');
    await page.focus('#pay-year');
    await page.keyboard.press('ArrowRight');
    expect(await page.isChecked('#pay-month'), 'an arrow key does not move the switch').toBe(true);
    expect((await small()).price).toEqual(['€5 a month']);
    await page.close();

    const phone = await open('/nl/prijzen.html', 390);
    const overflows = await phone.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflows, 'the Dutch pricing page scrolls sideways at 390px').toBe(false);
    expect(await phone.page.isVisible('fieldset.pay-switch'), 'the switch is not on a phone').toBe(true);
    await phone.page.close();

    // The paid cards' yearly totals line up side by side (the UX sweep): Small's
    // "€2,50 per maand" wrapped and pushed its card's year 51 pixels lower.
    for (const path of ['/nl/prijzen.html', '/pricing.html']) {
      const wide = await open(path, 1280);
      const tops = await wide.page.$$eval('.tier .when-year .price-year', (years) =>
        years.map((y) => Math.round(y.getBoundingClientRect().top)),
      );
      // The three paid plans; Free has no year (ADR-0014, amended 2026-11-30).
      expect(tops.length, `${path}: no paid card shows its year`).toBe(3);
      expect(new Set(tops).size, `${path}: the paid cards' years are not in line (${tops.join(', ')})`).toBe(1);
      await wide.page.close();
    }
  }, 60_000);

  it('carries a Leaving page’s case to Request access (0152 T7 (a))', async () => {
    const leaving = await open('/nl/weg-bij-dropbox.html');
    const plain = new URL((await leaving.page.getAttribute('.cta a.btn-primary', 'href'))!);
    expect(plain.origin + plain.pathname).toBe('https://app.ota.ownpace.eu/request-access');
    expect(Object.fromEntries(plain.searchParams)).toMatchObject({ locale: 'nl', from: 'dropbox' });
    expect(plain.searchParams.get('what')).toBe('files');
    await leaving.page.close();
  }, 60_000);

  it('fits a phone: one row under 64 pixels, and its menu opens from the keyboard (0152 T2)', async () => {
    const { page } = await open('/', 390);
    // checkVisibility, not a box: a closed <details> keeps its content laid
    // out and skips painting it (content-visibility), so a box proves nothing.
    const shown = (selector: string) =>
      page.evaluate((s) => document.querySelector(s)?.checkVisibility({ visibilityProperty: true }) ?? false, selector);
    const height = await page.evaluate(() => document.querySelector('header.site')!.getBoundingClientRect().height);
    expect(height, 'the header is taller than one row on a phone').toBeLessThan(64);
    expect(await shown('nav.site'), 'the wide header shows on a phone').toBe(false);
    expect(await shown('header.site a.lang'), 'the language switch is hidden on a phone').toBe(true);
    expect(await shown('nav.menu'), 'the menu is open before anybody opens it').toBe(false);

    // From the top of the page, by Tab alone: the skip link, the name, the
    // language switch, then the menu.
    let onMenu = false;
    for (let i = 0; i < 6 && !onMenu; i++) {
      await page.keyboard.press('Tab');
      onMenu = await page.evaluate(() => document.activeElement?.matches('details.menu > summary') ?? false);
    }
    expect(onMenu, 'Tab never reaches the menu').toBe(true);
    await page.keyboard.press('Enter');
    expect(await shown('nav.menu'), 'Enter does not open the menu').toBe(true);
    const links = await page.$$eval('nav.menu > a', (as) =>
      as.map((a) => ({ text: a.textContent, href: a.getAttribute('href'), right: a.getBoundingClientRect().right })),
    );
    expect(links.map((l) => l.text)).toEqual(['Home', 'How it works', 'Pricing', 'About Ownpace', 'Sign in']);
    expect(links.at(-1)!.href).toBe('https://app.ota.ownpace.eu/login?locale=en');
    for (const l of links) expect(l.right, `${l.text} runs off a 390 pixel screen`).toBeLessThanOrEqual(390);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Home');
    // Leaving… folds inside the menu (0152 T5 (b)): closed until Enter, then its six fit the screen.
    expect(await shown('nav.menu .leaving-list'), 'Leaving… is open inside the menu before anybody opens it').toBe(false);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
    expect(
      await page.evaluate(() => document.activeElement?.matches('nav.menu details.leaving > summary') ?? false),
      'Tab does not reach Leaving… after Pricing',
    ).toBe(true);
    await page.keyboard.press('Enter');
    expect(await shown('nav.menu .leaving-list'), 'Enter does not open Leaving…').toBe(true);
    // Each by what a screen reader reads of it: its words, less the tile it
    // hides, which are the page's title (the UX sweep's follow-ups).
    const leaving = await page.$$eval('nav.menu .leaving-list a', (as) =>
      as.map((a) => ({
        name: [...a.childNodes]
          .filter((n) => !(n instanceof Element && n.getAttribute('aria-hidden') === 'true'))
          .map((n) => n.textContent)
          .join(''),
        right: a.getBoundingClientRect().right,
      })),
    );
    expect(leaving.map((l) => l.name.toLowerCase())).toEqual([
      'leaving google',
      'leaving microsoft 365',
      'leaving apple icloud',
      'leaving dropbox',
      'leaving box',
      'leaving another mail provider',
    ]);
    for (const l of leaving) expect(l.right, `${l.name} runs off a 390 pixel screen`).toBeLessThanOrEqual(390);
    const overflows = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflows, 'the open menu scrolls sideways').toBe(false);
    await page.close();

    // On a wide screen the same pages sit in the header, and there is no menu.
    const wide = await open('/', 1200);
    expect(await wide.page.isVisible('nav.site'), 'the header lost its pages on a wide screen').toBe(true);
    expect(await wide.page.isVisible('details.menu > summary'), 'a wide screen shows the phone menu').toBe(false);
    await wide.page.close();
  }, 60_000);

  it('fits the narrowest phone, 320 pixels, in both languages: nothing sideways, and the header’s three parts in one row (0176 T15)', async () => {
    // WCAG's reflow width: a phone of 320 pixels, or a screen of 1280 at 400%.
    // Every page draws the same header, so the home page in each language
    // stands for all of them. "Nederlands" is the longer word: the English
    // pages ran 3 pixels off the screen, and in both languages the menu's
    // arrow dropped to a second line, which cut the button at the header's top.
    // Under the system font this machine draws, and under a wide one, as a Linux
    // browser may draw it: with DejaVu Sans the English row needed 284 of its 280
    // pixels, and the menu's button folded and stood above the header on CI's
    // runner, where this machine's font left room (2026-11-26).
    for (const [path, font] of [
      ['/', ''],
      ['/nl/', ''],
      ['/', 'DejaVu Sans'],
      ['/nl/', 'DejaVu Sans'],
    ] as const) {
      const { page } = await open(path, 320);
      if (font) await page.addStyleTag({ content: `body { font-family: "${font}", sans-serif !important; }` });
      const label = font ? `${path} in ${font}` : path;
      const seen = await page.evaluate(() => {
        const header = document.querySelector('header.site')!.getBoundingClientRect();
        const row = document.querySelector<HTMLElement>('header.site .wrap')!;
        const edge = row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
        const parts = ['header.site a.brand', 'header.site a.lang', 'details.menu > summary'].map((selector) => {
          const r = document.querySelector(selector)!.getBoundingClientRect();
          return { selector, top: r.top, bottom: r.bottom, right: r.right };
        });
        return {
          overflows: document.documentElement.scrollWidth > window.innerWidth + 1,
          top: header.top,
          bottom: header.bottom,
          edge,
          parts,
        };
      });
      expect(seen.overflows, `${label} scrolls sideways at 320 pixels`).toBe(false);
      for (const p of seen.parts) {
        expect(p.right, `${label}: ${p.selector} runs into the page's margin at 320 pixels`).toBeLessThanOrEqual(seen.edge + 1);
        expect(p.top, `${label}: ${p.selector} is cut at the header's top at 320 pixels`).toBeGreaterThanOrEqual(seen.top);
        expect(p.bottom, `${label}: ${p.selector} hangs below the header at 320 pixels`).toBeLessThanOrEqual(seen.bottom);
      }
      await page.close();
    }
  }, 60_000);

  it('keeps the header one row just above the phone menu, in both languages, and opens Leaving… on screen (0152 T5 (b))', async () => {
    // 56rem is where the menu folds: just above it the header carries all its
    // pages, and the longest language must still fit in one row. Below it, on
    // a small tablet, the phone's menu, and nothing runs off the screen.
    for (const path of ['/', '/nl/']) {
      const { page: narrower } = await open(path, 890);
      expect(await narrower.isVisible('details.menu > summary'), `${path}: no phone menu at 890 pixels`).toBe(true);
      expect(await narrower.evaluate(() => document.documentElement.scrollWidth), `${path}: the page is wider than 890 pixels`).toBe(890);
      await narrower.close();
      const { page } = await open(path, 900);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path}: the page is wider than 900 pixels`).toBe(900);
      const fit = await page.evaluate(() => {
        const header = document.querySelector('header.site')!.getBoundingClientRect();
        const nav = document.querySelector('nav.site')!.getBoundingClientRect();
        const lang = document.querySelector('header.site a.lang')!.getBoundingClientRect();
        return { height: header.height, navBottom: nav.bottom, navRight: nav.right, langLeft: lang.left, langTop: lang.top };
      });
      expect(await page.isVisible('nav.site'), `${path}: at 900 pixels the header folds into the menu`).toBe(true);
      expect(fit.height, `${path}: the header wraps at 900 pixels`).toBeLessThanOrEqual(65);
      expect(fit.navRight, `${path}: the header's pages run into the language switch`).toBeLessThanOrEqual(fit.langLeft);
      await page.close();
    }

    const { page } = await open('/', 1200);
    expect(await page.isVisible('nav.site .leaving-list'), 'Leaving… is open before anybody opens it').toBe(false);
    await page.click('nav.site details.leaving > summary');
    const list = await page.$$eval('nav.site .leaving-list a', (as) =>
      as.map((a) => {
        const r = a.getBoundingClientRect();
        return { name: a.textContent ?? '', left: r.left, right: r.right, height: r.height };
      }),
    );
    expect(list).toHaveLength(6);
    for (const l of list) {
      expect(l.height, `${l.name} is not drawn`).toBeGreaterThan(0);
      expect(l.left, `${l.name} opens off the left of the screen`).toBeGreaterThanOrEqual(0);
      expect(l.right, `${l.name} opens off the right of the screen`).toBeLessThanOrEqual(1200);
    }
    // Each link is named by its own words, the page's title, as Chromium itself
    // computes it: *Leaving* is in the link for a screen reader only, and the
    // name it shows is inside that name (the UX sweep's follow-ups).
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = (await cdp.send('Accessibility.getFullAXTree')) as {
      nodes: Array<{ ignored?: boolean; role?: { value?: string }; name?: { value?: string } }>;
    };
    const named = nodes.filter((n) => !n.ignored && n.role?.value === 'link').map((n) => n.name?.value ?? '');
    for (const title of ['Leaving Google', 'Leaving Microsoft 365', 'Leaving Dropbox', 'Leaving another mail provider']) {
      expect(
        named.filter((n) => n.toLowerCase() === title.toLowerCase()),
        `Chromium names no Leaving… link "${title}" in the header and the hero: ${named.join(' | ')}`,
      ).toHaveLength(2);
    }
    const drawn = await page.$$eval('nav.site .leaving-list a .sr-only, .leaving-row a .sr-only', (spans) =>
      spans.map((s) => s.getBoundingClientRect().width),
    );
    expect(drawn, 'a Leaving… link draws the words meant for a screen reader').toHaveLength(12);
    for (const width of drawn) expect(width, 'a Leaving… link draws the words meant for a screen reader').toBeLessThanOrEqual(1);
    await page.locator('nav.site .leaving-list').getByRole('link', { name: 'Leaving Dropbox', exact: true }).click();
    await page.waitForLoadState('networkidle');
    expect(new URL(page.url()).pathname).toBe('/leaving-dropbox.html');
    await page.close();
  }, 60_000);

  it('shows the move beside the hero’s words on a wide screen, and under its buttons on a phone (0152 T3 (a))', async () => {
    const wide = await open('/', 1280);
    const w = await wide.page.evaluate(() => {
      const picture = document.querySelector('svg.hero-move')!.getBoundingClientRect();
      const lede = document.querySelector('.hero .lede')!.getBoundingClientRect();
      return { left: picture.left, width: picture.width, top: picture.top, bottom: picture.bottom, ledeRight: lede.right, ledeTop: lede.top };
    });
    expect(w.left, 'the picture is not beside the words').toBeGreaterThanOrEqual(w.ledeRight);
    expect(w.width, 'the picture is too small to read').toBeGreaterThan(400);
    expect(w.top, 'the picture starts below the fold').toBeLessThan(900);
    await wide.page.close();

    // A phone's first screen is about 844 pixels: the buttons must be in it,
    // and the picture comes after them, on the screen.
    const phone = await open('/nl/', 390);
    const p = await phone.page.evaluate(() => {
      const cta = document.querySelector('.hero .cta')!.getBoundingClientRect();
      const picture = document.querySelector('svg.hero-move')!.getBoundingClientRect();
      return { ctaBottom: cta.bottom, top: picture.top, left: picture.left, right: picture.right };
    });
    expect(p.ctaBottom, 'the hero’s buttons are not in a phone’s first screen').toBeLessThanOrEqual(844);
    expect(p.top, 'the picture comes before the buttons on a phone').toBeGreaterThan(p.ctaBottom);
    expect(p.left).toBeGreaterThanOrEqual(0);
    expect(p.right, 'the picture runs off a 390 pixel screen').toBeLessThanOrEqual(390);
    const overflows = await phone.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflows, 'the home page scrolls sideways at 390px').toBe(false);
    await phone.page.close();
  }, 60_000);

  it('opens a Leaving… page on a phone without sideways scroll, and sends its reader to the pricing page (0152 T5; the owner, 2026-12-06)', async () => {
    for (const path of ['/leaving-google.html', '/nl/weg-bij-microsoft-365.html', '/leaving-another-mail-provider.html']) {
      const { page, failed } = await open(path, 390);
      const overflows = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(overflows, `${path} scrolls horizontally at 390px`).toBe(false);
      expect(failed, `${path} requested something that 4xx'd`).toEqual([]);
      await page.close();
    }
    // Dropbox's typical case is one person's files: one person is Free, and
    // the button under it opens the pricing page, which replaced the estimate.
    const { page } = await open('/leaving-dropbox.html', 1200);
    const said = await page.evaluate(() => {
      const h2 = [...document.querySelectorAll('h2')].find((h) => h.textContent === 'A typical cost')!;
      return (h2.nextElementSibling as HTMLElement).textContent;
    });
    expect(said).toBe('One person moving their files: Free, up to 150 GB, nothing a month and no invoice.');
    await page.click('text=See what it costs');
    await page.waitForLoadState('networkidle');
    expect(new URL(page.url()).pathname).toBe('/pricing.html');
    expect(await page.textContent('h1')).toBe('Pricing');
    await page.close();
  }, 90_000);

  it('the sentences grow with the size of text a reader set in their browser (0189 T17, F36)', async () => {
    // The body's text was set in pixels, so a reader who asked their browser
    // for larger text got larger headings and the same small sentences. It is
    // a share of the browser's own size now. The size is doubled here on the
    // root, where a browser puts its setting. Not held here: that the page then
    // fits a phone. Its header's one row is wider than a phone at that size,
    // and was before this.
    for (const path of ['/index.html', '/nl/privacy.html']) {
      const { page } = await open(path, 390);
      const sizes = () =>
        page.evaluate(() => ({
          body: parseFloat(getComputedStyle(document.body).fontSize),
          sentence: parseFloat(getComputedStyle(document.querySelector('main p')!).fontSize),
          heading: parseFloat(getComputedStyle(document.querySelector('h1')!).fontSize),
        }));
      const usual = await sizes();
      // As it was for a reader who set nothing.
      expect(usual.body, `${path}: the body's text at the usual size`).toBe(16);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const large = await sizes();
      expect(large.body, `${path}: the body's text did not grow`).toBe(32);
      expect(large.sentence / usual.sentence, `${path}: a sentence did not grow as the heading did`).toBeCloseTo(2, 1);
      expect(large.heading, `${path}: the heading did not grow`).toBeGreaterThan(usual.heading);
      await page.close();
    }
  });

  it('going backwards with the keyboard, no link takes focus under the header (0189, F35)', async () => {
    // The header stays at the top of the window. A link that takes focus above
    // the window is scrolled to its top edge, where the header is: going
    // backwards with Shift+Tab a reader pressed through links they could not
    // see. The page keeps that much of its top free now.
    for (const [path, width] of [
      ['/index.html', 1200],
      ['/pricing.html', 1200],
      ['/nl/index.html', 390],
    ] as const) {
      const { page } = await open(path, width);
      // A window low enough that the page is longer than it.
      await page.setViewportSize({ width, height: 520 });
      await page.evaluate(() => {
        const links = [...document.querySelectorAll<HTMLElement>('main a[href], main summary, main button, footer a[href]')].filter(
          (el) => el.offsetParent !== null,
        );
        links.at(-1)?.focus();
      });
      const under: string[] = [];
      let stops = 0;
      for (; stops < 150; stops += 1) {
        const stop = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          const header = document.querySelector('header.site');
          if (!el || !header || header.contains(el) || el === document.body) return null;
          return {
            what: `${el.tagName.toLowerCase()}: ${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 50)}`,
            top: el.getBoundingClientRect().top,
            header: header.getBoundingClientRect().bottom,
          };
        });
        if (stop === null) break;
        if (stop.top < stop.header - 1) under.push(stop.what);
        await page.keyboard.press('Shift+Tab');
      }
      expect(stops, `${path} at ${width}: the walk found too few links to say anything`).toBeGreaterThan(5);
      expect(under, `${path} at ${width}: these took focus under the header`).toEqual([]);
      await page.close();
    }
  });

  it('reaches the other language, and comes back', async () => {
    const { page } = await open('/');
    await page.click('header.site a.lang');
    await page.waitForLoadState('networkidle');
    expect(await page.getAttribute('html', 'lang')).toBe('nl');
    await page.click('header.site a.lang');
    await page.waitForLoadState('networkidle');
    expect(await page.getAttribute('html', 'lang')).toBe('en');
    await page.close();
  }, 60_000);

  /**
   * THE PAGE OF KNOWN LIMITATIONS, AS A VISITOR COMES TO IT (workplan 0144 T2).
   * What it says is `scripts/a-limitation-the-tester-can-read.unit.test.ts`'s.
   * This presses the home page's own words on a phone, reads the page with axe,
   * an accessibility checker, and goes on to a limit that stands on another
   * page: the browser has to open that page there, with the limit in sight.
   */
  it.each([
    ['en', '/', 'Whatever cannot be moved', '/known-limitations.html', 'Known limitations', '/leaving-dropbox.html'],
    ['nl', '/nl/', 'Wat niet mee kan', '/nl/bekende-beperkingen.html', 'Bekende beperkingen', '/nl/weg-bij-dropbox.html'],
  ] as const)('says what cannot come along, from the home page’s own words to one provider’s own limit (%s, 0144 T2)', async (lang, home, words, path, title, leaving) => {
    const { page, failed } = await open(home, 390);
    await page.getByRole('link', { name: words, exact: true }).click();
    await page.waitForURL(`${base}${path}`, { waitUntil: 'networkidle' });
    expect(await page.getAttribute('html', 'lang')).toBe(lang);
    expect(await page.getByRole('heading', { level: 1 }).innerText()).toBe(title);

    await page.evaluate(readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8'));
    const read = await page.evaluate(async () => {
      const { axe } = window as unknown as { axe: typeof Axe };
      const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
      return {
        looked: r.passes.map((rule) => rule.id),
        found: r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      };
    });
    expect(read.looked, `axe did not read ${path}`).toContain('color-contrast');
    expect(read.found, `axe on ${path}`).toEqual([]);

    await page.getByRole('link', { name: 'Dropbox Paper', exact: true }).click();
    await page.waitForURL(`${base}${leaving}#limit-paper`, { waitUntil: 'networkidle' });
    const limit = await page.evaluate(() => {
      const at = document.querySelector(':target');
      return {
        shown: at?.checkVisibility({ visibilityProperty: true }) ?? false,
        top: at?.getBoundingClientRect().top ?? -1,
        header: document.querySelector('header.site')!.getBoundingClientRect().bottom,
        window: window.innerHeight,
      };
    });
    expect(limit.shown, `${leaving} does not show its limit`).toBe(true);
    expect(limit.top, `the limit is under the header of ${leaving}`).toBeGreaterThanOrEqual(limit.header);
    expect(limit.top, `${leaving} does not open at its limit`).toBeLessThan(limit.window);
    expect(failed).toEqual([]);
    await page.close();
  }, 60_000);

  it('refuses indexing unless the build was told it is public', async () => {
    // The default build is for a test host carrying unfilled placeholders.
    // Fail-safe: a build that does not say it is public must not be indexable.
    const robots = readFileSync(join(DIST, 'robots.txt'), 'utf8');
    expect(robots, 'a non-public build must disallow crawling').toContain('Disallow: /');
    const { page } = await open('/');
    const meta = await page.getAttribute('meta[name="robots"]', 'content');
    expect(meta, 'a non-public build must carry a noindex meta tag').toContain('noindex');
    await page.close();
  }, 60_000);
});

/**
 * DURING THE ALPHA (workplan 0152 T1 (a); the owner, 2026-10-05: *"Do
 * suggestions for non alpha viewers"*). A build with `OWNPACE_STAGE=alpha`
 * says one line under the header of every page: the fact a visitor who was
 * not invited reads, in the site's muted style, not a banner. The app's
 * welcome is its members'. `scripts/the-alpha-said-to-a-visitor.unit.test.ts`
 * holds the words to the app's; this reads them as a person meets them, on a
 * wide screen and a phone.
 *
 * Rendered in memory by a child process with the deployment's setting, so
 * `site/dist` stays the build every case above reads, and served at an origin
 * of its own, with the assets that build wrote.
 */
describe('during the Alpha, every page says it under the header (0152 T1 (a))', () => {
  /** The line as a reader meets it, in each language: literals, so a slipped word shows. */
  const SAID = {
    en: 'Ownpace is in its Alpha, by invitation. Nothing is charged during the Alpha. Request access',
    nl: 'Ownpace is in de Alpha. Meedoen kan alleen op uitnodiging. Tijdens de Alpha wordt niets in rekening gebracht. Toegang aanvragen',
  } as const;

  let alpha: { server: Server; origin: string } | undefined;

  beforeAll(async () => {
    const build = pathToFileURL(join(REPO, 'site', 'build.mjs')).href;
    const out = execFileSync(
      'node',
      [
        '-e',
        `import(${JSON.stringify(build)})
           .then((b) => process.stdout.write(JSON.stringify(b.rendered.map((p) => ['/' + p.file, p.html]))))
           .catch((e) => { process.stderr.write(String(e && e.message)); process.exit(1); });`,
      ],
      {
        env: { ...process.env, OWNPACE_APP_URL: 'https://app.ota.ownpace.eu', OWNPACE_STAGE: 'alpha' },
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    alpha = await serve(new Map(JSON.parse(out) as Array<[string, string]>));
  }, 120_000);

  afterAll(async () => {
    await new Promise<void>((r) => (alpha ? alpha.server.close(() => r()) : r()));
  });

  it.each([
    ['/', 1200, 'en'],
    ['/nl/', 390, 'nl'],
    ['/pricing.html', 390, 'en'],
    ['/nl/weg-bij-google.html', 390, 'nl'],
  ] as const)('%s at %i pixels: the line under the header, in its language, muted, and nothing scrolls sideways', async (path, width, locale) => {
    const { page, failed } = await open(path, width, alpha!.origin);
    const seen = await page.evaluate(() => {
      const header = document.querySelector('header.site')!.getBoundingClientRect();
      const line = document.querySelector<HTMLElement>('.visitor-line');
      const words = line?.querySelector('p');
      const box = line?.getBoundingClientRect();
      const heading = document.querySelector('main h1')?.getBoundingClientRect();
      return {
        count: document.querySelectorAll('.visitor-line').length,
        text: (line?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        shown: line?.checkVisibility({ visibilityProperty: true }) ?? false,
        inHeader: line?.closest('header') !== null,
        top: box?.top ?? -1,
        bottom: box?.bottom ?? -1,
        left: box?.left ?? -1,
        right: box?.right ?? -1,
        headingTop: heading?.top ?? -1,
        headerBottom: header.bottom,
        headerHeight: header.height,
        href: line?.querySelector('a')?.getAttribute('href') ?? null,
        // The site's muted style: the footer's colour, and no background of its own.
        color: words ? getComputedStyle(words).color : null,
        muted: getComputedStyle(document.querySelector('footer.site')!).color,
        background: line ? getComputedStyle(line).backgroundColor : null,
        overflows: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
    expect(seen.count, `${path}: the line is not on the page once`).toBe(1);
    expect(seen.text).toBe(SAID[locale]);
    expect(seen.shown, `${path}: the line is not drawn`).toBe(true);
    expect(seen.inHeader, `${path}: the line is inside the sticky header`).toBe(false);
    expect(seen.top, `${path}: the line is not under the header`).toBeGreaterThanOrEqual(seen.headerBottom - 1);
    expect(seen.headingTop, `${path}: the page's heading comes before the line`).toBeGreaterThan(seen.bottom);
    expect(seen.left).toBeGreaterThanOrEqual(0);
    expect(seen.right, `${path}: the line runs off the screen`).toBeLessThanOrEqual(width);
    expect(seen.href).toBe(`https://app.ota.ownpace.eu/request-access?locale=${locale}`);
    expect(seen.color, `${path}: the line is not in the muted style`).toBe(seen.muted);
    expect(seen.background, `${path}: the line has a banner's background`).toBe('rgba(0, 0, 0, 0)');
    expect(seen.overflows, `${path} scrolls sideways at ${width} pixels`).toBe(false);
    expect(failed, `${path} requested something that 4xx'd`).toEqual([]);
    if (width === 390) {
      // The header stays one row (0152 T2), and on the home page the hero's
      // buttons stay in a phone's first screen (0152 T3 (a)).
      expect(seen.headerHeight, `${path}: the header is taller than one row`).toBeLessThan(64);
      if (path === '/nl/') {
        const ctaBottom = await page.evaluate(() => document.querySelector('.hero .cta')!.getBoundingClientRect().bottom);
        expect(ctaBottom, 'with the line, the hero’s buttons leave a phone’s first screen').toBeLessThanOrEqual(844);
      }
    }
    await page.close();
  }, 60_000);

  it('says on the page of known limitations what holds during the Alpha only, and the build without the setting does not (0144 T2)', async () => {
    const during = async (origin: string): Promise<string[]> => {
      const { page } = await open('/nl/bekende-beperkingen.html', 390, origin);
      const said = await page.getByRole('heading', { level: 3 }).allInnerTexts();
      const backups = await page.getByText('Geen back-ups.', { exact: true }).count();
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
      await page.close();
      return [...said, `${backups} × Geen back-ups.`];
    };
    expect(await during(alpha!.origin)).toEqual(['Bij uw nieuwe aanbieder', 'Tijdens de Alpha', '1 × Geen back-ups.']);
    expect(await during(base)).toEqual(['Bij uw nieuwe aanbieder', '0 × Geen back-ups.']);
  }, 60_000);

  it('keeps the phone’s menu working above it, and the build without the setting says none', async () => {
    const { page } = await open('/', 390, alpha!.origin);
    await page.click('details.menu > summary');
    const menu = await page.evaluate(() => {
      const nav = document.querySelector('nav.menu')!;
      const line = document.querySelector('.visitor-line')!.getBoundingClientRect();
      const first = nav.querySelector('a')!.getBoundingClientRect();
      // What a tap on the menu's first link would reach: the link, not the line.
      const hit = document.elementFromPoint(first.left + first.width / 2, first.top + first.height / 2);
      return {
        shown: nav.checkVisibility({ visibilityProperty: true }),
        onTop: hit === nav.querySelector('a') || nav.querySelector('a')!.contains(hit),
        overlaps: first.top < line.bottom,
        overflows: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
    expect(menu.shown, 'the menu does not open with the line on the page').toBe(true);
    // The open menu falls over the line, as over the rest of the page, and is what a tap reaches.
    expect(menu.overlaps).toBe(true);
    expect(menu.onTop, 'the line sits over the open menu').toBe(true);
    expect(menu.overflows).toBe(false);
    await page.close();

    const plain = await open('/nl/', 390);
    expect(await plain.page.$$eval('.visitor-line', (l) => l.length), 'a build without the setting says the line').toBe(0);
    await plain.page.close();
  }, 60_000);
});

/**
 * THE SITEMAP AND THE STRUCTURED DATA, AS A BROWSER READS THEM (the owner,
 * 2026-12-06: sitemap and structured data in alpha.31).
 *
 * `site/a-sitemap-and-structured-data.unit.test.ts` holds what they say. This
 * asks two things only a browser answers: that the sitemap the build wrote is
 * XML an XML parser accepts, and that the JSON-LD blocks, under the policy
 * `deploy/compose/www-nginx.conf` sends (read from that file, not copied),
 * are read as data and refused nothing. A page with an ordinary inline script
 * under the same policy is the control: its refusal shows the listener hears
 * one, so the silence on the real pages is not a deaf listener.
 */
describe('the sitemap and the structured data, in a browser', () => {
  const CSP = /set \$csp_strict "([^"]+)"/.exec(readFileSync(join(REPO, 'deploy', 'compose', 'www-nginx.conf'), 'utf8'))![1]!;
  const CONTROL = '<!doctype html><html><head><title>control</title><script>document.title = "ran";</script></head><body></body></html>';
  let strict: { server: Server; origin: string } | undefined;

  beforeAll(async () => {
    strict = await serve(new Map([['/control.html', CONTROL]]), { 'content-security-policy': CSP });
  });

  afterAll(async () => {
    await new Promise<void>((r) => (strict ? strict.server.close(() => r()) : r()));
  });

  /** A page under the policy, and every refusal the browser reported on it. */
  async function underPolicy(path: string): Promise<{ page: Page; refused: string[] }> {
    const page = await browser.newPage();
    const refused: string[] = [];
    page.on('console', (m) => {
      if (/Content Security Policy/i.test(m.text())) refused.push(m.text());
    });
    await page.goto(`${strict!.origin}${path}`, { waitUntil: 'networkidle' });
    return { page, refused };
  }

  it('wrote a sitemap an XML parser accepts, every <loc> absolute', async () => {
    expect(existsSync(join(DIST, 'sitemap.xml')), 'site/build.mjs wrote no sitemap.xml').toBe(true);
    const { page } = await open('/');
    const read = await page.evaluate(async () => {
      const text = await (await fetch('/sitemap.xml')).text();
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      const urls = [...doc.getElementsByTagNameNS('http://www.sitemaps.org/schemas/sitemap/0.9', 'url')];
      return {
        error: doc.getElementsByTagName('parsererror').length,
        root: doc.documentElement.namespaceURI,
        locs: urls.map((u) => u.getElementsByTagNameNS('http://www.sitemaps.org/schemas/sitemap/0.9', 'loc')[0]?.textContent ?? ''),
        alternates: urls.map((u) => u.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'link').length),
      };
    });
    expect(read.error, 'sitemap.xml is not well-formed XML').toBe(0);
    expect(read.root).toBe('http://www.sitemaps.org/schemas/sitemap/0.9');
    expect(read.locs.length).toBeGreaterThan(0);
    for (const loc of read.locs) expect(loc).toMatch(/^https:\/\/www\.ownpace\.eu\//);
    for (const n of read.alternates) expect(n, 'a <url> without its alternates').toBe(3);
    // A test build's robots.txt disallows everything and names no sitemap.
    expect(readFileSync(join(DIST, 'robots.txt'), 'utf8')).not.toContain('Sitemap:');
    await page.close();
  }, 60_000);

  it('hears the policy refuse an ordinary inline script — the control', async () => {
    const { page, refused } = await underPolicy('/control.html');
    expect(await page.title(), 'the control script ran under a policy that refuses scripts').toBe('control');
    expect(refused.length, 'the browser reported no refusal, so silence below would prove nothing').toBeGreaterThan(0);
    await page.close();
  }, 60_000);

  it('reads the JSON-LD as data under the site’s policy, and is refused nothing', async () => {
    for (const path of ['/', '/nl/', '/pricing.html', '/nl/prijzen.html']) {
      const { page, refused } = await underPolicy(path);
      const blocks = await page.evaluate(() =>
        [...document.querySelectorAll('script')].map((s) => ({ type: s.type, data: JSON.parse(s.textContent ?? '') as unknown })),
      );
      expect(blocks.length, `${path} carries no JSON-LD`).toBeGreaterThan(0);
      for (const b of blocks) expect(b.type).toBe('application/ld+json');
      expect(refused, `${path}: the policy refused something`).toEqual([]);
      await page.close();
    }
  }, 90_000);
});
