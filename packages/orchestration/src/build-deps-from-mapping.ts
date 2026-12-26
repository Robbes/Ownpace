// Copyright 2026 The Ownpace authors (Apache-2.0)
// Build dependencies from database-stored connections with encrypted credentials.
// Used by the managed jobs (on pg-boss, in the worker) to construct real source/target connectors.

import { Pool } from 'pg';
import { eq, and } from 'drizzle-orm';

import {
  type ReconcileDeps,
  type MappingConfig,
  type SourceConnector,
  type TargetWriter,
  type ThrottleLimiter,
  type ThrottleConfigMapping,
  createThrottleLimiterFromMapping,
  DEFAULT_THROTTLE_CONFIG,
  imapDownloadPlan,
  type TenantId,
  type MappingId,
  type SourceConfig,
  type TargetConfig,
  type FileSource,
  DEFAULT_CONCURRENCY,
  parseDropboxSource,
  parseGoogleDriveSource,
  type ProviderClientEnv,
  microsoftTenant,
  log,
  sourceAuthorityFor,
  sourceStillDecides,
  type PathPhaseOf,
  mailsGuestsItself,
  calendarsOf,
  type CalendarsSetting,
  withoutTheMigrationsOwn,
} from '@openmig/shared';
import { withDeploymentApplication } from './deployment-application.ts';
import { connection as connectionTable, mailbox as mailboxTable, PgByteBudget, PgRateBudget, readAddressChangesApplied, readPathPhases } from '@openmig/ledger';
import {
  createTokenProvider,
  cirruxDriveNotConnected,
  type ArchiveStore,
  type ImapByteMeter,
} from '@openmig/connectors';
import type { CalendarSyncDeps, ContactSyncDeps, FileSyncDeps } from '@openmig/core';
import {
  buildCalendarSource,
  buildCalendarTarget,
  buildTaskSource,
  buildTaskTarget,
  buildContactSource,
  buildFileSource,
  type CalendarSourceOptions,
} from './dav-factories.ts';
import { davEndpointFromCreds, fileEndpointFromCreds } from './dav-endpoint.ts';
import { schedulingRecorder } from './target-scheduling.ts';
import { buildContactTargetFor, contactTargetProtocol } from './contact-target-factory.ts';
import { buildFileTargetFor, fileTargetProtocol, type CirruxDriveDeps } from './file-target-factory.ts';
import {
  STORED_GOOGLE_CREDENTIAL_NAMES,
  buildGoogleDriveSourceFrom,
} from './drive-source-factory.ts';
import {
  STORED_DROPBOX_CREDENTIAL_NAMES,
  buildDropboxSourceFrom,
} from './dropbox-source-factory.ts';
import {
  STORED_BOX_CREDENTIAL_NAMES,
  buildBoxSourceFrom,
} from './box-source-factory.ts';
import { archiveStoreInTarget, buildArchiveSourceFrom } from './archive-source-factory.ts';
import { STORED_GMAIL_CREDENTIAL_NAMES, buildGmailSourceFrom } from './gmail-source-factory.ts';
import {
  STORED_GOOGLE_DAV_CREDENTIAL_NAMES,
  buildGoogleCalendarDavSourceFrom,
  buildGoogleContactsDavSourceFrom,
} from './google-dav-source-factory.ts';
import {
  STORED_GOOGLE_TASKS_CREDENTIAL_NAMES,
  buildGoogleTasksSourceFrom,
} from './google-tasks-source-factory.ts';
import {
  STORED_GRAPH_FIELD_NAMING,
  buildGraphCalendarSourceFrom,
  buildGraphTodoSourceFrom,
  buildGraphContactsSourceFrom,
  buildGraphDriveSourceFrom,
  type GraphDomainEndpoint,
  type GraphEntraCredsAsFound,
} from './graph-domain-source-factory.ts';
import { sourceFaceBuilder, type SourceFaceBuilder } from './source-face-builders.ts';
import {
  CredentialRefusalError,
  grantWithdrawnRefusal,
  organisationClosedRefusal,
  publishedEndpoint,
  isProviderAccountKind,
  storesItsMailServer,
  signsInToMailApart,
  mailLoginOf,
  missingMailLogin,
  cirruxDeploymentClient,
  grantedTargetFacesOf,
  hasCirruxDriveGrant,
  type CirruxClientEnv,
} from '@openmig/shared';
import { microsoftTokenEndpoint, parseRecentOnly, type RecentOnlySetting } from '@openmig/shared';
import { PgLedger, PgCursorStore, organisationIsOpen, plainDb, tenantScopedDb, withTenant, type PgDatabase } from '@openmig/ledger';
import { SecretStore } from '@openmig/core/secret-store';
import { mailboxMapping } from '@openmig/ledger';
import { HANDED_BY_THE_CALLER, withClose, type WithClose } from './deps-lifecycle.ts';
import { refuseDomainTheTargetCannotCarry } from './pass-domain-refusal.ts';
import { largestFileBytesFromEnv } from './largest-file-setting.ts';
import {
  STORED_CREDENTIAL_NAMES,
  buildGraphMailSourceFrom,
  buildImapSourceFrom,
  withGraphFallback,
} from './mail-source-factory.ts';
import { buildJmapTargetFrom, buildImapDavTargetFrom } from './mail-target-factory.ts';
import { markedOnlyCalendar, markedOnlyContacts, markedOnlyFiles, markedOnlyMail } from './marked-only.ts';
import { accountAddressesOf, addressChangesForPass } from './address-changes-for-pass.ts';
import { rememberSoverinKind, soverinTargetForPass } from './soverin-pass.ts';
import { measureSoverinKind } from './soverin-kind.ts';
import { microsoftGrantHome, microsoftSuccessorKeeper } from './microsoft-grant-keeper.ts';

/** Where Microsoft's new refresh token is stored (`TokenProviderConfig.keepSuccessor`). */
type KeepSuccessor = (successor: string, redeemed: string) => Promise<void>;

/**
 * The mapping's OWN credentials merged over the connection's, key by key
 * (workplan 0108 T4, migration 0032).
 *
 * One function because there are two credential paths — `buildDepsFromMapping`
 * for mail and `loadDomainConnections` for calendar, contacts and files — and
 * a migrator's grant that worked for their mail but not their calendar would
 * be a bug found by a customer rather than by us.
 *
 * **Which half wins, and why.** The client id and secret belong to the account
 * OWNER and are configured once on a connection that several mappings may
 * share. The refresh token belongs to the person being migrated and is true of
 * one mapping only. So the mapping's keys win where it has them, and the
 * connection's stand everywhere else — which means an owner rotating their
 * client secret does not invalidate anybody's grant, and a migrator re-granting
 * does not touch anybody else's mapping.
 *
 * Target credentials are never merged: nothing grants a target through a link,
 * and a function that silently accepted `'target'` would be a place for that to
 * start happening by accident.
 */
function mergeMappingCredentials(
  role: 'source' | 'target',
  connectionCreds: Record<string, string>,
  mappingSecretRef: string | null | undefined,
): Record<string, string> {
  if (role !== 'source' || !mappingSecretRef) return connectionCreds;
  return { ...connectionCreds, ...SecretStore.decryptCredentials(mappingSecretRef) };
}

/**
 * A grant the person took back stops every reader of the source HERE
 * (workplan 0108 T8 (c), ledger migration 0063).
 *
 * Before any credential is merged, and for the reason the merge above makes
 * dangerous: with the migrator's grant deleted, the connection's own keys stand
 * alone, and where the connection holds a token of its own the pass would read
 * the account on it — the one thing the person has just said no to — without a
 * line anywhere saying so. Every path that opens a source comes through one of
 * the two builders below (a pass, a preflight count, a deletion, the cutover's
 * gate), so refusing in both is refusing everywhere.
 *
 * By name, in both languages, and written for the owner, who can act on it.
 */
export function refuseAWithdrawnGrant(mapping: { readonly grantWithdrawnAt: Date | null }): void {
  if (mapping.grantWithdrawnAt) {
    throw new CredentialRefusalError(grantWithdrawnRefusal(mapping.grantWithdrawnAt));
  }
}

/**
 * A closed organisation is read by nobody, HERE too (workplan 0085 T2; the
 * owner's report of 2026-09-28).
 *
 * The tick starts no pass for it and a pass under way stops before its next
 * data type. This is the backstop for everything else that builds a reader of
 * its accounts: a discovery, a verification, a confirmation, an apply, a
 * cutover's gate, and a retry of any of them queued before the close. Asked
 * before the withdrawal and before any credential is decrypted or merged,
 * from the organisation's status, as the tick and the pass ask it
 * (`organisationIsOpen`). A reopen sets the status back, and the builders
 * build again.
 *
 * Without the days: they are the managed edition's (`tenant_closure`), and
 * this package is the appliance's too. The doors in the managed API name them.
 *
 * An ordinary error, so the task fails and the plane retries it; each retry is
 * refused here again. A verification, a confirmation and a cutover's gate open
 * their targets through `fanOutTargets`, which leaves out a data type it cannot
 * open. This refusal it passes through instead (`target-fan-out.ts`), so none
 * of them records a verdict for a closed organisation.
 */
export function refuseAClosedOrganisation(open: boolean): void {
  if (!open) {
    throw new CredentialRefusalError(organisationClosedRefusal({ closedAt: null, purgeAfter: null }));
  }
}

/**
 * Every credential a SOURCE has, in priority order (ADR-0041, owner decision
 * 2026-09-01 — option B).
 *
 * Three layers now, lowest first:
 *
 *   1. the DEPLOYMENT'S own application, where it configured one for the
 *      provider this connection's kind belongs to;
 *   2. the connection's stored credentials;
 *   3. the migrator's own grant for this mapping (0108 T4).
 *
 * The bottom layer is a FALLBACK rather than an override, for the reason
 * ADR-0041 exists: a customer who registered their own application and typed
 * its credentials keeps using it, and a deployment-wide default that quietly
 * replaced theirs would take that choice away.
 *
 * **WHICH APPLICATION IS A TABLE, not a nesting.** This used to nest the
 * fillers by hand — Dropbox around Google — and when Microsoft arrived in
 * workplan 0114 it kept the two it was born with. A `microsoft` row that took
 * the grant button therefore reached every Graph face with no `clientId`, and
 * all five refused *"clientId is not set (the Entra app registration id)"*
 * from inside the pass, on a connection whose Test had just measured 25
 * messages and 3.8 GB through the same account. `deployment-application.ts`
 * carries the table now, keyed on `GRANT_PROVIDERS`, so a fourth provider
 * fails to compile there rather than silently not being filled here — and the
 * kind gate it applies is load-bearing, since Dropbox and Box store their own
 * pairs under the same `clientId`/`clientSecret` names.
 *
 * ONE FUNCTION FOR BOTH PATHS, like the merge it wraps: the mail path and
 * `loadDomainConnections` both come through here, and a client that worked for
 * somebody's calendar and not their mail is a bug a customer finds.
 *
 * Exported for `the-application-a-stored-row-leans-on.unit.test.ts`, which
 * asks this seam and the probe's the same question and compares the answers —
 * the two disagreeing is what "Test passed, the run refused" is made of.
 */
export function sourceCredentialsFor(
  kind: string,
  role: 'source' | 'target',
  connectionCreds: Record<string, string>,
  mappingSecretRef: string | null | undefined,
  env: ProviderClientEnv = process.env,
): Record<string, string> {
  return mergeMappingCredentials(
    role,
    withDeploymentApplication(kind, connectionCreds, env),
    mappingSecretRef,
  );
}

/**
 * THE QUESTION A PASS ASKS AGAIN BEFORE IT CONCLUDES ANYTHING (2026-10-05):
 * does this data type's source still decide what exists?
 * `SourceAuthority.stillTheAuthority`, from the one reader every gate asks,
 * read afresh in the tenant's scope on the caller's pool each time it is
 * asked, for the data type the deps are built for. The answer at the start
 * is read beside it, from the same reader; a cutover executed while the pass
 * runs is what the second reading is for.
 */
