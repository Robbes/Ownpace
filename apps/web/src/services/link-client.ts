// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The HTTP client for somebody who has no account (workplan 0108 T4, 0122 T4).
 *
 * A **separate axios instance** from `api.ts`'s, and that is the whole reason
 * this file exists. A request from `apiClient` carries the sign-in (once a
 * header from `localStorage`, now the cookie the browser adds by itself,
 * workplan 0158 T2) and signs the caller out on a 401 — both wrong here, in
 * ways that would be quiet:
 *
 *  - The person opening a link has no session. If they happen to be signed in
 *    to Ownpace in the same browser — an owner testing their own link, most
 *    likely — the shared client would attach that token to a route that
 *    authenticates a LINK, and the two credentials would travel together for no
 *    reason.
 *  - The link routes answer 401 for a refused LINK, not for a stale session.
 *    Running that through `onUnauthorized()` would sign a bystander out of
 *    Ownpace because somebody sent them a dead link.
 *
 * So this client attaches nothing and interprets nothing. The link in the path
 * is the entire credential.
 *
 * ## Why one file rather than one per service
 *
 * ADR-0035's link has two lifetimes and therefore two services
 * (`grant-service.ts`, `view-service.ts`). They must not each keep their own
 * axios instance: the property above is a NEGATIVE one — what the client does
 * not do — and a second copy is a second place for somebody to add an
 * interceptor "for consistency" without meeting this comment.
 */

/*
 * ## And one call that is `fetch` (workplan 0174 §5.3, §7.3)
 *
 * The own-password card sends the person's password with `fetch`
 * (`grantApi.putPassword`), from the same base and attaching nothing either.
 * The page's policy has `form-action 'none'`, so the browser never submits a
 * form; and a `fetch` with a JSON body leaves the password out of every URL,
 * history entry and referrer. It is not an axios instance on purpose: axios
 * keeps the request config, body included, on the error it throws, and a
 * refusal handed to anything that logs or keeps it would carry the password.
 */

import axios from 'axios';

/** Where the link routes are: the same origin's `/api` unless the build names another. */
export const LINK_API_BASE: string =
  (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL || '/api';

/**
 * NO COOKIE EITHER (workplan 0158 T2). The sign-in is a cookie now, and a
 * request to the same origin carries cookies unless told otherwise.
 * XMLHttpRequest, axios's default in a browser, cannot be told; the `fetch`
 * adapter can, and with `withCredentials: false` it sends
 * `credentials: 'omit'`. So a link page carries no sign-in, even in a browser
 * that is signed in to Ownpace.
 */
export const linkClient = axios.create({
  baseURL: LINK_API_BASE,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
  adapter: 'fetch',
  withCredentials: false,
});
