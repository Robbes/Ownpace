// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * GET /api/permissions/report — the §14.2 inventory (workplan 0029 T1/T3/T4).
 *
 * Markdown, like the Pattern D runbook and for the same reason: it is a
 * document a person works through before a cutover, most of it on systems
 * this tool does not touch. Derived on every read rather than stored — a
 * permission granted this morning should be in the report this afternoon,
 * and a snapshot somebody has to remember to refresh is a snapshot that goes
 * stale precisely when it matters.
 *
 * READ-ONLY BY CONSTRUCTION. §14.2's apply step is deferred by owner decision
 * (workplan 0029), so this route reads Graph and returns text; there is no
 * write path here to get wrong.
 *
 * Until the source connection holds application permissions, the report is all
 * blind spots, honestly. That is the correct behaviour, and it becomes a real
 * inventory with no further code.
 *
 * The two scans this route composes have different standing (owner decision,
 * 2026-08-04). `Calendars.Read` is consented, so calendar sharing is a live
 * finding as soon as the connection carries application permissions.
 * `Files.Read.All` is not, and deliberately: an Exchange Application Access
 * Policy cannot narrow it, so it would grant read over every file in the
 * tenant. The drive section is therefore a STATED blind spot by default,
 * behind `GRAPH_FILES_READ_CONSENTED` for a deployment that decided otherwise.
 *
 * READ AS `app_user`, IN THE CALLER'S ORGANISATION (workplan 0138 T6). Until
 * 2026-09-28 this file opened its own pool on `DATABASE_URL`, which is the
 * database owner on managed and a superuser: row security never bound it, and
 * each query's own `tenant_id = $1` was the only thing between one organisation
 * and another. `resolveMappingMailbox` joined `mailbox` by id alone, so a
 * mapping whose `source_mailbox_id` named another organisation's mailbox read
 * that organisation's address. Every read here now runs inside `withTenant` on
 * `getDbPool()`, the request path's `app_user` pool, and the policies filter it
 * whatever its own WHERE says. The WHERE clauses stay, and that join now asks
 * for the mapping's own organisation too: where `getDbPool()` falls back to
 * `DATABASE_URL` (no `APP_DATABASE_URL`), they are still the only filter.
 * `a-report-under-row-security.integration.test.ts` holds the report to it, and
 * `scripts/a-route-that-opened-the-owners-pool.unit.test.ts` fails if a route
 * reads a database URL of its own again.
 */

import { Router } from 'express';
import { idsThatAreNoUuid, isUuid } from '../an-id-that-is-no-uuid.ts';
import type { Response } from 'express';
import { sql } from 'drizzle-orm';
import { withTenant, type PgDatabase } from '@openmig/ledger';
import { testMarkerOfOrganisation } from '@openmig/managed';
import { authenticate, getDbPool } from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import {
  A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING,
  A_TEST_ORGANISATIONS_SHARING_IS_PER_MIGRATION,
  CALENDAR_SHARING_IS_PER_MIGRATION,
  CALENDAR_SHARING_OF_NO_CALENDARS,
  FILE_SHARING_OF_NO_FILES,
  MAILBOX_ACCESS_OF_NO_MAIL,
  SHARING_NEEDS_AN_ADDRESS,
  fileSharingLine,
  fileSharingNotReadForThisSourceSaid,
  googleMailboxDelegationNotReadSaid,
  grantWithdrawnRefusal,
  isCredentialRefusal,
  localeOf,
  mailboxAccessNotReadForThisSourceSaid,
  microsoftAccountCalendarSharingNotRead,
  microsoftAccountFileSharingNotRead,
  microsoftAccountMailboxAccessNotRead,
  microsoftTokenEndpoint,
  log,
  notReadListing,
  notReadSaid,
  parseGoogleDriveSource,
  permissionsNotDiscoverable,
  resolveDropboxClient,
  resolveGoogleClient,
  sharingLinesOf,
  targetCredentialRecord,
  whyNotRead,
  withItsLine,
  withWhatHelps,
  type Bilingual,
  type DiscoveryDomain,
  type NotReadLine,
  type PermissionListing,
  type SharingSource,
  loggableWords,
} from '@openmig/shared';
import { tenantFetch } from '@openmig/shared/reachable-host';
import {
  createTokenProvider,
  directoryAvailability,
  driveSharingAvailability,
  DRIVE_SHARING_NOT_INVENTORIED_FOR_A_TESTER,
  DRIVE_SHARING_NOT_INVENTORIED_FOR_A_TESTER_NL,
  mailboxDelegations,
  resolveUserDriveId,
  scanCalendarPermissions,
  scanCalendarSharing,
  scanDrivePermissions,
  scanNextcloudShares,
  type HttpClient,
} from '@openmig/connectors';
import { runPermissionInventory, type CalendarTarget } from '@openmig/core';
import { SecretStore } from '@openmig/core/secret-store';
import {
  buildGoogleDriveSourceFrom,
  STORED_GOOGLE_CREDENTIAL_NAMES,
} from '@openmig/orchestration/drive-source-factory';
import { DROPBOX_CONNECTION_KIND } from '@openmig/orchestration/dropbox-source-factory';
import {
  connectionKindsWithFace,
  directorySourceOf,
  googleSourceKinds,
  microsoftSourceKinds,
} from '@openmig/orchestration/source-face-builders';
import {
  buildCalendarSourceFromConnection,
  buildFileSourceFromConnection,
  sourceCredentialsFor,
} from '@openmig/orchestration/build-deps-from-mapping';
import { calendarTargetOf } from '@openmig/orchestration/calendar-share';
import { markedSharesOnly, type MarkedShares } from '@openmig/orchestration/marked-only';
import { measureTargetScheduling } from '@openmig/orchestration/target-scheduling';
import {
  qualificationReportLines,
  qualifyAccount,
} from '@openmig/orchestration/account-qualification';
import { davUrl } from '@openmig/orchestration/dav-endpoint';
import { serverFault } from '../server-fault.ts';
import { writeRefusal } from '../write-refusal.ts';
import { NO_SUCH_MIGRATION } from './migrations/not-found-by-id.ts';
import { probeAnswers } from '../probe-answer.ts';
import { refusedOverTestLimit } from '../probe-limit.ts';
import { refusedAsClosed } from '../closed-organisation.ts';

const router = idsThatAreNoUuid(Router());

// One client for Graph and for the organisation's own Nextcloud. The second is
// a host a tenant gave us, so both go through the rule (0136 T1); Graph's
// address is public and passes it.
const httpClient: HttpClient = {
  async request({ url, method, headers }) {
    const res = await tenantFetch(url, { method, headers });
    return { status: res.status, body: await res.text(), headers: {} };
  },
};

// The request path's pool, built on first use as the other routes build theirs:
// `getDbPool()` throws when neither URL is set, so calling it at import would
// fail every importer that never asks for a report.
let _pool: ReturnType<typeof getDbPool> | null = null;
function pool(): ReturnType<typeof getDbPool> {
  if (!_pool) _pool = getDbPool();
  return _pool;
}

