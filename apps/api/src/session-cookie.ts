// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SIGN-IN IN A COOKIE NO SCRIPT CAN READ (workplan 0158 T2; an outside,
 * read-only check of 2026-12-22, RSK-02, `apps/web/src/stores/auth-store.ts:63`).
 *
 * The app kept the sign-in token in the browser's `localStorage`, where any
 * script running in the page could read it: injected code is refused by the
 * policy (0158 T1), but code inside the app's own bundle, a compromised package
 * for one, is not. So the token lives in a cookie the API sets: `__Host-`, so
 * the browser keeps it for this host alone, on `/`, sent only over HTTPS;
 * `HttpOnly`, so no script reads it; `SameSite=Lax`, so another site's request
 * that changes something does not carry it; and ending no later than the
 * token does.
 *
 * A cookie goes with every request by itself, so a request that changes
 * something and is signed in by the cookie must also show it came from this
 * app's own pages (`crossSiteRefusal`). Callers that are not a browser (the
 * managed smoke, the scan of the running API, the second identity) keep
 * sending `Authorization: Bearer`, which a page on another site cannot set,
 * and the header wins when a request carries both (`middleware/auth.ts`).
 */

import type { Request } from 'express';
import { appUrl } from './access-notify.ts';

/** The cookie's name: `__Host-`, so a browser refuses it with a Domain, without Secure, or off `/`. */
export const SESSION_COOKIE = '__Host-ownpace-session';

/** Methods that change nothing: a cross-site one carries no risk the cookie adds. */
const CHANGES_NOTHING = new Set(['GET', 'HEAD', 'OPTIONS']);

const ATTRIBUTES = 'Path=/; HttpOnly; Secure; SameSite=Lax';

/** The session cookie's value in a request's `Cookie` header, or undefined. */
export function sessionCookieOf(req: Pick<Request, 'headers'>): string | undefined {
  const header = req.headers.cookie;
  if (typeof header !== 'string' || header === '') return undefined;
  for (const part of header.split(';')) {
    const at = part.indexOf('=');
    if (at < 0 || part.slice(0, at).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(at + 1).trim();
    return value === '' ? undefined : value;
  }
  return undefined;
}

/** The `Set-Cookie` that keeps a verified token until it ends (`exp`, in seconds since 1970). */
export function sessionCookie(token: string, expiresAtSeconds: number, nowMs: number = Date.now()): string {
  const maxAge = Math.max(0, Math.floor(expiresAtSeconds - nowMs / 1000));
  return `${SESSION_COOKIE}=${token}; Max-Age=${maxAge}; ${ATTRIBUTES}`;
}

/** The `Set-Cookie` that ends it, at sign-out. */
export function sessionCookieCleared(): string {
  return `${SESSION_COOKIE}=; Max-Age=0; ${ATTRIBUTES}`;
}

/** This app's own origin, from `WEB_URL`, or null where the deployment sets none. */
function appOrigin(env: { readonly WEB_URL?: string }): string | null {
  const url = appUrl(env);
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Why a request is refused as another site's, or null when it is this app's
 * own, or changes nothing.
 *
 * `Sec-Fetch-Site`, which every browser this app supports sends and no page
 * can set, says it first: only `same-origin` passes. A request without it is
 * judged by its `Origin`, which must be `WEB_URL`'s. One with neither is
 * refused: a browser's request that changes something names at least one.
 */
export function crossSiteRefusal(
  req: Pick<Request, 'method' | 'headers'>,
  env: { readonly WEB_URL?: string } = process.env,
): string | null {
  if (CHANGES_NOTHING.has(req.method.toUpperCase())) return null;
  const site = req.headers['sec-fetch-site'];
  if (typeof site === 'string' && site !== '') {
    return site === 'same-origin' ? null : `its Sec-Fetch-Site is ${site}, not same-origin`;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin !== '') {
    const own = appOrigin(env);
    if (own === null) return 'this deployment sets no WEB_URL to compare its Origin with';
    return origin === own ? null : "its Origin is not this app's";
  }
  return 'it names neither its Sec-Fetch-Site nor its Origin';
}

/** The refusal a cross-site request is answered with, in the one shape. */
export function crossSiteSaid(why: string): { readonly error: 'cross_site'; readonly message: string } {
  return {
    error: 'cross_site',
    message:
      "Refused: a request that changes something, signed in by this app's cookie, must come from " +
      `this app's own pages (${why}).`,
  };
}
