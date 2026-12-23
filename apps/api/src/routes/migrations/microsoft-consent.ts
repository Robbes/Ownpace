// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The Microsoft authorization-code flow (workplan 0114 T2), built the way
 * `google-consent.ts` built Google's and `dropbox-consent.ts` built Dropbox's,
 * reusing their state store, refusals and result page. Four things differ, and
 * each of them is a way this could be silently wrong:
 *
 *  - **The endpoints are TENANT-SCOPED.** Every other provider here has one
 *    authorization URL; Microsoft's carries the directory in its path. An
 *    empty segment builds a different URL rather than an error, which is why
 *    `microsoftTenant()` can never return empty and why these functions take
 *    the tenant rather than reading it.
 *
 *  - **`offline_access` is a SCOPE, not a parameter.** Dropbox has
 *    `token_access_type=offline` and Google has `access_type=offline`;
 *    Microsoft returns a refresh token when `offline_access` is among the
 *    granted scopes and not otherwise. Forgetting it yields a working consent,
 *    an access token good for an hour, and a migration that dies overnight.
 *
 *  - **The account is named, or asked for: never both.** Microsoft users very
 *    commonly hold a personal and a work account in one browser session, and
 *    without either the consent is granted silently by whichever is signed in.
 *    The failure is not an error: it is a successful migration OF THE WRONG
 *    MAILBOX, discovered later by someone who cannot tell why their mail is
 *    not there. So an address that is known goes along as `login_hint`, and
 *    where none is, `prompt=select_account` lets the person choose. Both in one
 *    address is a pair Microsoft's own page rules out: *"You can't use both
 *    login_hint and select_account"* (Microsoft identity platform, OpenID
 *    Connect; read 2026-12-23), and its own sign-in library leaves the hint
 *    out beside that prompt. The hint decides nothing: both endings compare who
 *    signed in. `prompt=consent` is NOT used — unlike Google, Microsoft
 *    re-issues a refresh token on every authorization carrying
 *    `offline_access`, so forcing the consent screen again would buy nothing
 *    and cost a click.
 *
 *  - **Scopes are asked PER DOMAIN.** A consent for someone who only wants
 *    their calendar should not ask for their mail. The map below is the whole
 *    of that policy; `microsoftScopesFor` is the only thing that reads it.
 *
 * The client secret travels only in the authenticated authorize POST and the
 * token-exchange body. Never in a URL, a redirect or a log.
 */


// THE FACTS THIS MODULE USED TO OWN — the authority's two endpoints, the
// offline scope, the face-to-scope map and the scope string builder — live in
// `@openmig/shared` since 2026-09-06 (0114 T10): the connection Test reads a
// stored grant against the same map this consent asked with, from a package
// the orchestration can import. Re-exported here so every caller of this
// module keeps its import, and so the guard that pins the map keeps its door.
export {
  MICROSOFT_CONSENT_DOMAINS,
  MICROSOFT_DOMAIN_SCOPES,
  MICROSOFT_OFFLINE_SCOPE,
  microsoftAuthEndpoint,
  microsoftScopesFor,
  microsoftTokenEndpoint,
} from '@openmig/shared';
import {
  microsoftAuthEndpoint,
  microsoftScopesFor,
  microsoftTokenEndpoint,
  cannotTakeAlong,
  isMicrosoftTenantDomain,
  type Bilingual,
} from '@openmig/shared';
import { flooredFetch } from '@openmig/shared/tls-floor';

