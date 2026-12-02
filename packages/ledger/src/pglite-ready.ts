// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Before anything opens an appliance's PGlite database: read what is there,
 * and carry a PostgreSQL 18 directory over to 19 (workplan 0181 §3.1, §3.3).
 *
 * | `PG_VERSION` | The work area | A kept 18 directory | What happens |
 * |---|---|---|---|
 * | `18` | any | any | The work area goes, and the carry-over begins (again). |
 * | none | checked | present | A stop between the swap's two renames: the second is done now. |
 * | none | not checked, or none | present | Refused: the kept directory is named, and how to put it back. |
 * | none | not checked, or none | none | A new install: PGlite makes a 19 cluster, as before. |
 * | `19` | present | any | The leftover work area goes, with a line, and the start goes on. |
 * | `19` | none | any | Opened as before. |
 * | anything else | | | Refused, naming the version and the directory. |
 *
 * A carry-over is never half resumed, only finished or begun again. It runs in
 * a process of its own (`pglite-carry-over-child.ts`), with this process's
 * Node; this one holds the database's lock meanwhile (`pglite-lock.ts`).
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

import { log as sharedLog } from '@openmig/shared';
import {
  CARRIED_FROM_POSTGRES_MAJOR,
  CARRY_OVER_RESULT,
  PGLITE_POSTGRES_MAJOR,
  bytesIn,
  flushDirectory,
  freeBytesAt,
  isEmptyDirectory,
  keptDirectories,
  keptName,
  mb,
  pgVersionOf,
  pgliteLayout,
  readVerified,
  type CarryOverSummary,
  type PgliteLayout,
} from './pglite-directory.ts';

interface Logger {
  info(message: string): void;
  warn(message: string): void;
}

/** Free space the carry-over leaves on top of its copy and its new cluster. */
const SPARE_BYTES = 256 * 1048576;

export interface ReadyPgliteOptions {
  /** `SELFHOST_PGLITE_DIR`. */
  readonly dir: string;
  /**
   * The carry-over's program. The payload passes `carry-over.mjs`, beside its
   * bundle (`start.mjs`); from the repository it is the module beside this one.
   */
  readonly carryOverScript?: string;
  readonly log?: Logger;
  /** For tests. */
  readonly now?: () => Date;
  readonly freeBytes?: (path: string) => number;
  readonly chunkRows?: number;
}

export interface KeptDirectory {
  readonly path: string;
  readonly bytes: number;
}

export interface ReadyPglite {
  /** Present when this start carried the directory over, or finished a carry-over's swap. */
  readonly carriedOver?: CarryOverSummary & { readonly kept: string };
  /** The kept PostgreSQL 18 directories beside the database, each with its size. */
  readonly kept: readonly KeptDirectory[];
}

/** Why the appliance does not start: the message is the operator's, whole. */
export class PgliteNotReady extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'PgliteNotReady';
  }
}

const WAYS_ON = (layout: PgliteLayout) =>
  `Nothing in ${layout.dir} was changed. Start the appliance again to try again (each start begins ` +
  `the carry-over anew), or go back to the release it came from, which opens the directory as before.`;

/** The line a start logs for each kept directory, while it is there. */
export function keptLine(kept: KeptDirectory): string {
  const how =
    process.platform === 'win32'
      ? `Remove-Item -Recurse -Force '${kept.path}'`
      : `rm -r '${kept.path}' (in the container: the quickstart's "Upgrades" says how)`;
  return (
    `[pglite] the PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory from before the carry-over is kept at ` +
    `${kept.path} (${mb(kept.bytes)}): the way back to the release before. Once this release runs as ` +
    `it should, remove it: ${how}`
  );
}

/**
 * Make the database directory one this build opens, or refuse with the
 * operator's message. Call it holding the database's lock, before PGlite
 * opens the directory.
 */
