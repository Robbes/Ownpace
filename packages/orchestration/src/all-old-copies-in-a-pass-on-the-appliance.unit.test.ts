// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE OLD COPIES THAT SOMEBODY ORDERED WITH ONE PRESS, IN THE APPLIANCE'S PASS (workplan 0058 T31).
 *
 * The appliance's own pass over a real ledger (PGlite), with its real writer against a WebDAV server on this machine. Only the reading
 * of the files is stood in. What is removed and what stays is core's (`all-old-copies-with-one-press` there).
 */

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PgCursorStore, PgLedger, createPgliteDb, runMigrations, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import {
  DISCOVERY_DOMAINS, asMappingId, asTenantId, oldCopiesOf, orderOldCopies, parseMappingConfig, phasesOfTheMigration, readOldCopiesOrder,
  type MigrationStatus, type MigrationStatusStore, type PassStopReason,
} from '@openmig/shared';

/** How many copies there were when the files were read. */
const read = vi.hoisted(() => ({ with: [] as number[], holds: new Map<string, string>() }));
vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  runFileSync: async () => {
    read.with.push(read.holds.size);
    return { collectionsListed: 1, scanned: 2, created: 0, skipped: 2, adopted: 0, updated: 0, failed: 0, moved: 0, deletions: [] };
  },
}));

const { runAllDomains } = await import('./orchestration.ts');

// UUID family 0058c310-…, unused elsewhere in the repo.
const TENANT = '0058c310-e29b-41d4-a716-446655440001';
const MAPPING = '0058c310-e29b-41d4-a716-446655440002';
const of = { tenantId: asTenantId(TENANT), mappingId: asMappingId(MAPPING) };
const PASSWORD_ENV = 'A_PASSWORD_FOR_THE_OLD_COPIES_TEST';
const ROOT = '/remote.php/dav/files/someone/';
const MANY = 30;
const key = (n: number): string => n.toString(16).padStart(64, '0');

let driver: LedgerDriver;
let ledgerDb: PgDatabase;
let server: Server;
const { holds } = read;
const asked: string[] = [];
/** How many requests the new account has at one moment, and the most there were. */
const atOnce = { now: 0, most: 0 };

