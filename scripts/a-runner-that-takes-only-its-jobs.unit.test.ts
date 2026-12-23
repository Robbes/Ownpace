// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A RUNNER THAT TAKES ONLY ITS JOBS (0006 §AF, question 12; the owner,
 * 2026-12-22: "A, B: yes.").
 *
 * The self-hosted runner holds the Docker socket of the machine live runs on.
 * The workflows' own guard (`a-merge-that-ran-beside-the-socket.unit.test.ts`)
 * keeps pull requests off it, but a branch that ADDS a workflow naming the
 * runner would run on the machine at its push, before any test in the
 * repository had read it. `deploy/runner/job-started.sh` is the runner's own
 * list, run by the runner before every job (installed by
 * `deploy/runner/install-job-hook.sh`), and what is not on it runs no step.
 *
 * What this holds:
 *
 *  1. The list and the workflows agree, both ways: every job whose `runs-on`
 *     or matrix can name the self-hosted runner is on it, under its own file,
 *     and nothing else is. A job moved to the runner without a line here
 *     would be refused there; a line left behind would let a job through
 *     that no longer exists.
 *  2. Every event on the list is one its workflow is started by, and the
 *     E2E lanes that run against live take `main` only.
 *  3. The hook itself, run as the runner runs it: the jobs on the list pass,
 *     and a new workflow, a push from a branch, a job the list does not name,
 *     another repository, a name it cannot read and a job with no names at
 *     all are refused, each in a line that names the workflow and nothing of
 *     the machine.
 *  4. The installer, on a runner directory made for the test: it installs,
 *     `--check` says OK, a hook that differs is STALE, and `--remove` leaves
 *     the `.env` as it found it but for the line. Where the runner runs as a
 *     service, `--check` also says whether the running service took the
 *     hook: one started before the hook was put in place is NOT IN USE, a
 *     start it cannot read is UNKNOWN, and a service that is not running is
 *     no problem, since it takes the hook when it starts. Live's
 *     `deploy-check.sh afternoon` runs it.
 */

import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, appendFileSync, rmSync, existsSync, statSync, mkdirSync, chmodSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOK = join(ROOT, 'deploy/runner/job-started.sh');
const INSTALLER = join(ROOT, 'deploy/runner/install-job-hook.sh');
const WORKFLOWS = join(ROOT, '.github/workflows');

interface Allowed {
  readonly file: string;
  readonly events: readonly string[];
  readonly refs: 'main' | 'any';
  readonly jobs: readonly string[];
}

/** The hook's ALLOWED block, as the hook reads it. */
function allowedList(): Allowed[] {
  const text = readFileSync(HOOK, 'utf8');
  const block = /^ALLOWED='\n([\s\S]*?)\n'$/m.exec(text);
  if (!block) throw new Error('job-started.sh has no ALLOWED block');
  return block[1]!
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => {
      const [file, events, refs, jobs] = l.split('|');
      if (!file || !events || (refs !== 'main' && refs !== 'any') || !jobs) throw new Error(`unreadable line: ${l}`);
      return { file, events: events.split(','), refs, jobs: jobs.split(',') };
    });
}

/** Every job whose runner, or its matrix, can name the self-hosted runner, as "file job". */
function selfHostedJobs(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const file of readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f)).sort()) {
    const doc = parseYaml(readFileSync(join(WORKFLOWS, file), 'utf8')) as { jobs?: Record<string, Record<string, unknown>> };
    for (const [id, job] of Object.entries(doc.jobs ?? {})) {
      const where = JSON.stringify({ runsOn: job['runs-on'] ?? null, strategy: job.strategy ?? null });
      if (/self-hosted/i.test(where)) {
        if (!out.has(file)) out.set(file, new Set());
        out.get(file)!.add(id);
      }
    }
  }
  return out;
}

