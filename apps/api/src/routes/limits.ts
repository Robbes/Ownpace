// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * `GET /api/limits` — what this deployment holds a migration to, for *Review
 * and start* to say before somebody presses *Start* (2026-12-23). Each limit
 * was said only when it was met: a file over it in *Failures*, a migration
 * past the organisation's cap as a refusal, a migration waiting its turn not
 * at all.
 *
 * Each number comes from the function that enforces it, read from the
 * deployment's own setting on every request. Two of them hold in the worker,
 * so `managed.yml` hands the api the same two variables; a page that said the
 * default where an operator had set another number would be wrong on exactly
 * the deployments that care (`scripts/a-limit-the-api-was-never-handed`).
 *
 * Signed in, unlike the scope manifest: these are not the product's promises
 * but how this machine is held, and nobody needs them before an account.
 *
 * ONE OF THE THREE IS THE ORGANISATION'S OWN (2026-12-25). An operator can
 * give one organisation room for more unfinished migrations than the
 * deployment's number (`capOfOrganisation`, `migration-cap.ts`), and the page
 * says the number the create door holds this organisation to: the same
 * function, read in the organisation's own transaction. Somebody signed in
 * without an organisation is told the deployment's.
 */

import { Router } from 'express';
import type { Response } from 'express';
import type { ServiceLimits } from '@openmig/shared';
import { largestFileBytesFromEnv } from '@openmig/orchestration/largest-file-setting';
import { DEFAULT_MAX_PASSES_PER_ORGANISATION, passCapFromEnv } from '@openmig/orchestration/pass-caps';
import { idsThatAreNoUuid } from '../an-id-that-is-no-uuid.ts';
import { authenticate, getDbPool, withTenantDb } from '../middleware/auth.ts';
import { serverFault } from '../server-fault.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { capOfOrganisation, maxMigrationsPerOrganisationFromEnv } from './migrations/migration-cap.ts';

const router = idsThatAreNoUuid(Router());

let _dbPool: ReturnType<typeof getDbPool> | null = null;
function getSharedPool() {
  if (!_dbPool) _dbPool = getDbPool();
  return _dbPool;
}

router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deploymentCap = maxMigrationsPerOrganisationFromEnv(process.env.MAX_MIGRATIONS_PER_ORGANISATION);
    const { tenantId } = req;
    const limits: ServiceLimits = {
      largestFileBytes: largestFileBytesFromEnv(process.env.LARGEST_FILE_MB),
      unfinishedMigrations: tenantId
        ? await withTenantDb(tenantId, getSharedPool(), (db) => capOfOrganisation(db, tenantId, deploymentCap))
        : deploymentCap,
      copiedAtOnce: passCapFromEnv(
        'MAX_PASSES_PER_ORGANISATION',
        process.env.MAX_PASSES_PER_ORGANISATION,
        DEFAULT_MAX_PASSES_PER_ORGANISATION,
      ),
    };
    res.json(limits);
  } catch (error) {
    serverFault(res, 'limits_failed', 'reading the limits of this service', error);
  }
});

export default router;
