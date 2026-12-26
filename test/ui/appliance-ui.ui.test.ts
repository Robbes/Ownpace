// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// THE APPLIANCE'S SCREENS, UNDER THE POLICY IT SERVES THEM WITH (workplan
// 0158 T3; the owner, 2026-12-06: "5 yes").
//
// `managed-ui.ui.test.ts` asks whether the managed bundle runs under the
// policy the web image's nginx sends: its fixture server sends each file with
// the template's headers, and every page listens for
// `securitypolicyviolation`. This file asks the same of the appliance, with
// one difference that is the point: there is no stand-in for the server. The
// appliance IS the server (`apps/selfhost/src/static-ui.ts`), so the real one
// is started here, as `node apps/selfhost/src/index.ts` on PGlite, the way the
// payload's `start.mjs` and the Windows launcher start it, and it serves the
// bundle `build:selfhost` just built. The headers are read back from it, not
// from a file this test also reads.
//
// The policy it is held to is the managed image's, rendered from
// `apps/web/nginx.conf.template` without a sign-in host, as
// `scripts/what-a-browser-may-do-with-the-appliance.unit.test.ts` holds the
// appliance's constant to it. The listener is needed for the reason
// managed-ui gives: Chromium logs nothing to the console for an `eval` tried
// inside a try/catch, and zod's probe was exactly that. The first test opens
// a page and tries one, so a listener that hears nothing cannot pass the rest.
//
// The mapping points at port 1 and its schedule never fires: the screens are
// opened, not driven. Nothing here clicks anything that writes.

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';
import { envsubst, headersFor, parseNginx } from '../../scripts/nginx-config.mjs';

const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const DIST = join(REPO, 'apps/web/dist-selfhost');
const EXPLICIT_CHROMIUM = process.env.E2E_CHROMIUM ?? '/opt/pw-browsers/chromium';

/** The managed image's page headers, rendered without a sign-in host, as the appliance must send them. */
const TEMPLATE_PATH = 'apps/web/nginx.conf.template';
const MANAGED = Object.fromEntries(
  (
    headersFor(
      parseNginx(
        envsubst(readFileSync(join(REPO, TEMPLATE_PATH), 'utf8'), { API_UPSTREAM: 'api:3001', VITE_OIDC_ISSUER: '' }),
        TEMPLATE_PATH,
      ),
      '/',
    ) ?? []
  ).map((h) => [h.name.toLowerCase(), h.value.replace(/\s+;/g, ';').trim()]),
);
/** HSTS is the one the appliance leaves off (0158 D11). */
const EXPECTED = Object.fromEntries(Object.entries(MANAGED).filter(([name]) => name !== 'strict-transport-security'));

const MAPPING = '01580158-0158-4158-8158-015801580003';

/** The appliance's screens: every route of the operating UI a person reaches from its menu or a link. */
const SCREENS = [
  '/ui/confirm',
  '/ui/dashboard',
  '/ui/mappings',
  `/ui/mappings/${MAPPING}`,
  // The list of who writes (workplan 0188): off on a fresh appliance, so the
  // page mounts and says so. Its doors are apps/selfhost's own test's.
  `/ui/mappings/${MAPPING}/who-writes`,
  // The menu's page for it (0188 §6.5): it says that the list is not turned on here.
  '/ui/who-writes',
  '/ui/decisions',
  '/ui/people/implicit', // the appliance's one person: IMPLICIT_PERSON_ID in packages/shared/src/people.ts
  '/ui/deletions',
  '/ui/moves',
  '/ui/failures',
  '/ui/log',
  '/ui/verify',
  '/ui/report',
  '/ui/finish',
  '/ui/start',
  '/ui/setup',
  '/ui/connections',
  '/ui/docs',
  '/ui/no/such/screen',
];

let appliance: ChildProcess | undefined;
let BASE = '';
let browser: Browser;
const tempDirs: string[] = [];
const applianceLog: string[] = [];
/** Every violation any page of this file met. */
const violations: string[] = [];

