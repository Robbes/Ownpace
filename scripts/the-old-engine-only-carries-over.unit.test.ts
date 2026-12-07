// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE OLD ENGINE ONLY CARRIES OVER (workplan 0181 §3.2, D4, D5).
 *
 * The appliance's PGlite is 0.6, PostgreSQL 19. PGlite 0.5.17, PostgreSQL 18,
 * stays in the repository under a name of its own, `pglite-postgres18`, for
 * two things only:
 *
 * - the carry-over, which reads an older appliance's database with it, in a
 *   process of its own (`packages/ledger/src/pglite-carry-over.ts`); and
 * - the rehearsals of SQL that runs on live and the OTA stack, which run
 *   PostgreSQL 18 servers (D5 (c)).
 *
 * And the carry-over stays while the release line still supports upgrading
 * from a release on PostgreSQL 18 (D4 (a)): the two are held together here.
 */

import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAST_RELEASE_ON_POSTGRESQL_18 } from './previous-release.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const OLD = 'pglite-postgres18';

/** The last release whose appliance wrote PostgreSQL 18, as a tag; the first on PGlite 0.6 follows it. */
const LAST_TAG_ON_POSTGRESQL_18 = `v${LAST_RELEASE_ON_POSTGRESQL_18}`;

/** What may name the old engine, besides tests. */
const ALLOWED = new Set([
  'packages/ledger/src/pglite-carry-over.ts',
  'packages/ledger/package.json',
  // Copies it whole into the payload, beside the carry-over's program.
  'scripts/package-appliance.mjs',
]);

/** The rehearsals of live's and the OTA stack's SQL, on PostgreSQL 18 like the servers they stand in for. */
const REHEARSALS = [
  'scripts/one-copy-before-each-update.unit.test.ts',
  'scripts/a-deploy-from-a-named-tag.unit.test.ts',
  'scripts/a-deploy-the-owner-waited-hours-to-prove.unit.test.ts',
  'scripts/a-rehearsal-that-cleans-up.unit.test.ts',
  'scripts/a-counter-no-default-names.unit.test.ts',
];

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sources(p, out);
    else if (/\.(ts|tsx|mjs|js|cjs|json)$/.test(name)) out.push(p);
  }
  return out;
}

function packageVersion(name: string): string {
  const req = createRequire(join(REPO, 'packages', 'ledger', 'package.json'));
  let dir = dirname(req.resolve(name));
  while (!existsSync(join(dir, 'package.json'))) dir = dirname(dir);
  return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version as string;
}

describe('the old engine, PGlite 0.5 under its own name', () => {
  it('is named by the carry-over and the tests, and by nothing else that ships', () => {
    const naming = ['apps', 'packages', 'scripts']
      .flatMap((d) => sources(join(REPO, d)))
      .map((p) => relative(REPO, p).split('\\').join('/'))
      .filter((p) => !/\.test\.tsx?$/.test(p))
      .filter((p) => readFileSync(join(REPO, p), 'utf8').includes(OLD));
    expect(naming.filter((p) => !ALLOWED.has(p)).sort()).toEqual([]);
    expect(naming).toContain('packages/ledger/src/pglite-carry-over.ts');
  });

  it('is PGlite 0.5.17, PostgreSQL 18, pinned exactly', () => {
    const deps = JSON.parse(readFileSync(join(REPO, 'packages', 'ledger', 'package.json'), 'utf8')).dependencies;
    expect(deps[OLD]).toBe('npm:@electric-sql/pglite@0.5.17');
    expect(packageVersion(OLD)).toBe('0.5.17');
  });

  it('keeps the rehearsals of live\'s SQL on PostgreSQL 18, as live runs it', () => {
    for (const file of REHEARSALS) {
      const text = readFileSync(join(REPO, file), 'utf8');
      expect(text, file).toContain(`'${OLD}'`);
      expect(text, file).not.toMatch(/['"]@electric-sql\/pglite['"/]/);
    }
  });

  it('is read by the dump tool that pairs with this build\'s engine', () => {
    const req = createRequire(join(REPO, 'packages', 'ledger', 'package.json'));
    let dir = dirname(req.resolve('@electric-sql/pglite-tools'));
    while (!existsSync(join(dir, 'package.json'))) dir = dirname(dir);
    const tools = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    expect(tools.peerDependencies['@electric-sql/pglite']).toBe(packageVersion('@electric-sql/pglite'));
  });

  it('stays, with the carry-over, while the release line upgrades from a release on PostgreSQL 18 (D4)', () => {
    const line = JSON.parse(readFileSync(join(REPO, 'scripts', 'release-line.json'), 'utf8')) as {
      releases: string[];
      oldestSupported: { ledger: string };
    };
    const oldest = line.releases.indexOf(line.oldestSupported.ledger);
    const last18 = line.releases.indexOf(LAST_TAG_ON_POSTGRESQL_18);
    expect(oldest).toBeGreaterThanOrEqual(0);
    expect(last18, `${LAST_TAG_ON_POSTGRESQL_18} is in the release line`).toBeGreaterThanOrEqual(0);
    if (oldest <= last18) {
      expect(existsSync(join(REPO, 'packages', 'ledger', 'src', 'pglite-carry-over.ts'))).toBe(true);
      expect(existsSync(join(REPO, 'packages', 'ledger', 'src', 'pglite-carry-over-child.ts'))).toBe(true);
    }
  });
});
