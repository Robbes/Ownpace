// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Everything waiting on a person, in one answer (workplan 0028 / 0030 T3).
 *
 * THE SCREEN CALLED "ATTENTION" SHOWED ONE QUEUE OUT OF FIVE. It renders
 * `/api/decisions` — the drift queue — and nothing else, so an owner whose
 * weekly digest said "34 items that could not be copied" opened the tab it
 * pointed at and found it empty (owner report, 2026-09-14). Nothing was
 * wrong with either half: the digest counted five queues, the page read one,
 * and neither knew about the other.
 *
 * This is the read the page was missing. It counts the way the DIGEST counts,
 * by calling the same `summariseQueues` — not a second implementation that
 * agrees today. That is the whole point: two counters for one question is the
 * defect, and a route that recomputed "what is waiting" in its own words
 * would be the same defect with a nicer URL.
 *
 * ## What it does NOT report, and why
 *
 * `autoApplied` — old copies of relocated items removed unattended — is news,
 * not a queue. It is bounded in the digest by the window since the last one;
 * a page has no such window, so the same number would sit there forever with
 * nothing for anybody to do about it. Reported as zero here and left to the
 * mail that can bound it.
 *
 * A `done` migration is skipped BEFORE its reads, the same rule the digest
 * applies (`reportsToDigest`): a finished migration keeps its history and
 * stops nagging. All but its sharing checklist, which ADR-0032 has worked
 * after finishing: those rows are read, and reported apart (`finished`), so
 * they are never left out just when they are due (2026-12-23).
 *
 * ## What is waiting on the ORGANISATION, not on a migration
 *
 * A pending drift decision — a newly-discovered mailbox — belongs to no
 * mapping yet, which is why it was always counted once. But it was only ever
 * ATTACHED to a mapping, so a tenant whose every migration is `done` carried
 * its decisions nowhere: the screen said "Nothing is waiting. Every migration
 * is running by itself" above a drift queue that was not empty, and neither
 * clause was true.
 *
 * That is the same hole 0043 T4 closed in the digest, in the same shape and
 * with the same rule: the decision queue is read ONCE, hoisted out of the
 * mapping loop so a tenant with nothing reporting still asks; when a mapping
 * reports it rides on the first one, and when none does it comes back as
 * `tenant` instead of being invented onto a row with a mapping id nobody can
 * open.
 *
 * ## The question keep or finish (workplan 0189 T21)
 *
 * On a migration in which nothing is left to do the managed edition asks
 * whether to keep it or finish it (terms §8). It stands here, because every
 * screen that draws it reads this answer: *Needs you*, the person's page and
 * the migration's own. It is one read over all of an organisation's migrations,
 * taken once. The summary does not carry it, which has a mail of its own, once
 * a month. So this is the one line on which the screen says more than the
 * summary, and a migration is listed for it alone.
 *
 * Once the morning said on which day a migration stops because nobody
 * confirmed it for a year, the question carries that day (`stopsFrom`), and
 * then it is one of the things *Needs you* counts.
 *
 * ## A count that waits for a yes (workplan 0190)
 *
 * A migration that starts over was counted, and copies nothing until an owner
 * confirmed the number, or somebody stopped it. Nobody is mailed of it, and the
 * owner may have closed the page since. So it stands here too, in both editions
 * (`startOverWaits`), by the same reading that its own page has.
 *
 * ## A read that failed is not a zero
 *
 * Every queue is read under `guarded`, and a failure becomes a BLIND SPOT
 * (hard rule 9). "I found nothing" and "I could not look" arriving as the same
 * empty page is how somebody decides a migration is finished when it is not.
 * The blind spot says which list could not be read, that the numbers may be
 * low, and a reference; the error itself goes to the server log under that
 * reference, as a fault's does (`server-fault.ts`). It used to be the error's
 * own message, *"the deletions queue: {driver error}"*, on a tester's screen
 * (the owner, 2026-10-14).
 */

