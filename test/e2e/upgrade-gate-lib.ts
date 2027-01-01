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

/**
 * The gate's two legs (workplan 0181 T9). `previous`: from the release before
 * this build, as every night since 0179 T5. `postgresql-18`: from the last
 * release on PostgreSQL 18, by name, on PGlite only, where an appliance's
 * directory is carried over to 19 at this build's first start; it runs for as
 * long as D4 keeps the carry-over shipping, and goes with it (T8):
 * `scripts/a-carry-over-no-gate-tried.unit.test.ts` holds the two together.
 */
export type UpgradeLeg = 'previous' | 'postgresql-18';

/** The leg the workflow asks for (`UPGRADE_LEG`): none is the first; the 18 leg is refused off PGlite. */
export function legOf(value: string, backend: 'postgres' | 'pglite'): UpgradeLeg {
  if (value === '' || value === 'previous') return 'previous';
  if (value !== 'postgresql-18') throw new Error(`the upgrade gate has no leg "${value}": it has "previous" and "postgresql-18"`);
  if (backend !== 'pglite') {
    throw new Error('the postgresql-18 leg carries a PGlite directory over, and this night runs no PGlite appliance');
  }
  return value;
}

/**
 * The carry-over leg's schedule: once a year, at 00:00 UTC on 1 January, so in
 * effect never while the gate runs. Its passes are the ones it asks for, and a
 * row it reads after a start is what the start left, not what a pass the
 * schedule began between the two changed.
 */
export const QUIET_CRON = '0 0 1 1 *';

