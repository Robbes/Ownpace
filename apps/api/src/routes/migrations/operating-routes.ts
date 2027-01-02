// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The managed edition's operating surface (ADR-0026).
 *
 * §11.2's decision queues, and the decisions an owner can make about them. The
 * self-host appliance has served these since workplan 0010; the managed API had
 * **none of them**, which is the asymmetry ADR-0026 exists to close — the UI is
 * one React app served by both editions, so an endpoint missing here is a
 * screen that silently does nothing for every managed customer.
 *
 * The shapes are `@openmig/shared`'s, not this file's. That is the whole point:
 * these responses are byte-compatible with what the appliance sends, including
 * the operator-facing prose, so the same screens render against either edition
 * without knowing which one they are talking to.
 *
 * ## Two things are deliberately NOT here
 *
 * `apply` and `verify` both touch the TARGET — one removes a message, the other
 * counts and samples every domain — and in this edition target I/O belongs to
 * the worker, whose jobs pg-boss queues (ADR-0004, ADR-0054), not to a request
 * thread in the API.
 * Bolting a synchronous version into this process would put connector
 * credentials and minutes-long network work into the HTTP path, and would make
 * the two editions differ in exactly the operation that destroys data. They
 * want a job and an async result shape, which is a deliberate piece of work
 * rather than a line in this file. Everything here needs only the ledger, which
 * is why it can be honest today.
 *
 * ## Per-mapping, not per-tenant
 *
 * The appliance answers `/deletions` for every mapping in its config directory,
 * because there are a handful. A managed tenant can have many, and returning
 * all of their queues in one response would be a slow, unbounded answer to a
 * question nobody asked. So these are scoped to one mapping — and still return
 * the contract's `ByMapping<T>` shape, with a single key, so the UI's
 * `Object.entries()` works unchanged against both.
 */

import { Router } from 'express';
import { idsThatAreNoUuid } from '../../an-id-that-is-no-uuid.ts';
import type { Response } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import {
  PgLedger,
  PgCursorStore,
  PgMigrationStatusStore,
  readCalendarsAtTarget,
  readPathPhases,
  readShareGate,
  readAddressChangesForReport,
  ShareListWithoutMigration,
  type PgDatabase,
} from '@openmig/ledger';
import {
  DISCOVERY_DOMAINS,
  QUEUE_EFFECTS,
  cutTo,
  dataTypesPastCutover,
  decisionEffectFields,
  deletionsKeptEffect,
  failureEffect,
  failureGroupAsked,
  failureGroupEffect,
  manyToKeep,
  movesKeptEffect,
  OLD_COPIES_NOT_RUNNING,
  oldCopiesAsked,
  readOldCopiesOrder,
  shareDecisionAsked,
  sourceStillDecides,
  stepFrom,
  stopOldCopies,
  tellOldCopies,
  withdrawOldCopies,
  type DiscoveryDomain,
  type GroupDecisionAccepted,
  type ManyKeptAccepted,
  withGranteesNewAddress,
} from '@openmig/shared';
import {
  confirmedCountsExport,
  readBackThatIsOver,
  readConfirmedList,
  streamConfirmedListCsv,
  runningConfirmation,
  type ConfirmedListScope,
} from '@openmig/orchestration/confirmed-list-read';
import { writeWithBackpressure } from '@openmig/orchestration/write-with-backpressure';
import { channelIsOn, tellMessage } from '../../access-notify.ts';
import {
  DELETIONS_MEANING,
  DELETION_GUIDANCE,
  earlierExportsQueue,
  FAILURE_GUIDANCE,
  withheldFailure,
  NAMED_PER_REASON,
  notCopiedStatuses,
  MOVES_MEANING,
  MOVE_GUIDANCE,
  REPORTING_CLOSED,
  MAPPING_LIFECYCLES,
  buildCompletionReport,
  buildDomainStatusReports,
  copiesOnlyRecent,
  discoveryForSelection,
  foundByDomain,
  renderCompletionReportMarkdown,
  finishTransition,
  log,
  privacyPolicyUrl,
  reasonPair,
} from '@openmig/shared';
import type {
  ApplyDeletionsFlag,
  ConfirmStartResponse,
  ConfirmedListResponse,
  ApplyQueuedResponse,
  ApplyReceipt,
  VerificationRunReport,
  VerifyResponse,
  VerifyStartResponse,
  DeletionsResponse,
  FailuresResponse,
  FinishAccepted,
  MappingLifecycle,
  MovesResponse,
  DecisionAccepted,
  MappingId,
  TenantId,
  NotificationLocale,
  OldCopiesResponse,
} from '@openmig/shared';
import { authenticate, getDbPool, requireRole, withTenantDb } from '../../middleware/auth.ts';
import { enqueueFailedSentence, enqueueUnlessHeld } from '../../enqueue-unless-held.ts';
import { goesOnInTheQueue } from '../../job-runner.ts';
import { resolveConfirmationJob } from './job-resolution.ts';
import { freePaceRefusal } from './free-pace.ts';
import { enqueueAPass, mayRunAPass } from './sync-now.ts';
import {
  announceByHandShares,
  applyAllOpenShareGrants,
  applyShareGrant,
  applyShareGrantsInFolder,
  asJudgedNow,
  evaluateApplyDeletion,
  evaluateApplyRelocation,
  pressForOldCopies,
  wentByTheBooks,
  markShareGrant,
  inTheTenseOfNow,
  lastSharingReading,
  refreshShareGrants,
  sharesBeforeCutover,
  summariseShareGrants,
  verdictTargetFor,
  type ApplyShareDeps,
  type CalendarTarget,
} from '@openmig/core';
import { SecretStore } from '@openmig/core/secret-store';
import { createNextcloudShare, type HttpClient } from '@openmig/connectors';
import { calendarTargetOf, shareCalendarRow } from '@openmig/orchestration/calendar-share';
import { whereFilesAreShared, whoToShareWith } from '@openmig/orchestration/file-share';
import { davUrl } from '@openmig/orchestration/dav-endpoint';
import { shareRefusalAnswers } from '../../share-refusal-answer.ts';
import type { ShareGrantRow } from '@openmig/shared';
import { tenantFetch } from '@openmig/shared/reachable-host';
import {
  MigrationGone,
  SourceNotFound,
  migrationCalendarTarget,
  migrationInventoryScans,
  resolveMappingMailbox,
} from '../permissions.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import { recordMappingStatusChange } from './mapping-status-audit.ts';
import { movePathsWithMapping } from './path-lifecycle-wiring.ts';
import { readsAPersonsGrant } from './whose-data.ts';
import { serverFault } from '../../server-fault.ts';
import { writeRefusal } from '../../write-refusal.ts';
import { NO_SUCH_MIGRATION, NOT_FOUND_BY_ID } from './not-found-by-id.ts';
import { readFailureAnswers, receiptInOurWords, verificationInOurWords } from '../../failure-answer.ts';
import { refusedAsClosed } from '../../closed-organisation.ts';
import { notWhileItStartsOver, refusedToShareAsAnotherStartsOver } from './not-while-it-starts-over.ts';
import { announcementLimits, announcementsAgainAfterSeconds } from './announcement-mails.ts';
import { mailThatItIsFinished } from './finish-mail.ts';

// An id that is no UUID is refused under the code its door refuses a row it
// does not find with (`not-found-by-id.ts`, 0182 T3).
const router = idsThatAreNoUuid(Router({ mergeParams: true }), { answers: NOT_FOUND_BY_ID });

/**
 * A refusal's sentence, then what to do instead, as one message (0182 T3).
 * The sentence is given the full stop it lacks: two of Finish's
 * (`finishTransition`) end in none, because the appliance still answers them
 * as `error`, and without it the two run into one.
 */
function sentenceThenHint(refuse: string, hint: string): string {
  return `${/[.!?]$/.test(refuse) ? refuse : `${refuse}.`} ${hint}`;
}

let _dbPool: ReturnType<typeof getDbPool> | null = null;
function pool() {
  if (!_dbPool) _dbPool = getDbPool();
  return _dbPool;
}

interface Scoped {
  readonly tenantId: string;
  readonly mappingId: string;
  readonly lifecycle: MappingLifecycle;
  /**
   * The migration reads an account a person granted through their own link,
   * so its failure text and item names stay off the owner's queue
   * (ADR-0035 decision 5; `whose-data.ts`).
   */
  readonly personGranted: boolean;
  /**
   * Its test marker (`mailbox_mapping.test_marker`, workplan 0162), when it
   * is a test; absent for every other. Finish refuses a test (T3).
   */
  readonly testMarker?: string;
  /** It copies only the last 90 days (workplan 0170): Finish refuses it, and the report says it. */
  readonly recentOnly: boolean;
}

/**
 * Resolve `:mappingId` for the authenticated tenant, or answer and return null.
 *
 * The lifecycle is read here because every queue reports it, and because the
 * database's own `mailbox_mapping_status_check` restricts it to four values —
 * so anything else means that constraint was bypassed, and hard rule 9 says
 * surface that rather than coerce it into something that happens to type-check.
 */
async function scope(req: AuthenticatedRequest, res: Response): Promise<Scoped | null> {
  const { mappingId } = req.params;
  const tenantId = req.tenantId;
  if (!mappingId || Array.isArray(mappingId)) {
    writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
    return null;
  }
  if (!tenantId) {
    writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });
    return null;
  }

  const rows = await withTenantDb(tenantId, pool(), (db) =>
    db
      .select({
        status: schema.mailboxMapping.status,
        sourceSecretRef: schema.mailboxMapping.sourceSecretRef,
        grantWithdrawnAt: schema.mailboxMapping.grantWithdrawnAt,
        testMarker: schema.mailboxMapping.testMarker,
        sourceConfigOverride: schema.mailboxMapping.sourceConfigOverride,
      })
      .from(schema.mailboxMapping)
      .where(
        and(
          eq(schema.mailboxMapping.id, mappingId),
          eq(schema.mailboxMapping.tenantId, tenantId),
        ),
      ),
  );
  const row = rows[0];
  if (!row) {
    writeRefusal(res, 404, NO_SUCH_MIGRATION);
    return null;
  }
  if (!MAPPING_LIFECYCLES.includes(row.status as MappingLifecycle)) {
    throw new Error(
      `mailbox_mapping.status is '${row.status}', which is not one of ` +
        `${MAPPING_LIFECYCLES.join(', ')}. The database CHECK constraint should make this ` +
        `impossible; refusing to guess what the migration's state is.`,
    );
  }
  return {
    tenantId,
    mappingId,
    lifecycle: row.status as MappingLifecycle,
    personGranted: readsAPersonsGrant(row),
    ...(row.testMarker !== null ? { testMarker: row.testMarker } : {}),
    recentOnly: copiesOnlyRecent(row.sourceConfigOverride),
  };
}

/** Run something with a tenant-scoped ledger. */
function withLedger<T>(tenantId: string, fn: (ledger: PgLedger) => Promise<T>): Promise<T> {
  return withTenantDb(tenantId, pool(), (db) => fn(new PgLedger(db)));
}

/**
 * The sharing queue's cutover gate (ADR-0032 §5), per data type since 0128 T5
 * slice 6: whether a share's own data type is at or past its cutover, read as
 * every gate reads a data type's phase. Read before the ledger's transaction
 * opens, as the status is (`scope`).
 */
function shareGateOf(s: Scoped): Promise<(subject: string) => boolean> {
  return withTenantDb(s.tenantId, pool(), (db) => readShareGate(db, s.tenantId, s.mappingId));
}

/**
 * The data types past their cutover (2026-10-05), read as every gate reads a
 * data type's phase: what the Deletions and Moves queues carry as
 * `afterCutover`, so the screen offers no Apply the routes below refuse.
 */
function afterCutoverOf(s: Scoped) {
  return withTenantDb(s.tenantId, pool(), async (db) =>
    dataTypesPastCutover(await readPathPhases(db, s.tenantId, s.mappingId)),
  );
}

/**
 * Whether one data type's old system still decides what exists, asked when
 * core asks it, in the request's own transaction (2026-10-05): what the two
 * apply routes hand `evaluateApplyDeletion` and `evaluateApplyRelocation`,
 * which refuse after cutover (`after_cutover`). The jobs ask it again at the
 * removal, through their deps builder's own question.
 */
function stillTheAuthorityIn(db: PgDatabase, s: Scoped, domain: DiscoveryDomain): () => Promise<boolean> {
  return async () => sourceStillDecides(await readPathPhases(db, s.tenantId, s.mappingId), domain);
}

