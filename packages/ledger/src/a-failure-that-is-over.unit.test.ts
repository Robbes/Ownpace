// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAILURE THAT IS OVER (2026-12-30), on PGlite as `app_user`.
 *
 * A data type's row keeps what its last failed pass said while the next pass
 * runs (`markInProgress`), so a failure stood until a pass finished the data
 * type. A first copy larger than one pass finishes after days: each pass stops
 * at its own deadline. So the line of a sign-in that ended on its first day
 * stood through every pass that worked after it. The nightly run met it at a
 * person's own link, which reads that line: it asked them again for the
 * password they had just typed.
 *
 * Two moments end a failure now, beside a finish and a pause, and both are
 * held here:
 *
 *  - **a pass that ended by itself and threw nothing** (`forgetTheLastFailure`),
 *    which the hosted runner says of a pass that stopped at its deadline
 *    (`run-delta-sync.ts`) and the appliance of one that has the last 90 days;
 *  - **another sign-in stored on the side it names** (`signedInAgain`), by the
 *    person on their link or by the owner on Accounts. Only for `auth_expired`,
 *    only on that side, and only for the migrations named.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import type { DiscoveryDomain, FailureCategory, FailureSide, MappingId, TenantId } from '@openmig/shared';
import { pgliteDriver } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import { withTenant } from './db.ts';
import type { LedgerDriver } from './driver.ts';
import { PgMigrationStatusStore } from './migration-status-store.ts';
import { readFailingUntilSomebodyActs } from './failing-until-somebody-acts.ts';

// UUID family 0150b560-…, unused elsewhere in the repo.
const TENANT = '0150b560-e29b-41d4-a716-446655440001' as TenantId;
const ANOTHER = '0150b560-e29b-41d4-a716-446655440002' as TenantId;
const MAPPING = '0150b560-e29b-41d4-a716-446655440011' as MappingId;
const NOT_NAMED = '0150b560-e29b-41d4-a716-446655440012' as MappingId;
const ANOTHERS = '0150b560-e29b-41d4-a716-446655440013' as MappingId;
const REFERENCE = '0150b560';

let driver: LedgerDriver;

async function query<T = unknown>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    conn.release();
  }
}

const as = <T>(tenant: TenantId, act: (store: PgMigrationStatusStore) => Promise<T>): Promise<T> =>
  withTenant(driver, tenant, (db) => act(new PgMigrationStatusStore(db)));

interface Row {
  state: string;
  last_error: string | null;
  last_error_category: string | null;
  failed_side: string | null;
  last_error_reference: string | null;
  completed_at: Date | null;
  updated_at: Date;
}
const row = async (mapping: MappingId, domain: DiscoveryDomain): Promise<Row> =>
  (
    await query<Row>(
      `SELECT state, last_error, last_error_category, failed_side, last_error_reference, completed_at, updated_at
         FROM migration_status WHERE mapping_id = $1 AND domain = $2`,
      [mapping, domain],
    )
  )[0]!;

/** What a failure leaves on a row, or its absence. */
const said = async (mapping: MappingId, domain: DiscoveryDomain) => {
  const r = await row(mapping, domain);
  return [r.state, r.last_error_category, r.failed_side, r.last_error === null, r.last_error_reference === null];
};
const OVER = ['in_progress', null, null, true, true];

/** A pass over one data type that failed, for this cause and on this side. */
async function failed(
  tenant: TenantId,
  mapping: MappingId,
  domain: DiscoveryDomain,
  category: FailureCategory,
  side?: FailureSide,
): Promise<void> {
  await as(tenant, async (store) => {
    await store.initDomainStatus(tenant, mapping, domain);
    await store.markInProgress(tenant, mapping, domain);
    await store.markFailed(tenant, mapping, domain, 'the provider’s words', side, REFERENCE, category);
  });
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  let n = 0;
  for (const [tenant, mappings] of [
    [TENANT, [MAPPING, NOT_NAMED]],
    [ANOTHER, [ANOTHERS]],
  ] as const) {
    n += 1;
    const connection = `0150b560-e29b-41d4-a716-4466554400${20 + n}`;
    const mailbox = `0150b560-e29b-41d4-a716-4466554400${30 + n}`;
    await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'fixture', 'active')`, [tenant]);
    await query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
       VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`,
      [connection, tenant],
    );
    await query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $2, $3, 'src', 'a@example.org')`,
      [mailbox, tenant, connection],
    );
    for (const mapping of mappings) {
      await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, 'active')`, [
        mapping,
        tenant,
        mailbox,
      ]);
    }
  }
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  await query('DELETE FROM migration_status');
  await query('DELETE FROM scope_selection');
});

