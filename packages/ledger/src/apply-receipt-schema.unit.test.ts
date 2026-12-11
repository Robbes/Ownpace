// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * What `0004_managed_apply.sql` must deliver (workplan 0017 T4), as ledger
 * `0076` leaves it.
 *
 * - `mailbox_mapping.allow_apply_deletions`, the per-mapping switch `0004`
 *   made, is gone: nothing read it since alpha.21 (ADR-0024's amendment of
 *   2026-11-25), and `0076` drops it in alpha.32 (workplan 0173 T2).
 *
 * - `apply_receipt` refuses rows that lie about themselves — a queued row with
 *   an outcome time, a terminal row without one, a state outside the machine —
 *   the same self-consistency CHECK shape `verification_run` carries.
 *
 * - `apply_receipt` holds one queued receipt per mapping, row and action
 *   (`0076`, workplan 0164 F13): two presses of one row in the same moment
 *   queue one job. A deletion and a move of the same row are two questions,
 *   and a receipt that has ended leaves room for the next press.
 *
 * RLS on the new table is covered by the force-rls catalog audit, by name,
 * like every other RLS table; no second copy of that assertion here.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { pgliteDriver } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import type { LedgerDriver, LedgerConnection } from './driver.ts';

const TENANT = '5a4b0000-e29b-41d4-a716-446655441801';
const CONN = '5a4b0000-e29b-41d4-a716-446655441811';
const SRC = '5a4b0000-e29b-41d4-a716-446655441812';
const DST = '5a4b0000-e29b-41d4-a716-446655441813';
const MAPPING = '5a4b0000-e29b-41d4-a716-446655441814';

let driver: LedgerDriver;
let conn: LedgerConnection;

beforeAll(async () => {
  driver = pgliteDriver();
  await runMigrations({ driver, logger: () => {} });
  conn = await driver.acquire();

  await conn.query(`INSERT INTO tenant (id, name) VALUES ($1, 'apply-schema')`, [TENANT]);
  await conn.query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','imap','t','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  for (const [id, addr] of [
    [SRC, 'src@apply.local'],
    [DST, 'dst@apply.local'],
  ]) {
    await conn.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, kind, primary_address, display_name, status)
       VALUES ($1,$2,$3,$4,'user',$4,$4,'active')`,
      [id, TENANT, CONN, addr],
    );
  }
  await conn.query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
     VALUES ($1,$2,$3,$4,'mirror','active')`,
    [MAPPING, TENANT, SRC, DST],
  );
}, 120_000);

afterAll(async () => {
  conn?.release();
  await driver?.end();
});

describe('the old enable flag, unread since alpha.21', () => {
  it('is dropped (ledger 0076, workplan 0173 T2)', async () => {
    const { rows } = await conn.query(
      `SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'mailbox_mapping' AND column_name = 'allow_apply_deletions'`,
    );
    expect(rows).toEqual([]);
  });
});

describe('apply_receipt holds one queued receipt per mapping, row and action (workplan 0164 F13)', () => {
  const queue = (hash: string, action: string) =>
    conn.query(
      `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, action, state)
       VALUES ($1, $2, $3, $4, 'queued')`,
      [TENANT, MAPPING, hash, action],
    );

  it('refuses a second queued receipt for the same row and action', async () => {
    await queue('nk-twice', 'deletion');
    await expect(queue('nk-twice', 'deletion')).rejects.toThrow(/apply_receipt_one_queued/);
  });

  it('queues a deletion and a move of the same row, each once', async () => {
    await queue('nk-both', 'deletion');
    await queue('nk-both', 'relocation');
    await expect(queue('nk-both', 'relocation')).rejects.toThrow(/apply_receipt_one_queued/);
  });

  it('leaves room for the next press once a receipt has ended, and keeps every ended one', async () => {
    await queue('nk-again', 'deletion');
    await conn.query(
      `UPDATE apply_receipt SET state = 'failed', finished_at = now(), reason = 'r'
        WHERE natural_key_hash = 'nk-again' AND state = 'queued'`,
    );
    await queue('nk-again', 'deletion');
    await conn.query(
      `UPDATE apply_receipt SET state = 'applied', finished_at = now(), kind = 'deleted'
        WHERE natural_key_hash = 'nk-again' AND state = 'queued'`,
    );
    await queue('nk-again', 'deletion');
    const { rows } = await conn.query<{ state: string }>(
      `SELECT state FROM apply_receipt WHERE natural_key_hash = 'nk-again' ORDER BY state`,
    );
    expect(rows.map((r) => r.state)).toEqual(['applied', 'failed', 'queued']);
  });
});

describe('apply_receipt refuses rows that lie about themselves', () => {
  it('stores a queued row and each terminal shape', async () => {
    await conn.query(
      `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state)
       VALUES ($1, $2, 'nk-queued', 'queued')`,
      [TENANT, MAPPING],
    );
    await conn.query(
      `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state, finished_at, kind)
       VALUES ($1, $2, 'nk-applied', 'applied', now(), 'binned')`,
      [TENANT, MAPPING],
    );
    await conn.query(
      `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state, finished_at, code, reason)
       VALUES ($1, $2, 'nk-refused', 'refused', now(), 'edited_on_target', 'their changes now')`,
      [TENANT, MAPPING],
    );
    const { rows } = await conn.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM apply_receipt
        WHERE mapping_id = $1 AND natural_key_hash IN ('nk-queued', 'nk-applied', 'nk-refused')`,
      [MAPPING],
    );
    expect(rows[0]!.n).toBe(3);
  });

  it('refuses a queued row that claims an outcome time', async () => {
    await expect(
      conn.query(
        `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state, finished_at)
         VALUES ($1, $2, 'nk-x', 'queued', now())`,
        [TENANT, MAPPING],
      ),
    ).rejects.toThrow(/apply_receipt_finished_check/);
  });

  it('refuses a terminal row without one', async () => {
    await expect(
      conn.query(
        `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state)
         VALUES ($1, $2, 'nk-y', 'failed')`,
        [TENANT, MAPPING],
      ),
    ).rejects.toThrow(/apply_receipt_finished_check/);
  });

  it('refuses a state outside the machine', async () => {
    await expect(
      conn.query(
        `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state, finished_at)
         VALUES ($1, $2, 'nk-z', 'maybe', now())`,
        [TENANT, MAPPING],
      ),
    ).rejects.toThrow(/apply_receipt_state_check/);
  });
});