import { Router } from 'express';
import { idsThatAreNoUuid } from '../an-id-that-is-no-uuid.ts';
import type { Response } from 'express';
import { eq } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import { PgLedger, PgDecisionStore, readFailingUntilSomebodyActs, readGraceEndedWithoutAChoice, startingOverStep } from '@openmig/ledger';
import { readSharingCount } from '@openmig/core';
import {
  asTenantId,
  asMappingId,
  finishedAttention,
  summariseQueues,
  reportsToDigest,
  standsUnderNeedsYou,
  type DeletionRow,
  type MappingAttention,
  type MoveRow,
  type TenantAttention,
  type FailureRow,
  type SharingCount,
  type DiscoveryDomain,
  type KeepOrFinishQuestion,
  log,
  newReference,
} from '@openmig/shared';
import { readKeepOrFinish } from '@openmig/managed';
import { authenticate, getDbPool, withTenantDb } from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { serverFault } from '../server-fault.ts';
import { writeRefusal } from '../write-refusal.ts';
import { loggableError } from '@openmig/shared';

/**
 * A list that could not be read, as the screen says it: which one, that the
 * numbers beside it may be low, and the reference the log keeps the error
 * under. Never the error's own words, which are a driver's or a database's.
 */
export function unreadList(what: string, err: unknown): string {
  const ref = newReference();
  log.error(`[api] reading ${what} for what needs you failed [ref ${ref}]:`, loggableError(err));
  return `${what[0]!.toUpperCase()}${what.slice(1)} could not be read just now, so these numbers may be low. Reference ${ref}.`;
}

const router = idsThatAreNoUuid(Router());

let _dbPool: ReturnType<typeof getDbPool> | null = null;
function getSharedPool() {
  if (!_dbPool) _dbPool = getDbPool();
  return _dbPool;
}

/**
 * The mappings this answer covers, and the one column that names them.
 *
 * `name` is selected DELIBERATELY and by name. The digest shipped with
 * `SELECT id, status` and printed a UUID at every owner for want of this
 * column (#946); the same omission here would empty the page's labels the
 * same way, so the query is pinned rather than trusted.
 */
export const ATTENTION_MAPPINGS_SQL = 'SELECT id, name, status FROM mailbox_mapping WHERE tenant_id = $1';

/** One mapping row, as the collector needs to see it. */
export interface AttentionMappingRow {
  readonly id: string;
  readonly name: string | null;
  readonly status: string | null;
}

/** The reads, per mapping. Each may throw; each throw is a blind spot. */
export interface AttentionReaders {
  deletions(mappingId: string): Promise<readonly DeletionRow[]>;
  moves(mappingId: string): Promise<readonly MoveRow[]>;
  failures(mappingId: string): Promise<readonly FailureRow[]>;
  sharing(mappingId: string): Promise<SharingCount>;
  /**
   * The data types whose grace period ended while nobody chose (0128 D7, T5
   * slice 7c), as the digest names them. Optional: a caller that does not ask
   * reports none.
   */
  graceEnded?(mappingId: string): Promise<readonly DiscoveryDomain[]>;
  /**
   * The data types whose last pass failed for a cause only a person can end
   * (2026-12-23), as the digest names them. Optional, as the read above is.
   */
  failing?(mappingId: string): Promise<readonly DiscoveryDomain[]>;
  /**
   * The question whether to keep it or finish it, where it stands (workplan
   * 0189 T21). Optional, as the two above are.
   */
  keepOrFinish?(mappingId: string): Promise<KeepOrFinishQuestion | undefined>;
  /** Whether its count of what goes waits for a yes (workplan 0190). Optional, as the three above are. */
  startOverWaits?(mappingId: string): Promise<boolean>;
  /** Tenant-wide, and asked ONCE per answer whether or not a mapping reports. */
  pendingDecisions(): Promise<number>;
}