/** The sharing checklist's closing counts, for the completion report (0052 T6b). */
function summariseSharing(rows: ReadonlyArray<ShareGrantRow>, calendars: CalendarTarget) {
  const summary = summariseShareGrants(rows, calendars);
  return {
    applied: summary.applied,
    doneManual: summary.doneManual,
    skipped: summary.skipped,
    open: summary.open,
    openManual: summary.openManual,
  };
}

/** A finished migration keeps its history but stops presenting it as work to do. */
function closed(lifecycle: MappingLifecycle) {
  return lifecycle === 'done' ? { reportingClosed: REPORTING_CLOSED } : {};
}

/**
 * A fault on one of the §11.2 queues, named by the queue it happened on.
 *
 * `code` is per-route rather than one shared `operating_failed` (owner
 * decision, workplan 0081 T6): these nineteen routes serve six different
 * queues, and a caller that cannot tell "the deletions queue would not load"
 * from "the verification report would not assemble" is back to the state this
 * workplan set out to leave. Naming them also surfaced that three routes
 * answered the byte-identical sentence *recording the decision* — the
 * deletions keep, the moves keep and the failures action — so `what` is now
 * distinct per route too, which is the half a person actually reads.
 */
function serverError(res: Response, code: string, what: string, error: unknown): void {
  serverFault(res, code, what, error);
}

// ---------------------------------------------------------------- the queues

router.get('/:mappingId/deletions', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;
    const { all, earlier } = await withLedger(s.tenantId, async (l) => ({
      all: await l.listDeletions(s.tenantId as TenantId, s.mappingId as MappingId),
      earlier: await l.listEarlierExports(s.tenantId as TenantId, s.mappingId as MappingId),
    }));
    const body: DeletionsResponse = {
      [s.mappingId]: {
        migrationStatus: s.lifecycle,
        ...closed(s.lifecycle),
        // No Apply for a data type past its cutover (2026-10-05).
        afterCutover: await afterCutoverOf(s),
        confirmed: all.filter((d) => d.confirmed && !d.acknowledgedAt),
        // Shown so the queue is not a black box; never actionable.
        watching: all.filter((d) => !d.confirmed && !d.acknowledgedAt),
        acknowledged: all.filter((d) => d.acknowledgedAt),
        whatThisMeans: DELETIONS_MEANING,
        howToResolve: DELETION_GUIDANCE,
        // Copies an earlier export policy left (0042 T8 (b)): beside the
        // deletions, and counted as none of them.
        earlierExports: earlierExportsQueue(earlier),
      },
    };
    res.json(body);
  } catch (error) {
    serverError(res, 'deletions_failed', 'reading the deletions queue', error);
  }
});

/** Where the order for old copies is kept, and what the books say went of it. */
const orderedOf = (db: PgDatabase, s: Scoped) => {
  const [tenantId, mappingId] = [s.tenantId as TenantId, s.mappingId as MappingId];
  return { cursors: new PgCursorStore(db), tenantId, mappingId, wentOf: wentByTheBooks(new PgLedger(db), tenantId, mappingId) };
};

/** The last order for the old copies of this migration's files that moved, how far a pass is with it, and whether one still can be. */
const oldCopiesOrderOf = (s: Scoped) =>
  withTenantDb(s.tenantId, pool(), async (db) => {
    const of = orderedOf(db, s);
    const order = await readOldCopiesOrder(of);
    if (order?.state !== 'going') return order;
    const phases = await readPathPhases(db, s.tenantId, s.mappingId);
    return tellOldCopies(of, order, { decides: sourceStillDecides(phases, 'file'), runs: 'run' in stepFrom(phases, 'file'), finished: s.lifecycle === 'done' }, new Date());
  });

router.get('/:mappingId/moves', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;
    const all = await withLedger(s.tenantId, (l) =>
      l.listMoves(s.tenantId as TenantId, s.mappingId as MappingId),
    );
    const oldCopies = await oldCopiesOrderOf(s);
    // Each row names its item where the ledger holds a name (`displayName`,
    // `toDisplayName`), and keeps it for an account a person granted too:
    // ADR-0035 decision 5 keeps this queue, and Deletions, naming that
    // person's files and folders to the owner, who decides on them. What it
    // withholds is a FAILURE's text and names (`withheldFailure`, below).
    const body: MovesResponse = {
      [s.mappingId]: {
        migrationStatus: s.lifecycle,
        ...closed(s.lifecycle),
        // No Apply for a data type past its cutover (2026-10-05).
        afterCutover: await afterCutoverOf(s),
        open: all.filter((m) => !m.acknowledgedAt),
        acknowledged: all.filter((m) => m.acknowledgedAt),
        // The last press for all old copies at once, and how far it is (0058 T31).
        ...(oldCopies ? { oldCopies } : {}),
        whatThisMeans: MOVES_MEANING,
        howToResolve: MOVE_GUIDANCE,
      },
    };
    res.json(body);
  } catch (error) {
    serverError(res, 'moves_failed', 'reading the moves queue', error);
  }
});

/**
 * The migration completion report (workplan 0047): one document saying what
 * moved, what is waiting on a decision, and what was removed on whose
 * decision — assembled by the SHARED builder both editions call (rule 5),
 * from data every screen already shows. `markdown` is the deliverable an
 * owner downloads and hands over.
 */
router.get(
  '/:mappingId/completion-report',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const tenantId = s.tenantId as TenantId;
      const mappingId = s.mappingId as MappingId;

      const gathered = await withTenantDb(s.tenantId, pool(), async (db) => {
        const ledger = new PgLedger(db);
        // Each data type's failure line in our words (0136 T3, second step):
        // the report's JSON reaches the browser as the migration page does.
        const said = await readFailureAnswers(db, tenantId, mappingId);
        const statuses = (await new PgMigrationStatusStore(db).getStatus(tenantId, mappingId)).map(said.status);
        const failures = await ledger.listFailures(tenantId, mappingId);
        // What was left as it already was (0124 T2): the completion report is the
        // ONE document version of every number on the screens, so a count the
        // migration page shows and this does not is the two disagreeing.
        const adopted = await ledger.countAdoptedByDomain(tenantId, mappingId);
        // And what a decision left behind, which is on no other count (2026-12-23).
        const leftBehind = await ledger.countLeftBehindByDomain(tenantId, mappingId);
        // By name and with why, as the mail of a finished migration says the
        // report has them (2026-12-30). In our words, as the queue's rows are.
        const notCopied = (
          await ledger.listNotCopied(tenantId, mappingId, {
            statuses: notCopiedStatuses(s.lifecycle),
            perReason: NAMED_PER_REASON,
          })
        ).map((group) => ({ ...group, items: group.items.map(said.item) }));
        const moves = await ledger.listMoves(tenantId, mappingId);
        const deletions = await ledger.listDeletions(tenantId, mappingId);
        // What discovery found of each data type the migration carries (0154
        // T2, T5): the report says what was found beside what arrived, by the
        // rule the migration's own page reads it by.
        const discovery = await new schema.PgDiscoveryStore(db).getDiscovery(tenantId, mappingId);
        const scopeRows = await db
          .select({ domain: schema.scopeSelection.domain })
          .from(schema.scopeSelection)
          .where(
            and(
              eq(schema.scopeSelection.tenantId, s.tenantId),
              eq(schema.scopeSelection.mappingId, s.mappingId),
              eq(schema.scopeSelection.included, true),
            ),
          );
        const found = foundByDomain(discoveryForSelection(discovery, scopeRows.map((r) => r.domain)));
        const mappingRows = await db
          .select({
            name: schema.mailboxMapping.name,
            sourceMailboxId: schema.mailboxMapping.sourceMailboxId,
            targetMailboxId: schema.mailboxMapping.targetMailboxId,
          })
          .from(schema.mailboxMapping)
          .where(eq(schema.mailboxMapping.id, s.mappingId));
        const kindFor = async (mailboxId: string | null) => {
          if (!mailboxId) return 'unknown';
          const rows = await db
            .select({ kind: schema.connection.kind })
            .from(schema.connection)
            .innerJoin(schema.mailbox, eq(schema.mailbox.connectionId, schema.connection.id))
            .where(eq(schema.mailbox.id, mailboxId));
          return rows[0]?.kind ?? 'unknown';
        };
        const receipts = await db
          .select({ action: schema.applyReceipt.action, state: schema.applyReceipt.state })
          .from(schema.applyReceipt)
          .where(eq(schema.applyReceipt.mappingId, s.mappingId));
        return {
          statuses,
          failures,
          adopted,
          leftBehind,
          notCopied,
          found,
          moves,
          deletions,
          name: mappingRows[0]?.name ?? undefined,
          sourceType: await kindFor(mappingRows[0]?.sourceMailboxId ?? null),
          targetType: await kindFor(mappingRows[0]?.targetMailboxId ?? null),
          receipts,
        };
      });

      const report = buildCompletionReport({
        mappingId: s.mappingId,
        ...(gathered.name ? { name: gathered.name } : {}),
        sourceType: gathered.sourceType,
        targetType: gathered.targetType,
        lifecycle: s.lifecycle,
        generatedAt: new Date().toISOString(),
        // The provider's text stays out of this document too, for an account a
        // person granted (ADR-0035 decision 5): it reaches the owner's browser
        // as JSON beside the Markdown, and the text can name that person's
        // files. Failures, moves and deletions are only counted here.
        domains: buildDomainStatusReports(gathered.statuses, gathered.failures, gathered.adopted, gathered.found, {
          withholdProse: s.personGranted,
        }),
        moves: gathered.moves,
        deletions: gathered.deletions,
        failures: gathered.failures,
        leftBehind: gathered.leftBehind,
        notCopied: gathered.notCopied,
        // As the queue of failures withholds them, for the same account.
        withholdNames: s.personGranted,
        recentOnly: s.recentOnly,
        // The receipts ARE this edition's answer to "what was removed": every
        // destructive outcome landed on one, human-pressed or auto-applied.
        applied: {
          deletionsApplied: gathered.receipts.filter(
            (r) => r.action === 'deletion' && r.state === 'applied',
          ).length,
          relocationsApplied: gathered.receipts.filter(
            (r) => r.action === 'relocation' && r.state === 'applied',
          ).length,
          refused: gathered.receipts.filter((r) => r.state === 'refused').length,
        },
        // The checklist's closing state (ADR-0032, 0052 T6b) — same rows the
        // Sharing screen shows, so the document and the page cannot disagree.
        // The addresses that changed (ADR-0055; workplan 0168 §6.3): counts only.
        addressChanges: await withTenantDb(s.tenantId, pool(), (db) =>
          readAddressChangesForReport(db, s.tenantId, s.mappingId),
        ),
        sharing: summariseSharing(
          await withLedger(s.tenantId, (l) =>
            l.listShareGrants(s.tenantId as TenantId, s.mappingId as MappingId),
          ),
          await migrationCalendarTarget(s.tenantId, s.mappingId),
        ),
      });
      res.json({ report, markdown: renderCompletionReportMarkdown(report) });
    } catch (error) {
      serverError(res, 'completion_report_failed', 'assembling the completion report', error);
    }
  },
);

