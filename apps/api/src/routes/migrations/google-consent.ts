// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The authorization-code flow, against the customer's own client
 * (workplan 0089 T1).
 *
 * Ownpace has only ever CONSUMED a refresh token; the manual sent operators
 * to Google's OAuth Playground to mint one by hand. Nothing forced that:
 * this module runs the round-trip itself, with no change to custody — same
 * client id, same secret, same token, three fewer manual steps and no
 * developer tool.
 *
 * Constraints, all load-bearing (the workplan's own list):
 *
 *  - **`state` is a signature, not a nonce in a map.** The callback is a
 *    public endpoint; anything that trusts an unauthenticated parameter is
 *    a hijack. Here `state` is an unguessable id PLUS an HMAC over it with
 *    a process-lifetime key, single-use (taken from the store exactly once)
 *    and expiring (ten minutes). A restart forgets in-flight consents —
 *    the person clicks the button again; nothing durable is lost.
 *  - **The `clientSecret` is never in a URL, a redirect or a log.** It
 *    travels in the authenticated authorize POST, waits in process memory
 *    keyed by the state, and leaves only in the token-exchange POST body.
 *    Nothing here logs it, and nothing writes it anywhere at rest — the
 *    stored credential remains the one the CREATE path encrypts, exactly
 *    as a pasted token's (ADR-0037: one credential store, no special case).
 *  - **`access_type=offline` and `prompt=consent` cannot be forgotten** —
 *    without them Google answers with an access token that dies in an hour
 *    and no refresh token; they are written once, here, and pinned.
 *  - **The granted scope is reported, not assumed.** Google may grant less
 *    than asked; the exchange refuses with the difference NAMED rather
 *    than handing over a token that fails later at a confusing place.
 */

import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  GOOGLE_SCOPES_READ_ONLY_AT_GOOGLE,
  domainsToScopes,
  grantSatisfiesAskedScope,
  type GoogleGrantDomain,
} from '@openmig/orchestration/account-qualification';
import { CONSENT_STATE_TTL_MS, EXCHANGE_FOR_THE_LINK_HOLDER, // In the shared package since 0163 T4: the web app follows the consent
  // address only on this endpoint's host, so both read the one constant.
  GOOGLE_AUTH_ENDPOINT,
  localeOf,
  type Bilingual,
  type RecordedPermission,
  type RefusalLocale,
  type Register,
  withoutTrailing,
} from '@openmig/shared';
import { handBackScript } from './hand-back-script.ts';
import type { ProgressPageUrl } from './progress-page-url.ts';
import { SIGNED_IN_ACCOUNT_SCOPES, accountInIdToken } from './signed-in-account.ts';
import type { OwnAccount, OwnSignIn } from './own-sign-in.ts';
import { flooredFetch } from '@openmig/shared/tls-floor';

export const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

export type GoogleConsentSourceType =
  | 'gmail'
  | 'google-calendar'
  | 'google-contacts'
  | 'google-drive';

/** Which of the four faces each Google source type is. */
export const GOOGLE_SOURCE_DOMAIN: Readonly<
  Record<GoogleConsentSourceType, GoogleGrantDomain>
> = {
  gmail: 'mail',
  'google-calendar': 'calendar',
  'google-contacts': 'contact',
  'google-drive': 'file',
};

/**
 * One product, one scope — least privilege is structural here because the
 * SOURCE TYPE is the choice: nothing can widen a gmail consent into Drive.
 *
 * DERIVED, not written out (workplan 0106 T1b). Until 2026-08-27 these four
 * values were a literal table here and a second literal table in
 * `account-qualification.ts`, which reads the same four scopes back out of a
 * token response. Two copies of a scope list is the drift nobody notices:
 * they disagree only in the case where the product asks for one scope and
 * then judges the resulting grant against another, and the symptom is a
 * connection that consents successfully and qualifies as `no`.
 *
 * `domainsToScopes` is now the single authority, and it can only ever return
 * the narrow scope of each domain — see its own doc comment for why the ask
 * and the broader accepted scopes are separate fields rather than one list.
 */
export const GOOGLE_SOURCE_SCOPES: Readonly<Record<GoogleConsentSourceType, string>> = {
  gmail: domainsToScopes(['mail'])[0]!,
  'google-calendar': domainsToScopes(['calendar'])[0]!,
  'google-contacts': domainsToScopes(['contact'])[0]!,
  'google-drive': domainsToScopes(['file'])[0]!,
};

interface PendingConsent {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly scope: string;
  readonly redirectUri: string;
  readonly createdAt: number;
  /**
   * Whose consent this is (2026-09-02: Connect with Dropbox). One store holds
   * every in-flight consent, and each provider's callback takes only its own:
   * a state begun at Dropbox presented to Google's callback is "not one the
   * wizard is waiting for", never a code exchanged at the wrong endpoint.
   * Absent means Google, which is every state begun before Dropbox existed.
   */
  readonly provider?: 'google' | 'dropbox' | 'microsoft' | 'cirrux';
  /**
   * WHICH DIRECTORY this consent was begun against (workplan 0114).
   *
   * Microsoft alone needs it: its authorize and token endpoints are
   * tenant-scoped, so the callback must exchange the code at the SAME
   * authority the authorize call used. Carried here rather than recomputed at
   * the callback because the deployment's `MICROSOFT_OAUTH_TENANT` could
   * change between the two halves, and a code exchanged at a different
   * authority fails with a message about the application not being found —
   * which reads like a typo and is not one.
   */
  readonly tenant?: string;
  /**
   * Present when the consent was begun by a LINK holder rather than by the
   * owner in the wizard (workplan 0108 T4). It is what the callback branches
   * on, and the branch decides who may see the token: in the owner's flow the
   * answer is the owner, and in this one it is **nobody**.
   *
   * Carried on the pending state rather than passed back through the redirect,
   * because everything in a redirect is the browser's to change. The state id
   * is signed and single-use; what it points at here is the server's own
   * record of which mapping this consent was started for.
   */
  readonly link?: {
    readonly linkId: string;
    readonly mappingId: string;
    readonly tenantId: string;
  };
  /**
   * Present instead of `link` when a PERSON'S link began it (ADR-0035,
   * amended 2026-09-29; workplan 0153 T5 (b)): the account the page named and
   * the migrations it listed under it, recorded here when the button was
   * pressed, so the ending grants exactly those and binds the sign-in to that
   * account. Kept on the server for `link`'s reason.
   */
  readonly personLink?: {
    readonly linkId: string;
    readonly tenantId: string;
    readonly personId: string;
    readonly account: string;
    readonly mappingIds: readonly string[];
    /**
     * The person's grant page, to go back to when it has more accounts to
     * connect (the owner's decisions of 2026-11-26): the address the
     * authorize call came from, kept here for `link`'s reason. Absent when
     * the deployment names no web address.
     */
    readonly backUrl?: string;
    /**
     * How the person's pages speak to them (workplan 0176 T7, §11), read when
     * the button was pressed: the ending, and every refusal after the
     * sign-in, say their Dutch with *je* for `informal`. Kept here for
     * `link`'s reason. Absent is *u*, as every state begun before it.
     */
    readonly register?: Register;
  };
  /**
   * Whose account a MEMBER'S OWN consent is for (2026-12-23): the address the
   * page named, or for *Reconnect* the saved account's own. The ending
   * compares the account that signed in with it (`own-sign-in.ts`). Kept here
   * for `link`'s reason: what the browser comes back with is the browser's to
   * change. Absent on a link's consent, which names its account itself.
   */
  readonly own?: OwnAccount;
  /**
   * The language the page that began this consent was in (workplan 0145 T6),
   * so the ending is rendered in it. Beside `link`, and for the same reason:
   * the authorize call names it, the server keeps it here, and it never
   * travels through the redirect, where it would be the browser's to change.
   * Absent is English, like anything the authorize call did not say as `nl`.
   */
  readonly locale?: ConsentLocale;
  /**
   * Connect Cirrux Drive (workplan 0160 T5; ADR-0052): the PKCE verifier and
   * the ACCOUNT the grant is for, kept here for `link`'s reason. Cirrux's
   * client is public, so the verifier is what proves the code is ours; and the
   * callback stores the grant on this account itself, so the account is named
   * by the authenticated authorize call, never by the redirect.
   */
  readonly cirrux?: {
    readonly verifier: string;
    readonly tenantId: string;
    readonly connectionId: string;
    readonly actor: string;
    /**
     * The card's ref, when a person's link began it (`personLink` beside
     * it; workplan 0174 §4.4, T5): what a refusal's audit row names.
     */
    readonly ref?: string;
  };
}