/** Everything waiting on this tenant: its migrations, and the tenant itself. */
export interface TenantWideAttention {
  readonly mappings: readonly MappingAttention[];
  /** The finished migrations, each with its open sharing rows and nothing else read. */
  readonly finished: readonly MappingAttention[];
  /**
   * What is waiting on the ORGANISATION rather than on any one migration.
   *
   * Present only when NO mapping reported, mirroring the digest exactly: with
   * live mappings the decisions already ride on the first one, and reporting
   * them in both places would show one decision as two.
   */
  readonly tenant?: TenantAttention;
}

/**
 * What is waiting, per migration and for the tenant. Never throws for one
 * queue's sake.
 *
 * A SEAM, not wiring: the rules below — skip the finished, count the decision
 * once, a failed read is a blind spot and not a zero, and an organisation with
 * no live migration still gets asked — are the ones an owner feels, and a rule
 * buried inside an express handler is a rule with no test. The appliance's
 * `digest-collect.ts` was separated from its server for the same reason and
 * says so in the same words.
 */
export async function collectTenantAttention(
  rows: readonly AttentionMappingRow[],
  read: AttentionReaders,
): Promise<TenantWideAttention> {
  const out: MappingAttention[] = [];
  const finished: MappingAttention[] = [];

  // ONCE per tenant, and HOISTED so it is asked even when no mapping reports.
  // Inside the loop it could only ever be attached to a mapping, so the
  // tenant whose every migration is finished — precisely the one nobody is
  // watching — was never asked the question at all.
  let decisionsPending: number | undefined;
  let decisionsBlindSpot: string | undefined;
  try {
    decisionsPending = await read.pendingDecisions();
  } catch (err) {
    // Said as a blind spot (hard rule 9), whichever side it ends up on; the
    // error itself is in the log under the sentence's reference.
    decisionsBlindSpot = unreadList('the list of decisions', err);
  }

  for (const row of rows) {
    // Before the reads, so a finished migration costs four queries less as
    // well as costing its owner no line on the screen, but for its sharing.
    if (!reportsToDigest(row.status ?? undefined)) {
      finished.push(
        await read.sharing(row.id).then(
          ({ open }) => finishedAttention(row, open),
          (err) => finishedAttention(row, 0, [unreadList('the sharing checklist', err)]),
        ),
      );
      continue;
    }

    const blindSpots: string[] = [];
    const guarded = async <T>(what: string, go: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await go();
      } catch (err) {
        // A queue that could not be read is a hole in this screen and must be
        // described as one, not rounded to zero. Its error is in the log.
        blindSpots.push(unreadList(what, err));
        return fallback;
      }
    };

    const deletions = await guarded('the list of deletions', () => read.deletions(row.id), []);
    const moves = await guarded('the list of moves', () => read.moves(row.id), []);
    const failures = await guarded('the list of failures', () => read.failures(row.id), []);
    const sharing = await guarded('the sharing checklist', () => read.sharing(row.id), { open: 0, notRead: false });
    const graceEnded = read.graceEnded
      ? await guarded('the grace periods', () => read.graceEnded!(row.id), [] as readonly DiscoveryDomain[])
      : [];
    const failing = read.failing
      ? await guarded('what the last passes failed on', () => read.failing!(row.id), [] as readonly DiscoveryDomain[])
      : [];
    const keepOrFinish = read.keepOrFinish
      ? await guarded('whether anything is left to do', () => read.keepOrFinish!(row.id), undefined)
      : undefined;
    const startOverWaits = read.startOverWaits
      ? await guarded('whether it is starting over', () => read.startOverWaits!(row.id), false)
      : false;

    // A drift decision about a new mailbox belongs to no mapping yet, so every
    // mapping claiming it would multiply one decision by however many
    // migrations the tenant has. It rides on the FIRST that reports — the same
    // rule both digest collectors apply, for the same reason — and its own
    // failure rides there too, as a blind spot rather than a zero.
    const first = out.length === 0;
    const pendingDecisions = first ? (decisionsPending ?? 0) : 0;
    if (first && decisionsBlindSpot) blindSpots.push(decisionsBlindSpot);

    out.push(
      summariseQueues(
        { id: row.id, name: row.name },
        {
          deletions,
          moves,
          failures,
          pendingDecisions,
          status: row.status ?? undefined,
          // Not a queue — see this file's header.
          autoApplied: 0,
          sharingOpen: sharing.open,
          sharingNotRead: sharing.notRead,
          graceEnded,
          failing,
          keepOrFinish,
          startOverWaits,
          blindSpots,
        },
      ),
    );
  }

  // Nothing reported, so the decisions have nowhere to ride. They become the
  // organisation's own line rather than vanishing — 0043 T4's rule, now on
  // the screen as well as in the mail.
  const tenant: TenantAttention = {
    ...(decisionsPending ? { pendingDecisions: decisionsPending } : {}),
    ...(decisionsBlindSpot ? { blindSpots: [decisionsBlindSpot] } : {}),
  };
  const organisationWants =
    tenant.pendingDecisions !== undefined || tenant.blindSpots !== undefined;

  return {
    mappings: out,
    finished,
    ...(out.length === 0 && organisationWants ? { tenant } : {}),
  };
}

