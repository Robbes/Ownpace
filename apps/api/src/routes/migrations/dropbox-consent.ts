// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The Dropbox authorization-code flow (2026-09-02: Connect with Dropbox),
 * built the way `google-consent.ts` built Google's and reusing its state
 * store, its refusals and its result page. What differs is Dropbox's:
 *
 *  - **`token_access_type=offline` cannot be forgotten** — without it Dropbox
 *    answers with a short-lived access token and no refresh token; pinned on
 *    the URL by a test.
 *  - **The read scopes on the URL, and nothing that writes accepted back**
 *    (workplan 0140 T7 (b), 2026-09-26). This header used to say "no `scope`
 *    on the URL": a Dropbox app is created with its permissions, a consent
 *    asked without a scope list is granted exactly those, and least privilege
 *    was set once, at the app. That left the promise with a console the
 *    product cannot read, for the deployment's app and a tester's own alike,
 *    while the guides call read-only an enforced guarantee. So the URL now
 *    asks for `files.metadata.read` and `files.content.read`, which a
 *    migration reads with, and `account_info.read`, which the Test's space
 *    usage (`users/get_space_usage`) needs. As Dropbox's OAuth guide documents
 *    the parameter, that is a subset of the scopes the app carries and cannot
 *    widen them, and without `include_granted_scopes` the grant holds only
 *    what was asked for: hence the third scope, which every user-linked app
 *    carries. And the token answer's `scope` field, read and never assumed,
 *    is refused twice over: when a migration could not run on it (a read
 *    scope missing, named), and when it carries anything outside the read
 *    scopes this product uses (named, with the remedy: take it off the app).
 *  - **A fourth, only where the person ticked it** (0140's open question 5, as
 *    the owner answered it on 2027-01-01): `sharing.read`, which reads who
 *    folders and files are shared with (workplan 0055 T6) and what somebody
 *    shares with them (T4). Dropbox refuses the WHOLE sign-in, with *"This app
 *    is not valid"*, when the address names a permission that the app's own
 *    console does not carry. Asked for by default, it would close this button
 *    for every app without it. A token keeps what it was given, so somebody who
 *    connected before connects once more with the box ticked.
 *  - The App secret travels only in the authenticated authorize POST and the
 *    token-exchange body. Never in a URL, a redirect or a log.
 *  - **Two sentences per refusal** (the owner, 2026-10-14): `reason` for the
 *    server log, with Dropbox's own answer in it, and `said` for the owner's
 *    page, in both languages and in a tester's words. A tester read
 *    `{"error": "invalid_grant", …}` and `token_access_type=offline` there.
 */

// The authorize endpoint is in the shared package since 0163 T4: the web app
// follows the consent address only on its host, so both read the one constant.
import { DROPBOX_AUTH_ENDPOINT, type Bilingual } from '@openmig/shared';
import { flooredFetch } from '@openmig/shared/tls-floor';

export const DROPBOX_TOKEN_ENDPOINT = 'https://api.dropboxapi.com/oauth2/token';

/** What a migration reads; a token without both cannot list or fetch. */
export const DROPBOX_REQUIRED_SCOPES: ReadonlyArray<string> = [
  'files.metadata.read',
  'files.content.read',
];

/**
 * What the consent URL asks for (0140 T7 (b)): the two a migration reads with,
 * and the account read the Test's space usage needs (`users/get_space_usage`
 * is an `account_info.read` route). Dropbox grants only what the URL names, so
 * leaving the third out would cost the Measured line its figure; Dropbox keeps
 * it on every user-linked app, so asking for it is never refused.
 */
export const DROPBOX_CONSENT_SCOPES: ReadonlyArray<string> = [
  'account_info.read',
  ...DROPBOX_REQUIRED_SCOPES,
];

/** Who folders and files are shared with. Read-only too, and asked for only where the person chose it (the header). */
export const DROPBOX_SHARING_SCOPE = 'sharing.read';

