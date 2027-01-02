// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO PRESSES AT ONCE ON A MIGRATION THAT STARTS OVER, ON POSTGRES (workplan 0190 T6).
 *
 * An order is one entry that each press reads and writes whole. Two of them in the same moment would each write over what the other did: a *Stop*
 * that a confirmation undid, and then people's mail goes that somebody had just said must stay. Each press holds the migration's row, so the second is decided
 * on what the first wrote. *Start* changes the same row, and asks whether an order stands after that. So of *Start* and the press
 * there is no order in which a migration runs and starts over at the same time.
 *
 * PGlite has one connection, so there nothing can race. This runs two on a real server, as the serving role under row security. The first
 * holds its transaction open, and the second starts inside it.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import { noteStartOverCounted, startOverOrdered, type StartOverResponse } from '@openmig/shared';
import { runMigrations } from './migrate.ts';
import { pgDriver, withTenant, type PgDatabase } from './db.ts';
import type { LedgerDriver } from './driver.ts';
import { applyMappingStatusChange } from './mapping-status-audit.ts';
import { startOverOf } from './nothing-runs-while-it-starts-over.ts';
import {
  pressConfirmStartOver,
  pressStartOver,
  pressStopStartOver,
  readStartOverPage,
  takeBackStartOver,
  type StartOverOutcome,
} from './a-migration-that-starts-over.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

// UUID family 0190d900-…, unused elsewhere in the repo.
const TENANT = '0190d900-e29b-41d4-a716-446655440001';
const OTHER = '0190d900-e29b-41d4-a716-446655440002';
const CONN = '0190d900-e29b-41d4-a716-446655440011';
const BOX = '0190d900-e29b-41d4-a716-446655440021';
const MAPPING = '0190d900-e29b-41d4-a716-446655440031';
const COUNTED_AT = '2027-01-02T10:05:00.000Z';

/** How long the first press holds its transaction open, and when the second starts. */
const HOLD_MS = 500;
const SECOND_AFTER_MS = 100;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let dbName: string;
let pool: Pool;
let driver: LedgerDriver;

