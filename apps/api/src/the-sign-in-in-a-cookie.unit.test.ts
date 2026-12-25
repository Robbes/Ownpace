// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SIGN-IN IN A COOKIE NO SCRIPT CAN READ (workplan 0158 T2; an outside,
 * read-only check of 2026-12-22, RSK-02).
 *
 * What this holds, on the API's side:
 *
 * - the cookie is what it says: `__Host-`, `HttpOnly`, `Secure`,
 *   `SameSite=Lax`, `Path=/`, no `Domain`, ending when the token ends; the
 *   sign-out's answer expires it;
 * - a request signed in by the cookie that changes something is refused
 *   unless it comes from this app's own pages, by `Sec-Fetch-Site` or else by
 *   `Origin`; one that changes nothing is refused only when the browser says
 *   another site sent it;
 * - the Authorization header wins when a request carries both, and is never
 *   held to the cross-site check, which a page on another site cannot pass
 *   with a header it cannot set;
 * - `POST /api/session` sets the cookie only for a token the API verifies,
 *   and only for a request from this app's own pages;
 * - `GET /api/session/end` builds the issuer's end-session address for the
 *   token the cookie held, so the issuer's session ends too, and answers none
 *   rather than failing where it cannot. That the sign-out also ENDS THE
 *   TOKEN at this API, and when the token rides in that address, is held with
 *   an issuer's real keys in `a-sign-out-that-ends-the-token.unit.test.ts`.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { log } from '@openmig/shared';
import { apiRateLimit } from './api-rate-limit.ts';
import {
  SESSION_COOKIE,
  crossSiteRefusal,
  sessionCookie,
  sessionCookieCleared,
  sessionCookieOf,
} from './session-cookie.ts';

const SECRET = 'a-secret-for-the-cookie-tests-only';
const saved = { ...process.env };

beforeAll(() => {
  delete process.env.JWT_ISSUER;
  process.env.JWT_SECRET = SECRET;
  process.env.WEB_URL = 'https://app.example.test';
});
afterAll(() => {
  process.env = saved;
});

const tokenFor = (sub: string, expiresIn = 3600) =>
  jwt.sign({ sub, email: `${sub}@example.test` }, SECRET, { algorithm: 'HS256', expiresIn });

const { authenticate, authenticateSubject, __setMembershipLookupForTests, __setMembershipsLookupForTests, __setEndedSignInsForTests } =
  await import('./middleware/auth.ts');
// No database in this file: the list of ended sign-ins every verified token is asked about is one
// in memory, and a new one for each case. `tokenFor` gives the same token twice within a second, so
// a case that signs out would end the sign-in of the case after it.
const { endedSignInsInMemory } = await import('./__tests__/ended-sign-ins-in-memory.ts');
beforeEach(() => __setEndedSignInsForTests(endedSignInsInMemory()));
const { default: sessionRoutes, __resetEndSessionCacheForTests } = await import('./routes/session.ts');

/** The API's one request limit, mounted first on `/api` as `index.ts` does, and never reached by these requests. */
const limit = () => apiRateLimit({ windowMs: 60_000, max: 100_000 });

const app = express();
app.use('/api', limit());
app.use(express.json());
app.use('/api/session', sessionRoutes);
app.all('/api/whoami', authenticateSubject, (req, res) => {
  res.json({ userId: (req as unknown as { userId?: string }).userId });
});

