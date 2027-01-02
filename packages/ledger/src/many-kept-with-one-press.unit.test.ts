// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * MANY LEFT AS THEY ARE WITH ONE PRESS, against a real database (workplan 0164
 * T6).
 *
 * *Keep all copies*, *Leave them all where they are* and *Migrate without all
 * of these* send the keys of the rows on the page, hundreds in one request. What may be closed is a rule in
 * SQL, and the page is older than the database by the time somebody presses:
 * one of those rows was decided in another window, another came back in the
 * old account. So, on PGlite as `app_user`, through the real migrations:
 *
 *  1. every state a row can be in, closed or passed over, for deleted items and
 *     for moved ones, and the same rows pressed one by one come out the same;
 *  2. a decision that was made keeps its own time;
 *  3. a key twice is one row, a key of no row is none, and a row under the same
 *     key in another migration, or another organisation, is not touched;
 *  4. as many as one request may hold, in one statement.
 *
 * UUID family 0164a600-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { DELETION_CONFIRMATIONS, KEPT_AT_ONCE, type MappingId, type TenantId } from '@openmig/shared';
import { pgliteDriver, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';

const TENANT = '0164a600-e29b-41d4-a716-446655440001' as TenantId;
const OTHER_TENANT = '0164a600-e29b-41d4-a716-446655440002' as TenantId;
const MAPPING = '0164a600-e29b-41d4-a716-446655440031' as MappingId;
/** A second migration of the same organisation, with the same rows under the same keys. */
const TWIN = '0164a600-e29b-41d4-a716-446655440032' as MappingId;
const ELSEWHERE = '0164a600-e29b-41d4-a716-446655440033' as MappingId;

let driver: LedgerDriver;

const ledger = <T>(run: (l: PgLedger) => Promise<T>) =>
  withTenant(driver, TENANT, async (db) => run(new PgLedger(db)));

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

/** When something was decided before the press of these tests. */
const LONG_AGO = '2026-12-01T09:00:00.000Z';

/** One copied item, in the state these columns say. */
async function item(mapping: string, key: string, columns: Record<string, unknown>, tenant: string = TENANT): Promise<void> {
  const all: Record<string, unknown> = {
    tenant_id: tenant,
    mapping_id: mapping,
    domain: 'file',
    collection: 'Foto',
    natural_key: key,
    natural_key_hash: key,
    status: 'copied',
    ...columns,
  };
  const names = Object.keys(all);
  await sql(
    `INSERT INTO item (${names.join(', ')}) VALUES (${names.map((_, i) => `$${i + 1}`).join(', ')})`,
    Object.values(all),
  );
}

/** Which rows of a migration are decided, and when, by key. */
async function decided(mapping: string, column: 'deletion_acknowledged_at' | 'move_acknowledged_at') {
  const rows = await sql(
    `SELECT natural_key_hash AS key, ${column} AS at FROM item WHERE mapping_id = $1 AND ${column} IS NOT NULL ORDER BY 1`,
    [mapping],
  );
  return Object.fromEntries(rows.map((r) => [String(r.key), new Date(r.at as string).toISOString()]));
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  for (const { tenant, name, conn, box, mappings } of [
    {
      tenant: TENANT,
      name: 'many',
      conn: '0164a600-e29b-41d4-a716-446655440011',
      box: '0164a600-e29b-41d4-a716-446655440021',
      mappings: [MAPPING, TWIN],
    },
    {
      tenant: OTHER_TENANT,
      name: 'elsewhere',
      conn: '0164a600-e29b-41d4-a716-446655440012',
      box: '0164a600-e29b-41d4-a716-446655440022',
      mappings: [ELSEWHERE],
    },
  ]) {
    await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [tenant, name]);
    await sql(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1,$2,'source','google','g','{}'::jsonb,'connected')`,
      [conn, tenant],
    );
    await sql(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
       VALUES ($1,$2,$3,'user','m@example.invalid')`,
      [box, tenant, conn],
    );
    for (const mapping of mappings) {
      await sql(
        `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`,
        [mapping, tenant, box],
      );
    }
  }
  // 120s: a PGlite cluster and the full migration chain, which a loaded runner has taken past 10s.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM item');
});

