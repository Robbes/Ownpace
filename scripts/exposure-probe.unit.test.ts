// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THE OUTSIDE PROBE PRINTS, AND WHEN IT PASSES (workplan 0132 T3 (c)).
 *
 * `scripts/exposure-probe.mjs` is what `.github/workflows/exposure-probe.yml`
 * runs on a GitHub-hosted runner. It resolves the production names
 * (`app.ownpace.eu`, `id.ownpace.eu`, `status.ownpace.eu`) and the OTA names
 * (`app.ota.ownpace.eu`, `id.ota.ownpace.eu`, `www.ota.ownpace.eu`), and tries
 * every port `scripts/exposure-probe-ports.mjs` derives, plus live's from the
 * repository variable, on each address they resolve to and on the machine's
 * own address when the secret `EXPOSURE_PROBE_HOST` holds it.
 *
 * `www.ownpace.eu`, the production site live serves once its `.env` switches
 * it on (0139 T10), is tried only on live's front, the addresses a production
 * name or the secret resolves to. Until the site is routed the name points at
 * another host (the apex's), and a port answering there is not the machine's:
 * such an address is never tried, and 443 is not asked for the name. The
 * dispatch input `site_name` says whether it must answer yet: `report`, the
 * default, records; `required` fails.
 *
 * IT PASSES WHEN, per 0132 T3: 443 on each production name answers over TLS;
 * the discovery document at `https://id.ownpace.eu` names `https://id.ownpace.eu`
 * as its issuer, so the production names reach live and not the OTA stack; the
 * app's page carries the headers the template at live's own commit states
 * (workplan 0158 T4); and nothing else answers. What the OTA names should do on
 * 443 is the dispatch input `ota_names`: open question 7 is answered, on the
 * mesh only (2026-11-08), and until the owner's step its default, `report`,
 * records what answered without failing on it.
 *
 * ITS LOG NEVER PRINTS AN ADDRESS. The run's log is public. Every address the
 * names resolve to, and the machine's own, is masked with `::add-mask::`
 * before anything else is printed, and nothing the probe prints names one:
 * a finding names the names that resolved to the address and the port, and the
 * machine's own address is called by the secret that holds it. The cases below
 * run the probe with a fake network whose answers are RFC 5737 addresses and
 * assert both halves: the masks come first, and no other line carries an
 * address. Node's own error messages carry the address they failed on, so the
 * probe prints only an error's code.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { createServer as createHttpServer, type IncomingMessage } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aCertificateFor } from '../packages/shared/src/__testing__/a-certificate-for-a-test.ts';
import { APP_TEMPLATE, expectedAppHeaders } from './app-headers.mjs';
import {
  APP_PAGE,
  APP_VERSION,
  CADDY_LOCAL_CA,
  ISSUER,
  ORG_REGISTRATION,
  OTA_NAMES,
  PRODUCTION_NAMES,
  SITE_NAME,
  SSL_REQUEST,
  ANSWER_BYTES,
  OTA_ISSUER,
  SERVICE_QUESTIONS,
  STATUS_GROUP,
  fromCaddyLocalCa,
  isBuildStamp,
  isOurStatusList,
  namesIssuer,
  namesOwnpace,
  probeConfig,
  realNetwork,
  runProbe,
  type CertificateAnswer,
  type HeadersAnswer,
  type HttpAnswer,
  type PageAnswer,
  type PostgresAnswer,
  type ProbeIo,
  type ProbeConfig,
} from './exposure-probe.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/** The app's template as this checkout has it, and the commit the fake live web build names. */
const TEMPLATE = readFileSync(join(REPO_ROOT, APP_TEMPLATE), 'utf8');
const LIVE_COMMIT = '0123456789abcdef0123456789abcdef01234567';

/** What the template states for the app's page with live's issuer, as `[name, value]` pairs. */
function stated(template = TEMPLATE): Array<[string, string]> {
  const { headers, errors } = expectedAppHeaders(template, ISSUER);
  if (errors.length) throw new Error(errors.join('; '));
  return headers.map((h): [string, string] => [h.name.toLowerCase(), h.value]);
}

const FRONT = '192.0.2.10';
const FRONT_2 = '192.0.2.11';
const OTA_FRONT = '198.51.100.20';
const MACHINE = '203.0.113.5';
/** Another host's address: where www.ownpace.eu points until the site is routed to live. */
const APEX = '198.51.100.30';
/** An IPv6 address, written as the IPv4-mapped form of a documentation address. */
const V6 = '::ffff:192.0.2.12';

type Answer = 'open' | 'closed' | 'silent' | { untried: string };

interface Fake {
  resolved?: Record<string, string[]>;
  unresolvable?: Record<string, string>;
  open?: Array<[string, number]>;
  untried?: string[];
  tls?: Record<string, { state: 'tls' | 'tcp-only' | 'none'; why?: string }>;
  issuer?: { issuer?: string; why?: string };
  /** What PostgreSQL's SSLRequest meets, by `address#port`; said nothing otherwise. */
  postgres?: Record<string, PostgresAnswer>;
  /** What a TLS hello with no server name meets, by `address#port`; no handshake otherwise. */
  certificates?: Record<string, CertificateAnswer>;
  /**
   * What an HTTP request meets, by `address#port http|https name|- path`, or by
   * `address#port` for every question put to that port; no HTTP answer otherwise.
   */
  http?: Record<string, HttpAnswer>;
  /** What a page answers, by URL; otherwise 404 for the form that founds an organisation, 200 for the rest. */
  pages?: Record<string, PageAnswer>;
  /** What live's version.json names (default: LIVE_COMMIT). */
  version?: { commit?: string; why?: string };
  /** The template by commit (default: this checkout's at LIVE_COMMIT, nothing at any other). */
  templates?: Record<string, string>;
  /** What the app's page answers (default: 200 with what the template states). */
  appPage?: HeadersAnswer;
}

/** What Zitadel answers at the form once disallowPublicOrgRegistration holds. */
const CLOSED: PageAnswer = { status: 404, netbird: false };

const ALL_RESOLVED: Record<string, string[]> = {
  'app.ownpace.eu': [FRONT, FRONT_2],
  'id.ownpace.eu': [FRONT],
  'status.ownpace.eu': [FRONT],
  'www.ownpace.eu': [FRONT],
  'app.ota.ownpace.eu': [OTA_FRONT, V6],
  'id.ota.ownpace.eu': [OTA_FRONT],
  'www.ota.ownpace.eu': [OTA_FRONT],
};

function fakeIo(fake: Fake): {
  io: ProbeIo;
  lines: string[];
  tried: string[];
  tlsAsked: string[];
  pgAsked: string[];
  certAsked: string[];
  httpAsked: string[];
  pagesAsked: string[];
  templatesAsked: string[];
} {
  const lines: string[] = [];
  const tried: string[] = [];
  const tlsAsked: string[] = [];
  const pgAsked: string[] = [];
  const certAsked: string[] = [];
  const httpAsked: string[] = [];
  const pagesAsked: string[] = [];
  const templatesAsked: string[] = [];
  const io: ProbeIo = {
    resolve: async (name) => {
      const error = fake.unresolvable?.[name];
      if (error) return { addresses: [], error };
      return { addresses: (fake.resolved ?? ALL_RESOLVED)[name] ?? [] };
    },
    connect: async (address, port): Promise<Answer> => {
      tried.push(`${address}#${port}`);
      if (fake.untried?.includes(address)) return { untried: 'ENETUNREACH' };
      return (fake.open ?? []).some(([a, p]) => a === address && p === port) ? 'open' : 'silent';
    },
    postgres: async (address, port) => {
      pgAsked.push(`${address}#${port}`);
      return fake.postgres?.[`${address}#${port}`] ?? { kind: 'silent' };
    },
    certificate: async (address, port) => {
      certAsked.push(`${address}#${port}`);
      return fake.certificates?.[`${address}#${port}`] ?? { kind: 'not-tls' };
    },
    http: async (address, port, { tls, host, path }) => {
      const asked = `${address}#${port} ${tls ? 'https' : 'http'} ${host ?? '-'} ${path}`;
      httpAsked.push(asked);
      return fake.http?.[asked] ?? fake.http?.[`${address}#${port}`] ?? { kind: 'no-http' };
    },
    tls: async (name) => {
      tlsAsked.push(name);
      return (
        fake.tls?.[name] ??
        ([...PRODUCTION_NAMES, SITE_NAME].includes(name) ? { state: 'tls' } : { state: 'none', why: 'timeout' })
      );
    },
    issuer: async () => fake.issuer ?? { issuer: 'https://id.ownpace.eu' },
    // Each name answers itself, and the form that founds an organisation is
    // closed: what NetBird's sign-in does instead is
    // a-sign-in-in-front-of-the-front-door's.
    page: async (url) => {
      pagesAsked.push(url);
      return fake.pages?.[url] ?? (url === ORG_REGISTRATION ? CLOSED : { status: 200, netbird: false });
    },
    version: async () => fake.version ?? { commit: LIVE_COMMIT },
    template: async (commit) => {
      templatesAsked.push(commit);
      const text = (fake.templates ?? { [LIVE_COMMIT]: TEMPLATE })[commit];
      return text === undefined ? { why: 'git show failed (128)' } : { text };
    },
    headers: async () => fake.appPage ?? { status: 200, headers: stated() },
    print: (line) => lines.push(line),
  };
  return { io, lines, tried, tlsAsked, pgAsked, certAsked, httpAsked, pagesAsked, templatesAsked };
}

const CONFIG: ProbeConfig = { ports: [3001, 3123, 5432], host: MACHINE, otaMode: 'report', siteMode: 'report' };

/** Every IPv4 and IPv6 literal the fake network handed out. */
const ADDRESSES = [FRONT, FRONT_2, OTA_FRONT, MACHINE, V6];

/** The masks come first, and nothing after them names an address. */
function expectNoAddress(lines: readonly string[]): void {
  const firstOther = lines.findIndex((l) => !l.startsWith('::add-mask::'));
  const lastMask = lines.map((l) => l.startsWith('::add-mask::')).lastIndexOf(true);
  expect(lastMask, 'a mask was printed after another line').toBeLessThan(firstOther === -1 ? Infinity : firstOther);
  const printed = lines.filter((l) => !l.startsWith('::add-mask::')).join('\n');
  for (const a of [...ADDRESSES, APEX]) expect(printed, `the log names ${a}`).not.toContain(a);
  expect(printed).not.toMatch(/(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.])/);
  expect(printed).not.toContain('::');
}

