// Copyright 2026 The Ownpace authors (Apache-2.0)
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { forgetRecentErrors } from '../services/recent-errors.ts';
import { forgetUnreadableAnswers } from '../services/unreadable-answer.ts';
import { KEPT_SIGN_IN, drawMark } from './last-signed-in.ts';

/** The part of `GET /api/me`'s answer that this store takes. */
interface MeOfASignIn {
  readonly userId: string;
  readonly email?: string;
  readonly tenantId?: string;
  readonly role?: string;
  readonly operator?: boolean;
  readonly tenants: readonly unknown[];
}

interface AuthState {
  /**
   * The mark of this browser's sign-in, or null for nobody
   * (`last-signed-in.ts`). The one thing here that outlives the page. With a
   * mark and not `isAuthenticated`, somebody is signed in and this page has not
   * heard who yet (`WhoIsSignedIn.tsx`).
   */
  signIn: string | null;
  /** Whether this page knows who is signed in. */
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
  /**
   * What `GET /api/me` says now of where this person belongs, from a page that
   * asked it again while they were signed in (2026-12-23). The hints above and
   * the role, and nothing else: it is no new sign-in, so the faults a report
   * may name stay. Not for an answer about somebody else, who signed in in
   * another tab of this browser: nothing is written then, because `persist`
   * writes what this tab holds with every `set`, one that changes nothing too,
   * and the mark in that browser's storage is of the other sign-in by now.
   */
  belongsNow: (me: MeOfASignIn) => void;
  /**
   * What `GET /api/me` says of the sign-in that `mark` stands for: on a page
   * loaded again, which knew nobody, or where the same person signed in again
   * in another tab. No new sign-in either, so the mark stays the one the other
   * tabs know.
   */
  itIs: (me: MeOfASignIn, mark: string) => void;
  logout: () => void;
}

/**
 * THE SIGN-IN IS A COOKIE NOW, AND NOTHING HERE HOLDS THE TOKEN (workplan 0158
 * T2; an outside, read-only check of 2026-12-22, RSK-02). This store kept the
 * token, and wrote it to `localStorage` twice: as `auth_token`, and inside
 * `auth-storage`, where any script in the page could read it. The API keeps it
 * in a cookie no script reads (`startSession`). A browser that signed in before
 * that release still holds the old key: it is removed when this module loads.
 *
 * AND WHAT IS KEPT NAMES NOBODY (workplan 0189 T18, F31; the owner, 2026-12-29:
 * keep less). The person, their role and their organisation stood in
 * `auth-storage` until somebody signed out, on a computer a family may share.
 * They are this page's own now, and go with it. The storage has the sign-in's
 * mark alone, and a page loaded again asks the server who that is.
 */
const LEGACY_TOKEN_KEY = 'auth_token';
try {
  globalThis.localStorage?.removeItem(LEGACY_TOKEN_KEY);
} catch {
  // A browser that refuses storage holds no old token either.
}

/** What outlives the page. `scripts/the-privacy-text-names-the-sign-in-cookie.unit.test.ts` holds it to this. */
type Kept = Pick<AuthState, 'signIn'>;

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      signIn: null,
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
        set({ signIn: drawMark(), isAuthenticated: true, user, tenantId, operator, tenantCount });
      },
      belongsNow: (me) => {
        const was = get();
        if (was.user?.id !== me.userId) return;
        const role = me.role ?? was.user.role;
        const now = { tenantId: me.tenantId ?? '', operator: me.operator === true, tenantCount: me.tenants.length };
        const same =
          now.tenantId === was.tenantId &&
          now.operator === was.operator &&
          now.tenantCount === was.tenantCount &&
          role === was.user.role;
        if (!same) set({ ...now, user: { ...was.user, role } });
      },
      itIs: (me, mark) => {
        const email = me.email ?? me.userId;
        set({
          signIn: mark,
          isAuthenticated: true,
          // As the pages that sign somebody in fill it (`AuthCallback.tsx`).
          user: { id: me.userId, email, name: email.split('@')[0] ?? email, role: me.role ?? '' },
          tenantId: me.tenantId ?? '',
          operator: me.operator === true,
          tenantCount: me.tenants.length,
        });
      },
      logout: () => {
        forgetRecentErrors();
        forgetUnreadableAnswers();
        set({
          signIn: null,
          isAuthenticated: false,
          user: null,
          tenantId: null,
          operator: false,
          tenantCount: 0,
        });
      },
    }),
    {
      name: KEPT_SIGN_IN,
      // What is kept, named: never a token, and nobody.
      partialize: (state): Kept => ({ signIn: state.signIn }),
      // Version 0 kept the token too, and both it and version 1 the person. Of
      // either, only that somebody was signed in is read back, and what stood
      // there is written over at once.
      version: 2,
      migrate: (persisted): Kept => ({
        signIn: (persisted as { isAuthenticated?: unknown } | null)?.isAuthenticated === true ? drawMark() : null,
      }),
    }
  )
);