function stillTheAuthorityOf(pool: Pool, tenantId: string, mappingId: string, domain: string): () => Promise<boolean> {
  return () =>
    withTenant(pool, tenantId, async (txDb) =>
      sourceStillDecides(await readPathPhases(txDb, tenantId, mappingId), domain),
    );
}

/**
 * Build dependencies from database-stored connections with encrypted credentials.
 *
 * This is the job-oriented version that:
 * 1. Loads the source and target connections from the database, filtered by tenant
 * 2. Decrypts credentials using the secret store
 * 3. Constructs the same ReconcileDeps as buildDeps()
 * 
 * SECURITY: every query in this function runs inside withTenant() on `pool`,
 * the pool the caller handed in, and so does every statement of the ledger and
 * cursor stores it builds (`tenantScopedDb`, workplan 0138 T1 parts 2 and 3).
 * It opens no handle of its own. Row security binds those scopes when `pool`
 * connects as `app_user` or drops to it, as the managed tasks' pool does since
 * 0138 T1's second step (`openTaskPools`, APP_DATABASE_URL): there the
 * database keeps the scope to this tenant whatever a query's own filter says.
 * On a superuser's pool (the operator's CLI on the owner's URL) each query's
 * own `tenantId` filter is what holds (docs/rls-guide.md, "Where row security
 * holds today"). The rate and byte budgets get a plain handle on the same
 * pool: their tables have no row security, by design.
 * The tenantId must come from an authenticated request.
 *
 * @param pool - PostgreSQL pool the caller owns and ends; the deps' close() leaves it open
 * @param tenantId - The tenant ID (from authenticated API request)
 * @param mappingId - The mapping ID to track (not used for config loading)
 * @returns ReconcileDeps with real source/target connectors
 * @throws Error if tenantId is missing, connections not found, or credentials unavailable
 */
export async function buildDepsFromMapping(
  pool: Pool,
  tenantId: string,
  mappingId: string
): Promise<WithClose<ReconcileDeps>> {
  // SECURITY: Fail closed if tenantId is missing or invalid
  if (!tenantId || typeof tenantId !== 'string') {
    throw new Error('tenantId is required and must be a valid UUID');
  }

  // Every store below runs each statement inside withTenant for this tenant,
  // on the pool the caller handed in (workplan 0138 T1 parts 2 and 3). It used
  // to open a second handle of its own from TEST_DATABASE_URL || DATABASE_URL,
  // outside withTenant, whatever pool the caller had.
  const db = tenantScopedDb(pool, tenantId);
  // The budgets' tables carry no row security by design (ledger 0024, 0030).
  const budgets = plainDb(pool);

  // Validate mapping exists and belongs to tenant: its own tenant_id filter,
  // inside the tenant's scope.
  const mappings = await db.select()
    .from(mailboxMapping)
    .where(
      and(
        eq(mailboxMapping.tenantId, tenantId),
        eq(mailboxMapping.id, mappingId)
      )
    );

  if (mappings.length === 0) {
    throw new Error('Mapping not found or access denied');
  }
  // Mail's own phase (0128 T5), read by the one reader every gate asks, so
  // this pass and the pass's stop check cannot disagree about it; and whether
  // the organisation is open (0085 T2), in the same transaction.
  const { open, mailPhase } = await withTenant(pool, tenantId, async (txDb) => ({
    open: await organisationIsOpen(txDb, tenantId),
    mailPhase: (await readPathPhases(txDb, tenantId, mappingId))?.phaseOf('email'),
  }));
  refuseAClosedOrganisation(open);
  refuseAWithdrawnGrant(mappings[0]!);
  if (mailPhase === undefined) {
    throw new Error('Mapping not found or access denied');
  }

  // Load connections and credentials WITHIN tenant context. Row security binds
  // here on an app_user pool, which the managed tasks pass since 0138 T1.
  const { sourceConfig, targetConfig, sourceCredentials, targetCredentials, targetKind, sourceGrantHome } = await withTenant(pool, tenantId, async (txDb) => {
    // THE MAPPING'S OWN connections, mailbox → connection (tenant-filtered), with
    // the tenant-role row only as a logged fallback for legacy rows whose
    // mailboxes carry no connection id. "The tenant's first source row" was
    // survivable while a tenant could only hold one; the moment the wizard can
    // also create a `google_drive` source connection, an unordered first row
    // can be the wrong PROVIDER, and the mail pass would open Drive
    // credentials and refuse — nondeterministically, by planner mood.
    const viaMailbox = async (mailboxId: string | null) => {
      if (!mailboxId) return undefined;
      const rows = await txDb
        .select()
        .from(connectionTable)
        .innerJoin(mailboxTable, eq(mailboxTable.connectionId, connectionTable.id))
        .where(and(eq(mailboxTable.id, mailboxId), eq(connectionTable.tenantId, tenantId)));
      return rows[0]?.connection;
    };
    const byRole = async (role: 'source' | 'target') => {
      const rows = await txDb
        .select()
        .from(connectionTable)
        .where(and(eq(connectionTable.tenantId, tenantId), eq(connectionTable.role, role)));
      if (rows[0]) {
        log.warn(
          `[deps] mapping ${mappingId}: its ${role} mailbox names no connection; falling back ` +
            `to the tenant's first ${role} connection row. Fine for a single-connection ` +
            'tenant; ambiguous the moment there are two.',
        );
      }
      return rows[0];
    };

    const mapping = mappings[0]!;
    const sourceConnection =
      (await viaMailbox(mapping.sourceMailboxId)) ?? (await byRole('source'));
    if (!sourceConnection) {
      throw new Error(`Source connection not found for tenant: ${tenantId}`);
    }
    const targetConnection =
      (await viaMailbox(mapping.targetMailboxId)) ?? (await byRole('target'));
    if (!targetConnection) {
      throw new Error(`Target connection not found for tenant: ${tenantId}`);
    }
    
    // Parse connector configs from the connection config JSONB
    const sourceConfig = sourceConnection.config as unknown as SourceConfig;

    // Decrypt source credentials
    let sourceCredentials: Record<string, string>;
    if (sourceConnection.secretRef) {
      sourceCredentials = SecretStore.decryptCredentials(sourceConnection.secretRef);
    } else {
      // Fallback: credentials stored in config (unencrypted - for migration/testing only)
      const configObj = sourceConnection.config as Record<string, unknown>;
      if (configObj.credentials && typeof configObj.credentials === 'object') {
        sourceCredentials = configObj.credentials as Record<string, string>;
      } else if (mapping.sourceSecretRef) {
        // A mapping whose only credentials are its migrator's: the connection
        // carries the owner's client and nothing else, or nothing at all.
        sourceCredentials = {};
      } else {
        throw new Error('Source connection has no credentials');
      }
    }
    // Where its refresh token was read, so that Microsoft's successor is
    // stored there (ADR-0052, amended 2026-12-22). Asked before the merge
    // below, which no longer tells whose a token was.
    const sourceGrantHome = microsoftGrantHome(
      { mappingId, connectionId: sourceConnection.id },
      sourceConnection.secretRef ? sourceCredentials : undefined,
      mapping.sourceSecretRef,
    );
    // The migrator's own grant wins, key by key (workplan 0108 T4). Same
    // function the per-domain path uses, so a grant cannot work for somebody's
    // mail and not their calendar.
    sourceCredentials = sourceCredentialsFor(
      sourceConnection.kind,
      'source',
      sourceCredentials,
      mapping.sourceSecretRef,
    );
    
    // Decrypt target credentials
    let targetCredentials: Record<string, string>;
    if (targetConnection.secretRef) {
      targetCredentials = SecretStore.decryptCredentials(targetConnection.secretRef);
    } else {
      const configObj = targetConnection.config as Record<string, unknown>;
      if (configObj.credentials && typeof configObj.credentials === 'object') {
        targetCredentials = configObj.credentials as Record<string, string>;
      } else {
        throw new Error('Target connection has no credentials');
      }
    }

    // The mail TargetConfig is resolved BY KIND at this one seam (0106 T4b):
    // a protocol row's config already IS the writer's shape, while the
    // `soverin` ACCOUNT row stores its mail face as mailHost/mailPort —
    // turned into the imap-dav shape here, or refused naming the missing
    // field. Kind resolves protocol at the edge and nowhere downstream (the
    // #597 guard).
    const targetConfig = mailTargetConfigFromConnection(
      targetConnection.kind,
      targetConnection.config as Record<string, unknown>,
      targetCredentials,
    );

    return {
      sourceConfig,
      targetConfig,
      sourceCredentials,
      targetCredentials,
      // The kind, for the writer's password below: a kind that signs in to
      // mail apart hands the writer its mailbox's login, never its sync login
      // (workplan 0161 T1).
      targetKind: targetConnection.kind,
      sourceGrantHome,
    };
  });
  
  // Build the MappingConfig from source/target configs
  const mappingConfig: MappingConfig = {
    tenantId,
    mappingId,
    source: sourceConfig,
    target: targetConfig,
  };
  
  // Build throttle limiter from mapping config
  // Extract throttle configs from domains if present
  const throttleConfigMapping: ThrottleConfigMapping = {};
  if (mappingConfig.domains) {
    for (const [domainName, domainConfig] of Object.entries(mappingConfig.domains)) {
      if (domainConfig?.throttleConfig) {
        throttleConfigMapping[domainName] = domainConfig.throttleConfig;
      }
    }
  }
  // The STORED per-mapping choice (migration 0017) answers first: this
  // edition's create path never writes `domains`, so until that column
  // existed the limiter parameter was armed and never fed. The shape is the
  // appliance's `throttleConfig`, validated by the shared parser at create.
  const storedThrottle = mappings[0]?.throttleConfig as
    | Partial<import('@openmig/shared').ThrottleConfig>
    | null
    | undefined;
  const throttleLimiter = tenantThrottleLimiter(budgets, tenantId, storedThrottle, throttleConfigMapping);

  // The daily DOWNLOAD meter for the mail source's endpoint (workplan 0090
  // T3). Which endpoints get one is `imapDownloadPlan`'s decision — keyed by
  // HOST, so a plain imap-oauth2 connection pointed at imap.gmail.com is
  // metered exactly like the gmail kind, and any other server gets no
  // invented cap. Pg-backed for the same reason as the rate budget above:
  // the ceiling belongs to the tenant's account at the provider, and every
  // runner spends against the one row.
  //
  // The ACCOUNT kind's mail face IS Gmail's IMAP endpoint (workplan 0106 T3b),
  // so it gets the same meter and must: 0090's ceiling belongs to Google's
  // server, not to the row shape that reached it. Leaving `google` out here
  // would have been the quiet version of this change — a mail migration that
  // works, spends against an unmetered budget, and gets the account locked out
  // exactly where the single-purpose kind would have refused first.
  const imapHost =
    mappingConfig.source.type === 'gmail' || mappingConfig.source.type === 'google'
      ? 'imap.gmail.com'
      : mappingConfig.source.type === 'imap-oauth2'
        ? mappingConfig.source.host
        : undefined;
  const downloadPlan = imapDownloadPlan(imapHost, storedThrottle?.downloadBytesPerDay);
  const byteMeter: ImapByteMeter | undefined = downloadPlan
    ? {
        budget: new PgByteBudget(budgets, { bytesPerDay: downloadPlan.bytesPerDay }),
        tenantId,
        provider: downloadPlan.provider,
      }
    : undefined;

  // Build source connector with decrypted credentials. A test migration's
  // marker wraps it last, over Gmail's view-folders when it is Gmail
  // (`MarkedOnly`, workplan 0162): every reader of this mapping's mail, a
  // pass, a count, an apply, gets the marked source from here.
  const source = markedOnlyMail(
    buildSourceConnectorFromCredentials(
      mappingConfig.source,
      sourceCredentials,
      throttleLimiter,
      byteMeter,
      sourceGrantHome ? microsoftSuccessorKeeper(pool, tenantId, sourceGrantHome) : undefined,
    ),
    mappings[0]!.testMarker,
  );
  
  // Build target writer with decrypted credentials: the MAIL login, which for
  // a kind that signs in to mail apart is the mailbox's own (workplan 0161 T1).
  const target = buildTargetWriterFromCredentials(
    mappingConfig.target,
    mailCredentialsOf(targetKind, targetCredentials),
  );
  
  // Create ledger and cursor store, each statement in the tenant's scope.
  const ledger = new PgLedger(db);
  const cursors = new PgCursorStore(db);

  // close() is kept for the callers' `finally`; the pool is theirs to end.
  return withClose(
    {
      tenantId: tenantId as ReconcileDeps['tenantId'],
      mappingId: mappingId as ReconcileDeps['mappingId'],
      // Mail's own phase (0117 D4, 0128 T5). The mail domain's stake in it is
      // the largest: its ONLY deletion evidence is the owner's bin, so after
      // its cutover that scan is what must not happen.
      ...sourceAuthorityFor(mailPhase.phase),
      stillTheAuthority: stillTheAuthorityOf(pool, tenantId, mappingId, 'email'),
      ...(mappings[0]!.targetFolderPrefix
        ? { targetFolderPrefix: mappings[0]!.targetFolderPrefix }
        : {}),
      source,
      target,
      ledger,
      cursors,
      // The same meter the connector spends, handed to the loop as its gate
      // (0090 T4): one instance, one row, so the state the gate reads is the
      // state every runner's fetches moved.
      ...(byteMeter ? { downloadMeter: byteMeter } : {}),
      // The shared default, not a literal. This path is the MANAGED edition's,
      // and its `?? 4` was written independently of the three other copies of
      // the same number — so retuning the default anywhere else would have left
      // the managed service pushing customers' servers at a different rate from
      // the appliance, with nothing to say so (hard rule 5).
      concurrency: mappingConfig.concurrency ?? DEFAULT_CONCURRENCY,
    },
    HANDED_BY_THE_CALLER,
  );
}

