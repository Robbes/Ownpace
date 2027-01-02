// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAILURE THAT ENDED, SINCE ITS FILE IS THERE NO MORE (0058 T21, 2026-12-31).
 *
 * The pass is in core (`a-failure-whose-file-is-gone`), over a stand-in for the ledger. Here is what it
 * asks of the ledger on the real schema, and the whole of it over the real tables: a file that the new
 * account refused and that has another name in the old one since, and one that was thrown away.
 *
 * UUID family 0058a21d-e29b-41d4-a716-4466554402XX.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runFileSync } from '@openmig/core';
import { DELETION_CONFIRMATIONS, fileNaturalKeyHash } from '@openmig/shared';
import type { DiscoveryDomain, FileSource, FileTargetWriter, LedgerRecord, MappingId, RawFileItem, TenantId } from '@openmig/shared';
import { ConfirmationStore, createLedgerVerificationReader, PgCursorStore, pgliteDriver, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';

const P = '0058a21d-e29b-41d4-a716-4466554402';
const TENANT = `${P}01` as TenantId;
const OTHER_TENANT = `${P}02` as TenantId;
const MAPPING = `${P}31` as MappingId;
const OTHER_MAPPING = `${P}32` as MappingId;

let driver: LedgerDriver;

async function sql<T = unknown>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  for (const [tenant, n] of [[TENANT, 1], [OTHER_TENANT, 2]] as const) {
    await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [tenant, `ended ${n}`]);
    await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','webdav','w','{}'::jsonb,'connected')`, [`${P}1${n}`, tenant]);
    await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user',$4)`, [`${P}2${n}`, tenant, `${P}1${n}`, `m${n}@example.invalid`]);
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [`${P}3${n}`, tenant, `${P}2${n}`]);
  }
  // 120s: a PGlite cluster and the full migration chain, which a loaded runner has taken past 10s.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM item WHERE mapping_id IN ($1, $2)', [MAPPING, OTHER_MAPPING]);
  await sql('DELETE FROM cursor WHERE mapping_id IN ($1, $2)', [MAPPING, OTHER_MAPPING]);
});

const as = <T>(work: (ledger: PgLedger) => Promise<T>, tenant = TENANT) => withTenant(driver, tenant, async (db) => work(new PgLedger(db)));
const key = fileNaturalKeyHash;
const row = (path: string, more: Partial<LedgerRecord> = {}): LedgerRecord => ({
  tenantId: TENANT, mappingId: MAPPING, itemType: 'file', naturalKeyHash: key(path), naturalKey: path, contentHash: '', targetId: '', createdAt: '2026-12-01T00:00:00Z', sizeBytes: 0, status: 'failed',
  collection: 'Work', sourceRef: `ref of ${path}`, ...more,
});
const failed = (path: string, more: Partial<LedgerRecord> = {}) => as((ledger) => ledger.recordFailure(row(path, more), 'PUT failed: 403', { side: 'target' }), more.tenantId ?? TENANT);
const find = async (path: string) => (await as((ledger) => ledger.find(TENANT, MAPPING, 'file', key(path))))!;
const end = (path: string, by?: string, domain: DiscoveryDomain = 'file') => as((ledger) => ledger.endFailure(TENANT, MAPPING, domain, key(path), by));

