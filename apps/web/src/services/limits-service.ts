// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What this service holds a migration to (`GET /api/limits`), for the pages
 * with a *Start*. Managed only: the appliance has none of these limits and no
 * route for them, so its caller asks the edition first.
 */

import { z } from 'zod';
import type { ServiceLimits } from '@openmig/shared';
import apiClient from './api.ts';

const ServiceLimitsSchema: z.ZodType<ServiceLimits> = z.object({
  largestFileBytes: z.number().positive(),
  unfinishedMigrations: z.number().int().positive(),
  copiedAtOnce: z.number().int().positive(),
});

export async function fetchServiceLimits(): Promise<ServiceLimits> {
  return ServiceLimitsSchema.parse((await apiClient.get('/limits')).data);
}
