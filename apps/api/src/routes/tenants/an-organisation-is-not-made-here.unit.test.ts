// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ORGANISATION IS NOT MADE HERE (workplan 0178, the running API's scan,
 * read once on a throwaway stack on 2026-11-29).
 *
 * `POST /api/tenants` makes nothing, on purpose: an organisation is made by
 * the onboarding path, which no organisation scopes, because the RLS insert
 * policy wants a new row's id to be the caller's own organisation, which a new
 * one never is. It answered 501, a server error, which says that the server
 * cannot do what was asked of any resource. What it means is that this
 * resource takes no POST: 405, with the `Allow` header the HTTP standard asks
 * of every 405, and the same sentence saying where an organisation is made.
 */

import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: Record<string, unknown>, _res: unknown, next: () => void) => {
      req.userId = 'user-1';
      req.userEmail = 'someone@example.invalid';
      req.tenantId = '0e260000-e29b-41d4-a716-446655440178';
      req.userRole = 'owner';
      next();
    },
  };
});

vi.stubEnv('DATABASE_URL', '');
vi.stubEnv('APP_DATABASE_URL', '');

const { app } = await import('../../index.ts');

describe('POST /api/tenants', () => {
  it('answers 405 with the methods the resource takes, not a server error', async () => {
    const res = await request(app).post('/api/tenants').send({ name: 'Another organisation' });
    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe('GET, HEAD');
    // A code that names what was refused, not the status's own name (workplan 0182 T3).
    expect(res.body.error).toBe('tenant_creation_unavailable');
    expect(res.body.message).toMatch(/onboarding/);
  });
});
