// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A KEY A RESCAN LEFT BEHIND (workplan 0006 §AD, an outside, read-only check
 * read on 2026-12-20).
 *
 * The sharing scans kept a link share's key in the grant's own words: a
 * Nextcloud link's token, address and password hash, a Graph link's address.
 * They now leave it out (`a-link-shared-without-its-key.unit.test.ts` in
 * `packages/connectors`). But `share_grant.raw` was written once, when a row
 * was new: a rescan refreshed only when it was seen and where the thing sits.
 * So a row stored before kept its key for as long as the row lived.
 *
 * A rescan now rewrites `raw` as well. It is the source's words as last read,
 * a fact about the source like where the thing sits, and not a decision:
 * `state`, `decided_by` and `decided_at` stay as the owner left them
 * (ADR-0032). No migration rewrites the old rows. A rescan does, and deleting
 * the migration or the organisation takes them.
 *
 * Against PGlite as `app_user`, so row security is in force, as in
 * `a-sharing-list-needs-its-migration.unit.test.ts`. The names, addresses and
 * tokens are invented.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { pgliteDriver } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import { withTenant } from './db.ts';
import { PgLedger } from './ledger.ts';
import type { LedgerDriver } from './driver.ts';
import { asMappingId, asTenantId } from '@openmig/shared';

// UUID family 0006ad00-…, unused elsewhere in the repo.
const TENANT = '0006ad00-e29b-41d4-a716-446655440001';
const CONN = '0006ad00-e29b-41d4-a716-446655440011';
const BOX = '0006ad00-e29b-41d4-a716-446655440021';
const MAPPING = '0006ad00-e29b-41d4-a716-446655440031';

let driver: LedgerDriver;

/** As the database's owner: past row security. */
async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<Record<string, unknown>>(text, params)).rows;
  } finally {
    await conn.release();
  }
}

/** A public link as a scan hands it over, with `raw` as given. */
const link = (raw: string) => ({
  grantHash: 'link-1',
  subject: 'drive_item',
  onLabel: 'Projects/budget.xlsx',
  role: 'reader',
  viaLink: true,
  raw,
  verdict: 'manual' as const,
  verdictTarget: 'a link is made again by hand',
  itemKey: 'Projects/budget.xlsx',
  parentKey: 'Projects',
  isContainer: false,
});

/** As our organisation, in a transaction of its own, as the API does. */
const asUs = <T>(work: (ledger: PgLedger) => Promise<T>) =>
  withTenant(driver, TENANT, (db) => work(new PgLedger(db)));

const tenant = asTenantId(TENANT as never);
const mapping = asMappingId(MAPPING as never);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'ours']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','nextcloud','Example Nextcloud','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','anna@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  await sql(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name)
     VALUES ($1,$2,$3,'active','Anna')`,
    [MAPPING, TENANT, BOX],
  );
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM share_grant');
});

describe("a rescan rewrites a row's evidence, and nothing an owner decided", () => {
  it("takes a link's key out of a row stored with it — the finding", async () => {
    const before = '{"share_type":3,"path":"/Projects/budget.xlsx","token":"AnyoneWithThisToken"}';
    const after = '{"share_type":3,"path":"/Projects/budget.xlsx"}';
    await asUs((ledger) => ledger.upsertShareGrants(tenant, mapping, [link(before)]));

    await asUs((ledger) => ledger.upsertShareGrants(tenant, mapping, [link(after)]));

    const rows = await sql('SELECT raw FROM share_grant WHERE mapping_id = $1', [MAPPING]);
    expect(rows).toEqual([{ raw: after }]);
  });

  it('leaves a decided row decided, by the same person, at the same moment', async () => {
    await asUs((ledger) => ledger.upsertShareGrants(tenant, mapping, [link('{"token":"AnyoneWithThisToken"}')]));
    const [row] = await asUs((ledger) => ledger.listShareGrants(tenant, mapping));
    const decided = await asUs((ledger) =>
      ledger.decideShareGrant(tenant, mapping, row!.id, { state: 'done_manual', decidedBy: 'anna@example.invalid' }),
    );

    await asUs((ledger) => ledger.upsertShareGrants(tenant, mapping, [link('{}')]));

    const [again] = await asUs((ledger) => ledger.listShareGrants(tenant, mapping));
    expect(again).toMatchObject({
      id: row!.id,
      raw: '{}',
      state: 'done_manual',
      decidedBy: 'anna@example.invalid',
      decidedAt: decided!.decidedAt,
    });
  });
});
