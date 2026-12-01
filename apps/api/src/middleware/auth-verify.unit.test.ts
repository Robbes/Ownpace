// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Tests for the auth middleware's verification wiring (review findings):
 *  - selectAuthMode: managed JWKS wins over a symmetric JWT_SECRET.
 *  - authenticate: self-host HS256 accept / reject / expired-message path.
 *  - the tenant-membership gate (0020 T1): a verified signature is not an
 *    authorization; membership is confirmed and the role comes from the row.
 *  - assertProductionAuthConfig (0020 T2): placeholder secrets refuse to boot.
 *  - assertManagedAudience (workplan 0132, 2026-10-04): an issuer without an
 *    audience refuses to boot, on every NODE_ENV.
 *  - assertTokenVerifierConfigured (0006 §X: an outside, read-only check of
 *    2026-12-01, RSK-01 AUTH): with no verifier at all, tokens are read
 *    unverified only where NODE_ENV is exactly `development` or `test`; any
 *    other value, unset included, is refused at the door and at start-up.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Request, Response } from 'express';
import {
  authenticate,
  optionalAuth,
  selectAuthMode,
  assertProductionAuthConfig,
  assertManagedAudience,
  assertTokenVerifierConfigured,
  __setMembershipLookupForTests,
} from './auth.ts';

const SECRET = 'unit-test-secret';

function claims(overrides: Record<string, unknown> = {}) {
  return { sub: 'user-1', tenantId: 'tenant-1', role: 'admin', email: 'u@example.com', ...overrides };
}

function mockRes() {
  const res = { locals: {} } as unknown as Response & { statusCode?: number; body?: unknown };
  res.status = vi.fn().mockImplementation((code: number) => {
    (res as { statusCode?: number }).statusCode = code;
    return res;
  }) as unknown as Response['status'];
  res.json = vi.fn().mockImplementation((b: unknown) => {
    (res as { body?: unknown }).body = b;
    return res;
  }) as unknown as Response['json'];
  return res;
}

function reqWith(token?: string): Request {
  return { headers: token ? { authorization: `Bearer ${token}` } : {} } as unknown as Request;
}

describe('selectAuthMode (precedence)', () => {
  it('prefers the managed JWKS path when JWT_ISSUER is set, even if JWT_SECRET is also set', () => {
    expect(selectAuthMode('https://issuer.example/', SECRET)).toBe('managed');
    expect(selectAuthMode('https://issuer.example/', undefined)).toBe('managed');
  });
  it('uses the local secret only when no issuer is configured', () => {
    expect(selectAuthMode(undefined, SECRET)).toBe('local');
  });
  it('falls back to dev when neither is configured', () => {
    expect(selectAuthMode(undefined, undefined)).toBe('dev');
  });
});