/** A row's state by the time of the press, and whether *keep* closes it. */
type State = { readonly columns: Record<string, unknown>; readonly closes: boolean };

const DELETED: Record<string, State> = {
  'reported by the old account': { columns: { deletion_reported_at: LONG_AGO }, closes: true },
  'in the bin there': { columns: { deletion_trashed_at: LONG_AGO }, closes: true },
  'missing often enough': { columns: { absent_passes: DELETION_CONFIRMATIONS }, closes: true },
  'an earlier export': { columns: { superseded_by_natural_key_hash: 'the-new-name' }, closes: true },
  'missing once, and only watched': { columns: { absent_passes: DELETION_CONFIRMATIONS - 1 }, closes: false },
  'back in the old account': { columns: {}, closes: false },
  'a failure that closed under another name': {
    columns: { status: 'superseded', superseded_by_natural_key_hash: 'the-new-name' },
    closes: false,
  },
  'kept before': { columns: { deletion_reported_at: LONG_AGO, deletion_acknowledged_at: LONG_AGO }, closes: false },
};

const MOVED: Record<string, State> = {
  'a mail in another folder': { columns: { domain: 'email', moved_to_collection: 'Archief', moved_recorded_at: LONG_AGO }, closes: true },
  'a file under another name': {
    columns: { moved_to_collection: 'Foto', moved_to_natural_key_hash: 'the-new-name', moved_recorded_at: LONG_AGO },
    closes: true,
  },
  'back where it was': { columns: {}, closes: false },
  'left there before': {
    columns: { moved_to_collection: 'Archief', moved_recorded_at: LONG_AGO, move_acknowledged_at: LONG_AGO },
    closes: false,
  },
  'a file whose old copy is gone already': {
    columns: {
      status: 'tombstoned',
      moved_to_collection: 'Archief',
      moved_to_natural_key_hash: 'the-new-place',
      moved_recorded_at: LONG_AGO,
      deletion_applied_at: LONG_AGO,
    },
    closes: false,
  },
};

