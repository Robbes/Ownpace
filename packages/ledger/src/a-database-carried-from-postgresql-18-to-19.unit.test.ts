// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN APPLIANCE'S DATABASE CARRIED FROM POSTGRESQL 18 TO 19 (workplan 0181 T2).
 *
 * Every PGlite appliance holds a PostgreSQL 18 directory, written by PGlite
 * 0.5; this build's PGlite 0.6 is PostgreSQL 19 and cannot open one (0181
 * §2). So the start carries it over first (`pglite-ready.ts`): the old engine
 * reads a copy, the new one writes a 19 cluster, the two are checked equal,
 * and only then are the directories swapped, the 18 one kept beside.
 *
 * The 18 directory here is made as an appliance makes it: by the old engine,
 * the ledger chain applied by the real migration runner, then a ledger of
 * items, runs and their events. The carry-over is the real one, in its own
 * process, in chunks small enough to cross many.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite as PGlite18 } from 'pglite-postgres18';
import { pgcrypto as pgcrypto18 } from 'pglite-postgres18/contrib/pgcrypto';

import type { LedgerConnection, LedgerDriver } from './driver.ts';
import { runMigrations, listMigrationVersions } from './migrate.ts';
import { createPgliteDb } from './pglite-driver.ts';
import { keptDirectories, pgVersionOf, pgliteLayout } from './pglite-directory.ts';
import { holdPgliteLock } from './pglite-lock.ts';
import { PgliteNotReady, readyPgliteDirectory } from './pglite-ready.ts';
import { carryOver } from './pglite-carry-over.ts';

const MIGRATIONS = fileURLToPath(new URL('../migrations', import.meta.url));
const T = '11111111-1111-4111-8111-111111111111';
const M = '22222222-2222-4222-8222-222222222222';
const ITEMS = 3_000;
const RUNS = 40;
const EVENTS = 1_200;

/** The migration runner on the old engine: the seam it needs, nothing more. */
function driverOn(db: PGlite18): LedgerDriver {
  const conn = {
    query: async (text: string, params?: readonly unknown[]) => ({ rows: (await db.query(text, params as unknown[])).rows }),
    exec: async (sql: string) => {
      await db.exec(sql);
    },
    within: <W>(work: () => Promise<W>) => work(),
    release: () => {},
  } as unknown as LedgerConnection;
  return { role: undefined, acquire: async () => conn, end: async () => {} } as unknown as LedgerDriver;
}

let scratch: string;
let template: string; // an appliance's 18 directory, made once and copied for each case
let carriedRoot: string; // where the first case carried one over, for the case that stops inside the swap
const quiet = { info: () => {}, warn: () => {} };

function freshRoot(): string {
  const root = mkdtempSync(join(scratch, 'root-'));
  return root;
}

function sums(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(dir, p)] = createHash('sha256').update(readFileSync(p)).digest('hex');
    }
  };
  walk(dir);
  return out;
}

