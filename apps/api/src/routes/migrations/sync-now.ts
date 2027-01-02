// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * *Sync now*'s gates and its one enqueue, shared by `POST /:mappingId/sync`
 * and the machine's press for live's pass check (`scripts/live-pass.ts`;
 * workplan 0132 T9). A stored rotation presses it too, for each migration
 * that was failing on the connection it repaired (`carryOnAfterRotation` in
 * `routes/connections.ts`, 2026-11-15), and answers each refusal as data. So
 * does a stored grant, for each running migration it reaches
 * (`start-when-granted.ts`, 2026-12-23), and logs the refusal.
 *
 * Moved unchanged from the route, so a pass the machine starts is started
 * exactly as the button starts one: the migration read under row security, a
 * closed organisation, a paused migration, a withdrawn grant, Free's pace, then
 * the close and the hold again in `enqueueUnlessHeld`, right before the one
 * enqueue, on the migration's own partition.
 *
 * The visit is not here. A visit is a person checking (`visits.ts`): the route
 * records one after the press, and the machine's press records none.
 */

import type { Pool } from 'pg';
import { and, eq } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { grantWithdrawnRefusal, messagePair } from '@openmig/shared';
import { withTenantDb } from '../../middleware/auth.ts';
import { refusedAsClosed } from '../../closed-organisation.ts';
import { enqueueUnlessHeld, type Enqueue } from '../../enqueue-unless-held.ts';
import { freePaceRefusal } from './free-pace.ts';
import { writeRefusal } from '../../write-refusal.ts';
import { NO_SUCH_MIGRATION } from './not-found-by-id.ts';
import { refusedAsAnotherStartsOver, refusedAsStartingOver } from './not-while-it-starts-over.ts';
import { resolveSyncJob } from './job-resolution.ts';
import type { Answerable } from '../../types/api.ts';

/** What a press may ask of the pass, as the route's schema reads it. */
export interface SyncNowBody {
  readonly type?: 'full' | 'delta';
  /** The final pass before the switch, which Free's pace does not hold back. */
  readonly final?: boolean;
  readonly forceFullScan?: boolean | readonly string[];
  /** A person pressed it, so drafts go along that a pass by itself would leave to rest (0092 T19). */
  readonly draftsToo?: boolean;
}

/**
 * What stops a press that has a pass run, before the hold: a migration that is
 * not there, a closed organisation, a paused migration, a withdrawn grant.
 * False once that refusal has been written to `res`.
 */
export async function mayRunAPass(res: Answerable, tenantId: string, mappingId: string, pool: Pool | LedgerDriver): Promise<boolean> {
  // Verify mapping exists and belongs to tenant (RLS enforced via withTenantDb)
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
    return false;
  }

  // A closed organisation first (0085 T2): the paused and withdrawn
  // sentences below would send the owner to a press that is refused too.
  // `enqueueUnlessHeld` reads the close again; the other doors that
  // enqueue rely on that read alone.
  if (await refusedAsClosed(res, tenantId, pool)) return false;

  // While it starts over it is paused too, and that is the one to say: *Start* is refused as well (workplan 0190 T6).
  if (await refusedAsStartingOver(res, tenantId, mappingId, pool)) return false;

  // 0013 T5: a paused (draft) mapping must not sync until the owner green-lights it
  // via POST …/start. Refuse rather than silently kicking off a pass.
  if (mappings[0]?.status === 'paused') {
    writeRefusal(res, 409, {
      error: 'paused',
      message: 'This migration is paused. Choose Review and start first.',
      messageNl: 'Deze migratie is gepauzeerd. Kies eerst Controleer en start.',
    });
    return false;
  }
  // A grant the person took back (0108 T8 (c)): nothing reads their account
  // until they grant it again, so a pass enqueued now would only be refused
  // by the builder. Said here, where the owner pressed the button.
  const withdrawnAt = mappings[0]?.grantWithdrawnAt;
  if (withdrawnAt) {
    writeRefusal(res, 409, { error: 'grant_withdrawn', ...messagePair(grantWithdrawnRefusal(withdrawnAt)) });
    return false;
  }
  return true;
}

/**
 * The one enqueue of a pass: the real job on pg-boss, with an id-only,
 * tenant-scoped payload. For a migration that was read as this organisation's.
 */
export async function enqueueAPass(enqueue: Enqueue, tenantId: string, mappingId: string, body: SyncNowBody) {
  const { taskId, payload } = resolveSyncJob(tenantId, mappingId, body);
  const run = await enqueue(taskId, payload, {
    // One running pass per mapping: the partition run-delta-sync's queue
    // relies on, and the one the sync tick and /start set. Without it this
    // run lands on the base `delta-sync` queue (limit 1, shared by every
    // tenant) and does not wait for the mapping's scheduled pass.
    concurrencyKey: mappingId,
    tags: [`tenant:${tenantId}`, `mapping:${mappingId}`],
  });
  return { run, taskId };
}

/**
 * Press *Sync now*: the run enqueued and its task, or null once a refusal has
 * been written to `res`, in the one shape (workplan 0182 T3):
 * `migration_not_found`, `paused`, `grant_withdrawn` (`mayRunAPass`),
 * `another_starts_over` and `free_pace` here, and the close's and the hold's own.
 */
export async function pressSyncNow(
  res: Answerable,
  tenantId: string,
  mappingId: string,
  body: SyncNowBody,
  pool: Pool | LedgerDriver,
): Promise<{ readonly run: Awaited<ReturnType<Enqueue>>; readonly taskId: 'run-delta-sync' } | null> {
  if (!(await mayRunAPass(res, tenantId, mappingId, pool))) return null;

  // While another migration takes its copies out of the same new account no
  // pass begins (0190). Said here, or the press would be taken and do nothing.
  if (await refusedAsAnotherStartsOver(res, tenantId, mappingId, pool)) return null;

  // Free's pace holds for a press too (workplan 0157 T2): one pass a day,
  // so a press inside the day is refused with the time of the next one.
  // Never the final pass before the switch, nor in the alpha (`free-pace.ts`).
  if (!body.final) {
    const pace = await freePaceRefusal(tenantId, mappingId, pool);
    if (pace) {
      writeRefusal(res, 409, { error: pace.error, message: pace.message }, { nextPassAt: pace.nextPassAt });
      return null;
    }
  }

  // An operator hold stops this press as it stops the tick (0132 T6 (b)).
  const enqueue = await enqueueUnlessHeld(res, tenantId, pool);
  if (!enqueue) return null;

  return enqueueAPass(enqueue, tenantId, mappingId, body);
}
