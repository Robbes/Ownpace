// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIGN-OUT THAT ENDS THE TOKEN, THROUGH THE REAL APP AND THE REAL DATABASE
 * (workplan 0158; managed migration 0077).
 *
 * The unit tests hold the routes and the gates with a list in memory, and the
 * table's own rules on PGlite. This walks the two together, on PostgreSQL, as
 * the request path's own role: a browser signs in by the cookie, signs out,
 * and the token it held is refused from then on, wherever it is shown; the
 * row says when the token would have ended and nothing about its person; and
 * the role the API runs as cannot take the sign-out back.
 */

// Set JWT_SECRET before importing app so auth middleware uses it
process.env.JWT_SECRET = 'test-secret-for-integration-tests';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { signInDigest } from '@openmig/managed';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' + 'Run: pnpm test:integration',
  );
}

// The API connects as app_user, so row security and the table's grants decide.
const asAppUser = (originalUrl: string): string => {
  const url = new URL(originalUrl);
  url.username = 'app_user';
  url.password = 'app_password';
  return url.toString();
};
process.env.APP_DATABASE_URL = asAppUser(PG_CONNECTION_STRING);

import app from './index.ts';
import { seedMembership } from './__tests__/seed-membership.ts';
import { SESSION_COOKIE } from './session-cookie.ts';

const TENANT = '0077e5d0-e29b-41d4-a716-446655440001';
const PAT = 'pat-signs-out-0077';
const SAM = 'sam-stays-0077';

let n = 0;
/** A sign-in of its own each time. */
const tokenFor = (sub: string, expiresIn = 3600): string =>
  jwt.sign({ sub, email: `${sub}@example.test`, jti: `sign-in-0077-${++n}-${Date.now()}` }, process.env.JWT_SECRET!, {
    algorithm: 'HS256',
    expiresIn,
  });

const SIGNED_OUT = {
  error: 'signed_out',
  message: 'This sign-in was ended by signing out. Please sign in again.',
  messageNl: 'Deze aanmelding is beëindigd door af te melden. Meld u opnieuw aan.',
};

