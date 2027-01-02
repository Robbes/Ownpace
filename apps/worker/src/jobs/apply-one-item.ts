// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The run both apply jobs share: `run-apply-deletion` (workplan 0017 T4) and
 * `run-apply-relocation` (ADR-0030). The two were the same body, line for
 * line, apart from the core function each calls and the words each logs; they
 * now differ only in those, which each job passes in. Every gate still lives
 * in that core function (`applyDeletion`, `applyRelocation`), which is its own
 * final authority; this module only finds the item's domain, calls it once,
 * and lands the outcome on the receipt the route created.
 *
 * It builds no pool and ends none: each job opens its pools through
 * `openTaskPools` and hands this the tenant pool.
 *
 * A REMOVAL THAT HAPPENED IS NEVER SAID TO HAVE FAILED (2026-12-24). The copy
 * goes first and is written down second (ADR-0024), and our database, or this
 * worker, can stop in between. So the receipt keeps that the removal is sent,
 * right before it is ({@link REMOVAL_SENT}): a database that cannot take that
 * could not take the record either, and then nothing is removed. A next try
 * that finds the mark, this job's or the next press's, knows that a copy which
 * is gone went by our own hand, and writes it down. Until then the receipt
 * stays under way, which is what it is; on the queue's last try it says what
 * happened, and that the next press ends it (`removed_record_pending`).
 */

import { and, desc, eq } from 'drizzle-orm';
import type { Pool } from 'pg';
import type { ApplyDeletionDeps, ApplyDeletionOutcome } from '@openmig/core';
import { withTenant } from '@openmig/ledger';
import * as schemaPg from '@openmig/ledger/schema-pg';
import { DISCOVERY_DOMAINS, START_OVER_STANDS, log, loggableWords } from '@openmig/shared';
import type { MappingId, RemovalKind, TenantId } from '@openmig/shared';
import { buildDomainDepsFromMapping } from '@openmig/orchestration/build-deps-from-mapping';
import { enabledDomains } from '@openmig/orchestration/enabled-domains';
import { orderNow } from './an-order-in-the-way.ts';
import { planeErrorFor, whatTheRowKeeps } from './what-a-run-leaves.ts';

/** What an apply job is queued with: its `ApplyJobSchema`, which each job declares. */
export interface ApplyJobPayload {
  readonly tenantId: string;
  readonly mappingId: string;
  readonly naturalKeyHash: string;
  /** The `apply_receipt` row the API created; this job owns its outcome. */
  readonly receiptId: string;
}

/**
 * How often the queue tries an apply job, the first try included: the catalog's
 * `attempts`, said here so that a job's process loads no pg-boss.
 * `the-catalog-is-the-jobs.unit.test.ts` holds the two equal.
 */
export const APPLY_TRIES = 3;

/**
 * In `code`: its removal was sent, or was about to be, and nothing says how that
 * ended. On a receipt that is under way, or that failed because no later try
 * could ask. No reader is served the code of either.
 */
const REMOVAL_SENT = 'removal_sent';

type ReceiptOutcome =
  /** No kind: an earlier try removed it, and how that went is not on record. */
  | { state: 'applied'; kind?: RemovalKind }
  | { state: 'refused'; code: string; reason: string }
  /** `sentBefore`: an earlier try sent the removal, and this one could not find out how that went. */
  | { state: 'failed'; error: string; sentBefore: boolean };

/** Land the receipt. One place, so the three terminal shapes cannot diverge. */
async function landReceipt(
  pool: Pool,
  tenantId: string,
  receiptId: string,
  outcome: ReceiptOutcome,
): Promise<void> {
  await withTenant(pool, tenantId, async (db) => {
    await db
      .update(schemaPg.applyReceipt)
      .set({
        state: outcome.state,
        finishedAt: new Date(),
        // A receipt's end takes its mark off, but where what the mark says is still not known.
        code: outcome.state === 'refused' ? outcome.code : outcome.state === 'failed' && outcome.sentBefore ? REMOVAL_SENT : null,
        ...(outcome.state === 'applied' && outcome.kind ? { kind: outcome.kind } : {}),
        ...(outcome.state === 'refused' ? { reason: outcome.reason } : {}),
        ...(outcome.state === 'failed' ? { reason: outcome.error } : {}),
      })
      .where(eq(schemaPg.applyReceipt.id, receiptId));
  });
}

/** Keeps on the receipt that its removal is sent. Throws when our database does not take it. */
async function noteThatItIsSent(pool: Pool, tenantId: string, receiptId: string): Promise<void> {
  await withTenant(pool, tenantId, (db) =>
    db.update(schemaPg.applyReceipt).set({ code: REMOVAL_SENT }).where(eq(schemaPg.applyReceipt.id, receiptId)),
  );
}

/**
 * Whether an earlier try sent this very removal and never said how it ended:
 * this job's, or the last one of the press before it. Those are the item's two
 * newest receipts for this question.
 */