describe('a pass that ended by itself and threw nothing', () => {
  it('ends the failure of the one before it, which stood while it ran', async () => {
    await failed(TENANT, MAPPING, 'email', 'auth_expired', 'source');
    expect(await said(MAPPING, 'email')).toEqual(['failed', 'auth_expired', 'source', false, false]);
    await as(TENANT, (store) => store.markInProgress(TENANT, MAPPING, 'email'));
    // Not known yet to be over: the pass has only begun.
    expect(await said(MAPPING, 'email')).toEqual(['in_progress', 'auth_expired', 'source', false, false]);
    await as(TENANT, (store) => store.forgetTheLastFailure(TENANT, MAPPING, 'email'));
    expect(await said(MAPPING, 'email')).toEqual(OVER);
    // It finished nothing, and does not say so.
    expect((await row(MAPPING, 'email')).completed_at).toBeNull();
  });

  it('does so whatever the cause was, and leaves the first copy that was done, done', async () => {
    await as(TENANT, async (store) => {
      await store.initDomainStatus(TENANT, MAPPING, 'file');
      await store.markInProgress(TENANT, MAPPING, 'file');
      await store.markCompleted(TENANT, MAPPING, 'file');
    });
    const done = (await row(MAPPING, 'file')).completed_at;
    expect(done).not.toBeNull();
    await failed(TENANT, MAPPING, 'file', 'network');
    await as(TENANT, async (store) => {
      await store.markInProgress(TENANT, MAPPING, 'file');
      await store.forgetTheLastFailure(TENANT, MAPPING, 'file');
    });
    expect(await said(MAPPING, 'file')).toEqual(OVER);
    expect((await row(MAPPING, 'file')).completed_at).toEqual(done);
  });

  it('writes nothing on a row that carries no failure', async () => {
    await as(TENANT, async (store) => {
      await store.initDomainStatus(TENANT, MAPPING, 'email');
      await store.markInProgress(TENANT, MAPPING, 'email');
    });
    const before = await row(MAPPING, 'email');
    await as(TENANT, (store) => store.forgetTheLastFailure(TENANT, MAPPING, 'email'));
    expect(await row(MAPPING, 'email')).toEqual(before);
  });
});

describe('another sign-in, stored on one side of a migration', () => {
  it('ends the failure that said the sign-in there had ended, on every data type of it', async () => {
    await failed(TENANT, MAPPING, 'email', 'auth_expired', 'target');
    await failed(TENANT, MAPPING, 'calendar', 'auth_expired', 'target');
    // A pass over this one has begun since, and keeps the failure before it.
    await as(TENANT, (store) => store.markInProgress(TENANT, MAPPING, 'calendar'));
    for (const domain of ['email', 'calendar']) {
      await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [
        TENANT,
        MAPPING,
        domain,
      ]);
    }
    const waiting = () => withTenant(driver, TENANT, (db) => readFailingUntilSomebodyActs(db, TENANT, MAPPING));
    expect(await waiting()).toEqual([{ domain: 'email', category: 'auth_expired', side: 'target' }]);

    await as(TENANT, (store) => store.signedInAgain(TENANT, [MAPPING], 'target'));
    expect(await said(MAPPING, 'email')).toEqual(OVER);
    expect(await said(MAPPING, 'calendar')).toEqual(OVER);
    // Nothing of it waits for a person any more.
    expect(await waiting()).toEqual([]);
  });

  it('leaves the other side, every other cause, and one the pass could not place', async () => {
    await failed(TENANT, MAPPING, 'email', 'auth_expired', 'source');
    await failed(TENANT, MAPPING, 'calendar', 'target_refused', 'target');
    await failed(TENANT, MAPPING, 'contact', 'auth_expired');
    await failed(TENANT, MAPPING, 'file', 'quota_exceeded', 'target');
    await as(TENANT, (store) => store.signedInAgain(TENANT, [MAPPING], 'target'));
    expect(await said(MAPPING, 'email')).toEqual(['failed', 'auth_expired', 'source', false, false]);
    expect(await said(MAPPING, 'calendar')).toEqual(['failed', 'target_refused', 'target', false, false]);
    expect(await said(MAPPING, 'contact')).toEqual(['failed', 'auth_expired', null, false, false]);
    expect(await said(MAPPING, 'file')).toEqual(['failed', 'quota_exceeded', 'target', false, false]);
  });

  it('reaches only the migrations it names, and never another organisation’s', async () => {
    for (const [tenant, mapping] of [
      [TENANT, NOT_NAMED],
      [ANOTHER, ANOTHERS],
    ] as const) {
      await failed(tenant, mapping, 'email', 'auth_expired', 'source');
    }
    await as(TENANT, (store) => store.signedInAgain(TENANT, [MAPPING], 'source'));
    await as(TENANT, (store) => store.signedInAgain(TENANT, [], 'source'));
    // Named by mistake: the row is another organisation's, and stays.
    await as(TENANT, (store) => store.signedInAgain(TENANT, [ANOTHERS], 'source'));
    await as(TENANT, (store) => store.signedInAgain(ANOTHER, [ANOTHERS], 'source'));
    for (const mapping of [NOT_NAMED, ANOTHERS]) {
      expect(await said(mapping, 'email')).toEqual(['failed', 'auth_expired', 'source', false, false]);
    }
  });

  it('is said again by a pass it did not help', async () => {
    await failed(TENANT, MAPPING, 'email', 'auth_expired', 'source');
    await as(TENANT, (store) => store.signedInAgain(TENANT, [MAPPING], 'source'));
    await failed(TENANT, MAPPING, 'email', 'auth_expired', 'source');
    expect(await said(MAPPING, 'email')).toEqual(['failed', 'auth_expired', 'source', false, false]);
  });
});
