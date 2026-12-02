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

import {
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  openSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  renameSync,
  statfsSync,
  writeSync,
} from 'node:fs';
import { randomBytes } from 'node:crypto';
import { basename, dirname, join, relative, resolve } from 'node:path';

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
  /**
   * The carry-over's work area, present only while one runs or after one stopped: a directory per
   * attempt in it (`CarryOverAttempt`).
   */
  readonly work: string;
  /** The appliance's own lock on the database (`pglite-lock.ts`). */
  readonly lock: string;
  /** Every kept 18 directory's name starts with this. */
  readonly keptPrefix: string;
}

/** How many links in a row are followed before the chain is taken for a loop. */
const MOST_LINKS = 40;

/**
 * The directory as the file system has it. A link at its name (a symlink, a Windows junction) is
 * read itself, not followed through, and its target resolved against the real directory the link
 * is in, a link to a link in turn: so a link whose target is missing, as it is between the two
 * renames of a carry-over's swap, still names the same place, and a relative one inside a linked
 * directory names what the kernel would. Then the directories above it are followed.
 * Everything beside the database (the room measured, the copy, the work area, the kept directory,
 * the lock and both renames) is beside the real directory and on its volume, and the link goes on
 * naming the database after the swap. A directory not made yet keeps its name.
 */
export function realDirectory(path: string): string {
  let at = resolve(path);
  for (let hops = 0; hops < MOST_LINKS; hops += 1) {
    let st;
    try {
      st = lstatSync(at);
    } catch (err) {
      if (codeOf(err) === 'ENOENT' || codeOf(err) === 'ENOTDIR') break;
      throw err;
    }
    if (!st.isSymbolicLink()) break;
    // A relative target is read from where the link really is, as the kernel reads it: its `..`
    // leaves the directory the link is in, not the name that led to it. That directory is there,
    // since the link in it is. Windows answers a junction's target in its long form.
    at = resolve(realpathSync.native(dirname(at)), readlinkSync(at).replace(/^\\\\\?\\/, ''));
  }
  try {
    return join(realpathSync.native(dirname(at)), basename(at));
  } catch (err) {
    if (codeOf(err) === 'ENOENT' || codeOf(err) === 'ENOTDIR') return at;
    throw err;
  }
}

export function pgliteLayout(dataDir: string): PgliteLayout {
  const dir = realDirectory(resolve(dataDir));
  const root = dirname(dir);
  const name = basename(dir);
  return {
    dir,
    root,
    name,
    work: join(root, `${name}.carry-over`),
    lock: join(root, `${name}.lock`),
    keptPrefix: `${name}.postgresql-${CARRIED_FROM_POSTGRES_MAJOR}-`,
  };
}

/**
 * One carry-over's own directory in the work area. A start stopped mid-way can leave its
 * carry-over's process running a while (a long statement holds it from noticing), so the next
 * start never writes where that one may still write: each attempt has a directory of its own.
 */
export interface CarryOverAttempt {
  readonly dir: string;
  /** The copy of the 18 directory the old engine reads, never the original. */
  readonly readCopy: string;
  /** The new cluster the carry-over writes, renamed to the database's directory at the swap. */
  readonly newCluster: string;
  /** Written once the check passed: the attempt is ready to swap. */
  readonly verified: string;
}

const ATTEMPT_PREFIX = 'attempt-';

export function attemptAt(dir: string): CarryOverAttempt {
  return {
    dir,
    readCopy: join(dir, `read-postgresql-${CARRIED_FROM_POSTGRES_MAJOR}`),
    newCluster: join(dir, `new-postgresql-${PGLITE_POSTGRES_MAJOR}`),
    verified: join(dir, 'verified.json'),
  };
}

/** A new attempt's directory: named by when it began, so attempts sort in order, and never shared. */
export function newAttempt(layout: PgliteLayout, at: Date): CarryOverAttempt {
  return attemptAt(join(layout.work, `${ATTEMPT_PREFIX}${stampOf(at)}-${randomBytes(4).toString('hex')}`));
}

/** The attempts in the work area, oldest first. */
export function attemptsIn(layout: PgliteLayout): CarryOverAttempt[] {
  let names: string[];
  try {
    names = readdirSync(layout.work);
  } catch (err) {
    if (codeOf(err) === 'ENOENT' || codeOf(err) === 'ENOTDIR') return [];
    throw err;
  }
  return names
    .filter((n) => n.startsWith(ATTEMPT_PREFIX))
    .sort()
    .map((n) => join(layout.work, n))
    .filter((p) => lstatSync(p).isDirectory())
    .map(attemptAt);
}

/** The newest attempt whose check passed, by its mark, with its new cluster in place; or null. */
export function checkedAttempt(layout: PgliteLayout): { attempt: CarryOverAttempt; summary: CarryOverSummary } | null {
  for (const attempt of attemptsIn(layout).reverse()) {
    if (pgVersionOf(attempt.newCluster) !== PGLITE_POSTGRES_MAJOR) continue;
    const summary = readVerified(attempt.verified);
    if (summary !== null) return { attempt, summary };
  }
  return null;
}

function codeOf(err: unknown): string | undefined {
  return (err as { code?: string } | null)?.code;
}

/** The codes Windows answers a rename with while another program holds a file of it open a moment. */
const HELD_ON_WINDOWS = new Set(['EPERM', 'EBUSY', 'EACCES']);

/**
 * A rename, tried again for a few seconds on Windows, where a virus scanner, an indexer or a backup
 * holds a file open for a moment and the rename is refused meanwhile. Elsewhere it is one rename.
 * Its own module's, so that a test sees the start call it.
 */
