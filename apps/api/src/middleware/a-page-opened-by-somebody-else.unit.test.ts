// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PAGE OPENED BY SOMEBODY ELSE (workplan 0099, 2026-12-24).
 *
 * The sign-in is a cookie, and every tab of a browser sends the same one. Two
 * people share a computer: Marieke leaves a page open, Daan signs in in another
 * tab, and from then on every press on Marieke's page was Daan's. An account
 * she typed there was saved in his organisation.
 *
 * So a page of the web app names the person it was opened by
 * (`X-Ownpace-Signed-In-As`), and both doors every signed-in request passes
 * compare that with the sign-in it carries. What this holds:
 *
 *  - somebody else's page is 409 `somebody_else_signed_in`, in both languages,
 *    at both doors, for a read as for a change, and nothing behind the door ran;
 *  - it is asked before the organisation is resolved: *no membership* would sign
 *    the browser's own person out, and *you have an invitation* would send the
 *    other one's page to it;
 *  - it refuses and does nothing else: a page of the person who is signed in, and
 *    a request that names nobody, pass as they did; the name lets nobody in who
 *    has no sign-in, and changes nothing about who asks;
 *  - another site's request is still refused as that, first.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { INVITATION_UNANSWERED, NOT_A_MEMBER, SIGNED_IN_AS_HEADER, SOMEBODY_ELSE_SIGNED_IN } from '@openmig/shared';
import { apiRateLimit } from '../api-rate-limit.ts';
import { NOT_TO_BE_KEPT, SESSION_COOKIE } from '../session-cookie.ts';

/** The invitations `pendingInvitations` reads, as the ledger would hand them back. */
const waiting = vi.hoisted(() => ({
  invitations: [] as Array<{ tenantId: string; name: string; role: string; invitedAt: string | null }>,
}));
vi.mock('@openmig/ledger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/ledger')>();
  return { ...actual, withSubject: async () => waiting.invitations };
});

const { authenticate, authenticateSubject, __setMembershipLookupForTests, __setMembershipsLookupForTests, __setEndedSignInsForTests } =
  await import('./auth.ts');
// No database in this file: the list of ended sign-ins every verified token is asked about is the one in memory.
__setEndedSignInsForTests((await import('../__tests__/ended-sign-ins-in-memory.ts')).endedSignInsInMemory());

const SECRET = 'a-secret-for-the-tests-of-somebody-elses-page';
const THEIRS = '09900000-e29b-41d4-a716-446655440001';
const saved = { ...process.env };

const tokenFor = (sub: string, expiresIn = 3600) =>
  jwt.sign({ sub, email: `${sub}@example.test`, email_verified: true }, SECRET, { algorithm: 'HS256', expiresIn });
const cookieOf = (sub: string) => `${SESSION_COOKIE}=${tokenFor(sub)}`;

/** What ran behind a door: the subject each request that passed was served as. */
const served: Array<string | undefined> = [];
const app = express();
app.use('/api', apiRateLimit({ windowMs: 60_000, max: 100_000 }));
for (const [path, door] of [
  ['/api/for-an-organisation', authenticate],
  ['/api/for-a-person', authenticateSubject],
] as const) {
  app.all(path, door, (req, res) => {
    const { userId } = req as unknown as { userId?: string };
    served.push(userId);
    res.json({ userId });
  });
}

beforeAll(() => {
  delete process.env.JWT_ISSUER;
  process.env.JWT_SECRET = SECRET;
  process.env.WEB_URL = 'https://app.example.test';
  // `getAuthPool` makes its pool when first asked; no case here connects it.
  process.env.APP_DATABASE_URL = 'postgres://nobody@db.stand-in.invalid/none';
});
afterAll(() => {
  process.env = saved;
  __setMembershipLookupForTests(null);
  __setMembershipsLookupForTests(null);
});
beforeEach(() => {
  served.length = 0;
  waiting.invitations = [];
  __setMembershipLookupForTests(async () => ({ role: 'owner' }));
  __setMembershipsLookupForTests(async () => [{ tenantId: THEIRS, role: 'owner' }]);
});