describe('the cookie is what it says', () => {
  it('is __Host-, HttpOnly, Secure, SameSite=Lax, on /, with no Domain, ending when the token ends', () => {
    const now = 1_766_400_000_000;
    const set = sessionCookie('the.token.value', now / 1000 + 1800, now);
    expect(set.startsWith(`${SESSION_COOKIE}=the.token.value;`)).toBe(true);
    expect(SESSION_COOKIE.startsWith('__Host-')).toBe(true);
    for (const part of ['Max-Age=1800', 'Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']) expect(set).toContain(part);
    expect(set).not.toMatch(/Domain=/i);
    expect(sessionCookieCleared()).toMatch(new RegExp(`^${SESSION_COOKIE}=; Max-Age=0;.*HttpOnly; Secure`));
  });

  it('is read from a Cookie header among others, and an empty one is none', () => {
    expect(sessionCookieOf({ headers: { cookie: `a=1; ${SESSION_COOKIE}=t.o.k; b=2` } })).toBe('t.o.k');
    expect(sessionCookieOf({ headers: { cookie: `${SESSION_COOKIE}=` } })).toBeUndefined();
    expect(sessionCookieOf({ headers: { cookie: 'a=1' } })).toBeUndefined();
    expect(sessionCookieOf({ headers: {} })).toBeUndefined();
  });
});

describe('another site’s request', () => {
  const env = { WEB_URL: 'https://app.example.test' };
  const req = (method: string, headers: Record<string, string>) => ({ method, headers });

  it('lets a read through unless the browser says another site sent it', () => {
    expect(crossSiteRefusal(req('GET', {}), env)).toBeNull();
    expect(crossSiteRefusal(req('GET', { 'sec-fetch-site': 'same-origin' }), env)).toBeNull();
    expect(crossSiteRefusal(req('GET', { 'sec-fetch-site': 'none' }), env)).toBeNull();
    expect(crossSiteRefusal(req('HEAD', { origin: 'https://elsewhere.example' }), env)).toBeNull();
    // A link on another site's page carries a SameSite=Lax cookie when it is
    // followed, which a header never did.
    expect(crossSiteRefusal(req('GET', { 'sec-fetch-site': 'cross-site' }), env)).toMatch(/cross-site/);
    expect(crossSiteRefusal(req('GET', { 'sec-fetch-site': 'same-site' }), env)).toMatch(/same-site/);
  });

  it('is told apart by Sec-Fetch-Site first, else by Origin, and refused with neither', () => {
    expect(crossSiteRefusal(req('POST', { 'sec-fetch-site': 'same-origin' }), env)).toBeNull();
    expect(crossSiteRefusal(req('POST', { 'sec-fetch-site': 'cross-site' }), env)).toMatch(/cross-site/);
    expect(crossSiteRefusal(req('DELETE', { 'sec-fetch-site': 'same-site' }), env)).toMatch(/same-site/);
    expect(crossSiteRefusal(req('POST', { origin: 'https://app.example.test' }), env)).toBeNull();
    expect(crossSiteRefusal(req('POST', { origin: 'https://elsewhere.example' }), env)).toMatch(/Origin/);
    expect(crossSiteRefusal(req('POST', {}), env)).toMatch(/neither/);
    expect(crossSiteRefusal(req('POST', { origin: 'https://app.example.test' }), {})).toMatch(/no WEB_URL/);
  });
});

describe('a signed-in request reads the header first, else the cookie', () => {
  it('reads the cookie for a read, and refuses one another site’s link sent', async () => {
    const cookie = `${SESSION_COOKIE}=${tokenFor('pat')}`;
    const res = await request(app).get('/api/whoami').set('Cookie', cookie).set('Sec-Fetch-Site', 'same-origin');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: 'pat' });
    await request(app).get('/api/whoami').set('Cookie', cookie).expect(200);
    const followed = await request(app).get('/api/whoami').set('Cookie', cookie).set('Sec-Fetch-Site', 'cross-site');
    expect(followed.status).toBe(403);
    expect(followed.body.error).toBe('cross_site');
  });

  it('reads the cookie for a change from this app’s own pages, and refuses another site’s', async () => {
    const cookie = `${SESSION_COOKIE}=${tokenFor('pat')}`;
    await request(app).post('/api/whoami').set('Cookie', cookie).set('Sec-Fetch-Site', 'same-origin').expect(200);
    const refused = await request(app).post('/api/whoami').set('Cookie', cookie).set('Sec-Fetch-Site', 'cross-site');
    expect(refused.status).toBe(403);
    expect(refused.body.error).toBe('cross_site');
    await request(app).post('/api/whoami').set('Cookie', cookie).expect(403);
  });

  it('takes the header’s token over the cookie’s, and holds no header to the cross-site check', async () => {
    const res = await request(app)
      .post('/api/whoami')
      .set('Authorization', `Bearer ${tokenFor('the-header')}`)
      .set('Cookie', `${SESSION_COOKIE}=${tokenFor('the-cookie')}`)
      .set('Sec-Fetch-Site', 'cross-site');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: 'the-header' });
  });

  it('refuses an Authorization header that is no bearer, and does not read the cookie in its place', async () => {
    await request(app).get('/api/whoami').set('Authorization', 'Basic x').set('Cookie', `${SESSION_COOKIE}=${tokenFor('pat')}`).expect(401);
    await request(app).get('/api/whoami').expect(401);
  });
});