export async function readyPgliteDirectory(options: ReadyPgliteOptions): Promise<ReadyPglite> {
  const log = options.log ?? sharedLog;
  const layout = pgliteLayout(options.dir);
  const version = pgVersionOf(layout.dir);
  const keptNow = () => keptDirectories(layout).map((path) => ({ path, bytes: bytesIn(path) }));

  if (version === CARRIED_FROM_POSTGRES_MAJOR) {
    if (existsSync(layout.work)) {
      log.warn(`[pglite] an earlier carry-over did not finish; its work area ${layout.work} is removed, and it begins again`);
      rmSync(layout.work, { recursive: true, force: true });
    }
    const carriedOver = await carryOverNow(layout, options, log);
    return { carriedOver, kept: keptNow() };
  }

  if (version === PGLITE_POSTGRES_MAJOR) {
    if (existsSync(layout.work)) {
      log.warn(`[pglite] a carry-over's work area was left at ${layout.work}; the database is a PostgreSQL ${PGLITE_POSTGRES_MAJOR} one, so it is removed`);
      rmSync(layout.work, { recursive: true, force: true });
    }
    return { kept: keptNow() };
  }

  if (version !== null) {
    throw new PgliteNotReady(
      `The database in ${layout.dir} was made by PostgreSQL ${version}. This release opens PostgreSQL ` +
        `${PGLITE_POSTGRES_MAJOR} and carries a PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory over; ` +
        `it does neither for ${version}. Nothing was changed. Start the release that made it.`,
    );
  }

  // No cluster at the directory: a new install, a stop inside the swap, or a directory gone.
  const kept = keptDirectories(layout);
  // A mark cut short (a stop while it was written) reads as not checked: nothing is moved on it.
  const summary = pgVersionOf(layout.newCluster) === PGLITE_POSTGRES_MAJOR ? readVerified(layout.verified) : null;
  const usable = !existsSync(layout.dir) || isEmptyDirectory(layout.dir);
  if (kept.length > 0 && summary !== null && usable) {
    // Stopped between the two renames: the 18 directory is kept already, the checked one waits.
    if (existsSync(layout.dir)) rmdirSync(layout.dir);
    renameSync(layout.newCluster, layout.dir);
    flushDirectory(layout.root);
    rmSync(layout.work, { recursive: true, force: true });
    const keptPath = kept[kept.length - 1]!;
    log.warn(`[pglite] a carry-over stopped inside its swap; the checked PostgreSQL ${PGLITE_POSTGRES_MAJOR} directory is now ${layout.dir}`);
    return { carriedOver: { ...summary, kept: keptPath }, kept: keptNow() };
  }
  if (kept.length > 0) {
    const last = kept[kept.length - 1]!;
    throw new PgliteNotReady(
      `There is no database in ${layout.dir}, and beside it is ${last}, the PostgreSQL ` +
        `${CARRIED_FROM_POSTGRES_MAJOR} directory a carry-over kept. Nothing was changed. To go back ` +
        `to the release before the carry-over, stop here, rename ${last} to ${layout.dir}, and start ` +
        `that release; this one would carry it over again. To start empty instead, remove ${last} first.`,
    );
  }
  if (existsSync(layout.work)) {
    log.warn(`[pglite] a carry-over's work area was left at ${layout.work} with no database beside it; it is removed`);
    rmSync(layout.work, { recursive: true, force: true });
  }
  return { kept: [] };
}

