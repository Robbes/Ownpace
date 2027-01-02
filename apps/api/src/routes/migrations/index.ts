// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Migration Management Routes
 * 
 * CRUD operations for migrations, sync triggers, and run history.
 * Its jobs go to pg-boss, through `enqueue-unless-held.ts`.
 */

import { Router } from 'express';
import { idsThatAreNoUuid } from '../../an-id-that-is-no-uuid.ts';
import type { Response } from 'express';
import { z } from 'zod';
import { authenticate, getDbPool, requireRole, withTenantDb } from '../../middleware/auth.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import { recordMappingStatusChange } from './mapping-status-audit.ts';
import { readsAPersonsGrant } from './whose-data.ts';
import {
  PathsNeedAYes,
  activateAddedPath,
  endOrKeepDataType,
  movePathsWithMapping,
  pathsNeedAYesFields,
  stopOrResumeDataType,
} from './path-lifecycle-wiring.ts';

/**
 * A start past the agreed tier's paths, answered as the refusal it is (workplan
 * 0109 T6): 409 with the numbers and the tier that runs them, never a 500.
 * Every door that takes slots asks this first in its catch.
 */
function refusedPastTheTier(res: Response, error: unknown): boolean {
  if (!(error instanceof PathsNeedAYes)) return false;
  writeRefusal(res, 409, { error: 'paths_need_a_yes', message: error.message }, pathsNeedAYesFields(error));
  return true;
}
import { eq, and, desc, isNull } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import {
  PgMigrationStatusStore,
  PgLedger,
  RunStore,
  CutoverStore,
  PATH_ADDED_ACTION,
  startingOverStep,
  startOverOf,
  whoWaitsForAnother,
  pathEndingChoices,
  pathEndingRefusalReason,
  pathStopRefusalReason,
  type PathEnding,
  readPathStopFacts,
  pathStopChoices,
  readGraceEnds,
  readPathPhases,
  applyNewAddressesHere,
} from '@openmig/ledger';
import {
  A_TEST_IS_NOT_FINISHED,
  A_TEST_IS_NOT_SWITCHED_OVER,
  ARCHIVE_PROVIDERS,
  ARCHIVE_PROVIDER_ORIGINS,
  ARCHIVE_WHERE,
  archiveInTargetRefusal,
  archiveProviderName,
  asMappingId,
  asTenantId,
  buildDomainStatusReports,
  checkFactsOf,
  DISCOVERY_DOMAINS,
  discoveryForSelection,
  withheldDiscovery,
  withheldRun,
  domainProgressOf,
  foundByDomain,
  grantWithdrawnRefusal,
  isArchiveProvider,
  isProviderAccountKind,
  log,
  messagePair,
  newReference,
  nothingToCopyAgain,
  parseArchiveSource,
  recordAppEvent,
  storesItsMailServer,
  signsInToMailApart,
  missingMailLogin,
  halfMailLogin,
  halfMailLoginRefusal,
  targetCredentialRecord,
  ADDRESS_PRESS_NAMES_NO_TABLE,
  ADDRESS_TABLE_MOVED,
} from '@openmig/shared';
import { SecretStore } from '@openmig/core/secret-store';
import {
  A_FINISHED_MIGRATION_COPIES_NOTHING_MORE,
  A_RECENT_ONLY_MIGRATION_IS_NOT_SWITCHED_OVER,
  CALENDARS_FIELD,
  CALENDARS_OF_A_NEW_MIGRATION,
  RECENT_ONLY_FIELD,
  RECENT_WINDOW_DAYS,
  SOURCE_TYPE_DOMAINS,
  copiesOnlyRecent,
  isWindowedDomain,
  parseCalendars,
  parseRecentOnly,
  readWindowView,
  recentOnlyIsSwitchedOver,
  withoutTheMigrationsOwn,
  type Bilingual,
} from '@openmig/shared';
import { PgCursorStore } from '@openmig/ledger';
import { HttpTokenRevoker } from '@openmig/connectors';
import { revokeCredentialRow } from '@openmig/orchestration/revoke-stored-credentials';
import { hasBeenReadBack } from '@openmig/orchestration/confirmed-list-read';
import type { TokenRevoker } from '@openmig/shared';
import { cutoverBeginRefusal, prepareTransition } from '@openmig/core/cutover-state';
import { enqueueFailedSentence, enqueueUnlessHeld } from '../../enqueue-unless-held.ts';
import { countEverythingAgain, forgetWhatTheWindowSaid } from './copy-everything.ts';
import { recordWhatChanged } from './what-a-change-changed.ts';
import { freePaceRefusal, paceFor, paceOfOrganisation, scheduleRefusalAtPace } from './free-pace.ts';
import { whichWaitTheirTurn } from './waits-its-turn.ts';
import { keepRoute } from './keep.ts';
import { recordVisit } from './visits.ts';
import { pressSyncNow } from './sync-now.ts';
import { refusedAsClosed } from '../../closed-organisation.ts';
import { refusedUntilAccepted } from '../../conditions-not-accepted.ts';
import type {
  DropboxNativeFilePolicies,
  GoogleNativeFilePolicy,
  MappingId,
  MigrationProgressReport,
  StartingOverStep,
  NativeFilePolicies,
  ProgressReport,
  TenantId,
} from '@openmig/shared';
import {
  resolveSyncJob,
  resolveCutoverJob,
  resolveDiscoveryJob,
  discoveryTriggerOptions,
} from './job-resolution.ts';
import {
  listDropboxSharedFolders,
  listGoogleSharedDrives,
  listGoogleSharedFolders,
  probeSourceConnection,
  probeTargetConnection,
} from '@openmig/orchestration/probe-connection';
import { SCHEDULE_FLOOR_MINUTES, shortestGapMinutes } from '@openmig/orchestration/sync-due';
// The §11.2 decision queues and the decisions on them (ADR-0026). Mounted on
// this same router so they sit under /api/migrations/:mappingId/... alongside
// discovery and start, which is where the appliance's equivalents live too.
import operatingRoutes from './operating-routes.ts';
// One reading of a verification run, shared with the progress read (0154 T1 (b)).
import { runReportOf } from './operating-routes.ts';
// The account kind's scope set, from the same table the consent screen uses
// (workplan 0106 T3b) — so the door demands what the consent asked for.
import { googleAccountScopeSentence } from './google-account-consent.ts';
import googleOauthRoutes from './google-oauth-routes.ts';
import dropboxOauthRoutes from './dropbox-oauth-routes.ts';
import microsoftOauthRoutes from './microsoft-oauth-routes.ts';
import cirruxOauthRoutes from './cirrux-oauth-routes.ts';
// The owner's grant-link surface (workplan 0108 T3): issue, list, revoke, all
// under /api/migrations/:mappingId/links. The link HOLDER's routes are not
// here and never will be — they authenticate a link, not a session, so they
// live behind their own middleware rather than behind `authenticate`.
import linkRoutes from './link-routes.ts';
import finishChecksRoutes from './finish-checks-routes.ts';
import { mailThatItIsFinished } from './finish-mail.ts';
import startOverRoutes from './start-over-routes.ts';
import { notWhileItStartsOver } from './not-while-it-starts-over.ts';
import destinationSpaceRoutes from './destination-space-route.ts';
import { awaitingGrantRefusal } from './grant-link-readiness.ts';
import { readGrantRows, storedCredentials } from './grant-subject.ts';
import { credentialKeys } from './person-grant-subject.ts';
import { startsWhenGrantedFor } from './start-when-granted.ts';
// Its own module since 2026-09-23 (0108 T8a): the grant page names the same
// accounts the detail route does, and importing this router to reach it would
// load every migration route to answer one question.
import { accountOnConnection } from './account-on-connection.ts';
import { nameToSave } from './signed-in-account.ts';
import { holdTheCap, maxMigrationsPerOrganisationFromEnv, PastTheCap } from './migration-cap.ts';
import { addMigrationToPerson, migrationReceivingRefusal, readStopped, receivingRefusal, testMarkerOfOrganisation } from '@openmig/managed';
import { PERSON_NOT_FOUND } from '../account-for-a-person.ts';
export { accountOnConnection };
import {
  DISTRIBUTION_D_NOT_A_MAPPING,
  grantableTargetFaces,
  grantedTargetFacesOf,
  targetDomainRefusal,
  parseTargetFolderPrefix,
  sourceDomainRefusal,
  providerAccountDomains,
  googleDeploymentClient,
  halfGoogleClientPairProblem,
  halfDropboxClientPairProblem,
  dropboxDeploymentClient,
  microsoftDeploymentClient,
  halfMicrosoftClientPairProblem,
  isAddress,
  isMicrosoftTenant,
  MICROSOFT_TENANT_FORMS,
  providerClientFacts,
  resolveGoogleClient,
  resolveDropboxClient,
  parseDropboxSource,
  parseGoogleDriveSource,
  carriesGoogleNativeFiles,
  refusalsFor,
  type RevisableField,
  ConfigError,
  describeCronScheduleProblem,
  credentialFieldsFor,
  measuredNoRefusal,
  AN_ENDED_MIGRATION_IS_NOT_STARTED,
  isAfterCutover,
  kindAdditionRefusal,
  kindChoices,
  updateTransition,
  PASS_RUNNING_STATES,
} from '@openmig/shared';
import { serverFault } from '../../server-fault.ts';
import { writeRefusal } from '../../write-refusal.ts';
import { NO_SUCH_MIGRATION, NOT_FOUND_BY_ID } from './not-found-by-id.ts';
import { refuseInvalid } from '../../refuse-invalid.ts';
import { probeAnswers } from '../../probe-answer.ts';
import { readFailureAnswers } from '../../failure-answer.ts';
import { refusedOverTestLimit } from '../../probe-limit.ts';
import { archiveOnServerRefusal } from '../archive-on-the-server.ts';
import { hasCopiedAnything, isAnotherFolder, prefixClash, revisedRoot, rootRevision } from './revise-root.ts';

/** Take the first row of a RETURNING result or fail loudly (no silent nulls). */
function firstOrThrow<T>(rows: T[], what: string): T {
  const row = rows[0];
  if (!row) {
    throw new Error(`failed to create ${what}`);
  }
  return row;
}

/** Map the web source type to a connection.kind (protocol-based). */
export function sourceKindFor(
  sourceType: 'imap' | 'oauth2' | 'graph' | 'microsoft' | 'apple' | 'google-drive' | 'gmail' | 'google-calendar' | 'google-contacts' | 'google' | 'dropbox' | 'box' | 'archive' | 'caldav' | 'carddav' | 'webdav',
): 'imap' | 'o365' | 'google_drive' | 'gmail' | 'google_calendar' | 'google_contacts' | 'google' | 'microsoft' | 'apple' | 'dropbox' | 'box' | 'archive' | 'caldav' | 'carddav' | 'webdav' {
  // 'google_drive' is the CHECK-constrained connection.kind migration 0008
  // added, and the literal build-deps-from-mapping branches on
  // (GOOGLE_DRIVE_CONNECTION_KIND) — underscore, unlike the wizard's hyphen,
  // because connection.kind predates the wizard vocabulary.
  if (sourceType === 'google-drive') return 'google_drive';
  // 'gmail' joined the CHECK in migration 0012 (workplan 0044). Not 'imap',
  // although the transport is: the credential shape is a Google OAuth client,
  // and the row's kind is what tells the credential validation that.
  if (sourceType === 'gmail') return 'gmail';
  // Same shape for the Google DAV pair (workplan 0045, migration 0015).
  if (sourceType === 'google-calendar') return 'google_calendar';
  // 'dropbox' joined the CHECK in migration 0018 (workplan 0055).
  if (sourceType === 'dropbox') return 'dropbox';
  // 'box' joined the CHECK in migration 0019 (workplan 0056).
  if (sourceType === 'box') return 'box';
  if (sourceType === 'google-contacts') return 'google_contacts';
  // The ACCOUNT kind (workplan 0106 T3b, migration 0034). No underscore to
  // translate: the wizard word and the connection kind are the same word,
  // which is why `wizardTypeForConnectionKind` needs no case for it either.
  if (sourceType === 'google') return 'google';
  // The Microsoft ACCOUNT kind (workplan 0114, migration 0037). Same shape as
  // `google` above and for the same reason: new on both sides at once, so the
  // wizard word and the connection kind are one word. NOT 'o365' — that kind
  // means "the customer's own Entra registration", which is the credential
  // shape `oauth2` and `graph` carry and this row deliberately does not.
  if (sourceType === 'microsoft') return 'microsoft';
  // The Apple ACCOUNT kind (workplan 0115, migration 0038). One word on both
  // sides again — and NOT 'imap', although its mail face is IMAP. The kind is
  // what tells the credential validation that this row carries an
  // app-specific password reaching three protocols, rather than one host and
  // port somebody typed; a `imap` row would ask for the wrong things and
  // reach one face of the four.
  if (sourceType === 'apple') return 'apple';
  // The EXPORT ARCHIVE (workplan 0116 T1, migration 0039). One word on both
  // sides, like the three account kinds above — and unlike them it is not an
  // account at all: the row's credential is a path, and WHICH export it is
  // lives in the config so a third export needs no nineteenth kind here.
  if (sourceType === 'archive') return 'archive';
  // THE DAV PROTOCOLS (workplan 0169). One word on both sides, and kinds the
  // CHECK has carried since the baseline, because the DAV targets store them:
  // no migration. `sourceFaceBuilder` gives an unclaimed kind the protocol
  // default, `dav`, for every face but mail, which is the builder these are.
  if (sourceType === 'caldav' || sourceType === 'carddav' || sourceType === 'webdav') return sourceType;
  return sourceType === 'imap' ? 'imap' : 'o365';
}

/**
 * Whose account it is, for the two kinds whose engine shape does not need it:
 * the single Google Drive card and Dropbox. Their forms ask for the address as
 * every other does, and until 2026-12-23 it was dropped here, so nothing could
 * compare a later sign-in with it and a grant link had no account to name. No
 * pass reads it: both read the account that signed in. A name that is no
 * address is still not kept, since nothing can be compared with one.
 */
function addressOf(cfg: { readonly username?: string | undefined }): { readonly user?: string } {
  const user = (cfg.username ?? '').trim();
  return isAddress(user) ? { user } : {};
}

/**
 * The source connection's config JSONB, in the ENGINE's own shape —
 * build-deps-from-mapping.ts casts this straight to shared's `SourceConfig`
 * and branches on `type`. Until 2026-08-10 create stored `{host, port,
 * useSsl}` with no `type` and no `user`, so the worker's mail path refused
 * every wizard-created mapping at build time ("got: undefined"); only the dev
 * seed script wrote a config a sync pass could open. host/port/useSsl remain
 * present where they mean something because the GET detail route spreads this
 * object (with the password masked) as its echo.
 */
export function sourceConnectionConfig(
  body: Pick<z.infer<typeof CreateMappingSchema>, 'sourceType' | 'sourceConfig'>,
): Record<string, unknown> {
  const cfg = body.sourceConfig;
  if (body.sourceType === 'google-drive') {
    // Stored in the ENGINE's own shape and validated by the SAME parser the
    // appliance's mapping file goes through (hard rule 5): a nativeFilePolicy
    // one edition refuses must not be one the other stores and ignores.
    // parseGoogleDriveSource throws ConfigError on garbage; the route's
    // superRefine has already refused it with a field-anchored message, so a
    // throw here would be a coding error, not an input error.
    return parseGoogleDriveSource({
      type: 'google-drive',
      ...addressOf(cfg),
      ...(cfg.rootFolderId ? { rootFolderId: cfg.rootFolderId } : {}),
      ...exportFormatOf(cfg),
    }) as unknown as Record<string, unknown>;
  }
  if (body.sourceType === 'dropbox') {
    // WHERE the migration is rooted, and the format its Paper docs arrive in
    // (workplan 0150 T3 (c)); credentials live encrypted on the connection.
    // Engine shape, through the parser the appliance's mapping file goes
    // through (hard rule 5): until this, a format sent here was dropped in
    // silence. The superRefine has already refused an unreadable one.
    return {
      ...parseDropboxSource({
        ...(cfg.rootPath ? { rootPath: cfg.rootPath } : {}),
        ...dropboxFormatOverride(cfg),
      }),
      ...addressOf(cfg),
    };
  }
  if (body.sourceType === 'archive') {
    // WHICH export and WHERE — and nothing encrypted beside it, because there
    // is nothing on an archive connection to encrypt (0116 T1). Run through
    // the SHARED parser, like `google-drive` above and for the same reason
    // (hard rule 5): an unknown `provider` the appliance's mapping file would
    // refuse must not be one this door stores. The superRefine has already
    // said so with a field-anchored message, so a throw here is a coding
    // error rather than an input one.
    //
    // AND WHICH STORE THE PATH IS IN (0148 T9). This passed `provider` and
    // `path` only, so a posted `where` was dropped here and every archive was
    // stored as a path on the machine running the pass — the one place a
    // managed pass cannot read (0136 T5). Passed through as it came: absent
    // stays absent, which the parser reads as `disk`.
    return parseArchiveSource({
      provider: cfg.provider,
      path: cfg.path,
      ...(cfg.where === undefined ? {} : { where: cfg.where }),
      // And HOW MANY PARTS, for Apple's export (0171 T2): the reader counts
      // against it, so a count dropped here is a missing part never noticed.
      ...(cfg.parts === undefined ? {} : { parts: cfg.parts }),
    }) as unknown as Record<string, unknown>;
  }
  if (body.sourceType === 'box') {
    // WHERE it is rooted and WHOSE files (the CCG subject — one subject per
    // mapping, never a secret); the client id + secret live encrypted.
    return {
      type: 'box',
      userId: cfg.userId!,
      ...(cfg.rootFolderId ? { rootFolderId: cfg.rootFolderId } : {}),
    };
  }
  if (body.sourceType === 'gmail') {
    // Everything else is fixed by Google (imap.gmail.com:993, XOAUTH2) or
    // lives in the encrypted credentials — the config carries only WHOSE
    // mailbox this is. Stored in the engine's own shape: the worker casts
    // this to shared's SourceConfig and branches on `type`.
    return { type: 'gmail', user: cfg.username };
  }
  if (body.sourceType === 'google-calendar') {
    // Same one-field shape (workplan 0045): the CalDAV principal URL is
    // derived from the address; credentials live encrypted on the connection.
    return { type: 'google-calendar', user: cfg.username };
  }
  if (body.sourceType === 'google-contacts') {
    return { type: 'google-contacts', user: cfg.username };
  }
  // EVERY PROVIDER ACCOUNT, not one of them (workplan 0115 T9).
  //
  // An account row serves several faces from ONE address, and which faces it
  // serves is the mapping's ticked domains crossed with
  // `PROVIDER_ACCOUNT_DOMAINS` — never something stored here. So the config is
  // the kind and the address and nothing else: no host, because an account
  // kind's endpoints are the provider's (published, or discovered), and no
  // port for the same reason.
  //
  // This read `sourceType === 'google'` alone, and `microsoft` and `apple`
  // fell through to the Azure catch-all at the bottom — which stored them as
  // `{type: 'imap-oauth2', host: undefined, tls, useSsl}`. **An O365
  // IMAP+XOAUTH2 mail source**, for an account whose faces are Graph builders
  // in one case and DAV+IMAP in the other, with no host, no tenant and no
  // client. Nothing failed where anybody would see it, because
  // `sourceFaceBuilder` branches on the connection's KIND and never on this
  // `type` — which is exactly why it lasted. What it did reach: the GET detail
  // route echoes this object, so the row identified itself as a product it is
  // not, and the rotate panel prefills from it.
  //
  // The type is stored for the reason `google`'s own comment gave (0106 T3b)
  // and the two silent kinds proved: a config that cannot identify its row is
  // one nobody can read back, and one that identifies it WRONGLY is worse.
  if (isProviderAccountKind(body.sourceType)) {
    return {
      type: body.sourceType,
      user: cfg.username,
      // AND WHAT BECOMES OF ITS GOOGLE DOCS, where the account has files
      // (owner's live run, 2026-09-17). The account kind's file face is the
      // Drive connector — `parseGoogleDriveSource` reads this blob on the way
      // in, so a policy stored here is the policy that migration exports with.
      // Until the wizard could offer it, every Doc was left behind under the
      // `refuse` default and no screen could say otherwise.
      //
      // Through the SHARED parser like `google-drive` above, for the reason
      // hard rule 5 gives: a value one edition refuses must not be one the
      // other stores and ignores. The superRefine has already refused garbage
      // with a field-anchored message, so a throw here is a coding error.
      ...(carriesGoogleNativeFiles(body.sourceType) ? exportFormatOf(cfg) : {}),
    };
  }
  if (body.sourceType === 'caldav' || body.sourceType === 'carddav' || body.sourceType === 'webdav') {
    // A DAV SOURCE (workplan 0169), in the shape a DAV TARGET stores
    // (`targetConnectionConfig`) and `davUrl` reads: host, port and TLS, and
    // the base URL where one was typed, which wins over host and port. No
    // `type`: nothing on the DAV path branches on one, and the mail path that
    // does never opens a DAV row. The login is the encrypted credential's.
    return {
      host: cfg.host,
      port: cfg.port,
      useSsl: cfg.useSsl,
      ...(cfg.url?.trim() ? { url: cfg.url.trim() } : {}),
    };
  }
  if (body.sourceType === 'graph') {
    // Graph REST transport: the tenant + mailbox are the address — there is
    // no host. The wizard's source username is the mailbox UPN; an app-only
    // (client-credentials) token reads /users/{mailbox}, never /me.
    return { type: 'graph-mail', tenantId: cfg.tenantId, mailbox: cfg.username };
  }
  if (body.sourceType === 'oauth2') {
    // IMAP + XOAUTH2 against O365 (ADR-0006: IMAP primary, Graph fallback).
    // O365's IMAP endpoint is fixed; asking the operator to type it would
    // only invite typos, so it is a default, not a question.
    return {
      type: 'imap-oauth2',
      host: cfg.host ?? 'outlook.office365.com',
      port: cfg.port ?? 993,
      user: cfg.username,
      tls: true,
      useSsl: true,
    };
  }
  return {
    type: 'imap-oauth2',
    host: cfg.host,
    port: cfg.port,
    user: cfg.username,
    tls: cfg.useSsl,
    useSsl: cfg.useSsl,
  };
}

/**
 * The target connection's config JSONB — same reason as the source: the
 * worker's mail path branches on `type` (jmap → baseUrl+user, imap →
 * imap-dav). The DAV targets keep the plain shape: their domain path builds
 * its URL from host/port/useSsl via `davUrl()` and never reads a `type`.
 */
/**
 * The credential keys a GOOGLE source must carry, given what this deployment
 * already has (ADR-0041, owner decision 2026-09-01 — option B).
 *
 * A deployment that registered its own Google application configures it once
 * (`GOOGLE_OAUTH_CLIENT_ID`/`GOOGLE_OAUTH_CLIENT_SECRET`) and the connection
 * stores NEITHER — the client is read at the moment a token is minted, so
 * rotating it is one `.env` edit rather than an edit per connection. So the
 * create door stops demanding what nobody has to type.
 *
 * THE REFRESH TOKEN IS NEVER OPTIONAL. It is the per-account half — the thing
 * that says whose data this is and what they consented to — and no
 * deployment-wide value can stand in for it.
 *
 * A CALLER MAY STILL SEND BOTH, and their values win everywhere downstream:
 * owning a client is a real choice and this must not take it away. What is
 * dropped is only the DEMAND.
 *
 * `google-drive`, `gmail`, `google-calendar`, `google-contacts` and the
 * `google` account share this one list, because four demands that could
 * disagree are four chances to refuse a connection the run path would have
 * accepted. Dropbox and Box are deliberately NOT here: they store their own
 * app key and secret under the same two key names, and a Google application is
 * not a Dropbox app.
 *
 * READ PER REQUEST, not at import: an operator who sets the variables and
 * restarts the API gets the new answer, and nothing caches one from a process
 * that started without them.
 */
function googleCredentialKeysRequired(): ReadonlyArray<'clientId' | 'clientSecret' | 'refreshToken'> {
  return googleDeploymentClient() === null
    ? (['clientId', 'clientSecret', 'refreshToken'] as const)
    : (['refreshToken'] as const);
}

/** Whether this deployment carries the provider's app: the fact the wizard reads too. */
function carriesApp(provider: 'google' | 'dropbox'): boolean {
  return providerClientFacts()[provider] === 'deployment';
}

/**
 * THE REFUSAL WHERE THIS SERVICE CARRIES THE APP (workplan 0148 T2 (d), owner
 * decision D2: "Stop the false hints on managed").
 *
 * With the deployment's Google client or Dropbox app configured, the door asks
 * only for the refresh token — and the refusal still opened "authenticates with
 * your own Google Cloud OAuth client", sending a tester to create what the
 * service already has. So each caller branches on `carriesApp`, the one fact
 * the wizard reads (`providerClientFacts()`), and here names the token and the
 * button that fills it in. Where each connection brings its own app, each row
 * keeps the sentence it had. English, as refusals are
 * (`docs/i18n-prose-boundary.md`).
 *
 * `consented`, when given, is the scope the token must carry — for somebody
 * pasting one rather than pressing the button, which asks for it itself.
 */
function deploymentAppTokenRefusal(
  sourceType: string,
  provider: 'Google' | 'Dropbox',
  missing: ReadonlyArray<string>,
  consented?: string,
): string {
  return (
    `A '${sourceType}' source needs a refresh token` +
    (consented ? ` consented with the ${consented} scope` : '') +
    `, and this service has its own ${provider} app: press Connect with ${provider}, which ` +
    `fills it in. sourceConfig is missing ${missing.join(', ')}.`
  );
}

/**
 * Refuse HALF a client pair on a Google source (ADR-0041, the rule the wizard
 * enforces since the deployment's client became a fact it could read).
 *
 * `googleCredentialKeysRequired` above stops demanding the pair the moment the
 * deployment carries one — and the run path then fills only the MISSING half.
 * So a request carrying a client id and no secret would be accepted here,
 * stored, completed with the deployment's secret at mint time, and refused by
 * Google's token endpoint hours later, from a sync log. The sentence is
 * shared's, the same one the connection routes use; the anchor is the key
 * that is missing, so a form can point at the box to fill or to empty.
 */
function refuseHalfGoogleClientPair(
  ctx: { addIssue: (issue: { code: 'custom'; path: string[]; message: string }) => void },
  sourceConfig: { clientId?: string | undefined; clientSecret?: string | undefined },
): void {
  const problem = halfGoogleClientPairProblem(sourceConfig);
  if (!problem) return;
  const missing = sourceConfig.clientId?.trim() ? 'clientSecret' : 'clientId';
  ctx.addIssue({ code: 'custom', path: ['sourceConfig', missing], message: problem });
}

/** The same refusal for a Dropbox app (2026-09-02: Connect with Dropbox). */
function refuseHalfDropboxClientPair(
  ctx: { addIssue: (issue: { code: 'custom'; path: string[]; message: string }) => void },
  sourceConfig: { clientId?: string | undefined; clientSecret?: string | undefined },
): void {
  const problem = halfDropboxClientPairProblem(sourceConfig);
  if (!problem) return;
  const missing = sourceConfig.clientId?.trim() ? 'clientSecret' : 'clientId';
  ctx.addIssue({ code: 'custom', path: ['sourceConfig', missing], message: problem });
}

/**
 * The export format as a request sent it, read by the shared parser: the
 * single format and the per-kind ones (workplan 0042 T9), each only where
 * given. Empty is unset, as it has always been at this door for the single
 * format: the wizard posts nothing when its box is empty. The superRefine has
 * already refused an unreadable value with a field-anchored message, so a
 * throw here would be a coding error rather than an input one.
 */
export function exportFormatOf(cfg: ExportFormatAsSent): ExportFormat {
  const single = cfg.nativeFilePolicy === '' ? undefined : cfg.nativeFilePolicy;
  const parsed = parseGoogleDriveSource({
    ...(single === undefined ? {} : { nativeFilePolicy: single }),
    ...(cfg.nativeFilePolicies === undefined ? {} : { nativeFilePolicies: cfg.nativeFilePolicies }),
  });
  return {
    ...(parsed.nativeFilePolicy === undefined ? {} : { nativeFilePolicy: parsed.nativeFilePolicy }),
    ...(parsed.nativeFilePolicies === undefined
      ? {}
      : { nativeFilePolicies: parsed.nativeFilePolicies }),
  };
}

