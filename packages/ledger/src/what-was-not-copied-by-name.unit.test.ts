// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT WAS NOT COPIED, BY NAME AND WITH WHY (2026-12-30).
 *
 * An item somebody leaves behind goes off the queue of failures, and the
 * report only counted it. The mail of a finished migration says that the
 * report names it. `listNotCopied` is what the report names it from:
 *
 *  1. by data type and by the reason its last refusal was filed under, the
 *     largest reason of a data type first, the items by name;
 *  2. each reason with its whole count, and only the first of its items: a
 *     decision over a whole group leaves thousands behind at once;
 *  3. a row with no reason, and one with a reason a newer build wrote, are one
 *     group: this build knows neither;
 *  4. only the statuses asked for: an item still tried is on a page of its own
 *     until the migration is finished;
 *  5. of this migration, and of no other.
 *
 * PGlite as `app_user`, as the managed service and the appliance run it, and
 * the in-memory ledger beside it, which other tests take for it: the two give
 * one answer. The names are invented. UUID family 0110f500-…, unused elsewhere.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { MemoryLedger } from '../../core/src/__testing__/memory.ts';
import type { FailureCategory, LedgerRecord, MappingId, NotCopied, NotCopiedStatus, TenantId } from '@openmig/shared';
import { pgliteDriver, runMigrations, withTenant, PgLedger } from './index.ts';
import type { LedgerDriver } from './index.ts';

const P = '0110f500-e29b-41d4-a716-4466554400';
const TENANT = `${P}01` as TenantId;
const CONN = `${P}11`;
const BOX = `${P}21`;
const MAPPING = `${P}31` as MappingId;
const ANOTHER = `${P}32` as MappingId;

let driver: LedgerDriver;
let memory: MemoryLedger;

const sql = async (text: string, params: unknown[] = []): Promise<void> => {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
};

interface An {
  readonly path: string;
  readonly because: FailureCategory;
  readonly domain?: LedgerRecord['itemType'];
  readonly mapping?: MappingId;
  readonly leave?: boolean;
}

/** One item that failed for `because`, and unless `leave` is false, left behind: in both ledgers. */
async function notCopied({ path, because, domain = 'file', mapping = MAPPING, leave = true }: An): Promise<void> {
  const folder = path.split('/').slice(0, -1).join('/');
  const row: LedgerRecord = {
    tenantId: TENANT,
    mappingId: mapping,
    itemType: domain,
    naturalKeyHash: `hash of ${path}`,
    naturalKey: path,
    contentHash: '',
    targetId: '',
    createdAt: new Date().toISOString(),
    collection: folder,
    status: 'failed',
  };
  const said = { category: because, park: true } as const;
  await withTenant(driver, TENANT, async (db) => {
    const ledger = new PgLedger(db);
    await ledger.recordFailure(row, `refused ${path}`, said);
    if (leave) await ledger.resolveFailure(TENANT, mapping, row.naturalKeyHash, 'accept');
  });
  await memory.recordFailure(row, `refused ${path}`, said);
  if (leave) await memory.resolveFailure(TENANT, mapping, row.naturalKeyHash, 'accept');
}

/** Both ledgers' answer: the same one, or the case fails here. */
async function asked(statuses: ReadonlyArray<NotCopiedStatus> = ['left_behind'], perReason = 10) {
  const says = (groups: ReadonlyArray<NotCopied>) =>
    groups.map((g) => ({ of: `${g.domain} ${g.category}`, count: g.count, names: g.items.map((i) => i.displayName ?? '-') }));
  const real = await withTenant(driver, TENANT, (db) => new PgLedger(db).listNotCopied(TENANT, MAPPING, { statuses, perReason }));
  expect(says(await memory.listNotCopied(TENANT, MAPPING, { statuses, perReason }))).toEqual(says(real));
  return { groups: says(real), real };
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'by name']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','dropbox','d','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  for (const mapping of [MAPPING, ANOTHER]) {
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [mapping, TENANT, BOX]);
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  memory = new MemoryLedger();
  await sql('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
});

describe('what was not copied, by name and with why', () => {
  it('by data type and reason, the largest reason first, and the items by name (1)', async () => {
    await notCopied({ path: 'Videos/2019/trip.mp4', because: 'too_large' });
    await notCopied({ path: 'Videos/2019/a day out.mp4', because: 'too_large' });
    await notCopied({ path: 'Forms/survey', because: 'source_refused' });
    await notCopied({ path: 'uid-7', because: 'target_refused', domain: 'contact' });
    const { groups, real } = await asked();
    expect(groups).toEqual([
      { of: 'contact target_refused', count: 1, names: ['-'] },
      // By how many, and not by the alphabet.
      { of: 'file too_large', count: 2, names: ['a day out.mp4', 'trip.mp4'] },
      { of: 'file source_refused', count: 1, names: ['survey'] },
    ]);
    // With what the report shows beside a name: the folder, and what was recorded.
    expect(real[1]!.items[1]).toMatchObject({ collection: 'Videos/2019', lastError: 'refused Videos/2019/trip.mp4' });
  });

  it('counts them all, and hands over only the first of each reason (2)', async () => {
    for (let i = 0; i < 7; i++) await notCopied({ path: `Forms/form ${i}`, because: 'source_refused' });
    await notCopied({ path: 'big.mp4', because: 'too_large' });
    expect((await asked(['left_behind'], 3)).groups).toEqual([
      { of: 'file source_refused', count: 7, names: ['form 0', 'form 1', 'form 2'] },
      { of: 'file too_large', count: 1, names: ['big.mp4'] },
    ]);
  });

  it('reads no reason, and one a newer build wrote, as one: not known (3)', async () => {
    for (const path of ['one', 'two', 'three']) await notCopied({ path, because: 'unknown' });
    await sql(`UPDATE item SET last_error_category = NULL WHERE natural_key = 'one'`);
    await sql(`UPDATE item SET last_error_category = 'a_reason_of_next_year' WHERE natural_key = 'two'`);
    expect((await asked()).groups).toEqual([{ of: 'file unknown', count: 3, names: ['one', 'three', 'two'] }]);
    // The first of them stay the first, whichever the row says.
    expect((await asked(['left_behind'], 2)).groups).toEqual([{ of: 'file unknown', count: 3, names: ['one', 'three'] }]);
  });

  it('only the statuses asked for, and nothing where none is asked (4)', async () => {
    await notCopied({ path: 'left', because: 'too_large' });
    await notCopied({ path: 'still tried', because: 'too_large', leave: false });
    expect((await asked()).groups).toEqual([{ of: 'file too_large', count: 1, names: ['left'] }]);
    expect((await asked(['left_behind', 'failed'])).groups).toEqual([{ of: 'file too_large', count: 2, names: ['left', 'still tried'] }]);
    expect((await asked([])).groups).toEqual([]);
  });

  it('of this migration alone (5)', async () => {
    await notCopied({ path: 'of the other', because: 'too_large', mapping: ANOTHER });
    expect((await asked()).groups).toEqual([]);
  });
});
