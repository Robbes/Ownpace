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
 */

import { Router } from 'express';
import type { Response } from 'express';
import type { ServiceLimits } from '@openmig/shared';
import { largestFileBytesFromEnv } from '@openmig/orchestration/largest-file-setting';
import { DEFAULT_MAX_PASSES_PER_ORGANISATION, passCapFromEnv } from '@openmig/orchestration/pass-caps';
import { idsThatAreNoUuid } from '../an-id-that-is-no-uuid.ts';
import { authenticate } from '../middleware/auth.ts';
import { serverFault } from '../server-fault.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { maxMigrationsPerOrganisationFromEnv } from './migrations/migration-cap.ts';

const router = idsThatAreNoUuid(Router());

router.get('/', authenticate, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const limits: ServiceLimits = {
      largestFileBytes: largestFileBytesFromEnv(process.env.LARGEST_FILE_MB),
      unfinishedMigrations: maxMigrationsPerOrganisationFromEnv(process.env.MAX_MIGRATIONS_PER_ORGANISATION),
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
