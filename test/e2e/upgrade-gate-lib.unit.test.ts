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
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  LEDGER_COUNTS_SQL,
  MIGRATIONS_SQL,
  PGLITE_OVERRIDE,
  PGLITE_READ,
  READ_MARK,
  UPGRADE_MAPPING_ID,
  UPGRADE_PREFIX,
  backendOf,
  folderMade,
  folderTakenBack,
  ledgerCounts,
  migrationsCrossed,
  pgliteRead,
  prefixFolderPath,
  upgradeComposeFiles,
  upgradeMapping,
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
  const node = (script: string, dir: string): string =>
    execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: LEDGER_PACKAGE,
      encoding: 'utf8',
      env: { ...process.env, SELFHOST_PGLITE_DIR: dir },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

  it('reads the counts and the migrations a directory holds, and closes it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-upgrade-read-'));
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
      expect(pgliteRead(out)).toEqual({
        ledger: { 'calendar adopted': 3, 'email copied': 5 },
        migrations: ['0001_baseline.sql', '0002_b.sql'],
      });
      // PGlite keeps postmaster.pid while a directory is open: the read left it closed.
      expect(existsSync(join(dir, 'postmaster.pid'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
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
