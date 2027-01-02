// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PAGE OF ROWS READS A PAGE, AND NOT THE BOOKS (workplan 0190 T10, 2027-01-02). Starting over goes through all rows of a kind, a page at a time, with each reading of
 * the old account. Each page read every row of that kind and sorted them, so to go through 300,000 took six minutes. A reading holds for five.
 * So each was over as it came, one copy went by it, and such an order had no end.
 *
 * Counted in rows that were read, as PostgreSQL itself counts them, and not in time: that is the mood of the machine.
 */
import { afterAll, beforeAll, expect, it } from 'vitest';
import { asMappingId, asTenantId, type DiscoveryDomain } from '@openmig/shared';
import { withTenant } from './db.ts';
import { PgLedger } from './ledger.ts';
import { runMigrations } from './migrate.ts';
import { pgliteDriver } from './pglite-driver.ts';

const P = '0190c0fe-e29b-41d4-a716-4466554400';
const [TENANT, CONNECTION, MAILBOX, MAPPING] = [asTenantId(`${P}01`), `${P}11`, `${P}21`, asMappingId(`${P}31`)];
const driver = pgliteDriver({ role: 'app_user' });
const sql = async (text: string, params: unknown[] = []): Promise<void> => {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
};
const KINDS = { email: 10_000, file: 10_000, contact: 40 } as const;
const ALL = 20_040;
const PAGE = 500;

beforeAll(async () => {
  await runMigrations({ driver, logger: () => {} });
  await sql(`INSERT INTO tenant (id, name) VALUES ($1,'t')`, [TENANT]);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','d','{}'::jsonb,'connected')`, [CONNECTION, TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@mail.example')`, [MAILBOX, TENANT, CONNECTION]);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'paused')`, [MAPPING, TENANT, MAILBOX]);
  // As a pass writes them: the type of each is the one that the column has by itself.
  for (const [domain, many] of Object.entries(KINDS)) {
    await sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref)
       SELECT $1, $2, $3::text, 'A', 'key ' || n, encode(sha256(($3::text || n)::bytea), 'hex'), 'copied', jsonb_build_object('id', 'there ' || n) FROM generate_series(1, $4::int) n`,
      [TENANT, MAPPING, domain, many],
    );
  }
  await sql('ANALYZE item');
}, 120_000);
afterAll(async () => void (await driver.end?.()));

/** One page, and how many rows of the table were read for it. */
const page = (domain: DiscoveryDomain, after: string | undefined) =>
  withTenant(driver, TENANT, async (db) => {
    const readSoFar = async () =>
      Number(((await db.execute(`SELECT seq_tup_read + coalesce(idx_tup_fetch, 0) AS n FROM pg_stat_xact_user_tables WHERE relname = 'item'`)) as unknown as { rows: Array<{ n: unknown }> }).rows[0]!.n);
    const before = await readSoFar();
    const keys = (await new PgLedger(db).rowsAfter(TENANT, MAPPING, domain, after, PAGE)).map(({ naturalKeyHash }) => naturalKeyHash);
    return { keys, read: (await readSoFar()) - before };
  });

it('a page reads as many rows as lie between its first and its last', async () => {
  const first = await page('email', undefined);
  expect(first.keys).toHaveLength(PAGE);
  // Its own, as many of the other large kind, and its own once more by their ids.
  for (const { read } of [first, await page('email', first.keys.at(-1)), await page('file', 'a'.repeat(64))]) {
    expect(read).toBeGreaterThanOrEqual(PAGE);
    expect(read).toBeLessThan(5 * PAGE);
  }
});

it.each(Object.entries(KINDS) as Array<[DiscoveryDomain, number]>)('and a walk through all of %s reads the books a few times, however many pages it takes', async (domain, many) => {
  const keys: string[] = [];
  let read = 0;
  for (;;) {
    const next = await page(domain, keys.at(-1));
    read += next.read;
    if (next.keys.length === 0) break;
    keys.push(...next.keys);
  }
  expect([keys.length, new Set(keys).size, keys.every((key, n) => n === 0 || key > keys[n - 1]!)]).toEqual([many, many, true]);
  expect(read).toBeLessThan(3 * ALL);
});
