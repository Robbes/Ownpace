// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Self-host appliance entrypoint (workplan 0010 T2).
 *
 * On startup: apply ledger migrations (advisory-locked) → load the mapping
 * configs from a directory → ensure each mapping's DB records exist and kick off
 * a read-only, body-free pre-sync discovery pass (workplan 0013 T7) → schedule
 * only mappings already 'active' with the in-process croner scheduler
 * (single-flight, so an overrunning pass never overlaps itself). A paused (draft)
 * mapping waits for the operator to green-light it on the React confirm screen
 * (`GET /` redirects to it; `POST /mappings/:id/start`). Also serves `GET /healthz`,
 * `GET /status`, the verify pair (`POST /verify/start` + `GET /verify/report`),
 * `GET /scope-manifest`, and `GET /discovery` on localhost, plus the React operating UI
 * under `GET /ui` (ADR-0026 — mounted on a prefix because the JSON routes already own
 * /deletions, /moves and /failures, which are also screen names). Graceful shutdown
 * stops the schedules, lets in-flight passes settle, and closes the server.
 *
 * Single-tenant, no managed dependencies: this file (and its transitive imports)
 * must never pull in the managed job runner, billing, or RLS — self-host loads none of it
 * (hard rule 5). It reuses the worker's `runAllDomains` (shared, not forked).
 */

import { createServer, type Server, type ServerResponse, type IncomingMessage } from 'node:http';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { holdPgliteLock, keptLine, pgliteLayout, readyPgliteDirectory, type PgliteLock, type ReadyPglite } from '@openmig/ledger';
import { runMigrations, appEventSinkOn, createPgDb, createPgliteDb, pgDriver, PgMigrationStatusStore, PgDiscoveryStore, PgDecisionStore, PgPolicyPresetStore, PgGroupDefStore, PgLedger, PgCursorStore, RunStore, withTenant, pruneRunEvents, pruneRuns, pruneAppEvents, pruneCorrespondentLists, endScanLeftOpen, retentionDaysFromEnv, runRetentionDaysFromEnv, readOperatorLog, auditExportOn, deploymentKeyFor, readAuditExport, readPathPhases, readPassPhases, readCalendarsAtTarget, readShareGate, applyMappingStatusChange, pathsFromTheMapping, recordScope, stopOrResumePath, pathStopRefusalReason, readPathStopFacts, pathStopChoices, endOrKeepPath, pathEndingRefusalReason, pathEndingChoices, readGraceEnds, readGraceEndedWithoutAChoice, readFailingUntilSomebodyActs, readFirstCopyCounts, readFirstCopyFacts, applyNewAddressesHere, readAddressChangesForReport, runAsHolder, isStartingOver, startingOverStep, pressConfirmStartOver, pressStartOver, pressStartOverPlaces, pressStopStartOver, readStartOverPage, waitsForAnother, anotherTakesOut, type PathEnding } from '@openmig/ledger';
// Import the in-process scheduler by its own subpath, so self-host never loads
// managed code — hard rule 5. The managed runner, pg-boss's, has a subpath of
// its own; the package index re-exported the Trigger.dev client until alpha.18.
import { InProcessScheduler } from '@openmig/scheduler/in-process';
import {
  runAllDomains,
  recordSwitchedOff,
  domainsFromConfig,
  discoverAllDomains,
  verifyMapping,
  applyMappingDeletion,
  applyMappingRelocation,
} from '@openmig/orchestration';
import { switchedOffLine } from './switched-off.ts';
import { asToldHere, namesOneSwitchedOff, OrdersToStartOver, START_OVER_KIND_SWITCHED_OFF } from './starting-over.ts';
import { OldCopiesThatGoOn } from './old-copies-that-go-on.ts';
import {
  applianceAddressSource,
  checkMx,
  finishAddresses,
  mailHostOfTarget,
  readReceivingAddresses,
} from '@openmig/orchestration/finish-checks';
import { measureTargetScheduling } from '@openmig/orchestration/target-scheduling';
import {
  qualificationReportLines,
  qualifyAccount,
} from '@openmig/orchestration/account-qualification';
import { loggableWords, compareRevision, revisionSnapshotOf, type RevisionSnapshot, isCredentialRefusal, refusalText, SCOPE_MANIFEST, DELETION_CONFIRMATIONS, DISCOVERY_DOMAINS, carriesGoogleNativeFiles, buildCompletionReport, buildDomainStatusReports, foundByDomain, renderCompletionReportMarkdown, phasesOfTheMigration, pathRunsNow, stepFrom, stopReasonOf, dataTypesPastCutover, HALT_IN_WORDS, countFirstCopy, firstCopyOf, NAMED_PER_REASON, notCopiedStatuses, readWindowView, WINDOWED_DOMAINS, ignoredDeleteSwitchWarning, ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED, ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_SWITCHED_OVER, type CountedFirstCopy, type FirstCopyFacts } from '@openmig/shared';
// The operating contract (ADR-0026): the queue shapes and the operator-facing
// prose that goes with them, shared with the UI and the managed edition so the
// three cannot drift apart in the explanations that stop somebody destroying
// data by accident.
import {
  DECISION_EFFECTS,
  QUEUE_EFFECTS,
  decisionEffectFields,
  decisionResolvedEffect,
  deletionRemovedEffect,
  deletionsKeptEffect,
  failureEffect,
  failureGroupAsked,
  failureGroupEffect,
  manyToKeep,
  OLD_COPIES_NOT_RUNNING,
  CHECKS_TAKEN_BACK_KEY, START_OVER_STANDS, answerStartOverPlaces, standsInTheWay, ANOTHER_STARTS_OVER, ANOTHER_STARTS_OVER_NOTHING_SHARED,
  oldCopiesAsked,
  readOldCopiesOrder,
  sourceStillDecides,
  stopOldCopies,
  tellOldCopies,
  movesKeptEffect,
  oldCopyRemovedEffect,
  MAPPING_LIFECYCLES,
  PASS_RUNNING_STATES,
  REPORTING_CLOSED,
  FAILURE_GUIDANCE,
  MOVES_MEANING,
  MOVE_GUIDANCE,
  DELETIONS_MEANING,
  DELETION_GUIDANCE,
  earlierExportsQueue,
  setupStepsFor,
  summariseSetup,
  implicitPeople,
  ONE_PERSON_HERE,
  withGranteesNewAddress,
  ADDRESS_CHANGES_FILE,
  ADDRESS_PRESS_NAMES_NO_TABLE,
  NO_SUCH_MIGRATION_HERE,
  ADDRESS_TABLE_MOVED,
} from '@openmig/shared';
import type {
  ApplyDeletionsFlag,
  VerificationRunReport,
  VerifyStartResponse,
  TenantId,
  MappingId,
  ScheduleHandle,
  DiscoveryRecord,
  DiscoveryDomain,
  FailureAction,
  GroupDecisionAccepted,
  ManyKeptAccepted,
  OldCopiesOrder,
  OldCopiesResponse,
  MappingLifecycle,
  FailuresQueue,
  MovesQueue,
  DeletionsQueue,
  ConfirmedListQueue,
  FinishAccepted,
  VerificationResult,
  PeopleResponse,
  PersonMigration,
} from '@openmig/shared';
import {
  DEFAULT_CONFIG_DIR,
  claimLegacyMappingRows,
  loadConfigDir,
  uuidFromString,
  type LoadedMapping,
  type TenantQuery,
} from './config-dir.ts';
import { othersIntoOneNewAccount } from './one-new-account.ts';
import { anchorRecentOnly } from './recent-only-anchor.ts';
import { BodyNotJson, BodyTooLarge, BodyUnstorable, readJson, readJsonOrNone, unlessRefused } from './request-body.ts';
import { unreadableAddress } from './request-path.ts';
import { clearServingRolePassword } from './serving-role-password.ts';
import { addressTableAtStart, handleAddressChanges, readAddressDoor, seedAddressChanges } from './address-changes.ts';
import { handleCorrespondents } from './correspondents.ts';
import { buildStatusReport, type MappingStatusInput } from './status.ts';
import { startTransition, finishTransition, updateTransition } from './lifecycle.ts';
import { serveUi, UI_MOUNT } from './static-ui.ts';
import { setBrowserHeaders } from './what-a-browser-may-do.ts';
import { landingPath, type LandingFacts } from './landing.ts';
import { createVerifyRunner } from './verify-run.ts';
import { sentenceThenHint, transitionRefused, writeFault, writeRefusal } from './write-refusal.ts';
import { applianceOpener } from '@openmig/orchestration';
import {
  destinationOpenersFromConfig,
  needFromDiscovery,
  readDestinationSpace,
} from '@openmig/orchestration/destination-space';
import {
  hasBeenReadBack,
  readConfirmedList,
  runningConfirmation,
  streamConfirmedListCsv,
} from '@openmig/orchestration/confirmed-list-read';
import { readEverythingBack } from '@openmig/orchestration/run-confirmation-pass';
import { writeWithBackpressure } from '@openmig/orchestration/write-with-backpressure';
import { buildCalendarSourceFromConfig, buildDeps, calendarTargetEndpointFromConfig } from '@openmig/orchestration/build-deps';
import { calendarTargetOf, shareCalendarRow } from '@openmig/orchestration/calendar-share';
import { whereFilesAreShared, whoToShareWith, type WhereToShare } from '@openmig/orchestration/file-share';
import {
  CALENDAR_SHARING_IS_PER_MIGRATION,
  CALENDAR_SHARING_OF_NO_CALENDARS,
  FILE_SHARING_OF_NO_FILES,
  MAILBOX_ACCESS_OF_NO_MAIL,
  SHARING_NEEDS_AN_ADDRESS,
  fileSharingLine,
  fileSharingNotReadForThisSourceSaid,
  googleMailboxDelegationNotReadSaid,
  localeOf,
  log,
  mailboxAccessNotReadForThisSourceSaid,
  messagePair,
  microsoftAccountCalendarSharingNotRead,
  microsoftAccountFileSharingNotRead,
  microsoftAccountMailboxAccessNotRead,
  notReadListing,
  notReadSaid,
  permissionsNotDiscoverable,
  reasonPair,
  NOTHING_BY_THAT_ID,
  UNKNOWN_DECISION_CATEGORY,
  isDecisionCategory,
  isUuid,
  shareDecisionAsked,
  shareLimitOf,
  shareRefusalKind,
  shareRefusalSaid,
  unstorableRefusal,
  inItsOwnWordsNl,
  sharingLinesOf,
  whyNotRead,
  withItsLine,
  withWhatHelps,
  type Bilingual,
  type DropboxSource,
  type PermissionListing,
  type ShareGrantRow,
  type SharingSource,
} from '@openmig/shared';
import {
  buildGoogleDriveSourceFrom,
  ENV_GOOGLE_CREDENTIAL_NAMES,
  type GoogleDriveEndpoint,
} from '@openmig/orchestration/drive-source-factory';
import { buildDropboxSourceFrom, ENV_DROPBOX_CREDENTIAL_NAMES } from '@openmig/orchestration/dropbox-source-factory';
import { renderMetrics, METRICS_CONTENT_TYPE, setAppEventSink, parseLogFilters, setAuditExportSink, AUDIT_PSEUDONYM_PURPOSE, auditCursorAfter, auditExportLine, parseAuditExportQuery, pseudonymizer } from '@openmig/shared';
import { UNREADABLE_ANSWER_EVENT, loggableUrl, newReference, parseUnreadableAnswer, recordAppEvent, unreadableAnswerLogLine } from '@openmig/shared';
import { MxCheckPace, microsoftTokenEndpoint } from '@openmig/shared';
import { isCrossSiteWrite } from './cross-site.ts';
import { answersTo, describeAllowlist, hostAllowlistFrom, namedHost } from './host-allowlist.ts';
import {
  createFailureStreakGate,
  createNotifier,
  renderEvent,
  renderDigest,
  digestSchedule,
  standsUnderNeedsYou,
  type Notifier,
  type NotificationEvent,
  type NotificationLocale,
  type MappingAttention,
  type MappingConfig,
  type MappingRef,
  type DigestCadence,
} from '@openmig/shared';
import {
  notifierFromEnv,
  smtpTransport,
  createTokenProvider,
  listTenantMailboxes,
  listMailEnabledGroups,
  listImapGroups,
  groupsNotEnumerable,
  mailboxDelegations,
  resolveUserDriveId,
  scanCalendarPermissions,
  scanCalendarSharing,
  scanDrivePermissions,
  directoryNotEnumerable,
  directoryAvailability,
  driveSharingAvailability,
  createNextcloudShare,
  scanNextcloudShares,
  type HttpClient,
} from '@openmig/connectors';
import {
  runNewMailboxDetection,
  runGroupDiscovery,
  renderGroupRunbook,
  runPermissionInventory,
  assertMappingPattern,
  resolveMappingPattern,
  sharedAddressAnswer,
  resolveCoverage,
  coverageIncompleteReason,
  buildIdentity,
  announceByHandShares,
  applyAllOpenShareGrants,
  applyShareGrantsInFolder,
  applyShareGrant,
  asJudgedNow,
  markShareGrant,
  inTheTenseOfNow,
  lastSharingReading,
  refreshShareGrants,
  readSharingCount,
  sharesBeforeCutover,
  summariseShareGrants,
  verdictTargetFor,
  itemsHandled,
  passCounts,
  type ApplyShareDeps,
  type CalendarTarget,
  pressForOldCopies,
  wentByTheBooks,
} from '@openmig/core';
import { flooredFetch } from '@openmig/shared/tls-floor';

/**
 * Whose old account a source of a mapping file is, as far as its sharing goes
 * (`sharingLinesOf`). Every `graph-` source reads through the operator's own
 * Microsoft app, which has an administrator behind it.
 */
function sharingSourceOf(type: string): SharingSource {
  if (type.startsWith('graph-')) return 'microsoft';
  if (type === 'microsoft') return 'microsoftAccount';
  if (type === 'gmail' || type.startsWith('google')) return 'google';
  return type === 'dropbox' || type === 'box' ? type : 'other';
}

/**
 * Who a Dropbox is shared with (workplan 0055 T6), asked of the Dropbox a pass
 * would open: the same variables, the same one folder, and the same format for
 * Paper documents, which is in the names of their copies.
 */
async function dropboxSharing(endpoint: DropboxSource): Promise<PermissionListing> {
  try {
    const source = buildDropboxSourceFrom(
      endpoint,
      {
        appKey: process.env[ENV_DROPBOX_CREDENTIAL_NAMES.appKey],
        appSecret: process.env[ENV_DROPBOX_CREDENTIAL_NAMES.appSecret],
        refreshToken: process.env[ENV_DROPBOX_CREDENTIAL_NAMES.refreshToken],
      },
    ) as unknown as { listOwnedShareGrants(): Promise<PermissionListing> };
    return await source.listOwnedShareGrants();
  } catch (err) {
    return sharingNotOpened(err, 'Dropbox');
  }
}

/** A source that could not be opened, or threw: a missing variable says so itself, and for the rest it depends on what it says. */
function sharingNotOpened(err: unknown, place: string): PermissionListing {
  if (isCredentialRefusal(err)) return notReadListing(notReadSaid(err.refusal));
  const why = whyNotRead(err);
  return {
    kind: 'not_discoverable',
    reason: permissionsNotDiscoverable(err instanceof Error ? err.message : String(err)),
    ...(why === 'signIn' ? { needs: 'signIn' as const } : { line: fileSharingLine(place, why) }),
  };
}

/**
 * Graph speaks plain JSON over fetch; the detector needs nothing more. Held to
 * TLS 1.3, as every request to Microsoft is (workplan 0185 T2).
 */
const detectorHttpClient: HttpClient = {
  async request({ url, method, headers }) {
    const res = await flooredFetch(url, { method, headers });
    return { status: res.status, body: await res.text(), headers: {} };
  },
};
import {
  collectAttention as collectAttentionFrom,
  collectFinished,
  collectTenantAttention,
  attentionForScreen,
} from './digest-collect.ts';

/**
 * The role served requests run as, so that RLS is actually in force.
 *
 * The appliance connects as the database owner (container path) or as
 * `postgres` (PGlite path). Postgres exempts both from row security — a
 * superuser always, an owner unless the table is `FORCE`d — so until this
 * existed, every policy in the baseline was created, granted and bypassed.
 * `withTenant()` drops to this role transaction-locally; migrations, which
 * create the roles and the policies, still run as the owner.
 *
 * Not configurable, and no escape hatch: `app_user` is created by our own
 * `0001_baseline.sql`, so it exists in any database this appliance migrated. If
 * it has been dropped, `SET LOCAL ROLE` fails loudly — which is the right
 * outcome, because the alternative is serving with tenant isolation silently
 * switched off (hard rule 9).
 */
const SERVING_ROLE = 'app_user';
const DEFAULT_SCHEDULE = '*/15 * * * *'; // every 15 minutes if a mapping omits one
/** What may be sent to a migration while it starts over (workplan 0190 T6): its own steps, a stop, and a question to the DNS. */
const OPEN_WHILE_STARTING_OVER: readonly string[] = ['/start-over', '/start-over/confirm', '/start-over/stop', '/start-over/places', '/moves/old-copies/stop', '/finish/mx-check'];
/** Who wrote an audit line, as the stream and the download both say it (0129 T4). */
const APPLIANCE_RESOURCE = { 'service.name': 'ownpace-appliance' } as const;

/**
 * The users of the mailbox rows a mapping hangs off. A mail account names its
 * user; anything else gets a placeholder that is THIS mapping's. A bare
 * 'unknown' made every non-mail mapping in a tenant the same pair, which
 * `uk_mapping_source_target_prefix` (ledger 0022) rightly refuses — it exists
 * to catch two mappings writing the same items into the same place, not a
 * Takeout and an Apple export into two folders.
 */
const usersOf = ({ source, target, mappingId }: MappingConfig) => ({
  source: source.type === 'imap-oauth2' ? source.user : `unknown:${mappingId}`,
  target: target.type === 'jmap' ? target.user : `unknown:${mappingId}`,
});
const mailboxIdOf = (tenantId: string, side: 'source' | 'target', user: string): string => uuidFromString(`${tenantId}:mailbox:${side}:${user}`);

/**
 * Ensure all necessary database records exist for a mapping.
 * Creates connection, mailbox, and mailbox_mapping records if they don't exist.
 * This is needed because migration_status has FK constraints on mailbox_mapping.
 * 
 * NOTE: The client passed in should already have app.current_tenant set.
 */