/**
 * Every scope a grant may carry and still be stored (0140 T7 (b)): what the
 * URL asks for, with the choice and without it. An app of somebody's own may
 * give the fourth back unasked, and that is no reason to refuse. Anything else
 * the grant carries, a write scope above all, is refused by name.
 */
export const DROPBOX_ACCEPTED_SCOPES: ReadonlyArray<string> = [
  ...DROPBOX_CONSENT_SCOPES,
  DROPBOX_SHARING_SCOPE,
];

export function dropboxConsentUrl(p: {
  clientId: string;
  redirectUri: string;
  state: string;
  /** The person ticked that Ownpace may read who they share with. A grant link never asks. */
  readSharing?: boolean | undefined;
}): string {
  const url = new URL(DROPBOX_AUTH_ENDPOINT);
  url.searchParams.set('client_id', p.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('token_access_type', 'offline');
  url.searchParams.set('redirect_uri', p.redirectUri);
  url.searchParams.set('state', p.state);
  // Only what this product reads with (0140 T7 (b)): a subset of the app's own
  // permissions, whatever the App Console carries.
  url.searchParams.set('scope', (p.readSharing ? DROPBOX_ACCEPTED_SCOPES : DROPBOX_CONSENT_SCOPES).join(' '));
  return url.toString();
}

export type DropboxExchangeResult =
  | {
      readonly ok: true;
      readonly refreshToken: string;
      readonly grantedScopes: ReadonlyArray<string>;
      /**
       * The short-lived access token of the same answer, for one question
       * only: a grant link's ending asks Dropbox who signed in with it
       * (`dropboxSignedInAccount`, workplan 0174 §6). Never stored.
       */
      readonly accessToken?: string;
    }
  | {
      readonly ok: false;
      /** For the server log: Dropbox's own words, bounded. Never the secret. */
      readonly reason: string;
      /** For the owner's page, in both languages. */
      readonly said: Bilingual;
    };

/** Said after a refusal that the owner's own app can cause and ours can too. */
const OWN_APP_OR_US = {
  en: 'If you did not fill in your own oauth-app, this is on our side: please contact us.',
  nl: 'Hebt u geen eigen oauth-app ingevuld, dan ligt het aan ons: neem contact met ons op.',
} as const;

/** What the owner reads for each way the exchange can fail (the owner, 2026-10-14). */
export const DROPBOX_EXCHANGE_FOR_THE_OWNER = {
  refused: {
    en:
      'Dropbox did not accept the sign-in when it came back, so nothing was stored. This ' +
      'happens when it took too long or was sent twice: press Connect with Dropbox again. If ' +
      'you filled in your own oauth-app and it happens again, check its App key, App secret and ' +
      `the redirect address shown under the button. ${OWN_APP_OR_US.en}`,
    nl:
      'Dropbox accepteerde de aanmelding niet toen die terugkwam, dus er is niets opgeslagen. ' +
      'Dat gebeurt als het te lang duurde of als die twee keer is verstuurd: druk opnieuw op ' +
      'Verbinden met Dropbox. Als u een eigen oauth-app hebt ingevuld en het gebeurt opnieuw, ' +
      'controleer dan de App-sleutel, het App-secret en het redirect-adres onder de knop. ' +
      OWN_APP_OR_US.nl,
  },
  unreadable: {
    en:
      'Dropbox sent back an answer we could not read, so nothing was stored. Press Connect ' +
      'with Dropbox again; if it keeps happening, please contact us.',
    nl:
      'Dropbox stuurde een antwoord terug dat wij niet konden lezen, dus er is niets ' +
      'opgeslagen. Druk opnieuw op Verbinden met Dropbox; blijft het gebeuren, neem dan ' +
      'contact met ons op.',
  },
  noRefreshToken: {
    en:
      'Dropbox would not give lasting access, so nothing was stored. This usually means the ' +
      'sign-in was already used: press Connect with Dropbox again. If you filled in your own ' +
      `oauth-app, check that it may keep access while you are away. ${OWN_APP_OR_US.en}`,
    nl:
      'Dropbox wilde geen blijvende toegang geven, dus er is niets opgeslagen. Meestal is de ' +
      'aanmelding dan al gebruikt: druk opnieuw op Verbinden met Dropbox. Als u een eigen ' +
      'oauth-app hebt ingevuld, controleer dan of die toegang mag houden terwijl u er niet ' +
      `bent. ${OWN_APP_OR_US.nl}`,
  },
} as const satisfies Readonly<Record<string, Bilingual>>;

/** Dropbox gave the app more than reading: refused, and nothing kept. */
function grantedMoreThanReading(unexpected: ReadonlyArray<string>): Bilingual {
  const named = unexpected.join(', ');
  return {
    en:
      `Dropbox gave this app more than permission to read (${named}), so nothing was stored: ` +
      'Ownpace only keeps access that can read. If you filled in your own oauth-app, take ' +
      'those permissions off it in the Dropbox App Console, under Permissions, and press ' +
      `Connect with Dropbox again. ${OWN_APP_OR_US.en}`,
    nl:
      `Dropbox gaf deze app meer dan toestemming om te lezen (${named}), dus er is niets ` +
      'opgeslagen: Ownpace bewaart alleen toegang die kan lezen. Als u een eigen oauth-app ' +
      'hebt ingevuld, haal die toestemmingen er dan af in de Dropbox App Console, onder ' +
      `Permissions, en druk opnieuw op Verbinden met Dropbox. ${OWN_APP_OR_US.nl}`,
  };
}

/** Dropbox gave less than a migration reads with: refused, and nothing kept. */
function grantedLessThanReading(missing: ReadonlyArray<string>): Bilingual {
  const named = missing.join(', ');
  return {
    en:
      `Dropbox did not give permission to read your files (${named}), so nothing was stored. ` +
      'If you filled in your own oauth-app, turn that permission on in the Dropbox App Console, ' +
      'under Permissions, and press Connect with Dropbox again: a sign-in from before the ' +
      `change does not gain it. ${OWN_APP_OR_US.en}`,
    nl:
      `Dropbox gaf geen toestemming om uw bestanden te lezen (${named}), dus er is niets ` +
      'opgeslagen. Als u een eigen oauth-app hebt ingevuld, zet die toestemming dan aan in de ' +
      'Dropbox App Console, onder Permissions, en druk opnieuw op Verbinden met Dropbox: een ' +
      `aanmelding van vóór de wijziging krijgt haar niet alsnog. ${OWN_APP_OR_US.nl}`,
  };
}

/** The scopes a migration needs that the grant does not carry. */
export function missingDropboxScopes(granted: ReadonlyArray<string>): string[] {
  return DROPBOX_REQUIRED_SCOPES.filter((scope) => !granted.includes(scope));
}

/** The scopes the grant carries beyond what this product reads with. */
export function unexpectedDropboxScopes(granted: ReadonlyArray<string>): string[] {
  return granted.filter((scope) => !DROPBOX_ACCEPTED_SCOPES.includes(scope));
}

export async function exchangeDropboxCode(
  p: { code: string; clientId: string; clientSecret: string; redirectUri: string },
  fetchImpl: typeof fetch = flooredFetch,
): Promise<DropboxExchangeResult> {
  const body = new URLSearchParams({
    code: p.code,
    grant_type: 'authorization_code',
    client_id: p.clientId,
    client_secret: p.clientSecret,
    redirect_uri: p.redirectUri,
  });
  const response = await fetchImpl(DROPBOX_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const text = await response.text();
  if (!response.ok) {
    // Dropbox's words, verbatim and bounded: `{"error": "...", "error_description": "..."}`
    // is what somebody pastes into a search. Never the secret: it was in the
    // request, and the answer does not echo it.
    return {
      ok: false,
      reason: `Dropbox refused the code exchange (${response.status}): ${text.slice(0, 300)}`,
      said: DROPBOX_EXCHANGE_FOR_THE_OWNER.refused,
    };
  }
  let json: { refresh_token?: string; access_token?: string; scope?: string };
  try {
    json = JSON.parse(text) as { refresh_token?: string; access_token?: string; scope?: string };
  } catch {
    return {
      ok: false,
      reason: `Dropbox answered the code exchange with something that is not JSON: ${text.slice(0, 120)}`,
      said: DROPBOX_EXCHANGE_FOR_THE_OWNER.unreadable,
    };
  }
  const granted = (json.scope ?? '').split(/\s+/).filter(Boolean);
  // First, and never stored: a grant that could write. The URL asked for the
  // read scopes only, so an answer carrying more is an app, or a Dropbox,
  // that did not narrow; either way the token is refused rather than kept.
  const unexpected = unexpectedDropboxScopes(granted);
  if (unexpected.length > 0) {
    return {
      ok: false,
      reason:
        `Dropbox granted more than this product reads with: ${unexpected.join(' ')}. ` +
        `Nothing was stored. Remove it from the app (App Console → Permissions), keeping only ` +
        `${DROPBOX_ACCEPTED_SCOPES.join(', ')}, and press Connect with Dropbox again.`,
      said: grantedMoreThanReading(unexpected),
    };
  }
  const missing = missingDropboxScopes(granted);
  if (missing.length > 0) {
    return {
      ok: false,
      reason:
        `Dropbox granted less than a migration needs: the consent is missing ${missing.join(' ')}. ` +
        `Granted: ${granted.join(' ') || '(nothing)'}. Enable the missing permission on the app ` +
        "(App Console → Permissions) and press Connect with Dropbox again — a token minted " +
        'before the permission was added does not gain it.',
      said: grantedLessThanReading(missing),
    };
  }
  if (!json.refresh_token) {
    return {
      ok: false,
      reason:
        'Dropbox answered without a refresh token. The consent was asked with token_access_type=offline, ' +
        'so this usually means the code was already used or the app is not allowed offline access.',
      said: DROPBOX_EXCHANGE_FOR_THE_OWNER.noRefreshToken,
    };
  }
  return {
    ok: true,
    refreshToken: json.refresh_token,
    grantedScopes: granted,
    ...(typeof json.access_token === 'string' && json.access_token !== '' ? { accessToken: json.access_token } : {}),
  };
}

/** Dropbox's own account of the signed-in user (an `account_info.read` route). */
export const DROPBOX_CURRENT_ACCOUNT_URL = 'https://api.dropboxapi.com/2/users/get_current_account';

/** Who signed in at Dropbox, in the seam's shape (`SignedInAccount`). */
export interface DropboxSignedIn {
  readonly address: string;
  readonly confirmed: boolean;
}

/**
 * WHICH DROPBOX ACCOUNT SIGNED IN (workplan 0174 §6, 0171 §3.5).
 *
 * A grant link is bound to the account the migration names. Dropbox takes no
 * login hint, so whoever is signed in to Dropbox in that browser is offered,
 * and the binding is read after the exchange: `POST
 * /2/users/get_current_account` with the new access token. Its `email` is the
 * account's address and `email_verified` whether Dropbox confirmed it; an
 * address somebody typed at sign-up and never confirmed says nothing about
 * who controls it, so only a strict `true` counts.
 *
 * Null means *nobody vouched*: no access token came back, or Dropbox refused
 * the token for this route (401/403). The caller stores nothing and the link
 * stays live. A failure to reach Dropbox at all, or a fault of its own, is
 * thrown, never turned into null (hard rule 9).
 */
export async function dropboxSignedInAccount(
  p: { readonly accessToken: string | undefined },
  fetchImpl: typeof fetch = flooredFetch,
): Promise<DropboxSignedIn | null> {
  if (!p.accessToken) return null;
  // An RPC route with no arguments: no body and no Content-Type, as Dropbox
  // documents it; a JSON body of `null` is the other spelling it accepts.
  const response = await fetchImpl(DROPBOX_CURRENT_ACCOUNT_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${p.accessToken}` },
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Dropbox answered get_current_account with ${response.status}: ${text.slice(0, 200)}`);
  }
  const account = (await response.json()) as Record<string, unknown>;
  const email = typeof account.email === 'string' ? account.email.trim() : '';
  if (email === '') return null;
  return { address: email, confirmed: account.email_verified === true };
}
