// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE AUTH STORE KEEPS NO TOKEN, AND FORGETS THE ONE IT KEPT (workplan 0158
 * T2).
 *
 * Until T2 the store kept the ID token twice in `localStorage`: as
 * `auth_token`, and inside `auth-storage`, which zustand's `persist` writes.
 * The sign-in is a cookie no script can read now, so a browser that signed in
 * before the update must lose both copies when the new bundle first loads: the
 * legacy key is removed when the module loads, and `persist`'s version 1
 * migration dropped the old `token`, so nobody is signed out by the update
 * itself. Version 2 drops the person too (0189 T18), which
 * `a-store-that-names-nobody.unit.test.ts` holds.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const USER = { id: 'u1', email: 'pat@example.test', name: 'pat', role: 'owner' };

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

describe('the auth store keeps no token (0158 T2)', () => {
  it('forgets what a version 0 store kept of the token, and not that somebody is signed in', async () => {
    localStorage.setItem('auth_token', 'the-old-token');
    localStorage.setItem(
      'auth-storage',
      JSON.stringify({
        state: { isAuthenticated: true, token: 'the-old-token', user: USER, tenantId: 't1', operator: false, tenantCount: 1 },
        version: 0,
      }),
    );

    const { useAuthStore } = await import('./auth-store.ts');
    const state = useAuthStore.getState() as unknown as Record<string, unknown>;

    expect(state.token).toBeUndefined();
    expect(state.signIn).toEqual(expect.any(String));
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('auth-storage') ?? '').not.toContain('the-old-token');
  });

  it('writes no token when it signs somebody in', async () => {
    const { useAuthStore } = await import('./auth-store.ts');
    useAuthStore.getState().login(USER, 't1', false, 1);

    expect(Object.keys(useAuthStore.getState())).not.toContain('token');
    expect(localStorage.getItem('auth-storage') ?? '').toMatch(/"signIn":"[0-9a-f]+"/);
    expect(localStorage.getItem('auth-storage') ?? '').not.toMatch(/token/i);
  });
});