describe('the probe from outside', () => {
  it('passes when only 443 answers on the production names, and the issuer is live\'s', async () => {
    const { io, lines, tried, tlsAsked } = fakeIo({});
    const code = await runProbe(CONFIG, io);
    expect(code, lines.join('\n')).toBe(0);
    // Every port on every address, and on the machine's own.
    for (const a of [FRONT, FRONT_2, OTA_FRONT, V6, MACHINE]) {
      for (const p of CONFIG.ports) expect(tried, `${a}#${p}`).toContain(`${a}#${p}`);
    }
    for (const n of PRODUCTION_NAMES) expect(tlsAsked).toContain(n);
    expect(lines.join('\n')).toContain('3001 3123 5432');
    expectNoAddress(lines);
  });

  it('masks every address, and the machine\'s own, before it prints anything else', async () => {
    const { io, lines } = fakeIo({});
    await runProbe(CONFIG, io);
    const masks = lines.filter((l) => l.startsWith('::add-mask::')).map((l) => l.slice('::add-mask::'.length));
    for (const a of ADDRESSES) expect(masks).toContain(a);
    expect(lines[0]!.startsWith('::add-mask::')).toBe(true);
  });

  it('fails a port that answers on a name\'s address as one of live\'s own services, naming the names and the port', async () => {
    const { io, lines } = fakeIo({ open: [[FRONT, 5432]], postgres: { [`${FRONT}#5432`]: { kind: 'postgres' } } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    const finding = lines.filter((l) => l.includes('5432') && /answers/.test(l));
    expect(finding).toHaveLength(1);
    for (const n of ['app.ownpace.eu', 'id.ownpace.eu', 'status.ownpace.eu', 'www.ownpace.eu']) expect(finding[0]).toContain(n);
    expectNoAddress(lines);
  });

  it('fails a port that answers on the machine\'s own address, calling it by its secret', async () => {
    const { io, lines } = fakeIo({ open: [[MACHINE, 3001]] });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(lines.join('\n')).toMatch(/EXPOSURE_PROBE_HOST.*3001.*answers|3001.*EXPOSURE_PROBE_HOST/);
    expectNoAddress(lines);
  });

  it('resolves a machine named rather than addressed, and masks the name and what it resolves to', async () => {
    const { io, lines, tried } = fakeIo({
      resolved: { ...ALL_RESOLVED, 'machine.mesh.example': [MACHINE] },
    });
    expect(await runProbe({ ...CONFIG, host: 'machine.mesh.example' }, io)).toBe(0);
    expect(tried).toContain(`${MACHINE}#3001`);
    const masks = lines.filter((l) => l.startsWith('::add-mask::'));
    expect(masks).toContain('::add-mask::machine.mesh.example');
    expect(masks).toContain(`::add-mask::${MACHINE}`);
    expect(lines.filter((l) => !l.startsWith('::add-mask::')).join('\n')).not.toContain('machine.mesh.example');
  });

  it('says the machine\'s own address was not tried when the secret is empty', async () => {
    const { io, lines } = fakeIo({});
    expect(await runProbe({ ...CONFIG, host: '' }, io)).toBe(0);
    expect(lines.join('\n')).toMatch(/EXPOSURE_PROBE_HOST.*not (set|tried)/);
  });

  it('fails a production name that does not answer over TLS on 443', async () => {
    const { io, lines } = fakeIo({ tls: { 'status.ownpace.eu': { state: 'tcp-only', why: 'CERT_HAS_EXPIRED' } } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(lines.join('\n')).toMatch(/status\.ownpace\.eu.*443.*CERT_HAS_EXPIRED/);
    expectNoAddress(lines);
  });

  it('fails a production name that does not resolve', async () => {
    const { io, lines } = fakeIo({ unresolvable: { 'app.ownpace.eu': 'ENOTFOUND' } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(lines.join('\n')).toMatch(/app\.ownpace\.eu.*ENOTFOUND/);
  });

  it('fails when id.ownpace.eu names the OTA stack\'s issuer, and says whose', async () => {
    const { io, lines } = fakeIo({ issuer: { issuer: 'https://id.ota.ownpace.eu' } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(lines.join('\n')).toContain('https://id.ota.ownpace.eu');
  });

  it('does not repeat an issuer that is not an ownpace.eu name', async () => {
    const issuer = `http://${MACHINE}:3126`;
    const { io, lines } = fakeIo({ issuer: { issuer } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(lines.join('\n')).not.toContain(issuer);
    expectNoAddress(lines);
  });

  it('fails when the discovery document cannot be read, with the reason and no address', async () => {
    const { io, lines } = fakeIo({ issuer: { why: 'HTTP 502' } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(lines.join('\n')).toContain('HTTP 502');
  });

  it('says which addresses it could not try, rather than calling them closed', async () => {
    const { io, lines } = fakeIo({ untried: [V6] });
    expect(await runProbe(CONFIG, io)).toBe(0);
    expect(lines.join('\n')).toMatch(/app\.ota\.ownpace\.eu.*IPv6.*not tried.*ENETUNREACH/);
    expectNoAddress(lines);
  });
});

/**
 * NOBODY CAN FOUND AN ORGANISATION AT LIVE'S SIGN-IN SERVICE (workplan 0135
 * T1; the ask 0132 T3 records). The smoke asks the form on the OTA instance
 * every night and never runs on live, so the probe asks it there: a 404, and
 * only a 404, passes. A 2xx is the form; a redirect is not the refusal; no
 * answer fails as the discovery document's does. No setting makes it a note.
 */
describe('the form that founds an organisation (0135 T1)', () => {
  const formLine = (lines: readonly string[]) => lines.filter((l) => /^(pass|FAIL|note) {2}/.test(l) && l.includes(ORG_REGISTRATION));

  it('is the issuer\'s own page, asked once, and a 404 passes', async () => {
    expect(ISSUER).toBe('https://id.ownpace.eu');
    expect(ORG_REGISTRATION).toBe(`${ISSUER}/ui/login/register/org`);
    const { io, lines, pagesAsked } = fakeIo({});
    expect(await runProbe(CONFIG, io), lines.join('\n')).toBe(0);
    expect(pagesAsked.filter((u) => u === ORG_REGISTRATION)).toHaveLength(1);
    expect(formLine(lines)).toEqual([
      'pass  https://id.ownpace.eu/ui/login/register/org answers 404: the form that founds an organisation is not served (workplan 0135 T1)',
    ]);
    expectNoAddress(lines);
  });

  it.each([200, 204])('FAILS a %s: the form is served, and the line says what sets it', async (status) => {
    const { io, lines } = fakeIo({ pages: { [ORG_REGISTRATION]: { status, netbird: false } } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    const said = formLine(lines);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(new RegExp(`^FAIL {2}.*answers ${status}, not 404: the form that founds an organisation is served`));
    expect(said[0]).toContain('disallowPublicOrgRegistration');
    expect(said[0]).toContain('workplan 0135 T1');
  });

  it.each([
    ['on the same name', '/ui/login/login?authRequestID=s3cr3t-q1', 'id.ownpace.eu'],
    ['to another host', 'https://login.netbird.example/oauth2/authorize?state=s3cr3t-q1', 'login.netbird.example'],
    ['to an address', 'https://192.0.2.44/authorize?state=s3cr3t-q1', 'an address (not printed)'],
  ])('FAILS a redirect %s, never followed, naming its host and nothing of its query', async (_where, location, host) => {
    for (const status of [301, 302, 303, 307, 308]) {
      const { io, lines } = fakeIo({ pages: { [ORG_REGISTRATION]: { status, location, netbird: false } } });
      expect(await runProbe(CONFIG, io)).toBe(1);
      const said = formLine(lines);
      expect(said).toHaveLength(1);
      expect(said[0]).toMatch(new RegExp(`^FAIL {2}.*answers ${status}, a redirect to ${host.replace(/[.()]/g, '\\$&')}, not 404`));
      const printed = lines.filter((l) => !l.startsWith('::add-mask::')).join('\n');
      expect(printed).not.toContain('s3cr3t-q1');
      expect(printed).not.toContain('192.0.2.44');
      expectNoAddress(lines);
    }
  });

  it('FAILS a redirect with no Location: it points nowhere, and is not the refusal', async () => {
    const { io, lines } = fakeIo({ pages: { [ORG_REGISTRATION]: { status: 302, netbird: false } } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(formLine(lines)[0]).toMatch(/^FAIL {2}.*answers 302 with no Location, not 404/);
  });

  it.each(['ECONNREFUSED', 'ENOTFOUND', 'TimeoutError'])(
    'FAILS when nothing answers (%s), as the discovery document does: a page nobody could ask is not known to be closed',
    async (why) => {
      const { io, lines } = fakeIo({ pages: { [ORG_REGISTRATION]: { why } } });
      expect(await runProbe(CONFIG, io)).toBe(1);
      expect(formLine(lines)[0]).toMatch(new RegExp(`^FAIL {2}.*does not answer \\(${why}\\), so the form that founds an organisation is not known to be closed`));
    },
  );

  it.each([404, 200, 401])('FAILS NetBird\'s own page, even a %s: it is not the sign-in service\'s refusal', async (status) => {
    const { io, lines } = fakeIo({ pages: { [ORG_REGISTRATION]: { status, netbird: true } } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    const said = formLine(lines)[0]!;
    expect(said).toMatch(new RegExp(`^FAIL {2}.*answers ${status}, NetBird's own page`));
    expect(said).toContain("not the sign-in service's 404");
  });

  it.each([401, 403, 409, 500, 502])('FAILS a %s: only a 404 is the refusal', async (status) => {
    const { io, lines } = fakeIo({ pages: { [ORG_REGISTRATION]: { status, netbird: false } } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(formLine(lines)[0]).toMatch(new RegExp(`^FAIL {2}.*answers ${status}, not 404`));
  });

  it('is a finding whatever the dispatch says: no list, mode or front port makes the form a note', async () => {
    const configs: ProbeConfig[] = [
      { ...CONFIG, frontListSet: true },
      ...(['report', 'internet', 'mesh-only'] as const).map((otaMode) => ({ ...CONFIG, otaMode })),
      { ...CONFIG, siteMode: 'required' },
      { ...CONFIG, host: '' },
    ];
    for (const config of configs) {
      const { io, lines } = fakeIo({
        pages: { [ORG_REGISTRATION]: { status: 200, netbird: false } },
        tls: Object.fromEntries(OTA_NAMES.map((n) => [n, { state: config.otaMode === 'internet' ? 'tls' : 'none' } as const])),
      });
      expect(await runProbe(config, io), JSON.stringify(config)).toBe(1);
      expect(formLine(lines)[0]).toMatch(/^FAIL {2}/);
    }
  });

  it('the real network reads a 404 as a 404, and follows no redirect to get there', async () => {
    const server = createHttpServer((req, res) => {
      if (req.url === '/ui/login/register/org') {
        res.writeHead(404, { Connection: 'close' });
        res.end();
      } else {
        res.writeHead(302, { Location: '/ui/login/register/org', Connection: 'close' });
        res.end();
      }
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    try {
      const a = server.address();
      const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
      const net = realNetwork({ fetchMs: 3000 });
      expect(await net.page(`${base}/ui/login/register/org`)).toEqual({ status: 404, netbird: false });
      expect(await net.page(`${base}/elsewhere`)).toEqual({ status: 302, location: '/ui/login/register/org', netbird: false });
    } finally {
      await new Promise<void>((done) => server.close(() => done()));
    }
  });
});

describe('www.ownpace.eu, tried only on live\'s front (0139 T10)', () => {
  const silent = { state: 'none' as const, why: 'timeout' };
  const report = CONFIG;
  const required: ProbeConfig = { ...CONFIG, siteMode: 'required' };
  const pointedAway = { ...ALL_RESOLVED, 'www.ownpace.eu': [APEX] };

  it('is its own name, not a production name, and reports by default', () => {
    expect(SITE_NAME).toBe('www.ownpace.eu');
    expect(PRODUCTION_NAMES).not.toContain(SITE_NAME);
  });

  it('on live\'s front: asked over TLS on 443, its address tried like the others\', and failed when it does not answer only if required', async () => {
    const answering = fakeIo({});
    expect(await runProbe(required, answering.io), answering.lines.join('\n')).toBe(0);
    expect(answering.tlsAsked).toContain(SITE_NAME);
    expect(answering.lines.join('\n')).toMatch(/pass {2}www\.ownpace\.eu: 443 answers over TLS, on live's front/);
    for (const p of CONFIG.ports) expect(answering.tried).toContain(`${FRONT}#${p}`);
    const quietRequired = fakeIo({ tls: { [SITE_NAME]: silent } });
    expect(await runProbe(required, quietRequired.io)).toBe(1);
    expect(quietRequired.lines.join('\n')).toMatch(/FAIL {2}www\.ownpace\.eu: 443 does not answer \(timeout\); site_name is required/);
    const quietReport = fakeIo({ tls: { [SITE_NAME]: silent } });
    expect(await runProbe(report, quietReport.io)).toBe(0);
    expect(quietReport.lines.join('\n')).toMatch(/note {2}www\.ownpace\.eu: 443 does not answer \(timeout\); recorded/);
    expectNoAddress(quietRequired.lines);
  });

  it('pointed at another host: that address is never tried on any port, 443 is not asked, and it fails only if required', async () => {
    for (const config of [report, required]) {
      const f = fakeIo({ resolved: pointedAway });
      const code = await runProbe(config, f.io);
      expect(code, f.lines.join('\n')).toBe(config.siteMode === 'required' ? 1 : 0);
      expect(f.tried.filter((t) => t.startsWith(`${APEX}#`)), 'an address that is not live\'s front was tried').toEqual([]);
      expect(f.tlsAsked).not.toContain(SITE_NAME);
      expect(f.lines.join('\n')).toMatch(/www\.ownpace\.eu: 1 of its 1 address\(es\) are not live's front/);
      // Masked all the same, and never printed.
      expect(f.lines).toContain(`::add-mask::${APEX}`);
      expectNoAddress(f.lines);
    }
    // And no finding names it, even when that host answers every port.
    const open = fakeIo({ resolved: pointedAway, open: CONFIG.ports.map((p) => [APEX, p] as [string, number]) });
    expect(await runProbe(report, open.io)).toBe(0);
    expect(open.lines.join('\n')).not.toMatch(/port \d+ answers/);
  });

  it('partly on live\'s front: only the front\'s address is tried, the other never, and 443 is not asked', async () => {
    const f = fakeIo({ resolved: { ...ALL_RESOLVED, 'www.ownpace.eu': [FRONT, APEX] } });
    expect(await runProbe(required, f.io)).toBe(1);
    expect(f.tried).toContain(`${FRONT}#5432`);
    expect(f.tried.filter((t) => t.startsWith(`${APEX}#`))).toEqual([]);
    expect(f.tlsAsked).not.toContain(SITE_NAME);
    expect(f.lines.join('\n')).toMatch(/FAIL {2}www\.ownpace\.eu: 1 of its 2 address\(es\) are not live's front/);
    expectNoAddress(f.lines);
  });

  it('on the machine\'s own address (EXPOSURE_PROBE_HOST) counts as live\'s front', async () => {
    const f = fakeIo({ resolved: { ...ALL_RESOLVED, 'www.ownpace.eu': [MACHINE] } });
    expect(await runProbe(required, f.io), f.lines.join('\n')).toBe(0);
    expect(f.tlsAsked).toContain(SITE_NAME);
    const without = fakeIo({ resolved: { ...ALL_RESOLVED, 'www.ownpace.eu': [MACHINE] } });
    expect(await runProbe({ ...required, host: '' }, without.io)).toBe(1);
    expect(without.tried.filter((t) => t.startsWith(`${MACHINE}#`))).toEqual([]);
  });

  it('not resolving: recorded by default, failed if required', async () => {
    const gone = { unresolvable: { [SITE_NAME]: 'ENOTFOUND' } };
    const r = fakeIo(gone);
    expect(await runProbe(report, r.io)).toBe(0);
    expect(r.lines.join('\n')).toMatch(/note {2}www\.ownpace\.eu does not resolve \(ENOTFOUND\)/);
    const q = fakeIo(gone);
    expect(await runProbe(required, q.io)).toBe(1);
    expect(q.lines.join('\n')).toMatch(/FAIL {2}www\.ownpace\.eu does not resolve \(ENOTFOUND\); site_name is required/);
  });
});

/**
 * WHAT A TESTER'S BROWSER GETS FROM THE APP (workplan 0158 T4). The probe asks
 * live's own version.json which commit its web app was built from, reads the
 * template at that commit, and holds the page's headers to what it states with
 * live's issuer: each once, with its value. Every step that cannot be made
 * fails, and no finding repeats a value that arrived.
 */
describe("the app's page, held to the template at live's own commit (0158 T4)", () => {
  const appLines = (lines: readonly string[]) =>
    lines.filter((l) => /^(pass|FAIL|note) {2}/.test(l) && (l.includes(APP_PAGE) || l.includes(APP_VERSION) || l.includes(APP_TEMPLATE)));
  const without = (name: string) => stated().filter(([n]) => n !== name);
  const swapped = (name: string, value: string) => stated().map(([n, v]): [string, string] => [n, n === name ? value : v]);
  /** A value nobody's template states, which must never reach the log. */
  const ODD = "default-src 'self' https://odd.example";

  it('passes when the page carries its headers as the template at live\'s commit states them, and says which commit', async () => {
    const { io, lines, templatesAsked } = fakeIo({});
    expect(await runProbe(CONFIG, io), lines.join('\n')).toBe(0);
    expect(templatesAsked).toEqual([LIVE_COMMIT]);
    const line = appLines(lines);
    expect(line).toEqual([
      `pass  ${APP_PAGE} carries Cache-Control, Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, each once, as ${APP_TEMPLATE} at ${LIVE_COMMIT.slice(0, 12)} states them with ${ISSUER} (workplan 0158 T4)`,
    ]);
    expectNoAddress(lines);
  });

  it.each([
    ['no policy', without('content-security-policy'), 'Content-Security-Policy: not sent'],
    ['a second policy beside it', [...stated(), ['content-security-policy', ODD]], 'Content-Security-Policy: sent 2 times, where the template states it once'],
    ['a policy that names the OTA stack\'s issuer', swapped('content-security-policy', stated().find(([n]) => n === 'content-security-policy')![1].replace(ISSUER, 'https://id.ota.ownpace.eu')), 'Content-Security-Policy: not the value the template states'],
    ['a policy nobody stated', swapped('content-security-policy', ODD), 'Content-Security-Policy: not the value the template states'],
    ['no HSTS', without('strict-transport-security'), 'Strict-Transport-Security: not sent'],
    ['HSTS without includeSubDomains', swapped('strict-transport-security', 'max-age=31536000'), 'Strict-Transport-Security: not the value the template states'],
    ['no nosniff', without('x-content-type-options'), 'X-Content-Type-Options: not sent'],
  ] as const)('fails the page with %s, naming the header and never what arrived', async (_label, headers, finding) => {
    const { io, lines } = fakeIo({ appPage: { status: 200, headers } });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(appLines(lines)).toEqual([
      `FAIL  ${APP_PAGE} ${finding}, held to ${APP_TEMPLATE} at ${LIVE_COMMIT.slice(0, 12)} with ${ISSUER} (workplan 0158 T4)`,
    ]);
    expect(lines.join('\n')).not.toContain(ODD);
    expect(lines.join('\n')).not.toContain('id.ota.ownpace.eu;');
    expectNoAddress(lines);
  });

  it('a header name in any case is the header: HTTP/1.1 sends them capitalised', async () => {
    const capitalised = stated().map(([n, v]): [string, string] => [n.replace(/(^|-)([a-z])/g, (_m, d: string, c: string) => d + c.toUpperCase()), v]);
    expect(await runProbe(CONFIG, fakeIo({ appPage: { status: 200, headers: capitalised } }).io)).toBe(0);
  });

  it("reads the template at the commit live's version.json names, not this checkout's: a page held to the one live runs", async () => {
    const OLDER = 'fedcba9876543210fedcba9876543210fedcba98';
    const older = TEMPLATE.replaceAll('max-age=31536000; includeSubDomains', 'max-age=600; includeSubDomains');
    expect(older).not.toBe(TEMPLATE);
    const asOlder = fakeIo({
      version: { commit: OLDER },
      templates: { [OLDER]: older, [LIVE_COMMIT]: TEMPLATE },
      appPage: { status: 200, headers: stated(older) },
    });
    expect(await runProbe(CONFIG, asOlder.io), asOlder.lines.join('\n')).toBe(0);
    expect(asOlder.templatesAsked).toEqual([OLDER]);
    const asMain = fakeIo({
      version: { commit: OLDER },
      templates: { [OLDER]: older, [LIVE_COMMIT]: TEMPLATE },
      appPage: { status: 200, headers: stated() },
    });
    expect(await runProbe(CONFIG, asMain.io)).toBe(1);
    expect(appLines(asMain.lines)[0]).toContain('Strict-Transport-Security: not the value the template states');
  });

  it.each([
    ['version.json cannot be read', { version: { why: 'could not be read (ECONNRESET)' } }, `${APP_VERSION} could not be read (ECONNRESET): the commit live's web app was built from is not known`],
    ['version.json names no commit', { version: { why: 'names no commit in full' } }, `${APP_VERSION} names no commit in full: the commit live's web app was built from is not known`],
    ['the template at that commit cannot be read', { templates: {} }, `${APP_TEMPLATE} at ${LIVE_COMMIT.slice(0, 12)}, the commit ${APP_VERSION} names, could not be read (git show failed (128))`],
    ['the template states no policy for the page', { templates: { [LIVE_COMMIT]: TEMPLATE.replace(/^\s*add_header Content-Security-Policy .*\n/gm, '') } }, `${APP_TEMPLATE} at ${LIVE_COMMIT.slice(0, 12)} states no Content-Security-Policy for the app's page, so an answer without one would pass`],
    ['the page answers with NetBird\'s sign-in', { appPage: { status: 302, headers: [['location', 'https://login.netbird.example/']] } }, `${APP_PAGE} answers 302, not the app's page, so its headers were not held to`],
    ['the page does not answer', { appPage: { why: 'ETIMEDOUT' } }, `${APP_PAGE} does not answer (ETIMEDOUT), so its headers were not read`],
  ] as const)('fails when %s: a check nobody could make is not passed', async (_label, fake, words) => {
    const { io, lines } = fakeIo(fake as Fake);
    expect(await runProbe(CONFIG, io)).toBe(1);
    const line = appLines(lines);
    expect(line).toHaveLength(1);
    expect(line[0]).toMatch(/^FAIL {2}/);
    expect(line[0]).toContain(words);
    expect(line[0]).toContain('(workplan 0158 T4)');
    expectNoAddress(lines);
  });

  it('the real network lists a header sent twice twice, follows no redirect, and reads a version stamp', async () => {
    const server = createHttpServer((req, res) => {
      if (req.url === '/version.json') {
        res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
        res.end(JSON.stringify({ version: '0.2.0-alpha.7', commit: LIVE_COMMIT }));
      } else if (req.url === '/moved') {
        res.writeHead(302, { Location: '/', Connection: 'close' });
        res.end();
      } else {
        res.setHeader('Content-Security-Policy', ["default-src 'none'", "default-src 'self'"]);
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        res.writeHead(200, { Connection: 'close' });
        res.end('<!doctype html>');
      }
    });
    await new Promise<void>((done) => server.listen(0, 'localhost', done));
    try {
      const a = server.address();
      const base = `http://localhost:${typeof a === 'object' && a ? a.port : 0}`;
      const net = realNetwork({ fetchMs: 3000 });
      const page = await net.headers(`${base}/`);
      expect(page.status).toBe(200);
      expect(page.headers!.filter(([n]) => n.toLowerCase() === 'content-security-policy').map(([, v]) => v)).toEqual([
        "default-src 'none'",
        "default-src 'self'",
      ]);
      expect((await net.headers(`${base}/moved`)).status).toBe(302);
      expect(await net.version(`${base}/version.json`)).toEqual({ commit: LIVE_COMMIT });
      expect(await net.version(`${base}/`)).toEqual({ why: expect.stringMatching(/^could not be read/) });
    } finally {
      await new Promise<void>((done) => server.close(() => done()));
    }
  });

  it("the real network reads the template at a commit from this checkout's git, and refuses what is not a commit id", async () => {
    const head = spawnSync('git', ['-C', REPO_ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
    const shown = spawnSync('git', ['-C', REPO_ROOT, 'show', `${head}:${APP_TEMPLATE}`], { encoding: 'utf8' }).stdout;
    const net = realNetwork({ gitMs: 20000 });
    expect(await net.template(head)).toEqual({ text: shown });
    expect(await net.template('HEAD')).toEqual({ why: 'not a commit id' });
    expect(await net.template(`${head};id`)).toEqual({ why: 'not a commit id' });
  });
});

describe('the OTA names, on the mesh only from the owner\'s step (open question 7, answered 2026-11-08)', () => {
  const answering = { state: 'tls' as const };
  const silent = { state: 'none' as const, why: 'timeout' };
  const otaTls = (s: { state: 'tls' | 'tcp-only' | 'none'; why?: string }) =>
    Object.fromEntries(OTA_NAMES.map((n) => [n, s]));

  it('report (the default) records what answered and fails on none of it', async () => {
    for (const s of [answering, silent]) {
      const { io, lines } = fakeIo({ tls: otaTls(s) });
      expect(await runProbe({ ...CONFIG, otaMode: 'report' }, io)).toBe(0);
      for (const n of OTA_NAMES) expect(lines.join('\n')).toContain(n);
    }
  });

  it('report says the answer, and what the dispatch takes once the owner\'s step is done', async () => {
    const { io, lines } = fakeIo({ tls: otaTls(answering) });
    expect(await runProbe({ ...CONFIG, otaMode: 'report' }, io)).toBe(0);
    const notes = lines.filter((l) => OTA_NAMES.some((n) => l.startsWith(`note  ${n}:`)));
    expect(notes).toHaveLength(OTA_NAMES.length);
    for (const l of notes) expect(l).toContain("on the mesh only from the owner's step (0132 open question 7), then ota_names is mesh-only");
    expect(lines.join('\n')).not.toContain('decides whether it should');
  });

  it('internet requires each OTA name to answer over TLS', async () => {
    expect(await runProbe({ ...CONFIG, otaMode: 'internet' }, fakeIo({ tls: otaTls(answering) }).io)).toBe(0);
    expect(await runProbe({ ...CONFIG, otaMode: 'internet' }, fakeIo({ tls: otaTls(silent) }).io)).toBe(1);
  });

  it('mesh-only requires no OTA name to answer on 443, TLS or not, and a name that does not resolve is fine', async () => {
    expect(await runProbe({ ...CONFIG, otaMode: 'mesh-only' }, fakeIo({ tls: otaTls(silent) }).io)).toBe(0);
    expect(await runProbe({ ...CONFIG, otaMode: 'mesh-only' }, fakeIo({ tls: otaTls(answering) }).io)).toBe(1);
    expect(
      await runProbe({ ...CONFIG, otaMode: 'mesh-only' }, fakeIo({ tls: otaTls({ state: 'tcp-only', why: 'ECONNRESET' }) }).io),
    ).toBe(1);
    const gone = fakeIo({
      tls: otaTls(silent),
      unresolvable: Object.fromEntries(OTA_NAMES.map((n) => [n, 'ENOTFOUND'])),
    });
    expect(await runProbe({ ...CONFIG, otaMode: 'mesh-only' }, gone.io)).toBe(0);
  });
});

/**
 * A PORT THAT ANSWERS ON THE FRONT IS ASKED WHAT IT IS (the owner, 2026-12-25:
 * *"Yes, ask the port"*). The front is NetBird's shared proxy, and holds ports
 * open for others: 5432 since 2026-10-29, five more since 2026-11-21, more on
 * 2026-12-24, each shown by a capture on the machine to carry nothing to it.
 * The owner listed each in `EXPOSURE_PROBE_FRONT_PORTS`, and an unlisted one
 * failed: five red runs in a day, for ports that were the front's own. The
 * list is gone. On a production name's address, and only there, a port that
 * answers is asked, and fails when the answer is one of live's own services:
 * PostgreSQL, the job dashboard's TLS front (a certificate from Caddy's own
 * local CA), the app or the API (a build stamp), the sign-in service (its
 * issuer), the status page (its own list), or a page that names Ownpace. A
 * question that could not be put fails too. Everything else is a note.
 * Everywhere else every answer still fails, and nothing is asked.
 */
describe('a port that answers on the front is asked what it is', () => {
  /** What the dashboard's front presents: main's own Caddy build and Caddyfile, read on 2026-11-21. */
  const DASHBOARD: CertificateAnswer = { kind: 'tls', issuer: [`${CADDY_LOCAL_CA} - ECC Intermediate`] };
  const answered = (body: string, headers: Array<[string, string]> = [['Content-Type', 'application/json']], status = 200): HttpAnswer => ({
    kind: 'http',
    status,
    headers,
    body,
  });
  const STAMP = JSON.stringify({ version: '0.2.0-alpha.47', commit: LIVE_COMMIT });
  /** One question of the list, as the stand-in network files it. */
  const at = (address: string, port: number, scheme: 'http' | 'https', path: string, host = '-') =>
    `${address}#${port} ${scheme} ${host} ${path}`;

  it('a port that answers as none of live\'s own services is a note, on whichever port, with no list', async () => {
    const { io, lines, pgAsked, certAsked, httpAsked } = fakeIo({
      open: [
        [FRONT, 5432],
        [FRONT_2, 5432],
        [FRONT, 3001],
      ],
      postgres: { [`${FRONT}#5432`]: { kind: 'other', bytes: 7 } },
    });
    expect(await runProbe(CONFIG, io)).toBe(0);
    const asked = [`${FRONT}#3001`, `${FRONT}#5432`, `${FRONT_2}#5432`];
    expect(pgAsked.sort()).toEqual(asked);
    expect(certAsked.sort()).toEqual(asked);
    // Every question, plainly; none over TLS, where no handshake finished.
    expect(httpAsked).toHaveLength(asked.length * SERVICE_QUESTIONS.length);
    expect(httpAsked.every((a) => a.includes(' http '))).toBe(true);
    expect(lines.filter((l) => l.startsWith('FAIL'))).toEqual([]);
    const notes = lines.filter((l) => l.startsWith('note') && l.includes("answers, and not as one of live's own services"));
    expect(notes).toHaveLength(3);
    expect(notes.join('\n')).toContain("answered 7 byte(s) that are not PostgreSQL's");
    expect(notes.join('\n')).toContain('said nothing');
    for (const l of notes) expect(l).toMatch(/over TLS it finished no TLS handshake, and in HTTP it gave no HTTP answer; so not counted$/);
    expect(lines).toContain("pass  no tried port answers on 5 address(es), beside 3 on the front that answer as none of live's own services");
    expectNoAddress(lines);
  });

  it('puts each question once, by the address itself or by an issuer\'s own name, and over TLS only where a handshake finished', async () => {
    const { io, httpAsked } = fakeIo({
      open: [
        [FRONT, 5432],
        [FRONT_2, 3001],
      ],
      certificates: { [`${FRONT_2}#3001`]: { kind: 'tls', issuer: ['Some Other Issuer R11'] } },
    });
    expect(await runProbe(CONFIG, io)).toBe(0);
    const questions = (address: string, port: number, scheme: 'http' | 'https') => [
      at(address, port, scheme, '/version.json'),
      at(address, port, scheme, '/api/version'),
      at(address, port, scheme, '/.well-known/openid-configuration', 'id.ownpace.eu'),
      at(address, port, scheme, '/.well-known/openid-configuration', 'id.ota.ownpace.eu'),
      at(address, port, scheme, '/api/v1/endpoints/statuses'),
      at(address, port, scheme, '/'),
    ];
    expect([...httpAsked].sort()).toEqual(
      [...questions(FRONT, 5432, 'http'), ...questions(FRONT_2, 3001, 'http'), ...questions(FRONT_2, 3001, 'https')].sort(),
    );
  });

  it.each([
    ['the app', '/version.json', '-', STAMP, 'the app (a build stamp at /version.json)'],
    ['the API', '/api/version', '-', STAMP, 'the API (a build stamp at /api/version)'],
    [
      'the sign-in service',
      '/.well-known/openid-configuration',
      'id.ownpace.eu',
      JSON.stringify({ issuer: 'https://id.ownpace.eu' }),
      "the sign-in service (live's issuer answers there)",
    ],
    [
      'the OTA stack\'s sign-in service',
      '/.well-known/openid-configuration',
      'id.ota.ownpace.eu',
      JSON.stringify({ issuer: 'https://id.ota.ownpace.eu' }),
      "the OTA stack's sign-in service (its issuer answers there)",
    ],
    [
      'the status page',
      '/api/v1/endpoints/statuses',
      '-',
      JSON.stringify([{ name: 'App', group: 'Ownpace', key: 'ownpace_app', results: [] }]),
      'the status page (its own list answers there)',
    ],
    ['a page that names Ownpace', '/', '-', '<!doctype html><title>Ownpace</title>', 'a page that names Ownpace'],
  ])('FAILS when it answers as %s, and prints nothing of the answer', async (_what, path, host, body, whose) => {
    for (const scheme of ['http', 'https'] as const) {
      const { io, lines } = fakeIo({
        open: [[FRONT, 3001]],
        certificates: scheme === 'https' ? { [`${FRONT}#3001`]: { kind: 'tls', issuer: ['Some Other Issuer R11'] } } : {},
        http: { [at(FRONT, 3001, scheme, path, host)]: answered(body) },
      });
      expect(await runProbe(CONFIG, io)).toBe(1);
      const fails = lines.filter((l) => l.startsWith('FAIL'));
      expect(fails).toHaveLength(1);
      expect(fails[0]).toMatch(
        new RegExp(
          `^FAIL  app\\.ownpace\\.eu, .*\\(IPv4\\): port 3001 answers as ${whose.replace(/[()./]/g, '\\$&')}, asked ` +
            `${scheme === 'https' ? 'over TLS' : 'in plain HTTP'}: one of live's own services, reached from the internet$`,
        ),
      );
      expect(lines.some((l) => l.startsWith('pass  no tried port'))).toBe(false);
      expect(lines.join('\n')).not.toContain(LIVE_COMMIT);
      expect(lines.join('\n')).not.toContain('<title>');
      expectNoAddress(lines);
    }
  });

  it('an answer that is none of those is a note: another\'s stamp-less JSON, another issuer, another status page, a page of somebody else', async () => {
    const { io, lines } = fakeIo({
      open: [[FRONT, 3001]],
      http: {
        [at(FRONT, 3001, 'http', '/version.json')]: answered(JSON.stringify({ version: '1.2.3' })),
        [at(FRONT, 3001, 'http', '/api/version')]: answered('not found', [['Content-Type', 'text/plain']], 404),
        [at(FRONT, 3001, 'http', '/.well-known/openid-configuration', 'id.ownpace.eu')]: answered(
          JSON.stringify({ issuer: 'https://login.example.org' }),
        ),
        [at(FRONT, 3001, 'http', '/api/v1/endpoints/statuses')]: answered(JSON.stringify([{ name: 'Shop', group: 'Somebody else' }])),
        [at(FRONT, 3001, 'http', '/')]: answered('<!doctype html><title>Welcome</title>'),
      },
    });
    expect(await runProbe(CONFIG, io)).toBe(0);
    const note = lines.find((l) => l.startsWith('note') && l.includes('port 3001 answers'));
    expect(note).toMatch(/and in HTTP it answered, and as none of live's own services; so not counted$/);
    expect(lines.join('\n')).not.toContain('login.example.org');
    expect(lines.join('\n')).not.toContain('Welcome');
  });

  it('FAILS when a question could not be put in HTTP: a port nobody could ask is a port nobody knows', async () => {
    const { io, lines } = fakeIo({
      open: [[FRONT, 3001]],
      http: { [at(FRONT, 3001, 'http', '/api/version')]: { untried: 'ECONNREFUSED' } },
    });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(lines.find((l) => l.startsWith('FAIL'))).toMatch(
      /^FAIL {2}app\.ownpace\.eu, .*\(IPv4\): port 3001 answers, and could not be asked in HTTP \(ECONNREFUSED\), so it is counted$/,
    );
  });

  it('one of live\'s own answering is the finding, whatever else on that port could not be asked in HTTP', async () => {
    const { io, lines } = fakeIo({
      open: [[FRONT, 3001]],
      http: {
        [at(FRONT, 3001, 'http', '/api/version')]: { untried: 'ECONNRESET' },
        [at(FRONT, 3001, 'http', '/version.json')]: answered(STAMP),
      },
    });
    expect(await runProbe(CONFIG, io)).toBe(1);
    const fails = lines.filter((l) => l.startsWith('FAIL'));
    expect(fails).toHaveLength(1);
    expect(fails[0]).toContain('port 3001 answers as the app (a build stamp at /version.json)');
  });

  it('FAILS when a port presents a certificate from Caddy\'s own local CA: the job dashboard, reached there', async () => {
    const { io, lines } = fakeIo({
      open: [
        [FRONT, 5432],
        [FRONT_2, 5432],
      ],
      certificates: { [`${FRONT_2}#5432`]: DASHBOARD },
    });
    expect(await runProbe(CONFIG, io)).toBe(1);
    const fails = lines.filter((l) => l.startsWith('FAIL'));
    expect(fails).toHaveLength(1);
    expect(fails[0]).toBe(
      "FAIL  app.ownpace.eu (IPv4): port 5432 presents a certificate from Caddy's own local CA, as the Trigger.dev " +
        "dashboard's TLS front does: the job dashboard, reached from the internet",
    );
    expect(lines.some((l) => l.startsWith('pass  no tried port'))).toBe(false);
    expect(lines.filter((l) => l.startsWith('note') && l.includes("not as one of live's own services"))).toHaveLength(1);
    expectNoAddress(lines);
  });

  it("FAILS on the root's name too, and on an issuer that carries more than one common name", async () => {
    const { io, lines } = fakeIo({
      open: [[FRONT, 5432]],
      certificates: { [`${FRONT}#5432`]: { kind: 'tls', issuer: ['A Proxy CA', `${CADDY_LOCAL_CA} - 2026 ECC Root`] } },
    });
    expect(await runProbe(CONFIG, io)).toBe(1);
    expect(lines.find((l) => l.startsWith('FAIL'))).toMatch(/port 5432 presents a certificate from Caddy's own local CA/);
  });

  it('a certificate from any other issuer is a note, and nothing of it is printed', async () => {
    const { io, lines } = fakeIo({
      open: [[FRONT, 5432]],
      certificates: { [`${FRONT}#5432`]: { kind: 'tls', issuer: ['Some Other Issuer R11'] } },
    });
    expect(await runProbe(CONFIG, io)).toBe(0);
    const note = lines.find((l) => l.startsWith('note') && l.includes("not as one of live's own services"));
    expect(note).toMatch(/over TLS it presented a certificate from an issuer that is not Caddy's local CA, and in HTTP it gave no HTTP answer; so not counted$/);
    expect(lines.join('\n')).not.toContain('R11');
    expectNoAddress(lines);
  });

  it('FAILS when the TLS hello could not be sent: a port nobody could ask over TLS is a port nobody knows', async () => {
    for (const untried of ['EPERM', 'timeout']) {
      const { io, lines } = fakeIo({
        open: [[FRONT, 5432]],
        certificates: { [`${FRONT}#5432`]: { untried } },
      });
      expect(await runProbe(CONFIG, io)).toBe(1);
      expect(lines.find((l) => l.startsWith('FAIL'))).toMatch(
        new RegExp(`^FAIL  app\\.ownpace\\.eu, .*\\(IPv4\\): port 5432 answers, and could not be asked over TLS \\(${untried}\\), so it is counted$`),
      );
    }
  });

  it('a PostgreSQL answer is the one finding, whatever the hello and the HTTP questions met', async () => {
    const { io, lines } = fakeIo({
      open: [[FRONT, 5432]],
      postgres: { [`${FRONT}#5432`]: { kind: 'postgres' } },
      certificates: { [`${FRONT}#5432`]: DASHBOARD },
      http: { [`${FRONT}#5432`]: answered(STAMP) },
    });
    expect(await runProbe(CONFIG, io)).toBe(1);
    const fails = lines.filter((l) => l.startsWith('FAIL'));
    expect(fails).toHaveLength(1);
    expect(fails[0]).toMatch(/port 5432 answers as PostgreSQL: a database, reached from the internet$/);
    expect(lines.some((l) => l.startsWith('pass  no tried port'))).toBe(false);
    expectNoAddress(lines);
  });

  it('FAILS when PostgreSQL\'s question could not be put, a timeout included', async () => {
    for (const untried of ['EPERM', 'timeout']) {
      const { io, lines } = fakeIo({
        open: [[FRONT, 5432]],
        postgres: { [`${FRONT}#5432`]: { untried } },
      });
      expect(await runProbe(CONFIG, io)).toBe(1);
      expect(lines.find((l) => l.startsWith('FAIL'))).toMatch(new RegExp(`could not be asked in PostgreSQL's protocol \\(${untried}\\)`));
    }
  });

  it('asks nothing on the machine\'s own address, or on one only the OTA names resolve to: there every answer still fails', async () => {
    const machine = fakeIo({ open: [[MACHINE, 5432]], certificates: { [`${MACHINE}#5432`]: DASHBOARD } });
    expect(await runProbe(CONFIG, machine.io)).toBe(1);
    expect(machine.lines).toContain("FAIL  the machine's own address (EXPOSURE_PROBE_HOST) (IPv4): port 5432 answers");
    expect([machine.pgAsked, machine.certAsked, machine.httpAsked]).toEqual([[], [], []]);
    const ota = fakeIo({ open: [[OTA_FRONT, 5432]] });
    expect(await runProbe(CONFIG, ota.io)).toBe(1);
    expect(ota.lines.find((l) => l.startsWith('FAIL'))).toMatch(/app\.ota\.ownpace\.eu.*port 5432 answers$/);
    expect([ota.pgAsked, ota.certAsked, ota.httpAsked]).toEqual([[], [], []]);
  });

  it('still FAILS on a production name\'s address that is the machine\'s own too, and asks it nothing', async () => {
    const { io, lines, pgAsked, httpAsked } = fakeIo({ open: [[FRONT, 5432]] });
    expect(await runProbe({ ...CONFIG, host: FRONT }, io)).toBe(1);
    expect(lines.filter((l) => l.startsWith('FAIL') && l.includes('port 5432 answers')).length).toBeGreaterThan(0);
    expect([pgAsked, httpAsked]).toEqual([[], []]);
  });

  it('the list of the front\'s own ports is no longer read: set, it is said once that it can be deleted, and it changes nothing', async () => {
    const quiet = fakeIo({ open: [[FRONT, 3001]] });
    expect(await runProbe(CONFIG, quiet.io)).toBe(0);
    expect(quiet.lines.some((l) => l.includes('EXPOSURE_PROBE_FRONT_PORTS'))).toBe(false);

    const set = fakeIo({ open: [[FRONT, 3001]] });
    expect(await runProbe({ ...CONFIG, frontListSet: true }, set.io)).toBe(0);
    expect(set.lines.filter((l) => l.includes('EXPOSURE_PROBE_FRONT_PORTS'))).toEqual([
      'note  EXPOSURE_PROBE_FRONT_PORTS is set, and has not been read since 2026-12-25: a port that answers on the ' +
        'front is asked what it is, listed or not. The variable can be deleted',
    ]);
    expect(set.lines.filter((l) => !l.includes('EXPOSURE_PROBE_FRONT_PORTS'))).toEqual(quiet.lines);

    const database = fakeIo({ open: [[FRONT, 5432]], postgres: { [`${FRONT}#5432`]: { kind: 'postgres' } } });
    expect(await runProbe({ ...CONFIG, frontListSet: true }, database.io)).toBe(1);
  });

  it('with nothing answering, nothing is asked and the pass line says so plainly', async () => {
    const { io, lines, pgAsked, certAsked, httpAsked } = fakeIo({});
    expect(await runProbe(CONFIG, io)).toBe(0);
    expect([pgAsked, certAsked, httpAsked]).toEqual([[], [], []]);
    expect(lines).toContain('pass  no tried port answers on 5 address(es)');
  });
});

/**
 * WHAT AN ANSWER SAYS IT IS. Each of these reads only what one of live's own
 * services answers; `a-probe-that-knows-its-own-services.unit.test.ts` holds
 * them to the product's own code and files.
 */
describe('which of live\'s own services an answer is', () => {
  const http = (body: string, headers: Array<[string, string]> = []) => ({ kind: 'http' as const, status: 200, headers, body });

  it('a build stamp is a version and a commit id in full, and nothing less', () => {
    expect(isBuildStamp(JSON.stringify({ version: '0.2.0-alpha.47', commit: LIVE_COMMIT }))).toBe(true);
    expect(isBuildStamp(`${JSON.stringify({ version: '0.2.0-alpha.47', commit: LIVE_COMMIT })}\n`)).toBe(true);
    for (const not of [
      { version: '0.2.0-alpha.47' },
      { commit: LIVE_COMMIT },
      { version: '0.2.0-alpha.47', commit: 'unknown' },
      { version: '0.2.0-alpha.47', commit: LIVE_COMMIT.slice(0, 7) },
      { version: 47, commit: LIVE_COMMIT },
      [{ version: '0.2.0-alpha.47', commit: LIVE_COMMIT }],
      null,
    ]) {
      expect(isBuildStamp(JSON.stringify(not)), JSON.stringify(not)).toBe(false);
    }
    expect(isBuildStamp('<!doctype html>')).toBe(false);
    expect(isBuildStamp('')).toBe(false);
  });

  it('an issuer is named by the document itself, exactly', () => {
    expect(namesIssuer(JSON.stringify({ issuer: 'https://id.ownpace.eu', jwks_uri: 'x' }), 'https://id.ownpace.eu')).toBe(true);
    expect(namesIssuer(JSON.stringify({ issuer: 'https://id.ownpace.eu/' }), 'https://id.ownpace.eu')).toBe(false);
    expect(namesIssuer(JSON.stringify({ issuer: OTA_ISSUER }), 'https://id.ownpace.eu')).toBe(false);
    expect(namesIssuer(JSON.stringify({ issuer: OTA_ISSUER }), OTA_ISSUER)).toBe(true);
    expect(namesIssuer('https://id.ownpace.eu', 'https://id.ownpace.eu')).toBe(false);
    expect(namesIssuer('null', 'https://id.ownpace.eu')).toBe(false);
    expect(OTA_ISSUER).toBe('https://id.ota.ownpace.eu');
  });

  it('the status page\'s list is rows, one of them in the stack\'s group', () => {
    expect(STATUS_GROUP).toBe('Ownpace');
    expect(isOurStatusList(JSON.stringify([{ name: 'Elsewhere', group: 'Other' }, { name: 'App', group: 'Ownpace' }]))).toBe(true);
    expect(isOurStatusList(JSON.stringify([{ name: 'Ownpace', group: 'Other' }]))).toBe(false);
    expect(isOurStatusList(JSON.stringify([]))).toBe(false);
    expect(isOurStatusList(JSON.stringify({ group: 'Ownpace' }))).toBe(false);
    expect(isOurStatusList(JSON.stringify([null, 'Ownpace']))).toBe(false);
    expect(isOurStatusList('Ownpace')).toBe(false);
  });

  it('a page names Ownpace in its text or in a header, in any case', () => {
    expect(namesOwnpace(http('<title>Ownpace</title>'))).toBe(true);
    expect(namesOwnpace(http('', [['Content-Security-Policy', "connect-src 'self' https://id.ownpace.eu"]]))).toBe(true);
    expect(namesOwnpace(http('<title>Welcome</title>', [['Server', 'nginx']]))).toBe(false);
  });

  it('asks six questions, each with what a finding says and nothing of an answer in it', () => {
    expect(SERVICE_QUESTIONS.map((q) => `${q.host ?? '-'} ${q.path}`)).toEqual([
      '- /version.json',
      '- /api/version',
      'id.ownpace.eu /.well-known/openid-configuration',
      'id.ota.ownpace.eu /.well-known/openid-configuration',
      '- /api/v1/endpoints/statuses',
      '- /',
    ]);
    expect(ANSWER_BYTES).toBe(65536);
  });
});

describe("Caddy's own local CA, by the issuer's common names (2026-11-21)", () => {
  it("knows the intermediate that signs the dashboard front's certificate, and the root above it", () => {
    expect(CADDY_LOCAL_CA).toBe('Caddy Local Authority');
    expect(fromCaddyLocalCa(['Caddy Local Authority - ECC Intermediate'])).toBe(true);
    expect(fromCaddyLocalCa(['Caddy Local Authority - 2026 ECC Root'])).toBe(true);
    expect(fromCaddyLocalCa(['Another CA', 'Caddy Local Authority - ECC Intermediate'])).toBe(true);
  });

  it('knows no other issuer, and a name that only contains it, or writes it otherwise, is another', () => {
    expect(fromCaddyLocalCa([])).toBe(false);
    expect(fromCaddyLocalCa(['R11'])).toBe(false);
    expect(fromCaddyLocalCa(['Not the Caddy Local Authority'])).toBe(false);
    expect(fromCaddyLocalCa(['caddy local authority - ECC Intermediate'])).toBe(false);
  });
});

describe('the configuration the workflow hands it', () => {
  const derived = [3001, 3123, 5432];

  it('adds live\'s ports to the derived ones, sorted and once each', () => {
    const r = probeConfig(
      { EXPOSURE_PROBE_LIVE_PORTS: '4123, 4126 5432', EXPOSURE_PROBE_HOST: MACHINE, EXPOSURE_PROBE_OTA_NAMES: 'report' },
      derived,
    );
    expect(r.errors).toEqual([]);
    expect(r.config?.ports).toEqual([3001, 3123, 4123, 4126, 5432]);
    expect(r.config?.otaMode).toBe('report');
  });

  it('refuses to run without live\'s ports: "nothing else answers" would not cover live', () => {
    const r = probeConfig({ EXPOSURE_PROBE_OTA_NAMES: 'report' }, derived);
    expect(r.config).toBeUndefined();
    expect(r.errors.join('\n')).toContain('EXPOSURE_PROBE_LIVE_PORTS');
  });

  it.each(['30a1', '0', '70000', '3001-3005'])('refuses a live port that is not one port number: %s', (v) => {
    const r = probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: v, EXPOSURE_PROBE_OTA_NAMES: 'report' }, derived);
    expect(r.config).toBeUndefined();
    expect(r.errors.join('\n')).toContain('EXPOSURE_PROBE_LIVE_PORTS');
  });

  it('refuses an OTA mode that is not one of the three, and defaults to report', () => {
    expect(probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: '4123', EXPOSURE_PROBE_OTA_NAMES: 'maybe' }, derived).config).toBeUndefined();
    expect(probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: '4123' }, derived).config?.otaMode).toBe('report');
  });

  it('refuses a site mode that is not report or required, and defaults to report', () => {
    const bad = probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: '4123', EXPOSURE_PROBE_SITE_NAME: 'maybe' }, derived);
    expect(bad.config).toBeUndefined();
    expect(bad.errors.join('\n')).toContain('EXPOSURE_PROBE_SITE_NAME');
    expect(probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: '4123' }, derived).config?.siteMode).toBe('report');
    expect(probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: '4123', EXPOSURE_PROBE_SITE_NAME: 'required' }, derived).config?.siteMode).toBe('required');
  });

  it('no longer reads the list of the front\'s own ports: whether it is set, never what it holds', () => {
    const r = probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: '4123', EXPOSURE_PROBE_FRONT_PORTS: '5432, 6000 5432' }, derived);
    expect(r.errors).toEqual([]);
    expect(r.config?.frontListSet).toBe(true);
    // Its ports are not added to those tried: a port is tried because a stack publishes it.
    expect(r.config?.ports).toEqual([3001, 3123, 4123, 5432]);
    // And what it holds is not read, so nothing in it can stop a run.
    expect(probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: '4123', EXPOSURE_PROBE_FRONT_PORTS: 'not a port, 443' }, derived).errors).toEqual([]);
    for (const unset of [{}, { EXPOSURE_PROBE_FRONT_PORTS: '' }, { EXPOSURE_PROBE_FRONT_PORTS: '  ' }]) {
      expect(probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: '4123', ...unset }, derived).config?.frontListSet).toBe(false);
    }
  });

  it('never repeats the secret in a refusal', () => {
    const r = probeConfig({ EXPOSURE_PROBE_LIVE_PORTS: 'x', EXPOSURE_PROBE_HOST: MACHINE }, derived);
    expect(r.errors.join('\n')).not.toContain(MACHINE);
  });
});

describe('the real network, against a port on this machine', () => {
  let server: Server | undefined;
  afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

  it('tells a port that answers from one that does not', async () => {
    server = createServer((s) => s.end());
    await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const net = realNetwork({ connectMs: 2000 });
    expect(await net.connect('127.0.0.1', port)).toBe('open');
    await new Promise<void>((done) => server!.close(() => done()));
    server = undefined;
    expect(await net.connect('127.0.0.1', port)).toBe('closed');
  });

  /** A server on loopback that answers what it is given, and records what it got. */
  async function serve(answer: (got: Buffer) => Buffer | null, after: 'end' | 'stay' = 'stay') {
    const got: Buffer[] = [];
    server = createServer((s) => {
      s.on('data', (chunk: Buffer) => {
        got.push(chunk);
        const reply = answer(Buffer.concat(got));
        if (reply) s.write(reply);
        if (after === 'end') s.end();
      });
    });
    await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done));
    const address = server.address();
    return { port: typeof address === 'object' && address ? address.port : 0, got };
  }

  it('sends PostgreSQL\'s SSLRequest and nothing else, and knows its answer', async () => {
    const { port, got } = await serve(() => Buffer.from('N'));
    const answer = await realNetwork({ connectMs: 2000 }).postgres('127.0.0.1', port);
    expect(answer).toEqual({ kind: 'postgres' });
    expect(Buffer.concat(got)).toEqual(SSL_REQUEST);
    expect([...SSL_REQUEST]).toEqual([0, 0, 0, 8, 0x04, 0xd2, 0x16, 0x2f]);
  });

  it('counts S, PostgreSQL\'s other answer, the same way', async () => {
    const { port } = await serve(() => Buffer.from('S'));
    expect(await realNetwork({ connectMs: 2000 }).postgres('127.0.0.1', port)).toEqual({ kind: 'postgres' });
  });

  it('calls other bytes other, by how many, and never what they were', async () => {
    const { port } = await serve(() => Buffer.from('HTTP/1.1 400 Bad Request\r\n\r\n'), 'end');
    const answer = await realNetwork({ connectMs: 2000 }).postgres('127.0.0.1', port);
    expect(answer).toMatchObject({ kind: 'other' });
    expect(JSON.stringify(answer)).not.toContain('HTTP');
  });

  it('a connection that never forms is untried, never an answer: the request was not sent', async () => {
    const { port } = await serve(() => null);
    await new Promise<void>((done) => server!.close(() => done()));
    server = undefined;
    expect(await realNetwork({ connectMs: 2000 }).postgres('127.0.0.1', port)).toEqual({ untried: 'ECONNREFUSED' });
  });

  it('tells a port that says nothing from one that closes without a word', async () => {
    const silent = await serve(() => null);
    expect(await realNetwork({ connectMs: 500 }).postgres('127.0.0.1', silent.port)).toEqual({ kind: 'silent' });
    await new Promise<void>((done) => server!.close(() => done()));
    const closing = await serve(() => null, 'end');
    expect(await realNetwork({ connectMs: 2000 }).postgres('127.0.0.1', closing.port)).toEqual({ kind: 'closed' });
  });

  it('a TLS hello that a port resets finished no handshake, as the front\'s listed ports answered it on 2026-11-21', async () => {
    server = createServer((s) => s.on('data', () => s.resetAndDestroy()));
    await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    expect(await realNetwork({ tlsMs: 2000 }).certificate('127.0.0.1', port)).toEqual({ kind: 'not-tls' });
  });

  it('a port that takes the hello and says nothing finished no handshake within the timeout', async () => {
    const { port } = await serve(() => null);
    expect(await realNetwork({ tlsMs: 500 }).certificate('127.0.0.1', port)).toEqual({ kind: 'not-tls' });
  });

  it('a hello whose connection never formed is untried, never an answer: nothing was asked', async () => {
    const { port } = await serve(() => null);
    await new Promise<void>((done) => server!.close(() => done()));
    server = undefined;
    expect(await realNetwork({ tlsMs: 2000 }).certificate('127.0.0.1', port)).toEqual({ untried: 'ECONNREFUSED' });
  });

  // ---- one question in HTTP (2026-12-25) ----

  /** An HTTP server on loopback, plain or over TLS with a certificate made for this run, that records what it was asked. */
  async function web(answer: (req: IncomingMessage) => { status?: number; headers?: Array<[string, string]>; body?: string }, tls = false) {
    const asked: Array<{ method?: string; url?: string; host?: string }> = [];
    const handler = (req: IncomingMessage, res: import('node:http').ServerResponse) => {
      asked.push({ method: req.method, url: req.url, host: req.headers.host });
      const { status = 200, headers = [], body = '' } = answer(req);
      res.writeHead(status, headers.flat());
      res.end(body);
    };
    const made = tls ? createHttpsServer(aCertificateFor(['localhost']), handler) : createHttpServer(handler);
    server = made as unknown as Server;
    await new Promise<void>((done) => made.listen(0, '127.0.0.1', done));
    const address = made.address();
    return { port: typeof address === 'object' && address ? address.port : 0, asked };
  }

  it('asks one page, by the address itself or by the name it is given, and hands back the status, the headers as they arrived and the body', async () => {
    const { port, asked } = await web(() => ({
      headers: [
        ['Content-Type', 'application/json'],
        ['Set-Cookie', 'a=1'],
        ['Set-Cookie', 'b=2'],
      ],
      body: '{"version":"0.2.0-alpha.47","commit":"0123456789abcdef0123456789abcdef01234567"}',
    }));
    const net = realNetwork({ fetchMs: 2000 });
    const answer = await net.http('127.0.0.1', port, { tls: false, host: null, path: '/api/version' });
    expect(answer).toMatchObject({ kind: 'http', status: 200 });
    if (!('kind' in answer) || answer.kind !== 'http') throw new Error('no HTTP answer');
    expect(isBuildStamp(answer.body)).toBe(true);
    expect(answer.headers.filter(([name]) => name.toLowerCase() === 'set-cookie').map(([, v]) => v)).toEqual(['a=1', 'b=2']);
    await net.http('127.0.0.1', port, { tls: false, host: 'id.ownpace.eu', path: '/.well-known/openid-configuration' });
    expect(asked).toEqual([
      { method: 'GET', url: '/api/version', host: `127.0.0.1:${port}` },
      { method: 'GET', url: '/.well-known/openid-configuration', host: 'id.ownpace.eu' },
    ]);
  });

  it('follows no redirect, and reads no more of a body than it needs', async () => {
    const { port, asked } = await web((req) =>
      req.url === '/' ? { status: 302, headers: [['Location', '/elsewhere']] } : { body: 'x'.repeat(4 * ANSWER_BYTES) },
    );
    const net = realNetwork({ fetchMs: 2000 });
    expect(await net.http('127.0.0.1', port, { tls: false, host: null, path: '/' })).toMatchObject({ kind: 'http', status: 302, body: '' });
    expect(asked).toHaveLength(1);
    const long = await net.http('127.0.0.1', port, { tls: false, host: null, path: '/long' });
    expect('kind' in long && long.kind === 'http' ? long.body.length : -1).toBe(ANSWER_BYTES);
  });

  it('an answer whose body never ends is an HTTP answer all the same: given once enough has come, or at the timeout with what came', async () => {
    // Headers, a body, and then nothing more: the connection stays open.
    const endless = (body: string) => {
      const made = createHttpServer((_req, res) => {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.write(body);
      });
      server = made as unknown as Server;
      return new Promise<number>((done) =>
        made.listen(0, '127.0.0.1', () => {
          const address = made.address();
          done(typeof address === 'object' && address ? address.port : 0);
        }),
      );
    };
    const long = await endless('x'.repeat(2 * ANSWER_BYTES));
    const started = Date.now();
    const enough = await realNetwork({ fetchMs: 8000 }).http('127.0.0.1', long, { tls: false, host: null, path: '/' });
    expect('kind' in enough && enough.kind === 'http' ? enough.body.length : -1).toBe(ANSWER_BYTES);
    // Not waited for: the timeout is eight seconds away.
    expect(Date.now() - started).toBeLessThan(4000);
    (server as unknown as { closeAllConnections(): void }).closeAllConnections();
    await new Promise<void>((done) => server!.close(() => done()));

    const short = await endless('<title>Ownpace</title>');
    const atTheTimeout = await realNetwork({ fetchMs: 500 }).http('127.0.0.1', short, { tls: false, host: null, path: '/' });
    expect(atTheTimeout).toMatchObject({ kind: 'http', status: 200, body: '<title>Ownpace</title>' });
    (server as unknown as { closeAllConnections(): void }).closeAllConnections();
  });

  it('asks over TLS without a server name and without holding the certificate to anything', async () => {
    const { port, asked } = await web(() => ({ body: '<title>Ownpace</title>' }), true);
    const net = realNetwork({ fetchMs: 3000 });
    const answer = await net.http('127.0.0.1', port, { tls: true, host: null, path: '/' });
    expect(answer).toMatchObject({ kind: 'http', status: 200, body: '<title>Ownpace</title>' });
    expect(asked).toEqual([{ method: 'GET', url: '/', host: `127.0.0.1:${port}` }]);
    // Asked plainly, a port that speaks TLS gives no HTTP answer.
    expect(await net.http('127.0.0.1', port, { tls: false, host: null, path: '/' })).toEqual({ kind: 'no-http' });
  });

  it('a port that answers what is not HTTP, says nothing, or speaks no TLS gave no HTTP answer', async () => {
    const postgres = await serve(() => Buffer.from('N'), 'end');
    expect(await realNetwork({ fetchMs: 2000 }).http('127.0.0.1', postgres.port, { tls: false, host: null, path: '/' })).toEqual({ kind: 'no-http' });
    await new Promise<void>((done) => server!.close(() => done()));
    const silent = await serve(() => null);
    expect(await realNetwork({ fetchMs: 400 }).http('127.0.0.1', silent.port, { tls: false, host: null, path: '/' })).toEqual({ kind: 'no-http' });
    await new Promise<void>((done) => server!.close(() => done()));
    const plain = await web(() => ({ body: 'plain' }));
    expect(await realNetwork({ fetchMs: 2000 }).http('127.0.0.1', plain.port, { tls: true, host: null, path: '/' })).toEqual({ kind: 'no-http' });
  });

  it('a connection that never formed is untried, never an answer: nothing was asked', async () => {
    const { port } = await web(() => ({}));
    await new Promise<void>((done) => server!.close(() => done()));
    server = undefined;
    for (const tls of [false, true]) {
      expect(await realNetwork({ fetchMs: 2000 }).http('127.0.0.1', port, { tls, host: null, path: '/' })).toEqual({ untried: 'ECONNREFUSED' });
    }
  });

  it('tries once more before it says so: the port answered a moment ago, and one refusal is not "nobody could ask"', async () => {
    const first = await web(() => ({}));
    await new Promise<void>((done) => server!.close(() => done()));
    server = undefined;
    const pending = realNetwork({ fetchMs: 2000 }).http('127.0.0.1', first.port, { tls: false, host: null, path: '/again' });
    // Back within the pause between the two tries, on the same port.
    const back = createHttpServer((_req, res) => res.end('back'));
    server = back as unknown as Server;
    await new Promise<void>((done) => back.listen(first.port, '127.0.0.1', done));
    expect(await pending).toMatchObject({ kind: 'http', status: 200, body: 'back' });
  });
});

/** Enough of a TLS socket for the hello: its events, its timeout, and the certificate it is handed. */
class FakeTlsSocket extends EventEmitter {
  cert: Record<string, unknown> = {};
  destroyed = false;
  setTimeout(_ms: number, onTimeout: () => void) {
    this.once('timeout', onTimeout);
    return this;
  }
  getPeerCertificate() {
    return this.cert;
  }
  destroy() {
    this.destroyed = true;
    return this;
  }
}

describe('the hello on a front port, through a TLS socket handed to it', () => {
  function network(tlsMs = 10000) {
    const sockets: FakeTlsSocket[] = [];
    const options: Array<Record<string, unknown>> = [];
    const net = realNetwork({
      tlsMs,
      connectTls: (o) => {
        options.push(o);
        const socket = new FakeTlsSocket();
        sockets.push(socket);
        return socket;
      },
    });
    return { net, sockets, options };
  }

  it("names no server, verifies nothing, and keeps only the issuer's common names", async () => {
    const { net, sockets, options } = network();
    const pending = net.certificate('192.0.2.10', 3443);
    const socket = sockets[0]!;
    socket.cert = {
      issuer: { CN: `${CADDY_LOCAL_CA} - ECC Intermediate`, O: 'Caddy' },
      subject: {},
      subjectaltname: 'IP Address:192.0.2.99',
    };
    socket.emit('connect');
    socket.emit('secureConnect');
    expect(await pending).toEqual({ kind: 'tls', issuer: [`${CADDY_LOCAL_CA} - ECC Intermediate`] });
    expect(options).toEqual([{ host: '192.0.2.10', port: 3443, rejectUnauthorized: false }]);
    expect(socket.destroyed).toBe(true);
  });

  it('reads an issuer that carries its common name twice as both, and one that carries none as none', async () => {
    const twice = network();
    const pendingTwice = twice.net.certificate('192.0.2.10', 3443);
    twice.sockets[0]!.cert = { issuer: { CN: ['One CA', 'Two CA'] } };
    twice.sockets[0]!.emit('connect');
    twice.sockets[0]!.emit('secureConnect');
    expect(await pendingTwice).toEqual({ kind: 'tls', issuer: ['One CA', 'Two CA'] });
    const none = network();
    const pendingNone = none.net.certificate('192.0.2.10', 3443);
    none.sockets[0]!.emit('connect');
    none.sockets[0]!.emit('secureConnect');
    expect(await pendingNone).toEqual({ kind: 'tls', issuer: [] });
  });

  it('an error after the connection formed is no handshake; before it, or one that says the runner cannot try, is untried', async () => {
    const reset = network();
    const pendingReset = reset.net.certificate('192.0.2.10', 3443);
    reset.sockets[0]!.emit('connect');
    reset.sockets[0]!.emit('error', Object.assign(new Error('reset'), { code: 'ECONNRESET' }));
    expect(await pendingReset).toEqual({ kind: 'not-tls' });
    const refused = network();
    const pendingRefused = refused.net.certificate('192.0.2.10', 3443);
    refused.sockets[0]!.emit('error', Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }));
    expect(await pendingRefused).toEqual({ untried: 'ECONNREFUSED' });
    const denied = network();
    const pendingDenied = denied.net.certificate('192.0.2.10', 3443);
    denied.sockets[0]!.emit('connect');
    denied.sockets[0]!.emit('error', Object.assign(new Error('denied'), { code: 'EPERM' }));
    expect(await pendingDenied).toEqual({ untried: 'EPERM' });
  });

  it('a timeout after the connection formed is no handshake, and before it untried', async () => {
    const after = network(10);
    const pendingAfter = after.net.certificate('192.0.2.10', 3443);
    after.sockets[0]!.emit('connect');
    after.sockets[0]!.emit('timeout');
    expect(await pendingAfter).toEqual({ kind: 'not-tls' });
    const before = network(10);
    const pendingBefore = before.net.certificate('192.0.2.10', 3443);
    before.sockets[0]!.emit('timeout');
    expect(await pendingBefore).toEqual({ untried: 'timeout' });
  });
});
