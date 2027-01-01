// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE UPGRADE GATE'S OWN ARITHMETIC (workplan 0179 T5), held off the stack:
 * the gate runs once a night on the self-hosted runner, so a mistake in how it
 * names its mapping, reads the ledger or counts migrations would show only
 * there, as a red night or, worse, a green one that compared nothing.
 *
 *  - its mapping is the prepared one under its own id, writing under a folder
 *    of its own, and still enabling every data type the other gates do;
 *  - the ledger is read as counts per data type and state, and an empty ledger
 *    is refused, never compared;
 *  - the migrations crossed are counted from the two `schema_migrations` reads,
 *    and an upgrade that lost one, or ends short of this build's newest, is
 *    refused;
 *  - on both backends (workplan 0181 T4): the gate's compose files for the
 *    night it runs, the PGlite night's included, its three steps in the
 *    workflow run on either, and on PGlite the database is read by the image's
 *    own engine in a one-off container while the appliance is stopped, the
 *    same two queries as on Postgres, its one line of output read and
 *    anything else refused. That read is run here against a real directory.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CARRY_OVER_LINE,
  KEPT_LINE,
  LEDGER_COUNTS_SQL,
  MIGRATIONS_SQL,
  QUIET_CRON,
  PGLITE_OVERRIDE,
  AS_OF_COLUMNS,
  PGLITE_READ,
  READ_MARK,
  UPGRADE_MAPPING_ID,
  UPGRADE_PREFIX,
  backendOf,
  carriedOver,
  carryOverLog,
  folderMade,
  folderTakenBack,
  ledgerCounts,
  legOf,
  migrationsCrossed,
  pgliteRead,
  prefixFolderPath,
  upgradeComposeFiles,
  upgradeMapping,
  wayBack,
  wayBackCommands,
  type DatabaseRead,
} from './upgrade-gate-lib.ts';

const PREPARED = {
  tenantId: 'selfhost',
  mappingId: 'e2e-restart-resume',
  schedule: { cron: '* * * * *' },
  source: { host: 'stalwart' },
  target: { baseUrl: 'http://stalwart:8080' },
  domains: { mail: { enabled: true }, calendar: { enabled: true }, files: { enabled: true } },
};

describe("the upgrade gate's mapping", () => {
  it('is the prepared mapping, under its own id and its own folder on the target', () => {
    const m = upgradeMapping(PREPARED);
    expect(m.mappingId).toBe(UPGRADE_MAPPING_ID);
    expect(m.targetFolderPrefix).toBe(UPGRADE_PREFIX);
    expect(m.domains).toEqual(PREPARED.domains);
    expect(m.source).toEqual(PREPARED.source);
  });

  it('leaves the prepared mapping as it was', () => {
    const before = JSON.stringify(PREPARED);
    upgradeMapping(PREPARED);
    expect(JSON.stringify(PREPARED)).toBe(before);
  });

  it('refuses a prepared mapping that already writes under a folder, rather than replace it', () => {
    expect(() => upgradeMapping({ ...PREPARED, targetFolderPrefix: 'Gmail' })).toThrow(/already writes under "Gmail"/);
  });
});

describe('the ledger, as counts', () => {
  it('reads psql -At output as data type, state and count', () => {
    expect(ledgerCounts('calendar|adopted|3\nemail|copied|5\n\nfile|copied|7\n')).toEqual({
      'calendar adopted': 3,
      'email copied': 5,
      'file copied': 7,
    });
  });

  it('refuses an empty ledger, which would compare nothing with nothing', () => {
    expect(() => ledgerCounts('\n')).toThrow(/holds no item/);
  });

  it('refuses a line it cannot read', () => {
    expect(() => ledgerCounts('email|copied|five')).toThrow(/cannot read/);
  });
});