/** The prepared mapping, under the gate's own id and folder. The input is not changed. */
export function upgradeMapping(prepared: MappingFile, leg: UpgradeLeg = 'previous'): MappingFile {
  if (prepared.targetFolderPrefix) {
    throw new Error(
      `the prepared mapping already writes under "${prepared.targetFolderPrefix}"; the upgrade gate ` +
        `needs a folder of its own, and will not replace one it was not told about`,
    );
  }
  const mapping: MappingFile = { ...structuredClone(prepared), mappingId: UPGRADE_MAPPING_ID, targetFolderPrefix: UPGRADE_PREFIX };
  if (leg === 'postgresql-18') mapping.schedule = { cron: QUIET_CRON };
  return mapping;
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
  throw new Error(`this gate does not know the override "${override}": it reads a Postgres or a PGlite appliance`);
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

/** The tables of the appliance's schema, by name. */
export const TABLES_SQL =
  "SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace " +
  "WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY c.relname COLLATE \"C\"";

/** One table's rows, counted and digested: every row as text, one per line, in byte order. The table follows. */
export const ROWS_SQL_HEAD =
  "SELECT count(*)::int AS n, md5(coalesce(string_agg(t::text, E'\\n' ORDER BY t::text COLLATE \"C\"), '')) AS d FROM public.";

/** The columns of the item table, in their order: what a row of it as text consists of. */
export const ITEM_COLUMNS_SQL =
  "SELECT attname AS name FROM pg_attribute WHERE attrelid = 'public.item'::regclass AND attnum > 0 AND NOT attisdropped ORDER BY attnum";

/** The rows of the item table by some of its columns, digested as above: what stands before and after the row's own text. */
export const ITEM_AS_OF_SQL = [
  "SELECT count(*)::int AS n, md5(coalesce(string_agg(r, E'\\n' ORDER BY r COLLATE \"C\"), '')) AS d FROM (SELECT ",
  '::text AS r FROM public.item) x',
] as const;

/** The columns of the item table to read its rows by, as a JSON list: the ones that the release before had. */
export const AS_OF_COLUMNS = 'UPGRADE_GATE_ITEM_COLUMNS';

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
 * Since 0181 T9 it also says which engine read it (`server_version`), the
 * directory's `PG_VERSION`, what is kept beside it under the carry-over's name
 * (`<dir>.postgresql-*`), and every table's rows: their count and the md5 of
 * every row as text, one per line, in byte order (`COLLATE "C"`, which both
 * majors sort alike). The carry-over leg compares those.
 *
 * A LATER RELEASE ADDS COLUMNS TO THE ITEM TABLE (2027-01-01; alpha.58 was the first since alpha.27), and then a row as
 * text is another one, though every value in it is the same. So the read says which columns there are, and reads the
 * rows once more by those it is given (`UPGRADE_GATE_ITEM_COLUMNS`): what the release before had.
 *
 * Run from the image's working directory, `/app`, where the payload keeps
 * `node_modules/@electric-sql/pglite` (`scripts/package-appliance.mjs`), so its
 * imports resolve there. Plain JavaScript: the image runs no TypeScript.
 */
export const PGLITE_READ = [
  "import { readFileSync, readdirSync } from 'node:fs';",
  "import { basename, dirname, join } from 'node:path';",
  "import { PGlite } from '@electric-sql/pglite';",
  "import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';",
  'const dir = process.env.SELFHOST_PGLITE_DIR;',
  "if (!dir) throw new Error('SELFHOST_PGLITE_DIR is not set, so there is no PGlite directory to read');",
  "const pgVersion = readFileSync(join(dir, 'PG_VERSION'), 'utf8').trim();",
  "const kept = readdirSync(dirname(dir)).filter((n) => n.startsWith(basename(dir) + '.postgresql-')).sort();",
  'const db = new PGlite(dir, { extensions: { pgcrypto } });',
  'try {',
  `  const ledger = await db.query(${JSON.stringify(LEDGER_COUNTS_SQL)});`,
  `  const migrations = await db.query(${JSON.stringify(MIGRATIONS_SQL)});`,
  "  const engine = (await db.query('SHOW server_version')).rows[0].server_version;",
  `  const names = await db.query(${JSON.stringify(TABLES_SQL)});`,
  '  const tables = {};',
  '  for (const { name } of names.rows) {',
  `    const quoted = '"' + name.replaceAll('"', '""') + '"';`,
  `    const r = (await db.query(${JSON.stringify(ROWS_SQL_HEAD)} + quoted + ' t')).rows[0];`,
  "    tables[name] = r.n + ':' + r.d;",
  '  }',
  `  const itemColumns = (await db.query(${JSON.stringify(ITEM_COLUMNS_SQL)})).rows.map((r) => r.name);`,
  `  const asOf = JSON.parse(process.env.${AS_OF_COLUMNS} || 'null');`,
  '  let itemAsBefore;',
  '  if (asOf) {',
  `    const row = 'ROW(' + asOf.map((c) => '"' + c.replaceAll('"', '""') + '"').join(', ') + ')';`,
  `    const r = (await db.query(${JSON.stringify(ITEM_AS_OF_SQL[0])} + row + ${JSON.stringify(ITEM_AS_OF_SQL[1])})).rows[0];`,
  "    itemAsBefore = r.n + ':' + r.d;",
  '  }',
  '  console.log(' +
    JSON.stringify(READ_MARK) +
    " + JSON.stringify({ ledger: ledger.rows.map((r) => r.domain + '|' + r.status + '|' + r.n), migrations: migrations.rows.map((r) => r.version), engine, pgVersion, kept, itemColumns, itemAsBefore, tables }));",
  '} finally {',
  '  await db.close();',
  '}',
].join('\n');

/**
 * What a PGlite read says beyond the ledger (0181 T9): the engine, the directory, what is beside it, every table's rows.
 * And of the item table its columns, and its rows by the columns that the release before had, where it was asked for those.
 */
export type PgliteFacts = {
  engine: string;
  pgVersion: string;
  kept: string[];
  tables: Record<string, string>;
  itemColumns: string[];
  itemAsBefore?: string;
};

/** What one read of an appliance's database gives the gate. A PGlite read carries `pglite`. */
export type DatabaseRead = { ledger: Record<string, number>; migrations: string[]; pglite?: PgliteFacts };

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
  const { ledger, migrations, engine, pgVersion, kept, tables, itemColumns, itemAsBefore } = (read ?? {}) as Record<string, unknown>;
  const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
  const cannot = () => new Error(`the PGlite read printed a line the gate cannot read: ${marked[0]!.slice(0, 200)}`);
  if (!strings(ledger) || !strings(migrations)) throw cannot();
  const notAFile = migrations.find((v) => !/^\d{4}_[a-z0-9_]+\.sql$/.test(v));
  if (notAFile !== undefined) throw new Error(`the PGlite read gave a migration that is not a migration file: ${notAFile}`);
  const counted = { ledger: ledgerCounts(ledger.join('\n')), migrations };
  if ([engine, pgVersion, kept, tables].every((v) => v === undefined)) return counted;
  const digests = (v: unknown): v is Record<string, string> =>
    v !== null && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((d) => typeof d === 'string' && /^\d+:[0-9a-f]{32}$/.test(d));
  if (typeof engine !== 'string' || typeof pgVersion !== 'string' || !strings(kept) || !digests(tables)) throw cannot();
  if (!strings(itemColumns) || itemColumns.length === 0 || (itemAsBefore !== undefined && !digests({ itemAsBefore }))) throw cannot();
  return { ...counted, pglite: { engine, pgVersion, kept, tables, itemColumns, ...(itemAsBefore !== undefined ? { itemAsBefore: itemAsBefore as string } : {}) } };
}