/**
 * Run `fn` in the caller's organisation, on the request path's pool.
 *
 * The ledger's `withTenant`, which `withTenantDb` in `auth.ts` wraps: one
 * transaction with `app.current_tenant` set, so on `app_user` the policies
 * filter every statement in it. Nothing slow happens inside: the scans and the
 * target's measurement run after the rows are read, outside the transaction.
 */
function inTenant<T>(tenantId: string, fn: (db: PgDatabase) => Promise<T>): Promise<T> {
  return withTenant(pool(), tenantId, fn);
}

/** The rows of one statement, typed as the caller reads them. */
async function rowsOf<R>(db: PgDatabase, query: ReturnType<typeof sql>): Promise<R[]> {
  return (await db.execute(query)).rows as R[];
}

/**
 * The report for one mailbox.
 *
 * Per mailbox rather than per tenant: permissions are held on somebody's
 * calendars and somebody's files, and a report that merged a whole tenant's
 * into one document would be unreadable at exactly the moment it is needed.
 */
router.get('/report', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });
      return;
    }
    // Either the address directly, or a mapping to resolve it from. The
    // second is what the UI uses: a screen knows which migration the
    // operator is looking at, not which mailbox is behind it, and asking
    // somebody to retype their own address is a way to get it wrong.
    const asked = typeof req.query.mailbox === 'string' ? req.query.mailbox.trim() : '';
    const mappingId = typeof req.query.mappingId === 'string' ? req.query.mappingId.trim() : '';
    // The reader's language (workplan 0144): Dutch only for exactly `nl`.
    // Nothing, or anything else, is English rather than a refusal: the smoke
    // script and an operator's curl ask without it, and a report in the
    // wrong language still warns about cutover where a 400 would not.
    const lang = localeOf(req.query.lang);
    let mailbox = asked;

    // A `mappingId` that is no UUID names no migration: answered as one that
    // is not there, before the database is asked (workplan 0178, A1; the path
    // ids' answer, `an-id-that-is-no-uuid.ts`).
    if (mailbox === '' && mappingId !== '' && !isUuid(mappingId)) {
      writeRefusal(res, 404, NO_SUCH_MIGRATION);
      return;
    }

    // NO ADDRESS IS NO REASON TO REFUSE (the owner, 2027-01-01). A Dropbox has
    // none, and a Nextcloud's or a Drive's may be stored without one: what can
    // be read there is read, and the one scan that is asked by address says so
    // itself (`inventoryScansFrom`).
    if (mailbox === '' && mappingId !== '') {
      mailbox = (await resolveMappingMailbox(tenantId, mappingId)) ?? '';
    } else if (mailbox === '') {
      // The appliance's code for the same refusal (workplan 0182 T3).
      writeRefusal(res, 400, {
        error: 'missing_mailbox',
        message:
          'a mailbox is required: GET /api/permissions/report?mailbox=someone@example.com ' +
          '(or ?mappingId=… to resolve it from a migration)',
      });
      return;
    }

    // The report reads the source and measures the destination with their
    // stored access, so a closed organisation gets none (0085 T2). Asked in
    // the caller's organisation, on the same pool as every read here.
    if (await refusedAsClosed(res, tenantId, pool())) return;

    // A migration's report reads THAT migration's source and target, never
    // whatever else the organisation connected (the owner, 2026-10-03: the
    // Finish page of a Microsoft migration listed a Google migration's Drive
    // shares). An address asked for directly names no migration, and keeps
    // the organisation-wide answer it always had.
    const ofItsMigration = mappingId !== '' && asked === '';
    // Except in a test organisation (workplan 0162): that answer reads its
    // accounts whole, and a test's sharing is read per migration, only on the
    // items its marker selects. A test organisation is one that carries the
    // marker itself (T1), whether or not it holds a migration yet or still,
    // or one whose migrations carry it. Refused before anything is read, and
    // before the member's test limit counts it: nothing is connected to.
    if (!ofItsMigration && (await testsWithAMarker(tenantId))) {
      writeRefusal(
        res,
        409,
        {
          error: 'test_organisation',
          message: A_TEST_ORGANISATIONS_SHARING_IS_PER_MIGRATION.en,
          messageNl: A_TEST_ORGANISATIONS_SHARING_IS_PER_MIGRATION.nl,
        },
        { code: 'test_organisation' },
      );
      return;
    }

    // The report measures the organisation's own DAV target again, at the
    // address somebody typed: one test against the member's limit (0136 T3).
    if (refusedOverTestLimit(req, res)) return;

    const scans = ofItsMigration
      ? await migrationInventoryScans(tenantId, mappingId, mailbox || undefined)
      : await tenantInventoryScans(tenantId, mailbox);
    // A test migration whose old system gave a share without saying what it
    // is on: no report is made, as no list is saved (`InventoryScans.refused`).
    if (scans.refused) {
      writeRefusal(
        res,
        409,
        { error: 'test_migration', message: scans.refused.en, messageNl: scans.refused.nl },
        { code: 'test_migration' },
      );
      return;
    }

    // The target's side of the story (0105 T0): measured live at report
    // time, same derive-on-every-read philosophy as the scans. Undefined for
    // a tenant with no DAV target — the section then does not appear.
    const measureTargetConduct = ofItsMigration
      ? await migrationTargetConduct(tenantId, mappingId)
      : await tenantTargetConduct(tenantId);

    const markdown = await runPermissionInventory({
      // By its address, and by what it is called where there is none.
      mappingLabel: mailbox || scans.migrationName || mappingId.slice(0, 8),
      generatedOn: new Date().toISOString().slice(0, 10),
      lang,
      // A test migration's report says, at its head, that it lists the
      // rights on marked items only (workplan 0162, #2011's review): the
      // banner the Finish page shows is not in the Markdown it downloads.
      ...(scans.testMarker !== undefined ? { testMarker: scans.testMarker } : {}),
      // Always in the report, and now worded for the tenant's own source —
      // see `tenantInventoryScans`.
      delegationReason: scans.delegationReason,
      delegationReasonNl: scans.delegationReasonNl,
      ...(scans.copies ? { copies: scans.copies } : {}),
      // Whether a calendar can be shared again from here (workplan 0171 T7).
      ...(ofItsMigration ? { calendars: await migrationCalendarTarget(tenantId, mappingId) } : {}),
      // BOTH scans are always passed, even when nothing can be read. An
      // omitted dep falls back to the pass's generic "no reader is
      // configured", and these two are not unconfigured — each has a specific
      // reason a reader can act on, and they are different reasons.
      scanCalendars: scans.scanCalendars,
      scanDrive: scans.scanDrive,
      ...(measureTargetConduct ? { measureTargetConduct } : {}),
      error: (m, err) => log.error(m, loggableWords(err)),
    });

    res.type('text/markdown; charset=utf-8').send(markdown);
  } catch (error) {
    // A migration deleted while its report was being made (workplan 0162):
    // answered as a migration that is not there, never as the organisation's.
    if (error instanceof MigrationGone) {
      writeRefusal(res, 404, NO_SUCH_MIGRATION);
      return;
    }
    if (error instanceof SourceNotFound) {
      // A mapping whose source the ledger cannot find in this organisation
      // cannot be read, and saying which is missing beats a bare 400 (rule 9).
      // In a tester's words, both languages (the owner, 2026-10-16): the way
      // around it, `?mailbox=`, is a query parameter nobody on the Finish page
      // can type, so it goes to the log, and the tester to us.
      log.warn(
        `[permissions] migration ${error.mappingId} names no source of this organisation; ` +
          'ask for the report with ?mailbox=someone@example.com instead',
      );
      // Under the appliance's code for the same fact, as the sharing rescan's
      // (workplan 0182 T3).
      writeRefusal(res, 409, {
        error: 'address_unstated',
        message:
          'This migration does not record which mailbox it reads, so its permissions could ' +
          'not be read. Please contact us.',
        messageNl:
          'Deze migratie legt niet vast welk postvak ze leest, dus de rechten konden niet ' +
          'worden gelezen. Neem contact met ons op.',
      });
      return;
    }
    serverFault(res, 'report_failed', 'rendering the permission report', error);
  }
});

