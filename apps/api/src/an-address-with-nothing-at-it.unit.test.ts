// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ADDRESS UNDER /api WITH NOTHING AT IT (workplan 0182 T3, its last group).
 *
 * An `/api` path that no route answers fell through every router to
 * Express's own last answer: a 404 with an HTML page, *Cannot GET /api/…*. A
 * program that reads this API's answers as JSON got a page instead, and the
 * description had no word for it. Now every method on such a path is answered
 * through the writer, 404 `route_not_found`, *There is nothing at this
 * address.*: the code and the sentence the doors already say for an address
 * with nothing behind it (billing's webhook check in production, a hold asked
 * for by somebody who is no operator, a grant link's unknown provider).
 *
 * Held through the real app, with no database (a handler that ran would
 * answer otherwise):
 *
 *  1. every method, on `/api` itself and on paths under it, inside a router's
 *     prefix and outside any;
 *  2. a route that is there still answers as it did, the consents' callback
 *     pages among them;
 *  3. nothing outside `/api` changes: the health, version and readiness paths
 *     answer as before, and an unknown path there is still Express's own.
 */

import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';

vi.mock('./middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./middleware/auth.ts')>();
  const signedIn = (req: Record<string, unknown>, _res: unknown, next: () => void) => {
    req.userId = 'user-1';
    req.userEmail = 'someone@example.invalid';
    req.tenantId = '01820500-e29b-41d4-a716-446655440101';
    req.userRole = 'owner';
    next();
  };
  return { ...actual, authenticate: signedIn, authenticateSubject: signedIn };
});

vi.stubEnv('DATABASE_URL', '');
vi.stubEnv('APP_DATABASE_URL', '');

const { app } = await import('./index.ts');

const NOTHING_HERE = { error: 'route_not_found', message: 'There is nothing at this address.' };

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

/** Paths no route answers: `/api` itself, one outside every prefix, and two inside a router's. */
const NOWHERE = ['/api', '/api/', '/api/nothing-here', '/api/migrations/pace/nothing-here', '/api/billing/nothing/here'];

describe('an /api path no route answers (1)', () => {
  for (const path of NOWHERE) {
    for (const method of METHODS) {
      it(`${method.toUpperCase()} ${path} is 404 route_not_found, in the one shape`, async () => {
        const res = await request(app)[method](path).send({});
        expect(res.status).toBe(404);
        expect(res.headers['content-type']).toMatch(/^application\/json/);
        expect(res.body).toEqual(NOTHING_HERE);
      });
    }
  }

  it('HEAD on one is the same 404, with no body', async () => {
    const res = await request(app).head('/api/nothing-here');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.text ?? '').toBe('');
  });
});

describe('a route that is there answers as it did (2)', () => {
  it('the API answers its own routes, and the catch-all answers none of them', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');
    const version = await request(app).get('/api/version');
    expect(version.status).toBe(200);
    expect(version.body).not.toEqual(NOTHING_HERE);
    const mode = await request(app).get('/api/auth/mode');
    expect(mode.status).toBe(200);
    expect(mode.body).toHaveProperty('acceptsSeedToken');
  });

  it.each(['google', 'microsoft', 'dropbox', 'cirrux'])(
    "the %s consent's callback still answers the browser with its own page",
    async (provider) => {
      const res = await request(app).get(`/api/migrations/${provider}/callback`);
      expect(res.headers['content-type']).toMatch(/^text\/html/);
      expect(res.body).not.toEqual(NOTHING_HERE);
    },
  );
});

describe('nothing outside /api changes (3)', () => {
  it('the health and version paths answer as before', async () => {
    expect((await request(app).get('/health')).body.status).toBe('ok');
    expect((await request(app).get('/version')).status).toBe(200);
  });

  it('readiness answers as before, where a load balancer reads it', async () => {
    for (const path of ['/ready', '/api/ready']) {
      const res = await request(app).get(path);
      expect([200, 503], path).toContain(res.status);
      expect(res.body, path).not.toEqual(NOTHING_HERE);
    }
  });

  it("an unknown path outside /api is still Express's own answer, not the API's refusal", async () => {
    for (const path of ['/nothing-here', '/apis', '/mappings']) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(404);
      expect(res.headers['content-type'], path).toMatch(/^text\/html/);
    }
  });
});
