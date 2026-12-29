// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * SIGN OUT OF THE ISSUER TOO, not just of this tab (2026-09-01), wherever the
 * app signs somebody out: the nav's *Sign out* and the acceptance screen's
 * *Not now* (workplan 0139 T3, review of 2026-09-29).
 *
 * `logout()` clears the store and `localStorage`, which ends the APP's session
 * and nothing else. The issuer's own cookie survived it, so pressing "Sign in"
 * afterwards completed the whole authorization-code round trip with no prompt
 * at all and put the same person straight back in — found by the owner one
 * press after signing out.
 *
 * On a shared or borrowed machine that is not cosmetic: "sign out" that leaves
 * the issuer signed in means the next person to press "Sign in" is in your
 * account having proved nothing. On the acceptance screen it is worse: that
 * next person lands on the screen, and could accept the texts on your behalf.
 * So the two buttons share this, rather than one of them remembering it.
 *
 * THE LOCAL HALF FIRST, THEN A NAVIGATION (workplan 0158 T2). `logout()`
 * clears what the page keeps; then the browser leaves for the API's sign-out
 * address (`signOutAddress`), which expires the cookie no script can read and
 * answers with a redirect: to the issuer's end-session address, built from the
 * token the cookie held, or to the sign-in page where there is none (no issuer
 * configured — the paste-a-token door has no remote session — none published,
 * or one that cannot be read). A navigation and not a request a script reads,
 * because that address carries the token as `id_token_hint`. And a sign-out
 * that cannot reach the API shows the browser's own error, rather than a
 * sign-in page that says signed out over a cookie still live.
 *
 * AND WHAT WAS TYPED IN *START A MIGRATION* GOES (workplan 0189 T18; the owner,
 * 2026-12-29: *"forget the Start a migration answers at sign out"*). The flow
 * keeps its answers in the tab, a name and accounts' addresses among them. Only
 * here: a sign-in that ends by itself brings the person back to the page, and
 * `useSignInAgain` does too, so there the answers stay.
 */

import React from 'react';
import { useAuthStore } from '../stores/auth-store.ts';
import { leaveForIssuer } from '../services/oidc.ts';
import { signOutAddress } from '../services/session.ts';
import { forgetThePage, keepThePage } from '../services/sign-in-ended.ts';
import { forgetKept } from '../pages/start-kept.ts';

export function useSignOut(): () => void {
  const logout = useAuthStore((s) => s.logout);
  return React.useCallback(() => {
    // Signed out on purpose: the sign-in page does not say that it ended.
    forgetThePage();
    forgetKept();
    logout();
    leaveForIssuer(signOutAddress());
  }, [logout]);
}

/**
 * Sign out to sign in again, and come back to this page: for a browser
 * somebody else has signed in to since (`SomebodyElse.tsx`). The same way out
 * as above, of the sign-in service too, or it would sign that other person in
 * again without asking. The page is kept, so the sign-in page says that they
 * are to sign in again, and whoever this page is of comes back to it.
 */
export function useSignInAgain(): () => void {
  const userId = useAuthStore((s) => s.user?.id);
  const logout = useAuthStore((s) => s.logout);
  return React.useCallback(() => {
    if (userId !== undefined) keepThePage(userId);
    logout();
    leaveForIssuer(signOutAddress());
  }, [userId, logout]);
}