async function carryOverNow(
  layout: PgliteLayout,
  options: ReadyPgliteOptions,
  log: Logger,
): Promise<CarryOverSummary & { kept: string }> {
  const size = bytesIn(layout.dir);
  const needed = 2 * size + SPARE_BYTES;
  const free = (options.freeBytes ?? freeBytesAt)(layout.root);
  if (free < needed) {
    throw new PgliteNotReady(
      `The database in ${layout.dir} was made by PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR}, and this ` +
        `release carries it over to ${PGLITE_POSTGRES_MAJOR} at its first start. That needs ${mb(needed)} ` +
        `free beside it (a copy to read, the new database, and room to spare), and ${layout.root} has ` +
        `${mb(free)}. Make room, or go back to the release it came from. Nothing was changed.`,
    );
  }

  const script =
    options.carryOverScript ?? fileURLToPath(new URL('./pglite-carry-over-child.ts', import.meta.url));
  if (!existsSync(script)) {
    throw new PgliteNotReady(
      `The database in ${layout.dir} needs carrying over from PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR}, ` +
        `and the program that does it is not where this build put it (${script}): the build is not ` +
        `whole. ${WAYS_ON(layout)}`,
    );
  }

  log.warn(
    `[pglite] the database in ${layout.dir} (${mb(size)}) was made by PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR}; ` +
      `carrying it over to ${PGLITE_POSTGRES_MAJOR} before the appliance opens it. The original is not ` +
      `touched until the two are checked equal; about 70 s per million items`,
  );
  mkdirSync(layout.work, { recursive: true });
  const result = await runChild(script, {
    from: layout.dir,
    readCopy: layout.readCopy,
    to: layout.newCluster,
    verified: layout.verified,
    ...(options.chunkRows ? { chunkRows: options.chunkRows } : {}),
  }, log);
  if (!result.ok) {
    rmSync(layout.work, { recursive: true, force: true });
    throw new PgliteNotReady(
      `The database in ${layout.dir} was made by PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR}, and carrying it ` +
        `over to ${PGLITE_POSTGRES_MAJOR} failed: ${result.reason}. ${WAYS_ON(layout)}`,
    );
  }

  // The swap: two renames in one data root. Before the first, the original is as it was.
  const kept = join(layout.root, keptName(layout, (options.now ?? (() => new Date()))()));
  try {
    renameSync(layout.dir, kept);
  } catch (err) {
    rmSync(layout.work, { recursive: true, force: true });
    throw new PgliteNotReady(
      `The database in ${layout.dir} was carried over to PostgreSQL ${PGLITE_POSTGRES_MAJOR} and checked, ` +
        `but the directory could not be renamed to ${kept} (${(err as Error).message}): if it is a mount ` +
        `point of its own, mount the directory that holds it instead. ${WAYS_ON(layout)}`,
      { cause: err },
    );
  }
  try {
    flushDirectory(layout.root);
    renameSync(layout.newCluster, layout.dir);
  } catch (err) {
    // The 18 directory is kept already and the checked one waits in the work area: the state
    // a stop between the two renames leaves, which the next start finishes (the table above).
    throw new PgliteNotReady(
      `The database was carried over to PostgreSQL ${PGLITE_POSTGRES_MAJOR} and checked, and the ` +
        `PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory is kept as ${kept}, but the new one could ` +
        `not be moved into ${layout.dir} (${(err as Error).message}). Start the appliance again: it ` +
        `finishes the move first.`,
      { cause: err },
    );
  }
  flushDirectory(layout.root);
  rmSync(layout.work, { recursive: true, force: true });
  const s = result.summary;
  log.warn(
    `[pglite] carried over from PostgreSQL ${s.fromVersion} to ${s.toVersion}: ${s.rows} rows in ${s.tables} ` +
      `tables and ${s.migrations} migrations, every row checked equal, in ${s.carrySeconds + s.checkSeconds} s. ` +
      `The PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory is kept as ${kept}` +
      (s.sameButPrinted.length > 0 ? `; printed differently, the same: ${s.sameButPrinted.join(', ')}` : ''),
  );
  return { ...s, kept };
}

type ChildResult = { ok: true; summary: CarryOverSummary } | { ok: false; reason: string };

function runChild(script: string, input: Record<string, unknown>, log: Logger): Promise<ChildResult> {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [script, JSON.stringify(input)], {
      // The channel: the child stops when this process ends.
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      env: process.env,
      windowsHide: true,
    });
    let result: ChildResult | undefined;
    const lastErrors: string[] = [];
    createInterface({ input: child.stdout! }).on('line', (line) => {
      if (line.startsWith(CARRY_OVER_RESULT)) {
        try {
          result = JSON.parse(line.slice(CARRY_OVER_RESULT.length)) as ChildResult;
        } catch {
          result = { ok: false, reason: 'its last line could not be read' };
        }
      } else if (line.trim()) {
        log.info(line.startsWith('[pglite]') ? line : `[pglite] ${line}`);
      }
    });
    createInterface({ input: child.stderr! }).on('line', (line) => {
      if (!line.trim()) return;
      lastErrors.push(line);
      if (lastErrors.length > 5) lastErrors.shift();
      log.warn(`[pglite] ${line}`);
    });
    child.on('error', (err) => {
      result ??= { ok: false, reason: `its process could not start (${err.message})` };
    });
    child.on('close', (code, signal) => {
      if (result?.ok && code === 0) return resolvePromise(result);
      if (result && !result.ok) return resolvePromise(result);
      const said = lastErrors.length > 0 ? `; it said: ${lastErrors.join(' / ')}` : '';
      resolvePromise({
        ok: false,
        reason: `its process ended ${signal ? `on ${signal}` : `with ${code}`} before it said it was done${said}`,
      });
    });
  });
}
