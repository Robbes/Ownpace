// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SITE'S NGINX, GUARDED (`deploy/compose/www-nginx.conf`).
 *
 * These guards lived in `site/calculator.unit.test.ts` beside the estimate's
 * script hash, and stayed when the estimate went (the owner, 2026-12-06):
 *
 *  1. **Every location that sets a header restates the CSP.** nginx
 *     `add_header` is inherited only by a level that sets none, so a location
 *     that adds Cache-Control drops every server-level header. Until
 *     2026-08-26 no page this server served carried the CSP at all.
 *  2. **Every policy keeps scripts and submissions off.** The estimate was the
 *     one page allowed a script, pinned by hash. With it gone, no policy names
 *     `script-src`, and `default-src 'none'` leaves scripts refused. The home
 *     and pricing pages carry `<script type="application/ld+json">` since
 *     2026-12-06 (the owner: sitemap and structured data in alpha.31), and
 *     that is no exception: HTML treats a script element whose type is not
 *     JavaScript, `module` or `importmap` as a DATA BLOCK, which it never
 *     executes and so never puts to `script-src`. The policy is unchanged on
 *     purpose; what keeps a block a data block (its exact type, no `src`, no
 *     `<` in its body) is held page by page in
 *     `a-sitemap-and-structured-data.unit.test.ts`.
 *  3. **Every text file says it is UTF-8**, once, at server level (0152 T5 (c)).
 *  4. **The estimate's old addresses answer 301** to the pricing page in the
 *     same language, as a relative `Location`, so a link or a bookmark lands
 *     on the page that replaced it rather than on the 404.
 *  5. **`sitemap.xml` is served as XML, with every header the other files
 *     carry** (the owner, 2026-12-06). nginx's own `mime.types` says `text/xml`
 *     for `.xml`, a file this repository does not hold, so the type is named
 *     here, in a location of its own, and the headers are the ones `llms.txt`
 *     is served with.
 *  6. **Every answer says HTTPS only, with the app's value** (workplan 0158).
 *     The app has sent Strict-Transport-Security since 2026-10-05; the site
 *     sent none until 2026-12-23. This reads both files, so the two cannot
 *     come to say different things: the pages, the files, the redirects and the
 *     404 each carry the line the app's page carries, with `always`.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chooseLocation, envsubst, headersFor, parseNginx, type NginxNode } from '../scripts/nginx-config.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FILE = 'deploy/compose/www-nginx.conf';
const conf = readFileSync(join(HERE, '..', FILE), 'utf8');

// The same guard-rail as site.unit.test.ts: prices.mjs refuses to resolve
// APP_URL without being told which app this build is for.
process.env.OWNPACE_APP_URL ??= 'https://app.ota.ownpace.eu';