describe('authenticate (self-host HS256)', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
    delete process.env.JWT_ISSUER;
    // These tests exercise VERIFICATION; the membership gate gets a fake that
    // admits the token's subject with its claimed role (gate tests below use
    // fakes that disagree with the claims).
    __setMembershipLookupForTests(async () => ({ role: 'admin' }));
  });
  afterEach(() => {
    delete process.env.JWT_SECRET;
    __setMembershipLookupForTests(null);
    vi.restoreAllMocks();
  });

  it('accepts a valid token and attaches the tenant context', async () => {
    const token = jwt.sign(claims(), SECRET, { algorithm: 'HS256' });
    const req = reqWith(token);
    const res = mockRes();
    const next = vi.fn();

    await authenticate(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
    expect((req as unknown as { tenantId?: string }).tenantId).toBe('tenant-1');
    expect((req as unknown as { userRole?: string }).userRole).toBe('admin');
  });

  it('rejects an expired token with a distinct "Token expired" message', async () => {
    const token = jwt.sign(claims(), SECRET, { algorithm: 'HS256', expiresIn: '-1s' });
    const res = mockRes();
    const next = vi.fn();

    await authenticate(reqWith(token), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect((res as { body?: { message?: string } }).body?.message).toBe('Token expired');
  });

  it('rejects a tampered token as Invalid token', async () => {
    const token = jwt.sign(claims(), SECRET, { algorithm: 'HS256' });
    const tampered = `${token.split('.').slice(0, 2).join('.')}.deadbeef`;
    const res = mockRes();
    const next = vi.fn();

    await authenticate(reqWith(tampered), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect((res as { body?: { message?: string } }).body?.message).toBe('Invalid token');
  });

  it('rejects a missing Authorization header', async () => {
    const res = mockRes();
    const next = vi.fn();

    await authenticate(reqWith(undefined), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });
});

describe('tenant-membership gate (0020 T1)', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
    delete process.env.JWT_ISSUER;
  });
  afterEach(() => {
    delete process.env.JWT_SECRET;
    __setMembershipLookupForTests(null);
    vi.restoreAllMocks();
  });

  it('403s a validly-SIGNED token whose subject is no member of the claimed tenant', async () => {
    // The attack the gate closes: the signature is genuine (attacker holds the
    // secret, or the IdP assigned the claim unchecked) but the membership does
    // not exist. Verification passes; authorization must not.
    __setMembershipLookupForTests(async () => null);
    const token = jwt.sign(claims({ tenantId: 'victim-tenant', role: 'owner' }), SECRET, {
      algorithm: 'HS256',
    });
    const req = reqWith(token);
    const res = mockRes();
    const next = vi.fn();

    await authenticate(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect((res as { body?: { message?: string } }).body?.message).toMatch(/membership/i);
    expect((req as unknown as { tenantId?: string }).tenantId).toBeUndefined();
  });

  it('takes the role from the tenant_member ROW, never from the token', async () => {
    // Token claims owner; the row says viewer. The row wins — a client cannot
    // self-assign a role by writing it into its own claims.
    __setMembershipLookupForTests(async () => ({ role: 'viewer' }));
    const token = jwt.sign(claims({ role: 'owner' }), SECRET, { algorithm: 'HS256' });
    const req = reqWith(token);
    const res = mockRes();
    const next = vi.fn();

    await authenticate(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as unknown as { userRole?: string }).userRole).toBe('viewer');
  });

  it('passes the CLAIMED tenant and subject to the lookup (RLS scopes the query)', async () => {
    const seen: Array<[string, string]> = [];
    __setMembershipLookupForTests(async (tenantId, userId) => {
      seen.push([tenantId, userId]);
      return { role: 'member' };
    });
    const token = jwt.sign(claims(), SECRET, { algorithm: 'HS256' });

    await authenticate(reqWith(token), mockRes(), vi.fn());

    expect(seen).toEqual([['tenant-1', 'user-1']]);
  });

  it('a lookup failure is a 500, never a pass — the gate fails closed', async () => {
    __setMembershipLookupForTests(async () => {
      throw new Error('database unreachable');
    });
    const token = jwt.sign(claims(), SECRET, { algorithm: 'HS256' });
    const res = mockRes();
    const next = vi.fn();

    await authenticate(reqWith(token), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
  });

  /**
   * A NOTE ON WHAT THIS TEST CANNOT SEE, because the next person to mutate it
   * deserves the answer rather than the puzzle.
   *
   * Deleting the `if (!membership) { next(); return; }` guard in `optionalAuth`
   * does NOT fail this test, and no assertion here could make it. With the
   * guard gone, `membership` is null, `role = membership.role` throws a
   * TypeError, and `optionalAuth`'s blanket `catch (_error) { next(); }` turns
   * that into the same observable outcome this test asserts: next() called
   * once, no context attached. The two are externally identical.
   *
   * So it is an EQUIVALENT MUTANT, not a coverage gap — but only because that
   * catch swallows everything. It is also the reason a genuine bug in
   * `optionalAuth` (a typo, a null dereference) degrades silently to
   * "unauthenticated" rather than surfacing, which is hard rule 9's shape on a
   * security path. Narrowing the catch to verification failures would make
   * this mutant detectable AND stop masking our own errors; it would also mean
   * some requests that currently pass through anonymously become 500s, which
   * is a behaviour change on an auth boundary and an owner's call.
   */
  it('optionalAuth attaches NO context without membership — optional means absent, not weaker', async () => {
    __setMembershipLookupForTests(async () => null);
    const token = jwt.sign(claims(), SECRET, { algorithm: 'HS256' });
    const req = reqWith(token);
    const next = vi.fn();

    await optionalAuth(req, mockRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as unknown as { userId?: string }).userId).toBeUndefined();
    expect((req as unknown as { tenantId?: string }).tenantId).toBeUndefined();
  });

  it('optionalAuth takes the role from the ROW too, not from the token', async () => {
    // The gap the test above does not close. `authenticate` has had this
    // assertion since 0020 T1; `optionalAuth` never did, and on 2026-08-07
    // deleting its `role = membership.role` survived the whole suite.
    //
    // It is the same privilege escalation, on a path that is easy to think of
    // as lower-stakes because the auth is "optional". It is not lower-stakes:
    // a route using optionalAuth still reads `userRole` when a token IS
    // present, and here the token would be setting it.
    __setMembershipLookupForTests(async () => ({ role: 'viewer' }));
    const token = jwt.sign(claims({ role: 'owner' }), SECRET, { algorithm: 'HS256' });
    const req = reqWith(token);
    const next = vi.fn();

    await optionalAuth(req, mockRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as unknown as { userRole?: string }).userRole).toBe('viewer');
    expect((req as unknown as { tenantId?: string }).tenantId).toBe('tenant-1');
  });
});

