// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHEN A FIRST COPY WAS FINISHED (2026-12-30; ledger 0081, workplan 0157 T7),
 * on PGlite as `app_user`.
 *
 * `completed_at` is the end of the last pass that got through, and every such
 * pass writes it. The automatic cadence counted its days from it as if it were
 * the first, and so never slowed (`a-cadence-that-never-slowed`, in the worker).
 * The first one is kept beside it now. Held here, by the store's own writes:
 *
 *  - the pass that finishes a first copy writes both, and no later one moves the
 *    first;
 *  - a pass that fails, or stops short, moves neither;
 *  - *Copy everything* opens the first copy again, and the pass that finishes it
 *    is the first;
 *  - what an older build leaves on the same schema (ADR-0017) reads right: a row
 *    with the end of its last pass alone, and a first copy it opened again with
 *    an old moment still there.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DiscoveryDomain, MappingId, TenantId } from '@openmig/shared';
import { pgliteDriver } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import { withTenant } from './db.ts';
import type { LedgerDriver } from './driver.ts';
import { FIRST_COPY_FINISHED_AT } from './first-copy-facts.ts';
import { PgMigrationStatusStore } from './migration-status-store.ts';

// UUID family 0157f1c0-…, unused elsewhere in the repo.
const TENANT = '0157f1c0-e29b-41d4-a716-446655440001' as TenantId;
const CONN = '0157f1c0-e29b-41d4-a716-446655440011';
const BOX = '0157f1c0-e29b-41d4-a716-446655440021';
const MAPPING = '0157f1c0-e29b-41d4-a716-446655440031' as MappingId;
const MAIL: DiscoveryDomain = 'email';

let driver: LedgerDriver;

async function q<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    await conn.release();
  }
}

const store = <T>(act: (s: PgMigrationStatusStore) => Promise<T>): Promise<T> =>
  withTenant(driver, TENANT, (db) => act(new PgMigrationStatusStore(db)));

/** A pass over the mail that gets through, or fails. */
const pass = (how: 'through' | 'failed' = 'through') =>
  store(async (s) => {
    await s.initDomainStatus(TENANT, MAPPING, MAIL);
    await s.markInProgress(TENANT, MAPPING, MAIL);
    if (how === 'through') await s.markCompleted(TENANT, MAPPING, MAIL);
    else await s.markFailed(TENANT, MAPPING, MAIL, 'the provider’s words', 'source', '0157f1c0', 'network');
  });

/** The days between: every moment the row keeps, moved back. */
const daysPass = (days: number) =>
  q(
    `UPDATE migration_status
        SET completed_at = completed_at - ($2::int * interval '1 day'),
            first_completed_at = first_completed_at - ($2::int * interval '1 day')
      WHERE mapping_id = $1`,
    [MAPPING, days],
  );

/** In whole days ago: the last end, the first one, and what a reader of the first is told. */
async function row() {
  const [r] = await q<Record<'last' | 'first' | 'read', number | null>>(
    `SELECT ${['ms.completed_at', 'ms.first_completed_at', FIRST_COPY_FINISHED_AT]
      .map((e, i) => `round(extract(epoch FROM now() - (${e})) / 86400)::int AS ${['last', 'first', 'read'][i]}`)
      .join(', ')}
       FROM migration_status ms WHERE ms.mapping_id = $1`,
    [MAPPING],
  );
  return r!;
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await q(`INSERT INTO tenant (id, name, status) VALUES ($1, 'fixture', 'active')`, [TENANT]);
  await q(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
     VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`,
    [CONN, TENANT],
  );
  await q(
    `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $2, $3, 'src', 'a@example.org')`,
    [BOX, TENANT, CONN],
  );
  await q(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, 'active')`, [
    MAPPING,
    TENANT,
    BOX,
  ]);
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  await q('DELETE FROM migration_status WHERE mapping_id = $1', [MAPPING]);
});

describe('the pass that finishes a first copy', () => {
  it('is kept, and no later pass moves it', async () => {
    await pass();
    expect(await row()).toEqual({ last: 0, first: 0, read: 0 });
    await daysPass(30);
    await pass();
    expect(await row()).toEqual({ last: 0, first: 30, read: 30 });
    await daysPass(10);
    await pass();
    expect(await row()).toEqual({ last: 0, first: 40, read: 40 });
  });

  it('is not written by a pass that fails, before it or after', async () => {
    await pass('failed');
    expect(await row()).toEqual({ last: null, first: null, read: null });
    await pass();
    await daysPass(5);
    await pass('failed');
    expect(await row()).toEqual({ last: 5, first: 5, read: 5 });
  });

  it('is another one after Copy everything opened the first copy again', async () => {
    await pass();
    await daysPass(30);
    await store((s) => s.reopenFirstCopy(TENANT, MAPPING, [MAIL]));
    expect(await row()).toEqual({ last: null, first: null, read: null });
    await pass();
    expect(await row()).toEqual({ last: 0, first: 0, read: 0 });
  });
});

describe('what an older build left', () => {
  it('the end of its last pass alone: read as it stands, and kept by the next pass', async () => {
    await store((s) => s.initDomainStatus(TENANT, MAPPING, MAIL));
    await q(
      `UPDATE migration_status SET state = 'completed', completed_at = now() - interval '12 days' WHERE mapping_id = $1`,
      [MAPPING],
    );
    expect(await row()).toEqual({ last: 12, first: null, read: 12 });
    await pass();
    expect(await row()).toEqual({ last: 0, first: 12, read: 12 });
  });

  it('a first copy it opened again, with the old moment still there: not finished, and then finished now', async () => {
    await pass();
    await daysPass(30);
    await q(`UPDATE migration_status SET completed_at = NULL WHERE mapping_id = $1`, [MAPPING]);
    expect(await row()).toEqual({ last: null, first: 30, read: null });
    await pass();
    expect(await row()).toEqual({ last: 0, first: 0, read: 0 });
  });
});