type Available = Extract<ReturnType<typeof directoryAvailability>, { ok: true }>;

/**
 * WHY AN `o365` SOURCE'S SHARING WAS NOT READ, for the person on the Finish
 * page (workplan 0141 T11). The reason `directoryAvailability` gives names this
 * stack's `OAUTH2_*` settings, and is written for an operator. What is true for
 * a tester is that Ownpace reads a directory with its own settings, never with
 * the registration the customer stored on the connection. In a tester's
 * words, in both languages, since 2026-10-16 (it said *"this deployment does
 * not yet read a directory with the organisation's own app registration"*).
 */
export const O365_NOT_READ_WITH_ITS_OWN_REGISTRATION_SAID: Bilingual = {
  en:
    "Ownpace does not yet read sharing through your organisation's own oauth-app, so sharing " +
    'on this Microsoft 365 account was not read. Note it by hand before you switch over',
  nl:
    'Ownpace leest delen nog niet via de eigen oauth-app van uw organisatie, dus delen op dit ' +
    'Microsoft 365-account is niet gelezen. Noteer het zelf voordat u overstapt',
};

/** The English half, which every door that imported it keeps reading. */
export const O365_NOT_READ_WITH_ITS_OWN_REGISTRATION = O365_NOT_READ_WITH_ITS_OWN_REGISTRATION_SAID.en;

function graphToken(available: Available, graphTenantId: string): () => Promise<string> {
  const provider = createTokenProvider({
    tokenEndpoint: microsoftTokenEndpoint(graphTenantId),
    clientId: available.clientId,
    clientSecret: available.clientSecret,
    tenantId: graphTenantId,
    scope: 'https://graph.microsoft.com/.default',
  });
  return async () => (await provider.getToken()).accessToken;
}

/**
 * The address behind a mapping, when it recorded one: the same resolution the
 * report route uses, exported so the sharing queue's rescan (ADR-0032) asks the
 * identical question. Many record none. A Dropbox has no mailbox, and the
 * create route stores an empty address for whatever was typed without one. So
 * none is an answer, and no refusal.
 */
export async function resolveMappingMailbox(
  tenantId: string,
  mappingId: string,
): Promise<string | undefined> {
  // The mailbox must be the mapping's own organisation's, not merely the one
  // `source_mailbox_id` names. Under row security another organisation's
  // mailbox is not there to join; on the owner's connection, which
  // `getDbPool()` falls back to without `APP_DATABASE_URL`, this is the filter.
  const rows = await inTenant(tenantId, (db) =>
    rowsOf<{ primary_address: string | null }>(
      db,
      sql`SELECT mb.primary_address
       FROM mailbox_mapping mm
       JOIN mailbox mb ON mb.id = mm.source_mailbox_id AND mb.tenant_id = mm.tenant_id
      WHERE mm.tenant_id = ${tenantId} AND mm.id = ${mappingId}`,
    ),
  );
  const address = rows[0]?.primary_address?.trim() ?? '';
  return address === '' ? undefined : address;
}

/**
 * What the tenant's TARGET will do with what a migration writes (0105 T0) —
 * the scheduling verdict, measured on the connected DAV target the way the
 * scans resolve the source. Returns undefined when no such target is
 * connected: a mail-only tenant gets no section rather than a vacuous one.
 * carddav is excluded — an address-book target has no scheduling to measure.
 */
async function tenantTargetConduct(
  tenantId: string,
): Promise<(() => Promise<readonly string[]>) | undefined> {
  const rows = await inTenant(tenantId, (db) =>
    rowsOf<{ secret_ref: string | null; config: unknown; kind: string }>(
      db,
      sql`SELECT secret_ref, config, kind FROM connection
      WHERE tenant_id = ${tenantId} AND role = 'target' AND kind IN ('caldav', 'nextcloud', 'webdav') LIMIT 1`,
    ),
  );
  const target = rows[0];
  if (!target) return undefined;
  return targetConductOf(tenantId, target);
}

/**
 * The same measurement, of ONE migration's own target: its target mailbox's
 * connection with the migration's overrides merged over it, as a pass opens
 * it (`loadDomainConnections`). A migration whose target is not DAV-shaped
 * gets no section, even when the organisation has another migration's
 * Nextcloud connected. Only a migration whose target mailbox names no
 * connection, a row older than that column, falls back to the organisation's.
 */
async function migrationTargetConduct(
  tenantId: string,
  mappingId: string,
): Promise<(() => Promise<readonly string[]>) | undefined> {
  const target = await migrationTargetOf(tenantId, mappingId);
  if (!target) return tenantTargetConduct(tenantId);
  if (!['caldav', 'nextcloud', 'webdav'].includes(target.kind)) return undefined;
  return targetConductOf(tenantId, target);
}

/** One migration's own target connection, its overrides merged over the config, or undefined when it names none. */
async function migrationTargetOf(
  tenantId: string,
  mappingId: string,
): Promise<{ secret_ref: string | null; config: Record<string, unknown>; kind: string } | undefined> {
  const rows = await inTenant(tenantId, (db) =>
    rowsOf<{ secret_ref: string | null; config: unknown; kind: string; override: unknown }>(
      db,
      sql`SELECT c.secret_ref, c.config, c.kind, mm.target_config_override AS override
       FROM mailbox_mapping mm
       JOIN mailbox mb ON mb.id = mm.target_mailbox_id AND mb.tenant_id = mm.tenant_id
       JOIN connection c ON c.id = mb.connection_id AND c.tenant_id = mm.tenant_id
      WHERE mm.tenant_id = ${tenantId} AND mm.id = ${mappingId}`,
    ),
  );
  const target = rows[0];
  return target && { ...target, config: { ...((target.config ?? {}) as object), ...((target.override ?? {}) as object) } };
}