describe('a failure that is ended', () => {
  it('is on the page no more, was never copied, and says which name took over', async () => {
    await failed('Work/con.txt');
    await as((ledger) => ledger.recordAbsent(TENANT, MAPPING, 'file', key('Work/con.txt')));
    expect(await end('Work/con.txt', key('Work/connection.txt'))).toBe(true);
    expect(await find('Work/con.txt')).toMatchObject({ status: 'superseded', supersededByNaturalKeyHash: key('Work/connection.txt'), targetId: '' });
    expect((await find('Work/con.txt')).absentPasses ?? 0, 'a run of absences that is over').toBe(0);
    expect(await as((ledger) => ledger.listFailures(TENANT, MAPPING, 'file'))).toEqual([]);
    expect(await as((ledger) => ledger.placedItems(TENANT, MAPPING, 'file'))).toEqual([]);
    expect(await withTenant(driver, TENANT, async (db) => createLedgerVerificationReader({ db }).countItems(TENANT, MAPPING, 'file')), 'the check expects nothing').toBe(0);
    // The list that somebody empties the old account by called it *Never placed*, with its file in the new account under the other name.
    expect(await withTenant(driver, TENANT, async (db) => new ConfirmationStore(db).rowsFor({ tenantId: TENANT, mappingId: MAPPING }))).toEqual([]);
  });

  it('where nothing did, says nothing of it', async () => {
    await failed('Work/con.txt');
    expect(await end('Work/con.txt')).toBe(true);
    expect((await find('Work/con.txt')).supersededByNaturalKeyHash).toBeUndefined();
    expect(await end('Work/con.txt'), 'once').toBe(false);
  });

  it('is one again when its file is back and is refused again', async () => {
    await failed('Work/con.txt');
    await end('Work/con.txt', key('Work/connection.txt'));
    await failed('Work/con.txt');
    expect(await find('Work/con.txt')).toMatchObject({ status: 'failed' });
    expect((await find('Work/con.txt')).supersededByNaturalKeyHash).toBeUndefined();
  });
});

describe('where what could not be copied is now (0092 T32)', () => {
  const metAt = (path: string, place: { collection: string; sourceRef?: string }, domain: DiscoveryDomain = 'file') => as((ledger) => ledger.recordFailurePlace(TENANT, MAPPING, domain, key(path), place));

  it('is put on its row, and a try is not counted for it', async () => {
    await failed('Work/con.txt');
    await metAt('Work/con.txt', { collection: 'Home', sourceRef: 'another' });
    expect(await find('Work/con.txt')).toMatchObject({ status: 'failed', collection: 'Home', sourceRef: 'another', attemptCount: 1 });
    await metAt('Work/con.txt', { collection: 'Work' });
    expect(await find('Work/con.txt'), 'of a source that gives no handle').toMatchObject({ collection: 'Work', sourceRef: 'another' });
  });

  it('but not on one that has a copy, is no failure, or is of another data type', async () => {
    await as((ledger) => ledger.recordIfAbsent(row('Work/list.txt', { status: 'copied', targetId: 'c-1', contentHash: 'one' })));
    await metAt('Work/list.txt', { collection: 'Home' });
    await failed('Work/list.txt');
    await metAt('Work/list.txt', { collection: 'Home' });
    expect(await find('Work/list.txt')).toMatchObject({ collection: 'Work', targetId: 'c-1' });
    await failed('Work/con.txt');
    await metAt('Work/con.txt', { collection: 'Home' }, 'contact');
    expect(await find('Work/con.txt')).toMatchObject({ collection: 'Work' });
  });
});

describe('a failure whose file was missed once', () => {
  const missed = async () => as((ledger) => ledger.recordAbsent(TENANT, MAPPING, 'file', key('Work/con.txt')));
  const told = (options?: { everyClaim: boolean }) => as((ledger) => ledger.listDeletions(TENANT, MAPPING, 'file', options));

  it('is on no list of what was deleted: there is no copy of it. The pass finds the count, to take it back', async () => {
    await failed('Work/con.txt');
    expect(await missed()).toBe(1);
    expect(await told()).toEqual([]);
    expect((await told({ everyClaim: true })).map(({ naturalKeyHash }) => naturalKeyHash)).toEqual([key('Work/con.txt')]);
    await as((ledger) => ledger.clearAbsent(TENANT, MAPPING, 'file', key('Work/con.txt')));
    expect(await missed(), 'from the beginning').toBe(1);
  });

  it('is on it where a copy is there, to which a change could not be written', async () => {
    await as((ledger) => ledger.recordIfAbsent(row('Work/con.txt', { status: 'copied', targetId: 'c-1', contentHash: 'one' })));
    await failed('Work/con.txt');
    await missed();
    expect(await told()).toMatchObject([{ naturalKeyHash: key('Work/con.txt'), confirmed: false }]);
  });
});

