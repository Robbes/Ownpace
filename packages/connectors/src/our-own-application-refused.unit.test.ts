// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * OUR OWN APPLICATION REFUSED IS A FAULT OF OURS (2026-12-30; ADR-0041,
 * workplan 0182 T10).
 *
 * An account connected with a button uses this service's application, and at
 * Microsoft the secret of that one ends on a date. `invalid_client` read as a
 * sign-in that ended, so on that day every organisation with such an account
 * would have been mailed to press *Reconnect*, which is refused the same way.
 *
 * Held here, for each provider that has a button:
 *
 *  1. On managed, our own application refused states `fault_on_our_side`.
 *  2. An application the connection brought does not: its owner mends it, and
 *     the words decide as before.
 *  3. A sign-in that ended does not either, whoever's application it is.
 *  4. On the appliance nothing is stated: its settings are its owner's own.
 *  5. An answer that is no error document is not taken for one, whatever its
 *     status.
 *  6. The provider's words stay last in the message, and no secret is in it.
 *
 * Who is told, and how often a migration is tried, follows from the category:
 * the worker's `a-pass-that-tells-its-organisation-it-stopped` runs the pass.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classifyFailure,
  isOurApplicationRefused,
  onlyAPersonEnds,
  statedFailureCategoryOf,
} from '@openmig/shared';
import { refuseInternalAddresses } from '@openmig/shared/reachable-host';
import { CirruxTokenProvider, type RotatingGrantStore } from './cirrux-token-provider.ts';
import { DropboxTokenProvider } from './dropbox-token-provider.ts';
import { GoogleTokenProvider, type TokenFetch } from './google-token-provider.ts';
import { createTokenProvider } from './token-provider.ts';

const flooredFetch = vi.hoisted(() => vi.fn());
vi.mock('@openmig/shared/tls-floor', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/shared/tls-floor')>()),
  flooredFetch,
}));

const SECRET = 'a-client-secret-nobody-reads';
const TOKEN = 'a-refresh-token-nobody-reads';
const answering =
  (status: number, body: string): TokenFetch =>
  async () => ({ ok: false, status, text: async () => body });

/** What each provider's token request ends in, with that application and that answer. */
const PROVIDERS = {
  google: (clientId: string, status: number, body: string) =>
    new GoogleTokenProvider({ clientId, clientSecret: SECRET, refreshToken: TOKEN }, { fetchImpl: answering(status, body) }).getToken(),
  dropbox: (clientId: string, status: number, body: string) =>
    new DropboxTokenProvider({ appKey: clientId, appSecret: SECRET, refreshToken: TOKEN }, { fetchImpl: answering(status, body) }).getToken(),
  microsoft: (clientId: string, status: number, body: string) => {
    flooredFetch.mockResolvedValueOnce(new Response(body, { status }));
    return createTokenProvider({
      tokenEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
      clientId,
      clientSecret: SECRET,
      refreshToken: TOKEN,
      scope: 'https://graph.microsoft.com/Mail.Read',
    }).getToken();
  },
} as const;
type Provider = keyof typeof PROVIDERS;
const EACH = Object.keys(PROVIDERS) as Provider[];

const thrownBy = async (pending: Promise<unknown>): Promise<Error> => {
  const thrown = await pending.then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(thrown).toBeInstanceOf(Error);
  return thrown as Error;
};
/** The category a pass files it under (`categoryOfWhatThrew`, then the words). */
const filedAs = (error: Error) => classifyFailure(error.message, 'source', statedFailureCategoryOf(error));

/** Entra's answer once a client secret has ended, and the other providers' for a client they do not accept. */
const REFUSED: Readonly<Record<Provider, string>> = {
  google: '{\n  "error": "invalid_client",\n  "error_description": "The provided client secret is invalid."\n}',
  dropbox: '{"error": "invalid_client", "error_description": "Invalid client_id or client_secret"}',
  microsoft: JSON.stringify({
    error: 'invalid_client',
    error_description:
      "AADSTS7000222: The provided client secret keys for app '00000000-0000-0000-0000-000000000000' are expired. " +
      'Visit the Azure portal to create new keys for your app.',
  }),
};
const ENDED = '{"error":"invalid_grant","error_description":"The grant has expired or was revoked."}';

let off: (() => void) | undefined;
beforeEach(() => {
  for (const p of ['GOOGLE', 'DROPBOX', 'MICROSOFT']) {
    vi.stubEnv(`${p}_OAUTH_CLIENT_ID`, `ours-at-${p.toLowerCase()}`);
    vi.stubEnv(`${p}_OAUTH_CLIENT_SECRET`, SECRET);
  }
  // What a managed process does at its start, and the appliance never does.
  off = refuseInternalAddresses();
});
/** The rule off again: how the appliance runs, and how each case ends. */
const onTheAppliance = () => {
  off?.();
  off = undefined;
};
afterEach(() => {
  onTheAppliance();
  vi.unstubAllEnvs();
  flooredFetch.mockReset();
});

