// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The one startup failure we have a hint for.
 *
 * The first PGlite e2e dispatch died with
 * `EACCES: permission denied, mkdir '/data/state/pglite'` — a message that
 * names the syscall and the path and still does not say what to do, because
 * the cause is outside the container: Docker seeds a fresh named volume with
 * the ownership of the image directory it covers, so a volume created by an
 * image that never made `/data/state` comes up owned by root while the
 * appliance runs as uid 10001. The Dockerfile now creates it; this covers the
 * deployments already carrying a volume from an older image.
 *
 * The words are tested as a pure function: the test process here is often root,
 * for whom permission bits do not apply, so a "reproduction" inside it would
 * quietly assert nothing. The last case makes the real failures, in an
 * appliance started as a process of its own, as uid 10001 where this one is
 * root.
 *
 * ADVICE THAT DELETED DATA (2026-12-24). Until then the hint's first advice was
 * to recreate the volume with `docker compose down -v`. It did not say that
 * this deletes the appliance's database, the record of everything it copied;
 * it named no compose file, so it found none, or somebody else's; and it gave
 * the same advice for a config folder the appliance may not read, which no
 * volume has anything to do with. Giving the volume to uid 10001 keeps what is
 * in it, so that is the only advice now.
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { startupHint } from './index.ts';

const REPO = fileURLToPath(new URL('../../..', import.meta.url));

/** The error Node throws where a path is not this process's to use. */
const denied = (syscall: string, path: string): Error =>
  Object.assign(new Error(`EACCES: permission denied, ${syscall} '${path}'`), { code: 'EACCES', syscall, path });

/** The volume `compose.yml` mounts at /data/state, by the name Docker gives it. */
function stateVolume(): string {
  const compose = readFileSync(join(REPO, 'deploy/selfhost/compose.yml'), 'utf8');
  const project = /^name: (\S+)$/m.exec(compose)?.[1];
  const volume = /^ +- (\w+):\/data\/state$/m.exec(compose)?.[1];
  expect([project, volume], 'the project and its state volume, in compose.yml').not.toContain(undefined);
  return `${project}_${volume}`;
}

const givesTheVolume = (): string => `docker run --rm -v ${stateVolume()}:/data alpine chown -R 10001:10001 /data`;

describe('startupHint', () => {
  it('explains an EACCES on the state volume in terms an operator can act on', () => {
    const hint = startupHint(
      Object.assign(new Error("EACCES: permission denied, mkdir '/data/state/pglite'"), {
        code: 'EACCES',
        path: '/data/state/pglite',
      }),
    );
    expect(hint).toContain('/data/state/pglite');
    // The two things that make it actionable rather than merely descriptive:
    // who we are, and what to do about it.
    expect(hint).toContain('10001');
    expect(hint).toContain(givesTheVolume());
  });

  it('never advises to remove the volume, and says what that would delete', () => {
    const hint = startupHint(denied('open', '/data/state/pglite.lock'))!;
    expect(hint).toContain('which keeps what is in it');
    expect(hint).not.toMatch(/recreate/i);
    // The one place it says `down -v`, and the words around it.
    expect(hint.match(/down -v/g)).toHaveLength(1);
    expect(hint).toContain('Do not remove the volume for this: `down -v` deletes the appliance\'s database');
  });

  it('of a config folder it may not read, speaks of that folder, and of no volume', () => {
    for (const [syscall, path] of [
      ['scandir', '/data/config'],
      ['open', '/data/config/address-changes.json'],
    ] as const) {
      const hint = startupHint(denied(syscall, path), '/data/config')!;
      expect(hint).toContain(`cannot read ${path}`);
      expect(hint).toContain('deploy/selfhost/config/');
      expect(hint).toContain('chmod 755');
      expect(hint).toContain('chmod 644');
      expect(hint).not.toMatch(/cannot write|volume|chown|down -v/);
    }
    // A name that only begins like it is not in it.
    expect(startupHint(denied('mkdir', '/data/configured'), '/data/config')).toContain('cannot write to /data/configured');
  });

  it('says nothing about errors it does not recognise', () => {
    // A hint for every error is a hint for none, and a confident wrong guess
    // next to a real stack trace is worse than silence.
    expect(startupHint(new Error('DATABASE_URL is required'))).toBeUndefined();
    expect(startupHint(Object.assign(new Error('nope'), { code: 'ENOENT', path: '/x' }))).toBeUndefined();
    // EACCES without a path: nothing useful to say, so say nothing.
    expect(startupHint(Object.assign(new Error('nope'), { code: 'EACCES' }))).toBeUndefined();
    expect(startupHint(undefined)).toBeUndefined();
    expect(startupHint(null)).toBeUndefined();
  });

  // Windows has neither these permission bits nor a uid to give up.
  it.skipIf(process.platform === 'win32')('is what the appliance prints when it meets either for real', () => {
    const root = mkdtempSync(join(tmpdir(), 'ownpace-hint-'));
    try {
      const folder = (name: string, mode: number): string => {
        const dir = join(root, name);
        mkdirSync(dir);
        chmodSync(dir, mode);
        return dir;
      };
      chmodSync(root, 0o755);
      const mayNotWrite = folder('state', 0o555);
      const mayWrite = folder('open', 0o777);
      const mayRead = folder('config', 0o755);
      const mayNotRead = folder('closed', 0o000);
      const starts = (state: string, config: string): string => {
        const run = spawnSync(process.execPath, [join(REPO, 'apps/selfhost/src/index.ts')], {
          cwd: REPO,
          env: {
            PATH: process.env.PATH,
            SELFHOST_PERSISTENCE: 'pglite',
            SELFHOST_PGLITE_DIR: join(state, 'pglite'),
            CONFIG_DIR: config,
            PORT: '0',
          },
          ...(process.getuid?.() === 0 ? { uid: 10001, gid: 10001 } : {}),
          encoding: 'utf8',
          timeout: 110_000,
        });
        expect(run.status, run.stderr).toBe(1);
        return run.stderr;
      };

      const volume = starts(mayNotWrite, mayRead);
      expect(volume).toContain('EACCES'); // the error itself is printed too, always
      expect(volume).toContain(givesTheVolume());

      const config = starts(mayWrite, mayNotRead);
      expect(config).toContain('EACCES');
      expect(config).toContain(`[selfhost] The appliance cannot read ${mayNotRead}.`);
      expect(config).not.toMatch(/chown|down -v/);
    } finally {
      // Opened again first: root removes a folder it has closed, and an
      // ordinary user, as CI's is, may not even look into it.
      for (const name of readdirSync(root)) chmodSync(join(root, name), 0o755);
      rmSync(root, { recursive: true, force: true });
    }
  }, 240_000);
});
