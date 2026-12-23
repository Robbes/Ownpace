// Copyright 2026 The Ownpace authors (Apache-2.0)
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { forgetRecentErrors } from '../services/recent-errors.ts';
import { forgetUnreadableAnswers } from '../services/unreadable-answer.ts';

interface AuthState {
  isAuthenticated: boolean;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
  } | null;
  tenantId: string | null;
  /**
   * Whether to offer the access queue (workplan 0093 T7).
   *
   * A hint from `GET /api/me`, never a permission: the queue is guarded by
   * policies on `access_request`, so a stale or tampered value here shows or
   * hides a link and is told nothing either way.
   */
  operator: boolean;
  /**
   * How many organisations this subject belongs to (workplan 0093 T7's gap).
   *
   * A hint from `GET /api/me`, on the same terms as `operator` above: it
   * decides what the nav OFFERS and nothing else, because every tenant-scoped
   * route is decided server-side by `tenant_member` and RLS.
   *
   * A COUNT, NOT `tenantId !== ''`, and the difference is the whole reason
   * this exists. `tenantId` is empty in TWO unrelated states — belonging to no
   * organisation, and belonging to several without having said which — and a
   * nav that read it would hide the tenant screens from somebody who has two
   * of them. Nought is the only value that means "nowhere yet".
   */
  tenantCount: number;
  login: (
    user: AuthState['user'],
    tenantId: string,
    operator?: boolean,
    tenantCount?: number,
  ) => void;
  logout: () => void;
}

/**
 * THE SIGN-IN IS A COOKIE NOW, AND NOTHING HERE HOLDS THE TOKEN (workplan 0158
 * T2; an outside, read-only check of 2026-12-22, RSK-02). This store kept the
 * token, and wrote it to `localStorage` twice: as `auth_token`, and inside
 * `auth-storage`, where any script in the page could read it. The API keeps it
 * in a cookie no script reads (`startSession`); what is kept here is whether
 * somebody is signed in, and the hints `/api/me` gave. A browser that signed
 * in before this release still holds the old keys: they are removed when this
 * module loads, and the persisted state drops its token (version 1).
 */
const LEGACY_TOKEN_KEY = 'auth_token';
try {
  globalThis.localStorage?.removeItem(LEGACY_TOKEN_KEY);
} catch {
  // A browser that refuses storage holds no old token either.
}

type Kept = Pick<AuthState, 'isAuthenticated' | 'user' | 'tenantId' | 'operator' | 'tenantCount'>;

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      user: null,
      tenantId: null,
      operator: false,
      tenantCount: 0,
      login: (user, tenantId, operator = false, tenantCount = 0) => {
        // The faults a report may name are one session's (workplan 0130 T6),
        // and so are the unreadable answers numbered in it (0145).
        forgetRecentErrors();
        forgetUnreadableAnswers();
        set({ isAuthenticated: true, user, tenantId, operator, tenantCount });
      },
      logout: () => {
        forgetRecentErrors();
        forgetUnreadableAnswers();
        set({
          isAuthenticated: false,
          user: null,
          tenantId: null,
          operator: false,
          tenantCount: 0,
        });
      },
    }),
    {
      name: 'auth-storage',
      // What is kept, named: never a token.
      partialize: (state): Kept => ({
        isAuthenticated: state.isAuthenticated,
        user: state.user,
        tenantId: state.tenantId,
        operator: state.operator,
        tenantCount: state.tenantCount,
      }),
      // Version 0 kept the token too; what it kept is read back without it.
      version: 1,
      migrate: (persisted): Kept => {
        const { token: _dropped, ...kept } = (persisted ?? {}) as Kept & { token?: unknown };
        return kept;
      },
    }
  )
);