describe('the policies', () => {
  it('keep scripts and submissions off everywhere, and no page is allowed a script any more', () => {
    const policies = [...conf.matchAll(/set \$csp_\w+ "([^"]+)"/g)].map((m) => m[1]!);
    expect(policies.length, `${FILE} names no policy`).toBeGreaterThan(0);
    for (const policy of policies) {
      expect(policy).toContain("form-action 'none'");
      expect(policy).toContain("default-src 'none'");
    }
    // The estimate's script was the one exception (workplan 0088 T3); it went on 2026-12-06.
    expect(conf, `${FILE} allows a script again`).not.toMatch(/script-src|sha256-|\$csp_calc/);
  });

  it('every location that sets its own headers restates the CSP — the inheritance trap, pinned', () => {
    // The blocks are brace-matched, and an opener has to be the first word on
    // its line and carry its brace on that same line (`locationBlocks`). This
    // test SKIPS a block that sets no header, so the two counts first: a list
    // that came back empty or short would assert nothing while reading
    // exactly like a thorough check.
    const blocks = locationBlocks(conf);
    const directiveLines = conf.split('\n').filter((l) => /^[ \t]*location\b/.test(l)).length;
    expect(
      blocks.length,
      'the location parse and the file disagree about how many locations there are, so at ' +
        'least one block is not being examined at all',
    ).toBe(directiveLines);
    const setting = blocks.filter(({ body }) => /add_header/.test(body));
    expect(
      setting.length,
      'not one location sets a header, which is not what this file looks like — the parse is ' +
        'returning bodies that are empty or truncated, and the loop below would assert nothing',
    ).toBeGreaterThan(0);
    for (const { directive, body } of setting) {
      expect(body, `${directive} sets headers but drops the Content-Security-Policy`).toContain(
        'Content-Security-Policy',
      );
      expect(body, `${directive} sets headers but drops Strict-Transport-Security`).toContain('Strict-Transport-Security');
    }
  });

  it('says every text file is UTF-8, once, at server level, and nothing below undoes it (0152 T5 (c))', () => {
    // `charset` is off by default, so `llms.txt` went out as `text/plain` with
    // no charset. Unlike `add_header`, `charset` IS inherited, so one line at
    // server level covers every location, until a location sets one of its own
    // or a `charset_types` narrows it. Read as nginx reads the file, so a
    // commented-out line is no line.
    const top = parseNginx(conf, FILE);
    const servers = top.filter((n) => n.name === 'server');
    expect(servers, `${FILE} has not one server block`).toHaveLength(1);
    expect(
      servers[0]!.children!.filter((n) => n.name === 'charset').map((n) => n.args),
      `${FILE}: the server says no \`charset utf-8;\`, so a text file is served with no charset`,
    ).toEqual([['utf-8']]);
    const all = every(top);
    expect(
      all.filter((n) => n.name === 'charset').length,
      `${FILE}: a location sets a charset of its own, which replaces the server's there`,
    ).toBe(1);
    for (const n of all.filter((d) => d.name === 'charset_types')) {
      expect(n.args, `${FILE}: a \`charset_types\` without text/plain drops the charset from llms.txt`).toContain('text/plain');
    }
    expect(
      all.filter((n) => n.name === 'source_charset' || n.name === 'override_charset').map((n) => n.name),
      `${FILE}: a directive that re-encodes what the build wrote`,
    ).toEqual([]);
  });
});

describe('the estimate’s old addresses (the owner, 2026-12-06)', () => {
  it('answer 301 with the pricing page in the same language, a page the build writes', async () => {
    const { COPY, localeRoot } = (await import('./copy.mjs')) as unknown as {
      COPY: Record<'en' | 'nl', { files: Record<string, string> }>;
      localeRoot: (l: string) => string;
    };
    const { rendered } = (await import('./build.mjs')) as unknown as { rendered: Array<{ file: string }> };
    const server = parseNginx(conf, FILE).find((n) => n.name === 'server')!;
    for (const [old, locale] of [
      ['/estimate.html', 'en'],
      ['/nl/schatting.html', 'nl'],
    ] as const) {
      const pricing = `${localeRoot(locale)}/${COPY[locale].files.pricing}`;
      // The address it sends to is one the build writes.
      expect(rendered.map((p) => `/${p.file}`), `${pricing} is no page the build writes`).toContain(pricing);
      const chosen = chooseLocation(server.children!, old);
      const location = chosen?.path.at(-1);
      expect(location?.args, `${FILE}: ${old} has no location of its own`).toEqual(['=', old]);
      const body = location!.children ?? [];
      expect(
        body.filter((n) => n.name === 'return').map((n) => n.args),
        `${FILE}: ${old} does not answer 301 with ${pricing}`,
      ).toEqual([['301', pricing]]);
      // A relative Location: behind the proxy that ends TLS, an absolute one
      // would name http:// and this container's own port.
      expect(
        body.filter((n) => n.name === 'absolute_redirect').map((n) => n.args),
        `${FILE}: ${old} redirects to an absolute address`,
      ).toEqual([['off']]);
    }
  });
});