/** The PostgreSQL major the carry-over leg starts on, and the line the carry-over logs once it is done. */
const FROM_MAJOR = '18';
export const CARRY_OVER_LINE = `[pglite] carried over from PostgreSQL ${FROM_MAJOR}`;

/** The line every start logs while a kept directory is there (`keptLine` in packages/ledger). */
export const KEPT_LINE = `[pglite] the PostgreSQL ${FROM_MAJOR} directory from before the carry-over is kept at`;

/** A kept directory's name, as the carry-over gives it: the database's, the major and the moment, in UTC. */
const KEPT_NAME = new RegExp(`^pglite\\.postgresql-${FROM_MAJOR}-\\d{8}T\\d{6}Z$`);

/** A read's PGlite facts, its engine held to the major its directory names. */
function factsOf(read: DatabaseRead, what: string): PgliteFacts {
  const facts = read.pglite;
  if (!facts) throw new Error(`${what}: the read says nothing of the directory, so the carry-over cannot be judged`);
  const major = /^(\d+)/.exec(facts.engine)?.[1];
  if (major !== facts.pgVersion) {
    throw new Error(`${what}: read by an engine of PostgreSQL ${facts.engine}, where the directory's PG_VERSION is ${facts.pgVersion}`);
  }
  return facts;
}

/** The tables whose rows two reads disagree on, a table on one side only included. */
function tablesThatDiffer(a: Record<string, string>, b: Record<string, string>): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((t) => a[t] !== b[t]).sort();
}

/**
 * The carry-over, judged from three reads (0181 T9): `before`, the released
 * appliance's directory by its own engine; `after`, the same directory once
 * this build started on it, by this build's engine, before any pass; `kept`,
 * the directory kept beside it, by the released engine again.
 *
 * Before: PostgreSQL 18, nothing kept. After: a newer major, and exactly one
 * directory kept under the carry-over's name. Every row of the item table the
 * same after as before, by the columns it had before; every row of every table the same in the kept
 * directory as before, and its migrations too, since nothing may have touched
 * it. Returns the kept directory's name, and the tables this build's start
 * wrote to (its log page, its runs), which the gate prints and does not hold.
 */
