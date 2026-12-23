// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A MANAGED DEPLOYMENT HOLDS A MIGRATION TO, as `GET /api/limits` answers
 * it for *Review and start* to say (2026-12-23). The numbers are the
 * deployment's: the API reads each through the function that enforces it, so a
 * page never says another one. The appliance has none of these limits.
 */
export interface ServiceLimits {
  /** The largest file a pass copies, in bytes (`LARGEST_FILE_MB`). */
  readonly largestFileBytes: number;
  /** The migrations one organisation may have that are not finished (`MAX_MIGRATIONS_PER_ORGANISATION`). */
  readonly unfinishedMigrations: number;
  /** The migrations of one organisation the tick copies at the same time (`MAX_PASSES_PER_ORGANISATION`). */
  readonly copiedAtOnce: number;
}
