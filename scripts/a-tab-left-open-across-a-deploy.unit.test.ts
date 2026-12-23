// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TAB LEFT OPEN ACROSS A DEPLOY (workplan 0145).
 *
 * The build names every script and stylesheet by its contents
 * (`/assets/Billing-D1U_cgtb.js`), and a deploy replaces them all. A tab that
 * stayed open asks for an old name the first time it opens a part it had not
 * loaded yet. The web image's nginx (`apps/web/nginx.conf.template`) answered
 * that with the page in the file's place, a 200 as `text/html`. The browser
 * refused it as a script, and the whole app went blank. And only
 * `version.json` said how long it may be kept, so a browser could go on using
 * last week's page, which names files this week's image does not have.
 *
 * The appliance has served the same bundle right since workplan 0145
 * (`apps/selfhost/src/static-ui.ts`). So this holds the two to one rule, by
 * asking the appliance and reading the template:
 *
 * - **a hashed file that is gone is a 404**, never the page;
 * - **a hashed file that is there is kept for a year, and never asked again**:
 *   its name is its contents. The line stands without `always`, so a 404 is
 *   not kept: a way back to the release before brings the file again;
 * - **the page, and `version.json`, are asked again every time**, so a visit
 *   after a deploy gets the page that names the new files.
 *
 * One rule of the appliance's is NOT taken over: that any address with an
 * extension is a file. On managed a grant link is `<id>.<secret>`, so that rule
 * would answer every link with a 404. This holds that too.
 *
 * AND THE APP'S OWN FILES GO OUT COMPRESSED, AND NOTHING ELSE DOES. The
 * template had no `gzip` line, so a first visit took 2 MB of script where
 * gzip makes it 0.57 MB. The API's answers stay as they are: one can hold
 * something secret beside something a stranger chose, and the size of such an
 * answer, compressed, gives the secret away bit by bit (BREACH). So `gzip on`
 * stands in the locations that serve files, never above them, where `/api/`
 * would inherit it, and `/api/` says `off`.
 *
 * The template is read as nginx reads it (`./nginx-config.mjs`), on every
 * machine, and run on the real nginx where the machine has one
 * (`./nginx-on-this-machine.ts`), as `what-a-browser-may-do-with-the-app` does.
 * That guard holds the five security headers on each of these answers, the 404
 * among them. What the app says when a part of it does not load is
 * `apps/web/src/components/a-part-that-did-not-load.unit.test.tsx`'s.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, get, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { serveUi, UI_MOUNT } from '../apps/selfhost/src/static-ui.ts';
import { chooseLocation, envsubst, headersFor, parseNginx, type NginxNode } from './nginx-config.mjs';
import { nginxBinary, serveTheTemplate, type AppNginx } from './nginx-on-this-machine.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE_PATH = 'apps/web/nginx.conf.template';
const TEMPLATE = readFileSync(join(ROOT, TEMPLATE_PATH), 'utf8');

/** A grant link's one segment, `<id>.<secret>`: it has a dot, and it is no file. NOT A CREDENTIAL. */
const LINK = 'a0000000-0000-4000-8000-0000000000f1.not-a-secret';

const HASHED = '/assets/index-abc123.js';
const HASHED_CSS = '/assets/index-abc123.css';
/** A file of the build before: its name is gone. */
const GONE = '/assets/Billing-gone0000.js';
/** Addresses the page answers, the links' among them. */
const PAGES = ['/', '/index.html', '/login', '/billing', `/grant/${LINK}`, `/view/${LINK}`, '/no/such/page'];
/** Addresses nginx hands to the API. */
const API = ['/api/health', '/api/me', `/api/grant/${LINK}`];

const KEPT_FOR_A_YEAR = 'public, max-age=31536000, immutable';
const ASKED_AGAIN = 'no-cache';