describe('the migrations an upgrade crossed', () => {
  const built = ['0001_a.sql', '0002_b.sql', '0003_c.sql'];

  it('counts what the new build applied on top of the released one', () => {
    expect(migrationsCrossed(['0001_a.sql', '0002_b.sql'], built, built)).toEqual({ crossed: ['0003_c.sql'] });
  });

  it('counts none, and says so, when the two carry the same chain', () => {
    expect(migrationsCrossed(built, built, built)).toEqual({ crossed: [] });
  });

  it('refuses an upgrade that ends short of this build’s newest migration', () => {
    expect(() => migrationsCrossed(['0001_a.sql'], ['0001_a.sql', '0002_b.sql'], built)).toThrow(/0003_c\.sql/);
  });

  it('refuses an upgrade that lost a migration the released database had', () => {
    expect(() => migrationsCrossed(['0001_a.sql', '0002_b.sql'], ['0001_a.sql', '0003_c.sql'], built)).toThrow(/0002_b\.sql/);
  });
});

describe("the gate's folder on the target, made before the released appliance writes", () => {
  // E2E (self-hosted) 45992857614: the released appliance PUT every root-level
  // file into /upgrade-gate, which did not exist, and Nextcloud answered 404 to
  // all 28. The writer makes the prefix only on the way to a subfolder, so the
  // gate, which measures an upgrade and not that, makes the folder itself.
  it("is the prefix under the target user's own files", () => {
    expect(prefixFolderPath('e2e-target')).toBe(`/remote.php/dav/files/e2e-target/${UPGRADE_PREFIX}/`);
  });

  it('is made by a MKCOL that answers 201, or 405 when it is there already', () => {
    expect(folderMade(201)).toBe('made');
    expect(folderMade(405)).toBe('there');
    expect(() => folderMade(401)).toThrow(/MKCOL .* answered 401/);
    expect(() => folderMade(409)).toThrow(/answered 409/);
  });

  it('is taken back at the end, with what the gate wrote in it: 204, or 404 when it is gone', () => {
    expect(folderTakenBack(204)).toBe(true);
    expect(folderTakenBack(404)).toBe(true);
    expect(() => folderTakenBack(423)).toThrow(/DELETE .* answered 423/);
  });

  it('is made before the released appliance is green-lit, and taken back when the gate ends', () => {
    const gate = readFileSync('test/e2e/selfhost-upgrade.e2e.test.ts', 'utf8');
    const made = gate.indexOf('await makeTheFolder(');
    const started = gate.indexOf('await startMapping(');
    expect(made, 'the gate never makes its folder on the target').toBeGreaterThan(0);
    expect(made).toBeLessThan(started);
    expect(gate.indexOf('await takeTheFolderBack(')).toBeGreaterThan(gate.indexOf('afterAll('));
  });
});