/**
 * Where one migration's calendars go, as far as sharing one again depends on
 * it (workplan 0171 T7): what the report, the sharing list and its presses
 * each judge a calendar's row by, so they say the same of it.
 */
export async function migrationCalendarTarget(tenantId: string, mappingId: string): Promise<CalendarTarget> {
  return calendarTargetOf(await migrationTargetOf(tenantId, mappingId));
}

/** Measure one DAV-shaped target connection: the qualification, or the scheduling verdict. */
function targetConductOf(
  tenantId: string,
  target: { secret_ref: string | null; config: unknown; kind: string },
): () => Promise<readonly string[]> {
  return async () => {
    const config = (target.config ?? {}) as Record<string, unknown> & {
      credentials?: Record<string, string>;
    };
    const creds = target.secret_ref
      ? SecretStore.decryptCredentials(target.secret_ref)
      : (config.credentials ?? {});
    // The full qualification when the kind supports it (0106 T0): which
    // object types this account answered for, with the scheduling verdict
    // folded into the calendar face it belongs to. Handed the target's record
    // as every door builds it (`targetCredentialRecord`, workplan 0161 T1):
    // for the DAV kinds measured here, the pair it always was; for a kind
    // that signs in to mail apart, the mailbox's login beside it, which a
    // hand-built pair would drop.
    const qualification = await qualifyAccount(target.kind, config, targetCredentialRecord(target.kind, creds));
    // The target's address is one the organisation typed, so a face it
    // refused is said from its parts, as on the Test button (0136 T3).
    if (qualification) {
      return qualificationReportLines(
        probeAnswers('reporting permissions', tenantId).qualification(qualification),
      );
    }
    const verdict = await measureTargetScheduling(
      davUrl(config),
      creds.username ?? '',
      creds.password ?? '',
      undefined,
      target.kind,
    );
    return [verdict.sentence];
  };
}

/**
 * The two §14.2 scans for one tenant's mailbox, resolved from what the tenant
 * actually connected (workplan 0029 T1/T5). Only for an address asked for
 * directly, which names no migration: a migration's report and its sharing
 * checklist read its own source, through `migrationInventoryScans` below, so
 * the queue can never know more or less than the report.
 *
 * A Google Drive source's outbound shares are readable with the Drive scope
 * the connection already holds — no extra consent decision, unlike
 * `Files.Read.All`. A tenant carrying BOTH an o365 and a google-drive source
 * gets the Drive answer for the file section (its files are the ones
 * migrating through this tool) and the Graph answer for calendars.
 */
export async function tenantInventoryScans(
  tenantId: string,
  mailbox: string,
): Promise<InventoryScans> {
  // The four lookups, in one transaction in the caller's organisation.
  const { microsoftRows, driveRows, davRows, dropboxRows } = await inTenant(tenantId, async (db) => ({
    // EVERY MICROSOFT KIND, not `o365` alone (workplan 0141 T11). A tenant whose
    // source was a Microsoft account found nothing here, and its calendar section
    // said the tenant had no Microsoft 365 source connection.
    microsoftRows: await rowsOf<{ kind: string; config: unknown }>(
      db,
      sql`SELECT kind, config FROM connection
      WHERE tenant_id = ${tenantId} AND role = 'source' AND kind = ANY(${sql.param([...microsoftSourceKinds()])}::text[])`,
    ),
    // EVERY STORED KIND WHOSE FILE FACE IS THE DRIVE CONNECTOR — asked of the
    // table that decides it, because the literal this line used to carry was
    // not a `connection.kind` at all.
    //
    // THE DEFECT (the owner, 2026-09-17: the Sharing page found no Google
    // sharings on a live migration full of them). This query read
    // `kind = 'google-drive'`, and that value cannot appear in the column: the
    // CHECK constraint migration 0008 added spells it `google_drive`, and the
    // hyphen is the WIZARD's word for the same provider. So the lookup matched
    // nothing for anybody, ever — not the `google` ACCOUNT kind the owner was
    // running, and not the legacy Drive connection it was written for. The scan
    // below never ran, and the page printed a not-discoverable sentence written
    // for a different source, which reads as "nothing is shared". Hard rule 9
    // forbids a blind spot to look like a finding, and this one did.
    //
    // Both halves are fixed by asking the right question: `connectionKindsWithFace`
    // reads `ACCOUNT_FACE_BUILDERS` and `SINGLE_PURPOSE_FACES`, which is where
    // `google` (the account kind, whose file face IS `google-drive`) and
    // `google_drive` (the single-purpose row) are already written down. A kind
    // that gains a Drive face is in this answer the day the table says so.
    driveRows: await rowsOf<{ secret_ref: string | null; config: unknown }>(
      db,
      sql`SELECT secret_ref, config FROM connection
      WHERE tenant_id = ${tenantId} AND role = 'source' AND kind = ANY(${sql.param([...connectionKindsWithFace('file', 'google-drive')])}::text[]) LIMIT 1`,
    ),
    // A Nextcloud (or plain-WebDAV) source: its outbound shares are one OCS GET
    // away (0104 T2). Before this, a DAV source's sharing was a blind spot with
    // a Graph-worded reason — the wrong errand entirely.
    davRows: await rowsOf<{ secret_ref: string | null; config: unknown }>(
      db,
      sql`SELECT secret_ref, config FROM connection
      WHERE tenant_id = ${tenantId} AND role = 'source' AND kind IN ('nextcloud', 'webdav') LIMIT 1`,
    ),
    // A Dropbox source (workplan 0055 T6), by the kinds whose files are one.
    dropboxRows: await rowsOf<{ secret_ref: string | null; config: unknown }>(
      db,
      sql`SELECT secret_ref, config FROM connection
      WHERE tenant_id = ${tenantId} AND role = 'source' AND kind = ANY(${sql.param([...connectionKindsWithFace('file', 'dropbox')])}::text[]) LIMIT 1`,
    ),
  }));
  const stored = (row: { secret_ref: string | null; config: unknown }): ScanConnection => ({
    config: row.config,
    credentials: () => storedCredentials(row.secret_ref, row.config),
  });
  return inventoryScansFrom(mailbox, {
    microsoftRows,
    driveRows: driveRows.map(stored),
    davRows: davRows.map(stored),
    dropboxRows: dropboxRows.map(stored),
  });
}