/**
 * THE EXPORT FORMAT AS A MAPPING'S OVERRIDE CARRIES IT: the single format and
 * the per-kind ones as ONE setting (workplan 0042 T9).
 *
 * One setting because a mapping's config is its connection's with this
 * override laid over it KEY BY KEY. Written apart, a migration that chose one
 * format for everything on a reused connection would still carry the per-kind
 * formats the connection's first migration chose, and those win for their
 * kinds: somebody picking PDF for all four would find their decks going out
 * as `.odp`, for a reason no screen of theirs shows. The update route has the
 * same problem one step later: a control offering one format for all four
 * kinds would be contradicted by per-kind formats it cannot show.
 *
 * So whenever the single format is set, the per-kind ones are written too,
 * as `{}` (every kind follows the single one) when none were given. Per-kind
 * formats given without a single one leave the single one as it was, and a
 * kind they do not name still follows it. Neither given writes nothing, which
 * on a reused connection means inherit, as it always has.
 */
export function exportFormatOverride(cfg: ExportFormatAsSent): ExportFormat {
  const format = exportFormatOf(cfg);
  return format.nativeFilePolicy === undefined
    ? format
    : { ...format, nativeFilePolicies: format.nativeFilePolicies ?? {} };
}

interface ExportFormatAsSent {
  readonly nativeFilePolicy?: string | undefined;
  readonly nativeFilePolicies?: Readonly<Record<string, string>> | undefined;
}

interface ExportFormat {
  readonly nativeFilePolicy?: GoogleNativeFilePolicy;
  readonly nativeFilePolicies?: NativeFilePolicies;
}

/**
 * A Dropbox migration's format for Paper docs as a request sent it (workplan
 * 0150 T3 (c)), read by the shared parser, and nothing when none was sent.
 * The key is Drive's, with a `paper` kind (D7).
 */
export function dropboxFormatOverride(cfg: {
  readonly nativeFilePolicies?: Readonly<Record<string, string>> | undefined;
}): { readonly nativeFilePolicies?: DropboxNativeFilePolicies } {
  if (cfg.nativeFilePolicies === undefined) return {};
  const parsed = parseDropboxSource({ nativeFilePolicies: cfg.nativeFilePolicies });
  return parsed.nativeFilePolicies === undefined ? {} : { nativeFilePolicies: parsed.nativeFilePolicies };
}

/**
 * Whether a request's formats are a Dropbox migration's: a `paper` kind among
 * them. Drive's four kinds and Dropbox's one never share a migration, so the
 * shape says which parser reads it, and the update route then checks it
 * against the migration it names.
 */
export function isDropboxFormat(cfg: {
  readonly nativeFilePolicies?: Readonly<Record<string, string>> | undefined;
}): boolean {
  return cfg.nativeFilePolicies !== undefined && Object.hasOwn(cfg.nativeFilePolicies, 'paper');
}

