// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A BROWSER MAY DO WITH THE APPLIANCE (workplan 0158 T3; the owner,
 * 2026-12-06: *"5 yes"*).
 *
 * The appliance serves the same React bundle the managed image serves, from
 * Node (`apps/selfhost/src/static-ui.ts`), and until alpha.32 it sent it with
 * `content-type` and `cache-control` only: no Content-Security-Policy, nothing
 * against framing, no `nosniff`, no Referrer-Policy. Its JSON answers had no
 * helmet either. The managed image's nginx has sent all of them since
 * 2026-10-05 (T1, `what-a-browser-may-do-with-the-app.unit.test.ts`).
 *
 * So the appliance now sends the managed image's policy, minus the sign-in
 * host (the appliance has no identity provider), and three of the four
 * headers beside it, on every answer it makes (`what-a-browser-may-do.ts`).
 * This holds that:
 *
 * - **the policy is the managed image's, word for word**, read from
 *   `apps/web/nginx.conf.template` as the image renders it on a stack without
 *   sign-in, where `connect-src` is `'self'` alone. Not a third copy written
 *   here: the template is the source, and the appliance's constant is held to
 *   it. A change to either that the other does not make fails here;
 * - **it loosens nothing**: its own script only, no `unsafe-`, no wildcard, no
 *   nonce, no worker, no other host to connect to, nothing may frame it;
 * - **the three beside it are the template's values**, and HSTS is not sent
 *   (D11 in the plan: the appliance does not end TLS and does not know the name
 *   it is reached by, so it has nothing to pin);
 * - **a real appliance sends them**, on PGlite, read off the wire: each header
 *   exactly once, on the screens, their assets, the redirect to `/ui/`, a
 *   missing asset's 404, a bad path's 400, the landing redirect, the JSON
 *   routes and the appliance's own refusals (421, 403), with no opener,
 *   embedder or report-only policy beside them.
 *
 * What a browser does under the policy is `test/ui/appliance-ui.ui.test.ts`'s
 * question: a real appliance serves the built bundle, and the screens are
 * opened in Chromium listening for `securitypolicyviolation`.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { envsubst, headersFor, parseNginx } from './nginx-config.mjs';
import { start, type SelfhostHandle } from '../apps/selfhost/src/index.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE_PATH = 'apps/web/nginx.conf.template';
const MODULE = '../apps/selfhost/src/what-a-browser-may-do.ts';

/**
 * The template as the managed image renders it on a stack without sign-in:
 * `VITE_OIDC_ISSUER` empty, which leaves `connect-src 'self' ;`. The space
 * before the semicolon is the empty issuer's; a browser reads the two alike.
 */
const RENDERED = parseNginx(
  envsubst(readFileSync(join(ROOT, TEMPLATE_PATH), 'utf8'), { API_UPSTREAM: 'api:3001', VITE_OIDC_ISSUER: '' }),
  TEMPLATE_PATH,
);

/**
 * What the managed image sends with its page, by header name as the template
 * writes it. Not the page's `Cache-Control`: how long an answer may be kept
 * differs from file to file, on the appliance too (`static-ui.ts`), and
 * `a-tab-left-open-across-a-deploy` holds the two to one rule.
 */
const MANAGED: Readonly<Record<string, string>> = Object.fromEntries(
  (headersFor(RENDERED, '/') ?? [])
    .filter((h) => h.name !== 'Cache-Control')
    .map((h) => [h.name, h.value.replace(/\s+;/g, ';').trim()]),
);

/** Left off on the appliance, each for its reason (0158 D11). */
const NOT_ON_THE_APPLIANCE = ['Strict-Transport-Security'];

/** What the appliance must send on every answer: the managed image's, less what D11 leaves off. */
const EXPECTED: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(MANAGED).filter(([name]) => !NOT_ON_THE_APPLIANCE.includes(name)),
);

/** Headers that must never be beside them: each breaks something, or says a second, looser thing. */
const NEVER = [
  'Strict-Transport-Security',
  'Content-Security-Policy-Report-Only',
  'Cross-Origin-Opener-Policy',
  'Cross-Origin-Embedder-Policy',
];