beforeAll(async () => {
  dbName = `start_over_races_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const admin = new Pool({ connectionString: ADMIN_URL });
  await admin.query(`CREATE DATABASE ${dbName}`);
  await admin.end();
  const url = new URL(ADMIN_URL!);
  url.pathname = `/${dbName}`;
  pool = new Pool({ connectionString: url.toString(), max: 4 });
  driver = pgDriver(pool, { role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  for (const id of [TENANT, OTHER]) await pool.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'races', 'active')`, [id]);
  await pool.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','d','{}'::jsonb,'connected')`, [CONN, TENANT]);
  await pool.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`, [BOX, TENANT, CONN]);
  await pool.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [MAPPING, TENANT, BOX]);
  await pool.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'email',true)`, [TENANT, MAPPING]);
  await pool.query(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status) VALUES ($1,$2,'email','INBOX','<1@example.test>',$3,'copied')`,
    [TENANT, MAPPING, '1'.padStart(64, '0')],
  );
}, 120_000);

afterAll(async () => {
  await pool?.end();
  // Without FORCE, as the races of the address table end: no connection is ended on purpose.
  const admin = new Pool({ connectionString: ADMIN_URL });
  await admin.query(`DROP DATABASE IF EXISTS ${dbName}`);
  await admin.end();
});

beforeEach(async () => {
  await pool.query('DELETE FROM cursor WHERE mapping_id = $1', [MAPPING]);
  await pool.query(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [MAPPING]);
  await pool.query(
    `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at) VALUES ($1,$2,'email','active',now(),now())
     ON CONFLICT (mapping_id, domain) DO UPDATE SET state = 'active'`,
    [TENANT, MAPPING],
  );
});

const by = (body?: unknown) => ({ mappingId: MAPPING, actor: 'robin', body });
const press = (db: PgDatabase) => pressStartOver(db, TENANT, by({ kinds: ['email'] }), new Date());
const confirm = (db: PgDatabase) => pressConfirmStartOver(db, TENANT, by({ countedAt: COUNTED_AT, goes: 1 }), new Date());
const stop = (db: PgDatabase) => pressStopStartOver(db, TENANT, by(), new Date());
const inTenant = <T>(fn: (db: PgDatabase) => Promise<T>, tenant = TENANT) => withTenant(driver, tenant, fn);
const page = () => inTenant((db) => readStartOverPage(db, TENANT, MAPPING, new Date())) as Promise<StartOverResponse>;
const status = async () => (await pool.query(`SELECT status FROM mailbox_mapping WHERE id = $1`, [MAPPING])).rows[0].status as string;
const start = () => applyMappingStatusChange(driver, TENANT, { mappingId: MAPPING, from: 'paused', to: 'active', actor: 'robin', via: 'start' });
const stateOf = (outcome: StartOverOutcome) => (outcome.ok ? outcome.body.startOver?.state : outcome.refusal.error);

/** The first holds its transaction open, and the second starts in it. */
async function atOnce<A, B>(first: (db: PgDatabase) => Promise<A>, second: () => Promise<B>): Promise<[A, B]> {
  const one = inTenant(async (db) => {
    const answer = await first(db);
    await sleep(HOLD_MS);
    return answer;
  });
  await sleep(SECOND_AFTER_MS);
  return Promise.all([one, second()]);
}
async function counted(): Promise<void> {
  await inTenant(press);
  await inTenant(async (db) => {
    const of = startOverOf(db, TENANT, MAPPING);
    await noteStartOverCounted(of, { of: (await startOverOrdered(of))!.at, kinds: { email: { goes: 1, alreadyGone: 0, stays: {} } }, endedAt: COUNTED_AT });
  });
}

describe('a Stop and a confirmation in the same moment', () => {
  it('the Stop that came first stands: the confirmation is refused, and nothing may go', async () => {
    await counted();
    const [stopped, confirmed] = await atOnce(stop, () => inTenant(confirm));
    expect([stateOf(stopped), stateOf(confirmed)]).toEqual(['ended', 'count_changed']);
    expect((await page()).startOver).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
    expect((await inTenant((db) => startOverOrdered(startOverOf(db, TENANT, MAPPING))))?.confirmed).toBeUndefined();
  });

  it('the Stop that came second ends what was confirmed', async () => {
    await counted();
    const [confirmed, stopped] = await atOnce(confirm, () => inTenant(stop));
    expect([stateOf(confirmed), stateOf(stopped)]).toEqual(['removing', 'ended']);
    expect((await page()).startOver).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
  });
});

describe('Start and the press in the same moment', () => {
  it('a Start that came second is refused, and the migration stays paused', async () => {
    const [pressed, started] = await atOnce(press, () => start().then(() => 'started', (error: Error) => error.name));
    expect([stateOf(pressed), started]).toEqual(['counting', 'StartingOver']);
    expect(await status()).toBe('paused');
  });

  it('a press that came second pauses what the Start set running', async () => {
    await pool.query(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [MAPPING]);
    await pool.query(`UPDATE path_lifecycle SET state = 'paused' WHERE mapping_id = $1`, [MAPPING]);
    const [, pressed] = await atOnce(
      async (db) => void (await db.execute(`UPDATE mailbox_mapping SET status = 'active' WHERE id = '${MAPPING}'`)),
      () => inTenant(press),
    );
    expect(stateOf(pressed)).toBe('counting');
    expect(pressed.ok && pressed.forAPass?.paused).toBe(true);
    expect(await status()).toBe('paused');
  });
});

describe('two presses', () => {
  it('are one order, and one pass', async () => {
    const [one, two] = await atOnce(press, () => inTenant(press));
    expect(one.ok && two.ok && one.body.startOver?.orderedAt === two.body.startOver?.orderedAt).toBe(true);
    expect([one.ok && one.forAPass !== undefined, two.ok && two.forAPass !== undefined]).toEqual([true, false]);
  });

  it('a press that is taken back leaves a Stop that came in between as it is', async () => {
    const pressed = await inTenant(press);
    if (!pressed.ok) throw new Error(pressed.refusal.error);
    await inTenant(stop);
    await inTenant((db) => takeBackStartOver(db, TENANT, by(), pressed.forAPass!));
    expect((await page()).startOver).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
    expect(await status()).toBe('paused');
  });
});

describe('another organisation', () => {
  it('sees nothing of it, and presses nothing', async () => {
    await counted();
    expect(await inTenant((db) => readStartOverPage(db, OTHER, MAPPING, new Date()), OTHER)).toBeUndefined();
    for (const one of [pressStartOver, pressConfirmStartOver, pressStopStartOver]) {
      const answer = await inTenant((db) => one(db, OTHER, by({ kinds: ['email'], countedAt: COUNTED_AT, goes: 1 }), new Date()), OTHER);
      expect(stateOf(answer)).toBe('migration_not_found');
    }
    expect((await page()).startOver?.state).toBe('counted');
  });
});