const REFUSED = {
  error: SOMEBODY_ELSE_SIGNED_IN,
  message: 'Somebody else is signed in in this browser now, so nothing was done. Reload the page.',
  messageNl: 'In deze browser is nu iemand anders aangemeld, dus er is niets gedaan. Laad de pagina opnieuw.',
};

/** A request as the app's own page sends one, on Daan's sign-in. */
const asDaan = (method: 'get' | 'post' | 'delete', path: string) =>
  request(app)[method](path).set('Cookie', cookieOf('daan')).set('Sec-Fetch-Site', 'same-origin');

describe.each([
  ['a door of an organisation', '/api/for-an-organisation'],
  ['a door of a person', '/api/for-a-person'],
])('%s', (_what, path) => {
  it.each(['get', 'post', 'delete'] as const)('refuses a %s of a page Marieke opened, on Daan’s sign-in', async (method) => {
    const res = await asDaan(method, path).set(SIGNED_IN_AS_HEADER, 'marieke');
    expect(res.status).toBe(409);
    expect(res.body).toEqual(REFUSED);
    expect(res.headers['cache-control']).toBe(NOT_TO_BE_KEPT);
    expect(served, 'something behind the door ran').toEqual([]);
  });

  it('serves a page Daan opened, and a request that names nobody, as Daan', async () => {
    await asDaan('post', path).set(SIGNED_IN_AS_HEADER, 'daan').expect(200, { userId: 'daan' });
    await asDaan('post', path).expect(200, { userId: 'daan' });
    await asDaan('post', path).set(SIGNED_IN_AS_HEADER, '').expect(200, { userId: 'daan' });
    expect(served).toEqual(['daan', 'daan', 'daan']);
  });

  it('reads a token in the header as it does the cookie', async () => {
    const bearer = `Bearer ${tokenFor('daan')}`;
    await request(app).get(path).set('Authorization', bearer).set(SIGNED_IN_AS_HEADER, 'marieke').expect(409, REFUSED);
    await request(app).get(path).set('Authorization', bearer).set(SIGNED_IN_AS_HEADER, 'daan').expect(200, { userId: 'daan' });
  });

  it('takes a page that names two people for nobody’s of ours', async () => {
    // Node joins a header sent twice with a comma, so no name in it is believed.
    const res = await asDaan('post', path).set(SIGNED_IN_AS_HEADER, 'daan, marieke');
    expect(res.status).toBe(409);
    expect(served).toEqual([]);
  });

  it('lets nobody in by the name alone', async () => {
    const none = await request(app).get(path).set(SIGNED_IN_AS_HEADER, 'daan');
    expect(none.status).toBe(401);
    expect(none.body.error).toBe('not_signed_in');
    const ended = await request(app)
      .get(path)
      .set('Cookie', `${SESSION_COOKIE}=${tokenFor('daan', -10)}`)
      .set(SIGNED_IN_AS_HEADER, 'marieke');
    expect(ended.status, 'a sign-in that has ended is said as that').toBe(401);
    expect(ended.body.error).toBe('token_expired');
  });

  it('refuses another site’s request as that', async () => {
    const res = await request(app)
      .post(path)
      .set('Cookie', cookieOf('daan'))
      .set('Sec-Fetch-Site', 'cross-site')
      .set(SIGNED_IN_AS_HEADER, 'marieke');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('cross_site');
  });
});

describe('asked before the organisation is resolved', () => {
  it.each([
    // Daan is in no organisation: his browser would be signed out by Marieke's page.
    [NOT_A_MEMBER, []],
    // Daan has an invitation: Marieke's page would open it.
    [INVITATION_UNANSWERED, [{ tenantId: THEIRS, name: 'De Wit', role: 'member', invitedAt: null }]],
  ])('where Daan himself would be told %s', async (his, invitations) => {
    __setMembershipsLookupForTests(async () => []);
    waiting.invitations = invitations;
    const own = await asDaan('get', '/api/for-an-organisation').set(SIGNED_IN_AS_HEADER, 'daan');
    expect(own.body.error).toBe(his);

    const res = await asDaan('get', '/api/for-an-organisation').set(SIGNED_IN_AS_HEADER, 'marieke');
    expect(res.status).toBe(409);
    expect(res.body).toEqual(REFUSED);
  });
});
