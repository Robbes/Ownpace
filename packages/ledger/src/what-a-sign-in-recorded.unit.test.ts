// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A SIGN-IN RECORDED, on PGlite (migration 0080, workplan 0189 T15).
 *
 * The appliance may run the ledger chain on PGlite (ADR-0028), so the column's
 * CHECK and the trigger that keeps the two facts beside the token they
 * describe are held here, on every pull request, to the same cases a real
 * Postgres is held to in `what-a-sign-in-recorded.integration.test.ts`
 * (`__tests__/what-a-sign-in-recorded.ts`): the three words are kept as
 * written and anything else is refused; a statement that replaces or empties
 * the token without naming either fact empties both; and no fact is left
 * beside no token.
 */

import { beforeAll, afterAll } from 'vitest';
import { createPgliteDb } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import type { LedgerDriver } from './driver.ts';
import { whatASignInRecorded } from './__tests__/what-a-sign-in-recorded.ts';

let driver: LedgerDriver;

beforeAll(async () => {
  const made = await createPgliteDb({});
  driver = made.driver;
  await runMigrations({ driver, logger: () => {} });
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

whatASignInRecorded({
  acquire: () => driver.acquire(),
});
