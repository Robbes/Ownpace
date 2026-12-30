// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * NO LONGER THAN TWELVE MONTHS WITHOUT A YES (terms §8, *Two commitments*;
 * ADR-0014, *Amendment 2026-12-30*; workplan 0189 T21). *"We do not bill beyond
 * twelve months without your explicit confirmation. When a migration has been
 * running a year, we ask you to confirm it again. A year paid ahead counts as
 * that confirmation for its own twelve months, not for the credit left after
 * them."*
 *
 * The owner, 2026-12-30: without an answer the copying stops and the migration
 * counts no more; nothing stops on Free; and every deliberate choice of the
 * last twelve months is a confirmation: a start, *Keep*, *Keep copying*, a plan
 * ordered, a year paid ahead.
 *
 * PGlite as `app_user`, both migration chains. The months are of 2025 and 2026,
 * behind the database's own clock, which dates what the rule records.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  MAPPING_STATUS_ACTION,
  PgPathLifecycleStore,
  pgliteDriver,
  recordMappingStatusChange,
  runMigrations,
  withTenant,
  type LedgerDriver,
} from '@openmig/ledger';
import type { TenantId } from '@openmig/shared';
import { runManagedMigrations } from './migrate-managed.ts';
import { MIGRATION_KEPT } from './keep-or-finish.ts';
import {
  announceStops,
  isConfirmed,
  MIGRATION_UNCONFIRMED,
  readStopped,
  readStops,
  recordStopsMailed,
  stopWhatNobodyConfirmed,
} from './twelve-months.ts';

// UUID family 0189c5e0-…, unused elsewhere in the repo.
const P = '0189c5e0-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const OTHER = `${P}02`;
const CONN = `${P}11`;
const OTHER_CONN = `${P}12`;
const BOX = `${P}21`;
const OTHER_BOX = `${P}22`;
const M = `${P}31`;
const SECOND = `${P}32`;
const OTHERS = `${P}33`;
const ANNA = `${P}41`;

/** Started, and its plan ordered, in March 2025: through February 2026 it is confirmed. */
const STARTED = '2025-03-15T10:00:00Z';
const JANUARY = '2026-01-01T07:30:00Z';
const FEBRUARY = '2026-02-01T07:30:00Z';
const LAST_HOUR = '2026-02-28T23:23:00Z';
const MARCH = '2026-03-01T07:30:00Z';

let driver: LedgerDriver;

async function q<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(sql, params)).rows;
  } finally {
    await conn.release();
  }
}

type Path = { readonly domain?: string; readonly state?: string | null; readonly stopped?: string };

/** A migration as its doors leave it, started at `started`. */
async function migration(
  id: string,
  over: {
    readonly status?: string;
    readonly paths?: readonly Path[];
    readonly started?: string;
    readonly tenant?: string;
    readonly box?: string;
    readonly withdrawn?: string;
    readonly name?: string;
  } = {},
): Promise<void> {
  const tenant = over.tenant ?? TENANT;
  const status = over.status ?? 'active';
  await q(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name, grant_withdrawn_at, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [id, tenant, over.box ?? BOX, status, over.name ?? 'Gmail to Soverin', over.withdrawn ?? null, over.started ?? STARTED],
  );
  for (const path of over.paths ?? [{}]) {
    const domain = path.domain ?? 'email';
    await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [tenant, id, domain]);
    if (path.state === null) continue;
    await q(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, stopped_at) VALUES ($1,$2,$3,$4,$5,$6)`,
      [tenant, id, domain, path.state ?? status, over.started ?? STARTED, path.stopped ?? null],
    );
  }
}

const happened = (id: string, action: string, detail: Record<string, string>, at: string, tenant = TENANT) =>
  q(`INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at) VALUES ($1,'u-owner',$2,'mapping',$3::jsonb,$4)`, [
    tenant,
    action,
    JSON.stringify({ mappingId: id, ...detail }),
    at,
  ]);

/** A plan ordered: the yes to it, and the pick that makes every month with a migration bill at least it. */
async function ordered(at: string, tier: 'small' | 'medium' = 'small', tenant = TENANT): Promise<void> {
  await q(
    `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis, consented_at)
     VALUES ($1,'tier',$2,500,5,'u-owner','pick',$3)`,
    [tenant, tier, at],
  );
  await q(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1,$2,5,'u-owner',$3)`, [tenant, tier, at]);
}

