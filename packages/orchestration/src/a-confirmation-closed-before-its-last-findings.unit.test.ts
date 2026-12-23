// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CONFIRMATION CLOSED BEFORE ITS LAST FINDINGS WERE WRITTEN (an outside,
 * read-only check of 2026-12-01, RSK-01 F13), on a real ledger.
 *
 * `confirmationRecorder` buffers what the pass found and writes it five
 * hundred at a time. The last batch was written in `runConfirmationOver`'s
 * `finally`, after the pass had already closed its run row `succeeded`, and a
 * write that failed there was only logged. So the run said `succeeded` over
 * findings that were never written, and the person who pressed the button was
 * told the pass was done.
 *
 * Here the ledger refuses every answer (a check constraint on
 * `item.confirmed_answer`, added for the case and dropped after it): the run
 * must close `failed`, with the database's reason, and the call must say so.
 * PGlite, through the same `withTenant` scopes both editions use; the target is
 * a stand-in that says every item is there.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createPgliteDb, runMigrations } from '@openmig/ledger';
import type { LedgerDriver, LedgerConnection } from '@openmig/ledger';
import { naturalKeyHash, type DiscoveryDomain, type MappingId, type TargetEntry, type TargetReindexer, type TenantId } from '@openmig/shared';
import { runConfirmationOver } from './run-confirmation-pass.ts';

// UUID family 0f130000-…, unused elsewhere in the repo.
const TENANT = '0f130000-e29b-41d4-a716-446655440001' as TenantId;
const MAPPING = '0f130000-e29b-41d4-a716-446655440002' as MappingId;
const CONN = '0f130000-e29b-41d4-a716-446655440003';
const SRC = '0f130000-e29b-41d4-a716-446655440004';
const DST = '0f130000-e29b-41d4-a716-446655440005';

const KEYS = ['<one@example.test>', '<two@example.test>', '<three@example.test>'];
/** A whole-bytes hash, the same on both sides, so a read answers `match`. */
const contentOf = (key: string): string => Buffer.from(key).toString('hex').padEnd(64, '0').slice(0, 64);

let driver: LedgerDriver;

/** One statement, on a connection taken and given back (PGlite has one). */
async function q<T extends Record<string, unknown> = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const conn: LedgerConnection = await driver.acquire();
  try {
    return (await conn.query<T>(sql, params)).rows;
  } finally {
    conn.release();
  }
}

/** The mail target: every item the ledger has, with the same bytes. */
const target = (): TargetReindexer =>
  ({
    async *listEntries(): AsyncIterable<TargetEntry> {
      for (const [i, key] of KEYS.entries()) {
        yield { naturalKey: key, targetId: `email-${i}`, mailboxId: 'INBOX', sizeBytes: 10 };
      }
    },
    contentHashFor: async (entry: TargetEntry) => contentOf(entry.naturalKey),
  }) as TargetReindexer;

const confirm = () =>
  runConfirmationOver({
    source: driver,
    tenantId: TENANT,
    mappingId: MAPPING,
    open: (domain: DiscoveryDomain) =>
      domain === 'email'
        ? Promise.resolve({ target: target(), close: () => Promise.resolve() })
        : Promise.reject(new Error(`no ${domain} target`)),
    wanted: ['email'],
    trigger: 'manual',
    // One part, with all the time it wants.
    readBackId: 'one',
    deadline: Number.POSITIVE_INFINITY,
    carryOn: () => Promise.reject(new Error('nothing here runs out of time')),
  });

const lastRun = async () =>
  (await q<{ status: string; stats: Record<string, unknown> }>(
    `SELECT status, stats FROM run WHERE mapping_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [MAPPING],
  ))[0];

const answered = async (): Promise<number> =>
  Number(
    (await q<{ n: string }>(
      `SELECT count(*)::text AS n FROM item WHERE mapping_id = $1 AND confirmed_answer IS NOT NULL`,
      [MAPPING],
    ))[0]!.n,
  );

beforeAll(async () => {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });
  await q(`INSERT INTO tenant (id, name, status) VALUES ($1, 'A confirmation closed too soon', 'active')`, [TENANT]);
  await q(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','imap','t','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  for (const [id, addr] of [
    [SRC, 'src@closed-too-soon.test'],
    [DST, 'dst@closed-too-soon.test'],
  ]) {
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, kind, primary_address, display_name, status)
       VALUES ($1,$2,$3,$4,'user',$4,$4,'active')`,
      [id, TENANT, CONN, addr],
    );
  }
  await q(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
     VALUES ($1,$2,$3,$4,'mirror','active')`,
    [MAPPING, TENANT, SRC, DST],
  );
  await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [
    TENANT,
    MAPPING,
  ]);
  for (const key of KEYS) {
    await q(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash,
                         content_hash, status, item_type)
       VALUES ($1, $2, 'email', 'INBOX', $3, $4, $5, 'copied', 'mail')`,
      [TENANT, MAPPING, key, naturalKeyHash(key), contentOf(key)],
    );
  }
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  await q(`UPDATE item SET confirmed_answer = NULL, confirmed_at = NULL, confirmed_by_run = NULL WHERE mapping_id = $1`, [MAPPING]);
  await q(`DELETE FROM run WHERE mapping_id = $1`, [MAPPING]);
});

describe('a confirmation whose last findings could not be written', () => {
  it('writes every answer, and closes its run succeeded, when the ledger takes them', async () => {
    const result = await confirm();
    expect(result.recorded).toBe(KEYS.length);
    expect(await answered()).toBe(KEYS.length);
    expect((await lastRun())?.status).toBe('succeeded');
  });

  it('closes its run failed, with the reason, and says so, when the ledger refuses them', async () => {
    await q(
      `ALTER TABLE item ADD CONSTRAINT rsk01_f13_refuses_answers CHECK (confirmed_answer IS NULL) NOT VALID`,
    );
    try {
      // The query layer's error names the write; the database's, as its
      // cause, names what refused it.
      const thrown = await confirm().then(
        () => undefined,
        (error: unknown) => error,
      );
      expect(thrown).toBeInstanceOf(Error);
      expect(String((thrown as Error).cause)).toMatch(/rsk01_f13_refuses_answers/);
      const run = await lastRun();
      expect(run?.status).toBe('failed');
      expect(String(run?.stats.message)).toMatch(/update "item" set "confirmed_answer"/);
      expect(await answered()).toBe(0);
    } finally {
      await q(`ALTER TABLE item DROP CONSTRAINT rsk01_f13_refuses_answers`);
    }
  });
});