async function sentBefore(pool: Pool, payload: ApplyJobPayload, action: ApplyJob['action']): Promise<boolean> {
  const { applyReceipt } = schemaPg;
  const newest = await withTenant(pool, payload.tenantId, (db) =>
    db
      .select({ code: applyReceipt.code })
      .from(applyReceipt)
      .where(
        and(
          eq(applyReceipt.tenantId, payload.tenantId),
          eq(applyReceipt.mappingId, payload.mappingId),
          eq(applyReceipt.naturalKeyHash, payload.naturalKeyHash),
          eq(applyReceipt.action, action),
        ),
      )
      .orderBy(desc(applyReceipt.requestedAt))
      .limit(2),
  );
  return newest.some(({ code }) => code === REMOVAL_SENT || code === 'removed_record_pending');
}

/** The order domains are searched — identical to the appliance's, on purpose. */
const DOMAINS = DISCOVERY_DOMAINS;

/**
 * Branched per literal rather than passing the union through: each overload of
 * `buildDomainDepsFromMapping` accepts exactly one literal, and the union is
 * not itself one of them as far as overload resolution is concerned — the same
 * shape the appliance's `openSyncDomainDeps` documents.
 */
async function openDeps(pool: Pool, tenantId: string, mappingId: string, domain: (typeof DOMAINS)[number]) {
  switch (domain) {
    case 'email': {
      const d = await buildDomainDepsFromMapping(pool, tenantId, mappingId, 'mail');
      return { ledger: d.ledger, target: d.target as unknown, stillTheAuthority: d.stillTheAuthority, close: d.close };
    }
    case 'calendar': {
      const d = await buildDomainDepsFromMapping(pool, tenantId, mappingId, 'calendar');
      return { ledger: d.ledger, target: d.target as unknown, stillTheAuthority: d.stillTheAuthority, close: d.close };
    }
    case 'contact': {
      const d = await buildDomainDepsFromMapping(pool, tenantId, mappingId, 'contact');
      return { ledger: d.ledger, target: d.target as unknown, stillTheAuthority: d.stillTheAuthority, close: d.close };
    }
    case 'file': {
      const d = await buildDomainDepsFromMapping(pool, tenantId, mappingId, 'file');
      return { ledger: d.ledger, target: d.target as unknown, stillTheAuthority: d.stillTheAuthority, close: d.close };
    }
    case 'task': {
      const d = await buildDomainDepsFromMapping(pool, tenantId, mappingId, 'task');
      return { ledger: d.ledger, target: d.target as unknown, stillTheAuthority: d.stillTheAuthority, close: d.close };
    }
  }
}

/** What one apply job brings to the shared run: its name, its core call, its words. */
export interface ApplyJob {
  /** The job's name, as its log lines are tagged: `run-apply-deletion`, `run-apply-relocation`. */
  readonly name: string;
  /** Which question about an item it answers: the `action` of its receipts. */
  readonly action: 'deletion' | 'relocation';
  /** The core function that runs every gate and, if all say yes, removes the copy. */
  readonly apply: (deps: ApplyDeletionDeps, naturalKeyHash: string) => Promise<ApplyDeletionOutcome>;
  /** What the job logs once the copy is removed, after `<mapping>: `. */
  readonly removed: (item: string, kind: RemovalKind) => string;
  /**
   * What the job is doing, as a fault on our side says it on the receipt:
   * `'removing the copy'` (workplan 0182 T6, `whatTheRowKeeps`).
   */
  readonly doing: string;
}

/**
 * One item, one decision, one call: the run of an apply job, on the tenant pool
 * it was handed. `attempt` is the queue's, 1 on the first; without it a run is
 * taken for the last, since nothing says that another follows.
 */
