// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE SIGN-IN AN ACCOUNT IS SAVED WITH (2026-12-23; workplan 0108 T8 (e)).
 *
 * The window of *Connect with …* compares the account that signed in with the
 * one the page named (`migrations/own-sign-in.ts`). A refresh token reaches
 * the doors that save one without that window too: pasted into the form, or
 * sent by a caller of the API. So adding, replacing and testing an account ask
 * the provider whose sign-in it is, beside the probe, and compare it by the
 * same rules.
 *
 * Another account's is not saved, whether the account is new or has its
 * sign-in replaced. Where somebody types another address in its place, it is
 * that one it is compared with, and what the provider says decides whether the
 * account may change to it (`saved-address.ts`, 2026-12-24). A *Test* takes
 * nothing away: it says whose the sign-in is,
 * and the account goes on with it. Where nobody can say whose it is, all three
 * do what they did before this.
 *
 * Only a provider's own sign-in is asked about. A service account's key and
 * Gmail's app password are what a pass signs in with where they are given,
 * whatever refresh token stands beside them.
 */

import { credentialsForProbe } from '@openmig/orchestration/probe-connection';
import {
  MICROSOFT_IDENTITY_SCOPES,
  messagePair,
  microsoftTenant,
  microsoftTokenEndpoint,
} from '@openmig/shared';
import { flooredFetch } from '@openmig/shared/tls-floor';
import { grantProviderOfKind } from './grant-providers.ts';
import { DROPBOX_TOKEN_ENDPOINT, dropboxSignedInAccount } from './migrations/dropbox-consent.ts';
import { GOOGLE_TOKEN_ENDPOINT, PROVIDER_NAME } from './migrations/google-consent.ts';
import { microsoftSignedInAccount } from './migrations/microsoft-signed-in-account.ts';
import {
  anotherAccountSignedIn,
  askedWho,
  compareOwnSignIn,
  type OwnAccount,
  type OwnProviderId,
  type OwnSignIn,
} from './migrations/own-sign-in.ts';
import { accountInIdToken, signedInFromAddress, type SignedInAccount } from './migrations/signed-in-account.ts';

type Credentials = Readonly<Record<string, string>>;

/** How long the provider may take to say it, every request together. Past it, nobody said. */
const ASKING_MS = 10_000;

/** Google Drive's own word for whose Drive an access token reads. */
export const DRIVE_WHOSE_URL = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';

/** What a provider's token endpoint answers, as far as it is read here. */
interface Tokens {
  readonly access_token?: string;
  readonly id_token?: unknown;
  readonly scope?: string;
}

/** One refresh of the sign-in, for the tokens it answers. A refusal answers none: the probe says why. */
async function refreshed(endpoint: string, creds: Credentials, ask: typeof fetch, scope?: string): Promise<Tokens> {
  const response = await ask(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: creds.clientId ?? '',
      refresh_token: creds.refreshToken ?? '',
      ...(creds.clientSecret ? { client_secret: creds.clientSecret } : {}),
      ...(scope === undefined ? {} : { scope }),
    }).toString(),
  });
  return response.ok ? ((await response.json()) as Tokens) : {};
}

const WHO: Readonly<
  Record<OwnProviderId, (creds: Credentials, ask: typeof fetch) => Promise<SignedInAccount | null>>
