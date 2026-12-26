// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LIST MADE BEFORE LEDGER 0079 (workplan 0188 §12.3; ADR-0017: expand,
 * then contract).
 *
 * 0079 gives a list a key of its own, `anchor_id`, so that a list can hang on
 * an account as well as on a migration. A database that already holds lists,
 * with their senders and what a person marked, must come through it whole:
 * every list is still its migration's, under the key it had, and nothing a
 * person did is gone.
 *
 * It ONLY ADDS. The first form of this file renamed `mapping_id` to
 * `anchor_id`, and the lint of both chains refused it: a rename is a drop to
 * a build that still reads the old name. So no column is renamed or dropped
 * here: `anchor_id` stands beside `mapping_id`, filled from it, and the keys
 * moved onto it. This file holds that, on rows that were there before.
 *
 * PGlite, the ledger chain to 0078 staged as `a-row-queued-twice-before-0076`
 * stages its own. The names are invented.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPgliteDb } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import type { LedgerDriver } from './driver.ts';

// UUID family 0188b079-…, unused elsewhere in the repo.
const TENANT = '0188b079-e29b-41d4-a716-446655440001';
const CONNECTION = '0188b079-e29b-41d4-a716-446655440002';
const BOX = '0188b079-e29b-41d4-a716-446655440003';
const MAPPING = '0188b079-e29b-41d4-a716-446655440004';
const LATER = '0188b079-e29b-41d4-a716-446655440005';
/** An account in no migration, which a list can hang on once 0079 is in. */
const ACCOUNT = '0188b079-e29b-41d4-a716-446655440006';
const SHOP = '0188b079-e29b-41d4-a716-446655440011';
const BANK = '0188b079-e29b-41d4-a716-446655440012';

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

const refusedBy = (text: string, params: unknown[] = []) =>
  q(text, params).then(
    () => null,
    (e: unknown) => (e as Error).message,
  );