beforeAll(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'pglite-carry-'));
  template = join(scratch, 'template-18');
  const db = new PGlite18(template, { extensions: { pgcrypto: pgcrypto18 } });
  await db.waitReady;
  await runMigrations({ driver: driverOn(db), migrationsDir: MIGRATIONS, logger: () => {} });
  await db.exec(`
    INSERT INTO tenant (id, name) VALUES ('${T}', 'selfhost');
    INSERT INTO connection (id, tenant_id, role, kind, display_name) VALUES
      ('33333333-3333-4333-8333-333333333331', '${T}', 'source', 'imap', 'source'),
      ('33333333-3333-4333-8333-333333333332', '${T}', 'target', 'imap', 'target');
    INSERT INTO mailbox (id, tenant_id, connection_id) VALUES
      ('44444444-4444-4444-8444-444444444441', '${T}', '33333333-3333-4333-8333-333333333331');
    INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id) VALUES ('${M}', '${T}', '44444444-4444-4444-8444-444444444441');
    INSERT INTO item (tenant_id, mapping_id, domain, item_type, collection, natural_key, natural_key_hash,
                      content_hash, size_bytes, source_ref, target_ref, status, attempt_count, last_error,
                      first_seen_at, last_synced_at, updated_at, display_name)
    SELECT '${T}', '${M}', d.domain, CASE d.domain WHEN 'email' THEN 'mail' ELSE d.domain END, f.folder,
           'imap://source/' || f.folder || '/' || g || '/<' || md5(g::text) || '@example.invalid>',
           encode(sha256(('nk' || g)::bytea), 'hex'), encode(sha256(('ct' || g)::bytea), 'hex'),
           1000 + (g::bigint * 7919) % 5000000,
           jsonb_build_object('uid', g, 'folder', f.folder, 'messageId', '<' || md5(g::text) || '@example.invalid>'),
           jsonb_build_object('id', md5('t' || g), 'path', '/target/' || f.folder || '/' || g),
           s.status, CASE s.status WHEN 'failed' THEN 3 ELSE 0 END,
           CASE s.status WHEN 'failed' THEN 'The server answered 503 while the item was being written' END,
           now() - (g % 1000) * interval '1 minute', now(), now(), 'Message ' || g || ' ' || repeat('x', g % 40)
      FROM generate_series(1, ${ITEMS}) g
      CROSS JOIN LATERAL (SELECT CASE WHEN g % 100 < 70 THEN 'email' WHEN g % 100 < 85 THEN 'file'
                                      WHEN g % 100 < 93 THEN 'calendar' WHEN g % 100 < 98 THEN 'contact'
                                      ELSE 'task' END AS domain) d
      CROSS JOIN LATERAL (SELECT (ARRAY['INBOX','Sent','Archive/2025','Drafts'])[1 + (g % 4)] AS folder) f
      CROSS JOIN LATERAL (SELECT CASE WHEN g % 50 = 0 THEN 'failed' WHEN g % 33 = 0 THEN 'skipped'
                                      WHEN g % 20 = 0 THEN 'adopted' ELSE 'copied' END AS status) s;
    INSERT INTO run (id, tenant_id, mapping_id, kind, status)
      SELECT ('55555555-5555-4555-8555-' || lpad(g::text, 12, '0'))::uuid, '${T}', '${M}', 'incremental', 'succeeded'
        FROM generate_series(1, ${RUNS}) g;
    INSERT INTO run_event (tenant_id, run_id, message)
      SELECT '${T}', ('55555555-5555-4555-8555-' || lpad((1 + g % ${RUNS})::text, 12, '0'))::uuid,
             'pass step ' || g || ': it''s ' || repeat('y', g % 80)
        FROM generate_series(1, ${EVENTS}) g;
    INSERT INTO app_event (tenant_id, level, event, reference)
      SELECT '${T}', 'warn', 'selfhost.pass_failed', substr(md5(g::text), 1, 8) FROM generate_series(1, 30) g;
  `);
  await db.close();
  expect(pgVersionOf(template)).toBe('18');
}, 180_000);