/**
 * THE MAIL SOURCE OF AN ACCOUNT THAT IS IN NO MIGRATION (workplan 0188 §12;
 * ADR-0056's amendment log).
 *
 * A list of who writes can be made from an account before it is in any
 * migration, so its mailbox has to be opened with no migration to build it
 * from. This builds the account's mail source from its own row, with what
 * `buildDepsFromMapping` gives a pass's:
 *
 *  - a closed organisation is refused before a credential is read (0085 T2);
 *  - the account's own credentials, over the deployment's application where
 *    it has one (`sourceCredentialsFor`), and no migrator's grant: there is
 *    no migration whose grant it could be. An account that holds no sign-in
 *    of its own (one saved for a person to connect) builds nothing here;
 *  - Microsoft's new refresh token is stored back on the account
 *    (`microsoftSuccessorKeeper`, ADR-0052), as a pass stores it, so a
 *    reading never leaves the account with a token Microsoft has replaced;
 *  - the organisation's rate budget and, on Gmail's endpoint, its daily
 *    download meter: the same rows a pass spends against.
 *
 * NOT HERE, and why: a test migration's marker. A marker is a migration's
 * (ADR-0053), so an account in no migration has none, and the door refuses
 * a test organisation before this is asked (`accountListMayBe`). And nothing
 * but the source: no target, no ledger of items, no cursor of a pass. The
 * source still only reads.
 *
 * Every query runs inside `withTenant` on the caller's pool, filtered by the
 * tenant itself as well.
 */
export async function buildMailSourceForAccount(
  pool: Pool,
  tenantId: string,
  connectionId: string,
): Promise<WithClose<{ readonly source: SourceConnector }>> {
  if (!tenantId || typeof tenantId !== 'string') {
    throw new Error('tenantId is required and must be a valid UUID');
  }
  const { open, account } = await withTenant(pool, tenantId, async (txDb) => {
    const rows = await txDb
      .select()
      .from(connectionTable)
      .where(and(eq(connectionTable.tenantId, tenantId), eq(connectionTable.id, connectionId)));
    return { open: await organisationIsOpen(txDb, tenantId), account: rows[0] };
  });
  refuseAClosedOrganisation(open);
  if (account === undefined || account.role !== 'source') {
    throw new Error('Account not found or access denied');
  }
  if (!account.secretRef) {
    throw new Error('Source connection has no credentials');
  }
  const own = SecretStore.decryptCredentials(account.secretRef);
  const credentials = sourceCredentialsFor(account.kind, 'source', own, null);
  // Only ever the account's own row: there is no migration to hold a grant.
  const grantHome = microsoftGrantHome({ mappingId: '', connectionId }, own, null);
  const config = account.config as unknown as SourceConfig;

  const budgets = plainDb(pool);
  const throttleLimiter = tenantThrottleLimiter(budgets, tenantId, undefined, {});
  const imapHost =
    config.type === 'gmail' || config.type === 'google'
      ? 'imap.gmail.com'
      : config.type === 'imap-oauth2'
        ? config.host
        : undefined;
  const downloadPlan = imapDownloadPlan(imapHost, undefined);
  const byteMeter: ImapByteMeter | undefined = downloadPlan
    ? {
        budget: new PgByteBudget(budgets, { bytesPerDay: downloadPlan.bytesPerDay }),
        tenantId,
        provider: downloadPlan.provider,
      }
    : undefined;

  const source = buildSourceConnectorFromCredentials(
    config,
    credentials,
    throttleLimiter,
    byteMeter,
    grantHome ? microsoftSuccessorKeeper(pool, tenantId, grantHome) : undefined,
  );
  return withClose({ source }, HANDED_BY_THE_CALLER);
}

/**
 * Load source + target connection config/credentials/kind — THE MAPPING'S OWN
 * connections, resolved mapping → mailbox → connection, inside withTenant and
 * filtered by tenant (row security binds only on an app_user pool: see
 * buildDepsFromMapping).
 *
 * It used to take the tenant's first row per role, with no ORDER BY. One
 * mapping per tenant made that look correct; the moment a tenant has two —
 * mail from O365 and files from Google Drive is the shape that forced this —
 * "first" is whichever row the planner returns, and a pass could open the
 * WRONG PROVIDER'S credentials. The mapping has named its connections since
 * the 0001 baseline (via its mailboxes); this finally reads them.
 *
 * The tenant-role row remains as a FALLBACK, not a preference: legacy rows
 * created before mailboxes carried a connection id would otherwise stop
 * building at all, and a fallback that only fires when the mapping cannot
 * answer is exactly as safe as what every one of those tenants runs today.
 */
async function loadDomainConnections(
  pool: Pool,
  tenantId: string,
  mappingId: string,
): Promise<{
  source: {
    config: Record<string, unknown>;
    creds: Record<string, string>;
    kind: string;
    id: string;
    /** Where Microsoft's new refresh token is stored, when the source's token is on a row (ADR-0052). */
    keepSuccessor?: KeepSuccessor;
  };
  target: {
    config: Record<string, unknown>;
    creds: Record<string, string>;
    kind: string;
    id: string;
    /** What the row's last Test measured (ledger 0029), for a Soverin row's kind (0175 §5.4). */
    qualification: unknown;
  };
  targetFolderPrefix?: string;
  /** The mapping's stored throttle choice, for `tenantThrottleLimiter`. */
  throttleConfig?: Partial<import('@openmig/shared').ThrottleConfig> | null;
  /** Each data type's phase, for `sourceAuthorityFor` (0117 D4, 0128 T5). */
  phaseOf: PathPhaseOf;
  /** A test migration's marker (migration 0070, workplan 0162), or null. */
  testMarker: string | null;
  /** When the migration was made, read with its phases: its start, for the address table (ADR-0055). */
  createdAt?: Date;
  /** Which calendars somebody else shares are copied; absent, all of them (workplan 0171 T6). */
  calendars?: CalendarsSetting;
}> {
  return withTenant(pool, tenantId, async (txDb) => {
    const mappingRows = await txDb
      .select({
        sourceMailboxId: mailboxMapping.sourceMailboxId,
        targetMailboxId: mailboxMapping.targetMailboxId,
        targetFolderPrefix: mailboxMapping.targetFolderPrefix,
        sourceConfigOverride: mailboxMapping.sourceConfigOverride,
        targetConfigOverride: mailboxMapping.targetConfigOverride,
        sourceSecretRef: mailboxMapping.sourceSecretRef,
        grantWithdrawnAt: mailboxMapping.grantWithdrawnAt,
        // Selected here so the non-mail faces get the SAME budget the mail
        // path has always had (2026-09-07) — the column existed, this query
        // just never asked for it.
        throttleConfig: mailboxMapping.throttleConfig,
        // Asked for by name for the same reason: a column this query does
        // not select is one the four faces it builds never hear of (0162).
        testMarker: mailboxMapping.testMarker,
      })
      .from(mailboxMapping)
      .where(and(eq(mailboxMapping.tenantId, tenantId), eq(mailboxMapping.id, mappingId)));
    const mapping = mappingRows[0];
    // Each data type's phase, from the one reader every gate asks (0128 T5):
    // the same answer as the status above today, and the right one once a
    // data type can be cut over on its own.
    const phases = await readPathPhases(txDb, tenantId, mappingId);
    if (!mapping || !phases) {
      throw new Error(`Mapping not found or access denied: ${mappingId}`);
    }
    refuseAClosedOrganisation(await organisationIsOpen(txDb, tenantId));
    refuseAWithdrawnGrant(mapping);

    const load = async (role: 'source' | 'target') => {
      const mailboxId = role === 'source' ? mapping.sourceMailboxId : mapping.targetMailboxId;
      let conn;
      if (mailboxId) {
        const viaMapping = await txDb
          .select()
          .from(connectionTable)
          .innerJoin(mailboxTable, eq(mailboxTable.connectionId, connectionTable.id))
          .where(and(eq(mailboxTable.id, mailboxId), eq(connectionTable.tenantId, tenantId)));
        conn = viaMapping[0]?.connection;
      }
      if (!conn) {
        const rows = await txDb
          .select()
          .from(connectionTable)
          .where(and(eq(connectionTable.tenantId, tenantId), eq(connectionTable.role, role)));
        conn = rows[0];
        if (conn) {
          log.warn(
            `[deps] mapping ${mappingId}: its ${role} mailbox names no connection; falling ` +
              `back to the tenant's first ${role} connection row. Fine for a ` +
              'single-connection tenant; ambiguous the moment there are two.',
          );
        }
      }
      if (!conn) {
        throw new Error(`${role} connection not found for tenant: ${tenantId}`);
      }
      /**
       * The connection's config, with this mapping's own answers merged OVER
       * it (migration 0021).
       *
       * A shared connection says as whom we sign in; the mapping says whose
       * data and where — a Box subject, a Drive root folder, a Dropbox root
       * path. Without this merge, reusing a connection silently inherited its
       * root, so "same account, different folder" needed a duplicate
       * connection holding the same secret twice.
       *
       * Override-over-connection, key by key: an absent key keeps whatever the
       * connection said, so nothing changes for the mappings that have no
       * override (every one created before this).
       */
      const override = (role === 'source'
        ? mapping.sourceConfigOverride
        : mapping.targetConfigOverride) as Record<string, unknown> | null;
      const config = {
        ...((conn.config ?? {}) as Record<string, unknown>),
        // Not the migration's own settings that are kept beside the source's
        // (the 90 days, the calendars): no connector is ever handed those.
        ...withoutTheMigrationsOwn(override),
      };
      let creds: Record<string, string>;
      if (conn.secretRef) {
        creds = SecretStore.decryptCredentials(conn.secretRef);
      } else if (config.credentials && typeof config.credentials === 'object') {
        creds = config.credentials as Record<string, string>;
      } else if (role === 'source' && mapping.sourceSecretRef) {
        // A mapping whose ONLY credentials are its migrator's — the connection
        // was created for the link flow and never carried a secret of its own.
        creds = {};
      } else {
        throw new Error(`${role} connection has no credentials`);
      }
      // Where the source's refresh token was read, so that Microsoft's
      // successor is stored there (ADR-0052, amended 2026-12-22), asked
      // before the merge, which no longer tells whose a token was.
      const grantHome =
        role === 'source'
          ? microsoftGrantHome({ mappingId, connectionId: conn.id }, conn.secretRef ? creds : undefined, mapping.sourceSecretRef)
          : undefined;
      return {
        config,
        creds: sourceCredentialsFor(conn.kind, role, creds, mapping.sourceSecretRef),
        ...(grantHome ? { keepSuccessor: microsoftSuccessorKeeper(pool, tenantId, grantHome) } : {}),
        kind: conn.kind,
        // The row itself, for the one target whose credential a pass writes
        // back: Cirrux Drive's rotating sign-in (workplan 0160 T5, ADR-0052).
        id: conn.id,
        qualification: conn.qualification ?? null,
      };
    };
    return {
      source: await load('source'),
      target: await load('target'),
      ...(mapping.targetFolderPrefix ? { targetFolderPrefix: mapping.targetFolderPrefix } : {}),
      throttleConfig: mapping.throttleConfig as
        | Partial<import('@openmig/shared').ThrottleConfig>
        | null,
      phaseOf: phases.phaseOf,
      testMarker: mapping.testMarker,
      ...(phases.createdAt !== undefined ? { createdAt: phases.createdAt } : {}),
      ...((calendars) => (calendars ? { calendars } : {}))(calendarsOf(mapping.sourceConfigOverride)),
    };
  });
}

