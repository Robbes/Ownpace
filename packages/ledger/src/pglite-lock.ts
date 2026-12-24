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
 * names its holder (process id, host, since when, and on Linux the machine's
 * boot, the process id namespace and when the process started), and its
 * holder touches it every `LOCK_REFRESH_MS` from a thread of its own, so that
 * a long statement on the main thread does not stop the touches. A holder
 * that died is told from one that runs:
 *
 * - a lock left before this machine last started has no holder: on Linux, its
 *   boot id is another, and once it stays untouched it is taken over, also when
 *   its last touch lies after now (a clock set back at the start); elsewhere, it
 *   was last touched before the start;
 * - on this host, in the same process id namespace, by asking whether the
 *   process it names still runs. On Linux, whether that process started when
 *   the holder did: if so, it is the holder, and holds the lock however long
 *   its touches stop (paused by SIGSTOP or Ctrl+Z, a debugger, a frozen
 *   virtual machine); if not, it took the id since. Elsewhere by its age:
 *   Windows hands a process id to the next process soon, and a lock left by
 *   `Stop-Process -Force` or a reboot can name a process that runs and is not
 *   its holder, so one untouched for `LOCK_STALE_MS` is not held either, and
 *   one untouched for two refreshes is waited for rather than refused;
 * - from another host, or another container that shares this hostname, whose
 *   processes this one cannot see, by its age alone. A fresh one is waited
 *   for that long before the start refuses, so a container restarted after a
 *   crash starts: it is another process id namespace each time.
 *
 * A lock is taken over by its age only once it stays untouched for two more
 * refreshes on this process's own clock. The age is the wall clock's, which a
 * resume from suspend or a clock set forward moves at once; a holder's touches
 * keep its own clock, and the next comes within a refresh.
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
  readlinkSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
  writeSync,
} from 'node:fs';
import { hostname, uptime } from 'node:os';
import { Worker } from 'node:worker_threads';

/** How often a holder touches its lock. */
export const LOCK_REFRESH_MS = 10_000;

/** How long a lock stays held without a touch. */
export const LOCK_STALE_MS = 60_000;

/**
 * How much longer than this machine has run a lock must be untouched to be from before its start:
 * the uptime comes in whole seconds on some systems.
 */
const BOOT_SLACK_MS = 5_000;

interface LockNote {
  readonly pid: number;
  readonly host: string;
  readonly since: string;
  readonly token: string;
  /** Linux's boot id: another one means the machine has started again since. */
  readonly boot?: string;
  /** The process id namespace (Linux): two containers can share a hostname and a pid. */
  readonly pidns?: string;
  /** When the holder started, in clock ticks after the machine's start (Linux): ids are reused. */
  readonly start?: string;
}

/** What a look at a lock decides. */
type Verdict = 'stale' | 'stale-if-quiet' | 'held' | 'holder-runs' | 'wait';

/** This machine's boot id, where the system has one (Linux, and its containers). */
function bootId(): string | undefined {
  try {
    return readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim() || undefined;
  } catch {
    return undefined;
  }
}

/** This process's id namespace, where the system has them (Linux). */
function pidNamespace(): string | undefined {
  try {
    return readlinkSync('/proc/self/ns/pid');
  } catch {
    return undefined;
  }
}

/**
 * A process's state and start time, from Linux's `/proc/<pid>/stat` (fields 3 and 22). Its name,
 * field 2, may hold spaces and brackets, so the fields are counted from the last `)`. None where
 * the system has no such file, or no such process.
 */
function processStat(pid: number | 'self'): { readonly pid: number; readonly state: string; readonly start: string } | undefined {
  try {
    const text = readFileSync(`/proc/${pid}/stat`, 'utf8');
    const close = text.lastIndexOf(')');
    if (close < 0) return undefined;
    const fields = text.slice(close + 1).trim().split(/\s+/);
    const state = fields[0];
    const start = fields[19];
    if (state === undefined || start === undefined || !/^\d+$/.test(start)) return undefined;
    return { pid: Number.parseInt(text, 10), state, start };
  } catch {
    return undefined;
  }
}

/**
 * When this process started, where `/proc` is this process's own: one of another process id
 * namespace would name another process under this id.
 */
