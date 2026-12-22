// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The three Graph domain sources, finally wired (workplan 0054).
 *
 * `GraphCalendarSource`, `GraphContactsSource` and `GraphDriveSource` have
 * existed in `@openmig/connectors` — implemented, unit-tested, exported — with
 * ZERO production call sites: config types that parsed (`graph-calendar`,
 * `graph-contacts`) fell through to the DAV endpoint resolver, which demands
 * a URL and a password a Graph config does not have, and OneDrive
 * (`graph-drive`) had no config type at all. The feature matrix listed the
 * first two as working; the matrix's own rule ("when this document and the
 * code disagree, the code is right") applied to itself.
 *
 * This factory is the missing seam, shaped exactly like the mail one
 * (`buildGraphMailSourceFrom`): the same Entra app registration, the same two
 * flows chosen by what is set — a refresh token selects the delegated
 * per-product scope, a client secret selects client-credentials with
 * `.default` — and the same refusal when a `mailbox` (a /users/{address}
 * read, application permissions only) is combined with the delegated flow.
 */

import { delegatedFlowCannotReadMailbox, entraClientIdMissing, entraFlowNotChosen, microsoftTokenEndpoint } from '@openmig/shared';
import type {
  CalendarSource,
  ContactSource,
  FileSource,
  ThrottleLimiter,
} from '@openmig/shared';
import {
  GraphCalendarSource,
  GraphContactsSource,
  GraphDriveSource,
  GraphTodoSource,
  createTokenProvider,
} from '@openmig/connectors';

/** Where the read is aimed: the tenant, and optionally WHOSE store (/users). */
export interface GraphDomainEndpoint {
  readonly tenantId: string;
  readonly baseUrl?: string | undefined;
  readonly mailbox?: string | undefined;
}

/** The Entra registration's values, as the caller found them. */
export interface GraphEntraCredsAsFound {
  readonly clientId?: string | undefined;
  readonly clientSecret?: string | undefined;
  readonly refreshToken?: string | undefined;
  /**
   * Where Microsoft's new refresh token is stored, for a pass that knows the
   * row its token was read from (`microsoftSuccessorKeeper`, ADR-0052 as
   * amended 2026-12-22). Absent, the successor is kept in memory only.
   */
  readonly keepSuccessor?: ((successor: string, redeemed: string) => Promise<void>) | undefined;
}

/**
 * WHICH WORDS A REFUSAL USES, because the two editions have different ones.
 *
 * The appliance reads `OAUTH2_*` from its environment; a managed connection
 * carries `clientId`/`clientSecret`/`refreshToken` in its encrypted credential
 * store. Hard rule 5 says the two editions refuse for the same reasons — it
 * does not say they refuse in the same vocabulary, and they must not: telling
 * a managed operator to set `OAUTH2_CLIENT_SECRET` is advice they cannot act
 * on. `buildGraphMailSourceFromCredentials` already fixed exactly this for the
 * mail face and its comment says so in as many words; the other three faces
 * had no managed caller to fix it for until 0114 T5a.
 */
export interface GraphFieldNaming {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly refreshToken: string;
}

/** The appliance's words — the default, because it is the older caller. */
export const ENV_GRAPH_FIELD_NAMING: GraphFieldNaming = {
  clientId: 'OAUTH2_CLIENT_ID',
  clientSecret: 'OAUTH2_CLIENT_SECRET',
  refreshToken: 'OAUTH2_REFRESH_TOKEN',
};

/** A managed connection's words — the keys in its credential store (0114 T5a). */
export const STORED_GRAPH_FIELD_NAMING: GraphFieldNaming = {
  clientId: 'clientId',
  clientSecret: 'clientSecret',
  refreshToken: 'refreshToken',
};

/** The delegated scope per product; client-credentials always uses `.default`. */
const DELEGATED_SCOPES = {
  calendar: 'https://graph.microsoft.com/Calendars.Read offline_access',
  contacts: 'https://graph.microsoft.com/Contacts.Read offline_access',
  drive: 'https://graph.microsoft.com/Files.Read offline_access',
  // Microsoft To Do (workplan 0114 T9): the fifth face, read-only like the rest.
  todo: 'https://graph.microsoft.com/Tasks.Read offline_access',
} as const;

function graphTokenProviderFor(
  product: keyof typeof DELEGATED_SCOPES,
  productLabel: string,
  endpoint: GraphDomainEndpoint,
  creds: GraphEntraCredsAsFound,
  naming: GraphFieldNaming,
) {
  return graphTokenProviderWithScope(DELEGATED_SCOPES[product], productLabel, endpoint, creds, naming);
}

/**
 * The same token provider, for a delegated scope that is not a face's: the
 * person's own profile, which Finish reads (`graph-profile-token.ts`, workplan
 * 0171 T10). Kept out of this file's scope table on purpose: this file is the
 * sync side, and `a-consent-that-asks-for-a-different-scope` pins that no sync
 * path asks an identity scope.
 */
