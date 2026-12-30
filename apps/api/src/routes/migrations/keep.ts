// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * *Keep* (terms §8, *you answer in one click*; workplan 0189 T21; the owner,
 * 2026-12-30). Nothing is left to do in a migration that still holds its place,
 * and its owner is asked whether to keep it or finish it. Finishing has a page
 * of its own, with its steps. This takes the other answer.
 *
 * WHAT IT WRITES is one line on the organisation's audit log, under who pressed
 * it, and only while the question stands (`keepMigration` in
 * `@openmig/managed`): a second press, or one from a page opened before
 * somebody else answered, writes nothing and gets the same day.
 *
 * AN OWNER'S OR AN ADMIN'S, as an order is: where the month costs something the
 * answer also confirms that the migration counts for the plan, for twelve
 * months (terms §8, the second commitment). They are the two roles there are
 * (managed 0078).
 */

import type { Response } from 'express';
import { keepMigration } from '@openmig/managed';
import { getDbPool, withTenantDb } from '../../middleware/auth.ts';
import { serverFault } from '../../server-fault.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import { writeRefusal } from '../../write-refusal.ts';
import { NO_SUCH_MIGRATION } from './not-found-by-id.ts';

/** `POST /api/migrations/:mappingId/kept`. */
export function keepRoute(pool: () => ReturnType<typeof getDbPool>) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { mappingId } = req.params;
      const { tenantId } = req;
      if (!mappingId || Array.isArray(mappingId)) {
        return void writeRefusal(res, 400, { error: 'mapping_id_required', message: 'mappingId is required.' });
      }
      if (!tenantId) return void writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });
      const outcome = await withTenantDb(tenantId, pool(), (db) =>
        keepMigration(db, tenantId, mappingId, req.userId ?? 'unknown', new Date()),
      );
      if (outcome.kind === 'not_found') return void writeRefusal(res, 404, NO_SUCH_MIGRATION);
      res.json({
        id: mappingId,
        kept: outcome.kind === 'kept',
        askedAgainFrom: outcome.askedAgainFrom?.toISOString() ?? null,
      });
    } catch (error) {
      serverFault(res, 'keep_migration_failed', 'keeping this migration', error);
    }
  };
}