/**
 * THE TENANT'S RATE BUDGET, BUILT THE ONE WAY (workplan 0082 T5).
 *
 * Extracted 2026-09-07 because only ONE of the two builders had it. The mail
 * path built this; `buildDomainDepsFromMapping` — the builder behind calendar,
 * contact, file and task, for the preflight AND for every non-mail sync pass —
 * built nothing, and the four source builders it calls did not even accept a
 * limiter. Every Graph source guards its backoff with `if (this.throttleLimiter)`,
 * so with none supplied a 429 stopped being a pause and became an error:
 *
 *     Failed to list drive items: 429 - activityLimitReached — The request has
 *     been throttled
 *
 * on the owner's preflight, 2026-09-07, against a OneDrive his connection card
 * had measured at 4 folders and 3.8 GB minutes earlier. The preflight is where
 * he saw it; the pass is where it would have cost him, one failed item per
 * throttled request across 3.8 GB.
 *
 * The same fan-out shape as the Entra clientId that morning: the mail path was
 * wired, the four faces added after it were not. One function now, called by
 * both, so a sixth caller inherits it rather than re-deciding it.
 *
 * The budget is Pg-backed because it belongs to the TENANT's quota at the
 * provider, not to one pass: the worker runs each pass in a process of its own
 * (as Trigger.dev did), so
 * an in-process bucket would be one private copy of a singular limit (SAD §13
 * specifies one multi-tenant Entra app for every customer).
 *
 * Built unconditionally: "no custom limits" never meant "no limits", it meant
 * the defaults, and the defaults are what the shared budget enforces.
 */
export function tenantThrottleLimiter(
  /** A plain handle (`plainDb`): the budget's table has no row security, by design. */
  db: PgDatabase,
  /**
   * THIS DEPLOYMENT'S TENANT, and the reason this parameter is second rather
   * than optional (2026-09-08).
   *
   * The budget is per (tenant, provider), and until today nothing supplied the
   * tenant: `PgRateBudget.acquire` took it from the connector, and every
   * connector passes a label of its own instead — `dav`, or Entra's `common`.
   * This seam is the nearest caller that actually knows, exactly as it is for
   * `PgByteBudget`, whose meter has been handed `tenantId` here all along.
   *
   * Required, so the next builder cannot omit it: an optional tenant is how
   * the first one came to be missing.
   */
  tenantId: string,
  stored: Partial<import('@openmig/shared').ThrottleConfig> | null | undefined,
  throttleConfigMapping: ThrottleConfigMapping = {},
): ReturnType<typeof createThrottleLimiterFromMapping> {
  const storedThrottle = operatorsThrottle(stored);
  const sharedBudget = new PgRateBudget(db, {
    tenantId,
    requestsPerSecond:
      storedThrottle?.requestsPerSecond ?? DEFAULT_THROTTLE_CONFIG.requestsPerSecond,
  });
  return storedThrottle
    ? createThrottleLimiterFromMapping({ mapping: storedThrottle }, {}, sharedBudget)
    : createThrottleLimiterFromMapping(throttleConfigMapping, {}, sharedBudget);
}

/**
 * A stored throttle, held to the operator's defaults (workplan 0143 T2c).
 *
 * The managed doors no longer take a `throttleConfig` from the organisation,
 * but a row written before they refused it may still carry one. Its
 * `requestsPerSecond` and `maxConcurrent` can lower the defaults, never raise
 * them: those spend a budget every organisation shares. Everything else in it
 * reads as stored; the download ceiling is `imapDownloadPlan`'s to hold.
 */
export function operatorsThrottle(
  stored: Partial<import('@openmig/shared').ThrottleConfig> | null | undefined,
): Partial<import('@openmig/shared').ThrottleConfig> | null | undefined {
  if (!stored) return stored;
  return {
    ...stored,
    requestsPerSecond: Math.min(
      stored.requestsPerSecond ?? DEFAULT_THROTTLE_CONFIG.requestsPerSecond,
      DEFAULT_THROTTLE_CONFIG.requestsPerSecond,
    ),
    maxConcurrent: Math.min(
      stored.maxConcurrent ?? DEFAULT_THROTTLE_CONFIG.maxConcurrent,
      DEFAULT_THROTTLE_CONFIG.maxConcurrent,
    ),
  };
}

/**
 * Build domain-specific sync dependencies from database-stored connections.
 *
 * Mail delegates to buildDepsFromMapping (IMAP/JMAP). Calendar/contact/file build
 * the native DAV source connectors + engine target writers from the stored
 * connection config + decrypted credentials — credentials are passed directly
 * (never via env) so the managed path is per-tenant safe. Built on `pool`, the
 * caller's, like the mail builder: the connection load inside withTenant, the
 * ledger and cursor stores on `tenantScopedDb`, the rate budget on a plain
 * handle (workplan 0138 T1 parts 2 and 3). Row security binds those scopes on
 * an app_user pool, which the managed tasks pass since 0138 T1's second step;
 * on a superuser's, each query's own tenant filter is what separates tenants.
 */
export function buildDomainDepsFromMapping(pool: Pool, tenantId: string, mappingId: string, domain: 'mail'): Promise<WithClose<ReconcileDeps>>;
export function buildDomainDepsFromMapping(pool: Pool, tenantId: string, mappingId: string, domain: 'calendar'): Promise<WithClose<CalendarSyncDeps>>;
export function buildDomainDepsFromMapping(pool: Pool, tenantId: string, mappingId: string, domain: 'contact'): Promise<WithClose<ContactSyncDeps>>;
export function buildDomainDepsFromMapping(pool: Pool, tenantId: string, mappingId: string, domain: 'file'): Promise<WithClose<FileSyncDeps>>;
/** Tasks: the calendar shapes, because on the wire a task IS a calendar object (0113). */
export function buildDomainDepsFromMapping(pool: Pool, tenantId: string, mappingId: string, domain: 'task'): Promise<WithClose<CalendarSyncDeps>>;

