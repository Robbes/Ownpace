// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The staged appliance payload actually runs (workplan 0015 T3).
 *
 * `scripts/package-appliance.mjs` produces the directory a Windows installer
 * copies to `C:\Program Files\...`. The failure mode worth guarding against is
 * specific and nasty: **a payload that stages cleanly and then dies on the
 * user's machine.** Bundling changes how a module finds files — `import.meta.url`
 * moves, `require` disappears, package layouts collapse — so the things that
 * break are exactly the things a file listing cannot see. Three real ones were
 * found this way and each is asserted below:
 *
 * 1. `pg` is CommonJS, and bundled into ESM its `require('events')` became
 *    esbuild's `__require` helper, which throws on evaluation.
 * 2. PGlite finds its 24 MB of WASM with `new URL(..., import.meta.url)`, so
 *    bundling it points those lookups at the bundle and the database never boots.
 * 3. `runMigrations()` walks up from its own module URL to
 *    `packages/ledger/migrations`, a path that does not survive bundling.
 *
 * So this test stages a payload into a temp directory, starts it as a REAL
 * child process with the repository nowhere in its path, and talks HTTP to it.
 * Nothing here imports from the workspace: the point is the payload standing on
 * its own.
 *
 * It does not build the operating UI — `--ui` points at a stub — because that
 * is a Vite build and this test is about assembly and boot, not about the UI's
 * contents. The real invocation's UI check is asserted separately.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import { nodeRuntimeVersion, shaFor, verifySha256 } from './package-appliance.mjs';
import { spawn, spawnSync, execFileSync, type ChildProcess } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(REPO, 'scripts/package-appliance.mjs');

const TENANT = '00000000-0000-4000-8000-0000000000aa';
const MAPPING = '11111111-1111-4111-8111-1111111111aa';

/**
 * A mapping whose connectors point nowhere and whose schedule is 31 February —
 * a valid cron expression that never fires. The appliance needs a mapping to
 * exist; it must not need one that works.
 */
