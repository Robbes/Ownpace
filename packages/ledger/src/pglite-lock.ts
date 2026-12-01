// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The appliance's own lock on its PGlite database (workplan 0181 §3.2 step 1).
 *
 * PGlite has none between processes, and cannot say whether a directory is
 * open (T1, 0181 §4.1): a second process opened a directory another held open,
 * without a word, and both wrote to it; and `postmaster.pid` names the
 * process `-42` whichever wrote it, and stays after a crash, so an open
 * directory and a crashed one look alike. So the appliance, `forget-me` and
 * the carry-over hold this lock from before they open the database until they
 * close it, and refuse while another process holds it.
 *
 * The lock is a file beside the database, made with an exclusive create, which
 * is atomic on every file system the appliance runs on, Windows included. It
 * names its holder (process id, host, since when), and its holder touches it
 * every `LOCK_REFRESH_MS`, so a holder that died is told from one that runs:
 *
 * - on this host, by asking whether the process it names still runs;
 * - from another host, a container on the same volume say, whose processes
 *   this one cannot see, by its age: untouched for `LOCK_STALE_MS`, it is a
 *   lock nobody holds, and is taken over. A fresh one is waited for that long
 *   before the start refuses, so a container restarted after a crash starts.
 *
 * Plain Node, no import of the workspace: a test's second process imports it
 * on its own.
 */

import { randomUUID } from 'node:crypto';
import {
  closeSync,
  existsSync,
  linkSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
  writeSync,
} from 'node:fs';
import { hostname } from 'node:os';

/** How often a holder touches its lock. */
export const LOCK_REFRESH_MS = 10_000;

/** How long a lock from another host stays held without a touch. */
export const LOCK_STALE_MS = 60_000;

interface LockNote {
  readonly pid: number;
  readonly host: string;
  readonly since: string;
  readonly token: string;
}

export interface PgliteLock {
  readonly path: string;
  /** Let go: the file goes, if it is still this holder's. Safe to call twice. */
  release(): void;
}

export interface HoldPgliteLockOptions {
  /** What holds it, for the refusal another process gets: `the appliance`, `forget-me`. */
  readonly holder?: string;
  /** How long to wait for a fresh lock from another host before refusing. */
  readonly waitMs?: number;
  /** For tests: the clock and the pause between looks. */
  readonly now?: () => number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly refreshMs?: number;
  readonly staleMs?: number;
}

/** A lock another process holds: the start does not go on. */
export class PgliteLockHeld extends Error {
  readonly lockPath: string;
  constructor(message: string, lockPath: string) {
    super(message);
    this.name = 'PgliteLockHeld';
    this.lockPath = lockPath;
  }
}

/** The locks this process holds, by path, and the token each was written with. */
const heldHere = new Map<string, string>();
let exitHookInstalled = false;

function codeOf(err: unknown): string | undefined {
  return (err as { code?: string } | null)?.code;
}

function readNote(path: string): LockNote | 'gone' | 'unreadable' {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    if (codeOf(err) === 'ENOENT') return 'gone';
    throw err;
  }
  try {
    const note = JSON.parse(text) as Partial<LockNote>;
    if (typeof note.pid === 'number' && typeof note.host === 'string' && typeof note.token === 'string') {
      return { pid: note.pid, host: note.host, since: String(note.since ?? ''), token: note.token };
    }
  } catch {
    // Being written this instant, or left half-written by a crash: judged by its age below.
  }
  return 'unreadable';
}

/** Whether a process of this host runs under `pid`. A process we may not signal still runs. */
function runs(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return codeOf(err) === 'EPERM';
  }
}

function ageMs(path: string, now: number): number | null {
  try {
    return now - statSync(path).mtimeMs;
  } catch (err) {
    if (codeOf(err) === 'ENOENT') return null;
    throw err;
  }
}

/**
 * Moves a lock judged stale out of the way, if what it moved is still the lock judged. Two
 * processes can judge one crashed holder's lock at the same time: the first moves it aside and
 * makes its own, and the second's move would then take the first's lock instead. So the file
 * moved is read again. The note judged (by its token), or a note nobody can read that is still
 * older than `staleMs`, is removed. Anything else is put back, and the caller looks again: by a
 * hard link, which puts it back only while nothing is there; on a file system without links, by
 * a rename, unless a lock is there again. True when the stale lock is gone. Exported for its test.
 */