export async function buildDomainDepsFromMapping(
  pool: Pool,
  tenantId: string,
  mappingId: string,
  domain: 'mail' | 'calendar' | 'contact' | 'file' | 'task',
): Promise<WithClose<ReconcileDeps | CalendarSyncDeps | ContactSyncDeps | FileSyncDeps>> {
  if (domain === 'mail') {
    return buildDepsFromMapping(pool, tenantId, mappingId);
  }

  // On the caller's pool, as the mail builder is: nothing opened here, so a
  // refusal below has nothing to release (workplan 0138 T1 part 2).
  const db = tenantScopedDb(pool, tenantId);
  const ledger = new PgLedger(db);
  const cursors = new PgCursorStore(db);
  const tId = tenantId as TenantId;
  const mId = mappingId as MappingId;

  const {
    source: src,
    target: loadedTarget,
    targetFolderPrefix,
    throttleConfig,
    phaseOf,
    // A test migration's marker (workplan 0162): each branch below wraps the
    // source it builds in `MarkedOnly` when it is set, so every reader of
    // this mapping's calendar, contacts, files or tasks sees the marked set.
    testMarker,
    // Which calendars that somebody else shares it copies (workplan 0171 T6).
    calendars,
    // Its start, for the address table: an event over by then keeps its addresses.
    createdAt,
  } = await loadDomainConnections(pool, tenantId, mappingId);
  // A SOVERIN MAILBOX'S CALENDARS, CONTACTS AND TASKS GO WHERE ITS KIND
  // NAMES (workplan 0175 §5.4, D6 (a)): the root and the login its Test
  // recorded, measured once here, before the DAV faces, for a row tested
  // before 0175. Files are not a Soverin face (`refuseDomainTheTargetCannotCarry`
  // below), and mail is built by `buildDepsFromMapping`, on the same IMAP for
  // both kinds.
  const tgt =
    domain === 'calendar' || domain === 'task' || domain === 'contact'
      ? await soverinTargetForPass(loadedTarget, {
          measure: (config, login) => measureSoverinKind(config, login),
          remember: (record) => rememberSoverinKind(pool, tenantId, loadedTarget.id, record),
        })
      : loadedTarget;
  // THE FOUR NON-MAIL FACES GET THE TENANT'S BUDGET TOO (2026-09-07).
  // Until today only `buildDepsFromMapping` built one, so every calendar,
  // contact, file and task source — in the preflight AND in every non-mail
  // pass — met Microsoft with no backoff at all. See `tenantThrottleLimiter`
  // for the 429 that made it visible.
  const throttleLimiter = tenantThrottleLimiter(plainDb(pool), tenantId, throttleConfig);

  // ASKED ONCE, FOR EVERY DOMAIN, BEFORE ANY BRANCH RUNS.
  //
  // #858 asked it for mail alone, inside the mail target's config builder,
  // because that is where the owner's `Unsupported target type: undefined`
  // came from. The other four had no such question — and the reason they
  // need one is not hypothetical: `TARGET_TYPE_DOMAINS` gained `task` in
  // 0113 and `nextcloud` on 2026-09-07, and a mapping created before a row
  // changed keeps a tick that nothing re-checks (`scope_selection` is
  // written once at creation and never updated).
  //
  // Here rather than in each branch, for the reason this file has been
  // repaired twice already: four branches asking the same question by hand
  // is three chances to forget it.
  refuseDomainTheTargetCannotCarry(domain, tgt.kind, grantedTargetFacesOf(tgt.kind, tgt.creds));
  // This data type's phase, on `common` so all four branches carry it and
  // none can be the one that forgot (0117 D4). Its own phase, not the
  // migration's (0128 T5) — see `sourceAuthorityFor`.
  const common = {
    tenantId: tId,
    mappingId: mId,
    ledger,
    cursors,
    ...sourceAuthorityFor(phaseOf(domain).phase),
    stillTheAuthority: stillTheAuthorityOf(pool, tenantId, mappingId, domain),
  };
  // As in `build-deps.ts`: a choice about this migration, carried with the
  // target's dependencies rather than with the endpoint.
  const targetDeps = {
    ledger,
    tenantId: tId,
    mappingId: mId,
    ...(targetFolderPrefix ? { targetFolderPrefix } : {}),
  };

  // THE ADDRESS TABLE, read once at the start of this data type's pass
  // (ADR-0055; workplan 0168 §4.3), for the three data types it reaches.
  // Files and mail never get one. The press past a cutover (D5) is read with
  // it, from the migration's own row, and the migration's start with its
  // phases: an event or task over by then keeps every address.
  const addressChanges =
    domain === 'calendar' || domain === 'task' || domain === 'contact'
      ? await addressChangesForPass(
          ledger,
          tenantId,
          accountAddressesOf(src.config, src.creds, loadedTarget.config, loadedTarget.creds),
          await withTenant(pool, tenantId, (txDb) => readAddressChangesApplied(txDb, tenantId, mappingId)),
          createdAt,
        )
      : undefined;
  const withAddressChanges = addressChanges ? { addressChanges } : {};

  // DAV endpoints are resolved INSIDE the branches that are DAV-shaped, not
  // hoisted above them. Hoisting was a live bug, not a style point: a
  // `google_drive` source has OAuth credentials and no username/password, so
  // the eager source resolution threw "missing credentials" before the file
  // branch — the one that knows how to build a Drive source — could run at
  // all. The managed Drive path was wired (T5) and unreachable.
  // close() is kept for the callers' `finally`; the pool is theirs to end.
  if (domain === 'calendar') {
    const calendarTargetEndpoint = davEndpointFromCreds('target', tgt.config, tgt.creds);
    return withClose(
      {
        ...common,
        // Off the builder TABLE, not a kind comparison and no longer a
        // two-way condition (0106 T3b's rule, 0114 T5a's mechanism): the
        // seam asks which builder speaks for this row's calendar face and
        // the answer is a name. A provider arriving is a row there, and a
        // provider MISSING from there is a failing guard rather than a
        // silent fall-through to DAV.
        //
        // Whose each calendar is, is asked only for a migration that decides
        // by it, and the pass leaves the shared ones it does not copy.
        source: markedOnlyCalendar(
          buildCalendarSourceFromConnection(src, throttleLimiter, { readOwners: calendars !== undefined }),
          testMarker,
        ),
        ...(calendars ? { calendars } : {}),
        // A target that mails guests whatever SCHEDULE-AGENT says gets none
        // (workplan 0160, `TARGETS_THAT_MAIL_GUESTS`).
        target: buildCalendarTarget(calendarTargetEndpoint, targetDeps, { mailsGuests: mailsGuestsItself(tgt.kind) }),
        // The verdict, recorded before the mapping's first calendar write
        // (0105 T0) — measured on the SAME endpoint the writer just got.
        recordTargetScheduling: schedulingRecorder(calendarTargetEndpoint, targetDeps, tgt.kind),
        ...withAddressChanges,
      } satisfies CalendarSyncDeps,
      HANDED_BY_THE_CALLER,
    );
  }
  if (domain === 'task') {
    // The calendar branch with two differences and no third: the source is
    // told to serve VTODO (0113 T3b), and there is no scheduling verdict —
    // a to-do list invites nobody, so RFC 6638 has nothing to say about it.
    //
    // A Google account's task face is not its CalDAV, which carries no VTODO
    // (Google's own developer guide): `buildTaskSourceFromConnection` sends it
    // to the Tasks API instead (workplan 0126 T2).
    return withClose(
      {
        ...common,
        source: markedOnlyCalendar(buildTaskSourceFromConnection(src, throttleLimiter), testMarker),
        target: buildTaskTarget(davEndpointFromCreds('target', tgt.config, tgt.creds), targetDeps, {
          mailsGuests: mailsGuestsItself(tgt.kind),
        }),
        ...withAddressChanges,
      } satisfies CalendarSyncDeps,
      HANDED_BY_THE_CALLER,
    );
  }
  if (domain === 'contact') {
    return withClose(
      {
        ...common,
        // The calendar seam's argument, verbatim, over the contact face.
        source: markedOnlyContacts(buildContactSourceFromConnection(src, throttleLimiter), testMarker),
        // Contacts can go over JMAP where the target speaks it (0031 T2).
        // Read off the connection's own `kind`, which has allowed `jmap`
        // since the 0001 baseline, so this needs no migration and no new
        // config field. Anything else stays on CardDAV, which is what every
        // existing mapping is and must remain.
        target: buildContactTargetFor(
          contactTargetProtocol(tgt.kind),
          davEndpointFromCreds('target', tgt.config, tgt.creds),
          targetDeps,
        ),
        ...withAddressChanges,
      } satisfies ContactSyncDeps,
      HANDED_BY_THE_CALLER,
    );
  }
  // The target endpoint is resolved BEFORE the source, because an archive
  // may be inside it (0116 T4, the relay): `where: 'target'` means the
  // export's path is relative to whatever this migration writes to, read
  // there by byte range. Every other source ignores the option.
  const fileTgtEndpoint = fileEndpointFromCreds('target', tgt.config, tgt.creds, tgt.kind);
  // A `cirrux` account's files are its Drive, written through the person's
  // sign-in stored on the row (workplan 0160 T5): refused by name before
  // anything is built when the deployment has no Cirrux client or the account
  // no Drive grant, rather than at the first file.
  const cirruxDrive =
    fileTargetProtocol(tgt.kind) === 'cirrux-drive' ? cirruxDriveDepsFor(pool, tenantId, tgt) : undefined;
  const fileSource = markedOnlyFiles(
    buildFileSourceFromConnection(src, throttleLimiter, {
      targetStore: () =>
        archiveStoreInTarget(fileTargetProtocol(tgt.kind), fileTgtEndpoint, tgt.kind),
    }),
    testMarker,
  );
  return withClose(
    {
      ...common,
      source: fileSource,
      ...(targetFolderPrefix ? { targetFolderPrefix } : {}),
      // The largest file a managed pass copies (0143 T4): above it a listed
      // file is refused before a byte is read. Read here, where only the
      // managed tasks come; a value it cannot read stops the file pass here.
      largestFileBytes: largestFileBytesFromEnv(process.env.LARGEST_FILE_MB),
      // Files can go over JMAP where the target speaks it (0031 T3). Read
      // off the connection's own `kind`, which has allowed `jmap` since the
      // 0001 baseline, so this needs no migration and no new config field.
      // Anything else stays on WebDAV, which is what every existing mapping
      // is and must remain.
      target: buildFileTargetFor(fileTargetProtocol(tgt.kind), fileTgtEndpoint, targetDeps, cirruxDrive),
    } satisfies FileSyncDeps,
    HANDED_BY_THE_CALLER,
  );
}

/**
 * What the Cirrux Drive writer needs, or the refusal that says what is
 * missing (workplan 0160 T5; ADR-0052).
 *
 * The client is the DEPLOYMENT'S (`CIRRUX_OAUTH_CLIENT_ID`), read here where
 * the worker runs it: a worker without it cannot refresh, and says so. The
 * grant is the ACCOUNT'S, and only its presence is checked here: the token
 * itself is read under the row's lock at each refresh, never from these
 * credentials, which were decrypted before the lock and may already be spent.
 */
export function cirruxDriveDepsFor(
  pool: Pool,
  tenantId: string,
  tgt: { readonly creds: Record<string, string>; readonly id: string },
  env: CirruxClientEnv = process.env,
): CirruxDriveDeps {
  const client = cirruxDeploymentClient(env);
  if (!client) {
    throw new Error(
      'This deployment has no Cirrux client (CIRRUX_OAUTH_CLIENT_ID is not set for the worker), so no ' +
        'file can be written to Cirrux Drive. Set it in deploy/compose/.env and bring the stack up again, ' +
        'or send the files to another destination.',
    );
  }
  if (!hasCirruxDriveGrant(tgt.creds)) throw cirruxDriveNotConnected();
  return { clientId: client.clientId, row: { pool, tenantId, connectionId: tgt.id } };
}

/**
 * Choose and build the CALENDAR source a stored connection describes.
 *
 * Three builders and no fall-through. `google-dav` is CalDAV with OAuth — the
 * stored Google client and refresh token mint Bearer tokens, and the fixed
 * principal URL is derived from the config's `user`, so it must not ride the
 * credential resolver (no password exists to resolve). `graph-calendar` is the
 * same shape over Entra, reachable from a stored connection since 0114 T5a and
 * from the appliance's environment since 0054. `dav` is the protocol row every
 * connection was before either.
 *
 * Exported for unit tests, on the precedent of
 * `buildFileSourceFromConnection`: the choice and its refusal are the
 * behaviour worth pinning, and they need no database to prove.
 */
export function buildCalendarSourceFromConnection(
  src: {
    config: Record<string, unknown>;
    creds: Record<string, string>;
    kind: string;
    /** Where Microsoft's new refresh token is stored, for a pass (`loadDomainConnections`). */
    keepSuccessor?: KeepSuccessor | undefined;
  },
  /**
   * THE TENANT'S SHARED RATE BUDGET, OR `undefined` WHERE THERE IS NONE TO
   * KEY ONE ON (2026-09-07).
   *
   * REQUIRED IN POSITION, nullable in type, and the position is the point.
   * Every Graph source guards its backoff with `if (this.throttleLimiter)`,
   * so a caller that simply forgot does not run unthrottled loudly — it meets
   * a 429 as a FAILED ITEM instead of as a pause. An optional parameter would
   * make forgetting silent, which is the exact shape of the two defects this
   * file has already been repaired for: the Entra clientId that was not
   * threaded, and the task domain that fell through to files. Writing
   * `undefined` is a decision somebody made on purpose; omitting the argument
   * no longer compiles.
   *
   * The two callers that legitimately pass `undefined` are the connection
   * Test and the Microsoft qualification: both are one-shot probes over a
   * connection that may not be saved to any mapping yet, so there is no
   * tenant budget row to charge. See `tenantThrottleLimiter` for the one the
   * passes and the preflight share.
   */
  throttleLimiter: ThrottleLimiter | undefined,
  /** Off for the connection's Test and Microsoft's own, which ask nothing they did not ask before. */
  options: CalendarSourceOptions = {},
): ReturnType<typeof buildCalendarSource> {
  const builder = sourceFaceBuilder(src.kind, 'calendar');
  switch (builder) {
    case 'google-dav':
      return buildGoogleCalendarDavSourceFrom(
        String((src.config as { user?: unknown }).user ?? ''),
        src.creds,
        STORED_GOOGLE_DAV_CREDENTIAL_NAMES,
        undefined,
        options,
      );
    case 'graph-calendar':
      return buildGraphCalendarSourceFrom(
        graphEndpointFromConnection(src),
        graphCredsFromConnection(src.creds, src.keepSuccessor),
        throttleLimiter,
        STORED_GRAPH_FIELD_NAMING,
      );
    case 'dav':
      return buildCalendarSource(
        davEndpointFromCreds('source', src.config, src.creds, src.kind, 'calendar'),
        throttleLimiter,
        options,
      );
    default:
      throw faceHasNoBuilder('calendar', src.kind, builder);
  }
}

/**
 * The calendar builder's sibling over the TASK face (workplan 0115 T4).
 *
 * Extracted from the inline `domain === 'task'` branch so every face a
 * provider account claims has exactly one entry point — which is what
 * `a-face-no-account-can-actually-build` needs in order to ask its question
 * about all five, rather than about the four that happened to be exported.
 *
 * `dav` for every kind whose tasks are CalDAV: a to-do list IS a calendar
 * collection declaring VTODO (RFC 4791 §5.2.3, 0113 T5). Two providers keep
 * their tasks elsewhere and have a builder each: Microsoft To Do (`graph-todo`,
 * 0114 T9) and Google Tasks (`google-tasks`, 0126 T2), because Google's CalDAV
 * serves neither VTODO nor VJOURNAL, per its own guide. A kind whose task face
 * resolves to anything else is a defect, and this refuses by name rather than
 * falling through.
 */