export function carriedOver({ before, after, kept }: { before: DatabaseRead; after: DatabaseRead; kept: DatabaseRead }): {
  keptName: string;
  changedByTheStart: string[];
} {
  const b = factsOf(before, 'before the upgrade');
  if (b.pgVersion !== FROM_MAJOR) throw new Error(`before the upgrade the directory's PG_VERSION is ${b.pgVersion}, not ${FROM_MAJOR}: this leg did not start from PostgreSQL ${FROM_MAJOR}`);
  if (b.kept.length > 0) throw new Error(`before the upgrade ${b.kept.join(', ')} was kept beside the directory already`);
  const a = factsOf(after, 'after the upgrade');
  if (!(Number(a.pgVersion) > Number(FROM_MAJOR))) throw new Error(`after the upgrade the directory's PG_VERSION is still ${a.pgVersion}: nothing was carried over`);
  if (a.kept.length !== 1 || !KEPT_NAME.test(a.kept[0]!)) {
    throw new Error(`after the upgrade beside the directory is kept [${a.kept.join(', ')}], where a carry-over keeps one pglite.postgresql-${FROM_MAJOR}-<YYYYMMDDTHHMMSSZ>`);
  }
  if (a.itemAsBefore === undefined) throw new Error('after the upgrade the item table was not read by the columns that the release before had, so its rows cannot be compared');
  if (a.itemAsBefore !== b.tables.item) {
    throw new Error(`the item table after the carry-over reads ${a.itemAsBefore}, rows and digest, by the ${b.itemColumns.length} columns of the release before; before it read ${b.tables.item}`);
  }
  const k = factsOf(kept, `the kept directory ${a.kept[0]}`);
  if (k.pgVersion !== FROM_MAJOR) throw new Error(`the kept directory ${a.kept[0]} holds PostgreSQL ${k.pgVersion}, not ${FROM_MAJOR}`);
  const touched = tablesThatDiffer(b.tables, k.tables);
  if (touched.length > 0) throw new Error(`the kept directory ${a.kept[0]} is not what the release left: ${touched.join(', ')} differ`);
  if (kept.migrations.join(',') !== before.migrations.join(',')) throw new Error(`the kept directory ${a.kept[0]} records other migrations than the release left`);
  return { keptName: a.kept[0]!, changedByTheStart: tablesThatDiffer(b.tables, { ...a.tables, item: a.itemAsBefore }) };
}

/**
 * The appliance's log across its starts on the carried-over directory:
 * carried over exactly once, with every row checked equal, and the kept
 * directory named at least once per start. Returns the two counts.
 */
export function carryOverLog(log: string, starts: number): { carried: number; named: number } {
  const lines = log.split('\n');
  const carriedLines = lines.filter((l) => l.includes(CARRY_OVER_LINE));
  if (carriedLines.length !== 1) throw new Error(`the appliance carried over ${carriedLines.length} times, where its first start carries over once`);
  if (!carriedLines[0]!.includes('every row checked equal')) throw new Error(`the carry-over's line does not say every row checked equal: ${carriedLines[0]!.slice(0, 300)}`);
  const named = lines.filter((l) => l.includes(KEPT_LINE)).length;
  if (named < starts) throw new Error(`the kept directory was named ${named} time(s) in ${starts} starts, where every start names it`);
  return { carried: 1, named };
}

/**
 * The way back, as `docs/selfhost-quickstart.md` gives it: in its helper
 * container, on the state volume, the new directory moved aside and the kept
 * one renamed `pglite`. `docker` arguments, one command each.
 */
export function wayBackCommands(volume: string, keptName: string): string[][] {
  if (!KEPT_NAME.test(keptName)) throw new Error(`${JSON.stringify(keptName)} is not a kept directory's name`);
  const helper = ['run', '--rm', '-v', `${volume}:/data`, 'alpine', 'mv'];
  return [
    [...helper, '/data/pglite', '/data/pglite.postgresql-19-aside'],
    [...helper, `/data/${keptName}`, '/data/pglite'],
  ];
}

/**
 * The way back, judged: the release before, started on the kept directory
 * renamed back, read by its own engine (PostgreSQL 18), holds the ledger, the
 * migrations and every row of the item table it held before the upgrade.
 */
export function wayBack({ before, back }: { before: DatabaseRead; back: DatabaseRead }): true {
  const b = factsOf(before, 'before the upgrade');
  const k = factsOf(back, 'on the way back');
  if (k.pgVersion !== FROM_MAJOR) throw new Error(`on the way back the directory holds PostgreSQL ${k.pgVersion}, not ${FROM_MAJOR}`);
  if (back.migrations.join(',') !== before.migrations.join(',')) throw new Error('on the way back the directory records other migrations than the release left');
  if (JSON.stringify(back.ledger) !== JSON.stringify(before.ledger)) {
    throw new Error(`on the way back the ledger reads ${JSON.stringify(back.ledger)}; before the upgrade ${JSON.stringify(before.ledger)}`);
  }
  if (k.tables.item !== b.tables.item) throw new Error(`on the way back the item table reads ${k.tables.item}; before the upgrade ${b.tables.item}`);
  return true;
}
