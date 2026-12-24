// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE A CALENDAR WE COPIED IS ON THE NEW SYSTEM (workplan 0171 T7), read off
 * the items that came from it, and the sharing list's rows read again.
 *
 * What it would cost if wrong: the press that shares a calendar again would
 * share another one, or one that also holds somebody else's events. So a
 * calendar has an address only when all that came from it is in one calendar,
 * and that calendar holds nothing of another. And a row nobody has settled
 * takes the verdict of the last reading, so that one stored before calendars
 * could be shared does not stay a person's for ever; a settled one keeps what
 * it was settled under.
 *
 * PGlite as `app_user`, under row security, on the real migration chain.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId } from '@openmig/shared';
import { readCalendarsAtTarget } from './calendars-at-target.ts';
import { withTenant } from './db.ts';
import type { LedgerDriver } from './driver.ts';
import { PgLedger } from './ledger.ts';
import { runMigrations } from './migrate.ts';
import { pgliteDriver } from './pglite-driver.ts';

// UUID family 0171fb00-…, unused elsewhere in the repo.
const TENANT = '0171fb00-e29b-41d4-a716-446655440001';
const OTHER_TENANT = '0171fb00-e29b-41d4-a716-446655440002';
const MAPPING = '0171fb00-e29b-41d4-a716-446655440005';
const SECOND = '0171fb00-e29b-41d4-a716-446655440006';
const THEIRS = '0171fb00-e29b-41d4-a716-446655440007';

const FAMILY = '/caldav/v2/family%40group.calendar.google.com/events/';
const WORK = '/caldav/v2/bea%40example.org/events/';

let driver: LedgerDriver;

async function query(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    conn.release();
  }
}