/** The Dropbox format through the shared parser, its refusal anchored on the key. */
function refuseUnreadableDropboxFormat(
  ctx: IssueSink,
  sourceConfig: { readonly nativeFilePolicies?: Readonly<Record<string, string>> | undefined },
): void {
  if (sourceConfig.nativeFilePolicies === undefined) return;
  try {
    parseDropboxSource({ nativeFilePolicies: sourceConfig.nativeFilePolicies });
  } catch (err) {
    ctx.addIssue({
      code: 'custom',
      path: ['sourceConfig', 'nativeFilePolicies'],
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Refuse a Drive setting the CONNECTOR could not read — in the shared parser's
 * own words, for every source type whose files come out of Google Drive.
 *
 * Hard rule 5: a `nativeFilePolicy` the appliance refuses in a mapping file
 * must not be one this door accepts and the connector then ignores. That held
 * for the `google-drive` row from the day the policy existed, and not for the
 * `google` ACCOUNT kind, which gained a chooser on 2026-09-17 — whose file face
 * is the same connector reading the same key.
 *
 * ONE KEY AT A TIME, so the anchor is the box at fault. The block this replaces
 * parsed both settings together and anchored every refusal on
 * `nativeFilePolicy`, so a rejected root folder pointed a form at the wrong
 * field. An empty string still means "unset" at this door, as it always has:
 * the wizard posts neither key when its box is empty, and refusing `''` here
 * would refuse a shape that has been accepted since the field existed.
 */
function refuseUnreadableDriveSettings(
  ctx: IssueSink,
  sourceType: string,
  sourceConfig: DriveSettingsAsSent,
): void {
  if (!carriesGoogleNativeFiles(sourceType)) return;
  if (sourceConfig.rootFolderId) refuseUnreadableKey(ctx, sourceConfig, 'rootFolderId');
  refuseUnreadableExportFormat(ctx, sourceConfig);
}

/**
 * The export format's two keys alone, for the update route (workplan 0042
 * T9), which has no source type in its body to gate on.
 *
 * An unreadable format sent to the update route used to reach
 * `parseGoogleDriveSource` inside the handler, whose throw was answered as a
 * server fault: a 500 saying *we* failed, for a misspelling in the request.
 * Asked here instead, it is a 400 naming the key at fault, in the words the
 * create route and the appliance's mapping file use.
 */
function refuseUnreadableExportFormat(ctx: IssueSink, sourceConfig: DriveSettingsAsSent): void {
  // A Dropbox migration's format (0150 T3 (c)) is read by Dropbox's parser:
  // run through Drive's, its `paper` kind answered 400 on every request.
  if (isDropboxFormat(sourceConfig)) {
    refuseUnreadableDropboxFormat(ctx, sourceConfig);
    return;
  }
  if (sourceConfig.nativeFilePolicy) refuseUnreadableKey(ctx, sourceConfig, 'nativeFilePolicy');
  if (sourceConfig.nativeFilePolicies !== undefined) {
    refuseUnreadableKey(ctx, sourceConfig, 'nativeFilePolicies');
  }
}

type IssueSink = {
  addIssue: (issue: { code: 'custom'; path: string[]; message: string }) => void;
};

interface DriveSettingsAsSent {
  readonly rootFolderId?: string | undefined;
  readonly nativeFilePolicy?: string | undefined;
  readonly nativeFilePolicies?: Readonly<Record<string, string>> | undefined;
}

/**
 * The settings of a source as they are stored, or why they cannot be read.
 *
 * The door that makes a migration checks every setting in its schema, so
 * nothing throws there any more. The two doors that take an account by itself,
 * the test of one and the door that saves one, check less: an export format
 * this product does not write, or an export that does not say whose it is, was
 * answered there as a fault on our side (workplan 0178 T7, 2027-01-02). What
 * the shared parser says of it is the answer.
 */
export function sourceSettings(
  body: Parameters<typeof sourceConnectionConfig>[0],
): { config: Record<string, unknown> } | { refused: string } {
  try {
    return { config: sourceConnectionConfig(body) };
  } catch (err) {
    if (err instanceof ConfigError) return { refused: err.message };
    throw err;
  }
}

/** An `imap` source without a server to sign in to, in the words of every door that refuses it. */
function noServerToSignInTo(sourceConfig: { host?: string | undefined; port?: number | undefined }): { key: string; message: string } | undefined {
  const missing = (['host', 'port'] as const).filter((k) => sourceConfig[k] === undefined);
  if (missing.length === 0) return undefined;
  return { key: missing[0]!, message: `An 'imap' source connects to a server: sourceConfig is missing ${missing.join(' and ')}.` };
}

/** One key through the shared parser, its refusal anchored on that key. */
function refuseUnreadableKey(
  ctx: IssueSink,
  sourceConfig: DriveSettingsAsSent,
  key: keyof DriveSettingsAsSent,
): void {
  try {
    parseGoogleDriveSource({ type: 'google-drive', [key]: sourceConfig[key] });
  } catch (err) {
    ctx.addIssue({
      code: 'custom',
      path: ['sourceConfig', key],
      message: err instanceof ConfigError ? err.message : String(err),
    });
  }
}

/**
 * What a stored connection ALREADY KNOWS, keyed the way the FORM keys it
 * (workplan 0078, owner decision 2026-08-18).
 *
 * Rotating a credential presented every field empty, so somebody fixing an
 * expired secret had to retype the server address and the account name that
 * had not changed. The owner asked why, and chose the boundary this function
 * exists inside: prefill from `connection.config` ONLY.
 *
 * That boundary is the whole design. `config` is plain JSONB, written by the
 * builders above, and it holds which server a migration talks to and where it
 * is rooted — never a credential. The encrypted record is not read here at
 * all, so *SECRETS NEVER COME BACK OUT* needs no exception carved into it:
 * everything returned was never secret to begin with.
 *
 * The key names differ, and this is the one place they meet. The builders
 * above write the ENGINE's vocabulary (`user`, `mailbox`); the descriptor and
 * every form speak their own (`username`). Translating in the client would
 * put a second copy of that mapping a long way from the first.
 *
 * The consequence worth stating: what lives ENTIRELY in the encrypted record
 * is not returned. Dropbox stores its address and `rootPath` in config, so its
 * App key — the field that prompted this — still has to be retyped. That is
 * the cost of the chosen boundary, not an oversight.
 */
/**
 * A stored address, unless it carries a name or a password before an `@`
 * (`https://anna:secret@cloud.example/…`), or is no address at all. Nothing
 * refuses such an address when it is typed, and what stands before the `@` is
 * a secret in a box that is not one: it stays in the row, and the box stays
 * empty, as every box of that panel was before 0078.
 */
function addressWithoutASignIn(url: string | undefined): string | undefined {
  if (url === undefined || !URL.canParse(url)) return undefined;
  const { username, password } = new URL(url);
  return username === '' && password === '' ? url : undefined;
}

export function knownConnectionValues(
  role: 'source' | 'target',
  type: string,
  config: unknown,
): Record<string, string> {
  const cfg = (config ?? {}) as Record<string, unknown>;
  const str = (v: unknown): string | undefined => {
    if (typeof v === 'string' && v !== '') return v;
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    return undefined;
  };

  // Engine vocabulary → form vocabulary, per what the builders actually write.
  const candidates: Record<string, string | undefined> = {
    host: str(cfg.host),
    port: str(cfg.port),
    username: str(cfg.user) ?? str(cfg.mailbox),
    tenantId: str(cfg.tenantId),
    rootFolderId: str(cfg.rootFolderId),
    rootPath: str(cfg.rootPath),
    userId: str(cfg.userId),
    // THE ADDRESS A DAV ACCOUNT IS ROOTED AT, where it was typed as one
    // (2026-12-26). A Nextcloud destination asks for it and for no host, and
    // *Replace credentials* demands every required box: without this, renewing
    // an app password meant typing the address again, to a door that does not
    // store it. Never an address that carries a sign-in of its own.
    url: addressWithoutASignIn(str(cfg.url)),
    // WHICH STORE an export archive's row is in (0148 T9 review). The wizard
    // reusing the row starts its choice from this, so the screen shows the
    // store the pass will read rather than this edition's default — which on
    // the appliance flipped a row in the destination's files to the disk.
    where: str(cfg.where),
    // And how many parts it came in (0171 T2), so a reuse shows the count.
    parts: str(cfg.parts),
  };

  // Only what this provider asks for, and never a secret one. The descriptor
  // decides both, so a field that becomes secret later stops being returned
  // without anybody having to remember this function exists.
  const out: Record<string, string> = {};
  for (const field of credentialFieldsFor(role, type)) {
    if (field.secret) continue;
    const value = candidates[field.key];
    if (value !== undefined) out[field.key] = value;
  }
  return out;
}

export function targetConnectionConfig(
  body: Pick<z.infer<typeof CreateMappingSchema>, 'targetType' | 'targetConfig'>,
): Record<string, unknown> {
  const cfg = body.targetConfig;
  const base = { host: cfg.host, port: cfg.port, useSsl: cfg.useSsl };
  if (body.targetType === 'jmap') {
    // JmapTarget.baseUrl is the server ROOT — scheme+host+port, NO path: the
    // JMAP clients append /.well-known/jmap themselves (see JmapTarget's doc).
    const scheme = cfg.useSsl ? 'https' : 'http';
    return { ...base, type: 'jmap', baseUrl: `${scheme}://${cfg.host}:${cfg.port}`, user: cfg.username };
  }
  if (body.targetType === 'imap') {
    return { ...base, type: 'imap-dav', user: cfg.username, tls: cfg.useSsl };
  }
  // The DAV-shaped types — the protocol trio and the `soverin` account kind
  // (0106 T4a). `url`, when given, is the full DAV base the endpoint
  // resolver prefers over host+port (0105 T1) — the door for a provider
  // whose DAV root lives behind a path. The account kind alone may also
  // store its MAIL face (T4b): the IMAP host the person typed, which the
  // mail seam resolves into the imap-dav writer — scoped to the kinds in
  // `MAIL_SERVER_ACCOUNT_KINDS` (soverin, cirrux since 0160, infomaniak since
  // 0161) so a protocol row can never grow a face its kind does not carry.
  // The mailbox's own login, which infomaniak stores beside it, is NOT
  // config: it is a credential, and only `targetCredentialRecord` puts it in
  // the encrypted secret. Nothing here copies `mailUsername` or
  // `mailPassword`, so a form reading this config back never sees either.
  return {
    ...base,
    ...(cfg.url ? { url: cfg.url } : {}),
    ...(storesItsMailServer(body.targetType) && cfg.mailHost
      ? { mailHost: cfg.mailHost, ...(cfg.mailPort ? { mailPort: cfg.mailPort } : {}) }
      : {}),
  };
}

/**
 * What a mapping overrides on a SHARED connection — only the keys that are
 * this mapping's to answer (workplan 0067, closing 0066 T4d).
 *
 * The split is the one migration 0021 encodes: a connection answers *as whom
 * do we sign in*, a mapping answers *whose data, and where*. `rootFolderId`,
 * `rootPath`, the Box subject and the per-mapping user/mailbox belong to the
 * mapping; the host, port, TLS, tenant and every credential belong to the
 * connection.
 *
 * This started as `sourceConnectionConfig(body)` reused wholesale, recorded as
 * "harmless, a narrower projection would be tidier". It stopped being harmless
 * the moment the wizard stopped ASKING for the connection-level fields when
 * reusing: the full shape would then write `host: undefined` into the override
 * and the key-by-key merge in `loadDomainConnections` would apply it OVER the
 * connection's real host. Storing more than you need is only free while
 * everything keeps filling it in.
 *
 * Undefined values are dropped, so a field the operator left blank means
 * "inherit", never "blank it".
 */
export function sourceConfigOverride(
  body: Pick<z.infer<typeof CreateMappingSchema>, 'sourceType' | 'sourceConfig'>,
): Record<string, unknown> {
  const cfg = body.sourceConfig;
  const keep = (o: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''),
    );

  switch (body.sourceType) {
    case 'google-drive':
      return keep({ rootFolderId: cfg.rootFolderId, ...exportFormatOverride(cfg) });
    case 'dropbox':
      return keep({ rootPath: cfg.rootPath, ...dropboxFormatOverride(cfg) });
    case 'box':
      // The CCG subject is per-mapping by ADR-0033, and the superRefine above
      // demands it on the reuse path too — without it this override would be
      // empty and the merge would silently fall back to whoever the shared
      // connection was created for.
      return keep({ userId: cfg.userId, rootFolderId: cfg.rootFolderId });
    case 'archive':
      // WHERE, not which export (0116 T1). A reused archive connection is one
      // person's export series, and the second migration from it points at
      // the NEXT archive — the two-month Takeout the owner will have — so the
      // path is the mapping's to answer. `provider` is not: an archive that
      // changed provider is a different connection, and letting a mapping
      // override it would let one row's export be opened by the other's
      // reader, which reports emptiness rather than failing (0116 §5).
      //
      // `where` travels WITH the path (0148 T9): a path means nothing until it
      // says which store it is in, and the next export in a series can be kept
      // somewhere else — on the disk last time, in the destination's files
      // this time. Kept only a path, a reused connection's override could not
      // say "in the destination" at all.
      //
      // And ONLY with the path (T9 review). The pass lays the override over
      // the stored row key by key, so a `where` alone would move the ROW's
      // path into another store: a folder of the destination's files looked
      // for on the disk, or a disk path looked for in the Nextcloud.
      //
      // The part count travels the same way (0171 T2): it counts THIS export's
      // parts, so alone it would count the row's folder against them.
      return keep(cfg.path ? { path: cfg.path, where: cfg.where, parts: cfg.parts } : {});
    case 'gmail':
    case 'google-calendar':
    case 'google-contacts':
      return keep({ user: cfg.username });
    case 'google':
      // The ACCOUNT kind splits off from the three single-purpose rows: its
      // file face is Drive, so "what becomes of the Docs" is this mapping's to
      // answer on a shared connection, exactly as `rootFolderId` is for the
      // `google-drive` row above. Without it here, a second migration from a
      // reused account connection would silently inherit the first one's
      // export choice — and a person who picked PDF for their files would have
      // no way to leave them behind next time.
      //
      // And the folder its files start from, for the same reason (0153 open
      // question 5, item 4): *Only one folder* on *Start a migration* sends it
      // for the account as for the Drive row, and the face reads it with
      // Drive's parser. Dropped here, it was dropped without a word.
      return keep({ user: cfg.username, rootFolderId: cfg.rootFolderId, ...exportFormatOverride(cfg) });
    case 'graph':
      // The tenant is the app registration's, which the connection holds.
      return keep({ mailbox: cfg.username });
    case 'caldav':
    case 'carddav':
    case 'webdav':
      // Nothing (workplan 0169): a DAV login reads its own collections, so
      // whose data it is belongs to the connection, as the server does.
      return {};
    default:
      // imap and oauth2: the server is the connection's, the mailbox is ours.
      return keep({ user: cfg.username });
  }
}

/**
 * WHICH REVISABLE FIELDS A PATCH BODY PROPOSES (workplan 0125 T3).
 *
 * Exported and pure so the mapping from this route's vocabulary onto the
 * shared rule's can be read and tested without a server — which is the half
 * that goes wrong. The rule itself decides nothing here; it decides in
 * `shared`, where both editions call it.
 *
 * ONLY the fields this route can act on. `schedule` is collected since the
 * route writes it (the owner, 2026-09-28): the table permits it, and asking
 * keeps the table the one place that says so. `name` is collected since the
 * route writes it too (*Rename*, 0153 open question 5, item 4); until then it
 * was answered 200 and dropped. A root folder is `rootFolderId` on Drive and
 * Box and `rootPath` on Dropbox, one field to the table: `rootPath` was
 * dropped without a word.
 *
 * A field is proposed when it is PRESENT, not when it differs from what is
 * stored. "May this change at all" is a property of the field, so a body
 * restating the stored value is still asking for a write this route will not
 * make — and comparing first would mean reading the row to decide whether to
 * refuse, which is a second answer to a question the table already answers.
 */
export function proposedRevisions(
  body: Pick<
    z.infer<typeof UpdateMappingSchema>,
    | 'name'
    | 'sourceType'
    | 'targetType'
    | 'sourceConfig'
    | 'targetConfig'
    | 'syncConfig'
    | 'targetFolderPrefix'
    | 'calendars'
  >,
): readonly RevisableField[] {
  const proposed: RevisableField[] = [];
  if (body.name !== undefined) proposed.push('name');
  if (body.sourceType !== undefined) proposed.push('source.type');
  // Whose account it reads, and the tenant that is asked for it, are the saved
  // account's (2026-12-24): answered 200 with either, this route stored
  // neither. Box names an account by its user id.
  if (body.sourceConfig?.username !== undefined || body.sourceConfig?.userId !== undefined) {
    proposed.push('source.account');
  }
  if (body.sourceConfig?.tenantId !== undefined) proposed.push('source.tenantId');
  if (body.targetType !== undefined) proposed.push('target.type');
  if (body.sourceConfig?.rootFolderId !== undefined || body.sourceConfig?.rootPath !== undefined) {
    proposed.push('source.rootFolderId');
  }
  if (body.targetConfig?.username !== undefined) proposed.push('target.account');
  if (body.targetFolderPrefix !== undefined) proposed.push('target.folderPrefix');
  if (body.syncConfig?.schedule !== undefined) proposed.push('schedule');
  if (body.calendars !== undefined) proposed.push('calendars.copyNotOwned');
  return proposed;
}

/**
 * Whether a new migration can come to copy a calendar: from the start, or when
 * somebody adds the data type later, which is offered of a source that declares
 * it (`kindChoices`). A source that declares nothing, a plain IMAP server, is
 * offered nothing later, so what was ticked is all it will ever have.
 */
function canCarryCalendars(body: Pick<z.infer<typeof CreateMappingSchema>, 'sourceType' | 'syncConfig'>): boolean {
  return (SOURCE_TYPE_DOMAINS[body.sourceType] ?? body.syncConfig.domains).includes('calendar');
}

/**
 * The override a new migration stores (migration 0021, workplan 0170 §5.1):
 * a reused connection's own answers, a 90-day migration's setting, anchored
 * at the moment it is created so its window never slides, and what becomes of
 * the calendars somebody else shares with the account (workplan 0171 T6).
 *
 * That last one is written into every new migration that can copy a calendar,
 * because the migrations from before it are told apart by having none: they
 * copy such a calendar, and go on doing so. `null` when there is nothing to
 * say, as every migration of everything with its own connection had.
 */
export function createdOverride(
  body: Pick<
    z.infer<typeof CreateMappingSchema>,
    'sourceType' | 'sourceConfig' | 'sourceConnectionId' | 'recentOnly' | 'calendars' | 'syncConfig'
  >,
  now: Date,
): Record<string, unknown> | null {
  const calendars = body.calendars ?? (canCarryCalendars(body) ? CALENDARS_OF_A_NEW_MIGRATION : undefined);
  const override = {
    ...(body.sourceConnectionId ? sourceConfigOverride(body) : {}),
    ...(body.recentOnly === true
      ? { [RECENT_ONLY_FIELD]: { days: RECENT_WINDOW_DAYS, anchor: now.toISOString() } }
      : {}),
    ...(calendars !== undefined ? { [CALENDARS_FIELD]: calendars } : {}),
  };
  return body.sourceConnectionId || Object.keys(override).length > 0 ? override : null;
}

/** The target half of the same split: the account, never the server. */
export function targetConfigOverride(
  body: Pick<z.infer<typeof CreateMappingSchema>, 'targetType' | 'targetConfig'>,
): Record<string, unknown> {
  const user = body.targetConfig.username;
  return user ? { user } : {};
}

/**
 * The credential record create ENCRYPTS — factored so the connection-test
 * probe (workplan 0046) can run on EXACTLY what would be stored: "test
 * passed, create, first pass fails" must never be caused by the probe testing
 * a different shape than the one saved.
 *
 * What goes in follows the source type (0037 T6): an 'imap' source signs in
 * directly (username + password); 'oauth2'/'graph' carry the per-customer
 * Entra app registration (tenantId doubling as the Graph-fallback signal);
 * the four Google sources carry EXACTLY the keys the STORED_*_NAMES read —
 * the build refuses at build time naming any that are missing.
 */
export function sourceCredentialRecord(
  body: Pick<z.infer<typeof CreateMappingSchema>, 'sourceType' | 'sourceConfig'>,
): Record<string, string> {
  if (body.sourceType === 'imap') {
    return {
      username: body.sourceConfig.username,
      ...(body.sourceConfig.password ? { password: body.sourceConfig.password } : {}),
    };
  }
  if (body.sourceType === 'archive') {
    // EMPTY, and that is this kind's truth rather than a gap (0116 T1). An
    // archive's credential is a LOCATION, and a path is not a password: there
    // is nothing here to encrypt, nothing to mask on the detail route and
    // nothing for a rotation panel to offer. Returned explicitly rather than
    // by falling through, because the catch-all below reads `username` and
    // `password` off the config and an archive has neither — a `{username:
    // undefined}` record would be a credential-shaped nothing that later
    // reads as a broken row instead of an honest one.
    return {};
  }
  if (body.sourceType === 'microsoft') {
    // THE GRANT, and the registration only where the person carries one
    // (0114 T3; the branch itself 2026-09-06). Until today a `microsoft` body
    // fell through to the Azure catch-all at the bottom, whose shape is the
    // customer's OWN registration — tenant, client id, client secret — and
    // which has no `refreshToken` at all. So the token the consent had just
    // handed over was never written: the row stored `{username}`, the
    // deployment's fill later added a client PAIR and no token, and the token
    // provider took the application flow against `common`, which MSAL refuses
    // as `missing_tenant_id_error`. The first live Test read exactly that.
    //
    // The pair and the tenant are copied only when SENT: a row that took the
    // grant button carries the token alone, and the deployment's registration
    // is filled in at build time by `withDeploymentMicrosoftClient` (T1's
    // rule). An empty string stored here would read later as "configured,
    // and wrong" rather than "not set", the same reason the Gmail app-password
    // shape stores alone.
    return {
      refreshToken: body.sourceConfig.refreshToken!,
      ...(body.sourceConfig.clientId ? { clientId: body.sourceConfig.clientId } : {}),
      ...(body.sourceConfig.clientSecret ? { clientSecret: body.sourceConfig.clientSecret } : {}),
      ...(body.sourceConfig.tenantId ? { tenantId: body.sourceConfig.tenantId } : {}),
    };
  }
  if (body.sourceType === 'caldav' || body.sourceType === 'carddav' || body.sourceType === 'webdav') {
    // The login `davEndpointFromCreds` reads (workplan 0169): the same two
    // keys a DAV target's secret carries.
    return {
      username: body.sourceConfig.username,
      ...(body.sourceConfig.password ? { password: body.sourceConfig.password } : {}),
    };
  }
  if (body.sourceType === 'apple') {
    // An app-specific password over IMAP and DAV (0115), the same two fields
    // an `imap` source signs in with — and the same fall-through as
    // `microsoft` above until 2026-09-06: the catch-all kept the username and
    // dropped the password, so every Apple face was built with nothing to
    // sign in with.
    return {
      username: body.sourceConfig.username,
      ...(body.sourceConfig.password ? { password: body.sourceConfig.password } : {}),
    };
  }
  if (body.sourceType === 'box') {
    // Client id + secret ONLY — no refresh token by DESIGN: Box rotates
    // refresh tokens on every use, and stored credentials are never written
    // back (see the box factory). The subject user id rides the config.
    return {
      clientId: body.sourceConfig.clientId!,
      clientSecret: body.sourceConfig.clientSecret!,
    };
  }
  if (
    body.sourceType === 'google-drive' ||
    body.sourceType === 'gmail' ||
    body.sourceType === 'google-calendar' ||
    body.sourceType === 'google-contacts' ||
    body.sourceType === 'google' ||
    // Dropbox rides the same trio keys; the factory's naming maps them to
    // Dropbox's own words (App key / App secret).
    body.sourceType === 'dropbox'
  ) {
    // Either flow's values (ADR-0033): a service-account key selects
    // domain-wide delegation, and the SUBJECT rides along so the factories
    // impersonate exactly this mapping's account — the drive factory has no
    // user parameter to learn it from otherwise.
    if (body.sourceConfig.serviceAccountKey) {
      return {
        serviceAccountKey: body.sourceConfig.serviceAccountKey,
        subject: body.sourceConfig.username ?? '',
        // The trio may ride along when ALSO provided; harmless, and it keeps
        // a later switch back to per-user tokens from losing them.
        ...(body.sourceConfig.clientId ? { clientId: body.sourceConfig.clientId } : {}),
        ...(body.sourceConfig.clientSecret ? { clientSecret: body.sourceConfig.clientSecret } : {}),
        ...(body.sourceConfig.refreshToken ? { refreshToken: body.sourceConfig.refreshToken } : {}),
      };
    }
    // Gmail's third shape (workplan 0089 T7): a personal account's app password
    // in place of the trio. Stored ALONE — copying absent OAuth fields in as
    // `undefined` would put empty strings on the connection, and a blank
    // clientId reads later as "configured, and wrong" rather than "not set".
    if (body.sourceType === 'gmail' && body.sourceConfig.appPassword?.trim()) {
      return {
        appPassword: body.sourceConfig.appPassword.trim(),
        // The trio rides along when ALSO given, for the reason the DWD branch
        // keeps it: switching back to OAuth later must not lose what was typed.
        ...(body.sourceConfig.clientId ? { clientId: body.sourceConfig.clientId } : {}),
        ...(body.sourceConfig.clientSecret ? { clientSecret: body.sourceConfig.clientSecret } : {}),
        ...(body.sourceConfig.refreshToken ? { refreshToken: body.sourceConfig.refreshToken } : {}),
      };
    }
    return {
      clientId: body.sourceConfig.clientId!,
      clientSecret: body.sourceConfig.clientSecret!,
      refreshToken: body.sourceConfig.refreshToken!,
    };
  }
  return {
    username: body.sourceConfig.username,
    tenantId: body.sourceConfig.tenantId!,
    clientId: body.sourceConfig.clientId!,
    clientSecret: body.sourceConfig.clientSecret!,
  };
}

// The run wire shape and its mapper live in @openmig/ledger (`toRunReport`)
// so the appliance cannot grow a second, slightly different one — see
// RunStore.listRunsWithEvents.

// A `mappingId` that is no UUID names no migration: answered as one this
// organisation does not have, in English and Dutch (`NO_SUCH_MIGRATION`),
// before any route of this router asks the database (workplan 0178, A1). The
// address press below had this answer alone; now every route of every router
// of `/api/migrations` has it (`not-found-by-id.ts`, 0182 T3).
const router = idsThatAreNoUuid(Router(), { answers: NOT_FOUND_BY_ID });

/**
 * A destination a person connected themselves through their grant link,
 * pointed at by a migration that is not theirs (workplan 0174 §4.3, D1 (a)).
 * Thrown inside the create transaction, so nothing is stored.
 */
class GrantedByAnother extends Error {
  readonly said: Bilingual;
  constructor(said: Bilingual) {
    super(said.en);
    this.name = 'GrantedByAnother';
    this.said = said;
  }
}

/** `forPerson` names nobody in this organisation: thrown in the create transaction, nothing is stored. */
class ForPersonNotFound extends Error {
  constructor() {
    super('the person this migration is for is not this organisation\'s');
    this.name = 'ForPersonNotFound';
  }
}

/**
 * "You already have this migration" — a REFUSAL, not a fault (workplan 0071).
 *
 * Thrown from inside the create transaction so the whole chain rolls back, and
 * caught by the route as a 409 rather than falling into the 500 branch. It
 * carries the existing mapping's id and name as DATA: the client renders the
 * sentence in its own language, and a name is something a person can go and
 * open, where "a mapping already exists" is something they can only stare at.
 */
export class DuplicateMappingError extends Error {
  readonly existingId: string;
  readonly existingName: string | null;
  constructor(
    existingId: string,
    existingName: string | null,
  ) {
    super(
      `A migration between these two accounts already exists${
        existingName ? ` (“${existingName}”)` : ''
      }. Two migrations that copy the same items into the same place would ` +
        `double everything on the target. Give this one a different target ` +
        `folder, or open the existing migration instead.`,
    );
    this.existingId = existingId;
    this.existingName = existingName;
    this.name = 'DuplicateMappingError';
  }
}

router.use('/', operatingRoutes);
router.use('/', googleOauthRoutes);
router.use('/', dropboxOauthRoutes);
// Connect with Microsoft (workplan 0114 T2b), mounted beside the other two.
router.use('/', microsoftOauthRoutes);
// Connect Cirrux Drive (workplan 0160 T5; ADR-0052): a consent that ends in
// the database, on the account it was begun for, not in the wizard.
router.use('/', cirruxOauthRoutes);
router.use('/', linkRoutes);
// Finish's addresses and MX check (workplan 0171 T10), read-only.
router.use('/', finishChecksRoutes);
// Free space at the destination, read live on Review and start (workplan 0171 T9).
router.use('/', destinationSpaceRoutes);
// *Start over* (workplan 0190): what this migration copied goes from the new account.
router.use('/', startOverRoutes);

// Global pool - created once and reused
let _dbPool: ReturnType<typeof getDbPool> | null = null;
function getSharedPool() {
  if (!_dbPool) {
    _dbPool = getDbPool();
  }
  return _dbPool;
}

/**
 * A stored connection's config, read in this tenant, or `undefined` when no
 * such row is this tenant's. Only the config: a door judging a location has
 * no business with the credential beside it. A missing row is not refused
 * here — the create transaction's reuse check says which id was wrong.
 */
async function storedConnectionConfig(
  tenantId: string,
  connectionId: string,
): Promise<Record<string, unknown> | undefined> {
  const rows = await withTenantDb(tenantId, getSharedPool(), (db) =>
    db
      .select({ config: schema.connection.config })
      .from(schema.connection)
      .where(and(eq(schema.connection.id, connectionId), eq(schema.connection.tenantId, tenantId))),
  );
  const config = rows[0]?.config;
  return config && typeof config === 'object' ? (config as Record<string, unknown>) : undefined;
}

/**
 * WHERE THE PASS WILL READ a reused archive connection (0148 T9 review): the
 * stored row with this mapping's override laid over it key by key, as
 * `build-deps-from-mapping.ts` lays it. A reuse that names the next export's
 * folder and not its store reads that folder in the ROW's store, so the doors
 * judge this, not the override alone.
 */
export function archiveLocationOnReuse(
  stored: Readonly<Record<string, unknown>> | undefined,
  override: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return { ...(stored ?? {}), ...override };
}

// Schema validation
/**
 * Exported for the retraction guard (`sync-mode.unit.test.ts`).
 *
 * The mode enum below is the whole of what rows 7 and 8's retraction amounts
 * to in code. Nothing else refuses a withdrawn mode, so nothing else can be
 * asserted against — and a schema nothing tests is one careless widening away
 * from accepting `bidirectional` again in silence.
 */
/** Exported for the credential-descriptor coverage lock (workplan 0063):
 *  a form that collects a field this schema has never heard of stores
 *  nothing, and neither side errors at runtime. */
export const CreateMappingBase = z.object({
  name: z.string().min(1).max(255),
  // The DAV protocols since workplan 0169, the generic cards only (the
  // owner, 2026-11-24: *"dont add the nextcloud as source card"*), so
  // `nextcloud` stays a target type and this enum refuses it as a source.
  sourceType: z.enum(['imap', 'oauth2', 'graph', 'microsoft', 'apple', 'google-drive', 'gmail', 'google-calendar', 'google-contacts', 'google', 'dropbox', 'box', 'archive', 'caldav', 'carddav', 'webdav']),
  /**
   * Reuse a connection that already exists instead of creating another
   * (workplan 0064). When set, the credentials and provider config come from
   * that row and the matching `sourceConfig`/`targetConfig` credential fields
   * are no longer demanded — `username` still is, because it names WHICH
   * mailbox this mapping moves, which a shared connection cannot know.
   */
  sourceConnectionId: z.string().uuid().optional(),
  targetConnectionId: z.string().uuid().optional(),
  /**
   * The person this migration is made for (managed only; workplan 0174
   * §4.3, §8.2), the same field with the same meaning as the account door's
   * (`POST /api/connections`). Read by the guard and by the save: a
   * destination a person connected themselves takes only their migrations,
   * and the migration is given to the person in the create transaction
   * (`addMigrationToPerson`, as `POST /api/people/:id/migrations` does). A
   * person who is not this organisation's refuses the whole create.
   */
  forPerson: z.string().uuid().optional(),
  targetType: z.enum(['jmap', 'imap', 'caldav', 'carddav', 'webdav', 'soverin', 'nextcloud', 'cirrux', 'infomaniak']),
  sourceConfig: z.object({
    // host/port belong to an 'imap' source; tenantId/clientId/clientSecret to
    // 'oauth2'/'graph' (the per-customer Entra app registration — ADR-0006,
    // owner decision 0026 T3 row 14). Which set is REQUIRED depends on
    // sourceType, so the demands live in CreateMappingSchema's superRefine
    // where both fields are visible, not here.
    host: z.string().optional(),
    port: z.number().optional(),
    /**
     * DAV sources (workplan 0169): the full base URL, for a server whose DAV
     * root is behind a path. When present it wins over host+port (`davUrl`'s
     * precedence), as on a DAV target.
     */
    url: z.string().optional(),
    /** Whose account it is, taken as it reads: without what a paste brings that nobody can see. */
    username: z.string().overwrite(nameToSave),
    password: z.string().optional(),
    useSsl: z.boolean().default(true),
    /**
     * The Microsoft tenant of an `oauth2`, `graph` or `microsoft` source, in
     * one of the three forms Microsoft takes (alpha.27): a GUID, a domain
     * name, or `common`, `organizations` or `consumers`, as
     * `isMicrosoftTenant` reads them. Trimmed first, as the consent and a
     * pass read it, so a value pasted with a space around it is stored
     * without one. Empty is no tenant: a `microsoft` account may have none,
     * and the create door demands one of `graph` and `oauth2` (the
     * superRefine below). Anything else is refused here with
     * `MICROSOFT_TENANT_FORMS`, before it is stored. The connections door
     * checks a kind's values against this same object (`configShapeFor`), so
     * it refuses the same value with the same sentence.
     */
    tenantId: z
      .string()
      .trim()
      .refine((tenant) => tenant === '' || isMicrosoftTenant(tenant), { message: MICROSOFT_TENANT_FORMS })
      .optional(),
    clientId: z.string().optional(),
    clientSecret: z.string().optional(),
    /** Google Drive only (workplan 0042): the delegated OAuth refresh token. */
    refreshToken: z.string().optional(),
    /** The four Google sources (ADR-0033): a service-account key FILE selects
     *  domain-wide delegation instead of a per-user refresh token. */
    serviceAccountKey: z.string().optional(),
    /** Gmail only (workplan 0089 T7): a personal account's app password, used
     *  in place of the OAuth trio. Optional and never preferred — the factory
     *  reaches it only when no better credential is configured. */
    appPassword: z.string().optional(),
    /** Google Drive or Box: root the migration somewhere other than the account root. */
    rootFolderId: z.string().optional(),
    /** Dropbox only (workplan 0055): root the migration at a folder path. */
    rootPath: z.string().optional(),
    /** Box only (workplan 0056): the NUMERIC user id whose files the CCG token reads. */
    userId: z.string().optional(),
    /**
     * Archive only (workplan 0116 T1): WHICH export this is. Validated
     * against `ARCHIVE_PROVIDERS` in the superRefine rather than as a
     * `z.enum` here, so the refusal can name the list and say where each
     * export is requested — the part of an archive import that actually
     * takes somebody twenty minutes.
     */
    provider: z.string().optional(),
    /** Archive only: WHERE the archive is. Not a secret — a path is not a password. */
    path: z.string().optional(),
    /**
     * Archive only (workplan 0148 T9): WHICH STORE `path` is in — `disk`, the
     * machine running the pass, or `target`, a folder of the files this
     * migration writes to (0116 T4). Absent means `disk`, the shared parser's
     * default. An unknown value is refused here by name rather than dropped,
     * because dropped it would mean `disk`: on managed a refusal about a path
     * on the server, for a misspelling of ours.
     */
    where: z
      .enum(ARCHIVE_WHERE, {
        message:
          `where: expected ${ARCHIVE_WHERE.map((w) => `"${w}"`).join(' or ')} — "target" is a folder ` +
          "of the destination's own files, \"disk\" a path on the machine running the pass.",
      })
      .optional(),
    /**
     * Archive only (workplan 0171 §2.3, T2): how many parts the person says
     * the export came in. The reader counts the `.zip` files against it and
     * refuses fewer. A whole number from 1, refused by name otherwise: dropped,
     * it would mean "not counted", and a missing part would pass in silence.
     */
    parts: z
      .number({ message: 'parts: expected a whole number from 1 — how many parts the export came in.' })
      .int({ message: 'parts: expected a whole number from 1 — how many parts the export came in.' })
      .min(1, { message: 'parts: expected a whole number from 1 — how many parts the export came in.' })
      .optional(),
    /** Google Drive only: what happens to Docs/Sheets/Slides. The VALUES are
     *  validated by the shared parser in the superRefine, not re-enumerated
     *  here — one authority, both editions. */
    nativeFilePolicy: z.string().optional(),
    /** A format per kind, laid over `nativeFilePolicy` (workplan 0042 T9).
     *  Kinds and formats alike are validated by the shared parser, which
     *  refuses an unknown kind by name rather than ignoring it. */
    nativeFilePolicies: z.record(z.string(), z.string()).optional(),
  }),
  targetConfig: z.object({
    /**
     * WHERE the target is — and which pair of fields says so depends on the
     * TARGET TYPE, the way `sourceConfig`'s does above (2026-09-07). Every
     * target but one is reached at host+port, with `url` as an escape hatch;
     * a Nextcloud is reached at its base URL and nothing else, because its
     * DAV root is always behind `/remote.php/dav`. Demanded here, host+port
     * made a Nextcloud mapping impossible to create at all — so the demand
     * moved to the superRefine, where the type is visible.
     */
    host: z.string().optional(),
    port: z.number().optional(),
    /** As the source's. */
    username: z.string().overwrite(nameToSave),
    password: z.string(),
    useSsl: z.boolean().default(true),
    /**
     * DAV targets (0105 T1): the full base URL, for a provider whose DAV
     * root is not at the host root. When present it wins over host+port
     * (`davUrl`'s precedence). On a `nextcloud` target it is not an escape
     * hatch but the address, and the superRefine demands it.
     */
    url: z.string().optional(),
    /**
     * The soverin account kind's MAIL face (0106 T4b): the account's IMAP
     * host, typed by the person — never pre-filled from our memory of a
     * provider. Demanded by the superRefine, by name, exactly when the email
     * domain is ticked on a soverin target.
     */
    mailHost: z.string().optional(),
    mailPort: z.number().optional(),
    /**
     * The MAILBOX'S OWN LOGIN, for an account kind whose mail signs in apart
     * from its DAV faces (workplan 0161 T1; `MAIL_LOGIN_APART_KINDS`): the full
     * address, and the password made for it, which Infomaniak makes on the
     * address's Devices tab. Both optional; demanded by the superRefine, by
     * name, when email is ticked, and refused there when only one is sent.
     * Stored only in the encrypted credential (`targetCredentialRecord`),
     * never in a connection's config.
     */
    mailUsername: z.string().overwrite(nameToSave).optional(),
    mailPassword: z.string().optional(),
  }),
  syncConfig: z.object({
    domains: z.array(z.enum(DISCOVERY_DOMAINS)).default(['email']),
    schedule: z.string().optional(), // Cron expression
  }).default({ domains: ['email'] }),
  /**
   * Copy only the last 90 days of mail, files and calendars, and all contacts
   * and tasks (workplan 0170 §5.2): for trying a destination with fresh data.
   * At create, `true` stores `{ days: 90, anchor: <now> }` in the mapping's
   * `source_config_override`. On update, `false` broadens it to everything,
   * which is always allowed; `true` on a migration of everything is refused
   * (§5.3). Absent: a migration of everything, whose first copy still brings
   * the last 90 days first.
   */
  recentOnly: z.boolean().optional(),
  /**
   * Which of the calendars somebody else shares with the account are copied
   * anyway (workplan 0171 T6): `{ copyNotOwned: ['<path>', …] }`, or `'all'`.
   * Absent at create, the migration is made with the default (none of them);
   * on update it is the whole choice, not a change to it.
   *
   * Read by the shared parser, which is the one a mapping file goes through,
   * so both editions refuse the same shapes in the same words.
   */
  calendars: z
    .unknown()
    .transform((value, ctx) => {
      try {
        return parseCalendars(value);
      } catch (err) {
        ctx.addIssue({ code: 'custom', message: err instanceof Error ? err.message : String(err) });
        return z.NEVER;
      }
    })
    .optional(),
  /**
   * Put everything this mapping writes under one folder on the target (owner
   * decision 2026-08-16): absent/empty = MERGE, the default and the product's
   * philosophy; a per-source subfolder (`Gmail`, `O365/mail`) is the opt-in
   * for owners consolidating several sources who want them kept apart.
   * Validated by the shared parser, so the appliance's mapping file and this
   * API refuse the same shapes in the same words.
   */
  targetFolderPrefix: z.string().optional(),
  // The mapping's throttle choice — the appliance's `throttleConfig` shape,
  // refused by the SHARED parser in its words (hard rule 5).
  throttleConfig: z.record(z.string(), z.unknown()).optional(),
  // Mapping-specific fields (for mailbox_mapping table)
  //
  // FOUR of the CHECK constraint's five, and the omission is deliberate.
  // `continuous` (workplan 0117 T1) IS admitted here, since 2026-09-10, and it
  // was the last of the five to be.
  //
  // ADR-0014's amendment made entering the lane an act with a price attached: a
  // continuous path holds a capacity slot for as long as it runs (D6), so the
  // tier does NOT fall the way finishing makes it fall. The condition on
  // opening this door was never a technical one — it was that *somebody
  // entering the lane is told their bill does not stop at cutover*, which is
  // T5's sentence and was the owner's to write. It now exists in two places
  // and both are guarded: `pricing.md`, in the same breath as "finishing lowers
  // your bill", and `lane.why` on the screen that offers the switch.
  //
  // The route does not enforce that telling — a screen does, and a guard
  // asserts the screen still says it. What the route enforces is that the value
  // is reachable at all, which is what makes the lane usable rather than a
  // state nothing can enter.
  status: z.enum(['active', 'paused', 'cutover', 'done', 'continuous']).optional(),
  /**
   * The sync mode. **One value, because one is all the engine implements.**
   *
   * `bidirectional` and `asymmetric` were RETRACTED 2026-08-03 (owner decision,
   * 0026 T3 row 7; SAD §11 carries the note): writing changes back to the
   * source would mean modifying the system being migrated away from.
   *
   * `one_time` went the same way on 2026-08-05, for a different and simpler
   * reason. Tracing consumers for that retraction turned up the fact that
   * **nothing anywhere branches on `mode` at all** — it is written on create,
   * echoed back on read, and never acted upon. So `one_time` was as
   * unimplemented as the two withdrawn modes, minus their hard-rule-2
   * argument: "run once and stop" writes nothing to the source, it simply does
   * not exist. Accepting it told an operator their migration would stop after
   * one pass, and it would have gone on mirroring indefinitely.
   *
   * It is refused rather than silently ignored, and refused as NOT BUILT
   * rather than as withdrawn, because the two are different promises: this one
   * could be built, and the message says so instead of closing the door.
   *
   * All three stay in the DATABASE enum. Existing rows may carry them and hard
   * rule 2 does not delete a customer's data to tidy a type; what changes is
   * that the API no longer pretends to honour a mode it does not implement.
   */
  mode: z
    .enum(['mirror'], {
      message:
        "sync mode must be 'mirror', which is the only mode this engine " +
        'implements. `bidirectional` and `asymmetric` were withdrawn on ' +
        '2026-08-03: writing changes back to the source would mean modifying ' +
        'the system being migrated away from, which this tool does not do — ' +
        'changes made on the target during shadow are surfaced as decisions ' +
        'instead. `one_time` is NOT WITHDRAWN but NOT BUILT: nothing stops a ' +
        'mapping after one pass today, so accepting it would promise a ' +
        'migration that ends when it would in fact keep mirroring.',
    })
    .optional(),
  // §14.1's two patterns are both legal in the LEDGER — `group_def` records
  // that an address IS a distribution list — but only one of them can be a
  // MAPPING (workplan 0027 T3). The appliance refuses the other at startup;
  // refusing it here too is ADR-0026's one contract, and without it a managed
  // tenant could create a mapping that copies nothing and reports success.
  pattern: z
    .enum(['shared_s', 'distribution_d'])
    .refine((p) => p !== 'distribution_d', { message: DISTRIBUTION_D_NOT_A_MAPPING })
    .optional(),
});

/**
 * The cross-field refusals (0037 T4) ride on the base object so
 * UpdateMappingSchema can stay `base.partial()`:
 *
 *  - **target/domain coherence.** The matrix lives in shared
 *    (`TARGET_TYPE_DOMAINS`) because the wizard constrains the same choice
 *    client-side; without this check a `carddav` target + `email` domain
 *    sailed into scope_selection rows the target protocol can never receive,
 *    failing later as sync errors the admin cannot connect to a wizard
 *    choice. The refusal names both sides and renders verbatim.
 *  - **cron schedule.** The schedule was stored verbatim; the tick worker
 *    deliberately logs-and-falls-back to the default 15-minute cadence on an
 *    invalid cron (hard rule 9 — never dead-stop a mapping), which keeps the
 *    mapping syncing but silently ignores the admin's stated cadence. Refuse
 *    garbage here, in front of whoever typed it, and say what the fallback
 *    would have done.
 */
/**
 * The statuses a migration can BEGIN in: a draft (`paused`, the default), or
 * running from its first minute (`active`).
 *
 * The base schema carries all five because the update door takes them, and
 * there `updateTransition` decides each move by what that move needs. Creation
 * asked nothing, so a migration posted as `continuous` was scheduled by the
 * tick without ever passing the lane's telling (0117 T5), with no audit record
 * and no slot, and one posted as `cutover` or `done` had a cutover nobody ran.
 * No screen sends any of the three. Once the migration exists, each is reached
 * through its own door (2026-09-24).
 */
export const CREATABLE_STATUSES: ReadonlyArray<string> = ['paused', 'active'];

export const CreateMappingSchema = CreateMappingBase.superRefine((body, ctx) => {
  // A 90-day migration of contacts and tasks alone would copy what a
  // migration of everything copies (workplan 0170 §5.2): said, not stored.
  if (body.recentOnly === true && !body.syncConfig.domains.some((d) => isWindowedDomain(d))) {
    ctx.addIssue({
      code: 'custom',
      path: ['recentOnly'],
      message:
        'Only the last 90 days applies to mail, files and calendars; contacts and tasks are ' +
        'always copied whole. Choose Everything, or add mail, files or calendars.',
    });
  }
  if (body.status !== undefined && !CREATABLE_STATUSES.includes(body.status)) {
    ctx.addIssue({
      code: 'custom',
      path: ['status'],
      message:
        `A migration begins paused, as a draft, or active, not '${body.status}'. It reaches ` +
        'cutover, done and the continuous lane from there, through the cutover, Finish and ' +
        'Keep copying, which each check what they need.',
    });
  }
  // Reusing a stored connection means the credentials are already on it and
  // already proved: demanding them again would make "pick the Box connection
  // you added last week" impossible without re-pasting its secret, which is
  // the whole point of reuse (workplan 0064). The DOMAIN coherence checks
  // below still run — those are about this mapping, not the credential.
  const reusingSource = Boolean(body.sourceConnectionId);
  // Source-type / credential coherence (0037 T6, owner decision 2026-08-10):
  // an 'imap' source signs in directly and needs a server to sign in TO;
  // 'oauth2' and 'graph' authenticate with the customer's own Entra app
  // registration (client-credentials — ADR-0006's row-14 model), so accepting
  // them without tenantId/clientId/clientSecret would store a connection no
  // sync pass can ever open.
  if (reusingSource) {
    // No CREDENTIAL to demand — the connection carries those. But the fields
    // that say WHOSE data this mapping moves are still ours to demand, and a
    // Box subject is the one with no safe default: with no `userId` the
    // override is empty, the merge falls back to the connection's stored
    // subject, and the migration silently reads whoever that connection was
    // first created for. ADR-0033's one-subject-per-mapping rule is only true
    // if every mapping states its subject (workplan 0067).
    if (body.sourceType === 'box' && !body.sourceConfig.userId) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', 'userId'],
        message:
          'Reusing a Box connection still needs the NUMERIC Box user id of the account ' +
          'this migration moves (userId): the connection says which Box app signs in, ' +
          'not whose files to read.',
        params: { guide: 'box#user-id' },
      });
    }
    // And WHICH archive (0116 T5/T6). A reused archive connection is one
    // person's export series, and each migration points at the next archive
    // in it: the provider is the row's, the path is this mapping's own. With
    // no path the merge falls back to the connection's stored one — the FIRST
    // export, imported again under a new name, and nothing would say so.
    if (body.sourceType === 'archive' && !body.sourceConfig.path) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', 'path'],
        message:
          "Reusing an export archive connection still needs WHERE this migration's archive " +
          'is (path): the connection says which export it reads, and each migration points ' +
          'at one archive — the next one in the series.',
        params: { guide: 'archive#connect' },
      });
    }
  } else if (body.sourceType === 'google-drive') {
    // A service-account key selects domain-wide delegation (ADR-0033): the
    // refresh-token trio is not required, but a SUBJECT is — the username
    // names the one account this mapping impersonates.
    const dwd = Boolean(body.sourceConfig.serviceAccountKey);
    if (dwd && !body.sourceConfig.username) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', 'username'],
        message:
          'Domain-wide delegation impersonates a NAMED user: sourceConfig.username must be ' +
          "the migrated account's address (ADR-0033 — one subject per mapping, however wide " +
          'the credential).',
      });
    }
    const missing = dwd ? [] : googleCredentialKeysRequired().filter((k) => !body.sourceConfig[k]);
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', missing[0]!],
        message: carriesApp('google')
          ? deploymentAppTokenRefusal('google-drive', 'Google', missing)
          : "A 'google-drive' source authenticates with your own Google Cloud OAuth client and a " +
            `delegated refresh token: sourceConfig is missing ${missing.join(', ')}.`,
        ...(carriesApp('google') ? {} : { params: { guide: 'google#own-app' } }),
      });
    }
    refuseHalfGoogleClientPair(ctx, body.sourceConfig);
    const sourceRefusal = sourceDomainRefusal('google-drive', body.syncConfig.domains);
    if (sourceRefusal) {
      ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: sourceRefusal });
    }
    refuseUnreadableDriveSettings(ctx, 'google-drive', body.sourceConfig);
  } else if (
    body.sourceType === 'google-calendar' ||
    body.sourceType === 'google-contacts' ||
    body.sourceType === 'google'
  ) {
    // The Drive/Gmail credential shape again (workplan 0045): a Google OAuth
    // client and a refresh token — consented per product. The scope each
    // token must carry is in the refusal, because "which consent is this"
    // is the mistake waiting to happen with four Google sources sharing one
    // OAuth client.
    // The ACCOUNT asks for the scopes of the faces it was TICKED for, so its
    // refusal names them all rather than one — the same string
    // `POST /google/authorize` builds, from the same table, because "which
    // consent is this" is the mistake waiting to happen with several Google
    // sources sharing one OAuth client.
    const scope =
      body.sourceType === 'google'
        ? googleAccountScopeSentence(body.syncConfig.domains)
        : body.sourceType === 'google-calendar'
          ? 'https://www.googleapis.com/auth/calendar'
          : 'https://www.googleapis.com/auth/carddav';
    // A service-account key selects domain-wide delegation (ADR-0033); the
    // subject is the username these sources already require.
    const missing = body.sourceConfig.serviceAccountKey
      ? []
      : googleCredentialKeysRequired().filter((k) => !body.sourceConfig[k]);
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', missing[0]!],
        message: carriesApp('google')
          ? deploymentAppTokenRefusal(body.sourceType, 'Google', missing, scope)
          : `A '${body.sourceType}' source authenticates with your own Google Cloud OAuth client ` +
            `and a refresh token consented with the ${scope} scope: sourceConfig is missing ` +
            `${missing.join(', ')}.`,
        ...(carriesApp('google') ? {} : { params: { guide: 'google#own-app' } }),
      });
    }
    // The ACCOUNT's ceiling is THIS DEPLOYMENT'S, not the product's (ADR-0041,
    // owner decision 2026-09-01): an installation whose own Google application
    // carries the restricted scopes may tick mail and files. Passed rather
    // than read inside, because the same function runs in a browser where
    // `process.env` does not exist — the wizard gets the same list from
    // `GET /api/provider-accounts`. The single-purpose kinds take no argument
    // and are unaffected: a Gmail credential reads mail whoever deployed it.
    refuseHalfGoogleClientPair(ctx, body.sourceConfig);
    const sourceRefusal = sourceDomainRefusal(
      body.sourceType,
      body.syncConfig.domains,
      providerAccountDomains('google'),
    );
    if (sourceRefusal) {
      ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: sourceRefusal });
    }
    // An export policy is refused in the SAME words here as on the
    // `google-drive` row (hard rule 5), because from 2026-09-17 the account
    // kind can carry one: its file face is the Drive connector, and a value
    // this door accepted and the connector then ignored would leave somebody's
    // Docs behind for a reason nobody could find.
    refuseUnreadableDriveSettings(ctx, body.sourceType, body.sourceConfig);
  } else if (body.sourceType === 'microsoft') {
    // The Microsoft ACCOUNT (workplan 0114). Named here rather than left to
    // the Azure catch-all below, and that distinction is the whole point of
    // the kind: `oauth2` and `graph` demand tenantId + clientId + clientSecret
    // because they ARE the customer's own app registration. This row is a
    // delegated grant — the deployment may carry the application, the tenant
    // is optional, and a client secret is not required at all when the
    // deployment's pair answers.
    //
    // `scripts/a-source-type-the-validator-never-names.unit.test.ts` is what
    // makes the omission impossible: everything the API accepts must be named
    // here or written down as a deliberate member of the Azure set.
    const missing = (
      microsoftDeploymentClient() === null
        ? (['clientId', 'clientSecret', 'refreshToken'] as const)
        : (['refreshToken'] as const)
    ).filter((k) => !body.sourceConfig[k]);
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', missing[0]!],
        message:
          "A 'microsoft' source authenticates with a delegated refresh token from a Microsoft " +
          `consent: sourceConfig is missing ${missing.join(', ')}. ` +
          (microsoftDeploymentClient() === null
            ? 'This deployment carries no Microsoft app registration of its own, so the ' +
              'Application (client) ID and client secret travel with the request.'
            : "This deployment carries its own app registration, so only the token is needed — " +
              'press Connect with Microsoft, or paste one you already have.'),
        ...(microsoftDeploymentClient() === null ? { params: { guide: 'microsoft#own-app' } } : {}),
      });
    }
    // Half a pair is refused rather than completed with the deployment's other
    // half, at this door as at every other (ADR-0041). The client id somebody
    // typed does not belong to the deployment's secret, and Entra would refuse
    // the pair at its token endpoint — hours later, from a sync pass.
    const halfPair = halfMicrosoftClientPairProblem(body.sourceConfig);
    if (halfPair) {
      ctx.addIssue({ code: 'custom', path: ['sourceConfig', 'clientSecret'], message: halfPair });
    }
    const microsoftRefusal = sourceDomainRefusal(
      body.sourceType,
      body.syncConfig.domains,
      providerAccountDomains('microsoft'),
    );
    if (microsoftRefusal) {
      ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: microsoftRefusal });
    }
  } else if (body.sourceType === 'apple') {
    // The Apple ACCOUNT (workplan 0115). Named here for the same reason
    // `microsoft` is, and with more at stake: left to the Azure catch-all
    // below, an Apple row would be refused for a MISSING TENANT ID AND CLIENT
    // SECRET — three values that do not exist for this provider, demanded of
    // somebody whose whole credential is an address and an app-specific
    // password. `a-source-type-the-validator-never-names` is what turned that
    // into a failing test instead of a support ticket.
    //
    // There is no client pair to half-refuse and no deployment application to
    // fall back on, because Apple publishes no OAuth scope for its own Mail,
    // Calendar, Contacts, Reminders or Drive to anybody outside Apple. Two
    // fields, both required, and the refusal says which page makes the second
    // one — a person who types their Apple Account password here is told by
    // Apple only that the password is wrong, which it is not.
    const missing = (['username', 'password'] as const).filter((k) => !body.sourceConfig[k]);
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', missing[0]!],
        message:
          "An 'apple' source authenticates with an app-specific password over IMAP, CalDAV " +
          `and CardDAV: sourceConfig is missing ${missing.join(', ')}. Apple refuses an Apple ` +
          'Account password on these protocols by design, because every Apple Account has ' +
          'two-factor authentication. Make an app-specific password at account.apple.com ' +
          '(Sign-In and Security → App-Specific Passwords).',
        params: { guide: 'apple#app-password' },
      });
    }
    const appleRefusal = sourceDomainRefusal(
      body.sourceType,
      body.syncConfig.domains,
      providerAccountDomains('apple'),
    );
    if (appleRefusal) {
      ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: appleRefusal });
    }
  } else if (body.sourceType === 'dropbox') {
    // Dropbox's App Console calls these "App key" and "App secret"; they ride
    // the shared trio fields so the probe and create post one shape. The pair
    // is demanded only where this deployment carries no Dropbox app of its own
    // (2026-09-02: Connect with Dropbox) — the same rule as Google's trio.
    const missing = (
      dropboxDeploymentClient() === null
        ? (['clientId', 'clientSecret', 'refreshToken'] as const)
        : (['refreshToken'] as const)
    ).filter((k) => !body.sourceConfig[k]);
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', missing[0]!],
        message: carriesApp('dropbox')
          ? deploymentAppTokenRefusal('dropbox', 'Dropbox', missing)
          : "A 'dropbox' source authenticates with your own Dropbox app (App key as clientId, " +
            `App secret as clientSecret) and a refresh token: sourceConfig is missing ` +
            `${missing.join(', ')}.`,
        ...(carriesApp('dropbox') ? {} : { params: { guide: 'dropbox#own-app' } }),
      });
    }
    refuseHalfDropboxClientPair(ctx, body.sourceConfig);
    refuseUnreadableDropboxFormat(ctx, body.sourceConfig);
    const sourceRefusal = sourceDomainRefusal('dropbox', body.syncConfig.domains);
    if (sourceRefusal) {
      ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: sourceRefusal });
    }
  } else if (body.sourceType === 'archive') {
    // THE EXPORT ARCHIVE (workplan 0116 T1), named here rather than left to
    // the Azure catch-all — which would refuse it for a missing tenant id,
    // client id and client secret, three values that have no meaning for a
    // folder on a disk. `a-source-type-the-validator-never-names` is what
    // turns that into a failing test rather than a support ticket.
    //
    // Two required fields and no credential at all. That is the kind's whole
    // shape: a gatekeeper's answer to a portability request is a file, so
    // there is nothing to sign in as and nothing to encrypt.
    const missing = (['provider', 'path'] as const).filter((k) => !body.sourceConfig[k]);
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', missing[0]!],
        message:
          "An 'archive' source is an EXPORT you already downloaded, not an account: " +
          `sourceConfig is missing ${missing.join(', ')}. \`provider\` says which export ` +
          `(${ARCHIVE_PROVIDERS.join(' or ')}) and \`path\` says where it is.`,
        params: { guide: 'archive#connect' },
      });
    }
    // The provider is validated against the list BY NAME, because getting it
    // wrong does not fail: the wrong reader finds none of its own landmarks
    // and reports an archive containing nothing. "Your export is empty" is
    // the most alarming thing this product could say to somebody who waited a
    // week for a 25 GB download, and the least actionable.
    if (body.sourceConfig.provider && !isArchiveProvider(body.sourceConfig.provider)) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', 'provider'],
        message:
          `'${body.sourceConfig.provider}' is not an export this product can read. ` +
          `Expected ${ARCHIVE_PROVIDERS.join(' or ')} — the provider is what SELECTS the ` +
          'reader, so the wrong one does not fail, it reports an archive containing nothing. ' +
          Object.entries(ARCHIVE_PROVIDER_ORIGINS)
            .map(([id, url]) => `${archiveProviderName(id)} exports are requested at ${url}`)
            .join('; ') + '.',
      });
    }
    const archiveRefusal = sourceDomainRefusal('archive', body.syncConfig.domains);
    if (archiveRefusal) {
      ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: archiveRefusal });
    }
    // IN THE DESTINATION'S FILES, THE DESTINATION HAS TO HAVE FILES THE
    // READER CAN ASK FOR (0148 T9, D11). The shared rule, which the wizard's
    // target step reads too: WebDAV and Nextcloud serve byte ranges; JMAP has
    // files and no ranges, and is refused in the sentence the pass writes;
    // the rest have no files at all. Anchored to `targetType`, because the
    // destination is the choice to change.
    if (body.sourceConfig.where === 'target') {
      const inTarget = archiveInTargetRefusal(body.targetType);
      if (inTarget) ctx.addIssue({ code: 'custom', path: ['targetType'], message: inTarget });
    }
  } else if (body.sourceType === 'box') {
    // No refreshToken demanded, by DESIGN: Box rotates refresh tokens on
    // every use, so the Client Credentials Grant is used and the subject
    // user id names whose files the token reads (one subject per mapping).
    const missing = (['clientId', 'clientSecret', 'userId'] as const).filter(
      (k) => !body.sourceConfig[k],
    );
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', missing[0]!],
        message:
          "A 'box' source authenticates with your own Box platform app via the Client " +
          `Credentials Grant (client id + client secret) and needs the NUMERIC Box user id ` +
          `of the account being migrated as userId: sourceConfig is missing ` +
          `${missing.join(', ')}.`,
        params: { guide: 'box#connect' },
      });
    }
    const sourceRefusal = sourceDomainRefusal('box', body.syncConfig.domains);
    if (sourceRefusal) {
      ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: sourceRefusal });
    }
  } else if (body.sourceType === 'gmail') {
    // The same three fields as Drive — a Google OAuth client and a delegated
    // refresh token — but the CONSENT differs: the token must be minted with
    // the https://mail.google.com/ scope (the only one Google's IMAP endpoint
    // accepts), and a Drive-consented token answers invalid_scope. Refused
    // here so the mistake surfaces in front of whoever pasted the token, not
    // as a mid-pass auth failure.
    // A third accepted shape since workplan 0089 T7: a PERSONAL account's app
    // password, in place of the trio. Listed here as an alternative rather than
    // preferred anywhere — the factory reaches it only when nothing better is
    // configured, so accepting it costs no precedence.
    const missing =
      body.sourceConfig.serviceAccountKey || body.sourceConfig.appPassword?.trim()
        ? []
        : googleCredentialKeysRequired().filter((k) => !body.sourceConfig[k]);
    if (missing.length > 0) {
      const googleApp = carriesApp('google');
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', missing[0]!],
        message:
          (googleApp
            ? deploymentAppTokenRefusal('gmail', 'Google', missing, 'https://mail.google.com/') +
              ' '
            : "A 'gmail' source authenticates with your own Google Cloud OAuth client and a " +
              `refresh token consented with the https://mail.google.com/ scope: sourceConfig is ` +
              `missing ${missing.join(', ')}. `) +
          `A PERSONAL Google account may send appPassword instead${
            googleApp ? '' : ' of all three'
          } — Google recommends against it, it needs 2-step verification on the account, and ` +
          'it does not exist on a Workspace account.',
        ...(googleApp ? {} : { params: { guide: 'google#own-app' } }),
      });
    }
    refuseHalfGoogleClientPair(ctx, body.sourceConfig);
    const sourceRefusal = sourceDomainRefusal('gmail', body.syncConfig.domains);
    if (sourceRefusal) {
      ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: sourceRefusal });
    }
  } else if (body.sourceType === 'caldav' || body.sourceType === 'carddav' || body.sourceType === 'webdav') {
    // A DAV SOURCE (workplan 0169): a server to sign in to, named by its base
    // URL or by host and port, and the login. The demand is a DAV target's,
    // in a source's words.
    if (!body.sourceConfig.url?.trim()) {
      const where = (['host', 'port'] as const).filter((k) =>
        k === 'host' ? !body.sourceConfig.host?.trim() : body.sourceConfig.port === undefined,
      );
      if (where.length > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['sourceConfig', where[0]!],
          message:
            `A '${body.sourceType}' source connects to a server: sourceConfig is missing ` +
            `${where.join(' and ')}, or the DAV base URL (url) that names both.`,
          params: { guide: `dav#${body.sourceType}-source` },
        });
      }
    }
    const login = (['username', 'password'] as const).filter((k) => !body.sourceConfig[k]);
    if (login.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', login[0]!],
        message:
          `A '${body.sourceType}' source signs in with the account's login: sourceConfig is ` +
          `missing ${login.join(' and ')}.`,
        params: { guide: `dav#${body.sourceType}-source` },
      });
    }
    const davRefusal = sourceDomainRefusal(body.sourceType, body.syncConfig.domains);
    if (davRefusal) {
      ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: davRefusal });
    }
  } else if (body.sourceType === 'imap') {
    const nowhere = noServerToSignInTo(body.sourceConfig);
    if (nowhere) ctx.addIssue({ code: 'custom', path: ['sourceConfig', nowhere.key], message: nowhere.message });
  } else {
    const missing = (['tenantId', 'clientId', 'clientSecret'] as const).filter(
      (k) => !body.sourceConfig[k],
    );
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceConfig', missing[0]!],
        message:
          `A '${body.sourceType}' source authenticates with your own Entra app registration ` +
          `(the client-credentials flow): sourceConfig is missing ${missing.join(', ')}. ` +
          'Register the app in your own tenant and grant admin consent.',
        params: { guide: 'microsoft#application' },
      });
    }
  }
  if (body.targetFolderPrefix !== undefined) {
    try {
      parseTargetFolderPrefix(body.targetFolderPrefix);
    } catch (err) {
      ctx.addIssue({
        code: 'custom',
        path: ['targetFolderPrefix'],
        message: err instanceof ConfigError ? err.message : String(err),
      });
    }
  }
  refuseTestersThrottle(ctx, body.throttleConfig);
  // WHERE the target is, demanded per type (2026-09-07). `nextcloud` is the
  // one target whose address is a URL: host and port cannot be right for it,
  // so its door does not ask for them and this must not either. Every other
  // type is still refused without a server to reach — the check moved, it
  // did not weaken. A reused connection carries its own address, as ever.
  if (!body.targetConnectionId) {
    if (body.targetType === 'nextcloud') {
      if (!body.targetConfig.url?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['targetConfig', 'url'],
          message:
            'A Nextcloud target is reached at its DAV base URL, which is missing ' +
            '(targetConfig.url). It is the address in your browser with /remote.php/dav ' +
            'on the end, such as https://cloud.example.com/remote.php/dav — a host and ' +
            'port cannot express it, which is why this target does not ask for them.',
        });
      }
    } else {
      if (!body.targetConfig.host?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['targetConfig', 'host'],
          message:
            `A ${body.targetType} target needs the server to sign in to: ` +
            'targetConfig.host is missing.',
        });
      }
      if (body.targetConfig.port === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['targetConfig', 'port'],
          message:
            `A ${body.targetType} target needs the port to reach that server on: ` +
            'targetConfig.port is missing.',
        });
      }
    }
  }
  // A face a kind takes only once its account stores a grant (Cirrux Drive,
  // 0160 T5) can be asked of a STORED account: whether it carries the grant is
  // the row's to say, and the reuse below reads it. A new account has none.
  const domainRefusal = targetDomainRefusal(
    body.targetType,
    body.syncConfig.domains,
    body.targetConnectionId ? grantableTargetFaces(body.targetType) : [],
  );
  if (domainRefusal) {
    ctx.addIssue({ code: 'custom', path: ['syncConfig', 'domains'], message: domainRefusal });
  }
  // The soverin account kind carries mail only through a mail server the
  // person NAMED (0106 T4b — never guessed from the provider's name). A
  // reused connection is exempt here because its stored config may already
  // carry the host; the mail seam refuses at build time with the same field
  // name if it does not. Cirrux's account is built the same way (0160), so
  // the rule is the table's and the sentence names the kind it refuses.
  if (
    storesItsMailServer(body.targetType) &&
    body.syncConfig.domains.includes('email') &&
    !body.targetConnectionId &&
    !body.targetConfig.mailHost?.trim()
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['targetConfig', 'mailHost'],
      message:
        `${aTarget(body.targetType)} carries email only when the account's mail server is stored: ` +
        'targetConfig.mailHost is missing. Enter the IMAP host your provider names (the ' +
        'account settings page lists it) — or drop the email data type; calendars and ' +
        'contacts need no mail server.',
    });
  }
  // A kind whose mail signs in apart (workplan 0161 T1: infomaniak) carries
  // mail only with the mailbox's own login, and half of one is refused
  // whatever is ticked: it can sign in to nothing, and stored, it would read
  // later as a mail face set up wrong. Exempt on reuse, as the mail server
  // is: the stored record may hold the login, and the mail seam refuses by
  // the same field names at build time if it does not.
  if (!body.targetConnectionId) {
    const half = halfMailLogin(body.targetType, body.targetConfig);
    if (half) {
      ctx.addIssue({
        code: 'custom',
        path: ['targetConfig', half],
        message: halfMailLoginRefusal(half),
      });
    } else if (
      signsInToMailApart(body.targetType) &&
      body.syncConfig.domains.includes('email') &&
      missingMailLogin(body.targetType, body.targetConfig).length > 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['targetConfig', 'mailUsername'],
        message:
          `${aTarget(body.targetType)} carries email only when the mailbox's own login is stored: ` +
          'targetConfig.mailUsername and targetConfig.mailPassword are missing. Enter the mailbox ' +
          'address and the password made for that address (an app password is refused for mail) ' +
          '— or drop the email data type; calendars, contacts and tasks sign in with the sync ' +
          'login alone.',
      });
    }
  }
  if (body.syncConfig.schedule !== undefined) refuseUnreadableSchedule(ctx, body.syncConfig.schedule);
});