describe('the gate on both backends (workplan 0181 T4)', () => {
  it('runs in a project of its own on the Postgres night, its own files last', () => {
    expect(backendOf('')).toBe('postgres');
    expect(upgradeComposeFiles('')).toEqual([
      'deploy/selfhost/compose.yml',
      'deploy/selfhost/compose.dev.yml',
      'deploy/selfhost/compose.upgrade.yml',
    ]);
  });

  it("takes the PGlite night's file too, before its own, whose config directory the appliance then reads", () => {
    expect(PGLITE_OVERRIDE).toBe('deploy/selfhost/compose.pglite.yml');
    expect(backendOf(PGLITE_OVERRIDE)).toBe('pglite');
    expect(upgradeComposeFiles(PGLITE_OVERRIDE)).toEqual([
      'deploy/selfhost/compose.yml',
      'deploy/selfhost/compose.dev.yml',
      'deploy/selfhost/compose.pglite.yml',
      'deploy/selfhost/compose.upgrade.yml',
    ]);
    // Both set CONFIG_DIR for `app`, and the last file a key is in wins.
    const pglite = readFileSync('deploy/selfhost/compose.pglite.yml', 'utf8');
    const upgrade = readFileSync('deploy/selfhost/compose.upgrade.yml', 'utf8');
    expect(pglite).toMatch(/^\s+CONFIG_DIR: \/data\/config$/m);
    expect(upgrade).toMatch(/^\s+CONFIG_DIR: \/data\/upgrade-config$/m);
  });

  it('refuses an override it does not know, rather than guess which database to read', () => {
    expect(() => backendOf('deploy/selfhost/compose.drill.yml')).toThrow(/compose\.drill\.yml/);
    expect(() => upgradeComposeFiles('compose.pglite.yml')).toThrow(/does not know/);
  });

  it("runs its three steps on either night: none of them is kept to Postgres's", () => {
    const workflow = readFileSync('.github/workflows/e2e.yml', 'utf8');
    const steps = workflow
      .split(/\n(?= {6}- name: )/)
      .filter((s) => /^ {6}- name: .*(?:\(0179 T5|the upgrade gate's)/.test(s));
    expect(steps.map((s) => /^ {6}- name: (.*)$/m.exec(s)![1])).toEqual([
      "Install cosign (the upgrade gate's signature check)",
      'The release the upgrade starts from, by digest and signature (0179 T5)',
      'Run Upgrade Gate (0179 T5 — the previous release, with data, upgraded in place)',
    ]);
    for (const step of steps) expect(step, step.split('\n')[0]).not.toMatch(/^ {8}if: .*SELFHOST_COMPOSE_OVERRIDE/m);
  });

  it("names its files from the night's override, and reads both nights with the same two queries", () => {
    const gate = readFileSync('test/e2e/selfhost-upgrade.e2e.test.ts', 'utf8');
    expect(gate).toMatch(/upgradeComposeFiles\(OVERRIDE\)/);
    expect(gate).toMatch(/process\.env\.SELFHOST_COMPOSE_OVERRIDE/);
    expect(gate).toMatch(/sql\(image, LEDGER_COUNTS_SQL\)/);
    expect(gate).toMatch(/sql\(image, MIGRATIONS_SQL\)/);
    expect(PGLITE_READ).toContain(JSON.stringify(LEDGER_COUNTS_SQL));
    expect(PGLITE_READ).toContain(JSON.stringify(MIGRATIONS_SQL));
  });

  it('stops the appliance before it reads PGlite, and reads in a one-off container of its own project', () => {
    const gate = readFileSync('test/e2e/selfhost-upgrade.e2e.test.ts', 'utf8');
    const stop = gate.indexOf("'stop'");
    const run = gate.indexOf("'run', '--rm', '--no-deps'");
    expect(stop, 'the gate never stops the appliance before a PGlite read').toBeGreaterThan(0);
    expect(run, 'the gate never reads PGlite in a one-off container').toBeGreaterThan(stop);
    expect(gate.slice(run, run + 300)).toContain('PGLITE_READ');
  });
});

describe('the PGlite read, as the gate reads its output', () => {
  const said = (read: unknown) => `${READ_MARK}${JSON.stringify(read)}`;

  it('reads the one marked line, whatever PGlite prints around it', () => {
    const out = [
      'some line PGlite printed',
      said({ ledger: ['calendar|adopted|3', 'email|copied|5'], migrations: ['0001_baseline.sql', '0002_b.sql'] }),
      '',
    ].join('\n');
    expect(pgliteRead(out)).toEqual({
      ledger: { 'calendar adopted': 3, 'email copied': 5 },
      migrations: ['0001_baseline.sql', '0002_b.sql'],
    });
  });

  it('refuses output with no marked line, or with two', () => {
    expect(() => pgliteRead('PGlite failed to initialize properly\n')).toThrow(/no line/);
    const one = said({ ledger: ['email|copied|5'], migrations: ['0001_baseline.sql'] });
    expect(() => pgliteRead(`${one}\n${one}\n`)).toThrow(/2 lines/);
  });

  it('refuses what is not the shape it asked for', () => {
    expect(() => pgliteRead(`${READ_MARK}{not json`)).toThrow(/cannot read/);
    expect(() => pgliteRead(said({ ledger: 'email|copied|5', migrations: [] }))).toThrow(/cannot read/);
    expect(() => pgliteRead(said({ ledger: ['email|copied|5'], migrations: ['DROP TABLE item'] }))).toThrow(/DROP TABLE item/);
  });

  it('refuses an empty ledger, as the Postgres read does', () => {
    expect(() => pgliteRead(said({ ledger: [], migrations: ['0001_baseline.sql'] }))).toThrow(/holds no item/);
  });
});

describe('the PGlite read, run against a real directory', () => {
  // packages/ledger is where the repository's PGlite resolves; the gate runs
  // the same module from /app, where the payload keeps its own.
  const LEDGER_PACKAGE = 'packages/ledger';
  const node = (script: string, dir: string, more: Record<string, string> = {}): string =>
    execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: LEDGER_PACKAGE,
      encoding: 'utf8',
      env: { ...process.env, SELFHOST_PGLITE_DIR: dir, ...more },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

  it('reads the counts and the migrations a directory holds, and closes it', () => {
    const root = mkdtempSync(join(tmpdir(), 'ownpace-upgrade-read-'));
    const dir = join(root, 'pglite');
    // What a carry-over keeps beside the database (0181 T9): the read names it.
    mkdirSync(join(root, 'pglite.postgresql-18-20261202T081500Z'));
    try {
      node(
        [
          "import { PGlite } from '@electric-sql/pglite';",
          'const db = new PGlite(process.env.SELFHOST_PGLITE_DIR);',
          "await db.exec(`CREATE TABLE item (domain text NOT NULL, status text NOT NULL);",
          "  INSERT INTO item SELECT 'email', 'copied' FROM generate_series(1, 5);",
          "  INSERT INTO item SELECT 'calendar', 'adopted' FROM generate_series(1, 3);",
          '  CREATE TABLE schema_migrations (version text PRIMARY KEY);',
          "  INSERT INTO schema_migrations VALUES ('0002_b.sql'), ('0001_baseline.sql');`);",
          'await db.close();',
        ].join('\n'),
        dir,
      );
      const out = node(PGLITE_READ, dir);
      const read = pgliteRead(out);
      expect(read).toMatchObject({
        ledger: { 'calendar adopted': 3, 'email copied': 5 },
        migrations: ['0001_baseline.sql', '0002_b.sql'],
      });
      // Every row of every table, as text, in one order whatever the engine's collation (0181 T9).
      const digest = (rows: string[]) => `${rows.length}:${createHash('md5').update([...rows].sort().join('\n')).digest('hex')}`;
      expect(read.pglite).toEqual({
        engine: expect.stringMatching(/^19\./) as unknown as string,
        pgVersion: '19',
        kept: ['pglite.postgresql-18-20261202T081500Z'],
        itemColumns: ['domain', 'status'],
        tables: {
          item: digest([...Array<string>(3).fill('(calendar,adopted)'), ...Array<string>(5).fill('(email,copied)')]),
          schema_migrations: digest(['(0001_baseline.sql)', '(0002_b.sql)']),
        },
      });

      // A later release gives the table columns of its own, one with a value and one without. Its rows as text are other
      // ones then, and by the columns they had they are the same.
      node(
        [
          "import { PGlite } from '@electric-sql/pglite';",
          'const db = new PGlite(process.env.SELFHOST_PGLITE_DIR);',
          "await db.exec(`ALTER TABLE item ADD COLUMN place_of text; ALTER TABLE item ADD COLUMN seen boolean NOT NULL DEFAULT false;`);",
          'await db.close();',
        ].join('\n'),
        dir,
      );
      const later = pgliteRead(node(PGLITE_READ, dir, { [AS_OF_COLUMNS]: JSON.stringify(read.pglite!.itemColumns) })).pglite!;
      expect(later.itemColumns).toEqual(['domain', 'status', 'place_of', 'seen']);
      expect(later.tables['item']).not.toBe(read.pglite!.tables['item']);
      expect(later.itemAsBefore).toBe(read.pglite!.tables['item']);
      // And a row that changed in one of them is seen.
      node(
        [
          "import { PGlite } from '@electric-sql/pglite';",
          'const db = new PGlite(process.env.SELFHOST_PGLITE_DIR);',
          "await db.exec(`UPDATE item SET status = 'copied' WHERE ctid = (SELECT min(ctid) FROM item WHERE status = 'adopted');`);",
          'await db.close();',
        ].join('\n'),
        dir,
      );
      expect(pgliteRead(node(PGLITE_READ, dir, { [AS_OF_COLUMNS]: '["domain","status"]' })).pglite!.itemAsBefore).not.toBe(read.pglite!.tables['item']);
      // PGlite keeps postmaster.pid while a directory is open: the read left it closed.
      expect(existsSync(join(dir, 'postmaster.pid'))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 120_000);

  it('says so, and prints no marked line, when it is given no directory', () => {
    let failed: { status?: number; stderr?: string } = {};
    try {
      node(PGLITE_READ, '');
    } catch (err) {
      failed = err as typeof failed;
    }
    expect(failed.status).not.toBe(0);
    expect(failed.stderr).toMatch(/SELFHOST_PGLITE_DIR/);
  }, 60_000);
});

/**
 * THE SECOND LEG, FROM THE LAST RELEASE ON POSTGRESQL 18 (workplan 0181 T9;
 * the owner's "7 yes" of 2026-12-06). Since alpha.28 the release before is on
 * PostgreSQL 19, so the leg above no longer carries a directory over. This one
 * starts from alpha.27 on PGlite, and holds what the carry-over must do: 18
 * before and 19 after, each read by its own engine; every row of the item
 * table the same; the 18 directory kept beside it, untouched, every row of
 * every table; carried over once, the kept directory named at every start; and
 * the way back, the quickstart's two renames, opening in the release before
 * with what it left.
 */
describe('the carry-over leg (workplan 0181 T9)', () => {
  const T = { item: '8:aaa', schema_migrations: '73:bbb', mailbox_mapping: '1:ccc', app_event: '4:ddd' };
  const KEPT = 'pglite.postgresql-18-20261208T013512Z';
  const MIG = ['0001_baseline.sql', '0073_last.sql'];
  const read = (pglite: Partial<NonNullable<DatabaseRead['pglite']>>, more: Partial<DatabaseRead> = {}): DatabaseRead => ({
    ledger: { 'email copied': 5 },
    migrations: MIG,
    pglite: { engine: '18.7', pgVersion: '18', kept: [], tables: T, itemColumns: ['domain', 'status'], ...pglite },
    ...more,
  });
  const before = read({});
  // As of alpha.58 the item table has columns that the release before had not, so its rows are other ones as text.
  const after = read({
    engine: '19.0',
    pgVersion: '19',
    kept: [KEPT],
    tables: { ...T, item: '8:fff', app_event: '6:eee' },
    itemColumns: ['domain', 'status', 'place_of'],
    itemAsBefore: T.item,
  });
  const kept = read({});

  it('is the plain leg by default, and the 18 leg only on PGlite', () => {
    expect(legOf('', 'postgres')).toBe('previous');
    expect(legOf('', 'pglite')).toBe('previous');
    expect(legOf('postgresql-18', 'pglite')).toBe('postgresql-18');
    expect(() => legOf('postgresql-18', 'postgres')).toThrow(/PGlite/);
    expect(() => legOf('postgresql-17', 'pglite')).toThrow(/postgresql-17/);
  });

  it('copies only when the gate asks: its mapping is given a schedule that does not fire while it runs', () => {
    const quiet = upgradeMapping(PREPARED, 'postgresql-18');
    expect(quiet.schedule).toEqual({ cron: QUIET_CRON });
    expect(QUIET_CRON).toBe('0 0 1 1 *');
    expect(upgradeMapping(PREPARED).schedule).toEqual(PREPARED.schedule);
    expect(PREPARED.schedule).toEqual({ cron: '* * * * *' });
  });

  it('passes a carry-over from 18 to 19 with every item row equal and the kept directory untouched', () => {
    expect(carriedOver({ before, after, kept })).toEqual({ keptName: KEPT, changedByTheStart: ['app_event'] });
  });

  it('refuses a leg that did not start from PostgreSQL 18, or did not end on a newer one', () => {
    expect(() => carriedOver({ before: read({ pgVersion: '19', engine: '19.0' }), after, kept })).toThrow(/PG_VERSION.*19.*not 18/);
    expect(() => carriedOver({ before, after: read({ kept: [KEPT] }), kept })).toThrow(/still 18/);
  });

  it('refuses an engine that is not the major its directory names', () => {
    expect(() => carriedOver({ before: read({ engine: '19.0' }), after, kept })).toThrow(/engine.*19\.0.*PG_VERSION.*18/);
  });

  it('refuses an item row changed by the carry-over', () => {
    const changed = { ...after, pglite: { ...after.pglite!, itemAsBefore: '8:zzz' } };
    expect(() => carriedOver({ before, after: changed, kept })).toThrow(/item.*8:zzz.*8:aaa/);
  });

  it('refuses no kept directory, two, or one named otherwise', () => {
    for (const k of [[], [KEPT, `${KEPT}x`], ['pglite.postgresql-18-yesterday']]) {
      expect(() => carriedOver({ before, after: { ...after, pglite: { ...after.pglite!, kept: k } }, kept })).toThrow(/kept/);
    }
  });

  it('refuses a kept directory whose rows, any table, are not the ones the release left', () => {
    const touched = read({ tables: { ...T, mailbox_mapping: '1:xxx' } });
    expect(() => carriedOver({ before, after, kept: touched })).toThrow(/mailbox_mapping/);
    expect(() => carriedOver({ before, after, kept: read({ pgVersion: '19', engine: '19.0' }) })).toThrow(/kept/);
  });

  it('reads the log: carried over once, every row checked equal, and the kept directory named at each start', () => {
    const carried = `{"level":"warn","msg":"${CARRY_OVER_LINE}.7 to 19.0: 812 rows in 40 tables and 73 migrations, every row checked equal, in 3 s."}`;
    const keptAt = `${KEPT_LINE} /data/state/${KEPT} (12 MB): the way back`;
    expect(carryOverLog([carried, keptAt, 'x', keptAt].join('\n'), 2)).toEqual({ carried: 1, named: 2 });
    expect(() => carryOverLog([keptAt, keptAt].join('\n'), 2)).toThrow(/carried over 0 times/);
    expect(() => carryOverLog([carried, carried, keptAt, keptAt].join('\n'), 2)).toThrow(/carried over 2 times/);
    expect(() => carryOverLog([carried, keptAt].join('\n'), 2)).toThrow(/named.*1.*2 starts/);
    expect(() => carryOverLog(`${CARRY_OVER_LINE}.7 to 19.0: rows\n${keptAt}`, 1)).toThrow(/every row checked equal/);
  });

  it("goes back by the quickstart's two renames, in its helper container, on the gate's volume", () => {
    expect(wayBackCommands('ownpace-upgrade-gate_appdata', KEPT)).toEqual([
      ['run', '--rm', '-v', 'ownpace-upgrade-gate_appdata:/data', 'alpine', 'mv', '/data/pglite', '/data/pglite.postgresql-19-aside'],
      ['run', '--rm', '-v', 'ownpace-upgrade-gate_appdata:/data', 'alpine', 'mv', `/data/${KEPT}`, '/data/pglite'],
    ]);
    expect(() => wayBackCommands('v', 'pglite; rm -rf /')).toThrow(/not a kept directory/);
    const quickstart = readFileSync('docs/selfhost-quickstart.md', 'utf8');
    expect(quickstart).toContain('mv /data/pglite /data/pglite.postgresql-19-aside');
    expect(quickstart).toContain('mv /data/pglite.postgresql-18-YYYYMMDDTHHMMSSZ /data/pglite');
  });

  it('passes the way back only when the release before reads what it left, with its own engine and migrations', () => {
    const back = read({});
    expect(wayBack({ before, back })).toBe(true);
    expect(() => wayBack({ before, back: read({ pgVersion: '19', engine: '19.0' }) })).toThrow(/18/);
    expect(() => wayBack({ before, back: read({ tables: { ...T, item: '7:aaa' } }) })).toThrow(/item/);
    expect(() => wayBack({ before, back: read({}, { migrations: [...MIG, '0074_new.sql'] }) })).toThrow(/migrations/);
    expect(() => wayBack({ before, back: read({}, { ledger: { 'email copied': 4 } }) })).toThrow(/ledger/);
  });

  it("holds the product's own words, which the log is read by", () => {
    const ready = readFileSync('packages/ledger/src/pglite-ready.ts', 'utf8');
    expect(ready).toContain('`[pglite] carried over from PostgreSQL ${s.fromVersion} to ${s.toVersion}: ');
    expect(ready).toContain('every row checked equal');
    expect(ready).toContain('`[pglite] the PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory from before the carry-over is kept at `');
    expect(CARRY_OVER_LINE).toBe('[pglite] carried over from PostgreSQL 18');
    expect(KEPT_LINE).toBe('[pglite] the PostgreSQL 18 directory from before the carry-over is kept at');
  });
});
