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
 * - `POST /api/session/end` builds the issuer's end-session address for the
 *   token the cookie held, so the issuer's session ends too, and answers none
 *   rather than failing where it cannot.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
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

const { authenticateSubject } = await import('./middleware/auth.ts');
const { default: sessionRoutes, __resetEndSessionCacheForTests } = await import('./routes/session.ts');

const app = express();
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
 * or borrowed machine that is an account handover. So the sign-out's answer
 * is the issuer's end-session address, which the page follows.
 *
 * The null cases matter as much as the address: a sign-out must never be
 * BLOCKED by that leg. No cookie, an issuer that publishes no end-session
 * endpoint, one that cannot be reached, or a document that names another
 * issuer each still expire the cookie and answer no address.
 */
describe('POST /api/session/end', () => {
  const issuer = 'https://id.example.test';
  const signOut = (cookie?: string) => {
    const call = request(app).post('/api/session/end').set('Sec-Fetch-Site', 'same-origin');
    return cookie ? call.set('Cookie', `${SESSION_COOKIE}=${cookie}`) : call;
  };
  const discovery = (document: Record<string, unknown>) =>
    vi.fn(async () => ({ ok: true, status: 200, json: async () => document }));

  beforeEach(() => {
    __resetEndSessionCacheForTests();
    vi.unstubAllGlobals();
    delete process.env.JWT_ISSUER;
  });

  it('expires the cookie, and with no issuer answers no end-session address', async () => {
    const res = await request(app)
      .post('/api/session/end')
      .set('Sec-Fetch-Site', 'same-origin')
      .set('Cookie', `${SESSION_COOKIE}=${tokenFor('pat')}`);
    expect(res.status).toBe(200);
    expect(String(res.headers['set-cookie'])).toMatch(/Max-Age=0;/);
    expect(res.body).toEqual({ endSessionUrl: null });
  });

  it('builds the issuer’s end-session address for the token the cookie held', async () => {
    process.env.JWT_ISSUER = issuer;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ issuer, end_session_endpoint: `${issuer}/oidc/v1/end_session` }),
      })),
    );
    try {
      const token = jwt.sign({ sub: 'pat', email: 'pat@example.test', azp: 'web-client', aud: ['web-client', 'project'] }, 'any', {
        algorithm: 'HS256',
      });
      const res = await request(app).post('/api/session/end').set('Sec-Fetch-Site', 'same-origin').set('Cookie', `${SESSION_COOKIE}=${token}`);
      const url = new URL(res.body.endSessionUrl);
      expect(`${url.origin}${url.pathname}`).toBe(`${issuer}/oidc/v1/end_session`);
      expect(url.searchParams.get('id_token_hint')).toBe(token);
      expect(url.searchParams.get('post_logout_redirect_uri')).toBe('https://app.example.test/login');
      expect(url.searchParams.get('client_id')).toBe('web-client');
    } finally {
      delete process.env.JWT_ISSUER;
    }
  });

  it('refuses another site’s sign-out', async () => {
    await request(app).post('/api/session/end').set('Sec-Fetch-Site', 'cross-site').expect(403);
  });

  it('with no cookie, still expires it and answers no address, without asking the issuer', async () => {
    process.env.JWT_ISSUER = issuer;
    const asked = discovery({ issuer, end_session_endpoint: `${issuer}/oidc/v1/end_session` });
    vi.stubGlobal('fetch', asked);
    const res = await signOut();
    expect(res.status).toBe(200);
    expect(String(res.headers['set-cookie'])).toMatch(/Max-Age=0;/);
    expect(res.body).toEqual({ endSessionUrl: null });
    expect(asked).not.toHaveBeenCalled();
  });

  it('answers no address when the issuer publishes no end-session endpoint', async () => {
    process.env.JWT_ISSUER = issuer;
    vi.stubGlobal('fetch', discovery({ issuer }));
    const res = await signOut(tokenFor('pat'));
    expect(String(res.headers['set-cookie'])).toMatch(/Max-Age=0;/);
    expect(res.body).toEqual({ endSessionUrl: null });
  });

  it('answers no address when the issuer cannot be reached, rather than failing the sign-out', async () => {
    process.env.JWT_ISSUER = issuer;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    const res = await signOut(tokenFor('pat'));
    expect(res.status).toBe(200);
    expect(String(res.headers['set-cookie'])).toMatch(/Max-Age=0;/);
    expect(res.body).toEqual({ endSessionUrl: null });
  });

  it('answers no address when the discovery document names another issuer', async () => {
    process.env.JWT_ISSUER = issuer;
    vi.stubGlobal('fetch', discovery({ issuer: 'https://elsewhere.example.test', end_session_endpoint: 'https://elsewhere.example.test/end' }));
    const res = await signOut(tokenFor('pat'));
    expect(res.body).toEqual({ endSessionUrl: null });
  });
});
