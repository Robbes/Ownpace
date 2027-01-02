// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * STARTING OVER, IN THE BOOKS, on PGlite (workplan 0190 T2, 2027-01-02). The cases are in `__tests__/starting-over.ts`, and run on a real
 * PostgreSQL in `a-draft-again.integration.test.ts`.
 */

import { afterAll, beforeAll } from 'vitest';
import { pgliteDriver } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import { withTenant } from './db.ts';
import { startingOver } from './__tests__/starting-over.ts';

const driver = pgliteDriver({ role: 'app_user' });
beforeAll(async () => {
  await runMigrations({ driver, logger: () => {} });
  // 120s: a PGlite cluster and the full migration chain, which a loaded runner has taken past 10s.
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});

startingOver({
  sql: async (text, params = []) => {
    const conn = await driver.acquire();
    try {
      return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
    } finally {
      await conn.release();
    }
  },
  as: (tenant, run) => withTenant(driver, tenant, run),
});
