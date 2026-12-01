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
import { mkdtempSync, rmSync, utimesSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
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

/** A second process that takes the lock with the same module, says so, and keeps it until killed. */
async function anotherProcessHolds(path: string): Promise<ChildProcess> {
  const code =
    `const { holdPgliteLock } = await import(${JSON.stringify(LOCK_MODULE)});` +
    `await holdPgliteLock(${JSON.stringify(path)}, { holder: 'the other appliance' });` +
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
    const taken = await holdPgliteLock(path, { waitMs: 0 });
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

  it('leaves a lock alone that is not its own any more when it lets go', async () => {
    const path = lockPath();
    const taken = await holdPgliteLock(path);
    // Taken over meanwhile by someone who judged it stale: letting go must not remove theirs.
    writeFileSync(path, JSON.stringify({ pid: 1, host: 'another-host.invalid', since: '2026-12-01T00:00:00.000Z', token: 'theirs' }));
    taken.release();
    expect(JSON.parse(readFileSync(path, 'utf8')).token).toBe('theirs');
  });
});
