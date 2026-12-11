// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A ROW QUEUED TWICE BEFORE LEDGER 0076 (workplan 0164 F13, workplan 0173
 * T2; alpha.32's one-way batch).
 *
 * 0076 gives `apply_receipt` one queued receipt per mapping, natural key and
 * action, and drops `mailbox_mapping.allow_apply_deletions`. A database that
 * already holds two queued receipts for one row and action, left by the race
 * the index closes, cannot take the index. 0076 does not choose which of the
 * two to end: it refuses first, with the count, and changes nothing, so the
 * column is still there and no index was built. Once the extra receipt is
 * ended, the same file applies.
 *
 * PGlite, the ledger chain to 0075 staged as `a-path-for-every-migration`
 * stages its own. The names are invented.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPgliteDb } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import type { LedgerDriver } from './driver.ts';

// UUID family 0164f131-…, unused elsewhere in the repo.
const TENANT = '0164f131-e29b-41d4-a716-446655440001';
const CONNECTION = '0164f131-e29b-41d4-a716-446655440002';
const BOX = '0164f131-e29b-41d4-a716-446655440003';
const MAPPING = '0164f131-e29b-41d4-a716-446655440004';
const HASH = 'a'.repeat(64);

let driver: LedgerDriver;
let before: string;

async function q(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
  }
}

const columnStands = async () =>
  (
    await q(
      `SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'mailbox_mapping' AND column_name = 'allow_apply_deletions'`,
    )
  ).length === 1;

const indexStands = async () =>
  (await q(`SELECT 1 FROM pg_indexes WHERE indexname = 'apply_receipt_one_queued'`)).length === 1;

beforeAll(async () => {
  ({ driver } = await createPgliteDb());
  const here = join(import.meta.dirname, '..', 'migrations');
  before = mkdtempSync(join(tmpdir(), 'ownpace-before-0076-'));
  for (const f of readdirSync(here).filter((f) => f.endsWith('.sql') && f < '0076')) {
    copyFileSync(join(here, f), join(before, f));
  }
  await runMigrations({ driver, logger: () => {}, migrationsDir: before });

  await q(`INSERT INTO tenant (id, name, status) VALUES ($1, 'Twice', 'active')`, [TENANT]);
  await q(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1, $2, 'source', 'imap', 'src', '{}'::jsonb, 'connected')`,
    [CONNECTION, TENANT],
  );
  await q(
    `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, kind, primary_address)
     VALUES ($1, $2, $3, 'twice@example.invalid', 'user', 'twice@example.invalid')`,
    [BOX, TENANT, CONNECTION],
  );
  await q(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, allow_apply_deletions)
     VALUES ($1, $2, $3, 'active', true)`,
    [MAPPING, TENANT, BOX],
  );
  // Two presses of one row in the same moment, before the index: both queued.
  for (let i = 0; i < 2; i++) {
    await q(
      `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, action, state)
       VALUES ($1, $2, $3, 'deletion', 'queued')`,
      [TENANT, MAPPING, HASH],
    );
  }
}, 120_000);

afterAll(async () => {
  await driver?.end();
  rmSync(before, { recursive: true, force: true });
});

describe('ledger 0076 over a row queued twice', () => {
  it('refuses first, with the count, and changes nothing', async () => {
    const refused = await runMigrations({ driver, logger: () => {} }).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(refused, '0076 applied over a row queued twice').not.toBeNull();
    expect(refused!.message).toMatch(
      /^Migration 0076_[a-z_]+\.sql failed: ledger 0076 refused, nothing changed: 1 row\(s\) hold more than one queued apply_receipt/,
    );
    expect(await columnStands()).toBe(true);
    expect(await indexStands()).toBe(false);
    expect(await q(`SELECT version FROM schema_migrations WHERE version LIKE '0076%'`)).toEqual([]);
    expect(await q(`SELECT count(*)::int AS n FROM apply_receipt WHERE state = 'queued'`)).toEqual([{ n: 2 }]);
  });

  it('applies once the extra receipt is ended by hand: the column goes, the index stands', async () => {
    await q(
      `UPDATE apply_receipt SET state = 'failed', finished_at = now(), reason = 'ended by hand before 0076'
        WHERE id = (SELECT id FROM apply_receipt WHERE state = 'queued' ORDER BY requested_at DESC, id LIMIT 1)`,
    );

    const { applied } = await runMigrations({ driver, logger: () => {} });

    expect(applied.some((v) => v.startsWith('0076_'))).toBe(true);
    expect(await columnStands()).toBe(false);
    expect(await indexStands()).toBe(true);
    expect(await q(`SELECT state FROM apply_receipt ORDER BY state`)).toEqual([{ state: 'failed' }, { state: 'queued' }]);
  });
});
