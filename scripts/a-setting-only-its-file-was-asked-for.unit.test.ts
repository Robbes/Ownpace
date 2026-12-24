// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SETTING ONLY ITS FILE WAS ASKED FOR (workplans 0145, 0138, 0108 T8 (e) and
 * 0143 T2d; 2026-12-24).
 *
 * Four things alpha.42 and alpha.43 changed were held by tests that read a
 * file or call a function, and by nothing that asks the stack that runs:
 *
 *  - how the web image's nginx sends the app's files: the template is read, and
 *    run where a machine has nginx, but not in the image, with the build in it;
 *  - how many connections PostgreSQL takes: `managed.yml` says it, and a
 *    database that was not made again since goes on with its old number;
 *  - that Microsoft is asked which account, and told none;
 *  - that a time on an operator's page is in the form the API's description
 *    promises, where the driver answers in PostgreSQL's own.
 *
 * `deploy/compose/smoke-managed.sh` asks each of the running stack now. No pull
 * request runs it, so this runs those pieces of it as they are written there,
 * against stand-ins: each passes on a stack that does what the files say, and
 * fails on one that does not. For the web image the stand-in answers by the
 * template itself (`./nginx-config.mjs`), and what is broken is one line of it.
 */

import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { microsoftConsentUrl } from '../apps/api/src/routes/migrations/microsoft-consent.ts';
import { SCOPE_MANIFEST } from '../packages/shared/src/scope-manifest.ts';
import { chooseLocation, envsubst, headersFor, parseNginx, type NginxNode } from './nginx-config.mjs';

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

/** The smoke from `first`, which stands in it once, up to the next `end`. */
function piece(first: string, end: string): string {
  const times = script.split(first).length - 1;
  if (times !== 1) throw new Error(`smoke-managed.sh has \`${first}\` ${times} times, and this needs it once`);
  const start = script.indexOf(first);
  const stop = script.indexOf(end, start);
  if (stop < 0) throw new Error(`smoke-managed.sh has no \`${end}\` after \`${first}\``);
  return script.slice(start, stop);
}

