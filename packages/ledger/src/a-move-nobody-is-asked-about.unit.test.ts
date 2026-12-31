// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MOVE NOBODY IS ASKED ABOUT (0092 T23, 2026-12-31), on the real tables.
 *
 * What somebody puts in another folder of the old account after the switch is on record, so that the passes
 * that follow do not take it for a mail in two folders. It is no question to anybody: *Moved in the old
 * account* does not list it, and neither do the counts and the mails that read the same list. The pass is in
 * core (`after-the-switch-nobody-is-asked`).
 *
 * UUID family 00920023-e29b-41d4-a716-4466554402XX.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { naturalKeyHash } from '@openmig/shared';
import type { LedgerRecord, MappingId, TenantId } from '@openmig/shared';
import { pgliteDriver, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';

const P = '00920023-e29b-41d4-a716-4466554402';
const TENANT = `${P}01` as TenantId;
const MAPPING = `${P}31` as MappingId;
const KEY = naturalKeyHash('<letter@example.org>');

let driver: LedgerDriver;

async function sql<T = unknown>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    await conn.release();
  }
}
const as = <T>(work: (ledger: PgLedger) => Promise<T>) => withTenant(driver, TENANT, async (db) => work(new PgLedger(db)));

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'after the switch']);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','m','{}'::jsonb,'connected')`, [`${P}11`, TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user',$4)`, [`${P}21`, TENANT, `${P}11`, 'm@example.invalid']);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'cutover')`, [MAPPING, TENANT, `${P}21`]);
  // 120s: a PGlite cluster and the full migration chain, which a loaded runner has taken past 10s.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

const row: LedgerRecord = {
  tenantId: TENANT,
  mappingId: MAPPING,
  itemType: 'email',
  naturalKeyHash: KEY,
  naturalKey: 'letter@example.org',
  contentHash: 'bytes',
  targetId: 'copy-1',
  createdAt: '2026-12-01T00:00:00Z',
  sizeBytes: 10,
  status: 'copied',
  collection: 'INBOX',
};

beforeEach(async () => {
  await sql('DELETE FROM item WHERE mapping_id = $1', [MAPPING]);
  await as((ledger) => ledger.recordIfAbsent(row));
});

const move = (to: string, ask?: boolean) => as((ledger) => ledger.recordMove(TENANT, MAPPING, 'email', KEY, to, undefined, undefined, ask));
const listed = async () => (await as((ledger) => ledger.listMoves(TENANT, MAPPING))).map(({ to, acknowledgedAt }) => `${to}${acknowledgedAt ? ' (answered)' : ''}`);
const find = () => as((ledger) => ledger.find(TENANT, MAPPING, 'email', KEY));

describe('a move that nobody is asked about', () => {
  it('is on record for the pass, and on no list', async () => {
    await move('Archive', false);
    expect(await find()).toMatchObject({ collection: 'INBOX', movedToCollection: 'Archive' });
    expect((await find())!.movedRecordedAt).toBeUndefined();
    expect(await listed()).toEqual([]);
    expect(await as((ledger) => ledger.openMoves(TENANT, MAPPING, 'email'))).toEqual([{ naturalKeyHash: KEY, itemKeyHash: KEY, from: 'INBOX', to: 'Archive' }]);
    // And stays so, seen again there or in yet another folder.
    await move('Archive', false);
    expect(await listed()).toEqual([]);
    await move('Later', false);
    expect(await find()).toMatchObject({ movedToCollection: 'Later' });
    expect(await listed()).toEqual([]);
  });

  it('one that was asked about before stays asked, and its answer stays an answer', async () => {
    await move('Archive');
    expect(await listed()).toEqual(['Archive']);
    await move('Archive', false);
    expect(await listed()).toEqual(['Archive']);
    expect(await as((ledger) => ledger.resolveMove(TENANT, MAPPING, KEY, 'keep'))).toBe(true);
    await move('Archive', false);
    expect(await listed()).toEqual(['Archive (answered)']);
    // Until the item goes somewhere else, which is another move.
    await move('Later', false);
    expect(await listed()).toEqual([]);
  });

  it('and is forgotten like any other, once the item is back', async () => {
    await move('Archive', false);
    await as((ledger) => ledger.clearMove(TENANT, MAPPING, 'email', KEY));
    expect((await find())!.movedToCollection).toBeUndefined();
    await move('Archive');
    expect(await listed(), 'and the next is a question again, where one is asked').toEqual(['Archive']);
  });
});