describe('what is not ended', () => {
  it('a copy to which a change could not be written: it is there', async () => {
    await as((ledger) => ledger.recordIfAbsent(row('Work/list.txt', { status: 'copied', targetId: 'c-1', contentHash: 'one' })));
    await failed('Work/list.txt');
    expect(await end('Work/list.txt')).toBe(false);
    expect(await find('Work/list.txt')).toMatchObject({ status: 'failed', targetId: 'c-1' });
  });

  it.each(['copied', 'left_behind', 'adopted'] as const)('one that is %s', async (status) => {
    await as((ledger) => ledger.recordIfAbsent(row('Work/a.txt', { status })));
    expect(await end('Work/a.txt')).toBe(false);
    expect((await find('Work/a.txt')).status).toBe(status);
  });

  it('one of another data type, or of another organisation', async () => {
    await failed('Work/con.txt');
    await failed('Work/con.txt', { tenantId: OTHER_TENANT, mappingId: OTHER_MAPPING });
    expect(await end('Work/con.txt', undefined, 'contact')).toBe(false);
    expect(await end('Work/con.txt')).toBe(true);
    expect((await as((ledger) => ledger.listFailures(OTHER_TENANT, OTHER_MAPPING), OTHER_TENANT)).length).toBe(1);
  });
});

it('over the real tables: one that has another name since, and one that was thrown away, are failures no more', async () => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
  let files = ['Work/con.txt', 'Work/nul.txt', 'Work/plan.txt'];
  const item = (path: string): RawFileItem['item'] => ({ path, name: path.split('/').pop()!, isDirectory: false, size: path.length, modifiedAt: '2026-06-19T09:00:00Z', sourceRef: path.replace(/con(nection)?\.txt/, 'the same one'), etag: 'v1' });
  const source = {
    listFolders: async () => [{ path: 'Work' }],
    listSince: async () => ({ items: files.map((path) => ({ item: item(path) })), nextCursor: { value: 'read' } }),
    listKeys: async () => files,
    fetch: async (listed: RawFileItem['item']) => ({ item: listed, content: new TextEncoder().encode(listed.path) }),
  } as unknown as FileSource;
  const target = {
    ensureDirectory: async () => 'Work',
    upsertFile: async (_folder: string, { item: { path } }: RawFileItem) => {
      if (/con\.txt|nul\.txt/.test(path)) throw new Error('PUT failed with status 403: this name is not allowed here');
      return { targetId: path, created: true };
    },
  } as unknown as FileTargetWriter;
  const pass = () =>
    withTenant(driver, TENANT, async (db) =>
      runFileSync({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger: new PgLedger(db), cursors: new PgCursorStore(db), sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true }),
    );
  const notCopied = async () => (await as((ledger) => ledger.listFailures(TENANT, MAPPING, 'file'))).length;
  expect(await pass()).toMatchObject({ created: 1, failed: 2 });
  files = ['Work/connection.txt', 'Work/plan.txt'];
  expect(await pass()).toMatchObject({ created: 1, failed: 0, superseded: 1 });
  expect(await notCopied()).toBe(1);
  for (let i = 1; i < DELETION_CONFIRMATIONS; i += 1) await pass();
  expect(await notCopied()).toBe(0);
  expect(await as((ledger) => ledger.listDeletions(TENANT, MAPPING, 'file'))).toEqual([]);
  expect((await find('Work/con.txt')).supersededByNaturalKeyHash).toBe(key('Work/connection.txt'));
  vi.restoreAllMocks();
});
