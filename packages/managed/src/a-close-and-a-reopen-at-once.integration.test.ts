// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CLOSE THAT MEETS ANOTHER WRITE TO THE ORGANISATION, ON A REAL POSTGRES
 * (0006 §X, RSK-01 F11's first edge, alpha.27).
 *
 * A close of an organisation that is closed already is refused
 * (`OrganisationClosedAlready`): its window stands until a reopen undoes it.
 * Whether it is closed is read in the close's own transaction, and the
 * organisation's row is held from that read until the close commits. PGlite
 * has one connection and never runs two transactions at once, so this is
 * where that is seen to matter: the first transaction does its work and stays
 * open, and the second starts inside it.
 *
 *  - two closes at once: the second waits for the first, is refused, and one
 *    request stands, the first's;
 *  - a reopen and a close at once: the close waits for the reopen, then
 *    closes the organisation it reopened, and asks again. A close that read
 *    the organisation as closed before the reopen committed would have been
 *    refused, or failed, while it was in fact open.
 *
 * TEST_DATABASE_URL (Testcontainers under `pnpm test:integration`, or
 * `scripts/local-pg.sh`), as the owner of the database, with `app_user`
 * taken in each transaction (`withTenant`). UUID family 0006f111-….
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import { pgDriver, withTenant, type LedgerDriver } from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger/db';
import { closeTenant, reopenTenant, OrganisationClosedAlready, tenantRef } from './offboarding.ts';

const URL = process.env.TEST_DATABASE_URL;
if (!URL) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const TENANT = '0006f111-e29b-41d4-a716-446655443001';

/** How long the first transaction stays open after its write. */
const HOLD = 600;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let pool: Pool;
let driver: LedgerDriver;

/**
 * The first transaction does its work and stays open for `HOLD`; the second
 * starts 100 ms into it. Each answer comes back with when it came, counted
 * from the start of the first, and the second's refusal comes back as one.
 */
async function interleave<A, B>(first: (db: PgDatabase) => Promise<A>, second: (db: PgDatabase) => Promise<B>) {
  const t0 = Date.now();
  const one = withTenant(driver, TENANT, async (db) => {
    const r = await first(db);
    await sleep(HOLD);
    return r;
  }).then((r) => ({ r, at: Date.now() - t0 }));
  await sleep(100);
  const two = withTenant(driver, TENANT, second).then(
    (r) => ({ r, refused: undefined as unknown, at: Date.now() - t0 }),
    (refused: unknown) => ({ r: undefined, refused, at: Date.now() - t0 }),
  );
  return Promise.all([one, two]);
}

type Request = { window_days: number; requested_at: Date; withdrawn_at: Date | null };

/** The organisation's erasure requests, oldest first. */
const requests = async (): Promise<Request[]> =>
  (
    await pool.query<Request>(
      `SELECT window_days, requested_at, withdrawn_at FROM erasure_record WHERE tenant_ref = $1 ORDER BY requested_at, id`,
      [tenantRef(TENANT)],
    )
  ).rows;

const status = async (): Promise<string | undefined> =>
  (await pool.query<{ status: string }>('SELECT status FROM tenant WHERE id = $1', [TENANT])).rows[0]?.status;

async function clean(): Promise<void> {
  await pool.query('DELETE FROM erasure_record WHERE tenant_ref = $1', [tenantRef(TENANT)]);
  await pool.query('DELETE FROM tenant_closure WHERE tenant_id = $1', [TENANT]);
}

beforeAll(async () => {
  pool = new Pool({ connectionString: URL, max: 6 });
  driver = pgDriver(pool, { role: 'app_user' });
  await clean();
  await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await pool.query(`INSERT INTO tenant (id, name) VALUES ($1, 'A close and a reopen at once')`, [TENANT]);
});

afterAll(async () => {
  await clean();
  await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await pool.end();
});

beforeEach(async () => {
  await clean();
  await pool.query(`UPDATE tenant SET status = 'active' WHERE id = $1`, [TENANT]);
});

describe('a close that meets another write to the organisation', () => {
  it('two closes at once: the second waits for the first, is refused, and one request stands', async () => {
    const [, two] = await interleave(
      (db) => closeTenant(db, TENANT, 30, 'owner-subject', new Date()),
      (db) => closeTenant(db, TENANT, 7, 'operator-subject', new Date()),
    );
    expect(two.refused).toBeInstanceOf(OrganisationClosedAlready);
    expect(two.at, 'the second close waited for the first').toBeGreaterThanOrEqual(HOLD);

    expect(await status()).toBe('closed');
    const all = await requests();
    expect(all, 'the refused close wrote a request').toHaveLength(1);
    expect(all[0]).toMatchObject({ window_days: 30, withdrawn_at: null });
  });

  it('a reopen and a close at once: the close waits for the reopen, then closes, and asks again', async () => {
    await withTenant(driver, TENANT, (db) => closeTenant(db, TENANT, 30, 'owner-subject', new Date()));

    const [, two] = await interleave(
      (db) => reopenTenant(db, TENANT, new Date()),
      (db) => closeTenant(db, TENANT, 7, 'operator-subject', new Date()),
    );
    expect(two.refused, 'the close was decided on the organisation before the reopen committed').toBeUndefined();
    expect(two.r).toMatchObject({ windowDays: 7 });
    expect(two.at, 'the close waited for the reopen').toBeGreaterThanOrEqual(HOLD);

    expect(await status()).toBe('closed');
    const all = await requests();
    expect(all).toHaveLength(2);
    // The first request, withdrawn by the reopen; the second stands alone.
    expect(all[0]).toMatchObject({ window_days: 30 });
    expect(all[0]!.withdrawn_at).not.toBeNull();
    expect(all.filter((r) => r.withdrawn_at === null)).toEqual([expect.objectContaining({ window_days: 7 })]);
  });
});
