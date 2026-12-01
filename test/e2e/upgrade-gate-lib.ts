// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The upgrade gate's arithmetic (workplan 0179 T5), kept apart from its Docker
 * so that `upgrade-gate-lib.unit.test.ts` can hold it off the stack. Imports
 * nothing but Node's own modules, as every file of this directory does.
 */

/** The gate's mapping id: its own, so its rows are never the other gates'. */
export const UPGRADE_MAPPING_ID = '79797979-7979-4979-8979-797979797979';

/**
 * Where it writes on the target. Mail folders and files land under it; the
 * calendars and address books merge whatever the prefix (`MappingConfig`), so
 * the gate runs after every other gate has read the target.
 */
export const UPGRADE_PREFIX = 'upgrade-gate';

/** A mapping file as the workflow prepares it, read as JSON. */
export type MappingFile = Record<string, unknown> & { mappingId: string; targetFolderPrefix?: string };

/** The prepared mapping, under the gate's own id and folder. The input is not changed. */
export function upgradeMapping(prepared: MappingFile): MappingFile {
  if (prepared.targetFolderPrefix) {
    throw new Error(
      `the prepared mapping already writes under "${prepared.targetFolderPrefix}"; the upgrade gate ` +
        `needs a folder of its own, and will not replace one it was not told about`,
    );
  }
  return { ...structuredClone(prepared), mappingId: UPGRADE_MAPPING_ID, targetFolderPrefix: UPGRADE_PREFIX };
}

/**
 * `SELECT domain, status, count(*) … GROUP BY 1, 2` as `psql -At` prints it,
 * keyed `"<domain> <status>"`. An empty ledger is refused: comparing it after
 * an upgrade would compare nothing with nothing.
 */
export function ledgerCounts(psqlAt: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const line of psqlAt.split('\n')) {
    if (line.trim() === '') continue;
    const m = /^([a-z_]+)\|([a-z_]+)\|(\d+)$/.exec(line.trim());
    if (!m) throw new Error(`the ledger read gave a line this cannot read: ${JSON.stringify(line)}`);
    counts[`${m[1]} ${m[2]}`] = Number(m[3]);
  }
  if (Object.keys(counts).length === 0) {
    throw new Error('the ledger holds no item, so an upgrade would compare nothing with nothing');
  }
  return counts;
}

/**
 * What the new build applied on top of the released database: `before` and
 * `after` are `schema_migrations` as read on each side, `built` this build's
 * own chain (`packages/ledger/migrations`). Refused when the upgrade lost a
 * migration the released database had, or ends short of the build's newest.
 */
export function migrationsCrossed(
  before: readonly string[],
  after: readonly string[],
  built: readonly string[],
): { crossed: string[] } {
  const lost = before.filter((v) => !after.includes(v));
  if (lost.length > 0) throw new Error(`the upgraded database no longer records ${lost.join(', ')}`);
  const missing = built.filter((v) => !after.includes(v));
  if (missing.length > 0) throw new Error(`the upgraded database never applied ${missing.join(', ')}`);
  return { crossed: after.filter((v) => !before.includes(v)) };
}

/**
 * The gate's folder on the target, as a path under the target user's files.
 *
 * Made by the gate before the released appliance's first pass (E2E (self-hosted)
 * 45992857614): the WebDAV writer makes the prefix only on the way to a
 * subfolder, so a file at the root of the source, written before any subfolder,
 * is PUT into a collection that is not there, and Nextcloud answers 404. The
 * gate measures an upgrade, and the release it upgrades from keeps that gap.
 */
export function prefixFolderPath(targetUser: string): string {
  return `/remote.php/dav/files/${encodeURIComponent(targetUser)}/${UPGRADE_PREFIX}/`;
}

/** A MKCOL's answer: 201 made it, 405 found it there already; anything else is refused. */
export function folderMade(status: number): 'made' | 'there' {
  if (status === 201) return 'made';
  if (status === 405) return 'there';
  throw new Error(`MKCOL of the gate's folder on the target answered ${status}, so its files have nowhere to go`);
}

/** A DELETE's answer at teardown: 204 took it back, 404 found it gone; anything else is refused. */
export function folderTakenBack(status: number): true {
  if (status === 204 || status === 404) return true;
  throw new Error(`DELETE of the gate's folder on the target answered ${status}, so what it wrote there stays`);
}

/** The override the PGlite night layers on the appliance's compose files (`SELFHOST_COMPOSE_OVERRIDE`). */
export const PGLITE_OVERRIDE = 'deploy/selfhost/compose.pglite.yml';

/**
 * Which database the night's appliance keeps, from the override the workflow
 * exports: none on the Postgres night, the PGlite file on the PGlite one
 * (workplan 0181 T4). Anything else is refused: the gate reads the ledger a
 * different way on each, and must not guess which.
 */