/** A year paid ahead, as its invoice records it: its twelve months at half price, from `from` to `to`. */
const yearAhead = (from: string, to: string, at: string) =>
  q(
    `INSERT INTO invoice (tenant_id, period_start, period_end, status, subtotal, tax_rate, tax_amount, total, currency, reference, kind, evidence, created_at)
     VALUES ($1, $2::date, $3::date, 'paid', 3000, 0, 0, 3000, 'EUR', $4, 'invoice', $5::jsonb, $6)`,
    [
      TENANT,
      `${from}-01`,
      `${to}-28`,
      `ownpace-${TENANT}-y-1`,
      JSON.stringify({ year: true, tier: 'small', cents: 3000, priceFrom: 'list', creditFrom: from, halfFrom: from, halfTo: to, at }),
      at,
    ],
  );

const inScope = <R>(run: (db: Parameters<typeof readStops>[0]) => Promise<R>, tenant = TENANT) => withTenant(driver, tenant, run);

/** What the morning at this moment says for the first time, as which migration stops from which day. */
const announced = async (at: string, tenant = TENANT) =>
  (await inScope((db) => announceStops(db, tenant, new Date(at)), tenant)).map((s) => `${s.mappingId.slice(-2)} ${day(s.stopsFrom)}`);
/** What stands at this moment, for the screens and the mails. */
const standing = async (at: string, tenant = TENANT) =>
  (await inScope((db) => readStops(db, tenant, new Date(at)), tenant)).map((s) => `${s.mappingId.slice(-2)} ${day(s.stopsFrom)}`);
const day = (at: Date) => at.toISOString().slice(0, 10);

const stopAt = async (at: string, tenant = TENANT) =>
  (await inScope((db) => stopWhatNobodyConfirmed(db, tenant, new Date(at)), tenant)).map((s) => s.mappingId.slice(-2));

const statusOf = async (id: string) => (await q<{ status: string }>('SELECT status FROM mailbox_mapping WHERE id = $1', [id]))[0]?.status;
const pathsOf = async (id: string) =>
  Object.fromEntries(
    (await q<{ domain: string; state: string }>('SELECT domain, state FROM path_lifecycle WHERE mapping_id = $1 ORDER BY domain', [id])).map((r) => [
      r.domain,
      r.state,
    ]),
  );
const places = () => inScope((db) => new PgPathLifecycleStore(db).slotsHeld(TENANT as TenantId));

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  for (const [id, conn, box] of [
    [TENANT, CONN, BOX],
    [OTHER, OTHER_CONN, OTHER_BOX],
  ]) {
    await q(`INSERT INTO tenant (id, name) VALUES ($1, 'Familie Jansen')`, [id]);
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, 'source', 'imap', 'i', '{}'::jsonb, 'connected')`,
      [conn, id],
    );
    await q(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', 'm@example.invalid')`, [
      box,
      id,
      conn,
    ]);
  }
  await q(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Anna')`, [ANNA, TENANT]);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  for (const table of ['audit_log', 'mailbox_mapping', 'data_allowance', 'tier_pick', 'occupancy_peak', 'contract_withdrawal', 'invoice']) {
    await q(`DELETE FROM ${table}`);
  }
  await ordered(STARTED);
});

describe('a choice stands for the month it was made in and the eleven after it', () => {
  const none = { latest: null, years: [] };
  const on = (latest: string) => ({ latest: new Date(latest), years: [] });

  it('twelve bills at most, whichever day of the month it was made on', () => {
    for (const latest of ['2025-03-01T00:00:00Z', '2025-03-15T10:00:00Z', '2025-03-31T23:59:59Z']) {
      expect(isConfirmed('2025-03', on(latest)), latest).toBe(true);
      expect(isConfirmed('2026-02', on(latest)), latest).toBe(true);
      expect(isConfirmed('2026-03', on(latest)), latest).toBe(false);
    }
    expect(isConfirmed('2026-02', none)).toBe(false);
  });

  it('a year paid ahead stands for its own twelve months, and not for the credit left after them', () => {
    const year = { reference: 'y', tierId: 'small' as const, cents: 3000, creditFrom: '2025-10', halfFrom: '2025-10', halfTo: '2026-09' };
    const made = { latest: new Date('2024-10-05T10:00:00Z'), years: [year] };
    expect(isConfirmed('2025-10', made)).toBe(true);
    expect(isConfirmed('2026-09', made)).toBe(true);
    expect(isConfirmed('2026-10', made)).toBe(false);
  });
});

