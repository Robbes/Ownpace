// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Where an appliance's PGlite database lives, and what sits beside it
 * (workplan 0181 §3): the database directory, the PostgreSQL 18 directories
 * a carry-over keeps, the carry-over's work area while it runs, and the
 * appliance's lock.
 *
 * Every name here is a sibling of the database directory, in the same data
 * root, so that each rename the carry-over makes stays on one volume. Nothing
 * in this module opens a database: the start reads these names before
 * anything opens it, and the carry-over's own process imports the engines.
 */

import { existsSync, lstatSync, readFileSync, readdirSync, statfsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

/** The PostgreSQL major this build's PGlite writes and opens (PGlite 0.6). */
export const PGLITE_POSTGRES_MAJOR = '19';

/** The one major this build carries a directory over from (PGlite 0.5, every release to alpha.27). */
export const CARRIED_FROM_POSTGRES_MAJOR = '18';

/**
 * The first characters of the line the carry-over's process ends with: the
 * result, as JSON. Here rather than beside the carry-over, so the start reads
 * it without importing either engine.
 */
export const CARRY_OVER_RESULT = 'PGLITE-CARRY-OVER-RESULT ';

/** What one carry-over did, as its process reports it and the start logs it. */
export interface CarryOverSummary {
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly tables: number;
  readonly rows: number;
  readonly sequences: number;
  readonly migrations: number;
  /** The copy, both engines, the schema and the rows: everything before the check. */
  readonly carrySeconds: number;
  readonly checkSeconds: number;
  readonly bytesBefore: number;
  readonly bytesAfter: number;
  /** Differences of form the check found and read as the same thing (0181 §4.1). */
  readonly sameButPrinted: readonly string[];
}

/** The names around one database directory. */
export interface PgliteLayout {
  /** The database directory, absolute: `SELFHOST_PGLITE_DIR`. */
  readonly dir: string;
  /** The data root: the directory that holds it and everything below. */
  readonly root: string;
  /** The database directory's own name, the stem of every name beside it. */
  readonly name: string;
  /** The carry-over's work area, present only while one runs or after one stopped. */
  readonly work: string;
  /** The copy of the 18 directory the old engine reads, never the original. */
  readonly readCopy: string;
  /** The new cluster the carry-over writes, renamed to `dir` at the swap. */
  readonly newCluster: string;
  /** Written once the check passed: the work area is ready to swap. */
  readonly verified: string;
  /** The appliance's own lock on the database (`pglite-lock.ts`). */
  readonly lock: string;
  /** Every kept 18 directory's name starts with this. */
  readonly keptPrefix: string;
}

export function pgliteLayout(dataDir: string): PgliteLayout {
  const dir = resolve(dataDir);
  const root = dirname(dir);
  const name = basename(dir);
  const work = join(root, `${name}.carry-over`);
  return {
    dir,
    root,
    name,
    work,
    readCopy: join(work, `read-postgresql-${CARRIED_FROM_POSTGRES_MAJOR}`),
    newCluster: join(work, `new-postgresql-${PGLITE_POSTGRES_MAJOR}`),
    verified: join(work, 'verified.json'),
    lock: join(root, `${name}.lock`),
    keptPrefix: `${name}.postgresql-${CARRIED_FROM_POSTGRES_MAJOR}-`,
  };
}

function codeOf(err: unknown): string | undefined {
  return (err as { code?: string } | null)?.code;
}

/**
 * The PostgreSQL major a cluster directory was made by, from the `PG_VERSION`
 * file every one has at its root; null when there is no cluster there.
 *
 * Read before PGlite is asked to open the directory: PGlite on another
 * major's directory stops with "PGlite failed to initialize properly", which
 * names neither version (0181 §2).
 */
export function pgVersionOf(dir: string): string | null {
  try {
    return readFileSync(join(dir, 'PG_VERSION'), 'utf8').trim();
  } catch (err) {
    if (codeOf(err) === 'ENOENT' || codeOf(err) === 'ENOTDIR') return null;
    throw err;
  }
}

/** The name a kept 18 directory gets: the database's, the major and the moment, in UTC. */
export function keptName(layout: PgliteLayout, at: Date): string {
  const stamp = at.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  return `${layout.keptPrefix}${stamp}`;
}

/** The kept 18 directories beside the database, oldest first. */
export function keptDirectories(layout: PgliteLayout): string[] {
  let names: string[];
  try {
    names = readdirSync(layout.root);
  } catch (err) {
    if (codeOf(err) === 'ENOENT') return [];
    throw err;
  }
  return names
    .filter((n) => n.startsWith(layout.keptPrefix))
    .sort()
    .map((n) => join(layout.root, n))
    .filter((p) => lstatSync(p).isDirectory());
}

/** The bytes a directory's files take, walked without following links. */
export function bytesIn(path: string): number {
  const st = lstatSync(path);
  if (!st.isDirectory()) return st.size;
  let total = 0;
  for (const entry of readdirSync(path)) total += bytesIn(join(path, entry));
  return total;
}

/** The bytes free to this process on the volume that holds `path`. */
export function freeBytesAt(path: string): number {
  const fs = statfsSync(path);
  return Number(fs.bavail) * Number(fs.bsize);
}

/** True when `path` is a directory with nothing in it. */
export function isEmptyDirectory(path: string): boolean {
  return existsSync(path) && lstatSync(path).isDirectory() && readdirSync(path).length === 0;
}

/** Megabytes, for a log line. */
export function mb(bytes: number): string {
  return `${(bytes / 1048576).toFixed(0)} MB`;
}
