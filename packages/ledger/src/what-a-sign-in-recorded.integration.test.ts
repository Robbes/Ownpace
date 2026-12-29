// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A SIGN-IN RECORDED, on a real Postgres (migration 0080, workplan 0189
 * T15).
 *
 * The same cases `what-a-sign-in-recorded.unit.test.ts` runs on PGlite
 * (`__tests__/what-a-sign-in-recorded.ts`), against the server the managed
 * stacks run. A trigger that fires on the columns a statement names is the
 * database's own reading, so the two engines are asked separately rather than
 * one being trusted for both.
 */

import { afterAll } from 'vitest';
import { Pool } from 'pg';
import { pgDriver } from './db.ts';
import { whatASignInRecorded } from './__tests__/what-a-sign-in-recorded.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

const pool = new Pool({ connectionString: PG_CONNECTION_STRING });
const driver = pgDriver(pool);

afterAll(async () => {
  await pool.end();
});

whatASignInRecorded({
  acquire: () => driver.acquire(),
});
