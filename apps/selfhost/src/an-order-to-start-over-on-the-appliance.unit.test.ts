// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ORDER TO START OVER ON THE REAL APPLIANCE (workplan 0190 T5), over PGlite. What is counted and removed is core's, and stood in for.
 *
 * An order pauses its migration, and the appliance schedules running migrations alone. So an order that a restart cut off, or whose time
 * was up, stood still for good unless something has it go on. And while it stands nothing is copied, whatever the status says.
 *
 * Two more things went wrong here (0190 T10). Its end took the count of the old account along, which the appliance makes as it starts. So
 * *Review and start* said that it was counting until the next restart. And a kind that the mapping file had switched off since could not be
 * opened, so its order asked for two and a half hours, and then blamed one of the two accounts.
 *
 * PGlite has one connection, so the rows are written while the appliance is stopped, as its other files do.
 *
 * UUID family: 0190a504-e29b-41d4-a716-44665544xxxx.
 */

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { StartOverDeps } from '@openmig/core';
import { createPgliteDb, PgCursorStore, pgliteDriver, runMigrations, PgLedger, type LedgerDriver } from '@openmig/ledger';
import { START_OVER_COUNTED_KEY, START_OVER_ORDERED_KEY, START_OVER_REMOVED_KEY, orderStartOver, stopStartOver, type DiscoveryDomain, type MappingId, type TenantId } from '@openmig/shared';
import { start, type SelfhostHandle } from './index.ts';
import { mappingSeed, uuidFromString, type LoadedMapping } from './config-dir.ts';
import { OrdersToStartOver } from './starting-over.ts';

const stand = vi.hoisted(() => ({ carry: undefined as unknown as (deps: never, until: number) => Promise<unknown>, read: [] as unknown[], files: 0 }));
vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  carryOutStartOver: (deps: never, until: number) => stand.carry(deps, until),
  readTheOldAccount: async (domain: string, deps: unknown, stops: unknown) => void stand.read.push([domain, deps, stops]),
  runFileSync: async () => {
    stand.files += 1;
    return { collectionsListed: 1, scanned: 0, created: 0, updated: 0, adopted: 0, skipped: 0, failed: 0, moves: [], deletions: [] };
  },
}));

const tempDirs: string[] = [];
const tempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};
afterAll(() => {
  vi.unstubAllEnvs();
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

const TENANT = '0190a504-e29b-41d4-a716-446655440001';
const MAPPING = '0190a504-e29b-41d4-a716-446655440002';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));
const dav = { type: 'webdav', url: 'http://localhost:1/dav/', user: 'nobody@invalid', auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' } };
const caldav = { ...dav, type: 'caldav' };
const carddav = { ...dav, type: 'carddav' };
const CONFIG = {
  tenantId: TENANT,
  mappingId: MAPPING,
  schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
  targetFolderPrefix: 'From before',
  source: dav,
  target: dav,
  domains: { files: { enabled: true, source: dav, target: dav } },
};
const AT = '2027-01-02T10:00:00.000Z';
const CONFIRMED = '2027-01-02T10:10:00.000Z';

function configDir(): string {
  const dir = tempDir('ownpace-over-again-cfg-');
  writeFileSync(join(dir, 'mapping.json'), JSON.stringify(CONFIG));
  return dir;
}
const boot = (cfg: string, dataDir: string): Promise<SelfhostHandle> => start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: 'localhost' });
async function asTheDatabase(dataDir: string, text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const driver = pgliteDriver({ dataDir });
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
    await driver.end();
  }
}
const keep = (dataDir: string, key: string, what: object) =>
  asTheDatabase(dataDir, `INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value) VALUES (gen_random_uuid(), $1, $2, $3, $4)`, [TENANT, ROW, key, JSON.stringify(what)]);
const until = async (what: () => boolean) => {
  for (let n = 0; n < 200 && !what(); n += 1) await new Promise((done) => setTimeout(done, 25));
  expect(what()).toBe(true);
};