export async function applyOneItem(job: ApplyJob, pool: Pool, payload: ApplyJobPayload, attempt: number = APPLY_TRIES) {
  const { tenantId, mappingId, naturalKeyHash, receiptId } = payload;
  log.info(
    `[${job.name}] ${mappingId}: item ${naturalKeyHash.slice(0, 12)} (receipt ${receiptId})`,
  );

  /** An earlier try sent this removal, and nothing says how that ended. */
  let removalWasSent = false;
  /** The copy is gone, by this try or one before it: from here on nothing may say that removing it failed. */
  let removed = false;
  try {
    removalWasSent = await sentBefore(pool, payload, job.action);

    // Queued before somebody had this migration start over (workplan 0190): what
    // it copied is counted or removed by that, and nothing beside it. Where an
    // earlier try sent this removal already, the receipt keeps that it is not known.
    if ((await orderNow(pool, tenantId, mappingId)).stands) {
      const { error: code, message: reason } = START_OVER_STANDS;
      await landReceipt(
        pool,
        tenantId,
        receiptId,
        removalWasSent ? { state: 'failed', error: reason, sentBefore: true } : { state: 'refused', code, reason },
      );
      log.info(`[${job.name}] ${mappingId}: refused ${naturalKeyHash.slice(0, 12)} (${code})`);
      return { receiptId, applied: false, code };
    }

    // Under a prefix the copy lives at prefix/collection while the ledger
    // records the SOURCE collection — the removal must open the mailbox the
    // copy is actually in. Read FRESH, from the mapping row, at execution
    // time: a queue hop is a window. (Deleting by hand, and a move applied by
    // hand, have no per-mapping switch since alpha.21, ADR-0024 2026-11-25:
    // there is no flag to read.)
    const mappingRows = await withTenant(pool, tenantId, (db) =>
      db
        .select({ prefix: schemaPg.mailboxMapping.targetFolderPrefix })
        .from(schemaPg.mailboxMapping)
        .where(eq(schemaPg.mailboxMapping.id, mappingId)),
    );
    const targetFolderPrefix = mappingRows[0]?.prefix ?? undefined;

    // Only the domains the owner SELECTED are probed. Opening deps for a
    // domain the mapping does not migrate is not a harmless no-op: the
    // domain's deps builder needs that domain's connector config, and on a
    // mapping without it, it throws — the first live run failed exactly
    // there, on the MAIL builder of a DAV-only mapping, before the item's
    // own domain was ever reached (0018 T5, 2026-08-01).
    const enabled = await enabledDomains(pool, tenantId, mappingId);

    let outcome: ApplyDeletionOutcome | undefined;
    for (const domain of DOMAINS) {
      if (!enabled.has(domain)) continue;
      const deps = await openDeps(pool, tenantId, mappingId, domain);
      try {
        const row = await deps.ledger.find(
          tenantId as TenantId,
          mappingId as MappingId,
          domain,
          naturalKeyHash,
        );
        // Not this domain's item — move on without touching anything or
        // reporting a reason that would only make sense for the wrong domain.
        if (!row) continue;

        outcome = await job.apply(
          {
            tenantId: tenantId as TenantId,
            mappingId: mappingId as MappingId,
            domain,
            ledger: deps.ledger,
            target: deps.target,
            // The data type's phase, asked at the removal through the
            // question the deps builder made from `readPathPhases`, read
            // fresh: a cutover executed since the press wins, and after it
            // nothing is removed (`after_cutover`, 2026-10-05).
            stillTheAuthority: deps.stillTheAuthority,
            removalWasSent,
            beforeTheRemoval: () => noteThatItIsSent(pool, tenantId, receiptId),
            ...(targetFolderPrefix ? { targetFolderPrefix } : {}),
          },
          naturalKeyHash,
        );
        break;
      } finally {
        await deps.close();
      }
    }

    if (!outcome) {
      outcome = {
        ok: false,
        code: 'not_found',
        reason:
          "No migrated item under that natural key in any of this mapping's enabled domains.",
      };
    }

    if (outcome.ok) {
      removed = true;
      await landReceipt(pool, tenantId, receiptId, { state: 'applied', kind: outcome.kind });
      log.info(`[${job.name}] ${mappingId}: ${job.removed(naturalKeyHash.slice(0, 12), outcome.kind)}`);
      return { receiptId, applied: true, kind: outcome.kind };
    }

    // An earlier try removed it and wrote that on the item, and stopped before
    // it said so here.
    if (outcome.code === 'already_applied' && removalWasSent) {
      removed = true;
      await landReceipt(pool, tenantId, receiptId, { state: 'applied' });
      log.info(`[${job.name}] ${mappingId}: ${naturalKeyHash.slice(0, 12)} was removed and recorded by an earlier try`);
      return { receiptId, applied: true };
    }

    // Removed, and our own record is still to be written: the queue's next try
    // writes it, and the receipt stays under way until then.
    if (outcome.code === 'removed_record_pending' && attempt < APPLY_TRIES) {
      removed = true;
      throw outcome.unwritten;
    }

    await landReceipt(pool, tenantId, receiptId, {
      state: 'refused',
      code: outcome.code,
      reason: outcome.reason,
    });
    log.info(
      `[${job.name}] ${mappingId}: refused ${naturalKeyHash.slice(0, 12)} (${outcome.code})`,
    );
    return { receiptId, applied: false, code: outcome.code };
  } catch (err) {
    // The receipt keeps a refusal's words as before (a target's, which the
    // API's failure rule reads), and a fault of ours as our sentence with a
    // reference: the one the log line, the operator's event and the run's
    // own error carry (workplan 0182 T6).
    const where = { task: job.name, tenantId, mappingId };
    // Nothing is said to have failed that happened, or that an earlier try may
    // have done: the receipt stays under way, for the queue's next try.
    if (removed || (removalWasSent && attempt < APPLY_TRIES)) {
      log.error(
        `[${job.name}] ${mappingId}: ${naturalKeyHash.slice(0, 12)} ` +
          (removed ? 'is gone from the new account' : 'was sent to be removed by an earlier try, and this one could not ask') +
          ', and our own record is not complete. The receipt stays under way, for the next try to end.',
      );
      throw await planeErrorFor(err, where);
    }
    const kept = await whatTheRowKeeps(err, where, job.doing);
    log.error(
      kept.recorded
        ? `[${job.name}] ${mappingId}: job failed on our side (reference ${kept.recorded.reference})`
        : `[${job.name}] ${mappingId}: job failed: ${loggableWords(err)}`,
    );
    await landReceipt(pool, tenantId, receiptId, { state: 'failed', error: kept.text, sentBefore: removalWasSent });
    throw kept.recorded ? await planeErrorFor(err, where, kept.recorded) : err;
  }
}
