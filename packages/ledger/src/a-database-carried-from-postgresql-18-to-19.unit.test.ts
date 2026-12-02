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

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGlite as PGlite18 } from 'pglite-postgres18';
import { pgcrypto as pgcrypto18 } from 'pglite-postgres18/contrib/pgcrypto';
import { log as sharedLog } from '@openmig/shared';

import type { LedgerConnection, LedgerDriver } from './driver.ts';
import { runMigrations, listMigrationVersions } from './migrate.ts';
import { createPgliteDb } from './pglite-driver.ts';
import {
  attemptAt,
  fileSnapshot,
  firstChange,
  flushTree,
  keptDirectories,
  pgVersionOf,
  pgliteLayout,
  readVerified,
  renameSoon,
} from './pglite-directory.ts';
import { holdPgliteLock } from './pglite-lock.ts';
import { PgliteNotReady, moveCommand, readyPgliteDirectory, removeCommand } from './pglite-ready.ts';
import { carryOver, whyItFailed } from './pglite-carry-over.ts';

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
const SUMMARY = { fromVersion: '18.7', toVersion: '19.0', tables: 34, rows: 4270, sequences: 0, migrations: 73, carrySeconds: 1, checkSeconds: 1, bytesBefore: 1, bytesAfter: 1, sameButPrinted: [] };

/** A directory that reads as PostgreSQL 18's: enough for the start, which reads PG_VERSION and sizes. */
function fakeCluster18(dir: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'PG_VERSION'), '18\n');
}

/** A carry-over's program that agrees at once, writing a 19 cluster and its mark, and keeps what it was given. */
interface ChildInput {
  readonly from: string;
  readonly readCopy: string;
  readonly to: string;
  readonly verified: string;
}

function agreeingCarryOver(root: string): { script: string; inputs: () => ChildInput[] } {
  const record = join(root, 'inputs.jsonl');
  const script = join(root, 'a-carry-over-that-agrees.mjs');
  writeFileSync(
    script,
    `import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const input = JSON.parse(process.argv[2]);
appendFileSync(${JSON.stringify(record)}, JSON.stringify(input) + '\\n');
mkdirSync(input.to, { recursive: true });
writeFileSync(join(input.to, 'PG_VERSION'), '19\\n');
const summary = ${JSON.stringify(SUMMARY)};
writeFileSync(input.verified, JSON.stringify(summary));
process.stdout.write('PGLITE-CARRY-OVER-RESULT ' + JSON.stringify({ ok: true, summary }) + '\\n');
`,
  );
  return {
    script,
    inputs: () =>
      existsSync(record)
        ? readFileSync(record, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as ChildInput)
        : [],
  };
}

