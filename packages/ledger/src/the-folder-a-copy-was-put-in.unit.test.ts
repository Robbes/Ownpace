// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE FOLDER A COPY WAS PUT IN IS KEPT WITH ITS ID, against a real database (0092
 * T7, 2026-12-31).
 *
 * An id that holds inside one folder of the new account names another message in the
 * next one. So the folder is kept in the same field as the id (`item.target_ref`),
 * through every way a row is written: the first copy, a rewrite, a failure in
 * between, and a rewrite of the row alone. A row from before this says none.
 *
 * On PGlite as `app_user`, through the real migrations. UUID family 00920007-…,
 * unused elsewhere in the repo.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LedgerRecord, MappingId, TenantId } from '@openmig/shared';
import { pgliteDriver, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';

const TENANT = '00920007-e29b-41d4-a716-446655440001' as TenantId;
const CONN = '00920007-e29b-41d4-a716-446655440011';
const BOX = '00920007-e29b-41d4-a716-446655440021';
const MAPPING = '00920007-e29b-41d4-a716-446655440031' as MappingId;

let driver: LedgerDriver;

const ledger = <T>(run: (l: PgLedger) => Promise<T>) => withTenant(driver, TENANT, async (db) => run(new PgLedger(db)));
const found = (key: string) => ledger((l) => l.find(TENANT, MAPPING, 'email', key));

const row = (key: string, more: Partial<LedgerRecord> = {}): LedgerRecord => ({
  tenantId: TENANT,
  mappingId: MAPPING,
  itemType: 'email',
  naturalKeyHash: key,
  contentHash: 'hash',
  targetId: '12',
  createdAt: '2026-12-31T00:00:00Z',
  status: 'copied',
  collection: 'INBOX.Werk.2024',
  ...more,
});

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'folders']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','imap','i','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','m@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  await sql(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status)
     VALUES ($1,$2,$3,'active')`,
    [MAPPING, TENANT, BOX],
  );
  // 120s: a PGlite cluster and the full migration chain, which a loaded runner has taken past 10s.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

describe('the folder a copy was put in', () => {
  it('comes back with the row, beside its id and the old account’s own name for the folder', async () => {
    const written = await ledger((l) => l.recordIfAbsent(row('first', { targetCollection: 'Werk/2024' })));
    expect(written).toMatchObject({ targetId: '12', targetCollection: 'Werk/2024', collection: 'INBOX.Werk.2024' });
    expect(await found('first')).toMatchObject({ targetId: '12', targetCollection: 'Werk/2024', collection: 'INBOX.Werk.2024' });
    expect(await sql(`SELECT target_ref FROM item WHERE natural_key_hash = 'first'`)).toEqual([
      { target_ref: { id: '12', in: 'Werk/2024' } },
    ]);
  });

  it('is that of the newest copy after a rewrite, and stays when the row alone is written again', async () => {
    await ledger((l) => l.recordIfAbsent(row('again', { targetCollection: 'Werk/2024' })));
    await ledger((l) => l.recordUpdate(row('again', { targetId: '40', targetCollection: 'Werk/2025', status: 'updated' })));
    expect(await found('again')).toMatchObject({ targetId: '40', targetCollection: 'Werk/2025' });
    // As the pass does for a version that changed and nothing else (`record-version`).
    const known = await found('again');
    await ledger((l) => l.recordUpdate({ ...known!, sourceVersion: 'kw:$seen' }));
    expect(await found('again')).toMatchObject({ targetId: '40', targetCollection: 'Werk/2025', sourceVersion: 'kw:$seen' });
  });

  it('stays through a try that failed, for the copy it speaks of is still there', async () => {
    await ledger((l) => l.recordIfAbsent(row('failing', { targetCollection: 'Werk/2024' })));
    await ledger((l) => l.recordFailure(row('failing', { targetId: '' }), 'the server was away'));
    expect(await found('failing')).toMatchObject({ status: 'failed', targetId: '12', targetCollection: 'Werk/2024' });
  });

  it('is absent on a row that said none', async () => {
    await ledger((l) => l.recordIfAbsent(row('older')));
    expect(await found('older')).not.toHaveProperty('targetCollection');
    expect(await sql(`SELECT target_ref FROM item WHERE natural_key_hash = 'older'`)).toEqual([{ target_ref: { id: '12' } }]);
  });
});

describe('where the copies of a folder are', () => {
  const homes = (mapping = MAPPING, domain: LedgerRecord['itemType'] = 'email') => ledger((l) => l.collectionHomes(TENANT, mapping, domain));

  it('is said folder by folder, with most of them first, and unknown where no row says it', async () => {
    await sql('DELETE FROM item WHERE mapping_id = $1', [MAPPING]);
    for (const [key, collection, targetCollection] of [
      ['s1', 'Verzonden items', 'Sent'],
      ['s2', 'Verzonden items', 'Sent'],
      ['s3', 'Verzonden items', 'Verzonden items'],
      ['i1', 'INBOX', 'INBOX'],
      ['o1', 'Werk', undefined],
      ['o2', 'Reizen', undefined],
      ['o3', 'Reizen', 'Reizen'],
    ] as const) {
      await ledger((l) => l.recordIfAbsent(row(key, { collection, ...(targetCollection ? { targetCollection } : {}) })));
    }
    await ledger((l) => l.recordFailure(row('f1', { collection: 'Mislukt', targetId: '' }), 'the server was away'));
    expect(Object.fromEntries(await homes())).toEqual({ 'Verzonden items': ['Sent', 'Verzonden items'], INBOX: ['INBOX'], Reizen: ['Reizen'] });
    // Of this migration and this data type alone.
    expect([...(await homes(MAPPING, 'calendar'))]).toEqual([]);
    expect([...(await homes('00920007-e29b-41d4-a716-446655440032' as MappingId))]).toEqual([]);
  });

  it('follows the copy, and not a letter that was moved in the old account since', async () => {
    await sql('DELETE FROM item WHERE mapping_id = $1', [MAPPING]);
    await ledger((l) => l.recordIfAbsent(row('moved', { collection: 'INBOX', targetCollection: 'INBOX' })));
    await ledger((l) => l.recordMove(TENANT, MAPPING, 'email', 'moved', 'Archief'));
    expect(Object.fromEntries(await homes())).toEqual({ INBOX: ['INBOX'] });
  });

  it('is in the address of a copy where it has one, and a calendar holds appointments and tasks', async () => {
    await sql('DELETE FROM item WHERE mapping_id = $1', [MAPPING]);
    const rows: ReadonlyArray<[LedgerRecord['itemType'], string, string, Partial<LedgerRecord>?]> = [
      ['calendar', '/old/work/', '/calendars/anna/work/1.ics'],
      ['calendar', '/old/work/', '/calendars/anna/work/2%2F3.ics'],
      ['calendar', '/old/work/', '/calendars/anna/work-2025/4.ics', { status: 'adopted' }],
      ['task', '/old/work/', '/calendars/anna/work/t.ics'],
      ['task', '/old/list/', '/calendars/anna/list/u.ics'],
      ['calendar', '/old/gone/', '/calendars/anna/gone/5.ics', { status: 'tombstoned' }],
      ['contact', '/old/people/', '/addressbooks/users/anna/people/6.vcf'],
      ['contact', '/old/friends/', 'c7', { targetCollection: 'book-2' }],
      ['contact', '/old/friends/', 'c8'],
    ];
    for (const [n, [itemType, collection, targetId, more]] of rows.entries()) {
      await ledger((l) => l.recordIfAbsent(row(`d${n}`, { itemType, collection, targetId, ...more })));
    }
    await ledger((l) => l.recordFailure(row('d9', { itemType: 'task', collection: '/old/failed/', targetId: '/calendars/anna/work/9.ics' }), 'refused'));
    const calendars = { '/old/work/': ['/calendars/anna/work/', '/calendars/anna/work-2025/'], '/old/list/': ['/calendars/anna/list/'] };
    expect(Object.fromEntries(await homes(MAPPING, 'calendar'))).toEqual(calendars);
    expect(Object.fromEntries(await homes(MAPPING, 'task'))).toEqual(calendars);
    expect(Object.fromEntries(await homes(MAPPING, 'contact'))).toEqual({ '/old/people/': ['/addressbooks/users/anna/people/'], '/old/friends/': ['book-2'] });
  });
});