/** What the image defines, which its template step substitutes. */
const DEFINED = { API_UPSTREAM: 'api:3001', VITE_OIDC_ISSUER: 'https://id.example.test' };
const TOP = parseNginx(envsubst(TEMPLATE, DEFINED), TEMPLATE_PATH);
const SERVER = TOP.find((n) => n.name === 'server')?.children ?? [];

/** The blocks nginx reads for a URI, the innermost first: the locations chosen, the server, the file. */
function levels(uri: string): ReadonlyArray<readonly NginxNode[]> {
  const chosen = chooseLocation(SERVER, uri)?.path ?? [];
  return [...chosen.map((l) => l.children ?? []).reverse(), SERVER, TOP];
}

/** A directive's arguments for a URI, by nginx's inheritance: the innermost level that says it. */
function said(uri: string, name: string): readonly string[] | undefined {
  for (const level of levels(uri)) {
    const own = level.filter((n) => n.name === name);
    if (own.length > 0) return own.at(-1)!.args;
  }
  return undefined;
}

/** How long a browser may keep the answer for a URI, and whether an error page says so too. */
function kept(uri: string): { value: string; always: boolean } | undefined {
  const line = (headersFor(TOP, uri) ?? []).find((h) => h.name.toLowerCase() === 'cache-control');
  return line === undefined ? undefined : { value: line.value, always: line.always };
}

/** Every block at every depth. */
const everywhere = (nodes: readonly NginxNode[]): NginxNode[] => nodes.flatMap((n) => [n, ...everywhere(n.children ?? [])]);

describe('a file of the build before is not the page', () => {
  it('answers a hashed name that is gone with a 404', () => {
    expect(said(GONE, 'try_files'), `${TEMPLATE_PATH} answers ${GONE} with something in its place`).toEqual(['$uri', '=404']);
  });

  it.each(PAGES)('and %s with the page, a link with a dot in it too', (uri) => {
    expect(said(uri, 'try_files')?.at(-1), uri).toBe('/index.html');
  });
});

describe('what a browser may keep', () => {
  it.each([HASHED, HASHED_CSS])('%s: a year, without asking again', (uri) => {
    expect(kept(uri)?.value, uri).toBe(KEPT_FOR_A_YEAR);
  });

  it('but never a 404 for one: that line is the one without `always`', () => {
    expect(kept(GONE)?.always, `${TEMPLATE_PATH} would have a browser keep a 404 for a year`).toBe(false);
  });

  it.each([...PAGES, '/version.json'])('%s: only after asking again', (uri) => {
    expect(kept(uri), uri).toEqual({ value: ASKED_AGAIN, always: true });
  });
});

describe('the appliance answers the same bundle the same way', () => {
  let ui = '';
  let appliance: Server | undefined;
  let port = 0;

  beforeAll(async () => {
    ui = mkdtempSync(join(tmpdir(), 'ownpace-open-tab-'));
    mkdirSync(join(ui, 'assets'));
    for (const [path, text] of [
      ['index.html', '<!doctype html><title>app</title>\n'],
      ['version.json', '{"version":"0.0.0","commit":""}\n'],
      [HASHED, 'export {};\n'],
      [HASHED_CSS, 'body{}\n'],
    ] as const) {
      writeFileSync(join(ui, path), text);
    }
    appliance = createServer((req, res) => void serveUi(req, res, { rootDir: ui }));
    await new Promise<void>((done) => appliance!.listen(0, '127.0.0.1', done));
    const at = appliance.address();
    port = typeof at === 'object' && at ? at.port : 0;
  });

  afterAll(async () => {
    await new Promise<void>((done) => (appliance ? appliance.close(() => done()) : done()));
    if (ui) rmSync(ui, { recursive: true, force: true });
  });

  it('keeps each file as long', async () => {
    for (const uri of [HASHED, HASHED_CSS, '/', '/login', '/version.json']) {
      const answer = await ask(port, `${UI_MOUNT}${uri}`);
      expect(answer.status, uri).toBe(200);
      expect(answer.header('cache-control'), uri).toBe(kept(uri)?.value);
    }
  });

  it('and answers a name that is gone with a 404 nobody is told to keep', async () => {
    const answer = await ask(port, `${UI_MOUNT}${GONE}`);
    expect(answer.status).toBe(404);
    expect(answer.header('cache-control')).toBeUndefined();
  });
});

