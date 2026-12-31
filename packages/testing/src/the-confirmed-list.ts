// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THE CONFIRMED LIST SAYS, for a test at real servers (0117 T2, 2026-12-31).
 *
 * The list is what somebody reads before they delete the originals. It was asked of a real server for tasks
 * alone, by the nightly run on the managed stack, and it called copies missing that were there: it looked for
 * each by a name that the server does not list it by. Here everything is read back as both editions do it, from
 * the account that the test copied into, and what the list then says is counted per data type.
 */

import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { DiscoveryDomain, MappingId, TenantId } from '../../shared/src/index.ts';
import { ConfirmationStore } from '../../ledger/src/confirmation-store.ts';
import { withTenant } from '../../ledger/src/db.ts';
import { runConfirmationOver } from '../../orchestration/src/run-confirmation-pass.ts';

/** How many copies the list calls what, per data type: `{ file: { verified: 9 } }`. */
export type SaidOfCopies = Partial<Record<DiscoveryDomain, Record<string, number>>>;

export async function confirmedList(args: {
  readonly pool: Pool;
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  /** The new account's end of each data type that is read back. Each stays the caller's to close. */
  readonly targets: Partial<Record<DiscoveryDomain, unknown>>;
}): Promise<SaidOfCopies> {
  const { pool, tenantId, mappingId, targets } = args;
  const wanted = Object.keys(targets) as DiscoveryDomain[];
  await runConfirmationOver({
    source: pool,
    tenantId,
    mappingId,
    wanted,
    open: (domain) => Promise.resolve({ target: targets[domain], close: () => Promise.resolve() }),
    readBackId: randomUUID(),
    // One part, with all the time it wants.
    deadline: Number.POSITIVE_INFINITY,
    carryOn: () => Promise.reject(new Error('a read-back in a test runs out of no time')),
  });
  const rows = await withTenant(pool, tenantId, (db) => new ConfirmationStore(db).rowsFor({ tenantId, mappingId }));
  const said: SaidOfCopies = {};
  for (const { domain, state } of rows) {
    if (!wanted.includes(domain)) continue;
    const ofIt = (said[domain] ??= {});
    ofIt[state] = (ofIt[state] ?? 0) + 1;
  }
  return said;
}
