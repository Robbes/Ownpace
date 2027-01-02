// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * STARTING OVER, IN THE BOOKS, on a real PostgreSQL with both chains on it (workplan 0190 T2, 2027-01-02). The cases are in
 * `__tests__/starting-over.ts`.
 *
 * Twice: in one transaction, as a door of the API has it, and on the handle that a pass of the hosted edition keeps (`tenantScopedDb`),
 * where every statement is a transaction of its own and nothing can span two.
 */

import { afterAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { pgDriver, tenantScopedDb, withTenant } from './db.ts';
import { tenantCutoverStore } from './cutover-store.ts';
import { PgLedger } from './ledger.ts';
import { MINE, ORGANISATION, startingOver, type BooksUnderTest } from './__tests__/starting-over.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

const pool = new Pool({ connectionString: PG_CONNECTION_STRING });
const driver = pgDriver(pool, { role: 'app_user' });
afterAll(async () => {
  await pool.end();
});

const sql: BooksUnderTest['sql'] = async (text, params = []) => (await pool.query(text, params)).rows as Array<Record<string, unknown>>;

describe('in one transaction', () => {
  startingOver({ sql, as: (tenant, run) => withTenant(driver, tenant, run), managedToo: true });
});

describe('on the handle that a pass keeps', () => {
  startingOver({ sql, as: (tenant, run) => run(tenantScopedDb(driver, tenant)), managedToo: true });
});

describe('at the same moment', () => {
  it('a preparation that wants to say that it is ready waits, and then cannot', async () => {
    // Left there by the cases above: the migration, and nothing of a switch.
    await sql(`DELETE FROM cutover_state WHERE mapping_id = $1`, [MINE]);
    await sql(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) SELECT $1, $2, id, 'paused' FROM mailbox WHERE tenant_id = $2 ON CONFLICT (id) DO NOTHING`,
      [MINE, ORGANISATION],
    );
    await sql(`INSERT INTO cutover_state (tenant_id, mapping_id, state, phase) VALUES ($1,$2,'PREPARING','verification')`, [ORGANISATION, MINE]);
    let ready: Promise<unknown> | undefined;
    await withTenant(driver, ORGANISATION, async (db) => {
      await new PgLedger(db).aboutToStartOver(ORGANISATION, MINE, ['email']);
      ready = tenantCutoverStore(driver, ORGANISATION).transitionState(ORGANISATION, MINE, 'READY_FOR_CUTOVER', { attempt: 1 });
      ready.catch(() => undefined);
      // It is at the row by now, and that is not written yet.
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    await expect(ready).rejects.toThrow('Invalid transition from FAILED');
    expect(await sql(`SELECT state FROM cutover_state WHERE mapping_id = $1`, [MINE])).toEqual([{ state: 'FAILED' }]);
  });
});
