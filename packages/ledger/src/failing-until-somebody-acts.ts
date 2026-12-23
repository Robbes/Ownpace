// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH DATA TYPES OF A MIGRATION FAILED UNTIL SOMEBODY ACTS (2026-12-23).
 *
 * The one reader behind the digest of both editions, *Needs you* and a person's
 * card, so none of them counts a stopped migration differently from another. A
 * data type is one when:
 *
 * - **its last pass failed**: its status row says `failed`. A row a pass is
 *   working on keeps the failure before it (`markInProgress`), and so does one
 *   whose pass stopped at its deadline, so a category alone says nothing;
 * - **for a cause only a person can end** (`onlyAPersonEnds`), as the pass that
 *   failed recorded it;
 * - **and its passes still run**, asked of the reader every gate asks: not
 *   paused, finished or past its cutover, not stopped by its owner, and with
 *   the person's permission still given. What nobody expects a pass of waits
 *   for nobody.
 */

import { and, eq } from 'drizzle-orm';
import {
  DISCOVERY_DOMAINS,
  isFailureCategory,
  isFailureSide,
  onlyAPersonEnds,
  pathRunsNow,
  type DiscoveryDomain,
  type FailureCategory,
  type FailureSide,
} from '@openmig/shared';
import * as schemaPg from './schema-pg.ts';
import type { PgDatabase } from './db-types.ts';
import { readPathPhases } from './path-phases.ts';

/** One data type whose last pass failed for a cause only a person can end. */
export interface FailingUntilSomebodyActs {
  readonly domain: DiscoveryDomain;
  readonly category: FailureCategory;
  /** Which side the pass placed it on, when it could tell. */
  readonly side?: FailureSide;
}

/** Read in the caller's tenant transaction, in the product's order; empty for a migration that is gone. */
export async function readFailingUntilSomebodyActs(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
): Promise<FailingUntilSomebodyActs[]> {
  const { migrationStatus, scopeSelection } = schemaPg;
  const rows = await db
    .select({ domain: migrationStatus.domain, category: migrationStatus.lastErrorCategory, side: migrationStatus.failedSide })
    .from(migrationStatus)
    .innerJoin(
      scopeSelection,
      and(
        eq(scopeSelection.tenantId, migrationStatus.tenantId),
        eq(scopeSelection.mappingId, migrationStatus.mappingId),
        eq(scopeSelection.domain, migrationStatus.domain),
        eq(scopeSelection.included, true),
      ),
    )
    .where(
      and(
        eq(migrationStatus.tenantId, tenantId),
        eq(migrationStatus.mappingId, mappingId),
        eq(migrationStatus.state, 'failed'),
      ),
    );
  // Asked only of a migration on which something failed: the usual answer costs one read.
  if (rows.length === 0) return [];
  const phases = await readPathPhases(db, tenantId, mappingId);
  if (phases === null || !phases.anyRuns || phases.grantWithdrawnAt !== null) return [];
  return DISCOVERY_DOMAINS.flatMap((domain): FailingUntilSomebodyActs[] => {
    const row = rows.find((r) => r.domain === domain);
    if (row === undefined || !isFailureCategory(row.category) || !onlyAPersonEnds(row.category)) return [];
    if (!pathRunsNow(phases.phaseOf(domain))) return [];
    return [{ domain, category: row.category, ...(isFailureSide(row.side) ? { side: row.side } : {}) }];
  });
}