async function ensureMappingRecords(
  client: { query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }> },
  tenantId: string,
  mailboxMappingId: string,
  /** The config's mappingId, kept on the row as `name` so the row says which mapping it is. */
  configMappingId: string,
  sourceUser: string,
  targetUser: string,
  /** §14.1's pattern, when this mapping is a shared address (0027 T3). */
  pattern?: string,
) {
  log.debug(`[selfhost] ensuring mapping records for ${mailboxMappingId}...`);
  
    // 1. Ensure connection records exist (source and target)
    const sourceConnectionId = uuidFromString(`${tenantId}:source:imap`);
    const targetConnectionId = uuidFromString(`${tenantId}:target:jmap`);

    // Insert source connection (ignore if exists)
    await client.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [sourceConnectionId, tenantId, 'source', 'imap', 'Source IMAP', JSON.stringify({ type: 'imap', host: 'stalwart', port: 143, security: 'none' }), 'connected']
    );
    log.debug(`[selfhost] ensured source connection ${sourceConnectionId}`);

    // Insert target connection (ignore if exists)
    await client.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [targetConnectionId, tenantId, 'target', 'jmap', 'Target JMAP', JSON.stringify({ type: 'jmap', host: 'stalwart', port: 8080, security: 'none' }), 'connected']
    );
    log.debug(`[selfhost] ensured target connection ${targetConnectionId}`);

    // 2. Ensure mailbox records exist (source and target)
    const sourceMailboxId = mailboxIdOf(tenantId, 'source', sourceUser);
    const targetMailboxId = mailboxIdOf(tenantId, 'target', targetUser);

    // Insert source mailbox (ignore if exists)
    await client.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, kind, primary_address, display_name, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO NOTHING`,
      [sourceMailboxId, tenantId, sourceConnectionId, sourceUser, 'user', sourceUser, sourceUser, 'active']
    );
    log.debug(`[selfhost] ensured source mailbox ${sourceMailboxId}`);

    // Insert target mailbox (ignore if exists)
    await client.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, kind, primary_address, display_name, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO NOTHING`,
      [targetMailboxId, tenantId, targetConnectionId, targetUser, 'user', targetUser, targetUser, 'active']
    );
    log.debug(`[selfhost] ensured target mailbox ${targetMailboxId}`);

    // 3. Ensure mailbox_mapping record exists (ignore if exists)
    await client.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status, pattern, name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET pattern = EXCLUDED.pattern, name = COALESCE(mailbox_mapping.name, EXCLUDED.name)`,
      // 0013 T7: created PAUSED (draft) — only scheduled after the operator confirms in the UI.
      // `pattern` is the one column refreshed on conflict (0027 T3): a config
      // file that gained `source.mailbox` since the last boot describes a
      // shared mailbox now, and the row has to say so. Nothing else is
      // touched — `status` in particular is the appliance's own record of
      // what the operator confirmed, not the config file's to reset. `name`
      // is the config mappingId and is only ever filled in, never changed:
      // a legacy row claimed at boot (`claimLegacyMappingRows`) already
      // carries it, and it is what says whose row it is.
      [mailboxMappingId, tenantId, sourceMailboxId, targetMailboxId, 'mirror', 'paused', pattern ?? null, configMappingId]
    );
    log.debug(`[selfhost] ensured mailbox_mapping ${mailboxMappingId}`);
}

/**
 * How the appliance names a migration in the mail it sends.
 *
 * `mappingId` is the appliance's handle for the mapping and doubles as the
 * seed its row id is hashed from, so it cannot be changed to read better
 * without re-keying the mapping. `name` is the config's optional label, added
 * for exactly that reason (see `MappingConfig.name`) — absent, the mail names
 * the mapping by its id, which is what it has always done.
 *
 * Deliberately NOT `mailbox_mapping.name`: on this edition that column holds
 * the config mappingId and `claimLegacyMappingRows` matches on it to decide
 * which row an upgraded appliance owns. Writing a display name there would
 * orphan the history the claim exists to keep.
 */
function mappingRef(config: MappingConfig): MappingRef {
  return { id: config.mappingId, ...(config.name !== undefined ? { name: config.name } : {}) };
}

export interface SelfhostOptions {
  readonly databaseUrl?: string;
  /**
   * Which persistence backend to run on (workplan 0015 T1 / 0016).
   *
   * `postgres` (default) connects to a server with `DATABASE_URL`, as this
   * appliance always has. `pglite` runs Postgres **in-process** — compiled to
   * WASM, no service, no port, no `initdb`, no `DATABASE_URL` — which is what
   * makes a native Windows installer possible at all: it removes the last
   * native dependency the appliance had.
   *
   * Same SQL, same migrations, same schema, same RLS policies either way
   * (ADR-0023). The server goes away, not Postgres.
   */
  readonly persistence?: 'postgres' | 'pglite';
  /** Where PGlite keeps its data. Ignored unless `persistence` is `pglite`. */
  readonly pgliteDataDir?: string;
  /**
   * The program that carries a PostgreSQL 18 directory over to 19 (workplan
   * 0181): `carry-over.mjs` beside the bundle, which `start.mjs` passes, as it
   * passes the migrations; from the repository, the ledger's module. Ignored
   * unless `persistence` is `pglite`.
   */
  readonly pgliteCarryOverScript?: string;
  readonly configDir?: string;
  readonly port?: number;
  readonly host?: string;
  /**
   * Where the built operating UI lives (ADR-0026).
   *
   * Defaults to `apps/web/dist-selfhost` resolved from this module, which is
   * where `pnpm --filter @openmig/web build:selfhost` puts it and where the
   * image copies it. Absent is not fatal: the appliance serves its JSON either
   * way and `/ui` explains how to build it.
   */
  readonly uiDir?: string;
  /**
   * Where the migration SQL lives.
   *
   * Defaults to `packages/ledger/migrations` resolved from the ledger module,
   * which is right for a checkout and right for the container image. It is
   * WRONG for a bundled appliance: bundling collapses the package layout, so
   * `import.meta.url` no longer points inside `packages/ledger` and the
   * relative walk lands somewhere arbitrary. The packaging script stages the
   * SQL next to the bundle and passes this explicitly (workplan 0015 T3).
   */
  readonly migrationsDir?: string;
  /**
   * The names this appliance answers to beyond its IP addresses and localhost
   * (`host-allowlist.ts`): `SELFHOST_ALLOWED_HOSTS` unless given here.
   */
  readonly allowedHosts?: string;
}

export interface SelfhostHandle {
  readonly port: number;
  /**
   * The notification channel this appliance booted with (workplan 0030 T1) —
   * a real sender when SMTP is configured, an honest no-op that says why when
   * it is not. Exposed rather than hidden in the closure because the events
   * that will call it (0030 T2/T3) live outside `start()`, and because a test
   * can then assert which of the two an environment produces without sending
   * anything.
   */
  readonly notifier: Notifier;
  stop(): Promise<void>;
}

/** Start the appliance. Returns a handle for graceful shutdown (used by tests too). */
export async function start(options: SelfhostOptions = {}): Promise<SelfhostHandle> {
  const persistence =
    options.persistence ?? (process.env.SELFHOST_PERSISTENCE === 'pglite' ? 'pglite' : 'postgres');
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
  // Only the server path needs a URL. PGlite is a directory, not an address —
  // demanding one would be the last thing tying the appliance to a running
  // Postgres after every query became portable.
  if (persistence === 'postgres' && !databaseUrl) {
    throw new Error('DATABASE_URL is required (or set SELFHOST_PERSISTENCE=pglite)');
  }
  const pgliteDataDir =
    options.pgliteDataDir ?? process.env.SELFHOST_PGLITE_DIR ?? '/data/pglite';
  const configDir = options.configDir ?? process.env.CONFIG_DIR ?? DEFAULT_CONFIG_DIR;
  const port = options.port ?? Number(process.env.PORT ?? 8080);
  const host = options.host ?? process.env.HOST ?? '127.0.0.1';
  // Resolved from this module rather than from cwd: the appliance is started by
  // an installer, a service manager or `docker run`, none of which promise a
  // working directory.
  const uiDir =
    options.uiDir ??
    process.env.SELFHOST_UI_DIR ??
    fileURLToPath(new URL('../../web/dist-selfhost', import.meta.url));

  // 1. Build the persistence backend, then self-migrate under the advisory lock
  //    (which refuses to start if the DB is newer than this build understands).
  //
  //    The migration runs through the SAME driver the appliance then serves
  //    with. That matters for PGlite specifically: it is one connection, and
  //    the baseline is a pg_dump whose preamble sets `row_security = off`. The
  //    driver re-asserts it per acquire for exactly that reason.
  //    On PGlite, two things come first (workplan 0181 §3): the database's own
  //    lock, held until `stop()`, because PGlite lets a second process open a
  //    directory another holds and both then write to it; and a directory made
  //    by PostgreSQL 18 carried over to 19, which this build's PGlite opens.
  let pgliteLock: PgliteLock | undefined;
  let pgliteReady: ReadyPglite | undefined;
  if (persistence === 'pglite') {
    pgliteLock = await holdPgliteLock(pgliteLayout(pgliteDataDir).lock, { holder: 'the appliance' });
    try {
      pgliteReady = await readyPgliteDirectory({
        dir: pgliteDataDir,
        ...(options.pgliteCarryOverScript ? { carryOverScript: options.pgliteCarryOverScript } : {}),
      });
    } catch (err) {
      pgliteLock.release();
      throw err;
    }
  }
  const persistenceBackend =
    persistence === 'pglite'
      ? await (async () => {
          const lock = pgliteLock!;
          const made = await createPgliteDb({ dataDir: pgliteDataDir, role: SERVING_ROLE }).catch((err: unknown) => {
            lock.release();
            throw err;
          });
          return {
            ...made,
            close: async () => {
              try {
                await made.close();
              } finally {
                lock.release();
              }
            },
          };
        })()
      : (() => {
          const pgDb = createPgDb(databaseUrl!);
          return {
            db: pgDb,
            driver: pgDriver(pgDb.$pool, { role: SERVING_ROLE }),
            close: () => pgDb.close(),
          };
        })();
  log.info(
    `[selfhost] persistence: ${persistence}` +
      (persistence === 'pglite' ? ` (${pgliteDataDir})` : ''),
  );
  log.info('[selfhost] applying migrations…');
  await runMigrations({
    driver: persistenceBackend.driver,
    migrationsDir: options.migrationsDir ?? process.env.SELFHOST_MIGRATIONS_DIR,
  });
  // The password the baseline gives `app_user`, which this repository
  // publishes and the appliance never signs in with: cleared before anything
  // is served (serving-role-password.ts).
  await clearServingRolePassword(persistenceBackend.driver, (line) => log.warn(line));
  // Errors and warnings to the log page (0129 T1), in the appliance's own
  // database and nowhere else (0129 D5).
  setAppEventSink(appEventSinkOn(persistenceBackend.driver));
  // A carry-over this start made, once, on the log page; a kept 18 directory at every start.
  if (pgliteReady?.carriedOver) {
    const c = pgliteReady.carriedOver;
    log.warn(
      `[selfhost] this start carried the database over from PostgreSQL ${c.fromVersion} to ${c.toVersion}, ` +
        `${c.rows} rows checked equal; the PostgreSQL 18 directory is kept at ${c.kept}, the way back to the release before`,
    );
  }
  for (const kept of pgliteReady?.kept ?? []) log.info(keptLine(kept));
  // Each audit event also as one JSON line on this process's output, for a
  // collector the owner points at it (0129 T4, D5): nothing is sent anywhere.
  setAuditExportSink(auditExportOn(persistenceBackend.driver, APPLIANCE_RESOURCE));

  // Helper to run a function with tenant context set for RLS
  const withTenantContext = async <T>(
    tenantId: string,
    fn: (client: { query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<T>
  ): Promise<T> => {
    // Through the seam, not `$pool`: PGlite has no pool, and this is the only
    // other place the appliance took a raw connection.
    const client = await persistenceBackend.driver.acquire();
    try {
      await client.query("SELECT set_config('app.current_tenant', $1, true)", [tenantId]);
      // As the holder: a store on the shared handle awaited inside `fn` runs on
      // this connection instead of waiting for it (PGlite's finding 5).
      return await runAsHolder(client, () =>
        fn(client as unknown as { query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }),
      );
    } finally {
      client.release();
    }
  };

  // 2. Load and validate the mapping configs — and give each the row it is
  //    keyed by. On an appliance from before the id derivation changed
  //    (2026-09-05) that is the row it already has, claimed by name; on any
  //    other it is the derived id and `ensureRecordsFor` inserts the row.
  const mappings = await claimLegacyMappingRows(loadConfigDir(configDir), withTenantContext, log);
  // §14.1's pattern, checked before anything is scheduled (0027 T3). A mapping
  // that declares `shared_s` without naming the mailbox would read `/me` —
  // whoever the stored credentials belong to — and copy the wrong mailbox into
  // the shared target, reporting success. Refused at boot, with the fix.
  for (const m of mappings) assertMappingPattern(m.config);
  log.info(`[selfhost] loaded ${mappings.length} mapping(s) from ${configDir}`);
  // Deleting by hand needs no switch since alpha.21 (ADR-0024, 2026-11-25).
  // A file that still says `"allowApplyDeletions": false` loads, and is told
  // once that the key turns nothing off any more (workplan 0173 T1).
  for (const m of mappings) {
    const ignored = ignoredDeleteSwitchWarning(m.config);
    if (ignored !== undefined) log.warn(ignored);
  }
  // The table of address changes' door (workplan 0168 §7): its file, read and
  // checked now, so a malformed one stops the start before anything runs; or,
  // without the file, the appliance's own page.
  const addressDoor = readAddressDoor(configDir);
  log.info(
    addressDoor.door === 'file'
      ? `[selfhost] address changes: ${addressDoor.rows.length} from ${addressDoor.file} (the page shows them read-only)`
      : '[selfhost] address changes: written on this appliance\'s own page',
  );

  // 3. Wire the status store + scheduler.
  const db = persistenceBackend.db;
  const statusStore = new PgMigrationStatusStore(db);
  const discoveryStore = new PgDiscoveryStore(db);
  // The failure queue's two reads and two writes (§11.2's "actions required").
  const othersInto = othersIntoOneNewAccount(mappings);
  const ledger = new PgLedger(db, othersInto);
  const cursorStore = new PgCursorStore(db);
  /**
   * The appliance's own ledger, handed to every worker entry point it calls.
   *
   * Without it those builders used to open their OWN `pg.Pool` from
   * `DATABASE_URL`, which was wrong here twice over. On the container path it
   * quietly opened a second pool to the same server and looked fine. On PGlite
   * there is no server to open a pool TO — it runs in-process — so every
   * ledger query of every domain died with `getaddrinfo ENOTFOUND postgres`,
   * and `SELFHOST_PERSISTENCE=pglite` turned out to have wired only the half of
   * the appliance that reads. Since workplan 0138 T1 part 2 there is no such
   * fallback: a caller without a handle does not compile.
   */
  const ledgerOptions = { ledgerDb: db, othersInto };
  const scheduler = new InProcessScheduler();
  /**
   * WHAT THE OLD ACCOUNT HOLDS, COUNTED FOR *REVIEW AND START*: read-only, and nobody waits for it, for the counts come in as it is scanned. As the
   * appliance starts, and once a migration started over, for what was counted went with the rest (workplan 0190 T10): its page said
   * *Counting…* until the next restart. One after another for a migration, so the later one counts all of it.
   */
  const counts = new Map<string, Promise<void>>();
  const countTheOldAccount = (m: LoadedMapping): void => {
    const [tenantId, mappingId] = [m.config.tenantId as TenantId, m.mailboxMappingId as MappingId];
    counts.set(
      mappingId,
      (counts.get(mappingId) ?? Promise.resolve())
        .then(() => discoverAllDomains({ ...m.config, mappingId }, discoveryStore, tenantId, mappingId, ledgerOptions))
        .then(
          () => undefined,
          (err: unknown) => log.error(`[selfhost] ${m.config.mappingId}: discovery failed:`, err instanceof Error ? err.message : err),
        ),
    );
  };
  /** The orders to start over, which come in the place of a pass (workplan 0190). */
  const ordersToStartOver = new OrdersToStartOver({ driver: persistenceBackend.driver, ledger, cursors: cursorStore, ledgerOptions, countTheOldAccount });
  const oldCopiesThatGoOn = new OldCopiesThatGoOn(cursorStore);
  const handles: ScheduleHandle[] = [];
  // config mappingIds currently scheduled (only 'active' mappings run — 0013 T7).
  /** jobId -> its live schedule handle, so ONE mapping can be unscheduled.
   * `handles` stays the shutdown list; ScheduleHandle exposes only stop(), so a
   * separate map is the only way to find the right one. */
  const scheduled = new Map<string, ScheduleHandle>();

  // 3b. The notification channel (workplan 0030 T1).
  //
  // Built from the environment, because who gets told is an APPLIANCE-wide
  // fact rather than a per-mapping one, and because the appliance already
  // takes its secrets that way (`.env`, gitignored — hard rule 3). Rule 5
  // holds: this is the owner's own SMTP server, not a managed dependency.
  //
  // The state is announced at startup either way. An owner who believes they
  // will be emailed when the channel is off is worse off than one who knows
  // it is off, and `readNotifierConfig` names the missing variables when the
  // configuration is half-done — the case where somebody plainly tried.
  // Built the same way the managed worker builds it (0030 T4): both editions
  // read the same variables and fall back to the same honest no-op, so
  // "notifications are on" cannot mean two different things.
  const channel = notifierFromEnv(process.env, (m) => log.warn(m));
  const notifierConfig = channel.config;
  const notifier: Notifier = channel.notifier;
  log.info(`[selfhost] ${channel.announcement}`);

  /** One outage, one email — never one per failed pass (0030 T2). */
  const failureStreak = createFailureStreakGate();
  const notifyLocale = channel.locale;

  /**
   * Send an event, or do nothing when there is nothing to say.
   *
   * A failed SEND must never take down the thing it was reporting on: a
   * migration that finished is still finished if the email about it bounced.
   * So the error is logged loudly here (rule 9 — it is not swallowed, it is
   * reported) and not rethrown into a sync pass or an operator's request.
   */
  const tell = async (event: NotificationEvent | undefined): Promise<void> => {
    if (!event) return;
    try {
      await notifier.notify(renderEvent(event, notifyLocale));
    } catch (err) {
      log.error(
        `[notify] could not send "${event.kind}":`,
        err instanceof Error ? err.message : err,
      );
    }
  };

  /**
   * EVERYTHING ARRIVED, SAID ONCE (workplan 0154 T7; the owner: "One per
   * person"). The appliance's one person is every migration it has, so the
   * first-copy email goes out on the pass that finishes the last of their
   * first copies, and counts each data type (`firstCopyOf`); never while one
   * of them copies only the last 90 days (2026-12-23). A pass says it only
   * when it was not so as the pass began, which a restart cannot repeat for
   * copies that arrived before it; the flag keeps two passes finishing
   * together to one mail. Read one migration at a time: the appliance's
   * driver holds one scope at once.
   */
  let firstCopySaid = false;
  const everythingArrived = async () => {
    const facts: FirstCopyFacts[] = [];
    for (const x of mappings) {
      const tenantId = x.config.tenantId as string;
      facts.push(
        await withTenant(persistenceBackend.driver, tenantId, (tdb) => readFirstCopyFacts(tdb, tenantId, x.mailboxMappingId)),
      );
    }
    return firstCopyOf(facts);
  };
  /**
   * What that one mail says (2026-12-23), as the managed edition's says it:
   * what the first copies came to, per data type, and whether one of them
   * stopped until somebody acts, which the digest says the same morning.
   */
  const whatArrived = async () => {
    const counted: CountedFirstCopy[] = [];
    let stopped = false;
    for (const x of mappings) {
      const tenantId = x.config.tenantId as string;
      await withTenant(persistenceBackend.driver, tenantId, async (tdb) => {
        counted.push({
          facts: await readFirstCopyFacts(tdb, tenantId, x.mailboxMappingId),
          counts: await readFirstCopyCounts(tdb, tenantId, x.mailboxMappingId),
        });
        stopped ||= (await readFailingUntilSomebodyActs(tdb, tenantId, x.mailboxMappingId)).length > 0;
      });
    }
    return { counts: countFirstCopy(counted), ...(stopped ? { stopped } : {}) };
  };

  const byId = (c: { mappingId: string }): LoadedMapping => {
    const found = mappings.find((m) => m.config.mappingId === c.mappingId);
    // Cannot happen — the list the collector walks IS this list — but a
    // non-null assertion here would be exactly the silent lie rule 9 is about.
    if (!found) throw new Error(`no configured mapping with id ${c.mappingId}`);
    return found;
  };

  /**
   * What is waiting on a person right now (workplan 0030 T3).
   *
   * The RULES live in `digest-collect.ts`, where they are tested without a
   * database — a `done` mapping skipped before its reads, a failed read
   * becoming a blind spot rather than a zero, the decision count taken once
   * per tenant. What is here is the wiring: the same ledger calls and the
   * same filters the queue endpoints use, deliberately, because a digest that
   * counted differently from the screen it points at would send somebody to
   * look for four things and show them three.
   */
  /**
   * Built once and shared, so the mapping collector and the tenant-level one
   * (0043 T4) read through exactly the same seams. Two definitions would be two
   * things free to drift, which is the shape 0041 spent three commits removing.
   */
  const collectDeps = (cadence: DigestCadence = 'daily'): Parameters<typeof collectAttentionFrom>[0] => ({
      mappings: mappings.map((m) => ({
        mappingId: m.config.mappingId,
        tenantId: m.config.tenantId,
      })),
      status: (c) => mappingStatus(byId(c)),
      listDeletions: (c) =>
        ledger.listDeletions(
          byId(c).config.tenantId as TenantId,
          byId(c).mailboxMappingId as MappingId,
        ),
      listMoves: (c) =>
        ledger.listMoves(
          byId(c).config.tenantId as TenantId,
          byId(c).mailboxMappingId as MappingId,
        ),
      listFailures: (c) =>
        ledger.listFailures(
          byId(c).config.tenantId as TenantId,
          byId(c).mailboxMappingId as MappingId,
        ),
      // The digest window: what happened since the LAST summary of this
      // cadence. Counted from the audit rows core writes per auto-applied
      // relocation (ADR-0031, workplan 0048) — same source managed counts.
      countAutoApplied: async (c) => {
        // Since the last digest that ACTUALLY went out (recorded per send);
        // the cadence-sized window is only the first-ever/unreadable fallback.
        const fallback = new Date(
          Date.now() - (cadence === 'weekly' ? 7 : 1) * 24 * 60 * 60 * 1000,
        ).toISOString();
        const since =
          (await ledger.latestAuditEventAt(byId(c).config.tenantId as TenantId, {
            actor: 'system:digest',
            action: `digest_sent_${cadence}`,
          })) ?? fallback;
        return ledger.countAuditEvents(byId(c).config.tenantId as TenantId, {
          actor: 'system:auto-apply',
          action: 'auto_apply_relocation',
          since,
          mappingId: byId(c).config.mappingId,
        });
      },
      // Open checklist rows, from the same table the Sharing screen reads
      // (ADR-0032) — the digest and the page cannot disagree.
      countSharing: (c) =>
        readSharingCount(ledger, byId(c).config.tenantId as TenantId, byId(c).mailboxMappingId as MappingId),
      // A grace period that ended while nobody chose (0128 D7), by the rows
      // the Finish page offers.
      graceEndedWithoutAChoice: async (c) => {
        const m = byId(c);
        const tenantId = m.config.tenantId as string;
        const ended = await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
          readGraceEndedWithoutAChoice(tdb, tenantId, m.mailboxMappingId),
        );
        return ended.map((g) => g.domain);
      },
      // A migration that stopped until somebody acts (2026-12-23), by the read
      // the managed edition counts it with.
      failingUntilSomebodyActs: async (c) => {
        const m = byId(c);
        const tenantId = m.config.tenantId as string;
        const failing = await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
          readFailingUntilSomebodyActs(tdb, tenantId, m.mailboxMappingId),
        );
        return failing.map((f) => f.domain);
      },
      countPendingDecisions: async (tenantId) =>
        (await new PgDecisionStore(db).list(tenantId as TenantId, { status: 'pending' })).length,
  });

  const collectAttention = (cadence: DigestCadence = 'daily'): Promise<MappingAttention[]> =>
    collectAttentionFrom(collectDeps(cadence));

  /** Send one digest, or nothing at all when nothing is waiting (0030 T3). */
  const sendDigest = async (cadence: DigestCadence): Promise<void> => {
    try {
      // A tenant-level decision (a newly-discovered mailbox, say) belongs to
      // the organisation, not to a mapping — so an appliance whose migrations
      // are all `done` used to have nowhere to carry it and sent nothing.
      // Asked for only when no mapping reported, mirroring managed exactly:
      // with live mappings the decisions already ride on the first one, and
      // counting them twice would tell the owner there are twice as many.
      const attention = await collectAttention(cadence);
      const tenant = attention.length === 0 ? await collectTenantAttention(collectDeps()) : undefined;
      const message = renderDigest(attention, notifyLocale, cadence, tenant);
      if (!message) {
        // The rule that makes this channel worth reading: no email at all.
        log.info(`[notify] ${cadence} digest: nothing needs attention — not sending`);
        return;
      }
      await notifier.notify(message);
      log.info(`[notify] ${cadence} digest sent`);
      // Recorded AFTER the send, per tenant, so the next window starts here —
      // a failure to record only widens the window back to cadence-sized.
      for (const t of [...new Set(mappings.map((m) => m.config.tenantId))]) {
        try {
          await ledger.recordAuditEvent(t as TenantId, {
            actor: 'system:digest',
            action: `digest_sent_${cadence}`,
          });
        } catch (err) {
          log.error(
            `[notify] recording the ${cadence} digest send time failed:`,
            err instanceof Error ? err.message : err,
          );
        }
      }
    } catch (err) {
      log.error(
        `[notify] ${cadence} digest failed:`,
        err instanceof Error ? err.message : err,
      );
    }
  };


  // Ensure the tenant + connection/mailbox/mailbox_mapping records for a mapping (idempotent).
  // migration_status and migration_discovery both FK mailbox_mapping, so this must run before
  // either a sync pass or a discovery pass.
  const ensureRecordsFor = async (m: LoadedMapping) => {
    await withTenantContext(m.config.tenantId as string, async (client) => {
      // Ensure tenant exists before running (idempotent)
      await client.query(
        `INSERT INTO tenant (id, name, status, settings)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO NOTHING`,
        [m.config.tenantId, `Tenant ${m.config.tenantId.slice(0, 8)}`, 'active', '{}']
      );
      // Ensure all necessary database records exist (connection, mailbox, mailbox_mapping)
      const users = usersOf(m.config);
      await ensureMappingRecords(
        client,
        m.config.tenantId as string,
        m.mailboxMappingId,
        m.config.mappingId,
        users.source,
        users.target,
        // §14.1's pattern, from what the mapping declares or its source
        // implies (0027 T3). `mailbox_mapping.pattern` has been settable
        // since ledger v1 and written by nothing until now.
        resolveMappingPattern(m.config),
      );
    });
  };

  /**
   * A DRAFT AGAIN HAS A FILE THAT NAMES ANOTHER ACCOUNT, OR ANOTHER SYSTEM (workplan 0190 T10). What the books still keep is about the ones that it
   * named until now: how far a kind was read of which nothing was copied, and so nothing went, the two accounts on its row, and the empty
   * folders that its page asks about, which are in the other new account. Done twice it is done once, so a start that is cut off here does
   * it again. What was removed for good on its owner's word stays away, as it does for the same accounts.
   */
  const forgetWhatItsFileSaid = async (client: TenantQuery, m: LoadedMapping, asksAboutPlaces: boolean): Promise<void> => {
    const [tenantId, mappingId, users] = [m.config.tenantId as TenantId, m.mailboxMappingId as MappingId, usersOf(m.config)];
    if (asksAboutPlaces) await answerStartOverPlaces({ cursors: cursorStore, tenantId, mappingId }, [], new Date());
    await ledger.draftAgain(tenantId, mappingId, DISCOVERY_DOMAINS);
    await client.query(`UPDATE mailbox_mapping SET source_mailbox_id = $2, target_mailbox_id = $3 WHERE id = $1`, [
      mappingId, mailboxIdOf(tenantId, 'source', users.source), mailboxIdOf(tenantId, 'target', users.target),
    ]);
  };

  /**
   * WHAT THIS MIGRATION SAID IT WAS, checked before a pass runs (0125 T2).
   *
   * ## The guard this edition never had
   *
   * T1 gave both editions a rule about what a live migration may change about
   * itself. Managed enforces it at its edit route, where a change arrives as a
   * REQUEST with the old values in the database beside it. Here the config is
   * a FILE the operator owns: there is no request, and until migration 0054
   * there was nothing to compare against either — the file was the appliance's
   * only record of itself, so "what it is" and "what it was" were one string.
   *
   * Change `source.type` on a live migration, restart, and nothing stopped it.
   * The next pass would compare what a different provider says against natural
   * keys the old one produced, recognise nothing, and copy the whole account
   * again beside the first copy.
   *
   * ## It THROWS, like `assertMappingPattern` above
   *
   * The appliance's own vocabulary for "this config cannot run" is: do not
   * start, and say why. A mapping whose scope or provider changed under a
   * ledger full of items is exactly that class — and starting anyway, with
   * that one mapping quietly skipped, is how somebody ends up with half a
   * migration and no idea which half. The message carries T1's reason
   * verbatim, both values, and the two ways out.
   *
   * ## The first boot RECORDS, and refuses nothing
   *
   * `compareRevision` answers `firstRecord` for a NULL snapshot and refuses
   * nothing whatever the config says. An appliance upgrading into 0054 has a
   * running migration and no snapshot; stranding it on a comparison that was
   * never made is precisely the hard-rule-9 confusion the column exists to
   * avoid.
   *
   * ## A DRAFT AGAIN MAY SAY ANYTHING (workplan 0190 T10)
   *
   * A migration that started over has no copy left that the old values say
   * anything of, and its page tells its operator to change the file. So it is
   * asked of the page's own reader, and what the page says is what happens
   * here. Asked at every boot and not written down, for once it has copied
   * with the new values they are what it is.
   */
  const assertMappingRevision = async (m: LoadedMapping): Promise<void> => {
    const current = revisionSnapshotOf(m.config);
    const tenantId = m.config.tenantId as string;
    const page = await withTenant(persistenceBackend.driver, tenantId, (tdb) => readStartOverPage(tdb, tenantId, m.mailboxMappingId, new Date()));
    await withTenantContext(tenantId, async (client) => {
      const { rows } = await client.query(
        `SELECT revision_state FROM mailbox_mapping WHERE id = $1`,
        [m.mailboxMappingId],
      );
      const stored = (rows[0] as { revision_state?: unknown } | undefined)?.revision_state;
      // `null` is the column's own "nothing recorded", and `typeof null` is
      // 'object' — so the null check is not redundant, it is the whole
      // distinction between a first boot and a snapshot of nothing.
      const previous =
        stored !== null && typeof stored === 'object' ? (stored as RevisionSnapshot) : undefined;
      const verdict = compareRevision(previous, current);

      if (verdict.refusals.length > 0 && page?.isADraft !== true) {
        // Starting over, its copies go: then none of the reasons holds, for each says that they stay.
        const goes = standsInTheWay(page?.startOver);
        throw new Error(
          `[selfhost] ${m.config.mappingId}: this mapping file changes ` +
            (goes ? `what this migration is, while it is starting over.\n` : `something a migration that has already copied items may not change.\n`) +
            verdict.refusals
              .map((r) => `  - ${r.field}: ${r.from} -> ${r.to}` + (goes ? '' : `\n      ${r.reason}`))
              .join('\n') +
            `\n  Put those values back to start the appliance again` +
            (goes
              ? `. It then goes on starting over, and once its page says that it is back at the beginning, its file may say anything.`
              : `, or give the new ones their own mapping file with a new mappingId. ` +
                `Nothing in the new account is moved or removed by either.` +
                (page?.offered.ok === true
                  ? ` To copy with the new values in this very migration, put the old ones back, choose Start over on its page, ` +
                    `and change the file once the page says that it is back at the beginning.`
                  : '')),
        );
      }
      if (verdict.refusals.length > 0) await forgetWhatItsFileSaid(client, m, page?.startOver?.places !== undefined && verdict.refusals.some(({ field }) => field.startsWith('target.')));
      if (verdict.firstRecord) {
        log.info(
          `[selfhost] ${m.config.mappingId}: recording what this migration says it is — ` +
            `nothing to compare against yet, so nothing is refused.`,
        );
      } else if (verdict.changed.length > 0) {
        // Allowed, and worth saying: the operator changed something and the
        // next pass behaves differently because of it.
        log.info(
          `[selfhost] ${m.config.mappingId}: config changed since the last boot — ` +
            `${verdict.changed.join(', ')}. Permitted; the next pass uses the new values.`,
        );
      }

      await client.query(`UPDATE mailbox_mapping SET revision_state = $2 WHERE id = $1`, [
        m.mailboxMappingId,
        JSON.stringify(current),
      ]);
    });
  };

  /**
   * A 90-DAY MIGRATION'S ANCHOR (workplan 0170 §5.4): written into the row's
   * `source_config_override` the first time the mapping is recorded, read
   * back on every boot after, so a restart never moves the window. After
   * `assertMappingRevision`, which has already refused a file that narrowed a
   * migration of everything, and allowed one that broadened.
   *
   * The loaded config is given the anchored setting in place: every pass,
   * discovery and page of this process reads `m.config`, and one that saw the
   * file's unanchored setting could not run a window at all (`planWindow`).
   *
   * A finished migration keeps its setting whatever the file says
   * (2026-12-23): no pass runs over it, so nothing older would come, and its
   * report must go on saying that it holds the last 90 days.
   */
  const applyRecentOnlyAnchor = async (m: LoadedMapping): Promise<void> => {
    await withTenantContext(m.config.tenantId as string, async (client) => {
      const { rows } = await client.query(
        `SELECT status, source_config_override FROM mailbox_mapping WHERE id = $1`,
        [m.mailboxMappingId],
      );
      const row = rows[0] as { status?: string; source_config_override?: Record<string, unknown> | null } | undefined;
      const decided = anchorRecentOnly(m.config.recentOnly, row?.source_config_override, new Date(), row?.status === 'done');
      if (decided.setting === undefined && decided.write !== undefined) {
        // Broadened: the older items come next, so the first copy is open
        // again, as managed's *Copy everything* opens it (2026-12-23), and
        // what was counted of the 90 days goes: this boot counts again below.
        // The check was this process's own, and went with the restart. Before
        // the setting goes off the row, so a boot cut short between them
        // finds the setting still there and does all of it again.
        const [tenant, mapping] = [m.config.tenantId as TenantId, m.mailboxMappingId as MappingId];
        await statusStore.reopenFirstCopy(tenant, mapping, WINDOWED_DOMAINS);
        await discoveryStore.forgetDiscovery(tenant, mapping, WINDOWED_DOMAINS);
        log.info(
          `[selfhost] ${m.config.mappingId}: no longer copies only the last 90 days. The next pass copies what is older.`,
        );
      }
      if (decided.write !== undefined) {
        await client.query(`UPDATE mailbox_mapping SET source_config_override = $2 WHERE id = $1`, [
          m.mailboxMappingId,
          decided.write === null ? null : JSON.stringify(decided.write),
        ]);
      }
      if (decided.setting) {
        log.info(
          `[selfhost] ${m.config.mappingId}: ` +
            (m.config.recentOnly === undefined
              ? `finished with only the last ${decided.setting.days} days, counted from ${decided.setting.anchor}. ` +
                'Its mapping file no longer names recentOnly, and a finished migration copies nothing more: ' +
                'start a new migration to copy everything.'
              : `copies only the last ${decided.setting.days} days, counted ` +
                `from ${decided.setting.anchor}. Remove recentOnly from the mapping file to copy everything.`),
        );
      }
      const { recentOnly: _fromFile, ...rest } = m.config;
      (m as { config: MappingConfig }).config = decided.setting ? { ...rest, recentOnly: decided.setting } : rest;
    });
  };

  // Read the current mailbox_mapping status.
  //
  // Narrowed to `MappingLifecycle` rather than returned as a bare string,
  // because the operating contract (ADR-0026) branches on it: a UI hides the
  // decision queues for 'paused' and closes reporting for 'done'. The database
  // already guarantees the four values — `mailbox_mapping_status_check` in the
  // baseline — so anything else means that constraint was bypassed, and hard
  // rule 9 says surface that rather than quietly coerce it to a status that
  // happens to type-check. A MISSING row is a different thing and keeps its
  // documented 'paused' default: the mapping is configured but not yet started.
  const mappingStatus = async (m: LoadedMapping): Promise<MappingLifecycle> =>
    withTenantContext(m.config.tenantId as string, async (client) => {
      const { rows } = await client.query(
        `SELECT status FROM mailbox_mapping WHERE id = $1`,
        [m.mailboxMappingId],
      );
      const row = rows[0] as { status?: string } | undefined;
      if (row?.status === undefined) return 'paused';
      if (!MAPPING_LIFECYCLES.includes(row.status as MappingLifecycle)) {
        throw new Error(
          `[selfhost] ${m.config.mappingId}: mailbox_mapping.status is '${row.status}', which is ` +
            `not one of ${MAPPING_LIFECYCLES.join(', ')}. The database CHECK constraint should ` +
            `make this impossible; refusing to guess what the migration's state is.`,
        );
      }
      return row.status as MappingLifecycle;
    });

  /**
   * Where `GET /` lands (`landing.ts`, workplan 0153 T8): the person's page
   * once every migration in the config directory was ever started, and Review
   * & confirm until then. A status that cannot be read lands there too, which
   * says why.
   */
  const landing = async (): Promise<string> => {
    try {
      const facts: LandingFacts[] = [];
      for (const m of mappings) {
        facts.push({
          status: await mappingStatus(m),
          hasPaths: await withTenantContext(m.config.tenantId as string, async (client) => {
            const { rows } = await client.query(`SELECT 1 FROM path_lifecycle WHERE mapping_id = $1 LIMIT 1`, [
              m.mailboxMappingId,
            ]);
            return rows.length > 0;
          }),
        });
      }
      return landingPath(facts);
    } catch {
      return '/confirm';
    }
  };

  /**
   * Whether any of this migration's data types runs passes now: the reader's
   * `anyRuns` (`readPathPhases`, the one every gate asks; 0128 T5, slice 2b).
   * That is `runsPassesNow` of the migration, with its cutover's own window by
   * the same SQL the managed tick schedules by, or of a data type kept in the
   * lane while another is past its cutover's grace period, when its rows add up
   * to the migration's status. Every gate below asks this rather than the status
   * alone, so a cutover copies from execute until its grace period ends, and a
   * kept data type after it, on both editions. A migration gone since its
   * status was read runs nothing.
   */
  const passesRunNow = async (m: LoadedMapping): Promise<boolean> => {
    const tenantId = m.config.tenantId as string;
    const phases = await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
      readPathPhases(tdb, tenantId, m.mailboxMappingId),
    );
    return phases?.anyRuns === true;
  };

  /**
   * The sharing queue's cutover gate (ADR-0032 §5), per data type since 0128
   * T5 slice 6: whether a share's own data type is at or past its cutover,
   * read as every gate here reads a data type's phase.
   */
  const shareGateOf = async (m: LoadedMapping): Promise<(subject: string) => boolean> => {
    const tenantId = m.config.tenantId as string;
    return withTenant(persistenceBackend.driver, tenantId, (tdb) =>
      readShareGate(tdb, tenantId, m.mailboxMappingId),
    );
  };

  /**
   * This migration's phases, read when asked (`readPathPhases`, 2026-10-05):
   * what the two apply routes hand core, which refuses after cutover
   * (`after_cutover`), and what the Deletions and Moves queues read their
   * `afterCutover` from, so the screen offers no Apply core would refuse.
   */
  const phasesOf = (m: LoadedMapping) => () => {
    const tenantId = m.config.tenantId as string;
    return withTenant(persistenceBackend.driver, tenantId, (tdb) =>
      readPathPhases(tdb, tenantId, m.mailboxMappingId),
    );
  };

  /** Where this migration keeps what was ordered for its old copies, and how far a pass is with it (0058 T31). */
  const oldCopiesOf = (m: LoadedMapping) => {
    const [tenantId, mappingId] = [m.config.tenantId as TenantId, m.mailboxMappingId as MappingId];
    return { cursors: cursorStore, tenantId, mappingId, wentOf: wentByTheBooks(ledger, tenantId, mappingId) };
  };
  /** That order, and whether a pass can still carry it out. */
  const oldCopiesOrderOf = async (m: LoadedMapping): Promise<OldCopiesOrder | undefined> => {
    const order = await readOldCopiesOrder(oldCopiesOf(m));
    if (order?.state !== 'going') return order;
    const phases = await phasesOf(m)();
    return tellOldCopies(oldCopiesOf(m), order, { decides: sourceStillDecides(phases, 'file'), runs: 'run' in stepFrom(phases, 'file'), finished: (await mappingStatus(m)) === 'done' }, new Date());
  };

  /** Whether this migration is starting over (workplan 0190 T6). Until that is over nothing else changes it or starts work on it. */
  const startsOver = (m: LoadedMapping): Promise<boolean> => {
    const tenantId = m.config.tenantId as string;
    return withTenant(persistenceBackend.driver, tenantId, (tdb) => isStartingOver(tdb, tenantId, m.mailboxMappingId));
  };
  /** Whether another migration takes its copies out of the same new account (workplan 0190). Until that is done this one writes nothing there. */
  const anotherStartsOver = (m: LoadedMapping): Promise<boolean> => {
    const tenantId = m.config.tenantId as string;
    return withTenant(persistenceBackend.driver, tenantId, (tdb) => anotherTakesOut(tdb, tenantId, m.mailboxMappingId, othersInto));
  };
  /** Whether every migration here is: then a press that is for all of them has nothing to do. */
  const allStartOver = async (): Promise<boolean> => {
    for (const m of mappings) if (!(await startsOver(m))) return false;
    return mappings.length > 0;
  };
  /**
   * A run for what was pressed, at once and not waited for. One that is going already is joined, and that one may have begun before the press. So
   * where the order still asks for a run then, one more follows, but never at once for an account that gave no answer. What is left after that
   * goes on by itself (3b2 below).
   */
  const startOverInAPass = (m: LoadedMapping): void => {
    const run = () => scheduler.runOnce(m.config.mappingId, runMapping(m));
    void (async () => {
      await run();
      await ordersToStartOver.goOn([m], () => void run());
    })().catch((err: unknown) => {
      log.error(`[selfhost] ${m.config.mappingId}: the run for starting over failed. The next one goes on with it:`, loggableWords(err));
    });
  };

  /** Stop scheduling a mapping, so a finished migration stops syncing at once. */
  const unscheduleMapping = (m: LoadedMapping) => {
    const handle = scheduled.get(m.config.mappingId);
    if (!handle) return;
    handle.stop();
    scheduled.delete(m.config.mappingId);
    // Left in `handles` on purpose: that array is the shutdown list, and croner's
    // stop() is idempotent, so a second stop at shutdown costs nothing.
    log.info(`[selfhost] unscheduled ${m.config.mappingId}`);
  };

  /**
   * The migrations somebody pressed *Sync now* on, until a pass has begun for it. The press can join
   * a pass already under way, which came by itself and leaves the drafts to rest (0092 T19): then
   * the next one takes them.
   */
  const askedFor = new Set<string>();

  /** One firing, whatever it turns out to be: a pass, or what an order to start over asks for, and never the two beside each other in one new account (workplan 0190). */
  const runMapping = (m: LoadedMapping) => () => ordersToStartOver.asOneFiring(m, aPass(m));

  const aPass = (m: LoadedMapping) => async () => {
    try {
      // AN ORDER TO START OVER COMES IN THE PLACE OF THIS PASS (workplan 0190 T5).
      // Before the status is read, for the order paused the migration; and
      // whatever that says by now, nothing is copied while the order stands. Nor
      // while another migration takes its copies out of the same new account.
      if (await ordersToStartOver.cameInThePlaceOfAPass(m)) return;

      // Re-read the status EVERY pass, not just at startup.
      //
      // Startup decided what to schedule, but a mapping can be finished (or
      // paused) while the process keeps running — by the finish endpoint below,
      // or by an operator touching the database directly. Without this check a
      // mapping marked done went on syncing until the next restart, which makes
      // "finished" mean nothing until someone reboots the appliance.
      const currentStatus = await mappingStatus(m);
      if (!(await passesRunNow(m))) {
        log.info(
          `[selfhost] ${m.config.mappingId} is '${currentStatus}', which does not run passes ` +
            `(${PASS_RUNNING_STATES.join(' and ')} do, and a cutover until its grace period ends) ` +
            '— skipping this pass and unscheduling.',
        );
        unscheduleMapping(m);
        return;
      }

      log.info(`[selfhost] ${m.config.mappingId}: starting pass...`);
      oldCopiesThatGoOn.aPassBegan(m);
      await ensureRecordsFor(m);

      // Use the mailbox_mapping ID (not the config mappingId) for migration_status
      const configWithCorrectMappingId = {
        ...m.config,
        mappingId: m.mailboxMappingId,
      };

      log.info(`[selfhost] ${m.config.mappingId}: running domains...`);

      // One `run` row per pass so /status and the run history reflect what
      // actually executed. Opened before the pass so a crash leaves a `running`
      // row rather than no trace. Bookkeeping is best-effort throughout: it must
      // never abort the sync it describes.
      const tenantId = configWithCorrectMappingId.tenantId as TenantId;
      const mappingId = configWithCorrectMappingId.mappingId as MappingId;
      let runId: string | null = null;
      try {
        runId = await withTenant(persistenceBackend.driver, tenantId, async (tdb) =>
          new RunStore(tdb).startRun({ tenantId, mappingId, kind: 'incremental', trigger: 'schedule' }),
        );
      } catch (err) {
        log.error(`[selfhost] ${m.config.mappingId}: failed to open run row:`, err instanceof Error ? err.message : err);
      }

      // Each data type's phase for this pass, from the one reader every gate
      // asks (0128 T5), read now rather than at startup — a mapping can reach
      // cutover between two firings, and each data type of ONE pass has to
      // know which side of its own cutover it is on (0117 D4). Until a data
      // type can have a phase of its own, every one has the migration's; a
      // migration deleted since the gate above keeps the status it read.
      //
      // Read once for the pass's schedule: whether each data type still runs,
      // so the pass moves on past one that no longer does while the others
      // do, as the managed pass does. Whether its source still decides what
      // exists is NOT taken from this reading (2026-10-05): a firing can run
      // for days, and a data type that started after the owner pressed
      // execute was handed the answer from before it. `runAllDomains` asks
      // the same reader (`phasesNow`) when each data type starts, and its pass
      // asks it again before concluding anything.
      const phasesNow = () =>
        withTenant(persistenceBackend.driver, tenantId, (tdb) => readPassPhases(tdb, tenantId, mappingId, othersInto));
      const phases = await phasesNow();
      const phaseOf = phases?.phaseOf ?? phasesOfTheMigration(currentStatus);
      // AND ASKED AGAIN WHILE THE PASS RUNS (2026-09-29), because a firing on
      // a first copy can run for days and the reading above is as old as it
      // is: before each data type, and from inside each data type's pass at
      // most once every PASS_REREAD_EVERY_MS. Read afresh each time, from the
      // same reader, and decided by the same function the managed pass
      // decides by (`stepFrom`), so a Finish, a pause set by hand or a data
      // type its owner stopped stops the copy after what is in flight, not
      // at the end of the firing. No organisation is read: the appliance's
      // one organisation is always open (`organisation-open.ts`).
      // Whether everything had arrived as this pass began (0154 T7): only a
      // pass that finds it newly so says it. A read that fails says nothing,
      // and the pass goes on.
      const arrivedBefore = firstCopySaid
        ? undefined
        : await everythingArrived().then(
            (f) => f.complete,
            (err) => {
              log.warn(`[first-copy] could not read the first copy: ${err instanceof Error ? err.message : String(err)}`);
              return undefined;
            },
          );
      const results = await runAllDomains(
        configWithCorrectMappingId,
        statusStore,
        phaseOf,
        phasesNow,
        ledgerOptions,
        (domain) => pathRunsNow(phaseOf(domain)),
        (domain) => phasesNow().then((current) => stopReasonOf(stepFrom(current, domain))),
        !askedFor.delete(m.config.mappingId),
      );
      const created = results.reduce((n, r) => n + r.created, 0);
      // Disabled domains report placeholder zeros so status pollers see every
      // domain -- but they did not RUN, and every did-this-pass-fail decision
      // below divides by the domains that did. With them counted, a mapping
      // with any disabled domain (i.e. every real mapping) could never reach
      // "all failed": the run row said `succeeded` over a total failure and
      // the 0030 outage email could never fire. One variable feeds all three
      // consumers so they cannot drift apart again.
      const ran = results.filter((r) => !r.disabled);
      const failures = ran.filter((r) => r.error);

      if (runId) {
        const id = runId;
        try {
          await withTenant(persistenceBackend.driver, tenantId, async (tdb) => {
            const runs = new RunStore(tdb);
            for (const r of ran) {
              // Failures carry the real message verbatim (hard rule 9).
              // Disabled domains are skipped: "0 created" lines for domains
              // this mapping does not have are noise wearing an info level.
              if (r.error) {
                await runs.logEvent(tenantId, id, 'error', `${r.domain} sync failed: ${r.error}`, { domain: r.domain });
              } else {
                // A data type stopped while it copied says so, and why, beside
                // what it did copy: its counts alone would read as a finish.
                await runs.logEvent(tenantId, id, 'info',
                  `${r.domain}: ${passCounts(r)}` +
                    (r.haltedBecause ? ` — stopped while copying: ${HALT_IN_WORDS[r.haltedBecause]}` : ''),
                  { domain: r.domain, created: r.created, updated: r.updated, adopted: r.adopted, skipped: r.skipped });
              }
            }
            await runs.finishRun(id, failures.length > 0 && failures.length === ran.length ? 'failed' : 'succeeded', {
              itemsProcessed: ran.reduce((n, r) => n + itemsHandled(r), 0),
              errors: failures.length,
            });
          });
        } catch (err) {
          log.error(`[selfhost] ${m.config.mappingId}: failed to close run row:`, err instanceof Error ? err.message : err);
        }
      }

      // "pass complete (0 created)" was ALL this said, on a pass whose email
      // domain had just failed outright — real output, Windows, 2026-08-09:
      //
      //   [Worker] email sync failed: JMAP target password/token not found ...
      //   [selfhost] ...: pass complete (0 created)
      //
      // Read on its own, the second line says the pass finished and there was
      // nothing to copy. The run row and /status both had it right; the log,
      // which is the artefact an operator actually pastes back, did not. Hard
      // rule 9: the failure has to survive in the place people read.
      log.info(
        `[selfhost] ${m.config.mappingId}: pass complete (${created} created` +
          (failures.length > 0
            ? `, ${failures.length} domain(s) FAILED: ${failures.map((r) => r.domain).join(', ')}`
            : '') +
          ')',
      );

      // A pass in which EVERY domain failed is the mapping failing, and the
      // same definition the run row uses — a partly failed pass is per-item
      // trouble that the queues already report to a person. The gate makes
      // this one email per outage rather than one per minute (0030 T2).
      const allFailed = ran.length > 0 && ran.every((r) => r.error);
      await tell(
        failureStreak.record(
          mappingRef(m.config),
          allFailed ? 'failed' : 'ok',
          results.find((r) => r.error)?.error,
        ),
      );

      if (arrivedBefore === false && !firstCopySaid) {
        const said = await everythingArrived()
          .then((after) => (after.complete ? whatArrived() : undefined))
          .catch((err: unknown) => {
            log.warn(`[first-copy] could not read the first copy: ${err instanceof Error ? err.message : String(err)}`);
            return undefined;
          });
        if (said && !firstCopySaid) {
          firstCopySaid = true;
          await tell({ kind: 'first_copy_complete', ...said });
        }
      }
    } catch (err) {
      // Surface, never swallow (hard rule 9). The scheduler keeps running.
      //
      // The LOG stays English always, deliberately: it is evidence, it gets
      // grepped, and it gets pasted into an issue by somebody who may not read
      // Dutch. The NOTIFICATION is prose the owner reads, so a credential
      // refusal — which is ours, not a provider's diagnostic — is sent in the
      // configured language (workplan 0083). Anything else stays verbatim,
      // because `lastError` is a finding and the difference between a 507, a
      // 403 and a parse error is the whole of its value.
      log.error(`[selfhost] ${m.config.mappingId}: pass failed:`, err instanceof Error ? err.message : err);
      // A pass that threw outright never produced results, and is as failed
      // as a pass can be.
      await tell(
        failureStreak.record(
          mappingRef(m.config),
          'failed',
          isCredentialRefusal(err)
            ? refusalText(err.refusal, notifyLocale)
            : err instanceof Error
              ? err.message
              : String(err),
        ),
      );
    }
  };

  /**
   * THIS MIGRATION'S DATA TYPES, AS ROWS (workplan 0128 T5, slice 2a).
   *
   * The appliance's data types lived only in its configuration file, so it had
   * no scope rows, and so no path rows either: nothing for a data type's own
   * phase to be kept in once a cutover is per data type. At every start-up it
   * now writes a scope row for every data type the file names, `included` as
   * the file has it (a switched-off one names itself but is not a path), and
   * gives every path of a migration that has started its lifecycle row, from
   * the migration's status, by the rule ledger migration 0065 applied to
   * managed (`pathsFromTheMapping`). A row that exists is left alone: the doors
   * move rows.
   *
   * Never worth taking the appliance down for, and never swallowed (rule 9):
   * until something reads these rows for a gate, a data type without one reads
   * as the migration, which is what every gate asked before.
   */
  const recordPathsFor = async (m: LoadedMapping) => {
    const tenantId = m.config.tenantId as string;
    try {
      const scope = domainsFromConfig({ ...m.config, mappingId: m.mailboxMappingId }).map((d) => ({
        domain: d.name,
        included: d.enabled,
      }));
      const written = await withTenant(persistenceBackend.driver, tenantId, async (tdb) => {
        await recordScope(tdb, tenantId, m.mailboxMappingId, scope);
        return pathsFromTheMapping(tdb, tenantId, m.mailboxMappingId);
      });
      if (written.length > 0) {
        log.info(`[selfhost] ${m.config.mappingId}: recorded the phase of ${written.join(', ')}`);
      }
    } catch (err) {
      log.warn(
        `[selfhost] ${m.config.mappingId}: could not record its data types: ` +
          `${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  // Schedule a mapping's recurring sync (idempotent — guards the `scheduled` set so an
  // operator confirming twice never double-schedules).
  const scheduleMapping = (m: LoadedMapping) => {
    if (scheduled.has(m.config.mappingId)) return;
    const cron = m.config.schedule?.cron ?? DEFAULT_SCHEDULE;
    const handle = scheduler.schedule(m.config.mappingId, cron, runMapping(m));
    handles.push(handle);
    scheduled.set(m.config.mappingId, handle);
    log.info(`[selfhost] scheduled ${m.config.mappingId} (${cron})`);
  };

  // The table of address changes every tenant starts with (0168 §7; the
  // review's findings 5 and 7): the file's, or, through the page, the first
  // tenant's that holds a row, once the rows a removed file set are gone. One
  // table however many tenants the directory names, so every migration
  // applies the same changes and the page shows the table they apply.
  const addressStart = await addressTableAtStart(
    persistenceBackend.driver,
    [...new Set(mappings.map((m) => m.config.tenantId as string))],
    addressDoor,
  );
  if (addressStart.door === 'page' && addressStart.fileRowsDeleted > 0) {
    log.info(
      `[selfhost] address changes: ${ADDRESS_CHANGES_FILE} is gone, so the ${addressStart.fileRowsDeleted} ` +
        "address change(s) it set were deleted; this appliance's own page writes them from now on",
    );
  }
  // Startup: ensure records, fire read-only discovery in the background, and schedule
  // only mappings that are already 'active'. Paused (draft) mappings wait for the operator
  // to confirm on the page (0013 T7).
  const addressTablesSeeded = new Set<string>();
  for (const m of mappings) {
    await ensureRecordsFor(m);
    // THE RUNS AN EARLIER PROCESS LEFT OPEN (2026-12-23), closed before this
    // one opens any: the appliance is one process, so nothing of an earlier
    // one is still going. Left open, the run history said Running for ever,
    // and *Read everything back* joined a read-back nobody was doing.
    // Bookkeeping, like the run row itself: never worth the start.
    try {
      const left = await withTenant(persistenceBackend.driver, m.config.tenantId, (tdb) =>
        new RunStore(tdb).closeCutOff({
          tenantId: m.config.tenantId as TenantId,
          mappingId: m.mailboxMappingId as MappingId,
        }),
      );
      if (left.length > 0) {
        log.warn(
          `[selfhost] ${m.config.mappingId}: ${left.length} run(s) were still going when the appliance last stopped; ` +
            'their rows are closed as cut off, and the next pass carries on where they stopped',
        );
      }
    } catch (err) {
      log.warn(
        `[selfhost] ${m.config.mappingId}: could not close the runs an earlier start left open: ` +
          `${err instanceof Error ? err.message : String(err)}`,
      );
    }
    // THE SCAN FOR THE LIST OF WHO WRITES THAT AN EARLIER PROCESS LEFT OPEN
    // (workplan 0188): ended on its row for the same reason. Left open, the
    // page said Reading for seventy-five minutes after a restart, and refused
    // a new press for as long.
    try {
      const interrupted = await withTenant(persistenceBackend.driver, m.config.tenantId, (tdb) =>
        endScanLeftOpen(tdb, m.config.tenantId, m.mailboxMappingId, new Date()),
      );
      if (interrupted) {
        log.warn(
          `[selfhost] ${m.config.mappingId}: a scan for the list of who writes was still going when the appliance ` +
            'last stopped; its row says so, and the next one goes on where it stopped',
        );
      }
    } catch (err) {
      log.warn(
        `[selfhost] ${m.config.mappingId}: could not end the scan an earlier start left open: ` +
          `${err instanceof Error ? err.message : String(err)}`,
      );
    }
    // The tenant's table becomes that table once its row exists, and before
    // any of its passes is scheduled (0168 §7).
    if (!addressTablesSeeded.has(m.config.tenantId)) {
      addressTablesSeeded.add(m.config.tenantId);
      const seeded = await seedAddressChanges(persistenceBackend.driver, m.config.tenantId, addressStart);
      if (seeded && seeded.added + seeded.changed + seeded.removed > 0) {
        log.info(
          (addressStart.door === 'file'
            ? `[selfhost] address changes from ${ADDRESS_CHANGES_FILE}: `
            : `[selfhost] address changes of tenant ${m.config.tenantId}, made the same as the others': `) +
            `${seeded.added} added, ${seeded.changed} changed, ${seeded.removed} removed, ${seeded.kept} as they were`,
        );
      }
    }
    // 0125 T2, and before anything is discovered or scheduled: the row has to
    // exist first (this writes to it), and a mapping whose scope or provider
    // changed under a ledger full of items must not reach a pass at all.
    await assertMappingRevision(m);
    await applyRecentOnlyAnchor(m);
    await recordPathsFor(m);

    const configWithCorrectMappingId = { ...m.config, mappingId: m.mailboxMappingId };
    countTheOldAccount(m);

    const status = await mappingStatus(m);

    // 0125 T7: a data type the file switched off is said, not refused. Its
    // status is written now, `stopped` when it has copies, so the page is
    // right from the moment the appliance is up, and each one with copies gets
    // a line. Not for a finished migration: nothing follows the source there,
    // so a line would single out one data type for what is true of all of
    // them, and editing the file afterwards must not rewrite its record.
    if (status !== 'done') {
      try {
        for (const { domain, copies } of await recordSwitchedOff(
          configWithCorrectMappingId,
          statusStore,
        )) {
          log.info(`[selfhost] ${switchedOffLine(m.config.mappingId, domain, copies)}`);
        }
      } catch (err) {
        // Like the lost-ledger check below: never worth taking the appliance
        // down for, and never swallowed either (rule 9). The next pass writes
        // the same state.
        log.warn(
          `[selfhost] ${m.config.mappingId}: could not record its switched-off data types: ` +
            `${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (await passesRunNow(m)) {
      scheduleMapping(m);
      // ADR-0020's on-startup half (0026 T1 item 5): an ACTIVE mapping whose
      // ledger holds zero rows is the lost-ledger shape — active means the
      // owner pressed start, so a sync has (normally) run before. Detection
      // only, said loudly; the doorway is the worker CLI's `reindex` command.
      // A first pass that simply has not finished yet also matches, which is
      // why this warns instead of acting.
      try {
        const rows = await withTenantContext(m.config.tenantId, async (client) => {
          const res = await client.query('SELECT count(*)::int AS n FROM item WHERE mapping_id = $1', [
            m.mailboxMappingId,
          ]);
          return (res.rows[0] as { n?: number } | undefined)?.n ?? 0;
        });
        const warning = lostLedgerWarning(m.config.mappingId, rows);
        if (warning) log.warn(`[selfhost] ${warning}`);
      } catch (err) {
        // The check must never take the appliance down; the failed check is
        // itself said out loud (rule 9), not swallowed into silence.
        log.warn(
          `[selfhost] ${m.config.mappingId}: could not check the ledger for the lost-ledger ` +
            `warning: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } else {
      log.info(`[selfhost] ${m.config.mappingId} is '${status}' — awaiting confirm at /`);
    }
  }

  // 3b2. The orders to start over that go on by themselves (workplan 0190 T5):
  // their migrations are paused, so nothing above scheduled them. Once now, for
  // one that the last stop cut off, and each minute.
  {
    const goOn = () =>
      ordersToStartOver.goOn(mappings, (m) => {
        void scheduler.runOnce(m.config.mappingId, runMapping(m));
      });
    void goOn();
    handles.push(scheduler.schedule('starting-over', '* * * * *', goOn));
  }

  // 3b3. And the orders for old copies that a pass had no time left for
  // (workplan 0058 T32): of the migrations that are scheduled, so running. Once
  // now, for the last stop can have come between two rounds, and each minute.
  {
    const goOn = () =>
      oldCopiesThatGoOn.goOn(
        mappings.filter((m) => scheduled.has(m.config.mappingId)),
        (m) => void scheduler.runOnce(m.config.mappingId, runMapping(m)),
      );
    void goOn();
    handles.push(scheduler.schedule('old-copies', '* * * * *', goOn));
  }

  // 3c. The digest schedule (workplan 0030 T3).
  //
  // Through the same `Scheduler` seam the syncs use (croner here, hard rule
  // 5), so a digest cannot outlive a shutdown any more than a pass can.
  // Morning local time on purpose: a summary that lands at 03:00 is read
  // twelve hours late, and the whole point is reaching somebody before their
  // day starts. Weekly goes out on Monday for the same reason.
  //
  // Nothing is scheduled when notifications are off, rather than scheduling a
  // job that would discover that every morning and do nothing.
  for (const { cadence, cron } of digestSchedule(notifierConfig)) {
    const handle = scheduler.schedule(`digest-${cadence}`, cron, () => sendDigest(cadence));
    handles.push(handle);
    log.info(`[selfhost] ${cadence} digest scheduled (${cron})`);
  }

  // 3d. Drift detection (workplan 0028 T2).
  //
  // The appliance's half of the detector. Every rule is in `@openmig/core` and
  // tested without a database; what is here is the wiring — the token, the
  // store, the notifier and the schedule — exactly as on managed.
  //
  // Coverage comes from the MAPPING FILES here, not the ledger: an appliance's
  // mappings ARE its config, and `resolveCoverage` reads the address out of an
  // IMAP `user` or a Graph `mailbox`. A mapping that states neither is
  // reported as unstated, and the tenant raises nothing that run — announcing
  // a mailbox somebody is already migrating would teach the owner the queue is
  // wrong, which is worse than saying nothing.
  const detectDrift = async (): Promise<void> => {
    // Grouped by tenant: the directory is a tenant-level fact, and the
    // decision belongs to the tenant rather than to any one mapping.
    const byTenant = new Map<string, LoadedMapping[]>();
    for (const m of mappings) {
      const list = byTenant.get(m.config.tenantId) ?? [];
      list.push(m);
      byTenant.set(m.config.tenantId, list);
    }

    for (const [tenantId, tenantMappings] of byTenant) {
      const coverage = resolveCoverage(
        tenantMappings.map((m) => ({ mappingId: m.config.mappingId, source: m.config.source })),
      );
      // The Graph tenant, from whichever mapping has a Graph source. An
      // appliance migrating only IMAP has none, which is a legitimate
      // configuration and not an error.
      const graphSource = tenantMappings
        .map((m) => m.config.source)
        .find((src) => src.type.startsWith('graph-')) as { tenantId?: string } | undefined;

      try {
        const summary = await runNewMailboxDetection({
          tenantId: tenantId as TenantId,
          listDirectory: async () => {
            const available = directoryAvailability(process.env, graphSource?.tenantId);
            if (!available.ok) {
              return { kind: 'not_enumerable', reason: directoryNotEnumerable(available.reason) };
            }
            const tokenProvider = createTokenProvider({
              tokenEndpoint: microsoftTokenEndpoint(graphSource!.tenantId!),
              clientId: available.clientId,
              clientSecret: available.clientSecret,
              tenantId: graphSource!.tenantId!,
              scope: 'https://graph.microsoft.com/.default',
            });
            return listTenantMailboxes(
              async () => (await tokenProvider.getToken()).accessToken,
              detectorHttpClient,
              { applicationPermissions: true },
            );
          },
          coveredAddresses: async () => coverage.addresses,
          coverageIncomplete: async () =>
            coverage.unstated.length > 0 ? coverageIncompleteReason(coverage.unstated) : undefined,
          dismissedAddresses: async () =>
            (await new PgDecisionStore(db).list(tenantId as TenantId, { status: 'dismissed' }))
              .filter((d) => d.category === 'new_mailbox')
              .map((d) => d.subjectKey)
              .filter((k): k is string => Boolean(k)),
          raise: async (input) => {
            const { created, decision } = await new PgDecisionStore(db).raise(input);
            return { created, id: decision.id };
          },

          // The tenant's standing answer, if it expressed one (0028 T5).
          presetAction: () =>
            new PgPolicyPresetStore(db).get(tenantId as TenantId, 'new_mailbox'),
          autoResolve: async (decisionId, input) => {
            await new PgDecisionStore(db).autoResolve(tenantId as TenantId, decisionId, {
              closedBy: 'policy_preset',
              preset: { category: 'new_mailbox', action: 'auto' },
              subject: input.subjectKey,
            });
          },
          // `tell` already logs a failed send loudly without rethrowing, which
          // is rule 4: the decision is in the queue whatever the email did.
          onRaised: async (input) =>
            tell({ kind: 'decision_raised', summary: input.summary }),
          warn: (m) => log.warn(m),
          error: (m, err) => log.error(m, err instanceof Error ? err.message : err),
        });
        if (summary.raised > 0 || summary.alreadyPending > 0) {
          log.info(
            `[detect] ${tenantId}: ${summary.raised} raised, ${summary.alreadyPending} already pending`,
          );
        }
      } catch (err) {
        // A detection pass must never take the appliance down; the failure is
        // said out loud (rule 9) rather than swallowed.
        log.error(
          `[detect] ${tenantId}: the detection pass failed:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  };

  // 07:00 local, an hour before the digest — a mailbox found this morning is
  // in the summary the owner reads rather than waiting a day.
  {
    const handle = scheduler.schedule('drift-detect', '0 7 * * *', detectDrift);
    handles.push(handle);
    log.info('[selfhost] drift detection scheduled (0 7 * * *)');
  }

  // 3d-bis. Ledger retention (workplan 0082 T2).
  //
  // The appliance gets this for the same reason managed does, and hard rule 5
  // is the reason it is not managed-only: `run_event` is one row per log line
  // of every pass, forever, and an appliance on a Pi with an SD card is the
  // machine that can least afford a table that only grows. The rules are in
  // `@openmig/ledger`; this is the schedule.
  //
  // 03:17, well away from the digest and the discovery passes — nothing waits
  // on retention, so it runs when nothing else wants the disk.
  {
    const pruneLogs = async (): Promise<void> => {
      try {
        const now = new Date();
        const days = retentionDaysFromEnv(process.env.LEDGER_RETENTION_DAYS);
        const result = await pruneRunEvents(db, now, { olderThanDays: days });
        if (result.deleted > 0 || result.moreRemaining) {
          log.info(
            `[retention] deleted ${result.deleted} run events older than ` +
              `${result.cutoff.toISOString()}${result.moreRemaining ? '; more still eligible, the next pass continues' : ''}`,
          );
        }

        // `nothing-is-billed`, stated rather than defaulted (0121 T5). The
        // appliance issues no invoices and has no invoice table to ask, so no
        // run row is holding up a bill and the window alone governs. The
        // managed job passes a date instead, per tenant. Saying which world
        // this is cannot be skipped: the argument is required precisely so the
        // appliance — the machine that can least afford a table that only
        // grows — cannot silently inherit "prune nothing".
        const runDays = runRetentionDaysFromEnv(process.env.LEDGER_RUN_RETENTION_DAYS);
        const runs = await pruneRuns(db, now, {
          olderThanDays: runDays,
          safeUpTo: 'nothing-is-billed',
        });
        if (runs.deleted > 0 || runs.moreRemaining) {
          log.info(
            `[retention] deleted ${runs.deleted} runs older than ` +
              `${runs.cutoff.toISOString()}${runs.moreRemaining ? '; more still eligible, the next pass continues' : ''}`,
          );
        }

        // The lists of who writes to a mailbox (workplan 0188 §10 D7): gone 90
        // days after the mailbox's mail migration finished.
        const lists = await pruneCorrespondentLists(db, now);
        if (lists.deleted > 0) {
          log.info(`[retention] deleted ${lists.deleted} list(s) of who writes, whose mail migration finished before ${lists.cutoff.toISOString()}`);
        }

        // The application's own errors and warnings (0129 T3): one month, the
        // owner's number, the same on both editions.
        const events = await pruneAppEvents(db, now);
        if (events.deleted > 0 || events.moreRemaining) {
          log.info(
            `[retention] deleted ${events.deleted} application events older than ` +
              `${events.cutoff.toISOString()}${events.moreRemaining ? '; more still eligible, the next pass continues' : ''}`,
          );
        }
      } catch (err) {
        // Housekeeping must never take the appliance down, and must never fail
        // quietly either (rule 9) — a pruner nobody knows has stopped is how a
        // disk fills up.
        log.error('[retention] the prune pass failed:', err instanceof Error ? err.message : err);
      }
    };
    const handle = scheduler.schedule('retention', '17 3 * * *', pruneLogs);
    handles.push(handle);
    log.info('[selfhost] ledger retention scheduled (17 3 * * *)');
  }

  // 3e. Shared-address discovery (workplan 0027 T1).
  //
  // The appliance's half. Same shape as 3d and the same division of labour:
  // every rule is in `@openmig/core`, what is here is the token, the store and
  // the schedule.
  //
  // An appliance with only IMAP mappings IS visited, and gets `listImapGroups()`
  // — which always answers "I cannot look", with the reason. That path used to
  // `continue` past such a tenant, which meant an IMAP-only operator saw
  // nothing about shared addresses in the log at all: no rows, no warning, no
  // reason. Silence and "you have none" are the same output, which is the
  // failure hard rule 9 exists to prevent, and it is why the drift detector
  // warns every run rather than once. Running the pass with a refusing reader
  // produces exactly that warning through `runGroupDiscovery`'s own blind-spot
  // rule, and writes nothing.
  const discoverGroups = async (): Promise<void> => {
    // Grouped by tenant, like drift detection: the directory is a
    // tenant-level fact.
    const byTenant = new Map<string, LoadedMapping[]>();
    for (const m of mappings) {
      const list = byTenant.get(m.config.tenantId) ?? [];
      list.push(m);
      byTenant.set(m.config.tenantId, list);
    }

    for (const [tenantId, tenantMappings] of byTenant) {
      const graphSource = tenantMappings
        .map((m) => m.config.source)
        .find((src) => src.type.startsWith('graph-')) as { tenantId?: string } | undefined;

      if (!graphSource?.tenantId) {
        // No directory to ask. Say so — every run — rather than skipping.
        await runGroupDiscovery({
          tenantId: tenantId as TenantId,
          sourceConnectionId: '',
          listGroups: async () => listImapGroups(),
          record: async () => {
            throw new Error('unreachable: a refusing reader yields no groups to record');
          },
          warn: (m) => log.warn(m),
          error: (m, err) => log.error(m, err instanceof Error ? err.message : err),
        });
        continue;
      }

      // `group_def.source_connection_id` is NOT NULL and references
      // `connection`. The appliance's mappings are files, so the row is
      // derived deterministically from the Graph tenant — the same id every
      // run, which is what makes the group upsert converge (rule 1).
      const sourceConnectionId = uuidFromString(
        `${tenantId}:source:graph:${graphSource.tenantId}`,
      );
      try {
        await withTenantContext(tenantId, async (client) => {
          await client.query(
            `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
             VALUES ($1, $2, 'source', 'o365', 'Source Microsoft 365', $3, 'connected')
             ON CONFLICT (id) DO NOTHING`,
            [sourceConnectionId, tenantId, JSON.stringify({ tenantId: graphSource.tenantId })],
          );
        });

        const summary = await runGroupDiscovery({
          tenantId: tenantId as TenantId,
          sourceConnectionId,
          listGroups: async () => {
            const available = directoryAvailability(process.env, graphSource.tenantId);
            if (!available.ok) {
              return { kind: 'not_enumerable', reason: groupsNotEnumerable(available.reason) };
            }
            const tokenProvider = createTokenProvider({
              tokenEndpoint: microsoftTokenEndpoint(graphSource.tenantId!),
              clientId: available.clientId,
              clientSecret: available.clientSecret,
              tenantId: graphSource.tenantId!,
              scope: 'https://graph.microsoft.com/.default',
            });
            return listMailEnabledGroups(
              async () => (await tokenProvider.getToken()).accessToken,
              detectorHttpClient,
              { applicationPermissions: true },
            );
          },
          record: async (input) => {
            const { created, row } = await new PgGroupDefStore(db).upsert(tenantId as TenantId, input);
            return { created, pattern: row.pattern };
          },
          // The S-or-D question, for an address the source did not classify
          // (workplan 0028 T3). `shared_address_pattern` is the second
          // category the decision queue was scoped to carry.
          raise: async (input) => {
            const { created, decision } = await new PgDecisionStore(db).raise(input);
            return { created, id: decision.id };
          },
          // `tell` already logs a failed send loudly without rethrowing.
          onRaised: async (input) => tell({ kind: 'decision_raised', summary: input.summary }),
          warn: (m) => log.warn(m),
          error: (m, err) => log.error(m, err instanceof Error ? err.message : err),
        });

        if (summary.discovered > 0 || summary.unclassified > 0) {
          log.info(
            `[groups] ${tenantId}: ${summary.discovered} discovered, ${summary.known} known, ` +
              `${summary.unclassified} still to classify`,
          );
        }
      } catch (err) {
        // A discovery pass must never take the appliance down; the failure is
        // said out loud (rule 9) rather than swallowed.
        log.error(
          `[groups] ${tenantId}: the discovery pass failed:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  };

  // 06:30 local, before both the drift detector and the digest — a shared
  // address found this morning is in the summary the owner reads.
  {
    const handle = scheduler.schedule('group-discovery', '30 6 * * *', discoverGroups);
    handles.push(handle);
    log.info('[selfhost] shared-address discovery scheduled (30 6 * * *)');
  }

  // 4. Local status/health + confirm server.
  /** The migrations whose read-back is going in this process: the appliance's one-at-a-time (2026-12-23). */
  const readBacksGoing = new Set<string>();
  /**
   * The verification run (workplan 0017 T2): state machine in verify-run.ts,
   * scan here — it is the entrypoint that knows the mappings and the ledger.
   */
  const verifyRunner = createVerifyRunner(async () => {
    const reports: Record<string, VerificationResult> = {};
    for (const m of mappings) {
      // Its copies are being removed, so each of them would be missing (workplan 0190 T6).
      if (await startsOver(m)) continue;
      // The data types its owner stopped are skipped, and say so (0128 T4, D6).
      const tenantId = m.config.tenantId as string;
      const phases = await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
        readPathPhases(tdb, tenantId, m.mailboxMappingId),
      );
      const stopped = new Set(DISCOVERY_DOMAINS.filter((d) => phases?.phaseOf(d).stopped === true));
      reports[m.config.mappingId] = await verifyMapping(
        { ...m.config, mappingId: m.mailboxMappingId } as typeof m.config,
        ledgerOptions,
        stopped,
      );
    }
    // The §20 gate is the slow one — minutes against a real target — and the
    // owner who started it has long since closed the tab. Told once per run,
    // per mapping, on the transition to a finished report (0030 T2). Only a
    // PASS counts as passed: WARN is not a green light, and saying so in the
    // one email somebody reads about it would be the worst place to blur it.
    for (const [mappingId, report] of Object.entries(reports)) {
      // `reports` is keyed by the CONFIG's mappingId (the loop above), so the
      // mapping this key belongs to is the one whose config carries it — and
      // that config is where the label lives.
      const m = mappings.find((x) => x.config.mappingId === mappingId);
      await tell({
        kind: 'verification_finished',
        mapping: m ? mappingRef(m.config) : { id: mappingId },
        passed: report.overallStatus === 'PASS',
      });
    }
    return reports;
  });

  // The names it answers to (host-allowlist.ts), read once, as the bind is.
  const allowedHosts = hostAllowlistFrom(options.allowedHosts ?? process.env.SELFHOST_ALLOWED_HOSTS);
  // Node ignores a listener's return value, and this handler wraps its whole
  // body in try/catch and answers on every path — there is no promise left to
  // float. Rewriting it as a sync wrapper would change nothing but the shape.
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  const server = createServer(async (req, res) => {
    // What a browser may do with what it is sent (workplan 0158 T3): the
    // managed image's policy without a sign-in host, and three headers beside
    // it, on every answer, refusals included (`what-a-browser-may-do.ts`).
    // First, so no route can answer without them.
    setBrowserHeaders(res);
    try {
      // A page cannot make itself this appliance's own site (DNS rebinding):
      // the appliance answers only to its IP addresses, localhost and the names
      // its owner listed (host-allowlist.ts). First, and for reads as well,
      // because reading is what such a page is after.
      if (!answersTo(req.headers.host, allowedHosts)) {
        const name = namedHost(req.headers.host ?? '');
        log.warn(
          `[selfhost] refused a ${req.method} to ${(req.url ?? '').split('?')[0]}: it asked for the name ` +
            `"${name}", which this appliance does not answer to (SELFHOST_ALLOWED_HOSTS).`,
        );
        return writeRefusal(res, 421, {
          error: 'host_not_allowed',
          message:
            `Refused: this appliance does not answer to the name "${name}". Reach it by its IP address or ` +
            'localhost, or add the name to SELFHOST_ALLOWED_HOSTS (comma-separated) and restart it.',
        });
      }

      // A page on another site cannot press this appliance's buttons: a write a
      // browser marks cross-site is refused before any route sees it
      // (cross-site.ts). A script or curl sends no such mark.
      if (isCrossSiteWrite(req.method, req.headers['sec-fetch-site'])) {
        log.warn(
          `[selfhost] refused a ${req.method} to ${(req.url ?? '').split('?')[0]}: a page on another ` +
            'website sent it through a browser on this machine.',
        );
        return writeRefusal(res, 403, {
          error: 'cross_site_write',
          message:
            "Refused: this request was sent by a page on another website. Use the appliance's own screens, at " +
            'its own address. A script or curl is not affected.',
        });
      }

      // An address nobody can read names nothing, whichever route it was for
      // (`request-path.ts`).
      const unreadable = unreadableAddress(req.url);
      if (unreadable !== null) return writeRefusal(res, 400, unreadable);

      // The operating UI (ADR-0026), under /ui so it cannot collide with the
      // JSON routes below — several of which share a name with one of its
      // screens. Returns false for anything outside the mount, so this can
      // never shadow an endpoint by accident.
      if (await serveUi(req, res, { rootDir: uiDir })) return;

      // The appliance's landing page is the React confirm screen (ADR-0026),
      // until every migration has been started; then it is the person's page
      // (`landing.ts`, 0153 T8).
      //
      // This used to render `confirm-page.ts` — 135 lines of hand-rolled HTML
      // that were the appliance's only UI. Folding it into the React app is the
      // last piece of that ADR: the counts table and the scope manifest existed
      // TWICE, in two languages, and had already drifted. One redirect is what
      // is left of it.
      if (req.method === 'GET' && (req.url === '/' || req.url === '')) {
        res.writeHead(302, { location: `${UI_MOUNT}${await landing()}` });
        res.end();
        return;
      }
      if (req.method === 'GET' && req.url === '/healthz') {
        return sendJson(res, 200, { status: 'ok' });
      }
      // What build is this? Same trust posture as /healthz: localhost-bound
      // by default, and the body is a version + commit, nothing else.
      if (req.method === 'GET' && req.url === '/version') {
        return sendJson(res, 200, buildIdentity());
      }
      // WHILE A MIGRATION STARTS OVER (workplan 0190 T6) nothing else changes it or starts work on it, as on the managed API. Asked here, once, of
      // whatever is sent to one migration, before any door below reads it. So a door that is added there has it too.
      const sentTo = req.method === 'GET' || req.method === 'HEAD' ? null : /^\/(mappings|correspondents)\/([^/?]+)(\/[^?]*)?(?:\?|$)/.exec(req.url ?? '');
      if (sentTo && !(sentTo[1] === 'mappings' ? OPEN_WHILE_STARTING_OVER.includes(sentTo[3] ?? '') : sentTo[3] !== '/scan')) {
        const m = mappings.find((x) => x.config.mappingId === decodeURIComponent(sentTo[2]!));
        if (m && (await startsOver(m))) {
          await drain(req);
          return writeRefusal(res, 409, START_OVER_STANDS);
        }
      }
      // An answer a page could not read, told by the page once (workplan 0145,
      // the owner's "Log it"). Kept as managed keeps it
      // (`apps/api/src/routes/unreadable-answers.ts`): on the log page under the
      // reference the page showed, with the detail on one line of this output.
      // Behind the cross-site refusal above, like every write here.
      if (req.method === 'POST' && req.url === '/unreadable-answers') {
        const report = parseUnreadableAnswer(await readJson(req).catch(unlessRefused(undefined)));
        if (!report) {
          return writeRefusal(res, 400, {
            error: 'invalid_report',
            message: 'A report of an unreadable answer needs the reference the page showed: eight hex characters.',
          });
        }
        log.error(unreadableAnswerLogLine(report, buildIdentity()));
        // Not awaited: `recordAppEvent` never throws, and the page does not wait.
        void recordAppEvent({ level: 'error', event: UNREADABLE_ANSWER_EVENT, reference: report.reference });
        res.writeHead(204);
        res.end();
        return;
      }
      // Prometheus scrape target (§18 names Grafana/LGTM; §19 wants per-tenant
      // dashboards). Plain text, not JSON, and deliberately unauthenticated in
      // the same way /healthz is: the appliance binds to localhost by default
      // (SELFHOST_BIND), and the body carries counts and durations only — no
      // addresses, no folder names (§17).
      if (req.method === 'GET' && req.url === '/metrics') {
        res.writeHead(200, { 'content-type': METRICS_CONTENT_TYPE });
        res.end(renderMetrics());
        return;
      }
      if (req.method === 'GET' && req.url === '/scope-manifest') {
        return sendJson(res, 200, SCOPE_MANIFEST);
      }
      if (req.method === 'GET' && req.url === '/status') {
        const inputs: MappingStatusInput[] = [];
        for (const m of mappings) {
          const statuses = await statusStore.getStatus(
            m.config.tenantId as TenantId,
            m.mailboxMappingId as MappingId,
          );
          // Counted here rather than left to /failures, because /status is what
          // anyone watching a migration actually polls. A run with items stuck
          // in the queue must not look identical to one with none.
          const failures = await ledger.listFailures(
            m.config.tenantId as TenantId,
            m.mailboxMappingId as MappingId,
          );
          // What each domain LEFT AS IT WAS (0124 T2), for the same reason the
          // failures are counted here: a migration that adopted four hundred
          // contacts reported four hundred fewer of everything else, and had no
          // word for the difference.
          const adopted = await ledger.countAdoptedByDomain(
            m.config.tenantId as TenantId,
            m.mailboxMappingId as MappingId,
          );
          // What discovery found of each data type (0154 T2): the *about* in
          // "18,234 of ~19,000", from the counts `/discovery` serves.
          const found = foundByDomain(
            await discoveryStore.getDiscovery(m.config.tenantId as TenantId, m.mailboxMappingId as MappingId),
          );
          // Each data type's stop and ending as the pages offer them (0128 T4,
          // slice 3c; T5, slice 7b), by the rules the doors themselves decide by.
          const tenantId = m.config.tenantId as string;
          const { facts, graceEnds } = await withTenant(persistenceBackend.driver, tenantId, async (tdb) => ({
            facts: await readPathStopFacts(tdb, tenantId, m.mailboxMappingId),
            // When each grace period ended, for the Finish page (0128 D7, T5 slice 7c).
            graceEnds: await readGraceEnds(tdb, tenantId, m.mailboxMappingId),
          }));
          inputs.push({
            mappingId: m.config.mappingId,
            migrationStatus: await mappingStatus(m),
            sourceType: m.config.source.type,
            // Where it goes, and what its file calls it: the person's page draws
            // each migration's line from this row (0153 T8).
            targetType: m.config.target.type,
            ...(m.config.name?.trim() ? { name: m.config.name.trim() } : {}),
            statuses,
            failures,
            adopted,
            found,
            ...(facts === undefined ? {} : { stops: pathStopChoices(facts), endings: pathEndingChoices(facts, graceEnds) }),
            // The last 90 days, as managed reads them (workplan 0170 §5.4).
            window: await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
              readWindowView(
                new PgCursorStore(tdb),
                m.config.tenantId as TenantId,
                m.mailboxMappingId as MappingId,
                m.config.recentOnly,
              ),
            ),
            // Whether a read-back finished, for the step list (workplan 0189 T1).
            readBack: await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
              hasBeenReadBack(tdb, m.config.tenantId as TenantId, m.mailboxMappingId as MappingId),
            ),
            startingOver: await withTenant(persistenceBackend.driver, tenantId, (tdb) => startingOverStep(tdb, tenantId, m.mailboxMappingId)),
            waitsForAnother: await withTenant(persistenceBackend.driver, tenantId, (tdb) => waitsForAnother(tdb, tenantId, m.mailboxMappingId, othersInto)),
          });
        }
        // The channel's state travels with the status an owner already polls.
        // Before this it existed only as a `log.info` at boot, which meant a
        // quiet inbox and a switched-off channel were indistinguishable to
        // anyone not reading container logs (0043 T3). The reason is the
        // channel's own words — `readNotifierConfig` distinguishes nothing-set
        // from half-set and names the missing variables, which is the whole
        // point of showing it (rule 9).
        return sendJson(
          res,
          200,
          buildStatusReport(inputs, {
            enabled: notifierConfig.enabled,
            ...(notifierConfig.enabled ? {} : { reason: notifierConfig.reason }),
          }),
        );
      }
      // The people being moved (ADR-0050, amended 2026-09-28; workplan 0153
      // T2). The appliance moves one person and keeps no table for them: it
      // answers the managed API's shapes with one implicit person, whose
      // migrations are every one its config directory holds, in the order it
      // lists them. `/people` and not `/moves`: `/moves` below is the queue of
      // items a source put somewhere else.
      // The table of address changes (ADR-0055; workplan 0168 T2): the same
      // shapes as `/api/address-changes`, through this appliance's door.
      if (
        await handleAddressChanges(req, res, {
          driver: persistenceBackend.driver,
          door: addressDoor,
          tenantIds: () => [...new Set(mappings.map((m) => m.config.tenantId as string))],
          sendJson,
          readJson,
          drain,
        })
      ) {
        return;
      }
      // The list of who writes to a mailbox (ADR-0056; workplan 0188
      // T5): the same shapes as `/api/correspondents`, for every mailbox set up
      // here, off unless `OWNPACE_WHO_WRITES=true`. Its scan runs on this
      // appliance's scheduler under an id of its own, never a pass's.
      if (
        await handleCorrespondents(req, res, {
          driver: persistenceBackend.driver,
          mappings: () => mappings,
          openSource: async (m) => {
            const deps = await buildDeps({ ...m.config, mappingId: m.mailboxMappingId }, ledgerOptions);
            return { source: deps.source, close: () => deps.close() };
          },
          runOnce: (jobId, task) => scheduler.runOnce(jobId, task),
          sendJson,
          readJson,
          drain,
        })
      ) {
        return;
      }
      if (req.method === 'GET' && req.url === '/people') {
        const migrations: PersonMigration[] = [];
        for (const m of mappings) {
          migrations.push({ id: m.config.mappingId, status: await mappingStatus(m) });
        }
        return sendJson(res, 200, implicitPeople(migrations) satisfies PeopleResponse);
      }
      // Its writes, refused with the reason rather than a 404 (hard rule 9):
      // there is nobody else to add, and the one person's migrations are the
      // config directory's files, which a request does not write.
      if (
        (req.method === 'POST' && (req.url === '/people' || /^\/people\/[^/]+\/migrations$/.test(req.url ?? ''))) ||
        (req.method === 'DELETE' && /^\/people\/[^/]+$/.test(req.url ?? ''))
      ) {
        await drain(req);
        return writeRefusal(res, 409, {
          error: ONE_PERSON_HERE,
          message:
            'This appliance moves one person: every migration in its config directory is theirs. ' +
            'There is nobody to add or delete. A migration is added by adding its file.',
        });
      }
      // The §20 verification gate, in its two forms (workplan 0017 T2).
      //
      // The start + poll pair is the contract both editions converge on: the
      // scan takes minutes against every enabled domain's target, and a page
      // must be able to begin it and come back rather than hold a request open.
      // POST starts (idempotently — a second start while running JOINS the run,
      // the same shape as POST .../start's `activated: false`); GET reports one
      // of four states and never triggers anything, so the Verify screen stays
      // a page rather than a trapdoor.
      if (req.method === 'POST' && req.url === '/verify/start') {
        await drain(req);
        // 202 for "began work", 200 for "was already under way" — the body
        // carries the running report either way, so a client polls from here.
        if (await allStartOver()) return writeRefusal(res, 409, START_OVER_STANDS);
        const outcome: VerifyStartResponse = verifyRunner.start();
        return sendJson(res, outcome.started ? 202 : 200, outcome);
      }
      if (req.method === 'GET' && req.url === '/verify/report') {
        // One check is of all of them, so it counts for none once one of them started over.
        const takenBack = (await Promise.all(mappings.map(({ config, mailboxMappingId }) => cursorStore.get(config.tenantId as TenantId, mailboxMappingId as MappingId, CHECKS_TAKEN_BACK_KEY))))
          .flatMap((one) => (one ? [one.value] : []))
          .sort()
          .at(-1);
        return sendJson(res, 200, verifyRunner.current(takenBack) satisfies VerificationRunReport);
      }
      /**
       * THE CONFIRMED LIST, AND THE BUTTON THAT FILLS IT (workplan 0117 T2,
       * D7(a) and D10) — the appliance's half, landed 2026-09-11.
       *
       * Managed has served these since slices 7 and 8; this edition could not,
       * and the reason recorded for a month was wrong (`buildTargetReindexers`
       * takes a `Pool`). What actually blocked it was that the confirmation
       * readers were built over the managed fan-out only. With one fan-out
       * both editions feed (owner option (b)), the appliance's half is its own
       * opener — which it already had — and these three handlers.
       *
       * Every one of them answers `ByMapping`, like `/failures`, `/moves` and
       * `/deletions`: the appliance serves every mapping in its config
       * directory from one flat URL, managed answers for the one its path
       * names, and the single React app reads both with the same code.
       */
      if (req.method === 'POST' && req.url === '/confirm') {
        await drain(req);
        if (await allStartOver()) return writeRefusal(res, 409, START_OVER_STANDS);
        const out: Record<string, { started: boolean; runId?: string }> = {};
        for (const m of mappings) {
          if (await startsOver(m)) {
            out[m.config.mappingId] = { started: false };
            continue;
          }
          const scope = {
            source: persistenceBackend.driver,
            tenantId: m.config.tenantId as TenantId,
            mappingId: m.mailboxMappingId as MappingId,
          };
          // Going in this process, whatever its rows say: a press a moment
          // after another finds no row yet (2026-12-23). Entered before the
          // first wait, so two at once cannot both find it free.
          if (readBacksGoing.has(m.mailboxMappingId)) {
            out[m.config.mappingId] = { started: false };
            continue;
          }
          readBacksGoing.add(m.mailboxMappingId);
          let running: Awaited<ReturnType<typeof runningConfirmation>>;
          try {
            running = await runningConfirmation(scope);
          } catch (err) {
            readBacksGoing.delete(m.mailboxMappingId);
            throw err;
          }
          if (running) {
            readBacksGoing.delete(m.mailboxMappingId);
            // Joined, not stacked — a second pass over the same account would
            // pay for every byte twice to answer a question already being
            // answered.
            out[m.config.mappingId] = { started: false, runId: running.runId };
            continue;
          }
          out[m.config.mappingId] = { started: true };
          // NOT AWAITED, and that is the shape D7(a) asked for: *"a job the
          // person starts and we report on rather than a wait before the list
          // appears."* A pass re-reads every item's bytes off the target, so
          // holding this request open for it is the thing the start-and-poll
          // pair exists to end. The run row it opens is what the page reads.
          void readEverythingBack({
            ...scope,
            open: applianceOpener(
              { ...m.config, mappingId: m.mailboxMappingId } as typeof m.config,
              ledgerOptions,
            ),
            othersInto,
            trigger: 'manual',
          })
            .catch((err: unknown) => {
              // The pass closes its own run row on the way out (0120), so the
              // page will show `failed` with the reason. This line is for the
              // operator reading the appliance's log.
              log.error(
                `[selfhost] ${m.config.mappingId}: confirmation pass failed:`,
                err instanceof Error ? err.message : err,
              );
            })
            .finally(() => readBacksGoing.delete(m.mailboxMappingId));
        }
        return sendJson(res, 202, out);
      }
      /**
       * D10's list: a headline count, every row that is NOT verified, the total
       * stated. The full export is the route below.
       *
       * **This walks the mapping's items**, because the headline is derived
       * rather than stored — slice 1's rule, and the reason a stale word is not
       * in the database. So it is a page somebody opens, not something to poll:
       * a screen watching a pass should poll `/status`, which reads rows, and
       * re-read this when the run lands.
       */
      if (req.method === 'GET' && req.url === '/confirmed-list') {
        const out: Record<string, ConfirmedListQueue> = {};
        for (const m of mappings) {
          out[m.config.mappingId] = await readConfirmedList(
            {
              source: persistenceBackend.driver,
              tenantId: m.config.tenantId as TenantId,
              mappingId: m.mailboxMappingId as MappingId,
              goesOn: () => readBacksGoing.has(m.mailboxMappingId),
            },
            await mappingStatus(m),
          );
        }
        return sendJson(res, 200, out);
      }
      /**
       * The full export — EVERY row, verified ones included, for every mapping.
       *
       * The difference from the list is the point rather than a convenience: a
       * person reconciling against the account they are about to empty needs to
       * search for one file and see the word `verified` beside it, which the
       * screen by design never shows them.
       *
       * Streamed, and the writes are AWAITED for backpressure: this is bounded
       * by nothing, which is what "full" means, and buffering a family-sized
       * account into one string would be the memory failure the paging exists
       * to avoid with an extra step. Through the helper the managed API uses
       * too, which also ends the wait when the client goes away: waiting for
       * `drain` alone, the export never settled and the catch below never
       * logged it (an outside, read-only check of 2026-12-01, RSK-01 F3).
       */
      if (req.method === 'GET' && req.url === '/confirmed-list/export') {
        res.writeHead(200, {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="confirmed.csv"',
        });
        try {
          for (const m of mappings) {
            await streamConfirmedListCsv(
              {
                source: persistenceBackend.driver,
                tenantId: m.config.tenantId as TenantId,
                mappingId: m.mailboxMappingId as MappingId,
              },
              (chunk) => writeWithBackpressure(res, chunk),
            );
          }
          res.end();
        } catch (err) {
          // Bytes are already on the wire, so a JSON error appended to a CSV
          // would be a corrupt file that looks complete. Destroy it instead: a
          // truncated download fails visibly, and this is a document somebody
          // reconciles against.
          log.error('[selfhost] confirmed-list export died mid-stream:', err);
          res.destroy(err instanceof Error ? err : new Error(String(err)));
        }
        return;
      }
      // There is deliberately no synchronous `GET /verify` any more (0019 T6).
      // It survived exactly the one release 0017 T2 promised: PR #200 moved
      // the e2e gate onto the pair above, the first post-merge run was green
      // through it, and nothing in the repo called it since. A route that
      // holds one HTTP request open for a whole target scan is the shape the
      // pair exists to end.
      // The failure queue: what could not be migrated, why, and how many times
      // we tried. This is the INSIGHT half of §11.2's decision queue — the
      // actions are the two POSTs below.
      //
      // Deliberately keyed by natural-key HASH rather than the natural key. A
      // file's natural key is its path, which §17 treats as personal data, and
      // this body may be piped into a ticket or a chat. The hash is all the
      // two actions need.
      if (req.method === 'GET' && req.url === '/failures') {
        const out: Record<string, FailuresQueue> = {};
        for (const m of mappings) {
          const mStatus = await mappingStatus(m);
          const failures = await ledger.listFailures(
            m.config.tenantId as TenantId,
            m.mailboxMappingId as MappingId,
          );
          out[m.config.mappingId] = {
            // A finished migration keeps its history but stops nagging: the queues
            // below are what WAS outstanding when it ended, not work still to do.
            migrationStatus: mStatus,
            ...(mStatus === 'done' ? { reportingClosed: REPORTING_CLOSED } : {}),
            // Split rather than left for the reader to filter: they are
            // different situations. One is still being worked on; the other is
            // waiting on a person and will otherwise never move.
            needsDecision: failures.filter((f) => f.needsDecision),
            retrying: failures.filter((f) => !f.needsDecision),
            howToResolve: FAILURE_GUIDANCE,
            // The source's kind, so the page can choose a remedy by source as
            // well as by category (workplan 0150 D9). Managed reads its
            // connection's kind; both say `dropbox` for Dropbox.
            sourceKind: m.config.source.type,
            // And the destination's (workplan 0160, T2b), by the same rule.
            targetKind: m.config.target.type,
          };
        }
        return sendJson(res, 200, out);
      }
      // The move queue: items the owner relocated on the SOURCE after the
      // migration started, which the target has not followed. The other half of
      // §11.2's decision queue — /failures is "could not be copied", this is
      // "copied, but the source has since put it somewhere else".
      //
      // Nothing here has been acted on. §11.1 leaves topology to the owner, and
      // making the target match would mean removing the copy from where it
      // currently sits — the delete half of a move, which hard rule 2 forbids
      // outright. So the queue is insight plus one decision: leave it.
      //
      // `from`/`to` ARE folder paths, unlike everything keyed by hash above.
      // They have to be: "12 items moved" that cannot say where is not a queue
      // anyone can act on. And a row names its item where the ledger holds a
      // name (`displayName`, and a relocation's `toDisplayName`), for the same
      // reason: a row reading `/ renamed` beside a hash cannot be decided on
      // (found 2026-11-19). §17 keeps paths and names out of METRIC
      // labels, which is a different store with different retention; this is
      // the owner's own queue, the same place `lastError` already goes.
      if (req.method === 'GET' && req.url === '/moves') {
        const out: Record<string, MovesQueue> = {};
        for (const m of mappings) {
          const mStatus = await mappingStatus(m);
          const all = await ledger.listMoves(
            m.config.tenantId as TenantId,
            m.mailboxMappingId as MappingId,
          );
          const oldCopies = await oldCopiesOrderOf(m);
          out[m.config.mappingId] = {
            // A finished migration keeps its history but stops nagging: the queues
            // below are what WAS outstanding when it ended, not work still to do.
            migrationStatus: mStatus,
            ...(mStatus === 'done' ? { reportingClosed: REPORTING_CLOSED } : {}),
            // The data types past their cutover, whose moves the apply route
            // refuses (2026-10-05): the screen offers no Apply for them.
            afterCutover: dataTypesPastCutover(await phasesOf(m)()),
            // Split, as with failures: one still wants a person, the other has
            // already had one.
            open: all.filter((mv) => !mv.acknowledgedAt),
            acknowledged: all.filter((mv) => mv.acknowledgedAt),
            // The last press for all old copies at once, and how far it is (0058 T31).
            ...(oldCopies ? { oldCopies } : {}),
            whatThisMeans: MOVES_MEANING,
            howToResolve: MOVE_GUIDANCE,
          };
        }
        return sendJson(res, 200, out);
      }
      // The deletions queue: items the SOURCE no longer has, which the target
      // still holds. The third arm of §11.2's decision queue — /failures is
      // "could not be copied", /moves is "the source put it somewhere else",
      // this is "the source no longer has it at all".
      //
      // NOTHING HERE HAS BEEN REMOVED BY DEFAULT. §11.1 says deletions are
      // never auto-propagated and hard rule 2 forbids the tool deleting on its
      // own; neither says the owner may not decide, and `apply` below is that
      // decision made explicit, one item at a time, gated on the evidence
      // being positive (never on an absence, however many passes it has
      // repeated). No switch has to be turned on for it (alpha.21).
      //
      // `evidence` is the field to read first, because the two kinds are
      // different in kind and not in degree:
      //
      //   - 'reported' — the source SAID SO. A CalDAV/CardDAV server answers an
      //     incremental poll with the objects it has removed (RFC 6578), and
      //     those arrive confirmed on sight. Nothing about a second pass would
      //     make the server's own 404 truer.
      //   - 'trashed' — the owner PUT IT IN THE BIN, and it is still sitting
      //     there. Also confirmed on sight: we are looking at the item in a
      //     folder whose role is `\Trash`, which is the old system's own record
      //     that the person deleted it. This is the only evidence mail has.
      //   - 'inferred' — we STOPPED SEEING IT. An absence seen once has innocent
      //     explanations — a folder briefly missing from discovery, a throttled
      //     listing, a connector having a bad ten minutes — so the item is
      //     watched until it has vanished from several CONSECUTIVE complete scans
      //     before anyone is asked about it. This is all the file domain has.
      if (req.method === 'GET' && req.url === '/deletions') {
        const out: Record<string, DeletionsQueue> = {};
        for (const m of mappings) {
          const mStatus = await mappingStatus(m);
          const all = await ledger.listDeletions(
            m.config.tenantId as TenantId,
            m.mailboxMappingId as MappingId,
          );
          out[m.config.mappingId] = {
            // A finished migration keeps its history but stops nagging: the queues
            // below are what WAS outstanding when it ended, not work still to do.
            migrationStatus: mStatus,
            ...(mStatus === 'done' ? { reportingClosed: REPORTING_CLOSED } : {}),
            // The data types past their cutover, whose deletions the apply
            // route refuses (2026-10-05): the screen offers no Apply for them.
            afterCutover: dataTypesPastCutover(await phasesOf(m)()),
            confirmed: all.filter((d) => d.confirmed && !d.acknowledgedAt),
            // Not yet worth acting on, shown so the queue is not a black box.
            watching: all.filter((d) => !d.confirmed && !d.acknowledgedAt),
            acknowledged: all.filter((d) => d.acknowledgedAt),
            whatThisMeans: DELETIONS_MEANING,
            howToResolve: DELETION_GUIDANCE,
            // Copies an earlier export policy left (0042 T8 (b)), split as
            // managed splits them.
            earlierExports: earlierExportsQueue(
              await ledger.listEarlierExports(m.config.tenantId as TenantId, m.mailboxMappingId as MappingId),
            ),
          };
        }
        return sendJson(res, 200, out);
      }
      // What shared-address discovery found (workplan 0027 T4). Same shape
      // and same words as managed (ADR-0026): one operating UI.
      //
      // An empty list is NOT "this organisation has no shared addresses" —
      // an IMAP source cannot enumerate groups at all, and a Graph source
      // without application permissions cannot either. The screen's empty
      // state carries that sentence (rule 9); this route just reports rows.
      if (req.method === 'GET' && req.url === '/shared-addresses') {
        const store = new PgGroupDefStore(db);
        const addresses = [];
        for (const t of [...new Set(mappings.map((m) => m.config.tenantId))]) {
          addresses.push(...(await store.list(t as TenantId)));
        }
        return sendJson(res, 200, { addresses });
      }
      // The two §14.2 scans for one mailbox, resolved from what this
      // appliance's mappings actually configure (workplan 0029 T1/T5) — used
      // by the permission report below AND by the sharing queue's rescan
      // (ADR-0032), so the queue can never know more or less than the report.
      //
      // `scope` is the mappings whose sources may be read: ONE migration's,
      // when a migration is what was asked about, and every mapping only for
      // an address asked for directly. Read from every mapping, a Microsoft
      // migration's report listed a Google migration's Drive shares, and its
      // rescan saved them into its own checklist (the owner, 2026-10-03; the
      // managed edition's `migrationInventoryScans` says the same).
      //
      // `mailbox` is whose account it is, where the file says so. Only Graph is
      // asked by it, and says so itself where there is none (the owner,
      // 2027-01-01): a Dropbox has no mailbox, and was refused for that.
      //
      // And only what a migration copies is read, as on managed: nothing else
      // of the account is its business, and nothing else could be shared again.
      const inventoryScansFor = (mailbox: string | undefined, scope: typeof mappings) => {
        const one = scope.length === 1 ? scope[0]! : undefined;
        const copies =
          one && new Set<DiscoveryDomain>(domainsFromConfig(one.config).filter((d) => d.enabled).map((d) => d.name));
        const copied = (kind: DiscoveryDomain): boolean => copies === undefined || copies.has(kind);
        /** What each mapping reads one kind of data from: its own source for it, or the one of the whole file. */
        const sourcesOf = (kind: 'mail' | 'calendar' | 'files') =>
          scope.map((m) => m.config.domains?.[kind]?.source ?? m.config.source);
        /** And whose accounts those are. Of several, the first of these that is among them. */
        const familyOf = (kind: 'mail' | 'calendar' | 'files'): SharingSource => {
          const found = sourcesOf(kind).map(({ type }) => sharingSourceOf(type));
          return (['microsoft', 'microsoftAccount', 'google', 'dropbox', 'box'] as const).find((f) => found.includes(f)) ?? 'other';
        };
        // The Graph tenant, from whichever mapping has a Graph source. An
        // appliance migrating only IMAP has none, which is a legitimate
        // configuration — every category then says so.
        const graphSource = scope
          .flatMap((m) => [m.config.source, m.config.domains?.calendar?.source, m.config.domains?.files?.source])
          .find((src) => src?.type.startsWith('graph-')) as { tenantId?: string } | undefined;
        // A Google Drive mapping (workplan 0029, the Google half): its
        // outbound shares are readable with the scope the pass already uses —
        // same env credential names, no extra consent decision.
        // THE SAME WIDENING THE MANAGED ROUTE GOT, and for the same reason: a
        // `google` account source carries Drive files, and asking only for the
        // legacy type string made its shares a blind spot on this edition too.
        // `carriesGoogleNativeFiles` is the one list, guarded in shared.
        const hasGoogleDriveSource = sourcesOf('files').some(({ type }) => carriesGoogleNativeFiles(type));
        // A Nextcloud/WebDAV files source: its outbound shares are one OCS
        // GET away (0104 T2) — before this, a DAV appliance's sharing was a
        // blind spot wearing a Graph-worded reason.
        const davFilesSource = sourcesOf('files').find((src) => src.type === 'webdav') as
          | { type?: string; url?: string; user?: string; auth?: { passwordFromEnv?: string } }
          | undefined;
        const dropboxSource = sourcesOf('files').find((src): src is DropboxSource => src.type === 'dropbox');
        const available = directoryAvailability(process.env, graphSource?.tenantId);
        const scanOptions = { applicationPermissions: true } as const;
        const driveSharing = driveSharingAvailability(process.env);
        const graphToken = () => {
          const provider = createTokenProvider({
            tokenEndpoint: microsoftTokenEndpoint(graphSource!.tenantId!),
            clientId: (available as { clientId: string }).clientId,
            clientSecret: (available as { clientSecret: string }).clientSecret,
            tenantId: graphSource!.tenantId!,
            scope: 'https://graph.microsoft.com/.default',
          });
          return async () => (await provider.getToken()).accessToken;
        };
        // Each kind of account its own sentence, as on managed.
        // `mailboxDelegations()` names Exchange Online PowerShell cmdlets that
        // will never run against a Gmail account, a Dropbox or an IMAP mailbox.
        const mail = familyOf('mail');
        const delegation = ((): Bilingual => {
          if (!copied('email')) return MAILBOX_ACCESS_OF_NO_MAIL;
          if (mail === 'google') return googleMailboxDelegationNotReadSaid();
          if (mail === 'microsoftAccount') return microsoftAccountMailboxAccessNotRead();
          if (mail !== 'microsoft') return mailboxAccessNotReadForThisSourceSaid();
          const d = mailboxDelegations();
          // Always `not_discoverable`; the narrowing is the type
          // system's, not a runtime possibility.
          return d.kind === 'not_discoverable'
            ? { en: d.reason, nl: d.reasonNl ?? d.reason }
            : { en: 'not inventoried', nl: 'niet gelezen' };
        })();

        const readCalendars = async (): Promise<PermissionListing> => {
          // Whose sharing would it be? Which calendars are copied is one
          // migration's to say, and one that copies none has no sharing to
          // carry over (workplan 0171 T7, as `inventoryScansFrom` on managed).
          if (!copied('calendar')) return notReadListing(CALENDAR_SHARING_OF_NO_CALENDARS);
          const calendars = one?.config.domains?.calendar;
          if (calendars ? calendars.source.type === 'graph-calendar' : graphSource) {
            if (!available.ok) return { kind: 'not_discoverable' as const, reason: available.reason };
            if (mailbox === undefined) return notReadListing(notReadSaid(SHARING_NEEDS_AN_ADDRESS));
            return scanCalendarPermissions(mailbox, graphToken(), detectorHttpClient, scanOptions);
          }
          if (!calendars) return notReadListing(notReadSaid(CALENDAR_SHARING_IS_PER_MIGRATION));
          if (familyOf('calendar') === 'microsoftAccount') return notReadListing(microsoftAccountCalendarSharingNotRead());
          // Google, and every calendar server, by its own word: from the
          // source the calendars are copied from, built as its pass builds it.
          const signedInAs = [mailbox, (calendars.source as { user?: string }).user];
          return scanCalendarSharing(
            () => buildCalendarSourceFromConfig(calendars.source, undefined, { readSharing: true }),
            signedInAs.filter((name) => typeof name === 'string'),
          );
        };

        const readFiles = async (): Promise<PermissionListing> => {
          if (!copied('file')) return notReadListing(FILE_SHARING_OF_NO_FILES);
          if (davFilesSource?.url && davFilesSource.user) {
            const passwordFromEnv = davFilesSource.auth?.passwordFromEnv;
            return scanNextcloudShares({
              webdavUrl: davFilesSource.url,
              username: davFilesSource.user,
              password: passwordFromEnv ? (process.env[passwordFromEnv] ?? '') : '',
              httpClient: detectorHttpClient,
            });
          }
          if (hasGoogleDriveSource) {
            // Same factory and env names as a pass; a refusal (missing
            // variable, bad consent) arrives verbatim as the blind spot.
            try {
              // From the folder it begins at, and with its formats for Google's
              // own documents, which are in the names of their copies.
              const source = buildGoogleDriveSourceFrom(
                one === undefined ? {} : ((one.config.domains?.files?.source ?? one.config.source) as GoogleDriveEndpoint),
                {
                  clientId: process.env.GOOGLE_CLIENT_ID,
                  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
                  refreshToken: process.env.GOOGLE_REFRESH_TOKEN,
                },
                ENV_GOOGLE_CREDENTIAL_NAMES,
              ) as unknown as { listOwnedShareGrants(): Promise<PermissionListing> };
              return await source.listOwnedShareGrants();
            } catch (err) {
              return sharingNotOpened(err, 'Google Drive');
            }
          }
          if (dropboxSource) return dropboxSharing(dropboxSource);
          // A source that is not Microsoft's has no OneDrive or SharePoint, so
          // none of the sentences below is its own.
          const files = familyOf('files');
          if (files === 'microsoftAccount') return notReadListing(microsoftAccountFileSharingNotRead());
          if (files !== 'microsoft') return notReadListing(fileSharingNotReadForThisSourceSaid());
          // The consent decision answers before the credentials do; see
          // `drive-sharing-availability.ts` for why a 403 is the wrong
          // sentence to give somebody here.
          if (!driveSharing.ok)
            return { kind: 'not_discoverable' as const, reason: driveSharing.reason };
          if (!available.ok)
            return { kind: 'not_discoverable' as const, reason: available.reason };
          if (mailbox === undefined) return notReadListing(notReadSaid(SHARING_NEEDS_AN_ADDRESS));
          const token = graphToken();
          const drive = await resolveUserDriveId(
            mailbox,
            token,
            detectorHttpClient,
            scanOptions,
          );
          if (!drive.ok) return { kind: 'not_discoverable' as const, reason: drive.reason };
          return scanDrivePermissions(drive.id, token, detectorHttpClient, scanOptions);
        };

        return {
          delegationReason: delegation.en,
          delegationReasonNl: delegation.nl,
          // And as the Sharing page lists it: one short line for each.
          delegationLine: sharingLinesOf(mail).mailbox,
          ...(copies === undefined ? {} : { copies }),
          scanCalendars: async () =>
            withItsLine(withWhatHelps(await readCalendars(), 'calendar', 'appliance'), sharingLinesOf(familyOf('calendar')).calendars),
          scanDrive: async () =>
            withItsLine(withWhatHelps(await readFiles(), 'drive_item', 'appliance'), sharingLinesOf(familyOf('files')).files),
        };
      };
      /**
       * Whose account a mapping reads, for its sharing: the mailbox it states,
       * or else the name it signs in to its source with. A DAV or a Google
       * source is no mailbox (`resolveCoverage`), and what it holds is shared
       * all the same. Nor is a OneDrive, which states whose it is as `mailbox`.
       * A Graph source that reads /me states neither, and a Dropbox has none.
       */
      const accountOf = (m: (typeof mappings)[number]): string | undefined => {
        const { user, mailbox } = m.config.source as { user?: string; mailbox?: string };
        return (
          resolveCoverage([{ mappingId: m.config.mappingId, source: m.config.source }]).addresses[0] ??
          (user?.trim() || mailbox?.trim() || undefined)
        );
      };
      /** Where a mapping's calendars go, as far as sharing one again depends on it (workplan 0171 T7). */
      const calendarsGoTo = (m: (typeof mappings)[number]): CalendarTarget => {
        const calendars = m.config.domains?.calendar;
        if (!calendars?.enabled) return 'other';
        return calendarTargetOf({ kind: calendars.target.type, config: calendars.target as unknown as Record<string, unknown> });
      };
      /** One request to the target, to share something there. */
      const shareHttpClient: HttpClient = {
        async request({ url, method, headers, body }) {
          const r = await fetch(url, {
            method,
            ...(headers ? { headers } : {}),
            ...(typeof body === 'string' ? { body } : {}),
          });
          // The one header a share call reads: when to ask again, on the
          // target's limit (`ShareLimit`, workplan 0104).
          const retryAfter = r.headers.get('retry-after');
          const kept: Record<string, string> = retryAfter === null ? {} : { 'retry-after': retryAfter };
          return { status: r.status, body: await r.text(), headers: kept };
        },
      };
      /**
       * What a mapping's target can share, by kind of thing, as managed's
       * `sharesOfTheTarget` answers it: a file over OCS, a calendar over
       * CalDAV. A calendar's refusal is said in our words, in both languages:
       * most of them are not the server's at all, but what we would not do.
       */
      const sharesOfTheTarget = async (
        m: (typeof mappings)[number],
        // `only` is the one row that is pressed, where it is one.
        { note, only }: { readonly note?: string | undefined; readonly only?: string } = {},
      ): Promise<Pick<ApplyShareDeps, 'createShare' | 'createCalendarShare'>> => {
        const tenantId = m.config.tenantId as string;
        const to = m.config.domains?.files?.target ?? m.config.target;
        const from = m.config.domains?.files?.source ?? m.config.source;
        const fileAt =
          to?.type === 'webdav'
            ? await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
                whereFilesAreShared(
                  tdb,
                  { tenantId, mappingId: m.mailboxMappingId, ...(only === undefined ? {} : { only }) },
                  { kind: from.type, config: { ...from } },
                  { kind: to.type, config: { ...to }, into: m.config.targetFolderPrefix },
                ),
              )
            : undefined;
        const createShare = fileAt && nextcloudCapabilityFor(m, fileAt, note);
        const calendars = m.config.domains?.calendar;
        if (!calendars || calendarsGoTo(m) !== 'nextcloud') return createShare ? { createShare } : {};
        const calendarAt = await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
          readCalendarsAtTarget(tdb, tenantId, m.mailboxMappingId),
        );
        return {
          ...(createShare ? { createShare } : {}),
          createCalendarShare: async (row, confirmed) => {
            const endpoint = calendarTargetEndpointFromConfig(calendars.target);
            const shared = await shareCalendarRow({ endpoint, httpClient: shareHttpClient, calendarAt }, row, confirmed);
            if (shared.ok) return shared;
            log.warn(`[share] a calendar was not shared: ${shared.reason}`);
            const said = shareRefusalSaid(shared.said);
            const limited = shareLimitOf(shared.said);
            return {
              ok: false,
              reason: said.en,
              reasonNl: said.nl,
              refusedAs: shareRefusalKind(shared.said),
              ...(limited === undefined ? {} : { limited }),
            };
          },
        };
      };
      // The target's share capability for one mapping's files (ADR-0032 §3-4):
      // Nextcloud behind the `webdav` target speaks OCS; nothing else does
      // yet, and undefined makes `applyShareGrant` refuse with the
      // protocol-gap sentence. The target notifies the grantee itself —
      // that is the point.
      const nextcloudCapabilityFor = (m: (typeof mappings)[number], fileAt: WhereToShare, note?: string) => {
        const t = m.config.domains?.files?.target ?? m.config.target;
        if (!t || t.type !== 'webdav') return undefined;
        const passwordFromEnv = (t.auth as { passwordFromEnv?: string } | undefined)
          ?.passwordFromEnv;
        const password = passwordFromEnv ? (process.env[passwordFromEnv] ?? '') : '';
        return async (row: ShareGrantRow, confirmed?: string) => {
          const who = whoToShareWith(row, confirmed);
          if ('refusal' in who) return { ok: false as const, ...reasonPair(who.refusal) };
          // Where the COPY stands, by our books: nothing else there is shared for it.
          const at = fileAt(row);
          if ('refusal' in at) return { ok: false as const, ...reasonPair(at.refusal) };
          const created = await createNextcloudShare(
            {
              webdavUrl: t.url,
              username: t.user,
              password,
              httpClient: shareHttpClient,
            },
            {
              path: at.path,
              shareWith: who.who,
              role: row.role,
              ...(note ? { note } : {}),
            },
          );
          if (created.ok) return created;
          // THE TARGET'S LIMIT IS SAID IN OUR WORDS HERE TOO (workplan 0104,
          // Status of 2026-10-25). Every other refusal reaches the owner in
          // the target's words, in Dutch behind a sentence of ours. A limit
          // has none worth reading (Nextcloud's 429 is an empty OCS reply),
          // and what the owner needs is when to apply again; the reply goes
          // to the log.
          const limited = shareLimitOf(created.said);
          // Which refusal it was, for a press that meets the limit after it
          // (`limitAfterRefusals`).
          if (limited === undefined) return { ...created, reasonNl: inItsOwnWordsNl(created.reason), refusedAs: shareRefusalKind(created.said) };
          log.warn(`[share] the target's limit on new shares: ${created.reason}`);
          const said = shareRefusalSaid(created.said);
          return { ok: false as const, reason: said.en, reasonNl: said.nl, limited };
        };
      };
      /**
       * One appliance, one tenant — every configured mapping shares it, so the
       * checklist is tenant-scoped exactly as it is on managed, with no
       * per-mapping meaning to invent.
       */
      const applianceTenantId = (): TenantId =>
        (mappings[0]?.config.tenantId ?? '00000000-0000-0000-0000-000000000000') as TenantId;

      // ------------------------------ the provider setup checklist (0061/0066)
      //
      // GENERIC ON PURPOSE. The prerequisites are the same work in both
      // editions — somebody still creates a Box app and gets an admin to
      // authorise it — so the appliance answers the same two routes over the
      // same table, and the shared UI needs no edition branch.
      //
      // Connections management is NOT mirrored, and that is a decision rather
      // than an omission: an appliance's connections come from mapping FILES,
      // which are the source of truth an operator edits and version-controls.
      // A UI that let somebody edit them here would either lie (the file wins
      // on restart) or quietly rewrite a file the operator owns.
      const setupGetMatch =
        req.method === 'GET' && req.url ? /^\/setup\/([^/]+)\/([^/?]+)$/.exec(req.url) : null;
      if (setupGetMatch) {
        const side = setupGetMatch[1] === 'target' ? 'target' : 'source';
        const provider = decodeURIComponent(setupGetMatch[2]!);
        const steps = setupStepsFor(side, provider);
        const rows = await ledger.listSetupSteps(applianceTenantId(), side, provider);
        const byKey = new Map(rows.map((r) => [r.stepKey, r]));
        const statuses = steps.map((step) => {
          const row = byKey.get(step.key);
          return {
            step,
            state: row?.state ?? ('open' as const),
            ...(row?.decidedBy ? { decidedBy: row.decidedBy } : {}),
            ...(row?.decidedAt ? { decidedAt: row.decidedAt } : {}),
          };
        });
        return sendJson(res, 200, {
          side,
          provider,
          steps: statuses,
          progress: summariseSetup(statuses),
        });
      }
      const setupPutMatch =
        req.method === 'PUT' && req.url
          ? /^\/setup\/([^/]+)\/([^/]+)\/([^/?]+)$/.exec(req.url)
          : null;
      if (setupPutMatch) {
        const body = await readJson(req);
        const side = setupPutMatch[1] === 'target' ? 'target' : 'source';
        const provider = decodeURIComponent(setupPutMatch[2]!);
        const stepKey = decodeURIComponent(setupPutMatch[3]!);
        const state = (body as { state?: unknown } | null | undefined)?.state;
        if (state !== 'open' && state !== 'done' && state !== 'skipped') {
          return writeRefusal(res, 400, {
            error: 'invalid_body',
            message: "Send { state } — one of 'open', 'done' or 'skipped'.",
          });
        }
        if (!setupStepsFor(side, provider).some((x) => x.key === stepKey)) {
          return writeRefusal(res, 404, {
            error: 'unknown_step',
            message: `'${stepKey}' is not a setup step for the ${side} '${provider}'.`,
          });
        }
        // One operator on an appliance, so the decider is the operator — the
        // same word the sharing queue uses here.
        await ledger.setSetupStepState(applianceTenantId(), side, provider, stepKey, {
          state,
          decidedBy: 'operator',
        });
        const steps = setupStepsFor(side, provider);
        const rows = await ledger.listSetupSteps(applianceTenantId(), side, provider);
        const byKey = new Map(rows.map((r) => [r.stepKey, r]));
        const statuses = steps.map((step) => {
          const row = byKey.get(step.key);
          return {
            step,
            state: row?.state ?? ('open' as const),
            ...(row?.decidedBy ? { decidedBy: row.decidedBy } : {}),
            ...(row?.decidedAt ? { decidedAt: row.decidedAt } : {}),
          };
        });
        return sendJson(res, 200, {
          side,
          provider,
          steps: statuses,
          progress: summariseSetup(statuses),
        });
      }

      // ------------------------- Finish's addresses and MX check (0171 T10)
      // The same two answers as managed (`finish-checks-routes.ts`), through
      // the same `finish-checks.ts`: the source and its credentials from the
      // mapping file and the environment, as a pass reads them. Read-only.
      const finishCheckMatch = req.url
        ? /^\/mappings\/([^/]+)\/finish\/(addresses|mx-check)$/.exec(req.url)
        : null;
      if (
        finishCheckMatch &&
        ((finishCheckMatch[2] === 'addresses' && req.method === 'GET') ||
          (finishCheckMatch[2] === 'mx-check' && req.method === 'POST'))
      ) {
        const id = decodeURIComponent(finishCheckMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const { address, source } = applianceAddressSource(m.config.source as { type: string });
        if (finishCheckMatch[2] === 'addresses') {
          return sendJson(
            res,
            200,
            await finishAddresses(address, () => readReceivingAddresses(source, address!, finishHttp)),
          );
        }
        const wait = mxPace.take(id);
        if (wait > 0) {
          res.setHeader('Retry-After', String(Math.ceil(wait / 1000)));
          return writeRefusal(res, 429, MX_CHECK_PACED, { retryAfterMs: wait });
        }
        const target = (m.config.domains?.mail?.target ?? m.config.target) as { type?: string };
        return sendJson(
          res,
          200,
          await checkMx({
            address,
            family: source.family,
            destinationKind: target.type ?? '',
            destinationMailHost: mailHostOfTarget(target),
          }),
        );
      }
      // ------------------------------------------ the sharing queue (ADR-0032)
      const sharingGetMatch =
        req.method === 'GET' && req.url ? /^\/mappings\/([^/]+)\/sharing$/.exec(req.url) : null;
      if (sharingGetMatch) {
        const id = decodeURIComponent(sharingGetMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const lifecycle = await mappingStatus(m);
        const grants = await ledger.listShareGrants(
          m.config.tenantId as TenantId,
          m.mailboxMappingId as MappingId,
        );
        const addressChanges = await ledger.listConfirmedAddressChanges(m.config.tenantId as TenantId);
        const lastRead = await lastSharingReading(ledger, m.config.tenantId as TenantId, m.mailboxMappingId as MappingId);
        const isCutOver = await shareGateOf(m);
        return sendJson(res, 200, {
          migrationStatus: lifecycle,
          // What no press of the page shares yet, by the gate the presses below ask.
          ...sharesBeforeCutover(grants, isCutOver),
          ...(lastRead === undefined ? {} : { lastRead: inTheTenseOfNow(lastRead, isCutOver) }),
          summary: summariseShareGrants(grants, calendarsGoTo(m)),
          // The Dutch line beside the stored English, as managed answers it,
          // and the grantee's new address from the address table (ADR-0055).
          // A row stored under a verdict the table no longer gives is served
          // as it is judged now, as managed serves it.
          grants: grants.map((g) =>
            withGranteesNewAddress(
              { ...asJudgedNow(g, calendarsGoTo(m)), verdictTargetNl: verdictTargetFor(g, 'nl', calendarsGoTo(m)) },
              addressChanges,
            ),
          ),
          ...(lifecycle === 'done' ? { reportingClosed: REPORTING_CLOSED } : {}),
        });
      }
      const sharingRescanMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/sharing\/rescan$/.exec(req.url)
          : null;
      if (sharingRescanMatch) {
        await drain(req);
        const id = decodeURIComponent(sharingRescanMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        // No address is no reason to refuse: what needs one says so itself.
        const scans = inventoryScansFor(accountOf(m), [m]);
        const result = await refreshShareGrants({
          tenantId: m.config.tenantId as TenantId,
          mappingId: m.mailboxMappingId as MappingId,
          ledger,
          // As a decision on its page is: the one person with the file in their hands.
          readBy: 'operator',
          onError: (msg, err) => log.error(msg, err),
          scans: [scans.scanCalendars, scans.scanDrive],
          calendars: calendarsGoTo(m),
          // Always, and not one of `scans`: no connector emits a mailbox
          // grant on any provider, so the checklist must say so itself or the
          // silence reads as "nothing to find". See `RefreshShareGrantsDeps`.
          delegationReason: scans.delegationReason,
          delegationReasonNl: scans.delegationReasonNl,
          delegationLine: scans.delegationLine,
          // The page speaks of what this migration copies, and of each in the
          // tense of its own switch.
          ...(scans.copies ? { copies: scans.copies } : {}),
          isCutOver: await shareGateOf(m),
        });
        return sendJson(res, 200, result);
      }
      const sharingDecisionMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/sharing\/([^/]+)\/decision$/.exec(req.url)
          : null;
      if (sharingDecisionMatch) {
        const id = decodeURIComponent(sharingDecisionMatch[1]!);
        const grantId = decodeURIComponent(sharingDecisionMatch[2]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const asked = shareDecisionAsked(await readJson(req).catch(unlessRefused({})));
        if (!asked.ok) return writeRefusal(res, 400, asked.refusal);
        if (asked.action === 'apply' && (await anotherStartsOver(m))) return writeRefusal(res, 409, ANOTHER_STARTS_OVER_NOTHING_SHARED);
        const deps = {
          tenantId: m.config.tenantId as TenantId,
          mappingId: m.mailboxMappingId as MappingId,
          ledger,
          // The appliance is operated by one person with the config file in
          // their hands — 'operator' is that person, the run log's word.
          decidedBy: 'operator',
          onError: (msg: string, err: unknown) => log.error(msg, err),
        };
        const outcome =
          asked.action === 'apply'
            ? await (async () => {
                const isCutOver = await shareGateOf(m);
                return applyShareGrant(
                  {
                    ...deps,
                    isCutOver,
                    ...(await sharesOfTheTarget(m, { only: grantId })),
                    // A confirmed address change is a grantee's confirmation (ADR-0055).
                    addressChanges: await ledger.listConfirmedAddressChanges(deps.tenantId),
                  },
                  grantId,
                  // The address on the page, when it carries one: a person's own word.
                  asked.grantee,
                );
              })()
            : await markShareGrant(
                deps,
                grantId,
                asked.action === 'done' ? 'done_manual' : 'skipped',
                asked.reason,
              );
        if (!outcome.ok) {
          // The row's `not_found` is the 404's own name, which the one shape
          // does not answer: the row is what was not found, under the API's
          // code for it (workplan 0182 T4).
          const notFound = outcome.code === 'not_found';
          return writeRefusal(res, notFound ? 404 : 409, {
            error: notFound ? 'share_not_found' : outcome.code,
            message: outcome.reason,
            // Said in both languages (0055 T6).
            ...(outcome.reasonNl === undefined ? {} : { messageNl: outcome.reasonNl }),
          });
        }
        return sendJson(res, 200, { status: 'ok', grant: outcome.row });
      }
      // THE ONE-GO PRESS (0104 T1) — same verb as managed (ADR-0026): every
      // open, clean, addressable grant applied in one recorded action, at or
      // after cutover. The target notifies the grantees itself; this press is
      // the chosen announcement moment. Links and manual verdicts stay on the
      // checklist untouched.
      const sharingApplyAllMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/sharing\/apply-all$/.exec(req.url)
          : null;
      if (sharingApplyAllMatch) {
        const id = decodeURIComponent(sharingApplyAllMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const body = ((await readJson(req).catch(unlessRefused({}))) ?? {}) as { note?: string };
        const note =
          typeof body.note === 'string' && body.note.trim()
            ? body.note.trim().slice(0, 500)
            : undefined;
        if (await anotherStartsOver(m)) return writeRefusal(res, 409, ANOTHER_STARTS_OVER_NOTHING_SHARED);
        const isCutOver = await shareGateOf(m);
        const outcome = await applyAllOpenShareGrants({
          tenantId: m.config.tenantId as TenantId,
          mappingId: m.mailboxMappingId as MappingId,
          ledger,
          decidedBy: 'operator',
          onError: (msg: string, err: unknown) => log.error(msg, err),
          isCutOver,
          ...(await sharesOfTheTarget(m, { note })),
          addressChanges: await ledger.listConfirmedAddressChanges(m.config.tenantId as TenantId),
        });
        if (!outcome.ok) {
          return writeRefusal(res, 409, { error: outcome.code, message: outcome.reason, messageNl: outcome.reasonNl });
        }
        return sendJson(res, 200, { status: 'ok', pressedBy: 'operator', ...outcome });
      }
      // ONE PRESS OVER ONE FOLDER (owner's call 2026-09-19) — same verb as
      // managed (ADR-0026), same gate. Not apply-all with a filter: every
      // distinct grantee the press would reach carries an address a person
      // confirmed, or nothing is sent (ADR-0032 §6 at folder scale). The
      // folder is derived from the shared grouping rule, never from the
      // caller's list, so the screen and the press cannot disagree.
      const sharingApplyFolderMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/sharing\/apply-folder$/.exec(req.url)
          : null;
      if (sharingApplyFolderMatch) {
        const id = decodeURIComponent(sharingApplyFolderMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const body = ((await readJson(req).catch(unlessRefused({}))) ?? {}) as {
          parentKey?: unknown;
          confirmed?: unknown;
          note?: unknown;
        };
        // THE KEY AS IT IS STORED, NOT TRIMMED (2026-12-27). For a WebDAV source a
        // container's key is a folder's path, and a folder's name may begin or end
        // with a space: `Team ` holds what `/Team /plan.odt` is shared from. The
        // checklist sends the key it was served, this door trimmed it, and the
        // group was looked for under a key no row has: *no folder group under that
        // container*, at every press. An id is compared as it is.
        const parentKey = typeof body.parentKey === 'string' ? body.parentKey : '';
        if (parentKey === '') {
          return writeRefusal(res, 400, {
            error: 'parent_key_required',
            message: 'Name the container to apply, as `parentKey` — the id the sharing rows carry.',
          });
        }
        const confirmed: Record<string, string> = {};
        if (body.confirmed !== null && typeof body.confirmed === 'object') {
          for (const [grantee, address] of Object.entries(body.confirmed as object)) {
            if (typeof address === 'string' && address.trim()) confirmed[grantee] = address.trim();
          }
        }
        const note =
          typeof body.note === 'string' && body.note.trim()
            ? body.note.trim().slice(0, 500)
            : undefined;
        if (await anotherStartsOver(m)) return writeRefusal(res, 409, ANOTHER_STARTS_OVER_NOTHING_SHARED);
        const isCutOver = await shareGateOf(m);
        const outcome = await applyShareGrantsInFolder(
          {
            tenantId: m.config.tenantId as TenantId,
            mappingId: m.mailboxMappingId as MappingId,
            ledger,
            decidedBy: 'operator',
            onError: (msg: string, err: unknown) => log.error(msg, err),
            isCutOver,
            confirmed,
            // A confirmed address change is a grantee's confirmation (ADR-0055).
            addressChanges: await ledger.listConfirmedAddressChanges(m.config.tenantId as TenantId),
            ...(await sharesOfTheTarget(m, { note })),
          },
          parentKey,
        );
        if (!outcome.ok) {
          return writeRefusal(
            res,
            outcome.code === 'no_such_folder' ? 404 : 409,
            { error: outcome.code, message: outcome.reason, messageNl: outcome.reasonNl },
            outcome.code === 'unconfirmed_grantees' ? { grantees: outcome.grantees } : undefined,
          );
        }
        return sendJson(res, 200, { status: 'ok', pressedBy: 'operator', parentKey, ...outcome });
      }
      // THE ANNOUNCEMENT THE PLATFORM CANNOT MAKE (0104 T3) — same verb as
      // managed: one press mails a Template-6 digest to each grantee of a
      // by-hand share. Note required (the "where" comes from the person who
      // carried the shares); one wave per data type, at its own cutover, and
      // a data type announced before is mailed again only on purpose
      // (`announceByHandShares`, 0128 T5). On the appliance the operator IS
      // the tenant — one person, their own box — so §17's operator/tenant
      // split collapses here on purpose.
      const sharingAnnounceMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/sharing\/announce$/.exec(req.url)
          : null;
      if (sharingAnnounceMatch) {
        const id = decodeURIComponent(sharingAnnounceMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const body = ((await readJson(req).catch(unlessRefused({}))) ?? {}) as {
          note?: string;
          locale?: string;
          confirmResend?: boolean;
        };
        const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
        if (!note) {
          return writeRefusal(res, 400, {
            error: 'note_required',
            message:
              'The announcement must say where things live now — write one or two ' +
              'sentences with the new location. The product cannot know where a ' +
              'by-hand share landed.',
          });
        }
        const locale: NotificationLocale = body.locale === 'nl' ? 'nl' : channel.locale;
        const isCutOver = await shareGateOf(m);
        const config = channel.config;
        const outcome = await announceByHandShares(
          {
            tenantId: m.config.tenantId as TenantId,
            mappingId: m.mailboxMappingId as MappingId,
            ledger,
            pressedBy: 'operator',
            isCutOver,
            channelIsOn: config.enabled,
            tell: async (grantee, message) => {
              if (!config.enabled) return false;
              try {
                const notifier = createNotifier(smtpTransport(config.smtp), {
                  from: config.settings.from,
                  to: [grantee],
                  locale,
                });
                await notifier.notify(message);
                return true;
              } catch (err) {
                log.error(`[sharing-announce] could not tell ${grantee}:`, err);
                return false;
              }
            },
            // No privacy line (0139 T4): the owner sends this from their own
            // box, and the managed service's privacy policy is not theirs.
            privacyPolicy: null,
            // No limit either: the mail goes out through the owner's own server.
            limits: null,
            onError: (message, err) => log.error(message, err),
          },
          { note, locale, confirmResend: body.confirmResend === true },
        );
        if (!outcome.ok) return writeRefusal(res, 409, { error: outcome.code, message: outcome.reason });
        return sendJson(res, 200, { status: 'ok', pressedBy: 'operator', ...outcome });
      }
      // The §14.2 permission inventory (workplan 0029 T1/T3/T4). Markdown,
      // same shape and same words as managed (ADR-0026), derived on every
      // read — a permission granted this morning belongs in the report this
      // afternoon, and a stored snapshot goes stale exactly when it matters.
      //
      // Read-only by construction: §14.2's apply step is deferred, so there
      // is no write path here to get wrong.
      const permissionReportMatch =
        req.method === 'GET' && req.url ? /^\/permissions\/report(?:\?(.*))?$/.exec(req.url) : null;
      if (permissionReportMatch) {
        const params = new URLSearchParams(permissionReportMatch[1] ?? '');
        // Either the address directly, or a mapping to resolve it from —
        // the screen knows which migration the operator is looking at, not
        // which mailbox is behind it, and asking somebody to retype their
        // own address is a way to get it wrong. `resolveCoverage` already
        // knows where a mapping's address lives per source kind.
        const askedMappingId = params.get('mappingId')?.trim();
        let mailbox = params.get('mailbox')?.trim();
        // The reader's language (workplan 0144), as on managed: Dutch only
        // for exactly `nl`, English for nothing or anything else.
        const lang = localeOf(params.get('lang'));
        // The mappings this report may read: the one migration asked about,
        // or every mapping for an address asked for directly.
        let scope = mappings;
        /** What the report is headed by. */
        let label = mailbox;
        if (!mailbox && askedMappingId) {
          const m = mappings.find((x) => x.config.mappingId === askedMappingId);
          if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
          scope = [m];
          mailbox = accountOf(m);
          // An UNSTATED mapping, a Graph source reading /me or a Dropbox, is
          // called what its file calls it. Graph, which has to be asked by
          // address, says in its own section that there is none (rule 9).
          label = mailbox ?? (m.config.name?.trim() || m.config.mappingId);
        }
        if (!label) {
          return writeRefusal(res, 400, {
            error: 'missing_mailbox',
            message:
              'GET /permissions/report?mailbox=someone@example.com ' +
              '(or ?mappingId=… to resolve it from a migration)',
          });
        }
        const scans = inventoryScansFor(mailbox || undefined, scope);

        // The target's side of the story (0105 T0): the first mapping in scope
        // with a DAV-shaped calendar (or files) target, measured live at
        // report time. Same passwordFromEnv resolution as every appliance
        // credential.
        const davTarget = scope
          .map(
            (m) =>
              (m.config.domains?.calendar?.target ?? m.config.target) as
                | { type?: string; url?: string; user?: string; auth?: { passwordFromEnv?: string } }
                | undefined,
          )
          .find((t) => t?.type === 'caldav' || t?.type === 'webdav');
        const measureTargetConduct =
          davTarget?.url && davTarget.user
            ? async (): Promise<readonly string[]> => {
                const passwordFromEnv = davTarget.auth?.passwordFromEnv;
                const password = passwordFromEnv ? (process.env[passwordFromEnv] ?? '') : '';
                // The full qualification when the kind supports it (0106 T0):
                // the appliance holds no row for it, so the record IS this
                // report, measured live — same lines as the managed edition.
                const qualification = await qualifyAccount(
                  davTarget.type ?? 'webdav',
                  { url: davTarget.url },
                  { username: davTarget.user!, password },
                );
                if (qualification) return qualificationReportLines(qualification);
                const verdict = await measureTargetScheduling(davTarget.url!, davTarget.user!, password, undefined, davTarget.type);
                return [verdict.sentence];
              }
            : undefined;

        const markdown = await runPermissionInventory({
          mappingLabel: label,
          generatedOn: new Date().toISOString().slice(0, 10),
          lang,
          // Always in the report, and now worded for this appliance's own
          // source — see the scans object above.
          delegationReason: scans.delegationReason,
          delegationReasonNl: scans.delegationReasonNl,
          ...(scans.copies ? { copies: scans.copies } : {}),
          ...(scope.length === 1 ? { calendars: calendarsGoTo(scope[0]!) } : {}),
          // Both scans always passed, never omitted: an absent dep falls back
          // to the pass's generic "no reader is configured", and neither of
          // these is unconfigured — each has its own reason, and they differ.
          scanCalendars: scans.scanCalendars,
          scanDrive: scans.scanDrive,
          ...(measureTargetConduct ? { measureTargetConduct } : {}),
          error: (m, err) => log.error(m, err instanceof Error ? err.message : err),
        });
        res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8' });
        return res.end(markdown);
      }
      // The Pattern D runbook (workplan 0027 T2). Markdown, not JSON: it is a
      // document a person follows on a target platform this tool cannot
      // reach. Derived on every read, so answering a decision or re-running
      // discovery is reflected without anybody refreshing a snapshot.
      if (req.method === 'GET' && req.url === '/shared-addresses/runbook') {
        const store = new PgGroupDefStore(db);
        const groups = [];
        for (const t of [...new Set(mappings.map((m) => m.config.tenantId))]) {
          groups.push(...(await store.list(t as TenantId)));
        }
        const markdown = renderGroupRunbook({
          groups,
          generatedOn: new Date().toISOString().slice(0, 10),
        });
        res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8' });
        return res.end(markdown);
      }
      // THE LOG (workplan 0129 T2; the owner's D5: "same page"). The audit log
      // and the application's errors and warnings, newest first, for the
      // appliance's own owner: the page the managed operator gets under
      // Support, read from the tables rather than through a support view
      // (the appliance has neither `platform_operator` nor the managed chain).
      // The filters are the managed route's own rules (`parseLogFilters`), so
      // a wrong one is refused by name here too. Nothing records the read:
      // the reader is the owner, looking at their own appliance.
      if (req.method === 'GET' && req.url?.split('?')[0] === '/log') {
        const asked = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
        const filters = parseLogFilters(asked);
        if ('field' in filters) {
          return writeRefusal(res, 400, { error: 'invalid_query', message: filters.message }, { field: filters.field });
        }
        const tenantIds = [...new Set(mappings.map((m) => m.config.tenantId))];
        // A migration by the name its screens use: the row holds the slug.
        const migrationNames = new Map(
          mappings.map((m) => [m.mailboxMappingId, m.config.name ?? m.config.mappingId] as const),
        );
        return sendJson(
          res,
          200,
          await readOperatorLog({ driver: persistenceBackend.driver, tenantIds, migrationNames }, filters),
        );
      }
      // THE AUDIT EXPORT'S DOWNLOAD (workplan 0129 T4; the owner's D4: "a
      // download endpoint that resumes where the last one stopped, for
      // backfill"). The same lines the appliance prints as each event commits,
      // read back from the audit log after a cursor, oldest first, with the
      // same pseudonyms. `Ownpace-Next-After` is where the next page starts,
      // and it is the last line's own `Timestamp` and `ownpace.audit.id`, so a
      // log store can resume from the newest line it holds. Only events that
      // have settled are served (`AUDIT_EXPORT_SETTLE_SECONDS`): the newest
      // are the stream's. Nothing leaves unless the owner asks for it (D5).
      if (req.method === 'GET' && req.url?.split('?')[0] === '/audit-export') {
        const params = new URL(req.url, 'http://x').searchParams;
        // The same rules the managed operator's download reads by (hard rule 5).
        const asked = parseAuditExportQuery({ after: params.get('after'), limit: params.get('limit') });
        if ('field' in asked) {
          return writeRefusal(res, 400, { error: 'invalid_query', message: asked.message }, { field: asked.field });
        }
        const { after, afterText, limit } = asked;
        const tenantIds = [...new Set(mappings.map((m) => m.config.tenantId))];
        const events = await readAuditExport(
          { driver: persistenceBackend.driver, tenantIds },
          { ...(after ? { after } : {}), limit },
        );
        const pseudonym = pseudonymizer(await deploymentKeyFor(persistenceBackend.driver, AUDIT_PSEUDONYM_PURPOSE));
        const last = events.at(-1);
        res.writeHead(200, {
          'content-type': 'application/x-ndjson; charset=utf-8',
          'ownpace-next-after': last ? auditCursorAfter(last) : (afterText ?? ''),
          'ownpace-caught-up': String(events.length < limit),
        });
        return res.end(
          events.map((e) => `${JSON.stringify(auditExportLine(e, { pseudonym, resource: APPLIANCE_RESOURCE }))}\n`).join(''),
        );
      }
      // EVERYTHING waiting, not just the queue below (owner report,
      // 2026-09-14). The screen called "Attention" rendered `/decisions`
      // alone, so an owner whose digest said "34 items that could not be
      // copied" opened the tab it pointed at and found it empty.
      //
      // This reuses the DIGEST's own collector rather than counting again:
      // two counters for one question is the defect, and the appliance
      // already had the one that was right.
      if (req.method === 'GET' && req.url?.split('?')[0] === '/attention') {
        const all = new URL(req.url, 'http://x').searchParams.get('all') === 'true';
        // And whether one is starting over and its count waits for a yes (workplan 0190), which the digest does not ask.
        const startOverWaits = async (c: { readonly mappingId: string }): Promise<boolean> => {
          const m = byId(c);
          const tenantId = m.config.tenantId as string;
          return (await withTenant(persistenceBackend.driver, tenantId, (tdb) => startingOverStep(tdb, tenantId, m.mailboxMappingId))) === 'counted';
        };
        const collected = (await collectAttentionFrom({ ...collectDeps(), startOverWaits })).map((m) => ({
          // Zeroed on both editions, for the same reason (hard rule 5):
          // auto-applied removals are news the DIGEST bounds by the window
          // since the last one. A page has no window, so the number would sit
          // there for ever with nothing anybody can do about it.
          ...m,
          autoApplied: 0,
        }));
        // And what is waiting on the ORGANISATION rather than on any one
        // migration, under exactly the digest's rule a few hundred lines above
        // (`attention.length === 0 ? ... : undefined`): a tenant whose every
        // migration is `done` carried its decisions nowhere, so the screen said
        // "Nothing is waiting. Every migration is running by itself" over a
        // drift queue that was not empty.
        //
        // The rule itself lives in `attentionForScreen`, beside the collector,
        // because a rule in a handler is a rule with no test.
        //
        // And each finished migration's sharing checklist, which is worked
        // after finishing (2026-12-23). It is no report of a running one, so
        // the organisation's rule reads `collected` alone.
        const listed = [...collected, ...(await collectFinished(collectDeps(), collected))];
        return sendJson(
          res,
          200,
          await attentionForScreen(collected, all ? listed : listed.filter(standsUnderNeedsYou), () =>
            collectTenantAttention(collectDeps()),
          ),
        );
      }
      // The §11.1 drift decision queue (workplan 0028 T1). The appliance
      // answers for every configured mapping's tenant, like every queue.
      if (req.method === 'GET' && req.url === '/decisions') {
        const store = new PgDecisionStore(db);
        const tenants = [...new Set(mappings.map((m) => m.config.tenantId))];
        const decisions = [];
        for (const t of tenants) {
          decisions.push(...(await store.list(t as TenantId)));
        }
        return sendJson(res, 200, { decisions });
      }
      // The standing answers (workplan 0028 T5). Same contract as managed
      // (ADR-0026): one operating UI, so the screen calls the same shapes.
      if (req.method === 'GET' && req.url === '/decisions/presets') {
        const store = new PgPolicyPresetStore(db);
        const tenants = [...new Set(mappings.map((m) => m.config.tenantId))];
        const presets = [];
        for (const t of tenants) {
          presets.push(...(await store.list(t as TenantId)));
        }
        // Categories absent are `ask`; said rather than left to be inferred.
        return sendJson(res, 200, { presets, defaultAction: 'ask' });
      }
      const presetSetMatch =
        req.method === 'PUT' && req.url
          ? /^\/decisions\/presets\/([^/?]+)$/.exec(req.url)
          : null;
      if (presetSetMatch) {
        const category = decodeURIComponent(presetSetMatch[1]!);
        const body = await readJsonOrNone(req);
        if (!isDecisionCategory(category)) return writeRefusal(res, 400, UNKNOWN_DECISION_CATEGORY);
        const action = (body as { action?: unknown } | undefined)?.action;
        if (action !== 'auto' && action !== 'ask') {
          return writeRefusal(res, 400, {
            error: 'invalid_body',
            message: "action must be 'auto' or 'ask'.",
          });
        }
        const store = new PgPolicyPresetStore(db);
        // Every configured tenant: the appliance's operator speaks for all of
        // them, and a preset that applied to only one would be a surprise on
        // an appliance whose owner thinks of it as one system.
        for (const t of [...new Set(mappings.map((m) => m.config.tenantId))]) {
          await store.set(t as TenantId, category, action);
        }
        return sendJson(res, 200, { category, action });
      }
      const decisionActMatch =
        req.method === 'POST' && req.url
          ? /^\/decisions\/([^/]+)\/(resolve|dismiss)$/.exec(req.url)
          : null;
      if (decisionActMatch) {
        const decisionId = decodeURIComponent(decisionActMatch[1]!);
        const action = decisionActMatch[2] as 'resolve' | 'dismiss';
        // An id that is no id is a decision that is not there, as on the hosted edition.
        if (!isUuid(decisionId)) {
          await drain(req);
          return writeRefusal(res, 404, { error: 'decision_not_found', message: NOTHING_BY_THAT_ID });
        }
        const body = await readJson(req);
        const resolution =
          body && typeof body === 'object' && 'resolution' in body
            ? ((body as { resolution: unknown }).resolution as Record<string, unknown>)
            : undefined;
        if (action === 'resolve' && (resolution === undefined || typeof resolution !== 'object')) {
          return writeRefusal(res, 400, {
            error: 'missing_resolution',
            message: 'resolve carries the answer: POST { "resolution": { ... } }',
          });
        }
        const store = new PgDecisionStore(db);
        // Single-user edition: no accounts, so the answer is attributed to
        // the appliance's one operator, by name.
        let closed: Awaited<ReturnType<PgDecisionStore['resolve']>>;
        let closedTenant: string | undefined;
        for (const t of [...new Set(mappings.map((m) => m.config.tenantId))]) {
          closed =
            action === 'resolve'
              ? await store.resolve(t as TenantId, decisionId, resolution!, 'appliance-operator')
              : await store.dismiss(t as TenantId, decisionId, 'appliance-operator');
          if (closed) {
            closedTenant = t;
            break;
          }
        }
        // The one category whose answer CHANGES something (workplan 0028 T3),
        // with the same words and the same ordering as managed (ADR-0026):
        // applied only AFTER the resolve succeeded, because the conditional
        // UPDATE is what guarantees exactly one answer wins.
        let changedSomething = false;
        if (closed! && closedTenant && closed!.category === 'shared_address_pattern' && closed!.subjectKey) {
          const pattern = sharedAddressAnswer(resolution);
          if (pattern) {
            const rows = await new PgGroupDefStore(db).setPattern(
              closedTenant as TenantId,
              closed!.subjectKey,
              pattern,
            );
            changedSomething = rows > 0;
            if (rows === 0) {
              log.warn(
                `[decisions] answered ${closed!.subjectKey} as ${pattern} but no group_def row matched`,
              );
            }
          }
        }
        if (!closed!) {
          // Same wording and code as the managed edition (ADR-0026): one contract.
          return writeRefusal(res, 409, {
            error: 'not_pending',
            message: 'This decision does not exist or has already been answered.',
          });
        }
        // The same pair as managed: English as `effect`, Dutch as `effectNl`.
        return sendJson(res, 200, {
          ...closed!,
          ...decisionEffectFields(
            action === 'resolve' ? decisionResolvedEffect(changedSomething) : DECISION_EFFECTS.dismissed,
          ),
        });
      }
      // The migration completion report (workplan 0047): the SAME shared
      // builder the managed route calls (rule 5), on this edition's stores.
      // No `applied` summary — the appliance answers applies synchronously and
      // records them in its run log; the report says so instead of showing
      // zeros that would read as "nothing was ever removed".
      const completionMatch = req.url
        ? /^\/mappings\/([^/]+)\/completion-report$/.exec(req.url)
        : null;
      if (completionMatch && req.method === 'GET') {
        const id = decodeURIComponent(completionMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const tId = m.config.tenantId as TenantId;
        const mId = m.mailboxMappingId as MappingId;
        const statuses = await statusStore.getStatus(tId, mId);
        const failures = await ledger.listFailures(tId, mId);
        const adopted = await ledger.countAdoptedByDomain(tId, mId);
        // What discovery found (0154 T2, T5), as `/status` reads it.
        const found = foundByDomain(await discoveryStore.getDiscovery(tId, mId));
        const lifecycle = await mappingStatus(m);
        const report = buildCompletionReport({
          mappingId: m.config.mappingId,
          sourceType: m.config.source.type,
          targetType: m.config.target.type,
          lifecycle,
          generatedAt: new Date().toISOString(),
          domains: buildDomainStatusReports(statuses, failures, adopted, found),
          // The addresses that changed (ADR-0055; workplan 0168 §6.3): counts only.
          addressChanges: await withTenant(persistenceBackend.driver, tId, (tdb) =>
            readAddressChangesForReport(tdb, tId, mId),
          ),
          moves: await ledger.listMoves(tId, mId),
          deletions: await ledger.listDeletions(tId, mId),
          failures,
          leftBehind: await ledger.countLeftBehindByDomain(tId, mId),
          // By name and with why (2026-12-30). Its only reader is its owner.
          notCopied: await ledger.listNotCopied(tId, mId, {
            statuses: notCopiedStatuses(lifecycle),
            perReason: NAMED_PER_REASON,
          }),
          recentOnly: m.config.recentOnly !== undefined,
          // The checklist's closing state (ADR-0032, 0052 T6b) — same rows
          // the Sharing screen shows, so document and page cannot disagree.
          sharing: (({ applied, doneManual, skipped, open, openManual }) => ({
            applied,
            doneManual,
            skipped,
            open,
            openManual,
          }))(summariseShareGrants(await ledger.listShareGrants(tId, mId), calendarsGoTo(m))),
        });
        return sendJson(res, 200, {
          report,
          markdown: renderCompletionReportMarkdown(report),
        });
      }
      // The one switch on the destructive path, as a readable fact (workplan
      // 0019 T3; ADR-0031): removing moved files' old copies unattended. The
      // value lives in the mapping's CONFIG FILE on this edition, and
      // `source: 'config'` says so — the same screen that offers a switch on
      // managed renders a read-only note here. Deleting by hand has no switch
      // since alpha.21 (ADR-0024, 2026-11-25), so this no longer reports one.
      const applyFlagMatch = req.url
        ? /^\/mappings\/([^/]+)\/apply-deletions$/.exec(req.url)
        : null;
      if (applyFlagMatch && req.method === 'GET') {
        const id = decodeURIComponent(applyFlagMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const flag: ApplyDeletionsFlag = {
          autoApplyRelocations: m.config.autoApplyRelocations === true,
          source: 'config',
        };
        return sendJson(res, 200, flag);
      }
      if (applyFlagMatch && req.method === 'PATCH') {
        // An honest refusal, not a silent 404: the appliance's flag is
        // config-file-owned, and pretending the route does not exist would
        // send somebody hunting for a different URL instead of the file.
        await drain(req);
        return writeRefusal(res, 405, {
          error: 'config_owned',
          message:
            "The appliance's flag lives in the mapping's config file " +
            '(`autoApplyRelocations`); edit the file and restart the appliance. ' +
            'No API changes it.',
        });
      }
      const deletionMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/deletions\/([^/]+)\/(keep)$/.exec(req.url)
          : null;
      if (deletionMatch) {
        await drain(req);
        const id = decodeURIComponent(deletionMatch[1]!);
        const hash = decodeURIComponent(deletionMatch[2]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        const applied = await ledger.resolveDeletion(
          m.config.tenantId as TenantId,
          m.mailboxMappingId as MappingId,
          hash,
          'keep',
        );
        // False means nothing under that key is CONFIRMED and open — it came
        // back, it is still only being watched, or someone already decided.
        if (!applied) {
          return writeRefusal(res, 404, {
            error: 'deletion_not_found',
            message:
              'No confirmed, open disappearance under that natural key. It may have reappeared on the ' +
              'source, already been acknowledged, or — for an inferred deletion — not yet been missing for ' +
              `${DELETION_CONFIRMATIONS} consecutive scans.`,
          });
        }

        log.info(
          `[selfhost] ${m.config.mappingId}: operator chose 'keep' for vanished item ${hash.slice(0, 12)}`,
        );
        // The same pair as managed: English as `effect`, Dutch as `effectNl`,
        // from the shared words (0159 §6 item 18).
        return sendJson(res, 200, {
          status: 'ok',
          action: 'keep',
          naturalKeyHash: hash,
          ...decisionEffectFields(QUEUE_EFFECTS.deletionKept),
        });
      }
      /**
       * MANY LEFT AS THEY ARE WITH ONE PRESS (workplan 0164 T6), as the managed
       * API's `POST` beside the same `GET`: *Keep all copies* here, and *Leave
       * them all where they are* for the moves below. `manyToKeep` reads the
       * body for both editions. A row that was decided already, or came back,
       * is passed over, and is not in `matched`.
       */
      const deletionsKeptMatch =
        req.method === 'POST' && req.url ? /^\/mappings\/([^/]+)\/deletions$/.exec(req.url) : null;
      if (deletionsKeptMatch) {
        const asked = manyToKeep(await readJson(req).catch(unlessRefused({})));
        const id = decodeURIComponent(deletionsKeptMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        if (!asked.ok) return writeRefusal(res, 400, asked.refusal);

        const matched = await ledger.keepDeletions(
          m.config.tenantId as TenantId,
          m.mailboxMappingId as MappingId,
          asked.naturalKeyHashes,
        );
        log.info(`[selfhost] ${m.config.mappingId}: operator chose 'keep' for ${matched} vanished item(s) at once`);
        const kept: ManyKeptAccepted = {
          status: 'ok',
          action: 'keep',
          matched,
          ...decisionEffectFields(deletionsKeptEffect(matched)),
        };
        return sendJson(res, 200, kept);
      }
      // THE ONE DESTRUCTIVE ROUTE IN THIS API. Everything above it in this file
      // — /failures, /moves, /deletions and their `keep` actions — changes
      // nothing on either side. This removes the target's copy, on an explicit
      // per-item decision, gated by `applyDeletion` in @openmig/core (no switch
      // since alpha.21: one call is one removal), refused for anything but
      // POSITIVE deletion evidence, refused for an item the target owner has
      // since edited, refused altogether behind the mass-deletion circuit
      // breaker, and refused once the item's data type is past its cutover
      // (2026-10-05). See the runbook before wiring this into anything automated —
      // it is designed to be used one confirmed item at a time.
      const applyDeletionMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/deletions\/([^/]+)\/(apply)$/.exec(req.url)
          : null;
      if (applyDeletionMatch) {
        await drain(req);
        const id = decodeURIComponent(applyDeletionMatch[1]!);
        const hash = decodeURIComponent(applyDeletionMatch[2]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        const configWithCorrectMappingId = { ...m.config, mappingId: m.mailboxMappingId };
        // The data type's phase is asked at the press, from this reader: after
        // cutover nothing is removed (`after_cutover`, 2026-10-05).
        const outcome = await applyMappingDeletion(configWithCorrectMappingId, hash, ledgerOptions, phasesOf(m));

        if (!outcome.ok) {
          // Every refusal reason is written to be read verbatim by an operator —
          // see the comment on `ApplyDeletionOutcome` in apply-deletion.ts. 404
          // for "there is nothing here to act on" (not_found, not_confirmed,
          // already_applied); 403 for "this exists but you may not remove it"
          // (everything else — not enabled, after cutover, weak evidence, not
          // ours, edited, mass-deletion breaker, target incapable).
          // `removed_not_recorded` is neither: the copy IS gone and the ledger
          // would not say so. 404 would tell an operator there was nothing
          // here to act on, which is the opposite of what happened, and 403
          // would say they may not — so it answers 500 with the reason, which
          // is what a state needing a human actually is. A 500 is no refusal:
          // it is a fault, said through the writer's 500 case in the one
          // shape, the reason as `message` (0182 T7), and the rest are
          // refusals in the one shape (0182 T4). So does `removed_record_pending`
          // (2026-12-24): our own database failed right after the removal, and
          // the next press writes it down.
          if (outcome.code === 'removed_not_recorded' || outcome.code === 'removed_record_pending') {
            return writeFault(res, { error: outcome.code, message: outcome.reason });
          }
          const status =
            outcome.code === 'not_found' ||
            outcome.code === 'not_confirmed' ||
            outcome.code === 'already_applied'
              ? 404
              : 403;
          // The gates' `not_found` is the 404's own name: the item is what
          // was not found, under the API's code for it.
          return writeRefusal(res, status, {
            error: outcome.code === 'not_found' ? 'item_not_found' : outcome.code,
            message: outcome.reason,
          });
        }

        log.warn(
          `[selfhost] ${m.config.mappingId}: operator applied removal of item ` +
            `${hash.slice(0, 12)} (${outcome.kind}) — the target's copy is gone.`,
        );
        return sendJson(res, 200, {
          status: 'ok',
          action: 'apply',
          naturalKeyHash: hash,
          kind: outcome.kind,
          ...decisionEffectFields(deletionRemovedEffect(outcome.kind)),
        });
      }
      // THE SECOND DESTRUCTIVE ROUTE (ADR-0030). It removes the target's OLD
      // copy of a file the source moved or renamed — and it is allowed to,
      // where a deletion on the same evidence would not be, because the same
      // bytes are already on the target under the new key. `applyRelocation`
      // re-checks exactly that before touching anything, along with every gate
      // the deletion path has: the target's ability to remove, ownership, the ETag, and the mass-deletion breaker.
      const applyMoveMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/moves\/([^/]+)\/(apply)$/.exec(req.url)
          : null;
      if (applyMoveMatch) {
        await drain(req);
        const id = decodeURIComponent(applyMoveMatch[1]!);
        const hash = decodeURIComponent(applyMoveMatch[2]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        const configWithCorrectMappingId = { ...m.config, mappingId: m.mailboxMappingId };
        const outcome = await applyMappingRelocation(
          configWithCorrectMappingId,
          hash,
          ledgerOptions,
          phasesOf(m),
        );

        if (!outcome.ok) {
          // Same status mapping as the deletion route: 404 for "nothing here to
          // act on", 403 for "this exists but you may not remove it".
          // `not_relocated` is a 404 — an ordinary move genuinely has nothing
          // for this route to act on. `removed_not_recorded` and
          // `removed_record_pending` are the deletion route's 500, as it says
          // why.
          if (outcome.code === 'removed_not_recorded' || outcome.code === 'removed_record_pending') {
            return writeFault(res, { error: outcome.code, message: outcome.reason });
          }
          const status =
            outcome.code === 'not_found' ||
            outcome.code === 'not_confirmed' ||
            outcome.code === 'already_applied' ||
            outcome.code === 'not_relocated'
              ? 404
              : 403;
          return writeRefusal(res, status, {
            error: outcome.code === 'not_found' ? 'item_not_found' : outcome.code,
            message: outcome.reason,
          });
        }

        log.warn(
          `[selfhost] ${m.config.mappingId}: operator applied relocation of item ` +
            `${hash.slice(0, 12)} (${outcome.kind}) — the old copy is gone and the same bytes ` +
            'remain under the key the source moved it to.',
        );
        return sendJson(res, 200, {
          status: 'ok',
          action: 'apply',
          naturalKeyHash: hash,
          kind: outcome.kind,
          ...decisionEffectFields(oldCopyRemovedEffect(outcome.kind)),
        });
      }
      const moveMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/moves\/([^/]+)\/(keep)$/.exec(req.url)
          : null;
      if (moveMatch) {
        await drain(req);
        const id = decodeURIComponent(moveMatch[1]!);
        const hash = decodeURIComponent(moveMatch[2]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        const applied = await ledger.resolveMove(
          m.config.tenantId as TenantId,
          m.mailboxMappingId as MappingId,
          hash,
          'keep',
        );
        // False means no OPEN move under that key — it was moved back on the
        // source, or someone already decided. Saying "not found" beats
        // reporting a decision that did not happen.
        if (!applied) {
          return writeRefusal(res, 404, {
            error: 'move_not_found',
            message:
              'No open move under that natural key. It may have been moved back on the source, or already been ' +
              'decided: kept, or its old copy removed.',
          });
        }

        log.info(`[selfhost] ${m.config.mappingId}: operator chose 'keep' for moved item ${hash.slice(0, 12)}`);
        return sendJson(res, 200, {
          status: 'ok',
          action: 'keep',
          naturalKeyHash: hash,
          ...decisionEffectFields(QUEUE_EFFECTS.moveKept),
        });
      }
      // ONE PRESS FOR THE OLD COPIES OF ALL FILES THAT MOVED (0058 T31; ADR-0030, amended), as the managed API
      // serves it: how far it is, the press, and that nothing more goes. The press keeps an order and has a pass
      // run, which carries it out once it has read the files. What it is checked for is core's, one for both.
      const oldCopiesMatch = req.url ? /^\/mappings\/([^/]+)\/moves\/old-copies(\/stop)?$/.exec(req.url) : null;
      const stops = oldCopiesMatch?.[2] !== undefined;
      if (oldCopiesMatch && ((req.method === 'GET' && !stops) || req.method === 'POST')) {
        // Read for *Stop* as well, which takes nothing from it: what nothing here can store is refused at every door.
        const sent = req.method === 'POST' ? await readJson(req).catch(unlessRefused({})) : undefined;
        const id = decodeURIComponent(oldCopiesMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        const told = (oldCopies: OldCopiesOrder | undefined): OldCopiesResponse => (oldCopies ? { oldCopies } : {});
        if (req.method === 'GET') return sendJson(res, 200, told(await oldCopiesOrderOf(m)));
        if (stops) return sendJson(res, 200, told(await stopOldCopies(oldCopiesOf(m), new Date())));

        const request = oldCopiesAsked(sent);
        if (!request.ok) return writeRefusal(res, 400, request.refusal);
        const phases = await phasesOf(m)();
        // After the switch files can still run, and then the press's own refusal is the one that says why.
        if (sourceStillDecides(phases, 'file') && !('run' in stepFrom(phases, 'file'))) {
          return writeRefusal(res, 409, OLD_COPIES_NOT_RUNNING);
        }
        const pressed = await pressForOldCopies(
          { ...oldCopiesOf(m), domain: 'file', ledger, stillTheAuthority: async () => sourceStillDecides(await phasesOf(m)(), 'file') },
          request.asked,
          { decidedBy: 'operator' },
        );
        if (!pressed.ok) return writeRefusal(res, pressed.status, pressed.refusal);
        if (pressed.isNew) {
          log.warn(`[selfhost] ${m.config.mappingId}: operator ordered the ${pressed.oldCopies.count} old copies of files that moved to be removed`);
          // Not waited for: it can take longer than a request may. A pass that runs already takes it along, or the next one does.
          void scheduler.runOnce(m.config.mappingId, runMapping(m)).catch((err: unknown) => {
            log.error(`[selfhost] ${m.config.mappingId}: the pass for the old copies failed. The next one goes on with them:`, err);
          });
        }
        return sendJson(res, 202, told(pressed.oldCopies));
      }
      // *START OVER* (workplan 0190 T6), as the managed API serves it: how it stands, the press, the confirmation, the answer about the places at
      // the end, and *Stop*. What each is checked for and what it keeps is the ledger's, one for both. Whoever reaches this page is its operator.
      const startOverMatch = req.url ? /^\/mappings\/([^/?]+)\/start-over(?:\/(confirm|stop|places))?$/.exec(req.url) : null;
      if (startOverMatch && (req.method === 'POST' || (req.method === 'GET' && startOverMatch[2] === undefined))) {
        const step = startOverMatch[2];
        // Read for *Stop* as well, which takes nothing from it: what nothing here can store is refused at every door.
        const body = req.method === 'POST' ? await readJson(req).catch(unlessRefused({})) : undefined;
        const m = mappings.find((x) => x.config.mappingId === decodeURIComponent(startOverMatch[1]!));
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const tenantId = m.config.tenantId as string;
        if (req.method === 'GET') {
          const page = await withTenant(persistenceBackend.driver, tenantId, (tdb) => readStartOverPage(tdb, tenantId, m.mailboxMappingId, new Date()));
          return page === undefined ? writeRefusal(res, 404, UNKNOWN_MAPPING) : sendJson(res, 200, asToldHere(page, m.config));
        }
        if (step !== 'stop' && namesOneSwitchedOff(body, m.config)) return writeRefusal(res, 409, START_OVER_KIND_SWITCHED_OFF);
        const press = step === 'confirm' ? pressConfirmStartOver : step === 'stop' ? pressStopStartOver : step === 'places' ? pressStartOverPlaces : pressStartOver;
        const pressed = await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
          press(tdb, tenantId, { mappingId: m.mailboxMappingId, actor: 'operator', body }, new Date()),
        );
        if (!pressed.ok) return writeRefusal(res, pressed.status, pressed.refusal);
        log.warn(`[selfhost] ${m.config.mappingId}: starting over, ${step ?? 'ordered'} by operator`);
        if (pressed.forAPass) startOverInAPass(m);
        const told = asToldHere(pressed.body, m.config);
        return step === 'stop' ? sendJson(res, 200, told) : sendJson(res, 202, told);
      }
      // And the moved items, all left where they are with one press (0164 T6).
      const movesKeptMatch =
        req.method === 'POST' && req.url ? /^\/mappings\/([^/]+)\/moves$/.exec(req.url) : null;
      if (movesKeptMatch) {
        const asked = manyToKeep(await readJson(req).catch(unlessRefused({})));
        const id = decodeURIComponent(movesKeptMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        if (!asked.ok) return writeRefusal(res, 400, asked.refusal);

        const matched = await ledger.keepMoves(
          m.config.tenantId as TenantId,
          m.mailboxMappingId as MappingId,
          asked.naturalKeyHashes,
        );
        log.info(`[selfhost] ${m.config.mappingId}: operator chose 'keep' for ${matched} moved item(s) at once`);
        const kept: ManyKeptAccepted = {
          status: 'ok',
          action: 'keep',
          matched,
          ...decisionEffectFields(movesKeptEffect(matched)),
        };
        return sendJson(res, 200, kept);
      }
      /**
       * THE SAME GROUP DECISION, IN THE EDITION WITH NOBODY TO PHONE.
       *
       * The managed API grew `POST /migrations/:id/failures` after the live
       * MKCOL fix left 82 items parked for a defect that no longer existed.
       * Leaving the appliance with only the per-item press would be the same
       * button meaning two different things — hard rule 5 — in the edition
       * whose owner cannot ask somebody to run SQL for them.
       *
       * Matched before the per-item route below only for readability: the two
       * patterns differ in segment count and cannot both match one URL.
       */
      const failureGroupMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/failures$/.exec(req.url)
          : null;
      if (failureGroupMatch) {
        const id = decodeURIComponent(failureGroupMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        // Read as the managed route reads it (`failure-group.ts`), the category
        // and all. One web bundle serves both editions (ADR-0026), so a field
        // only one of them reads is a button that does something different
        // depending on who deployed it: the appliance would drop the category,
        // widen the press to the whole domain, and change more rows than the
        // count on screen promised.
        const asked = failureGroupAsked(await readJson(req).catch(unlessRefused({})));
        if (!asked.ok) return writeRefusal(res, 400, asked.refusal);
        const { action, match } = asked;
        const { naturalKeyHashes, ...said } = match;
        const matched = await ledger.resolveFailureGroup(
          m.config.tenantId as TenantId,
          m.mailboxMappingId as MappingId,
          action,
          match,
        );
        if (action === 'retry' && matched > 0) {
          await cursorStore.startOver(m.config.tenantId as TenantId, m.mailboxMappingId as MappingId);
        }

        log.info(
          `[selfhost] ${m.config.mappingId}: operator chose '${action}' for a group ` +
            `(${JSON.stringify(said)}${naturalKeyHashes === undefined ? '' : `, ${naturalKeyHashes.length} of them by key`}) — ${matched} item(s) changed`,
        );
        const answer: GroupDecisionAccepted = {
          status: 'ok',
          action,
          matched,
          match: said,
          ...decisionEffectFields(failureGroupEffect(action, matched)),
        };
        return sendJson(res, 200, answer);
      }
      const failureMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/failures\/([^/]+)\/(retry|accept)$/.exec(req.url)
          : null;
      if (failureMatch) {
        await drain(req);
        const id = decodeURIComponent(failureMatch[1]!);
        const hash = decodeURIComponent(failureMatch[2]!);
        const action = failureMatch[3] as FailureAction;
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        const applied = await ledger.resolveFailure(
          m.config.tenantId as TenantId,
          m.mailboxMappingId as MappingId,
          hash,
          action,
        );
        // False means there is no FAILED row under that key — it succeeded in
        // the meantime, or someone already decided. Saying "not found" beats
        // reporting a decision that did not happen.
        if (!applied) {
          return writeRefusal(res, 404, {
            error: 'failure_not_found',
            message:
              'No unresolved failure under that natural key. It may have succeeded on a later pass, or already ' +
              'been retried or accepted.',
          });
        }

        if (action === 'retry') {
          // A parked item does not hold the cursor back, so by now the source
          // may not be listing it as changed. Cursors are non-authoritative
          // (ADR-0020): starting over costs one full, still-idempotent re-scan
          // and guarantees the item is put back in front of the loop.
          await cursorStore.startOver(m.config.tenantId as TenantId, m.mailboxMappingId as MappingId);
        }

        log.info(`[selfhost] ${m.config.mappingId}: operator chose '${action}' for item ${hash.slice(0, 12)}`);
        return sendJson(res, 200, {
          status: 'ok',
          action,
          naturalKeyHash: hash,
          ...decisionEffectFields(failureEffect(action)),
        });
      }
      // Run history for one mapping (workplan 0026 T3 row 23 -- the runs
      // panel). Same RunReport contract as the managed edition, produced by
      // the ledger's own reader, so the panel shows the same thing wherever
      // it runs. The rows exist because runMapping() above opens one per
      // pass; until this route, the appliance WROTE history nobody could
      // read -- the 2026-08-09 session diagnosed a failed domain from log
      // tails while these rows held the answer.
      const runsMatch =
        req.method === 'GET' && req.url ? /^\/mappings\/([^/]+)\/runs$/.exec(req.url) : null;
      if (runsMatch) {
        const id = decodeURIComponent(runsMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        // The ledger keys runs by the mailbox_mapping row id, not the config
        // mappingId -- same translation every other read here makes.
        const { runs, truncated } = await withTenant(
          persistenceBackend.driver,
          m.config.tenantId as string,
          async (tdb) =>
            new RunStore(tdb).listRunsWithEvents(
              m.config.tenantId as TenantId,
              m.mailboxMappingId as MappingId,
            ),
        );
        return sendJson(res, 200, { runs, truncated });
      }
      if (req.method === 'GET' && req.url === '/discovery') {
        const out: Record<string, DiscoveryRecord[]> = {};
        for (const m of mappings) {
          out[m.config.mappingId] = await discoveryStore.getDiscovery(
            m.config.tenantId as TenantId,
            m.mailboxMappingId as MappingId,
          );
        }
        return sendJson(res, 200, out);
      }
      // POST /mappings/:id/domains/:domain/stop and …/resume — stop or resume one
      // data type (0128 T4, T5 slice 3b). D4: the stop is kept in the
      // appliance's own database, not in its configuration file. The ledger's
      // own door checks, writes and records, as managed's routes press it; no
      // peak, since the appliance bills nothing.
      const stopMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/domains\/([^/]+)\/(stop|resume)$/.exec(req.url)
          : null;
      if (stopMatch) {
        await drain(req);
        const id = decodeURIComponent(stopMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const domain = decodeURIComponent(stopMatch[2]!);
        if (!(DISCOVERY_DOMAINS as readonly string[]).includes(domain)) {
          return writeRefusal(res, 400, { error: 'invalid_domain', message: `Name one data type: ${DISCOVERY_DOMAINS.join(', ')}.` });
        }
        const action = stopMatch[3] as 'stop' | 'resume';
        const stop = action === 'stop';
        const tenantId = m.config.tenantId as string;
        const outcome = await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
          stopOrResumePath(tdb, tenantId, {
            mappingId: m.mailboxMappingId,
            domain: domain as DiscoveryDomain,
            stop,
            actor: 'operator',
          }),
        );
        if ('refused' in outcome) {
          if (outcome.refused === 'not_found') return writeRefusal(res, 404, UNKNOWN_MAPPING);
          return writeRefusal(
            res,
            409,
            { error: `${action}_refused`, message: pathStopRefusalReason(outcome, domain as DiscoveryDomain) },
            { refused: outcome.refused },
          );
        }
        if (outcome.changed) {
          log.info(`[selfhost] ${m.config.mappingId}: ${domain} ${stop ? 'stopped' : 'resumed'} by operator`);
        }
        return sendJson(res, 200, { id, domain, stopped: stop, changed: outcome.changed });
      }

      // POST /mappings/:id/address-changes/apply — *Apply the new addresses
      // here too* (ADR-0055; workplan 0168 D5), through the ledger's own door,
      // as managed's route. The person on this loopback page is its owner, so
      // the press is the operator's, as its decisions are. The body names the
      // table the page showed (`{ digest }`, S5 (d)): 409 when it moved since,
      // 400 when it names none, both in both languages, as managed answers.
      const applyMatch =
        req.method === 'POST' && req.url ? /^\/mappings\/([^/?]+)\/address-changes\/apply$/.exec(req.url) : null;
      if (applyMatch) {
        const body = (await readJsonOrNone(req)) as { digest?: unknown } | undefined;
        const id = decodeURIComponent(applyMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const shown = body?.digest;
        if (typeof shown !== 'string' || !/^[0-9a-f]{64}$/.test(shown)) {
          return writeRefusal(res, 400, {
            error: 'digest_required',
            message: ADDRESS_PRESS_NAMES_NO_TABLE.en,
            messageNl: ADDRESS_PRESS_NAMES_NO_TABLE.nl,
          });
        }
        const tenantId = m.config.tenantId as string;
        const applied = await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
          applyNewAddressesHere(tdb, tenantId, m.mailboxMappingId, 'operator', shown),
        );
        if (applied === null) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        if (applied.moved) {
          return writeRefusal(
            res,
            409,
            { error: 'address_table_moved', message: ADDRESS_TABLE_MOVED.en, messageNl: ADDRESS_TABLE_MOVED.nl },
            { digest: applied.digest, rows: applied.rows },
          );
        }
        log.info(`[selfhost] ${m.config.mappingId}: new addresses applied here too by operator (${applied.rows} row(s))`);
        return sendJson(res, 200, { id, applied: true, digest: applied.digest, rows: applied.rows });
      }

      // POST /mappings/:id/domains/:domain/end and …/keep — end or keep one data
      // type where its migration ends (0128 T3, T5 slice 7; D3, D4, D8): the
      // same choice managed's routes offer, through the ledger's own door. With
      // every data type ended the migration is done, and this appliance stops
      // scheduling it and says so once, as its Finish does; a data type kept
      // copying brings the schedule back.
      const endingMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/domains\/([^/?]+)\/(end|keep)(?:\?(.*))?$/.exec(req.url)
          : null;
      if (endingMatch) {
        await drain(req);
        const id = decodeURIComponent(endingMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const domain = decodeURIComponent(endingMatch[2]!);
        if (!(DISCOVERY_DOMAINS as readonly string[]).includes(domain)) {
          return writeRefusal(res, 400, { error: 'invalid_domain', message: `Name one data type: ${DISCOVERY_DOMAINS.join(', ')}.` });
        }
        const ending = endingMatch[3] as PathEnding;
        const force = new URLSearchParams(endingMatch[4] ?? '').get('force') === 'true';
        const tenantId = m.config.tenantId as string;
        const failures =
          ending === 'end'
            ? await ledger.listFailures(tenantId as TenantId, m.mailboxMappingId as MappingId, domain as DiscoveryDomain)
            : [];
        const outcome = await withTenant(persistenceBackend.driver, tenantId, (tdb) =>
          endOrKeepPath(tdb, tenantId, {
            mappingId: m.mailboxMappingId,
            domain: domain as DiscoveryDomain,
            ending,
            actor: 'operator',
            force,
            unresolvedFailures: failures.filter((f) => f.needsDecision).length,
          }),
        );
        if ('refused' in outcome) {
          if (outcome.refused === 'not_found') return writeRefusal(res, 404, UNKNOWN_MAPPING);
          // One of only the last 90 days in this edition's words: there is no
          // *Copy everything* to press here (2026-12-23).
          const why =
            outcome.refused === 'recent_only'
              ? ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED
              : pathEndingRefusalReason(outcome, domain as DiscoveryDomain);
          return writeRefusal(
            res,
            409,
            { error: `${ending}_refused`, ...messagePair(why) },
            { ...outcome, ...(outcome.refused === 'unresolved_failures' ? { forceable: true } : {}) },
          );
        }
        if (outcome.changed) {
          log.info(`[selfhost] ${m.config.mappingId}: ${domain} ${ending === 'end' ? 'ended' : 'kept copying'} by operator`);
          if (outcome.migration?.to === 'done') {
            unscheduleMapping(m);
            await tell({ kind: 'migration_finished', mapping: mappingRef(m.config) });
          } else if (ending === 'keep') {
            scheduleMapping(m);
          }
        }
        return sendJson(res, 200, { id, domain, ending, ...outcome });
      }

      // PUT /mappings/:id {status: 'continuous'} — the continuous lane's door
      // (workplan 0128 D4 (a): the appliance gets the same choice). The Finish
      // page's *Keep copying* sent the same request to both editions, and this
      // edition answered it 404, so the lane could be chosen only on managed.
      // The page now keeps each data type through its own door above (0128
      // T5, slice 7b); this one stays the whole migration's, for a caller of
      // the API. Decided by the rule managed's update door asks
      // (`updateTransition`), and written through the ledger's own door with
      // its paths and audit record. Only the lane is entered here: every other
      // move has its own door on this edition (Start, Finish, and the operator
      // CLI's cutover), and a status update must not become a second one.
      const laneMatch = req.method === 'PUT' && req.url ? /^\/mappings\/([^/?]+)$/.exec(req.url) : null;
      if (laneMatch) {
        const body = (await readJsonOrNone(req)) as Record<string, unknown> | undefined;
        const id = decodeURIComponent(laneMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const to = body?.status;
        if (typeof to !== 'string' || Object.keys(body ?? {}).some((k) => k !== 'status')) {
          return writeRefusal(res, 400, {
            error: 'invalid_request',
            message:
              "This door takes a status and nothing else: send {\"status\": \"continuous\"} to keep " +
              'copying after the cutover. The rest of a mapping is its file. Nothing was changed.',
          });
        }
        const from = await mappingStatus(m);
        // Not into the lane while it copies only the last 90 days (workplan 0170 D8).
        const transition = updateTransition(from, to, undefined, m.config.recentOnly !== undefined);
        if ('refuse' in transition) {
          // The hint, which names the door that does what was asked, ends the
          // sentence, as the API says it (0182 T3); `code` stays beside it.
          return writeRefusal(
            res,
            409,
            { error: 'lifecycle_refused', ...transitionRefused(transition, ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_SWITCHED_OVER) },
            { code: transition.code },
          );
        }
        if (!transition.apply) {
          return sendJson(res, 200, { id, status: from, changed: false });
        }
        if (to !== 'continuous') {
          const reason =
            `On this appliance '${to}' has its own door: Start (POST /mappings/{id}/start), Finish ` +
            "(POST /mappings/{id}/finish), or the operator CLI's cutover. This one enters the " +
            'continuous lane only. Nothing was changed.';
          return writeRefusal(res, 409, { error: 'lifecycle_refused', message: reason }, { code: 'own_door' });
        }
        // No `onSlotsTaken`: the appliance bills nothing, and keeps no peak.
        await applyMappingStatusChange(persistenceBackend.driver, m.config.tenantId as string, {
          mappingId: m.mailboxMappingId,
          from,
          to,
          actor: 'operator',
          via: 'update',
        });
        // Scheduled as Start schedules: the lane runs passes by definition, and
        // every firing still asks `passesRunNow` before it copies anything.
        scheduleMapping(m);
        log.info(`[selfhost] ${m.config.mappingId}: keeps copying after its cutover (continuous lane)`);
        return sendJson(res, 200, { id, status: to, changed: true });
      }

      // GET /mappings/:id/destination-space — free space at each destination,
      // read live before Start (workplan 0171 T9), the same shape managed's
      // `GET /api/migrations/:id/destination-space` answers. Read-only:
      // each writer is opened, asked, and closed; nothing is stored.
      const spaceMatch =
        req.method === 'GET' && req.url ? /^\/mappings\/([^/]+)\/destination-space$/.exec(req.url) : null;
      if (spaceMatch) {
        const id = decodeURIComponent(spaceMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);
        const discovered = await discoveryStore.getDiscovery(
          m.config.tenantId as TenantId,
          m.mailboxMappingId as MappingId,
        );
        const pools = await readDestinationSpace(
          destinationOpenersFromConfig(m.config, ledgerOptions),
          needFromDiscovery(discovered),
          { where: m.config.mappingId },
        );
        return sendJson(res, 200, { mappingId: id, pools });
      }

      const startMatch = req.method === 'POST' && req.url ? /^\/mappings\/([^/]+)\/start$/.exec(req.url) : null;
      if (startMatch) {
        await drain(req);
        const id = decodeURIComponent(startMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        const status = await mappingStatus(m);
        const transition = startTransition(status);
        if ('conflict' in transition) {
          // Past the cutover: the API's code and sentence for the same
          // refusal (0182 T4).
          return writeRefusal(res, 409, { error: 'after_cutover', ...messagePair(transition.conflict) });
        }
        if (transition.activate) {
          // Through the ledger's own door (0128 T5, slice 2a): the status, its
          // paths and the audit record in one transaction, as managed's Start
          // writes them. A raw UPDATE left the paths behind and no record.
          // No `onSlotsTaken`: the appliance bills nothing, and its database
          // keeps no month's peak (only the managed chain makes one).
          await applyMappingStatusChange(persistenceBackend.driver, m.config.tenantId as string, {
            mappingId: m.mailboxMappingId,
            from: status,
            to: 'active',
            actor: 'operator',
            via: 'start',
          });
          log.info(`[selfhost] ${m.config.mappingId}: activated by operator`);
        }
        scheduleMapping(m);
        if (transition.activate) {
          // The first pass runs NOW, not at the next cron firing.
          //
          // `scheduleMapping` arms croner, and croner's first firing is the
          // next one the expression names — so an operator who chose a
          // quarter-hourly cadence pressed a button that said "The migration
          // is running" and then watched nothing happen for up to fifteen
          // minutes. The cadence is how often it REPEATS; it was never meant
          // to be how long the first one is postponed. (The managed edition
          // already behaves this way: its tick treats a mapping that has
          // never run as due immediately.)
          //
          // Through `runOnce`, which shares `InProcessScheduler`'s
          // single-flight per jobId with the schedule armed one line above —
          // so a cron firing landing in the same moment COALESCES with this
          // pass rather than running a second one beside it. Not awaited: a
          // full pass is minutes long and this is an HTTP request. `runMapping`
          // catches and reports its own failures (notification + run row), so
          // there is no error here to lose.
          void scheduler.runOnce(m.config.mappingId, runMapping(m));
          log.info(`[selfhost] ${m.config.mappingId}: first pass started on activation`);
        }
        // JSON, not the Post/Redirect/Get it used to answer with. That 303 was
        // for the hand-rolled HTML form on the old confirm page; the React
        // screen that replaced it (ADR-0026) calls this with fetch, and a
        // redirect there is silently followed to a page nobody asked for.
        // `activated` distinguishes a first click from an idempotent second one.
        return sendJson(res, 200, {
          status: 'ok',
          action: 'start',
          mappingId: m.config.mappingId,
          activated: transition.activate,
          effect: transition.activate
            ? 'The migration is running: the first pass has started. It syncs on its schedule ' +
              'from then on, and will report anything that needs a decision.'
            : 'This migration was already running; nothing changed.',
        });
      }

      // Finish the migration: stop syncing, stop reporting, change nothing.
      //
      // The end of the shadow sync, and the last step of the cutover flow. The
      // mapping goes to 'done' and is unscheduled, so the source stops being
      // watched — no more copying, and no more drift/deletion/move reporting.
      // Everything already on the target stays exactly as it is: this changes
      // what the tool does NEXT, never what it has written.
      //
      // Refused while items are still awaiting a decision in the failure queue,
      // because finishing over those quietly turns "still working on it" into
      // "this is what you got". `?force=true` overrides, and the refusal carries
      // the count so that choice is an informed one.
      const finishMatch =
        req.method === 'POST' && req.url
          ? /^\/mappings\/([^/]+)\/finish(?:\?(.*))?$/.exec(req.url)
          : null;
      if (finishMatch) {
        await drain(req);
        const id = decodeURIComponent(finishMatch[1]!);
        const force = new URLSearchParams(finishMatch[2] ?? '').get('force') === 'true';
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        const status = await mappingStatus(m);
        const failures = await ledger.listFailures(
          m.config.tenantId as TenantId,
          m.mailboxMappingId as MappingId,
        );
        const unresolved = failures.filter((f) => f.needsDecision).length;
        // Not while it copies only the last 90 days (workplan 0170 D8). No test
        // marker: this edition has no test migrations.
        const transition = finishTransition(status, unresolved, force, undefined, m.config.recentOnly !== undefined);

        if ('refuse' in transition) {
          // As the API says Finish refused (0182 T3): the sentence that was
          // `error`, then what was its hint, and `code` beside them.
          return writeRefusal(
            res,
            409,
            { error: 'finish_refused', ...transitionRefused(transition, ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED) },
            { code: transition.code },
          );
        }
        if (transition.finish === false) {
          const already: FinishAccepted = {
            status: 'ok',
            action: 'finish',
            alreadyDone: true,
            effect: 'This migration was already finished; nothing changed.',
          };
          return sendJson(res, 200, already);
        }

        // Through the ledger's own door, as Start is: the paths end with the
        // migration, and the record says whether it was forced.
        await applyMappingStatusChange(persistenceBackend.driver, m.config.tenantId as string, {
          mappingId: m.mailboxMappingId,
          from: status,
          to: 'done',
          actor: 'operator',
          via: 'finish',
          ...(unresolved > 0 ? { forced: true } : {}),
        });
        unscheduleMapping(m);
        log.warn(
          `[selfhost] ${m.config.mappingId}: FINISHED by operator — no longer syncing` +
            (unresolved > 0 ? ` (forced over ${unresolved} unresolved failure(s))` : ''),
        );
        // Once, on the real transition: the repeat path above answers
        // `alreadyDone` and returns before reaching here, so finishing twice
        // cannot send twice (0030 T2).
        await tell({ kind: 'migration_finished', mapping: mappingRef(m.config) });

        const finished: FinishAccepted = {
          status: 'ok',
          action: 'finish',
          mappingId: m.config.mappingId,
          ...(unresolved > 0 ? { leftUnmigrated: unresolved } : {}),
          effect:
            'The migration is finished. This mapping no longer syncs, and drift, deletions and ' +
            'moves are no longer reported for it. Nothing was added to or removed from the ' +
            'target — what is there now is what stays.',
          // Keep copying per data type is the way back into copying (0128 T5,
          // slice 7b); the hand edit stays the one way back before the cutover.
          ifYouNeedToResume:
            'To copy again, keep a data type copying on the Finish page: it runs in the continuous ' +
            'lane, where deletions at the old provider are no longer mirrored. To retire the mapping ' +
            "for good, remove it from the config directory. Setting its mailbox_mapping.status back " +
            "to 'active' and restarting the appliance takes it back before its cutover.",
        };
        return sendJson(res, 200, finished);
      }

      // Run a pass NOW, and answer when it has finished.
      //
      // "Sync now" is a thing operators ask for on its own — after fixing a
      // credential, after resolving a failure, or simply to see the effect of a
      // change without waiting for the cron to come round. It is also what makes
      // the e2e suite bearable: the fixture's schedule is `* * * * *`, so every
      // "wait for the next pass" in a test was up to 60 SECONDS of sleeping, and
      // the two slowest gates are mostly made of those waits.
      //
      // `scheduler.runOnce` is single-flight per mapping id, so this can never
      // start a second concurrent pass: if the cron is already mid-pass, this
      // call joins that one and returns when it finishes. That also means the
      // pass you get back may have STARTED BEFORE your request — a caller that
      // needs a pass which observed a specific change must re-check and, if
      // necessary, ask again. The e2e helpers do exactly that rather than
      // assuming one call is enough.
      const runNowMatch =
        req.method === 'POST' && req.url ? /^\/mappings\/([^/]+)\/run$/.exec(req.url) : null;
      if (runNowMatch) {
        await drain(req);
        const id = decodeURIComponent(runNowMatch[1]!);
        const m = mappings.find((x) => x.config.mappingId === id);
        if (!m) return writeRefusal(res, 404, UNKNOWN_MAPPING);

        // Only a mapping whose passes run NOW syncs, and `runsPassesNow` is the
        // one authority on that — asked through `passesRunNow`, as the startup
        // scan and the per-pass re-read ask it, so "Sync now" can never
        // disagree with the schedule about whether this mapping copies.
        //
        // Refusing here rather than running anyway keeps one rule about when
        // data moves: a paused mapping is awaiting the operator's green light,
        // and a finished one is finished.
        const status = await mappingStatus(m);
        if (!(await passesRunNow(m))) {
          // A paused mapping under the API's code for *Sync now* on one
          // (`paused`); any other under `not_running`, as the data types'
          // doors say a migration that does not run. The sentence that was
          // `error`, then what was its hint (0182 T4).
          return writeRefusal(res, 409, {
            error: status === 'paused' ? 'paused' : 'not_running',
            message: sentenceThenHint(
              `Mapping is '${status}', which does not run passes`,
              status === 'paused'
                ? 'Confirm the migration first (POST /mappings/{id}/start).'
                : // NOT "cutover or done" any more, and the change is the
                  // point of 0117 T1: `continuous` is also after cutover and
                  // it DOES sync. Naming the states that stop, rather than
                  // the phase, keeps this sentence true as states are added.
                  status === 'cutover'
                  ? 'A mapping in cutover syncs from execute until its grace period ends, if it ' +
                    'was running when the cutover was executed, and this one does not now; a ' +
                    'continuous one keeps going.'
                  : 'A finished mapping has stopped syncing; a continuous one keeps going, and ' +
                    'this one is not.',
            ),
          });
        }

        // No pass begins then, and the press would be taken and do nothing.
        if (await anotherStartsOver(m)) return writeRefusal(res, 409, ANOTHER_STARTS_OVER);

        const startedAt = Date.now();
        askedFor.add(m.config.mappingId);
        await scheduler.runOnce(m.config.mappingId, runMapping(m));
        return sendJson(res, 200, {
          status: 'ok',
          action: 'run',
          mappingId: m.config.mappingId,
          tookMs: Date.now() - startedAt,
          note:
            'A pass has completed. Because runs are single-flight per mapping, this may have ' +
            'been a pass already in progress when you asked — read /status to see what it did.',
        });
      }
      // An address nothing here answers: the API's code for it, and the
      // sentence that was `error` (0182 T4).
      return writeRefusal(res, 404, { error: 'route_not_found', message: 'Not found.' });
    } catch (err) {
      // A body over the limit (`request-body.ts`) is the caller's: 413, and the
      // connection closes after it, so what is left of the body is never read
      // as a next request.
      if (err instanceof BodyTooLarge) {
        log.warn(`[selfhost] refused a ${req.method} to ${loggableUrl(req.url)}: its body is over ${err.limit} bytes.`);
        res.setHeader('connection', 'close');
        return writeRefusal(res, 413, {
          error: 'body_too_large',
          message: 'The request body is too large for this appliance.',
        });
      }
      // So is a body that is not JSON, where its door has no answer of its own,
      // and one with a text that nothing here can store (workplan 0178, A1).
      if (err instanceof BodyNotJson) return writeRefusal(res, 400, NOT_JSON);
      if (err instanceof BodyUnstorable) return writeRefusal(res, 400, unstorableRefusal(err.found));
      // Log it, with the stack, before answering. A failing request used to
      // leave NOTHING in the container logs: the message went into the response
      // body and nowhere else, so the diagnostics artifact — the only thing we
      // get back from a self-hosted run — showed a healthy-looking appliance
      // next to a bare 500. Hard rule 9: the cause has to survive somewhere.
      //
      // The stack stays server-side. Stacks carry filesystem layout, and driver
      // errors can quote a connection string, neither of which belongs in an
      // HTTP body (workplan 0010 T4, secret hygiene). Nor does the message: a
      // database error's says the statement's values (`Failed query: …
      // params: …`, workplan 0168). The answer is a sentence with a reference,
      // as the API's `serverFault` gives, and the reference finds the line and
      // the event on the appliance's log page. In the one shape, through the
      // writer's 500 case (0182 T7): the API's catch's code, `unhandled`, and
      // the sentence as `message`, where it was `error`, so the web says it as
      // it says every fault of ours. The URL as the API's access log keeps it
      // (`loggableUrl`): a row of the address changes is named by its old
      // address, which becomes `:key`.
      const ref = newReference();
      log.error(`[selfhost] ${req.method} ${loggableUrl(req.url)} failed [ref ${ref}]:`, err);
      // Not awaited: `recordAppEvent` never throws, and the answer does not wait.
      void recordAppEvent({ level: 'error', event: 'selfhost.request_failed', reference: ref });
      return writeFault(res, {
        error: 'unhandled',
        message:
          'Something went wrong answering this request — this is a fault in the appliance, not ' +
          `something your input caused. Reference ${ref}: its log has the detail under it.`,
      });
    }
  });

  await new Promise<void>((resolve) => server.listen(port, host, resolve));
  const boundPort = (server.address() as { port: number }).port;
  log.info(`[selfhost] status server on http://${host}:${boundPort}`);
  log.info(`[selfhost] answers to ${describeAllowlist(allowedHosts)}`);
  // The bind IS the auth boundary (services/edition.ts): off localhost,
  // everything is exposed — the UI and the destructive routes (apply,
  // finish) alike. Deliberate LAN binds are legitimate; silent ones are how
  // an appliance ends up operable by the whole office, so say it at boot.
  if (host !== '127.0.0.1' && host !== '::1' && host !== 'localhost') {
    log.warn(
      `[selfhost] bound to ${host}: the appliance has NO authentication — ` +
        `anyone who can reach port ${boundPort} can operate it, including ` +
        `apply and finish. Keep this behind your own firewall.`,
    );
  }

  return {
    port: boundPort,
    notifier,
    stop: () => shutdown(server, handles, persistenceBackend),
  };
}

/**
 * Graph's and Gmail's answers for Finish's addresses (0171 T10): two public
 * hosts, asked with `flooredFetch`, which holds both to TLS 1.3 (workplan
 * 0185 T2) and is otherwise the `fetch` the appliance asks every host with.
 */
const finishHttp: HttpClient = {
  async request({ url, method, headers }) {
    const r = await flooredFetch(url, { method, headers });
    return { status: r.status, body: await r.text(), headers: {} };
  },
};

/** One MX check per ten seconds per mapping (0171 §7.3). */
const mxPace = new MxCheckPace();

/**
 * A mapping the config directory does not carry, under the API's code for the
 * same refusal (workplan 0182 T4), and in its words: English and Dutch at
 * every door (2026-12-24), where all but the address press said *Unknown
 * mapping.* to a Dutch reader too.
 */
const UNKNOWN_MAPPING = {
  error: 'migration_not_found',
  message: NO_SUCH_MIGRATION_HERE.en,
  messageNl: NO_SUCH_MIGRATION_HERE.nl,
} as const;

/** What the MX check's pace says, as the API and the Finish page say it (0182 T3, group 1). */
const MX_CHECK_PACED = { error: 'mx_check_paced', message: 'Checked a moment ago; try again in a few seconds.' } as const;

/**
 * A decision whose body is not JSON, under the door's own code, in the API's
 * sentence for the same refusal (`unreadable-body.ts`): `message` is never an
 * error's own text (0182 §3), and the parser's said where it stopped reading.
 */
const NOT_JSON = { error: 'invalid_json', message: 'The request body could not be read as JSON.' } as const;

function sendJson(res: ServerResponse, code: number, body: unknown): void {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

/** Consume and discard a request body (the start form POSTs no fields we need). */
function drain(req: IncomingMessage): Promise<void> {
  return new Promise((resolve, reject) => {
    req.on('data', () => {});
    req.on('end', () => resolve());
    req.on('error', reject);
  });
}

async function shutdown(
  server: Server,
  handles: readonly ScheduleHandle[],
  db: { close: () => Promise<void> },
): Promise<void> {
  // Stop scheduling new passes; single-flight means no pass overlaps, so any
  // in-flight pass runs to completion (persisting its cursors) before we exit.
  for (const h of handles) h.stop();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db.close();
}

/**
 * A hint to print next to a startup failure we know the shape of.
 *
 * Only one so far, and it cost a full e2e cycle to diagnose from the raw error:
 * `EACCES … mkdir '/data/state/pglite'`. That message names the path and the
 * syscall and is still not enough, because the cause is not in the container at
 * all — Docker seeds a fresh named volume with the ownership of the image
 * directory it covers, so a volume created by an image that never made
 * `/data/state` comes up owned by root, and the appliance runs as uid 10001.
 *
 * Returns the hint rather than replacing the error, and the caller logs both:
 * a guess that turned out to be wrong must not be the only thing an operator
 * sees (hard rule 9). Anything unrecognised gets nothing, deliberately — a hint
 * for every error is a hint for none.
 */
/**
 * The lost-ledger warning for an ACTIVE mapping with an empty ledger
 * (ADR-0020 / 0026 T1 item 5). Pure so the wording is testable; returns
 * undefined when there is nothing to say. Zero rows on an active mapping is
 * a warning and not an action because it has an innocent cause too — a first
 * pass still running — and the recovery (reindex) belongs to the operator.
 */
export function lostLedgerWarning(mappingId: string, ledgerRows: number): string | undefined {
  if (ledgerRows > 0) return undefined;
  return (
    `${mappingId} is active but its ledger holds ZERO rows. If this install has synced ` +
    'before, the ledger was lost (wiped volume, restored disk) — the ledger is a rebuildable ' +
    'cache (ADR-0020): run the worker CLI\'s `reindex --tenant <t> --mapping <m> --yes` to ' +
    'adopt what the target already holds before the next pass re-copies it. If this mapping ' +
    'has genuinely never completed a pass, this warning is expected and will stop once one has.'
  );
}

/**
 * The hint above, in words that keep the data. Until 2026-12-24 its first
 * advice was `docker compose down -v`, without a word about the database that
 * deletes; and it gave it for the config folder too, which is the host's own,
 * mounted read-only, and only has to be readable.
 */
export function startupHint(
  err: unknown,
  configDir = process.env.CONFIG_DIR ?? DEFAULT_CONFIG_DIR,
): string | undefined {
  const e = err as { code?: string; path?: string } | null;
  if (e?.code !== 'EACCES' || !e.path) return undefined;
  if (!relative(configDir, e.path).startsWith('..')) {
    return (
      `The appliance cannot read ${e.path}. In Docker, where it runs as uid 10001, that is your own ` +
      'folder deploy/selfhost/config/, mounted read-only. Make it readable for everyone (`chmod 755` ' +
      'the folder, `chmod 644` each file in it), and start the appliance again.'
    );
  }
  return (
    `The appliance cannot write to ${e.path}. ` +
    'In Docker, where it runs as uid 10001, that usually means the volume mounted there is owned by ' +
    'root — which happens when it was created by an image that did not itself create the directory. ' +
    'Give the volume to the appliance, which keeps what is in it: ' +
    '`docker run --rm -v ownpace-selfhost_appdata:/data alpine chown -R 10001:10001 /data` ' +
    '(`docker volume ls` shows its name, if yours is another), and start the appliance again. ' +
    'Do not remove the volume for this: `down -v` deletes the appliance\'s database, and with it ' +
    'the record of everything it has copied.'
  );
}

// CLI entrypoint (skipped when imported by tests).
const invokedPath = process.argv[1];
if (invokedPath && import.meta.url === `file://${invokedPath}`) {
  start()
    .then((handle) => {
      const graceful = () => {
        log.info('[selfhost] shutting down…');
        handle.stop().then(() => process.exit(0)).catch(() => process.exit(1));
      };
      process.on('SIGTERM', graceful);
      process.on('SIGINT', graceful);
    })
    .catch((err) => {
      log.error('[selfhost] failed to start:', err);
      const hint = startupHint(err);
      if (hint) log.error(`[selfhost] ${hint}`);
      process.exit(1);
    });
}
