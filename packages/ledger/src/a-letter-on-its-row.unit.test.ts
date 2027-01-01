// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHEN A LETTER CAME IN, AND ITS NUMBERS, ON THE ROW OF ITS COPY (0092 T17, 2027-01-01).
 *
 * Several letters can have one Message-ID, and a mail server can give the number of one to another. So a row says when the
 * letter came in that its copy was made of. It stands beside the id in `target_ref`, so the database needs no change, and an
 * earlier release reads the id alone. And a number that is another letter's by now is taken off the row.
 *
 * PGlite as `app_user`, and the in-memory ledger beside it, which other tests take for it: the two give one answer. UUID
 * family 00920172-…, unused elsewhere.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, letterKeyHash, naturalKeyHash, type LedgerRecord } from '@openmig/shared';
import { MemoryLedger } from '../../core/src/__testing__/memory.ts';
import { pgliteDriver, PgLedger, runMigrations, withTenant, type LedgerDriver } from './index.ts';

const P = '00920172-e29b-41d4-a716-4466554424';
const TENANT = asTenantId(`${P}01`);
const MAPPING = asMappingId(`${P}02`);
const KEY = naturalKeyHash('<scan@printer.example>');
const NINE = '2027-01-01T09:00:00.000Z';

let driver: LedgerDriver;
let memory: MemoryLedger;
const sql = async (text: string, params: unknown[] = []) => {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
};
beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'letters']);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','m','{}'::jsonb,'connected')`, [`${P}11`, TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1,$2,$3,'user')`, [`${P}21`, TENANT, `${P}11`]);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [MAPPING, TENANT, `${P}21`]);
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(async () => {
  memory = new MemoryLedger();
  await sql('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
});

/** Asks both ledgers, and holds them to one answer. */
async function both<T>(ask: (ledger: PgLedger | MemoryLedger) => Promise<T>): Promise<T> {
  const real = await withTenant(driver, TENANT, (db) => ask(new PgLedger(db)));
  expect(await ask(memory)).toEqual(real);
  return real;
}
const row = (more: Partial<LedgerRecord> = {}): LedgerRecord => ({
  tenantId: TENANT, mappingId: MAPPING, itemType: 'email', naturalKeyHash: KEY, naturalKey: '<scan@printer.example>', collection: 'INBOX', contentHash: 'aa',
  targetId: '41', targetCollection: 'INBOX', createdAt: NINE, sizeBytes: 10, sourceVersion: 'kw:', status: 'copied', sourceRef: 'INBOX:3', arrivedAt: NINE, ...more,
});
/** What a row says of its letter. */
const of = (key = KEY) =>
  both(async (ledger) => {
    const found = await ledger.find(TENANT, MAPPING, 'email', key);
    return found && { arrivedAt: found.arrivedAt, sourceRef: found.sourceRef, movedRef: found.movedRef, targetId: found.targetId, targetCollection: found.targetCollection, status: found.status };
  });

describe('a letter, on the row of its copy', () => {
  it('says when it came in, wherever its row is read, and the id of its copy is what it was', async () => {
    const second = letterKeyHash(KEY, 'INBOX', 2);
    await both(async (ledger) => void (await ledger.recordIfAbsent(row())));
    await both(async (ledger) => void (await ledger.recordIfAbsent(row({ naturalKeyHash: second, placeOf: KEY, targetId: '42', sourceRef: 'INBOX:4', arrivedAt: '2027-01-02T09:00:00.000Z' }))));
    expect(await of()).toMatchObject({ arrivedAt: NINE, targetId: '41', targetCollection: 'INBOX' });
    const others = await both(async (ledger) => (await ledger.placesOf(TENANT, MAPPING, 'email', [KEY])).map(({ arrivedAt, targetId }) => [arrivedAt, targetId]));
    expect(others).toEqual([['2027-01-02T09:00:00.000Z', '42']]);
    expect((await both(async (ledger) => [...(await ledger.findMany(TENANT, MAPPING, 'email', [KEY])).values()].map(({ arrivedAt }) => arrivedAt)))).toEqual([NINE]);
    const [raw] = await sql(`SELECT target_ref FROM item WHERE natural_key_hash = $1`, [KEY]);
    expect(raw!.target_ref).toEqual({ id: '41', in: 'INBOX', arrived: NINE });
  });

  it('is put right once a pass found out which letter it is, and nothing else changes', async () => {
    // As a release before this one wrote it.
    await both(async (ledger) => void (await ledger.recordIfAbsent(row({ arrivedAt: undefined }))));
    const before = await of();
    expect(before).toMatchObject({ arrivedAt: undefined });
    await both(async (ledger) => ledger.recordArrival(TENANT, MAPPING, 'email', KEY, NINE));
    expect(await of()).toEqual({ ...before, arrivedAt: NINE });
    await both(async (ledger) => ledger.recordArrival(TENANT, MAPPING, 'email', KEY, '2027-01-03T09:00:00.000Z'));
    expect(await of()).toEqual({ ...before, arrivedAt: '2027-01-03T09:00:00.000Z' });
  });

  it('goes with the id it stands beside, where a release that does not know of it writes the row anew', async () => {
    await both(async (ledger) => void (await ledger.recordIfAbsent(row())));
    await both(async (ledger) => void (await ledger.recordUpdate(row({ targetId: '43', arrivedAt: undefined }))));
    expect(await of()).toMatchObject({ arrivedAt: undefined, targetId: '43' });
  });

  it('that could not be copied says it as well, and goes on saying it', async () => {
    const { status: _status, ...failed } = row({ targetId: '', targetCollection: undefined, contentHash: '' });
    for (let tries = 0; tries < 2; tries += 1) await both(async (ledger) => void (await ledger.recordFailure(failed, 'the server is away', { side: 'target' })));
    expect(await of()).toMatchObject({ arrivedAt: NINE, status: 'failed', targetId: '' });
  });

  it('loses a number that is another letter’s by now: the one of its first folder, or that of the folder it went to', async () => {
    await both(async (ledger) => void (await ledger.recordIfAbsent(row())));
    await both(async (ledger) => ledger.recordSourceRef(TENANT, MAPPING, 'email', KEY, null));
    expect(await of()).toMatchObject({ sourceRef: undefined, arrivedAt: NINE, targetId: '41' });
    await both(async (ledger) => ledger.recordMove(TENANT, MAPPING, 'email', KEY, 'Scans'));
    await both(async (ledger) => ledger.recordMovedRef(TENANT, MAPPING, 'email', KEY, 'Scans:1'));
    expect(await of()).toMatchObject({ movedRef: 'Scans:1' });
    await both(async (ledger) => ledger.recordMovedRef(TENANT, MAPPING, 'email', KEY, null));
    expect(await of()).toMatchObject({ movedRef: undefined });
  });
});
