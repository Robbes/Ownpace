// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * NO OTHER JOB BESIDE AN ORDER TO START OVER (workplan 0190 T5). The doors refuse a press while one stands. A job that was queued before the
 * press, and a part of one that goes on by itself, comes here past every door. So each job that changes the new account, or concludes
 * something about a migration, asks first:
 *
 *  - `run-apply-deletion`, `run-apply-relocation`: would remove a copy beside the removal. Refused, on its receipt;
 *  - `run-confirmation`: would say of a copy that it is there, or missing. It starts no part, and asks for no next one;
 *  - `run-verification`, `run-cutover`: would say that the new account is complete. They ask again before they write that, for an order can
 *    begin, and even end, while they read (`orderSince`);
 *  - `run-rollback`: would have the migration run again.
 *
 * And these do not ask, for they only read the old account, or one organisation's list, and say nothing of a copy: `run-discovery`,
 * `run-correspondent-scan`, `managed-drift-detect`, `managed-group-discovery`. No job shares anything: sharing is done by the API at a press.
 */

import type { Pool } from 'pg';
import { PgCursorStore, withTenant, type LedgerDriver } from '@openmig/ledger';
import { startOverOrdered, startOverStands, type MappingId, type TenantId } from '@openmig/shared';

/** The order of this migration as it is now: whether it stands, and which one it is. */
export async function orderNow(pool: Pool | LedgerDriver, tenantId: string, mappingId: string): Promise<{ readonly stands: boolean; readonly at?: string }> {
  return withTenant(pool, tenantId, async (db) => {
    const of = { cursors: new PgCursorStore(db), tenantId: tenantId as TenantId, mappingId: mappingId as MappingId };
    const at = (await startOverOrdered(of))?.at;
    return { stands: await startOverStands(of), ...(at !== undefined ? { at } : {}) };
  });
}

/**
 * For a job that reads for a while and then concludes: asked as it begins, and answers a question to ask before it writes. True where an order
 * stands, and where one came in between, though it has ended by then: what was read is of an account that has been emptied since.
 */
export async function orderSince(pool: Pool | LedgerDriver, tenantId: string, mappingId: string): Promise<() => Promise<boolean>> {
  const { at } = await orderNow(pool, tenantId, mappingId);
  return async () => {
    const now = await orderNow(pool, tenantId, mappingId);
    return now.stands || now.at !== at;
  };
}