export function buildTaskSourceFromConnection(
  src: {
    config: Record<string, unknown>;
    creds: Record<string, string>;
    kind: string;
    /** Where Microsoft's new refresh token is stored, for a pass (`loadDomainConnections`). */
    keepSuccessor?: KeepSuccessor | undefined;
  },
  /** The tenant's shared rate budget — see `buildCalendarSourceFromConnection`. */
  throttleLimiter: ThrottleLimiter | undefined,
): ReturnType<typeof buildTaskSource> {
  const builder = sourceFaceBuilder(src.kind, 'task');
  switch (builder) {
    case 'graph-todo':
      // Microsoft To Do (workplan 0114 T9): the one task face that is not a
      // CalDAV collection. Same endpoint and credential shape as the account's
      // other Graph faces; the connector builds the VTODO itself.
      return buildGraphTodoSourceFrom(
        graphEndpointFromConnection(src),
        graphCredsFromConnection(src.creds, src.keepSuccessor),
        throttleLimiter,
        STORED_GRAPH_FIELD_NAMING,
      );
    case 'google-tasks':
      // Google Tasks (workplan 0126 T2): the Tasks API, under the account's
      // own address, with the tenant's rate budget like the Graph faces.
      return buildGoogleTasksSourceFrom(
        String((src.config as { user?: unknown }).user ?? ''),
        src.creds,
        throttleLimiter,
        STORED_GOOGLE_TASKS_CREDENTIAL_NAMES,
      );
    case 'dav':
      return buildTaskSource(
        davEndpointFromCreds('source', src.config, src.creds, src.kind, 'task'),
        throttleLimiter,
      );
    default:
      throw faceHasNoBuilder('task', src.kind, builder);
  }
}

/** The calendar builder's sibling over the contact face — same three, same rule. */
export function buildContactSourceFromConnection(
  src: {
    config: Record<string, unknown>;
    creds: Record<string, string>;
    kind: string;
    /** Where Microsoft's new refresh token is stored, for a pass (`loadDomainConnections`). */
    keepSuccessor?: KeepSuccessor | undefined;
  },
  /** The tenant's shared rate budget — see `buildCalendarSourceFromConnection`. */
  throttleLimiter: ThrottleLimiter | undefined,
): ReturnType<typeof buildContactSource> {
  const builder = sourceFaceBuilder(src.kind, 'contact');
  switch (builder) {
    case 'google-dav':
      return buildGoogleContactsDavSourceFrom(
        String((src.config as { user?: unknown }).user ?? ''),
        src.creds,
        STORED_GOOGLE_DAV_CREDENTIAL_NAMES,
      );
    case 'graph-contacts':
      return buildGraphContactsSourceFrom(
        graphEndpointFromConnection(src),
        graphCredsFromConnection(src.creds, src.keepSuccessor),
        throttleLimiter,
        STORED_GRAPH_FIELD_NAMING,
      );
    case 'dav':
      return buildContactSource(
        davEndpointFromCreds('source', src.config, src.creds, src.kind, 'contact'),
        throttleLimiter,
      );
    default:
      throw faceHasNoBuilder('contact', src.kind, builder);
  }
}

/**
 * The Entra endpoint a STORED connection describes (0114 T5a).
 *
 * `tenantId` is read from the credentials first and the config second, and
 * falls back to the deployment's authority — `common` unless an operator said
 * otherwise. That order is deliberate: a connection carrying its own Entra
 * registration carries its own directory with it (T1's rule, and the reason a
 * caller's `tenantId` is never replaced by the deployment's), while a
 * connection that took the grant button has no tenant of its own to name.
 *
 * NO `mailbox`. A stored connection reaches Graph with a delegated refresh
 * token, and `/users/{address}` is only readable under application
 * permissions — the factory refuses the combination, in a sentence written
 * for exactly this. Reading the signed-in user's own store is what a consent
 * button grants and all a `microsoft` account row ever means.
 */
function graphEndpointFromConnection(src: {
  config: Record<string, unknown>;
  creds: Record<string, string>;
}): GraphDomainEndpoint {
  const cfg = src.config as { tenantId?: unknown; baseUrl?: unknown };
  const tenantId =
    (src.creds.tenantId ?? '').trim() ||
    String(cfg.tenantId ?? '').trim() ||
    microsoftTenant();
  const baseUrl = typeof cfg.baseUrl === 'string' ? cfg.baseUrl : undefined;
  return { tenantId, ...(baseUrl === undefined ? {} : { baseUrl }) };
}

/** The three values the Entra flows are chosen by, under the stored names. */
function graphCredsFromConnection(
  creds: Record<string, string>,
  keepSuccessor?: KeepSuccessor,
): GraphEntraCredsAsFound {
  return {
    clientId: creds.clientId,
    clientSecret: creds.clientSecret,
    refreshToken: creds.refreshToken,
    ...(keepSuccessor ? { keepSuccessor } : {}),
  };
}

/**
 * The refusal for a face resolved to a builder that cannot serve it.
 *
 * The `default` arm of each seam below, and deliberately a THROW rather than a
 * fall-through to DAV. A fall-through is what this task exists to remove: it
 * does the wrong work and reports success, and the person who finds out is a
 * customer mid-migration. This refuses at BUILD time and names both halves of
 * the disagreement, so the fix — a row in `ACCOUNT_FACE_BUILDERS` or a face
 * withdrawn from `PROVIDER_ACCOUNT_DOMAINS` — is legible from the message.
 *
 * `scripts/a-face-a-provider-account-cannot-build.unit.test.ts` is what makes
 * this unreachable in practice; this is what happens if it ever is not.
 */
function faceHasNoBuilder(domain: string, kind: string, builder: SourceFaceBuilder): Error {
  return new Error(
    `connection kind "${kind}" resolves its ${domain} face to the "${builder}" builder, which ` +
      `does not build ${domain} sources. Either ACCOUNT_FACE_BUILDERS names the wrong builder ` +
      `for ${kind}.${domain}, or PROVIDER_ACCOUNT_DOMAINS claims a face this provider cannot serve`,
  );
}

/**
 * Choose and build the FILE source a stored connection describes (0042 T5).
 *
 * Two providers, and the difference is not a URL — it is whether the connection
 * has a URL at all. Google withdrew WebDAV support years ago, so a Drive
 * connection has no url/username/password to resolve; handing it to
 * `fileEndpointFromCreds` would refuse it for missing credentials that do not
 * exist for this provider, and never look at the OAuth ones it does have.
 *
 * The stored `config` blob is untyped JSON, so it goes through the SAME
 * validator the appliance's mapping file does. Hard rule 5: a
 * `nativeFilePolicy` one edition refuses must not be one the other accepts and
 * silently ignores.
 *
 * Exported for unit tests, on the precedent of
 * `buildSourceConnectorFromCredentials` below: the branch and its refusals are
 * the behaviour worth pinning, and they need no database to prove.
 */
export function buildFileSourceFromConnection(
  src: {
    config: Record<string, unknown>;
    creds: Record<string, string>;
    kind: string;
    /** Where Microsoft's new refresh token is stored, for a pass (`loadDomainConnections`). */
    keepSuccessor?: KeepSuccessor | undefined;
  },
  /** The tenant's shared rate budget — see `buildCalendarSourceFromConnection`. */
  throttleLimiter: ThrottleLimiter | undefined,
  /**
   * How this migration's own file target becomes readable, for an ARCHIVE that
   * says it is inside it (0116 T4). A thunk, and absent from every caller that
   * has no migration in hand — a connection test, above all, which is why the
   * refusal for a `target` archive opened without one says the counts come at
   * the preflight rather than reporting the export unreadable.
   */
  options: { readonly targetStore?: () => ArchiveStore } = {},
): FileSource {
  const builder = sourceFaceBuilder(src.kind, 'file');
  switch (builder) {
    case 'graph-drive':
      // OneDrive from a stored connection (0114 T5a) — the face that existed
      // in `build-deps.ts` from the appliance's environment and had no managed
      // caller at all.
      return buildGraphDriveSourceFrom(
        graphEndpointFromConnection(src),
        graphCredsFromConnection(src.creds, src.keepSuccessor),
        throttleLimiter,
        STORED_GRAPH_FIELD_NAMING,
      );
    case 'dropbox': {
      // Dropbox (workplan 0055): stored under the shared trio keys, mapped to
      // Dropbox's own words by the naming (see the factory). The format for
      // Paper docs is read through the parser the appliance's mapping file
      // goes through (0150 T3 (c)), so a format one edition refuses is not one
      // the other hands the source unread. Only the `paper` kind is read: a
      // Google format the update door merged into a Dropbox row before it
      // asked which source a format is for was never read, and is not now.
      // Refused here, that leftover would stop every pass. The root is read
      // as it always was: an empty one means the whole account, as the probe
      // sends it.
      const raw = src.config as { rootPath?: string; nativeFilePolicies?: { paper?: unknown } };
      const paper = raw.nativeFilePolicies?.paper;
      const formats =
        paper === undefined
          ? undefined
          : parseDropboxSource({ nativeFilePolicies: { paper } }).nativeFilePolicies;
      return buildDropboxSourceFrom(
        { rootPath: raw.rootPath, ...(formats === undefined ? {} : { nativeFilePolicies: formats }) },
        {
          appKey: src.creds[STORED_DROPBOX_CREDENTIAL_NAMES.appKey],
          appSecret: src.creds[STORED_DROPBOX_CREDENTIAL_NAMES.appSecret],
          refreshToken: src.creds[STORED_DROPBOX_CREDENTIAL_NAMES.refreshToken],
        },
        STORED_DROPBOX_CREDENTIAL_NAMES,
      );
    }
    case 'box': {
      // Box (workplan 0056): client id + secret from the stored credentials;
      // the SUBJECT user id rides the source config — one subject per mapping,
      // never a secret (see the factory).
      const cfg = src.config as { userId?: string; rootFolderId?: string };
      return buildBoxSourceFrom(
        { ...(cfg.rootFolderId === undefined ? {} : { rootFolderId: cfg.rootFolderId }) },
        {
          clientId: src.creds[STORED_BOX_CREDENTIAL_NAMES.clientId],
          clientSecret: src.creds[STORED_BOX_CREDENTIAL_NAMES.clientSecret],
          subjectUserId: cfg.userId,
        },
        STORED_BOX_CREDENTIAL_NAMES,
      );
    }
    case 'google-drive':
      // The ACCOUNT kind's file face is Drive (workplan 0106 T3b), reached
      // with the same OAuth trio under the same stored names as the
      // single-purpose row — one arm, not two.
      //
      // `parseGoogleDriveSource` reads the blob rather than trusting it and
      // does NOT require `type`, because a stored connection carries its
      // provider in its own `kind` column: an account row's
      // `{ type: 'google', user }` comes back as a Drive source rooted at My
      // Drive, which is what an account with no folder chosen means.
      return buildGoogleDriveSourceFrom(
        parseGoogleDriveSource(src.config),
        src.creds,
        STORED_GOOGLE_CREDENTIAL_NAMES,
      );
    case 'archive':
      // THE EXPORT ARCHIVE (workplan 0116 T5/T6): a file source over whichever
      // reader knows this export, with placement and the manifest inside it and
      // the loop's absence-counting switched off by the source itself — see
      // `ArchiveFileSource`. No credential is read, because the row stores
      // none: the config IS the credential, a location. This arm existed as a
      // refusal from T1, so that a kind claiming the file face could never
      // fall through to `dav` and aim a WebDAV client at a folder on a disk.
      return buildArchiveSourceFrom(
        src.config,
        options.targetStore ? { targetStore: options.targetStore } : {},
      );
    case 'dav':
      return buildFileSource(
        fileEndpointFromCreds('source', src.config, src.creds, src.kind),
        throttleLimiter,
      );
    default:
      throw faceHasNoBuilder('file', src.kind, builder);
  }
}


/**
 * Build source connector from config and decrypted credentials.
 * Supports imap-oauth2 (whose auth carries EITHER an OAuth2 token (O365) OR a
 * plain password (any other IMAP server, e.g. a self-hosted Stalwart) — see
 * SourceAuth in @openmig/shared; both handled below) and graph-mail (workplan
 * 0023 T2 — ADR-0006's IMAP-disabled fallback, token credentials from the
 * connection's encrypted credential store).
 *
 * Exported for unit tests: the branch-per-type and its refusals are the
 * behavior worth pinning, and they need no database to prove.
 */