describe('a sign-out that ends the token', () => {
  let owner: Pool;
  let requestPath: Pool;
  const request = supertest(app);
  const written: string[] = [];

  const signOut = (token: string) =>
    request.get('/api/session/end').set('Sec-Fetch-Site', 'same-origin').set('Cookie', `${SESSION_COOKIE}=${token}`).redirects(0);
  const rowOf = async (token: string) =>
    (await owner.query<{ token_ends_at: Date; ended_at: Date }>('SELECT token_ends_at, ended_at FROM ended_sign_in WHERE token_sha256 = $1', [
      signInDigest(token),
    ])).rows;

  beforeAll(async () => {
    owner = new Pool({ connectionString: PG_CONNECTION_STRING });
    requestPath = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    await owner.query(`INSERT INTO tenant (id, name, status, settings) VALUES ($1, 'Sign-out 0077', 'active', '{}') ON CONFLICT (id) DO NOTHING`, [
      TENANT,
    ]);
    await seedMembership(owner, TENANT, PAT, 'owner');
    await seedMembership(owner, TENANT, SAM, 'admin');
  });

  afterAll(async () => {
    await owner.query('DELETE FROM ended_sign_in WHERE token_sha256 = ANY($1)', [written]);
    await owner.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
    await requestPath.end();
    await owner.end();
  });

  it('a browser signs in by the cookie, signs out, and its token is refused from then on, wherever it is shown', async () => {
    const token = tokenFor(PAT);
    written.push(signInDigest(token));
    const cookie = `${SESSION_COOKIE}=${token}`;

    // In: the hand-over, then a read on the cookie alone.
    await request.post('/api/session').set('Sec-Fetch-Site', 'same-origin').send({ token }).expect(204);
    const me = await request.get('/api/me').set('Sec-Fetch-Site', 'same-origin').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.body.userId).toBe(PAT);
    expect(await rowOf(token)).toEqual([]);

    // Out.
    const out = await signOut(token);
    expect(out.status).toBe(303);
    expect(String(out.headers['set-cookie'])).toMatch(new RegExp(`^${SESSION_COOKIE}=; Max-Age=0;`));

    // The same token, shown again as somebody who kept a copy would show it.
    const onTheCookie = await request.get('/api/me').set('Sec-Fetch-Site', 'same-origin').set('Cookie', cookie);
    const onTheHeader = await request.get('/api/me').set('Authorization', `Bearer ${token}`);
    const atAnOrganisationsRoute = await request.get(`/api/tenants/${TENANT}`).set('Authorization', `Bearer ${token}`);
    const atTheHandOver = await request.post('/api/session').set('Sec-Fetch-Site', 'same-origin').send({ token });
    for (const after of [onTheCookie, onTheHeader, atAnOrganisationsRoute, atTheHandOver]) {
      expect(after.status).toBe(401);
      expect(after.body).toEqual(SIGNED_OUT);
    }
    expect(atTheHandOver.headers['set-cookie']).toBeUndefined();
  });

  it('writes when the token would have ended, and nothing of its person', async () => {
    const token = tokenFor(PAT, 1800);
    written.push(signInDigest(token));
    await signOut(token).expect(303);

    const rows = await rowOf(token);
    expect(rows).toHaveLength(1);
    expect(new Date(rows[0]!.token_ends_at).getTime()).toBe((jwt.decode(token) as { exp: number }).exp * 1000);
    const { rows: everything } = await owner.query('SELECT * FROM ended_sign_in WHERE token_sha256 = $1', [signInDigest(token)]);
    expect(Object.keys(everything[0] as object).sort()).toEqual(['ended_at', 'token_ends_at', 'token_sha256']);
    expect(JSON.stringify(everything[0])).not.toContain(PAT);
  });

  it('ends that sign-in and no other: the same person’s other one, and another member’s, go on', async () => {
    const [signedOut, patsOther, sams] = [tokenFor(PAT), tokenFor(PAT), tokenFor(SAM)];
    written.push(signInDigest(signedOut));
    await signOut(signedOut).expect(303);

    expect((await request.get('/api/me').set('Authorization', `Bearer ${signedOut}`)).status).toBe(401);
    expect((await request.get('/api/me').set('Authorization', `Bearer ${patsOther}`)).body.userId).toBe(PAT);
    expect((await request.get(`/api/tenants/${TENANT}`).set('Authorization', `Bearer ${sams}`)).status).toBe(200);
  });

  it('cannot be taken back by the role the API runs as', async () => {
    const token = tokenFor(PAT);
    const digest = signInDigest(token);
    written.push(digest);
    await signOut(token).expect(303);

    const changed = await requestPath
      .query(`UPDATE ended_sign_in SET token_ends_at = now() - interval '1 day' WHERE token_sha256 = $1`, [digest])
      .then(() => 'changed', (e: { code?: string }) => e.code);
    expect(changed).toBe('42501');
    const removed = await requestPath.query('DELETE FROM ended_sign_in WHERE token_sha256 = $1', [digest]);
    expect(removed.rowCount).toBe(0);

    expect((await request.get('/api/me').set('Authorization', `Bearer ${token}`)).body).toEqual(SIGNED_OUT);
  });

  it('lets go, at the next sign-out, of the rows whose tokens have ended by themselves, and of no other', async () => {
    const over = 'a'.repeat(60) + '0077';
    const still = tokenFor(PAT);
    written.push(over, signInDigest(still));
    await signOut(still).expect(303);
    await owner.query(`INSERT INTO ended_sign_in (token_sha256, token_ends_at) VALUES ($1, now() - interval '1 second')`, [over]);

    const next = tokenFor(SAM);
    written.push(signInDigest(next));
    await signOut(next).expect(303);

    const { rows } = await owner.query<{ token_sha256: string }>('SELECT token_sha256 FROM ended_sign_in WHERE token_sha256 = ANY($1)', [
      [over, signInDigest(still), signInDigest(next)],
    ]);
    expect(rows.map((r) => r.token_sha256).sort()).toEqual([signInDigest(still), signInDigest(next)].sort());
  });
});
