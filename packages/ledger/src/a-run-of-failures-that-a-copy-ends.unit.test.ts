// Copyright 2027 The Ownpace authors (Apache-2.0)
/**
 * A RUN OF FAILURES THAT A COPY ENDS, on the real table (0125 T9).
 *
 * After five failures an item waits for its owner. They are five in a row: a copy that is written from the same item of the old
 * account ends the run. One that is written from another item to the same row does not, for then the one that is refused would be tried for
 * ever (`five-failures-in-a-row.unit.test.ts`, in core, with whole passes over the in-memory ledger that mirrors this one).
 *
 * UUID family 0125a900-…, unused elsewhere in the repo.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { LedgerRecord, MappingId, TenantId } from '@openmig/shared';
import { pgliteDriver, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';

const TENANT = '0125a900-e29b-41d4-a716-446655440001' as TenantId;
const MAPPING = '0125a900-e29b-41d4-a716-446655440031' as MappingId;
let driver: LedgerDriver;
const ledger = <T>(run: (l: PgLedger) => Promise<T>) => withTenant(driver, TENANT, async (db) => run(new PgLedger(db)));
const sql = async (text: string, params: unknown[] = []): Promise<void> => {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
};

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'a run of failures']);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','google','g','{}'::jsonb,'connected')`, ['0125a900-e29b-41d4-a716-446655440011', TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`, ['0125a900-e29b-41d4-a716-446655440021', TENANT, '0125a900-e29b-41d4-a716-446655440011']);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [MAPPING, TENANT, '0125a900-e29b-41d4-a716-446655440021']);
  // 120s: a PGlite cluster and the full migration chain, which a loaded runner has taken past 10s.
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(() => sql('DELETE FROM item'));

const KEY = 'a'.repeat(64);
/** An appointment, as a pass writes it down from the item under that handle, or from one without a handle. */
const from = (sourceRef?: string): LedgerRecord => ({
  tenantId: TENANT, mappingId: MAPPING, itemType: 'calendar', naturalKeyHash: KEY, naturalKey: 'meeting', contentHash: 'c1', targetId: '/new/meeting.ics',
  createdAt: '2027-01-02T00:00:00Z', sizeBytes: 10, status: 'updated', collection: 'Mine', ...(sourceRef === undefined ? {} : { sourceRef }),
});
const row = async () => (await ledger((l) => l.find(TENANT, MAPPING, 'calendar', KEY)))!;
const fails = async (times: number, sourceRef?: string, options: { park?: boolean } = {}) => {
  for (let n = 0; n < times; n += 1) await ledger((l) => l.recordFailure(from(sourceRef), '503', options));
};

describe('the tries of an item', () => {
  it.each([['/old/a.ics'], [undefined]])('are over once it is written, also where it waited for its owner (its handle: %s)', async (handle) => {
    await ledger((l) => l.recordIfAbsent({ ...from(handle), status: 'copied' }));
    await fails(4, handle);
    await fails(1, handle, { park: true });
    expect(await row()).toMatchObject({ status: 'failed', attemptCount: 5, parkedAt: expect.any(String) });
    await ledger((l) => l.recordUpdate(from(handle)));
    expect(await row()).toMatchObject({ status: 'updated', attemptCount: 0 });
    expect((await row()).parkedAt).toBeUndefined();
    await fails(1, handle);
    expect(await ledger((l) => l.listFailures(TENANT, MAPPING))).toMatchObject([{ attempts: 1, needsDecision: false }]);
  });

  it('go on where another item is written to its row, one or two of them', async () => {
    await ledger((l) => l.recordIfAbsent({ ...from('/old/a.ics'), status: 'copied' }));
    for (let n = 1; n <= 5; n += 1) {
      await fails(1, '/old/a.ics');
      expect(await ledger((l) => l.listFailures(TENANT, MAPPING)), String(n)).toMatchObject([{ attempts: n, needsDecision: n === 5 }]);
      if (n < 5) for (const other of ['/old/b.ics', '/old/c.ics']) await ledger((l) => l.recordUpdate(from(other)));
    }
  });

  it('are kept by a row that is written down as failed', async () => {
    await ledger((l) => l.recordIfAbsent({ ...from('/old/a.ics'), status: 'copied' }));
    await fails(3, '/old/a.ics');
    await ledger((l) => l.recordUpdate({ ...from('/old/a.ics'), status: 'failed' }));
    expect(await row()).toMatchObject({ status: 'failed', attemptCount: 3 });
  });
});
