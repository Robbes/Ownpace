// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT WAITS ITS TURN (2026-12-23).
 *
 * The sync tick starts no more passes than the machine was sized for, and one
 * organisation has no more than its share of them at once (workplan 0143 T1).
 * A migration past that is due and waits for a later tick, by itself. Only the
 * tick's log said so, so a person who had pressed *Start* saw a migration that
 * did not move and no reason. `GET /api/migrations/progress` marks it now, and
 * the list and its own page say it.
 *
 * What the tick held is read off the runner (`heldByTheLastTick`), and is up
 * to a minute old. So the ledger is asked besides, about the held ones only: a
 * migration whose pass has begun since, or that was paused or finished since,
 * does not wait. Only the asking organisation's own ids leave here, and never
 * how many others wait.
 */

import type { Pool } from 'pg';
import { and, eq, inArray, notExists, notInArray, sql } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import { BILLABLE_RUN_KINDS } from '@openmig/managed';
import { withTenantDb } from '../../middleware/auth.ts';
import { heldByTheLastTick } from '../../job-runner.ts';

/** Which of these migrations of one organisation wait for a later tick. */
export async function whichWaitTheirTurn(
  tenantId: string,
  mappingIds: readonly string[],
  pool: Pool,
): Promise<ReadonlySet<string>> {
  const heldThen = await heldByTheLastTick();
  const held = mappingIds.filter((id) => heldThen.has(id));
  if (held.length === 0) return new Set();
  return withTenantDb(tenantId, pool, async (db) => {
    const { mailboxMapping: mapping, run } = schema;
    const rows = await db
      .select({ id: mapping.id })
      .from(mapping)
      .where(
        and(
          eq(mapping.tenantId, tenantId),
          inArray(mapping.id, held),
          notInArray(mapping.status, ['paused', 'done']),
          notExists(
            db
              .select({ one: sql`1` })
              .from(run)
              .where(
                and(
                  eq(run.tenantId, tenantId),
                  eq(run.mappingId, mapping.id),
                  eq(run.status, 'running'),
                  inArray(run.kind, [...BILLABLE_RUN_KINDS]),
                ),
              ),
          ),
        ),
      );
    return new Set(rows.map((r) => r.id));
  });
}
