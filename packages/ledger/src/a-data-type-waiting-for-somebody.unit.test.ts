// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH DATA TYPES FAILED UNTIL SOMEBODY ACTS (2026-12-23), on PGlite as
 * `app_user`.
 *
 * The digest, *Needs you* and a person's card all count it, so all three ask
 * here (`readFailingUntilSomebodyActs`). A data type whose LAST pass failed,
 * for a cause only a person can end (`onlyAPersonEnds`), while its passes still
 * run. Not one that clears by itself, not one being copied now, and not one
 * nobody expects a pass of: stopped by its owner, taken out of the migration,
 * paused, finished, or whose person took their permission back.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { pgliteDriver } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import { withTenant } from './db.ts';
import type { LedgerDriver } from './driver.ts';
import { readFailingUntilSomebodyActs } from './failing-until-somebody-acts.ts';

// UUID family 0030b2b0-…, unused elsewhere in the repo.
const TENANT = '0030b2b0-e29b-41d4-a716-446655440001';
const CONNECTION = '0030b2b0-e29b-41d4-a716-446655440002';
const MAILBOX = '0030b2b0-e29b-41d4-a716-446655440003';
const MAPPING = '0030b2b0-e29b-41d4-a716-446655440004';

let driver: LedgerDriver;

async function query(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    conn.release();
  }
}

/** A data type's status row as a pass leaves it. */
const status = (domain: string, state: string, category: string | null, side: string | null = null) =>
  query(
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, last_error, last_error_category, failed_side)
     VALUES ($1, $2, $3, $4, 'the provider’s words', $5, $6)`,
    [TENANT, MAPPING, domain, state, category, side],
  );

const failing = () => withTenant(driver, TENANT, (db) => readFailingUntilSomebodyActs(db, TENANT, MAPPING));

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'fixture', 'active')`, [TENANT]);
  await query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
     VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`,
    [CONNECTION, TENANT],
  );
  await query(
    `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $2, $3, 'src', 'a@example.org')`,
    [MAILBOX, TENANT, CONNECTION],
  );
  await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, 'active')`, [
    MAPPING,
    TENANT,
    MAILBOX,
  ]);
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  await query(`UPDATE mailbox_mapping SET status = 'active', grant_withdrawn_at = NULL WHERE id = $1`, [MAPPING]);
  await query('DELETE FROM migration_status WHERE mapping_id = $1', [MAPPING]);
  await query('DELETE FROM path_lifecycle WHERE mapping_id = $1', [MAPPING]);
  await query('DELETE FROM scope_selection WHERE mapping_id = $1', [MAPPING]);
  for (const domain of ['file', 'contact', 'calendar', 'email']) {
    await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [
      TENANT,
      MAPPING,
      domain,
    ]);
  }
});

describe('the data types that failed until somebody acts', () => {
  it('are named with their cause and side, in the product’s order', async () => {
    await status('file', 'failed', 'target_refused', 'target');
    await status('contact', 'completed', null);
    await status('email', 'failed', 'auth_expired', 'source');
    expect(await failing()).toEqual([
      { domain: 'email', category: 'auth_expired', side: 'source' },
      { domain: 'file', category: 'target_refused', side: 'target' },
    ]);
  });

  it('are not the ones that clear by themselves', async () => {
    await status('email', 'failed', 'rate_limited');
    await status('calendar', 'failed', 'quota_exceeded');
    await status('contact', 'failed', 'network');
    await status('file', 'failed', 'fault_on_our_side');
    expect(await failing()).toEqual([]);
  });

  it('are not one whose last pass is running, whatever an older one left on its row', async () => {
    // `markInProgress` leaves the last failure on the row, so only `failed` is
    // the last pass's own word.
    await status('email', 'in_progress', 'auth_expired', 'source');
    expect(await failing()).toEqual([]);
  });

  it('are not one its owner stopped, nor one taken out of the migration', async () => {
    await status('email', 'failed', 'auth_expired');
    await status('file', 'failed', 'auth_expired');
    await query(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, stopped_at) VALUES ($1, $2, 'email', 'active', now()),
                                                                                       ($1, $2, 'file', 'active', NULL)`,
      [TENANT, MAPPING],
    );
    await query(`UPDATE scope_selection SET included = false WHERE mapping_id = $1 AND domain = 'file'`, [MAPPING]);
    expect(await failing()).toEqual([]);
  });

  it.each([
    ['paused', `UPDATE mailbox_mapping SET status = 'paused' WHERE id = '${MAPPING}'`],
    ['finished', `UPDATE mailbox_mapping SET status = 'done' WHERE id = '${MAPPING}'`],
    ['one whose person took their permission back', `UPDATE mailbox_mapping SET grant_withdrawn_at = now() WHERE id = '${MAPPING}'`],
  ])('are none on a migration that is %s', async (_what, sql) => {
    await status('email', 'failed', 'auth_expired');
    expect(await failing()).toHaveLength(1);
    await query(sql);
    expect(await failing()).toEqual([]);
  });
});