/**
 * The two scans for ONE MIGRATION, from its own source connection and nothing
 * else the organisation connected (the owner's report of 2026-10-03).
 *
 * THE DEFECT. The report and the sharing checklist are per migration, and
 * `share_grant` is keyed by it (ADR-0032), but the scans that fill them were
 * resolved by `tenantInventoryScans` above: every Microsoft source in the
 * organisation, its first Google Drive source and its first DAV source, Drive
 * asked first. An organisation running a Microsoft migration beside a Google
 * one therefore got the Google account's Drive shares on the Microsoft
 * migration's Finish page, saved into its checklist by a rescan, and the
 * Google migration's report took Microsoft's wording for its mailbox. The pass
 * itself had the same defect once and was fixed in `loadDomainConnections`
 * (`build-deps-from-mapping.ts`): this is that resolution, migration →
 * source mailbox → connection, with the migration's override merged over the
 * connection's config and its own grant applied, as a pass opens the source.
 *
 * A WITHDRAWN GRANT READS NOTHING (ADR-0035): each scan answers with the same
 * sentence the pass refuses with, and no credential is decrypted.
 *
 * A migration whose source mailbox names another organisation's connection,
 * which only a row written by hand reaches, keeps the organisation-wide answer
 * it has always had, said in the log, as the pass falls back for the same rows.
 * A withdrawn grant is read before that fallback, so such a migration reads
 * nothing either once its grant is taken back. And one whose source mailbox is
 * itself another organisation's has neither an address nor an account of its
 * own: nothing is read for it, and `SourceNotFound` is thrown for the door to
 * say so.
 *
 * ONLY WHAT THE MIGRATION COPIES IS READ (workplan 0171 T7 for calendars; the
 * owner, 2027-01-01, for the rest). Who the files of an account are shared with
 * is no business of a migration of its mail, and nothing there could be shared
 * again. A section it does not copy says that, and asks nobody.
 *
 * A TEST MIGRATION'S SCANS KEEP ONLY WHAT ITS MARKER SELECTS (workplan 0162,
 * the first thing T1 settles before any marker can be set). The scans read
 * the account's sharing whole, and the rescan saves it into `share_grant`
 * while the report returns it as text, so under a marker every grant on a
 * thing whose own name does not carry it is dropped here, before either sees
 * it (`markedSharesOnly`, T2's `carriesMarker`). A grant the scan could not
 * name refuses both: `refused` is set, and each scan answers that sentence.
 * Read for every migration, fallback or not, from the migration's own row,
 * where the marker never changes, in the same statement as its source.
 *
 * A MIGRATION THAT IS GONE IS NOT READ AS ONE WITHOUT A MARKER (the review of
 * #2011). Each door reads the migration's mailbox first, and a delete that
 * lands before this statement used to find no row here: the organisation's
 * connections were read instead, as for a mailbox that names none, and a
 * marker read after them found nothing, so a test's report listed the whole
 * account. The migration's own row decides now, read once with its source:
 * absent, nothing is read, and `MigrationGone` is thrown for the door to
 * answer 404.
 */
export async function migrationInventoryScans(
  tenantId: string,
  mappingId: string,
  mailbox: string | undefined,
): Promise<InventoryScans> {
  const own = await migrationSourceOf(tenantId, mappingId);
  if (own === undefined) throw new MigrationGone(mappingId);
  const scans: InventoryScans = {
    ...(await sourceInventoryScans(tenantId, mappingId, mailbox, own)),
    ...(own.name?.trim() ? { migrationName: own.name.trim() } : {}),
  };
  const marker = own.test_marker ?? undefined;
  return marker === undefined ? scans : { ...(await onlyMarkedShares(scans, marker)), testMarker: marker };
}

/**
 * A migration that is not there when its scans read its row: deleted after
 * its door read its mailbox. Each door answers it as `scope` answers a
 * migration that is not there, 404.
 */
export class MigrationGone extends Error {
  readonly mappingId: string;

  constructor(mappingId: string) {
    super(`migration ${mappingId} is not there`);
    this.name = 'MigrationGone';
    this.mappingId = mappingId;
  }
}

/**
 * A migration whose old account is not to be found in its organisation: its
 * source mailbox is another one's, and so are the address and the connection
 * behind it. Nothing is read, and each door answers that it could not be (409).
 */
export class SourceNotFound extends Error {
  readonly mappingId: string;

  constructor(mappingId: string) {
    super(`migration ${mappingId} names no source of its organisation`);
    this.name = 'SourceNotFound';
    this.mappingId = mappingId;
  }
}

/** A migration's own row, as its scans read it. */
interface MigrationSource {
  /** What its owner calls it, or null. */
  readonly name: string | null;
  /** Its test marker, or null for a migration that is not a test. */
  readonly test_marker: string | null;
  /** Its source connection, with its kind, or nulls where its source mailbox, or that mailbox's connection, is another organisation's. */
  readonly connection_id: string | null;
  readonly kind: string | null;
  readonly config: unknown;
  readonly secret_ref: string | null;
  readonly override: unknown;
  readonly mapping_secret_ref: string | null;
  readonly grant_withdrawn_at: Date | string | null;
  /** The kinds of data it copies: only of those is the sharing read. */
  readonly copies: ReadonlyArray<DiscoveryDomain>;
}

/**
 * The migration's marker and its source connection, in one statement, or
 * undefined when the migration is gone. Joined LEFT, so a migration whose
 * source mailbox, or that mailbox's connection, is another organisation's is
 * still found, with a null `kind`.
 */
async function migrationSourceOf(tenantId: string, mappingId: string): Promise<MigrationSource | undefined> {
  const rows = await inTenant(tenantId, (db) =>
    rowsOf<MigrationSource>(
      db,
      sql`SELECT mm.name, mm.test_marker, c.id AS connection_id, c.kind, c.config, c.secret_ref,
             mm.source_config_override AS override,
             mm.source_secret_ref AS mapping_secret_ref, mm.grant_withdrawn_at,
             ARRAY(SELECT sel.domain FROM scope_selection sel
                    WHERE sel.tenant_id = mm.tenant_id AND sel.mapping_id = mm.id AND sel.included) AS copies
       FROM mailbox_mapping mm
       LEFT JOIN mailbox mb ON mb.id = mm.source_mailbox_id AND mb.tenant_id = mm.tenant_id
       LEFT JOIN connection c ON c.id = mb.connection_id AND c.tenant_id = mm.tenant_id
      WHERE mm.tenant_id = ${tenantId} AND mm.id = ${mappingId}`,
    ),
  );
  return rows[0];
}

/**
 * Whether this organisation tests with a marker: it carries one itself, or
 * one of its migrations does. The organisation's own marker (T1,
 * `test_organisation`) is what makes it a test before its first migration
 * and after its last, which §6 step 7 deletes while the account stays; and
 * every migration made in it carries the marker from its creation (§2 (b)).
 * A migration's marker is asked too, as #2011 asked it, so that one written
 * by hand still counts.
 */
async function testsWithAMarker(tenantId: string): Promise<boolean> {
  return inTenant(tenantId, async (db) => {
    if ((await testMarkerOfOrganisation(db, tenantId)) !== undefined) return true;
    const rows = await rowsOf<{ one: number }>(
      db,
      sql`SELECT 1 AS one FROM mailbox_mapping
       WHERE tenant_id = ${tenantId} AND test_marker IS NOT NULL LIMIT 1`,
    );
    return rows.length > 0;
  });
}

/** One scan's answer under a marker: what it keeps, what it could not name, or what it threw. */
type Kept = MarkedShares | { readonly threw: unknown };

async function keptBy(scan: () => Promise<PermissionListing>, marker: string): Promise<Kept> {
  try {
    return markedSharesOnly(await scan(), marker);
  } catch (threw) {
    return { threw };
  }
}