/**
 * GET /api/attention — every queue, every migration, counted once, plus what
 * is waiting on the organisation itself.
 *
 * `?all=true` keeps the migrations that want nothing, so a screen can say
 * "these four are quiet" rather than implying they do not exist. The default
 * is the digest's rule: only what wants a person. It filters MAPPINGS only —
 * `tenant` is never filtered, because it is already the answer to "is anything
 * waiting that belongs to no migration", and dropping it under one query
 * parameter would reopen the hole this route exists to close.
 */
router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' });
      return;
    }
    const includeQuiet = req.query['all'] === 'true';

    const attention = await withTenantDb(tenantId, getSharedPool(), async (db) => {
      const ledger = new PgLedger(db);
      const decisions = new PgDecisionStore(db);
      const tenant = asTenantId(tenantId);

      const rows = await db
        .select({
          id: schema.mailboxMapping.id,
          name: schema.mailboxMapping.name,
          status: schema.mailboxMapping.status,
        })
        .from(schema.mailboxMapping)
        .where(eq(schema.mailboxMapping.tenantId, tenantId));

      // One read for every migration, on the first that asks.
      let questions: Promise<ReadonlyMap<string, KeepOrFinishQuestion>> | undefined;
      const readQuestions = async (): Promise<ReadonlyMap<string, KeepOrFinishQuestion>> =>
        new Map(
          (await readKeepOrFinish(db, tenantId, new Date())).map((one) => [
            one.mappingId,
            {
              why: one.why,
              since: one.since.toISOString(),
              ...(one.plan === null ? {} : { plan: one.plan.id }),
              ...(one.stopsFrom === undefined ? {} : { stopsFrom: one.stopsFrom.toISOString().slice(0, 10) }),
            },
          ]),
        );

      return collectTenantAttention(rows, {
        deletions: (id) => ledger.listDeletions(tenant, asMappingId(id)),
        moves: (id) => ledger.listMoves(tenant, asMappingId(id)),
        failures: (id) => ledger.listFailures(tenant, asMappingId(id)),
        sharing: (id) => readSharingCount(ledger, tenant, asMappingId(id)),
        graceEnded: async (id) => (await readGraceEndedWithoutAChoice(db, tenantId, id)).map((g) => g.domain),
        failing: async (id) => (await readFailingUntilSomebodyActs(db, tenantId, id)).map((f) => f.domain),
        keepOrFinish: async (id) => (await (questions ??= readQuestions())).get(id),
        startOverWaits: async (id) => (await startingOverStep(db, tenantId, id)) === 'counted',
        pendingDecisions: async () =>
          (await decisions.list(tenant, { status: 'pending' })).length,
      });
    });

    const mappings = [...attention.mappings, ...attention.finished];
    res.json({
      mappings: includeQuiet ? mappings : mappings.filter(standsUnderNeedsYou),
      ...(attention.tenant ? { tenant: attention.tenant } : {}),
    });
  } catch (error) {
    serverFault(res, 'attention_failed', 'reading what is waiting', error);
  }
});

export default router;