/** A carry-over's attempt a start left in the work area, its new cluster checked when `mark` is given. */
function leftAttempt(dir: string, name: string, mark?: string) {
  const attempt = attemptAt(join(pgliteLayout(dir).work, name));
  mkdirSync(attempt.newCluster, { recursive: true });
  writeFileSync(join(attempt.newCluster, 'PG_VERSION'), '19\n');
  if (mark !== undefined) writeFileSync(attempt.verified, mark);
  return attempt;
}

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
    const attempt = attemptAt(join(layout.work, 'attempt-20261202T075900Z-00000000'));
    mkdirSync(attempt.dir, { recursive: true });
    cpSync(join(carriedRoot, 'pglite'), attempt.newCluster, { recursive: true });
    writeFileSync(attempt.verified, JSON.stringify(SUMMARY));
    // An older attempt, stopped before its check: never the one moved.
    leftAttempt(dir, 'attempt-20261202T070000Z-00000000');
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

  it('carries over in a directory of its own, never where a stopped start\'s process may still write', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    fakeCluster18(dir);
    const layout = pgliteLayout(dir);
    // What a stopped start leaves, its process perhaps still writing: an attempt of its own.
    const stopped = leftAttempt(dir, 'attempt-20261202T070000Z-0badc0de');
    const { script, inputs } = agreeingCarryOver(root);
    const ready = await readyPgliteDirectory({ dir, log: quiet, carryOverScript: script });
    expect(pgVersionOf(dir)).toBe('19');
    const [input] = inputs();
    expect(input).toBeDefined();
    for (const p of [input!.readCopy, input!.to, input!.verified]) {
      expect(p.startsWith(join(layout.work, 'attempt-')), p).toBe(true);
      expect(p.startsWith(stopped.dir), p).toBe(false);
    }
    expect(dirname(input!.to)).toBe(dirname(input!.verified));
    expect(existsSync(layout.work)).toBe(false);
    expect(ready.carriedOver?.kept).toMatch(/pglite\.postgresql-18-\d{8}T\d{6}Z$/);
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

  it('reads a mark cut short as not checked, and moves nothing on it', async () => {
    // A stop while verified.json was written, or before the disk had it: an empty file, or half
    // of one. The checked-looking cluster beside it is not moved into the database's place.
    for (const mark of ['', '{"fromVersion": "18.7", "toVer']) {
      const root = freshRoot();
      const dir = join(root, 'pglite');
      fakeCluster(join(root, 'pglite.postgresql-18-20261202T080000Z'), '18');
      const attempt = leftAttempt(dir, 'attempt-20261202T075900Z-00000000', mark);
      const refused = await readyPgliteDirectory({ dir, log: quiet }).catch((e: unknown) => e);
      expect(refused, JSON.stringify(mark)).toBeInstanceOf(PgliteNotReady);
      expect((refused as Error).message).toMatch(/There is no database in .*Nothing was changed/);
      expect(pgVersionOf(dir)).toBeNull();
      expect(pgVersionOf(attempt.newCluster)).toBe('19');
    }
  });

  it('refuses a missing database beside a kept 18 directory with nothing checked, saying how to put it back', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    const kept = join(root, 'pglite.postgresql-18-20261202T080000Z');
    fakeCluster(kept, '18');
    const refused = (await readyPgliteDirectory({ dir, log: quiet }).catch((e: unknown) => e)) as Error;
    expect(refused).toBeInstanceOf(PgliteNotReady);
    expect(refused.message).toMatch(
      new RegExp(`There is no database in .*pglite, and beside it is .*pglite\\.postgresql-18-20261202T080000Z.*rename`),
    );
    // The command, as the operator runs it here.
    expect(refused.message).toContain(moveCommand(root, 'pglite.postgresql-18-20261202T080000Z', 'pglite'));
    expect(existsSync(kept)).toBe(true);

    // An empty directory at the database's name (an installer makes one) would take the kept one
    // inside it, not under its name: the command clears the name first.
    mkdirSync(dir);
    const again = (await readyPgliteDirectory({ dir, log: quiet }).catch((e: unknown) => e)) as Error;
    expect(again.message).toMatch(/remove the empty .*pglite first .*, then rename it back/);
    writeFileSync(join(dir, 'stray'), 'x');
    const third = (await readyPgliteDirectory({ dir, log: quiet }).catch((e: unknown) => e)) as Error;
    expect(third.message).toMatch(/move .*pglite, which holds files but no database, aside first/);
    expect(third.message).toContain(moveCommand(root, 'pglite', 'pglite.aside'));
  });

  it('refuses, and keeps, a checked database whose kept 18 directory is gone from beside it', async () => {
    // Stopped between the swap's renames, and the kept directory renamed or removed since: the
    // checked cluster is the one copy of the ledger left, and is never removed unasked.
    const root = freshRoot();
    const dir = join(root, 'pglite');
    const attempt = leftAttempt(dir, 'attempt-20261202T075900Z-00000000', JSON.stringify(SUMMARY));
    const refused = (await readyPgliteDirectory({ dir, log: quiet }).catch((e: unknown) => e)) as Error;
    expect(refused).toBeInstanceOf(PgliteNotReady);
    expect(refused.message).toMatch(/checked PostgreSQL 19 database waits at .*new-postgresql-19.*Nothing was changed/);
    expect(pgVersionOf(attempt.newCluster)).toBe('19');
    expect(readVerified(attempt.verified)).toEqual(SUMMARY);
  });

  it('refuses an 18 database a release before made where a stopped swap left none, keeping all three', async () => {
    // Between the swap's renames the release before was started: it found no database, and made a
    // new one. Carrying that over would put an empty ledger in the checked one's place.
    const root = freshRoot();
    const dir = join(root, 'pglite');
    fakeCluster(dir, '18');
    const kept = join(root, 'pglite.postgresql-18-20261202T080000Z');
    fakeCluster(kept, '18');
    const attempt = leftAttempt(dir, 'attempt-20261202T075900Z-00000000', JSON.stringify(SUMMARY));
    const refused = (await readyPgliteDirectory({ dir, log: quiet }).catch((e: unknown) => e)) as Error;
    expect(refused).toBeInstanceOf(PgliteNotReady);
    expect(refused.message).toMatch(/a release before this one .*made a new database/);
    expect(refused.message).toMatch(/Nothing was changed/);
    expect(pgVersionOf(dir)).toBe('18');
    expect(pgVersionOf(kept)).toBe('18');
    expect(pgVersionOf(attempt.newCluster)).toBe('19');
  });

  it('finds a kept directory whatever the case of its name where the file system does not tell case apart', () => {
    const root = freshRoot();
    const layout = pgliteLayout(join(root, 'pglite'));
    const kept = join(root, 'PGlite.postgresql-18-20261202T080000Z');
    fakeCluster(kept, '18');
    const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
    try {
      Object.defineProperty(process, 'platform', { value: 'win32' });
      expect(keptDirectories(layout)).toEqual([kept]);
    } finally {
      Object.defineProperty(process, 'platform', platform);
    }
    if (process.platform === 'linux') expect(keptDirectories(layout)).toEqual([]);
  });

  it('names its commands where the operator runs them: for the image, in the quickstart\'s helper container', () => {
    // The image keeps its data at /data/state, the volume the quickstart's helper mounts at /data.
    expect(moveCommand('/data/state', 'pglite.postgresql-18-20261202T080000Z', 'pglite')).toBe(
      'docker run --rm -v ownpace-selfhost_appdata:/data alpine mv /data/pglite.postgresql-18-20261202T080000Z /data/pglite',
    );
    expect(removeCommand('/data/state', 'pglite.postgresql-18-20261202T080000Z')).toBe(
      'docker run --rm -v ownpace-selfhost_appdata:/data alpine rm -r /data/pglite.postgresql-18-20261202T080000Z',
    );
    if (process.platform !== 'win32') {
      expect(moveCommand('/srv/ownpace', 'pglite', 'pglite.aside')).toBe("mv '/srv/ownpace/pglite' '/srv/ownpace/pglite.aside'");
      expect(removeCommand('/srv/ownpace', 'pglite.carry-over')).toBe("rm -r '/srv/ownpace/pglite.carry-over'");
    }
  });

  it('gives every command for the helper container with its glob in quotes, for the container\'s shell', () => {
    // `docker run … alpine ls -d /data/pglite.postgresql-18-*` hands the `*` to the host's shell: bash
    // passes it on unexpanded, and the container's `ls` says no such file, which in a failed upgrade
    // reads as "the kept directory is gone"; zsh, macOS's shell, refuses to run it at all.
    const docs = ['selfhost-quickstart.md', 'windows-appliance-runbook.md', 'selfhost-ending-the-service.md'];
    const unquoted: string[] = [];
    let commands = 0;
    for (const doc of docs) {
      const lines = readFileSync(fileURLToPath(new URL(`../../../docs/${doc}`, import.meta.url)), 'utf8').split('\n');
      let language: string | null = null; // the open block's, or null outside one
      let block: string[] = [];
      for (const line of lines) {
        const fence = /^\s*```(\S*)/.exec(line);
        if (fence === null) {
          if (language !== null) block.push(line);
          continue;
        }
        if (language === null) {
          language = fence[1]!;
          block = [];
          continue;
        }
        if (['', 'sh', 'bash', 'shell'].includes(language)) {
          for (const command of block.join('\n').replace(/\\\n\s*/g, ' ').split('\n')) {
            const bare = command.replace(/'[^']*'/g, "''").replace(/"[^"]*"/g, '""').replace(/#.*$/, '');
            if (!/\bdocker\b/.test(bare)) continue;
            commands += 1;
            if (bare.includes('*')) unquoted.push(`${doc}: ${command.trim()}`);
          }
        }
        language = null;
      }
    }
    expect(commands, 'the docs\' docker commands were read').toBeGreaterThan(5);
    expect(unquoted).toEqual([]);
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

  it('reads the mark a carry-over wrote, and nothing less', () => {
    const root = freshRoot();
    const mark = join(root, 'verified.json');
    expect(readVerified(mark)).toBeNull();
    const summary = { fromVersion: '18.7', toVersion: '19.0', tables: 34, rows: 4270, sequences: 0, migrations: 73, carrySeconds: 1, checkSeconds: 1, bytesBefore: 1, bytesAfter: 1, sameButPrinted: [] };
    for (const cut of ['', ' ', '{', JSON.stringify(summary).slice(0, 40), 'null', '[]', '{"fromVersion": 18}']) {
      writeFileSync(mark, cut);
      expect(readVerified(mark), JSON.stringify(cut)).toBeNull();
    }
    writeFileSync(mark, JSON.stringify(summary));
    expect(readVerified(mark)).toEqual(summary);
  });

  it('keeps the 18 directory\'s name in its own date, beside the database, on one volume', () => {
    const layout = pgliteLayout('/data/state/pglite');
    expect(layout.root).toBe('/data/state');
    expect(layout.work).toBe('/data/state/pglite.carry-over');
    expect(layout.lock).toBe('/data/state/pglite.lock');
    expect(layout.keptPrefix).toBe('pglite.postgresql-18-');
  });
});

describe('the swap', () => {
  it('tries a rename again for a few seconds on Windows while another program holds a file, and once elsewhere', async () => {
    const held = Object.assign(new Error('EBUSY: resource busy or locked, rename'), { code: 'EBUSY' });
    let tries = 0;
    const waits: number[] = [];
    const sleep = async (ms: number) => {
      waits.push(ms);
    };
    await renameSoon('a', 'b', {
      rename: () => {
        tries += 1;
        if (tries < 3) throw held;
      },
      sleep,
      platform: 'win32',
    });
    expect(tries).toBe(3);
    expect(waits).toEqual([50, 100]);

    // Held for good: given up after some six seconds of waiting, with Windows' own answer.
    waits.length = 0;
    const always = () => {
      throw held;
    };
    await expect(renameSoon('a', 'b', { rename: always, sleep, platform: 'win32' })).rejects.toThrow(/EBUSY/);
    expect(waits.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(6_000);

    // Elsewhere, and for any other answer, at once.
    waits.length = 0;
    await expect(renameSoon('a', 'b', { rename: always, sleep, platform: 'linux' })).rejects.toThrow(/EBUSY/);
    const gone = Object.assign(new Error('ENOENT: no such file or directory, rename'), { code: 'ENOENT' });
    await expect(
      renameSoon('a', 'b', {
        rename: () => {
          throw gone;
        },
        sleep,
        platform: 'win32',
      }),
    ).rejects.toThrow(/ENOENT/);
    expect(waits).toEqual([]);
  });

  it('swaps nothing when the carry-over says it is done but its checked database is not there', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    fakeCluster18(dir);
    const saysDone = join(root, 'a-carry-over-that-says-done.mjs');
    writeFileSync(
      saysDone,
      `process.stdout.write('PGLITE-CARRY-OVER-RESULT ' + JSON.stringify({ ok: true, summary: ${JSON.stringify(SUMMARY)} }) + '\\n');`,
    );
    const refused = (await readyPgliteDirectory({ dir, log: quiet, carryOverScript: saysDone }).catch((e: unknown) => e)) as Error;
    expect(refused).toBeInstanceOf(PgliteNotReady);
    expect(refused.message).toMatch(/said it was done, but the checked database is not where it said/);
    expect(pgVersionOf(dir)).toBe('18');
    expect(keptDirectories(pgliteLayout(dir))).toEqual([]);
  });
});

describe('what the carry-over puts on the disk before the swap', () => {
  it('flushes every file of a tree, and on POSIX each directory after what it holds, following no link', () => {
    const root = freshRoot();
    const tree = join(root, 'tree');
    mkdirSync(join(tree, 'base', '5'), { recursive: true });
    mkdirSync(join(tree, 'empty'));
    writeFileSync(join(tree, 'PG_VERSION'), '19\n');
    writeFileSync(join(tree, 'base', '5', '2619'), 'x'.repeat(8192));
    const outside = join(root, 'outside');
    writeFileSync(outside, 'not ours');
    if (process.platform !== 'win32') symlinkSync(outside, join(tree, 'link'));

    const flushed: string[] = [];
    flushTree(tree, (_fd, path) => flushed.push(relative(root, path) || '.'));

    const files = ['tree/PG_VERSION', join('tree', 'base', '5', '2619')];
    for (const f of files) expect(flushed).toContain(f);
    expect(flushed).not.toContain('outside');
    expect(flushed.filter((p) => p.endsWith('link'))).toEqual([]);
    if (process.platform === 'win32') {
      expect(flushed.sort()).toEqual(files.sort());
    } else {
      const dirs = ['tree', join('tree', 'base'), join('tree', 'base', '5'), join('tree', 'empty')];
      for (const d of dirs) expect(flushed).toContain(d);
      // A directory after everything in it: a crash between leaves no name ahead of its file.
      for (const p of flushed) {
        for (const d of dirs) {
          if (p !== d && p.startsWith(`${d}/`)) expect(flushed.indexOf(p), `${p} before ${d}`).toBeLessThan(flushed.indexOf(d));
        }
      }
      expect(flushed).toHaveLength(files.length + dirs.length);
    }
  });
});

describe('what the carry-over reads, and what it says', () => {
  it('carries over beside the real directory when the configured one is a link to it, and the link goes on naming it', async () => {
    if (process.platform === 'win32') return; // a symlink needs rights there; a junction is followed the same way
    const root = freshRoot();
    const real = join(root, 'big', 'pglite');
    fakeCluster18(real);
    mkdirSync(join(root, 'conf'));
    const link = join(root, 'conf', 'pglite');
    symlinkSync(real, link);
    const { script, inputs } = agreeingCarryOver(root);
    const ready = await readyPgliteDirectory({ dir: link, log: quiet, carryOverScript: script });
    const [input] = inputs();
    expect(input!.from).toBe(realpathSync(real));
    expect(input!.to.startsWith(join(realpathSync(join(root, 'big')), 'pglite.carry-over'))).toBe(true);
    expect(pgVersionOf(real)).toBe('19');
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(pgVersionOf(link)).toBe('19');
    expect(ready.carriedOver?.kept.startsWith(realpathSync(join(root, 'big')))).toBe(true);
    expect(readdirSync(join(root, 'conf'))).toEqual(['pglite']);
  });

  it('opens the database through a link to its directory, which PGlite cannot do by itself', async () => {
    // PGlite mounts the directory by what `lstat` says of its name: a link, there, is no directory,
    // and its first read fails (ENOENT in WebAssembly's words). The directory it opens is the real one.
    if (process.platform === 'win32') return;
    const root = freshRoot();
    const real = join(root, 'big', 'pglite');
    mkdirSync(real, { recursive: true });
    mkdirSync(join(root, 'conf'));
    const link = join(root, 'conf', 'pglite');
    symlinkSync(real, link);
    const made = await createPgliteDb({ dataDir: link });
    try {
      const conn = await made.driver.acquire();
      try {
        expect((await conn.query<{ one: number }>('SELECT 1 AS one')).rows).toEqual([{ one: 1 }]);
      } finally {
        conn.release();
      }
    } finally {
      await made.close();
    }
    expect(pgVersionOf(real)).toBe('19');
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
  }, 60_000);

  it('finds the database a relative link inside a linked directory names, where the kernel finds it', async () => {
    // `home/ownpace` is a link to `mnt/data/ownpace`, and in it `pglite` is a link to `../pglite-big`.
    // The kernel reads that `..` from where the link really is: `mnt/data/pglite-big`, which holds
    // the ledger. Read from the link's name, it is `home/pglite-big`, where there is none, and the
    // appliance made a new, empty one there and started on it.
    if (process.platform === 'win32') return;
    const root = freshRoot();
    const data = join(root, 'mnt', 'data');
    const real = join(data, 'pglite-big');
    mkdirSync(join(data, 'ownpace'), { recursive: true });
    mkdirSync(join(root, 'home'));
    symlinkSync(join(data, 'ownpace'), join(root, 'home', 'ownpace'));
    symlinkSync(join('..', 'pglite-big'), join(data, 'ownpace', 'pglite'));
    const ledger = new PGlite(real);
    await ledger.exec(`CREATE TABLE kept_here (id int PRIMARY KEY); INSERT INTO kept_here VALUES (1);`);
    await ledger.close();
    const link = join(root, 'home', 'ownpace', 'pglite');

    expect(pgliteLayout(link).dir).toBe(realpathSync(real));
    expect(await readyPgliteDirectory({ dir: link, log: quiet })).toEqual({ kept: [] });
    expect(existsSync(join(root, 'home', 'pglite-big')), 'nothing made beside the name').toBe(false);
    const said = vi.spyOn(sharedLog, 'info');
    const made = await createPgliteDb({ dataDir: link });
    try {
      const conn = await made.driver.acquire();
      try {
        expect((await conn.query<{ n: number }>('SELECT count(*)::int AS n FROM kept_here')).rows).toEqual([{ n: 1 }]);
      } finally {
        conn.release();
      }
      // The ready line names the directory opened, and the name it was given.
      expect(said.mock.calls.map((c) => String(c[0]))).toContain(`[pglite] ready (${realpathSync(real)}, named by ${link})`);
    } finally {
      said.mockRestore();
      await made.close();
    }
  }, 60_000);

  it('finishes the move through a link whose target a stop between the swap\'s renames left missing', async () => {
    // After the first rename the link names nothing. Everything beside the database is still
    // beside the real directory: the start reads the link itself, not through it.
    if (process.platform === 'win32') return;
    const root = freshRoot();
    const big = join(root, 'big');
    const real = join(big, 'pglite');
    fakeCluster18(real);
    mkdirSync(join(root, 'conf'));
    const link = join(root, 'conf', 'pglite');
    symlinkSync(real, link);
    const layoutBefore = pgliteLayout(link);

    renameSync(real, join(big, 'pglite.postgresql-18-20261202T080000Z'));
    const attempt = leftAttempt(real, 'attempt-20261202T075900Z-00000000', JSON.stringify(SUMMARY));
    expect(existsSync(link), 'the link dangles').toBe(false);
    expect(pgliteLayout(link), 'the same layout while the link dangles').toEqual(layoutBefore);

    const ready = await readyPgliteDirectory({ dir: link, log: quiet });
    expect(pgVersionOf(real)).toBe('19');
    expect(pgVersionOf(link)).toBe('19');
    expect(existsSync(attempt.dir)).toBe(false);
    expect(ready.carriedOver?.kept).toBe(join(realpathSync(big), 'pglite.postgresql-18-20261202T080000Z'));
    expect(readdirSync(join(root, 'conf'))).toEqual(['pglite']);
  });

  it('makes the directory a link names for a new install, and nothing through a link anywhere else', async () => {
    if (process.platform === 'win32') return;
    const root = freshRoot();
    mkdirSync(join(root, 'big'));
    mkdirSync(join(root, 'conf'));
    const real = join(root, 'big', 'pglite');
    const link = join(root, 'conf', 'pglite');
    // A link to a link, relative, to a directory not made yet.
    symlinkSync(join('..', 'big', 'pglite'), join(root, 'conf', 'hop'));
    symlinkSync('hop', link);
    expect(pgliteLayout(link).dir).toBe(join(realpathSync(join(root, 'big')), 'pglite'));
    expect(await readyPgliteDirectory({ dir: link, log: quiet })).toEqual({ kept: [] });
    expect(lstatSync(real).isDirectory()).toBe(true);
    expect(readdirSync(real)).toEqual([]);
    expect(readdirSync(join(root, 'conf')).sort()).toEqual(['hop', 'pglite']);
  });

  it('tells a directory that changed while it was copied from one that did not', () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    mkdirSync(join(dir, 'base', '5'), { recursive: true });
    writeFileSync(join(dir, 'PG_VERSION'), '18\n');
    writeFileSync(join(dir, 'base', '5', '2619'), 'x'.repeat(8192));
    writeFileSync(join(dir, 'base', '5', '2620'), 'y'.repeat(8192));
    const before = fileSnapshot(dir);
    expect(firstChange(before, fileSnapshot(dir))).toBeNull();

    appendFileSync(join(dir, 'base', '5', '2619'), 'z');
    expect(firstChange(before, fileSnapshot(dir))).toBe(join('base', '5', '2619'));

    const again = fileSnapshot(dir);
    writeFileSync(join(dir, 'base', '5', '2621'), 'new');
    expect(firstChange(again, fileSnapshot(dir))).toBe(join('base', '5', '2621'));

    const third = fileSnapshot(dir);
    unlinkSync(join(dir, 'base', '5', '2620'));
    expect(firstChange(third, fileSnapshot(dir))).toBe(join('base', '5', '2620'));

    // Written over with as many bytes: its last write tells it.
    const fourth = fileSnapshot(dir);
    const later = new Date(Date.now() + 60_000);
    utimesSync(join(dir, 'PG_VERSION'), later, later);
    expect(firstChange(fourth, fileSnapshot(dir))).toBe('PG_VERSION');
  });

  it('says why it failed without the values a database error quotes, and with its SQLSTATE', () => {
    // PGlite's error, as a COPY into the new cluster refusing a row would throw it.
    const refused = Object.assign(new Error('invalid input syntax for type uuid: "a-value-of-the-ledger"'), {
      code: '22P02',
      severity: 'ERROR',
      query: "COPY public.item FROM '/dev/blob'",
      params: ['a-value-of-the-ledger'],
    });
    const why = whyItFailed(refused);
    expect(why).not.toContain('a-value-of-the-ledger');
    expect(why).toMatch(/^invalid input syntax for type uuid/);
    expect(why).toMatch(/\(SQLSTATE 22P02\)$/);
    // The check's own sentences carry names and counts only, and pass as they are.
    const differ = 'the two databases do not agree, so nothing was swapped: public.item: 3000 rows became 2999';
    expect(whyItFailed(new Error(differ))).toBe(differ);
  });
});

describe('what the carry-over carries beside the rows', () => {
  it('carries a membership of the user it runs as, a role\'s limits and settings, and a sequence not yet called', async () => {
    const root = freshRoot();
    const from = join(root, 'pglite');
    const db = new PGlite18(from);
    await db.waitReady;
    await db.exec(`
      CREATE ROLE reader NOLOGIN CONNECTION LIMIT 3 VALID UNTIL '2030-01-01 00:00:00+00';
      ALTER ROLE reader SET search_path TO "$user", public, "Odd ""schema""";
      ALTER ROLE reader SET statement_timeout TO '5s';
      GRANT reader TO CURRENT_USER WITH INHERIT FALSE;
      CREATE SEQUENCE waits;
      SELECT setval('waits', 42, false);
      CREATE SEQUENCE ran;
      SELECT setval('ran', 7, true);
    `);
    await db.close();
    const input = { from, readCopy: join(root, 'read'), to: join(root, 'new'), verified: join(root, 'verified.json') };
    await carryOver(input);

    const neu = new PGlite(input.to);
    try {
      await neu.waitReady;
      expect((await neu.query(`SELECT last_value::text AS v, is_called AS c FROM waits`)).rows).toEqual([{ v: '42', c: false }]);
      expect((await neu.query(`SELECT last_value::text AS v, is_called AS c FROM ran`)).rows).toEqual([{ v: '7', c: true }]);
      const role = (
        await neu.query<{ limit: number; until: string; config: string[] }>(
          `SELECT rolconnlimit AS limit, rolvaliduntil AT TIME ZONE 'UTC' AS until, rolconfig AS config FROM pg_roles WHERE rolname = 'reader'`,
        )
      ).rows[0]!;
      expect(role.limit).toBe(3);
      expect(String(role.until)).toMatch(/2030/);
      expect(role.config).toEqual(['search_path="$user", public, "Odd ""schema"""', 'statement_timeout=5s']);
      const member = (
        await neu.query(
          `SELECT a.inherit_option AS inherit FROM pg_auth_members a
             JOIN pg_roles r ON r.oid = a.roleid JOIN pg_roles m ON m.oid = a.member
            WHERE r.rolname = 'reader' AND m.rolname = current_user`,
        )
      ).rows;
      expect(member).toEqual([{ inherit: false }]);
    } finally {
      await neu.close();
    }
  }, 120_000);
});