/**
 * "A soverin target", "An infomaniak target": the start of the two mail
 * refusals above, whose kinds are named as they are stored.
 */
function aTarget(kind: string): string {
  return `${/^[aeiou]/i.test(kind) ? 'An' : 'A'} ${kind} target`;
}

/**
 * A schedule the tick cannot evaluate, or one faster than the floor, refused
 * on the box it was typed in.
 *
 * One function for both doors, create and update, so a cadence refused at
 * create is not one the migration page can store afterwards, in other words.
 * The floor (workplan 0143 T2b) is the tick's own number, from the module the
 * tick reads schedules with, so the doors and the tick cannot disagree on it.
 */
function refuseUnreadableSchedule(ctx: IssueSink, schedule: string): void {
  const cronProblem = describeCronScheduleProblem(schedule);
  if (cronProblem) {
    ctx.addIssue({
      code: 'custom',
      path: ['syncConfig', 'schedule'],
      message:
        `The sync schedule is not a valid cron expression: ${cronProblem}. ` +
        'The scheduler could not evaluate it and would fall back to syncing every ' +
        '15 minutes, silently ignoring the cadence you stated — so it is refused here instead.',
    });
    return;
  }
  const gap = shortestGapMinutes(schedule);
  if (gap < SCHEDULE_FLOOR_MINUTES) {
    ctx.addIssue({
      code: 'custom',
      path: ['syncConfig', 'schedule'],
      message:
        `A migration syncs at most every ${SCHEDULE_FLOOR_MINUTES} minutes, and this schedule ` +
        `would start a pass every ${gap === 1 ? 'minute' : `${gap} minutes`}. ` +
        `Choose ${SCHEDULE_FLOOR_MINUTES} minutes or longer.`,
    });
  }
}

/** Exported for the retraction guard too: the update path must refuse the
 *  withdrawn modes with the same words as create (sync-mode.unit.test.ts).
 *  Built from the BASE object because zod refuses .partial() on a schema
 *  carrying cross-field refinements — and the coherence checks read fields a
 *  partial body may legitimately omit. */
/**
 * AND PARTIAL ALL THE WAY DOWN, which `.partial()` alone is not (0125 T3).
 *
 * `.partial()` is SHALLOW: it made `sourceConfig` optional and left the object
 * inside it exactly as strict as create's, where `username` is required. So
 * the only `sourceConfig` this route would accept was one carrying the account
 * name — a field a revision never means to send, and one this route would
 * refuse to act on if it did.
 *
 * That shut the door in front of everything #1004 built. A body proposing only
 * an export policy was answered `400 Validation error: sourceConfig.username`,
 * and a body proposing a new root folder got the same — so the refusal written
 * to say *"items already copied would sit outside the new folder"* could not be
 * reached through the route it guards. Hard rule 9 twice over: the caller is
 * told the wrong reason, and a refusal that never fires cannot be trusted to
 * fire.
 *
 * Widening what PARSES is not widening what is WRITTEN. The handler writes
 * status, mode, pattern, the export policy and the schedule; every other field
 * goes through `mayRevise` first, which is the point of the table. The comment above says
 * "a partial body may legitimately omit" fields — this makes that true of the
 * nested objects too, which is what it always meant.
 *
 * AND `syncConfig` CARRIES THE SCHEDULE ONLY (the owner, 2026-09-28: the
 * schedule can be changed on the migration page). Create's shape defaults
 * `domains` to `['email']`, and zod 4 applies that default inside `.partial()`
 * too, so every update body parsed to a `syncConfig` claiming email, whatever
 * it sent, and the route echoed it back. A data type is added through
 * `POST …/domains`, never through this route, so `domains` is not read here.
 */
export const UpdateMappingSchema = CreateMappingBase.partial()
  .extend({
    sourceConfig: CreateMappingBase.shape.sourceConfig.partial().optional(),
    targetConfig: CreateMappingBase.shape.targetConfig.partial().optional(),
    // A cron, or null for the automatic cadence (workplan 0157 T7): every hour
    // for 14 days, then every 6 hours, then daily, as the tick reads a
    // migration with no schedule of its own.
    syncConfig: z.object({ schedule: z.string().nullable().optional() }).optional(),
  })
  .superRefine((body, ctx) => {
    if (body.sourceConfig) refuseUnreadableExportFormat(ctx, body.sourceConfig);
    if (typeof body.syncConfig?.schedule === 'string') refuseUnreadableSchedule(ctx, body.syncConfig.schedule);
    refuseTestersThrottle(ctx, body.throttleConfig);
    // The folder the copies land in, by the parser create and the appliance
    // read it with (0153 open question 5, item 4).
    if (body.targetFolderPrefix !== undefined) {
      try {
        parseTargetFolderPrefix(body.targetFolderPrefix);
      } catch (e) {
        if (!(e instanceof ConfigError)) throw e;
        ctx.addIssue({ code: 'custom', path: ['targetFolderPrefix'], message: e.message });
      }
    }
    // A name of spaces is no name (0153 open question 5, item 4): the route
    // stores it trimmed, and a migration called nothing is one nobody can find.
    if (body.name !== undefined && body.name.trim() === '') {
      ctx.addIssue({
        code: 'custom',
        path: ['name'],
        message: "A migration's name cannot be empty: type the words it should be called by.",
      });
    }
  });

/**
 * HOW FAST A MIGRATION MAY ASK ITS PROVIDERS IS THE OPERATOR'S (workplan 0143
 * T2c). The appliance's owner sets `throttleConfig` for their own machine; on
 * managed, one organisation's value spends a budget every organisation shares
 * (the rate budget per tenant, the machine's passes) and can raise a
 * provider's own ceiling past the point where it locks the account. The web
 * app never sends it, so no tester loses anything. Refused on both doors, so
 * no body carries it silently.
 */
function refuseTestersThrottle(ctx: IssueSink, throttleConfig: unknown): void {
  if (throttleConfig === undefined) return;
  ctx.addIssue({
    code: 'custom',
    path: ['throttleConfig'],
    message:
      'How fast a migration may ask its providers is set by the operator of this service, not by ' +
      'the organisation: leave throttleConfig out. Each migration gets the rate its providers allow.',
  });
}

/**
 * Prove a connection before creating anything (workplan 0046).
 *
 * One side per call — the wizard collects the source and target on different
 * steps and tests them as they are completed. The probe runs on EXACTLY the
 * shapes create would store (`sourceConnectionConfig` + the credential record
 * that would be encrypted), interpreted by the same builders a sync pass
 * uses, so a passed test cannot diverge from what was saved.
 */
const TestConnectionSchema = z.object({
  side: z.enum(['source', 'target']),
  sourceType: CreateMappingBase.shape.sourceType.optional(),
  sourceConfig: CreateMappingBase.shape.sourceConfig.optional(),
  targetType: CreateMappingBase.shape.targetType.optional(),
  targetConfig: CreateMappingBase.shape.targetConfig.optional(),
});

/**
 * The shared drives a Google credential can see (workplan 0049): the wizard's
 * "browse" behind the rootFolderId field, so a shared-drive migration does not
 * require pasting an id out of the admin console. Read-only (`drives.list`),
 * and the credentials travel in the request exactly as test-connection's do —
 * nothing is stored.
 */
/**
 * The Google browse's shape (ADR-0041): the pair is optional as a WHOLE,
 * because the deployment may carry it — `resolveGoogleClient` decides, in
 * the order the consent route uses. `.min(1)` on the optional halves so an
 * empty string is refused rather than read as "the deployment's".
 */
const GoogleBrowseSchema = z.object({
  clientId: z.string().min(1).optional(),
  clientSecret: z.string().min(1).optional(),
  refreshToken: z.string().min(1),
});

/**
 * Dropbox's browse, the same rule against its own application (2026-09-02:
 * Connect with Dropbox): the same three names, the pair optional as a whole,
 * and `resolveDropboxClient` — never Google's resolver — supplying the
 * deployment's App key and secret where none were sent. Until then the
 * wizard's folder browse stayed dead behind two fields the fold had taken.
 */
const DropboxBrowseSchema = GoogleBrowseSchema;

/** The refusal for a body the Dropbox browse cannot read. */
const DROPBOX_BROWSE_BODY_REFUSAL = {
  error: 'invalid_body',
  message:
    'Send { refreshToken } and, unless this deployment carries its own Dropbox app, ' +
    '{ clientId, clientSecret } — the App key and App secret, under the same keys the ' +
    'Dropbox source stores.',
} as const;

/** The refusal for a body the Google browse cannot read. */
const GOOGLE_BROWSE_BODY_REFUSAL = {
  error: 'invalid_body',
  message:
    'Send { refreshToken } and, unless this deployment carries its own Google client, ' +
    '{ clientId, clientSecret } — the values the Drive source stores.',
} as const;

router.post(
  '/google-drive/shared-drives',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = GoogleBrowseSchema.safeParse(req.body);
      if (!parsed.success) {
        return void writeRefusal(res, 400, GOOGLE_BROWSE_BODY_REFUSAL);
      }
      const client = resolveGoogleClient(parsed.data);
      if (!client.ok) {
        return void writeRefusal(res, 400, { error: client.error, message: client.reason });
      }
      res.json(
        await listGoogleSharedDrives({
          clientId: client.clientId,
          clientSecret: client.clientSecret,
          refreshToken: parsed.data.refreshToken,
        }),
      );
    } catch (error) {
      serverFault(res, 'listing_failed', 'listing the shared drives', error);
    }
  },
);

// The other half of the browse (workplan 0051): folders other accounts
// shared with this credential — each migratable by rooting a mapping at its
// id. Same credentials, same read-only posture as shared-drives above.
router.post(
  '/google-drive/shared-folders',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = GoogleBrowseSchema.safeParse(req.body);
      if (!parsed.success) {
        return void writeRefusal(res, 400, GOOGLE_BROWSE_BODY_REFUSAL);
      }
      const client = resolveGoogleClient(parsed.data);
      if (!client.ok) {
        return void writeRefusal(res, 400, { error: client.error, message: client.reason });
      }
      res.json(
        await listGoogleSharedFolders({
          clientId: client.clientId,
          clientSecret: client.clientSecret,
          refreshToken: parsed.data.refreshToken,
        }),
      );
    } catch (error) {
      serverFault(res, 'listing_failed', 'listing the shared folders', error);
    }
  },
);

// Dropbox's turn at the same browse (workplan 0055 follow-up): the shared
// folders this credential can see. A MOUNTED folder's path is what goes in
// rootPath; an unmounted one is shown so the owner knows it exists —
// mounting happens in Dropbox itself, never here. The trio keys are the
// shared OAuth shape; Dropbox's App Console words for the first two are
// "App key" and "App secret". Needs the `sharing.read` scope beside the
// files scopes — an app created without it gets Dropbox's refusal verbatim,
// and so does a token from Connect with Dropbox where the person did not tick
// that Ownpace may read who they share with (workplan 0140, open question 5).
router.post(
  '/dropbox/shared-folders',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = DropboxBrowseSchema.safeParse(req.body);
      if (!parsed.success) {
        return void writeRefusal(res, 400, DROPBOX_BROWSE_BODY_REFUSAL);
      }
      const client = resolveDropboxClient(parsed.data);
      if (!client.ok) {
        return void writeRefusal(res, 400, { error: client.error, message: client.reason });
      }
      res.json(
        await listDropboxSharedFolders({
          clientId: client.clientId,
          clientSecret: client.clientSecret,
          refreshToken: parsed.data.refreshToken,
        }),
      );
    } catch (error) {
      serverFault(res, 'listing_failed', 'listing the Dropbox shared folders', error);
    }
  },
);