let items = 0;
/** One item of a calendar, where it went. */
async function copied(collection: string, id: string, over: { status?: string; mapping?: string; tenant?: string; domain?: string } = {}) {
  items += 1;
  await query(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref)
     VALUES ($1, $2, $3, $4, $5, $5, $6, jsonb_build_object('id', $7::text))`,
    [over.tenant ?? TENANT, over.mapping ?? MAPPING, over.domain ?? 'calendar', collection, `uid-${items}`, over.status ?? 'copied', id],
  );
}

const where = async (collection: string, mapping = MAPPING) =>
  (await withTenant(driver, TENANT, (db) => readCalendarsAtTarget(db, TENANT, mapping)))(collection);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  for (const [tenant, mappings] of [[TENANT, [MAPPING, SECOND]], [OTHER_TENANT, [THEIRS]]] as const) {
    await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'calendars', 'active')`, [tenant]);
    // The organisation's one account, under the tenant's own id: nothing here reads it.
    await query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
       VALUES ($1, $1, 'source', 'caldav', 'fixture', 'connected', '{}'::jsonb)`,
      [tenant],
    );
    await query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address)
       VALUES ($1, $1, $1, 'src', 'bea@example.org')`,
      [tenant],
    );
    for (const mapping of mappings) {
      await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $2, 'active')`, [mapping, tenant]);
    }
  }
}, 120_000);

beforeEach(async () => {
  await query('DELETE FROM item');
  await query('DELETE FROM share_grant');
});

afterAll(async () => {
  await driver?.end();
});

describe('where each calendar is on the new system', () => {
  it('is where what was copied from it is, whatever its name would give', async () => {
    await copied(FAMILY, '/calendars/bea/gezin-2/a.ics');
    await copied(FAMILY, '/calendars/bea/gezin-2/b.ics', { status: 'adopted' });
    await copied(WORK, '/calendars/bea/work/c.ics', { status: 'updated' });
    expect(await where(FAMILY)).toEqual({ kind: 'at', path: '/calendars/bea/gezin-2/' });
    expect(await where(WORK)).toEqual({ kind: 'at', path: '/calendars/bea/work/' });
  });

  it('is not known where nothing of it was copied, and an item that failed or was removed is no copy', async () => {
    await copied(FAMILY, '/calendars/bea/family/a.ics', { status: 'failed' });
    await copied(FAMILY, '/calendars/bea/family/b.ics', { status: 'tombstoned' });
    await copied(FAMILY, '', { status: 'pending' });
    // A task list has an address of the same shape, and is no calendar.
    await copied(FAMILY, '/calendars/bea/family/c.ics', { domain: 'task' });
    expect(await where(FAMILY)).toEqual({ kind: 'notCopied' });
  });

  it('is not one place where its items went to two', async () => {
    await copied(FAMILY, '/calendars/bea/family/a.ics');
    await copied(FAMILY, '/calendars/bea/household/b.ics');
    expect(await where(FAMILY)).toEqual({ kind: 'inSeveral' });
  });

  it('is not its own where another calendar was copied into the same one, by this migration or another', async () => {
    await copied(FAMILY, '/calendars/bea/calendar/a.ics');
    await copied(WORK, '/calendars/bea/calendar/b.ics');
    expect(await where(FAMILY)).toEqual({ kind: 'withAnother' });
    expect(await where(WORK)).toEqual({ kind: 'withAnother' });

    await query('DELETE FROM item');
    await copied(FAMILY, '/calendars/bea/calendar/a.ics');
    await copied('/calendars/AAMk', '/calendars/bea/calendar/b.ics', { mapping: SECOND });
    expect(await where(FAMILY)).toEqual({ kind: 'withAnother' });
    expect(await where('/calendars/AAMk', SECOND)).toEqual({ kind: 'withAnother' });
  });

  it('is never read off another organisation’s migration', async () => {
    await copied(FAMILY, '/calendars/bea/family/a.ics');
    await copied(WORK, '/calendars/bea/family/b.ics', { tenant: OTHER_TENANT, mapping: THEIRS });
    expect(await where(FAMILY)).toEqual({ kind: 'at', path: '/calendars/bea/family/' });
    expect(await where(WORK, THEIRS)).toEqual({ kind: 'notCopied' });
  });
});

describe('a row of the sharing list, read again', () => {
  const tenant = asTenantId(TENANT);
  const mapping = asMappingId(MAPPING);
  const inOurs = <T>(fn: (ledger: PgLedger) => Promise<T>) => withTenant(driver, TENANT, (db) => fn(new PgLedger(db)));
  const row = (verdict: 'clean' | 'manual', itemKey?: string) => ({
    grantHash: 'family-anna',
    subject: 'calendar',
    onLabel: 'Family',
    grantee: 'anna@example.org',
    role: 'writer',
    viaLink: false,
    raw: '{}',
    verdict,
    verdictTarget: `as judged ${verdict}`,
    ...(itemKey === undefined ? {} : { itemKey }),
  });
  const stored = async () => (await inOurs((ledger) => ledger.listShareGrants(tenant, mapping)))[0]!;

  it('takes the verdict of the last reading while nobody has settled it', async () => {
    await inOurs((ledger) => ledger.upsertShareGrants(tenant, mapping, [row('manual')]));
    await inOurs((ledger) => ledger.upsertShareGrants(tenant, mapping, [row('clean', FAMILY)]));
    expect(await stored()).toMatchObject({ verdict: 'clean', verdictTarget: 'as judged clean', itemKey: FAMILY, state: 'open' });
    await inOurs((ledger) => ledger.upsertShareGrants(tenant, mapping, [row('manual')]));
    expect(await stored()).toMatchObject({ verdict: 'manual', verdictTarget: 'as judged manual', state: 'open' });
  });

  it('keeps what it was settled under', async () => {
    await inOurs((ledger) => ledger.upsertShareGrants(tenant, mapping, [row('manual')]));
    const { id } = await stored();
    await inOurs((ledger) => ledger.decideShareGrant(tenant, mapping, id, { state: 'done_manual', decidedBy: 'bea@example.org' }));
    await inOurs((ledger) => ledger.upsertShareGrants(tenant, mapping, [row('clean', FAMILY)]));
    expect(await stored()).toMatchObject({ verdict: 'manual', verdictTarget: 'as judged manual', state: 'done_manual' });
  });
});