export function graphTokenProviderWithScope(
  delegatedScope: string,
  productLabel: string,
  endpoint: GraphDomainEndpoint,
  creds: GraphEntraCredsAsFound,
  naming: GraphFieldNaming,
) {
  if (!creds.clientId) {
    throw entraClientIdMissing(productLabel, naming.clientId);
  }
  if (!creds.clientSecret && !creds.refreshToken) {
    throw entraFlowNotChosen(productLabel, naming.clientSecret, naming.refreshToken);
  }
  // The mail factory's lesson, verbatim in spirit: a /users/{address} read is
  // only possible under application permissions, and with a refresh token
  // present Graph answers an access-denied that says nothing about the cause.
  if (endpoint.mailbox !== undefined && creds.refreshToken) {
    // One sentence, not two. This said the same thing as the mail factory's
    // refusal in slightly different words — "the DELEGATED flow can only read"
    // against "that is the DELEGATED flow and can only read" — which is the
    // drift a shared contract exists to stop. `store` stays a parameter
    // because it genuinely differs: this factory also serves calendar,
    // contacts and drive, where "mailbox" would be wrong.
    throw delegatedFlowCannotReadMailbox({
      subject: productLabel,
      mailbox: endpoint.mailbox,
      refreshTokenField: naming.refreshToken,
      clientSecretField: naming.clientSecret,
      store: 'store',
    });
  }
  return createTokenProvider({
    tokenEndpoint: microsoftTokenEndpoint(endpoint.tenantId),
    clientId: creds.clientId,
    clientSecret: creds.clientSecret,
    refreshToken: creds.refreshToken,
    tenantId: endpoint.tenantId,
    scope: creds.refreshToken ? delegatedScope : 'https://graph.microsoft.com/.default',
    ...(creds.refreshToken && creds.keepSuccessor ? { keepSuccessor: creds.keepSuccessor } : {}),
  });
}

export function buildGraphCalendarSourceFrom(
  endpoint: GraphDomainEndpoint,
  creds: GraphEntraCredsAsFound,
  throttleLimiter?: ThrottleLimiter,
  naming: GraphFieldNaming = ENV_GRAPH_FIELD_NAMING,
): CalendarSource {
  const tokenProvider = graphTokenProviderFor('calendar', 'graph-calendar source', endpoint, creds, naming);
  return new GraphCalendarSource(tokenProvider, endpoint.tenantId, {
    ...(endpoint.baseUrl === undefined ? {} : { baseUrl: endpoint.baseUrl }),
    ...(throttleLimiter === undefined ? {} : { throttleLimiter }),
    ...(endpoint.mailbox === undefined ? {} : { mailbox: endpoint.mailbox }),
  });
}

export function buildGraphContactsSourceFrom(
  endpoint: GraphDomainEndpoint,
  creds: GraphEntraCredsAsFound,
  throttleLimiter?: ThrottleLimiter,
  naming: GraphFieldNaming = ENV_GRAPH_FIELD_NAMING,
): ContactSource {
  const tokenProvider = graphTokenProviderFor('contacts', 'graph-contacts source', endpoint, creds, naming);
  return new GraphContactsSource(tokenProvider, endpoint.tenantId, {
    ...(endpoint.baseUrl === undefined ? {} : { baseUrl: endpoint.baseUrl }),
    ...(throttleLimiter === undefined ? {} : { throttleLimiter }),
    ...(endpoint.mailbox === undefined ? {} : { mailbox: endpoint.mailbox }),
  });
}

/**
 * Microsoft To Do (workplan 0114 T9): the task face, answered in the calendar
 * source's shape because that is what the task domain reads (0113). The same
 * registration, the same two flows, the same refusals as the three above —
 * one more product in the scope table, and nothing else new here.
 */
export function buildGraphTodoSourceFrom(
  endpoint: GraphDomainEndpoint,
  creds: GraphEntraCredsAsFound,
  throttleLimiter?: ThrottleLimiter,
  naming: GraphFieldNaming = ENV_GRAPH_FIELD_NAMING,
): CalendarSource {
  const tokenProvider = graphTokenProviderFor('todo', 'graph-todo source', endpoint, creds, naming);
  return new GraphTodoSource(tokenProvider, endpoint.tenantId, {
    ...(endpoint.baseUrl === undefined ? {} : { baseUrl: endpoint.baseUrl }),
    ...(throttleLimiter === undefined ? {} : { throttleLimiter }),
    ...(endpoint.mailbox === undefined ? {} : { mailbox: endpoint.mailbox }),
  });
}

/** OneDrive/SharePoint (workplan 0054): the drive connector's different ctor shape, same seam. */
export function buildGraphDriveSourceFrom(
  endpoint: GraphDomainEndpoint,
  creds: GraphEntraCredsAsFound,
  throttleLimiter?: ThrottleLimiter,
  naming: GraphFieldNaming = ENV_GRAPH_FIELD_NAMING,
): FileSource {
  const tokenProvider = graphTokenProviderFor('drive', 'graph-drive source', endpoint, creds, naming);
  return new GraphDriveSource(
    {
      tokenProvider,
      tenantId: endpoint.tenantId,
      ...(endpoint.baseUrl === undefined ? {} : { baseUrl: endpoint.baseUrl }),
      ...(endpoint.mailbox === undefined ? {} : { mailbox: endpoint.mailbox }),
    },
    throttleLimiter,
  );
}

/** The env-specific half, shared by the three appliance build sites. */
export function graphEntraCredsFromEnv(): GraphEntraCredsAsFound {
  return {
    clientId: process.env.OAUTH2_CLIENT_ID,
    clientSecret: process.env.OAUTH2_CLIENT_SECRET,
    refreshToken: process.env.OAUTH2_REFRESH_TOKEN,
  };
}

/**
 * The stored kind of a Microsoft 365 account row (workplan 0114 T3).
 *
 * It lives HERE, beside the builders it names, rather than in
 * `microsoft-account-test.ts` where it was written. That file imports
 * `build-deps-from-mapping.ts`, so anything the build path needs from it is a
 * cycle — and the build path needs exactly this, to know whose deployment
 * application a row leans on (`deployment-application.ts`). This module
 * imports nothing local at all, which makes it the one place the name can be
 * read from without pointing a dependency backwards.
 */
export const MICROSOFT_ACCOUNT_KIND = 'microsoft';

export function isMicrosoftGrantKind(kind: string): boolean {
  return kind === MICROSOFT_ACCOUNT_KIND;
}