router.post('/test-connection', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const parsed = TestConnectionSchema.safeParse(req.body);
    if (!parsed.success) return void refuseInvalid(res, 'invalid_body', parsed.error.issues);
    const body = parsed.data;
    if (body.side === 'source') {
      if (!body.sourceType || !body.sourceConfig) {
        return void writeRefusal(res, 400, {
          error: 'invalid_body',
          message: 'Testing the source needs sourceType and sourceConfig.',
        });
      }
      const half = { sourceType: body.sourceType, sourceConfig: body.sourceConfig };
      const nowhere = body.sourceType === 'imap' ? noServerToSignInTo(body.sourceConfig) : undefined;
      if (nowhere) return void writeRefusal(res, 400, { error: 'invalid_body', message: nowhere.message });
      const settings = sourceSettings(half);
      if ('refused' in settings) return void writeRefusal(res, 400, { error: 'invalid_body', message: settings.refused });
      const { config } = settings;
      // NOT A PATH ON THIS MACHINE (0136 T5), judged on exactly what the probe
      // would open. See `archive-on-the-server.ts`.
      const onServer = archiveOnServerRefusal(sourceKindFor(body.sourceType), config);
      if (onServer) {
        return void writeRefusal(res, 400, { error: onServer.error, message: onServer.reason }, { fields: onServer.fields });
      }
      // One test against the member's limit, then the answer from its parts (0136 T3).
      if (refusedOverTestLimit(req, res)) return;
      const result = probeAnswers('testing a connection', req.tenantId).result(
        await probeSourceConnection(sourceKindFor(body.sourceType), config, sourceCredentialRecord(half)),
      );
      return void res.json(result);
    }
    if (!body.targetType || !body.targetConfig) {
      return void writeRefusal(res, 400, {
        error: 'invalid_body',
        message: 'Testing the target needs targetType and targetConfig.',
      });
    }
    // Half a mail login is refused here as at the create door (workplan 0161
    // T1), before anything is probed: a Test of what could never be stored.
    const halfLogin = halfMailLogin(body.targetType, body.targetConfig);
    if (halfLogin) {
      return void writeRefusal(res, 400, { error: 'missing_fields', message: halfMailLoginRefusal(halfLogin) }, { fields: [halfLogin] });
    }
    if (refusedOverTestLimit(req, res)) return;
    // EXACTLY the record create would encrypt (`targetCredentialRecord`), so a
    // passed Test cannot have tested a different secret than the one saved.
    const result = probeAnswers('testing a connection', req.tenantId).result(
      await probeTargetConnection(
        body.targetType,
        targetConnectionConfig({ targetType: body.targetType, targetConfig: body.targetConfig }),
        targetCredentialRecord(body.targetType, body.targetConfig),
      ),
    );
    return void res.json(result);
  } catch (error) {
    // Provider-side failures are ANSWERS ({ok:false, reason}) from the probe;
    // only a genuine coding error lands here.
    serverFault(res, 'probe_failed', 'testing this connection', error);
  }
});

const TriggerSyncSchema = z.object({
  type: z.enum(['full', 'delta']).optional(),
  mode: z.string().optional(), // Accept legacy 'mode' field for tests
  // The final pass before the switch, which Finish asks for: Free's pace does
  // not hold it back (`free-pace.ts`, workplan 0157 T2).
  final: z.boolean().optional(),
  // `true` for every domain the pass runs, or a list to pick which — "the
  // tasks came out wrong, do those again" without re-reading the mailbox.
  forceFullScan: z
    .union([z.boolean(), z.array(z.enum(['file', 'email', 'calendar', 'contact', 'task']))])
    .default(false),
}).passthrough(); // Allow additional fields

// No gracePeriodHours: the cutover task prepares and verifies, then stops at
// READY_FOR_CUTOVER for operator approval. It does not execute the cutover and
// does not start a grace period, so accepting a grace-period setting here would
// be accepting a knob that turns nothing.
const TriggerCutoverSchema = z.object({
  skipFinalSync: z.boolean().default(false),
  skipVerification: z.boolean().default(false),
  // One data type's cutover (0128 T5, slice 5c): its own ledger, its own final
  // sync and its own gate. Absent for the whole migration.
  domain: z.enum(DISCOVERY_DOMAINS).optional(),
  pattern: z.string().optional(), // Accept legacy 'pattern' field for tests
}).passthrough(); // Allow additional fields

/**
 * GET /api/mappings
 * 
 * List all mappings for the current tenant
 */
router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;

    if (!tenantId) {
      writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
      return;
    }

    const pool = getSharedPool();

    // One tenant-scoped read for everything the list needs. The old mapper
    // hardcoded sourceType 'imap' / targetType 'jmap' (misreporting the
    // wizard's choices), sent tenant_id in snake case, and omitted the domains
    // and lastSyncAt entirely — the client schema could never parse a single
    // row (0033 T1). The real kinds live on the connection rows, reached via
    // each mapping's mailboxes; domains live in scope_selection; lastSyncAt is
    // the newest domain completion, same definition as GET /:mappingId.
    const { mappings, mailboxes, connections, scopeRows, statusRows, stopped } = await withTenantDb(
      tenantId,
      pool,
      async (db) => {
        const mappings = await db
          .select()
          .from(schema.mailboxMapping)
          .where(eq(schema.mailboxMapping.tenantId, tenantId));
        if (mappings.length === 0) {
          return { mappings, mailboxes: [], connections: [], scopeRows: [], statusRows: [], stopped: [] };
        }
        // One after another, here and below: a transaction is one connection,
        // and pg asks it one thing at a time (2026-12-24;
        // `scripts/a-transaction-asked-several-things-at-once.unit.test.ts`).
        const mailboxes = await db
          .select({ id: schema.mailbox.id, connectionId: schema.mailbox.connectionId })
          .from(schema.mailbox)
          .where(eq(schema.mailbox.tenantId, tenantId));
        const connections = await db
          .select({ id: schema.connection.id, kind: schema.connection.kind })
          .from(schema.connection)
          .where(eq(schema.connection.tenantId, tenantId));
        const scopeRows = await db
          .select({
            mappingId: schema.scopeSelection.mappingId,
            domain: schema.scopeSelection.domain,
          })
          .from(schema.scopeSelection)
          .where(
            and(
              eq(schema.scopeSelection.tenantId, tenantId),
              eq(schema.scopeSelection.included, true),
            ),
          )
          .orderBy(schema.scopeSelection.domain);
        const statusRows = await db
          .select({
            mappingId: schema.migrationStatus.mappingId,
            completedAt: schema.migrationStatus.completedAt,
          })
          .from(schema.migrationStatus)
          .where(eq(schema.migrationStatus.tenantId, tenantId));
        const stopped = await readStopped(db, tenantId);
        return { mappings, mailboxes, connections, scopeRows, statusRows, stopped };
      },
    );

    const kindByConnection = new Map(connections.map((c) => [c.id, c.kind]));
    const kindByMailbox = new Map(
      mailboxes.map((mb) => [mb.id, kindByConnection.get(mb.connectionId)]),
    );
    const domainsByMapping = new Map<string, string[]>();
    for (const row of scopeRows) {
      const list = domainsByMapping.get(row.mappingId) ?? [];
      list.push(row.domain);
      domainsByMapping.set(row.mappingId, list);
    }
    const stoppedFrom = new Map(stopped.map((one) => [one.mappingId, one.stopsFrom.toISOString().slice(0, 10)]));
    const lastSyncByMapping = new Map<string, string>();
    for (const row of statusRows) {
      if (!row.completedAt) continue;
      const iso = row.completedAt.toISOString();
      const prev = lastSyncByMapping.get(row.mappingId);
      if (!prev || iso > prev) lastSyncByMapping.set(row.mappingId, iso);
    }

    res.json({
      mappings: mappings.map((m) => ({
        id: m.id,
        tenantId,
        name: m.name ?? m.mode, // real name (falls back to mode for legacy rows)
        sourceType: kindByMailbox.get(m.sourceMailboxId) ?? 'unknown',
        // targetMailboxId is nullable in the schema (a mapping can exist
        // before its target mailbox does) — that is one honest 'unknown'.
        targetType:
          (m.targetMailboxId ? kindByMailbox.get(m.targetMailboxId) : undefined) ?? 'unknown',
        status: m.status,
        mode: m.mode,
        pattern: m.pattern,
        domains: domainsByMapping.get(m.id) ?? [],
        lastSyncAt: lastSyncByMapping.get(m.id),
        // A test migration's own marker (0162 T1), for the list's *Test*
        // badge. Absent for every other.
        ...(m.testMarker !== null ? { testMarker: m.testMarker } : {}),
        // The day it stopped because nobody confirmed it for a year (terms §8;
        // 0189 T21), until somebody takes it up again. Absent for every other.
        ...(stoppedFrom.has(m.id) ? { stoppedUnconfirmed: stoppedFrom.get(m.id) } : {}),
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
      })),
    });
  } catch (error) {
    serverFault(res, 'list_failed', 'listing your migrations', error);
  }
});

/**
 * GET /api/migrations/progress (workplan 0154 T1 (b) to (d))
 *
 * WHERE EACH DATA TYPE OF EACH MIGRATION IS, for the lines on a person's card
 * and their page: each data type's pass state, phase and stop, the facts its
 * stage is read from; its counts against what discovery found, for the
 * sentence under the stage; and the migration's check, which the list does not
 * carry, so a line can say *Ready to switch* and when the check passed.
 *
 * Read per migration, inside one tenant transaction, by the readers the
 * migration's own page uses: the rows `buildDomainStatusReports` builds for
 * `GET /:mappingId`, the phases a pass is gated by (`readPathPhases`), and the
 * run `…/verify/report` serves (`runReportOf`), and whether a read-back has
 * finished (`hasBeenReadBack`). A data type the migration does
 * not copy (`skipped`) has no line, as on the migration's page. And whether a
 * migration waits its turn for a pass (`whichWaitTheirTurn`), which the runner
 * knows and the ledger does not. Registered before `/:mappingId`, which would
 * take *progress* for an id.
 */
/**
 * GET /api/migrations/pace (workplan 0157 T5)
 *
 * THE PACE THE ORGANISATION'S MIGRATIONS RUN AT, for the pages that list them:
 * the least minutes between two passes, 1,440 on Free outside the alpha, and
 * each migration's next pass by it, where that is still to come
 * (`paceOfOrganisation`). The person's page says it in one line. Registered
 * before `/:mappingId`, which would take *pace* for an id.
 */
router.get('/pace', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
      return;
    }
    res.json(await paceOfOrganisation(tenantId, getSharedPool()));
  } catch (error) {
    serverFault(res, 'pace_failed', 'reading the pace your migrations run at', error);
  }
});

/** That a migration is starting over, and how far, on the row of a list (workplan 0190). */
const startingOverSaid = (step: StartingOverStep | undefined) => (step === undefined ? {} : { startingOver: step });

router.get('/progress', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
      return;
    }
    const mappings = await withTenantDb(tenantId, getSharedPool(), async (db) => {
      const rows = await db
        .select({
          id: schema.mailboxMapping.id,
          status: schema.mailboxMapping.status,
          override: schema.mailboxMapping.sourceConfigOverride,
        })
        .from(schema.mailboxMapping)
        .where(eq(schema.mailboxMapping.tenantId, tenantId))
        .orderBy(schema.mailboxMapping.createdAt, schema.mailboxMapping.id);
      const waitForAnother = await whoWaitsForAnother(db, tenantId, rows.map(({ id }) => id));
      const out: MigrationProgressReport[] = [];
      for (const { id: mappingId, status, override } of rows) {
        const statuses = await new PgMigrationStatusStore(db).getStatus(tenantId as TenantId, mappingId as MappingId);
        const adopted = await new PgLedger(db).countAdoptedByDomain(tenantId as TenantId, mappingId as MappingId);
        const discovery = await new schema.PgDiscoveryStore(db).getDiscovery(
          tenantId as TenantId,
          mappingId as MappingId,
        );
        const scopeRows = await db
          .select({ domain: schema.scopeSelection.domain })
          .from(schema.scopeSelection)
          .where(
            and(
              eq(schema.scopeSelection.tenantId, tenantId),
              eq(schema.scopeSelection.mappingId, mappingId),
              eq(schema.scopeSelection.included, true),
            ),
          );
        const phases = await readPathPhases(db, tenantId, mappingId);
        const runs = await db
          .select()
          .from(schema.verificationRun)
          .where(
            and(
              eq(schema.verificationRun.tenantId, tenantId),
              eq(schema.verificationRun.mappingId, mappingId),
            ),
          )
          .orderBy(desc(schema.verificationRun.startedAt))
          .limit(1);
        // No failures read: a line counts none of them, and `domainProgressOf`
        // keeps none of the counts they feed.
        const reports = buildDomainStatusReports(
          statuses,
          [],
          adopted,
          foundByDomain(discoveryForSelection(discovery, scopeRows.map((r) => r.domain))),
        );
        out.push({
          mappingId,
          domains: reports
            .filter((r) => r.state !== 'skipped')
            .map((r) => domainProgressOf(r, phases ? phases.phaseOf(r.domain) : { phase: status })),
          check: checkFactsOf(runReportOf(runs[0]), mappingId),
          // Never *Ready to switch* while it copies only the last 90 days (0170 D8).
          ...(copiesOnlyRecent(override) ? { recentOnly: true as const } : {}),
          // What Confirmed says it is done by, on the list of steps (workplan 0189 T1).
          ...((await hasBeenReadBack(db, tenantId as TenantId, mappingId as MappingId)) ? { readBack: true as const } : {}),
          ...startingOverSaid(await startingOverStep(db, tenantId, mappingId)),
          ...(waitForAnother.has(mappingId) ? { waitsForAnother: true as const } : {}),
        });
      }
      return out;
    });
    const waiting = await whichWaitTheirTurn(tenantId, mappings.map((m) => m.mappingId), getSharedPool());
    res.json({
      mappings: mappings.map((m) => (waiting.has(m.mappingId) ? { ...m, waitsForItsTurn: true as const } : m)),
    } satisfies ProgressReport);
  } catch (error) {
    serverFault(res, 'progress_read_failed', 'reading where each migration is', error);
  }
});

/**
 * POST /api/mappings
 * 
 * Create a new migration mapping
 */
router.post('/', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req;
    const body = CreateMappingSchema.parse(req.body);

    if (!tenantId) {
      writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
      return;
    }

    // NOT A PATH ON THIS MACHINE (0136 T5). Nothing here opens the path, but
    // what this door stores a pass would read, so it is refused before
    // anything is written. Judged on WHERE THE PASS WILL READ (0148 T9
    // review): the new connection's config, or — reusing one — the stored
    // row with this mapping's override laid over it, which is what the pass
    // reads (`archiveLocationOnReuse`). Judged on the override alone, a row in
    // the destination's files reused with the next export's folder was
    // refused as a path on the server, and a JMAP destination was let through
    // for it, to fail in the pass.
    if (body.sourceType === 'archive') {
      const location = body.sourceConnectionId
        ? archiveLocationOnReuse(
            await storedConnectionConfig(tenantId, body.sourceConnectionId),
            sourceConfigOverride(body),
          )
        : sourceConnectionConfig(body);
      const onServer = archiveOnServerRefusal(sourceKindFor(body.sourceType), location);
      // In the one shape (0182 T3): the sentence as `message`, the field at fault beside it.
      if (onServer) {
        return void writeRefusal(res, 400, { error: onServer.error, message: onServer.reason }, { fields: onServer.fields });
      }
      // And in the destination's files, a destination that can serve it: the
      // superRefine's rule (0148 D11), asked again of the location the pass
      // will read, because a reused row can say `target` when the body does
      // not. The same shape as the schema's refusal, anchored the same way.
      const inTarget = location['where'] === 'target' ? archiveInTargetRefusal(body.targetType) : null;
      if (inTarget) {
        const issue = { code: 'custom', path: ['targetType'], message: inTarget };
        return void refuseInvalid(res, 'invalid_body', [issue]);
      }
    }

    // A closed organisation takes no new migration, and stores no new
    // credential (0085 T2): refused before anything is written.
    if (await refusedAsClosed(res, tenantId, getSharedPool())) return;

    // A schedule faster than the tier's pace (workplan 0157 T4): on Free, one
    // pass a day, outside the alpha. Refused before anything is written,
    // saying why and what changes it. No schedule (Automatic) is never refused.
    const atPace = await scheduleRefusalAtPace(tenantId, body.syncConfig.schedule, getSharedPool());
    if (atPace) {
      return void writeRefusal(
        res,
        409,
        { error: atPace.error, message: atPace.message },
        { leastMinutesBetweenPasses: atPace.leastMinutesBetweenPasses },
      );
    }
    // Nor does anybody who has not accepted the current texts, while the
    // deployment asks (0139 T3): this door stores the source's and the
    // destination's access.
    if (await refusedUntilAccepted(res, tenantId, req.userId, getSharedPool())) return;

    // The deployment's cap on unfinished migrations (0143 T2a), read per
    // request like every other deployment setting here. A value it cannot read
    // is a fault with a reference, not a silent default. An operator's room
    // for this organisation raises it: `holdTheCap` reads it in the
    // transaction below.
    const deploymentCap = maxMigrationsPerOrganisationFromEnv(process.env.MAX_MIGRATIONS_PER_ORGANISATION);

    // Persist the full chain in one tenant-scoped transaction (RLS-enforced):
    // source + target connection (with ENCRYPTED credentials), a mailbox per
    // connection, the mailbox_mapping, and one scope_selection row per domain.
    const created = await withTenantDb(tenantId, getSharedPool(), async (db) => {
      // Before anything is written: at most as many unfinished migrations as
      // this organisation may have, one create at a time (`migration-cap.ts`):
      // the deployment's number, or the room an operator gave it when that is
      // more.
      await holdTheCap(db, tenantId, deploymentCap);

      // A TEST ORGANISATION'S MIGRATION CARRIES ITS MARKER (workplan 0162 T1,
      // the owner's §2 (b) and (c)): copied onto the migration's own row
      // below, in this transaction, where nothing ever changes it (ledger
      // migration 0070's trigger, and the guard
      // `a-test-marker-only-a-create-writes`). Read under the organisation's
      // migrations lock `holdTheCap` has just taken, which the doors that
      // mark the organisation take too: a mark either committed before this
      // read, and is copied, or waits for this create to commit, and then
      // refuses, as it refuses any organisation that holds a migration.
      // Undefined for an organisation that is not a test, and the column
      // stays NULL.
      const testMarker = await testMarkerOfOrganisation(db, tenantId);

      // Never store plaintext secrets — encrypt via SecretStore. secret_ref is a
      // text column read back by decryptCredentials(string) → parseEncryptedSecret,
      // which expects the inner EncryptedSecret ({v,n,t,c}) JSON, so store `.encrypted`.
      // What gets encrypted follows the source type (0037 T6): an 'imap'
      // source signs in directly (username + password); 'oauth2'/'graph'
      // carry the per-customer Entra app registration — tenantId/clientId/
      // clientSecret are exactly the keys build-deps-from-mapping.ts reads
      // (tenantId doubling as the Graph-fallback signal for the IMAP path).
      // The superRefine above guarantees the registration fields are present.
      const sourceSecret = JSON.stringify(
        SecretStore.encryptCredentials(sourceCredentialRecord(body)).encrypted,
      );
      // The target's record through the one builder every door uses
      // (workplan 0161 T1): the sign-in pair, and for a kind that signs in to
      // mail apart, the mailbox's own login beside it.
      const targetSecret = JSON.stringify(
        SecretStore.encryptCredentials(targetCredentialRecord(body.targetType, body.targetConfig)).encrypted,
      );

      /**
       * Reuse a stored connection, or make one (workplan 0064).
       *
       * Reuse is checked against THIS tenant and the right role before it is
       * trusted: an id is a client-supplied value, and a mapping pointed at
       * another tenant's connection would read their mail. A mismatch is a
       * refusal naming what was wrong, not a silent fall back to creating a
       * new row — that would quietly store the credentials the caller was
       * trying not to re-send.
       */
      const reuseConnection = async (
        id: string,
        role: 'source' | 'target',
        wantKind: string,
      ): Promise<{ id: string; qualification: unknown; secretRef: unknown }> => {
        const rows = await db
          .select({
            id: schema.connection.id,
            role: schema.connection.role,
            kind: schema.connection.kind,
            qualification: schema.connection.qualification,
            secretRef: schema.connection.secretRef,
          })
          .from(schema.connection)
          .where(and(eq(schema.connection.id, id), eq(schema.connection.tenantId, tenantId)));
        const found = rows[0];
        if (!found) {
          throw new ConfigError(`No connection ${id} belongs to this tenant.`);
        }
        if (found.role !== role) {
          throw new ConfigError(
            `Connection ${id} is a ${found.role}, so it cannot be used as the ${role}.`,
          );
        }
        // The KIND has to match too (workplan 0068). The wizard's picker only
        // offers connections of the selected type, so this looked unreachable —
        // but the selected type can CHANGE after a connection is picked, and
        // the id rode along. A Box connection accepted for a Dropbox mapping
        // would then be handed to the Dropbox factory, which would fail at the
        // first request with a credential-shaped error rather than a refusal
        // anybody could act on. The client now clears the id on a provider
        // switch; this is the half that does not depend on the client.
        if (found.kind !== wantKind) {
          throw new ConfigError(
            `Connection ${id} is a '${found.kind}' connection, so it cannot be used for a ` +
              `'${wantKind}' ${role}. Pick a ${wantKind} connection, or enter new credentials.`,
          );
        }
        return { id: found.id, qualification: found.qualification, secretRef: found.secretRef };
      };

      const sourceConn = body.sourceConnectionId
        ? await reuseConnection(body.sourceConnectionId, 'source', sourceKindFor(body.sourceType))
        : firstOrThrow(
            await db
              .insert(schema.connection)
              .values({
                tenantId,
                role: 'source',
                kind: sourceKindFor(body.sourceType),
                displayName: `${body.name} (source)`,
                config: sourceConnectionConfig(body),
                secretRef: sourceSecret,
              })
              .returning({ id: schema.connection.id }),
            'source connection',
          );

      const targetConn = body.targetConnectionId
        ? await (async () => {
            const reused = await reuseConnection(body.targetConnectionId!, 'target', body.targetType);
            // A destination a person connected themselves takes only their
            // migrations (workplan 0174 §4.3, D1 (a)): this one is for the
            // person the body names, or for nobody yet.
            const notTheirs = await receivingRefusal(db, tenantId, body.targetConnectionId!, body.forPerson ?? null);
            if (notTheirs) throw new GrantedByAnother(notTheirs);
            // What the account itself MEASURED constrains what a mapping may
            // ask of it (0106 T3a) — the shared gate, so the wizard's marking
            // and this refusal are one sentence. Only a well-formed measured
            // 'no' refuses; unknown and absent records never do (the
            // three-state rule): the static matrix above stays the ceiling,
            // this reads the account's own record beneath it.
            const refusal = measuredNoRefusal(reused.qualification, body.syncConfig.domains);
            if (refusal) throw new ConfigError(refusal.en, refusal.nl);
            // AND WHAT ITS CREDENTIALS CARRY (0160 T5): a face the kind takes
            // only with a grant is refused unless the account stores one,
            // whatever its record says, in the sentence that names the button.
            const grantable = grantableTargetFaces(body.targetType);
            if (grantable.some((d) => body.syncConfig.domains.includes(d))) {
              const stored = reused.secretRef ? SecretStore.decryptCredentials(reused.secretRef as object) : {};
              const ungranted = targetDomainRefusal(
                body.targetType,
                body.syncConfig.domains,
                grantedTargetFacesOf(body.targetType, stored),
              );
              if (ungranted) throw new ConfigError(ungranted);
            }
            return reused;
          })()
        : firstOrThrow(
            await db
              .insert(schema.connection)
              .values({
                tenantId,
                role: 'target',
                // targetType values (jmap/imap/caldav/carddav/webdav/soverin) are all valid connection kinds.
                kind: body.targetType,
                displayName: `${body.name} (target)`,
                config: targetConnectionConfig(body),
                secretRef: targetSecret,
              })
              .returning({ id: schema.connection.id }),
            'target connection',
          );

      /**
       * ONE mailbox per connection, found or created (workplan 0071 T6).
       *
       * This used to be a bare INSERT of `external_id: 'primary'` per side.
       * `mailbox` declares `UNIQUE (connection_id, external_id)`, so the first
       * migration on a stored connection succeeded and every later one died on
       * a 23505 the route turned into a 500 — the connection-reuse feature
       * (0064) failing at the one thing it exists for, and 0069 made it
       * near-certain to be hit, because testing now saves a connection and the
       * wizard holds its id from then on. The owner met it as reference
       * `e133a809`.
       *
       * The constraint was right and the INSERT was wrong: a connection is one
       * account, so it has one mailbox row, and reusing the connection means
       * reusing that row. `primaryAddress` is only overwritten when the body
       * actually carries one — a reused connection hides the username input,
       * so trusting the body blindly renamed a real mailbox to ''.
       */
      const mailboxFor = async (
        connectionId: string,
        username: string,
        label: string,
      ): Promise<{ id: string }> => {
        const existing = await db
          .select({ id: schema.mailbox.id })
          .from(schema.mailbox)
          .where(
            and(
              eq(schema.mailbox.connectionId, connectionId),
              eq(schema.mailbox.externalId, 'primary'),
            ),
          );
        const found = existing[0];
        if (found) {
          if (username) {
            await db
              .update(schema.mailbox)
              .set({ primaryAddress: username })
              .where(eq(schema.mailbox.id, found.id));
          }
          return found;
        }
        return firstOrThrow(
          await db
            .insert(schema.mailbox)
            .values({
              tenantId,
              connectionId,
              kind: 'user',
              externalId: 'primary',
              primaryAddress: username,
            })
            .returning({ id: schema.mailbox.id }),
          label,
        );
      };

      const sourceMailbox = await mailboxFor(
        sourceConn.id,
        body.sourceConfig.username,
        'source mailbox',
      );
      const targetMailbox = await mailboxFor(
        targetConn.id,
        body.targetConfig.username,
        'target mailbox',
      );

      /**
       * The same two accounts, twice, into the same place (owner decision
       * 2026-08-18): refused, because both mappings would copy the same items
       * to the same destination and double everything in the target. A
       * different target folder prefix makes them not overlap, and is the
       * answer this refusal points at — migration 0022 enforces exactly that
       * triple, so this check and the index cannot disagree about what counts
       * as "the same migration twice".
       */
      const prefix = parseTargetFolderPrefix(body.targetFolderPrefix) ?? null;
      const clash = await db
        .select({ id: schema.mailboxMapping.id, name: schema.mailboxMapping.name })
        .from(schema.mailboxMapping)
        .where(
          and(
            eq(schema.mailboxMapping.sourceMailboxId, sourceMailbox.id),
            eq(schema.mailboxMapping.targetMailboxId, targetMailbox.id),
            prefix === null
              ? isNull(schema.mailboxMapping.targetFolderPrefix)
              : eq(schema.mailboxMapping.targetFolderPrefix, prefix),
          ),
        );
      if (clash[0]) {
        throw new DuplicateMappingError(clash[0].id, clash[0].name ?? null);
      }

      const mapping = firstOrThrow(
        await db
          .insert(schema.mailboxMapping)
          .values({
            tenantId,
            sourceMailboxId: sourceMailbox.id,
            targetMailboxId: targetMailbox.id,
            mode: body.mode ?? 'mirror',
            // 0013 T5: new mappings land PAUSED (draft) — the owner reviews the discovery
            // counts + scope manifest and clicks "Start migration" (POST …/start) to activate.
            status: body.status ?? 'paused',
            pattern: body.pattern,
            name: body.name,
            schedule: body.syncConfig.schedule,
            // Parsed, not raw: '/Gmail/' stores as 'Gmail', and '' as NULL —
            // the same normalisation the appliance's config loader applies.
            targetFolderPrefix: parseTargetFolderPrefix(body.targetFolderPrefix) ?? null,
            // Never the tester's (0143 T2c): refused at the door, so there is
            // nothing to store. A row written before that is clamped where a
            // pass reads it (`tenantThrottleLimiter`).
            throttleConfig: null,
            /**
             * When a connection is SHARED, this mapping's own answers to
             * "whose data, and where" (migration 0021). Only recorded when
             * reusing: a mapping with its own connection already has these on
             * it, and writing them twice would create two places to disagree.
             */
            sourceConfigOverride: createdOverride(body, new Date()),
            targetConfigOverride: body.targetConnectionId ? targetConfigOverride(body) : null,
            // The organisation's marker, read above: never the body's.
            testMarker: testMarker ?? null,
          })
          .returning(),
        'mapping',
      );

      if (body.syncConfig.domains.length > 0) {
        await db.insert(schema.scopeSelection).values(
          body.syncConfig.domains.map((domain) => ({ tenantId, mappingId: mapping.id, domain, included: true })),
        );
      }

      // A mapping created directly as 'active' never passes the start route,
      // so its paths take their slots here — same transaction as the mapping
      // and its scope (workplan 0109 T1b). The default draft ('paused') gets
      // no rows: absent means `ready`, and a draft has not moved anything.
      if (mapping.status === 'active') {
        await movePathsWithMapping(db, tenantId, mapping.id, { from: null, to: 'active' });
      }

      // Made for a person (0174 §8.2): theirs in the same transaction, so a
      // migration into an account they connected is never anybody's between
      // the two calls the wizard used to make.
      if (body.forPerson !== undefined) {
        const given = await addMigrationToPerson(db, tenantId, body.forPerson, mapping.id, req.userId);
        if (given.kind === 'no_such_person') throw new ForPersonNotFound();
      }

      return mapping;
    });

    res.status(201).json({
      id: created.id,
      tenantId,
      name: created.name,
      sourceType: body.sourceType,
      targetType: body.targetType,
      status: created.status,
      mode: created.mode,
      pattern: created.pattern ?? undefined,
      syncConfig: { domains: body.syncConfig.domains, schedule: created.schedule ?? undefined },
      // A test migration's marker, as it was copied (0162 T1). Absent for
      // every other.
      ...(created.testMarker !== null ? { testMarker: created.testMarker } : {}),
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    });
  } catch (error) {
    if (refusedPastTheTier(res, error)) return;
    if (error instanceof z.ZodError) {
      // The sentences the schema wrote for exactly this refusal, as `message`,
      // where serverMessage() finds them — `details` alone left the wizard
      // rendering the two words 'Validation error' while the refusal that
      // names both sides of an incoherent choice sat unread in the issue list
      // (0037 T4). `refuseInvalid` sums them up so (0182 T3).
      refuseInvalid(res, 'invalid_body', error.issues);
    } else if (error instanceof ConfigError) {
      // A reused account that cannot carry what was asked, found in the
      // create transaction: another role or kind, a face its own Test
      // measured as no (0106 T3a), or Cirrux Drive not connected on it (0160
      // T5). A refusal with its sentence, which until 2026-11-19 reached the
      // person as a 500 that called it a fault on our side. Nothing was stored.
      // `invalid_connection`: the account the body names cannot be used here (0182 T3).
      writeRefusal(res, 400, {
        error: 'invalid_connection',
        message: error.message,
        ...(error.messageNl !== undefined ? { messageNl: error.messageNl } : {}),
      });
    } else if (error instanceof ForPersonNotFound) {
      writeRefusal(res, PERSON_NOT_FOUND.status, { error: PERSON_NOT_FOUND.body.error, message: PERSON_NOT_FOUND.body.reason });
    } else if (error instanceof GrantedByAnother) {
      // A destination a person connected themselves, asked to take somebody
      // else's migration, or nobody's (workplan 0174 §4.3). Nothing was stored.
      writeRefusal(res, 409, { error: 'granted_by_another_person', message: error.said.en, messageNl: error.said.nl });
    } else if (error instanceof DuplicateMappingError) {
      // A refusal the person can act on, so it must not look like a fault:
      // this used to reach them as a 500 about a unique index (0071 T6).
      writeRefusal(
        res,
        409,
        { error: 'duplicate_mapping', message: error.message },
        { existingMappingId: error.existingId, existingMappingName: error.existingName },
      );
    } else if (error instanceof PastTheCap) {
      // Also a refusal the person can act on (0143 T2a): the sentence says how
      // many there are, how many there may be, and what makes room. Its Dutch
      // rides beside it as `messageNl`, as a link holder's refusals do.
      writeRefusal(
        res,
        409,
        { error: 'migration_cap', message: error.said.en, messageNl: error.said.nl },
        { unfinished: error.unfinished, cap: error.cap },
      );
    } else {
      // A 500 is a BUG, not a refusal, so its internals must not reach a
      // browser — a driver error can carry a connection string. But "Failed to
      // create mapping" alone left the owner with no way to get from a red box
      // on a phone to the cause, which is sitting in the log two metres away
      // (workplan 0068). So the log line and the response now share a short
      // reference: the message stays safe, and quoting it finds the stack.
      serverFault(res, 'create_failed', 'creating this migration', error);
    }
  }
});

