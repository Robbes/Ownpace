// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A MIGRATION'S DATA TYPES, AS ITS FIRST COPY READS THEM (workplan 0154 T7).
 *
 * The facts `firstCopyOf` (shared) decides on, for both editions: each data
 * type in the migration's scope, with its phase (its path's state, or the
 * migration's status where it has no path, as `readPathPhases` falls back),
 * whether its owner stopped it, and whether a pass over it reached the end
 * (`completed_at`); and whether the migration copies only the last 90 days,
 * from the setting both editions keep in the row's override (workplan 0170
 * §5.1). One statement by unique keys, at most five rows, and none of the
 * counts the status read takes over the item table: those are
 * `readFirstCopyCounts`', for the one mail that says them.
 */
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import {
  copiesOnlyRecent,
  type DiscoveryDomain,
  type FirstCopyCounts,
  type FirstCopyFacts,
} from '@openmig/shared';
import * as schemaPg from './schema-pg.ts';
import { IS_MISSED_FOR_ITS_NAME } from './a-taken-name.ts';
import { IS_LEFT_BEHIND } from './left-behind.ts';
import type { PgDatabase } from './db-types.ts';
import { SYNCED_STATUSES } from './migration-status-store.ts';

/**
 * WHEN A DATA TYPE'S FIRST COPY FINISHED, as SQL on a `migration_status ms`
 * (2026-12-30). NULL while it has not.
 *
 * For whoever counts days in step: the managed tick's automatic cadence and the
 * morning mail that says a step of it (workplan 0157 T7). Both read
 * `completed_at`, which every pass that gets through writes again, so no day
 * was ever counted. That column stays the last sync, and is right for a yes or
 * no: it is there once a first copy is done.
 *
 * One expression for every such reader, because the column behind it is young:
 * a row from before migration 0081 has only the end of its last pass, and a
 * first copy an older build opened again has no end and still an old moment.
 */
export const FIRST_COPY_FINISHED_AT =
  'CASE WHEN ms.completed_at IS NULL THEN NULL ELSE COALESCE(ms.first_completed_at, ms.completed_at) END';

export async function readFirstCopyFacts(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
): Promise<FirstCopyFacts> {
  const s = schemaPg.scopeSelection;
  const p = schemaPg.pathLifecycle;
  const ms = schemaPg.migrationStatus;
  const rows = await db
    .select({
      domain: s.domain,
      pathState: p.state,
      stoppedAt: p.stoppedAt,
      completedAt: ms.completedAt,
      status: schemaPg.mailboxMapping.status,
      override: schemaPg.mailboxMapping.sourceConfigOverride,
    })
    .from(s)
    .innerJoin(schemaPg.mailboxMapping, eq(schemaPg.mailboxMapping.id, s.mappingId))
    .leftJoin(p, and(eq(p.tenantId, s.tenantId), eq(p.mappingId, s.mappingId), eq(p.domain, s.domain)))
    .leftJoin(ms, and(eq(ms.tenantId, s.tenantId), eq(ms.mappingId, s.mappingId), eq(ms.domain, s.domain)))
    .where(and(eq(s.tenantId, tenantId), eq(s.mappingId, mappingId), eq(s.included, true)));
  return {
    dataTypes: rows.map((r) => ({
      domain: r.domain as DiscoveryDomain,
      phase: r.pathState ?? r.status,
      stopped: r.stoppedAt !== null,
      completed: r.completedAt !== null,
    })),
    recentOnly: copiesOnlyRecent(rows[0]?.override),
  };
}

/** What a first copy could not copy: still tried or waiting for a decision, or left behind by one. */
const WAS_NOT_COPIED = or(eq(schemaPg.item.status, 'failed'), IS_LEFT_BEHIND);

/**
 * What one migration's copy came to, per data type, for the first-copy mail
 * (2026-12-23): `arrived` as the status page counts it, what was left as it
 * was, and what was not copied, a decision to leave it included and a file
 * whose name another file has (0058 T23). One read
 * over the item table, taken once, by the pass that won the claim.
 */
export async function readFirstCopyCounts(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
): Promise<Partial<Record<DiscoveryDomain, FirstCopyCounts>>> {
  const i = schemaPg.item;
  const rows = await db
    .select({
      domain: i.domain,
      arrived: sql`count(*) FILTER (WHERE ${inArray(i.status, [...SYNCED_STATUSES])})`.mapWith(Number),
      leftAsIs: sql`count(*) FILTER (WHERE ${i.status} = 'adopted' AND NOT (${IS_MISSED_FOR_ITS_NAME}))`.mapWith(Number),
      notCopied: sql`count(*) FILTER (WHERE ${WAS_NOT_COPIED} OR ${IS_MISSED_FOR_ITS_NAME})`.mapWith(Number),
    })
    .from(i)
    .where(and(eq(i.tenantId, tenantId), eq(i.mappingId, mappingId)))
    .groupBy(i.domain);
  return Object.fromEntries(rows.map(({ domain, ...counts }) => [domain, counts]));
}