router.get('/:mappingId/failures', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;
    const { all, sourceKind, targetKind, said } = await withTenantDb(s.tenantId, pool(), async (db) => {
      const failures = await new PgLedger(db).listFailures(
        s.tenantId as TenantId,
        s.mappingId as MappingId,
      );
      // THE SOURCE'S KIND, so the page can choose a remedy by source as well
      // as by category (workplan 0150 D9): Drive's `policy_refused` sentence
      // names a setting a Dropbox migration does not have. Read as the
      // completion report reads it, from the source mailbox's connection.
      const [source] = await db
        .select({ kind: schema.connection.kind })
        .from(schema.mailboxMapping)
        .innerJoin(schema.mailbox, eq(schema.mailbox.id, schema.mailboxMapping.sourceMailboxId))
        .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
        .where(eq(schema.mailboxMapping.id, s.mappingId));
      // And the DESTINATION'S, the same way (workplan 0160, T2b): a Cirrux
      // account's name refusals and its Drive sign-in have remedies of their own.
      const [target] = await db
        .select({ kind: schema.connection.kind })
        .from(schema.mailboxMapping)
        .innerJoin(schema.mailbox, eq(schema.mailbox.id, schema.mailboxMapping.targetMailboxId))
        .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
        .where(eq(schema.mailboxMapping.id, s.mappingId));
      return {
        all: failures,
        sourceKind: source?.kind,
        targetKind: target?.kind,
        said: await readFailureAnswers(db, s.tenantId, s.mappingId),
      };
    });
    // WHOSE DATA (ADR-0035 decision 5, option C): for an account a person
    // granted, each row keeps its category, domain and attempts, and loses the
    // provider's text and the item's names, which can name that person's
    // files. Withheld HERE, on the server, so no browser ever receives them.
    //
    // IN OUR WORDS otherwise (0136 T3, second step): a refusal from a host a
    // tester typed keeps our prose and its status, and loses the server's
    // bytes but an error document's words (`failure-answer.ts`). The ledger
    // row keeps every byte; no route serves it, and the operator reads it on
    // the database by the item's `naturalKeyHash`.
    const shown = s.personGranted ? all.map(withheldFailure) : all.map(said.item);
    const body: FailuresResponse = {
      [s.mappingId]: {
        migrationStatus: s.lifecycle,
        ...closed(s.lifecycle),
        // Split rather than left for the reader to filter: one is still being
        // worked on, the other is waiting on a person and will otherwise never
        // move.
        needsDecision: shown.filter((f) => f.needsDecision),
        retrying: shown.filter((f) => !f.needsDecision),
        ...(s.personGranted ? { textWithheld: true as const } : {}),
        howToResolve: FAILURE_GUIDANCE,
        ...(sourceKind ? { sourceKind } : {}),
        ...(targetKind ? { targetKind } : {}),
      },
    };
    res.json(body);
  } catch (error) {
    serverError(res, 'failures_failed', 'reading the failure queue', error);
  }
});

// ------------------------------------------------------------- the decisions

// ------------------------------------------------- the sharing queue (ADR-0032)

/**
 * What this migration's target can share, by kind of thing: a file, over OCS,
 * and a calendar, over CalDAV (workplan 0171 T7). Both are Nextcloud's; one
 * that is absent makes `applyShareGrant` refuse the row, or leave it a
 * person's, rather than this file inventing a way. A share is created with the
 * TARGET's credentials: a file's where our books say that its copy is
 * (`whereFilesAreShared`), and nothing where they say there is none, a
 * calendar's on the calendar its events were copied into. The target tells the grantee itself, as it is set to,
 * which is the point (ADR-0032 §4).
 *
 * A refusal is said in our words, in English and Dutch, and never in the
 * target's (workplan 0136 T3, a share's refusal on apply): the address is
 * one a tester typed. What failed goes to the log under the reference the
 * sentence ends with (`share-refusal-answer.ts`).
 */
async function sharesOfTheTarget(
  s: Scoped,
  /** `only` is the one row that is pressed, where it is one. */
  { note, only }: { readonly note?: string | undefined; readonly only?: string } = {},
): Promise<Pick<ApplyShareDeps, 'createShare' | 'createCalendarShare'>> {
  const { target, fileAt, calendarAt } = await withTenantDb(s.tenantId, pool(), async (db) => {
    const [row] = await db
      .select({
        kind: schema.connection.kind,
        config: schema.connection.config,
        secretRef: schema.connection.secretRef,
        override: schema.mailboxMapping.targetConfigOverride,
        prefix: schema.mailboxMapping.targetFolderPrefix,
      })
      .from(schema.mailboxMapping)
      .innerJoin(schema.mailbox, eq(schema.mailbox.id, schema.mailboxMapping.targetMailboxId))
      .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
      .where(
        and(
          eq(schema.mailboxMapping.id, s.mappingId),
          eq(schema.mailboxMapping.tenantId, s.tenantId),
        ),
      );
    const [from] = await db
      .select({
        kind: schema.connection.kind,
        config: schema.connection.config,
        override: schema.mailboxMapping.sourceConfigOverride,
      })
      .from(schema.mailboxMapping)
      .innerJoin(schema.mailbox, eq(schema.mailbox.id, schema.mailboxMapping.sourceMailboxId))
      .innerJoin(schema.connection, eq(schema.connection.id, schema.mailbox.connectionId))
      .where(
        and(
          eq(schema.mailboxMapping.id, s.mappingId),
          eq(schema.mailboxMapping.tenantId, s.tenantId),
        ),
      );
    /** With this migration's own settings over its account's, as a pass opens it. */
    const withItsOwn = <Side extends { config: unknown; override: unknown }>(side: Side) => ({
      ...side,
      config: { ...((side.config ?? {}) as Record<string, unknown>), ...((side.override ?? {}) as Record<string, unknown>) },
    });
    const opened = row && withItsOwn(row);
    return {
      target: opened,
      // 'webdav' and 'nextcloud' are the same door for files: the demo seeds its
      // DAV connections as kind 'nextcloud' with a baseUrl, and the first live press
      // would have refused no_share_api on the very stack the gate runs against
      // (found while building 0104 T2's proof — reading beat waiting for the red).
      fileAt:
        opened?.kind === 'webdav' || opened?.kind === 'nextcloud'
          ? await whereFilesAreShared(
              db,
              { tenantId: s.tenantId, mappingId: s.mappingId, ...(only === undefined ? {} : { only }) },
              from && withItsOwn(from),
              { ...opened, into: opened.prefix },
            )
          : undefined,
      calendarAt: calendarTargetOf(opened) === 'nextcloud' ? await readCalendarsAtTarget(db, s.tenantId, s.mappingId) : undefined,
    };
  });
  if (!target || (!fileAt && !calendarAt)) return {};

  const creds = target.secretRef
    ? SecretStore.decryptCredentials(target.secretRef)
    : ((target.config.credentials as Record<string, string> | undefined) ?? {});
  const username = creds.username ?? '';
  const password = creds.password ?? '';
  // As a pass opens it: a Nextcloud made through its own card stores its
  // address as `url`, and has no host.
  const url = davUrl(target.config);
  const httpClient: HttpClient = {
    request: async ({ url: address, method, headers, body }) => {
      const r = await tenantFetch(address, {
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
  const inOurWords = shareRefusalAnswers('applying a share', s.tenantId, s.mappingId);

  return {
    ...(fileAt
      ? {
          // Where a person confirmed it should go (ADR-0032 §6), when they did.
          createShare: async (row, confirmed) => {
            const to = whoToShareWith(row, confirmed);
            if ('refusal' in to) return { ok: false, ...reasonPair(to.refusal) };
            const at = fileAt(row);
            if ('refusal' in at) return { ok: false, ...reasonPair(at.refusal) };
            const created = await createNextcloudShare(
              { webdavUrl: url, username, password, httpClient },
              {
                path: at.path,
                shareWith: to.who,
                role: row.role,
                ...(note ? { note } : {}),
              },
            );
            return created.ok ? { ok: true } : inOurWords(created);
          },
        }
      : {}),
    ...(calendarAt
      ? {
          createCalendarShare: async (row, confirmed) => {
            const shared = await shareCalendarRow({ endpoint: { url, username, password }, httpClient, calendarAt }, row, confirmed);
            return shared.ok ? shared : inOurWords(shared);
          },
        }
      : {}),
  };
}

router.get('/:mappingId/sharing', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;
    const { grants, addressChanges, lastRead } = await withLedger(s.tenantId, async (l) => ({
      grants: await l.listShareGrants(s.tenantId as TenantId, s.mappingId as MappingId),
      addressChanges: (await l.listConfirmedAddressChanges?.(s.tenantId as TenantId)) ?? [],
      lastRead: await lastSharingReading(l, s.tenantId as TenantId, s.mappingId as MappingId),
    }));
    const calendars = await migrationCalendarTarget(s.tenantId, s.mappingId);
    const isCutOver = await shareGateOf(s);
    res.json({
      migrationStatus: s.lifecycle,
      // What no press of the page shares yet, by the gate the presses below ask.
      ...sharesBeforeCutover(grants, isCutOver),
      // What the last reading said, so that the page says it on a later visit
      // too: what to note by hand, and whether an empty list was read at all.
      ...(lastRead === undefined ? {} : { lastRead: inTheTenseOfNow(lastRead, isCutOver) }),
      summary: summariseShareGrants(grants, calendars),
      // Each row's line in Dutch beside the stored English (UX sweep,
      // 2026-10-17): said on every read, never stored, so the refusal that
      // quotes the English keeps quoting what it always did. And the new
      // address a confirmed address change gives its grantee, for the page to
      // propose (ADR-0055; workplan 0168 T6). A row stored under a verdict the
      // table no longer gives is served as it is judged now (2026-12-23).
      grants: grants.map((g) =>
        withGranteesNewAddress(
          { ...asJudgedNow(g, calendars), verdictTargetNl: verdictTargetFor(g, 'nl', calendars) },
          addressChanges,
        ),
      ),
      ...closed(s.lifecycle),
    });
  } catch (error) {
    serverError(res, 'sharing_failed', 'reading the sharing queue', error);
  }
});

router.post(
  '/:mappingId/sharing/rescan',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      // A rescan reads the source with its stored access (0085 T2).
      if (await refusedAsClosed(res, s.tenantId, pool())) return;
      // No address is no reason to refuse (the owner, 2027-01-01): a Dropbox
      // has none. What needs one says so as a line of its own.
      const mailbox = await resolveMappingMailbox(s.tenantId, s.mappingId);
      // This migration's own source, never the organisation's others: the
      // rows are saved under this migration's id (the owner, 2026-10-03).
      // A test migration's scans keep only the grants on marked things
      // (workplan 0162), and one whose old system gave a share without saying
      // what it is on saves nothing at all, in the reader's language.
      const scans = await migrationInventoryScans(s.tenantId, s.mappingId, mailbox);
      if (scans.refused) {
        return void writeRefusal(
          res,
          409,
          { error: 'test_migration', message: scans.refused.en, messageNl: scans.refused.nl },
          { code: 'test_migration' },
        );
      }
      const result = await refreshShareGrants({
        tenantId: s.tenantId as TenantId,
        mappingId: s.mappingId as MappingId,
        // The scans run first, with no transaction open, for seconds or
        // minutes of the provider's time; the list is then written in a
        // transaction of its own, which holds the migration's row (workplan
        // 0139 T6). A migration deleted while the scans ran is refused there,
        // and nothing is written: its list went with it, and a new one would
        // stay until the organisation's erasure.
        ledger: {
          // All that it is given: a part left out here is no error anywhere.
          upsertShareGrants: (...list) => withLedger(s.tenantId, (l) => l.upsertShareGrants(...list)),
          recordAuditEvent: (...event) => withLedger(s.tenantId, (l) => l.recordAuditEvent(...event)),
        },
        readBy: req.userId ?? 'unknown',
        onError: (m, err) => log.error(m, err),
        scans: [scans.scanCalendars, scans.scanDrive],
        calendars: await migrationCalendarTarget(s.tenantId, s.mappingId),
        // Always, and not one of `scans`: no connector emits a mailbox
        // grant on any provider, so the checklist must say so itself or the
        // silence reads as "nothing to find". See `RefreshShareGrantsDeps`.
        delegationReason: scans.delegationReason,
        delegationReasonNl: scans.delegationReasonNl,
        ...(scans.delegationLine ? { delegationLine: scans.delegationLine } : {}),
        // The page speaks of what this migration copies, and of each in the
        // tense of its own switch.
        ...(scans.copies ? { copies: scans.copies } : {}),
        isCutOver: await shareGateOf(s),
      });
      res.json(result);
    } catch (error) {
      if (error instanceof ShareListWithoutMigration || error instanceof MigrationGone) {
        // As `scope` answers a migration that is not there: deleted while the
        // scans ran, or before they read its row (workplan 0162).
        return void writeRefusal(res, 404, NO_SUCH_MIGRATION);
      }
      if (error instanceof SourceNotFound) {
        // The same sentence the permission report answers with — one fact
        // missing, named (rule 9).
        // Under the appliance's code for the same fact (`address_unstated`).
        return void writeRefusal(res, 409, {
          error: 'address_unstated',
          message:
            'This migration does not record which mailbox it reads, so its sharing could not ' +
            'be read. Please contact us.',
          messageNl:
            'Deze migratie legt niet vast welk postvak ze leest, dus het delen kon niet worden ' +
            'gelezen. Neem contact met ons op.',
        });
      }
      serverError(res, 'sharing_rescan_failed', 'rescanning sharing', error);
    }
  },
);