/** A scan answering again what it kept, or throwing again what it threw. */
function givenAgain(kept: Exclude<Kept, { readonly untied: number }>): () => Promise<PermissionListing> {
  return async () => {
    if ('threw' in kept) throw kept.threw;
    return kept.listing;
  };
}

/**
 * The two scans for a test migration: each run once, here, and given again
 * with only the grants on marked things. A scan that threw throws again when
 * asked, so the report states it and the rescan fails as they always did. A
 * grant either scan could not name makes both answer the refusal instead,
 * and sets `refused`, which both doors answer with before writing anything.
 *
 * Exported for its own test: the calendar half has no source the doors' test
 * can fake cheaply (Graph's calendar scan reads an `o365` source).
 */
export async function onlyMarkedShares(scans: InventoryScans, marker: string): Promise<InventoryScans> {
  const calendars = await keptBy(scans.scanCalendars, marker);
  const drive = await keptBy(scans.scanDrive, marker);
  if ('untied' in calendars || 'untied' in drive) {
    const refusal = notReadListing(A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING);
    return {
      ...scans,
      refused: A_TEST_MIGRATIONS_SHARING_NAMED_NOTHING,
      scanCalendars: async () => refusal,
      scanDrive: async () => refusal,
    };
  }
  return { ...scans, scanCalendars: givenAgain(calendars), scanDrive: givenAgain(drive) };
}

/** The two scans from the migration's own source, before any marker is applied. */
async function sourceInventoryScans(
  tenantId: string,
  mappingId: string,
  mailbox: string | undefined,
  source: MigrationSource,
): Promise<InventoryScans> {
  const kind = source.kind;
  const copies = new Set(source.copies);
  // A WITHDRAWN GRANT FIRST, whatever the mailbox names (#2011's second
  // review): read before the fallback below, which would otherwise read the
  // organisation's connections for a migration whose grant was taken back,
  // and save their sharing on a rescan. Nothing is read, no provider is
  // asked, and no credential is decrypted.
  if (source.grant_withdrawn_at) {
    const withdrawn = notReadSaid(grantWithdrawnRefusal(new Date(source.grant_withdrawn_at)));
    const lines = sharingLinesOf(sharingSourceOf(kind ?? undefined, {}), 'withdrawn');
    // Handed no connection, these ask nobody. What the migration does not copy
    // they say themselves, whoever withdrew what.
    const unasked = inventoryScansFrom(mailbox, { ...(kind !== null ? { sourceKind: kind } : {}), copies });
    return {
      ...unasked,
      ...(copies.has('calendar') ? { scanCalendars: async () => notReadListing(withdrawn, lines.calendars) } : {}),
      ...(copies.has('file') ? { scanDrive: async () => notReadListing(withdrawn, lines.files) } : {}),
    };
  }
  if (kind === null) {
    if (mailbox === undefined) throw new SourceNotFound(mappingId);
    log.warn(
      `[permissions] migration ${mappingId}: its source mailbox, or the connection that mailbox ` +
        "names, is not this organisation's (only a row written by hand reaches that); reading " +
        "the organisation's source connections instead. Fine for an organisation with one " +
        'source; ambiguous the moment there are two.',
    );
    return { ...(await tenantInventoryScans(tenantId, mailbox)), copies };
  }
  const config = {
    ...((source.config ?? {}) as Record<string, unknown>),
    ...((source.override ?? {}) as Record<string, unknown>),
  };
  const own: ScanConnection = {
    config,
    credentials: () =>
      sourceCredentialsFor(
        kind,
        'source',
        storedCredentials(source.secret_ref, config),
        source.mapping_secret_ref,
      ),
  };
  return inventoryScansFrom(mailbox, {
    sourceKind: kind,
    copies,
    microsoftRows: microsoftSourceKinds().includes(kind) ? [{ kind, config }] : [],
    driveRows: connectionKindsWithFace('file', 'google-drive').includes(kind) ? [own] : [],
    davRows: kind === 'nextcloud' || kind === 'webdav' ? [own] : [],
    dropboxRows: connectionKindsWithFace('file', 'dropbox').includes(kind) ? [own] : [],
    calendars: { ...own, kind },
    // A person's own sign-in, given through their link, stands on the
    // migration. The page Accounts has no *Reconnect* for it, and a link does
    // not ask for more, so there is nowhere to send anybody.
    ...(source.connection_id !== null && source.mapping_secret_ref === null ? { reconnectAt: source.connection_id } : {}),
  });
}

/** What the two scans and the delegation sentence are resolved from. */
interface ScanSources {
  /**
   * The migration's own source kind, when the scans are for one migration.
   * Absent for an address asked for directly, which reads the organisation's
   * connections and is placed by the rows found.
   */
  readonly sourceKind?: string;
  /** What the migration copies. Absent for an address asked for directly, which is no migration. */
  readonly copies?: ReadonlySet<DiscoveryDomain>;
  readonly microsoftRows?: ReadonlyArray<{ kind: string; config: unknown }>;
  readonly driveRows?: ReadonlyArray<ScanConnection>;
  readonly davRows?: ReadonlyArray<ScanConnection>;
  readonly dropboxRows?: ReadonlyArray<ScanConnection>;
  /**
   * The migration's source as its calendars are read (workplan 0171 T7). Absent
   * for an address asked for directly: whose calendars and which of them are
   * copied is one migration's to say.
   */
  readonly calendars?: ScanConnection & { readonly kind: string };
  /** The connection whose *Reconnect* can give a permission that a scan misses, where there is one. */
  readonly reconnectAt?: string;
}

/**
 * A source connection a scan reads. Its credentials are resolved when the
 * scan runs, inside the scan's own handling, as they always were.
 */
interface ScanConnection {
  readonly config: unknown;
  readonly credentials: () => Record<string, string>;
}

/** The two scans, and the delegation sentence beside them. */
export interface InventoryScans {
  scanCalendars: () => Promise<PermissionListing>;
  scanDrive: () => Promise<PermissionListing>;
  /**
   * Mailbox delegation, unread, worded for THIS source. Carried here rather
   * than called inline by each consumer so the report and the sharing
   * checklist cannot say different things about the same account.
   */
  delegationReason: string;
  /** The same, in Dutch, for the Sharing checklist (the owner, 2026-10-16). */
  delegationReasonNl: string;
  /** And as that page lists it: one short line (the owner, 2027-01-01). */
  delegationLine?: NotReadLine;
  /** What the migration copies, which is all that page speaks of. Absent for an address asked for directly. */
  copies?: ReadonlySet<DiscoveryDomain>;
  /** What the migration is called: what names a report of one that has no address. */
  migrationName?: string;
  /**
   * Set for a test migration whose scans gave a grant without the name of
   * what it is on (workplan 0162): a grant that can be neither kept nor set
   * aside. The rescan and the report answer with it, in the reader's
   * language, and write and return nothing; each scan answers it as a blind
   * spot too, so a caller that did not ask reads nothing either.
   */
  refused?: Bilingual;
  /**
   * The test migration's marker, set where the scans keep only what it
   * selects (workplan 0162): the report says at its head that it lists the
   * rights on marked items only.
   */
  testMarker?: string;
}

