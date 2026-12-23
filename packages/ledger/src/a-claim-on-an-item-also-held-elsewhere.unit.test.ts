// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CLAIM ON AN ITEM THE OLD SYSTEM ALSO HOLDS ELSEWHERE (2026-12-23), on PGlite.
 *
 * The SQL half of `packages/core/src/a-mail-alive-in-another-folder.unit.test.ts`.
 * One mail in *Inbox* and in *Sent* is one row, whose second folder is recorded
 * as a move. Finding the *Inbox* one in the bin said nothing about the other,
 * and yet it stood on *Deleted on the old system* with a delete beside it. A
 * claim made before that was put right is on the ledger already, so the list
 * itself leaves it out: the queue, the digests and the mass-deletion breaker all
 * ask here, and none of them has to wait for a pass. A pass still sees it
 * (`everyClaim`), to take it back.
 *
 * What stays as it was: a decided row keeps saying what was decided, and a
 * renamed file, whose new name has a row and a copy of its own, is a claim like
 * any other. On the appliance's in-process backend, as `app_user` under row
 * security, through the real migrations.
 *
 * UUID family b12e1500-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { applyDeletion } from '@openmig/core';
import type { Ledger, LedgerRecord, MappingId, RemovalResult, TenantId } from '@openmig/shared';
import { pgliteDriver, runMigrations, withTenant, PgLedger } from './index.ts';
import type { LedgerDriver } from './index.ts';

const TENANT = 'b12e1500-e29b-41d4-a716-446655440001' as TenantId;
const CONN = 'b12e1500-e29b-41d4-a716-446655440011';
const BOX = 'b12e1500-e29b-41d4-a716-446655440021';
const MAPPING = 'b12e1500-e29b-41d4-a716-446655440031' as MappingId;

let driver: LedgerDriver;

const ledger = <T>(run: (l: PgLedger) => Promise<T>) =>
  withTenant(driver, TENANT, async (db) => run(new PgLedger(db)));

/** The ledger a press holds: every call its own transaction, on the real SQL. */
const perCall = new Proxy({} as Ledger, {
  get:
    (_target, method: string) =>
    (...args: unknown[]) =>
      ledger((l) => (l as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[method]!(...args)),
});

/** A mail copied from *Inbox*, claimed from the bin, and also seen in `second` when given. */
async function claimed(key: string, second?: string): Promise<void> {
  const row: LedgerRecord = {
    tenantId: TENANT,
    mappingId: MAPPING,
    itemType: 'email',
    naturalKeyHash: key,
    contentHash: `bytes-${key}`,
    targetId: `t-${key}`,
    createdAt: new Date().toISOString(),
    status: 'copied',
    collection: 'INBOX',
  };
  await ledger((l) => l.recordIfAbsent(row));
  if (second !== undefined) await ledger((l) => l.recordMove(TENANT, MAPPING, 'email', key, second));
  await ledger((l) => l.recordTrashedDeletion(TENANT, MAPPING, 'email', key));
}

const listed = (options?: { everyClaim: boolean }) =>
  ledger((l) => l.listDeletions(TENANT, MAPPING, 'email', options));

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  const conn = await driver.acquire();
  try {
    const q = (sql: string, p: unknown[] = []) => conn.query(sql, p);
    await q('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'elsewhere']);
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1,$2,'source','imap','i','{}'::jsonb,'connected')`,
      [CONN, TENANT],
    );
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
       VALUES ($1,$2,$3,'user','m@example.invalid')`,
      [BOX, TENANT, CONN],
    );
    await q(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status)
       VALUES ($1,$2,$3,'active')`,
      [MAPPING, TENANT, BOX],
    );
  } finally {
    await conn.release();
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  const conn = await driver.acquire();
  try {
    await conn.query('DELETE FROM item WHERE mapping_id = $1', [MAPPING]);
  } finally {
    await conn.release();
  }
});

describe('the list of deletions, on the real SQL', () => {
  it('leaves out an open claim on a mail also seen in a second folder, and lists the others', async () => {
    await claimed('in-two-folders', 'Sent');
    await claimed('in-one-folder');
    expect((await listed()).map((d) => d.naturalKeyHash)).toEqual(['in-one-folder']);
  });

  it('leaves out one the source reported removed as well', async () => {
    await claimed('in-two-folders', 'Sent');
    await ledger((l) => l.recordReportedDeletion(TENANT, MAPPING, 'email', 'in-two-folders'));
    expect(await listed()).toEqual([]);
  });

  it('gives it to a pass, which takes it back', async () => {
    await claimed('in-two-folders', 'Sent');
    expect(await listed({ everyClaim: true })).toEqual([
      expect.objectContaining({ naturalKeyHash: 'in-two-folders', evidence: 'trashed', confirmed: true }),
    ]);
  });

  it('says only the absence of a row that has one too, never the bin', async () => {
    await claimed('in-two-folders', 'Sent');
    await ledger((l) => l.recordAbsent(TENANT, MAPPING, 'email', 'in-two-folders'));
    await ledger((l) => l.recordAbsent(TENANT, MAPPING, 'email', 'in-two-folders'));
    const [only] = await listed();
    expect(only).toMatchObject({ naturalKeyHash: 'in-two-folders', evidence: 'inferred', absentPasses: 2 });
    expect(only?.trashedAt).toBeUndefined();
  });

  it('keeps a decided row, and a renamed file whose new name has a row of its own', async () => {
    await claimed('kept', 'Sent');
    await ledger((l) => l.resolveDeletion(TENANT, MAPPING, 'kept', 'keep'));
    await claimed('renamed');
    await ledger((l) => l.recordMove(TENANT, MAPPING, 'email', 'renamed', 'INBOX', 'its-new-key'));
    expect(await listed()).toEqual([
      expect.objectContaining({ naturalKeyHash: 'renamed', evidence: 'trashed' }),
      expect.objectContaining({ naturalKeyHash: 'kept', evidence: 'trashed', decided: 'kept' }),
    ]);
  });
});

describe('a press on such a claim, over the real SQL', () => {
  it('is refused, and nothing is removed', async () => {
    await claimed('in-two-folders', 'Sent');
    const target = { removeItem: vi.fn(async (): Promise<RemovalResult> => ({ kind: 'deleted' })) };
    const answer = await applyDeletion(
      {
        tenantId: TENANT,
        mappingId: MAPPING,
        domain: 'email',
        ledger: perCall,
        target,
        stillTheAuthority: async () => true,
      },
      'in-two-folders',
    );
    expect(answer).toMatchObject({ ok: false, code: 'not_confirmed' });
    expect(target.removeItem).not.toHaveBeenCalled();
    expect((await ledger((l) => l.find(TENANT, MAPPING, 'email', 'in-two-folders')))?.status).toBe('copied');
  });
});