afterAll(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

describe('an appliance\'s PostgreSQL 18 directory, at the first start on PostgreSQL 19', () => {
  it('is carried over in its own process, every row equal, the original kept byte for byte', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    cpSync(template, dir, { recursive: true });
    const before = sums(dir);

    const lines: string[] = [];
    const log = { info: (m: string) => lines.push(m), warn: (m: string) => lines.push(m) };
    const lock = await holdPgliteLock(pgliteLayout(dir).lock);
    let ready;
    try {
      ready = await readyPgliteDirectory({ dir, chunkRows: 500, log });
    } finally {
      lock.release();
    }

    expect(pgVersionOf(dir)).toBe('19');
    expect(ready.carriedOver).toBeDefined();
    const carried = ready.carriedOver!;
    expect(carried.fromVersion).toMatch(/^18\./);
    expect(carried.toVersion).toMatch(/^19\./);
    expect(carried.migrations).toBe(listMigrationVersions(MIGRATIONS).length);
    // The item ledger, the runs and their events, and every row beside them.
    expect(carried.rows).toBeGreaterThanOrEqual(ITEMS + RUNS + EVENTS + 30);
    // T1's one difference of form (0181 §4.1): read as the same constraint, printed by 19 with
    // a pair of brackets fewer.
    expect(carried.sameButPrinted.join(' ')).toMatch(/mailbox_mapping_test_marker_check/);

    // The original, renamed and kept: every file as it was.
    const kept = keptDirectories(pgliteLayout(dir));
    expect(kept).toHaveLength(1);
    expect(ready.kept.map((k) => k.path)).toEqual(kept);
    expect(sums(kept[0]!)).toEqual(before);
    expect(existsSync(pgliteLayout(dir).work)).toBe(false);
    expect(lines.join('\n')).toMatch(/made by PostgreSQL 18; carrying it over to 19/);
    expect(lines.join('\n')).toMatch(/every row checked equal/);

    // And this build opens it, finds every migration applied, and reads the ledger.
    const made = await createPgliteDb({ dataDir: dir, role: 'app_user' });
    try {
      const result = await runMigrations({ driver: made.driver, migrationsDir: MIGRATIONS, logger: () => {} });
      expect(result.applied).toEqual([]);
      const conn = await made.driver.acquire();
      try {
        const counts = (await conn.query<{ items: number; failed: number; events: number }>(
          `SELECT (SELECT count(*)::int FROM item) AS items,
                  (SELECT count(*)::int FROM item WHERE status = 'failed') AS failed,
                  (SELECT count(*)::int FROM run_event) AS events`,
        )).rows[0]!;
        expect(counts).toEqual({ items: ITEMS, failed: ITEMS / 50, events: EVENTS });
        const rls = (await conn.query<{ on: boolean }>(`SELECT relrowsecurity AS on FROM pg_class WHERE relname = 'item'`)).rows[0]!;
        expect(rls.on).toBe(true);
      } finally {
        conn.release();
      }
    } finally {
      await made.close();
    }
    carriedRoot = root;
  }, 240_000);

  it('finishes a carry-over that stopped between the swap\'s two renames, at the next start', async () => {
    expect(carriedRoot, 'the first case carried one over').toBeDefined();
    const root = freshRoot();
    const dir = join(root, 'pglite');
    const layout = pgliteLayout(dir);
    // The state a stop leaves after the first rename: the 18 directory kept, the checked 19 one
    // still in the work area, and an empty directory where the start's writable-check made one.
    const keptFrom = keptDirectories(pgliteLayout(join(carriedRoot, 'pglite')))[0]!;
    cpSync(keptFrom, join(root, 'pglite.postgresql-18-20261202T080000Z'), { recursive: true });
    mkdirSync(layout.work, { recursive: true });
    cpSync(join(carriedRoot, 'pglite'), layout.newCluster, { recursive: true });
    writeFileSync(layout.verified, JSON.stringify({ fromVersion: '18.7', toVersion: '19.0', tables: 34, rows: 4270, sequences: 0, migrations: 73, carrySeconds: 1, checkSeconds: 1, bytesBefore: 1, bytesAfter: 1, sameButPrinted: [] }));
    mkdirSync(dir);

    const ready = await readyPgliteDirectory({ dir, log: quiet });
    expect(pgVersionOf(dir)).toBe('19');
    expect(ready.carriedOver?.kept).toBe(join(root, 'pglite.postgresql-18-20261202T080000Z'));
    expect(existsSync(layout.work)).toBe(false);
  }, 60_000);

  it('refuses, before it writes anything, when the data root has too little room', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    cpSync(template, dir, { recursive: true });
    const before = sums(dir);
    const refused = await readyPgliteDirectory({ dir, log: quiet, freeBytes: () => 10 * 1048576 }).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(PgliteNotReady);
    expect((refused as Error).message).toMatch(/needs \d+ MB free beside it .* has 10 MB/);
    expect((refused as Error).message).toMatch(/Nothing was changed/);
    expect(existsSync(pgliteLayout(dir).work)).toBe(false);
    expect(sums(dir)).toEqual(before);
  }, 60_000);

  it('says what failed, removes its work area, and changes nothing when the carry-over fails', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    cpSync(template, dir, { recursive: true });
    const before = sums(dir);
    const failing = join(root, 'a-carry-over-that-disagrees.mjs');
    writeFileSync(
      failing,
      `console.log('PGLITE-CARRY-OVER-RESULT ' + JSON.stringify({ ok: false, reason: 'the two databases do not agree, so nothing was swapped: public.item: 3000 rows became 2999' })); process.exit(1);`,
    );
    const refused = await readyPgliteDirectory({ dir, log: quiet, carryOverScript: failing }).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(PgliteNotReady);
    expect((refused as Error).message).toMatch(/carrying it over to 19 failed: the two databases do not agree/);
    expect((refused as Error).message).toMatch(/Nothing in .* was changed\. Start the appliance again/);
    expect(existsSync(pgliteLayout(dir).work)).toBe(false);
    expect(sums(dir)).toEqual(before);
    expect(keptDirectories(pgliteLayout(dir))).toEqual([]);

    const silent = join(root, 'a-carry-over-that-dies.mjs');
    writeFileSync(silent, `console.error('out of memory'); process.exit(9);`);
    const died = await readyPgliteDirectory({ dir, log: quiet, carryOverScript: silent }).catch((e: unknown) => e);
    expect((died as Error).message).toMatch(/its process ended with 9 before it said it was done; it said: out of memory/);
    expect(sums(dir)).toEqual(before);
  }, 60_000);

  it('removes a work area an earlier carry-over left beside an 18 directory, and begins again', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    cpSync(template, dir, { recursive: true });
    const layout = pgliteLayout(dir);
    mkdirSync(layout.work, { recursive: true });
    writeFileSync(join(layout.work, 'half-written'), 'x');
    // Stopped by the space check right after the work area went: no copy needed to see it go.
    await expect(readyPgliteDirectory({ dir, log: quiet, freeBytes: () => 0 })).rejects.toThrow(/free beside it/);
    expect(existsSync(layout.work)).toBe(false);
  }, 60_000);
});