export async function renameSoon(
  from: string,
  to: string,
  how: {
    readonly rename?: (from: string, to: string) => void;
    readonly sleep?: (ms: number) => Promise<void>;
    readonly platform?: NodeJS.Platform;
  } = {},
): Promise<void> {
  const rename = how.rename ?? renameSync;
  const sleep = how.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const platform = how.platform ?? process.platform;
  for (let wait = 50; ; wait *= 2) {
    try {
      rename(from, to);
      return;
    } catch (err) {
      if (platform !== 'win32' || !HELD_ON_WINDOWS.has(codeOf(err) ?? '') || wait > 3200) throw err;
      await sleep(wait);
    }
  }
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

/** A moment as names here carry it: `20261202T081500Z`, in UTC. */
function stampOf(at: Date): string {
  return at.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** The name a kept 18 directory gets: the database's, the major and the moment, in UTC. */
export function keptName(layout: PgliteLayout, at: Date): string {
  return `${layout.keptPrefix}${stampOf(at)}`;
}

/**
 * The kept 18 directories beside the database, oldest first. Where the file system does not tell
 * case apart (Windows, macOS), neither does this: a kept directory renamed in another case, or a
 * database directory named so, is still found.
 */
export function keptDirectories(layout: PgliteLayout): string[] {
  let names: string[];
  try {
    names = readdirSync(layout.root);
  } catch (err) {
    if (codeOf(err) === 'ENOENT') return [];
    throw err;
  }
  const fold = process.platform === 'win32' || process.platform === 'darwin' ? (n: string) => n.toLowerCase() : (n: string) => n;
  const prefix = fold(layout.keptPrefix);
  return names
    .filter((n) => fold(n).startsWith(prefix))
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

/**
 * Every file under a directory, by its path there, with its size and its last write: what a copy
 * is checked against, taken before and after it.
 */
export function fileSnapshot(dir: string): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (d: string): void => {
    for (const entry of readdirSync(d)) {
      const path = join(d, entry);
      const st = lstatSync(path);
      if (st.isDirectory()) walk(path);
      else files.set(relative(dir, path), `${st.size} ${st.mtimeMs}`);
    }
  };
  walk(dir);
  return files;
}

/** The first file two snapshots disagree on (added, gone, grown or written), or null. */
export function firstChange(before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>): string | null {
  for (const [path, was] of before) if (after.get(path) !== was) return path;
  for (const path of after.keys()) if (!before.has(path)) return path;
  return null;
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

/** Hands a file or directory, open, to the disk; a parameter, so a test sees what was flushed. */
export type Flush = (fd: number, path: string) => void;

const toDisk: Flush = (fd) => fsyncSync(fd);

/**
 * A tree's files, and on POSIX its directories, on the disk, each directory after what it holds
 * (0181 §3.2 step 6). PGlite never asks for that: what it writes reaches the disk when the system
 * writes it back, and a power cut after the swap but before then would leave the database's name
 * on a cluster that is not whole. Links are not followed.
 */
export function flushTree(path: string, flush: Flush = toDisk): void {
  const st = lstatSync(path);
  if (st.isDirectory()) {
    for (const entry of readdirSync(path)) flushTree(join(path, entry), flush);
    flushDirectory(path, flush);
  } else if (st.isFile()) {
    // Windows flushes a file only through a handle that may write to it.
    const fd = openSync(path, 'r+');
    try {
      flush(fd, path);
    } finally {
      closeSync(fd);
    }
  }
}

/**
 * A directory's entries on the disk: what a rename or a new file in it changed. Windows opens no
 * directory to flush it, and NTFS keeps a rename in its own journal, so there this does nothing;
 * a file system that cannot flush a directory says so (EINVAL), and is let be.
 */
export function flushDirectory(path: string, flush: Flush = toDisk): void {
  if (process.platform === 'win32') return;
  const fd = openSync(path, 'r');
  try {
    flush(fd, path);
  } catch (err) {
    if (codeOf(err) !== 'EINVAL' && codeOf(err) !== 'ENOTSUP') throw err;
  } finally {
    closeSync(fd);
  }
}

/** A file on the disk before its name is: written beside, flushed, renamed, its directory flushed. */
export function writeFileDurably(path: string, text: string, flush: Flush = toDisk): void {
  const partial = `${path}.partial`;
  const fd = openSync(partial, 'w');
  try {
    writeSync(fd, text);
    flush(fd, partial);
  } finally {
    closeSync(fd);
  }
  renameSync(partial, path);
  flushDirectory(dirname(path), flush);
}

/**
 * What a carry-over wrote once its check passed, or null: a mark that is missing, or cut short (a
 * stop while it was written, or before the disk had it), reads as not checked.
 */
export function readVerified(path: string): CarryOverSummary | null {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    if (codeOf(err) === 'ENOENT' || codeOf(err) === 'ENOTDIR') return null;
    throw err;
  }
  try {
    const v = JSON.parse(text) as Partial<CarryOverSummary> | null;
    if (
      v !== null &&
      typeof v === 'object' &&
      typeof v.fromVersion === 'string' &&
      typeof v.toVersion === 'string' &&
      typeof v.tables === 'number' &&
      typeof v.rows === 'number' &&
      Array.isArray(v.sameButPrinted)
    ) {
      return v as CarryOverSummary;
    }
  } catch {
    // Cut short: not checked.
  }
  return null;
}

/** Megabytes, for a log line. */
export function mb(bytes: number): string {
  return `${(bytes / 1048576).toFixed(0)} MB`;
}
