// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIGN-OUT THAT ENDS THE TOKEN (workplan 0158; the sweep of 2026-12-23;
 * managed migration 0077).
 *
 * The API verifies the issuer's token by itself, and none of that knows its
 * person signed out. Signing out cleared the cookie and ended the issuer's
 * session, and the token went on being a sign-in at this API until its own
 * time ran out, for anybody who held a copy. The sign-out also put it in the
 * address the browser is sent to, which the issuer and whatever stands in
 * front of it write down.
 *
 * What this holds, with the API's own routes and gates:
 *
 * - after a sign-out the token is refused wherever it is shown: on the
 *   cookie, on the header, at the gate in front of every organisation's
 *   routes, and at the hand-over that would make a new cookie of it; with its
 *   own code, in both languages;
 * - that sign-in and no other: another person's, and the same person's other
 *   sign-in, go on;
 * - the same token with its signature written another way is the same sign-in.
 *   The issuer's verifier reads such a spelling (asserted below, with real
 *   keys), so a list of whole tokens would be passed by changing one letter;
 * - a token that does not verify is neither asked about nor written, so a
 *   flood of made-up tokens costs the list nothing;
 * - a list that cannot be asked lets nobody in;
 * - dropping the cookie without leaving (a sign-in that failed after the
 *   hand-over) ends nothing: nobody signed out;
 * - the token rides in the address to the issuer only once it is worth
 *   nothing here. Where the sign-out could not be written, or the token could
 *   not be verified, the address goes without it, and the log says so.
 *
 * The list is the one in memory that names a sign-in by the product's own
 * digest (`ended-sign-ins-in-memory.ts`); the database's own rules are held in
 * `ended-sign-ins-under-rls.unit.test.ts`, and the two together through the
 * real pool in `a-sign-out-that-ends-the-token.integration.test.ts`.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { log } from '@openmig/shared';
import { signInDigest } from '@openmig/managed';
import { apiRateLimit } from './api-rate-limit.ts';
import { SESSION_COOKIE } from './session-cookie.ts';
import { endedSignInsInMemory, type EndedSignInsInMemory } from './__tests__/ended-sign-ins-in-memory.ts';

const SECRET = 'a-secret-for-the-sign-out-tests-only';
const TENANT = '0158a0d2-0000-4000-8000-000000000077';
const saved = { ...process.env };

const {
  authenticate,
  authenticateSubject,
  __setMembershipLookupForTests,
  __setMembershipsLookupForTests,
  __setEndedSignInsForTests,
  __resetJwksCacheForTests,
} = await import('./middleware/auth.ts');
const { default: sessionRoutes, __resetEndSessionCacheForTests } = await import('./routes/session.ts');

const app = express();
app.use('/api', apiRateLimit({ windowMs: 60_000, max: 100_000 }));
app.use(express.json());
app.use('/api/session', sessionRoutes);
app.all('/api/whoami', authenticateSubject, (req, res) => {
  res.json({ userId: (req as unknown as { userId?: string }).userId });
});
app.post('/api/thing', authenticate, (req, res) => {
  res.json({ userId: (req as unknown as { userId?: string }).userId });
});

const SIGNED_OUT = {
  error: 'signed_out',
  message: 'This sign-in was ended by signing out. Please sign in again.',
  messageNl: 'Deze aanmelding is beëindigd door af te melden. Meld u opnieuw aan.',
};

/** The sign-out as a browser makes it: a navigation from this app's own page, with the cookie. */
const signOut = (token: string) =>
  request(app).get('/api/session/end').set('Sec-Fetch-Site', 'same-origin').set('Cookie', `${SESSION_COOKIE}=${token}`).redirects(0);
const onTheCookie = (token: string) =>
  request(app).get('/api/whoami').set('Sec-Fetch-Site', 'same-origin').set('Cookie', `${SESSION_COOKIE}=${token}`);
const onTheHeader = (token: string) => request(app).get('/api/whoami').set('Authorization', `Bearer ${token}`);
const cookieExpired = (res: { headers: Record<string, unknown> }) =>
  expect(String(res.headers['set-cookie'])).toMatch(new RegExp(`^${SESSION_COOKIE}=; Max-Age=0;`));

let list: EndedSignInsInMemory;