describe('what else a start can find where the database should be', () => {
  function fakeCluster(dir: string, major: string): void {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'PG_VERSION'), `${major}\n`);
  }

  it('refuses a directory of another major, naming it, and changes nothing', async () => {
    for (const major of ['17', '20']) {
      const dir = join(freshRoot(), 'pglite');
      fakeCluster(dir, major);
      await expect(readyPgliteDirectory({ dir, log: quiet })).rejects.toThrow(
        new RegExp(`was made by PostgreSQL ${major}\\. This release opens PostgreSQL 19`),
      );
      expect(readFileSync(join(dir, 'PG_VERSION'), 'utf8')).toBe(`${major}\n`);
    }
  });

  it('opens a 19 directory as before, removing a work area left beside it', async () => {
    const dir = join(freshRoot(), 'pglite');
    fakeCluster(dir, '19');
    const layout = pgliteLayout(dir);
    mkdirSync(layout.work, { recursive: true });
    const ready = await readyPgliteDirectory({ dir, log: quiet });
    expect(ready).toEqual({ kept: [] });
    expect(existsSync(layout.work)).toBe(false);
  });

  it('refuses a missing database beside a kept 18 directory with nothing checked, saying how to put it back', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    const kept = join(root, 'pglite.postgresql-18-20261202T080000Z');
    fakeCluster(kept, '18');
    await expect(readyPgliteDirectory({ dir, log: quiet })).rejects.toThrow(
      new RegExp(`There is no database in .*pglite, and beside it is .*pglite\\.postgresql-18-20261202T080000Z.*rename`),
    );
    expect(existsSync(kept)).toBe(true);
  });

  it('leaves a new install to PGlite, making nothing itself', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    expect(await readyPgliteDirectory({ dir, log: quiet })).toEqual({ kept: [] });
    expect(readdirSync(root)).toEqual([]);
  });

  it('refuses a chunk size that is not a whole number before it reads or writes anything', async () => {
    // The size goes into the SQL that bounds each chunk (LIMIT): a whole number, or nothing runs.
    const root = freshRoot();
    const input = {
      from: join(root, 'pglite'),
      readCopy: join(root, 'read'),
      to: join(root, 'new'),
      verified: join(root, 'verified.json'),
    };
    for (const chunkRows of [0, -1, 2.5, Number.NaN, '500 ; DROP TABLE item' as unknown as number]) {
      await expect(carryOver({ ...input, chunkRows }), String(chunkRows)).rejects.toThrow(/whole number, at least 1/);
    }
    expect(readdirSync(root)).toEqual([]);
  });

  it('keeps the 18 directory\'s name in its own date, beside the database, on one volume', () => {
    const layout = pgliteLayout('/data/state/pglite');
    expect(layout.root).toBe('/data/state');
    expect(layout.work).toBe('/data/state/pglite.carry-over');
    expect(layout.lock).toBe('/data/state/pglite.lock');
    expect(layout.keptPrefix).toBe('pglite.postgresql-18-');
  });
});