/**
 * GET /api/mappings/:mappingId
 * 
 * Get mapping details
 */
router.get('/:mappingId', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const mappingId = req.params.mappingId;
    if (!mappingId || Array.isArray(mappingId)) {
      writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
      return;
    }
    const tenantId = req.tenantId;

    if (!tenantId) {
      writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
      return;
    }


    const pool = getSharedPool();

    // Query the mapping + its real source/target connections + scope selection +
    // ledger-derived per-domain status, all RLS-enforced under one tenant context.
    // Previously this handler returned hardcoded placeholder data (imap.example.com,
    // a fixed lastSyncAt, domains: ['email']) regardless of the mapping's actual
    // config or sync state — this is the real fix, not a Docker/environment issue.
    const { mapping, sourceConn, targetConn, scopeRows, domainStatus, failures, adopted, discovery, stopFacts, graceEnds, stopped } =
      await withTenantDb(
      tenantId,
      pool,
      async (db) => {
        const mappings = await db
          .select()
          .from(schema.mailboxMapping)
          .where(
            and(
              eq(schema.mailboxMapping.id, mappingId),
              eq(schema.mailboxMapping.tenantId, tenantId)
            )
          );
        const mapping = mappings[0];
        if (!mapping) {
          return {
            mapping: null,
            sourceConn: null,
            targetConn: null,
            scopeRows: [],
            domainStatus: [],
            failures: [],
            discovery: [],
            stopFacts: undefined,
            graceEnds: undefined,
            stopped: undefined,
          };
        }

        // THE MAPPING'S OWN CONNECTIONS, through its mailboxes — not the
        // tenant's first source and first target. That is what this used to
        // read (`sourceRows[0]`/`targetRows[0]`), which was correct for a
        // tenant with exactly one of each and wrong for every other: the
        // detail page for "G to Sov" reported the kind and account of
        // whichever target connection happened to sort first, while the
        // passes wrote to the one the mapping actually holds. Found live
        // 2026-09-11, on a tenant with two targets, when the page and the
        // Connections page disagreed about where the files had gone.
        const connectionOf = async (mailboxId: string | null) => {
          if (!mailboxId) return null;
          const rows = await db
            .select({ connection: schema.connection })
            .from(schema.mailbox)
            .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
            .where(and(eq(schema.mailbox.id, mailboxId), eq(schema.mailbox.tenantId, tenantId)));
          return rows[0]?.connection ?? null;
        };
        const sourceConn = await connectionOf(mapping.sourceMailboxId);
        const targetConn = await connectionOf(mapping.targetMailboxId);
        const scopeRows = await db
          .select()
          .from(schema.scopeSelection)
          .where(
            and(
              eq(schema.scopeSelection.tenantId, tenantId),
              eq(schema.scopeSelection.mappingId, mappingId),
              eq(schema.scopeSelection.included, true),
            ),
          )
          .orderBy(schema.scopeSelection.domain);
        const storedStatus = await new PgMigrationStatusStore(db).getStatus(
          tenantId as TenantId,
          mappingId as MappingId,
        );
        // The failure queue feeds the attention counts — same derivation as
        // the appliance's /status (see buildDomainStatusReports).
        const failures = await new PgLedger(db).listFailures(tenantId as TenantId, mappingId as MappingId);
        // What each domain LEFT AS IT WAS (0124 T2) — the one thing that
        // happened to an item that this page had no counter for, so its
        // totals never added up and there was nothing to read instead.
        const adopted = await new PgLedger(db).countAdoptedByDomain(tenantId as TenantId, mappingId as MappingId);
        // What discovery found of each data type (0154 T2): the *about* in
        // "18,234 of ~19,000", read in the same transaction as the
        // counts it is set against.
        const discovery = await new schema.PgDiscoveryStore(db).getDiscovery(
          tenantId as TenantId,
          mappingId as MappingId,
        );
        // What the stop door would accept for each data type (0128 T4,
        // slice 3c), read the way the door reads it.
        const stopFacts = await readPathStopFacts(db, tenantId, mappingId);
        // When each grace period ended, for the Finish page (0128 D7, T5
        // slice 7c).
        const graceEnds = await readGraceEnds(db, tenantId, mappingId);
        // How this migration's failures are said (0136 T3, second step).
        const said = await readFailureAnswers(db, tenantId, mappingId);
        // Whether it stopped because nobody confirmed it for a year (0189 T21).
        const stopped = (await readStopped(db, tenantId)).find((one) => one.mappingId === mappingId);

        return {
          mapping,
          sourceConn,
          targetConn,
          scopeRows,
          // Each data type's failure line in our words: a refusal from a host
          // a tester typed loses the server's bytes but an error document's
          // words (`failure-answer.ts`). The row keeps them, and the reference
          // beside the line finds the log line with the full text.
          domainStatus: storedStatus.map(said.status),
          failures,
          adopted,
          discovery,
          stopFacts,
          graceEnds,
          stopped,
        };
      },
    );

    if (!mapping) {
      writeRefusal(res, 404, NO_SUCH_MIGRATION);
      return;
    }

    // lastSyncAt: the most recent domain completion, if any have completed yet.
    const completedTimestamps = domainStatus
      .map((s) => s.completedAt)
      .filter((v): v is string => typeof v === 'string');
    const lastSyncAt = completedTimestamps.length > 0
      ? completedTimestamps.sort().at(-1)
      : undefined;

    // Config is real: host/port/useSsl come straight from the connection's
    // non-secret config JSON. The ACCOUNT is not always in there — where it
    // lives depends on the kind, which is `accountOnConnection`'s whole
    // subject. The password stays masked whatever that finds: never return the
    // real secret, even though it is available server-side for a sync pass.
    const usernameFor = (conn: typeof sourceConn): string | undefined =>
      accountOnConnection(conn);

    res.json({
      id: mapping.id,
      tenantId,
      name: mapping.name ?? mapping.mode,
      sourceType: sourceConn?.kind ?? 'unknown',
      targetType: targetConn?.kind ?? 'unknown',
      // Named, so the page can say WHICH account this migration signs in
      // with on each side. A migration called "G to Sov" whose target is in
      // fact the Nextcloud connection is a fact the operator has to be able
      // to read off the migration itself, not reconstruct from a failure
      // line on the Connections page.
      sourceConnection: sourceConn
        ? { id: sourceConn.id, name: sourceConn.displayName, kind: sourceConn.kind }
        : null,
      targetConnection: targetConn
        ? { id: targetConn.id, name: targetConn.displayName, kind: targetConn.kind }
        : null,
      /**
       * THE CONFIG THIS MIGRATION ACTUALLY RUNS UNDER, which until 2026-09-18
       * was not what this said.
       *
       * It spread the CONNECTION's config alone. A connection is shared, and
       * the fields that say whose data a mapping moves — a Box subject, a
       * Drive root folder, a Dropbox root path, the Google export policy —
       * are the MAPPING's, in `source_config_override`. So a page reading this
       * was shown the connection's answer for every one of them, which for a
       * mapping that overrides any of them is somebody else's setting.
       *
       * It matters more now than it did: 0125 T3 made the export policy
       * changeable, and a chooser showing the wrong current value is worse
       * than no chooser — it would read as "this migration exports to PDF"
       * about one that refuses, and a press to "change" it would be a change
       * away from something it never had.
       *
       * Merged exactly as a sync pass merges it (`build-deps-from-mapping`):
       * override over connection, KEY BY KEY, so an absent key keeps the
       * connection's value and a mapping with no override reads exactly as it
       * did before. One merge rule, so what a screen shows and what a pass
       * runs cannot disagree.
       *
       * `username` and `password` are stamped after, deliberately: the account
       * comes from `accountOnConnection`, which knows where each provider kind
       * keeps it, and the password is masked whatever either object held.
       */
      sourceConfig: {
        ...(sourceConn?.config as Record<string, unknown> ?? {}),
        // Without the 90-day setting, which is the migration's and is read as
        // `window` below, never a source field (workplan 0170 §5.2).
        ...withoutTheMigrationsOwn(mapping.sourceConfigOverride),
        username: usernameFor(sourceConn),
        password: '***',
      },
      /**
       * THE LAST 90 DAYS (workplan 0170 §5.2): whether this migration copies
       * only them, the window's start, and which data types have theirs in
       * and which are still copying them, from the window records in its
       * cursor store, so the page shows the milestone without a table.
       */
      window: await withTenantDb(tenantId, pool, (db) =>
        readWindowView(
          new PgCursorStore(db),
          tenantId as TenantId,
          mappingId as MappingId,
          parseRecentOnly((mapping.sourceConfigOverride as Record<string, unknown> | null)?.[RECENT_ONLY_FIELD]),
        ),
      ),
      targetConfig: {
        ...(targetConn?.config as Record<string, unknown> ?? {}),
        ...((mapping.targetConfigOverride as Record<string, unknown> | null) ?? {}),
        username: usernameFor(targetConn),
        password: '***',
      },
      syncConfig: {
        domains: scopeRows.map((r) => r.domain),
        schedule: mapping.schedule ?? undefined,
      },
      // The pace it runs at (workplan 0157 T4, T5): the least minutes between
      // two passes, 1,440 on Free outside the alpha, and when that lets the
      // next pass run. The page's chooser offers what this allows.
      pace: await paceFor(tenantId, mappingId, pool),
      // Each kind this migration has, or could gain, and why not where it
      // cannot (workplan 0125 T6). The page offers exactly what this lists as
      // addable, and `POST …/domains` accepts exactly that, because both ask
      // `kindChoices`.
      kindChoices: kindChoices(
        {
          status: mapping.status,
          current: scopeRows.map((r) => r.domain),
          sourceKind: sourceConn?.kind ?? '',
          targetKind: targetConn?.kind ?? '',
          sourceQualification: sourceConn?.qualification,
          targetQualification: targetConn?.qualification,
        },
        process.env,
      ),
      // Each data type's stop, as the page offers it (0128 T4, slice 3c): the
      // page offers exactly the press `…/stop` or `…/resume` accepts, because
      // both ask `decidePathStop`. Its ending likewise, as the Finish page
      // offers it (T5, slice 7b), by `decidePathEnding`.
      ...(stopFacts === undefined
        ? {}
        : { stopChoices: pathStopChoices(stopFacts), endingChoices: pathEndingChoices(stopFacts, graceEnds) }),
      status: mapping.status,
      mode: mapping.mode,
      pattern: mapping.pattern,
      // DomainStatusReport rows — the SAME shape the appliance's /status
      // serves (ADR-0026: shared shapes), with itemsRetrying and
      // itemsNeedingDecision derived from the failure queue and completedAt
      // renamed lastSyncedAt. Raw MigrationStatus rows lacked both counts,
      // so the hub's progress strip would have silently never shown a
      // retrying count on this edition (0033 T5).
      //
      // Since 0154 T2 each row carries what discovery found of it, by the
      // discovery route's own rule: only the migration's own data types, so a
      // count left by a type it never carried is no row's total.
      //
      // The provider's text stays off this page for an account a person
      // granted (ADR-0035 decision 5): the category, side and reference say
      // what failed, and the text can name that person's files.
      domainStatus: buildDomainStatusReports(
        domainStatus,
        failures,
        adopted,
        foundByDomain(discoveryForSelection(discovery, scopeRows.map((r) => r.domain))),
        { withholdProse: readsAPersonsGrant(mapping) },
      ),
      lastSyncAt,
      // WHERE THE COPIES LAND (0153 open question 5, item 4): the folder of the
      // destination they are put in, or null where they merge into its own.
      targetFolderPrefix: mapping.targetFolderPrefix ?? null,
      // When the person who granted through a link took it back (0108 T8 (c)),
      // or null. The page says so above everything else: nothing reads the
      // account until they grant it again, whatever the status says.
      grantWithdrawnAt: mapping.grantWithdrawnAt?.toISOString() ?? null,
      // A TEST MIGRATION'S MARKER (workplan 0162 T1; the operating contract's
      // `testMarker`): every page of it says so in a banner, and that it
      // cannot be finished. Absent for every migration that is not a test.
      ...(mapping.testMarker !== null ? { testMarker: mapping.testMarker } : {}),
      // The day it stopped because nobody confirmed it for a year, as the list says it.
      ...(stopped !== undefined ? { stoppedUnconfirmed: stopped.stopsFrom.toISOString().slice(0, 10) } : {}),
      createdAt: mapping.createdAt,
      updatedAt: mapping.updatedAt,
    });
  } catch (error) {
    serverFault(res, 'read_failed', 'reading this migration', error);
  }
});

/**
 * PUT /api/mappings/:mappingId
 * 
 * Update mapping configuration
 */
router.put(
  '/:mappingId',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const mappingId = req.params.mappingId;
      if (!mappingId || Array.isArray(mappingId)) {
        writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
        return;
      }
      const body = UpdateMappingSchema.parse(req.body);
      const tenantId = req.tenantId;

      if (!tenantId) {
        writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
        return;
      }


      const pool = getSharedPool();

      // Into a state the tick runs passes in (0085 T2): refused while the
      // organisation is closed, before anything is written. Other edits, and a
      // move that stops work, are not.
      if (
        body.status !== undefined &&
        (PASS_RUNNING_STATES as readonly string[]).includes(body.status) &&
        (await refusedAsClosed(res, tenantId, pool))
      ) {
        return;
      }

      // A migration into a destination somebody else connected themselves
      // through their grant link is not this door's to change (workplan 0174
      // §4.3, D1 (a)): only that person's migrations go there.
      const notTheirs = await withTenantDb(tenantId, pool, (db) => migrationReceivingRefusal(db, tenantId, mappingId));
      if (notTheirs) {
        writeRefusal(res, 409, { error: 'granted_by_another_person', message: notTheirs.en, messageNl: notTheirs.nl });
        return;
      }

      // Update mapping in database with RLS enforcement via withTenantDb
      // Note: mailbox_mapping has limited fields - we only update what's available
      const updateData: Partial<typeof schema.mailboxMapping.$inferInsert> = {};
      
      // Only update fields that exist in mailbox_mapping table
      // Note: body comes from UpdateMappingSchema which is partial of CreateMappingSchema
      // The actual mailbox_mapping fields are: id, tenant_id, source_mailbox_id, target_mailbox_id, 
      // status, mode, pattern, created_at, updated_at
      // So we need to check for these specific fields
      if ('status' in body && body.status) {
        // The four the schema above admits, NOT all five of `MappingLifecycle`
        // — see the note on `status` in UpdateMappingSchema for why the fifth
        // has no door here yet.
        updateData.status = body.status as 'active' | 'paused' | 'cutover' | 'done';
      }
      if ('mode' in body && body.mode) {
        // Narrowed to what the engine implements; the schema above refuses the
        // retracted modes with the reason, so nothing unsupported reaches here.
        updateData.mode = body.mode as 'mirror';
      }
      if ('pattern' in body && body.pattern) {
        updateData.pattern = body.pattern as 'shared_s' | 'distribution_d' | undefined;
      }
      // THE SCHEDULE (the owner, 2026-09-28: it can be changed on the
      // migration page). Read by the tick on every firing (`isSyncDue`), from
      // the last pass's start, so the next pass follows it without anything
      // else to reschedule. Already refused above if the tick could not read it.
      if (body.syncConfig?.schedule !== undefined) {
        updateData.schedule = body.syncConfig.schedule;
      }
      // THE NAME (*Rename*, 0153 open question 5, item 4): a label nothing reads
      // to decide anything (`mayRevise('name')`), stored trimmed. It was
      // answered 200 and dropped.
      if (body.name !== undefined) {
        updateData.name = body.name.trim();
      }

      /**
       * WHAT A LIVE MIGRATION MAY CHANGE ABOUT ITSELF (workplan 0125 T1/T3).
       *
       * The note that stood here said name, sourceType, targetType,
       * sourceConfig, targetConfig and syncConfig "are not direct fields of
       * mailbox_mapping — they would require updating related tables". That is
       * true of a connection's SERVER and CREDENTIALS, and it was read as
       * covering everything: a `sourceConfig` arriving here was parsed and
       * then dropped, in silence.
       *
       * It is not true of the fields that say "whose data, and where". Those
       * are per-mapping and live in `source_config_override` on THIS row —
       * `sourceConfigOverride()` builds it at create, and the schema says why
       * the column exists: *"a shared connection cannot answer something that
       * is true of one mapping only."* So the export policy is a merge into
       * one jsonb column, in the transaction below, and it does not reach any
       * other migration sharing the same Google connection.
       *
       * The owner found the gap the hard way: twenty-one of his files were
       * refused with a sentence telling him to set an export policy on the
       * mapping, and the product had nowhere to do it.
       *
       * WHAT MAY CHANGE IS NOT DECIDED HERE. `mayRevise` is in `shared` and is
       * called by both editions, for the reason `parseGoogleDriveSource` is:
       * hard rule 5 says they do not differ in behaviour, and a revision the
       * appliance refuses must not be one this route quietly performs.
       *
       * AND A REFUSED FIELD IS REFUSED OUT LOUD. Dropping it silently is what
       * this route did, and it is the failure hard rule 9 is about: a caller
       * who changed the root folder and got 200 back has been told the change
       * landed. Every refused field at once, never the first — somebody who
       * changed three and is told about one fixes it and is refused again.
       */
      const rootRevised = rootRevision(body.sourceConfig);
      const prefixRevised = body.targetFolderPrefix !== undefined;
      // WHETHER IT HAS COPIED ANYTHING, asked only where the answer decides
      // (0153 open question 5, item 4): a root folder, and the folder the
      // copies land in, may change until the ledger holds an item. Asked again
      // beside the write below, since a pass may copy its first item in between.
      const copiedAnything =
        rootRevised === undefined && !prefixRevised
          ? undefined
          : await withTenantDb(tenantId, pool, (db) => hasCopiedAnything(db, tenantId, mappingId));
      const refused = refusalsFor(proposedRevisions(body), copiedAnything === undefined ? {} : { copiedAnything });
      if (refused.length > 0) {
        writeRefusal(
          res,
          409,
          { error: 'revision_refused', message: 'Some of what was asked for cannot change on a migration that already exists.' },
          { refused: refused.map((r) => ({ field: r.field, reason: r.reason })) },
        );
        return;
      }

      // A schedule faster than the tier's pace (workplan 0157 T4): on Free,
      // one pass a day, outside the alpha, so a faster cron would promise what
      // the tick will not do. Refused with the code the page words it by.
      // Automatic (null) is never refused.
      const atPace = await scheduleRefusalAtPace(tenantId, body.syncConfig?.schedule, pool);
      if (atPace) {
        writeRefusal(
          res,
          409,
          { error: atPace.error, message: atPace.message },
          { leastMinutesBetweenPasses: atPace.leastMinutesBetweenPasses },
        );
        return;
      }

      /**
       * The export policy, merged over whatever the row already holds.
       *
       * MERGED, not replaced: `source_config_override` also carries the fields
       * that say whose data this mapping moves (a Box subject, a Drive root,
       * an archive path), and writing a fresh object here would blank them and
       * silently fall the next pass back to the connection's own — which is
       * precisely the defect ADR-0033's one-subject-per-mapping rule exists to
       * prevent.
       *
       * Validated through the SAME parser a mapping file goes through, so a
       * value the appliance refuses is not one this route stores; the schema
       * has already answered an unreadable one with a 400.
       *
       * The single format and the per-kind ones are ONE setting here, as in a
       * reused connection's override at create (`exportFormatOverride`,
       * workplan 0042 T9): setting the single format clears any per-kind
       * ones, so a control offering one format for all four kinds is never
       * contradicted by a per-kind format it cannot show.
       */
      const sentConfig = body.sourceConfig ?? {};
      const dropboxFormat = isDropboxFormat(sentConfig);
      const revisedFormat: Readonly<Record<string, unknown>> = dropboxFormat
        ? { ...dropboxFormatOverride(sentConfig) }
        : { ...exportFormatOverride(sentConfig) };
      const revisesFormat = Object.keys(revisedFormat).length > 0;

      const outcome = await withTenantDb(tenantId, pool, async (db) => {
        // The migration as it is BEFORE the write, and held until this commits,
        // so nothing can move it in between: its status, for what may follow
        // it; its test marker (workplan 0162: a test migration is never
        // switched over); and its settings, for what is laid over them and for
        // the record of what this press changed (`recordWhatChanged`). Held as
        // the write below holds it (`FOR NO KEY UPDATE`), and no harder: each
        // item a pass records holds this row's key, and `FOR UPDATE` would have
        // a press and the copying wait for each other.
        const [previous] = await db
          .select({
            status: schema.mailboxMapping.status,
            testMarker: schema.mailboxMapping.testMarker,
            name: schema.mailboxMapping.name,
            schedule: schema.mailboxMapping.schedule,
            targetFolderPrefix: schema.mailboxMapping.targetFolderPrefix,
            mode: schema.mailboxMapping.mode,
            pattern: schema.mailboxMapping.pattern,
            sourceConfigOverride: schema.mailboxMapping.sourceConfigOverride,
          })
          .from(schema.mailboxMapping)
          .where(
            and(
              eq(schema.mailboxMapping.id, mappingId),
              eq(schema.mailboxMapping.tenantId, tenantId),
            ),
          )
          .for('no key update');
        const previousStatus = previous?.status;
        const previousOverride = previous?.sourceConfigOverride as Record<string, unknown> | null | undefined;
        const wasRecentOnly = parseRecentOnly(previousOverride?.[RECENT_ONLY_FIELD]) !== undefined;
        /**
         * ONLY THE LAST 90 DAYS, ONE WAY (workplan 0170 §5.3), by the table
         * both editions ask (`mayRevise('recentOnly')`). `false` on a 90-day
         * migration broadens it: the key leaves the override, and the next
         * pass of each windowed data type lists in full. `true` on a migration
         * of everything narrows it, refused whether or not it copied anything.
         * Restating what it is changes nothing.
         */
        const broadens = body.recentOnly === false && wasRecentOnly;
        // Not once it is finished (2026-12-23): no pass runs over it any more,
        // so nothing older would come, and its report and its first copy would
        // say that something still did. Nor would a calendar chosen now.
        if ((broadens || body.calendars !== undefined) && previousStatus === 'done') {
          return { kind: 'finished_copies_nothing' } as const;
        }
        if (body.recentOnly === true && !wasRecentOnly) {
          return { kind: 'recent_narrowing' } as const;
        }
        // THE LIFECYCLE IS ASKED BEFORE THE ROW IS WRITTEN (ADR-0049). Until
        // 2026-09-20 this route wrote whatever status its schema admitted:
        // `cutover` -> `active` went through here while `/start` refused it,
        // `done` -> `paused` went through while nothing else leaves `done`,
        // and `active` -> `done` skipped the unresolved-failures rule that
        // `/finish` exists to apply. Two doors to one state, one guarded. The
        // decision is `shared`'s, like every other door's, and it runs on the
        // status read inside THIS transaction so nothing can move in between.
        // A test migration's marker goes with it: the update that declares its
        // cutover, or enters the lane, is refused (workplan 0162 §2 (e)).
        if (updateData.status && previousStatus) {
          // And not switched over while it copies only the last 90 days (workplan 0170 D8).
          const transition = updateTransition(previousStatus, updateData.status, previous?.testMarker ?? undefined, wasRecentOnly);
          if ('refuse' in transition) {
            // A literal discriminant, not `'refused' in outcome`: TS normalises the
            // two return shapes into one union with the other's keys optional,
            // and `in` cannot tell an absent key from an optional one.
            return { kind: 'refused', refused: transition, from: previousStatus, to: updateData.status } as const;
          }
        }
        // WHICH SOURCE THE FORMAT IS FOR (0150 T3 (c)). A Paper format on a
        // migration that is not Dropbox's, or Drive's formats on one that is,
        // would be stored and never read, or read by a parser that refuses it
        // on the next pass. Asked in the same transaction as the write.
        if (revisesFormat) {
          const [source] = await db
            .select({ kind: schema.connection.kind })
            .from(schema.mailboxMapping)
            .innerJoin(schema.mailbox, eq(schema.mailbox.id, schema.mailboxMapping.sourceMailboxId))
            .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
            .where(
              and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)),
            );
          if (source && (source.kind === 'dropbox') !== dropboxFormat) {
            return { kind: 'format_for_another_source', sourceKind: source.kind } as const;
          }
        }
        // THE ROOT FOLDER, asked again beside the write: a pass that copied its
        // first item since the read above makes the change unsafe now. Its
        // source decides which spelling applies, and whether any does.
        let rootSource: { readonly kind: string; readonly config: unknown } | undefined;
        if ((rootRevised || prefixRevised) && (await hasCopiedAnything(db, tenantId, mappingId))) {
          return { kind: 'copied_since', fields: [...(rootRevised ? ['source.rootFolderId' as const] : []), ...(prefixRevised ? ['target.folderPrefix' as const] : [])] } as const;
        }
        // THE FOLDER THE COPIES LAND IN, beside no other migration between the
        // same two accounts in the same folder: the index that holds create to
        // that holds this write too, and is asked first so the answer is a
        // sentence rather than a constraint error.
        if (prefixRevised) {
          const prefix = parseTargetFolderPrefix(body.targetFolderPrefix) ?? null;
          const clash = await prefixClash(db, tenantId, mappingId, prefix);
          if (clash) return { kind: 'duplicate', existingId: clash.id, existingName: clash.name } as const;
          updateData.targetFolderPrefix = prefix;
        }
        if (rootRevised) {
          [rootSource] = await db
            .select({ kind: schema.connection.kind, config: schema.connection.config })
            .from(schema.mailboxMapping)
            .innerJoin(schema.mailbox, eq(schema.mailbox.id, schema.mailboxMapping.sourceMailboxId))
            .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
            .where(
              and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)),
            );
        }
        // The override the row holds next: the format merged over it, and the
        // root folder checked against its source (`revisedRoot`).
        let nextOverride: Record<string, unknown> | undefined;
        if (broadens) {
          // Merged, never replaced (0125 §5): only the one key goes.
          const { [RECENT_ONLY_FIELD]: _broadened, ...rest } = previousOverride ?? {};
          nextOverride = rest;
        }
        if (revisesFormat || rootRevised) {
          nextOverride = { ...(nextOverride ?? previousOverride ?? {}), ...revisedFormat };
          if (rootRevised && rootSource) {
            const root = revisedRoot(rootRevised, rootSource, nextOverride);
            if (!root.ok) return { kind: 'root_refused', field: root.field, message: root.message } as const;
            nextOverride = root.override;
          }
        }
        // WHICH SHARED CALENDARS ARE COPIED (workplan 0171 T6). The whole
        // choice, laid over the rest of the row's settings. The next pass reads
        // it, and so does the count, whose numbers it moves without anything
        // being counted again (`countedAsChosen`).
        const onlyCalendars =
          body.calendars !== undefined && nextOverride === undefined && Object.keys(updateData).length === 0;
        if (body.calendars !== undefined) {
          nextOverride = { ...(nextOverride ?? previousOverride ?? {}), [CALENDARS_FIELD]: body.calendars };
        }
        const [row] = await db
          .update(schema.mailboxMapping)
          // Stamped LAST so it cannot be spread away by a field above, and
          // unconditionally: this route is how a mapping reaches `paused`,
          // `cutover` and `done`, so three of the four lifecycle transitions
          // ran through here leaving no timestamp at all (workplan 0109 T1).
          //
          // But for a choice of calendars alone: *Review and start* takes a
          // later stamp to mean that the count is of another migration and
          // asks for a new one, and this count holds the choice already.
          .set({
            ...updateData,
            ...(nextOverride !== undefined ? { sourceConfigOverride: nextOverride } : {}),
            ...(onlyCalendars ? {} : { updatedAt: new Date() }),
          })
          .where(
            and(
              eq(schema.mailboxMapping.id, mappingId),
              eq(schema.mailboxMapping.tenantId, tenantId)
            )
          )
          .returning();
        // The older items come next, so what was said of the last 90 days goes:
        // the first copy is open again, and the check, the counts and the mail
        // about it are of what is no longer the whole (2026-12-23).
        if (row && broadens) await forgetWhatTheWindowSaid(db, tenantId, mappingId);
        // Another folder after a start over: what was taken out was counted,
        // and is not what is copied now (workplan 0190 §4). Not for the folder
        // that the copies land in: there the same files come once more.
        if (row && rootRevised && isAnotherFolder(rootRevised.key, previousOverride, nextOverride)) {
          await nothingToCopyAgain(startOverOf(db, tenantId, mappingId), ['file']);
        }
        if (row && previous) {
          await recordWhatChanged(db, tenantId, {
            mappingId,
            actor: req.userId ?? 'unknown',
            before: previous,
            after: row,
          });
        }
        // Only when the row existed AND the status actually moved — the helper
        // drops a from === to change, because a PATCH restating the status a
        // mapping already has is a request, not a transition.
        if (row && updateData.status && previousStatus) {
          await recordMappingStatusChange(db, tenantId, {
            mappingId,
            from: previousStatus,
            to: updateData.status,
            actor: req.userId ?? 'unknown',
            via: 'update',
          });
          // The paths move with the mapping, in the same transaction
          // (workplan 0109 T1b). Gated like the audit row: a PATCH restating
          // the status a mapping already has is a request, not a transition.
          if (previousStatus !== updateData.status) {
            await movePathsWithMapping(db, tenantId, mappingId, { from: previousStatus, to: updateData.status });
          }
        }
        return { kind: 'updated', row, broadened: broadens } as const;
      });

      if (outcome.kind === 'finished_copies_nothing') {
        writeRefusal(
          res,
          409,
          { error: 'lifecycle_refused', ...messagePair(A_FINISHED_MIGRATION_COPIES_NOTHING_MORE) },
          { code: 'finished', from: 'done' },
        );
        return;
      }
      if (outcome.kind === 'recent_narrowing') {
        // The table's own refusal, as every revision refused here is given.
        writeRefusal(
          res,
          409,
          { error: 'revision_refused', message: 'Some of what was asked for cannot change on a migration that already exists.' },
          { refused: refusalsFor(['recentOnly'], { recentOnly: 'narrowing' }).map((r) => ({ field: r.field, reason: r.reason })) },
        );
        return;
      }
      if (outcome.kind === 'copied_since') {
        // The table's own refusals, as the check before the transaction gives them.
        writeRefusal(
          res,
          409,
          { error: 'revision_refused', message: 'Some of what was asked for cannot change on a migration that already exists.' },
          { refused: refusalsFor(outcome.fields).map((r) => ({ field: r.field, reason: r.reason })) },
        );
        return;
      }
      if (outcome.kind === 'duplicate') {
        // The sentence create answers with, for the same index.
        writeRefusal(
          res,
          409,
          { error: 'duplicate_mapping', message: new DuplicateMappingError(outcome.existingId, outcome.existingName).message },
          { existingMappingId: outcome.existingId, existingMappingName: outcome.existingName },
        );
        return;
      }
      if (outcome.kind === 'root_refused') {
        const issue = { code: 'custom', path: ['sourceConfig', outcome.field], message: outcome.message };
        refuseInvalid(res, 'invalid_body', [issue]);
        return;
      }
      if (outcome.kind === 'format_for_another_source') {
        // 400: the request names a setting this migration's source does not
        // have, anchored on the key the way the schema's refusals are.
        const issue = {
          code: 'custom',
          path: ['sourceConfig', 'nativeFilePolicies'],
          message:
            outcome.sourceKind === 'dropbox'
              ? 'A Dropbox migration chooses a format for its Paper docs only: ' +
                '{ "paper": "markdown" }, "html" or "refuse". Google formats do not apply to it.'
              : 'A format for Paper docs applies to a Dropbox migration only, and this ' +
                'migration does not copy from Dropbox.',
        };
        refuseInvalid(res, 'invalid_body', [issue]);
        return;
      }
      if (outcome.kind === 'refused') {
        // 409, not 400: the body is well-formed and understood. What refuses
        // it is the lifecycle of the migration it names — and `code` is the
        // stable part, so a screen can offer the right door without matching
        // sentence text (the `finishTransition` precedent, 0038 T1). The
        // hint, which names the door that does what was asked, ends the
        // sentence (0182 T3).
        writeRefusal(
          res,
          409,
          {
            error: 'lifecycle_refused',
            message: `${outcome.refused.refuse} ${outcome.refused.hint}`,
            // Its Dutch where the sentence is ours in both languages: a test
            // migration's, so a page shows its reader's half.
            ...(outcome.refused.refuseNl !== undefined ? { messageNl: outcome.refused.refuseNl } : {}),
          },
          { code: outcome.refused.code, from: outcome.from, to: outcome.to },
        );
        return;
      }
      const updated = outcome.row;

      if (!updated) {
        writeRefusal(res, 404, NO_SUCH_MIGRATION);
        return;
      }
      // Counted again now that it copies everything: after the transaction, and
      // nothing that becomes of it undoes the press.
      if (outcome.broadened) {
        await countEverythingAgain(pool, { tenantId, mappingId, updatedAt: updated.updatedAt });
      }

      res.json({
        id: updated.id,
        ...body,
        updatedAt: updated.updatedAt,
      });
    } catch (error) {
      if (refusedPastTheTier(res, error)) return;
      if (error instanceof z.ZodError) {
        refuseInvalid(res, 'invalid_body', error.issues);
      } else {
        serverFault(res, 'update_failed', 'updating this migration', error);
      }
    }
  }
);