function triggersOf(file: string): Set<string> {
  const doc = parseYaml(readFileSync(join(WORKFLOWS, file), 'utf8')) as Record<string, unknown>;
  const on = doc.on ?? (doc as Record<string, unknown>)['true'];
  if (typeof on === 'string') return new Set([on]);
  if (Array.isArray(on)) return new Set(on as string[]);
  return new Set(Object.keys((on as Record<string, unknown>) ?? {}));
}

/** Run the hook as the runner does, with the job's names in its environment. */
function runHook(env: Partial<Record<'GITHUB_REPOSITORY' | 'GITHUB_WORKFLOW_REF' | 'GITHUB_EVENT_NAME' | 'GITHUB_REF' | 'GITHUB_JOB', string>>) {
  const r = spawnSync('bash', [HOOK], { env: { PATH: process.env.PATH ?? '/usr/bin:/bin', ...env }, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

const job = (file: string, event: string, ref: string, jobId: string, repo = 'Robbes/Ownpace') => ({
  GITHUB_REPOSITORY: repo,
  GITHUB_WORKFLOW_REF: `${repo}/.github/workflows/${file}@${ref}`,
  GITHUB_EVENT_NAME: event,
  GITHUB_REF: ref,
  GITHUB_JOB: jobId,
});

describe('the runner’s list and the workflows agree', () => {
  it('every job that can reach the self-hosted runner is on the list, and nothing else is', () => {
    const fromWorkflows = [...selfHostedJobs()].flatMap(([file, jobs]) => [...jobs].map((j) => `${file} ${j}`)).sort();
    const fromList = allowedList().flatMap((a) => a.jobs.map((j) => `${a.file} ${j}`)).sort();
    expect(fromWorkflows.length).toBeGreaterThan(0);
    expect(fromList).toEqual(fromWorkflows);
  });

  it('each event on the list starts its workflow, and the lane against live takes main only', () => {
    for (const a of allowedList()) {
      const triggers = triggersOf(a.file);
      for (const e of a.events) expect(triggers.has(e), `${a.file} is not started by ${e}`).toBe(true);
      expect(a.events, `${a.file}: a pull request never reaches the runner`).not.toContain('pull_request');
      expect(a.events).not.toContain('pull_request_target');
      if (a.events.includes('push')) expect(a.refs, `${a.file}: a push from a branch never reaches the runner`).toBe('main');
    }
    expect(allowedList().find((a) => a.file === 'e2e-live-target.yml')?.refs).toBe('main');
  });
});

describe('the hook, run as the runner runs it', () => {
  it('lets the jobs on the list through, on the refs and events the list names', () => {
    for (const env of [
      job('e2e.yml', 'schedule', 'refs/heads/main', 'e2e-selfhost'),
      job('e2e.yml', 'workflow_dispatch', 'refs/heads/claude/a-branch', 'e2e-selfhost'),
      job('e2e-managed.yml', 'workflow_dispatch', 'refs/heads/claude/a-branch', 'e2e-managed'),
      job('e2e-live-target.yml', 'schedule', 'refs/heads/main', 'live-target'),
      job('ci.yml', 'push', 'refs/heads/main', 'integration-tests'),
      job('security-scan.yml', 'push', 'refs/heads/main', 'security-scan'),
      job('e2e.yml', 'schedule', 'refs/heads/main', 'e2e-selfhost', 'robbes/ownpace'),
    ]) {
      const r = runHook(env);
      expect(r.code, r.out).toBe(0);
      expect(r.out).toContain('on the list');
    }
  });

  it('refuses everything else, in a line that names the workflow and nothing of the machine', () => {
    const cases: Array<[string, ReturnType<typeof runHook>]> = [
      ['a workflow a branch added', runHook(job('pwn.yml', 'push', 'refs/heads/claude/a-branch', 'pwn'))],
      ['CI pushed from a branch', runHook(job('ci.yml', 'push', 'refs/heads/claude/a-branch', 'unit-tests'))],
      ['the lane against live on a branch', runHook(job('e2e-live-target.yml', 'workflow_dispatch', 'refs/heads/claude/a-branch', 'live-target'))],
      ['an E2E lane for a pull request', runHook(job('e2e.yml', 'pull_request', 'refs/pull/1/merge', 'e2e-selfhost'))],
      ['a job the list does not name', runHook(job('e2e.yml', 'schedule', 'refs/heads/main', 'a-new-job'))],
      ['another repository', runHook(job('e2e.yml', 'schedule', 'refs/heads/main', 'e2e-selfhost', 'someone/else'))],
      ['a name it cannot read', runHook(job('../e2e.yml', 'schedule', 'refs/heads/main', 'e2e-selfhost'))],
      ['no names at all', runHook({})],
      [
        'a workflow reference without a file',
        runHook({ ...job('e2e.yml', 'schedule', 'refs/heads/main', 'e2e-selfhost'), GITHUB_WORKFLOW_REF: 'Robbes/Ownpace@refs/heads/main' }),
      ],
    ];
    for (const [what, r] of cases) {
      expect(r.code, `${what}: ${r.out}`).not.toBe(0);
      expect(r.out, what).toContain('job-started: refused');
      expect(r.out, what).not.toMatch(/\/home\/|\/root\/|_work/);
    }
  });
});

describe('the installer, on a runner directory made for the test', () => {
  it('installs, checks, notices a stale hook, and removes only its own line', () => {
    const home = mkdtempSync(join(tmpdir(), 'runner-home-'));
    try {
      const dir = join(home, 'runner');
      spawnSync('mkdir', ['-p', dir]);
      writeFileSync(join(dir, '.runner'), '{}\n');
      writeFileSync(join(dir, '.env'), 'LANG=C.UTF-8\n');
      const run = (...args: string[]) =>
        spawnSync('bash', [INSTALLER, ...args], { env: { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home }, encoding: 'utf8' });

      const installed = run();
      expect(installed.status, installed.stderr).toBe(0);
      const hook = join(dir, 'ownpace-job-started.sh');
      expect(readFileSync(hook, 'utf8')).toBe(readFileSync(HOOK, 'utf8'));
      expect(statSync(hook).mode & 0o777).toBe(0o500);
      expect(readFileSync(join(dir, '.env'), 'utf8')).toBe(`LANG=C.UTF-8\nACTIONS_RUNNER_HOOK_JOB_STARTED=${hook}\n`);

      expect(run('--check', dir).status).toBe(0);
      expect(run().status, 'installing again replaces, never doubles, the line').toBe(0);
      expect(readFileSync(join(dir, '.env'), 'utf8').match(/ACTIONS_RUNNER_HOOK_JOB_STARTED=/g)).toHaveLength(1);

      rmSync(hook, { force: true });
      writeFileSync(hook, '#!/usr/bin/env bash\nexit 0\n', { mode: 0o500 });
      const stale = run('--check', dir);
      expect(stale.status).toBe(1);
      expect(stale.stdout).toContain('STALE');

      const removed = run('--remove', dir);
      expect(removed.status, removed.stderr).toBe(0);
      expect(existsSync(hook)).toBe(false);
      expect(readFileSync(join(dir, '.env'), 'utf8')).toBe('LANG=C.UTF-8\n');
      expect(run('--check', dir).status).toBe(1);

      appendFileSync(join(dir, '.service'), 'actions.runner.example.service\n');
      expect(run(dir).stdout).toContain('sudo systemctl restart');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it('--check says whether the running service took the hook, by when each began', () => {
    const home = mkdtempSync(join(tmpdir(), 'runner-home-'));
    try {
      const dir = join(home, 'runner');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, '.runner'), '{}\n');
      writeFileSync(join(dir, '.env'), 'LANG=C.UTF-8\n');
      writeFileSync(join(dir, '.service'), 'actions.runner.example.service\n');
      // systemctl, as `show -p <property> --value <unit>` answers for that unit alone.
      const bin = join(home, 'bin');
      mkdirSync(bin);
      writeFileSync(
        join(bin, 'systemctl'),
        [
          '#!/usr/bin/env bash',
          'printf "%s\\n" "$*" >>"$HOME/systemctl.log"',
          '[ "$1" = show ] && [ "$2" = -p ] && [ "$4" = --value ] && [ "$5" = actions.runner.example.service ] || exit 1',
          'case "$3" in',
          '  ActiveState) echo "$STUB_STATE" ;;',
          '  ActiveEnterTimestamp) echo "$STUB_STARTED" ;;',
          '  *) exit 1 ;;',
          'esac',
          '',
        ].join('\n'),
      );
      chmodSync(join(bin, 'systemctl'), 0o755);
      const run = (env: Record<string, string>, ...args: string[]) =>
        spawnSync('bash', [INSTALLER, ...args], {
          env: { PATH: `${bin}:${process.env.PATH ?? '/usr/bin:/bin'}`, HOME: home, ...env },
          encoding: 'utf8',
        });
      expect(run({}).status).toBe(0);
      const hook = join(dir, 'ownpace-job-started.sh');
      const put = Math.floor(Date.UTC(2026, 11, 25, 18, 40, 0) / 1000);
      utimesSync(hook, put, put);
      // As systemd prints it: `Fri 2026-12-25 18:41:00 UTC`.
      const stamp = (epoch: number) => {
        const d = new Date(epoch * 1000);
        const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
        return `${day} ${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 19)} UTC`;
      };

      const after = run({ STUB_STATE: 'active', STUB_STARTED: stamp(put + 60) }, '--check');
      expect(after.status, after.stdout + after.stderr).toBe(0);
      expect(after.stdout).toContain("the runner's service started after it was put in place");

      const before = run({ STUB_STATE: 'active', STUB_STARTED: stamp(put - 60) }, '--check');
      expect(before.status).toBe(1);
      expect(before.stdout).toContain('NOT IN USE');
      expect(before.stdout).toContain('Restart it when no job runs');

      const stopped = run({ STUB_STATE: 'inactive', STUB_STARTED: stamp(put - 60) }, '--check');
      expect(stopped.status, 'a service that is not running takes the hook when it starts').toBe(0);
      expect(stopped.stdout).toContain("the runner's service is not running (inactive)");

      for (const started of ['', 'n/a', 'not a time']) {
        const unknown = run({ STUB_STATE: 'active', STUB_STARTED: started }, '--check');
        expect(unknown.status, `a start of "${started}"`).toBe(1);
        expect(unknown.stdout, `a start of "${started}"`).toContain('UNKNOWN');
      }

      // A stale hook is said first, and no start is asked about it.
      writeFileSync(join(home, 'systemctl.log'), '');
      rmSync(hook, { force: true });
      writeFileSync(hook, '#!/usr/bin/env bash\nexit 0\n', { mode: 0o500 });
      const stale = run({ STUB_STATE: 'active', STUB_STARTED: stamp(put + 60) }, '--check');
      expect(stale.status).toBe(1);
      expect(stale.stdout).toContain('STALE');
      expect(stale.stdout).not.toContain('NOT IN USE');
      expect(readFileSync(join(home, 'systemctl.log'), 'utf8')).toBe('');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it('refuses a directory that holds no runner, and a home that holds two', () => {
    const home = mkdtempSync(join(tmpdir(), 'runner-home-'));
    try {
      const run = (...args: string[]) =>
        spawnSync('bash', [INSTALLER, ...args], { env: { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home }, encoding: 'utf8' });
      expect(run(home).status).toBe(2);
      for (const d of ['a', 'b']) {
        spawnSync('mkdir', ['-p', join(home, d)]);
        writeFileSync(join(home, d, '.runner'), '{}\n');
      }
      const two = run();
      expect(two.status).toBe(2);
      expect(two.stderr).toContain('found 2 runner directories');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