router.post(
  '/:mappingId/sharing/:grantId/decision',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const grantId = String(req.params.grantId);
      const asked = shareDecisionAsked(req.body);
      if (!asked.ok) return void writeRefusal(res, 400, asked.refusal);
      // Applying creates the share on the destination with its stored access
      // (0085 T2). Ticking a row off by hand, or skipping it, does not.
      if (asked.action === 'apply' && (await refusedAsClosed(res, s.tenantId, pool()))) return;
      if (asked.action === 'apply' && (await refusedToShareAsAnotherStartsOver(res, s.tenantId, s.mappingId, pool()))) return;
      // The checklist has no anonymous ticks: attribution names the decider.
      const decidedBy = req.userId ?? 'unknown';
      const isCutOver = asked.action === 'apply' ? await shareGateOf(s) : undefined;

      // What the target can share is read before the ledger's transaction
      // opens, as the gate is: one connection at a time, never one inside
      // another.
      const shares = isCutOver !== undefined ? await sharesOfTheTarget(s, { only: grantId }) : {};

      const outcome = await withLedger(s.tenantId, async (l) => {
        const deps = {
          tenantId: s.tenantId as TenantId,
          mappingId: s.mappingId as MappingId,
          ledger: l,
          decidedBy,
          onError: (m: string, err: unknown) => log.error(m, err),
        };
        if (isCutOver !== undefined) {
          return applyShareGrant(
            {
              ...deps,
              isCutOver,
              ...shares,
              addressChanges: (await l.listConfirmedAddressChanges?.(s.tenantId as TenantId)) ?? [],
            },
            grantId,
            // The address on the page, when it carries one: a person's own word.
            asked.grantee,
          );
        }
        return markShareGrant(
          deps,
          grantId,
          asked.action === 'done' ? 'done_manual' : 'skipped',
          asked.reason,
        );
      });

      if (!outcome.ok) {
        // The queue's `not_found` is the 404's own name, which the one shape
        // does not answer (0182 T3): the row is what was not found.
        const notFound = outcome.code === 'not_found';
        return void writeRefusal(res, notFound ? 404 : 409, {
          error: notFound ? 'share_not_found' : outcome.code,
          message: outcome.reason,
          // A refusal said in both languages (0136 T3) carries its Dutch beside it.
          ...(outcome.reasonNl === undefined ? {} : { messageNl: outcome.reasonNl }),
        });
      }
      res.json({ status: 'ok', grant: outcome.row });
    } catch (error) {
      serverError(res, 'sharing_decision_failed', 'recording this sharing decision', error);
    }
  },
);

/**
 * THE ONE-GO PRESS (0104 T1): every open, clean, addressable grant applied
 * in one recorded action, at or after cutover. Creating the shares is what
 * makes the TARGET notify the grantees — so this press is the chosen
 * announcement moment, one wave of platform-native mail, not a mail sent by
 * this product. The optional `note` rides inside the platform's own
 * notification; links and manual verdicts stay on the checklist untouched
 * (they are the fallback digest's audience, 0104 T3).
 */
router.post(
  '/:mappingId/sharing/apply-all',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      // Every share it creates is created with the destination's stored access (0085 T2).
      if (await refusedAsClosed(res, s.tenantId, pool())) return;
      if (await refusedToShareAsAnotherStartsOver(res, s.tenantId, s.mappingId, pool())) return;
      const note = typeof (req.body as { note?: unknown } | undefined)?.note === 'string'
        ? cutTo((req.body as { note: string }).note.trim(), 500)
        : undefined;
      const decidedBy = req.userId ?? 'unknown';
      const isCutOver = await shareGateOf(s);

      // Read before the ledger's transaction opens, as the gate is.
      const shares = await sharesOfTheTarget(s, { note });

      const outcome = await withLedger(s.tenantId, async (l) => {
        return applyAllOpenShareGrants({
          tenantId: s.tenantId as TenantId,
          mappingId: s.mappingId as MappingId,
          ledger: l,
          decidedBy,
          onError: (m: string, err: unknown) => log.error(m, err),
          isCutOver,
          ...shares,
          // A confirmed address change is a grantee's confirmation (ADR-0055).
          addressChanges: (await l.listConfirmedAddressChanges?.(s.tenantId as TenantId)) ?? [],
        });
      });

      if (!outcome.ok) {
        return void writeRefusal(res, 409, { error: outcome.code, message: outcome.reason, messageNl: outcome.reasonNl });
      }
      res.json({ status: 'ok', pressedBy: decidedBy, ...outcome });
    } catch (error) {
      serverError(res, 'sharing_apply_all_failed', 'applying the sharing queue in one go', error);
    }
  },
);

/**
 * ONE PRESS OVER ONE FOLDER (owner's call 2026-09-19), confirm-first.
 *
 * The fold folded 482 rows into about twenty; this is the press that matches
 * what the screen now shows. It is NOT apply-all with a filter — it carries
 * its own gate, and the gate is ADR-0032 §6 at folder scale: every distinct
 * grantee this press would reach must carry an address a person confirmed, or
 * nothing is sent and the refusal names who is missing.
 *
 * The folder itself is derived server-side from the same `groupShareGrants`
 * the screen folds with, so a press cannot act on a caller's idea of what a
 * folder covers. Deviating rows are not in it — being outside the fold is the
 * whole point of surfacing them.
 */
router.post(
  '/:mappingId/sharing/apply-folder',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      // As the one-go press (0085 T2).
      if (await refusedAsClosed(res, s.tenantId, pool())) return;
      if (await refusedToShareAsAnotherStartsOver(res, s.tenantId, s.mappingId, pool())) return;
      const body = (req.body ?? {}) as {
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
        return void writeRefusal(res, 400, {
          error: 'parent_key_required',
          message: 'Name the container to apply, as `parentKey` — the id the sharing rows carry.',
        });
      }
      // Strings only, trimmed, and an empty one is not a confirmation. A
      // caller that sent `{"anna@old": ""}` has confirmed nothing, and the
      // gate must say so rather than send to an empty address.
      const confirmed: Record<string, string> = {};
      if (body.confirmed !== null && typeof body.confirmed === 'object') {
        for (const [grantee, address] of Object.entries(body.confirmed as object)) {
          if (typeof address === 'string' && address.trim()) confirmed[grantee] = address.trim();
        }
      }
      const note = typeof body.note === 'string' ? cutTo(body.note.trim(), 500) : undefined;
      const decidedBy = req.userId ?? 'unknown';
      const isCutOver = await shareGateOf(s);

      // Read before the ledger's transaction opens, as the gate is.
      const shares = await sharesOfTheTarget(s, { note });

      const outcome = await withLedger(s.tenantId, async (l) => {
        return applyShareGrantsInFolder(
          {
            tenantId: s.tenantId as TenantId,
            mappingId: s.mappingId as MappingId,
            ledger: l,
            decidedBy,
            onError: (m: string, err: unknown) => log.error(m, err),
            isCutOver,
            confirmed,
            // A confirmed address change is a grantee's confirmation (ADR-0055).
            addressChanges: (await l.listConfirmedAddressChanges?.(s.tenantId as TenantId)) ?? [],
            ...shares,
          },
          parentKey,
        );
      });

      if (!outcome.ok) {
        return void writeRefusal(
          res,
          outcome.code === 'no_such_folder' ? 404 : 409,
          { error: outcome.code, message: outcome.reason, messageNl: outcome.reasonNl },
          outcome.code === 'unconfirmed_grantees' ? { grantees: outcome.grantees } : undefined,
        );
      }
      res.json({ status: 'ok', pressedBy: decidedBy, parentKey, ...outcome });
    } catch (error) {
      serverError(res, 'sharing_apply_folder_failed', 'applying this folder', error);
    }
  },
);

/**
 * THE ANNOUNCEMENT THE PLATFORM CANNOT MAKE (0104 T3). One press mails a
 * Template-6 digest to each grantee of a BY-HAND share (`done_manual`) —
 * the rows the one-go press could not announce because no API created them.
 * The note is REQUIRED: the "where" must come from the person who carried
 * the shares, or the mail is noise with a subject line. One wave per data
 * type, at its own cutover, and a data type announced before is mailed again
 * only on purpose (`confirmResend`), never as a silent duplicate
 * (`announceByHandShares`, 0128 T5). Per grantee: their items only (§17 —
 * least disclosure). Each mail closes with a privacy line and the policy's
 * address, in the mail's language (0139 T4, privacy §4.6). Not for an
 * organisation that is closed, and at most fifty mails a day for one
 * (`announcement-mails.ts`).
 */
router.post(
  '/:mappingId/sharing/announce',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const body = (req.body ?? {}) as { note?: unknown; locale?: unknown; confirmResend?: unknown };
      const note = typeof body.note === 'string' ? cutTo(body.note.trim(), 1000) : '';
      if (!note) {
        return void writeRefusal(res, 400, {
          error: 'note_required',
          message:
            'The announcement must say where things live now — write one or two sentences ' +
            'with the new location. The product cannot know where a by-hand share landed.',
        });
      }
      if (await refusedAsClosed(res, s.tenantId, pool())) return;
      const locale: NotificationLocale = body.locale === 'nl' ? 'nl' : 'en';
      const decidedBy = req.userId ?? 'unknown';
      const isCutOver = await shareGateOf(s);
      // The privacy line's address (0139 T4, privacy §4.6), in the mail's
      // language, on the site LEGAL_SITE_URL names. Made before anything is
      // sent, so a value it cannot use sends nothing.
      const privacyPolicy = privacyPolicyUrl(locale, process.env);

      const outcome = await withLedger(s.tenantId, (l) =>
        announceByHandShares(
          {
            tenantId: s.tenantId as TenantId,
            mappingId: s.mappingId as MappingId,
            ledger: l,
            pressedBy: decidedBy,
            isCutOver,
            channelIsOn: channelIsOn(),
            tell: async (grantee, message) =>
              (await tellMessage(grantee, locale, message, `the sharing announcement of migration ${s.mappingId}`)) ===
              'sent',
            privacyPolicy,
            limits: announcementLimits(s.tenantId),
            onError: (m: string, err: unknown) => log.error(m, err),
          },
          { note, locale, confirmResend: body.confirmResend === true },
        ),
      );

      if (!outcome.ok) {
        if (outcome.code === 'announcement_limit') {
          log.warn(`[sharing-announce] organisation ${s.tenantId}: a press did not fit in its day's announcement mails`);
          const again = announcementsAgainAfterSeconds(s.tenantId);
          if (again > 0) res.set('Retry-After', String(again));
          return void writeRefusal(res, 429, { error: outcome.code, message: outcome.reason });
        }
        return void writeRefusal(res, 409, { error: outcome.code, message: outcome.reason });
      }
      res.json({ status: 'ok', pressedBy: decidedBy, ...outcome });
    } catch (error) {
      serverError(res, 'sharing_announce_failed', 'sending the fallback announcement', error);
    }
  },
);

router.post(
  '/:mappingId/deletions/:hash/keep',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const hash = String(req.params.hash);
      const applied = await withLedger(s.tenantId, (l) =>
        l.resolveDeletion(s.tenantId as TenantId, s.mappingId as MappingId, hash, 'keep'),
      );
      // False means nothing under that key is CONFIRMED and open — it came
      // back, it is still only being watched, or somebody already decided.
      if (!applied) {
        return void writeRefusal(res, 404, {
          error: 'deletion_not_found',
          message:
            'No confirmed, open disappearance under that natural key. It may have reappeared on ' +
            'the source, already been acknowledged, or — for an inferred deletion — not yet been ' +
            'missing for enough consecutive scans.',
        });
      }
      // What it did, in English as `effect` and in Dutch as `effectNl`, from
      // the shared words the appliance answers with too (0159 §6 item 18).
      const body: DecisionAccepted = {
        status: 'ok',
        action: 'keep',
        naturalKeyHash: hash,
        ...decisionEffectFields(QUEUE_EFFECTS.deletionKept),
      };
      res.json(body);
    } catch (error) {
      serverError(res, 'deletion_keep_failed', 'recording the decision to keep this deletion', error);
    }
  },
);

router.post(
  '/:mappingId/moves/:hash/keep',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const hash = String(req.params.hash);
      const applied = await withLedger(s.tenantId, (l) =>
        l.resolveMove(s.tenantId as TenantId, s.mappingId as MappingId, hash, 'keep'),
      );
      if (!applied) {
        return void writeRefusal(res, 404, {
          error: 'move_not_found',
          message:
            'No open move under that natural key. It may have been moved back on the source, or ' +
            'already been decided: kept, or its old copy removed.',
        });
      }
      const body: DecisionAccepted = {
        status: 'ok',
        action: 'keep',
        naturalKeyHash: hash,
        ...decisionEffectFields(QUEUE_EFFECTS.moveKept),
      };
      res.json(body);
    } catch (error) {
      serverError(res, 'move_keep_failed', 'recording the decision to keep this move', error);
    }
  },
);