beforeEach(() => {
  stand.carry = () => Promise.reject(new Error('nothing was ordered'));
  stand.read.length = 0;
  stand.files = 0;
  vi.stubEnv('OPENMIG_TEST_NOPE', 'not-a-secret');
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

describe('an order that the last stop of the appliance cut off', () => {
  it('goes on at the start, though its migration is paused, with a line in the run history, and one that waits does not', async () => {
    const [cfg, dataDir] = [configDir(), tempDir('ownpace-over-again-db-')];
    await (await boot(cfg, dataDir)).stop();
    await asTheDatabase(dataDir, `UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [ROW]);
    const counted = { of: AT, kinds: { file: { goes: 2, alreadyGone: 0, stays: {}, done: true } }, endedAt: CONFIRMED };
    await keep(dataDir, START_OVER_ORDERED_KEY, { at: AT, kinds: ['file'] });
    await keep(dataDir, START_OVER_COUNTED_KEY, counted);

    // Counted, and waiting for somebody: nothing runs.
    let carried = 0;
    stand.carry = async () => {
      carried += 1;
      return { step: 'removal', went: 1, stayed: 0, ended: 'goes_on' };
    };
    let handle = await boot(cfg, dataDir);
    await new Promise((done) => setTimeout(done, 400));
    await handle.stop();
    expect([carried, await asTheDatabase(dataDir, 'SELECT status FROM run WHERE mapping_id = $1', [ROW])]).toEqual([0, []]);

    await asTheDatabase(dataDir, 'UPDATE cursor SET cursor_value = $3 WHERE mapping_id = $1 AND folder_path = $2', [
      ROW, START_OVER_ORDERED_KEY, JSON.stringify({ at: AT, kinds: ['file'], confirmed: { at: CONFIRMED, countedAt: CONFIRMED, goes: 2 } }),
    ]);
    handle = await boot(cfg, dataDir);
    await until(() => carried > 0);
    await new Promise((done) => setTimeout(done, 300));
    await handle.stop();
    expect(await asTheDatabase(dataDir, 'SELECT status, stats FROM run WHERE mapping_id = $1', [ROW])).toEqual([
      { status: 'succeeded', stats: { startingOver: 'removal', itemsProcessed: 0, errors: 0 } },
    ]);
  }, 120_000);

  it('copies nothing while the order stands, also where the status says that the migration runs, and copies again once it ended', async () => {
    const [cfg, dataDir] = [configDir(), tempDir('ownpace-over-again-db-')];
    await (await boot(cfg, dataDir)).stop();
    await asTheDatabase(dataDir, `UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [ROW]);
    await keep(dataDir, START_OVER_ORDERED_KEY, { at: AT, kinds: ['file'] });
    await keep(dataDir, START_OVER_COUNTED_KEY, { of: AT, kinds: {}, endedAt: CONFIRMED });
    const aPass = async () => {
      const handle = await boot(cfg, dataDir);
      try {
        // Whatever this door says to a migration that starts over, no pass of it copies.
        await fetch(`http://localhost:${handle.port}/mappings/${MAPPING}/run`, { method: 'POST' });
      } finally {
        await handle.stop();
      }
      return stand.files;
    };
    expect(await aPass()).toBe(0);
    await asTheDatabase(dataDir, 'UPDATE cursor SET cursor_value = $3 WHERE mapping_id = $1 AND folder_path = $2', [ROW, START_OVER_ORDERED_KEY, JSON.stringify({ at: AT, kinds: ['file'], stoppedAt: CONFIRMED })]);
    expect(await aPass()).toBe(1);
  }, 120_000);
});

describe('*Review and start*, once it started over', () => {
  it('has a count of the old account to read, as before the first start', async () => {
    const [cfg, dataDir] = [configDir(), tempDir('ownpace-over-again-db-')];
    await (await boot(cfg, dataDir)).stop();
    await asTheDatabase(dataDir, `UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [ROW]);
    await keep(dataDir, START_OVER_ORDERED_KEY, { at: AT, kinds: ['file'], confirmed: { at: CONFIRMED, countedAt: CONFIRMED, goes: 0 } });
    await keep(dataDir, START_OVER_COUNTED_KEY, { of: AT, kinds: { file: { goes: 0, alreadyGone: 1, stays: {}, done: true } }, endedAt: CONFIRMED });
    // The end of a removal, as core has it, once the appliance has counted as it started.
    let [started, over] = [false, false];
    stand.carry = (async ({ ledger, cursors, tenantId, mappingId }: StartOverDeps) => {
      await until(() => started);
      await ledger.draftAgain!(tenantId, mappingId, ['file']);
      await cursors.set(tenantId, mappingId, START_OVER_REMOVED_KEY, { value: JSON.stringify({ of: CONFIRMED, kinds: { file: { goes: 0, alreadyGone: 1, stays: {}, done: true } }, endedAt: new Date().toISOString() }) });
      over = true;
      return { step: 'removal', went: 0, stayed: 0, ended: 'done' };
    }) as never;
    const handle = await boot(cfg, dataDir);
    try {
      const ask = async (path: string) => (await (await fetch(`http://localhost:${handle.port}${path}`)).json()) as Record<string, unknown>;
      // Nobody is at home at this old account, and that is written down as well.
      const counted = async () => ((await ask('/discovery'))[MAPPING] as Array<{ readonly lastDiscoveredAt?: string }>).length;
      const counts = async (many: number) => {
        for (let n = 0; n < 200 && (await counted()) !== many; n += 1) await new Promise((done) => setTimeout(done, 25));
        return counted();
      };
      expect(await counts(1)).toBe(1);
      started = true;
      await until(() => over);
      expect(await ask(`/mappings/${MAPPING}/start-over`)).toMatchObject({ isADraft: true });
      expect(await counts(1), 'nobody counted the old account again').toBe(1);
    } finally {
      await handle.stop();
    }
  }, 120_000);
});

describe('what the appliance does of an order', () => {
  async function appliance(config: object = CONFIG, marker: string | null = null) {
    const made = await createPgliteDb({});
    const driver: LedgerDriver = made.driver;
    await runMigrations({ driver, logger: () => undefined });
    const query = async (text: string, params: unknown[] = []) => {
      const conn = await driver.acquire();
      try {
        return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
      } finally {
        conn.release();
      }
    };
    await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'here', 'active')`, [TENANT]);
    await query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, status) VALUES ($1, $1, 'source', 'nextcloud', 'x', 'connected')`, [TENANT]);
    await query(`INSERT INTO mailbox (id, tenant_id, connection_id, external_id) VALUES ($1, $1, $1, 'x')`, [TENANT]);
    await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, test_marker) VALUES ($2, $1, $1, 'paused', $3)`, [TENANT, ROW, marker]);
    const cursors = new PgCursorStore(made.db);
    const counted: string[] = [];
    const countTheOldAccount = ({ mailboxMappingId }: LoadedMapping) => void counted.push(mailboxMappingId);
    const orders = new OrdersToStartOver({ driver, ledger: new PgLedger(made.db), cursors, ledgerOptions: { ledgerDb: made.db }, countTheOldAccount });
    const m = { config, mailboxMappingId: ROW } as unknown as LoadedMapping;
    const of = { cursors, tenantId: TENANT as TenantId, mappingId: ROW as MappingId };
    const ran = () => query('SELECT status, stats, (SELECT string_agg(message, $2) FROM run_event e WHERE e.run_id = r.id) AS said FROM run r WHERE mapping_id = $1 ORDER BY started_at', [ROW, '|']);
    return { orders, m, of, query, ran, counted, goesOn: async (now?: number) => {
      const which: string[] = [];
      await orders.goOn([m], ({ mailboxMappingId }) => void which.push(mailboxMappingId), now);
      return which.length;
    }, end: () => driver.end() };
  }

  it('opens each kind as its pass opens it: with the folder that all goes into, a test’s marker, the setting of shared calendars, and no window', async () => {
    const kinds: DiscoveryDomain[] = ['calendar', 'contact', 'task', 'file'];
    const here = await appliance({
      ...CONFIG,
      recentOnly: { since: '2026-10-04T00:00:00.000Z' },
      calendars: { copyNotOwned: ['somebody'] },
      domains: {
        calendar: { enabled: true, source: caldav, target: caldav }, contacts: { enabled: true, source: carddav, target: carddav },
        tasks: { enabled: true, source: caldav, target: caldav }, files: { enabled: true, source: dav, target: dav },
      },
    }, '[try-0190]');
    await orderStartOver(here.of, { kinds }, new Date(AT));
    stand.carry = (async ({ open }: StartOverDeps) => {
      for (const domain of kinds) {
        const opened = await open(domain);
        expect(opened.targetFolderPrefix, domain).toBe('From before');
        await opened.read(99);
        await opened.close();
      }
      return { step: 'count', went: 0, stayed: 0, ended: 'goes_on' };
    }) as never;
    expect(await here.orders.cameInThePlaceOfAPass(here.m)).toBe(true);
    expect((await here.ran())[0], 'it came to its end').toMatchObject({ status: 'succeeded' });
    const read = stand.read as [string, { source: object; window?: unknown; calendars?: unknown }, unknown][];
    expect(read.map(([domain, { window, source }, stops]) => [domain, window, /^MarkedOnly/.test(source.constructor.name), stops])).toEqual(kinds.map((domain) => [domain, undefined, true, { until: 99 }]));
    expect(read[0]![1].calendars).toEqual({ copyNotOwned: ['somebody'] });
    await here.end();
  }, 60_000);

  it('goes on at the next minute after a run whose time was up, and a quarter of an hour after one that failed or got no answer', async () => {
    const here = await appliance();
    expect([await here.orders.cameInThePlaceOfAPass(here.m), await here.goesOn()]).toEqual([false, 0]);
    await orderStartOver(here.of, { kinds: ['file'] }, new Date(AT));
    expect(await here.goesOn()).toBe(1);

    const answers: Array<() => Promise<unknown>> = [
      async () => ({ step: 'count', went: 1, stayed: 0, ended: 'goes_on' }),
      async () => ({ step: 'count', went: 0, stayed: 0, ended: 'goes_on', because: 'no_answer' }),
      async () => Promise.reject(new Error('the books are away')),
    ];
    const goesOn: number[][] = [];
    for (const answer of answers) {
      stand.carry = answer;
      expect(await here.orders.cameInThePlaceOfAPass(here.m)).toBe(true);
      goesOn.push([await here.goesOn(), await here.goesOn(Date.now() + 14 * 60_000), await here.goesOn(Date.now() + 16 * 60_000)]);
    }
    expect(goesOn).toEqual([[1, 1, 1], [0, 0, 1], [0, 0, 1]]);
    expect((await here.ran()).map(({ status, said }) => `${String(status)}: ${String(said)}`)).toEqual([
      'succeeded: starting over: 1 copy counted that go, and 0 that stay. The next run goes on with the rest',
      'succeeded: starting over: 0 copies counted that go, and 0 that stay. The next run goes on with the rest (no_answer)',
      expect.stringMatching(/^failed: starting over failed: /),
    ]);
    await stopStartOver(here.of, new Date(AT));
    expect([await here.orders.cameInThePlaceOfAPass(here.m), await here.goesOn(Date.now() + 16 * 60_000)]).toEqual([false, 0]);
    await here.end();
  }, 60_000);

  it('has a run end an order that waits, once a data type has switched over', async () => {
    const here = await appliance();
    const { orderedAt } = await orderStartOver(here.of, { kinds: ['file'] }, new Date(AT));
    await here.of.cursors.set(here.of.tenantId, here.of.mappingId, START_OVER_COUNTED_KEY, { value: JSON.stringify({ of: orderedAt, kinds: {}, endedAt: AT }) });
    expect(await here.goesOn()).toBe(0);
    await here.query(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [ROW]);
    expect(await here.goesOn()).toBe(1);
    await here.end();
  }, 60_000);

  it('has the old account counted again once its copies are gone, and at no other end of a run', async () => {
    const here = await appliance();
    await orderStartOver(here.of, { kinds: ['file'] }, new Date(AT));
    const ends = async (step: string, ended: string) => {
      stand.carry = async () => ({ step, went: 0, stayed: 0, ended });
      await here.orders.cameInThePlaceOfAPass(here.m);
      return here.counted.length;
    };
    expect([await ends('count', 'goes_on'), await ends('removal', 'goes_on'), await ends('removal', 'stopped')]).toEqual([0, 0, 0]);
    // (Nothing was written down of it here, so the run fails, as it should. The order stands.)
    stand.carry = async () => {
      await stopStartOver(here.of, new Date(AT));
      return { step: 'removal', went: 0, stayed: 0, ended: 'done' };
    };
    await here.orders.cameInThePlaceOfAPass(here.m);
    expect(here.counted).toEqual([ROW]);
    await here.end();
  }, 60_000);

  it('tells a run that one of its kinds is switched off by now, and has a run end an order that waits', async () => {
    const here = await appliance({ ...CONFIG, domains: { ...CONFIG.domains, calendar: { enabled: false, source: caldav, target: caldav } } });
    const { orderedAt } = await orderStartOver(here.of, { kinds: ['file'] }, new Date(AT));
    const told: unknown[] = [];
    stand.carry = (async ({ whyItStops }: StartOverDeps) => {
      told.push(await whyItStops!());
      return { step: 'count', went: 0, stayed: 0, ended: 'goes_on' };
    }) as never;
    await here.orders.cameInThePlaceOfAPass(here.m);
    await stopStartOver(here.of, new Date(AT));
    // Ordered with both while the calendar was on, and counted.
    const both = await orderStartOver(here.of, { kinds: ['calendar', 'file'] }, new Date(orderedAt));
    await here.of.cursors.set(here.of.tenantId, here.of.mappingId, START_OVER_COUNTED_KEY, { value: JSON.stringify({ of: both.orderedAt, kinds: {}, endedAt: CONFIRMED }) });
    expect(await here.goesOn()).toBe(1);
    await here.orders.cameInThePlaceOfAPass(here.m);
    expect(told).toEqual([null, 'switched_off']);
    await here.end();
  }, 60_000);

  it('goes on once somebody answered about the places, and not before', async () => {
    const here = await appliance();
    const set = (key: string, what: object) => here.of.cursors.set(here.of.tenantId, here.of.mappingId, key, { value: JSON.stringify(what) });
    const places = [{ domain: 'file', id: 'Photos', name: 'Photos' }];
    const confirmed = { at: AT, kinds: ['file'], confirmed: { at: CONFIRMED, countedAt: CONFIRMED, goes: 0 } };
    await set(START_OVER_ORDERED_KEY, confirmed);
    await set(START_OVER_REMOVED_KEY, { of: CONFIRMED, kinds: {}, endedAt: CONFIRMED, places: { removed: 0, asked: places } });
    expect(await here.goesOn()).toBe(0);
    await set(START_OVER_ORDERED_KEY, { ...confirmed, places: { at: CONFIRMED, which: places } });
    expect(await here.goesOn()).toBe(1);
    await here.end();
  }, 60_000);
});
