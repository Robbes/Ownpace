// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LARGE FILE WHOSE ROW SAYS THAT IT IS EMPTY (0058 T24, 2027-01-01).
 *
 * An earlier release kept the fingerprint of no content for some large files. The copies are whole. Whoever reads such a row
 * takes it for one without a fingerprint: nothing is compared with it, and a file that moved is not paired by it. A file
 * that has no content keeps its own. UUID family 00580240-…, unused elsewhere.
 */
import { afterAll, beforeAll, expect, it } from 'vitest';
import { asMappingId, asTenantId, fileContentHash, fileNaturalKeyHash } from '@openmig/shared';
import { ConfirmationStore, createLedgerVerificationReader, pgliteDriver, PgLedger, runMigrations, withTenant, type LedgerDriver } from './index.ts';

const P = '00580240-e29b-41d4-a716-4466554424';
const TENANT = asTenantId(`${P}01`);
const MAPPING = asMappingId(`${P}02`);
const OF_NOTHING = fileContentHash(new Uint8Array(0));

let driver: LedgerDriver;
beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  const conn = await driver.acquire();
  try {
    await conn.query('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'a fingerprint of nothing']);
    await conn.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','webdav','d','{}'::jsonb,'connected')`, [`${P}11`, TENANT]);
    await conn.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1,$2,$3,'user')`, [`${P}21`, TENANT, `${P}11`]);
    await conn.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [MAPPING, TENANT, `${P}21`]);
  } finally {
    await conn.release();
  }
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});

it('is a row without a fingerprint to everybody who compares with one', async () => {
  const files = { 'film.mov': [OF_NOTHING, 9_000_000], 'empty.txt': [OF_NOTHING, 0], 'notes.txt': ['aa', 5] } as const;
  const said = await withTenant(driver, TENANT, async (db) => {
    const ledger = new PgLedger(db);
    for (const [path, [contentHash, sizeBytes]] of Object.entries(files)) {
      await ledger.recordIfAbsent({ tenantId: TENANT, mappingId: MAPPING, itemType: 'file', naturalKeyHash: fileNaturalKeyHash(path), naturalKey: path, collection: '/', contentHash, sizeBytes, targetId: path, createdAt: '2027-01-01T00:00:00Z', status: 'copied' });
    }
    const nameOf = new Map(Object.keys(files).map((path) => [fileNaturalKeyHash(path), path]));
    const byName = (rows: ReadonlyArray<{ readonly naturalKeyHash: string; readonly contentHash: string | null }>) => Object.fromEntries(rows.map((row) => [nameOf.get(row.naturalKeyHash), row.contentHash]));
    const toConfirm = [];
    for await (const one of new ConfirmationStore(db).itemsToConfirm({ tenantId: TENANT, mappingId: MAPPING, domain: 'file' } as never)) toConfirm.push(one);
    return {
      sampled: byName(await createLedgerVerificationReader({ db }).getSamples(TENANT, MAPPING, 'file', 10)),
      placed: byName(await ledger.placedItems(TENANT, MAPPING, 'file')),
      confirmed: byName(toConfirm.flat() as never),
    };
  });
  expect(said).toEqual({
    sampled: { 'film.mov': '', 'empty.txt': OF_NOTHING, 'notes.txt': 'aa' },
    placed: { 'film.mov': '', 'empty.txt': OF_NOTHING, 'notes.txt': 'aa' },
    confirmed: { 'film.mov': null, 'empty.txt': OF_NOTHING, 'notes.txt': 'aa' },
  });
});