const webdav = () => ({
  type: 'webdav',
  url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${ROOT}`,
  user: 'someone',
  auth: { kind: 'login', passwordFromEnv: PASSWORD_ENV },
});
const mapping = (files: { readonly concurrency?: number }) =>
  parseMappingConfig({ tenantId: TENANT, mappingId: MAPPING, source: webdav(), target: webdav(), domains: { files: { enabled: true, source: webdav(), target: webdav(), ...files } } });
const store: MigrationStatusStore = {
  initDomainStatus: async () => {},
  markInProgress: async () => {},
  markCompleted: async () => {},
  markPaused: async () => {},
  markFailed: async () => {},
  markSwitchedOff: async () => ({ state: 'skipped' }),
  markSwitchedOn: async () => {},
  getStatus: async () => DISCOVERY_DOMAINS.map((domain) => ({ domain, completedAt: '2026-09-01T00:00:00.000Z' }) as MigrationStatus),
};
const phases = (status: 'active' | 'cutover') => async () => ({ anyRuns: true, grantWithdrawnAt: null, phaseOf: phasesOfTheMigration(status) });
const aPass = (whyItStops: () => Promise<PassStopReason | null> = async () => null, now: 'active' | 'cutover' = 'active', files = {}) =>
  runAllDomains(mapping(files), store, phasesOfTheMigration('active'), phases(now), { ledgerDb }, () => true, whyItStops);
const order = () => readOldCopiesOrder({ cursors: new PgCursorStore(ledgerDb), ...of });
const oldOnes = () => [...holds.keys()].filter((path) => path.startsWith('photos/')).length;

async function press(): Promise<void> {
  const open = (await new PgLedger(ledgerDb).listMoves(of.tenantId, of.mappingId, 'file')).filter(({ acknowledgedAt }) => acknowledgedAt === undefined);
  const which = oldCopiesOf(open);
  expect(which).toHaveLength(MANY);
  await orderOldCopies({ cursors: new PgCursorStore(ledgerDb), ...of }, which, new Date());
}

beforeAll(async () => {
  process.env[PASSWORD_ENV] = 'not-a-real-password';
  const made = await createPgliteDb({});
  [driver, ledgerDb] = [made.driver, made.db];
  await runMigrations({ driver, logger: () => {} });
  server = createServer((req, res) => {
    const path = decodeURIComponent(req.url ?? '').slice(ROOT.length);
    asked.push(`${req.method} ${path}`);
    atOnce.most = Math.max(atOnce.most, (atOnce.now += 1));
    const version = holds.get(path);
    const say = (status: number, headers: Record<string, string> = {}) =>
      void setTimeout(() => {
        atOnce.now -= 1;
        res.writeHead(status, headers).end();
      }, 2);
    if (req.method === 'HEAD') return version === undefined ? say(404) : say(200, { etag: version });
    if (req.method !== 'DELETE') return say(405);
    if (req.headers['if-match'] !== version) return say(412);
    holds.delete(path);
    return say(204);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
}, 120_000);

afterAll(async () => {
  delete process.env[PASSWORD_ENV];
  await new Promise((resolve) => server?.close(resolve));
  await driver?.end();
});

beforeEach(async () => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
  holds.clear();
  asked.length = 0;
  Object.assign(atOnce, { now: 0, most: 0 });
  read.with.length = 0;
  const conn = await driver.acquire();
  try {
    for (const table of ['item', 'cursor', 'mailbox_mapping', 'mailbox', 'connection', 'tenant']) await conn.query(`DELETE FROM ${table}`);
    await conn.query('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'old copies']);
    await conn.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','dropbox','d','{}'::jsonb,'connected')`, [MAPPING, TENANT]);
    await conn.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1,$2,$1,'user')`, [MAPPING, TENANT]);
    await conn.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$1,'active')`, [MAPPING, TENANT]);
    for (let n = 1; n <= MANY; n += 1) {
      const [old, now] = [`photos/${n}.jpg`, `Photos/${n}.jpg`];
      holds.set(old, `"old ${n}"`).set(now, `"new ${n}"`);
      await conn.query(
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, source_ref_href, content_hash, status, target_ref, target_version,
                           moved_to_collection, moved_to_natural_key_hash, moved_recorded_at)
         VALUES ($1, $2, 'file', 'Photos', $3, $4, $5, $6, 'copied', $7, $8, 'Photos', $9, now()),
                ($1, $2, 'file', 'Photos', $10, $9, $5, $6, 'copied', $11, $12, NULL, NULL, NULL)`,
        [TENANT, MAPPING, old, key(2 * n), `id:${n}`, `h:${n}`, JSON.stringify({ id: old }), `old ${n}`, key(2 * n + 1), now, JSON.stringify({ id: now }), `new ${n}`],
      );
    }
  } finally {
    conn.release();
  }
});

describe("the appliance's pass and an order for all old copies", () => {
  it('reads the files first and then removes them through its own writer, each looked at before it goes', async () => {
    holds.set('photos/7.jpg', '"somebody changed it"');
    await press();
    await aPass();
    expect(read.with, 'all were there when the files were read').toEqual([2 * MANY]);
    expect([oldOnes(), holds.size]).toEqual([1, MANY + 1]);
    expect(await order()).toMatchObject({ count: MANY, removed: MANY - 1, stayed: [{ code: 'edited_on_target', count: 1 }], state: 'done' });
    // Before an old copy goes both are looked at: each is there, and as it was written. That goes for a few at a time (T32), for each of them.
    const went = asked.filter((what) => what.startsWith('DELETE')).map((what) => what.slice('DELETE photos/'.length));
    expect(went).toHaveLength(MANY - 1);
    for (const path of went) {
      const before = asked.slice(0, asked.indexOf(`DELETE photos/${path}`));
      expect(before, path).toContain(`HEAD Photos/${path}`);
      expect(before.lastIndexOf(`HEAD photos/${path}`), path).toBeGreaterThan(before.indexOf(`HEAD Photos/${path}`));
    }
    // And one file of its folder is asked for in capitals that nobody gives it, for on some disks two names are one file.
    expect(asked.filter((what) => what.endsWith('.jPg'))).toHaveLength(1);
    // And an order is carried out once.
    asked.length = 0;
    await aPass();
    expect(asked).toEqual([]);
  });

  it('a few at a time, and one after the other where the configuration copies files like that', async () => {
    await press();
    await aPass();
    expect([oldOnes(), atOnce.most]).toEqual([0, 4]);
  });

  it.each([[1, 1], [2, 2], [9, 4]])('with `concurrency: %i` for the files it has %i requests at once', async (concurrency, most) => {
    await press();
    await aPass(undefined, 'active', { concurrency });
    expect([oldOnes(), atOnce.most]).toEqual([0, most]);
  });

  it('removes nothing that nobody ordered, and nothing after a pass that was told to stop', async () => {
    await aPass();
    expect([oldOnes(), asked]).toEqual([MANY, []]);
    await press();
    // Told only once the files were read: it is asked again before anything is removed.
    let times = 0;
    await aPass(async () => ((times += 1) > 1 ? 'no_longer_runs' : null));
    expect([oldOnes(), asked, (await order())?.state]).toEqual([MANY, [], 'going']);
    await aPass();
    expect([oldOnes(), (await order())?.state]).toEqual([0, 'done']);
  });

  it('removes nothing once the files have switched over', async () => {
    await press();
    await aPass(undefined, 'cutover');
    expect([oldOnes(), asked.filter((what) => what.startsWith('DELETE'))]).toEqual([MANY, []]);
    expect(await order()).toMatchObject({ removed: 0, state: 'stopped', stoppedBecause: 'after_cutover' });
  });
});