/**
 * MANY LEFT AS THEY ARE WITH ONE PRESS (workplan 0164 T6): *Keep all copies* on
 * *Deleted in the old account*, and *Leave them all where they are* on *Moved
 * in the old account*.
 *
 * `POST` beside the `GET` that lists the queue, as a group of failures is
 * decided (below): three segments, so it can never be a row's own `keep`. The
 * body names the rows by their keys, at most `KEPT_AT_ONCE` of them, and
 * `manyToKeep` reads it for both editions.
 *
 * Whoever may press *keep* on a row may press this, and in the same states:
 * it is the same decision, and it changes nothing on either side. A row that
 * was decided already, or came back, is passed over, so `matched` may be less
 * than what was sent, and a key of another migration is no row of this one.
 */
router.post('/:mappingId/deletions', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const asked = manyToKeep(req.body);
    if (!asked.ok) return void writeRefusal(res, 400, asked.refusal);

    const s = await scope(req, res);
    if (!s) return;
    const matched = await withLedger(s.tenantId, (l) =>
      l.keepDeletions(s.tenantId as TenantId, s.mappingId as MappingId, asked.naturalKeyHashes),
    );
    const body: ManyKeptAccepted = {
      status: 'ok',
      action: 'keep',
      matched,
      ...decisionEffectFields(deletionsKeptEffect(matched)),
    };
    res.json(body);
  } catch (error) {
    serverError(res, 'deletions_keep_failed', 'recording the decision to keep these deletions', error);
  }
});

router.post('/:mappingId/moves', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const asked = manyToKeep(req.body);
    if (!asked.ok) return void writeRefusal(res, 400, asked.refusal);

    const s = await scope(req, res);
    if (!s) return;
    const matched = await withLedger(s.tenantId, (l) =>
      l.keepMoves(s.tenantId as TenantId, s.mappingId as MappingId, asked.naturalKeyHashes),
    );
    const body: ManyKeptAccepted = {
      status: 'ok',
      action: 'keep',
      matched,
      ...decisionEffectFields(movesKeptEffect(matched)),
    };
    res.json(body);
  } catch (error) {
    serverError(res, 'moves_keep_failed', 'recording the decision to keep these moves', error);
  }
});

/**
 * ONE DECISION OVER A WHOLE GROUP (2026-09-12, after the live MKCOL fix).
 *
 * `POST` beside the `GET` that lists the queue, deliberately: this acts on a
 * selection of the same thing the GET returns, and a three-segment path cannot
 * be confused with `/failures/:hash/:action` whatever order routes register
 * in — a four-segment `/failures/group/retry` would match the per-item route
 * with `hash='group'`, silently, depending on which was declared first.
 *
 * WHY IT EXISTS. A connector bug parks items by the dozen; its fix parks
 * nothing, but parking does not clear itself. After the WebDAV collection fix
 * landed, 82 files were still parked for a defect that no longer existed, and
 * the only ways to clear them were 82 presses or SQL against the ledger. The
 * owner ran the SQL — which also skipped the cursor clear this route does,
 * because the product's retry has always been two things and hand-written SQL
 * is only ever the first.
 */
router.post('/:mappingId/failures', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    // Read as the appliance reads it (`failure-group.ts`), the category and
    // all: a field that only one of them read would widen the press there.
    const asked = failureGroupAsked(req.body);
    if (!asked.ok) return void writeRefusal(res, 400, asked.refusal);
    const { action, match } = asked;
    const { naturalKeyHashes, ...said } = match;
    const { domain, category, errorContains } = said;

    const s = await scope(req, res);
    if (!s) return;
    // A substring of text this page does not show would be a way to read it
    // one guess at a time: the count of rows a match reaches answers the
    // question "does any failure here mention X?" (ADR-0035 decision 5).
    if (s.personGranted && errorContains !== undefined && errorContains !== '') {
      return void writeRefusal(res, 400, {
        error: 'failure_text_not_shown',
        message:
          "This migration's failure text is not shown, so it cannot be matched. The account was " +
          'connected by the person being migrated, and the text can name their files (ADR-0035). ' +
          'Choose the group by data type and category.',
      });
    }

    // A SUBSTRING IS MATCHED AGAINST WHAT THE PAGE SHOWS (0136 T3, second
    // step). The queue answers in our words, and a match on the stored text
    // would read the bytes it left out one guess at a time, the hole the
    // refusal above closes for a person's grant. It is also the count the page
    // previews (`matchingFailures`): the same rows, the same literal
    // `includes`. Without a substring the ledger matches by domain and
    // category alone, as before.
    const matched =
      errorContains !== undefined && errorContains !== ''
        ? await withTenantDb(s.tenantId, pool(), async (db) => {
            const ledger = new PgLedger(db);
            const answers = await readFailureAnswers(db, s.tenantId, s.mappingId);
            const shown = (
              await ledger.listFailures(
                s.tenantId as TenantId,
                s.mappingId as MappingId,
                domain as DiscoveryDomain | undefined,
              )
            ).map(answers.item);
            const reached = shown.filter(
              (f) =>
                (category === undefined || f.category === category) &&
                (naturalKeyHashes === undefined || naturalKeyHashes.includes(f.naturalKeyHash)) &&
                f.lastError.includes(errorContains),
            );
            let changed = 0;
            for (const f of reached) {
              if (await ledger.resolveFailure(s.tenantId as TenantId, s.mappingId as MappingId, f.naturalKeyHash, action)) {
                changed += 1;
              }
            }
            return changed;
          })
        : await withLedger(s.tenantId, (l) =>
            l.resolveFailureGroup(s.tenantId as TenantId, s.mappingId as MappingId, action, match),
          );

    // Cleared ONCE for the whole group rather than per item — same reasoning as
    // the single-item route (ADR-0020: cursors are non-authoritative, so a full
    // re-scan is the cost and it stays idempotent), and clearing it 82 times
    // would do the same thing 81 times over.
    //
    // Skipped when nothing matched: a press that changed no row has no items to
    // put back in front of the loop, and re-scanning the account to discover
    // that is a bill for nothing.
    if (action === 'retry' && matched > 0) {
      await withTenantDb(s.tenantId, pool(), (db) =>
        new PgCursorStore(db).startOver(s.tenantId as TenantId, s.mappingId as MappingId),
      );
    }

    // A press that matched nothing says so, rather than reporting success
    // over an empty set.
    const body_: GroupDecisionAccepted = {
      status: 'ok',
      action,
      matched,
      match: said,
      ...decisionEffectFields(failureGroupEffect(action, matched)),
    };
    res.json(body_);
  } catch (error) {
    serverError(res, 'failure_group_decision_failed', 'recording the decision on this group', error);
  }
});

// `:action` is validated in the handler rather than in the path. Express 5
// removed regex path parameters — `:action(retry|accept)` throws at route
// REGISTRATION, i.e. the API would not start, and neither typecheck nor lint
// would say so.
router.post(
  '/:mappingId/failures/:hash/:action',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const raw = String(req.params.action);
      if (raw !== 'retry' && raw !== 'accept') {
        return void writeRefusal(res, 404, {
          error: 'unknown_action',
          message: `Unknown action '${raw}'. A failed item can be retried or accepted.`,
        });
      }
      const action: 'retry' | 'accept' = raw;

      const s = await scope(req, res);
      if (!s) return;
      const hash = String(req.params.hash);

      const applied = await withLedger(s.tenantId, (l) =>
        l.resolveFailure(s.tenantId as TenantId, s.mappingId as MappingId, hash, action),
      );
      if (!applied) {
        return void writeRefusal(res, 404, {
          error: 'failure_not_found',
          message:
            'No unresolved failure under that natural key. It may have succeeded on a later pass, ' +
            'or already been retried or accepted.',
        });
      }

      if (action === 'retry') {
        // A parked item does not hold the cursor back, so by now the source may
        // not list it as changed. Cursors are non-authoritative (ADR-0020):
        // starting over costs one full, still-idempotent re-scan and guarantees
        // the item is put back in front of the loop. Same reasoning, same
        // behaviour, as the appliance — an edition where "retry" quietly did
        // less would be the same button meaning two different things.
        await withTenantDb(s.tenantId, pool(), (db) =>
          new PgCursorStore(db).startOver(s.tenantId as TenantId, s.mappingId as MappingId),
        );
      }

      const body: DecisionAccepted = {
        status: 'ok',
        action,
        naturalKeyHash: hash,
        ...decisionEffectFields(failureEffect(action)),
      };
      res.json(body);
    } catch (error) {
      serverError(res, 'failure_decision_failed', 'recording the decision on this failure', error);
    }
  },
);

// ----------------------------------------------------------------- finishing

router.post('/:mappingId/finish', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;
    const force = String(req.query.force) === 'true';

    const failures = await withLedger(s.tenantId, (l) =>
      l.listFailures(s.tenantId as TenantId, s.mappingId as MappingId),
    );
    const unresolved = failures.filter((f) => f.needsDecision).length;

    // The decision itself is `@openmig/shared`'s, so the two editions refuse
    // for the same reasons (ADR-0026). Only the ACTING differs, and barely:
    // there is no scheduler to stop here, because the managed poller selects
    // `status = 'active'` and simply stops seeing this row. A test migration
    // is refused whatever else is true of it (workplan 0162 T3), and one of
    // only the last 90 days until it is broadened (0170 D8).
    const transition = finishTransition(s.lifecycle, unresolved, force, s.testMarker, s.recentOnly);

    if ('refuse' in transition) {
      // `code` stays the stable part (0038 T1); the hint ends the sentence (0182 T3).
      return void writeRefusal(
        res,
        409,
        {
          error: 'finish_refused',
          message: sentenceThenHint(transition.refuse, transition.hint),
          // Its Dutch where the sentence is ours in both languages, as the
          // update's refusals and each data type's End and Keep say it.
          ...(transition.refuseNl !== undefined ? { messageNl: transition.refuseNl } : {}),
        },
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
      return void res.json(already);
    }

    await withTenantDb(s.tenantId, pool(), async (db) => {
      await db
        .update(schema.mailboxMapping)
        // `updatedAt` stamped here, not left to the database: there is no
        // trigger on this table (checked across every ledger migration), so a
        // writer that omits it leaves the column reading whenever somebody
        // last touched the row for an unrelated reason. This is the transition
        // that ENDS a migration, and until 2026-08-27 it was the one that left
        // no record of when — "when did this finish" was unanswerable from any
        // table (workplan 0109 T1's finding).
        .set({ status: 'done', updatedAt: new Date() })
        .where(
          and(
            eq(schema.mailboxMapping.id, s.mappingId),
            eq(schema.mailboxMapping.tenantId, s.tenantId),
          ),
        );
      // Same transaction as the write above, so the change and its record
      // commit together (workplan 0109 T1). `s.lifecycle` is the status
      // `scope()` already read for this request, so the FROM costs no query.
      await recordMappingStatusChange(db, s.tenantId, {
        mappingId: s.mappingId,
        from: s.lifecycle,
        to: 'done',
        actor: req.userId ?? 'unknown',
        via: 'finish',
        ...(unresolved > 0 ? { forced: true } : {}),
      });
      // Every path that ever held a slot releases it in the same transaction
      // (workplan 0109 T1b): `ended_at` is stamped, so "when did this path
      // stop costing anything" is answerable from the billing ledger itself.
      await movePathsWithMapping(db, s.tenantId, s.mappingId, { from: s.lifecycle, to: 'done' });
    });

    log.warn(
      `[api] ${s.mappingId}: FINISHED by operator — no longer syncing` +
        (unresolved > 0 ? ` (forced over ${unresolved} unresolved failure(s))` : ''),
    );

    const body: FinishAccepted = {
      status: 'ok',
      action: 'finish',
      mappingId: s.mappingId,
      ...(unresolved > 0 ? { leftUnmigrated: unresolved } : {}),
      effect:
        'The migration is finished. This mapping no longer syncs, and drift, deletions and ' +
        'moves are no longer reported for it. Nothing was added to or removed from the ' +
        'target — what is there now is what stays.',
      // A status update never leaves `done` for `active` (ADR-0049), so this
      // said a move the door refuses. Keep copying per data type is the way
      // back into copying (0128 T5, slice 7b).
      ifYouNeedToResume:
        'To copy again, keep a data type copying on the Finish page: it runs in the continuous ' +
        'lane, where deletions at the old provider are no longer mirrored.',
    };
    res.json(body);
    // After the answer, which waits for no mail server: it never throws (0189 T22).
    await mailThatItIsFinished(pool(), s.tenantId, s.mappingId);
  } catch (error) {
    serverError(res, 'finish_failed', 'finishing the migration', error);
  }
});