interface TheModule {
  readonly APPLIANCE_POLICY: string;
  readonly APPLIANCE_HEADERS: Readonly<Record<string, string>>;
}
const theModule = async (): Promise<TheModule> => (await import(/* @vite-ignore */ MODULE)) as TheModule;

describe("the template's reading", () => {
  it('finds the managed policy and the four beside it', () => {
    expect(Object.keys(MANAGED).sort()).toEqual(
      [
        'Content-Security-Policy',
        'Referrer-Policy',
        'Strict-Transport-Security',
        'X-Content-Type-Options',
        'X-Frame-Options',
      ].sort(),
    );
    expect(MANAGED['Content-Security-Policy']).toMatch(/connect-src 'self'; worker-src/);
  });
});

describe("the appliance's policy is the managed image's, without the sign-in host", () => {
  it('is the template\'s policy, rendered without an issuer, word for word', async () => {
    const { APPLIANCE_POLICY } = await theModule();
    expect(APPLIANCE_POLICY).toBe(MANAGED['Content-Security-Policy']);
  });

  it('sends the policy and the three beside it with the template\'s values, and no HSTS', async () => {
    const { APPLIANCE_HEADERS } = await theModule();
    expect(APPLIANCE_HEADERS).toEqual(EXPECTED);
    for (const name of NEVER) expect(Object.keys(APPLIANCE_HEADERS), name).not.toContain(name);
  });

  describe('and loosens nothing', () => {
    const directives = async (): Promise<Map<string, string[]>> =>
      new Map(
        (await theModule()).APPLIANCE_POLICY.split(';')
          .map((d) => d.trim().split(/\s+/))
          .map(([name, ...values]) => [name!, values] as const),
      );

    it('runs no script but its own: no inline, no eval, no other host', async () => {
      const d = await directives();
      expect(d.get('default-src')).toEqual(["'none'"]);
      expect(d.get('script-src')).toEqual(["'self'"]);
      expect(d.get('style-src')).toEqual(["'self'"]);
      expect((await theModule()).APPLIANCE_POLICY).not.toMatch(/unsafe-|strict-dynamic|nonce-|sha\d+-|\*|https?:|blob:/);
    });

    it('connects to its own origin alone: the appliance has no sign-in host', async () => {
      const d = await directives();
      expect(d.get('connect-src')).toEqual(["'self'"]);
      expect(d.get('img-src')).toEqual(['data:']);
    });

    it('starts no worker, sets no base, submits no form, and nothing frames it', async () => {
      const d = await directives();
      expect(d.get('worker-src')).toEqual(["'none'"]);
      expect(d.get('base-uri')).toEqual(["'none'"]);
      expect(d.get('form-action')).toEqual(["'none'"]);
      expect(d.get('frame-ancestors')).toEqual(["'none'"]);
    });

    it('does not upgrade requests: the appliance is reached over plain http', async () => {
      expect((await directives()).has('upgrade-insecure-requests')).toBe(false);
    });

    it('names exactly the nine directives the managed policy names', async () => {
      expect([...(await directives()).keys()]).toEqual([
        'default-src',
        'script-src',
        'style-src',
        'img-src',
        'connect-src',
        'worker-src',
        'base-uri',
        'form-action',
        'frame-ancestors',
      ]);
    });
  });
});

// ---------------------------------------------------------------------------
// And a real appliance sends them
// ---------------------------------------------------------------------------

const TENANT = '00000000-0000-4000-8000-000000000158';
const MAPPING = '01580158-0158-4158-8158-015801580158';
const ASSET = '/assets/index-abc123.js';

const tempDirs: string[] = [];
let handle: SelfhostHandle | undefined;