/**
 * The one revoker both editions use (0085 T4a/T9), built lazily and once, as
 * the connection delete builds it: it reads the global `fetch` at call time,
 * which is the seam the guard stubs.
 */
let revoker: TokenRevoker | undefined;
const tokenRevoker = (): TokenRevoker => (revoker ??= new HttpTokenRevoker());

/** The audit action a migration's delete is recorded under (0137 T4). */
export const MAPPING_DELETED_ACTION = 'mapping.deleted';

/**
 * DELETE /api/mappings/:mappingId
 *
 * Delete a mapping, and revoke the credential its own row holds (workplan
 * 0139 T6). Privacy §9 says credentials are destroyed when the migration is
 * deleted. The row's own credential is `source_secret_ref`, the token a
 * person granted through a grant link (`grant-ending.ts`), which reaches their
 * own mailbox. Until now the delete dropped our copy and left the grant live
 * at Google, with nobody holding it.
 *
 * Only that one. The organisation's credential lives on the connection, which
 * outlives this migration and may serve others, so it is never touched here.
 *
 * AFTER the delete, for the connection delete's two reasons: nothing may be
 * revoked until the row is actually gone, and a network call must not hold the
 * tenant transaction open. The source connection's kind decides how a token is
 * revoked, and is read in the same transaction as the delete. Best effort,
 * never a refusal: `revocation` says what happened, and `failed` means the
 * person has to withdraw it themselves.
 *
 * And delete its sharing list, `share_grant`, in the same transaction as the
 * row (workplan 0139 T6; privacy-sharing-list (b)): who had access to what at
 * the old provider, with their addresses. Privacy §9 keeps it *until you
 * delete the migration; then deleted with it*, and nothing else deleted it
 * before the organisation's erasure. The appliance has no such delete: a
 * migration there is its config file, and every row of it, this list among
 * them, stays in the appliance's own database until its operator removes the
 * data (`docs/selfhost-ending-the-service.md`). Guard:
 * `a-deleted-migration-takes-its-sharing-list.unit.test.ts`.
 *
 * This takes only the rows there when it runs. A sharing rescan that outlives
 * the migration writes none after it: the list's one writer,
 * `PgLedger.upsertShareGrants`, holds the migration's row while it writes and
 * refuses when it is gone, so this delete either waits for that list and then
 * takes it, or comes first and leaves the rescan no migration to write for. Guard:
 * `a-rescan-that-outlives-its-migration.integration.test.ts`.
 *
 * And record who deleted it, in the same transaction (workplan 0137 T4):
 * `mapping.deleted`, the caller as actor, the migration's id under
 * `mappingId` and the status it had. `audit_log` has no foreign key to the
 * migration and is kept until the organisation is erased, so the record
 * outlives the cascade it describes, and the operator's log page (`support_log`
 * reads `detail.mappingId`) answers "who deleted my migration" without a
 * database query. A record that cannot be written keeps the migration. Guard:
 * `migrations.integration.test.ts`.
 */
router.delete(
  '/:mappingId',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const mappingId = req.params.mappingId;
      if (!mappingId || Array.isArray(mappingId)) {
        writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
        return;
      }
      const tenantId = req.tenantId;

      if (!tenantId) {
        writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
        return;
      }


      const pool = getSharedPool();

      // Delete mapping from database with RLS enforcement via withTenantDb
      const deleted = await withTenantDb(tenantId, pool, async (db) => {
        const thisMapping = and(
          eq(schema.mailboxMapping.id, mappingId),
          eq(schema.mailboxMapping.tenantId, tenantId)
        );
        const [source] = await db
          .select({ kind: schema.connection.kind })
          .from(schema.mailboxMapping)
          .leftJoin(schema.mailbox, eq(schema.mailbox.id, schema.mailboxMapping.sourceMailboxId))
          .leftJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
          .where(thisMapping);
        const [row] = await db.delete(schema.mailboxMapping).where(thisMapping).returning();
        if (!row) return undefined;
        // The sharing list goes with its migration (privacy §4.6 and §9;
        // privacy-sharing-list (b)). `share_grant.mapping_id` has no foreign
        // key (migration 0016), so the cascade that takes the ledger never
        // reaches it. Here, in the same transaction: a list that cannot be
        // deleted keeps the migration too, and revokes nothing. Only once the
        // migration's row is gone, so a 404 deletes nothing.
        await db
          .delete(schema.shareGrant)
          .where(and(eq(schema.shareGrant.mappingId, row.id), eq(schema.shareGrant.tenantId, tenantId)));
        // Who deleted it (0137 T4): ids and a state, never a name or an address.
        await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
          actor: req.userId ?? 'unknown',
          action: MAPPING_DELETED_ACTION,
          entity: 'mapping',
          detail: { mappingId: row.id, statusBefore: row.status },
        });
        return { secretRef: row.sourceSecretRef, sourceKind: source?.kind ?? '' };
      });

      if (!deleted) {
        writeRefusal(res, 404, NO_SUCH_MIGRATION);
        return;
      }

      const revocation = deleted.secretRef
        ? await revokeCredentialRow(
            { kind: deleted.sourceKind, secret_ref: deleted.secretRef, legacy_credentials: null },
            tokenRevoker(),
          )
        : undefined;

      res.json({
        success: true,
        message: 'Mapping deleted successfully',
        ...(revocation ? { revocation } : {}),
      });
    } catch (error) {
      serverFault(res, 'delete_failed', 'deleting this migration', error);
    }
  }
);

/**
 * POST /api/migrations/:mappingId/sync
 * 
 * Trigger a sync for a mapping
 */
router.post(
  '/:mappingId/sync',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { mappingId } = req.params;
      if (!mappingId || Array.isArray(mappingId)) {
        writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
        return;
      }
      const body = TriggerSyncSchema.parse(req.body);
      const tenantId = req.tenantId;

      if (!tenantId) {
        writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
        return;
      }

      // Sync now's gates and its one enqueue (`sync-now.ts`), shared with the
      // machine's press for live's pass check (workplan 0132 T9). This one is a
      // person's, so the drafts go along too (0092 T19).
      const pool = getSharedPool();
      const pressed = await pressSyncNow(res, tenantId, mappingId, { ...body, draftsToo: true }, pool);
      if (!pressed) return;
      const { run, taskId } = pressed;

      // A press is a visit (workplan 0157 T7, `visits.ts`): somebody checking
      // gets the hour back. After the pass is enqueued and never in its way: a
      // visit that cannot be recorded is said in the log, and the press is
      // still the 202 it was.
      try {
        await recordVisit(tenantId, mappingId, pool);
      } catch (err) {
        log.error(`[sync] mapping ${mappingId}: the pass is enqueued, but the visit could not be recorded:`, err);
      }

      res.status(202).json({
        success: true,
        runId: run.id,
        jobType: taskId,
        triggeredAt: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        refuseInvalid(res, 'invalid_body', error.issues);
      } else {
        serverFault(res, 'sync_failed', 'starting this sync', error);
      }
    }
  }
);

/**
 * POST /api/migrations/:mappingId/visit
 *
 * The migration's page was opened (workplan 0157 T7, `visits.ts`): one with no
 * schedule of its own looks every hour again, for 14 days. The page sends it as
 * it opens. 200 with `broughtBackFrom`, the slower step the visit ended when the
 * morning mail had said one (managed 0043), else null, whether it moved the
 * visit or one within the hour already stood; 404 for a migration this
 * organisation does not have.
 */
router.post('/:mappingId/visit', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { mappingId } = req.params;
    if (!mappingId || Array.isArray(mappingId)) {
      writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
      return;
    }
    const tenantId = req.tenantId;
    if (!tenantId) {
      writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
      return;
    }
    const pool = getSharedPool();
    const found = await withTenantDb(tenantId, pool, (db) =>
      db
        .select({ id: schema.mailboxMapping.id })
        .from(schema.mailboxMapping)
        .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId))),
    );
    if (found.length === 0) {
      writeRefusal(res, 404, NO_SUCH_MIGRATION);
      return;
    }
    res.json(await recordVisit(tenantId, mappingId, pool));
  } catch (error) {
    serverFault(res, 'visit_failed', 'recording this visit', error);
  }
});

/**
 * POST /api/migrations/:mappingId/kept (workplan 0189 T21; terms §8)
 *
 * *Keep*, the one-click answer to the question whether to keep a migration in
 * which nothing is left to do, or finish it. 200 with the day it is asked
 * again; `kept: false` where no question stood, and then nothing was written.
 */
router.post('/:mappingId/kept', authenticate, requireRole('owner', 'admin'), notWhileItStartsOver, keepRoute(getSharedPool));

/**
 * POST /api/migrations/:mappingId/address-changes/apply
 *
 * *Apply the new addresses here too* (ADR-0055; workplan 0168 §3.4, D5). Past
 * a data type's cutover the target is the person's live system, so a change to
 * the organisation's address table reaches its copies only once someone
 * presses this on the migration. It records the confirmed table as it is now
 * (`applyNewAddressesHere`, the ledger's door, shared with the appliance); the
 * next pass rewrites the copies whose table moved and which the person has not
 * edited since. A later change to the table waits for a press of its own.
 *
 * The body names the table the page showed, `{ digest }`, its press digest
 * (workplan 0168 S5 (d)): a row added or changed after the page rendered is
 * never applied to live data unseen. 409 when the table moved since, 400 when
 * the body names none, both in both languages. 200 with the digest and the
 * number of rows (never an address); 404 for a migration this organisation
 * does not have, in English and in Dutch, as the address-change routes answer
 * (N7 of 0168's review: the page that presses it is read in Dutch too). An id
 * that is no uuid names no migration either, and is not asked of the database,
 * whose uuid column would refuse it as a 500.
 */
const A_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.post('/:mappingId/address-changes/apply', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { mappingId } = req.params;
    if (!mappingId || Array.isArray(mappingId)) {
      writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
      return;
    }
    const tenantId = req.tenantId;
    if (!tenantId) {
      writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
      return;
    }
    if (!A_UUID.test(mappingId)) {
      writeRefusal(res, 404, NO_SUCH_MIGRATION);
      return;
    }
    const shown = (req.body as { digest?: unknown } | undefined)?.digest;
    if (typeof shown !== 'string' || !/^[0-9a-f]{64}$/.test(shown)) {
      writeRefusal(res, 400, {
        error: 'digest_required',
        message: ADDRESS_PRESS_NAMES_NO_TABLE.en,
        messageNl: ADDRESS_PRESS_NAMES_NO_TABLE.nl,
      });
      return;
    }
    const applied = await withTenantDb(tenantId, getSharedPool(), (db) =>
      applyNewAddressesHere(db, tenantId, mappingId, req.userId ?? 'unknown', shown),
    );
    if (applied === null) {
      writeRefusal(res, 404, NO_SUCH_MIGRATION);
      return;
    }
    if (applied.moved) {
      writeRefusal(
        res,
        409,
        { error: 'address_table_moved', message: ADDRESS_TABLE_MOVED.en, messageNl: ADDRESS_TABLE_MOVED.nl },
        { digest: applied.digest, rows: applied.rows },
      );
      return;
    }
    res.json({ id: mappingId, applied: true, digest: applied.digest, rows: applied.rows });
  } catch (error) {
    serverFault(res, 'address_changes_apply_failed', 'applying the new addresses here', error);
  }
});

/** The audit action a cutover preparation is recorded under (0137 T4). */
export const CUTOVER_PREPARATION_REQUESTED_ACTION = 'cutover.preparation_requested';

/**
 * POST /api/mappings/:mappingId/cutover
 *
 * Enqueue the cutover PREPARATION (final delta sync + the §20 gate, stopping
 * at READY_FOR_CUTOVER) — after asking the ledger.
 *
 * This door used to enqueue without looking. A press on a cutover under way
 * or on a finished ledger got a 202 promising "on a passing verification the
 * mapping becomes READY_FOR_CUTOVER", and the refusal happened minutes later
 * inside a Trigger.dev run nobody was watching; a press on an APPROVED cutover
 * quietly revoked the approval. Now the door asks `prepareTransition` — the
 * same rule the job follows (ADR-0049's rule, one level up: every door asks
 * before it acts) — and answers 409 with the reason, or 202 that says what
 * will happen. The read is advisory: the job re-reads the ledger and remains
 * the authority on a ledger that moved in between.
 *
 * A 202 is recorded as `cutover.preparation_requested` (workplan 0137 T4): the
 * caller as actor, the migration's id under `mappingId`, the run's id,
 * `revokesApproval`, and the data type when one was named. `revokesApproval`
 * is this door's reading: whether the ledger, as it read it, held an approval
 * this preparation revokes. The job re-reads the ledger and remains the
 * authority. A refusal records nothing, because nothing was enqueued.
 */
router.post(
  '/:mappingId/cutover',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { mappingId } = req.params;
      if (!mappingId || Array.isArray(mappingId)) {
        writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
        return;
      }
      const body = TriggerCutoverSchema.parse(req.body);
      const tenantId = req.tenantId;

      if (!tenantId) {
        writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
        return;
      }

      // Verify mapping exists and belongs to tenant (RLS enforced via withTenantDb)
      const pool = getSharedPool();
      const mappings = await withTenantDb(tenantId, pool, async (db) => {
        return await db
          .select()
          .from(schema.mailboxMapping)
          .where(
            and(
              eq(schema.mailboxMapping.id, mappingId),
              eq(schema.mailboxMapping.tenantId, tenantId)
            )
          );
      });

      if (mappings.length === 0) {
        writeRefusal(res, 404, NO_SUCH_MIGRATION);
        return;
      }

      // A test migration is never switched over (workplan 0162 T3). The job
      // refuses to prepare one, so this door refuses it first, by the rule
      // below, and nothing is enqueued.
      if (mappings[0]!.testMarker !== null) {
        writeRefusal(
          res,
          409,
          { error: 'cutover_refused', message: `${A_TEST_IS_NOT_SWITCHED_OVER.en} Nothing was changed.` },
          { code: 'test_migration' },
        );
        return;
      }
      // Nor one that copies only the last 90 days, until it is broadened
      // (workplan 0170 D8, the owner: *"no, not before"*).
      const recentOnly =
        parseRecentOnly((mappings[0]!.sourceConfigOverride as Record<string, unknown> | null)?.[RECENT_ONLY_FIELD]) !==
        undefined;
      if (!recentOnlyIsSwitchedOver(recentOnly)) {
        writeRefusal(
          res,
          409,
          {
            error: 'cutover_refused',
            message: `${A_RECENT_ONLY_MIGRATION_IS_NOT_SWITCHED_OVER.en} Nothing was changed.`,
            messageNl: A_RECENT_ONLY_MIGRATION_IS_NOT_SWITCHED_OVER.nl,
          },
          { code: 'recent_only' },
        );
        return;
      }

      // Ask the ledger BEFORE anything is enqueued: the same decision the job
      // follows, so the door never refuses what the job would accept, and
      // never accepts what the job would refuse. For one data type, its own
      // ledger, or the whole migration's where it has none (slice 4).
      const { ledger, ledgers, carried } = await withTenantDb(tenantId, pool, async (db) => {
        const cutoverStore = new CutoverStore(db);
        return {
          ledger: await cutoverStore.loadCutoverState(asTenantId(tenantId), asMappingId(mappingId), body.domain),
          ledgers: await cutoverStore.loadLedgers(asTenantId(tenantId), asMappingId(mappingId)),
          carried:
            body.domain === undefined
              ? undefined
              : ((await readPathStopFacts(db, tenantId, mappingId))?.carried ?? []).map((c) => c.domain),
        };
      });

      // Only a data type the migration carries is cut over on its own.
      if (body.domain !== undefined && !carried!.includes(body.domain)) {
        writeRefusal(
          res,
          409,
          {
            error: 'cutover_refused',
            message:
              `This migration does not carry ${body.domain}; it carries ${carried!.join(', ') || 'no data type'}. ` +
              'Name a data type the migration carries. Nothing was changed.',
          },
          { code: 'not_a_path' },
        );
        return;
      }

      // The whole migration's cutover does not begin once a data type has one
      // of its own, nor a data type's own while the whole migration's is under
      // way (0128 T5, slices 5b and 5c). The job refuses the same.
      const begin = cutoverBeginRefusal(ledgers, body.domain);
      if (begin) {
        writeRefusal(
          res,
          409,
          { error: 'cutover_refused', message: `${begin.refuse} ${begin.hint}` },
          { code: begin.code },
        );
        return;
      }

      const decision = prepareTransition(ledger ? (ledger.currentState ?? ledger.state) : undefined);

      if ('refuse' in decision) {
        writeRefusal(
          res,
          409,
          { error: 'cutover_refused', message: `${decision.refuse} ${decision.hint}` },
          { code: decision.code, state: decision.from },
        );
        return;
      }

      // What the job will do with this press — said here, because a 202 that
      // reads the same for a first preparation and for a re-preparation that
      // revokes an approval is not an honest 202.
      const preparation =
        'initialize' in decision
          ? { from: null, resetsToPreparing: false, revokesApproval: false }
          : {
              from: decision.from,
              resetsToPreparing: decision.resetFirst,
              revokesApproval: decision.from === 'APPROVED',
            };

      // After every refusal of the ledger's own, which still stand once a hold
      // is lifted: then the operator hold (0132 T6 (b)).
      const enqueue = await enqueueUnlessHeld(res, tenantId, pool);
      if (!enqueue) return;

      // Enqueue the real cutover job on pg-boss (id-only, tenant-scoped payload).
      const { taskId, payload } = resolveCutoverJob(tenantId, mappingId, body);
      const run = await enqueue(taskId, payload, {
        tags: [`tenant:${tenantId}`, `mapping:${mappingId}`, 'type:cutover'],
      });

      // Who prepared it, and whether the ledger as read above held an
      // approval it revokes (0137 T4). After the enqueue, because the run id
      // exists only then, and in a transaction of its own, because the
      // enqueue is in none. The preparation is under way by now, so a record
      // that cannot be written does not turn the 202 into a failure (hard
      // rule 10). It is said instead: in the log with the run and the actor,
      // and on the operator's log page as `cutover.preparation_not_recorded`
      // under the same reference.
      try {
        await withTenantDb(tenantId, pool, (db) =>
          new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
            actor: req.userId ?? 'unknown',
            action: CUTOVER_PREPARATION_REQUESTED_ACTION,
            entity: 'mapping',
            detail: {
              mappingId,
              runId: run.id,
              revokesApproval: preparation.revokesApproval,
              ...(body.domain !== undefined ? { domain: body.domain } : {}),
            },
          }),
        );
      } catch (err) {
        const reference = newReference();
        log.error(
          `[cutover] mapping ${mappingId}: preparation ${run.id} is enqueued, but who requested it ` +
            `(${req.userId ?? 'unknown'}) could not be recorded [ref ${reference}]:`,
          err,
        );
        void recordAppEvent({
          level: 'error',
          event: 'cutover.preparation_not_recorded',
          reference,
          tenantId,
          mappingId,
        });
      }

      res.status(202).json({
        success: true,
        runId: run.id,
        triggeredAt: new Date().toISOString(),
        ...(body.domain !== undefined ? { domain: body.domain } : {}),
        // What was actually enqueued. This used to return a gracePeriodEnd
        // computed from the request, which reads as "the cutover is running and
        // its grace period ends at T" — nothing had run yet, and the task never
        // executes the cutover or starts a grace period.
        enqueued: 'cutover-preparation',
        preparation,
        nextStep: preparation.revokesApproval
          ? 'The earlier approval is revoked by this re-preparation: on a PASSing verification the mapping is READY_FOR_CUTOVER again and waits for a new approval.'
          : 'On a PASSing verification the mapping becomes READY_FOR_CUTOVER and waits for operator approval.',
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        refuseInvalid(res, 'invalid_body', error.issues);
      } else {
        serverFault(res, 'cutover_failed', 'starting this cutover', error);
      }
    }
  }
);