/**
 * The §20 gate's start + poll pair (workplan 0017 T3) — the last deliberate
 * ADR-0026 gap, closed. Target I/O stays in the worker: `start` inserts a
 * `running` row in `verification_run` and enqueues `run-verification`, which
 * lands the outcome on that row; `report` reads the latest row and never
 * triggers anything, which is what keeps the Verify screen a page rather than
 * a trapdoor. Same wire shapes as the appliance (`VerificationRunReport`,
 * `VerifyStartResponse`), so the one UI polls both editions identically.
 */

/**
 * The latest run row for a mapping, as the contract's report, in our words: an
 * issue that quotes the target, a recommendation and a failed scan's error
 * lose the target's bytes but an error document's words (0136 T3, second
 * step; `failure-answer.ts`). The row keeps them.
 */
async function latestRunReport(s: Scoped): Promise<VerificationRunReport> {
  const rows = await withTenantDb(s.tenantId, pool(), (db) =>
    db
      .select()
      .from(schema.verificationRun)
      .where(
        and(
          eq(schema.verificationRun.tenantId, s.tenantId),
          eq(schema.verificationRun.mappingId, s.mappingId),
        ),
      )
      .orderBy(desc(schema.verificationRun.startedAt))
      .limit(1),
  );
  return verificationInOurWords(runReportOf(rows[0]), { personGranted: s.personGranted });
}

/**
 * How long a check that says `running` is believed (2026-12-23): its job's
 * three attempts of an hour (`JOB_CATALOG`), and an hour more for its place in
 * a queue that checks one migration at a time.
 */
export const A_CHECK_IS_BELIEVED_FOR_MS = 4 * 60 * 60 * 1000;

/**
 * A migration's latest verification run, as the report route serves it: one
 * reading of the row, shared with the progress read (0154 T1 (b)), so a
 * person's line and the Check page cannot say two things about one run.
 *
 * The job closes the row, and a job that was killed at each of its attempts
 * closes none. Such a row reads as no run at all, as the appliance reads after
 * a restart. It read `running` for good, and since a press joins a check that
 * is under way, *Run the check* did nothing from then on.
 */
export function runReportOf(
  row: typeof schema.verificationRun.$inferSelect | undefined,
  now: number = Date.now(),
): VerificationRunReport {
  if (!row) return { state: 'never-run' };
  const startedAt = row.startedAt.toISOString();
  if (row.state === 'running') {
    const lost = now - row.startedAt.getTime() > A_CHECK_IS_BELIEVED_FOR_MS;
    return lost ? { state: 'never-run' } : { state: 'running', startedAt };
  }
  if (row.state === 'failed') {
    return { state: 'failed', startedAt, error: row.error ?? 'The scan failed with no recorded reason.' };
  }
  return {
    state: 'done',
    startedAt,
    // The CHECK constraint guarantees a terminal row has a finish time; a row
    // that violates that would mean the constraint was bypassed, and guessing
    // a timestamp here would paper over exactly that (hard rule 9).
    finishedAt: row.finishedAt!.toISOString(),
    report: (row.report ?? {}) as VerifyResponse,
  };
}

router.post('/:mappingId/verify/start', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;

    const current = await latestRunReport(s);
    if (current.state === 'running') {
      // Joined, not stacked — the same idempotent-action shape as POST
      // .../start's `activated: false`. Verification reads every enabled
      // domain's target; two concurrent scans double that load to answer a
      // question once.
      const body: VerifyStartResponse = { started: false, report: current };
      return void res.status(200).json(body);
    }

    // Asked before the row is opened: a held press must not leave a row
    // saying `running` with no scan behind it (0132 T6 (b)).
    const enqueue = await enqueueUnlessHeld(res, s.tenantId, pool());
    if (!enqueue) return;

    const inserted = await withTenantDb(s.tenantId, pool(), (db) =>
      db
        .insert(schema.verificationRun)
        .values({ tenantId: s.tenantId, mappingId: s.mappingId, state: 'running' })
        .returning({ id: schema.verificationRun.id, startedAt: schema.verificationRun.startedAt }),
    );
    const run = inserted[0]!;

    try {
      await enqueue(
        'run-verification',
        { tenantId: s.tenantId, mappingId: s.mappingId, runId: run.id },
        { tags: [`tenant:${s.tenantId}`, `mapping:${s.mappingId}`] },
      );
    } catch (err) {
      // The row must not sit 'running' forever pointing at a job that was
      // never enqueued — a poller would wait on nothing. Land it failed, and
      // tell the caller the start did not happen: in one sentence, the same
      // on the row and in the answer, that holds nothing of the error (0006
      // §Y). The error is in the log, under the sentence's reference.
      const said = enqueueFailedSentence(res, 'verify_enqueue_failed', 'queuing the scan', err, s.mappingId);
      await withTenantDb(s.tenantId, pool(), (db) =>
        db
          .update(schema.verificationRun)
          .set({ state: 'failed', finishedAt: new Date(), error: said })
          .where(eq(schema.verificationRun.id, run.id)),
      );
      return void writeRefusal(res, 502, { error: 'scan_not_started', message: said });
    }

    const body: VerifyStartResponse = {
      started: true,
      report: { state: 'running', startedAt: run.startedAt.toISOString() },
    };
    res.status(202).json(body);
  } catch (error) {
    serverError(res, 'verify_start_failed', 'starting the verification', error);
  }
});

router.get('/:mappingId/verify/report', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;
    res.json(await latestRunReport(s));
  } catch (error) {
    serverError(res, 'verify_report_failed', 'reading the verification report', error);
  }
});

/**
 * `apply` — the one destructive operation — as evaluate-then-enqueue
 * (workplan 0017 T4). The ledger-side gates are answered HERE, synchronously:
 * a refusal is an answer to the operator's question and comes back on the
 * request they made, as the same 403/404 + code + reason the appliance sends.
 * Only a removal every ledger gate permits gets a receipt and a job; the two
 * gates only the target can answer (capability, and whether the owner edited
 * our copy) land on the receipt, which `GET .../receipt` serves.
 */

function receiptFromRow(row: {
  state: string;
  requestedAt: Date;
  finishedAt: Date | null;
  kind: string | null;
  code: string | null;
  reason: string | null;
}): ApplyReceipt {
  const requestedAt = row.requestedAt.toISOString();
  if (row.state === 'queued') return { state: 'queued', requestedAt };
  // The CHECK constraint guarantees a terminal row has a finish time; guessing
  // one here would paper over the constraint being bypassed (hard rule 9).
  const finishedAt = row.finishedAt!.toISOString();
  if (row.state === 'applied') {
    // 'unknown', not 'deleted': a hand-written row missing its kind must not
    // be reported as MORE final than anyone knows it to be.
    return { state: 'applied', requestedAt, finishedAt, kind: row.kind ?? 'unknown' };
  }
  if (row.state === 'refused') {
    return {
      state: 'refused',
      requestedAt,
      finishedAt,
      code: row.code ?? 'unknown',
      reason: row.reason ?? 'Refused with no recorded reason.',
    };
  }
  return { state: 'failed', requestedAt, finishedAt, error: row.reason ?? 'The job failed with no recorded reason.' };
}

/**
 * The latest receipt FOR ONE ACTION. One item can be in both destructive
 * queues at once — renamed, then the new name deleted — and a poller asking
 * about the relocation must never be answered with the deletion's outcome
 * (migration 0010).
 */
async function latestReceipt(
  s: Scoped,
  hash: string,
  action: 'deletion' | 'relocation',
): Promise<ApplyReceipt> {
  const rows = await withTenantDb(s.tenantId, pool(), (db) =>
    db
      .select()
      .from(schema.applyReceipt)
      .where(
        and(
          eq(schema.applyReceipt.tenantId, s.tenantId),
          eq(schema.applyReceipt.mappingId, s.mappingId),
          eq(schema.applyReceipt.naturalKeyHash, hash),
          eq(schema.applyReceipt.action, action),
        ),
      )
      .orderBy(desc(schema.applyReceipt.requestedAt))
      .limit(1),
  );
  // A failed removal's error in our words (0136 T3, second step): it is the
  // target's message. The row keeps it.
  return rows[0] ? receiptInOurWords(receiptFromRow(rows[0])) : { state: 'none' };
}

/**
 * Queue one destructive apply: the receipt AND the record that a person
 * ordered it, in one transaction.
 *
 * The receipt is operational — it is what the poller reads and what makes a
 * second press of the same button idempotent — and it is scoped to the
 * mapping, so migration 0042 lets it go when the mapping is deleted. The
 * durable half is the `audit_log` row: no foreign key to a mapping, not
 * pruned by retention, and it is what answers "who ordered this removal"
 * after the migration itself is gone.
 *
 * Until this existed, only the AUTOMATIC path wrote that row
 * (`autoApplyRelocations`, workplan 0048, actor `system:auto-apply`). A
 * removal a named operator pressed for was recorded less well than one the
 * system made on its own, which is backwards.
 *
 * The row says ORDERED, not done — that is what is true at this moment, and
 * the outcome lands on the receipt the poller reads. One transaction, so
 * there is no window in which a queued removal has no attribution.
 *
 * `undefined` when a receipt for the same row and action is already queued:
 * the door's own read found none, but a second press in the same moment
 * queued one in between. Ledger 0076's unique index allows one queued receipt
 * per mapping, row and action, so this insert meets it, writes nothing and
 * records nobody as ordering (workplan 0164 F13), and the door answers as it
 * answers a press of a queued row: joined, nothing enqueued.
 */
async function queueApply(
  s: Scoped,
  actor: string,
  hash: string,
  action: 'deletion' | 'relocation',
): Promise<{ id: string; requestedAt: Date } | undefined> {
  return withTenantDb(s.tenantId, pool(), async (db) => {
    const inserted = await db
      .insert(schema.applyReceipt)
      .values({
        tenantId: s.tenantId,
        mappingId: s.mappingId,
        naturalKeyHash: hash,
        action,
        state: 'queued',
      })
      .onConflictDoNothing({
        target: [schema.applyReceipt.mappingId, schema.applyReceipt.naturalKeyHash, schema.applyReceipt.action],
        where: sql`state = 'queued'`,
      })
      .returning({ id: schema.applyReceipt.id, requestedAt: schema.applyReceipt.requestedAt });
    const receipt = inserted[0];
    if (!receipt) return undefined;
    await new PgLedger(db).recordAuditEvent(s.tenantId as TenantId, {
      actor,
      action: `apply_${action}.ordered`,
      entity: 'item',
      detail: { mappingId: s.mappingId, naturalKeyHash: hash, receiptId: receipt.id },
    });
    return receipt;
  });
}