const columnsOf = async (table: string) =>
  (
    await q(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 ORDER BY column_name`,
      [table],
    )
  ).map((row) => row.column_name as string);

beforeAll(async () => {
  ({ driver } = await createPgliteDb());
  const here = join(import.meta.dirname, '..', 'migrations');
  before = mkdtempSync(join(tmpdir(), 'ownpace-before-0079-'));
  for (const f of readdirSync(here).filter((f) => f.endsWith('.sql') && f < '0079')) {
    copyFileSync(join(here, f), join(before, f));
  }
  await runMigrations({ driver, logger: () => {}, migrationsDir: before });

  await q(`INSERT INTO tenant (id, name, status) VALUES ($1, 'Before', 'active')`, [TENANT]);
  for (const [id, name] of [
    [CONNECTION, 'in a migration'],
    [ACCOUNT, 'in no migration'],
  ] as const) {
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, 'source', 'imap', $3, '{}'::jsonb, 'connected')`,
      [id, TENANT, name],
    );
  }
  await q(
    `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, kind, primary_address)
     VALUES ($1, $2, $3, 'before@example.invalid', 'user', 'before@example.invalid')`,
    [BOX, TENANT, CONNECTION],
  );
  await q(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status)
     VALUES ($1, $3, $4, 'active'), ($2, $3, $4, 'active')`,
    [MAPPING, LATER, TENANT, BOX],
  );
  // A list as 0078 made it: keyed by its migration, with two senders and one mark.
  await q(
    `INSERT INTO correspondent_list (tenant_id, mapping_id, consented_by, notice, scan_state, messages_read)
     VALUES ($1, $2, 'member-before', '2026-12-25', 'finished', 40)`,
    [TENANT, MAPPING],
  );
  await q(
    `INSERT INTO correspondent (id, tenant_id, mapping_id, sender_key, kind, domain)
     VALUES ($1, $3, $4, 'list:shop.example', 'list', 'shop.example'),
            ($2, $3, $4, 'auto:bank.example', 'automated', 'bank.example')`,
    [SHOP, BANK, TENANT, MAPPING],
  );
  await q(
    `INSERT INTO correspondent_action (tenant_id, correspondent_id, action, acted_by) VALUES ($1, $2, 'stopped', 'member-before')`,
    [TENANT, SHOP],
  );
}, 120_000);

afterAll(async () => {
  await driver?.end();
  rmSync(before, { recursive: true, force: true });
});

describe('ledger 0079 over a list made before it', () => {
  it('applies, and the list is still its migration’s, under the key it had', async () => {
    const { applied } = await runMigrations({ driver, logger: () => {} });

    expect(applied.some((v) => v.startsWith('0079_'))).toBe(true);
    expect(
      await q(
        `SELECT anchor_id, mapping_id, connection_id, consented_by, notice, scan_state, messages_read::int AS messages_read
           FROM correspondent_list`,
      ),
    ).toEqual([
      {
        anchor_id: MAPPING,
        mapping_id: MAPPING,
        connection_id: null,
        consented_by: 'member-before',
        notice: '2026-12-25',
        scan_state: 'finished',
        messages_read: 40,
      },
    ]);
  });

  it('keeps every sender on its list and what was marked for it', async () => {
    expect(await q(`SELECT id, anchor_id, sender_key FROM correspondent ORDER BY sender_key`)).toEqual([
      { id: BANK, anchor_id: MAPPING, sender_key: 'auto:bank.example' },
      { id: SHOP, anchor_id: MAPPING, sender_key: 'list:shop.example' },
    ]);
    expect(await q(`SELECT correspondent_id, action, acted_by FROM correspondent_action`)).toEqual([
      { correspondent_id: SHOP, action: 'stopped', acted_by: 'member-before' },
    ]);
  });

  it('renamed and dropped nothing: the columns that were there are there, with what they held', async () => {
    expect(await columnsOf('correspondent_list')).toEqual(expect.arrayContaining(['anchor_id', 'connection_id', 'mapping_id']));
    expect(await columnsOf('correspondent')).toEqual(expect.arrayContaining(['anchor_id', 'mapping_id']));
    // What the senders' old column held is not thrown away by this migration.
    expect(await q(`SELECT DISTINCT mapping_id FROM correspondent`)).toEqual([{ mapping_id: MAPPING }]);
  });

  it('takes a sender found from here on by the list’s own key, and one sender a list still', async () => {
    await q(
      `INSERT INTO correspondent (tenant_id, anchor_id, sender_key, kind, domain) VALUES ($1, $2, 'list:club.example', 'list', 'club.example')`,
      [TENANT, MAPPING],
    );
    expect(await q(`SELECT mapping_id FROM correspondent WHERE sender_key = 'list:club.example'`)).toEqual([{ mapping_id: null }]);
    expect(
      await refusedBy(
        `INSERT INTO correspondent (tenant_id, anchor_id, sender_key, kind, domain) VALUES ($1, $2, 'list:shop.example', 'list', 'shop.example')`,
        [TENANT, MAPPING],
      ),
    ).toMatch(/correspondent_sender_key_key/);
    // And no sender without a list.
    expect(
      await refusedBy(
        `INSERT INTO correspondent (tenant_id, anchor_id, sender_key, kind, domain) VALUES ($1, $2, 'list:nobody.example', 'list', 'nobody.example')`,
        [TENANT, LATER],
      ),
    ).toMatch(/correspondent_list_fkey/);
  });

  it('lets a list hang on an account, on one of the two and never on both or neither', async () => {
    await q(
      `INSERT INTO correspondent_list (tenant_id, anchor_id, connection_id, consented_by, notice) VALUES ($1, $2, $2, 'member-before', '2026-12-26-account')`,
      [TENANT, ACCOUNT],
    );
    for (const [anchor, mapping, connection] of [
      [LATER, LATER, ACCOUNT],
      [LATER, null, null],
      // The key is the one that is set, never another id.
      [LATER, MAPPING, null],
    ] as const) {
      expect(
        await refusedBy(
          `INSERT INTO correspondent_list (tenant_id, anchor_id, mapping_id, connection_id, consented_by, notice)
           VALUES ($1, $2, $3, $4, 'member-before', '2026-12-25')`,
          [TENANT, anchor, mapping, connection],
        ),
      ).toMatch(/correspondent_list_anchor_check/);
    }
  });

  it('moves an account’s list into a migration with its senders, and a list still goes with its migration', async () => {
    await q(
      `INSERT INTO correspondent (tenant_id, anchor_id, sender_key, kind, domain) VALUES ($1, $2, 'list:news.example', 'list', 'news.example')`,
      [TENANT, ACCOUNT],
    );
    await q(`UPDATE correspondent_list SET anchor_id = $2, mapping_id = $2, connection_id = NULL WHERE tenant_id = $1 AND anchor_id = $3`, [
      TENANT,
      LATER,
      ACCOUNT,
    ]);
    expect(await q(`SELECT anchor_id FROM correspondent WHERE sender_key = 'list:news.example'`)).toEqual([{ anchor_id: LATER }]);

    await q(`DELETE FROM mailbox_mapping WHERE id = ANY($1::uuid[])`, [[MAPPING, LATER]]);
    expect(await q(`SELECT count(*)::int AS n FROM correspondent_list`)).toEqual([{ n: 0 }]);
    expect(await q(`SELECT count(*)::int AS n FROM correspondent`)).toEqual([{ n: 0 }]);
    expect(await q(`SELECT count(*)::int AS n FROM correspondent_action`)).toEqual([{ n: 0 }]);
  });
});
