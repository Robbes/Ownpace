// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHETHER SOMEBODY SIGNED IN IN THIS BROWSER, in any tab of it (2026-12-24),
 * and nothing of who (workplan 0189 T18, F31; the owner, 2026-12-29: keep
 * less).
 *
 * Every tab sends the one session cookie, and each knows for itself who it was
 * opened by (`auth-store.ts`). What the tabs share is the browser's storage,
 * and that is there for whoever sits down at the computer next. It kept the
 * person's name, address and role. Now each sign-in leaves a MARK there, drawn
 * at random. The mark says two things that a tab cannot see for itself:
 * somebody is signed in, and it is another sign-in than this tab's. Whose it is
 * the server says, to whoever holds the cookie (`GET /api/me`).
 *
 * A HINT, AS THE STORE IS. It decides what a page shows (`SomebodyElse.tsx`)
 * and nothing else: the API compares the page's person with its own sign-in on
 * every request (`whose-page.ts`), whatever stands here.
 */

/** The name the store is kept under. */
export const KEPT_SIGN_IN = 'auth-storage';

/** A new mark: sixteen random bytes. It is made of nothing, so it says nothing. */
export function drawMark(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * The mark of the last sign-in in this browser; null once they signed out.
 * `''` for a record without one, as a tab still open on an older version
 * writes: no sign-in of ours has that mark, so it is asked about. `undefined`
 * where the browser refuses its storage, or what stands there cannot be read:
 * not known, which is not nobody (hard rule 9).
 */
export function lastSignedIn(): string | null | undefined {
  try {
    const kept = JSON.parse(globalThis.localStorage.getItem(KEPT_SIGN_IN) ?? 'null') as {
      readonly state?: { readonly signIn?: unknown };
    } | null;
    if (kept === null) return null;
    const mark = kept.state?.signIn;
    return mark === null || typeof mark === 'string' ? mark : '';
  } catch {
    return undefined;
  }
}
