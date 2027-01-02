// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A READ-BACK FROM BEFORE THE MIGRATION STARTED OVER (workplan 0190 T2, 2027-01-02). That a read-back came to its end is on its run's row, by
 * which *Confirmed* counts as done on the list of steps before a switch. Starting over cannot delete that row, for the bill counts it. So
 * one that began before says nothing any more, also where it ends after: it read copies that have gone since. On PGlite, through the
 * real migrations.
 */
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { asMappingId, asTenantId } from '@openmig/shared';
import { pgliteDriver, PgLedger, RunStore, runMigrations, withTenant, type PgDatabase } from '@openmig/ledger';
import { hasBeenReadBack } from './confirmed-list-read.ts';

const P = '0190b00e-e29b-41d4-a716-4466554400';
const TENANT = asTenantId(`${P}01`);
const [MINE, OTHER] = [asMappingId(`${P}31`), asMappingId(`${P}32`)];
const driver = pgliteDriver({ role: 'app_user' });
const db = <T>(run: (handle: PgDatabase) => Promise<T>): Promise<T> => withTenant(driver, TENANT, run);
const sql = async (text: string, params: unknown[] = []): Promise<void> => {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
};

beforeAll(async () => {
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'read back']);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name) VALUES ($1,$2,'source','imap','x')`, [`${P}11`, TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1,$2,$3,'user')`, [`${P}21`, TENANT, `${P}11`]);
  for (const id of [MINE, OTHER]) await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_folder_prefix) VALUES ($1,$2,$3,$4)`, [id, TENANT, `${P}21`, id]);
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(async () => {
  await sql('DELETE FROM run WHERE tenant_id = $1', [TENANT]);
  await sql('DELETE FROM cursor WHERE tenant_id = $1', [TENANT]);
});

const readBack = (mappingId = MINE, since = new Date(Date.now() + 1)) =>
  db(async (handle) => {
    const runs = new RunStore(handle);
    const stats = { readBack: { id: 'one', since: since.toISOString(), before: 0 } };
    const id = await runs.startRun({ tenantId: TENANT, mappingId, kind: 'confirm', trigger: 'manual', stats });
    return () => db((later) => new RunStore(later).finishRun(id, 'succeeded', stats));
  });
const isDone = (mappingId = MINE) => db((handle) => hasBeenReadBack(handle, TENANT, mappingId));
const startsOver = () => db((handle) => new PgLedger(handle).aboutToStartOver(TENANT, MINE, ['email']));
const aMoment = () => new Promise((resolve) => setTimeout(resolve, 5));

it('counts for nothing once the migration starts over, and for another migration as it did', async () => {
  for (const mapping of [MINE, OTHER]) await (await readBack(mapping))();
  expect([await isDone(), await isDone(OTHER)]).toEqual([true, true]);
  await aMoment();
  await startsOver();
  expect([await isDone(), await isDone(OTHER)]).toEqual([false, true]);
});

it('nor does one that was under way then, whenever it ends', async () => {
  const ends = await readBack();
  await aMoment();
  await startsOver();
  await aMoment();
  await ends();
  expect(await isDone()).toBe(false);
  // Nor a later part of it: it goes on from where the first one began.
  await (await readBack(MINE, new Date(Date.now() - 60_000)))();
  expect(await isDone()).toBe(false);
});

it('and one that began after it counts', async () => {
  await startsOver();
  await aMoment();
  await (await readBack())();
  expect(await isDone()).toBe(true);
});