/**
 * Where an ACCOUNT KIND's mail face connects — a rule, not a lookup.
 *
 * Exported and pure so the rule can be ASSERTED rather than only observed not
 * to throw: aiming IMAP at the wrong host builds perfectly well and fails at
 * connect, which is the shape of failure this product treats as worst.
 *
 * `mailHost` first, and that is the whole point. An account kind holds ONE row
 * for several faces, so its DAV host and its IMAP host both live in it —
 * `soverin` stores `host: caldav.soverin.net` beside `mailHost:
 * imap.soverin.net` (0106 T4b). Reading `host` for the mail face would send
 * IMAP to the calendar service. Then the published endpoint, for a kind whose
 * hosts nobody types (`apple`). Then the generic `host`, for a row that
 * carries only one.
 */
export function accountMailEndpoint(
  kind: string,
  config: object,
): { host: string; port: number } {
  const stored = config as {
    host?: unknown;
    port?: unknown;
    mailHost?: unknown;
    mailPort?: unknown;
  };
  const published = publishedEndpoint(kind, 'email');
  const host =
    String(stored.mailHost ?? '').trim() || published?.host || String(stored.host ?? '').trim();
  if (!host) {
    throw new Error(
      `A '${kind}' mail source has no IMAP host: the connection stores neither mailHost nor ` +
        'host, and no published endpoint is known for this kind. Add one to PROVIDER_ENDPOINTS, ' +
        'or store a host on the connection.',
    );
  }
  return { host, port: Number(stored.mailPort ?? published?.port ?? stored.port ?? 993) };
}

export function buildSourceConnectorFromCredentials(
  sourceConfig: SourceConfig,
  credentials: Record<string, string>,
  throttleLimiter?: ThrottleLimiter,
  byteMeter?: ImapByteMeter,
  /**
   * Where Microsoft's new refresh token is stored, for a pass that knows the
   * row its token was read from (`microsoftSuccessorKeeper`). A Test and the
   * qualification pass none: their successor lives as long as the probe.
   */
  keepSuccessor?: KeepSuccessor,
): SourceConnector {
  if (sourceConfig.type === 'graph-mail') {
    // No byteMeter: 0090's verified ceiling belongs to Gmail's IMAP endpoint,
    // and inventing one for Graph would be the plan's own warning realised.
    return buildGraphMailSourceFromCredentials(sourceConfig, credentials, throttleLimiter, keepSuccessor);
  }
  if (sourceFaceBuilder(sourceConfig.type, 'email') === 'graph-mail') {
    // THE ACCOUNT KIND'S MAIL FACE (0114 T5a), and one branch rather than two
    // for the same reason the Gmail arm below takes `google` alongside
    // `gmail`: a `microsoft` row's mail is Graph mail against `/me/messages`,
    // under the same three stored credentials, so a second builder differing
    // only in the string it matched would be the #597 defect again.
    //
    // Read off the FACE TABLE rather than compared to `'microsoft'`. This is
    // the seam that made the point: `PROVIDER_ACCOUNT_DOMAINS.microsoft`
    // claimed `email`, `ACCOUNT_FACE_BUILDERS` answered `graph-mail`, and this
    // function still refused with "only supports imap-oauth2, graph-mail,
    // gmail and google mail sources, got: microsoft" — a table nothing reads
    // is the same defect one level up.
    //
    // NEVER a `mailbox`. A delegated token reads the signed-in user's own
    // store; `/users/{address}` needs application permissions, and the factory
    // refuses the combination in a sentence written for exactly that.
    return buildGraphMailSourceFromCredentials(
      {
        type: 'graph-mail',
        tenantId:
          (credentials.tenantId ?? '').trim() ||
          String((sourceConfig as { tenantId?: unknown }).tenantId ?? '').trim() ||
          microsoftTenant(),
      },
      credentials,
      throttleLimiter,
      keepSuccessor,
    );
  }
  if (sourceConfig.type === 'gmail' || sourceConfig.type === 'google') {
    // The credential-store half only: name the stored fields and hand off. The
    // refusal for missing ones lives in the shared factory, so both editions
    // refuse in the same words (rule 5) — here in the stored-credential
    // vocabulary a managed operator can act on, not env-var names.
    //
    // THE ACCOUNT KIND ARRIVES HERE TOO (workplan 0106 T3b). Its mail face is
    // Gmail over IMAP with XOAUTH2 — the same endpoint, the same transport,
    // and the same three stored credentials, because
    // `STORED_GMAIL_CREDENTIAL_NAMES` and the DAV naming are the same names.
    // So this is one branch and not two: a second builder differing only in
    // the string it matched is the #597 defect, and the account row would
    // drift away from the single-purpose one the first time either changed.
    //
    // NOT GATED ON `GOOGLE_ACCOUNT_SCOPE_CLASS`, deliberately. That
    // declaration decides which consent this deployment is willing to BUILD
    // and which ticks the create door accepts (ADR-0041) — it is a gate on
    // making a mapping, not on running one. Reading it here would mean an
    // operator unsetting a variable silently breaks migrations that already
    // exist and already hold a grant, which is a worse failure than the one it
    // would prevent: the grant is the authority, and Google refuses a token
    // that never carried the scope.
    return buildGmailSourceFrom(
      sourceConfig.user,
      credentials,
      STORED_GMAIL_CREDENTIAL_NAMES,
      undefined,
      byteMeter,
    );
  }
  if (isProviderAccountKind(sourceConfig.type) && sourceFaceBuilder(sourceConfig.type, 'email') === 'imap') {
    // AN ACCOUNT KIND WHOSE MAIL FACE IS PLAIN IMAP (workplan 0115 T4).
    //
    // Off the face table, like the Graph arm above, and for the same reason:
    // `apple` claims `email`, the table answers `imap`, and this function used
    // to refuse it with "only supports imap-oauth2, graph-mail, gmail and
    // google mail sources, got: apple" — verbatim the sentence 0114 T5a hit
    // for `microsoft`, from the same cause one provider later.
    //
    // The IMAP builder below already accepts a plain password; all it insists
    // on is the config SHAPE. So the host and port come from the published
    // endpoints (nobody types Apple's — see `PROVIDER_ENDPOINTS`), the address
    // from the row, and the credential from the store. A kind that reaches
    // here with no published endpoint and no stored host refuses by name
    // rather than connecting to nothing.
    //
    // WHO SIGNS IN is the kind's MAIL login (workplan 0161 T1): for a kind
    // that signs in to mail apart, its mailbox's own, refused by field name
    // where the row stores none; for every other kind the row's `user` and
    // the stored record, as before.
    const { host, port } = accountMailEndpoint(sourceConfig.type, sourceConfig);
    refuseWithoutMailLogin(sourceConfig.type, credentials);
    return buildImapSourceFromCredentials(
      {
        type: 'imap-oauth2',
        host,
        port,
        user: mailUserOf(sourceConfig.type, sourceConfig as unknown as Record<string, unknown>, credentials),
      } as SourceConfig,
      mailCredentialsOf(sourceConfig.type, credentials),
      throttleLimiter,
      byteMeter,
      keepSuccessor,
    );
  }
  if (sourceConfig.type !== 'imap-oauth2') {
    throw new Error(`buildDepsFromMapping only supports imap-oauth2, graph-mail, gmail and google mail sources, got: ${sourceConfig.type}`);
  }

  return buildImapSourceFromCredentials(sourceConfig, credentials, throttleLimiter, byteMeter, keepSuccessor);
}

/**
 * Build the Graph mail source from the connection's decrypted credentials
 * (managed edition — the appliance's env-var equivalent lives in
 * build-deps.ts). Same two flows: a refreshToken credential selects the
 * delegated Mail.Read flow; otherwise clientSecret selects client-credentials
 * with .default. Missing credentials refuse AT BUILD TIME with the field
 * named — a token provider that cannot mint tokens would otherwise fail
 * mid-pass with a far less useful error (rule 9).
 */
function buildGraphMailSourceFromCredentials(
  sourceConfig: SourceConfig & { type: 'graph-mail' },
  credentials: Record<string, string>,
  throttleLimiter?: ThrottleLimiter,
  keepSuccessor?: KeepSuccessor,
): SourceConnector {
  const clientId = credentials.clientId;
  const clientSecret = credentials.clientSecret;
  const refreshToken = credentials.refreshToken;

  if (!clientId) {
    throw new Error('graph-mail source credentials must include clientId (the Entra app registration id)');
  }
  if (!clientSecret && !refreshToken) {
    throw new Error(
      'graph-mail source credentials must include clientSecret (client-credentials flow) or refreshToken (delegated flow)',
    );
  }

  return buildGraphMailSourceFrom(
    sourceConfig,
    // STORED_CREDENTIAL_NAMES, not the env-var names: a managed operator edits
    // the connection's credentials and has no OAUTH2_* variables to unset. The
    // refusal used to tell them to, which is advice they could not act on.
    { clientId, clientSecret, refreshToken, naming: STORED_CREDENTIAL_NAMES, ...(keepSuccessor ? { keepSuccessor } : {}) },
    throttleLimiter,
  );
}

/**
 * Build an IMAP source from credentials — OAuth2 access token or plain
 * password, whichever the decrypted credentials actually carry.
 */
function buildImapSourceFromCredentials(
  sourceConfig: SourceConfig,
  credentials: Record<string, string>,
  throttleLimiter?: ThrottleLimiter,
  byteMeter?: ImapByteMeter,
  keepSuccessor?: KeepSuccessor,
): SourceConnector {
  if (sourceConfig.type !== 'imap-oauth2') {
    throw new Error(`Expected imap-oauth2, got: ${(sourceConfig as { type: string }).type}`);
  }

  const accessToken = credentials.accessToken || credentials.oauth2_token;
  const password = credentials.password;
  // The per-customer Entra app registration (0037 T6, ADR-0006's row-14
  // model): when the credential store carries tenantId + clientId +
  // clientSecret — what the managed create path encrypts for an 'oauth2'
  // source — and no direct credential, mint XOAUTH2 tokens at connect time
  // via the same MsalTokenProvider the Graph path uses. A static accessToken
  // or password, when present, keeps winning: those are the pre-existing
  // contracts and a token that works needs no minting.
  const appRegistration =
    credentials.tenantId &&
    credentials.clientId &&
    (credentials.clientSecret || credentials.refreshToken)
      ? {
          tenantId: credentials.tenantId,
          clientId: credentials.clientId,
          clientSecret: credentials.clientSecret,
          refreshToken: credentials.refreshToken,
        }
      : undefined;
  if (!accessToken && !password && !appRegistration) {
    throw new Error(
      'IMAP source credentials must include an OAuth2 access token, a password, or an Entra ' +
        'app registration (tenantId + clientId + clientSecret) for the client-credentials flow',
    );
  }

  const tokenProvider =
    !accessToken && !password && appRegistration
      ? createTokenProvider({
          tokenEndpoint: microsoftTokenEndpoint(appRegistration.tenantId),
          clientId: appRegistration.clientId,
          clientSecret: appRegistration.clientSecret,
          refreshToken: appRegistration.refreshToken,
          tenantId: appRegistration.tenantId,
          // MsalTokenProvider runs client-credentials whenever clientSecret is
          // set, and app-only tokens must ask for the resource-wide .default
          // scope; the named IMAP scope form is only valid for the delegated
          // (refresh-token) flow.
          scope: appRegistration.clientSecret
            ? 'https://outlook.office365.com/.default'
            : 'https://outlook.office.com/IMAP.AccessAsUser.All',
          ...(appRegistration.refreshToken && keepSuccessor ? { keepSuccessor } : {}),
        })
      : undefined;

  const imap = buildImapSourceFrom(
    sourceConfig,
    {
      accessToken,
      password,
      // authType must follow which credential is actually present — hardcoding
      // XOAUTH2 here silently drops a configured password and IMAP servers
      // reject the resulting empty XOAUTH2 attempt with "No supported
      // authentication method(s)". A token provider counts as an XOAUTH2
      // credential: ImapFlowSource mints from it at connect time when no static
      // token is given.
      //
      // NOTE this derivation is NOT shared with the self-host edition, which
      // decides from the mapping's DECLARED auth kind rather than from what is
      // present. Both are defensible — a config file states intent, a credential
      // store only has contents — and reconciling them is a behaviour change,
      // not a refactor. See `ResolvedImapAuth` and workplan 0041.
      authType: accessToken || tokenProvider ? ('XOAUTH2' as const) : ('LOGIN' as const),
      tokenProvider,
    },
    throttleLimiter,
    byteMeter,
  );

  // The runtime IMAP-disabled fallback (workplan 0023 T3, ADR-0006): tenantId is
  // the signal, since the Graph token endpoint needs it and plain IMAP does not.
  // The rule for WHEN to wrap is shared with the self-host edition — see
  // `withGraphFallback`.
  return withGraphFallback(
    imap,
    {
      tenantId: credentials.tenantId,
      clientId: credentials.clientId,
      clientSecret: credentials.clientSecret,
      refreshToken: credentials.refreshToken,
      ...(keepSuccessor ? { keepSuccessor } : {}),
    },
    throttleLimiter,
  );
}