describe('POST /api/session', () => {
  it('sets the cookie for a token it verifies, from this app’s own pages', async () => {
    const token = tokenFor('pat', 1200);
    const res = await request(app).post('/api/session').set('Sec-Fetch-Site', 'same-origin').send({ token });
    expect(res.status).toBe(204);
    const set = String(res.headers['set-cookie']);
    expect(set).toContain(`${SESSION_COOKIE}=${token};`);
    expect(set).toMatch(/Max-Age=1(19[0-9]|200);/);
    expect(set).toContain('HttpOnly');
  });

  it('sets none for a token it cannot verify, for no token, or for another site', async () => {
    const forged = jwt.sign({ sub: 'pat', email: 'pat@example.test' }, 'another-secret', { algorithm: 'HS256' });
    const bad = await request(app).post('/api/session').set('Sec-Fetch-Site', 'same-origin').send({ token: forged });
    expect(bad.status).toBe(401);
    expect(bad.headers['set-cookie']).toBeUndefined();
    await request(app).post('/api/session').set('Sec-Fetch-Site', 'same-origin').send({}).expect(400);
    const crossSite = await request(app).post('/api/session').set('Sec-Fetch-Site', 'cross-site').send({ token: tokenFor('pat') });
    expect(crossSite.status).toBe(403);
    expect(crossSite.headers['set-cookie']).toBeUndefined();
  });
});

/**
 * SIGNING OUT OF THE APP IS NOT SIGNING OUT. The app's sign-out once ended
 * the app's session and nothing else; the issuer's own cookie survived it, so
 * pressing "Sign in" put the same person straight back in without a prompt
 * (found by the owner on 2026-09-01, one press after signing out). On a shared
 * or borrowed machine that is an account handover. So the sign-out is a
 * navigation the API answers with a redirect to the issuer's end-session
 * address.
 *
 * A NAVIGATION, BECAUSE THAT ADDRESS CARRIES THE TOKEN (`id_token_hint`). An
 * answer a script can read with it in, as the first version of this route
 * gave, hands the token to any script on the page that asks, which is what the
 * cookie is for (a review of 2026-12-23). So no answer here carries the token
 * where a script can read it: a redirect without a body, and a POST that only
 * expires the cookie.
 *
 * The cases of no address matter as much as the address: a sign-out must
 * never be BLOCKED by that leg. No cookie, an issuer that publishes no
 * end-session endpoint, one that cannot be reached, or a document that names
 * another issuer each still expire the cookie and go to the sign-in page.
 */
