// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIGN-IN THE GATE NEVER MADE (workplan 0158 T2; 0179 T9, 2026-12-23).
 *
 * Since v0.2.0-alpha.40 a browser signs in by a cookie no script can read:
 * the web app hands its token to `POST /api/session` once, and the browser
 * sends the cookie from then on. The managed smoke went on signing every
 * request with `Authorization: Bearer`, which the API reads first, and never
 * asked `/api/session`. So a cookie the web container's nginx did not pass on,
 * or one a browser refuses to keep, would have left nobody able to sign in on
 * a stack whose gate was green.
 *
 * The smoke's section *signing in by the cookie, as a browser does* walks it.
 * No pull request runs the gate (the maintainer dispatches it), so this runs
 * the section exactly as the script has it, with the real `curl`, against a
 * server in this process that answers with the API's OWN session routes and
 * sign-in check: a canned answer would only prove what the can says. What is
 * a stand-in is the list of people and the database's count of them.
 *
 *  - it passes against those routes, and asks them in the order a browser does;
 *  - it fails on each fault it exists to catch, one server per fault: an
 *    attribute missing, a cookie not passed on, another site's change let in or
 *    refused and made all the same, a proxy that drops whose page asks (0099),
 *    the app's own change refused, a sign-out that leaves the browser signed in,
 *    a sign-out that leaves its token a sign-in, and one that ends a sign-in
 *    nobody signed out of (workplan 0158, 2026-12-25);
 *  - the token and the cookie are never printed, and never on a command line
 *    of the section's own requests;
 *  - the person it adds is taken back, an earlier run's first.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = readFileSync(join(ROOT, 'deploy/compose/smoke-managed.sh'), 'utf8');