describe('a provider that refuses the application itself', () => {
  it.each(EACH)('%s: our own, on managed, is a fault of ours (1, 6)', async (provider) => {
    const error = await thrownBy(PROVIDERS[provider](`ours-at-${provider}`, 401, REFUSED[provider]));
    expect(statedFailureCategoryOf(error)).toBe('fault_on_our_side');
    expect(isOurApplicationRefused(error)).toBe(true);
    // So nobody is asked to act, and the migration keeps its pace.
    expect(onlyAPersonEnds(filedAs(error))).toBe(false);
    expect(error.message).toMatch(/^Ownpace's own application at (Google|Dropbox|Microsoft) was refused, and not this account\. /);
    expect(error.message).toMatch(/\(401\): [\s\S]*invalid_client/);
    for (const kept of [SECRET, TOKEN]) expect(error.message).not.toContain(kept);
  });

  it.each(EACH)('%s: one the connection brought is its owner’s to mend (2)', async (provider) => {
    const error = await thrownBy(PROVIDERS[provider]('their-own', 401, REFUSED[provider]));
    expect(statedFailureCategoryOf(error)).toBeUndefined();
    expect(filedAs(error)).toBe('auth_expired');
    expect(error.message).not.toMatch(/Ownpace's own/);
  });

  it.each(EACH)('%s: a sign-in that ended is the person’s, with our application too (3)', async (provider) => {
    const error = await thrownBy(PROVIDERS[provider](`ours-at-${provider}`, 400, ENDED));
    expect(statedFailureCategoryOf(error)).toBeUndefined();
    expect(filedAs(error)).toBe('auth_expired');
  });

  it.each(EACH)('%s: on the appliance nothing is stated, and its owner reads the words (4)', async (provider) => {
    onTheAppliance();
    const error = await thrownBy(PROVIDERS[provider](`ours-at-${provider}`, 401, REFUSED[provider]));
    expect(statedFailureCategoryOf(error)).toBeUndefined();
    expect(error.message).toContain('invalid_client');
    expect(error.message).not.toMatch(/Ownpace's own/);
  });

  it.each(EACH)('%s: a page that only mentions the code is no error document (5)', async (provider) => {
    const error = await thrownBy(PROVIDERS[provider](`ours-at-${provider}`, 401, '<html>invalid_client</html>'));
    expect(statedFailureCategoryOf(error)).toBeUndefined();
  });

  it('a client Google has deleted is refused as one it does not accept (1)', async () => {
    const error = await thrownBy(
      PROVIDERS.google('ours-at-google', 401, '{"error":"deleted_client","error_description":"The OAuth client was deleted."}'),
    );
    expect(statedFailureCategoryOf(error)).toBe('fault_on_our_side');
  });

  it('an answer longer than the message keeps is still read whole (1)', async () => {
    const long = JSON.stringify({ error_description: 'x'.repeat(2000), error: 'invalid_client' });
    const error = await thrownBy(PROVIDERS.google('ours-at-google', 401, long));
    expect(statedFailureCategoryOf(error)).toBe('fault_on_our_side');
  });

  it('keeps that it is ours when a pass wraps it', async () => {
    const error = await thrownBy(PROVIDERS.microsoft('ours-at-microsoft', 401, REFUSED.microsoft));
    const wrapped = new Error('listing the folders failed', { cause: error });
    expect(isOurApplicationRefused(wrapped)).toBe(true);
    expect(statedFailureCategoryOf(wrapped)).toBe('fault_on_our_side');
    expect(isOurApplicationRefused(new Error('something else'))).toBe(false);
  });
});

describe('Cirrux, whose client is this deployment’s for every account (ADR-0052)', () => {
  /** A Drive sign-in stored for one account, whose refresh Cirrux answers as given. */
  const refreshAnswered = (status: number, body: string) => {
    const store: RotatingGrantStore = {
      rotate: async (use) => {
        const outcome = await use(TOKEN);
        if (outcome.kind === 'rotated') return outcome.value;
        throw outcome.error;
      },
    };
    return new CirruxTokenProvider({
      clientId: 'ours-at-cirrux',
      store,
      fetchImpl: async () => new Response(body, { status }),
    }).getAccessToken();
  };

  it('a client Cirrux does not know is ours on managed, and the sign-in’s on the appliance (1, 4)', async () => {
    const said = '{"error":"invalid_client"}';
    expect(statedFailureCategoryOf(await thrownBy(refreshAnswered(401, said)))).toBe('fault_on_our_side');
    onTheAppliance();
    expect(statedFailureCategoryOf(await thrownBy(refreshAnswered(401, said)))).toBe('auth_expired');
  });

  it('a sign-in that ended stays the person’s (3)', async () => {
    expect(statedFailureCategoryOf(await thrownBy(refreshAnswered(400, '{"error":"invalid_grant"}')))).toBe('auth_expired');
  });
});