describe('the sign-out', () => {
  const issuer = 'https://id.example.test';
  const signOut = (cookie?: string, site = 'same-origin') => {
    const call = request(app).get('/api/session/end').set('Sec-Fetch-Site', site).redirects(0);
    return cookie ? call.set('Cookie', `${SESSION_COOKIE}=${cookie}`) : call;
  };
  const discovery = (document: Record<string, unknown>) =>
    vi.fn(async () => ({ ok: true, status: 200, json: async () => document }));
  const expired = (res: { headers: Record<string, unknown> }) =>
    expect(String(res.headers['set-cookie'])).toMatch(new RegExp(`^${SESSION_COOKIE}=; Max-Age=0;`));

  beforeEach(() => {
    __resetEndSessionCacheForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.JWT_ISSUER;
    // The issuer of these cases publishes no keys, so no token of theirs can
    // be verified, and a sign-out says so in the log each time.
    vi.spyOn(log, 'error').mockImplementation(() => {});
  });

  it('expires the cookie and goes to the sign-in page when there is no issuer', async () => {
    const res = await signOut(tokenFor('pat'));
    expect(res.status).toBe(303);
    expired(res);
    expect(res.headers.location).toBe('https://app.example.test/login');
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.text ?? '').toBe('');
  });

  it('goes to the issuer’s end-session address for the client the cookie’s token names, without a token it could not verify', async () => {
    process.env.JWT_ISSUER = issuer;
    vi.stubGlobal('fetch', discovery({ issuer, end_session_endpoint: `${issuer}/oidc/v1/end_session` }));
    const token = jwt.sign({ sub: 'pat', email: 'pat@example.test', azp: 'web-client', aud: ['web-client', 'project'] }, 'any', {
      algorithm: 'HS256',
    });
    const res = await signOut(token);
    expect(res.status).toBe(303);
    expired(res);
    const url = new URL(String(res.headers.location));
    expect(`${url.origin}${url.pathname}`).toBe(`${issuer}/oidc/v1/end_session`);
    // This issuer publishes no keys here, so the token cannot be verified and
    // may still be a sign-in: it stays out of the address (2026-12-25).
    expect(url.searchParams.has('id_token_hint')).toBe(false);
    expect(String(res.headers.location)).not.toContain(token);
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe('https://app.example.test/login');
    expect(url.searchParams.get('client_id')).toBe('web-client');
    // And nothing rides in a body a script could read.
    expect(res.text ?? '').toBe('');
  });

  it('refuses another site’s sign-out, a link followed included, and lets a typed one through', async () => {
    await signOut(tokenFor('pat'), 'cross-site').expect(403);
    await signOut(tokenFor('pat'), 'same-site').expect(403);
    await signOut(tokenFor('pat'), 'none').expect(303);
    await request(app).post('/api/session/end').set('Sec-Fetch-Site', 'cross-site').expect(403);
  });

  it('with no cookie, still expires it and goes to the sign-in page, without asking the issuer', async () => {
    process.env.JWT_ISSUER = issuer;
    const asked = discovery({ issuer, end_session_endpoint: `${issuer}/oidc/v1/end_session` });
    vi.stubGlobal('fetch', asked);
    const res = await signOut();
    expect(res.status).toBe(303);
    expired(res);
    expect(res.headers.location).toBe('https://app.example.test/login');
    expect(asked).not.toHaveBeenCalled();
  });

  it('goes to the sign-in page when the issuer publishes no end-session endpoint', async () => {
    process.env.JWT_ISSUER = issuer;
    vi.stubGlobal('fetch', discovery({ issuer }));
    const res = await signOut(tokenFor('pat'));
    expired(res);
    expect(res.headers.location).toBe('https://app.example.test/login');
  });

  it('goes to the sign-in page when the issuer cannot be reached, rather than failing the sign-out', async () => {
    process.env.JWT_ISSUER = issuer;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    const res = await signOut(tokenFor('pat'));
    expect(res.status).toBe(303);
    expired(res);
    expect(res.headers.location).toBe('https://app.example.test/login');
  });

  it('goes to the sign-in page when the discovery document names another issuer', async () => {
    process.env.JWT_ISSUER = issuer;
    vi.stubGlobal('fetch', discovery({ issuer: 'https://elsewhere.example.test', end_session_endpoint: 'https://elsewhere.example.test/end' }));
    const res = await signOut(tokenFor('pat'));
    expect(res.headers.location).toBe('https://app.example.test/login');
  });

  it('drops the cookie without leaving on POST, and answers nothing a script could read', async () => {
    const res = await request(app).post('/api/session/end').set('Sec-Fetch-Site', 'same-origin').set('Cookie', `${SESSION_COOKIE}=${tokenFor('pat')}`);
    expect(res.status).toBe(204);
    expired(res);
    expect(res.text ?? '').toBe('');
    expect(res.headers['cache-control']).toBe('private, no-store');
  });
});