/**
 * GET /api/migrations/:mappingId/runs
 *
 * Run history for a mapping, newest first, events inline — the shared
 * `RunReport` contract from @openmig/shared, produced by the ledger's own
 * reader so both editions serve one shape (see RunStore.listRunsWithEvents).
 *
 * The per-run detail route (`/runs/:runId`) that used to sit beside this was
 * DELETED with the 2026-08-09 row-23 decision: events arrive with the list,
 * and a second route with no reader is surface waiting to drift.
 */
router.get(
  '/:mappingId/runs',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const mappingId = req.params.mappingId;
      if (!mappingId || Array.isArray(mappingId)) {
        writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
        return;
      }
      const tenantId = req.tenantId;

      if (!tenantId) {
        writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
        return;
      }

      // A migration that is not this organisation's is not found, as at its
      // own door (`GET /:mappingId`), rather than an empty list of runs.
      const mapping = await loadMapping(tenantId, mappingId);
      if (!mapping) {
        writeRefusal(res, 404, NO_SUCH_MIGRATION);
        return;
      }
      // A failed data type's line ends in what the provider answered: kept
      // from the organisation for an account the person connected themselves
      // (ADR-0035 decision 5).
      const theirs = readsAPersonsGrant(mapping);

      const pool = getSharedPool();
      const { runs, truncated } = await withTenantDb(tenantId, pool, async (db) => {
        const listed = await new RunStore(db).listRunsWithEvents(tenantId as TenantId, mappingId as MappingId);
        const said = await readFailureAnswers(db, tenantId, mappingId);
        // A failed data type is logged here as the pass threw it, so its
        // events are said in our words too (0136 T3, second step). The
        // run_event rows keep the full text.
        return { ...listed, runs: listed.runs.map((run) => said.run(theirs ? withheldRun(run) : run)) };
      });

      res.json({ runs, truncated });
    } catch (error) {
      serverFault(res, 'runs_failed', 'listing the runs for this migration', error);
    }
  }
);

/** Load a mapping and confirm it belongs to the tenant (RLS-enforced). Returns null if not found. */
async function loadMapping(
  tenantId: string,
  mappingId: string,
): Promise<typeof schema.mailboxMapping.$inferSelect | null> {
  const rows = await withTenantDb(tenantId, getSharedPool(), (db) =>
    db
      .select()
      .from(schema.mailboxMapping)
      .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId))),
  );
  return rows[0] ?? null;
}

/**
 * Is this mapping still waiting for somebody to give it a way in, on either side?
 *
 * Composes the credentials the way a sync pass will (migration 0032: the
 * mapping's own over the connection's, key by key) and asks the decision in
 * `grant-link-readiness.ts` — deliberately the SAME composition, because a
 * guard that reasons about different credentials from the ones the run will
 * use is a guard that eventually disagrees with reality.
 *
 * A source whose credentials cannot be decrypted reads as "nothing there",
 * which lands the owner on the refusal rather than on a run that dies at the
 * first request. That is the honest direction: an unreadable secret and an
 * absent one both mean the pass has no way in.
 */
async function awaitingGrant(
  tenantId: string,
  mappingId: string,
  mappingSecretRef: string | null,
): Promise<Bilingual | null> {
  // Both sides since workplan 0174 §4.2: the source's grant or password, and
  // the destination's password and granted faces, read from the same rows a
  // person's grant page reads (`readGrantRows`).
  const rows = await withTenantDb(tenantId, getSharedPool(), (db) => readGrantRows(db, tenantId, mappingId));
  if (!rows) return null;
  const creds = { ...storedCredentials(rows.source.secretRef), ...storedCredentials(mappingSecretRef) };
  const keys = credentialKeys(creds);
  return awaitingGrantRefusal({
    sourceKind: rows.source.kind,
    hasRefreshToken: keys.includes('refreshToken'),
    hasServiceAccountKey: keys.includes('serviceAccountKey'),
    sourceCredentialKeys: keys,
    target: {
      targetKind: rows.target?.kind ?? null,
      includedDomains: rows.includedDomains,
      targetCredentialKeys: rows.target ? credentialKeys(storedCredentials(rows.target.secretRef)) : [],
    },
  });
}

/**
 * The sync domains, from the one list (workplan 0113 T5).
 *
 * Written out by hand until T2 landed: widening a validator ahead of the
 * ledger would have accepted a domain the database then refuses, which is a
 * pass that dies half-copied rather than a request that is refused. The
 * migration is in, and `scripts/a-fifth-domain-the-database-would-refuse.unit.test.ts`
 * fails the build if the shared list ever outruns the CHECKs again — so
 * deriving is now the safer of the two, not just the shorter.
 */
const DiscoverSchema = z.object({
  domains: z.array(z.enum(DISCOVERY_DOMAINS)).optional(),
});

/**
 * POST /api/migrations/:mappingId/discover (0013 T4)
 * Enqueue the read-only discovery job. Counts are written to migration_discovery; poll GET …/discovery.
 */
router.post('/:mappingId/discover', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { mappingId } = req.params;
    const tenantId = req.tenantId;
    if (!mappingId || Array.isArray(mappingId)) return void writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
    if (!tenantId) return void writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });

    const body = DiscoverSchema.parse(req.body ?? {});
    const mapping = await loadMapping(tenantId, mappingId);
    if (!mapping) return void writeRefusal(res, 404, NO_SUCH_MIGRATION);

    // No `domains`: `run-discovery` resolves the mapping's own scope_selection
    // when the payload omits them, exactly as the start route leaves it to
    // `run-delta-sync`. See `resolveDiscoveryJob` for the Email row that
    // naming all five here put on a migration whose owner had switched mail
    // off, and what it said.
    const enqueue = await enqueueUnlessHeld(res, tenantId, getSharedPool());
    if (!enqueue) return;
    const { taskId, payload } = resolveDiscoveryJob(tenantId, mappingId, body);
    // One count per migration, and a reload joins it: see the function.
    const run = await enqueue(
      taskId,
      payload,
      discoveryTriggerOptions(tenantId, mappingId, {
        updatedAt: mapping.updatedAt,
        ...(body.domains ? { domains: body.domains } : {}),
      }),
    );
    res.status(202).json({ success: true, runId: run.id, jobType: 'run-discovery', triggeredAt: new Date().toISOString() });
  } catch (error) {
    if (error instanceof z.ZodError) {
      refuseInvalid(res, 'invalid_body', error.issues);
    } else {
      serverFault(res, 'discovery_failed', 'starting discovery', error);
    }
  }
});

/**
 * GET /api/migrations/:mappingId/discovery (0013 T4)
 * Return the stored per-domain discovery counts. `discovered` is false until the first pass lands.
 *
 * THE MIGRATION'S OWN DOMAINS, on the way out as well as on the way in. The
 * enqueue side learned this in #854 (`resolveDiscoveryJob`, and
 * `domainsToCount` behind it); the read side had not, so every row any pass
 * had ever written came back — including the ones written BY the defect #854
 * removed. See `discoveryForSelection` for the Tasks row holding the Drive
 * numbers that survived the fix and kept showing up on the owner's screen.
 *
 * Both reads in ONE tenant transaction: a selection read outside it could
 * describe a different moment from the counts it filters, and the whole point
 * of this route is that the two agree.
 */
router.get('/:mappingId/discovery', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { mappingId } = req.params;
    const tenantId = req.tenantId;
    if (!mappingId || Array.isArray(mappingId)) return void writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
    if (!tenantId) return void writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });

    const mapping = await loadMapping(tenantId, mappingId);
    if (!mapping) return void writeRefusal(res, 404, NO_SUCH_MIGRATION);

    const domains = await withTenantDb(tenantId, getSharedPool(), async (db) => {
      const stored = await new schema.PgDiscoveryStore(db).getDiscovery(tenantId as TenantId, mappingId as MappingId);
      const scopeRows = await db
        .select({ domain: schema.scopeSelection.domain })
        .from(schema.scopeSelection)
        .where(
          and(
            eq(schema.scopeSelection.tenantId, tenantId),
            eq(schema.scopeSelection.mappingId, mappingId),
            eq(schema.scopeSelection.included, true),
          ),
        );
      const said = await readFailureAnswers(db, tenantId, mappingId);
      // A count that stopped is said in our words when the source's host was
      // typed (0136 T3, second step); the row keeps the full text.
      return discoveryForSelection(stored, scopeRows.map((r) => r.domain)).map(said.discovery);
    });
    // The provider's text of a count that stopped stays off the owner's
    // confirm screen for an account a person granted (ADR-0035 decision 5),
    // as it does on the migration page: it can name that person's files.
    res.json({
      mappingId,
      discovered: domains.length > 0,
      domains: readsAPersonsGrant(mapping) ? domains.map(withheldDiscovery) : domains,
    });
  } catch (error) {
    serverFault(res, 'discovery_read_failed', 'reading the discovery result', error);
  }
});

/**
 * POST /api/migrations/:mappingId/start (0013 T5)
 * The green light: flip a paused (draft) mapping to active so the scheduler picks it up.
 * Idempotent for an already-active mapping; 409 once it has moved on to cutover/done.
 *
 * **Activating also runs the first pass**, rather than leaving it to the tick.
 * The mapping's cron is how often the sync REPEATS; it was never meant to be
 * how long the first one is postponed, and an owner who chose a quarter-hourly
 * cadence on a mapping that had already run once got exactly that — a button
 * that reported success followed by fifteen quiet minutes. `isSyncDue` already
 * calls a never-run mapping due immediately; this extends the same intent to
 * the moment somebody presses start.
 *
 * Only on the TRANSITION into 'active'. A second click is idempotent (that is
 * this route's contract) and must not queue a second pass; and the enqueue is
 * safe against the tick either way, because both go through the same
 * `concurrencyKey: mappingId`.
 */
router.post('/:mappingId/start', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { mappingId } = req.params;
    const tenantId = req.tenantId;
    if (!mappingId || Array.isArray(mappingId)) return void writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
    if (!tenantId) return void writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });

    const mapping = await loadMapping(tenantId, mappingId);
    if (!mapping) return void writeRefusal(res, 404, NO_SUCH_MIGRATION);

    // The same refusal `startTransition` makes for the appliance, through the
    // same predicate rather than a second copy of the comparison — this line
    // was a hand-copied duplicate of `lifecycle.ts`, message string included,
    // which is the drift this repository normally polices (hard rule 5). The
    // answer and the wording are unchanged; only the authority moved.
    //
    // What makes it worth moving now is 0117 D4: after cutover the source is
    // no longer the authority on what exists, and the states this asks about
    // are exactly the ones where that becomes true. `isAfterCutover` carries
    // that reasoning; two inline comparisons carried none of it.
    if (isAfterCutover(mapping.status)) {
      return void writeRefusal(res, 409, {
        error: 'after_cutover',
        ...messagePair(AN_ENDED_MIGRATION_IS_NOT_STARTED),
      });
    }

    // A closed organisation (0085 T2), before the grant's refusals and before
    // `activated` is known. The close leaves a migration `active`, and a press
    // on one would otherwise answer 200 without naming the close; an
    // `awaiting_grant` answer would send the owner to a grant link that is
    // refused too.
    if (await refusedAsClosed(res, tenantId, getSharedPool())) return;

    // Waiting on somebody's grant is not runnable (workplan 0108 T4). Starting
    // it would enqueue a pass that fails at the first request, and the failure
    // would arrive as a provider authentication error in a run report — read
    // as Google's fault, days after the owner forgot they were waiting on a
    // colleague. Derived from the rows rather than stored as a fifth status:
    // see `awaitingGrantRefusal` for why that is the cheaper honest answer.
    // A grant the person took back (0108 T8 (c)) is its own answer, and comes
    // first: "nobody has connected its Google account" would be untrue, and
    // where the connection holds a credential of its own the question below
    // would say "go ahead" and start reading the account the person has just
    // said no to. The builder refuses it too; this is where the owner hears it.
    if (mapping.grantWithdrawnAt) {
      const withdrawn = grantWithdrawnRefusal(mapping.grantWithdrawnAt);
      return void writeRefusal(res, 409, { error: 'grant_withdrawn', ...messagePair(withdrawn) });
    }
    const waiting = await awaitingGrant(tenantId, mappingId, mapping.sourceSecretRef);
    if (waiting) {
      // When its person's move is running, a migration that never ran starts
      // by itself once the grant lands (`start-when-granted.ts`; ADR-0035's
      // amendment, the owner, 2026-10-03). Said, so pressing again is not
      // read as the next step.
      const whose = await withTenantDb(tenantId, getSharedPool(), (db) =>
        startsWhenGrantedFor(db, tenantId, mappingId, mapping.status),
      );
      const said: Bilingual =
        whose === undefined
          ? waiting
          : {
              en: `${waiting.en} It starts by itself once ${whose} has connected: another migration of theirs has been started.`,
              nl: `${waiting.nl} Zodra ${whose} verbonden is, start deze vanzelf: een andere migratie van deze persoon is al gestart.`,
            };
      return void writeRefusal(
        res,
        409,
        { error: 'awaiting_grant', ...messagePair(said) },
        whose === undefined ? undefined : { startsWhenGranted: true },
      );
    }

    const activated = mapping.status !== 'active';
    // Activating runs the first pass, which an operator hold stops, so the
    // hold is asked BEFORE the migration is activated: a held press changes
    // nothing, rather than leaving an active migration whose first pass was
    // refused (0132 T6 (b)). A second press on an active migration enqueues
    // nothing and is not asked.
    const enqueue = activated ? await enqueueUnlessHeld(res, tenantId, getSharedPool()) : undefined;
    if (enqueue === null) return;
    if (activated) {
      await withTenantDb(tenantId, getSharedPool(), async (db) => {
        await db
          .update(schema.mailboxMapping)
          .set({ status: 'active', updatedAt: new Date() })
          .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)));
        // Recorded in the SAME transaction (workplan 0109 T1): the change and
        // the record of it commit together. `mapping.status` was read above,
        // and `activated` already guarantees it differs from 'active'.
        await recordMappingStatusChange(db, tenantId, {
          mappingId,
          from: mapping.status,
          to: 'active',
          actor: req.userId ?? 'unknown',
          via: 'start',
        });
        // Every included path takes its slot in the same transaction
        // (workplan 0109 T1b): `activate` stamps `first_activated_at` once,
        // so a resume through this route keeps the original date.
        await movePathsWithMapping(db, tenantId, mappingId, { from: mapping.status, to: 'active' });
      });
    }

    // The mapping IS active whatever happens next, so a failure to enqueue
    // must not fail this request — the tick still picks it up on its own
    // cadence. It is NOT swallowed either (hard rule 9): it is logged and it
    // rides back on the answer to the request that caused it, which is the
    // same shape every other enqueue call site here uses.
    let firstRun:
      | { queued: true; runId: string }
      | { queued: false; reason: string }
      | { queued: false; reason: string; nextPassAt: string }
      | undefined;
    // FREE'S PACE (workplan 0157 T4): a paused migration that ran inside the
    // day is activated, and its pass waits for the pace instead of starting
    // at once, or pause and Start would be the way round one pass a day. The
    // tick starts it when the day is over; the answer says when. Read after
    // the activation, so the answer is about the migration as it now stands.
    const pace = enqueue ? await freePaceRefusal(tenantId, mappingId, getSharedPool()) : undefined;
    if (pace) firstRun = { queued: false, reason: pace.message, nextPassAt: pace.nextPassAt };
    // `enqueue` is there exactly when `activated` is.
    if (enqueue && !pace) {
      // No `domains`: `run-delta-sync` resolves the mapping's own
      // scope_selection when the payload omits them, which is the one place
      // that decision belongs. Naming them here would let a stale copy of the
      // scope sync a domain the owner had switched off.
      const { taskId, payload } = resolveSyncJob(tenantId, mappingId, {});
      try {
        const run = await enqueue(taskId, payload, {
          tags: [`tenant:${tenantId}`, `mapping:${mappingId}`],
          concurrencyKey: mappingId,
        });
        firstRun = { queued: true, runId: run.id };
      } catch (err) {
        // The activation stands, and the tick still picks the migration up.
        // What is said of the pass holds nothing of the error (0006 §Y).
        firstRun = {
          queued: false,
          reason: enqueueFailedSentence(res, 'start_enqueue_failed', 'queuing the first pass', err, mappingId),
        };
      }
    }

    res.json({ id: mappingId, status: 'active', activated, ...(firstRun ? { firstRun } : {}) });
  } catch (error) {
    if (refusedPastTheTier(res, error)) return;
    serverFault(res, 'start_failed', 'starting this migration', error);
  }
});

/**
 * POST /api/migrations/:mappingId/domains — ADD ONE KIND to a migration that
 * already exists (workplan 0125 T6, the owner's decision of 2026-09-23).
 *
 * The day Google Tasks became a face of a Google account, the owner's running
 * migration had no way to take them: its kinds were written once, at
 * creation, and a second migration between the same two accounts is refused
 * (migration 0022). This is that way.
 *
 * Accepted exactly when `kindChoices` calls the kind addable, which is the
 * list the migration page offers, and refused otherwise in
 * `kindAdditionRefusal`'s words, so the page and this door cannot disagree.
 * Adding only: nothing here takes a kind off.
 *
 * One transaction: the kind is included, the migration's `updated_at` moves,
 * so the next preflight counts afresh instead of joining one asked before the
 * kind existed (`discoveryTriggerOptions` keys on it), and a RUNNING
 * migration's new path takes its slot. A paused one takes it at its next
 * start, with the rest.
 *
 * Nothing is enqueued. Every pass reads the included kinds afresh
 * (`enabledDomains`), so a running migration's next pass copies the new kind.
 */
const AddKindSchema = z.object({ domain: z.enum(DISCOVERY_DOMAINS) });

router.post('/:mappingId/domains', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { mappingId } = req.params;
    const tenantId = req.tenantId;
    if (!mappingId || Array.isArray(mappingId)) return void writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
    if (!tenantId) return void writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });

    const parsed = AddKindSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const said = `Send { domain } naming one kind: ${DISCOVERY_DOMAINS.join(', ')}.`;
      return void writeRefusal(res, 400, { error: 'invalid_body', message: said });
    }
    const { domain } = parsed.data;
    // A data type added to a closed organisation's migration would be copied
    // at its next pass (0085 T2): refused before anything is written.
    if (await refusedAsClosed(res, tenantId, getSharedPool())) return;

    const outcome = await withTenantDb(tenantId, getSharedPool(), async (db) => {
      const [mapping] = await db
        .select()
        .from(schema.mailboxMapping)
        .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)));
      if (!mapping) return { kind: 'not-found' } as const;

      // The mapping's OWN connections, through its mailboxes, as the detail
      // route reads them: the choice must be made on the rows it showed.
      const connectionOf = async (mailboxId: string | null) => {
        if (!mailboxId) return null;
        const rows = await db
          .select({ connection: schema.connection })
          .from(schema.mailbox)
          .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
          .where(and(eq(schema.mailbox.id, mailboxId), eq(schema.mailbox.tenantId, tenantId)));
        return rows[0]?.connection ?? null;
      };
      // One after another, not `Promise.all`: these share the transaction's
      // one client, and overlapping queries on a client is what pg 9 removes.
      const sourceConn = await connectionOf(mapping.sourceMailboxId);
      const targetConn = await connectionOf(mapping.targetMailboxId);
      const scopeRows = await db
        .select({ domain: schema.scopeSelection.domain })
        .from(schema.scopeSelection)
        .where(
          and(
            eq(schema.scopeSelection.tenantId, tenantId),
            eq(schema.scopeSelection.mappingId, mappingId),
            eq(schema.scopeSelection.included, true),
          ),
        );
      const current = scopeRows.map((r) => r.domain);
      const refusal = kindAdditionRefusal(
        domain,
        {
          status: mapping.status,
          current,
          sourceKind: sourceConn?.kind ?? '',
          targetKind: targetConn?.kind ?? '',
          sourceQualification: sourceConn?.qualification,
          targetQualification: targetConn?.qualification,
        },
        process.env,
      );
      if (refusal) return { kind: 'refused', reason: refusal } as const;

      // An EXCLUDED row for this kind is included again rather than doubled:
      // the pair is unique (`uk_scope_mapping_domain`).
      await db
        .insert(schema.scopeSelection)
        .values({ tenantId, mappingId, domain, included: true })
        .onConflictDoUpdate({
          target: [schema.scopeSelection.mappingId, schema.scopeSelection.domain],
          set: { included: true },
        });
      await db
        .update(schema.mailboxMapping)
        .set({ updatedAt: new Date() })
        .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)));
      if (mapping.status === 'active') await activateAddedPath(db, tenantId, mappingId, domain);
      // Recorded, as every other door that changes what a migration carries
      // (found building 0128 T4: this one wrote no record).
      await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
        actor: req.userId ?? 'unknown',
        action: PATH_ADDED_ACTION,
        entity: 'path',
        detail: { mappingId, domain },
      });

      const now = new Set<string>([...current, domain]);
      return { kind: 'added', domains: DISCOVERY_DOMAINS.filter((d) => now.has(d)) } as const;
    });

    if (outcome.kind === 'not-found') {
      return void writeRefusal(res, 404, NO_SUCH_MIGRATION);
    }
    if (outcome.kind === 'refused') {
      return void writeRefusal(res, 409, { error: 'kind_refused', message: outcome.reason });
    }
    res.json({ id: mappingId, added: domain, domains: outcome.domains });
  } catch (error) {
    if (refusedPastTheTier(res, error)) return;
    serverFault(res, 'add_kind_failed', 'adding a kind to this migration', error);
  }
});

/**
 * POST /api/migrations/:mappingId/domains/:domain/stop and …/resume — STOP OR
 * RESUME ONE DATA TYPE of a running migration (workplan 0128 T4, T5 slice 3b;
 * the owner's D2 (c), D5, D6).
 *
 * Its copies stay, its record stays, it no longer follows the source, and a
 * resume continues where it stopped. The ledger's own door
 * (`stopOrResumePath`) checks, writes and records in this one transaction: only
 * while the migration runs, only a data type it carries, never the last one
 * still copying (D5: end the migration instead). A resume in the lane takes its
 * slot back, and the month's peak rises with it.
 *
 * Nothing is enqueued: every pass reads each data type's stop afresh.
 */
/** One handler for both doors: `stop` true for …/stop, false for …/resume. */
function stopOrResumeRoute(stop: boolean) {
  const action = stop ? 'stop' : 'resume';
  return async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { mappingId, domain: rawDomain } = req.params;
      const tenantId = req.tenantId;
      if (!mappingId || Array.isArray(mappingId)) return void writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
      if (!tenantId) return void writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });
      const parsed = z.enum(DISCOVERY_DOMAINS).safeParse(rawDomain);
      if (!parsed.success) {
        return void writeRefusal(res, 400, { error: 'invalid_domain', message: `Name one data type: ${DISCOVERY_DOMAINS.join(', ')}.` });
      }
      const domain = parsed.data;
      // A resume re-arms the data type's passes (0085 T2): refused while the
      // organisation is closed. A stop is not: stopping is not starting.
      if (!stop && (await refusedAsClosed(res, tenantId, getSharedPool()))) return;

      const outcome = await withTenantDb(tenantId, getSharedPool(), (db) =>
        stopOrResumeDataType(db, tenantId, { mappingId, domain, stop, actor: req.userId ?? 'unknown' }),
      );
      if ('refused' in outcome) {
        if (outcome.refused === 'not_found') {
          return void writeRefusal(res, 404, NO_SUCH_MIGRATION);
        }
        return void writeRefusal(
          res,
          409,
          { error: `${action}_refused`, message: pathStopRefusalReason(outcome, domain) },
          { refused: outcome.refused },
        );
      }
      res.json({ id: mappingId, domain, stopped: stop, changed: outcome.changed });
    } catch (error) {
      if (refusedPastTheTier(res, error)) return;
      serverFault(res, `${action}_domain_failed`, `${stop ? 'stopping' : 'resuming'} a data type`, error);
    }
  };
}

router.post('/:mappingId/domains/:domain/stop', authenticate, notWhileItStartsOver, stopOrResumeRoute(true));
router.post('/:mappingId/domains/:domain/resume', authenticate, notWhileItStartsOver, stopOrResumeRoute(false));

/**
 * POST /api/migrations/:mappingId/domains/:domain/end and …/keep — END OR KEEP
 * ONE DATA TYPE where its migration ends (workplan 0128 T3, T5 slice 7; the
 * owner's D3 and D8).
 *
 * End makes it `done`: its passes stop, its slot is let go, and what is copied
 * stays. Its own failures still waiting on a decision refuse it unless the
 * press is forced (`?force=true`), as they refuse the whole migration's
 * Finish. Keep copying puts it in the continuous lane, holding a slot; from
 * before its cutover it is recorded as the cutover and then the lane (D3).
 * Neither while the migration copies only the last 90 days (0170 D8). The
 * migration's status is then its paths' roll-up: with every data type ended,
 * it is `done`. The ledger's own door (`endOrKeepPath`) checks, writes and
 * records in this one transaction, and a slot taken raises the month's peak.
 */
function endOrKeepRoute(ending: PathEnding) {
  return async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { mappingId, domain: rawDomain } = req.params;
      const tenantId = req.tenantId;
      if (!mappingId || Array.isArray(mappingId)) return void writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
      if (!tenantId) return void writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });
      const parsed = z.enum(DISCOVERY_DOMAINS).safeParse(rawDomain);
      if (!parsed.success) {
        return void writeRefusal(res, 400, { error: 'invalid_domain', message: `Name one data type: ${DISCOVERY_DOMAINS.join(', ')}.` });
      }
      const domain = parsed.data;
      const force = String(req.query.force) === 'true';
      // Keeping copying puts the data type in the lane the tick runs (0085 T2):
      // refused while the organisation is closed. Ending it is not.
      if (ending === 'keep' && (await refusedAsClosed(res, tenantId, getSharedPool()))) return;

      const outcome = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        const failures =
          ending === 'end' ? await new PgLedger(db).listFailures(asTenantId(tenantId), asMappingId(mappingId), domain) : [];
        return endOrKeepDataType(db, tenantId, {
          mappingId,
          domain,
          ending,
          actor: req.userId ?? 'unknown',
          force,
          unresolvedFailures: failures.filter((f) => f.needsDecision).length,
        });
      });
      if ('refused' in outcome) {
        if (outcome.refused === 'not_found') {
          return void writeRefusal(res, 404, NO_SUCH_MIGRATION);
        }
        // A test migration is neither ended nor kept (workplan 0162 T3). The
        // Finish page shows this refusal, so it is answered in both halves
        // and the page says the one in its reader's language.
        if (outcome.refused === 'test_migration') {
          return void writeRefusal(
            res,
            409,
            { error: `${ending}_refused`, message: A_TEST_IS_NOT_FINISHED.en, messageNl: A_TEST_IS_NOT_FINISHED.nl },
            { refused: outcome.refused },
          );
        }
        return void writeRefusal(
          res,
          409,
          { error: `${ending}_refused`, ...messagePair(pathEndingRefusalReason(outcome, domain)) },
          { ...outcome, ...(outcome.refused === 'unresolved_failures' ? { forceable: true } : {}) },
        );
      }
      res.json({ id: mappingId, domain, ending, ...outcome });
      // The press that ended the last data type finished the migration, and
      // that is mailed after the answer: it never throws (0189 T22).
      if (outcome.changed && outcome.migration?.to === 'done') {
        await mailThatItIsFinished(getSharedPool(), tenantId, mappingId);
      }
    } catch (error) {
      if (refusedPastTheTier(res, error)) return;
      serverFault(res, `${ending}_domain_failed`, `${ending === 'end' ? 'ending' : 'keeping'} a data type`, error);
    }
  };
}

router.post('/:mappingId/domains/:domain/end', authenticate, notWhileItStartsOver, endOrKeepRoute('end'));
router.post('/:mappingId/domains/:domain/keep', authenticate, notWhileItStartsOver, endOrKeepRoute('keep'));

export default router;