/**
 * A stored connection row's config, as the mail path's TargetConfig
 * (0106 T4b) — the ONE seam where connection KIND resolves the mail
 * protocol.
 *
 * A protocol row (`jmap`, `imap`) already stores the writer's shape, `type`
 * discriminant included, and passes through untouched. The `soverin` ACCOUNT
 * row stores its DAV faces in url/host+port and its mail face — when the
 * person stored one — in `mailHost`/`mailPort`; here that face becomes the
 * imap-dav shape `buildTargetWriterFromCredentials` already speaks, so
 * nothing downstream learns the kind exists. An account with NO stored mail
 * server refuses by field name rather than guessing a host from the
 * provider's name (the never-guess rule): the create door demands the field
 * when email is ticked, and this refusal catches the reused-connection path
 * the create door cannot see into.
 *
 * `mailPort` is read tolerantly (the connections probe route carries values
 * as strings) and defaults to 993 — the same IMAPS default the imap kind's
 * own door uses.
 */
export function mailTargetConfigFromConnection(
  kind: string,
  config: Record<string, unknown>,
  credentials: Record<string, string>,
): TargetConfig {
  // A TARGET WITH NO MAIL FACE SAYS SO, IN THE SENTENCE THE WIZARD WOULD HAVE
  // USED (2026-09-08).
  //
  // The comment below has claimed since 0106 T4b that "DAV protocol kinds have
  // no mail face; they pass through and the switch refuses them by name". They
  // pass through, and the switch does NOT refuse them by name: `config.type`
  // is never set for those kinds, so the writer's `default:` arm printed
  //
  //     Unsupported target type: undefined
  //
  // and that is what the owner's preflight showed on the Email row of a
  // Microsoft → Nextcloud migration, beside four real counts. It names no
  // target, no domain and no remedy; a person reads it as the product failing
  // to see their mail.
  //
  // The true sentence already exists and is already a prose boundary — the one
  // the create wizard refuses this combination with:
  //
  //     A Nextcloud target cannot receive the 'email' data type — Nextcloud
  //     carries 'calendar', 'contact', 'file', 'task' only. Choose a target
  //     that speaks every selected data type, or drop the ones it cannot
  //     receive.
  //
  // Reusing it rather than writing a second one is the point: the preflight now
  // says exactly what the wizard says, so the two cannot drift, and a target
  // kind added to `TARGET_TYPE_DOMAINS` gets this refusal for free.
  //
  // Asked BEFORE the stored-config shortcut below, because the question is
  // answered by the KIND and not by a config blob: a row carrying a stale
  // `type` must not talk its way past a face it has not got.
  //
  // Through the SAME function the other four domains ask (2026-09-08). #858
  // wrote this question out here by hand, for mail alone, because mail was the
  // domain the owner's preflight failed on. Two hand-written copies of one
  // table lookup is how this file's last two defects started, so mail asks the
  // shared one and `a-domain-whose-pass-never-asked.unit.test.ts` fails the
  // build if either seam stops calling it.
  refuseDomainTheTargetCannotCarry('mail', kind);

  // The account kinds whose mail server is stored apart from their DAV host
  // (`MAIL_SERVER_ACCOUNT_KINDS`: soverin, cirrux since 0160, infomaniak since
  // 0161) take the branch below; every other kind keeps its stored or derived
  // shape. Who signs in to mail is the kind's mail login (`mailLoginOf`), which
  // for infomaniak is the mailbox's own and not the sync login.
  if (!storesItsMailServer(kind)) {
    if (typeof config.type === 'string' && config.type !== '') {
      return config as unknown as TargetConfig;
    }
    // A ROW STORED WITHOUT ITS TYPE (the Connections door before 2026-09-03
    // built a target's config from the fields alone, so the kind never
    // reached it): the owner's first reused IMAP target made the writer switch
    // throw "Unsupported target type: undefined" at discovery. The kind names
    // the protocol, so the shape the wizard's door would have stored is
    // derived here — at the one seam where kind resolves protocol — and the
    // user comes from the credential the row signs in with, as soverin's
    // does. DAV protocol kinds have no mail face; they pass through and the
    // switch refuses them by name, as before.
    if (kind === 'jmap') {
      const scheme = config.useSsl === false ? 'http' : 'https';
      return {
        ...config,
        type: 'jmap',
        baseUrl: `${scheme}://${String(config.host ?? '')}:${String(config.port ?? (scheme === 'https' ? 443 : 80))}`,
        user: String(config.user ?? mailLoginOf(kind, credentials).username),
      } as unknown as TargetConfig;
    }
    if (kind === 'imap') {
      return {
        ...config,
        type: 'imap-dav',
        tls: config.useSsl !== false,
        user: String(config.user ?? mailLoginOf(kind, credentials).username),
      } as unknown as TargetConfig;
    }
    return config as unknown as TargetConfig;
  }
  const mailHost = typeof config.mailHost === 'string' ? config.mailHost.trim() : '';
  if (!mailHost) {
    // The kind is named as it is stored, so Soverin's sentence is the one its
    // guide has always quoted, and Cirrux's names Cirrux.
    throw new Error(
      `This ${kind} connection stores no mail server, so its mail face cannot be built: ` +
        "config.mailHost is missing. Add the account's IMAP host to the connection (your " +
        'provider’s account settings page names it) — the calendar and contact faces are ' +
        'unaffected.',
    );
  }
  refuseWithoutMailLogin(kind, credentials);
  const portRaw = Number(config.mailPort);
  return {
    type: 'imap-dav',
    host: mailHost,
    port: Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 993,
    // Same asymmetry rule as every IMAP door: TLS unless said otherwise.
    tls: config.useSsl !== false,
    user: mailUserOf(kind, config, credentials),
  } as unknown as TargetConfig;
}

/**
 * WHO A MAIL FACE SIGNS IN AS, for an account kind whose row stores its mail
 * server (workplan 0161 T1).
 *
 * A kind that signs in to mail apart signs in as its mailbox, `mailUsername`,
 * and NEVER as the row's `config.user`: a mapping that reuses the connection
 * writes the account it was shown there as its override `user`, which for
 * such a kind is the sync username, and the mail server refuses that. Every
 * other kind keeps the rule it has always had: the row's own `user`, else the
 * credential's username.
 */
function mailUserOf(kind: string, config: Record<string, unknown>, credentials: Record<string, string>): string {
  const login = mailLoginOf(kind, credentials);
  return signsInToMailApart(kind) ? login.username : String(config.user ?? login.username);
}

/**
 * A kind that signs in to mail apart, whose record stores no mail login,
 * refuses BY FIELD NAME (workplan 0161 T1), the way a row with no `mailHost`
 * does above: never by signing in to mail with the sync login, which its mail
 * server refuses, nor with an empty one. The create door demands the login
 * when email is ticked; this catches the row that was saved without it, for
 * calendars only, and later given a migration with Email.
 */
function refuseWithoutMailLogin(kind: string, credentials: Readonly<Record<string, string | undefined>>): void {
  const missing = missingMailLogin(kind, credentials);
  if (missing.length === 0) return;
  throw new Error(
    `This ${kind} connection stores no mail login, so its mail face cannot be built: ` +
      `${missing.join('/')} ${missing.length > 1 ? 'are' : 'is'} missing. Replace the account's ` +
      'credentials with the mailbox address and the password made for that address beside the ' +
      'sync login (an app password is refused for mail) — the calendar, contact and task faces ' +
      'are unaffected.',
  );
}

/**
 * The credentials a MAIL face signs in with, target writer or account source
 * alike (workplan 0161 T1).
 *
 * For a kind that signs in to mail apart, the stored record with the
 * mailbox's own login (`mailLoginOf`) laid over its `username` and
 * `password`, so the sync login its DAV faces use never reaches a mail
 * connector. For every other kind, the record exactly as stored, key for
 * key, so a builder's own token fallbacks (`access_token`, `token`,
 * `api_key`) read what they always read. Exported for its guard,
 * `a-mailbox-that-signs-in-apart.unit.test.ts`, which also holds the call
 * sites to it.
 */
export function mailCredentialsOf(
  kind: string,
  credentials: Readonly<Record<string, string>>,
): Record<string, string> {
  return signsInToMailApart(kind) ? { ...credentials, ...mailLoginOf(kind, credentials) } : { ...credentials };
}

/**
 * Build target writer from config and decrypted credentials.
 *
 * Exported for unit tests, for the same reason
 * `buildSourceConnectorFromCredentials` above is: the branch-per-type and its
 * refusals are the behaviour worth pinning, and they need no database to prove.
 *
 * It was NOT exported until now, and the consequence was invisible: this suite
 * had no target coverage at all, so breaking the managed target construction
 * failed nothing. Found while collapsing it onto the shared builder (workplan
 * 0041 T3) — the mutation check the workplan asks for is what surfaced it.
 */
export function buildTargetWriterFromCredentials(
  targetConfig: TargetConfig,
  credentials: Record<string, string>
): TargetWriter {
  switch (targetConfig.type) {
    case 'jmap': {
      const password = credentials.password || credentials.token || credentials.api_key;
      if (!password) {
        throw new Error('JMAP target password/token not found in credentials');
      }

      return buildJmapTargetFrom(targetConfig, password);
    }

    case 'imap-dav': {
      const password = credentials.password || credentials.access_token;
      if (!password) {
        throw new Error('IMAP/DAV target password not found in credentials');
      }

      return buildImapDavTargetFrom(targetConfig, password);
    }

    default:
      throw new Error(`Unsupported target type: ${(targetConfig as { type: string }).type}`);
  }
}

/**
 * A managed migration's 90-day setting (workplan 0170 §5.1), from its
 * `source_config_override`, or `undefined` for a migration of everything.
 * Read through the one parser the appliance's mapping file is read with, so a
 * stored value the parser refuses fails the pass rather than reading as
 * everything (hard rule 9).
 */
export async function readRecentOnly(
  pool: Pool,
  tenantId: string,
  mappingId: string,
): Promise<RecentOnlySetting | undefined> {
  const rows = await withTenant(pool, tenantId, (txDb) =>
    txDb
      .select({ sourceConfigOverride: mailboxMapping.sourceConfigOverride })
      .from(mailboxMapping)
      .where(and(eq(mailboxMapping.tenantId, tenantId), eq(mailboxMapping.id, mappingId))),
  );
  const override = rows[0]?.sourceConfigOverride as Record<string, unknown> | null | undefined;
  return parseRecentOnly(override?.recentOnly);
}