describe('sitemap.xml (the owner, 2026-12-06)', () => {
  it('is served from a location of its own, as application/xml, with the headers llms.txt is served with', () => {
    const top = parseNginx(conf, FILE);
    const server = top.find((n) => n.name === 'server')!;
    const location = chooseLocation(server.children!, '/sitemap.xml')?.path.at(-1);
    expect(location?.args, `${FILE}: /sitemap.xml has no location of its own`).toEqual(['=', '/sitemap.xml']);
    const body = location!.children ?? [];
    // The one type this location knows, so nothing else in it is served as anything else.
    const types = body.filter((n) => n.name === 'types');
    expect(types, `${FILE}: /sitemap.xml names no type`).toHaveLength(1);
    expect(types[0]!.children!.map((n) => [n.name, ...n.args])).toEqual([['application/xml', 'xml']]);
    // It is a file of the build's, or a 404: never another file in its place.
    expect(body.filter((n) => n.name === 'try_files').map((n) => n.args)).toEqual([['$uri', '=404']]);
    const sent = headersFor(top, '/sitemap.xml');
    expect(sent, `${FILE}: /sitemap.xml is sent no header`).toBeDefined();
    expect(sent).toEqual(headersFor(top, '/llms.txt'));
    expect(sent!.map((h) => h.name)).toEqual(
      expect.arrayContaining(['Content-Security-Policy', 'X-Content-Type-Options', 'Cache-Control', 'Referrer-Policy']),
    );
  });
});

describe('HTTPS only, as the app says it (workplan 0158)', () => {
  const APP = 'apps/web/nginx.conf.template';
  const HSTS = 'Strict-Transport-Security';
  const line = (file: string, text: string, uri: string) =>
    (headersFor(parseNginx(text, file), uri) ?? []).filter((h) => h.name === HSTS);

  it.each([
    '/',
    '/pricing.html',
    '/nl/',
    '/nl/prijzen.html',
    '/llms.txt',
    '/sitemap.xml',
    '/.well-known/security.txt',
    '/brand/logo.svg',
    // The estimate's old addresses, which set no header of their own.
    '/estimate.html',
    '/nl/schatting.html',
    // An address that is not a page, and the page each language gets for it.
    '/no/such/page',
    '/404.html',
    '/nl/404.html',
  ])("%s carries the app's line, once, with always", (uri) => {
    const template = readFileSync(join(HERE, '..', APP), 'utf8');
    const app = line(APP, envsubst(template, { API_UPSTREAM: 'api:3001', VITE_OIDC_ISSUER: '' }), '/');
    expect(app, `${APP} sends no ${HSTS} with its page, so there is nothing to compare`).toHaveLength(1);
    expect(line(FILE, conf, uri), `${FILE}: ${uri}`).toEqual(app);
  });
});

const every = (nodes: readonly NginxNode[]): NginxNode[] => nodes.flatMap((n) => [n, ...every(n.children ?? [])]);

/**
 * The `location` blocks of an nginx config, brace-matched.
 *
 * Two rules, and each replaces a way the previous regex examined less than it
 * appeared to:
 *
 *   - **The opener is one line, and it is the start of one.** `location[^{]+\{`
 *     matched the word "location" in the config's own header comment and ran
 *     to `server {`, handing the test the server block as a phantom location.
 *     `^[ \t]*` (an nginx comment is `#` to end of line, so a directive is the
 *     first word or it is prose) and `[^{\n]*` (a directive and its brace are
 *     on one line) each stop that on their own.
 *   - **The body runs to the MATCHING brace**, not the first one. A location
 *     holding a `limit_except` or an `if` has a nested `}` inside it, and
 *     ending there drops every directive that follows — silently, because a
 *     shorter body simply fails fewer tests.
 *
 * Unbalanced braces throw. A config this cannot parse is a config nothing has
 * checked, and that must be loud rather than empty.
 */
function locationBlocks(text: string): ReadonlyArray<{ readonly directive: string; readonly body: string }> {
  const blocks: Array<{ directive: string; body: string }> = [];
  for (const opener of text.matchAll(/^[ \t]*(location\b[^{\n]*)\{/gm)) {
    const from = opener.index + opener[0].length;
    let i = from;
    let depth = 1;
    while (i < text.length && depth > 0) {
      const c = text[i++]!;
      if (c === '{') depth++;
      else if (c === '}') depth--;
    }
    if (depth !== 0) {
      throw new Error(
        `${FILE}: no closing brace for \`${opener[1]!.trim()}\`. The file does not parse, ` +
          'so nothing below has been checked — fix the config rather than this test.',
      );
    }
    blocks.push({ directive: opener[1]!.trim(), body: text.slice(from, i - 1) });
  }
  return blocks;
}
