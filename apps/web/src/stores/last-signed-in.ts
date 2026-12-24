// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHO SIGNED IN LAST IN THIS BROWSER, in any tab of it (2026-12-24).
 *
 * Every tab sends the one session cookie, and each keeps for itself who it was
 * opened by (`auth-store.ts`). That store is written to the browser's storage
 * at every sign-in and sign-out, and the storage is shared: so it says what a
 * tab cannot see for itself, that somebody else has signed in in another one.
 *
 * A HINT, AS THE STORE IS. It decides what a page shows (`SomebodyElse.tsx`)
 * and nothing else: the API compares the page's person with its own sign-in on
 * every request (`whose-page.ts`), whatever stands here.
 */

/** The name the store is kept under. */
export const KEPT_SIGN_IN = 'auth-storage';

export interface SignedIn {
  readonly id: string;
  readonly email: string;
}

/**
 * Whoever signed in last; null once they signed out. `undefined` where the
 * browser refuses its storage, or what stands there cannot be read: not known,
 * which is not nobody (hard rule 9).
 */
export function lastSignedIn(): SignedIn | null | undefined {
  try {
    const kept = JSON.parse(globalThis.localStorage.getItem(KEPT_SIGN_IN) ?? 'null') as {
      readonly state?: { readonly user?: Partial<SignedIn> | null };
    } | null;
    const user = kept?.state?.user;
    if (user === undefined || user === null) return null;
    return typeof user.id === 'string' && typeof user.email === 'string' ? { id: user.id, email: user.email } : undefined;
  } catch {
    return undefined;
  }
}