describe("the app's own files go out compressed, and nothing else does", () => {
  it.each([...PAGES, HASHED, HASHED_CSS])('%s: compressed', (uri) => {
    expect(said(uri, 'gzip'), uri).toEqual(['on']);
  });

  it.each(API)('%s: never, and the location says so itself', (uri) => {
    const own = chooseLocation(SERVER, uri)?.path.at(-1)?.children ?? [];
    expect(own.some((n) => n.name === 'proxy_pass'), `${uri} does not reach the API`).toBe(true);
    expect(own.filter((n) => n.name === 'gzip').map((n) => n.args), uri).toEqual([['off']]);
  });

  it('switches it on in a location, never above one, where a location added later would inherit it', () => {
    const above = [...TOP, ...SERVER].filter((n) => n.name === 'gzip');
    expect(above, `${TEMPLATE_PATH} says gzip above its locations`).toEqual([]);
    for (const location of everywhere(TOP).filter((n) => n.name === 'location')) {
      const body = location.children ?? [];
      const on = body.some((n) => n.name === 'gzip' && n.args[0] === 'on');
      const proxies = body.some((n) => n.name.endsWith('_pass'));
      expect(on && proxies, `location ${location.args.join(' ')} compresses what it proxies`).toBe(false);
    }
  });

  it.each(['text/css', 'text/javascript', 'application/javascript'])(
    'names %s, whichever of the two a script is served as',
    (type) => {
      expect(said(HASHED, 'gzip_types')).toContain(type);
    },
  );

  it('leaves HTML out of the list: nginx always compresses it, and warns when it is named', () => {
    expect(said('/', 'gzip_types')).not.toContain('text/html');
  });

  it('says Vary, skips what is too small to win anything, and does not stop for a front that says Via', () => {
    for (const uri of ['/', HASHED]) {
      expect(said(uri, 'gzip_vary'), uri).toEqual(['on']);
      expect(said(uri, 'gzip_min_length'), uri).toEqual(['1024']);
      expect(said(uri, 'gzip_proxied'), uri).toEqual(['any']);
    }
  });
});

// ---------------------------------------------------------------------------
// And the real nginx, where the machine has one
// ---------------------------------------------------------------------------

interface Answer {
  readonly status: number;
  readonly body: Buffer;
  header(name: string): string | undefined;
}

function ask(port: number, path: string, headers: Readonly<Record<string, string>> = {}): Promise<Answer> {
  return new Promise((ok, fail) => {
    get({ host: '127.0.0.1', port, path, headers: { host: 'app.example.test', ...headers } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () =>
        ok({
          status: res.statusCode ?? 0,
          body: Buffer.concat(chunks),
          header: (name) => {
            const value = res.headers[name];
            return Array.isArray(value) ? value.join(', ') : value;
          },
        }),
      );
    }).on('error', fail);
  });
}

const NGINX = nginxBinary();
const AS_A_BROWSER = { 'accept-encoding': 'gzip, deflate, br, zstd' };

/** Files over the size from which nginx compresses, and one under it. */
const PAGE = `<!doctype html><title>app</title><!--${' the page'.repeat(200)} -->\n`;
const SCRIPT = `export const words = [${'"the same words again", '.repeat(200)}];\n`;
const STYLES = '.a{color:red}\n'.repeat(200);
const SMALL = 'export {};\n';
/** An answer of the API's nginx would gladly compress. */
const SECRET = JSON.stringify({ rows: Array.from({ length: 200 }, () => 'something secret') });