/** A function the smoke defines, exactly as written there. */
function defined(name: string): string {
  const oneLine = new RegExp(`^${name}\\(\\) \\{.*\\}$`, 'm').exec(script);
  if (oneLine) return oneLine[0];
  const block = new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}$`, 'm').exec(script);
  if (!block) throw new Error(`smoke-managed.sh no longer defines ${name}()`);
  return block[0];
}

/** The section, from its banner to the next one. */
const BANNER = '# ---------- signing in by the cookie, as a browser does (workplan 0158 T2; 0179 T9)';
const start = script.indexOf(BANNER);
const section = start < 0 ? '' : script.slice(start, script.indexOf('# ---------- ', start + BANNER.length));

const TENANT = 'b0000000-0000-4000-8000-000000000002';
const SUBJECT = '330194772417845251';
const NAME = 'Smoke run: signed in by the cookie';
const SECRET = 'a-secret-for-this-file-only';

// --------------------------------------------------- the API's own routes --

interface Req {
  method: string;
  path: string;
  headers: Record<string, string | string[] | undefined>;
  body?: { displayName?: string };
  params: Record<string, string>;
  userId?: string;
}
interface Res {
  append(name: string, value: string): Res;
  status(code: number): Res;
  json(body: unknown): void;
  send(body: string): void;
}
type Handler = (req: Req, res: Res, next: () => void) => unknown;
interface App {
  use(...handlers: unknown[]): void;
  get(path: string, ...handlers: Handler[]): void;
  post(path: string, ...handlers: Handler[]): void;
  delete(path: string, ...handlers: Handler[]): void;
  listen(port: number, host: string, done: () => void): Server;
}
const required = createRequire(join(ROOT, 'apps/api/package.json'));
const express = required('express') as (() => App) & { json(): Handler };
const jwt = required('jsonwebtoken') as { sign(claims: object, secret: string, options: object): string };

const saved = { ...process.env };
/** The list of ended sign-ins the API asks: what a sign-out writes, and what every verified token is asked about. */
interface EndedSignIns {
  wasEnded(token: string): Promise<boolean>;
  end(token: string, tokenEndsAt: Date | null): Promise<void>;
}
let sessionRoutes: unknown;
let signedIn: Handler;
let listIs: (list: EndedSignIns | null) => void;
let listInMemory: () => EndedSignIns;
beforeAll(async () => {
  delete process.env.JWT_ISSUER;
  process.env.JWT_SECRET = SECRET;
  process.env.WEB_URL = 'https://app.example.test';
  sessionRoutes = (await import('../apps/api/src/routes/session.ts')).default;
  const gate = await import('../apps/api/src/middleware/auth.ts');
  signedIn = gate.authenticateSubject as unknown as Handler;
  listIs = gate.__setEndedSignInsForTests;
  // No database here: the list is the one in memory, which names a sign-in as the database's does.
  listInMemory = (await import('../apps/api/src/__tests__/ended-sign-ins-in-memory.ts')).endedSignInsInMemory;
});
afterAll(() => {
  listIs(null);
  process.env = saved;
});

let signIns = 0;
/** A sign-in of its own each time: two for one person are two tokens. */
const tokenFor = (sub: string) =>
  jwt.sign({ sub, email: `${sub}@example.test`, jti: `sign-in-${++signIns}` }, SECRET, { algorithm: 'HS256', expiresIn: 3600 });

/** What is wrong with a stack, if anything: a step in front of the routes, or a route's own fault. */
interface Fault {
  readonly front?: Handler;
  /** The people a run before this one left. */
  readonly leftover?: number;
  /** Answer a change with 201 and keep nothing. */
  readonly forgets?: boolean;
  /** The token the section signs in and out with, where it is not a sign-in of the demo owner. */
  readonly token?: string;
  /** The demo owner's other sign-in, where it is not one of its own. */
  readonly other?: string;
  /** The list of ended sign-ins, where it is not one that works. */
  readonly list?: (working: EndedSignIns) => EndedSignIns;
}

/** Rewrites every `Set-Cookie` the routes answer with. */
const cookieAs =
  (rewrite: (value: string) => string | null, on: (req: Req) => boolean = () => true): Handler =>
  (req, res, next) => {
    const append = res.append.bind(res);
    res.append = (name, value) => {
      const said = name === 'Set-Cookie' && on(req) ? rewrite(value) : value;
      return said === null ? res : append(name, said);
    };
    next();
  };

/** A proxy that does not pass `Sec-Fetch-Site` on, for the requests `on` picks. */
const siteDropped =
  (on: (req: Req) => boolean = () => true): Handler =>
  (req, _res, next) => {
    if (on(req) && req.headers['sec-fetch-site'] === 'same-origin') req.headers['sec-fetch-site'] = undefined;
    next();
  };

/** Run the section against the API's routes with `fault` in front of them. */
async function run(fault: Fault = {}): Promise<{
  out: string;
  asked: string[];
  argv: string[];
  sql: string[];
  left: string[];
  token: string;
  other: string;
  fail: boolean;
}> {
  const working = listInMemory();
  listIs(fault.list ? fault.list(working) : working);
  const people = Array.from({ length: fault.leftover ?? 0 }, (_, i) => ({ id: `earlier-${i + 1}`, displayName: NAME }));
  const asked: string[] = [];
  const app = express();
  // What each request carried, before any fault touches it.
  app.use(((req, _res, next) => {
    if (req.path.startsWith('/test/')) return next();
    const by = req.headers.authorization ? 'the header' : req.headers.cookie ? 'the cookie' : 'nothing';
    const from = req.headers['sec-fetch-site'] ?? req.headers.origin ?? 'nowhere said';
    const page = req.headers['x-ownpace-signed-in-as'];
    asked.push(`${req.method} ${req.path} by ${by} from ${String(from)}${page ? `, a page of ${String(page)}` : ''}`);
    next();
  }) satisfies Handler);
  if (fault.front) app.use(fault.front);
  app.use(express.json());
  app.use('/api/session', sessionRoutes);
  app.get('/api/me', signedIn, (req, res) => res.json({ userId: req.userId, tenants: [{ tenantId: TENANT, role: 'owner' }] }));
  app.post('/api/people', signedIn, (req, res) => {
    const person = { id: `person-${people.length + 1}`, displayName: String(req.body?.displayName) };
    if (!fault.forgets) people.push(person);
    res.status(201).json({ ...person, migrations: [] });
  });
  app.delete('/api/people/:id', signedIn, (req, res) => {
    const at = people.findIndex((p) => p.id === req.params.id);
    if (at < 0) return res.status(404).json({ error: 'person_not_found' });
    people.splice(at, 1);
    return res.json({ deleted: true, unassigned: [] });
  });
  app.get('/test/count', (_req, res) => res.send(String(people.length)));
  app.get('/test/ids', (_req, res) => res.send(people.map((p) => p.id).join('\n')));

  const server = await new Promise<Server>((done) => {
    const s = app.listen(0, '127.0.0.1', () => done(s));
  });
  const web = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const dir = mkdtempSync(join(tmpdir(), 'smoke-cookie-'));
  // The section's own sign-in, which it signs out of, and the one every other section asks with.
  const token = fault.token ?? tokenFor(SUBJECT);
  const other = fault.other ?? tokenFor(SUBJECT);
  try {
    const program = [
      'set -uo pipefail',
      'fail=0',
      'SECTION=""',
      'FAIL_REASONS=""',
      `API="${web}"`,
      `WEB="${web}"`,
      `APPLY_TOKEN="${other}"`,
      `CK_TOKEN="${token}"`,
      `APPLY_TENANT="${TENANT}"`,
      `APPLY_SUBJECT="${SUBJECT}"`,
      `ARGV="${join(dir, 'argv')}"`,
      `SQL="${join(dir, 'sql')}"`,
      ': > "$ARGV"; : > "$SQL"',
      // The real curl, its command line written down, one call per line.
      'curl() { printf "%s " "$@" | tr "\\n" " " >> "$ARGV"; echo >> "$ARGV"; command curl "$@"; }',
      // The database, by the two questions the section has for it.
      'q() {',
      '  printf "%s\\n" "$1" >> "$SQL"',
      `  case "$1" in *"FROM person WHERE tenant_id = '${TENANT}' AND display_name = '${NAME}'") ;; *) echo "?"; return 0 ;; esac`,
      '  case "$1" in',
      '    "SELECT count(*) "*) command curl -sS "$WEB/test/count" ;;',
      '    "SELECT id "*) command curl -sS "$WEB/test/ids" ;;',
      '    *) echo "?" ;;',
      '  esac',
      '}',
      defined('looks_like_a_jwt'),
      defined('http'),
      defined('note'),
      defined('fail_at'),
      section,
      'echo "fail=$fail"',
      'printf "%s" "$FAIL_REASONS"',
    ].join('\n');
    writeFileSync(join(dir, 'run.sh'), program);
    // `spawn`, not `spawnSync`: the server answers from this process.
    const out = await new Promise<string>((done, failed) => {
      const env: NodeJS.ProcessEnv = { ...process.env };
      for (const name of ['http_proxy', 'https_proxy', 'all_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY']) delete env[name];
      // A script that hangs is stopped, and its case then fails on what it did not say.
      const child = spawn('bash', [join(dir, 'run.sh')], { stdio: ['ignore', 'pipe', 'pipe'], env, timeout: 30_000 });
      let said = '';
      child.stdout.on('data', (d: Buffer) => (said += d.toString()));
      child.stderr.on('data', (d: Buffer) => (said += d.toString()));
      child.on('error', failed);
      child.on('close', () => done(said));
    });
    const lines = (file: string) => readFileSync(join(dir, file), 'utf8').split('\n').filter(Boolean);
    return { out, asked, argv: lines('argv'), sql: lines('sql'), left: people.map((p) => p.id), token, other, fail: !out.includes('fail=0') };
  } finally {
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('the gate signs in by the cookie, as a browser does (0158 T2; 0179 T9)', () => {
  it('found the section, so the rest of this file is not vacuous', () => {
    expect(section).toContain('note "signing in by the cookie, as a browser does (0158 T2)"');
    expect(section.length).toBeGreaterThan(2000);
  });

  it("passes against the API's own routes", async () => {
    const { out, fail } = await run();
    expect(fail, out).toBe(false);
    for (const said of [
      'the token was handed over once and answered with a cookie: __Host-, HttpOnly, Secure, SameSite=Lax, on /, for this host alone',
      'the cookie alone signs the demo owner in',
      "another site's change is refused by its Sec-Fetch-Site (HTTP 403 cross_site), and nothing was written",
      "another site's change is refused by its Origin (HTTP 403 cross_site), and nothing was written",
      'a change from a page somebody else opened is refused (HTTP 409 somebody_else_signed_in), and nothing was written',
      "the same change from the app's own page is let through, and made",
      'signing out cleared the cookie, and the next read is nobody (HTTP 401 not_signed_in)',
      'the token that was signed out is refused when it is shown again, on the cookie and on a header (HTTP 401 signed_out)',
      "and the same person's other sign-in, which nobody signed out of, goes on",
    ]) {
      expect(out).toContain(said);
    }
  });

  it('asks as a browser asks, in its order, and reads nothing with a header', async () => {
    const { asked } = await run();
    expect(asked.filter((a) => !a.includes('by the header'))).toEqual([
      'POST /api/session by nothing from same-origin',
      'GET /api/me by the cookie from same-origin',
      'POST /api/people by the cookie from cross-site',
      'POST /api/people by the cookie from https://elsewhere.example',
      'POST /api/people by the cookie from same-origin, a page of somebody-else',
      `POST /api/people by the cookie from same-origin, a page of ${SUBJECT}`,
      'GET /api/session/end by the cookie from same-origin',
      'GET /api/me by nothing from same-origin',
      // The signed-out token, shown again on the cookie the browser dropped.
      'GET /api/me by the cookie from same-origin',
    ]);
    // The header shows the signed-out token once more, asks with the other
    // sign-in, and takes the person back.
    expect(asked.filter((a) => a.includes('by the header'))).toEqual([
      'GET /api/me by the header from nowhere said',
      'GET /api/me by the header from nowhere said',
      'DELETE /api/people/person-1 by the header from nowhere said',
    ]);
  });

  it('asks through the address of the web, where a browser is', () => {
    expect(section).toContain('"$WEB$2"');
    expect(section.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')).not.toMatch(/\$API\/api\/(session|me)\b/);
  });

  it('never prints the token or the cookie, whatever goes wrong, and never puts them on its command lines', async () => {
    const runs = [
      await run(),
      await run({ front: cookieAs((v) => v.split(';')[0]!) }),
      await run({ front: cookieAs(() => null, (req) => req.path.endsWith('/end')) }),
      await run({ front: siteDropped((req) => req.path === '/api/people') }),
    ];
    for (const { out, argv, token, other } of runs) {
      for (const held of [token, other]) {
        expect(out).not.toContain(held);
        expect(out).not.toContain(held.split('.')[2]);
      }
      const own = argv.filter((a) => !a.includes('Authorization: Bearer'));
      expect(own.length).toBeGreaterThan(3); // vacuity: its requests were written down
      expect(own.join('\n')).not.toContain(token.split('.')[2]);
    }
  });

  it.each([
    ['HttpOnly', (v: string) => v.replace('; HttpOnly', '')],
    ['Secure', (v: string) => v.replace('; Secure', '')],
    ['SameSite=Lax', (v: string) => v.replace('SameSite=Lax', 'SameSite=None')],
    ['Path=/', (v: string) => v.replace('Path=/', 'Path=/api')],
    ['the-__Host-prefix', (v: string) => v.replace('__Host-', '')],
    ['one-host-alone', (v: string) => `${v}; Domain=example.test`],
  ])('fails on a cookie that came without %s', async (lack, rewrite) => {
    const { out, fail } = await run({ front: cookieAs(rewrite) });
    expect(fail).toBe(true);
    expect(out).toContain(`the sign-in cookie came without: ${lack}\n`);
  });

  it('fails when the token is answered with no cookie, or not at all, and asks nothing after it', async () => {
    const none = await run({ front: cookieAs(() => null) });
    expect(none.fail).toBe(true);
    expect(none.out).toContain('handing the token over answered HTTP 204, and the browser holds no cookie');
    expect(none.asked).toEqual(['POST /api/session by nothing from same-origin']);

    const refused = await run({ token: tokenFor(SUBJECT).replace(/[^.]+$/, 'forged') });
    expect(refused.fail).toBe(true);
    expect(refused.out).toContain('handing the token over answered HTTP 401 invalid_token, and the browser holds no cookie');

    // A proxy that does not say where the request came from: the hand-over is refused.
    const unsaid = await run({ front: siteDropped() });
    expect(unsaid.fail).toBe(true);
    expect(unsaid.out).toContain('handing the token over answered HTTP 403 cross_site, and the browser holds no cookie');
  });

  it('fails when the sign-in above gave no token, or no second one, and hands nothing over', async () => {
    for (const none of [{ token: 'no token was given' }, { other: 'no token was given' }]) {
      const { out, asked, fail } = await run(none);
      expect(fail).toBe(true);
      expect(out).toContain("the sign-in above gave no token, or no second one of this section's own, so there is none to hand over");
      expect(asked).toEqual([]);
    }
  });

  it('fails, and signs nobody out, when its own sign-in is the one every other section asks with', async () => {
    const one = tokenFor(SUBJECT);
    const { out, asked, fail } = await run({ token: one, other: one });
    expect(fail).toBe(true);
    expect(out).toContain("the second sign-in gave the first one's token again");
    expect(asked).toEqual([]);
  });

  it('fails when a sign-out leaves its token a sign-in', async () => {
    // A list that writes nothing: the sign-out clears the cookie, and the token goes on.
    const { out, fail } = await run({ list: (working) => ({ wasEnded: working.wasEnded, end: async () => {} }) });
    expect(fail).toBe(true);
    expect(out).toContain('signing out cleared the cookie, and the next read is nobody (HTTP 401 not_signed_in)');
    expect(out).toContain('the signed-out token, shown again, answered HTTP 200 on the cookie and HTTP 200  on a header');
    expect(out).toContain('a token is still a sign-in after its person signed out');
  });

  it('fails when a sign-out ends a sign-in that nobody signed out of', async () => {
    // A list that, once anything is written, says every token was ended.
    let any = false;
    const { out, fail } = await run({
      list: (working) => ({
        wasEnded: async (token) => any || working.wasEnded(token),
        end: async (token, ends) => {
          any = true;
          await working.end(token, ends);
        },
      }),
    });
    expect(fail).toBe(true);
    expect(out).toContain('the token that was signed out is refused when it is shown again');
    expect(out).toContain("the same person's other sign-in answered HTTP 401 after the sign-out");
    expect(out).toContain('signing out ended a sign-in that nobody signed out of');
  });

  it('fails when the cookie does not reach the API, as behind a proxy that drops it', async () => {
    const { out, fail } = await run({ front: (req, _res, next) => ((req.headers.cookie = undefined), next()) });
    expect(fail).toBe(true);
    expect(out).toContain('GET /api/me with the cookie alone answered HTTP 401 not_signed_in');
  });

  it('fails when the cookie signs in somebody else', async () => {
    const { out, fail } = await run({ front: cookieAs((v) => v.replace(/=[^;]+/, `=${tokenFor('somebody-else')}`)) });
    expect(fail).toBe(true);
    expect(out).toContain('GET /api/me with the cookie alone answered HTTP 200, for another person');
  });

  it.each([
    ['Sec-Fetch-Site', 'cross-site'],
    ['Origin', 'https://elsewhere.example'],
  ])("fails when another site's change is let through by its %s", async (sign, value) => {
    const { out, fail } = await run({
      front: (req, _res, next) => {
        if (req.headers[sign.toLowerCase()] === value) req.headers['sec-fetch-site'] = 'same-origin';
        next();
      },
    });
    expect(fail).toBe(true);
    expect(out).toContain(`another site's change, by its ${sign}, answered HTTP 201`);
  });

  it("fails when another site's change is refused and made all the same", async () => {
    let made = 0;
    const { out, fail } = await run({
      front: (req, res, next) => {
        // The refusal answered, and the route run behind it.
        if (req.method === 'POST' && req.path === '/api/people' && req.headers['sec-fetch-site'] === 'cross-site') {
          made += 1;
          const token = String(req.headers.cookie).split('=')[1];
          req.headers.cookie = undefined;
          req.headers.authorization = `Bearer ${token}`;
          const status = res.status.bind(res);
          res.status = () => status(403);
          const json = res.json.bind(res);
          res.json = () => json({ error: 'cross_site', message: 'Refused' });
        }
        next();
      },
    });
    expect(made).toBe(1);
    expect(fail).toBe(true);
    expect(out).toContain("another site's change, by its Sec-Fetch-Site, answered HTTP 403 cross_site, with 1 added");
  });

  it('fails when nobody passes on whose page asks: the change of a page left open is made', async () => {
    const { out, fail, left } = await run({ front: (req, _res, next) => ((req.headers['x-ownpace-signed-in-as'] = undefined), next()) });
    expect(fail).toBe(true);
    expect(out).toContain('a change from a page somebody else opened answered HTTP 201, with 1 added');
    // Taken back there, so what follows still counts its own.
    expect(out).toContain("the same change from the app's own page is let through, and made");
    expect(left).toEqual([]);
  });

  it("fails when the app's own change is refused, or answered and not made", async () => {
    const refused = await run({ front: siteDropped((req) => req.path === '/api/people') });
    expect(refused.fail).toBe(true);
    expect(refused.out).toContain("the same change from the app's own page answered HTTP 403 cross_site, with 0 added");

    const forgot = await run({ forgets: true });
    expect(forgot.fail).toBe(true);
    expect(forgot.out).toContain("the same change from the app's own page answered HTTP 201, with 0 added");
  });

  it('fails when signing out leaves the browser its cookie, or clears one of another name', async () => {
    const kept = await run({ front: cookieAs(() => null, (req) => req.path.endsWith('/end')) });
    expect(kept.fail).toBe(true);
    expect(kept.out).toContain('signing out answered HTTP 303, and the browser still holds its cookie');
    // Since 2026-12-25 the cookie it kept holds a token the sign-out ended.
    expect(kept.out).toContain('the read after it answered HTTP 401 signed_out: the browser kept its cookie, and the token in it is ended');
    expect(kept.out).not.toContain('a browser that signed out is still signed in');

    // A browser that keeps its cookie, on a stack whose sign-out ends nothing: still signed in.
    const still = await run({
      front: cookieAs(() => null, (req) => req.path.endsWith('/end')),
      list: (working) => ({ wasEnded: working.wasEnded, end: async () => {} }),
    });
    expect(still.fail).toBe(true);
    expect(still.out).toContain('the read after it answered HTTP 200');
    expect(still.out).toContain('a browser that signed out is still signed in');

    const other = await run({
      front: cookieAs((v) => v.replace('ownpace-session', 'ownpace-other'), (req) => req.path.endsWith('/end')),
    });
    expect(other.fail).toBe(true);
    expect(other.out).toContain('the browser still holds its cookie');
  });

  it.each([
    ['Secure', (v: string) => v.replace('; Secure', '')],
    ['Path=/', (v: string) => v.replace('Path=/', 'Path=/api')],
  ])('fails when the cookie that signs out came without %s: a browser throws that away and keeps the one it holds', async (lack, rewrite) => {
    const { out, fail } = await run({ front: cookieAs(rewrite, (req) => req.path.endsWith('/end')) });
    expect(fail).toBe(true);
    expect(out).toContain(`the cookie that signs out came without: ${lack}\n`);
  });

  it("takes back an earlier run's person first, and its own after", async () => {
    const { out, asked, left, fail } = await run({ leftover: 2 });
    expect(fail, out).toBe(false);
    expect(asked.slice(0, 3)).toEqual([
      'DELETE /api/people/earlier-1 by the header from nowhere said',
      'DELETE /api/people/earlier-2 by the header from nowhere said',
      'POST /api/session by nothing from same-origin',
    ]);
    expect(left).toEqual([]);
  });
});
