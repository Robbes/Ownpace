// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY MICROSOFT SOURCE A PASS BUILDS HANDS ITS TOKEN PROVIDER THE KEEPER
 * (ADR-0052, amended 2026-12-22; 0006 §AG).
 *
 * A pass stores Microsoft's new refresh token where the token it redeemed was
 * read, through `TokenProviderConfig.keepSuccessor`. Six seams build a token
 * provider from a stored grant: Graph mail (by config type and by the account
 * kind's mail face), IMAP with an Entra registration, the Graph fallback
 * behind IMAP, and the calendar, contact, file and task faces. A seam that
 * forgot it would leave that face's grant to end on its first token's 90 days
 * while the others lived on, which is the fan-out this file's neighbours were
 * written against. So each is built here with `createTokenProvider` recorded,
 * and each must hand over the very keeper it was given; an application flow
 * (a secret, no refresh token) hands over none.
 *
 * And `microsoftGrantHome`: the migration's own grant wins where its record
 * carries a refresh token, as the merge does; else the connection's; else
 * there is nowhere to store.
 */

import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import type { TokenProviderConfig } from '@openmig/shared';
import { SecretStore, initSecretStore } from '@openmig/core/secret-store';

const configs: TokenProviderConfig[] = [];

vi.mock('@openmig/connectors', async (importOriginal) => {
  const real = await importOriginal<typeof import('@openmig/connectors')>();
  return {
    ...real,
    createTokenProvider: (config: TokenProviderConfig) => {
      configs.push(config);
      return real.createTokenProvider(config);
    },
  };
});

const {
  buildCalendarSourceFromConnection,
  buildContactSourceFromConnection,
  buildFileSourceFromConnection,
  buildSourceConnectorFromCredentials,
  buildTaskSourceFromConnection,
} = await import('./build-deps-from-mapping.ts');
const { microsoftGrantHome } = await import('./microsoft-grant-keeper.ts');

const GRANTED = { clientId: 'entra-app-id', refreshToken: 'the-refresh-token', tenantId: 'contoso.example' };
const keeper = async (): Promise<void> => {};

beforeAll(() => {
  process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  initSecretStore();
});

beforeEach(() => {
  configs.length = 0;
});

/** The keeper every recorded provider was handed, one entry per provider built. */
const handed = () => configs.map((c) => c.keepSuccessor);

describe('each Microsoft source a pass builds hands its keeper on', () => {
  const microsoft = (keepSuccessor?: typeof keeper) => ({
    config: { user: 'someone@contoso.example' } as Record<string, unknown>,
    creds: GRANTED,
    kind: 'microsoft',
    ...(keepSuccessor ? { keepSuccessor } : {}),
  });

  it('Graph mail, by its config type and as the account kind’s mail face', () => {
    buildSourceConnectorFromCredentials({ type: 'graph-mail', tenantId: 'contoso.example' }, GRANTED, undefined, undefined, keeper);
    buildSourceConnectorFromCredentials({ type: 'microsoft', user: 'someone@contoso.example' }, GRANTED, undefined, undefined, keeper);
    expect(handed()).toEqual([keeper, keeper]);
  });

  it('IMAP with an Entra registration, and the Graph source behind it once IMAP is refused', () => {
    const source = buildSourceConnectorFromCredentials(
      {
        type: 'imap-oauth2',
        host: 'outlook.office365.com',
        port: 993,
        user: 'someone@contoso.example',
        auth: { kind: 'xoauth2', tokenFromEnv: 'UNUSED_THE_ROW_HOLDS_A_REGISTRATION' },
      },
      GRANTED,
      undefined,
      undefined,
      keeper,
    );
    expect(handed()).toEqual([keeper]);
    // The fallback builds its Graph source only when IMAP is refused
    // (`MailSourceWithGraphFallback`); reach it the way the fallback does,
    // through the builder it was handed.
    const fallback = (source as unknown as { buildGraph?: () => unknown }).buildGraph;
    expect(typeof fallback, 'a tenant, a client and a refresh token wrap IMAP in the fallback').toBe('function');
    fallback!();
    expect(handed()).toEqual([keeper, keeper]);
  });

  it('the calendar, contact, file and task faces', () => {
    buildCalendarSourceFromConnection(microsoft(keeper), undefined);
    buildContactSourceFromConnection(microsoft(keeper), undefined);
    buildFileSourceFromConnection(microsoft(keeper), undefined);
    buildTaskSourceFromConnection(microsoft(keeper), undefined);
    expect(handed()).toEqual([keeper, keeper, keeper, keeper]);
  });

  it('a Test, which passes no keeper, builds a provider with none', () => {
    buildSourceConnectorFromCredentials({ type: 'microsoft', user: 'someone@contoso.example' }, GRANTED);
    buildCalendarSourceFromConnection(microsoft(), undefined);
    expect(handed()).toEqual([undefined, undefined]);
  });

  it('an application flow, a secret and no refresh token, hands over none: it has no successor to keep', () => {
    const app = { clientId: 'entra-app-id', clientSecret: 'entra-secret' };
    buildSourceConnectorFromCredentials({ type: 'graph-mail', tenantId: 'contoso.example' }, app, undefined, undefined, keeper);
    buildCalendarSourceFromConnection(
      { config: { user: 'someone@contoso.example' }, creds: { ...app, tenantId: 'contoso.example' }, kind: 'microsoft', keepSuccessor: keeper },
      undefined,
    );
    expect(handed().every((k) => k === undefined)).toBe(true);
  });
});

describe('where the token a pass redeems is kept', () => {
  const ids = { mappingId: 'the-migration', connectionId: 'the-account' };
  const sealed = (creds: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(creds).encrypted);

  it("the migration's own grant, where its record carries a refresh token: it wins the merge too", () => {
    expect(microsoftGrantHome(ids, { refreshToken: 'the-accounts-own' }, sealed({ refreshToken: 'the-persons' }))).toEqual({
      at: 'mapping',
      mappingId: 'the-migration',
    });
  });

  it("the connection's, where the migration's record has none", () => {
    expect(microsoftGrantHome(ids, { refreshToken: 'the-accounts-own' }, sealed({ tenantId: 'contoso.example' }))).toEqual({
      at: 'connection',
      connectionId: 'the-account',
    });
    expect(microsoftGrantHome(ids, { refreshToken: 'the-accounts-own' }, null)).toEqual({
      at: 'connection',
      connectionId: 'the-account',
    });
  });

  it('nowhere, for a secret alone, a blank token, or credentials kept outside a row', () => {
    expect(microsoftGrantHome(ids, { clientSecret: 'entra-secret' }, null)).toBeUndefined();
    expect(microsoftGrantHome(ids, { refreshToken: '  ' }, sealed({ refreshToken: '' }))).toBeUndefined();
    expect(microsoftGrantHome(ids, undefined, null)).toBeUndefined();
  });
});
