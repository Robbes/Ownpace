// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE NEXT ROUND OF AN ORDER FOR OLD COPIES FOLLOWS AT ONCE, ON THE APPLIANCE (workplan 0058 T32). The managed edition's half is
 * `apps/worker/src/jobs/a-round-with-no-time-left.integration.test.ts`, and the rule both ask is `goesOnAtOnce` in shared.
 *
 * First the look of each minute by itself. Then the real appliance over PGlite, whose migration has a schedule that never comes: an order that
 * the last stop left between two rounds has its next pass right after the start, and where nothing goes on nothing runs. What is copied and
 * removed is core's, and stood in for. PGlite has one connection, so the rows are written while the appliance is stopped.
 *
 * UUID family: 0058c321-e29b-41d4-a716-44665544xxxx.
 */

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import { OLD_COPIES_ORDERED_KEY, OLD_COPIES_REMOVED_KEY, type CursorStore } from '@openmig/shared';
import { mappingSeed, uuidFromString, type LoadedMapping } from './config-dir.ts';
import { start, type SelfhostHandle } from './index.ts';
import { OldCopiesThatGoOn } from './old-copies-that-go-on.ts';

const stand = vi.hoisted(() => ({ rounds: 0 }));
vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  runFileSync: async () => ({ collectionsListed: 1, scanned: 0, created: 0, updated: 0, adopted: 0, skipped: 0, failed: 0, moves: [], deletions: [] }),
  removeOldCopiesAsOrdered: async () => {
    stand.rounds += 1;
    return { removed: 1, stayed: 0, ended: 'goes_on' };
  },
}));

const AT = '2027-01-02T10:00:00.000Z';
const UP = '2027-01-02T10:15:00.000Z';
const before = (moment: string): Date => new Date(Date.parse(moment) - 1);
const gone = (more: object): string => JSON.stringify({ of: AT, removed: 900, stayed: {}, ...more });

beforeEach(() => {
  stand.rounds = 0;
  vi.stubEnv('OPENMIG_TEST_NOPE', 'not-a-secret');
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

describe('the look of each minute', () => {
  const migration = (name: string) => ({ config: { tenantId: 't', mappingId: name }, mailboxMappingId: `row of ${name}` }) as unknown as LoadedMapping;
  const [ONE, TWO] = [migration('one'), migration('two')];
  const books = (kept: Record<string, string | Error>) => ({
    get: (async (_tenant, mapping, key) => {
      const value = key === OLD_COPIES_REMOVED_KEY ? kept[mapping] : undefined;
      if (value instanceof Error) throw value;
      return value === undefined ? undefined : { value };
    }) as CursorStore['get'],
  });
  const thatGoOn = async (kept: Record<string, string | Error>, began: readonly [LoadedMapping, Date][] = []): Promise<string[]> => {
    const look = new OldCopiesThatGoOn(books(kept));
    for (const [m, at] of began) look.aPassBegan(m, at);
    const ran: string[] = [];
    await look.goOn([ONE, TWO], (m) => void ran.push(m.config.mappingId));
    return ran;
  };

  it('has a pass run where the last round had no time left, and none where a pass began since', async () => {
    const kept = { 'row of one': gone({ goesOnAt: UP }), 'row of two': gone({ goesOnAt: UP }) };
    expect(await thatGoOn(kept)).toEqual(['one', 'two']);
    expect(await thatGoOn(kept, [[ONE, before(UP)], [TWO, new Date(UP)]])).toEqual(['one']);
  });

  it('has none run where nothing was ordered, where it is over, and where the round came to nothing', async () => {
    expect(await thatGoOn({})).toEqual([]);
    expect(await thatGoOn({ 'row of one': gone({ goesOnAt: UP, endedAt: UP }), 'row of two': gone({}) })).toEqual([]);
  });

  it('one whose books cannot be read keeps no other from it', async () => {
    expect(await thatGoOn({ 'row of one': new Error('Connection terminated'), 'row of two': gone({ goesOnAt: UP }) })).toEqual(['two']);
  });
});

describe('on the real appliance', () => {
  const TENANT = '0058c321-e29b-41d4-a716-446655440001';
  const MAPPING = '0058c321-e29b-41d4-a716-446655440002';
  const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));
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
  const boot = (cfg: string, dataDir: string): Promise<SelfhostHandle> => start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: 'localhost' });
  const asTheDatabase = async (dataDir: string, text: string, params: unknown[] = []): Promise<unknown[]> => {
    const driver = pgliteDriver({ dataDir });
    const conn = await driver.acquire();
    try {
      return (await conn.query(text, params)).rows;
    } finally {
      conn.release();
      await driver.end();
    }
  };

  it('an order that a stop left between two rounds goes on at the start, though the schedule never comes', async () => {
    const [cfg, dataDir] = [tempDir('ownpace-goes-on-cfg-'), tempDir('ownpace-goes-on-db-')];
    const dav = { type: 'webdav', url: 'http://localhost:1/dav/', user: 'nobody@invalid', auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' } };
    // 31 February: valid, and it never comes.
    const config = { tenantId: TENANT, mappingId: MAPPING, schedule: { cron: '0 5 31 2 *' }, source: dav, target: dav, domains: { files: { enabled: true, source: dav, target: dav } } };
    writeFileSync(join(cfg, 'mapping.json'), JSON.stringify(config));
    await (await boot(cfg, dataDir)).stop();
    await asTheDatabase(dataDir, `UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [ROW]);
    const keep = (key: string, value: string) =>
      asTheDatabase(dataDir, `INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value) VALUES (gen_random_uuid(), $1, $2, $3, $4)`, [TENANT, ROW, key, value]);
    await keep(OLD_COPIES_ORDERED_KEY, JSON.stringify({ at: AT, count: 8_000, upTo: AT }));
    await keep(OLD_COPIES_REMOVED_KEY, gone({}));

    let handle = await boot(cfg, dataDir);
    await new Promise((done) => setTimeout(done, 400));
    await handle.stop();
    expect(stand.rounds, 'the last round said nothing of another').toBe(0);

    await asTheDatabase(dataDir, 'UPDATE cursor SET cursor_value = $3 WHERE mapping_id = $1 AND folder_path = $2', [ROW, OLD_COPIES_REMOVED_KEY, gone({ goesOnAt: UP })]);
    handle = await boot(cfg, dataDir);
    for (let n = 0; n < 200 && stand.rounds === 0; n += 1) await new Promise((done) => setTimeout(done, 25));
    await handle.stop();
    expect(stand.rounds).toBe(1);
    expect(await asTheDatabase(dataDir, 'SELECT status FROM run WHERE mapping_id = $1', [ROW])).toEqual([{ status: 'succeeded' }]);
  }, 120_000);
});