/** Run a piece of the smoke after `setup`, its words and whether it failed. */
async function run(setup: readonly string[], section: string): Promise<{ out: string; fail: boolean }> {
  const dir = mkdtempSync(join(tmpdir(), 'smoke-setting-'));
  try {
    const program = ['set -uo pipefail', 'fail=0', 'SECTION=""', 'FAIL_REASONS=""', ...setup, defined('note'), defined('fail_at'), section, 'echo "fail=$fail"'];
    writeFileSync(join(dir, 'run.sh'), program.join('\n'));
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
    return { out, fail: !out.endsWith('fail=0\n') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A value for the program, whatever is in it. */
const quoted = (value: string): string => `'${value.replaceAll("'", `'\\''`)}'`;

// ------------------------------------------------------- the app's files --

const TEMPLATE_PATH = 'apps/web/nginx.conf.template';
const TEMPLATE = readFileSync(join(ROOT, TEMPLATE_PATH), 'utf8');
const ENTRY = '/assets/index-abc123.js';
const FILES: Record<string, { type: string; text: string }> = {
  '/index.html': { type: 'text/html', text: `<!doctype html><html><script type="module" src="${ENTRY}"></script></html>\n` },
  '/version.json': { type: 'application/json', text: '{"version":"0.0.0","commit":""}\n' },
  [ENTRY]: { type: 'application/javascript', text: `export const words = [${'"the same words again", '.repeat(200)}];\n` },
};

/** The web image, answering by its template: the files, the page in their place, the API behind it. */
function image(template: string, answerOfTheApi: string): Server {
  const top = parseNginx(envsubst(template, { API_UPSTREAM: 'api:3001', VITE_OIDC_ISSUER: 'https://id.example.test' }), TEMPLATE_PATH);
  const server = top.find((n) => n.name === 'server')?.children ?? [];
  const answer = (uri: string) => {
    const chosen = chooseLocation(server, uri)?.path ?? [];
    const levels: ReadonlyArray<readonly NginxNode[]> = [...chosen.map((l) => l.children ?? []).reverse(), server, top];
    const said = (name: string): readonly string[] =>
      levels.map((level) => level.filter((n) => n.name === name)).find((own) => own.length > 0)?.at(-1)?.args ?? [];
    const proxied = said('proxy_pass').length > 0;
    const file = proxied
      ? { type: 'application/json', text: answerOfTheApi }
      : said('try_files').reduce<{ type: string; text: string } | undefined>((found, arg) => found ?? FILES[arg === '$uri' ? uri : arg], undefined);
    const status = file ? 200 : 404;
    const { type, text } = file ?? { type: 'text/html', text: '404 Not Found' };
    const headers: Record<string, string> = { 'content-type': type };
    // Only the lines with `always` are on an error.
    for (const h of proxied ? [] : (headersFor(top, uri) ?? [])) if (h.always || status === 200) headers[h.name] = h.value;
    const compresses =
      said('gzip')[0] === 'on' && text.length >= Number(said('gzip_min_length')[0]) && (type === 'text/html' || said('gzip_types').includes(type));
    if (compresses && said('gzip_vary')[0] === 'on') headers['vary'] = 'Accept-Encoding';
    return { status, headers, text, compresses };
  };
  return createServer((req, res) => {
    const { status, headers, text, compresses } = answer(new URL(req.url ?? '/', 'http://app.example.test').pathname);
    const gzip = compresses && String(req.headers['accept-encoding'] ?? '').includes('gzip');
    res.writeHead(status, gzip ? { ...headers, 'content-encoding': 'gzip' } : headers);
    res.end(gzip ? gzipSync(text) : text);
  });
}

const SENT = piece(`note "how the app's files are sent (0145)"`, '# ROOM FOR EVERY CONNECTION THIS STACK CAN OPEN');

/** The section against an image built from the template with `line` in place of `was`. */
async function sent(was = '', line = '', over: { page?: string; answer?: string } = {}) {
  // Each change is made in the one place it is about, or not at all.
  if (was !== '' && TEMPLATE.split(was).length !== 2) throw new Error(`${TEMPLATE_PATH} has this ${TEMPLATE.split(was).length - 1} times:\n${was}`);
  const server = image(was === '' ? TEMPLATE : TEMPLATE.replace(was, () => line), over.answer ?? JSON.stringify(SCOPE_MANIFEST));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const web = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return await run([`WEB="${web}"`, `web_root=${quoted(over.page ?? FILES['/index.html']!.text)}`], SENT);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
}

/** A location's own lines as the template has them, from its first to its `try_files`, comments and all. */
function lines(location: string): string {
  const start = TEMPLATE.indexOf(`  location ${location} {\n`);
  const end = TEMPLATE.indexOf('\n  }\n', start);
  if (start < 0 || end < 0) throw new Error(`${TEMPLATE_PATH} has no location ${location}`);
  return TEMPLATE.slice(start, end);
}
/** The change of one line inside one location. */
function inside(location: string, was: string, line: string): [string, string] {
  const own = lines(location);
  if (own.split(was).length !== 2) throw new Error(`location ${location} has \`${was}\` ${own.split(was).length - 1} times`);
  return [own, own.replace(was, () => line)];
}

describe.concurrent("the gate asks the web image how it sends the app's files (0145)", () => {
  it('passes on an image that does what its template says', async () => {
    const { out, fail } = await sent();
    expect(fail, out).toBe(false);
    expect(out).toContain("the app's script goes out compressed and is kept, one that is gone is a 404, the page is asked for again, and no answer of the API is compressed");
  });

  it.each<[string, () => [string, string], string]>([
    ['the script goes out as it is', () => inside('/assets/', '    gzip on;\n', ''), `${ENTRY} was to be sent with: content-encoding: gzip`],
    ['nothing says that it may be kept', () => inside('/assets/', 'public, max-age=31536000, immutable', 'no-cache'), 'cache-control: public, max-age=31536000, immutable'],
    ['the page answers for a file that is gone', () => inside('/assets/', 'try_files $uri =404', 'try_files $uri /index.html'), '-00000000.js was to be sent with: HTTP 404, no cache-control'],
    ['a browser is told to keep the 404', () => inside('/assets/', 'max-age=31536000, immutable"', 'max-age=31536000, immutable" always'), '-00000000.js was to be sent with: no cache-control'],
    ['a browser may go on with the page it has', () => inside('/', '    add_header Cache-Control "no-cache" always;\n', ''), '/ was to be sent with: cache-control: no-cache'],
    ['a browser may go on with the version it has', () => inside('= /version.json', '    add_header Cache-Control "no-cache" always;\n', ''), '/version.json was to be sent with: cache-control: no-cache'],
    ['an answer of the API is compressed', () => inside('/api/', 'gzip off;', 'gzip on;'), '/api/scope-manifest was to be sent with: no content-encoding'],
    ['nothing says that the answer differs by what is accepted', () => ['  gzip_vary on;', '  gzip_vary off;'], 'was to be sent with: vary: Accept-Encoding'],
  ])('fails when %s', async (_what, change, said) => {
    const { out, fail } = await sent(...change());
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
  });

  it('fails when the page names no script, and when the answer of the API is too short to say anything', async () => {
    const none = await sent('', '', { page: '<!doctype html><html></html>' });
    expect(none.fail).toBe(true);
    expect(none.out).toContain('no /assets/*.js in the page at');

    const short = await sent('', '', { answer: '{"ok":true}' });
    expect(short.fail).toBe(true);
    expect(short.out).toContain('/api/scope-manifest is 11 byte(s): too short for nginx to compress');
  });

  it('fails when nothing answers', async () => {
    const { out, fail } = await run(['WEB="http://127.0.0.1:1"', `web_root=${quoted(FILES['/index.html']!.text)}`], SENT);
    expect(fail).toBe(true);
    expect(out).toContain(`${ENTRY} was to be sent with: HTTP 200`);
  });
});

// ------------------------------------------------- the database's own room --

const ROOM = piece('note "room for the connections this stack can open (0138)"', `trap 'kill "$WATCHER_PID"`);
const IN_THE_FILE = /^ +- max_connections=(\d+)$/m.exec(readFileSync(join(ROOT, 'deploy/compose/managed.yml'), 'utf8'))?.[1] ?? 'managed.yml says none';
const asked = (q: string) => run([`SCRIPT_DIR="${join(ROOT, 'deploy/compose')}"`, q], ROOM);

describe.concurrent('the gate asks the running database how many connections it takes (0138)', () => {
  it("passes when it is managed.yml's number, asked of the server", async () => {
    const { out, fail } = await asked(`q() { [ "$1" = "SHOW max_connections" ] && echo "${IN_THE_FILE}"; }`);
    expect(fail, out).toBe(false);
    expect(out).toContain(`PostgreSQL takes ${IN_THE_FILE} connections, as managed.yml says`);
  });

  it.each([
    ["it goes on with PostgreSQL's own number", 'q() { echo 100; }', `PostgreSQL takes 100 connections, and managed.yml says ${IN_THE_FILE}`],
    ['it does not answer', 'q() { return 1; }', 'PostgreSQL takes <unread> connections'],
  ])('fails when %s', async (_what, q, said) => {
    const { out, fail } = await asked(q);
    expect(fail).toBe(true);
    expect(out).toContain(said);
  });
});

// ----------------------------------------------------- Microsoft's question --

const MICROSOFT = piece('# THE DEPLOYMENT\'S OWN MICROSOFT APP REGISTRATION', '# The Microsoft callback page, under its own headers');
const OURS = new URL(
  microsoftConsentUrl({
    clientId: 'gate-client-id',
    tenant: 'common',
    redirectUri: 'https://app.example.test/api/migrations/microsoft/callback',
    state: 'a-state',
    domains: ['email', 'file'],
  }),
);
/** The section, where the API answers with our own address after `change`. */
function consent(change: (query: URLSearchParams) => void = () => {}) {
  const url = new URL(OURS);
  change(url.searchParams);
  return run(
    [
      'API=http://api.test',
      'TOK_R=aaaa.bbbb.cccc',
      'SCRIPT_DIR=/nowhere',
      'env_value() { case "$2" in *_ID) echo gate-client-id ;; *) echo gate-client-secret ;; esac; }',
      'report_json() { :; }',
      `http() { case "$4" in *clientId*) echo '400 {"error":"half_client_pair"}' ;; *) echo ${quoted(`200 ${JSON.stringify({ url: url.toString() })}`)} ;; esac; }`,
    ],
    MICROSOFT,
  );
}

describe.concurrent('the gate reads what Microsoft is asked, and that no account is named (0108 T8 (e))', () => {
  it('passes on the address this API makes', async () => {
    const { out, fail } = await consent();
    expect(fail, out).toBe(false);
    expect(out).toContain('the URL asks which account, and names none');
  });

  it.each<[string, (query: URLSearchParams) => void, string]>([
    ['the question is gone', (q) => q.delete('prompt'), 'the URL does not ask which account'],
    ['something else is asked', (q) => q.set('prompt', 'consent'), 'the URL does not ask which account'],
    ['the account stands beside the question', (q) => q.set('login_hint', 'gate@example.invalid'), 'the URL names the account beside the question which one it is'],
  ])('fails when %s', async (_what, change, said) => {
    const { out, fail } = await consent(change);
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
  });
});

// ------------------------------------------- the times an operator reads --

const TIMES = piece('# ---- AND EVERY TIME IN THOSE FOUR IS AS THE DESCRIPTION SAYS ----', '# ---------- THE DRAIN, AND THE SENTENCE IT PUTS');
const AS_DESCRIBED = '2026-12-24T03:28:00.123Z';
const AS_POSTGRES_WRITES = '2026-12-24 03:28:00.123456+00';
/** The four answers as the operator's section has them, each with its code in front where it keeps it. */
const FOUR = {
  l1: { tenants: [{ tenant_name: 'A', joined_at: AS_DESCRIBED, held_since: null }], next: null },
  l2_body: { tenant: { joined_at: AS_DESCRIBED }, connections: [{ created_at: AS_DESCRIBED }], migrations: [], next: null },
  l3_body: { migration: { created_at: AS_DESCRIBED }, domains: [{ domain: 'email', updated_at: AS_DESCRIBED, items: 3 }] },
  ri: { invoices: [], numbers: [], next: null },
};
const read = (over: Partial<Record<keyof typeof FOUR, unknown>> = {}) =>
  run(
    Object.entries({ ...FOUR, ...over }).map(([name, body]) => {
      const text = typeof body === 'string' ? body : JSON.stringify(body);
      return `${name}=${quoted(name.endsWith('_body') ? text : `200 ${text}`)}`;
    }),
    TIMES,
  );

describe.concurrent("the gate reads the times in an operator's answers (0143 T2d)", () => {
  it('passes when each is as the description promises, with no invoice at all, and with a cursor in its own form', async () => {
    const { out, fail } = await read();
    expect(fail, out).toBe(false);
    expect(out).toContain("every time in those four answers is as the API's description says");
    // Where a list goes on, `next` keeps the exact moment, to the microsecond.
    const paged = await read({ ri: { invoices: [{ issued_at: AS_DESCRIBED }], numbers: [], next: { at: AS_POSTGRES_WRITES } } });
    expect(paged.fail, paged.out).toBe(false);
  });

  it.each<[string, Partial<Record<keyof typeof FOUR, unknown>>, string]>([
    ['the list of organisations sends one raw', { l1: { tenants: [{ joined_at: AS_POSTGRES_WRITES }] } }, 'the organisations 0 1'],
    ['one organisation does, deep in a list', { l2_body: { ...FOUR.l2_body, connections: [{ last_verified_at: AS_POSTGRES_WRITES }] } }, 'one organisation 1 1'],
    ['one migration does, under a name nobody listed', { l3_body: { ...FOUR.l3_body, a_new_field: AS_POSTGRES_WRITES } }, 'one migration 2 1'],
    ['a kept invoice does', { ri: { invoices: [{ issued_at: AS_POSTGRES_WRITES }] } }, 'the kept invoices 0 1'],
    ['an answer that always has one has none', { l1: { tenants: [] } }, 'the organisations 0 0'],
    ['an answer is no JSON', { l2_body: '<html>' }, 'one organisation 0 ?'],
  ])('fails when %s', async (_what, over, said) => {
    const { out, fail } = await read(over);
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
  });

  const HELD = piece("# ITS MEMBER READS THE OPERATOR'S OWN WORDS", '# AND THEIR OWN *Sync now* IS REFUSED WITH IT');
  const member = (since: string) =>
    run(
      [
        'API=http://api.test',
        'VERIFY_TENANT=held',
        'APPLY_TENANT=other',
        'VERIFY_TOKEN=a',
        'APPLY_TOKEN=b',
        "OH_SAID='A sentence.'",
        `http() { case "$2" in */held/*) echo ${quoted(`200 ${JSON.stringify({ held: true, since, message: 'A sentence.' })}`)} ;; *) echo '200 {"held":false}' ;; esac; }`,
      ],
      HELD,
    );

  it("and reads a member's *since when* on the hold the same way", async () => {
    const right = await member(AS_DESCRIBED);
    expect(right.fail, right.out).toBe(false);
    const raw = await member(AS_POSTGRES_WRITES);
    expect(raw.fail).toBe(true);
    expect(raw.out).toContain(`.since -> ${AS_POSTGRES_WRITES}`);
  });
});
