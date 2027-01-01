// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT WAITED FOR ROOM IN THE NEW ACCOUNT GOES ALONG ONCE THERE IS SOME
 * (2026-12-30; workplan 0110).
 *
 * An item that does not fit is tried on five passes, and then waits for
 * somebody to decide about it. That is right for the film that does not fit
 * where a letter still does. It is not right for what came in while the whole
 * account was full. Somebody made room there, the next letter was copied, and
 * the letters before it waited on for a press on *Try again*.
 *
 * So the first pass that writes something after a pass that found no room at
 * all gives them their tries back. It does what that press does: the tries, and
 * the cursors, since an item that waits for a decision does not hold back its
 * folder's, and a pass would not list it again. That costs one full listing,
 * once (ADR-0020).
 *
 * ONLY AFTER A PASS THAT ENDED AS FULL (`runDomainSync`, whose failure the data
 * type's row keeps until a pass gets through), so this is asked before the
 * caller clears that. A pass in which a letter fits and a film does not never
 * ends so. Otherwise every letter would give the film five tries more.
 */

import { and, eq, gte, isNotNull, or, sql } from 'drizzle-orm';
import { MAX_ITEM_ATTEMPTS, type DiscoveryDomain, type MappingId, type TenantId } from '@openmig/shared';
import { PgCursorStore } from './cursor-store.ts';
import type { PgDatabase } from './db.ts';
import { PgLedger } from './ledger.ts';
import * as schemaPg from './schema-pg.ts';

/** How many items that waited for a decision are tried again; none when there was nothing to let in. */
export async function letInWhatWaitedForRoom(
  db: PgDatabase,
  tenantId: TenantId,
  mappingId: MappingId,
  domain: DiscoveryDomain,
  /** What the pass that just ended wrote: items made, and copies changed. */
  written: number,
): Promise<number> {
  if (written === 0) return 0;
  const { item, migrationStatus } = schemaPg;
  const [before] = await db
    .select({ failedOn: migrationStatus.lastErrorCategory })
    .from(migrationStatus)
    .where(
      and(
        eq(migrationStatus.tenantId, tenantId),
        eq(migrationStatus.mappingId, mappingId),
        eq(migrationStatus.domain, domain),
      ),
    );
  if (before?.failedOn !== 'target_full') return 0;
  const [waits] = await db
    .select({ items: sql<number>`count(*)::int` })
    .from(item)
    .where(
      and(
        eq(item.tenantId, tenantId),
        eq(item.mappingId, mappingId),
        eq(item.domain, domain),
        eq(item.status, 'failed'),
        eq(item.lastErrorCategory, 'target_full'),
        or(gte(item.attemptCount, MAX_ITEM_ATTEMPTS), isNotNull(item.parkedAt)),
      ),
    );
  const items = Number(waits?.items ?? 0);
  if (items === 0) return 0;
  await new PgLedger(db).resolveFailureGroup(tenantId, mappingId, 'retry', { domain, category: 'target_full' });
  await new PgCursorStore(db).startOver(tenantId, mappingId);
  return items;
}