export function moveAsideIfStillStale(
  lockPath: string,
  judged: { readonly token: string | null },
  staleMs: number,
  now: number,
): boolean {
  const aside = `${lockPath}.stale-${randomUUID()}`;
  try {
    renameSync(lockPath, aside);
  } catch (err) {
    if (codeOf(err) === 'ENOENT') return false; // gone between the look and the move: look again
    throw err;
  }
  const moved = readNote(aside);
  if (moved === 'gone') return false;
  const age = ageMs(aside, now);
  const same =
    judged.token === null
      ? moved === 'unreadable' && age !== null && age > staleMs
      : typeof moved === 'object' && moved.token === judged.token;
  if (same) {
    rmSync(aside, { force: true });
    return true;
  }
  try {
    linkSync(aside, lockPath);
  } catch (err) {
    if (codeOf(err) !== 'EEXIST' && !existsSync(lockPath)) renameSync(aside, lockPath);
  }
  rmSync(aside, { force: true });
  return false;
}

function releaseAll(): void {
  for (const [path, token] of heldHere) {
    try {
      const note = readNote(path);
      if (typeof note === 'object' && note.token === token) rmSync(path, { force: true });
    } catch {
      // Exiting: a lock left behind is judged stale by the next holder.
    }
  }
  heldHere.clear();
}

/**
 * Hold the lock at `lockPath`, or refuse.
 *
 * Refuses at once when a process of this host that still runs holds it, or
 * when this process holds it already; waits up to `waitMs` for a fresh lock
 * from another host to go stale, then refuses. Takes over a stale one.
 */
export async function holdPgliteLock(lockPath: string, options: HoldPgliteLockOptions = {}): Promise<PgliteLock> {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const staleMs = options.staleMs ?? LOCK_STALE_MS;
  const refreshMs = options.refreshMs ?? LOCK_REFRESH_MS;
  const deadline = now() + (options.waitMs ?? staleMs + refreshMs);
  const holder = options.holder ?? 'this process';

  if (heldHere.has(lockPath)) {
    throw new PgliteLockHeld(
      `This process holds the database's lock already (${lockPath}): it opens the database once.`,
      lockPath,
    );
  }

  for (;;) {
    const token = randomUUID();
    let fd: number | undefined;
    try {
      fd = openSync(lockPath, 'wx');
    } catch (err) {
      if (codeOf(err) !== 'EEXIST') throw err;
    }
    if (fd !== undefined) {
      try {
        const note: LockNote = { pid: process.pid, host: hostname(), since: new Date(now()).toISOString(), token };
        writeSync(fd, `${JSON.stringify({ ...note, holder })}\n`);
      } finally {
        closeSync(fd);
      }
      return taken(lockPath, token, refreshMs);
    }

    const note = readNote(lockPath);
    if (note === 'gone') continue; // its holder let go between our two looks
    const age = ageMs(lockPath, now());
    if (age === null) continue;

    let verdict: 'stale' | 'held' | 'wait';
    if (note === 'unreadable') {
      verdict = age > staleMs ? 'stale' : 'wait';
    } else if (note.host === hostname()) {
      // A note with this process's own id was written by an earlier process that had it: a
      // container's appliance runs as the same pid after every restart.
      verdict = note.pid !== process.pid && runs(note.pid) ? 'held' : 'stale';
    } else {
      verdict = age > staleMs ? 'stale' : 'wait';
    }

    if (verdict === 'stale') {
      moveAsideIfStillStale(lockPath, { token: note === 'unreadable' ? null : note.token }, staleMs, now());
      continue;
    }

    const who =
      note === 'unreadable'
        ? 'another process'
        : `process ${note.pid} on ${note.host === hostname() ? 'this machine' : `"${note.host}"`}, since ${note.since}`;
    if (verdict === 'held' || now() >= deadline) {
      throw new PgliteLockHeld(
        `The database is open in ${who}: its lock is ${lockPath}. Two processes writing one PGlite ` +
          `database damage it, so ${holder} does not open it. Stop the other one first. If nothing ` +
          `else runs on this database, the lock is a crashed process's, and is taken over by itself ` +
          `once it is ${Math.round(staleMs / 1000)} s untouched.`,
        lockPath,
      );
    }
    await sleep(Math.min(2_000, Math.max(50, deadline - now())));
  }
}

function taken(lockPath: string, token: string, refreshMs: number): PgliteLock {
  heldHere.set(lockPath, token);
  if (!exitHookInstalled) {
    exitHookInstalled = true;
    process.once('exit', releaseAll);
  }
  const touch = setInterval(() => {
    try {
      const at = new Date();
      utimesSync(lockPath, at, at);
    } catch {
      // Gone or unreachable: the next look by another process decides; nothing to do here.
    }
  }, refreshMs);
  touch.unref();
  let released = false;
  return {
    path: lockPath,
    release() {
      if (released) return;
      released = true;
      clearInterval(touch);
      if (heldHere.get(lockPath) !== token) return;
      heldHere.delete(lockPath);
      const note = readNote(lockPath);
      if (typeof note === 'object' && note.token === token) rmSync(lockPath, { force: true });
    },
  };
}