export function backendOf(override: string): 'postgres' | 'pglite' {
  if (override === '') return 'postgres';
  if (override === PGLITE_OVERRIDE) return 'pglite';
  throw new Error(`the upgrade gate does not know the override "${override}": it reads a Postgres or a PGlite appliance`);
}

/**
 * The gate's compose files for the night: the appliance's, the PGlite file on
 * the PGlite night, and the gate's own LAST. Both of the last two set
 * `CONFIG_DIR` for `app`, and compose takes a key from the last file that has
 * it, so the gate's directory, with its one mapping, is the one both images read.
 */
export function upgradeComposeFiles(override: string): string[] {
  const files = ['deploy/selfhost/compose.yml', 'deploy/selfhost/compose.dev.yml'];
  if (backendOf(override) === 'pglite') files.push(PGLITE_OVERRIDE);
  files.push('deploy/selfhost/compose.upgrade.yml');
  return files;
}

/** The ledger's counts per data type and state: one query, on either backend. */
export const LEDGER_COUNTS_SQL = 'SELECT domain, status, count(*)::int AS n FROM item GROUP BY 1, 2 ORDER BY 1, 2';

/** The migrations the database records: one query, on either backend. */
export const MIGRATIONS_SQL = 'SELECT version FROM schema_migrations ORDER BY 1';

/** Marks the one line of the PGlite read the gate reads; PGlite may print lines of its own. */
export const READ_MARK = 'UPGRADE-GATE-READ ';

/**
 * The PGlite night's read (workplan 0181 T4). A PGlite appliance has no server
 * to ask: its database is a directory one process holds open. So the gate
 * stops the appliance (SIGTERM, on which it closes the directory), and runs
 * this module with the IMAGE'S OWN Node and PGlite, in a one-off container of
 * its project on the same volume: the released image's before the upgrade,
 * this build's after it, so each side is read by the engine that wrote it. It
 * opens the directory as the appliance does (`pgcrypto` loaded), asks the same
 * two queries as the Postgres night, prints one marked line, and closes it.
 *
 * Run from the image's working directory, `/app`, where the payload keeps
 * `node_modules/@electric-sql/pglite` (`scripts/package-appliance.mjs`), so its
 * imports resolve there. Plain JavaScript: the image runs no TypeScript.
 */
export const PGLITE_READ = [
  "import { PGlite } from '@electric-sql/pglite';",
  "import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';",
  'const dir = process.env.SELFHOST_PGLITE_DIR;',
  "if (!dir) throw new Error('SELFHOST_PGLITE_DIR is not set, so there is no PGlite directory to read');",
  'const db = new PGlite(dir, { extensions: { pgcrypto } });',
  'try {',
  `  const ledger = await db.query(${JSON.stringify(LEDGER_COUNTS_SQL)});`,
  `  const migrations = await db.query(${JSON.stringify(MIGRATIONS_SQL)});`,
  '  console.log(' +
    JSON.stringify(READ_MARK) +
    " + JSON.stringify({ ledger: ledger.rows.map((r) => r.domain + '|' + r.status + '|' + r.n), migrations: migrations.rows.map((r) => r.version) }));",
  '} finally {',
  '  await db.close();',
  '}',
].join('\n');

/** What one read of an appliance's database gives the gate. */
export type DatabaseRead = { ledger: Record<string, number>; migrations: string[] };

/**
 * The PGlite read's output, as the gate reads it: exactly one marked line, a
 * ledger read as `ledgerCounts` reads psql's (an empty one refused), and the
 * migrations as file names. Anything else is refused rather than compared.
 */
export function pgliteRead(stdout: string): DatabaseRead {
  const marked = stdout.split('\n').filter((line) => line.startsWith(READ_MARK));
  if (marked.length === 0) throw new Error('the PGlite read printed no line the gate reads, so it read nothing');
  if (marked.length > 1) throw new Error(`the PGlite read printed ${marked.length} lines the gate reads, where it prints one`);
  let read: unknown;
  try {
    read = JSON.parse(marked[0]!.slice(READ_MARK.length));
  } catch {
    throw new Error(`the PGlite read printed a line the gate cannot read: ${marked[0]!.slice(0, 200)}`);
  }
  const { ledger, migrations } = (read ?? {}) as { ledger?: unknown; migrations?: unknown };
  const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
  if (!strings(ledger) || !strings(migrations)) {
    throw new Error(`the PGlite read printed a line the gate cannot read: ${marked[0]!.slice(0, 200)}`);
  }
  const notAFile = migrations.find((v) => !/^\d{4}_[a-z0-9_]+\.sql$/.test(v));
  if (notAFile !== undefined) throw new Error(`the PGlite read gave a migration that is not a migration file: ${notAFile}`);
  return { ledger: ledgerCounts(ledger.join('\n')), migrations };
}