router.post(
  '/:mappingId/deletions/:hash/apply',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const hash = String(req.params.hash ?? '');
      if (!hash) return void writeRefusal(res, 400, { error: 'hash_required', message: 'hash is required.' });

      // Joined, not stacked: an open receipt for this item means the job is
      // already on its way, and §11.2's "one item, one decision, one call"
      // does not multiply because somebody double-clicked.
      const existing = await latestReceipt(s, hash, 'deletion');
      if (existing.state === 'queued') {
        const body: ApplyQueuedResponse = { queued: false, receipt: existing };
        return void res.status(200).json(body);
      }

      // Every ledger-side gate, answered on this request. No per-mapping
      // switch is read: deleting by hand needs none since alpha.21 (ADR-0024,
      // 2026-11-25), and ledger 0076 dropped its column in alpha.32.
      const verdict = await withTenantDb(s.tenantId, pool(), async (db) => {
        const ledger = new PgLedger(db);
        // Domain by domain, the appliance's order: the evaluator needs the
        // domain to read the row, and the first domain holding the item wins.
        for (const domain of DISCOVERY_DOMAINS) {
          const outcome = await evaluateApplyDeletion(
            {
              tenantId: s.tenantId as TenantId,
              mappingId: s.mappingId as MappingId,
              domain,
              ledger,
              // After cutover nothing is removed: refused on this request
              // (`after_cutover`, 2026-10-05).
              stillTheAuthority: stillTheAuthorityIn(db, s, domain),
            },
            hash,
          );
          // not_found in THIS domain may be found in the next; every other
          // verdict is final.
          if (outcome.ok || outcome.code !== 'not_found') return outcome;
        }
        return {
          ok: false as const,
          code: 'not_found' as const,
          reason:
            "No migrated item under that natural key in any of this mapping's enabled domains.",
        };
      });

      if (!verdict.ok) {
        // The appliance's status mapping, verbatim: 404 for "nothing here to
        // act on", 403 for "this exists but you may not remove it".
        const status =
          verdict.code === 'not_found' ||
          verdict.code === 'not_confirmed' ||
          verdict.code === 'already_applied'
            ? 404
            : 403;
        // The gates' `not_found` is the 404's own name, which the one shape
        // does not answer (0182 T3): the item is what was not found.
        const code = verdict.code === 'not_found' ? 'item_not_found' : verdict.code;
        return void writeRefusal(res, status, { error: code, message: verdict.reason });
      }

      // Asked before the receipt and the record of who ordered it are
      // written: a held press orders nothing (0132 T6 (b)).
      const enqueue = await enqueueUnlessHeld(res, s.tenantId, pool());
      if (!enqueue) return;

      const receipt = await queueApply(s, req.userId ?? 'unknown', hash, 'deletion');
      if (!receipt) {
        // Joined after all: a press of the same row queued its receipt
        // between this one's read and its insert (0164 F13).
        const body: ApplyQueuedResponse = { queued: false, receipt: await latestReceipt(s, hash, 'deletion') };
        return void res.status(200).json(body);
      }

      try {
        await enqueue(
          'run-apply-deletion',
          { tenantId: s.tenantId, mappingId: s.mappingId, naturalKeyHash: hash, receiptId: receipt.id },
          { tags: [`tenant:${s.tenantId}`, `mapping:${s.mappingId}`] },
        );
      } catch (err) {
        // Never leave a queued receipt pointing at a job that was never
        // enqueued — a poller would wait on nothing, about a REMOVAL. One
        // sentence on the receipt and in the answer, nothing of the error
        // (0006 §Y), which is in the log under the sentence's reference.
        const said = enqueueFailedSentence(res, 'deletion_enqueue_failed', 'queuing the removal', err, s.mappingId);
        await withTenantDb(s.tenantId, pool(), (db) =>
          db
            .update(schema.applyReceipt)
            .set({ state: 'failed', finishedAt: new Date(), reason: said })
            .where(eq(schema.applyReceipt.id, receipt.id)),
        );
        return void writeRefusal(res, 502, { error: 'removal_not_queued', message: said });
      }

      log.warn(
        `[api] ${s.mappingId}: operator queued removal of item ${hash.slice(0, 12)} — every ` +
          'ledger gate permits; the target-side gates decide on the receipt.',
      );
      const body: ApplyQueuedResponse = {
        queued: true,
        receipt: { state: 'queued', requestedAt: receipt.requestedAt.toISOString() },
      };
      res.status(202).json(body);
    } catch (error) {
      serverError(res, 'deletion_apply_failed', "queuing this deletion's removal", error);
    }
  },
);

router.get(
  '/:mappingId/deletions/:hash/receipt',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const hash = String(req.params.hash ?? '');
      if (!hash) return void writeRefusal(res, 400, { error: 'hash_required', message: 'hash is required.' });
      res.json(await latestReceipt(s, hash, 'deletion'));
    } catch (error) {
      serverError(res, 'deletion_receipt_failed', 'reading this deletion receipt', error);
    }
  },
);

/**
 * THE SECOND DESTRUCTIVE ROUTE (ADR-0030): remove the target's OLD copy of a
 * file the source moved or renamed, once the same bytes are on the target
 * under the new key.
 *
 * The same two-step shape as the deletion apply, deliberately: every
 * ledger-side gate is answered ON THIS REQUEST via `evaluateApplyRelocation`
 * (a refusal is an answer to the operator's question, not "check back later"),
 * and the target-side gates — capability, the ETag, and ADR-0030's own "ask
 * the target whether the new copy is really there" — belong to the worker and
 * land on the receipt. `evaluate` is a PREDICTION: the job re-runs every gate
 * freshly and gate 7's conditional UPDATE stays the last word.
 *
 * Like the deletion route, it reads no per-mapping switch: a move applied by
 * hand needs none since alpha.21 (ADR-0024, 2026-11-25). Applying moves
 * UNATTENDED is the one switch left (`autoApplyRelocations`, ADR-0031).
 */
router.post(
  '/:mappingId/moves/:hash/apply',
  authenticate,
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const hash = String(req.params.hash ?? '');
      if (!hash) return void writeRefusal(res, 400, { error: 'hash_required', message: 'hash is required.' });

      // Joined, not stacked — scoped to THIS action: a queued DELETION on the
      // same item (renamed, then the new name deleted) is a different question
      // and must not be joined as if it answered this one.
      const existing = await latestReceipt(s, hash, 'relocation');
      if (existing.state === 'queued') {
        const body: ApplyQueuedResponse = { queued: false, receipt: existing };
        return void res.status(200).json(body);
      }

      const verdict = await withTenantDb(s.tenantId, pool(), async (db) => {
        const ledger = new PgLedger(db);
        for (const domain of DISCOVERY_DOMAINS) {
          const outcome = await evaluateApplyRelocation(
            {
              tenantId: s.tenantId as TenantId,
              mappingId: s.mappingId as MappingId,
              domain,
              ledger,
              // As the deletion's: refused after cutover (2026-10-05).
              stillTheAuthority: stillTheAuthorityIn(db, s, domain),
            },
            hash,
          );
          if (outcome.ok || outcome.code !== 'not_found') return outcome;
        }
        return {
          ok: false as const,
          code: 'not_found' as const,
          reason:
            "No migrated item under that natural key in any of this mapping's enabled domains.",
        };
      });

      if (!verdict.ok) {
        // The appliance's status mapping, verbatim — including `not_relocated`
        // as a 404, because an ordinary move genuinely has nothing for this
        // route to act on.
        const status =
          verdict.code === 'not_found' ||
          verdict.code === 'not_confirmed' ||
          verdict.code === 'already_applied' ||
          verdict.code === 'not_relocated'
            ? 404
            : 403;
        // The gates' `not_found` is the 404's own name, which the one shape
        // does not answer (0182 T3): the item is what was not found.
        const code = verdict.code === 'not_found' ? 'item_not_found' : verdict.code;
        return void writeRefusal(res, status, { error: code, message: verdict.reason });
      }

      // As the deletion's: asked before anything is written (0132 T6 (b)).
      const enqueue = await enqueueUnlessHeld(res, s.tenantId, pool());
      if (!enqueue) return;

      const receipt = await queueApply(s, req.userId ?? 'unknown', hash, 'relocation');
      if (!receipt) {
        // As the deletion's: joined to the receipt a press of the same row
        // queued between this one's read and its insert (0164 F13).
        const body: ApplyQueuedResponse = { queued: false, receipt: await latestReceipt(s, hash, 'relocation') };
        return void res.status(200).json(body);
      }

      try {
        await enqueue(
          'run-apply-relocation',
          { tenantId: s.tenantId, mappingId: s.mappingId, naturalKeyHash: hash, receiptId: receipt.id },
          { tags: [`tenant:${s.tenantId}`, `mapping:${s.mappingId}`] },
        );
      } catch (err) {
        // As the deletion's: no receipt left queued behind a job nobody
        // queued, and one sentence that holds nothing of the error (0006 §Y).
        const said = enqueueFailedSentence(
          res,
          'relocation_enqueue_failed',
          'queuing the removal of the old copy',
          err,
          s.mappingId,
        );
        await withTenantDb(s.tenantId, pool(), (db) =>
          db
            .update(schema.applyReceipt)
            .set({ state: 'failed', finishedAt: new Date(), reason: said })
            .where(eq(schema.applyReceipt.id, receipt.id)),
        );
        return void writeRefusal(res, 502, { error: 'removal_not_queued', message: said });
      }

      log.warn(
        `[api] ${s.mappingId}: operator queued removal of relocated item ${hash.slice(0, 12)}'s ` +
          'old copy — every ledger gate permits; the target-side gates decide on the receipt.',
      );
      const body: ApplyQueuedResponse = {
        queued: true,
        receipt: { state: 'queued', requestedAt: receipt.requestedAt.toISOString() },
      };
      res.status(202).json(body);
    } catch (error) {
      serverError(res, 'relocation_apply_failed', "queuing the removal of this relocated item's old copy", error);
    }
  },
);

router.get(
  '/:mappingId/moves/:hash/receipt',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const hash = String(req.params.hash ?? '');
      if (!hash) return void writeRefusal(res, 400, { error: 'hash_required', message: 'hash is required.' });
      res.json(await latestReceipt(s, hash, 'relocation'));
    } catch (error) {
      serverError(res, 'relocation_receipt_failed', 'reading this relocation receipt', error);
    }
  },
);

/**
 * ONE PRESS FOR THE OLD COPIES OF ALL FILES THAT MOVED (0058 T31; ADR-0030,
 * amended): how far it is, the press, and that nothing more goes.
 *
 * The press keeps an order and starts a pass, which carries it out once it has
 * read the files: no job of its own, so nothing of this migration runs beside
 * it. What the press is checked for is core's, one for both editions
 * (`pressForOldCopies`). Each removal goes through every gate there.
 */
router.get('/:mappingId/moves/old-copies', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;
    const oldCopies = await oldCopiesOrderOf(s);
    const body: OldCopiesResponse = oldCopies ? { oldCopies } : {};
    res.json(body);
  } catch (error) {
    serverError(res, 'old_copies_failed', 'reading how far the old copies are', error);
  }
});

router.post('/:mappingId/moves/old-copies', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const request = oldCopiesAsked(req.body);
    if (!request.ok) return void writeRefusal(res, 400, request.refusal);
    const s = await scope(req, res);
    if (!s) return;

    // A pass carries it out. So what stops a pass stops the press, in the words of *Sync now*; and a hold stops both.
    if (!(await mayRunAPass(res, s.tenantId, s.mappingId, pool()))) return;
    const enqueue = await enqueueUnlessHeld(res, s.tenantId, pool());
    if (!enqueue) return;

    const pressed = await withTenantDb(s.tenantId, pool(), async (db) => {
      const phases = await readPathPhases(db, s.tenantId, s.mappingId);
      // After the switch files can still run, and then the press's own refusal is the one that says why.
      if (sourceStillDecides(phases, 'file') && !('run' in stepFrom(phases, 'file'))) {
        return { ok: false as const, status: 409 as const, refusal: OLD_COPIES_NOT_RUNNING };
      }
      return pressForOldCopies(
        {
          tenantId: s.tenantId as TenantId,
          mappingId: s.mappingId as MappingId,
          domain: 'file',
          ledger: new PgLedger(db),
          cursors: new PgCursorStore(db),
          stillTheAuthority: stillTheAuthorityIn(db, s, 'file'),
        },
        request.asked,
        { decidedBy: req.userId ?? 'unknown' },
      );
    });
    if (!pressed.ok) return void writeRefusal(res, pressed.status, pressed.refusal);

    // Free's pace holds back the pass, and not the order: the next pass begins with it.
    if (pressed.isNew && !(await freePaceRefusal(s.tenantId, s.mappingId, pool()))) {
      try {
        await enqueueAPass(enqueue, s.tenantId, s.mappingId, {});
      } catch (err) {
        // As every press whose job could not be queued: it did nothing, and says so as a fault of ours.
        await withTenantDb(s.tenantId, pool(), (db) =>
          withdrawOldCopies({ cursors: new PgCursorStore(db), tenantId: s.tenantId as TenantId, mappingId: s.mappingId as MappingId }),
        );
        throw err;
      }
    }
    log.warn(`[api] ${s.mappingId}: ${pressed.oldCopies.count} old copies of files that moved ordered to be removed with one press`);
    const body: OldCopiesResponse = { oldCopies: pressed.oldCopies };
    res.status(202).json(body);
  } catch (error) {
    serverError(res, 'old_copies_order_failed', 'ordering the removal of all old copies', error);
  }
});

router.post('/:mappingId/moves/old-copies/stop', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;
    const oldCopies = await withTenantDb(s.tenantId, pool(), (db) => stopOldCopies(orderedOf(db, s), new Date()));
    const body: OldCopiesResponse = oldCopies ? { oldCopies } : {};
    res.json(body);
  } catch (error) {
    serverError(res, 'old_copies_stop_failed', 'stopping the removal of all old copies', error);
  }
});