/** A connection's own stored credentials: its secret, or what its config carries. */
function storedCredentials(secretRef: string | null, config: unknown): Record<string, string> {
  return secretRef
    ? SecretStore.decryptCredentials(secretRef)
    : (((config ?? {}) as { credentials?: Record<string, string> }).credentials ?? {});
}

/**
 * WHICH FAMILY OF SOURCE THE REPORT SPEAKS TO (the owner, 2026-10-14). Each
 * says what is true of it: Microsoft its Exchange and Graph sentences, Google
 * Gmail's settings, Nextcloud its share scan, and every other source a neutral
 * sentence of its own (`mailboxAccessNotReadForThisSource` and its two
 * siblings). Until then every source that was not a Google Drive was handed
 * Microsoft's: Exchange Online PowerShell for an IMAP mailbox, and *"this
 * tenant has no Microsoft 365 source connection"* for a Dropbox's calendars.
 *
 * PERSONAL OR AN ORGANISATION'S, as far as the stored row can say (the owner,
 * 2026-10-16). The kind tells them apart: `o365` is an administrator's app
 * registration in an organisation's Microsoft 365, the one kind that can hold
 * application permissions (`directoryAvailability`); every other Microsoft
 * kind is `microsoft`, *Connect with Microsoft*, one person's own delegated
 * sign-in, the way an Outlook.com account is connected. The second can be a
 * work or school account too, and nothing stored says which, so its sentences
 * are true of both (`microsoftAccountMailboxAccessNotRead` in shared).
 *
 * A migration's own kind decides: a `gmail` row has no Drive face and is a
 * Google source all the same. An address asked for directly has no kind, and
 * keeps the rows' answer.
 */
function sharingSourceOf(
  sourceKind: string | undefined,
  found: { readonly microsoftKind?: string | undefined; readonly googleDrive?: boolean; readonly dropbox?: boolean },
): SharingSource {
  const microsoftKind =
    found.microsoftKind ?? (sourceKind !== undefined && microsoftSourceKinds().includes(sourceKind) ? sourceKind : undefined);
  if (microsoftKind !== undefined) return microsoftKind === 'o365' ? 'microsoft' : 'microsoftAccount';
  if (sourceKind !== undefined ? googleSourceKinds().includes(sourceKind) : found.googleDrive) return 'google';
  if (sourceKind !== undefined ? connectionKindsWithFace('file', 'dropbox').includes(sourceKind) : found.dropbox) return 'dropbox';
  return sourceKind !== undefined && connectionKindsWithFace('file', 'box').includes(sourceKind) ? 'box' : 'other';
}

/**
 * A source that could not be opened, or that threw. One whose sign-in is not
 * complete says so itself, in both languages. For any other it depends on what
 * it says whether asking again can help (`whyNotRead`).
 */
function couldNotBeOpened(err: unknown, place: string): PermissionListing {
  if (isCredentialRefusal(err)) return notReadListing(notReadSaid(err.refusal));
  const why = whyNotRead(err);
  return {
    kind: 'not_discoverable',
    reason: permissionsNotDiscoverable(err instanceof Error ? err.message : String(err)),
    ...(why === 'signIn' ? { needs: 'signIn' as const } : { line: fileSharingLine(place, why) }),
  };
}

/**
 * Who a Google Drive's files are shared with, asked of the Drive a pass would
 * open: from the folder it begins at, and with its formats for Google's own
 * documents, which are in the names of their copies.
 */
async function googleDriveSharing(connection: ScanConnection): Promise<PermissionListing> {
  try {
    const creds = connection.credentials();
    // THE DEPLOYMENT MAY CARRY THE CLIENT (ADR-0041). An account
    // connection made through Connect with Google stores the refresh
    // token and, when the deployment has its own application, no client
    // pair at all — so handing these credentials straight to the builder
    // would refuse for a missing clientId on a connection that is
    // perfectly usable. The same resolver every other Google door uses
    // decides, and its refusal is a sentence rather than a throw.
    const client = resolveGoogleClient({ clientId: creds['clientId'], clientSecret: creds['clientSecret'] });
    if (!client.ok) return { kind: 'not_discoverable', reason: permissionsNotDiscoverable(client.reason) };
    const source = buildGoogleDriveSourceFrom(
      parseGoogleDriveSource((connection.config ?? {}) as Record<string, unknown>),
      { ...creds, clientId: client.clientId, clientSecret: client.clientSecret },
      STORED_GOOGLE_CREDENTIAL_NAMES,
    ) as unknown as { listOwnedShareGrants(): Promise<PermissionListing> };
    return await source.listOwnedShareGrants();
  } catch (err) {
    return couldNotBeOpened(err, 'Google Drive');
  }
}

/**
 * Who a Dropbox is shared with (workplan 0055 T6), asked of the Dropbox a pass
 * would open, as a pass opens it: at the one folder the migration reads, where
 * it reads one, with its format for Paper documents, and with the deployment's
 * own app where the connection has none (ADR-0041).
 */
async function dropboxSharing(connection: ScanConnection): Promise<PermissionListing> {
  try {
    const creds = connection.credentials();
    const client = resolveDropboxClient({ clientId: creds['clientId'], clientSecret: creds['clientSecret'] });
    if (!client.ok) return { kind: 'not_discoverable', reason: permissionsNotDiscoverable(client.reason) };
    const source = buildFileSourceFromConnection(
      {
        kind: DROPBOX_CONNECTION_KIND,
        config: (connection.config ?? {}) as Record<string, unknown>,
        creds: { ...creds, clientId: client.clientId, clientSecret: client.clientSecret },
      },
      undefined,
    ) as unknown as { listOwnedShareGrants(): Promise<PermissionListing> };
    return await source.listOwnedShareGrants();
  } catch (err) {
    return couldNotBeOpened(err, 'Dropbox');
  }
}