export function microsoftConsentUrl(p: {
  clientId: string;
  tenant: string;
  redirectUri: string;
  state: string;
  domains: ReadonlyArray<string>;
  /**
   * The account the sign-in is for, where it is named by an address: a grant
   * link's (workplan 0171 §3.3), and since 2026-12-23 a member's own form's
   * (0108 T8 (e)). Offered first, and a convenience only, since the ending
   * refuses another account's sign-in. Absent, the person is asked which.
   */
  loginHint?: string;
  /** `consumers` for a personal address, `organizations` otherwise; with `loginHint` only. */
  domainHint?: 'consumers' | 'organizations';
}): string {
  const url = new URL(microsoftAuthEndpoint(p.tenant));
  url.searchParams.set('client_id', p.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', p.redirectUri);
  url.searchParams.set('response_mode', 'query');
  url.searchParams.set('scope', microsoftScopesFor(p.domains).join(' '));
  url.searchParams.set('state', p.state);
  // See the header: the wrong-mailbox failure is a successful migration, and
  // Microsoft takes the hint or the prompt, never both.
  if (p.loginHint) {
    url.searchParams.set('login_hint', p.loginHint);
    if (p.domainHint) url.searchParams.set('domain_hint', p.domainHint);
  } else {
    url.searchParams.set('prompt', 'select_account');
  }
  return url.toString();
}

export type MicrosoftExchangeResult =
  | {
      readonly ok: true;
      readonly refreshToken: string;
      readonly grantedScopes: ReadonlyArray<string>;
      /**
       * Who signed in, as the token response carries it (workplan 0171 §3.3):
       * the ID token the identity scopes bring, and the access token that
       * reads `/me`. Read by both endings, a grant link's and a member's own,
       * and handed to nobody.
       */
      readonly idToken?: string;
      readonly accessToken?: string;
    }
  | {
      readonly ok: false;
      /**
       * For the server log: Microsoft's own answer, bounded, and what it
       * usually means. Nobody reads it on a page (the owner, 2026-10-16).
       */
      readonly reason: string;
      /**
       * For the owner's page: the sentence for this way of failing, in both
       * languages, or, where Entra named a policy refusal of its own
       * (`microsoftConsentRefusal`), that sentence as written.
       */
      readonly said: Bilingual | string;
    };

/** Said after a refusal that the owner's own app can cause and ours can too. */
const OWN_APP_OR_US = {
  en: 'If you did not fill in your own oauth-app and it happens again, this is on our side: please contact us.',
  nl: 'Hebt u geen eigen oauth-app ingevuld en gebeurt het opnieuw, dan ligt het aan ons: neem contact met ons op.',
} as const;

/**
 * What the owner reads when Connect with Microsoft's code exchange failed
 * without a sentence of Entra's we know (the owner, 2026-10-16), as Google's
 * (`EXCHANGE_FOR_THE_OWNER`) and Dropbox's (`DROPBOX_EXCHANGE_FOR_THE_OWNER`)
 * have since 2026-10-14. The page showed *"Microsoft refused the code
 * exchange (400): {body}"*; Microsoft's answer now goes to the log only.
 */
export const MICROSOFT_EXCHANGE_FOR_THE_OWNER = {
  refused: {
    en:
      'Microsoft turned down this sign-in, so nothing was stored. This happens when it took ' +
      'too long or was sent twice: press Connect with Microsoft again. If you filled in your ' +
      'own oauth-app and it happens again, check its Client ID, client secret and Tenant ID, ' +
      `and that the redirect address shown under the button is registered on it. ${OWN_APP_OR_US.en}`,
    nl:
      'Microsoft heeft deze aanmelding geweigerd, dus er is niets opgeslagen. Dat gebeurt als ' +
      'het te lang duurde of als die twee keer is verstuurd: druk opnieuw op Verbinden met ' +
      'Microsoft. Als u een eigen oauth-app hebt ingevuld en het gebeurt opnieuw, controleer ' +
      'dan de Client-ID, het clientsecret en de Tenant-ID, en of het redirect-adres onder de ' +
      `knop daar is geregistreerd. ${OWN_APP_OR_US.nl}`,
  },
  unreadable: {
    en:
      "Microsoft's answer could not be read, so nothing was stored. Press Connect with " +
      'Microsoft again; if it keeps happening, please contact us.',
    nl:
      'Het antwoord van Microsoft kon niet worden gelezen, dus er is niets opgeslagen. Druk ' +
      'opnieuw op Verbinden met Microsoft; blijft het gebeuren, neem dan contact met ons op.',
  },
  noRefreshToken: {
    en:
      'Microsoft would not give lasting access to this account, so nothing was stored. This ' +
      'usually means the sign-in was already used: press Connect with Microsoft again. ' +
      OWN_APP_OR_US.en,
    nl:
      'Microsoft wilde geen blijvende toegang tot dit account geven, dus er is niets ' +
      'opgeslagen. Meestal is de aanmelding dan al gebruikt: druk opnieuw op Verbinden met ' +
      `Microsoft. ${OWN_APP_OR_US.nl}`,
  },
} as const satisfies Record<string, Bilingual>;

/**
 * Entra's own consent refusals, turned into sentences with a way forward.
 *
 * These are the failures a tenant POLICY produces rather than a mistake in the
 * request, and they are the most likely thing a first customer meets: an
 * organisation that set *Users can consent to apps* to No. A raw
 * `AADSTS65001` in a browser window tells them nothing they can act on.
 *
 * `whose` says whose registration the consent used (workplan 0148 T2 (d)):
 * `deployment` when it was this service's own, `connection` when the person
 * typed their own in. It matters for two codes. AADSTS700016 is fixed in the
 * registration's settings and AADSTS900023 in the directory it is asked
 * about, and only the person who owns them can change them: a tester on a
 * managed deployment can neither re-register the service's application nor
 * set a variable on a server they do not run. Required, not defaulted, so a
 * new caller has to say which it is.
 */
export function microsoftConsentRefusal(
  errorDescription: string,
  whose: 'deployment' | 'connection',
): string | null {
  if (errorDescription.includes('AADSTS65001')) {
    return (
      'Microsoft says this account has not consented to the application. When an organisation ' +
      'has turned off "Users can consent to applications", an administrator has to grant it ' +
      'once for the tenant — after that this button works for everybody in it. The Entra error ' +
      'is AADSTS65001.'
    );
  }
  if (errorDescription.includes('AADSTS90094')) {
    return (
      'Microsoft requires an administrator to approve this application for the organisation ' +
      'before anyone in it can connect. Ask an administrator to grant consent once in Entra ID ' +
      '(Enterprise applications → Permissions); it does not have to be repeated per person. ' +
      'The Entra error is AADSTS90094.'
    );
  }
  if (whose === 'deployment') {
    // Both codes are about the registration or the directory it was asked
    // about, and with this service's own registration both are the operator's
    // settings: `resolveMicrosoftClient` takes the tenant from the environment
    // when no pair was typed in.
    // In a tester's words (the owner, 2026-10-14): ours to fix, and the code
    // to mention, where it said "tell whoever runs it".
    if (errorDescription.includes('AADSTS700016')) {
      return (
        "Microsoft could not find Ownpace's app in the directory it was asked about. This is " +
        'on our side, not your account: please contact us and mention AADSTS700016.'
      );
    }
    if (errorDescription.includes('AADSTS900023')) {
      return (
        "Microsoft does not recognise the directory Ownpace's app was asked about. This is on " +
        'our side, not your account: please contact us and mention AADSTS900023.'
      );
    }
  }
  if (errorDescription.includes('AADSTS700016') || errorDescription.includes('AADSTS900023')) {
    return (
      'Microsoft could not find this application in the directory it was asked about. That is ' +
      'usually a single-tenant registration being authenticated against "common": either ' +
      'register the application as multi-tenant, or set MICROSOFT_OAUTH_TENANT to the ' +
      'directory it belongs to.'
    );
  }
  return null;
}

export async function exchangeMicrosoftCode(
  p: {
    code: string;
    clientId: string;
    clientSecret: string;
    tenant: string;
    redirectUri: string;
    /** Whose registration this is, for the refusal's words (see `microsoftConsentRefusal`). */
    whose: 'deployment' | 'connection';
  },
  fetchImpl: typeof fetch = flooredFetch,
): Promise<MicrosoftExchangeResult> {
  const body = new URLSearchParams({
    code: p.code,
    grant_type: 'authorization_code',
    client_id: p.clientId,
    client_secret: p.clientSecret,
    redirect_uri: p.redirectUri,
  });
  const response = await fetchImpl(microsoftTokenEndpoint(p.tenant), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const text = await response.text();
  if (!response.ok) {
    const sentence = microsoftConsentRefusal(text, p.whose);
    // Entra's policy refusals keep their own sentence on the page; the log
    // still gets Microsoft's answer beside it.
    if (sentence) {
      return {
        ok: false,
        reason: `Microsoft refused the code exchange (${response.status}): ${text.slice(0, 300)}`,
        said: sentence,
      };
    }
    // Microsoft's words, verbatim and bounded — what somebody pastes into a
    // search, for the log. Never the secret: it was in the request, not the
    // answer.
    return {
      ok: false,
      reason: `Microsoft refused the code exchange (${response.status}): ${text.slice(0, 300)}`,
      said: MICROSOFT_EXCHANGE_FOR_THE_OWNER.refused,
    };
  }
  let json: { refresh_token?: string; scope?: string; id_token?: string; access_token?: string };
  try {
    json = JSON.parse(text) as typeof json;
  } catch {
    return {
      ok: false,
      reason: `Microsoft answered the code exchange with something that is not JSON: ${text.slice(0, 120)}`,
      said: MICROSOFT_EXCHANGE_FOR_THE_OWNER.unreadable,
    };
  }
  if (!json.refresh_token) {
    return {
      ok: false,
      reason:
        'Microsoft answered without a refresh token. The consent is asked with offline_access, ' +
        'so this usually means the code was already used, or the application is configured in a ' +
        'way that withholds offline access.',
      said: MICROSOFT_EXCHANGE_FOR_THE_OWNER.noRefreshToken,
    };
  }
  return {
    ok: true,
    refreshToken: json.refresh_token,
    grantedScopes: (json.scope ?? '').split(/\s+/).filter(Boolean),
    ...(typeof json.id_token === 'string' ? { idToken: json.id_token } : {}),
    ...(typeof json.access_token === 'string' ? { accessToken: json.access_token } : {}),
  };
}

/**
 * Where Microsoft should send a grant link's named account (workplan 0171
 * §3.3): `consumers` for an address on one of Microsoft's own consumer
 * domains (`cannotTakeAlong` names Microsoft for it, and it is not a tenant's
 * `onmicrosoft.com` name), `organizations` for anything else.
 */
export function microsoftDomainHint(account: string): 'consumers' | 'organizations' {
  const at = account.lastIndexOf('@');
  const domain = at < 0 ? '' : account.slice(at + 1).trim().toLowerCase();
  if (domain === '' || isMicrosoftTenantDomain(domain)) return 'organizations';
  return cannotTakeAlong(account)?.provider === 'Microsoft' ? 'consumers' : 'organizations';
}