function ownStart(): string | undefined {
  const self = processStat('self');
  return self !== undefined && self.pid === process.pid ? self.start : undefined;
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
  /**
   * The pause between two looks at a lock that is there: a timer, unless the
   * caller brings its own. `forget-me` does: it says that it waits, before the
   * first one, since the wait can take over a minute.
   */
  readonly sleep?: (ms: number) => Promise<void>;
  /** For tests: the clock, how often a held lock is touched, and how old one is when it counts as left. */
  readonly now?: () => number;
  readonly refreshMs?: number;
  readonly staleMs?: number;
  /** For tests: this process's id namespace as it reads it, or undefined where it cannot. */
  readonly pidNamespace?: () => string | undefined;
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
      return {
        pid: note.pid,
        host: note.host,
        since: String(note.since ?? ''),
        token: note.token,
        ...(typeof note.boot === 'string' ? { boot: note.boot } : {}),
        ...(typeof note.pidns === 'string' ? { pidns: note.pidns } : {}),
        ...(typeof note.start === 'string' ? { start: note.start } : {}),
      };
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

/**
 * Whether a note of this host has a holder. A holder touches its lock every `refreshMs` from a
 * thread of its own, so a lock untouched for two of them has none, or one in trouble.
 *
 * - Another start of this machine, by its boot id: no holder on this kernel is from then. A fresh
 *   touch is waited for: another kernel with this hostname, a virtual machine say, whose process
 *   ids mean nothing here. One further from now either way (left before the start, or touched
 *   after now by a clock set back at the start) is taken over once it stays untouched: that other
 *   kernel's clock may be well off this one's.
 * - From another process id namespace, or naming one where this process cannot read its own: its
 *   age decides.
 * - Otherwise the process it names. One that does not run held nothing. On Linux, one that runs is
 *   the holder if it started when the holder did, whatever the lock's age; if it started at
 *   another time it took the id since.
 * - Elsewhere, its age: one untouched since before this machine's start, or for `staleMs`, has no
 *   holder, and the process under its id took the id since; one untouched for two refreshes is
 *   waited for. Its age decides that, not its `since`: a clock set forward after a holder took its
 *   lock makes a live holder's `since` look older than the start, while its touches stay current.
 *   Taken over by age, a lock is first seen to stay untouched (`stale-if-quiet`).
 */
function judgeOnThisHost(
  note: LockNote,
  age: number,
  staleMs: number,
  refreshMs: number,
  ns: string | undefined,
): Verdict {
  const fresh = age <= 2 * refreshMs;
  const boot = bootId();
  const comparableBoot = note.boot !== undefined && boot !== undefined;
  // Fresh either side of now: a file's time has a finer grain than this clock's milliseconds, and
  // another kernel's clock may run a little ahead. Further either way, it is watched first: another
  // kernel that shares the directory, its clock well off this one's, touches it still.
  if (comparableBoot && note.boot !== boot) return Math.abs(age) <= 2 * refreshMs ? 'wait' : 'stale-if-quiet';
  // A note that names a namespace this process is not in, or cannot read its own beside: the
  // process under its id here, or none, says nothing of its holder.
  if (note.pidns !== undefined && note.pidns !== ns) return age > staleMs ? 'stale-if-quiet' : 'wait';
  // A note with this process's own id was written by an earlier process that had it.
  if (note.pid === process.pid || !runs(note.pid)) return 'stale';
  if (note.start !== undefined && comparableBoot && ns !== undefined && note.pidns === ns && ownStart() !== undefined) {
    const theirs = processStat(note.pid);
    if (theirs !== undefined) {
      if (theirs.state === 'Z' || theirs.state === 'X') return 'stale'; // ended, not yet reaped
      return theirs.start === note.start ? 'holder-runs' : 'stale';
    }
  }
  if (age > staleMs) return 'stale-if-quiet';
  if (!comparableBoot && !fresh && age > uptime() * 1000 + BOOT_SLACK_MS) return 'stale-if-quiet';
  return fresh ? 'held' : 'wait';
}

/**
 * Whether the lock stays untouched for `ms` on this process's own clock. Node's timers run on the
 * monotonic clock, which neither a clock set forward nor, on Linux, a suspend moves; a holder that
 * runs touches its lock within a refresh of either.
 */
async function staysUntouched(path: string, ms: number, sleep: (ms: number) => Promise<void>): Promise<boolean> {
  const before = mtimeMsOf(path);
  if (before === null) return false;
  await sleep(ms);
  return mtimeMsOf(path) === before;
}

function mtimeMsOf(path: string): number | null {
  try {
    return statSync(path).mtimeMs;
  } catch (err) {
    if (codeOf(err) === 'ENOENT') return null;
    throw err;
  }
}

function ageMs(path: string, now: number): number | null {
  const mtimeMs = mtimeMsOf(path);
  return mtimeMs === null ? null : now - mtimeMs;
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
        const boot = bootId();
        const pidns = (options.pidNamespace ?? pidNamespace)();
        const start = ownStart();
        const note: LockNote = {
          pid: process.pid,
          host: hostname(),
          since: new Date(now()).toISOString(),
          token,
          ...(boot !== undefined ? { boot } : {}),
          ...(pidns !== undefined ? { pidns } : {}),
          ...(start !== undefined ? { start } : {}),
        };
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

    let verdict: Verdict;
    if (note === 'unreadable') {
      verdict = age > staleMs ? 'stale-if-quiet' : 'wait';
    } else if (note.host === hostname()) {
      verdict = judgeOnThisHost(note, age, staleMs, refreshMs, (options.pidNamespace ?? pidNamespace)());
    } else {
      verdict = age > staleMs ? 'stale-if-quiet' : 'wait';
    }

    if (verdict === 'stale-if-quiet') {
      // Old by the wall clock: taken over only if it stays untouched for two refreshes more. One
      // touched meanwhile has a holder, back from a pause, or whose clock is behind this one's:
      // looked at again until the start has waited as long as it waits.
      if (await staysUntouched(lockPath, 2 * refreshMs, sleep)) verdict = 'stale';
      else if (now() < deadline) continue;
      else verdict = 'wait';
    }
    if (verdict === 'stale') {
      moveAsideIfStillStale(lockPath, { token: note === 'unreadable' ? null : note.token }, staleMs, now());
      continue;
    }

    const who =
      note === 'unreadable'
        ? 'another process'
        : `process ${note.pid} on ${note.host === hostname() ? 'this machine' : `"${note.host}"`}, since ${note.since}`;
    if (verdict === 'held' || verdict === 'holder-runs' || now() >= deadline) {
      const after =
        verdict === 'holder-runs'
          ? `That process is the one that took the lock, and still runs, paused or not, so its lock is ` +
            `not taken over; delete ${lockPath} only if it no longer uses this database.`
          : `If nothing else runs on this database, the lock was left by a process that was stopped ` +
            `hard: it is taken over by itself once it is about ` +
            `${Math.round((staleMs + 2 * refreshMs) / 1000)} s untouched, or delete ${lockPath}.`;
      throw new PgliteLockHeld(
        `The database is open in ${who}: its lock is ${lockPath}. Two processes writing one PGlite ` +
          `database damage it, so ${holder} does not open it. Stop the other one first. ${after}`,
        lockPath,
      );
    }
    await sleep(Math.min(2_000, Math.max(50, deadline - now())));
  }
}