beforeAll(() => {
  __setMembershipLookupForTests(async (tenantId: string, userId: string) => (userId === 'pat' && tenantId === TENANT ? { role: 'owner' } : null));
  __setMembershipsLookupForTests(async (userId: string) => (userId === 'pat' ? [{ tenantId: TENANT, role: 'owner' }] : []));
});
afterAll(() => {
  __setMembershipLookupForTests(null);
  __setMembershipsLookupForTests(null);
  __setEndedSignInsForTests(null);
  process.env = saved;
});
beforeEach(() => {
  list = endedSignInsInMemory();
  __setEndedSignInsForTests(list);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('with this server’s own secret', () => {
  let n = 0;
  /** A sign-in of its own each time: two for one person are two tokens. */
  const tokenFor = (sub: string, expiresIn: number | null = 3600) =>
    jwt.sign({ sub, email: `${sub}@example.test`, jti: `sign-in-${++n}` }, SECRET, {
      algorithm: 'HS256',
      ...(expiresIn === null ? {} : { expiresIn }),
    });

  beforeAll(() => {
    delete process.env.JWT_ISSUER;
    process.env.JWT_SECRET = SECRET;
    process.env.WEB_URL = 'https://app.example.test';
  });

  it('signs in before, and after the sign-out is refused on the cookie and on the header, in both languages', async () => {
    const token = tokenFor('pat');
    expect((await onTheCookie(token)).body).toEqual({ userId: 'pat' });
    expect((await onTheHeader(token)).body).toEqual({ userId: 'pat' });

    const out = await signOut(token);
    expect(out.status).toBe(303);
    cookieExpired(out);

    for (const after of [await onTheCookie(token), await onTheHeader(token)]) {
      expect(after.status).toBe(401);
      expect(after.body).toEqual(SIGNED_OUT);
    }
  });

  it('is refused at the gate in front of every organisation’s routes', async () => {
    const token = tokenFor('pat');
    await request(app).post('/api/thing').set('Authorization', `Bearer ${token}`).send({}).expect(200);
    await signOut(token);
    const after = await request(app).post('/api/thing').set('Authorization', `Bearer ${token}`).send({});
    expect(after.status).toBe(401);
    expect(after.body).toEqual(SIGNED_OUT);
  });

  it('is refused at the hand-over too, and gets no new cookie', async () => {
    const token = tokenFor('pat');
    await signOut(token);
    const again = await request(app).post('/api/session').set('Sec-Fetch-Site', 'same-origin').send({ token });
    expect(again.status).toBe(401);
    expect(again.body).toEqual(SIGNED_OUT);
    expect(again.headers['set-cookie']).toBeUndefined();
  });

  it('ends that sign-in and no other: another person’s, and the same person’s other one, go on', async () => {
    const [signedOut, sameOnAnotherDevice, somebodyElse] = [tokenFor('pat'), tokenFor('pat'), tokenFor('sam')];
    await signOut(signedOut);
    expect((await onTheHeader(signedOut)).status).toBe(401);
    expect((await onTheHeader(sameOnAnotherDevice)).body).toEqual({ userId: 'pat' });
    expect((await onTheHeader(somebodyElse)).body).toEqual({ userId: 'sam' });
  });

  it('writes when the token itself ends, and for one that names no end, that it names none', async () => {
    const [ends, never] = [tokenFor('pat', 1200), tokenFor('pat', null)];
    await signOut(ends);
    await signOut(never);
    const exp = (jwt.decode(ends) as { exp: number }).exp;
    expect(list.ended.get(signInDigest(ends))?.getTime()).toBe(exp * 1000);
    expect(list.ended.get(signInDigest(never))).toBeNull();
    expect(list.ended.size).toBe(2);
  });

  it('signed out a second time with the same token, answers as before and writes nothing new', async () => {
    const token = tokenFor('pat');
    await signOut(token);
    const first = new Map(list.ended);
    const again = await signOut(token);
    expect(again.status).toBe(303);
    cookieExpired(again);
    expect(list.ended).toEqual(first);
  });

  it('dropping the cookie without leaving ends nothing: nobody signed out', async () => {
    const token = tokenFor('pat');
    const dropped = await request(app)
      .post('/api/session/end')
      .set('Sec-Fetch-Site', 'same-origin')
      .set('Cookie', `${SESSION_COOKIE}=${token}`)
      .send({});
    expect(dropped.status).toBe(204);
    cookieExpired(dropped);
    expect(list.ended.size).toBe(0);
    expect((await onTheHeader(token)).body).toEqual({ userId: 'pat' });
  });

  it('neither asks about nor writes a token that does not verify', async () => {
    const forged = jwt.sign({ sub: 'pat', email: 'pat@example.test' }, 'another-secret', { algorithm: 'HS256' });
    const refused = await onTheHeader(forged);
    expect(refused.status).toBe(401);
    expect(refused.body.error).toBe('invalid_token');
    vi.spyOn(log, 'error').mockImplementation(() => {});
    const out = await signOut(forged);
    expect(out.status).toBe(303);
    cookieExpired(out);
    expect(list.asked).toEqual([]);
    expect(list.ended.size).toBe(0);
  });

  it('does not write a token past its own time: the verification refuses it by itself', async () => {
    const past = tokenFor('pat', -60);
    const errors = vi.spyOn(log, 'error').mockImplementation(() => {});
    const out = await signOut(past);
    expect(out.status).toBe(303);
    expect(list.ended.size).toBe(0);
    expect((await onTheHeader(past)).body.error).toBe('token_expired');
    // Nothing went wrong, so nothing is said to an operator.
    expect(errors).not.toHaveBeenCalled();
  });

  it('lets nobody in while the list cannot be asked', async () => {
    __setEndedSignInsForTests({
      wasEnded: async () => {
        throw new Error('the database is away');
      },
      end: async () => {},
    });
    vi.spyOn(log, 'error').mockImplementation(() => {});
    const res = await onTheHeader(tokenFor('pat'));
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('auth_failed');
    expect(res.body.userId).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('the database is away');
  });

  it('still signs out when the list cannot be written, says so in the log, and does not call the token ended', async () => {
    const token = tokenFor('pat');
    __setEndedSignInsForTests({
      wasEnded: list.wasEnded,
      end: async () => {
        throw new Error('the database is away');
      },
    });
    const errors = vi.spyOn(log, 'error').mockImplementation(() => {});
    const out = await signOut(token);
    expect(out.status).toBe(303);
    cookieExpired(out);
    expect(out.headers.location).toBe('https://app.example.test/login');
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]?.[0])).toMatch(/a sign-out could not be written, so its token stays a sign-in until its own time ends/);
    expect(String(errors.mock.calls[0]?.[0])).not.toContain(token);
    // And it is not: the token still signs in, as the log says.
    __setEndedSignInsForTests(list);
    expect((await onTheHeader(token)).body).toEqual({ userId: 'pat' });
  });

  it('has no list in dev mode, which verifies nothing and has no database', async () => {
    const secret = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    vi.spyOn(log, 'warn').mockImplementation(() => {});
    try {
      const token = tokenFor('pat');
      expect((await onTheHeader(token)).body).toEqual({ userId: 'pat' });
      expect((await signOut(token)).status).toBe(303);
      expect(list.asked).toEqual([]);
      expect(list.ended.size).toBe(0);
    } finally {
      process.env.JWT_SECRET = secret;
    }
  });
});