/** The two languages an ending is written in (ADR-0013). */
export type ConsentLocale = RefusalLocale;

// One number with the web app, which takes a blocked window's link away at
// the same age (`@openmig/shared`'s `consent-state.ts`, workplan 0145 T5).
export { CONSENT_STATE_TTL_MS };

/**
 * The in-flight consents, in process memory and nowhere else. `begin`
 * stores one and returns the signed state; `take` verifies and REMOVES it
 * — a second take of the same state finds nothing, which is the single-use
 * rule enforced by shape rather than by a flag somebody could forget.
 */
export class ConsentFlowStore {
  private readonly key = randomBytes(32);
  private readonly pending = new Map<string, PendingConsent>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  begin(consent: Omit<PendingConsent, 'createdAt'>): string {
    this.sweep();
    const id = randomUUID();
    this.pending.set(id, { ...consent, createdAt: this.now() });
    return `${id}.${this.sign(id)}`;
  }

  take(state: string): PendingConsent | undefined {
    const dot = state.indexOf('.');
    if (dot <= 0) return undefined;
    const id = state.slice(0, dot);
    const sig = state.slice(dot + 1);
    const expected = this.sign(id);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return undefined;
    const found = this.pending.get(id);
    this.pending.delete(id);
    if (!found) return undefined;
    if (this.now() - found.createdAt > CONSENT_STATE_TTL_MS) return undefined;
    return found;
  }

  private sign(id: string): string {
    return createHmac('sha256', this.key).update(id).digest('base64url');
  }

  private sweep(): void {
    for (const [id, p] of this.pending) {
      if (this.now() - p.createdAt > CONSENT_STATE_TTL_MS) this.pending.delete(id);
    }
  }
}

/**
 * Google forbids a raw-IP redirect URI — except loopback, which it permits
 * over plain http (the browser is where the redirect lives; Google never
 * connects to it). An appliance browsed at a bare address therefore cannot
 * be an OAuth redirect target, and the honest place to say so is HERE,
 * with the two supported shapes named, rather than at Google's screen with
 * a bare invalid_request (workplan 0089 T6). Null = nothing stands in the
 * way.
 */
export function rawIpCallbackRefusal(redirectUri: string): string | null {
  let host: string;
  try {
    host = new URL(redirectUri).hostname;
  } catch {
    return `The callback address derived for this API is not a valid URL: ${redirectUri}.`;
  }
  const bare = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  const isLoopback = bare === 'localhost' || bare === '::1' || /^127\./.test(bare);
  if (isLoopback) return null;
  const isV4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(bare);
  const isV6 = bare.includes(':');
  if (!isV4 && !isV6) return null;
  return (
    `Google does not accept a raw IP address as an OAuth redirect URI, and this API's ` +
    `callback would be ${redirectUri}. Two supported ways out: forward a local port to this ` +
    `box and register http://localhost:<port>/api/migrations/google/callback (Google permits ` +
    `loopback over plain http — it only redirects the browser, which is where the forward ` +
    `lives), or give this box a hostname under a domain you own and register the callback ` +
    `under that name (a private address in public DNS is allowed; Google's objection is to ` +
    `the IP literal, not the network). Until then, the paste-a-token path keeps working.`
  );
}

/**
 * A callback this deployment cannot actually be reached at.
 *
 * ## The failure this exists for, and why the raw-IP refusal beside it missed
 *
 * `rawIpCallbackRefusal` returns null for loopback, correctly: Google permits a
 * loopback redirect over plain http, and on a laptop the whole flow works. What
 * it cannot see is the case where loopback is right for the SHAPE and wrong for
 * the DEPLOYMENT.
 *
 * On 2026-09-01 the owner pressed Connect with Google on a stack served at
 * `https://app.ota.ownpace.eu`, with `API_URL` still at the example's
 * `http://localhost:3001`. The consent asked Google to redirect to
 * `http://localhost:3001/api/migrations/google/callback`. Google answered
 * *"Toegang geblokkeerd: het verzoek van deze app is ongeldig — Fout 400:
 * redirect_uri_mismatch"*, and the correct address was never on screen — it
 * was in the route's own response, which the wizard discarded.
 *
 * Registering that loopback URI at Google would not have fixed it either. The
 * redirect is followed by the PERSON'S BROWSER, so it would send them to port
 * 3001 of whatever machine they are sitting at, which is not this deployment.
 *
 * ## What makes it checkable rather than a guess
 *
 * `WEB_URL` is the address the deployment is browsed at, and every managed
 * stack has one — `managed.yml` requires it and the sign-in flow is built from
 * it. If the app is served at a real name and the API's callback derives to
 * loopback, the two cannot both be right, and the disagreement is decidable
 * here rather than at Google's screen.
 *
 * Both loopback (a developer on a laptop) is fine and returns null. So is both
 * public. Only the split is refused, and the refusal names the exact string to
 * register — the thing the owner spent an evening not being told.
 */
export function unreachableCallbackRefusal(
  redirectUri: string,
  webUrl: string | undefined,
): string | null {
  const hostOf = (raw: string | undefined): string | null => {
    if (!raw) return null;
    try {
      const host = new URL(raw).hostname;
      return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
    } catch {
      return null;
    }
  };
  const loopback = (host: string | null): boolean =>
    host !== null && (host === 'localhost' || host === '::1' || /^127\./.test(host));

  const callbackHost = hostOf(redirectUri);
  const webHost = hostOf(webUrl);
  // No WEB_URL to compare against is not a finding: an appliance or a bare
  // dev run has nothing to disagree with, and inventing a complaint from one
  // value is how a guard starts refusing correct configurations.
  if (webHost === null || !webUrl || !loopback(callbackHost) || loopback(webHost)) return null;
  const app = withoutTrailing(webUrl, '/');

  return (
    `This deployment is served at ${app}, but the address it asked Google to redirect ` +
    `back to is ${redirectUri} — a loopback address, which is this API's default and not ` +
    "where anybody can reach it. Google answers that with `redirect_uri_mismatch`, and " +
    'registering the loopback address instead would not help: the redirect is followed by ' +
    "the person's own browser, so it would send them to their own machine.\n\n" +
    'Set `API_URL` in `deploy/compose/.env` to the address this API is reached at from ' +
    'outside — with the default `VITE_API_URL=/api` that is the same origin as the app ' +
    `(${app}) — then restart the API and register exactly:\n\n` +
    `  ${app}/api/migrations/google/callback\n\n` +
    "in your Google client's Authorised redirect URIs."
  );
}