describe('the wiring around the gate', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
    delete process.env.JWT_ISSUER;
    __setMembershipLookupForTests(async () => ({ role: 'admin' }));
  });
  afterEach(() => {
    delete process.env.JWT_SECRET;
    delete process.env.NODE_ENV;
    __setMembershipLookupForTests(null);
    vi.restoreAllMocks();
  });

  it('publishes the tenant on res.locals, which is what scopes RLS', async () => {
    // `res.locals.tenantId` is how the request's tenant reaches the database
    // layer to set `app.current_tenant`. Deleting that line survived the suite
    // on 2026-08-07: every assertion was about the REQUEST object, and nothing
    // looked at the channel the query path actually reads.
    //
    // Its absence does not fail loudly — RLS with no tenant set returns no
    // rows, which reads as "this tenant has no data" rather than as a bug.
    const token = jwt.sign(claims(), SECRET, { algorithm: 'HS256' });
    const res = mockRes();

    await authenticate(reqWith(token), res, vi.fn());

    expect(res.locals.tenantId).toBe('tenant-1');
  });

  it('a server with no verifier configured is a 500 in production, not a 401', async () => {
    // The distinction is the whole point. 401 says "your token is wrong" and
    // sends an operator to look at the client; this is the SERVER being
    // unconfigured, and it must say so (hard rule 9). Untested until now —
    // reporting it as 401 survived the suite.
    delete process.env.JWT_SECRET;
    delete process.env.JWT_ISSUER;
    process.env.NODE_ENV = 'production';
    const token = jwt.sign(claims(), SECRET, { algorithm: 'HS256' });
    const res = mockRes();
    const next = vi.fn();

    await authenticate(reqWith(token), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
    expect((res as { body?: { message?: string } }).body?.message).toMatch(/JWT_SECRET|JWT_ISSUER/);
  });

  it('requires the Bearer scheme, not merely some Authorization header', async () => {
    // `authHeader.substring(7)` assumes exactly "Bearer ". Accepting any scheme
    // meant slicing seven characters off whatever arrived and calling the
    // remainder a token — which fails, but as "Invalid token" rather than as
    // the malformed request it is. Relaxing the check to `!authHeader`
    // survived the suite.
    const token = jwt.sign(claims(), SECRET, { algorithm: 'HS256' });
    for (const scheme of ['Basic', 'Token', 'bearer']) {
      const res = mockRes();
      const next = vi.fn();

      await authenticate(
        { headers: { authorization: `${scheme} ${token}` } } as unknown as Request,
        res,
        next,
      );

      expect(next, scheme).not.toHaveBeenCalled();
      expect(res.status, scheme).toHaveBeenCalledWith(401);
      expect((res as { body?: { message?: string } }).body?.message, scheme).toMatch(
        /Missing or invalid Authorization header/,
      );
    }
  });
});