beforeAll(async () => {
  const cfg = mkdtempSync(join(tmpdir(), 'ownpace-csp-cfg-'));
  const data = mkdtempSync(join(tmpdir(), 'ownpace-csp-db-'));
  const ui = mkdtempSync(join(tmpdir(), 'ownpace-csp-ui-'));
  tempDirs.push(cfg, data, ui);
  // A bundle's shape, not a bundle: what is asked here is the headers.
  // test/ui/appliance-ui.ui.test.ts serves the real build.
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>ui</title><div id="root"></div>\n');
  mkdirSync(join(ui, 'assets'));
  writeFileSync(join(ui, ASSET.slice(1)), 'export {};\n');
  writeFileSync(join(ui, 'version.json'), '{"version":"0.0.0","commit":""}\n');
  const dav = {
    type: 'caldav',
    url: 'http://127.0.0.1:1/remote.php/dav',
    user: 'nobody',
    auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
  };
  writeFileSync(
    join(cfg, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: dav,
      target: dav,
      domains: { calendar: { enabled: true, source: dav, target: dav } },
    }),
  );
  handle = await start({
    persistence: 'pglite',
    pgliteDataDir: data,
    configDir: cfg,
    uiDir: ui,
    port: 0,
    host: '127.0.0.1',
  });
}, 120_000);

afterAll(async () => {
  await handle?.stop();
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

interface Answer {
  readonly status: number;
  all(name: string): string[];
}

/** One answer, every header line as sent, duplicates kept. */
function ask(path: string, opts: { method?: string; host?: string; headers?: Record<string, string> } = {}): Promise<Answer> {
  return new Promise((ok, fail) => {
    const req = request(
      {
        host: '127.0.0.1',
        port: handle!.port,
        method: opts.method ?? 'GET',
        path,
        headers: { host: opts.host ?? `127.0.0.1:${handle!.port}`, ...opts.headers },
      },
      (res) => {
        res.resume();
        res.on('end', () => {
          const lines: Array<[string, string]> = [];
          for (let i = 0; i < res.rawHeaders.length; i += 2) lines.push([res.rawHeaders[i]!, res.rawHeaders[i + 1]!]);
          ok({
            status: res.statusCode ?? 0,
            all: (name) => lines.filter(([n]) => n.toLowerCase() === name.toLowerCase()).map(([, v]) => v),
          });
        });
      },
    );
    req.on('error', fail);
    req.end();
  });
}

function expectTheFour(answer: Answer, what: string): void {
  for (const [name, value] of Object.entries(EXPECTED)) expect(answer.all(name), `${what}: ${name}`).toEqual([value]);
  for (const name of NEVER) expect(answer.all(name), `${what}: ${name}`).toEqual([]);
}

describe('a real appliance sends them on every answer', () => {
  it.each([
    ['/ui/', 200],
    ['/ui/confirm', 200],
    ['/ui/deletions', 200],
    ['/ui/index.html', 200],
    [`/ui${ASSET}`, 200],
    ['/ui/version.json', 200],
    ['/ui', 302],
    ['/ui/assets/missing.js', 404],
    ['/ui/%E0%A4%A', 400],
  ] as const)('the screens: %s answers %i with the policy and the three', async (path, status) => {
    const answer = await ask(path);
    expect(answer.status, path).toBe(status);
    expectTheFour(answer, path);
  });

  it('a HEAD of a screen carries them too', async () => {
    const answer = await ask('/ui/confirm', { method: 'HEAD' });
    expect(answer.status).toBe(200);
    expectTheFour(answer, 'HEAD /ui/confirm');
  });

  it.each([
    ['/', 302],
    ['/healthz', 200],
    ['/version', 200],
    ['/status', 200],
    ['/no/such/route', 404],
  ] as const)('the rest: %s answers %i with them, as helmet gives the managed API its own', async (path, status) => {
    const answer = await ask(path);
    expect(answer.status, path).toBe(status);
    expectTheFour(answer, path);
  });

  it("the appliance's own refusals carry them: a name it does not answer to, and a cross-site write", async () => {
    const rebind = await ask('/ui/', { host: 'rebind.example' });
    expect(rebind.status).toBe(421);
    expectTheFour(rebind, '421');
    const crossSite = await ask(`/mappings/${MAPPING}/start`, {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect(crossSite.status).toBe(403);
    expectTheFour(crossSite, '403');
  });
});