/** Google's consent URL, with the two parameters that must never be forgotten. */
export function consentUrl(p: {
  clientId: string;
  scope: string;
  redirectUri: string;
  state: string;
  /**
   * The account Google should offer first (0108 T8 (b)): the named account, a
   * grant link's or a member's own form's, so the person is not asked to pick
   * it out of every account their browser knows. A convenience only; what
   * binds the grant is the check at the callback (`signed-in-account.ts`).
   */
  loginHint?: string;
}): string {
  const q = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    response_type: 'code',
    scope: p.scope,
    // Without offline access Google returns an access token only, which
    // expires in an hour and cannot be renewed; without prompt=consent a
    // repeat consent may come back without a refresh token at all.
    access_type: 'offline',
    prompt: 'consent',
    // INCREMENTAL CONSENT, and it is not optional once the ask is narrow
    // (workplan 0106 T1b). Google replaces a grant with exactly what the
    // latest consent asked for. So a person who has consented to mail and
    // then consents to calendar would, without this, be left with calendar
    // ONLY — their working mail connection silently losing its scope at the
    // moment they added a second domain. Asking narrowly is only safe
    // alongside asking additively; the two belong in one change.
    //
    // The resulting token may therefore carry MORE than this request named.
    // That is over-RECEIVING, which is fine and is reported: the 0106 T1a
    // re-measure reads what the grant actually carries. Over-ASKING is the
    // thing least privilege forbids, and `domainsToScopes` is what prevents
    // it.
    //
    // THIS REACHES THE GRANT-LINK FLOW TOO (0108 T4), which builds its URL
    // through this same function, and that is deliberate rather than
    // inherited. A migrator who has already consented to the owner's client
    // for one domain will, on a second link for another domain, hand back a
    // token carrying both — where without this the second link would strip
    // the first, stopping a migration that was running, silently, for a
    // reason nobody could see from either screen. The widening is bounded to
    // scopes that PERSON already granted to that SAME client, so it grants no
    // access that did not already exist; what it changes is that one stored
    // credential can now exercise it. That trade is worth making in the
    // direction of not breaking a live migration.
    include_granted_scopes: 'true',
    state: p.state,
  });
  if (p.loginHint) q.set('login_hint', p.loginHint);
  return `${GOOGLE_AUTH_ENDPOINT}?${q.toString()}`;
}

export type ExchangeResult =
  | {
      readonly ok: true;
      readonly refreshToken: string;
      readonly grantedScopes: ReadonlyArray<string>;
      /**
       * The account that signed in, as Google's ID token vouches for it, or
       * null when Google vouches for none. A grant link's ending refuses
       * without one (0108 T8 (b)); a member's own asks the person
       * (`own-sign-in.ts`, since 2026-12-23).
       */
      readonly signedInAs: string | null;
    }
  | { readonly ok: false; readonly code: ExchangeRefusalCode; readonly reason: string };

/**
 * Which way the code exchange failed, beside the detail for the log.
 *
 * The `reason` is the server log's: it quotes Google's own answer and names
 * the client, the redirect URI and the scopes, which is what somebody looking
 * into it needs. Nobody reads it on a page any more. A person on a grant link
 * holds none of that, so their page is worded from the code
 * (`EXCHANGE_FOR_THE_LINK_HOLDER`), and since the owner's review of
 * 2026-10-14 so is the owner's own ending (`EXCHANGE_FOR_THE_OWNER`): a tester
 * read Google's raw answer and a sentence about OAuth clients there.
 */
export type ExchangeRefusalCode =
  | 'unreachable'
  | 'refused'
  | 'code_rejected'
  | 'scope_missing'
  | 'no_refresh_token';

/**
 * What the owner reads when Connect with Google's code exchange failed, in
 * both languages (the owner, 2026-10-14). Where the link holder's sentence is
 * true of the owner too it is that sentence, word for word; where it sends
 * somebody back to a link or to "the person who sent you the link", the
 * owner's own says what the owner can do instead. Typed by the exchange's
 * codes, so a new code is a compile error until it has both halves here.
 * Google's raw answer stays in the log (`google-oauth-routes.ts`).
 */
export const EXCHANGE_FOR_THE_OWNER: Readonly<Record<ExchangeRefusalCode, Bilingual>> = {
  unreachable: EXCHANGE_FOR_THE_LINK_HOLDER.unreachable,
  code_rejected: EXCHANGE_FOR_THE_LINK_HOLDER.code_rejected,
  refused: {
    en:
      'Google turned down the app this sign-in went through, so nothing was stored. If you ' +
      'filled in your own oauth-app, check that its Client ID and client secret belong to the ' +
      'same app, and that the redirect address shown under the button is registered on it. If ' +
      'you did not, this is on our side: please contact us.',
    nl:
      'Google heeft de app geweigerd waarlangs deze aanmelding liep, dus er is niets ' +
      'opgeslagen. Als u een eigen oauth-app hebt ingevuld: controleer of de Client-ID en het ' +
      'clientsecret bij dezelfde app horen, en of het redirect-adres onder de knop daar is ' +
      'geregistreerd. Zo niet, dan ligt het aan ons: neem contact met ons op.',
  },
  scope_missing: {
    en:
      'Some of the permissions Ownpace asks for were left unticked at Google, so nothing was ' +
      'stored. Press Connect with Google again and leave every one of them ticked.',
    nl:
      'Bij Google zijn enkele toestemmingen die Ownpace vraagt niet aangevinkt, dus er is ' +
      'niets opgeslagen. Druk opnieuw op Verbinden met Google en laat ze allemaal aangevinkt.',
  },
  no_refresh_token: {
    en:
      'Google would not give lasting access to this account, which usually means its ' +
      'administrator does not allow it. Ask the administrator to allow it, or connect an ' +
      'account that does.',
    nl:
      'Google wilde geen blijvende toegang tot dit account geven. Meestal staat de beheerder ' +
      'van het account dat niet toe. Vraag de beheerder het toe te staan, of verbind een ' +
      'account waarvoor het wel mag.',
  },
};