describe('assertProductionAuthConfig (0020 T2)', () => {
  it('refuses to boot in production with a known-placeholder JWT_SECRET', () => {
    expect(() =>
      assertProductionAuthConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'change-this-in-production',
      } as NodeJS.ProcessEnv)
    ).toThrow(/placeholder/i);
    expect(() =>
      assertProductionAuthConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'your-super-secret-jwt-key-change-in-production',
      } as NodeJS.ProcessEnv)
    ).toThrow(/placeholder/i);
  });

  it('accepts a real secret in production', () => {
    expect(() =>
      assertProductionAuthConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'a-genuinely-random-value-nobody-committed',
      } as NodeJS.ProcessEnv)
    ).not.toThrow();
  });

  it('does not police non-production (dev stacks may run the example env)', () => {
    expect(() =>
      assertProductionAuthConfig({
        NODE_ENV: 'development',
        JWT_SECRET: 'change-this-in-production',
      } as NodeJS.ProcessEnv)
    ).not.toThrow();
  });

  it('ignores JWT_SECRET when JWKS mode is configured (the secret is not in use)', () => {
    expect(() =>
      assertProductionAuthConfig({
        NODE_ENV: 'production',
        JWT_ISSUER: 'https://issuer.example/',
        JWT_SECRET: 'change-this-in-production',
      } as NodeJS.ProcessEnv)
    ).not.toThrow();
  });
});

describe('assertManagedAudience: an issuer without an audience does not start (workplan 0132, 2026-10-04)', () => {
  // With JWT_ISSUER set and JWT_AUDIENCE empty, verification checked no
  // audience, so a token the issuer minted for ANY project passed. On every
  // NODE_ENV, not only production: the OTA stack runs development (0132 T4,
  // the owner's answer of 2026-10-04) and holds sign-ins too.
  const ISSUER = 'https://issuer.example/';
  // Both stacks carry JWT_SECRET beside the issuer: managed.yml requires it,
  // and ensure-env-secrets.sh generates it. Not a placeholder, so nothing
  // else refuses it. A check that returned early on it would be off for
  // exactly the stacks it exists for.
  const SECRET = 'a-test-secret-that-is-no-placeholder-7f3a9c';

  it.each([
    ['development', 'absent', undefined],
    ['development', 'empty', ''],
    ['development', 'blank', '  '],
    ['production', 'absent', undefined],
    ['production', 'empty', ''],
    ['production', 'blank', '\t'],
    ['unset', 'absent', undefined],
  ])('NODE_ENV %s, JWT_AUDIENCE %s: refuses, naming the setting and where it comes from, with JWT_SECRET beside the issuer or not', (nodeEnv, _label, audience) => {
    for (const secret of [undefined, SECRET]) {
      const env: NodeJS.ProcessEnv = { JWT_ISSUER: ISSUER } as NodeJS.ProcessEnv;
      if (nodeEnv !== 'unset') env.NODE_ENV = nodeEnv;
      if (audience !== undefined) env.JWT_AUDIENCE = audience;
      if (secret !== undefined) env.JWT_SECRET = secret;
      expect(() => assertManagedAudience(env), `JWT_SECRET ${secret ? 'set' : 'absent'}`).toThrow(/JWT_AUDIENCE/);
      expect(() => assertManagedAudience(env), `JWT_SECRET ${secret ? 'set' : 'absent'}`).toThrow(/sign-in project's id/);
    }
  });

  it('passes an issuer with an audience', () => {
    expect(() =>
      assertManagedAudience({ NODE_ENV: 'production', JWT_ISSUER: ISSUER, JWT_AUDIENCE: '123456789' } as NodeJS.ProcessEnv),
    ).not.toThrow();
  });

  it('passes a stack with no issuer: self-host (JWT_SECRET) and local dev have no audience to check', () => {
    expect(() => assertManagedAudience({ NODE_ENV: 'production', JWT_SECRET: 'a-real-secret' } as NodeJS.ProcessEnv)).not.toThrow();
    expect(() => assertManagedAudience({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)).not.toThrow();
  });

  it('index.ts calls it first in its start block, unconditionally', () => {
    // The first statement of the block, at the block's own indentation: not
    // inside an `if` of its own, and before anything that could fail first
    // and name something else. Comments do not count.
    const index = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'index.ts'), 'utf8');
    const start = index.indexOf("if (process.env.NODE_ENV !== 'test') {\n");
    expect(start, 'no boot block found in apps/api/src/index.ts').toBeGreaterThan(-1);
    const first = index
      .slice(start)
      .split('\n')
      .slice(1)
      .find((l) => l.trim() !== '' && !l.trim().startsWith('//'));
    expect(first, 'the first statement of the start block').toBe('  assertManagedAudience();');
  });

  // The behaviour, not the text: the API itself, started as a stack starts
  // it, with an issuer, a secret and no audience, and no database. It must
  // stop on the audience before it asks for one, on every NODE_ENV: the OTA
  // stack runs development (0132 T4). A call wrapped in a production check,
  // or moved after the migrations, still reads as a call, and fails here.
  const API_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  it.each(['development', 'production', 'unset'])(
    'the API started with NODE_ENV %s, an issuer and no audience stops on the audience, before the database',
    (nodeEnv) => {
      const env: NodeJS.ProcessEnv = {
        PATH: process.env.PATH ?? '/usr/bin:/bin',
        HOME: process.env.HOME ?? '/tmp',
        JWT_ISSUER: ISSUER,
        JWT_SECRET: SECRET,
      } as NodeJS.ProcessEnv;
      if (nodeEnv !== 'unset') env.NODE_ENV = nodeEnv;
      const r = spawnSync(process.execPath, [join('src', 'index.ts')], {
        cwd: API_DIR,
        env,
        encoding: 'utf8',
        timeout: 60_000,
      });
      const out = `${r.stdout}${r.stderr}`;
      expect(r.status, `the API did not stop:\n${out}`).not.toBe(0);
      expect(r.status, `the API did not exit by itself:\n${out}`).not.toBeNull();
      expect(out).toContain('JWT_AUDIENCE');
      expect(out).toContain("sign-in project's id");
      expect(out, 'it got past the audience to the database').not.toContain('DATABASE_URL is required');
    },
    90_000,
  );
});

