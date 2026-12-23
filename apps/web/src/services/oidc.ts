// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Authorization-code + PKCE against whatever issuer is configured (ADR-0042).
 *
 * **No library, and no provider's URL shapes.** Every endpoint is read from the
 * issuer's `/.well-known/openid-configuration`, exactly as the API reads
 * `jwks_uri` from it — which is what keeps ADR-0042's "the issuer is
 * REPLACEABLE" true on this side of the wire too. `no-issuer-lock-in.unit.test.ts`
 * scans `apps/web/src` as well as the API, so a hard-coded `/oauth/v2/authorize`
 * fails the build rather than quietly pinning the product to one vendor.
 *
 * The flow is written out rather than taken from a dependency because it is
 * ~120 lines of standard, and the alternative is a package in the browser bundle
 * on the path that authenticates people. Everything here is `crypto.subtle` and
 * `fetch`.
 *
 * WHY PKCE AND NO CLIENT SECRET: this is a single-page app. A confidential
 * client would mean shipping a secret to every visitor, which is not a secret —
 * so the code exchange is proven instead by a verifier only this tab ever held.
 * `setup-zitadel.sh` provisions the client as public for the same reason.
 */

import { withoutTrailing } from '@openmig/shared';
import { tActive } from '../i18n/active-locale.ts';
import type { StringKey } from '../i18n/strings.ts';

/**
 * A FAILURE BETWEEN THIS PAGE AND THE SIGN-IN SERVICE, IN THE READER'S WORDS
 * (2026-12-23). The sentences here were English, about an address and a
 * setting, and the two pages that show them are the first ones a tester meets.
 * The dictionary says what is so and what to do. What it was about, an address
 * and what was answered there, goes to the browser's console, for whoever set
 * the service up; never a code or a token.
 */
function signInFailure(key: StringKey, detail: string): Error {
  console.warn('the sign-in service:', detail);
  return new Error(tActive(key));
}

/** A refusal of the service as it words it: the standard's code, and its sentence where it sent one. */
const itsOwnWords = (code: string, sentence?: string | null): string => (sentence ? `${code}: ${sentence}` : code);