/** Google's `error` field from a token endpoint body, when there is one. */
function googleErrorCode(body: string): string | undefined {
  try {
    const parsed = JSON.parse(body) as { error?: unknown };
    return typeof parsed.error === 'string' ? parsed.error : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Which of the asked scopes the granted set does NOT satisfy. A broader scope
 * satisfies a read-only ask, Drive's and Tasks' alike (a superset grant is
 * reported, never refused — over-ASKING is what least privilege forbids, not
 * over-receiving what Google chose to enumerate).
 *
 * AN ASK IS ONE OR MORE SCOPES, space-separated — one per domain ticked
 * (0106 T1b) — and each is judged on its own. On 2026-09-02 the owner ticked
 * all four, Google granted all four, and the previous check called the whole
 * ask "missing": it looked for the space-joined string as if it were one
 * scope, which no grant can ever contain. A single-scope ask is the
 * one-element case of this, not a separate rule.
 *
 * THE TWO THAT SAY WHO SIGNED IN ARE NOT JUDGED HERE (0108 T8 (b)). Every
 * consent also asks for `openid` and the basic email scope, and their proof is
 * the ID token itself, which the ending reads. Judging them a second time, by
 * how Google happens to enumerate them, would only add a way for a good grant
 * to be refused.
 */
export function unsatisfiedScopes(asked: string, granted: ReadonlyArray<string>): string[] {
  // Read off the scope table (`grantSatisfiesAskedScope`) since 2026-09-23,
  // when Tasks brought a second broader scope: Drive's pair was written out
  // here, and a second copy of the table is where the two would drift.
  return asked
    .split(/\s+/)
    .filter((scope) => scope.length > 0)
    .filter((scope) => !SIGNED_IN_ACCOUNT_SCOPES.includes(scope))
    .filter((scope) => !grantSatisfiesAskedScope(scope, granted));
}

/**
 * Whether Google itself holds these scopes to READING (workplan 0144 T3 (c)):
 * every data scope among them is on `GOOGLE_SCOPES_READ_ONLY_AT_GOOGLE`. The
 * two that say who signed in are left out, as `unsatisfiedScopes` leaves them
 * out: they are asked of every consent and are not data. No data scope at
 * all is not read-only, because there is then nothing to call it.
 *
 * One judge for the ask and for the grant: `grantLinkAsk` puts it to the
 * scopes a link ASKS for, and the link's ending to the scopes Google RECORDED
 * (`recordedPermission`).
 */
export function heldToReadingByGoogle(scopes: string | ReadonlyArray<string>): boolean {
  const data = (typeof scopes === 'string' ? scopes.split(/\s+/) : scopes)
    .filter((scope) => scope.length > 0)
    .filter((scope) => !SIGNED_IN_ACCOUNT_SCOPES.includes(scope));
  return data.length > 0 && data.every((scope) => GOOGLE_SCOPES_READ_ONLY_AT_GOOGLE.includes(scope));
}

/**
 * What the permission Google RECORDED allows, as the link holder's ending
 * says it (workplan 0144 T3 (c)).
 *
 * - `read-only`: every data scope Google recorded is one it holds to reading.
 * - `allows-changes`: the link itself asked for a scope that also allows
 *   changes (mail, calendars, contacts), and the page before the button said so.
 * - `widened`: the link asked only for scopes Google holds to reading, and
 *   Google's answer carries one that is not. `consentUrl` asks with
 *   `include_granted_scopes`, so the answer also carries every permission this
 *   account already gave the same application, and on the managed edition
 *   every organisation's links run on that one application. The page before
 *   the button said *"Read-only"*, which was true of the ask, and the ending is
 *   the first moment anybody can know it is not true of the grant.
 *
 * The type is `@openmig/shared`'s since workplan 0189 T15: the grant keeps
 * the word (ledger 0080), and the person's own page reads it back.
 */
export type { RecordedPermission };

export function recordedPermission(asked: string, granted: ReadonlyArray<string>): RecordedPermission {
  if (heldToReadingByGoogle(granted)) return 'read-only';
  return heldToReadingByGoogle(asked) ? 'widened' : 'allows-changes';
}

/**
 * Exchange the authorization code for tokens. The secret appears in the
 * POST body and nowhere else; the answer's `scope` field is the grant
 * ENUMERATED, so a narrower grant refuses with the difference named.
 */
export async function exchangeCode(
  p: {
    code: string;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    askedScope: string;
  },
  fetchImpl: typeof fetch = flooredFetch,
): Promise<ExchangeResult> {
  let res: Response;
  try {
    res = await fetchImpl(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: p.code,
        client_id: p.clientId,
        client_secret: p.clientSecret,
        redirect_uri: p.redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });
  } catch (err) {
    return {
      ok: false,
      code: 'unreachable',
      reason: `Google's token endpoint could not be reached: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  if (!res.ok) {
    // Google's error body is safe to quote (it never echoes the secret);
    // its `error` field is the actionable part.
    const body = await res.text().catch(() => '(no body)');
    return {
      ok: false,
      // `invalid_grant` is about the CODE, not the client: it expired, it was
      // sent twice, or it came back to another redirect URI. The first two are
      // a person's to retry, so it is told apart from a client Google will not
      // deal with, which nobody on a grant link can fix.
      code: googleErrorCode(body) === 'invalid_grant' ? 'code_rejected' : 'refused',
      reason:
        `Google refused the code exchange (HTTP ${res.status}): ${body.slice(0, 300)}. ` +
        'Check that the Client ID and client secret belong to the same OAuth client the ' +
        'consent screen used, and that this exact redirect URI is registered on it.',
    };
  }
  const json = (await res.json().catch(() => ({}))) as {
    refresh_token?: string;
    scope?: string;
    id_token?: unknown;
  };
  const granted = (json.scope ?? '').split(' ').filter((s) => s.length > 0);
  const missing = unsatisfiedScopes(p.askedScope, granted);
  if (missing.length > 0) {
    return {
      ok: false,
      code: 'scope_missing',
      reason:
        `Google granted less than was asked: the consent is missing ${missing.join(' ')}. ` +
        `Granted: ${granted.length > 0 ? granted.join(', ') : '(nothing enumerated)'}. ` +
        'Asking is granting — run Connect with Google again and leave every requested ' +
        'permission ticked, rather than storing a token that would fail later.',
    };
  }
  if (!json.refresh_token) {
    return {
      ok: false,
      code: 'no_refresh_token',
      reason:
        'Google answered without a refresh token. access_type=offline and prompt=consent ' +
        'were both sent, so this usually means a Workspace policy blocks offline access ' +
        'for this account — ask the administrator, or mint the token under an account ' +
        'the policy permits.',
    };
  }
  return {
    ok: true,
    refreshToken: json.refresh_token,
    grantedScopes: granted,
    signedInAs: accountInIdToken(json.id_token, p.clientId),
  };
}

/**
 * HTML-escape, safe in a text node and inside a quoted attribute (`"…"` or
 * `'…'`): both quotes are escaped as well as `&`, `<` and `>`.
 */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PAGE_STYLE =
  'font-family: system-ui, sans-serif; max-width: 34rem; margin: 4rem auto; line-height: 1.5;';

/**
 * A whole document around a callback page's body. A bare `<main>` fragment has
 * no viewport, so a phone lays it out about 980px wide and shrinks it to fit:
 * the person who has just consented on a phone reads the ending, and the
 * progress link they are told to keep, at a fraction of its size. It also had
 * no doctype (quirks mode), no `lang` and no title. `callbackPageHeaders`
 * hashes `<script>` bodies only, so nothing here changes the page's policy.
 * `lang` is the language the ending is written in (workplan 0145 T6), so a
 * screen reader reads a Dutch ending with a Dutch voice.
 */
function shell(body: string, lang: ConsentLocale): string {
  return (
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8" />` +
    '<meta name="viewport" content="width=device-width, initial-scale=1" />' +
    `<title>Ownpace</title></head><body>${body}</body></html>`
  );
}

/** Each provider as its button names it: *Connect with Google* / *Verbinden met Google*. */
export const PROVIDER_NAME: Readonly<Record<'google' | 'dropbox' | 'microsoft', string>> = {
  google: 'Google',
  dropbox: 'Dropbox',
  microsoft: 'Microsoft',
};

/**
 * The owner's ending, in both languages (workplan 0145 T6). Beside each other
 * and typed by locale, so a sentence added to one language and not the other
 * is a compile error. The owner reads the Dutch before it ships (0144 D1).
 *
 * IN WORDS A SCREEN STILL USES (workplan 0189 T4, F9). It said *consent
 * received* and *back to the wizard*. A person signed in, and no screen has
 * been called a wizard since plan 0153 retired it: the page behind this window
 * is *the tab you came from*. After a no it now says what happened, that
 * nothing was saved, and the button to press there. The page behind is told
 * nothing, because a refusal's page carries no script (`callbackPageHeaders`).
 * It says the same once this window is closed, which it sees for itself
 * (workplan 0189 T11, `apps/web/src/components/ProviderConsent.tsx`).
 *
 * NOT AFTER A SIGN-IN NOBODY IS WAITING FOR (`CONSENT_NOT_AWAITED`). That
 * state may have been used already: somebody who pulls the page down to
 * refresh it after *it worked* lands here, and their sign-in was stored. It
 * may also be a relative's, on a link, who has no button of that name. So that
 * page says neither that nothing was saved nor which button to press.
 */
const OWNER_ENDING: Readonly<
  Record<
    ConsentLocale,
    {
      readonly failed: string;
      readonly closeAndRetry: (provider: string) => string;
      /** The heading and the last words for a sign-in nobody is waiting for (`CONSENT_NOT_AWAITED`). */
      readonly notAwaited: string;
      readonly notAwaitedThen: string;
      readonly received: string;
      readonly handingBack: string;
      readonly noOpener: (provider: string) => string;
      readonly noWebOrigin: string;
      readonly signedInAs: (account: string) => string;
    }
  >
> = {
  en: {
    failed: 'The sign-in was not finished',
    closeAndRetry: (provider) =>
      'Nothing was saved. You can close this window. ' +
      `To try again, press Connect with ${provider} in the tab you came from.`,
    notAwaited: 'This sign-in can no longer be finished here',
    notAwaitedThen:
      'If you already saw that it worked, it did, and nothing more is needed. ' +
      'If you did not, nothing was saved. Go back to where you started and begin again.',
    received: 'Signed in',
    handingBack: 'You can close this window. Ownpace carries on in the tab you came from.',
    noOpener: (provider) =>
      'This window was not opened by Ownpace, so the result could not be handed back. ' +
      `Close it and press Connect with ${provider} again from the same browser tab.`,
    noWebOrigin:
      'No web address is configured for this API, so the token could not be handed back ' +
      'automatically. Copy the refresh token below into the Refresh token box of the account’s form:',
    signedInAs: (account) => `You signed in as ${account}.`,
  },
  nl: {
    failed: 'De aanmelding is niet afgerond',
    closeAndRetry: (provider) =>
      'Er is niets opgeslagen. U kunt dit venster sluiten. ' +
      `Druk in het tabblad waar u vandaan kwam op Verbinden met ${provider} om het opnieuw te proberen.`,
    notAwaited: 'Deze aanmelding kan hier niet meer worden afgerond',
    notAwaitedThen:
      'Zag u al dat het gelukt was? Dan is het gelukt, en hoeft u niets meer te doen. ' +
      'Zo niet, dan is er niets opgeslagen. Ga terug naar waar u begon en begin opnieuw.',
    received: 'Aangemeld',
    handingBack: 'U kunt dit venster sluiten. Ownpace gaat verder in het tabblad waar u vandaan kwam.',
    noOpener: (provider) =>
      'Dit venster is niet door Ownpace geopend, dus het resultaat kon niet worden ' +
      `teruggegeven. Sluit het en druk opnieuw op Verbinden met ${provider}, in hetzelfde ` +
      'browsertabblad.',
    noWebOrigin:
      'Voor deze API is geen webadres ingesteld, dus het token kon niet automatisch worden ' +
      'teruggegeven. Kopieer het refresh-token hieronder naar het vak Refresh-token van het accountformulier:',
    signedInAs: (account) => `U hebt zich aangemeld als ${account}.`,
  },
};

/**
 * What a provider said on the way back to the owner's callback, inside our
 * frame: `said` (the provider's `error`) and `detail` (its description, when
 * it gave one) stay exactly as the provider wrote them (workplan 0145 T6).
 */
export function providerReported(
  provider: 'google' | 'dropbox' | 'microsoft',
  said: string,
  detail = '',
): Bilingual {
  const name = PROVIDER_NAME[provider];
  const more = detail ? ` ${detail}` : '';
  return {
    en: `${name} reported: ${said}.${more} Nothing was granted and nothing was stored.`,
    nl: `${name} meldde: ${said}.${more} Er is niets toegestaan en niets opgeslagen.`,
  };
}

/** A provider came back to the owner's callback with neither a code nor an error. */
export function noCodeFrom(provider: 'google' | 'dropbox' | 'microsoft'): Bilingual {
  const name = PROVIDER_NAME[provider];
  return {
    en: `${name} sent no authorization code back.`,
    nl: `${name} heeft geen autorisatiecode teruggestuurd.`,
  };
}

/**
 * A CONSENT NOBODY IS WAITING FOR: absent, forged, expired or already used,
 * one sentence for all four (telling them apart would teach a forger which
 * part of the state failed). It said *"This consent link is not one the
 * wizard is waiting for"*, in English only, on all three callbacks; in a
 * tester's words and in both languages since the owner's review of
 * 2026-10-16.
 */
export const CONSENT_NOT_AWAITED: Bilingual = {
  en:
    'This sign-in cannot be finished: it was already used, it was started more than ten ' +
    'minutes ago, or it was not started in Ownpace.',
  nl:
    'Deze aanmelding kan niet worden afgerond: ze is al gebruikt, ze is meer dan tien minuten ' +
    'geleden begonnen, of ze is niet in Ownpace begonnen.',
};

/**
 * The language for a callback page whose consent nobody is waiting for. No
 * pending state says which language the consent began in, so the browser's
 * own does, as it is the app's first choice too (`detectLocale` in the web
 * app reads `navigator.language`, which the browser also sends as
 * `Accept-Language`). Anything but Dutch is English.
 */
export function browserLocale(req: {
  acceptsLanguages(...languages: string[]): string | false;
}): ConsentLocale {
  return req.acceptsLanguages('en', 'nl') === 'nl' ? 'nl' : 'en';
}

/** A refusal the page behind the window says too. */
export interface ForThePage {
  readonly said: Bilingual;
  /**
   * The saved account the window was for (*Reconnect*); absent for a new one.
   * Read by a page that was open before 2026-12-24, which knows its answer by
   * this. A page since then knows it by the press (`state`).
   */
  readonly connectionId?: string | undefined;
}

/**
 * The page the callback renders. On success it hands the token to the
 * window that opened the popup — via postMessage to the WEB origin and
 * ONLY that origin (never `*`: the token must not be readable by whatever
 * else might have opened this URL). Without a configured web origin the
 * page degrades to showing the token for the person to paste — their own
 * token, in their own browser, exactly what the Playground used to show.
 *
 * In the language the consent began in (`locale`, workplan 0145 T6); anything
 * else, or nothing, is English. The `reason` of a refusal arrives already in
 * it: a code exchange's refusal is the owner's sentence for its code
 * (`EXCHANGE_FOR_THE_OWNER`, Dropbox's `said`), and the provider's own answer
 * goes to the log, never to this page (the owner, 2026-10-14).
 *
 * WHOSE SIGN-IN IT IS goes with it (2026-12-23, `own-sign-in.ts`): the message
 * says whether the named account signed in, and only then does the page save
 * it at once. Left out, it reads as nobody having asked, and the page asks the
 * person. A sign-in with another account carries no token at all: the page is
 * told the refusal, in both languages, and the window stays open to be read.
 *
 * WHICH PRESS IT ANSWERS goes with it (`state`, 2026-12-24): the page can have
 * several accounts of one provider open, and two windows at once where the
 * browser opened a second, so an answer that does not say could be taken by
 * the wrong one. It is the state of the address the window was sent to, spent
 * by the time this page is drawn, and told only to the page that had it.
 */
export function consentResultPage(p: {
  webOrigin?: string;
  /** The state this consent was begun with, where one was waited for. */
  state?: string;
  outcome:
    | {
        readonly ok: true;
        readonly refreshToken: string;
        readonly grantedScopes: ReadonlyArray<string>;
        readonly signIn?: OwnSignIn;
        /** As a refusal's (`ForThePage`). */
        readonly connectionId?: string | undefined;
      }
    | {
        readonly ok: false;
        readonly reason: string;
        /** The refusal for the page behind the window, which says it too. */
        readonly toThePage?: ForThePage | undefined;
      };
  /** Whose consent — decides the message type the wizard listens for. Google unless said. */
  provider?: 'google' | 'dropbox' | 'microsoft';
  /** The language the consent began in. English unless it is `nl`. */
  locale?: ConsentLocale;
}): string {
  const lang = localeOf(p.locale);
  const words = OWNER_ENDING[lang];
  const provider = p.provider ?? 'google';
  const type = `ownpace-${provider}-consent`;
  if (!p.outcome.ok) {
    const told = p.outcome.toThePage;
    // Nobody is waiting for this sign-in: it may have worked already, so the
    // page says what holds either way (`OWNER_ENDING`'s header).
    const notAwaited = p.outcome.reason === CONSENT_NOT_AWAITED.en || p.outcome.reason === CONSENT_NOT_AWAITED.nl;
    return shell(
      `<main style="${PAGE_STYLE}"><h1>${notAwaited ? words.notAwaited : words.failed}</h1>` +
        `<p>${esc(p.outcome.reason)}</p>` +
        `<p>${notAwaited ? words.notAwaitedThen : words.closeAndRetry(PROVIDER_NAME[provider])}</p></main>` +
        (told && p.webOrigin
          ? handBackScript(
              { type, state: p.state, connectionId: told.connectionId, refused: { message: told.said.en, messageNl: told.said.nl } },
              p.webOrigin,
            )
          : ''),
      lang,
    );
  }
  const { signIn } = p.outcome;
  const payload = {
    type,
    state: p.state,
    connectionId: p.outcome.connectionId,
    refreshToken: p.outcome.refreshToken,
    grantedScopes: p.outcome.grantedScopes,
    same: signIn?.verdict === 'same',
    signedInAs: signIn?.signedInAs ?? null,
    named: signIn?.named ?? null,
  };
  if (p.webOrigin) {
    return shell(
      `<main style="${PAGE_STYLE}"><h1>${words.received}</h1>` +
        `<p>${words.handingBack}</p></main>` +
        // A window with no page behind it says what happened, and never shows
        // the token: it belongs to the app, not to a screen. The sentence names
        // this provider's own button.
        handBackScript(payload, p.webOrigin, words.noOpener(PROVIDER_NAME[provider])),
      lang,
    );
  }
  return shell(
    `<main style="${PAGE_STYLE}"><h1>${words.received}</h1>` +
      (payload.signedInAs === null ? '' : `<p>${esc(words.signedInAs(payload.signedInAs))}</p>`) +
      `<p>${words.noWebOrigin}</p>` +
      `<p><code>${esc(p.outcome.refreshToken)}</code></p></main>`,
    lang,
  );
}

/**
 * The page a LINK holder's consent ends on (workplan 0108 T4; 0122 T7).
 *
 * A separate function from `consentResultPage`, and the difference is the
 * entire point of the task: **the refresh token has no parameter it could
 * arrive in.** The owner's ending hands it to the wizard window, because in
 * that flow the owner is the person whose credential it is. In the link flow
 * the credential belongs to the person in front of this page and is stored
 * server-side — so the page cannot show it and cannot postMessage it.
 *
 * ## The widening 0108 T4 asked to be explained
 *
 * That header said this signature could not gain a token-shaped parameter
 * "without someone first widening this signature and explaining why". 0122 T7
 * widens it, and the explanation is this: ADR-0035 gives the link a **second
 * lifetime** — *"be their page afterwards"* — and the moment to hand that over
 * is this one, while the person is still here and has just done their part.
 *
 * `progressUrl` is therefore NOT a `string`. `ProgressPageUrl` is branded and
 * `progressPageUrl()` is its only constructor, so `outcome.refreshToken` does
 * not fit this parameter and never will: it is a compile error in all four
 * `tsc` passes rather than a rule somebody has to remember. See
 * `progress-page-url.ts`.
 *
 * ## What the person is told, and why it is two things
 *
 * The grant link they arrived on is **spent** — that is the credential
 * lifetime ending, and it has always been said here. The progress link is
 * theirs to **keep**, and saying both in one breath is the point: without the
 * contrast, "here is a link" reads as the same link still working, and the
 * next person to try the old one is confused rather than reassured.
 *
 * Absent when the deployment could not mint one (no `WEB_URL`, or the write
 * failed). The page then reads exactly as it did before 0122 — nothing is
 * claimed that is not there.
 *
 * ## In the reader's language (workplan 0145 T6)
 *
 * `locale` is the language the grant page was in when its button was pressed,
 * recorded on the pending consent; anything else, or nothing, is English. The
 * `reason` of a refusal arrives already in it. *"Bookmark it"* became a
 * sentence that also works for somebody reading inside another app's browser,
 * which often cannot keep a bookmark: keep the link, by a bookmark or a copy.
 *
 * `register` is how a person's pages speak to them (workplan 0176 T7, §11),
 * kept on the pending consent with their link: `informal` says the Dutch with
 * *je* (`GRANT_ENDING_JE`). Absent, and on a migration's own link, it is *u*.
 */
export function grantResultPage(
  outcome:
    | {
        readonly ok: true;
        /**
         * Whose sign-in this ending follows (workplan 0176 T2.4). One ending
         * serves every provider, and its last sentence sent a Microsoft and
         * a Dropbox account to Google's settings. Required, so no caller can
         * fall back to Google by leaving it out.
         */
        readonly provider: 'google' | 'dropbox' | 'microsoft';
        readonly progressUrl?: ProgressPageUrl;
        /**
         * A person's link with accounts still to connect (the owner's
         * decisions of 2026-11-26): how many, and the grant page to go back
         * to. The page then says this account is connected and how many are
         * left, and does not say the link will not work again.
         */
        readonly more?: { readonly left: number; readonly backUrl: string };
        /**
         * What the permission Google recorded allows (0144 T3 (c)). Required,
         * so no caller can reach "read-only" by leaving it out.
         */
        readonly permission: RecordedPermission;
      }
    | {
        readonly ok: false;
        readonly reason: string;
        /**
         * What is true of the link, when it is not used up. Absent means it
         * can no longer be used, and only then is the person told to ask for
         * a fresh one, because that costs the sender a round trip.
         *
         * - `works`: the link was claimed and given back, so it is known to
         *   work (0108 T8 (b): a sign-in with the wrong account is refused
         *   inside the claim's own transaction).
         * - `unused`: nothing here reached the link at all, because Google's
         *   side did not finish or ours failed before the claim. Nothing spent
         *   it, which is all this page knows, so it says that and no more.
         */
        readonly link?: 'works' | 'unused';
      },
  locale?: ConsentLocale,
  register?: Register,
): string {
  const lang = localeOf(locale);
  const words = lang === 'nl' && register === 'informal' ? GRANT_ENDING_JE : GRANT_ENDING[lang];
  if (!outcome.ok) {
    const rest =
      outcome.link === 'works'
        ? words.linkWorks
        : outcome.link === 'unused'
          ? words.linkUnused
          : words.linkSpent;
    // THE SAME SENTENCE, ONCE (workplan 0189 T10). Some reasons end by saying
    // that nothing was stored, and this line opened with the same words right
    // under them. Where the reason says it, the line says the rest.
    const after = outcome.reason.includes(words.nothingStored) ? rest : `${words.nothingStored} ${rest}`;
    return shell(
      `<main style="${PAGE_STYLE}"><h1>${words.failed}</h1>` +
        `<p>${esc(outcome.reason)}</p><p>${after}</p></main>`,
      lang,
    );
  }
  // `esc` on a URL this function itself was handed: it goes into an href and
  // into visible text, and a value that cannot be forged is still a value that
  // must not be able to close an attribute.
  //
  // The Copy link button (the owner's hand test, 2026-11-24): in a private
  // window on a phone they could not copy the link out of the page by hand.
  // It starts `hidden` and the script shows it, so a page whose script does
  // not run offers no button that does nothing. Its words ride data
  // attributes, so the script is one text in both languages.
  //
  // A BUTTON THAT OPENS IT, AND AN ADDRESS THAT FITS A PHONE (workplan 0189
  // T5, F24). A real link's secret has no hyphen, so the address could not
  // break, and the page was laid out wider than the phone. It may break
  // anywhere now. And the way to the page is a main button first: the address
  // under it is for keeping.
  const keepThis = outcome.progressUrl
    ? `<p>${words.yourPage}</p>` +
      `<p><a href="${esc(outcome.progressUrl)}" style="${BACK_LINK_STYLE}">${words.openIt}</a></p>` +
      `<p><a id="progress-link" href="${esc(outcome.progressUrl)}" style="${PROGRESS_LINK_STYLE}">${esc(outcome.progressUrl)}</a></p>` +
      `<p><button type="button" id="copy-link" hidden data-copied="${esc(words.copied)}" ` +
      `data-refused="${esc(words.copyRefused)}" style="${COPY_BUTTON_STYLE}">${words.copy}</button> ` +
      `<span id="copy-status" role="status"></span></p>` +
      `<script>${COPY_LINK_SCRIPT}</script>` +
      `<p>${words.keepIt} ${words.howLong}</p>`
    : '';
  // The provider that was signed in to, by its own name, and first the
  // person's own page where there is one: a stop is easiest there (0176 T2.4).
  const name = PROVIDER_NAME[outcome.provider];
  const stopIt = `<p>${outcome.progressUrl ? words.stopHere(name) : words.stopAt(name)}</p>`;
  const access = `<p>${words.access[outcome.permission](name)}</p>`;
  // "Read-only" only where Google holds what it recorded to reading (0144 T3
  // (c)). Otherwise what is true of Ownpace, and what is true of the
  // permission, said apart.
  if (outcome.more && outcome.more.left > 0) {
    // A person's link with more accounts to connect (the owner's decisions of
    // 2026-11-26): not *done*, and the link still works, so the way back to
    // it comes first. Their progress page is handed over here too, as at
    // every ending.
    const left = outcome.more.left === 1 ? words.oneMore : words.manyMore.replace('{n}', String(outcome.more.left));
    return shell(
      `<main style="${GRANT_PAGE_STYLE}"><h1>${words.oneConnected}</h1>` +
        `<p>${left}</p>` +
        `<p><a href="${esc(outcome.more.backUrl)}" style="${BACK_LINK_STYLE}">${words.back}</a></p>` +
        keepThis +
        access +
        stopIt +
        `</main>`,
      lang,
    );
  }
  return shell(
    `<main style="${GRANT_PAGE_STYLE}"><h1>${words.done}</h1>` +
      `<p>${words.connected}</p>` +
      keepThis +
      access +
      stopIt +
      `</main>`,
    lang,
  );
}

/**
 * THE LINK HOLDER'S ENDING, AS LARGE AS THEIR PAGES (workplan 0176 T9, §13):
 * sentences at 18 pixels, in the policy's inline styles (`callbackPageHeaders`).
 * A 16-pixel gutter keeps it off a phone's edge at 320 pixels.
 */
const GRANT_PAGE_STYLE = `${PAGE_STYLE} font-size:1.125rem; padding:0 16px;`;
/** The address of the person's own page, as text: free to break anywhere, so it never widens a phone's page. */
const PROGRESS_LINK_STYLE = 'overflow-wrap:anywhere;word-break:break-word';
/** *Copy link*: a target that stands alone, at least 44 by 44 (§13). */
const COPY_BUTTON_STYLE = 'min-height:44px;min-width:44px;padding:8px 16px;font-size:1.125rem';
/**
 * *Back to the link*, a main button: at least 60 pixels high and as wide as
 * the column, its words 18 pixels and free to wrap (§13). A plain link, so no
 * script is needed; its edge is dark enough to see (criterion 1.4.11).
 */
const BACK_LINK_STYLE =
  'display:block;box-sizing:border-box;width:100%;min-height:60px;padding:16px;text-align:center;' +
  'font-size:1.125rem;line-height:1.5;border:2px solid #1f2937;border-radius:8px;color:#111827;' +
  'text-decoration:none';

/**
 * Copies the progress link (the owner's hand test, 2026-11-24). The Clipboard
 * API first; where it is missing or refused (an older browser, a page not
 * counted as secure, a permission said no), it selects the link's text so the
 * phone's own Copy is one press away, and says so. Either way the line beside
 * the button says what happened, as a status a screen reader announces.
 *
 * One constant text, so its hash in `callbackPageHeaders` is the same for
 * every response that carries it.
 */
export const COPY_LINK_SCRIPT =
  "(function(){var b=document.getElementById('copy-link'),a=document.getElementById('progress-link')," +
  "s=document.getElementById('copy-status');if(!b||!a||!s)return;b.hidden=false;" +
  'function pick(){var r=document.createRange();r.selectNodeContents(a);var g=window.getSelection();' +
  "if(g){g.removeAllRanges();g.addRange(r);}s.textContent=b.getAttribute('data-refused')||'';}" +
  "b.addEventListener('click',function(){var c=navigator.clipboard;if(!c||!c.writeText){pick();return;}" +
  "c.writeText(a.getAttribute('href')||'').then(function(){s.textContent=b.getAttribute('data-copied')||'';}," +
  'pick);});})();';

/**
 * The link holder's ending, in both languages (workplan 0145 T6), typed by
 * locale so neither can lose a sentence the other has. The Dutch is a
 * proposal the owner reads before it ships (0144 D1).
 */
const GRANT_ENDING: Readonly<
  Record<
    ConsentLocale,
    {
      readonly failed: string;
      /** Said once on the page: by the reason where it says so already, or before one of the three below. */
      readonly nothingStored: string;
      readonly linkWorks: string;
      readonly linkUnused: string;
      readonly linkSpent: string;
      readonly done: string;
      readonly connected: string;
      readonly yourPage: string;
      /** The button that opens the person's own page (workplan 0189 T5, F24). */
      readonly openIt: string;
      readonly keepIt: string;
      readonly copy: string;
      readonly copied: string;
      readonly copyRefused: string;
      readonly howLong: string;
      /** What the permission allows, with the provider that recorded it. */
      readonly access: Readonly<Record<RecordedPermission, (provider: string) => string>>;
      /** Where to stop it: the person's own page, above, then the provider (0176 T2.4). */
      readonly stopHere: (provider: string) => string;
      /** Where to stop it when the ending has no page of the person's to show. */
      readonly stopAt: (provider: string) => string;
      readonly oneConnected: string;
      readonly oneMore: string;
      readonly manyMore: string;
      readonly back: string;
    }
  >
> = {
  en: {
    failed: 'That did not complete',
    nothingStored: 'Nothing was stored.',
    linkWorks: 'Your link still works.',
    linkUnused: 'Your link was not used up, so you can open it again.',
    linkSpent:
      'If you were sent a link, ask the person who sent it for a new one. Making one takes them a ' +
      'moment.',
    done: 'Thank you — that is done',
    // A person's pages say *copy*, and English follows its Dutch (workplan
    // 0176 D1, §15): the ending's three sentences that said *migration*.
    connected:
      'Your account is now connected, and Ownpace can read from it. You do not have to do ' +
      'anything else, and this link will not work again.',
    yourPage:
      'Here is your own page. <strong>Keep this one.</strong> It shows how far the copying is, ' +
      'and nothing from inside your account:',
    openIt: 'Open your own page',
    keepIt:
      'Keep this link: bookmark it or copy it somewhere safe. If this page opened inside another ' +
      'app, that app may not keep it for you.',
    copy: 'Copy link',
    copied: 'Copied.',
    copyRefused: 'This browser did not allow copying. The link is selected: copy it from there.',
    howLong: 'It works for the next 90 days, and whoever sent you the link can turn it off at any time.',
    access: {
      'read-only': () => 'Access is <strong>read-only</strong>: nothing is ever deleted or changed at your end.',
      'allows-changes': (provider) =>
        '<strong>Ownpace only reads</strong>: nothing is ever deleted or changed at your end. The ' +
        `permission ${provider} recorded also allows changes; Ownpace makes none.`,
      widened: (provider) =>
        '<strong>Ownpace only reads</strong>: nothing is ever deleted or changed at your end. ' +
        `${provider} also added permissions this account had already given the same app, and one of ` +
        'them allows changes; Ownpace makes none.',
    },
    stopHere: (provider) =>
      `You can stop this at any time on your own page, above. Or at ${provider}, in the list of ` +
      'apps that have access to your account.',
    stopAt: (provider) =>
      `You can stop this at any time at ${provider}, in the list of apps that have access to your account.`,
    // A person's link with more to connect (the owner's decisions of 2026-11-26).
    oneConnected: 'Thank you, this account is connected.',
    oneMore: 'There is one more.',
    manyMore: 'There are {n} more.',
    back: 'Back to the link',
  },
  nl: {
    failed: 'Dat is niet gelukt',
    nothingStored: 'Er is niets opgeslagen.',
    linkWorks: 'Uw link werkt nog.',
    linkUnused: 'Uw link is niet verbruikt, dus u kunt hem opnieuw openen.',
    linkSpent:
      'Hebt u een link gekregen, vraag de persoon die hem stuurde dan om een nieuwe. Die is zo ' +
      'gemaakt.',
    done: 'Dank u, het is gelukt',
    // Kopiëren, as a person's two pages say it (workplan 0176 D1, §15).
    connected:
      'Uw account is nu verbonden, en Ownpace kan eruit lezen. U hoeft verder niets te doen, ' +
      'en deze link werkt niet meer.',
    yourPage:
      '<strong>Bewaar het adres van uw eigen pagina.</strong> U ziet daar hoe ver het kopiëren ' +
      'is, en er staat niets uit uw account op. Dit is het adres:',
    openIt: 'Uw eigen pagina openen',
    keepIt:
      'Bewaar deze link: zet hem bij uw favorieten of kopieer hem naar een veilige plek. Is deze ' +
      'pagina in een andere app geopend, dan bewaart die app hem misschien niet.',
    copy: 'Link kopiëren',
    copied: 'Gekopieerd.',
    copyRefused: 'Deze browser stond kopiëren niet toe. De link is geselecteerd: kopieer hem vanaf daar.',
    howLong: 'Hij werkt de komende 90 dagen, en wie u de link stuurde, kan hem op elk moment uitzetten.',
    access: {
      'read-only': () =>
        'De toegang is <strong>alleen-lezen</strong>: aan uw kant wordt nooit iets verwijderd of gewijzigd.',
      'allows-changes': (provider) =>
        '<strong>Ownpace leest alleen</strong>: aan uw kant wordt nooit iets verwijderd of ' +
        `gewijzigd. De toestemming die ${provider} heeft vastgelegd staat ook wijzigingen toe; Ownpace ` +
        'brengt er geen aan.',
      widened: (provider) =>
        '<strong>Ownpace leest alleen</strong>: aan uw kant wordt nooit iets verwijderd of ' +
        `gewijzigd. ${provider} heeft ook toestemmingen toegevoegd die dit account al aan dezelfde app ` +
        'had gegeven, en een daarvan staat wijzigingen toe; Ownpace brengt er geen aan.',
    },
    stopHere: (provider) =>
      `U kunt dit altijd weer stoppen op uw eigen pagina, hierboven. Of bij ${provider}, in de ` +
      'lijst van apps die toegang hebben tot uw account.',
    stopAt: (provider) =>
      `U kunt dit altijd weer stoppen bij ${provider}, in de lijst van apps die toegang hebben tot uw account.`,
    oneConnected: 'Dank u, dit account is verbonden.',
    oneMore: 'Er is nog één account.',
    manyMore: 'Er zijn nog {n} accounts.',
    back: 'Terug naar de link',
  },
};

/**
 * The ending's Dutch with *je* (workplan 0176 T7, §11; §15's pattern: *uw*
 * becomes *je*, and *jouw* only where it carries stress), for a person whose
 * pages say *je*. The same keys as the Dutch with *u*, so neither can lose a
 * sentence the other has; English has one *you* and no second set. A
 * proposal the owner reads before it ships (0144 D1).
 */
const GRANT_ENDING_JE: (typeof GRANT_ENDING)['nl'] = {
  failed: 'Dat is niet gelukt',
  nothingStored: 'Er is niets opgeslagen.',
  linkWorks: 'Je link werkt nog.',
  linkUnused: 'Je link is niet verbruikt, dus je kunt hem opnieuw openen.',
  linkSpent:
    'Heb je een link gekregen, vraag de persoon die hem stuurde dan om een nieuwe. Die is zo ' +
    'gemaakt.',
  done: 'Dank je, het is gelukt',
  connected:
    'Je account is nu verbonden, en Ownpace kan eruit lezen. Je hoeft verder niets te doen, ' +
    'en deze link werkt niet meer.',
  yourPage:
    '<strong>Bewaar het adres van je eigen pagina.</strong> Je ziet daar hoe ver het kopiëren ' +
    'is, en er staat niets uit je account op. Dit is het adres:',
  openIt: 'Je eigen pagina openen',
  keepIt:
    'Bewaar deze link: zet hem bij je favorieten of kopieer hem naar een veilige plek. Is deze ' +
    'pagina in een andere app geopend, dan bewaart die app hem misschien niet.',
  copy: 'Link kopiëren',
  copied: 'Gekopieerd.',
  copyRefused: 'Deze browser stond kopiëren niet toe. De link is geselecteerd: kopieer hem vanaf daar.',
  howLong: 'Hij werkt de komende 90 dagen, en wie je de link stuurde, kan hem op elk moment uitzetten.',
  access: {
    'read-only': () =>
      'De toegang is <strong>alleen-lezen</strong>: aan jouw kant wordt nooit iets verwijderd of gewijzigd.',
    'allows-changes': (provider) =>
      '<strong>Ownpace leest alleen</strong>: aan jouw kant wordt nooit iets verwijderd of ' +
      `gewijzigd. De toestemming die ${provider} heeft vastgelegd staat ook wijzigingen toe; Ownpace ` +
      'brengt er geen aan.',
    widened: (provider) =>
      '<strong>Ownpace leest alleen</strong>: aan jouw kant wordt nooit iets verwijderd of ' +
      `gewijzigd. ${provider} heeft ook toestemmingen toegevoegd die dit account al aan dezelfde app ` +
      'had gegeven, en een daarvan staat wijzigingen toe; Ownpace brengt er geen aan.',
  },
  stopHere: (provider) =>
    `Je kunt dit altijd weer stoppen op je eigen pagina, hierboven. Of bij ${provider}, in de ` +
    'lijst van apps die toegang hebben tot je account.',
  stopAt: (provider) =>
    `Je kunt dit altijd weer stoppen bij ${provider}, in de lijst van apps die toegang hebben tot je account.`,
  oneConnected: 'Dank je, dit account is verbonden.',
  oneMore: 'Er is nog één account.',
  manyMore: 'Er zijn nog {n} accounts.',
  back: 'Terug naar de link',
};

/**
 * THE HEADERS THE CALLBACK PAGE IS SERVED UNDER (2026-09-02).
 *
 * The API mounts helmet with its defaults, and two of those defaults deny
 * this page the one thing it exists to do:
 *
 *  - `Content-Security-Policy: … script-src 'self'` blocks an inline script,
 *    and the hand-back IS an inline script. The page rendered its heading and
 *    "Handing the result back to the wizard…" and did nothing else — the
 *    owner's walk of 2026-09-02: a popup that says it worked, a wizard that
 *    never hears, and not even the no-opener sentence, since that too is the
 *    script's to write.
 *  - `Cross-Origin-Opener-Policy: same-origin` puts the document in a fresh
 *    browsing-context group when the popup arrives here from Google, and a
 *    fresh group has no `window.opener`. Google's consent screen sends its
 *    own opener policy report-only, so the severing was ours alone.
 *
 * Neither ever showed in a test: every proof of this page read its HTML, and
 * the headers are decided by a middleware the page's tests never mount.
 *
 * So the callback answers with headers DERIVED FROM THE PAGE. The policy
 * permits exactly the script this response carries, by its SHA-256 — the
 * token rides that script, so the hash is per response, and nothing else
 * inline can ever run on this page — and the opener policy is `unsafe-none`,
 * the only value under which a window that went to Google and back still
 * has an opener. A page with no script (an ending that refuses and has
 * nothing to tell the page behind it, the copy-paste degradation, the link
 * holder's page without a progress link) permits no script at all; the link
 * holder's page with one permits only its Copy link script (2026-11-24).
 *
 * Not loosened in `index.ts` on purpose: this is the one response the API
 * makes that needs an inline script, and the one that needs its opener.
 * Every other answer keeps helmet's defaults.
 */
export function callbackPageHeaders(html: string): {
  readonly 'Content-Security-Policy': string;
  readonly 'Cross-Origin-Opener-Policy': string;
} {
  const hashes: string[] = [];
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    hashes.push(`'sha256-${createHash('sha256').update(m[1] ?? '', 'utf8').digest('base64')}'`);
  }
  const scriptSrc = hashes.length > 0 ? hashes.join(' ') : "'none'";
  return {
    'Content-Security-Policy':
      `default-src 'none'; script-src ${scriptSrc}; style-src 'unsafe-inline'; ` +
      "base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Cross-Origin-Opener-Policy': 'unsafe-none',
  };
}