> = {
  google: async (creds, ask) => {
    const token = await refreshed(GOOGLE_TOKEN_ENDPOINT, creds, ask);
    const vouched = accountInIdToken(token.id_token, creds.clientId ?? '');
    if (vouched !== null) return signedInFromAddress(vouched);
    // A sign-in from before 2026-12-23 was never asked who it is, so Google's
    // answer names nobody. Where it may read Drive, Drive names its account.
    if (!token.access_token || !(token.scope ?? '').includes('/auth/drive')) return null;
    const response = await ask(DRIVE_WHOSE_URL, { headers: { Authorization: `Bearer ${token.access_token}` } });
    if (!response.ok) return null;
    const { user } = (await response.json()) as { user?: { emailAddress?: unknown } };
    return signedInFromAddress(typeof user?.emailAddress === 'string' ? user.emailAddress : null);
  },
  microsoft: async (creds, ask) => {
    const tenant = (creds.tenantId ?? '').trim() || microsoftTenant();
    // For who signed in alone, whatever else the sign-in may read.
    const token = await refreshed(microsoftTokenEndpoint(tenant), creds, ask, MICROSOFT_IDENTITY_SCOPES.join(' '));
    return microsoftSignedInAccount(
      { idToken: token.id_token, accessToken: token.access_token, clientId: creds.clientId ?? '' },
      ask,
    );
  },
  dropbox: async (creds, ask) =>
    dropboxSignedInAccount({ accessToken: (await refreshed(DROPBOX_TOKEN_ENDPOINT, creds, ask)).access_token }, ask),
};

/** A sign-in that was asked whose it is, and the account it was compared with. */
export interface AskedSignIn {
  readonly provider: OwnProviderId;
  readonly own: OwnAccount;
  /** Who holds it, as the provider said it, or null when it did not. */
  readonly who: SignedInAccount | null;
  readonly signIn: OwnSignIn;
}

/** The provider that can say whose sign-in these credentials hold, or undefined for no such sign-in. */
export function whoCanSayWhose(kind: string, creds: Credentials): OwnProviderId | undefined {
  const provider = grantProviderOfKind(kind)?.id;
  if (provider === undefined || !Object.hasOwn(PROVIDER_NAME, provider)) return undefined;
  if (!creds.refreshToken || creds.serviceAccountKey || creds.appPassword) return undefined;
  return provider as OwnProviderId;
}

/** Whose sign-in these credentials hold, against the account they are for. Undefined for no such sign-in. */
export async function askWhoseSignIn(
  kind: string,
  rawCreds: Credentials,
  own: OwnAccount,
): Promise<AskedSignIn | undefined> {
  const at = whoCanSayWhose(kind, rawCreds);
  if (at === undefined) return undefined;
  // With the deployment's own application where the account has none, as the probe.
  const creds = credentialsForProbe(kind, { ...rawCreds });
  const signal = AbortSignal.timeout(ASKING_MS);
  const who = await askedWho(at, () => WHO[at](creds, (url, init) => flooredFetch(url, { ...init, signal })));
  return { provider: at, own, who, signIn: compareOwnSignIn(at, own, who) };
}

/** What a door that saves a sign-in answers when it is another account's, or null. */
export function anothersSignIn(
  asked: AskedSignIn | undefined,
): { readonly error: 'another_account'; readonly message: string; readonly messageNl?: string } | null {
  if (asked?.signIn.verdict !== 'another') return null;
  return { error: 'another_account', ...messagePair(anotherAccountSignedIn(asked.provider, asked.own, asked.signIn)) };
}

/**
 * Whose sign-in it is, for the answer, where that is news to the person: it is
 * not the account's it is saved as (`named` says which), or the account has no
 * address of its own to show.
 */
export function signInField(
  asked: AskedSignIn | undefined,
): { readonly signIn?: { readonly signedInAs: string; readonly named?: string } } {
  const signIn = asked?.signIn;
  if (signIn === undefined || signIn.verdict === 'same' || signIn.signedInAs === null) return {};
  return {
    signIn: { signedInAs: signIn.signedInAs, ...(signIn.verdict === 'another' ? { named: signIn.named } : {}) },
  };
}

/**
 * The address an account saved without one keeps from its next replacement on,
 * so the one after that is compared: what was typed, once the provider has said
 * that this is who signed in. One that nobody compared may be mistyped, and
 * would turn the account's own owner away from then on.
 */
export function addressToKeep(asked: AskedSignIn | undefined): string | undefined {
  if (asked?.own.from !== 'unnamed' || asked.signIn.verdict === 'another') return undefined;
  return asked.signIn.isNamed ? (asked.signIn.named ?? undefined) : undefined;
}