/** `fetch`, whose own refusal is the browser's English (*Failed to fetch*) when nothing answers. */
async function ask(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    throw signInFailure('login.oidcFailed', `no answer from ${url}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

type ViteEnv = {
  readonly VITE_OIDC_ISSUER?: string;
  readonly VITE_OIDC_CLIENT_ID?: string;
};

export interface OidcConfig {
  readonly issuer: string;
  readonly clientId: string;
}

/**
 * The configuration a build carries, as a pure function of the environment.
 *
 * Separate from `oidcConfig()` because `import.meta.env` IS NOT SHARED BETWEEN
 * MODULES — vitest gives each one its own object, so a test that sets
 * `import.meta.env.VITE_OIDC_ISSUER` sets it on the test file and this module
 * never sees it. That is not a testing inconvenience to work around; it is the
 * reason every function below takes its config as an argument and only defaults
 * to the build's. `edition.ts` reaches the same conclusion from the other
 * direction (there the value is a `define` literal by run time).
 */
export function configFrom(source: ViteEnv): OidcConfig | null {
  const { VITE_OIDC_ISSUER: issuer, VITE_OIDC_CLIENT_ID: clientId } = source;
  if (!issuer || !clientId) return null;
  // `iss` is compared byte for byte, here and in the API — a trailing slash is
  // the difference between a match and a refusal.
  return { issuer: withoutTrailing(issuer, '/'), clientId };
}

/** Configured at BUILD time, like every other VITE_ value — see managed.env.example. */
export function oidcConfig(): OidcConfig | null {
  return configFrom((import.meta as unknown as { env?: ViteEnv }).env ?? {});
}

/** The subset of the discovery document this app uses. */
export interface Endpoints {
  readonly authorization_endpoint: string;
  readonly token_endpoint: string;
}

const discovered = new Map<string, Promise<Endpoints>>();

/**
 * Ask the issuer where its endpoints are.
 *
 * Cached as a PROMISE so two simultaneous callers share one request rather than
 * racing — the same reason `JmapTargetWriter` holds its session that way. Keyed
 * by issuer rather than held in one slot, so the cache can never answer for an
 * issuer nobody asked about.
 */
export function discover(issuer: string): Promise<Endpoints> {
  const cached = discovered.get(issuer);
  if (cached) return cached;
  const pending = (async () => {
    const url = `${issuer}/.well-known/openid-configuration`;
    const response = await ask(url);
    if (!response.ok) {
      throw signInFailure(
        'login.oidcFailed',
        `${url} answered ${response.status}. VITE_OIDC_ISSUER must be the issuer URL the provider publishes.`,
      );
    }
    // A page of HTML there is no such document: it names no issuer.
    const document = (await response.json().catch(() => ({}))) as Partial<Endpoints> & { issuer?: string };
    if (document.issuer !== issuer) {
      // Same check the API makes, and for the same reason (OIDC Discovery §4.3):
      // a document that declares a different issuer is not this issuer, and
      // following its endpoints would send somebody's credentials elsewhere.
      throw signInFailure('login.oidc.misconfigured', `${url} declares a different issuer (${String(document.issuer)})`);
    }
    if (!document.authorization_endpoint || !document.token_endpoint) {
      throw signInFailure('login.oidc.misconfigured', `${url} published no usable endpoints`);
    }
    return document as Endpoints;
  })().catch((error: unknown) => {
    // Never cache a failure: a provider that was starting up must not poison
    // every later attempt in this tab.
    discovered.delete(issuer);
    throw error;
  });
  discovered.set(issuer, pending);
  return pending;
}

/** Reset the cached documents. Tests only. */
export function __resetDiscoveryForTests(): void {
  discovered.clear();
}

// ---------------------------------------------------------------------- PKCE --

const VERIFIER_KEY = 'oidc_code_verifier';
const STATE_KEY = 'oidc_state';

function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return withoutTrailing(btoa(binary).replace(/\+/g, '-').replace(/\//g, '_'), '=');
}

function randomString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/**
 * The browser's own window, typed the way `services/api.ts` types it.
 *
 * The root `tsc` covers this file with the Node lib rather than DOM (a `lib` is
 * program-wide, so `test/ui` is a separate project for the same reason —
 * AGENTS.md). `api.ts` reaches for `location` through exactly this cast; one
 * idiom rather than two.
 */
const browser = globalThis as unknown as {
  location: { origin: string; assign: (url: string) => void };
};

/** Where the issuer sends the browser back. Registered by `setup-zitadel.sh`. */
export function redirectUri(): string {
  return `${browser.location.origin}/auth/callback`;
}

/**
 * Asking the issuer to open registration rather than sign-in (0095 T6).
 *
 * All three are standard and none names a provider, so the issuer stays
 * replaceable (ADR-0042): `prompt=create` (Initiating User Registration via
 * OpenID Connect 1.0), `login_hint` (OIDC Core §3.1.2.1) and `ui_locales`
 * (the same section). An issuer that ignores one gives today's page: its own
 * sign-in, an empty address field, or the browser's language.
 */
export interface SignInOptions {
  /** Open the issuer's registration form (`prompt=create`). */
  readonly create?: boolean;
  /** The address to fill in (`login_hint`). Blank is not sent. */
  readonly loginHint?: string;
  /** The language to show it in (`ui_locales`). */
  readonly uiLocales?: string;
}

/**
 * The tab's own storage, for the two values below. A browser told to keep
 * nothing for this site throws at the first touch, with a sentence of its own
 * in its own language, and no sign-in can be completed there: the API's cookie
 * is refused with it. So the page says what to allow (2026-12-23).
 */
function inTheTab<T>(touch: (storage: Storage) => T): T {
  try {
    return touch(sessionStorage);
  } catch {
    throw new Error(tActive('login.oidc.nothingKept'));
  }
}

/**
 * Begin sign-in: mint a verifier, remember it, and leave for the issuer.
 *
 * The verifier and state live in `sessionStorage`, not `localStorage`, and that
 * is deliberate — they are good for one exchange in one tab, and a value that
 * outlives the flow is a value that can be replayed against a later one.
 *
 * `config` defaults to the build's, which is what every caller uses; it is an
 * argument at all so this flow can be exercised against a configuration without
 * a build (see `configFrom`).
 *
 * `options` only ever ADD parameters, and only the grant link's "Create your
 * account" passes any: plain "Sign in" sends exactly the seven it always sent.
 */
export async function beginSignIn(
  config: OidcConfig | null = oidcConfig(),
  options: SignInOptions = {},
): Promise<void> {
  if (!config) throw new Error(tActive('login.providerNotBuilt'));

  const { authorization_endpoint } = await discover(config.issuer);
  const verifier = randomString();
  const state = randomString(16);
  inTheTab((tab) => {
    tab.setItem(VERIFIER_KEY, verifier);
    tab.setItem(STATE_KEY, state);
  });

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: 'openid profile email',
    state,
    code_challenge: await challengeFor(verifier),
    code_challenge_method: 'S256',
  });
  if (options.create) params.set('prompt', 'create');
  const hint = options.loginHint?.trim();
  if (hint) params.set('login_hint', hint);
  if (options.uiLocales) params.set('ui_locales', options.uiLocales);
  browser.location.assign(`${authorization_endpoint}?${params.toString()}`);
}

/**
 * Leave for the sign-out address, which ends the ISSUER'S session too: the
 * API answers it with a redirect to the issuer's end-session address. A
 * function of its own so the sign-out's tests can see it called: a browser's
 * `location` cannot be replaced.
 *
 * ## The defect this exists for
 *
 * "Sign out" cleared `localStorage` and the store and sent the browser to
 * `/login`, which ends the APP's session and nothing else. The issuer's own
 * cookie survived, so pressing "Sign in" completed the whole
 * authorization-code round trip without a single prompt and put the same person
 * straight back in. The owner found it on 2026-09-01, one press after signing
 * out: *"pressing sign in then didn't ask me anything again, it just rolled
 * through, without any new signin, why not ask again?"*
 *
 * It reads like a cosmetic annoyance and it is not one. On a borrowed laptop or
 * a shared desk, "sign out" that leaves the issuer signed in means the next
 * person to press "Sign in" is in your account, having proved nothing. The word
 * on the button is a promise about the whole session, not about this tab's copy
 * of a token.
 *
 * ## Who builds the address (workplan 0158 T2)
 *
 * RP-initiated logout (OIDC RP-Initiated Logout 1.0): the issuer publishes
 * `end_session_endpoint` in its discovery document, and a browser sent there
 * with `id_token_hint` ends the session and returns to
 * `post_logout_redirect_uri`. This page built that address from the ID token
 * it kept. It keeps none now: the sign-in is a cookie no script can read, so
 * the browser leaves for `GET /api/session/end` (`apps/api/src/routes/session.ts`),
 * which expires the cookie and answers `303` to the address, built from the
 * token the cookie held and with the redirect the issuer has registered
 * (`${WEB_URL}/login`, which `setup-zitadel.sh` writes), or to the sign-in page
 * where there is no address to build. Never as an answer a script reads: the
 * address carries the token.
 */
export function leaveForIssuer(url: string): void {
  browser.location.assign(url);
}

/**
 * Finish sign-in: check the state, exchange the code, return the ID token.
 *
 * **THE ID TOKEN, NOT THE ACCESS TOKEN, AND THAT IS NOT A SLIP.** The API needs
 * `email` — narrowed to `sub` + `email` and nothing else by ADR-0042, because
 * invitations are addressed to an email address and a first-time signer-in has
 * no database row to look one up in. Zitadel puts user info claims in the ID
 * token and NOT in the access token: with `idTokenUserinfoAssertion` on, the ID
 * token carries `email`, `email_verified`, `name` and the rest, and the JWT
 * access token carries `iss/sub/aud/exp/iat/nbf/client_id/jti` with the flag on
 * or off. Measured on a live instance, both ways.
 *
 * Sending the access token instead is what the code used to do, and the API
 * refused every request with "Missing required claims in token payload" — a
 * sign-in that completes and then cannot be used.
 *
 * It is a legitimate bearer here rather than a shortcut: the ID token's audience
 * is `[client id, PROJECT id]`, and `JWT_AUDIENCE` is that project id, so the
 * API validates issuer, audience, signature and expiry exactly as it would for
 * an access token. It is not a token borrowed from a different audience.
 *
 * **The state check is the CSRF defence** and comes first: without it, an
 * attacker can hand somebody a callback URL carrying a code from the attacker's
 * own session, and the victim ends up signed in as them. A mismatch is a
 * refusal, never a retry. First means before the service's own refusal too
 * (2026-12-23): until the state is this tab's, nothing in the address is an
 * answer to anything.
 *
 * **A refusal is said in the reader's words** (2026-12-23), as every other
 * failure here is. The service's own, `access_denied` or an English sentence,
 * go to the console, for whoever is asked what happened.
 *
 * The verifier is consumed either way — a failed exchange must not leave one
 * behind for a second attempt to reuse.
 */
export async function completeSignIn(
  search: string,
  config: OidcConfig | null = oidcConfig(),
): Promise<string> {
  if (!config) throw new Error(tActive('login.providerNotBuilt'));

  const params = new URLSearchParams(search);
  const { verifier, expectedState } = inTheTab((tab) => {
    const kept = { verifier: tab.getItem(VERIFIER_KEY), expectedState: tab.getItem(STATE_KEY) };
    tab.removeItem(VERIFIER_KEY);
    tab.removeItem(STATE_KEY);
    return kept;
  });

  const state = params.get('state');
  if (!expectedState || state !== expectedState) throw new Error(tActive('login.oidc.otherTab'));

  const error = params.get('error');
  if (error) throw signInFailure('login.oidc.notCompleted', `it answered ${itsOwnWords(error, params.get('error_description'))}`);

  const code = params.get('code');
  if (!code) throw signInFailure('login.oidc.notCompleted', 'it sent the browser back with no authorization code');
  if (!verifier) throw new Error(tActive('login.oidc.otherTab'));

  const { token_endpoint } = await discover(config.issuer);
  const response = await ask(token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(),
      client_id: config.clientId,
      code_verifier: verifier,
    }).toString(),
  });

  const body = (await response.json().catch(() => ({}))) as {
    id_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!response.ok || !body.id_token) {
    const words = body.error ? `: ${itsOwnWords(body.error, body.error_description)}` : '';
    throw signInFailure('login.oidc.notCompleted', `${token_endpoint} refused the exchange (${response.status})${words}`);
  }
  return body.id_token;
}
