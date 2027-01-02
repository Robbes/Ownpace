// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHILE A MIGRATION STARTS OVER, NO OTHER DOOR CHANGES IT OR STARTS WORK ON IT (workplan 0190 T6).
 *
 * Its copies are being counted or removed. A pass would put back what goes, a check would call it missing, and a change would be about what is not
 * there a moment later. So every such door answers 409 `starting_over`, with the sentence that says where *Stop* is.
 *
 * ONE HANDLER, BETWEEN SIGN-IN AND THE DOOR'S OWN. It asks before the body is read and before anything is written. Which doors have it is held
 * by `a-migration-that-starts-over-at-every-door.unit.test.ts`. That walks the routers, so a door that is added later has it, or is written
 * down there with the reason why not.
 *
 * The press that comes first and the order that comes second is the ledger's to settle: see `nothing-runs-while-it-starts-over.ts` there.
 *
 * AND WHILE ANOTHER MIGRATION TAKES ITS COPIES OUT of the same new account, what would write there says so too: *Sync now*, and sharing something again
 * (`refusedAsAnotherStartsOver`, `refusedToShareAsAnotherStartsOver`). Nothing else is refused for it. What is decided about this migration
 * holds, and its pass comes later.
 */

import type { NextFunction, Response } from 'express';
import type { Pool } from 'pg';
import { anotherTakesOut, isStartingOver, type LedgerDriver } from '@openmig/ledger';
import { ANOTHER_STARTS_OVER, ANOTHER_STARTS_OVER_NOTHING_SHARED, START_OVER_STANDS } from '@openmig/shared';
import { getDbPool, withTenantDb } from '../../middleware/auth.ts';
import { serverFault } from '../../server-fault.ts';
import type { Answerable, AuthenticatedRequest } from '../../types/api.ts';
import { writeRefusal } from '../../write-refusal.ts';

let _pool: ReturnType<typeof getDbPool> | undefined;

/** Answers 409 and true while this migration starts over. For what starts a pass without a door of its own. */
export async function refusedAsStartingOver(res: Answerable, tenantId: string, mappingId: string, source: Pool | LedgerDriver): Promise<boolean> {
  if (!(await withTenantDb(tenantId, source, (db) => isStartingOver(db, tenantId, mappingId)))) return false;
  writeRefusal(res, 409, START_OVER_STANDS);
  return true;
}

const refusing =
  (because: typeof ANOTHER_STARTS_OVER | typeof ANOTHER_STARTS_OVER_NOTHING_SHARED) =>
  async (res: Answerable, tenantId: string, mappingId: string, source: Pool | LedgerDriver): Promise<boolean> => {
    if (!(await withTenantDb(tenantId, source, (db) => anotherTakesOut(db, tenantId, mappingId)))) return false;
    writeRefusal(res, 409, because);
    return true;
  };
/** Answers 409 and true while another migration takes its copies out of the same new account. For what has a pass run. */
export const refusedAsAnotherStartsOver = refusing(ANOTHER_STARTS_OVER);
/** The same, for what shares something there. */
export const refusedToShareAsAnotherStartsOver = refusing(ANOTHER_STARTS_OVER_NOTHING_SHARED);

/** For `router.post('/:mappingId/…', authenticate, notWhileItStartsOver, …)`. What is not there, or not theirs, goes on to the door, which says so. */
export async function notWhileItStartsOver(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const { tenantId, params } = req;
  const mappingId = params.mappingId;
  if (!tenantId || typeof mappingId !== 'string') return next();
  try {
    if (await refusedAsStartingOver(res, tenantId, mappingId, (_pool ??= getDbPool()))) return;
  } catch (error) {
    return serverFault(res, 'starting_over_unread', 'reading whether this migration is starting over', error);
  }
  next();
}