describe('with an issuer and its real keys', () => {
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let issuerServer: Server;
  let issuer = '';
  let keysAnswer = 200;
  let sign: (claims: { sub: string; exp?: number }) => Promise<string>;

  beforeAll(async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'key-1', alg: 'RS256', use: 'sig' };
    issuerServer = createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/.well-known/openid-configuration') {
        res.end(JSON.stringify({ issuer, jwks_uri: `${issuer}/keys`, end_session_endpoint: `${issuer}/oidc/v1/end_session` }));
      } else if (req.url === '/keys') {
        res.statusCode = keysAnswer;
        res.end(JSON.stringify(keysAnswer === 200 ? { keys: [jwk] } : {}));
      } else {
        res.statusCode = 404;
        res.end('{}');
      }
    });
    await new Promise<void>((resolve) => issuerServer.listen(0, '127.0.0.1', resolve));
    issuer = `http://127.0.0.1:${(issuerServer.address() as AddressInfo).port}`;
    let n = 0;
    sign = ({ sub, exp }) =>
      new SignJWT({ email: `${sub}@example.test`, azp: 'web-client', jti: `sign-in-${++n}` })
        .setProtectedHeader({ alg: 'RS256', kid: 'key-1' })
        .setIssuer(issuer)
        .setAudience(['web-client', 'project-1'])
        .setSubject(sub)
        .setIssuedAt()
        .setExpirationTime(exp ?? Math.floor(Date.now() / 1000) + 3600)
        .sign(privateKey);
  });
  afterAll(async () => {
    await new Promise((resolve) => issuerServer.close(resolve));
  });

  beforeEach(() => {
    delete process.env.JWT_SECRET;
    delete process.env.JWT_JWKS_URI;
    process.env.JWT_ISSUER = issuer;
    process.env.JWT_AUDIENCE = 'project-1';
    process.env.WEB_URL = 'https://app.example.test';
    keysAnswer = 200;
    __resetJwksCacheForTests();
    __resetEndSessionCacheForTests();
  });

  const addressOf = (res: { headers: Record<string, unknown> }) => new URL(String(res.headers.location));

  it('ends the token here first, and then sends the browser to the issuer with it', async () => {
    const token = await sign({ sub: 'pat' });
    expect((await onTheHeader(token)).body).toEqual({ userId: 'pat' });

    const out = await signOut(token);
    expect(out.status).toBe(303);
    cookieExpired(out);
    const address = addressOf(out);
    expect(`${address.origin}${address.pathname}`).toBe(`${issuer}/oidc/v1/end_session`);
    expect(Object.fromEntries(address.searchParams)).toEqual({
      id_token_hint: token,
      post_logout_redirect_uri: 'https://app.example.test/login',
      client_id: 'web-client',
    });
    // What rides in that address is worth nothing here by the time it answers.
    expect(list.ended.has(signInDigest(token))).toBe(true);
    expect((await onTheHeader(token)).body).toEqual(SIGNED_OUT);
    expect(out.text ?? '').toBe('');
  });

  it('is the same sign-in with its signature written another way, which this verifier reads', async () => {
    const token = await sign({ sub: 'pat' });
    // The last character of a signature carries bits nobody reads.
    const anotherWay = token.slice(0, -1) + ALPHABET[ALPHABET.indexOf(token.at(-1)!) + 1];
    expect(anotherWay).not.toBe(token);
    // Read as the same token: so a list of whole tokens would be passed by one letter.
    expect((await onTheHeader(anotherWay)).body).toEqual({ userId: 'pat' });

    await signOut(token);
    const after = await onTheHeader(anotherWay);
    expect(after.status).toBe(401);
    expect(after.body).toEqual(SIGNED_OUT);
  });

  it('leaves the token out of the address when the sign-out could not be written', async () => {
    const token = await sign({ sub: 'pat' });
    __setEndedSignInsForTests({
      wasEnded: list.wasEnded,
      end: async () => {
        throw new Error('the database is away');
      },
    });
    const errors = vi.spyOn(log, 'error').mockImplementation(() => {});
    const out = await signOut(token);
    expect(out.status).toBe(303);
    cookieExpired(out);
    const address = addressOf(out);
    expect(`${address.origin}${address.pathname}`).toBe(`${issuer}/oidc/v1/end_session`);
    // The issuer ends the session by its own cookie, and knows where to send the browser by the client.
    expect(Object.fromEntries(address.searchParams)).toEqual({
      post_logout_redirect_uri: 'https://app.example.test/login',
      client_id: 'web-client',
    });
    expect(String(out.headers.location)).not.toContain(token);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]?.[0])).not.toContain(token);
  });

  it('leaves the token out when it could not be verified: it may still be a sign-in', async () => {
    const token = await sign({ sub: 'pat' });
    keysAnswer = 500;
    const errors = vi.spyOn(log, 'error').mockImplementation(() => {});
    const out = await signOut(token);
    expect(out.status).toBe(303);
    cookieExpired(out);
    expect(addressOf(out).searchParams.has('id_token_hint')).toBe(false);
    expect(addressOf(out).searchParams.get('client_id')).toBe('web-client');
    expect(String(out.headers.location)).not.toContain(token);
    expect(list.ended.size).toBe(0);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]?.[0])).toMatch(/a sign-out could not verify its token, so its sign-in is not ended at this API/);
  });

  it('lets a token past its own time ride, which is refused by itself, and writes nothing', async () => {
    const past = await sign({ sub: 'pat', exp: Math.floor(Date.now() / 1000) - 60 });
    const errors = vi.spyOn(log, 'error').mockImplementation(() => {});
    const out = await signOut(past);
    expect(out.status).toBe(303);
    expect(addressOf(out).searchParams.get('id_token_hint')).toBe(past);
    expect(list.ended.size).toBe(0);
    expect(errors).not.toHaveBeenCalled();
    expect((await onTheHeader(past)).body.error).toBe('token_expired');
  });
});