/** Touches the lock while it is still this holder's (its token). */
function touchIfOurs(path: string, token: string): void {
  try {
    if (JSON.parse(readFileSync(path, 'utf8')).token !== token) return;
    const at = new Date();
    utimesSync(path, at, at);
  } catch {
    // Gone or unreachable: the next look by another process decides.
  }
}

/**
 * The holder's touches, on a thread of its own: PGlite's WebAssembly keeps the main thread for as
 * long as one statement runs, and a minute of that would let another process take a lock that is
 * held. The same as `touchIfOurs`, which takes over on the main thread if the thread cannot start.
 */
const TOUCHER = `
const { workerData } = require('node:worker_threads');
const { readFileSync, utimesSync } = require('node:fs');
setInterval(() => {
  try {
    if (JSON.parse(readFileSync(workerData.path, 'utf8')).token !== workerData.token) return;
    const at = new Date();
    utimesSync(workerData.path, at, at);
  } catch {
    // Gone or unreachable: the next look by another process decides.
  }
}, workerData.refreshMs);
`;

function taken(lockPath: string, token: string, refreshMs: number): PgliteLock {
  heldHere.set(lockPath, token);
  if (!exitHookInstalled) {
    exitHookInstalled = true;
    process.once('exit', releaseAll);
  }
  const toucher = new Worker(TOUCHER, { eval: true, workerData: { path: lockPath, token, refreshMs } });
  toucher.unref();
  let released = false;
  let onMainThread: ReturnType<typeof setInterval> | undefined;
  // A thread that fails, or ends while the lock is held, hands the touches to the main thread.
  const fallBack = (): void => {
    if (released || onMainThread !== undefined) return;
    onMainThread = setInterval(() => touchIfOurs(lockPath, token), refreshMs);
    onMainThread.unref();
  };
  toucher.once('error', fallBack);
  toucher.once('exit', fallBack);
  return {
    path: lockPath,
    release() {
      if (released) return;
      released = true;
      void toucher.terminate();
      if (onMainThread !== undefined) clearInterval(onMainThread);
      if (heldHere.get(lockPath) !== token) return;
      heldHere.delete(lockPath);
      const note = readNote(lockPath);
      if (typeof note === 'object' && note.token === token) rmSync(lockPath, { force: true });
    },
  };
}
