// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PGLITE DATABASE TWO PROCESSES NEVER OPEN AT ONCE (workplan 0181 §3.2 step 1).
 *
 * PGlite lets a second process open a directory another holds open, without a
 * word, and both then write to it (T1, 0181 §4.1); its `postmaster.pid` cannot
 * tell an open directory from a crashed one. So the appliance holds a lock of
 * its own (`pglite-lock.ts`), and these are its answers: a second opener is
 * refused while the first runs, a crashed holder's lock is taken over, and a
 * lock from another host is judged by its age.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readlinkSync, rmSync, statSync, utimesSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { hostname, tmpdir, uptime } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { holdPgliteLock, moveAsideIfStillStale, PgliteLockHeld } from './pglite-lock.ts';

const LOCK_MODULE = fileURLToPath(new URL('./pglite-lock.ts', import.meta.url));

const dirs: string[] = [];
const children: ChildProcess[] = [];
afterEach(() => {
  for (const c of children.splice(0)) if (c.exitCode === null) c.kill('SIGKILL');
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function lockPath(): string {
  const d = mkdtempSync(join(tmpdir(), 'pglite-lock-'));
  dirs.push(d);
  return join(d, 'pglite.lock');
}

/** This machine's boot id and this process's id namespace, where the system has them (Linux). */
function thisBootAndNamespace(): { boot?: string; pidns?: string } {
  const read = (f: () => string): string | undefined => {
    try {
      return f();
    } catch {
      return undefined;
    }
  };
  const boot = read(() => readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim());
  const pidns = read(() => readlinkSync('/proc/self/ns/pid'));
  return { ...(boot ? { boot } : {}), ...(pidns ? { pidns } : {}) };
}

/** A second process that takes the lock with the same module, says so, and keeps it until killed. */
async function anotherProcessHolds(path: string, refreshMs?: number): Promise<ChildProcess> {
  const code =
    `const { holdPgliteLock } = await import(${JSON.stringify(LOCK_MODULE)});` +
    `await holdPgliteLock(${JSON.stringify(path)}, { holder: 'the other appliance'${refreshMs ? `, refreshMs: ${refreshMs}` : ''} });` +
    `console.log('held'); setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
  children.push(child);
  await new Promise<void>((resolve, reject) => {
    child.stdout!.on('data', (b: Buffer) => {
      if (b.toString().includes('held')) resolve();
    });
    child.on('exit', (c) => reject(new Error(`the other process ended with ${c} before it held the lock`)));
  });
  return child;
}

describe('the appliance\'s lock on its PGlite database', () => {
  it('is taken, let go, and taken again', async () => {
    const path = lockPath();
    const first = await holdPgliteLock(path);
    expect(existsSync(path)).toBe(true);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({ pid: process.pid, host: hostname() });
    first.release();
    expect(existsSync(path)).toBe(false);
    const again = await holdPgliteLock(path);
    again.release();
  });

  it('refuses a second opener in the same process', async () => {
    const path = lockPath();
    const first = await holdPgliteLock(path);
    try {
      await expect(holdPgliteLock(path)).rejects.toThrow(/holds the database's lock already/);
    } finally {
      first.release();
    }
  });

  it('refuses while another process that runs holds it, and takes it over once that process is gone', async () => {
    const path = lockPath();
    const other = await anotherProcessHolds(path);
    const refused = await holdPgliteLock(path, { holder: 'the appliance' }).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(PgliteLockHeld);
    expect(String((refused as Error).message)).toMatch(new RegExp(`process ${other.pid} on this machine`));
    expect(String((refused as Error).message)).toMatch(/Stop the other one first/);

    // A crash: the other process is killed, its lock stays behind, and names a process gone.
    other.kill('SIGKILL');
    await new Promise((r) => other.once('exit', r));
    expect(existsSync(path)).toBe(true);
    const taken = await holdPgliteLock(path);
    expect(JSON.parse(readFileSync(path, 'utf8')).pid).toBe(process.pid);
    taken.release();
  });

  it('takes over a lock an earlier process with this process\'s id left, as a restarted container finds it', async () => {
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: process.pid, host: hostname(), since: '2026-12-01T00:00:00.000Z', token: 'earlier' }));
    const taken = await holdPgliteLock(path);
    expect(JSON.parse(readFileSync(path, 'utf8')).token).not.toBe('earlier');
    taken.release();
  });

  it('waits for a fresh lock from another host, then refuses', async () => {
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: 1, host: 'another-host.invalid', since: '2026-12-01T00:00:00.000Z', token: 't' }));
    const started = Date.now();
    await expect(holdPgliteLock(path, { waitMs: 300, staleMs: 60_000 })).rejects.toThrow(/"another-host.invalid"/);
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
  });

  it('takes over a lock from another host nobody touched for longer than it may stay', async () => {
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: 1, host: 'another-host.invalid', since: '2026-12-01T00:00:00.000Z', token: 't' }));
    const old = new Date(Date.now() - 5 * 60_000);
    utimesSync(path, old, old);
    const taken = await holdPgliteLock(path, { waitMs: 0, refreshMs: 50 });
    expect(JSON.parse(readFileSync(path, 'utf8')).host).toBe(hostname());
    taken.release();
  });

  it('puts back a lock that another process took over between the look and the move', () => {
    // Two starts find one crashed holder's lock: the first moves it aside and writes its own, and
    // the second, which judged the crashed one too, would move the first's away. It must not.
    const path = lockPath();
    const old = new Date(Date.now() - 5 * 60_000);
    const theirs = { pid: process.ppid, host: hostname(), since: '2026-12-01T00:00:00.000Z', token: 'theirs' };
    writeFileSync(path, JSON.stringify(theirs));
    expect(moveAsideIfStillStale(path, { token: 'crashed' }, 60_000, Date.now())).toBe(false);
    expect(JSON.parse(readFileSync(path, 'utf8')).token).toBe('theirs');

    // The one judged, still there: moved aside and gone.
    writeFileSync(path, JSON.stringify({ ...theirs, token: 'crashed' }));
    expect(moveAsideIfStillStale(path, { token: 'crashed' }, 60_000, Date.now())).toBe(true);
    expect(existsSync(path)).toBe(false);

    // A note nobody could read, judged by its age: a fresh one in its place, still empty because
    // its writer has not written yet, is put back; an old one goes.
    writeFileSync(path, '');
    expect(moveAsideIfStillStale(path, { token: null }, 60_000, Date.now())).toBe(false);
    expect(existsSync(path)).toBe(true);
    utimesSync(path, old, old);
    expect(moveAsideIfStillStale(path, { token: null }, 60_000, Date.now())).toBe(true);
    expect(existsSync(path)).toBe(false);

    // Gone between the look and the move: nothing to move, look again.
    expect(moveAsideIfStillStale(path, { token: 'crashed' }, 60_000, Date.now())).toBe(false);
  });

  it('takes over a lock on this machine whose process id another, live process has since, once it is older than it may stay', async () => {
    // Windows stops the task with Stop-Process -Force and a reboot skips every exit hook, so the
    // lock stays; and Windows hands its process id to the next process soon. The note is of this
    // boot and this namespace, written minutes ago, and names no start time, as on Windows and
    // macOS: its age decides, confirmed on this process's own clock.
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'quiet', ...thisBootAndNamespace() }));
    const old = new Date(Date.now() - 5_000);
    utimesSync(path, old, old);
    const taken = await holdPgliteLock(path, { waitMs: 0, staleMs: 1_000, refreshMs: 50 });
    expect(JSON.parse(readFileSync(path, 'utf8')).pid).toBe(process.pid);
    taken.release();
  });

  it('takes over at once a lock whose process id a process started at another time has (Linux)', async () => {
    if (!existsSync('/proc/self/stat')) return; // no start times here: the age decides, above
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'reused', start: '1', ...thisBootAndNamespace() }));
    const started = Date.now();
    const taken = await holdPgliteLock(path, { waitMs: 0 });
    expect(Date.now() - started).toBeLessThan(1_000);
    taken.release();
  });

  it('keeps a lock whose holder is paused, however long it is untouched (Linux)', async () => {
    // Stopped (SIGSTOP, Ctrl+Z, a debugger), its process is still the one that took the lock, as
    // its start time says: never taken over by age.
    if (!existsSync('/proc/self/stat')) return;
    const path = lockPath();
    const other = await anotherProcessHolds(path, 50);
    other.kill('SIGSTOP');
    try {
      const old = new Date(Date.now() - 3_600_000);
      utimesSync(path, old, old);
      await expect(holdPgliteLock(path, { staleMs: 1_000, refreshMs: 50, waitMs: 300 })).rejects.toThrow(PgliteLockHeld);
      expect(JSON.parse(readFileSync(path, 'utf8')).pid).toBe(other.pid);
    } finally {
      other.kill('SIGCONT');
      other.kill('SIGKILL');
    }
  });

  it('does not take over by age a lock its holder touches again, as after a resume or a clock set forward', async () => {
    // The holder's touches run on its own clock, the judging on the wall clock: a lock that looks
    // an hour old is confirmed quiet for two refreshes before it is taken.
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'resumed', ...thisBootAndNamespace() }));
    const old = new Date(Date.now() - 3_600_000);
    utimesSync(path, old, old);
    const touching = setInterval(() => {
      const at = new Date();
      utimesSync(path, at, at);
    }, 30);
    try {
      await expect(holdPgliteLock(path, { staleMs: 1_000, refreshMs: 50, waitMs: 300 })).rejects.toThrow(PgliteLockHeld);
      expect(JSON.parse(readFileSync(path, 'utf8')).token).toBe('resumed');
    } finally {
      clearInterval(touching);
    }
  });

  it('refuses by its deadline a lock touched all along by a holder whose clock is behind this one\'s', async () => {
    // Every look finds it old by this clock, and every watch sees it touched: it is held, and the
    // start refuses once it has waited as long as it waits, rather than looking for ever.
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: 1, host: 'another-host.invalid', since: '2026-12-01T00:00:00.000Z', token: 'behind' }));
    const behind = (): void => {
      const at = new Date(Date.now() - 3_600_000);
      utimesSync(path, at, at);
    };
    behind();
    const touching = setInterval(behind, 30);
    try {
      const started = Date.now();
      await expect(holdPgliteLock(path, { staleMs: 1_000, refreshMs: 50, waitMs: 300 })).rejects.toThrow(PgliteLockHeld);
      expect(Date.now() - started).toBeLessThan(2_000);
      expect(JSON.parse(readFileSync(path, 'utf8')).token).toBe('behind');
    } finally {
      clearInterval(touching);
    }
  }, 10_000);

  it('waits for a lock from another boot touched a moment after now by this clock, as a fresh one (Linux)', async () => {
    // A file's time has a finer grain than Date.now(), and another kernel's clock may run a little
    // ahead: a touch a moment after now is a fresh touch, not one from before a clock set back.
    if (thisBootAndNamespace().boot === undefined) return;
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'just-now', boot: '00000000-0000-4000-8000-000000000000' }));
    const soon = new Date(Date.now() + 500);
    utimesSync(path, soon, soon);
    await expect(holdPgliteLock(path, { waitMs: 300 })).rejects.toThrow(PgliteLockHeld);
    expect(JSON.parse(readFileSync(path, 'utf8')).token).toBe('just-now');
  });

  it('keeps a live lock from another boot whose clock runs well ahead of this one (Linux)', async () => {
    // Another kernel that shares the directory under this hostname, its clock half a minute ahead:
    // its touches go on, so its lock is held, however far its time is from this clock's.
    if (thisBootAndNamespace().boot === undefined) return;
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'ahead-and-alive', boot: '00000000-0000-4000-8000-000000000000' }));
    const ahead = (): void => {
      const at = new Date(Date.now() + 30_000);
      utimesSync(path, at, at);
    };
    ahead();
    const touching = setInterval(ahead, 30);
    try {
      await expect(holdPgliteLock(path, { refreshMs: 50, waitMs: 300 })).rejects.toThrow(PgliteLockHeld);
      expect(JSON.parse(readFileSync(path, 'utf8')).token).toBe('ahead-and-alive');
    } finally {
      clearInterval(touching);
    }
  });

  it('judges by its age a lock that names a process id namespace this process cannot read (Linux)', async () => {
    // Its holder may be in another container: the process under its id here, or none, says
    // nothing of it. Where this process's own namespace cannot be read, no id is compared.
    if (!existsSync('/proc/self/stat')) return;
    const path = lockPath();
    const ours = thisBootAndNamespace();
    writeFileSync(path, JSON.stringify({ pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'unseen', start: '1', ...ours }));
    await expect(holdPgliteLock(path, { waitMs: 0, pidNamespace: () => undefined })).rejects.toThrow(PgliteLockHeld);
    writeFileSync(path, JSON.stringify({ pid: 4_194_000, host: hostname(), since: new Date().toISOString(), token: 'unseen', ...ours }));
    await expect(holdPgliteLock(path, { waitMs: 0, pidNamespace: () => undefined })).rejects.toThrow(PgliteLockHeld);
    expect(JSON.parse(readFileSync(path, 'utf8')).token).toBe('unseen');
  });

  it('takes over a lock from another boot whose last touch lies well in the future, once it stays untouched (Linux)', async () => {
    // A clock set back at the start makes a lock from before it look touched just now, or later.
    if (thisBootAndNamespace().boot === undefined) return;
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'ahead', boot: '00000000-0000-4000-8000-000000000000' }));
    const later = new Date(Date.now() + 3_600_000);
    utimesSync(path, later, later);
    const taken = await holdPgliteLock(path, { waitMs: 0, refreshMs: 50 });
    expect(JSON.parse(readFileSync(path, 'utf8')).token).not.toBe('ahead');
    taken.release();
  });

  it('takes over a lock left before this machine last started, whatever runs under its id now, once it stays untouched', async () => {
    const path = lockPath();
    const beforeBoot = new Date(Date.now() - uptime() * 1000 - 3_600_000);
    // A note of the release before, which wrote no boot id: the lock's age against the uptime decides.
    writeFileSync(path, JSON.stringify({ pid: process.ppid, host: hostname(), since: beforeBoot.toISOString(), token: 'last-boot' }));
    utimesSync(path, beforeBoot, beforeBoot);
    const started = Date.now();
    const taken = await holdPgliteLock(path, { waitMs: 0, staleMs: 86_400_000 * 365, refreshMs: 50 });
    expect(Date.now() - started).toBeLessThan(1_000);
    taken.release();
  });

  it('takes over a lock from an earlier start of this machine by its boot id once it stays untouched, and waits for a fresh one', async () => {
    const ours = (() => {
      try {
        return readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
      } catch {
        return null;
      }
    })();
    if (ours === null) return; // no boot id here (Windows, macOS): the age against the uptime decides, above
    const path = lockPath();
    const note = { pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'other-boot', boot: '00000000-0000-4000-8000-000000000000' };
    // Fresh: another kernel with this hostname may hold it (a virtual machine), so it is waited for.
    writeFileSync(path, JSON.stringify(note));
    const started = Date.now();
    await expect(holdPgliteLock(path, { waitMs: 300 })).rejects.toThrow(PgliteLockHeld);
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
    // Untouched for longer than two refreshes: from before this start, taken once it stays so.
    const old = new Date(Date.now() - 30_000);
    utimesSync(path, old, old);
    const taken = await holdPgliteLock(path, { waitMs: 0, staleMs: 86_400_000 * 365, refreshMs: 50 });
    taken.release();
  });

  it('waits for a lock on this machine whose process runs but has not touched it for two refreshes, then refuses', async () => {
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'quiet' }));
    const quiet = new Date(Date.now() - 30_000);
    utimesSync(path, quiet, quiet);
    const started = Date.now();
    await expect(holdPgliteLock(path, { waitMs: 300 })).rejects.toThrow(/or delete /);
    expect(Date.now() - started, 'waited for, not refused at once').toBeGreaterThanOrEqual(250);
  });

  it('judges a lock from another container with this hostname by its age, not by a process id it cannot see', async () => {
    const ours = (() => {
      try {
        return readlinkSync('/proc/self/ns/pid');
      } catch {
        return null;
      }
    })();
    if (ours === null) return; // no process id namespaces here (Windows, macOS): nothing to tell apart
    const path = lockPath();
    writeFileSync(path, JSON.stringify({ pid: process.pid, host: hostname(), since: new Date().toISOString(), token: 'twin', pidns: 'pid:[1]' }));
    const started = Date.now();
    await expect(holdPgliteLock(path, { waitMs: 300 })).rejects.toThrow(PgliteLockHeld);
    expect(Date.now() - started, 'a fresh lock from another namespace is waited for, not taken').toBeGreaterThanOrEqual(250);
    const old = new Date(Date.now() - 5 * 60_000);
    utimesSync(path, old, old);
    const taken = await holdPgliteLock(path, { waitMs: 0, refreshMs: 50 });
    taken.release();
  });

  it('says the lock may be deleted when nothing else runs on the database', async () => {
    const path = lockPath();
    const other = await anotherProcessHolds(path);
    const refused = (await holdPgliteLock(path).catch((e: unknown) => e)) as Error;
    expect(refused.message).toMatch(new RegExp(`delete ${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    other.kill('SIGKILL');
  });

  it('keeps touching its lock while its own thread is busy with a long statement', async () => {
    const path = lockPath();
    const taken = await holdPgliteLock(path, { refreshMs: 50 });
    const old = new Date(Date.now() - 3_600_000);
    utimesSync(path, old, old);
    // The main thread busy for 600 ms, as PGlite's WebAssembly keeps it during one statement.
    const until = Date.now() + 600;
    while (Date.now() < until) {
      // busy
    }
    expect(Date.now() - statSync(path).mtimeMs, 'touched from a thread of its own').toBeLessThan(2_000);
    taken.release();
  });

  it('leaves a lock alone that is not its own any more when it lets go', async () => {
    const path = lockPath();
    const taken = await holdPgliteLock(path);
    // Taken over meanwhile by someone who judged it stale: letting go must not remove theirs.
    writeFileSync(path, JSON.stringify({ pid: 1, host: 'another-host.invalid', since: '2026-12-01T00:00:00.000Z', token: 'theirs' }));
    taken.release();
    expect(JSON.parse(readFileSync(path, 'utf8')).token).toBe('theirs');
  });
});