const MAPPING_JSON = JSON.stringify({
  tenantId: TENANT,
  mappingId: MAPPING,
  schedule: { cron: '0 5 31 2 *' },
  source: {
    type: 'imap-oauth2',
    host: '127.0.0.1',
    port: 1,
    user: 'nobody@invalid',
    auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
  },
  target: {
    type: 'jmap',
    baseUrl: 'http://127.0.0.1:1',
    user: 'nobody@invalid',
    auth: { kind: 'basic', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
  },
  domains: {},
});

let payload: string;
let stubUi: string;
let child: ChildProcess | undefined;
let base: string;
let log = '';

/**
 * Wait until the child has actually SAID something, not merely served a request.
 *
 * `waitForHealth` returns on the first 200, and the child's stdout arrives here
 * through a pipe on a later tick — so a line the appliance printed BEFORE it
 * started listening can still be unread when the health check succeeds. An
 * assertion made at that moment reads an empty log and fails while the
 * appliance did exactly the right thing.
 *
 * Seen on 2026-08-15 under heavy load: this file failed twice in a row on
 * `schema up to date`, then passed unchanged once the machine was quiet. A gate
 * that fails when the box is busy is one people learn to re-run, which is how a
 * real regression eventually gets waved through.
 */
async function waitForLog(needle: string, deadlineMs = 30_000): Promise<void> {
  const until = Date.now() + deadlineMs;
  while (!log.includes(needle)) {
    if (Date.now() > until) return; // Let the assertion report it, with the log.
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Wait for the child to answer, or for it to die and say why. */
async function waitForHealth(url: string, deadlineMs = 90_000): Promise<void> {
  const until = Date.now() + deadlineMs;
  for (;;) {
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`the appliance exited with ${child.exitCode}:\n${log}`);
    }
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Not listening yet.
    }
    if (Date.now() > until) throw new Error(`never became healthy:\n${log}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

/**
 * Where the child says it listens. It is started on port 0, so the system gives it a free one, and
 * nobody else can answer for it: on a fixed port, an appliance that an earlier run of this file had
 * left behind did, while this run's had stopped because the port was taken (2026-12-24).
 */
async function whereItListens(): Promise<string> {
  await waitForLog('[appliance] listening on', 90_000);
  const at = /\[appliance\] listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(log)?.[1];
  if (at === undefined) throw new Error(`the appliance never said where it listens:\n${log}`);
  return at;
}

/** Start `start.mjs` from INSIDE the payload, with no repository in sight. */
function launch(port: number): ChildProcess {
  const proc = spawn(process.execPath, ['start.mjs'], {
    cwd: payload,
    // A deliberately bare environment. `npm_*`, `NODE_PATH` and friends leak a
    // checkout's resolution into a child and would hide exactly the breakage
    // this test exists to catch.
    env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout?.on('data', (b) => (log += b));
  proc.stderr?.on('data', (b) => (log += b));
  return proc;
}

async function stop(proc: ChildProcess | undefined): Promise<number | null> {
  if (!proc || proc.exitCode !== null) return proc?.exitCode ?? null;
  const exited = new Promise<number | null>((r) => proc.once('exit', (code) => r(code)));
  proc.kill('SIGTERM');
  const timer = new Promise<null>((r) => setTimeout(() => r(null), 15_000));
  const code = await Promise.race([exited, timer]);
  if (code === null) proc.kill('SIGKILL');
  return code;
}

// One staged payload for the whole file: staging copies 24 MB of PGlite, and
// every assertion below is about the same artefact anyway.
beforeAll(() => {
  payload = mkdtempSync(join(tmpdir(), 'openmig-payload-'));
  stubUi = mkdtempSync(join(tmpdir(), 'openmig-stubui-'));
  writeFileSync(join(stubUi, 'index.html'), '<!doctype html><title>stub</title>');

  // stderr captured, not inherited: esbuild writes its size summary there, and
  // a failing execFileSync attaches what it captured to the thrown error anyway.
  execFileSync(process.execPath, [SCRIPT, '--out', payload, '--ui', stubUi], {
    cwd: REPO,
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  mkdirSync(join(payload, 'data/config'), { recursive: true });
  writeFileSync(join(payload, 'data/config/mapping.json'), MAPPING_JSON);
}, 180_000);

afterAll(async () => {
  await stop(child);
  for (const dir of [payload, stubUi]) if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('the staged payload', () => {
  it('contains everything the appliance needs and nothing it has to fetch', () => {
    for (const path of [
      'appliance.mjs',
      'start.mjs',
      'package.json',
      'migrations/0001_baseline.sql',
      'ui/index.html',
      // Whole, not bundled — its WASM is loaded relative to its own location.
      'node_modules/@electric-sql/pglite/package.json',
      // The carry-over of a PostgreSQL 18 database (0181): its program, the old engine under
      // its own name, and the dump tool, both whole for the same reason as PGlite.
      'carry-over.mjs',
      'node_modules/pglite-postgres18/package.json',
      'node_modules/@electric-sql/pglite-tools/package.json',
      // What ends the service (0085 T9): from the image and the zip, where an owner has no
      // checkout to run it from.
      'forget-me.mjs',
      // The operator scripts. Without these, Phase 3 of the Windows runbook
      // tells somebody to fetch four files out of a source checkout — on a
      // machine the product promises needs nothing installed.
      'scripts/install-task.ps1',
      'scripts/uninstall-task.ps1',
      'scripts/run-appliance.ps1',
      'scripts/collect-evidence.ps1',
    ]) {
      expect(existsSync(join(payload, path)), path).toBe(true);
    }
    // `type: module` has to be present or Node walks OUT of the payload looking
    // for a package.json and picks up whatever the installing machine has.
    expect(JSON.parse(readFileSync(join(payload, 'package.json'), 'utf-8'))).toEqual({
      type: 'module',
    });
  });

  it('asks no passwd database: os.userInfo() throws in the image, where uid 10001 has no line', () => {
    // The container runs this payload as uid 10001 on distroless since
    // 2026-11-06 (apps/selfhost/Dockerfile; workplan 0119 §3 item 12), whose
    // /etc/passwd has root, nobody and nonroot only. There `os.userInfo()`
    // throws ERR_SYSTEM_ERROR (uv_os_get_passwd ENOENT), measured on the
    // image. Nothing in the bundle or the launcher calls it today; the one
    // reader of the user's environment is `pg`'s pgpass, which reads $HOME,
    // and the image sets HOME. A dependency that starts calling it fails here
    // rather than at a self-hoster's start.
    for (const file of ['appliance.mjs', 'start.mjs', 'carry-over.mjs', 'forget-me.mjs']) {
      const text = readFileSync(join(payload, file), 'utf-8');
      expect(text.match(/\buserInfo\s*\(/g), `${file} calls os.userInfo()`).toBeNull();
    }
  });

  it('ships every .ps1 with its .cmd wrapper, in the same directory', () => {
    // The pairing is the whole mechanism, not tidiness. Stock Windows
    // PowerShell policy is Restricted and refuses a .ps1 outright; each .cmd
    // exists solely to invoke its sibling with -ExecutionPolicy Bypass, and it
    // resolves that sibling by `%~dp0`. A .ps1 shipped without its wrapper is
    // an operator staring at "running scripts is disabled on this system", and
    // a .cmd without its .ps1 fails naming a file that was never sent.
    const dir = join(payload, 'scripts');
    const names = readdirSync(dir);
    const ps1 = names.filter((n) => n.endsWith('.ps1')).map((n) => n.slice(0, -4));
    const cmd = names.filter((n) => n.endsWith('.cmd')).map((n) => n.slice(0, -4));

    expect(ps1.length, 'no scripts were staged at all').toBeGreaterThan(0);
    expect([...ps1].sort(), 'a .ps1 with no .cmd wrapper, or the reverse').toEqual(
      [...cmd].sort(),
    );
    // And they are the four an operator actually needs, named rather than
    // counted — a rename that silently drops one would pass a count.
    expect([...ps1].sort()).toEqual(
      ['collect-evidence', 'install-task', 'run-appliance', 'uninstall-task'],
    );
  });

  it('ships Windows scripts that are pure ASCII, or PowerShell 5.1 mis-parses them', () => {
    // A REAL PARSE FAILURE, on a real machine, 2026-08-09:
    //
    //   uninstall-task.ps1:70 The string is missing the terminator: ".
    //   uninstall-task.ps1:43 Missing closing '}' in statement block
    //
    // Neither line was wrong. Line 47 held `"no task named '$TaskName' - nothing
    // to remove"` with an EM DASH, and the file is UTF-8 with no BOM. Windows
    // PowerShell 5.1 reads a BOM-less file as Windows-1252, so the em dash's
    // three bytes (E2 80 94) become three CP1252 characters ending in 0x94 -
    // which is U+201D, a RIGHT DOUBLE QUOTATION MARK. PowerShell 5.1 accepts
    // smart quotes as string delimiters, so the string ended early and the
    // parse cascaded twenty lines down.
    //
    // install-task.ps1 has em dashes too and worked fine, because all of its
    // are in `#` comments where the mangling is harmless. That is what makes
    // this worth a test rather than a habit: the difference between a fatal
    // occurrence and a harmless one is invisible when you are writing the line.
    //
    // A BOM would also fix it. ASCII is better: it cannot be misread by ANY
    // encoding, on any machine, in any locale.
    const dir = join(payload, 'scripts');
    const offenders: string[] = [];
    for (const name of readdirSync(dir)) {
      const text = readFileSync(join(dir, name), 'utf-8');
      text.split('\n').forEach((line, i) => {
        // eslint-disable-next-line no-control-regex
        const bad = line.match(/[^\x00-\x7F]/g);
        if (bad) offenders.push(`${name}:${i + 1}: ${[...new Set(bad)].join(' ')}  ${line.trim().slice(0, 60)}`);
      });
    }
    expect(
      offenders,
      'these shipped Windows scripts contain non-ASCII. Windows PowerShell 5.1 reads a ' +
        'BOM-less file as Windows-1252 and an em dash can terminate a string early:\n' +
        offenders.join('\n'),
    ).toEqual([]);
  });

  it('leaves secrets.cmd writable by an administrator, since they must fill it in', () => {
    // 2026-08-09, on a real machine, from an ELEVATED shell:
    //
    //   Set-Content : Toegang tot het pad
    //   C:\ProgramData\OpenMigrate\config\secrets.cmd is geweigerd.
    //
    // install-task.ps1 creates that file, prints "put credentials there", and
    // then locked it with `/inheritance:r /grant:r "*S-1-5-32-544:R"` -- read.
    // So the documented next step could not be performed by anybody, including
    // the account that had just created the file, by hand or by script.
    //
    // Read-only for Administrators protected nothing in the first place: a local
    // administrator can take ownership and re-grant at will, so the ACL cost the
    // operator a working instruction and bought no security. What the ACL is
    // actually for is keeping every OTHER local user out of a file that holds
    // mail passwords, and `M` for Administrators leaves that intact.
    //
    // Asserted on the script text because an ACL cannot be exercised off
    // Windows. That makes this a weak test of a strong claim -- but the specific
    // regression it pins (the grant silently going back to :R) is the one that
    // actually happened, and it is invisible until somebody is standing at the
    // machine at one in the morning.
    const text = readFileSync(join(payload, 'scripts/install-task.ps1'), 'utf-8');
    const grant = /icacls \$secretsFile[\s\S]{0,200}?\$\{runAsSid\}:R"/.exec(text);
    expect(grant, 'the icacls grant on secrets.cmd is no longer recognisable').not.toBeNull();
    expect(
      grant![0],
      'Administrators must get M on secrets.cmd -- with :R the operator cannot write ' +
        'the credentials the script itself tells them to put there',
    ).toContain('${ADMINISTRATORS_SID}:M');
    // SYSTEM and the service account only ever `call` it.
    expect(grant![0]).toContain('${LOCAL_SYSTEM_SID}:R');
  });

  it('install and uninstall agree, byte for byte, on the Start Menu shortcut', () => {
    // install-task.ps1 writes it; uninstall-task.ps1 removes it. The failure
    // mode is not either script being wrong — it is the two DISAGREEING: a
    // rename on one side only leaves every uninstalled machine with a Start
    // Menu entry pointing at a UI nobody serves, which is the classic
    // uninstall leftover this pair exists to prevent. So the assertion is
    // that one literal appears in both, not that each looks right alone.
    const install = readFileSync(join(payload, 'scripts/install-task.ps1'), 'utf-8');
    const uninstall = readFileSync(join(payload, 'scripts/uninstall-task.ps1'), 'utf-8');
    const name = 'Ownpace.url';
    // The PRE-RENAME literal (ADR-0040) must survive in both scripts: install
    // deletes it so an upgrade-in-place does not leave two identical Start Menu
    // entries, and uninstall deletes it so a machine installed before the rename
    // is actually cleaned. A tidy-up that drops it would silently bring back the
    // leftover, on exactly the machines nobody is watching.
    const legacy = 'Open Migration Stack.url';
    const menu = 'Microsoft\\Windows\\Start Menu\\Programs';
    for (const [label, text] of [['install', install], ['uninstall', uninstall]] as const) {
      expect(text, `${label}-task.ps1 lost the shortcut name`).toContain(name);
      expect(text, `${label}-task.ps1 lost the pre-rename shortcut name`).toContain(legacy);
      expect(text, `${label}-task.ps1 lost the Start Menu path`).toContain(menu);
    }
  });

  it('asks before -IncludeData deletes, and deletes only the appliance data root it was named', () => {
    // An outside, read-only check of 2026-12-01 (RSK-01 F15). The script said
    // it asks first, and it did not: `SupportsShouldProcess` without a
    // `ConfirmImpact` is Medium, PowerShell asks only at High, so
    // `-IncludeData` ran `Remove-Item -Recurse -Force $DataRoot` straight
    // after three warnings. Through `-Path`, so wildcards in it were expanded,
    // and on whatever `-DataRoot` was typed, from an elevated prompt.
    //
    // Asserted on the text, as the secrets.cmd grant above is: CI has no
    // PowerShell, so this pins the three lines, not their effect on Windows.
    const text = readFileSync(join(payload, 'scripts/uninstall-task.ps1'), 'utf-8');
    const code = text
      .split('\n')
      .filter((l) => !l.trim().startsWith('#'))
      .join('\n');

    // 1. It asks: High is the level PowerShell's default $ConfirmPreference asks at.
    expect(code).toMatch(
      /\[CmdletBinding\(\s*SupportsShouldProcess\s*=\s*\$true\s*,\s*ConfirmImpact\s*=\s*'High'\s*\)\]/,
    );
    expect(code).toMatch(/\$PSCmdlet\.ShouldProcess\(/);

    // 2. Every removal names its path literally: no wildcard is ever expanded.
    const removals = code.match(/Remove-Item\b[^\n]*/g) ?? [];
    expect(removals.length, 'no Remove-Item found -- this check would be vacuous').toBeGreaterThan(0);
    for (const removal of removals) expect(removal).toMatch(/\s-LiteralPath\s/);

    // 3. A data root that is empty, or that does not hold the appliance's own
    //    folders (install-task.ps1 makes `pglite` and `config` in it), is
    //    refused -- and refused before the task or anything else is touched.
    expect(code).toMatch(/IsNullOrWhiteSpace\(\$DataRoot\)\)\s*\{\s*throw /);
    const check = code.indexOf("@('pglite', 'config')");
    expect(check, 'no check for the pglite and config folders').toBeGreaterThan(-1);
    const guard = code.slice(check, code.indexOf('throw ', check) + 'throw '.length);
    expect(guard).toMatch(/Test-Path -LiteralPath \(Join-Path \$\w+ \$\w+\) -PathType Container/);
    expect(check).toBeLessThan(code.indexOf('Get-ScheduledTask'));
    const deletion = code.search(/Remove-Item -LiteralPath \$\w+ -Recurse -Force/);
    expect(deletion, 'the data root is no longer deleted by its literal path').toBeGreaterThan(check);

    // And install-task.ps1 still makes the two folders this check asks for.
    const install = readFileSync(join(payload, 'scripts/install-task.ps1'), 'utf-8');
    expect(install).toContain("$pgliteDir = Join-Path $DataRoot 'pglite'");
    expect(install).toContain("$configDir = Join-Path $DataRoot 'config'");
  });

  it('ships the migration chain byte-identical to the container image', () => {
    // Same bytes means the squash-equivalence proof still covers the appliance.
    // A payload that shipped subtly different SQL would diverge silently.
    const staged = readFileSync(join(payload, 'migrations/0001_baseline.sql'));
    const source = readFileSync(join(REPO, 'packages/ledger/migrations/0001_baseline.sql'));
    expect(staged.equals(source)).toBe(true);
  });

  it('leaves PGlite external, because bundling breaks its WASM lookup', () => {
    const bundle = readFileSync(join(payload, 'appliance.mjs'), 'utf-8');
    expect(bundle).toMatch(/from\s*["']@electric-sql\/pglite["']/);
    // …and the contrib subpath too. esbuild's package externals cover subpaths;
    // if that ever changes, pgcrypto gets inlined and `gen_random_uuid()` stops
    // existing halfway through the baseline.
    expect(bundle).toMatch(/from\s*["']@electric-sql\/pglite\/contrib\/pgcrypto["']/);
  });

  it('defines a real `require`, or bundled CommonJS throws on evaluation', () => {
    // Without the banner: Error: Dynamic require of "events" is not supported,
    // from pg/lib/client.js, at import time — before any of our code runs.
    expect(readFileSync(join(payload, 'appliance.mjs'), 'utf-8')).toMatch(
      /createRequire[\s\S]{0,120}import\.meta\.url/,
    );
  });
});

describe('the staged payload, running', () => {
  it('boots from its own directory with no DATABASE_URL and no repository', async () => {
    child = launch(0);
    base = await whereItListens();
    await waitForHealth(`${base}/healthz`);
    await waitForLog('persistence: pglite');

    // It migrated ITSELF, from the staged SQL, through the bundled seam.
    expect(log).toContain('applying 0001_baseline.sql');
    expect(log).toContain('persistence: pglite');
  }, 180_000);

  it('answers the operating surface (ADR-0026)', async () => {
    for (const path of ['/status', '/deletions', '/moves', '/failures']) {
      const res = await fetch(`${base}${path}`);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('content-type'), path).toContain('application/json');
    }
    const root = await fetch(`${base}/`, { redirect: 'manual' });
    expect(root.status).toBe(302);
    expect(root.headers.get('location')).toBe('/ui/confirm');
  }, 30_000);

  it('serves the staged UI, so /ui is not a build instruction', async () => {
    const res = await fetch(`${base}/ui/confirm`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<!doctype html>');
  }, 30_000);

  it('stops on SIGTERM, because a service manager signals rather than asks', async () => {
    // PGlite's data directory is being written to. Without a signal handler the
    // process is killed mid-write, and the thing lost is the database.
    const code = await stop(child);
    expect(code).toBe(0);
  }, 30_000);

  it('comes back up on the same data directory, and does not re-migrate', async () => {
    child = launch(0);
    log = '';
    base = await whereItListens();
    await waitForHealth(`${base}/healthz`);
    await waitForLog('schema up to date');
    expect(log).toContain('schema up to date');
    expect(log).not.toContain('applying 0001_baseline.sql');

    const res = await fetch(`${base}/status`);
    expect(((await res.json()) as { mappings: unknown[] }).mappings).toHaveLength(1);
  }, 180_000);
});

describe('ending the service from the payload, as its owner does (0085 T9)', () => {
  /**
   * `forget-me.mjs` in the payload, with the bare environment `launch` starts the appliance with: it
   * has to find what the appliance keeps with nothing set, as the appliance did. No Google token is
   * in it, so Google is never asked.
   */
  function forgetMe(...args: string[]): { code: number | null; said: string } {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['forget-me.mjs', ...args], {
      cwd: payload,
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' },
      encoding: 'utf-8',
      timeout: 60_000,
    });
    return { code: status, said: `${stdout}\n${stderr}` };
  }

  it('is a program of its own, and nothing else in its bundle runs when it does', () => {
    // Every module of a bundle has the bundle's own URL, so one more that asks whether it is the
    // script Node was given would answer yes, and run beside it: the server's entry point does.
    const own = readFileSync(join(payload, 'forget-me.mjs'), 'utf-8');
    expect(own.match(/process\.argv\[1\]/g)).toHaveLength(1);
    // And the server is not a program that could end the service, whatever it is started with.
    expect(readFileSync(join(payload, 'appliance.mjs'), 'utf-8')).not.toContain('WITHOUT THE DATA');
  });

  it('refuses while the appliance runs, and says how to stop it', () => {
    // Started on this data by the case before, and still running.
    expect(child?.exitCode).toBeNull();
    const { code, said } = forgetMe('--dry-run');
    expect(code, said).toBe(1);
    expect(said).toContain('Nothing has been withdrawn.');
    expect(said).toContain('Stop it, and run forget-me again:');
    expect(said).not.toContain('Only you can remove these');
  }, 90_000);

  it('once it is stopped: a dry run, and Done, on the database and the files the appliance used', async () => {
    expect(await stop(child)).toBe(0);
    const dry = forgetMe('--dry-run');
    expect(dry.code, dry.said).toBe(0);
    expect(dry.said).toContain(`(${TENANT}), credentials kept in the database`);
    expect(dry.said).toContain('Dry run complete. Nothing was revoked.');

    const { code, said } = forgetMe();
    expect(code, said).toBe(0);
    // From the mapping file: what only its owner can remove.
    expect(said).toContain('Only you can remove these');
    expect(said).toContain('Done. You may now delete the data');
    // It withdraws, and deletes nothing: that is the owner's next step.
    expect(existsSync(join(payload, 'data/pglite/PG_VERSION'))).toBe(true);
    expect(existsSync(join(payload, 'data/pglite.lock'))).toBe(false);
  }, 180_000);

  it('after the data is deleted: WITHOUT THE DATA, and no database made where there was one', () => {
    rmSync(join(payload, 'data/pglite'), { recursive: true });
    const { code, said } = forgetMe();
    expect(code, said).toBe(2);
    expect(said).toContain(`There is no database in ${join(payload, 'data/pglite')}`);
    expect(said).toContain('WITHOUT THE DATA.');
    expect(said).not.toContain('You may now delete the data');
    expect(existsSync(join(payload, 'data/pglite'))).toBe(false);
  }, 90_000);
});

describe('a PostgreSQL 18 database, carried over by the payload at its first start (0181 T2)', () => {
  // Made as an older appliance made it: PGlite 0.5.17, from the payload's own copy of it, the
  // staged chain applied one transaction per file, as the runner applies it, and some items.
  const BUILD_18 = `
    import { readFileSync, readdirSync } from 'node:fs';
    import { join } from 'node:path';
    import { PGlite } from 'pglite-postgres18';
    import { pgcrypto } from 'pglite-postgres18/contrib/pgcrypto';
    const [dir, migrations] = process.argv.slice(1);
    const db = new PGlite(dir, { extensions: { pgcrypto } });
    await db.waitReady;
    await db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const f of readdirSync(migrations).filter((n) => n.endsWith('.sql')).sort()) {
      await db.exec('BEGIN');
      await db.exec(readFileSync(join(migrations, f), 'utf8'));
      await db.query('INSERT INTO schema_migrations (version) VALUES ($1)', [f]);
      await db.exec('COMMIT');
    }
    await db.exec("INSERT INTO tenant (id, name) VALUES ('11111111-1111-4111-8111-111111111111', 'selfhost')");
    await db.exec("INSERT INTO app_event (tenant_id, level, event, reference) SELECT '11111111-1111-4111-8111-111111111111', 'warn', 'selfhost.pass_failed', substr(md5(g::text), 1, 8) FROM generate_series(1, 250) g");
    await db.close();
    console.log('built');
  `;

  it('reads the old database with its own engine, carries it over, and serves on PostgreSQL 19', async () => {
    const root = mkdtempSync(join(tmpdir(), 'openmig-carry-'));
    const dir = join(root, 'pglite');
    try {
      execFileSync(process.execPath, ['--input-type=module', '-e', BUILD_18, dir, join(payload, 'migrations')], {
        cwd: payload,
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      expect(readFileSync(join(dir, 'PG_VERSION'), 'utf-8').trim()).toBe('18');

      log = '';
      const proc = spawn(process.execPath, ['start.mjs'], {
        cwd: payload,
        env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', PORT: '18437', SELFHOST_PGLITE_DIR: dir },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      proc.stdout?.on('data', (b) => (log += b));
      proc.stderr?.on('data', (b) => (log += b));
      child = proc;
      await waitForHealth('http://127.0.0.1:18437/healthz', 150_000);
      await waitForLog('schema up to date');
      expect(log).toMatch(/made by PostgreSQL 18; carrying it over to 19/);
      expect(log).toMatch(/carried over from PostgreSQL 18\.\d+ to 19\.\d+/);
      expect(log).toContain('schema up to date');
      expect(log).not.toContain('applying 0001_baseline.sql');
      expect(await stop(proc)).toBe(0);

      expect(readFileSync(join(dir, 'PG_VERSION'), 'utf-8').trim()).toBe('19');
      const kept = readdirSync(root).filter((n) => n.startsWith('pglite.postgresql-18-'));
      expect(kept).toHaveLength(1);
      expect(readFileSync(join(root, kept[0]!, 'PG_VERSION'), 'utf-8').trim()).toBe('18');
      // Let go at the clean stop: the next start, or forget-me, may open it.
      expect(existsSync(join(root, 'pglite.lock'))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 240_000);
});

describe('an unwritable data directory fails as an unwritable data directory', () => {
  /**
   * The failure an INSTALLED payload hits and the one in `dist/appliance` never
   * does. `start.mjs` defaults its database and config to inside the payload,
   * which is right when you run it from a build directory and wrong the moment
   * an installer puts it under `C:\Program Files\` or `/opt` — a service
   * account cannot write there.
   *
   * Without a preflight that arrives as a permissions error from inside PGlite,
   * naming a path the operator never chose, on an end user's machine, at first
   * start. The bug is the same either way; what these pin is that the MESSAGE
   * says which directory and which variable to set (hard rule 9).
   *
   * NEITHER CASE USES `chmod`. A `chmod 0500` directory is writable by root, and
   * CI, containers and plenty of developer machines run as root — such a test
   * would skip, or pass vacuously exactly where it is most needed. Both cases
   * below fail for every user on every platform, Administrator included.
   */

  /** Run the payload to completion (or kill it), and return what it said. */
  async function runPayload(env: Record<string, string>, ms = 25_000) {
    const proc = spawn(process.execPath, ['start.mjs'], {
      cwd: payload,
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    proc.stdout?.on('data', (b) => (out += b));
    proc.stderr?.on('data', (b) => (out += b));
    const exited = new Promise<number | null>((r) => proc.once('exit', (c) => r(c)));
    const timer = new Promise<null>((r) => setTimeout(() => r(null), ms));
    const code = await Promise.race([exited, timer]);
    if (code === null) {
      // Still running: it booted when it should have refused. Kill it, and let
      // the assertions report that rather than hanging the suite.
      proc.kill('SIGKILL');
      await exited;
    }
    return { code, out };
  }

  it('cannot even create the directory: names it, and the variable to set', async () => {
    // `mkdir` beneath a regular FILE is ENOTDIR for everyone, everywhere.
    const dir = mkdtempSync(join(tmpdir(), 'openmig-notdir-'));
    const blocker = join(dir, 'not-a-directory');
    writeFileSync(blocker, 'a file, where a directory would have to be');
    const wanted = join(blocker, 'pglite');
    try {
      const { code, out } = await runPayload({ PORT: '18435', SELFHOST_PGLITE_DIR: wanted });

      expect(code).not.toBe(0);
      // OUR formatting, not Node's. Asserting the bare path would pass on the
      // underlying ENOTDIR message alone, which quotes the path too — so the
      // test would survive deleting the path from the message we control.
      expect(out).toContain(`cannot write its database directory:\n  ${wanted}`);
      expect(out).toContain('SELFHOST_PGLITE_DIR');
      expect(out).toContain('OUT of the install directory');
      expect(out).not.toContain('listening on');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('can create it but not WRITE in it: still refuses, and does not serve', async () => {
    // The Program Files case, which the one above does not reach: the directory
    // exists and is creatable, and the write is what fails. Arranged by making
    // the probe's own name a DIRECTORY, so `writeFileSync` gets EISDIR — again,
    // for every user on every platform.
    //
    // This is the case that makes the write probe load-bearing. Reduce the
    // preflight to a bare `mkdir` and this test boots the appliance instead of
    // refusing; downgrade the throw to a warning and it does the same.
    const dir = mkdtempSync(join(tmpdir(), 'openmig-eisdir-'));
    mkdirSync(join(dir, '.ownpace-write-probe'));
    try {
      const { code, out } = await runPayload({ PORT: '18436', SELFHOST_PGLITE_DIR: dir });

      expect(code).not.toBe(0);
      expect(out).toContain(`cannot write its database directory:\n  ${dir}`);
      // The load-bearing half: it must not have started. A warning that let the
      // boot continue would leave the appliance serving from a directory it
      // cannot fully write, which is worse than refusing.
      expect(out).not.toContain('listening on');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('reads a link at the directory\'s name itself, and makes nothing through it before the start looks', async () => {
    // A link whose target is missing is what a carry-over's swap leaves between its two renames
    // (0181 §3.3). A `mkdir` through it fails, and the refusal sent the operator to another, empty
    // directory. Here it names a directory not made yet, a new install: the start makes it, and
    // serves.
    if (process.platform === 'win32') return; // a symlink needs rights there
    const dir = mkdtempSync(join(tmpdir(), 'openmig-link-'));
    const target = join(dir, 'big', 'pglite');
    mkdirSync(join(dir, 'big'));
    mkdirSync(join(dir, 'conf'));
    const link = join(dir, 'conf', 'pglite');
    symlinkSync(target, link);
    try {
      const { out } = await runPayload({ PORT: '18438', SELFHOST_PGLITE_DIR: link }, 40_000);
      expect(out).not.toContain('cannot write its database directory');
      expect(out).toContain('listening on');
      expect(readFileSync(join(target, 'PG_VERSION'), 'utf-8').trim()).toBe('19');
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('follows a relative link inside a linked directory where the kernel does, from where the link really is', async () => {
    // `home/ownpace` is a link to `mnt/data/ownpace`, and in it `pglite` is a link to `../db/pglite`:
    // the kernel reads that `..` from `mnt/data`. Read from the link's name it is `home/db/pglite`,
    // whose directory is not there: the write check refused, or, where it was, the start made an
    // empty database in it.
    if (process.platform === 'win32') return;
    const dir = mkdtempSync(join(tmpdir(), 'openmig-relink-'));
    const data = join(dir, 'mnt', 'data');
    mkdirSync(join(data, 'ownpace'), { recursive: true });
    mkdirSync(join(data, 'db'));
    mkdirSync(join(dir, 'home'));
    symlinkSync(join(data, 'ownpace'), join(dir, 'home', 'ownpace'));
    symlinkSync(join('..', 'db', 'pglite'), join(data, 'ownpace', 'pglite'));
    try {
      const { out } = await runPayload({ PORT: '18439', SELFHOST_PGLITE_DIR: join(dir, 'home', 'ownpace', 'pglite') }, 40_000);
      expect(out).not.toContain('cannot write its database directory');
      expect(out).toContain('listening on');
      expect(readFileSync(join(data, 'db', 'pglite', 'PG_VERSION'), 'utf-8').trim()).toBe('19');
      expect(existsSync(join(dir, 'home', 'db'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 90_000);
});

describe('a config directory it may only read (workplan 0010, 2026-12-19)', () => {
  /**
   * The appliance reads its mapping files there and writes none. The self-host
   * compose file mounts the host's `deploy/selfhost/config/` at `/data/config`
   * read-only, and until 2026-12-19 this launcher wrote a probe file there
   * first and stopped when it could not: an appliance set up as the quickstart
   * says would never have started. Below, the probe's own name is a DIRECTORY,
   * so a write there fails for every user, root included (see above for why
   * not `chmod`), as a read-only mount does.
   * scripts/a-mapping-the-appliance-never-saw.unit.test.ts holds the mount.
   */

  /** Start the payload and stop it once it listens, exits, or `ms` runs out; return what it said. */
  async function startOnce(env: Record<string, string>, ms = 40_000) {
    const proc = spawn(process.execPath, ['start.mjs'], {
      cwd: payload,
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    const listening = new Promise<'listening'>((r) => {
      const said = (b: Buffer) => {
        out += b;
        if (out.includes('listening on')) r('listening');
      };
      proc.stdout?.on('data', said);
      proc.stderr?.on('data', said);
    });
    const exited = new Promise<number | null>((r) => proc.once('exit', (c) => r(c)));
    const timer = new Promise<null>((r) => setTimeout(() => r(null), ms));
    const first = await Promise.race([listening, exited, timer]);
    const code = first === 'listening' || first === null ? await stop(proc) : first;
    return { code, out };
  }

  it('starts on a config directory it cannot write, and loads the mapping in it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'openmig-roconfig-'));
    const config = join(dir, 'config');
    mkdirSync(join(config, '.ownpace-write-probe'), { recursive: true });
    writeFileSync(join(config, 'mapping.json'), MAPPING_JSON);
    try {
      const { out } = await startOnce({ PORT: '18440', SELFHOST_PGLITE_DIR: join(dir, 'pglite'), CONFIG_DIR: config });
      expect(out).not.toContain('cannot write its config directory');
      expect(out).toContain(`loaded 1 mapping(s) from ${config}`);
      expect(out).toContain('listening on');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('cannot read it: names it, and the variable to set, and does not serve', async () => {
    // A directory beneath a regular FILE: ENOTDIR for everyone, everywhere.
    const dir = mkdtempSync(join(tmpdir(), 'openmig-noconfig-'));
    writeFileSync(join(dir, 'not-a-directory'), 'a file, where the config directory would have to be');
    const wanted = join(dir, 'not-a-directory', 'config');
    try {
      const { code, out } = await startOnce({ PORT: '18441', SELFHOST_PGLITE_DIR: join(dir, 'pglite'), CONFIG_DIR: wanted }, 25_000);
      expect(code).not.toBe(0);
      expect(out).toContain(`cannot read its config directory:\n  ${wanted}`);
      expect(out).toContain('CONFIG_DIR');
      expect(out).not.toContain('listening on');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('the Postgres path survived bundling too', () => {
  /**
   * The payload supports both backends — an operator who already runs Postgres
   * points `DATABASE_URL` at it (hard rule 5), and the container image ships
   * this same payload with `SELFHOST_PERSISTENCE=postgres`. So `pg` is bundled,
   * and `pg` is the library whose CommonJS `require('events')` became esbuild's
   * throwing `__require` in the first place.
   *
   * There is no Postgres here to connect to, and that is fine: what has to be
   * proved is that the bundled driver LOADS and gets far enough to attempt a
   * connection. A module-level failure and a refused connection look nothing
   * alike, and only one of them means the bundle is broken.
   */
  it('loads the bundled pg driver and fails on the network, not on the module', async () => {
    const probe = join(payload, 'pg-probe.mjs');
    writeFileSync(
      probe,
      `import { start } from './appliance.mjs';\n` +
        `try {\n` +
        `  await start({ persistence: 'postgres',\n` +
        `    databaseUrl: 'postgresql://u:p@127.0.0.1:1/nope',\n` +
        `    configDir: ${JSON.stringify(join(payload, 'data/config'))},\n` +
        `    migrationsDir: ${JSON.stringify(join(payload, 'migrations'))},\n` +
        `    port: 0, host: '127.0.0.1' });\n` +
        `  console.log('UNEXPECTED_SUCCESS');\n` +
        `} catch (err) { console.log('ERR:' + (err && err.message)); }\n`,
    );

    let out: string;
    try {
      out = execFileSync(process.execPath, [probe], {
        cwd: payload,
        env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      out = String((err as { stdout?: string }).stdout ?? '') + String(err);
    }

    // A refused connection to 127.0.0.1:1 is the CORRECT outcome.
    expect(out).toMatch(/ECONNREFUSED|ECONNRESET|connect|timeout/i);
    // And the specific way bundling breaks this must not appear.
    expect(out).not.toMatch(/Dynamic require|Cannot find module|is not a function/i);
  }, 120_000);
});

describe('the payload says which build it is', () => {
  /**
   * Two copies of the appliance on one machine are indistinguishable by eye —
   * an installed one under `C:\Program Files\` and a test one in a download
   * folder — and until 2026-08-07 nothing in the startup log said which build
   * was running. `loaded 0 mapping(s)` is about DATA, not about code. That cost
   * an owner a confused half-hour re-testing a CSS fix against a payload copied
   * before the fix existed, and it will happen again the moment there is an
   * installed copy AND a test copy, which is every machine from here on.
   */
  it('stamps a version and commit into start.mjs', () => {
    const start = readFileSync(join(payload, 'start.mjs'), 'utf-8');
    // The placeholder must be SUBSTITUTED, not shipped.
    expect(start).not.toContain('__BUILD_IDENTITY__');
    expect(start).toMatch(/const BUILD = \{"version":"[^"]+","commit":"[^"]+"\}/);
  });

  it('prints it as the FIRST line, before anything can fail', async () => {
    // Ordering is the point. A build stamp printed after the database opens is
    // absent from exactly the logs where it is most needed — the ones where
    // startup failed and somebody is asking which build produced them.
    const { out } = await (async () => {
      const proc = spawn(process.execPath, ['start.mjs'], {
        cwd: payload,
        env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', PORT: '18437' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let text = '';
      proc.stdout?.on('data', (b) => (text += b));
      await new Promise<void>((r) => {
        const done = setTimeout(r, 20_000);
        const check = setInterval(() => {
          if (text.includes('listening on')) {
            clearTimeout(done);
            clearInterval(check);
            r();
          }
        }, 200);
      });
      proc.kill('SIGTERM');
      return { out: text };
    })();

    expect(out.split('\n')[0]).toMatch(/^\[appliance\] build \S+ \(\S+\)$/);
  }, 60_000);
});

describe('importing the script does not run it', () => {
  /**
   * This file imports `shaFor`, `verifySha256` and `nodeRuntimeVersion` from
   * the packaging script. Until 2026-08-06 the script called `main()` at
   * module scope, so that import STAGED A WHOLE PAYLOAD as a side effect — and
   * in CI, where `apps/web/dist-selfhost` is not built, it threw before a
   * single test ran.
   *
   * It passed locally because a developer who has just built the UI cannot see
   * the difference. That is as close to the definition of "works on my machine"
   * as it gets, and it merged red because I ran only the linter before pushing.
   *
   * Asserted in a CHILD PROCESS rather than by importing here: this file has
   * already imported the module by the time any test runs, so an in-process
   * check would pass no matter what the script does at import time.
   */
  it('imports cleanly, staging nothing', async () => {
    const url = pathToFileURL(join(REPO, 'scripts', 'package-appliance.mjs')).href;
    const proc = spawn(
      process.execPath,
      ['--input-type=module', '-e', `await import(${JSON.stringify(url)}); console.log('OK')`],
      { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let out = '';
    proc.stdout?.on('data', (b) => (out += b));
    proc.stderr?.on('data', (b) => (out += b));
    const code = await new Promise<number | null>((r) => proc.once('exit', (c) => r(c)));

    expect(out).toContain('OK');
    expect(code).toBe(0);
    // The tell that `main()` ran: it announces itself before doing any work.
    expect(out, 'importing the module staged a payload').not.toContain('Staging the appliance');
  }, 60_000);
});

describe('the UI build is wired to actually compile Tailwind', () => {
  /**
   * The appliance shipped with UNCOMPILED CSS, in both editions, until
   * 2026-08-06 — found the first time anyone opened the UI in a browser rather
   * than asserting a status code against it.
   *
   * `src/index.css` carried Tailwind v3's `@tailwind base/components/utilities`
   * triple while Tailwind v4 was installed, with NO PostCSS config and NO Vite
   * plugin to process either. Vite copied the file through verbatim, the
   * browser ignored the at-rules, and every screen rendered with no utilities
   * at all — 3 KB of `:root { --background: … }` and nothing else.
   *
   * Nothing caught it because nothing looked. The packaging test asserted
   * `/ui/confirm` returns `<!doctype html>`; the e2e UI smoke asserts the
   * screens boot. Both are true of a completely unstyled page.
   *
   * These assert the WIRING rather than the output, because this suite stages
   * a stub UI on purpose. Three things had to be true and none of them were;
   * each is pinned here.
   *
   * The parenthetical that used to end that sentence — "a Vite build per unit
   * run would be minutes" — was measured on 2026-08-07 and is **8.6 seconds**,
   * `tsc` included. It was the only reason the SYMPTOM still had no test while
   * three named causes did, and the class of causes is open: Tailwind v4
   * detects its own content, so an upgrade that stops finding `src/**` emits a
   * valid, tiny, useless stylesheet with every assertion below still true.
   * `scripts/ui-build-output.unit.test.ts` now builds the real UI and looks at
   * what comes out.
   */
  const web = join(REPO, 'apps', 'web');

  it('uses the v4 entry, not the v3 directives that nothing processes', () => {
    const css = readFileSync(join(web, 'src', 'index.css'), 'utf-8');
    expect(css).toContain('@import "tailwindcss"');
    // Anchored to a real directive — start of line, ending in a semicolon.
    // A loose /@tailwind \w+/ also matches this file's own comment explaining
    // what was removed, which is how the first version of this test failed.
    expect(css, 'v3 directives are back; v4 does not understand them').not.toMatch(
      /^\s*@tailwind\s+(base|components|utilities)\s*;/m,
    );
  });

  it('runs Tailwind as a Vite plugin, or nothing processes the entry at all', () => {
    const config = readFileSync(join(web, 'vite.config.ts'), 'utf-8');
    expect(config).toContain('@tailwindcss/vite');
    expect(config, 'the plugin is imported but never added to plugins[]').toMatch(
      /plugins:\s*\[[^\]]*tailwindcss\(\)/,
    );
  });

  it('declares the plugin, so a clean install still builds styles', () => {
    const pkg = JSON.parse(readFileSync(join(web, 'package.json'), 'utf-8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect({ ...pkg.dependencies, ...pkg.devDependencies }).toHaveProperty(
      '@tailwindcss/vite',
    );
  });

  it('defines the design tokens in CSS, since the JS config never did', () => {
    // `border-border`, `bg-background` and friends are shadcn-style tokens the
    // components are written against. `tailwind.config.js` described a numeric
    // primary/success/warning palette that a search of every .tsx and .css in
    // the app finds ZERO uses of — so the config was not merely unprocessed, it
    // described a palette nobody wrote against. With the build fixed, an
    // undefined token now FAILS the build rather than being dropped silently,
    // which is how the missing ones were found.
    const css = readFileSync(join(web, 'src', 'index.css'), 'utf-8');
    expect(css).toContain('@theme');
    for (const token of ['--color-background', '--color-border', '--color-muted-foreground']) {
      expect(css, `${token} is not mapped, so its utilities will not resolve`).toContain(token);
    }
  });
});

describe('the shipped Windows payload carries its own Node', () => {
  /**
   * Owner decision, 2026-08-06: the payload ships a Node runtime.
   *
   * 0015's requirement is that an end user never touches a terminal, and an
   * installer that must also detect, prompt for or side-install Node is a
   * terminal-shaped problem wearing a dialog box. The owner uninstalled Node
   * from the target laptop to make the point, which is the right test of the
   * requirement.
   *
   * The DOWNLOAD is not exercised here — it is ~93 MB and CI should not pay for
   * it on every push. What is exercised is the half that can be wrong quietly:
   * checksum selection and mismatch handling. We would be shipping somebody
   * else's binary to customers, and an unverified download is a supply-chain
   * hole with a progress bar. Where the sum comes from (committed, and the one
   * the release's signed list gives, never a list from the host that serves
   * the binary) is `a-runtime-only-its-own-host-vouched-for`'s, since
   * 2026-11-01.
   */
  const SHASUMS = [
    'aa'.repeat(32) + '  node-v24.19.0-linux-x64.tar.gz',
    'bb'.repeat(32) + '  win-x64/node.exe',
    'cc'.repeat(32) + '  win-arm64/node.exe',
  ].join('\n');

  it('picks the checksum for the exact file, not one that merely looks similar', () => {
    expect(shaFor(SHASUMS, 'win-x64/node.exe')).toBe('bb'.repeat(32));
    expect(shaFor(SHASUMS, 'win-arm64/node.exe')).toBe('cc'.repeat(32));
  });

  it('returns null for a file the release does not list, rather than guessing', () => {
    // The caller turns this into a refusal. A helper that fell back to "no
    // checksum, then" would stage an unverified runtime and say nothing.
    expect(shaFor(SHASUMS, 'win-x64/node.pdb')).toBeNull();
    expect(shaFor('', 'win-x64/node.exe')).toBeNull();
  });

  it('THROWS on a checksum mismatch, and names both hashes', () => {
    const bytes = Buffer.from('not the runtime you were promised');
    let err: Error | undefined;
    try {
      verifySha256(bytes, 'dd'.repeat(32), 'v24.19.0 win-x64/node.exe');
    } catch (e) {
      err = e as Error;
    }
    expect(err).toBeDefined();
    expect(err!.message).toContain('Checksum mismatch');
    expect(err!.message).toContain('dd'.repeat(32));
    expect(err!.message).toContain(createHash('sha256').update(bytes).digest('hex'));
    // A mismatch is a stop. If this ever becomes a warning, the payload ships
    // whatever arrived over the wire.
    expect(err!.message).toContain('never a warning');
  });

  it('accepts bytes that match', () => {
    const bytes = Buffer.from('the real thing');
    const sha = createHash('sha256').update(bytes).digest('hex');
    expect(() => verifySha256(bytes, sha, 'test')).not.toThrow();
  });

  it("ships the self-host image's Node, read from its FROM line", () => {
    // Until 2026-10-21 the payload's version was a constant nobody moved: the
    // images went from 24.20.0 to 24.22.0 through Dependabot while node.exe
    // stayed on 24.19.0, so a Node security release would reach the containers
    // and never the zip attached to every release. Now apps/selfhost/Dockerfile
    // is the one place the version lives, and this proves the packager reads
    // THAT line — without naming a version here, so Dependabot's next bump
    // stays green.
    const dockerfile = readFileSync(join(REPO, 'apps/selfhost/Dockerfile'), 'utf-8');
    const version = nodeRuntimeVersion(dockerfile);
    expect(version).toMatch(/^v\d+\.\d+\.\d+$/);
    // Any variant: the version is what the packager reads, and the Debian
    // release under it (`-trixie-slim` since 2026-10-25) is another guard's.
    expect(dockerfile).toMatch(new RegExp(`^FROM node:${version.slice(1).replaceAll('.', '\\.')}-\\S+@sha256:[0-9a-f]{64}\\s`, 'm'));
  });

  it('refuses a Dockerfile that names no exact Node version, rather than guessing one', () => {
    // A floating tag would let the payload's runtime change between two builds
    // of the same commit; no FROM line at all means the file is not the one we
    // think. Either way the --with-node build stops.
    for (const text of ['FROM node:24-slim AS base\n', 'FROM debian:bookworm-slim\n', '']) {
      expect(() => nodeRuntimeVersion(text)).toThrow(/FROM node:<x\.y\.z>/);
    }
  });

  it('does NOT ship a runtime unless asked, so a dev build stays small', () => {
    // The default payload is built in beforeAll. 93 MB is the price of a
    // shipped Windows installer, not of `pnpm package:appliance` on Linux.
    expect(existsSync(join(payload, 'node.exe'))).toBe(false);
  });
});

describe('staging refuses to produce a broken payload', () => {
  it('fails loudly when the operating UI has not been built', () => {
    // Not a warning. A payload without the UI installs fine and then serves the
    // user a page telling them to run a build command on a checkout they do not
    // have — the error belongs at packaging time, on a machine that can fix it.
    const out = mkdtempSync(join(tmpdir(), 'openmig-payload-nogui-'));
    try {
      expect(() =>
        execFileSync(process.execPath, [SCRIPT, '--out', out, '--ui', join(out, 'nope')], {
          cwd: REPO,
          stdio: ['ignore', 'ignore', 'pipe'],
        }),
      ).toThrow(/operating UI is not built/);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 120_000);
});