describe('what the cookie holds, and for how long', () => {
  it('ends with the token, a day at most, and an hour for a token that names no end', async () => {
    const day = await request(app).post('/api/session').set('Sec-Fetch-Site', 'same-origin').send({ token: tokenFor('pat', 48 * 3600) });
    const kept = Number(/Max-Age=(\d+);/.exec(String(day.headers['set-cookie']))?.[1]);
    expect(kept).toBeGreaterThan(86390);
    expect(kept).toBeLessThanOrEqual(86400);
    const endless = jwt.sign({ sub: 'pat', email: 'pat@example.test' }, SECRET, { algorithm: 'HS256' });
    const hour = await request(app).post('/api/session').set('Sec-Fetch-Site', 'same-origin').send({ token: endless });
    expect(hour.status).toBe(204);
    expect(String(hour.headers['set-cookie'])).toMatch(/Max-Age=(3599|3600);/);
    expect(hour.headers['cache-control']).toBe('private, no-store');
    expect(hour.text ?? '').toBe('');
  });

  it('is read by its exact name only once: a lookalike, or a second of the name, is no sign-in', async () => {
    const good = tokenFor('pat');
    // U+00A0 before the name: what `trim()` would have stripped, and a name a
    // browser does not take for `__Host-`.
    await request(app).get('/api/whoami').set('Cookie', `\u00a0${SESSION_COOKIE}=${tokenFor('mallory')}`).expect(401);
    await request(app)
      .get('/api/whoami')
      .set('Cookie', `${SESSION_COOKIE}=${tokenFor('mallory')}; ${SESSION_COOKIE}=${good}`)
      .expect(401);
    const res = await request(app).get('/api/whoami').set('Cookie', `other=1;  ${SESSION_COOKIE}=${good}\t`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: 'pat' });
    expect(res.headers['cache-control']).toBe('private, no-store');
  });
});

describe('the gate in front of every organisation’s routes', () => {
  // `authenticate`, which nearly every write sits behind, reads the cookie
  // through the same `tokenOrRefusal` as the operator's gate, and holds it to
  // the same cross-site rule.
  const TENANT = '0158a0d2-0000-4000-8000-000000000001';
  const gated = express();
  gated.use('/api', limit());
  gated.use(express.json());
  gated.post('/api/thing', authenticate, (req, res) => {
    res.json({ userId: (req as unknown as { userId?: string }).userId, tenantId: (req as unknown as { tenantId?: string }).tenantId });
  });

  beforeAll(() => {
    __setMembershipLookupForTests(async (tenantId: string, userId: string) =>
      userId === 'pat' && tenantId === TENANT ? { role: 'owner' } : null,
    );
    __setMembershipsLookupForTests(async (userId: string) => (userId === 'pat' ? [{ tenantId: TENANT, role: 'owner' }] : []));
  });
  afterAll(() => {
    __setMembershipLookupForTests(null);
    __setMembershipsLookupForTests(null);
  });

  it('takes a change from this app’s own pages on the cookie, and refuses another site’s', async () => {
    const cookie = `${SESSION_COOKIE}=${tokenFor('pat')}`;
    const own = await request(gated).post('/api/thing').set('Cookie', cookie).set('Sec-Fetch-Site', 'same-origin').send({});
    expect(own.status).toBe(200);
    expect(own.body.userId).toBe('pat');
    const other = await request(gated).post('/api/thing').set('Cookie', cookie).set('Sec-Fetch-Site', 'cross-site').send({});
    expect(other.status).toBe(403);
    expect(other.body.error).toBe('cross_site');
    await request(gated).post('/api/thing').set('Cookie', cookie).set('Origin', 'https://elsewhere.example').send({}).expect(403);
  });
});