function inventoryScansFrom(
  mailbox: string | undefined,
  { sourceKind, copies, microsoftRows = [], driveRows = [], davRows = [], dropboxRows = [], calendars, reconnectAt }: ScanSources,
): InventoryScans {
  const microsoftSource = directorySourceOf(microsoftRows);
  const graphTenantId = (microsoftSource?.config as { tenantId?: string } | undefined)?.tenantId;
  const available = directoryAvailability(process.env, graphTenantId, microsoftSource?.kind);
  // What a section says when Graph could not be asked, for the customer's own
  // registration: in the tester's words, that Ownpace does not use it. (A
  // Microsoft account has its own sentences, below, and never asks.) Without
  // a registration on the row, the reason is the operator's as it came.
  const graphUnread = (reason: string): PermissionListing =>
    microsoftSource?.kind === 'o365'
      ? notReadListing(notReadSaid(O365_NOT_READ_WITH_ITS_OWN_REGISTRATION_SAID))
      : { kind: 'not_discoverable', reason };
  const scanOptions = { applicationPermissions: true } as const;
  // Asked once, so every caller says the same thing about the drive section
  // whether or not the connection could have made the request anyway.
  const drive = driveSharingAvailability(process.env);

  const googleDriveConnection = driveRows[0];
  const davSourceConnection = davRows[0];
  const dropboxConnection = dropboxRows[0];
  const family = sharingSourceOf(sourceKind, {
    microsoftKind: microsoftSource?.kind,
    googleDrive: googleDriveConnection !== undefined,
    dropbox: dropboxConnection !== undefined,
  });
  const lines = sharingLinesOf(family);
  /** Whether the migration copies this: only then is anything asked about it. */
  const copied = (kind: DiscoveryDomain): boolean => copies === undefined || copies.has(kind);

  // Each family its own sentence. `mailboxDelegations()` names
  // `Get-MailboxPermission` and `Get-RecipientPermission`, which are Exchange
  // Online PowerShell and will never run against a Gmail account, an IMAP
  // mailbox or an Outlook.com account: only an organisation's own
  // registration is told about them. "No Microsoft source" is the row, not
  // its tenant id: a Microsoft account stores none (0141 T11).
  const delegation: Bilingual = !copied('email')
    ? MAILBOX_ACCESS_OF_NO_MAIL
    : family === 'google'
      ? googleMailboxDelegationNotReadSaid()
      : family === 'microsoftAccount'
        ? microsoftAccountMailboxAccessNotRead()
        : family !== 'microsoft'
          ? mailboxAccessNotReadForThisSourceSaid()
          : (() => {
              const d = mailboxDelegations();
              // `mailboxDelegations()` is always `not_discoverable`, with its
              // Dutch; the narrowing is the type system's, not a runtime
              // possibility.
              return d.kind === 'not_discoverable'
                ? { en: d.reason, nl: d.reasonNl ?? d.reason }
                : { en: 'not read', nl: 'niet gelezen' };
            })();

  const readCalendars = async (): Promise<PermissionListing> => {
    // Whose sharing would it be? A migration that copies no calendar has
    // none to carry over, whatever its source says of the ones it holds.
    if (!copied('calendar')) return notReadListing(CALENDAR_SHARING_OF_NO_CALENDARS);
    // One person's own sign-in reads no sharing at all, whatever this
    // deployment's environment says (`directoryAvailability`).
    if (family === 'microsoftAccount') return notReadListing(microsoftAccountCalendarSharingNotRead());
    if (available.ok) {
      // Graph is asked for somebody's calendars by address, and it is the one
      // that is (`SHARING_NEEDS_AN_ADDRESS`).
      if (mailbox === undefined) return notReadListing(notReadSaid(SHARING_NEEDS_AN_ADDRESS));
      return scanCalendarPermissions(mailbox, graphToken(available, graphTenantId!), httpClient, scanOptions);
    }
    if (family === 'microsoft') return graphUnread(available.reason);
    if (!calendars) return notReadListing(notReadSaid(CALENDAR_SHARING_IS_PER_MIGRATION));
    // Google, and every calendar server, by its own word: from the source
    // the migration's calendars are copied from, opened as a pass opens it.
    const { kind, config } = calendars;
    const creds = calendars.credentials();
    const signedInAs = [mailbox, creds['username'], (config as { user?: unknown }).user];
    return scanCalendarSharing(
      () =>
        buildCalendarSourceFromConnection(
          { kind, config: (config ?? {}) as Record<string, unknown>, creds },
          undefined,
          { readSharing: true },
        ),
      signedInAs.filter((name) => typeof name === 'string'),
    );
  };

  const readFiles = async (): Promise<PermissionListing> => {
    if (!copied('file')) return notReadListing(FILE_SHARING_OF_NO_FILES);
    if (googleDriveConnection) return googleDriveSharing(googleDriveConnection);
    if (davSourceConnection) {
      const config = (davSourceConnection.config ?? {}) as {
        url?: string;
        baseUrl?: string;
        host?: string;
        port?: number;
        useSsl?: boolean;
      };
      const creds = davSourceConnection.credentials();
      // `url` first: the base URL a WebDAV source's door takes (workplan
      // 0169), which wins over host and port as `davUrl`'s precedence says.
      const webdavUrl =
        config.url ??
        config.baseUrl ??
        `${config.useSsl === false ? 'http' : 'https'}://${config.host}${config.port ? `:${config.port}` : ''}`;
      return scanNextcloudShares({
        webdavUrl,
        username: creds.username ?? '',
        password: creds.password ?? '',
        httpClient,
      });
    }
    if (dropboxConnection) return dropboxSharing(dropboxConnection);
    // A source that is not Microsoft's has no OneDrive or SharePoint, so
    // neither sentence below is its own (the owner, 2026-10-14): a Gmail
    // mailbox or an IMAP one, a Dropbox or an archive was told about them.
    // One person's own sign-in reads no OneDrive sharing either, and has no
    // organisation for "every file in your organisation" to be about.
    if (family === 'microsoftAccount') return notReadListing(microsoftAccountFileSharingNotRead());
    if (family !== 'microsoft') return notReadListing(fileSharingNotReadForThisSourceSaid());
    // The consent decision answers first, because it holds whatever the
    // credentials say: a deployment without `Files.Read.All` would get a
    // 403 here, and a 403 reads as a fault to fix rather than a choice.
    // Said in a tester's words: the operator's sentence (`drive.reason`)
    // names this stack's setting and an operator document, and the
    // appliance's report keeps it (the owner, 2026-10-14).
    if (!drive.ok) {
      return {
        kind: 'not_discoverable' as const,
        reason: DRIVE_SHARING_NOT_INVENTORIED_FOR_A_TESTER,
        reasonNl: DRIVE_SHARING_NOT_INVENTORIED_FOR_A_TESTER_NL,
      };
    }
    if (!available.ok) return graphUnread(available.reason);
    if (mailbox === undefined) return notReadListing(notReadSaid(SHARING_NEEDS_AN_ADDRESS));
    // `/drives/{id}` is the only addressing the sharing endpoints take, so
    // the drive id is resolved first rather than built by concatenation.
    const token = graphToken(available, graphTenantId!);
    const found = await resolveUserDriveId(mailbox, token, httpClient, scanOptions);
    if (!found.ok) return { kind: 'not_discoverable' as const, reason: found.reason };
    return scanDrivePermissions(found.id, token, httpClient, scanOptions);
  };

  return {
    delegationReason: delegation.en,
    delegationReasonNl: delegation.nl,
    delegationLine: lines.mailbox,
    ...(copies === undefined ? {} : { copies }),
    // Each with what somebody can do about it, where that is so, and else with
    // the line of its kind of account, unless it wrote one itself.
    scanCalendars: async () => withItsLine(withWhatHelps(await readCalendars(), 'calendar', { account: reconnectAt }), lines.calendars),
    scanDrive: async () => withItsLine(withWhatHelps(await readFiles(), 'drive_item', { account: reconnectAt }), lines.files),
  };
}

export default router;