describe('no verifier at all: a token is read unverified only under NODE_ENV development or test (0006 §X, RSK-01 AUTH)', () => {
  // With neither JWT_ISSUER nor JWT_SECRET, `verifyToken` DECODES a token and
  // checks no signature. That was refused only where NODE_ENV was exactly
  // `production`, so `Production`, `prod` or no NODE_ENV at all accepted a
  // token anybody could write. Live and the test stack cannot reach it
  // (managed.yml requires JWT_SECRET and sets JWT_ISSUER); the default must
  // still fail closed, at the door and at start-up.
  const FORGED = jwt.sign(claims({ role: 'owner' }), 'a-secret-this-server-never-had', { algorithm: 'HS256' });
  const REFUSED: ReadonlyArray<readonly [string, string | undefined]> = [
    ['unset', undefined],
    ['Production', 'Production'],
    ['prod', 'prod'],
    ['production', 'production'],
  ];
  const ALLOWED = ['development', 'test'] as const;
  const SETTINGS = ['JWT_ISSUER', 'JWT_SECRET', 'NODE_ENV'] as const;
  const saved = {
    NODE_ENV: process.env.NODE_ENV,
    JWT_SECRET: process.env.JWT_SECRET,
    JWT_ISSUER: process.env.JWT_ISSUER,
  };
  const envWith = (nodeEnv: string | undefined, rest: Record<string, string> = {}): NodeJS.ProcessEnv =>
    ({ ...rest, ...(nodeEnv === undefined ? {} : { NODE_ENV: nodeEnv }) }) as NodeJS.ProcessEnv;

  beforeEach(() => {
    delete process.env.JWT_SECRET;
    delete process.env.JWT_ISSUER;
    // The gate's lookup admits anybody here: what is under test is whether
    // the token is read at all.
    __setMembershipLookupForTests(async () => ({ role: 'owner' }));
  });
  afterEach(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    __setMembershipLookupForTests(null);
    vi.restoreAllMocks();
  });
  const useNodeEnv = (nodeEnv: string | undefined): void => {
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
  };

  it.each(REFUSED)('NODE_ENV %s: a token nobody here signed is a 500 that names the settings, never a pass', async (_label, nodeEnv) => {
    useNodeEnv(nodeEnv);
    const req = reqWith(FORGED);
    const res = mockRes();
    const next = vi.fn();

    await authenticate(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
    const message = (res as { body?: { message?: string } }).body?.message ?? '';
    for (const setting of SETTINGS) expect(message, setting).toContain(setting);
    expect((req as unknown as { userId?: string }).userId).toBeUndefined();
    expect((req as unknown as { tenantId?: string }).tenantId).toBeUndefined();
  });

  it.each(REFUSED)('NODE_ENV %s: optionalAuth attaches nothing from such a token', async (_label, nodeEnv) => {
    useNodeEnv(nodeEnv);
    const req = reqWith(FORGED);
    const next = vi.fn();

    await optionalAuth(req, mockRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as unknown as { userId?: string }).userId).toBeUndefined();
    expect((req as unknown as { tenantId?: string }).tenantId).toBeUndefined();
  });

  it.each(ALLOWED)("NODE_ENV %s: the token is read unverified, as a developer's machine and the tests read it", async (nodeEnv) => {
    useNodeEnv(nodeEnv);
    const req = reqWith(FORGED);
    const next = vi.fn();

    await authenticate(req, mockRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as unknown as { tenantId?: string }).tenantId).toBe('tenant-1');
  });

  it.each(REFUSED)('NODE_ENV %s: the start-up check refuses a stack with no verifier, naming JWT_ISSUER, JWT_SECRET and NODE_ENV', (_label, nodeEnv) => {
    for (const setting of SETTINGS) {
      expect(() => assertTokenVerifierConfigured(envWith(nodeEnv)), setting).toThrow(setting);
    }
  });

  it.each(ALLOWED)('NODE_ENV %s: the start-up check passes a stack with no verifier', (nodeEnv) => {
    expect(() => assertTokenVerifierConfigured(envWith(nodeEnv))).not.toThrow();
  });

  it.each([...REFUSED, ...ALLOWED.map((e) => [e, e] as const)])(
    'NODE_ENV %s: the start-up check passes a stack with a verifier, whichever it is',
    (_label, nodeEnv) => {
      expect(() => assertTokenVerifierConfigured(envWith(nodeEnv, { JWT_SECRET: 'a-real-secret' }))).not.toThrow();
      expect(() =>
        assertTokenVerifierConfigured(envWith(nodeEnv, { JWT_ISSUER: 'https://issuer.example/', JWT_AUDIENCE: '123' })),
      ).not.toThrow();
    },
  );

  // The behaviour, not the text: the API itself, started with no verifier and
  // no database. Where NODE_ENV is anything but development or test it must
  // stop on the verifier, before it asks for a database.
  const API_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const startApi = (nodeEnv: string | undefined): { status: number | null; out: string } => {
    const env = envWith(nodeEnv, { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: process.env.HOME ?? '/tmp' });
    const r = spawnSync(process.execPath, [join('src', 'index.ts')], { cwd: API_DIR, env, encoding: 'utf8', timeout: 60_000 });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };

  it.each(REFUSED.filter(([label]) => label !== 'production'))(
    'the API started with NODE_ENV %s and no verifier stops on it, before the database',
    (_label, nodeEnv) => {
      const { status, out } = startApi(nodeEnv);
      expect(status, `the API did not stop:\n${out}`).not.toBe(0);
      expect(status, `the API did not exit by itself:\n${out}`).not.toBeNull();
      for (const setting of SETTINGS) expect(out, setting).toContain(setting);
      expect(out, 'it got past the verifier to the database').not.toContain('DATABASE_URL is required');
    },
    90_000,
  );

  it(
    'the API started with NODE_ENV development and no verifier gets past that check, to the database it was not given',
    () => {
      const { status, out } = startApi('development');
      expect(status, `the API did not exit by itself:\n${out}`).not.toBeNull();
      expect(out).toContain('DATABASE_URL is required');
    },
    90_000,
  );
});