describe.each([
  {
    what: 'deleted items',
    states: DELETED,
    column: 'deletion_acknowledged_at' as const,
    many: (keys: readonly string[], mapping: MappingId) => ledger((l) => l.keepDeletions(TENANT, mapping, keys)),
    one: (key: string, mapping: MappingId) => ledger((l) => l.resolveDeletion(TENANT, mapping, key, 'keep')),
    open: { deletion_reported_at: LONG_AGO },
  },
  {
    what: 'moved items',
    states: MOVED,
    column: 'move_acknowledged_at' as const,
    many: (keys: readonly string[], mapping: MappingId) => ledger((l) => l.keepMoves(TENANT, mapping, keys)),
    one: (key: string, mapping: MappingId) => ledger((l) => l.resolveMove(TENANT, mapping, key, 'keep')),
    open: { moved_to_collection: 'Archief', moved_recorded_at: LONG_AGO },
  },
])('$what', ({ states, column, many, one, open }) => {
  const keys = Object.keys(states);
  const closing = keys.filter((key) => states[key]!.closes).sort();

  it('closes what is open and passes over the rest, as a press on each row does', async () => {
    for (const mapping of [MAPPING, TWIN]) for (const key of keys) await item(mapping, key, states[key]!.columns);

    expect(await many(keys, MAPPING)).toBe(closing.length);
    const pressed: string[] = [];
    for (const key of keys) if (await one(key, TWIN)) pressed.push(key);
    expect(pressed.sort()).toEqual(closing);

    const [together, apart] = [await decided(MAPPING, column), await decided(TWIN, column)];
    expect(Object.keys(together)).toEqual(Object.keys(apart));
    for (const key of closing) expect(together[key], key).not.toBe(LONG_AGO);
    // What was decided before keeps the time it was decided.
    const before = keys.filter((key) => !states[key]!.closes && together[key] !== undefined);
    expect(before.length).toBe(1);
    expect(together[before[0]!]).toBe(LONG_AGO);

    // And pressed again, there is nothing left to close.
    expect(await many(keys, MAPPING)).toBe(0);
    expect(await decided(MAPPING, column)).toEqual(together);
  });

  it('counts a key that comes twice once, and a key of no row not at all', async () => {
    await item(MAPPING, 'a', open);
    await item(MAPPING, 'not named', open);
    expect(await many(['a', 'a', 'no such row'], MAPPING)).toBe(1);
    expect(Object.keys(await decided(MAPPING, column))).toEqual(['a']);
    expect(await many([], MAPPING)).toBe(0);
  });

  it('touches no other migration’s row under the same key, and no other organisation’s', async () => {
    await item(MAPPING, 'same key', open);
    await item(TWIN, 'same key', open);
    await item(ELSEWHERE, 'same key', open, OTHER_TENANT);
    expect(await many(['same key'], MAPPING)).toBe(1);
    expect(await decided(TWIN, column)).toEqual({});
    expect(await many(['same key'], ELSEWHERE)).toBe(0);
    expect(await decided(ELSEWHERE, column)).toEqual({});
  });

  it(`closes ${KEPT_AT_ONCE} in one statement, which is as many as one request holds`, async () => {
    const all = Array.from({ length: KEPT_AT_ONCE }, (_, i) => `row-${i}`);
    const [name, value] = Object.entries(open)[0]!;
    await sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, ${name}, moved_recorded_at)
       SELECT $1, $2, 'file', 'Foto', key, key, 'copied', $3, now() FROM unnest($4::text[]) AS key`,
      [TENANT, MAPPING, value, all],
    );
    expect(await many(all, MAPPING)).toBe(KEPT_AT_ONCE);
    expect(Object.keys(await decided(MAPPING, column))).toHaveLength(KEPT_AT_ONCE);
  });
});

describe('what could not be copied', () => {
  const statusOf = async (mapping: string) =>
    Object.fromEntries((await sql('SELECT natural_key_hash AS key, status FROM item WHERE mapping_id = $1 ORDER BY 1', [mapping])).map((r) => [String(r.key), r.status]));
  const without = (keys: readonly string[], mapping = MAPPING) => ledger((l) => l.resolveFailureGroup(TENANT, mapping, 'accept', { naturalKeyHashes: keys }));

  it('is migrated without where it still failed, of the rows that were named, and of no other', async () => {
    for (const mapping of [MAPPING, TWIN]) {
      for (const key of ['failed', 'failed too', 'not named']) await item(mapping, key, { status: 'failed', attempt_count: 5 });
      // Copied since the page was opened, and answered before.
      await item(mapping, 'copied', { status: 'copied' });
      await item(mapping, 'answered', { status: 'left_behind' });
    }
    await item(ELSEWHERE, 'failed', { status: 'failed' }, OTHER_TENANT);
    expect(await without(['failed', 'failed', 'failed too', 'copied', 'answered', 'no such row'])).toBe(2);
    expect(await statusOf(MAPPING)).toEqual({ answered: 'left_behind', copied: 'copied', failed: 'left_behind', 'failed too': 'left_behind', 'not named': 'failed' });
    expect(await statusOf(TWIN)).toMatchObject({ failed: 'failed', 'failed too': 'failed' });
    expect(await without(['failed'], ELSEWHERE)).toBe(0);
    // Again, there is nothing left to answer.
    expect(await without(['failed', 'failed too'])).toBe(0);
  });

  it('by key and by another field together is both', async () => {
    await item(MAPPING, 'a mail', { status: 'failed', domain: 'email' });
    await item(MAPPING, 'a file', { status: 'failed', domain: 'file' });
    expect(await ledger((l) => l.resolveFailureGroup(TENANT, MAPPING, 'accept', { domain: 'file', naturalKeyHashes: ['a mail', 'a file'] }))).toBe(1);
    expect(await statusOf(MAPPING)).toEqual({ 'a file': 'left_behind', 'a mail': 'failed' });
  });

  it(`takes ${KEPT_AT_ONCE} in one statement`, async () => {
    const all = Array.from({ length: KEPT_AT_ONCE }, (_, i) => `row-${i}`);
    await sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
       SELECT $1, $2, 'file', 'Foto', key, key, 'failed' FROM unnest($3::text[]) AS key`,
      [TENANT, MAPPING, all],
    );
    expect(await without(all)).toBe(KEPT_AT_ONCE);
  });
});
