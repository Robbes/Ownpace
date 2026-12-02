// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Before anything opens an appliance's PGlite database: read what is there,
 * and carry a PostgreSQL 18 directory over to 19 (workplan 0181 §3.1, §3.3).
 *
 * | `PG_VERSION` | A checked attempt | A kept 18 directory | What happens |
 * |---|---|---|---|
 * | `18` | present | present | Refused: a stop between the swap's renames, and since then a release before made a new database. |
 * | `18` | otherwise | | The work area goes, and the carry-over begins (again), in an attempt of its own. |
 * | none | present | present | A stop between the swap's two renames: the second is done now. |
 * | none | none | present | Refused: the kept directory is named, and how to put it back. |
 * | none | present | none | Refused: the checked database is named, and kept. |
 * | none | none | none | A new install: PGlite makes a 19 cluster, as before. |
 * | `19` | | | Opened as before; a leftover work area goes, with a line. |
 * | anything else | | | Refused, naming the version and the directory. |
 *
 * A carry-over is never half resumed, only finished or begun again. It runs in
 * a process of its own (`pglite-carry-over-child.ts`), with this process's
 * Node; this one holds the database's lock meanwhile (`pglite-lock.ts`).
 */

import { spawn } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, renameSync, rmSync, rmdirSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

import { log as sharedLog } from '@openmig/shared';
import {
  CARRIED_FROM_POSTGRES_MAJOR,
  CARRY_OVER_RESULT,
  PGLITE_POSTGRES_MAJOR,
  bytesIn,
  checkedAttempt,
  flushDirectory,
  freeBytesAt,
  isEmptyDirectory,
  keptDirectories,
  keptName,
  mb,
  newAttempt,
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

/**
 * Where the appliance's image keeps its data: the `appdata` volume, which the
 * quickstart's helper container mounts at /data instead (its *Upgrades*).
 */
const IMAGE_DATA_ROOT = '/data/state';
const QUICKSTART_HELPER = 'docker run --rm -v ownpace-selfhost_appdata:/data alpine';

function inTheHelper(name: string): string {
  return `/data/${name.split(sep).join('/')}`;
}

/**
 * The command that moves an entry of the data root to another name there, as the operator runs
 * it: in PowerShell on Windows, in the quickstart's helper container for the image, and with
 * `mv` elsewhere. `from` and `to` are relative to the data root.
 */
export function moveCommand(root: string, from: string, to: string): string {
  if (process.platform === 'win32') {
    return `Move-Item -LiteralPath '${join(root, from)}' -Destination '${join(root, to)}'`;
  }
  if (root === IMAGE_DATA_ROOT) return `${QUICKSTART_HELPER} mv ${inTheHelper(from)} ${inTheHelper(to)}`;
  return `mv '${join(root, from)}' '${join(root, to)}'`;
}

/** The command that removes an entry of the data root, as `moveCommand` writes it. */
export function removeCommand(root: string, name: string): string {
  if (process.platform === 'win32') return `Remove-Item -Recurse -Force '${join(root, name)}'`;
  if (root === IMAGE_DATA_ROOT) return `${QUICKSTART_HELPER} rm -r ${inTheHelper(name)}`;
  return `rm -r '${join(root, name)}'`;
}

/** The line a start logs for each kept directory, while it is there. */
export function keptLine(kept: KeptDirectory): string {
  const root = dirname(kept.path);
  return (
    `[pglite] the PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory from before the carry-over is kept at ` +
    `${kept.path} (${mb(kept.bytes)}): the way back to the release before. Once this release runs as ` +
    `it should, remove it: ${removeCommand(root, relative(root, kept.path))}`
  );
}

function codeOf(err: unknown): string | undefined {
  return (err as { code?: string } | null)?.code;
}

/**
 * The work area, removed as far as it can be. An attempt a stopped start left can still be held by
 * its process (on Windows a file that is open cannot go): what stays is tried again at the next
 * start, and never written to, since every attempt writes in a directory of its own.
 */
function removeWorkArea(layout: PgliteLayout, log: Logger): void {
  try {
    rmSync(layout.work, { recursive: true, force: true, maxRetries: 2 });
  } catch (err) {
    log.warn(
      `[pglite] the carry-over's work area ${layout.work} could not be removed whole (${codeOf(err) ?? (err as Error).message}): ` +
        'a process may still hold part of it. The next start tries again',
    );
  }
}

/** The codes Windows answers a rename with while another program holds a file of it open a moment. */
const HELD_ON_WINDOWS = new Set(['EPERM', 'EBUSY', 'EACCES']);

/**
 * A rename, tried again for a few seconds on Windows, where a virus scanner, an indexer or a backup
 * holds a file open for a moment and the rename is refused meanwhile. Elsewhere it is one rename.
 * Exported for its test.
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

/** Why a rename in the data root was refused, and what to do about it, where the appliance runs. */
function renameHint(): string {
  return process.platform === 'win32'
    ? 'another program may hold a file in it open (a virus scanner, a backup, an Explorer window): close it'
    : 'if it is a mount point of its own, mount the directory that holds it instead';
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
  const named = (path: string) => relative(layout.root, path);
  // A move to the database's name, where a directory already stands there, puts what is moved
  // inside it (`mv`, `Move-Item`): so the name is cleared first, and the operator is told how.
  const clearTheName = (): string => {
    if (!existsSync(layout.dir)) return '';
    return isEmptyDirectory(layout.dir)
      ? `remove the empty ${layout.dir} first (${removeCommand(layout.root, layout.name)}), then `
      : `move ${layout.dir}, which holds files but no database, aside first ` +
          `(${moveCommand(layout.root, layout.name, `${layout.name}.aside`)}), then `;
  };

  if (version === CARRIED_FROM_POSTGRES_MAJOR) {
    const checked = checkedAttempt(layout);
    const kept = keptDirectories(layout);
    if (checked !== null && kept.length > 0) {
      // A stop between the swap's renames, and since then a release before this one found no
      // database and made a new one. Carrying that over would put its ledger in the checked one's
      // place, and remove the checked one: which to keep is the operator's to say.
      const last = kept[kept.length - 1]!;
      throw new PgliteNotReady(
        `There is a PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} database in ${layout.dir}, and beside it ${last}, ` +
          `the PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory a carry-over kept, and ${checked.attempt.newCluster}, ` +
          `the PostgreSQL ${PGLITE_POSTGRES_MAJOR} database it carried over and checked: the carry-over stopped ` +
          `between its two renames, and a release before this one has since started and made a new database ` +
          `in ${layout.dir}. Nothing was changed. If that new database holds nothing you need, move it aside ` +
          `(${moveCommand(layout.root, layout.name, `${layout.name}.made-meanwhile`)}) and start this release again: it ` +
          `finishes the move. To carry over the database in ${layout.dir} instead, remove the checked one ` +
          `(${removeCommand(layout.root, named(layout.work))}) and start again.`,
      );
    }
    if (existsSync(layout.work)) {
      log.warn(`[pglite] an earlier carry-over did not finish; its work area ${layout.work} is removed, and it begins again`);
      removeWorkArea(layout, log);
    }
    const carriedOver = await carryOverNow(layout, options, log);
    return { carriedOver, kept: keptNow() };
  }

  if (version === PGLITE_POSTGRES_MAJOR) {
    if (existsSync(layout.work)) {
      log.warn(`[pglite] a carry-over's work area was left at ${layout.work}; the database is a PostgreSQL ${PGLITE_POSTGRES_MAJOR} one, so it is removed`);
      removeWorkArea(layout, log);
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
  const checked = checkedAttempt(layout);
  const usable = !existsSync(layout.dir) || isEmptyDirectory(layout.dir);
  if (kept.length > 0 && checked !== null && usable) {
    // Stopped between the two renames: the 18 directory is kept already, the checked one waits.
    if (existsSync(layout.dir)) rmdirSync(layout.dir);
    await renameSoon(checked.attempt.newCluster, layout.dir);
    flushDirectory(layout.root);
    removeWorkArea(layout, log);
    const keptPath = kept[kept.length - 1]!;
    log.warn(`[pglite] a carry-over stopped inside its swap; the checked PostgreSQL ${PGLITE_POSTGRES_MAJOR} directory is now ${layout.dir}`);
    return { carriedOver: { ...checked.summary, kept: keptPath }, kept: keptNow() };
  }
  if (kept.length > 0) {
    const last = kept[kept.length - 1]!;
    throw new PgliteNotReady(
      `There is no database in ${layout.dir}, and beside it is ${last}, the PostgreSQL ` +
        `${CARRIED_FROM_POSTGRES_MAJOR} directory a carry-over kept. Nothing was changed. To go back ` +
        `to the release before the carry-over, stop here, ${clearTheName()}rename it back ` +
        `(${moveCommand(layout.root, named(last), layout.name)}), and start that release; this one would ` +
        `carry it over again. To start empty instead, remove it first (${removeCommand(layout.root, named(last))}).`,
    );
  }
  if (checked !== null) {
    // The checked cluster is the one copy of the ledger left: never removed unasked.
    throw new PgliteNotReady(
      `There is no database in ${layout.dir}, and a carry-over's checked PostgreSQL ${PGLITE_POSTGRES_MAJOR} ` +
        `database waits at ${checked.attempt.newCluster}, but the PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} ` +
        `directory it was carried from is not beside it (${layout.keptPrefix}…): renamed or moved since, ` +
        `perhaps. Nothing was changed. Put the kept directory back under its name and start again, which ` +
        `finishes the move; or ${clearTheName()}move the checked database into place yourself ` +
        `(${moveCommand(layout.root, named(checked.attempt.newCluster), layout.name)}) and start again; or, to ` +
        `start empty, remove it (${removeCommand(layout.root, named(layout.work))}).`,
    );
  }
  if (existsSync(layout.work)) {
    log.warn(`[pglite] a carry-over's work area was left at ${layout.work} with no database beside it, and nothing in it checked; it is removed`);
    removeWorkArea(layout, log);
  }
  // A new install through a link to a directory not made yet: PGlite cannot make a directory
  // through a link, so the one it names is made here, now that nothing else can be meant by it.
  if (isLink(options.dir) && !existsSync(layout.dir)) mkdirSync(layout.dir, { recursive: true });
  return { kept: [] };
}

function isLink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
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
  const now = options.now ?? (() => new Date());
  const attempt = newAttempt(layout, now());
  mkdirSync(attempt.dir, { recursive: true });
  const result = await runChild(script, {
    from: layout.dir,
    readCopy: attempt.readCopy,
    to: attempt.newCluster,
    verified: attempt.verified,
    ...(options.chunkRows ? { chunkRows: options.chunkRows } : {}),
  }, log);
  if (!result.ok) {
    removeWorkArea(layout, log);
    throw new PgliteNotReady(
      `The database in ${layout.dir} was made by PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR}, and carrying it ` +
        `over to ${PGLITE_POSTGRES_MAJOR} failed: ${result.reason}. ${WAYS_ON(layout)}`,
    );
  }

  // What the process said, as the disk has it: the checked cluster where it said, and its mark.
  if (pgVersionOf(attempt.newCluster) !== PGLITE_POSTGRES_MAJOR || readVerified(attempt.verified) === null) {
    removeWorkArea(layout, log);
    throw new PgliteNotReady(
      `The database in ${layout.dir} was made by PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR}, and its carry-over ` +
        `said it was done, but the checked database is not where it said (${attempt.newCluster}). ${WAYS_ON(layout)}`,
    );
  }

  // The swap: two renames in one data root. Before the first, the original is as it was.
  const kept = join(layout.root, keptName(layout, now()));
  try {
    await renameSoon(layout.dir, kept);
  } catch (err) {
    removeWorkArea(layout, log);
    throw new PgliteNotReady(
      `The database in ${layout.dir} was carried over to PostgreSQL ${PGLITE_POSTGRES_MAJOR} and checked, ` +
        `but the directory could not be renamed to ${kept} (${(err as Error).message}): ${renameHint()}, and ` +
        `start the appliance again. ${WAYS_ON(layout)}`,
      { cause: err },
    );
  }
  try {
    flushDirectory(layout.root);
    await renameSoon(attempt.newCluster, layout.dir);
  } catch (err) {
    // The 18 directory is kept already and the checked one waits in its attempt: the state a stop
    // between the two renames leaves, which the next start finishes (the table above).
    throw new PgliteNotReady(
      `The database was carried over to PostgreSQL ${PGLITE_POSTGRES_MAJOR} and checked, and the ` +
        `PostgreSQL ${CARRIED_FROM_POSTGRES_MAJOR} directory is kept as ${kept}, but the new one could ` +
        `not be moved into ${layout.dir} (${(err as Error).message}): ${renameHint()}. Then start this ` +
        `release's appliance again: it finishes the move first. Do not start the release before this one ` +
        `until then: it would find no database in ${layout.dir}, make a new, empty one there, and begin ` +
        `the migration anew.`,
      { cause: err },
    );
  }
  flushDirectory(layout.root);
  removeWorkArea(layout, log);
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