/**
 * The one switch on the destructive path, as a readable fact (workplan 0019
 * T3; ADR-0031): removing moved files' old copies unattended.
 *
 * Any member may READ it — the Deletions screen shows the current value to
 * whoever can see the queue. Until alpha.21 this also answered
 * `allowApplyDeletions`, ADR-0024's gate 1; deleting by hand has no switch
 * since then (2026-11-25), so the field is gone from the answer.
 */
router.get(
  '/:mappingId/apply-deletions',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const rows = await withTenantDb(s.tenantId, pool(), (db) =>
        db
          .select({ auto: schema.mailboxMapping.autoApplyRelocations })
          .from(schema.mailboxMapping)
          .where(eq(schema.mailboxMapping.id, s.mappingId)),
      );
      const body: ApplyDeletionsFlag = {
        autoApplyRelocations: rows[0]?.auto === true,
        source: 'mapping',
      };
      res.json(body);
    } catch (error) {
      serverError(res, 'apply_flag_failed', 'reading the apply-deletions flag', error);
    }
  },
);

/**
 * Turn the automatic removal of moved files' old copies on or off — OWNER only
 * (workplan 0019 T3; ADR-0031).
 *
 * The role comes from the tenant_member row (0020 T1), so "owner" here is a
 * database fact, not a token claim. Changing the flag changes what MAY happen
 * unattended — every per-item gate still stands.
 *
 * Until alpha.21 this also turned deleting by hand on and off
 * (`allowApplyDeletions`, ADR-0024's gate 1). That switch is gone
 * (2026-11-25): a body that still sends it is refused, by name, rather than
 * answered as if it had changed something.
 */
router.patch(
  '/:mappingId/apply-deletions',
  authenticate,
  requireRole('owner'),
  notWhileItStartsOver,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;
      const patch = req.body as
        | { allowApplyDeletions?: unknown; autoApplyRelocations?: unknown }
        | undefined;
      const auto = patch?.autoApplyRelocations;
      // The old switch, sent by a client from before alpha.21: refused by
      // name. Ignoring it would answer 200 for a change that did not happen.
      if (patch?.allowApplyDeletions !== undefined) {
        return void writeRefusal(res, 400, {
          error: 'invalid_body',
          message:
            'Deleting by hand has no switch since alpha.21: `allowApplyDeletions` is no longer ' +
            'accepted. Send { "autoApplyRelocations": true | false }.',
        });
      }
      // The flag must be an actual boolean, and sending none is a request to
      // change nothing, which is refused rather than answered with an
      // unchanged echo that reads like success.
      if (typeof auto !== 'boolean') {
        return void writeRefusal(res, 400, {
          error: 'invalid_body',
          message: 'Send { "autoApplyRelocations": true | false } — nothing else is accepted.',
        });
      }
      const updated = await withTenantDb(s.tenantId, pool(), (db) =>
        db
          .update(schema.mailboxMapping)
          .set({ autoApplyRelocations: auto, updatedAt: new Date() })
          .where(eq(schema.mailboxMapping.id, s.mappingId))
          .returning({ auto: schema.mailboxMapping.autoApplyRelocations }),
      );
      log.warn(
        `[api] ${s.mappingId}: apply flag set (autoApplyRelocations=${updated[0]?.auto}) ` +
          `by ${req.userId ?? 'unknown'}`,
      );
      const body: ApplyDeletionsFlag = {
        autoApplyRelocations: updated[0]?.auto === true,
        source: 'mapping',
      };
      res.json(body);
    } catch (error) {
      serverError(res, 'apply_flag_change_failed', 'changing the apply-deletions flag', error);
    }
  },
);

/**
 * Start a confirmation pass (workplan 0117 T2, slice 7 — D7(a)).
 *
 * > *"confirm every item by re-reading it from the target... offered as a job
 * > the person starts and we report on rather than a wait before the list
 * > appears."*
 *
 * The same start-and-poll pair as `verify/start`, and here the async shape is
 * not a preference: a pass re-reads every item's BYTES off the target, so a
 * synchronous version would hold connector credentials and minutes of network
 * work in an HTTP thread — the exact gap this file's header says the managed
 * edition keeps out of the API (ADR-0026).
 *
 * The run row is opened by the WORKER, not here, because `runConfirmationPass`
 * owns the rule that a run row always closes (0120). Nothing in this route can
 * leave a row claiming `running` that no job is behind, since it never writes
 * one.
 *
 * **One read-back however often it is pressed (2026-12-23).** A press joins the
 * part that is running, by its row; with no row yet, or between two parts, it
 * joins the job that waits, in the enqueue itself. A row left by a part that was
 * killed is no read-back: `runningConfirmation` closes one older than a part
 * can be, so it never holds the button. Nor is a job of a read-back that is over
 * (`readBackThatIsOver`): it would read nothing, so the press starts its own.
 *
 * **Its own concurrency key, sharing the tenant's budget.** A confirmation
 * queued behind every sync would be serialised with them, which is stronger
 * than D9 asks; D9 makes them contend for the PROVIDER's allowance, not for a
 * queue slot. So the key is this mapping's confirmation lane, and the
 * contention that D9 wants happens where it belongs — in the rate budget the
 * worker shares with the migration.
 */
router.post('/:mappingId/confirm', authenticate, notWhileItStartsOver, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scope(req, res);
    if (!s) return;

    // Joined, not stacked — the same idempotent-action shape `verify/start`
    // and `POST .../start` use. A second pass over the same account would pay
    // for every byte twice to answer a question already being answered.
    // `ByMapping` with this path's one key, like the list it feeds — so the
    // one React app presses the button the same way on either edition.
    const running = await runningConfirmation(scopeOf(s));
    if (running) {
      const joined: ConfirmStartResponse = {
        [s.mappingId]: { started: false, runId: running.runId },
      };
      return void res.status(200).json(joined);
    }

    const over = await readBackThatIsOver(scopeOf(s));

    const enqueue = await enqueueUnlessHeld(res, s.tenantId, pool());
    if (!enqueue) return;

    try {
      const { taskId, payload } = resolveConfirmationJob(s.tenantId, s.mappingId);
      const run = await enqueue(taskId, payload, {
        tags: [`tenant:${s.tenantId}`, `mapping:${s.mappingId}`],
        concurrencyKey: `confirm:${s.mappingId}`,
        // Whose read-back a job is of, as the job itself reads it (`run-confirmation.ts`).
        joinUnsettled:
          over === undefined
            ? true
            : { unless: (job) => ((job.payload as { readBackId?: string }).readBackId ?? job.runId) === over },
      });
      // No `runId` either way: the run row is the WORKER's, opened when the job
      // runs, because `runConfirmationPass` owns the rule that a run row always
      // closes. Nothing here can hand one back without inventing it — the
      // screen reads `lastPass` on the list instead.
      const answer: ConfirmStartResponse = { [s.mappingId]: { started: run.joined !== true } };
      if (run.joined) res.json(answer);
      else res.status(202).json(answer);
    } catch (err) {
      // Nothing to unwind: this route wrote no row. Say the start did not
      // happen rather than leaving the page to poll for a pass nobody queued,
      // in a sentence that holds nothing of the error (0006 §Y).
      const said = enqueueFailedSentence(res, 'confirm_enqueue_failed', 'queuing the confirmation pass', err, s.mappingId);
      writeRefusal(res, 502, { error: 'confirmation_not_started', message: said });
    }
  } catch (error) {
    serverError(res, 'confirm_start_failed', 'starting the confirmation', error);
  }
});

/**
 * D10's list, and the export beside it (workplan 0117 T2, slice 8).
 *
 * > ✅ D10 *"(a): a headline count, every row that is NOT verified, the total
 * > stated, and a full export."*
 *
 * ## Two reads, one walk, one shaper
 *
 * The screen's list and the export are the same rows shaped two ways by
 * `@openmig/shared` — `confirmedListOf` and `confirmedListCsv`. Neither route
 * decides what "verified" means, and that is the rule rather than tidiness: the
 * headline is the sentence somebody empties a folder on, and a second place
 * that assembles it is a second place that can be wrong.
 *
 * ## Why the rows are paged out of the tenant scope
 *
 * D7(a) authorised confirming EVERY item of a family file account, so this
 * reads the same rows a pass walks. One `SELECT` would load all of them into
 * the API process; one `withTenantDb` around the whole walk would hold a
 * transaction open for it. So it pages on the store's own keyset, a scope per
 * page — the shape `run-confirmation.ts` states at length and for the same
 * reason.
 *
 * ## The 0122 view link cannot reach either of these
 *
 * Structurally, not by a check written here: a view link is served by
 * `routes/view.ts`, a different router behind a different middleware that
 * grants nothing but counts and states. These sit under `migrations/` behind
 * `authenticate`, so the owner's own session is the only thing that reaches
 * them — which matters because these rows carry `naturalKey`, and that is the
 * §17 exception the contract documents. A person holding a progress link is
 * shown how far along a migration is; they are not shown a list of the
 * customer's message subjects and file paths.
 *
 * Nor is the owner shown a list of the person's. For an account that somebody
 * connected through their own link, both routes count per data type and result
 * and name nothing (ADR-0035 decision 5; the owner, 2026-12-24, on whether the
 * organisation should read those names here: *"yes to all"*, to counts only).
 */

/**
 * THE READ IS SHARED (2026-09-11). `walkConfirmedRows`, the keyset paging, the
 * pass state and the CSV streaming all live in
 * `@openmig/orchestration/confirmed-list-read` now, because the appliance
 * answers the same question and a second copy of a walk over these rows is how
 * this repository reported `tasks 0/4`. What is left here is the HTTP: the
 * tenant scope, the status codes, and the streaming response's backpressure.
 */

router.get(
  '/:mappingId/confirmed-list',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;

      // `ByMapping`, with the one key this path names — the shape every
      // operating queue takes, so the one React app can read the appliance's
      // answer (which carries every mapping in its config directory) and this
      // one with the same code.
      const body: ConfirmedListResponse = {
        [s.mappingId]: await readConfirmedList(
          { ...scopeOf(s), goesOn: () => goesOnInTheQueue('run-confirmation', `confirm:${s.mappingId}`) },
          s.lifecycle,
          // WHOSE DATA (ADR-0035 decision 5): counted, never named, for an
          // account a person connected themselves. Decided here, on the server,
          // so no browser is sent what it must not show.
          { withoutNames: s.personGranted },
        ),
      };
      res.json(body);
    } catch (error) {
      serverError(res, 'confirmed_list_failed', 'reading the confirmed list', error);
    }
  },
);

/**
 * The full export — EVERY row, verified ones included.
 *
 * The difference from the list above is the point rather than a convenience.
 * The screen shows what is actionable; a person reconciling against the account
 * they are about to empty needs to search for one file and see the word
 * `verified` beside it, which the screen by design never shows them.
 *
 * Streamed a page at a time rather than assembled and sent: this is bounded by
 * nothing, which is what "full" means, and buffering a family-sized account
 * into one string in the API is the memory failure the paging above exists to
 * avoid. Each page waits for the socket, through the helper the appliance uses
 * too, which also ends the wait when the client goes away: waiting for `drain`
 * alone, the export never settled and the catch below never logged it (an
 * outside, read-only check of 2026-12-01, RSK-01 F3).
 *
 * For an account a person connected themselves it is the counts, as the list
 * above is (ADR-0035 decision 5): how many items of each data type are in each
 * state, in a file of a few lines, read in full before the first byte leaves.
 */
router.get(
  '/:mappingId/confirmed-list/export',
  authenticate,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scope(req, res);
      if (!s) return;

      const counts = s.personGranted ? await confirmedCountsExport(scopeOf(s)) : undefined;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="confirmed-${s.mappingId}.csv"`,
      );
      if (counts !== undefined) return void res.end(counts);
      await streamConfirmedListCsv(scopeOf(s), (chunk) => writeWithBackpressure(res, chunk));
      res.end();
    } catch (error) {
      // Once bytes are on the wire the status is already sent, and a JSON error
      // body appended to a CSV would be a corrupt file that looks complete.
      // Destroy the response instead: a truncated download fails visibly, and
      // this is a document somebody reconciles against.
      if (res.headersSent) {
        log.error(`[api] ${req.params.mappingId}: confirmed-list export died mid-stream:`, error);
        return void res.destroy(error instanceof Error ? error : new Error(String(error)));
      }
      serverError(res, 'confirmed_export_failed', 'exporting the confirmed list', error);
    }
  },
);

/** The confirmed list's scope for a mapping this request may read. */
function scopeOf(s: Scoped): ConfirmedListScope {
  return { source: pool(), tenantId: s.tenantId as TenantId, mappingId: s.mappingId as MappingId };
}

export default router;