describe('when it is said', () => {
  it('on the first morning of the last month it is confirmed for, with the day it stops', async () => {
    await migration(M);
    expect(await announced(JANUARY)).toEqual([]);
    expect(await announced('2026-01-31T07:30:00Z')).toEqual([]);
    expect(await announced(FEBRUARY)).toEqual(['31 2026-03-01']);
    // Said once: from then on it stands, on that day.
    expect(await announced('2026-02-02T07:30:00Z')).toEqual([]);
    expect(await standing('2026-02-02T07:30:00Z')).toEqual(['31 2026-03-01']);
    expect(await standing('2026-02-27T07:30:00Z')).toEqual(['31 2026-03-01']);
  });

  it('names the migration, whose it is, when it was last confirmed, and the plan it counts for', async () => {
    await migration(M, { name: 'Gmail naar Soverin' });
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [M, ANNA, TENANT]);
    const [one] = await inScope((db) => announceStops(db, TENANT, new Date(FEBRUARY)));
    expect(one).toMatchObject({ mappingId: M, name: 'Gmail naar Soverin', person: 'Anna', status: 'active', lastChosen: new Date(STARTED) });
    expect(one?.plan.id).toBe('small');
  });

  it.each([
    ['Keep', MIGRATION_KEPT, {}],
    ['a start after a pause', MAPPING_STATUS_ACTION, { from: 'paused', to: 'active', via: 'start' }],
    ['Keep copying, of one data type', 'path.phase', { domain: 'email', from: 'cutover', to: 'continuous', via: 'update' }],
    ['Keep copying, of the whole migration', MAPPING_STATUS_ACTION, { from: 'done', to: 'continuous', via: 'update' }],
  ] as const)('%s is a confirmation, for the twelve months from its own', async (_what, action, detail) => {
    await migration(M);
    await happened(M, action, detail, '2025-08-10T10:00:00Z');
    expect(await announced(FEBRUARY)).toEqual([]);
    expect(await announced('2026-07-01T07:30:00Z')).toEqual(['31 2026-08-01']);
  });

  it('so is a plan ordered, for every migration of the organisation', async () => {
    await migration(M);
    await migration(SECOND, { started: '2025-04-20T10:00:00Z' });
    await ordered('2025-11-02T10:00:00Z', 'medium');
    expect(await announced(FEBRUARY)).toEqual([]);
    expect(await announced('2026-10-01T07:30:00Z')).toEqual(['31 2026-11-01', '32 2026-11-01']);
  });

  it('and a year paid ahead, until its twelve months are over', async () => {
    await migration(M);
    await yearAhead('2025-10', '2026-09', '2025-09-20T10:00:00Z');
    expect(await announced(FEBRUARY)).toEqual([]);
    expect(await announced('2026-08-01T07:30:00Z')).toEqual([]);
    expect(await announced('2026-09-01T07:30:00Z')).toEqual(['31 2026-10-01']);
  });

  it.each([
    ['a pause', MAPPING_STATUS_ACTION, { from: 'active', to: 'paused', via: 'update' }],
    ['a start that nobody pressed: its person’s grant landed', MAPPING_STATUS_ACTION, { from: 'paused', to: 'active', via: 'grant' }],
    ['a rollback at the machine', MAPPING_STATUS_ACTION, { from: 'cutover', to: 'active', via: 'rollback' }],
    ['a data type added', 'path.added', { domain: 'file' }],
    ['a question that went out by mail', 'keep_or_finish_asked', {}],
  ] as const)('%s is none', async (_what, action, detail) => {
    await migration(M);
    await happened(M, action, detail, '2025-08-10T10:00:00Z');
    expect(await announced(FEBRUARY)).toEqual(['31 2026-03-01']);
  });

  it('nor is the plan let go of, for an organisation that uses more than Free holds', async () => {
    // Fifteen at the same time, past Free's twelve, on the yes to Small of a year ago.
    const five = ['email', 'contact', 'calendar', 'file', 'task'].map((domain) => ({ domain }));
    for (const id of [M, SECOND, OTHERS]) await migration(id, { paths: five });
    await q(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1,'free',0,'u-owner','2025-08-10T10:00:00Z')`, [TENANT]);
    expect(await announced(FEBRUARY)).toEqual(['31 2026-03-01', '32 2026-03-01', '33 2026-03-01']);
  });

  it('for whatever holds a place, also paused, stopped until its owner acts, or without its permission', async () => {
    await migration(M, { status: 'paused' });
    await migration(SECOND, { withdrawn: '2025-12-01T10:00:00Z' });
    await q(
      `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, last_error_category, failed_side) VALUES ($1,$2,'email','failed','auth_expired','source')`,
      [TENANT, SECOND],
    );
    expect(await announced(FEBRUARY)).toEqual(['31 2026-03-01', '32 2026-03-01']);
  });

  it('never for one that holds none: a draft, one that is switching over, a finished one', async () => {
    await migration(M, { status: 'paused', paths: [{ state: null }] });
    await migration(SECOND, { status: 'cutover' });
    await migration(OTHERS, { status: 'done' });
    expect(await announced(FEBRUARY)).toEqual([]);
  });

  it('never on Free, where there is no bill to confirm', async () => {
    await migration(M);
    await q('DELETE FROM tier_pick');
    await q('DELETE FROM data_allowance');
    expect(await announced(FEBRUARY)).toEqual([]);
    expect(await standing(FEBRUARY)).toEqual([]);
  });

  it('with seven days of notice at least: found later than that, it is the month after', async () => {
    await migration(M);
    expect(await announced('2026-02-22T00:00:00Z')).toEqual(['31 2026-03-01']);
    await q(`DELETE FROM audit_log`);
    expect(await announced('2026-02-22T07:30:00Z')).toEqual(['31 2026-04-01']);
    expect(await standing('2026-03-05T07:30:00Z')).toEqual(['31 2026-04-01']);
  });

  it('an answer after it was said takes the day away', async () => {
    await migration(M);
    await announced(FEBRUARY);
    await happened(M, MIGRATION_KEPT, {}, '2026-02-10T10:00:00Z');
    expect(await standing('2026-02-10T10:01:00Z')).toEqual([]);
    expect(await stopAt(LAST_HOUR)).toEqual([]);
    // And it is said again in the last month that answer stands for.
    expect(await announced('2026-12-01T07:30:00Z')).toEqual([]);
    expect(await announced('2027-01-01T07:30:00Z')).toEqual(['31 2027-02-01']);
  });

  it('is this organisation’s own', async () => {
    await migration(OTHERS, { tenant: OTHER, box: OTHER_BOX });
    await ordered(STARTED, 'small', OTHER);
    expect(await announced(FEBRUARY)).toEqual([]);
    expect(await announced(FEBRUARY, OTHER)).toEqual(['33 2026-03-01']);
  });
});

describe('which mail is owed', () => {
  const mailed = async (at: string) => (await inScope((db) => readStops(db, TENANT, new Date(at)))).map((s) => [...s.mailed].sort().join('+'));

  it('is kept per day it stops, so the first of a later year is owed again', async () => {
    await migration(M);
    await announced(FEBRUARY);
    expect(await mailed(FEBRUARY)).toEqual(['']);
    const stops = await inScope((db) => readStops(db, TENANT, new Date(FEBRUARY)));
    await inScope((db) => recordStopsMailed(db, TENANT, stops, 'first'));
    expect(await mailed('2026-02-02T07:30:00Z')).toEqual(['first']);
    await inScope((db) => recordStopsMailed(db, TENANT, stops, 'last'));
    expect(await mailed('2026-02-23T07:30:00Z')).toEqual(['first+last']);
    await happened(M, MIGRATION_KEPT, {}, '2026-02-24T10:00:00Z');
    await announced('2027-01-01T07:30:00Z');
    expect(await mailed('2027-01-01T07:30:00Z')).toEqual(['']);
  });
});

describe('the stop', () => {
  it('comes in the last hour of the month, before the next one is billed: nothing is copied and it counts no more', async () => {
    await migration(M, { paths: [{}, { domain: 'file' }] });
    await announced(FEBRUARY);
    expect(await stopAt('2026-02-28T22:23:00Z')).toEqual([]);
    expect(await places()).toBe(2);
    expect(await stopAt(LAST_HOUR)).toEqual(['31']);
    expect(await statusOf(M)).toBe('paused');
    expect(await pathsOf(M)).toEqual({ email: 'ready', file: 'ready' });
    expect(await places()).toBe(0);
    // Once: the next run finds nothing.
    expect(await stopAt('2026-03-01T00:23:00Z')).toEqual([]);
  });

  it('is on the audit log, as what it was and why, under no person’s name', async () => {
    await migration(M);
    await announced(FEBRUARY);
    await stopAt(LAST_HOUR);
    expect(
      await q(`SELECT actor, action, detail FROM audit_log WHERE action IN ($1, $2) ORDER BY action`, [MAPPING_STATUS_ACTION, MIGRATION_UNCONFIRMED]),
    ).toEqual([
      { actor: 'system:twelve-months', action: MAPPING_STATUS_ACTION, detail: { mappingId: M, from: 'active', to: 'paused', via: 'unconfirmed' } },
      { actor: 'system:twelve-months', action: MIGRATION_UNCONFIRMED, detail: { mappingId: M, until: '2026-03-01' } },
    ]);
  });

  it('of a paused one: it stays paused, and gives its place back', async () => {
    await migration(M, { status: 'paused' });
    await announced(FEBRUARY);
    expect(await stopAt(LAST_HOUR)).toEqual(['31']);
    expect(await statusOf(M)).toBe('paused');
    expect(await pathsOf(M)).toEqual({ email: 'ready' });
    expect(await places()).toBe(0);
  });

  it('of one kept copying after its switch: that copying has ended, and Finish can take it up again', async () => {
    await migration(M, { status: 'continuous' });
    await announced(FEBRUARY);
    await stopAt(LAST_HOUR);
    expect(await statusOf(M)).toBe('done');
    expect(await pathsOf(M)).toEqual({ email: 'done' });
    expect(await places()).toBe(0);
  });

  it('of one with both: each as it was, and what was switched over stays so', async () => {
    await migration(M, { paths: [{ state: 'continuous' }, { domain: 'file', state: 'active' }, { domain: 'calendar', state: 'done' }] });
    await announced(FEBRUARY);
    await stopAt(LAST_HOUR);
    expect(await pathsOf(M)).toEqual({ calendar: 'done', email: 'done', file: 'ready' });
    expect(await statusOf(M)).toBe('paused');
    expect(await places()).toBe(0);
  });

  it('comes in the first hours of the month where the last hour was missed, and not a month later', async () => {
    await migration(M);
    await announced(FEBRUARY);
    expect(await standing('2026-03-02T09:23:00Z')).toEqual(['31 2026-03-01']);
    // A deployment that was down for all of March says it again first.
    expect(await stopAt('2026-04-01T00:23:00Z')).toEqual([]);
    expect(await announced('2026-04-01T07:30:00Z')).toEqual(['31 2026-05-01']);
    await q('DELETE FROM audit_log');
    await announced(FEBRUARY);
    expect(await stopAt('2026-03-02T09:23:00Z')).toEqual(['31']);
  });

  it('never without having been said, and never where the next month costs nothing', async () => {
    await migration(M);
    expect(await stopAt(LAST_HOUR)).toEqual([]);
    await announced(FEBRUARY);
    await q('DELETE FROM tier_pick');
    await q('DELETE FROM data_allowance');
    expect(await stopAt(LAST_HOUR)).toEqual([]);
    expect(await statusOf(M)).toBe('active');
  });

  it('stops each one that nobody confirmed, and leaves the one that somebody did', async () => {
    await migration(M);
    await migration(SECOND);
    await announced(FEBRUARY);
    await happened(SECOND, MIGRATION_KEPT, {}, '2026-02-12T10:00:00Z');
    expect(await stopAt(LAST_HOUR)).toEqual(['31']);
    expect(await statusOf(SECOND)).toBe('active');
  });
});

describe('afterwards', () => {
  const stopped = async () => (await inScope((db) => readStopped(db, TENANT))).map((s) => `${s.mappingId.slice(-2)} ${day(s.stopsFrom)} ${s.status} ${s.told}`);

  it('it says since when, until somebody starts it again', async () => {
    await migration(M);
    await migration(SECOND, { status: 'continuous' });
    await announced(FEBRUARY);
    expect(await stopped()).toEqual([]);
    await stopAt(LAST_HOUR);
    expect(await stopped()).toEqual(['31 2026-03-01 paused false', '32 2026-03-01 done false']);
    await inScope(async (db) => recordStopsMailed(db, TENANT, await readStopped(db, TENANT), 'stopped'));
    expect(await stopped()).toEqual(['31 2026-03-01 paused true', '32 2026-03-01 done true']);
    await q(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [M]);
    await inScope((db) => recordMappingStatusChange(db, TENANT, { mappingId: M, from: 'paused', to: 'active', actor: 'u-owner', via: 'start' }));
    expect(await stopped()).toEqual(['32 2026-03-01 done true']);
  });

  it('a start is a confirmation, for another twelve months', async () => {
    await migration(M);
    await announced(FEBRUARY);
    await stopAt(LAST_HOUR);
    await q(`UPDATE path_lifecycle SET state = 'active', ended_at = NULL WHERE mapping_id = $1`, [M]);
    await q(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [M]);
    await happened(M, MAPPING_STATUS_ACTION, { from: 'paused', to: 'active', via: 'start' }, '2026-03-20T10:00:00Z');
    expect(await standing(MARCH)).toEqual([]);
    expect(await announced('2027-01-01T07:30:00Z')).toEqual([]);
    expect(await announced('2027-02-01T07:30:00Z')).toEqual(['31 2027-03-01']);
  });
});