/** Start the appliance as its launchers do, and resolve with the address it says it serves on. */
function startAppliance(env: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((ok, fail) => {
    const child = spawn(process.execPath, [join(REPO, 'apps/selfhost/src/index.ts')], {
      cwd: REPO,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    appliance = child;
    const timer = setTimeout(() => fail(new Error(`the appliance did not start:\n${applianceLog.join('')}`)), 120_000);
    const read = (chunk: Buffer): void => {
      applianceLog.push(chunk.toString());
      const m = /status server on (http:\/\/127\.0\.0\.1:\d+)/.exec(applianceLog.join(''));
      if (m) {
        clearTimeout(timer);
        ok(m[1]!);
      }
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', (code) => {
      clearTimeout(timer);
      fail(new Error(`the appliance exited (${code}) before it served:\n${applianceLog.join('')}`));
    });
  });
}

/** A new page that reports every policy violation it meets, from before the first script runs. */
async function newPage(own: string[], locale = 'en-GB'): Promise<Page> {
  const page = await browser.newPage({ locale });
  page.on('console', (m) => {
    if (m.type() === 'error' && m.text().startsWith('csp: ')) {
      own.push(m.text());
      violations.push(`${page.url()} ${m.text()}`);
    }
  });
  await page.addInitScript(() => {
    document.addEventListener(
      'securitypolicyviolation',
      (e) => console.error(`csp: ${e.effectiveDirective} ${e.blockedURI || '(inline)'} at ${e.sourceFile}:${e.lineNumber}`),
      true,
    );
  });
  return page;
}

beforeAll(async () => {
  // The bundle as it ships in the payload: built for the appliance, with no
  // API address of the developer's shell baked in.
  const env = { ...process.env };
  delete env.VITE_API_URL;
  execFileSync('pnpm', ['--filter', '@openmig/web', 'build:selfhost'], { cwd: REPO, env, stdio: 'pipe' });
  expect(existsSync(join(DIST, 'index.html')), 'build:selfhost produced no index.html').toBe(true);

  const cfg = mkdtempSync(join(tmpdir(), 'ownpace-appliance-ui-cfg-'));
  const data = mkdtempSync(join(tmpdir(), 'ownpace-appliance-ui-db-'));
  tempDirs.push(cfg, data);
  const dav = {
    type: 'caldav',
    url: 'http://127.0.0.1:1/remote.php/dav',
    user: 'nobody',
    auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
  };
  writeFileSync(
    join(cfg, 'mapping.json'),
    JSON.stringify({
      tenantId: '00000000-0000-4000-8000-000000000158',
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: dav,
      target: dav,
      domains: { calendar: { enabled: true, source: dav, target: dav } },
    }),
  );
  BASE = await startAppliance({
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    SELFHOST_PERSISTENCE: 'pglite',
    SELFHOST_PGLITE_DIR: data,
    CONFIG_DIR: cfg,
    SELFHOST_UI_DIR: DIST,
    HOST: '127.0.0.1',
    PORT: '0',
  });

  browser = await chromium.launch({
    ...(existsSync(EXPLICIT_CHROMIUM) ? { executablePath: EXPLICIT_CHROMIUM } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
}, 300_000);

afterAll(async () => {
  await browser?.close();
  if (appliance && appliance.exitCode === null) {
    const exited = new Promise<void>((done) => appliance!.once('exit', () => done()));
    appliance.kill('SIGTERM');
    await Promise.race([exited, new Promise((done) => setTimeout(done, 15_000))]);
    if (appliance.exitCode === null) appliance.kill('SIGKILL');
  }
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describe("the appliance's screens run under the policy it serves them with (workplan 0158 T3)", () => {
  it("is served with the managed image's policy, without a sign-in host, read back from the appliance", async () => {
    expect(EXPECTED['content-security-policy']).toMatch(/^default-src 'none'; script-src 'self';.*connect-src 'self';/);
    for (const path of ['/ui/', '/ui/confirm', '/ui/version.json']) {
      const res = await fetch(`${BASE}${path}`);
      expect(res.status, path).toBe(200);
      for (const [name, value] of Object.entries(EXPECTED)) expect(res.headers.get(name), `${path}: ${name}`).toBe(value);
      expect(res.headers.get('strict-transport-security'), path).toBeNull();
    }
    // And the bundle's own files, as the page loads them.
    const html = await (await fetch(`${BASE}/ui/`)).text();
    const assets = [...html.matchAll(/(?:src|href)="(\/ui\/assets\/[^"]+)"/g)].map((m) => m[1]!);
    expect(assets.length, 'index.html names no asset under /ui/assets/').toBeGreaterThan(0);
    for (const asset of assets) {
      const res = await fetch(`${BASE}${asset}`);
      expect(res.status, asset).toBe(200);
      expect(res.headers.get('content-security-policy'), asset).toBe(EXPECTED['content-security-policy']);
    }
  });

  it('hears a violation when there is one, so the pages below cannot pass by hearing nothing', async () => {
    const own: string[] = [];
    const page = await newPage(own);
    await page.goto(`${BASE}/ui/confirm`, { waitUntil: 'networkidle', timeout: 30_000 });
    // What the policy is for: a script in the page sending to a host that is
    // not the appliance's. (Not an `eval`: Playwright's `evaluate` is let
    // past the page's eval check, so it would prove nothing about the page.)
    await page.evaluate(() => {
      fetch('http://elsewhere.example/').catch(() => {
        // refused, as it should be
      });
    });
    await expect.poll(() => own.length, { timeout: 5_000 }).toBeGreaterThan(0);
    expect(own[0]).toMatch(/^csp: connect-src http:\/\/elsewhere\.example/);
    violations.length = 0; // the one this test made on purpose
    await page.close();
  });

  it('lands GET / on a screen, with no violation', async () => {
    const own: string[] = [];
    const page = await newPage(own);
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 30_000 });
    expect(new URL(page.url()).pathname).toMatch(/^\/ui\//);
    await expect.poll(() => page.locator('#root > *').count(), { timeout: 30_000 }).toBeGreaterThan(0);
    expect(own, '/ broke the policy').toEqual([]);
    await page.close();
  });

  it.each(SCREENS)('opens %s with no violation and one page heading', async (path) => {
    // The policy, the mount and the page's one heading (workplan 0159 §6 item
    // 1: where a screen draws an `h1` of its own, the bar's name is a line of
    // text, `Layout`'s BOTH_EDITIONS_OWN_H1_PREFIXES) are asked here. What
    // each screen says is test/e2e/selfhost-ui.e2e.test.ts's question, against
    // a stack with data.
    const own: string[] = [];
    const page = await newPage(own);
    const res = await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 30_000 });
    expect(res?.status(), `${path} did not load`).toBe(200);
    await expect.poll(() => page.locator('#root > *').count(), { timeout: 30_000 }).toBeGreaterThan(0);
    expect(own, `${path} broke the policy`).toEqual([]);
    const headings = await page.locator('h1').allInnerTexts();
    expect(headings, `${path}: the page's headings`).toHaveLength(1);
    await page.close();
  });

  /**
   * WHAT SOMEBODY'S OWN APPLIANCE SAYS OF THEIR PASSWORDS (2026-12-24). The
   * report said *we have deleted our copy* of a password that stood in the
   * appliance's own file, to the person who runs the appliance. Here because
   * the sentence is chosen where the bundle is built for this edition, which
   * the unit tests can only pretend.
   */
  it("says in a migration's report where the appliance keeps its credentials, and claims no deletion", async () => {
    const own: string[] = [];
    const page = await newPage(own, 'nl-NL');
    await page.goto(`${BASE}/ui/mappings/${MAPPING}/report`, { waitUntil: 'networkidle', timeout: 30_000 });
    const heading = page.getByRole('heading', { name: 'Toegang die u gaf en die alleen u kunt intrekken', exact: true });
    await heading.waitFor({ timeout: 30_000 });
    const said = await page.locator('section').filter({ has: heading }).innerText();
    expect(said).toContain('De inloggegevens die deze appliance hiervoor gebruikt, staan in haar eigen bestand');
    expect(said).toContain('Het verwijderen van de kopie bij Ownpace beëindigt het niet');
    expect(said).not.toMatch(/\b(?:wij|we|ons|onze)\b/i);
    expect(own, 'the report broke the policy').toEqual([]);
    await page.close();
  });

  it('broke it on no page this file opened', () => {
    expect(violations).toEqual([]);
  });
});