describe.skipIf(NGINX === undefined)('and the real nginx does so', () => {
  let served: AppNginx | undefined;
  let upstream: Server | undefined;
  let port = 0;

  beforeAll(async () => {
    upstream = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(SECRET) });
      res.end(SECRET);
    });
    await new Promise<void>((done) => upstream!.listen(0, '127.0.0.1', done));
    const at = upstream.address();
    served = await serveTheTemplate({
      nginx: NGINX!,
      template: TEMPLATE,
      defined: { ...DEFINED, API_UPSTREAM: `127.0.0.1:${typeof at === 'object' && at ? at.port : 0}` },
      files: {
        'index.html': PAGE,
        'version.json': '{"version":"0.0.0","commit":""}\n',
        'assets/index-abc123.js': SCRIPT,
        'assets/index-abc123.css': STYLES,
        'assets/small-abc123.js': SMALL,
      },
    });
    port = served.port;
  }, 30_000);

  afterAll(async () => {
    await served?.remove();
    await new Promise<void>((done) => (upstream ? upstream.close(() => done()) : done()));
  });

  it('a hashed name that is gone: 404, not the page, and nothing says to keep it', async () => {
    const answer = await ask(port, GONE);
    expect(answer.status).toBe(404);
    expect(answer.body.toString()).not.toContain('<title>app</title>');
    expect(answer.header('cache-control')).toBeUndefined();
  });

  it('a hashed file: kept for a year', async () => {
    for (const uri of [HASHED, HASHED_CSS]) {
      const answer = await ask(port, uri);
      expect(answer.status, uri).toBe(200);
      expect(answer.header('cache-control'), uri).toBe(KEPT_FOR_A_YEAR);
    }
  });

  it('the page, at a link with a dot too: asked again, and a 304 while it is the same', async () => {
    for (const uri of ['/', '/billing', `/grant/${LINK}`]) {
      const answer = await ask(port, uri, AS_A_BROWSER);
      expect(answer.status, uri).toBe(200);
      expect(gunzipSync(answer.body).toString(), uri).toBe(PAGE);
      expect(answer.header('cache-control'), uri).toBe(ASKED_AGAIN);
      const again = await ask(port, uri, { ...AS_A_BROWSER, 'if-none-match': answer.header('etag') ?? 'none' });
      expect(again.status, `${uri}, asked again`).toBe(304);
      expect(again.header('cache-control'), `${uri}, asked again`).toBe(ASKED_AGAIN);
    }
  });

  it('compresses the script, the stylesheet and the page for a browser that asks, and says Vary to everyone', async () => {
    for (const [uri, text] of [
      [HASHED, SCRIPT],
      [HASHED_CSS, STYLES],
      ['/', PAGE],
    ] as const) {
      const small = await ask(port, uri, AS_A_BROWSER);
      expect(small.header('content-encoding'), uri).toBe('gzip');
      expect(small.header('vary'), uri).toBe('Accept-Encoding');
      expect(small.body.length, uri).toBeLessThan(text.length / 2);
      expect(gunzipSync(small.body).toString(), uri).toBe(text);

      const whole = await ask(port, uri);
      expect(whole.header('content-encoding'), uri).toBeUndefined();
      expect(whole.header('vary'), uri).toBe('Accept-Encoding');
      expect(whole.body.toString(), uri).toBe(text);

      const throughAFront = await ask(port, uri, { ...AS_A_BROWSER, via: '1.1 front.example.test' });
      expect(throughAFront.header('content-encoding'), `${uri} through a front that says Via`).toBe('gzip');
    }
  });

  it('leaves a small file as it is', async () => {
    const answer = await ask(port, '/assets/small-abc123.js', AS_A_BROWSER);
    expect(answer.header('content-encoding')).toBeUndefined();
    expect(answer.body.toString()).toBe(SMALL);
  });

  it("never compresses the API's answer, however it is asked", async () => {
    for (const uri of API) {
      const answer = await ask(port, uri, AS_A_BROWSER);
      expect(answer.status, uri).toBe(200);
      expect(answer.header('content-encoding'), uri).toBeUndefined();
      expect(answer.body.toString(), uri).toBe(SECRET);
    }
  });
});
