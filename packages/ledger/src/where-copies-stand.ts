// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE A MIGRATION'S COPIES STAND IN THE NEW ACCOUNT (0058 T19, 2026-12-31).
 *
 * A row is found by its item's key, which for a file is its path. To Cirrux Drive *photos/plan.txt* and
 * *Photos/plan.txt* are one file, so a pass that finds something in the place of a file has to know
 * whether it is a copy of its own, made under another name. The id that the new account gave it says
 * so. The sync asks it and so does the check, so it is written once.
 */

import { and, eq, not, notInArray, sql } from 'drizzle-orm';
import type { DiscoveryDomain, MappingId, TenantId } from '@openmig/shared';
import type { PgDatabase } from './db-types.ts';
import { item } from './schema-pg.ts';
import { ITS_NAME_IS_TAKEN } from './a-taken-name.ts';

/** Each copy's id in the new account, with the key of its row (`Ledger.whereCopiesStand`). */
export async function whereCopiesStand(
  db: PgDatabase,
  tenantId: TenantId,
  mappingId: MappingId,
  domain: DiscoveryDomain,
): Promise<ReadonlyArray<{ readonly targetId: string; readonly naturalKeyHash: string }>> {
  const targetId = sql<string>`${item.targetRef}->>'id'`;
  return db
    .select({ targetId, naturalKeyHash: item.naturalKeyHash })
    .from(item)
    .where(
      and(
        eq(item.tenantId, tenantId),
        eq(item.mappingId, mappingId),
        eq(item.domain, domain),
        // Left behind or closed: no copy was made. Tombstoned: it was removed, and the id is of what was there.
        // A `failed` row that has an id could not be written over the last time, and its copy is there.
        notInArray(item.status, ['left_behind', 'tombstoned', 'superseded']),
        sql`coalesce(${targetId}, '') <> ''`,
        // What stands there is another file, and no copy of this one.
        not(ITS_NAME_IS_TAKEN),
      ),
    );
}
