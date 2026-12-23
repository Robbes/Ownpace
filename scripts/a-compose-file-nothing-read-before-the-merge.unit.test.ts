// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A COMPOSE FILE NOTHING READ BEFORE THE MERGE (2026-12-23).
 *
 * `docker compose … config` was asked of one file in CI, the appliance's, and
 * only where images.yml builds the databases. `deploy/compose/managed.yml`,
 * two thousand lines that every managed stack runs, was first read by Compose
 * in the managed E2E, on a machine, or in a bring-up. A key Compose does not
 * know, a port that is not one, or a `${VARIABLE}` nobody sets merged green.
 * The last is the quiet one: Compose puts an empty text in its place, says so
 * in a warning and exits 0.
 *
 * ci.yml's `deploy-files` job runs `scripts/compose-files.mjs`, which has
 * Compose read every file in each set it is used in. This holds:
 *
 *  1. EVERY FILE IS IN A SET. A YAML file added under `deploy/` fails here
 *     until it is in `STACKS`, or named as no compose file with what it is.
 *  2. WHAT FAILS: a set Compose refuses, a variable it says is not set though
 *     it exits 0, settings that could not be made, docker not there, and a
 *     Compose that says nothing of a file with such a variable, or says it in
 *     other words. Another warning is shown and fails nothing.
 *  3. THE SETTINGS are the bring-up's own and new in every run, the checkout's
 *     `.env` is neither read nor written, Compose gets nothing else from the
 *     shell, no value is printed, and the copies are gone after.
 *  4. THE JOB runs it on every change, on GitHub's runner, and `ci-complete`
 *     waits for it.
 *
 * Compose itself is stubbed here; the job is where the real one reads them.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { CONTROL, NOT_COMPOSE, SETTINGS, STACKS, configArgs, deployFiles, run, unsetVariables, verdict, type Docker, type Ran } from './compose-files.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const OK: Ran = { status: 0, stdout: '', stderr: '' };
/** What Compose 5.8.1 writes for a variable nothing sets, read on 2026-12-23: it exits 0. */
const UNSET = 'time="2026-12-23T18:44:49Z" level=warning msg="The \\"NOT_SET_ANYWHERE\\" variable is not set. Defaulting to a blank string."\n';
const ONE = [{ files: ['deploy/compose/dev.yml'], by: 'the dev stack' }];

/** A docker that answers for its version, and warns of the control as the real one does; the rest is the case's. */
const docker = (answer: Docker, control: Ran = { status: 0, stderr: UNSET.replace('NOT_SET_ANYWHERE', CONTROL.variable) }): Docker => (args, opts) =>
  args.includes('version') ? OK : args.some((a) => a.endsWith('/control.yml')) ? control : answer(args, opts);

describe('every compose file in deploy is read, in the sets it is used in (1)', () => {
  it('puts each YAML file git tracks there in a set, or says what else it is', () => {
    const yaml = deployFiles(ROOT).filter((f) => /\.ya?ml$/.test(f));
    expect(yaml).toContain('deploy/compose/managed.yml');
    const placed = new Set([...STACKS.flatMap((s) => s.files), ...Object.keys(NOT_COMPOSE)]);
    expect(
      yaml.filter((f) => !placed.has(f)),
      'nothing has Compose read these: add each to STACKS in scripts/compose-files.mjs with the files it is used with, or to NOT_COMPOSE with what it is',
    ).toEqual([]);
    expect([...placed].filter((f) => !yaml.includes(f)), 'these are named and not in the tree').toEqual([]);
    for (const [file, what] of Object.entries(NOT_COMPOSE)) {
      expect(what.length, file).toBeGreaterThan(20);
      expect(Object.keys(parseYaml(read(file)) as object), `${file} has services: it is a compose file`).not.toContain('services');
    }
  });

  it('names its settings and its caller, and puts no overlay by itself: each set starts with a file that has images', () => {
    for (const stack of STACKS) {
      const name = stack.files.join(' + ');
      expect(stack.by.length, name).toBeGreaterThan(5);
      if (stack.settings !== undefined) expect(Object.keys(SETTINGS), name).toContain(stack.settings);
      const services = (parseYaml(read(stack.files[0]!)) as { services?: Record<string, { image?: string; build?: unknown }> }).services ?? {};
      expect(Object.values(services).some((s) => s.image !== undefined || s.build !== undefined), `${name} starts with an overlay`).toBe(true);
    }
  });
});

describe('what fails it (2)', () => {
  const said = (ran: Ran, control?: Ran) => run({ root: ROOT, stacks: ONE, docker: docker(() => ran, control) });

  it('passes a set Compose reads whole', () => {
    const out = said(OK);
    expect(out.code).toBe(0);
    expect(out.lines.join('\n')).not.toContain('::error');
    expect(out.lines.at(-1)).toBe('All 1 sets were read, with every variable set.');
  });

  it('fails on a variable that is not set, though Compose exits 0, and names it once', () => {
    expect(unsetVariables(UNSET + UNSET)).toEqual(['NOT_SET_ANYWHERE']);
    const out = said({ status: 0, stderr: UNSET + UNSET });
    expect(out.code).toBe(1);
    expect(out.lines.filter((l) => l.startsWith('::error'))).toEqual([expect.stringMatching(/^::error file=deploy\/compose\/dev\.yml::.*\$\{NOT_SET_ANYWHERE\} is not set/)]);
    expect(out.markdown).toContain('**no**');
  });

  it('fails on a set Compose refuses, with its words, and without a copy’s own path', () => {
    const out = run({
      root: ROOT,
      stacks: ONE,
      docker: docker((args) => ({ status: 1, stderr: `${args[args.indexOf('-f') + 1]}: invalid containerPort: not a port\n` })),
    });
    expect(out.code).toBe(1);
    expect(out.lines.join('\n')).toContain('Compose refuses it (exit 1): deploy/compose/dev.yml: invalid containerPort: not a port');
    expect(out.lines.join('\n')).not.toMatch(/compose-files-/);
  });

  it('fails when docker is not there, or the settings could not be made', () => {
    expect(said({ status: null, error: Object.assign(new Error('spawn docker ENOENT'), { code: 'ENOENT' }) }).lines.join('\n')).toContain('docker could not be run (ENOENT)');
    const out = run({
      root: ROOT,
      stacks: [{ ...ONE[0]!, settings: 'managed' }],
      docker: docker(() => OK),
      settings: { managed: () => { throw new Error('ensure-env-secrets.sh exited 1'); } },
    });
    expect(out.code).toBe(1);
    expect(out.lines.join('\n')).toContain('its settings could not be made: ensure-env-secrets.sh exited 1');
  });

  it('fails when Compose does not warn of a variable that is surely not set, so that its silence is never taken for a whole read', () => {
    expect(CONTROL.file).toContain(`\${${CONTROL.variable}}`);
    for (const control of [OK, { status: 0, stderr: `warning: ${CONTROL.variable} has no value\n` }, { status: null, error: Object.assign(new Error('x'), { code: 'ENOENT' }) }] as Ran[]) {
      const out = said(OK, control);
      expect(out.code, JSON.stringify(control)).toBe(1);
      expect(out.lines.join('\n')).toContain('Compose did not say that a variable is not set where one is not');
      expect(out.lines.at(-1)).toBe('Whether every variable is set could not be read.');
    }
  });

  it('shows another warning and fails nothing on it', () => {
    const warning = 'time="x" level=warning msg="compose.yml: the attribute `version` is obsolete"\n';
    expect(verdict({ status: 0, stderr: warning })).toEqual({ problems: [], warnings: [warning.trim()] });
    expect(said({ status: 0, stderr: warning }).code).toBe(0);
  });
});

describe('the settings, and the copy they are made in (3)', () => {
  it('gives each set its own kind of .env in a copy, every profile, and nothing else of the shell’s, and removes the copies', () => {
    const before = ['deploy/compose/.env', 'deploy/selfhost/.env', 'deploy/compose/pgbouncer/userlist.txt'].map((f) => [f, existsSync(join(ROOT, f)) ? statSync(join(ROOT, f)).mtimeMs : null] as const);
    const seen: Array<{ files: string[]; dir: string; managed: string; selfhost: string; env: Record<string, string> }> = [];
    const envOf = (dir: string, file: string) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8') : '');
    const reads: Docker = (args, { env }) => {
      const files = args.flatMap((a, i) => (args[i - 1] === '-f' ? [a] : []));
      const dir = files[0]!.slice(0, files[0]!.indexOf('/deploy/'));
      seen.push({ files: files.map((f) => f.slice(dir.length + 1)), dir, managed: envOf(dir, 'deploy/compose/.env'), selfhost: envOf(dir, 'deploy/selfhost/.env'), env });
      expect(args.slice(0, 3)).toEqual(['compose', '--profile', '*']);
      expect(args.slice(-2), 'config without -q prints every value').toEqual(['config', '-q']);
      return OK;
    };
    process.env.OWNPACE_A_VARIABLE_OF_THE_SHELL = 'x';
    let out: ReturnType<typeof run>;
    try {
      out = run({ root: ROOT, docker: docker(reads) });
    } finally {
      delete process.env.OWNPACE_A_VARIABLE_OF_THE_SHELL;
    }
    expect(out.code, out.lines.join('\n')).toBe(0);
    expect(seen.map((s) => s.files)).toEqual(STACKS.map((s) => [...s.files]));
    for (const [i, s] of seen.entries()) {
      const { settings, env = {} } = STACKS[i]!;
      const name = s.files.join(' + ');
      expect(s.dir.startsWith(ROOT), `${name} was read in the checkout`).toBe(false);
      expect(existsSync(s.dir), `${name}: its copy is still there`).toBe(false);
      expect(Object.keys(s.env).sort(), name).toEqual(['HOME', 'PATH', ...Object.keys(env)].sort());
      expect(s.managed !== '', name).toBe(settings === 'managed');
      expect(s.selfhost !== '', name).toBe(settings === 'selfhost');
      if (settings === 'managed') for (const key of ['JWT_SECRET', 'SECRET_ENCRYPTION_KEY', 'ZITADEL_MASTERKEY', 'JOBS_DB_PASSWORD']) expect(s.managed, name).toMatch(new RegExp(`^${key}=[0-9a-f]{32,}$`, 'm'));
      if (settings === 'selfhost') expect(s.selfhost, name).toMatch(/^POSTGRES_PASSWORD=[0-9a-f]{48}$/m);
    }
    // Every value made, looked for in everything printed.
    const values = seen.flatMap((s) => [...`${s.managed}\n${s.selfhost}`.matchAll(/^[A-Z_]*(?:PASSWORD|SECRET|KEY)[A-Z_]*=(\S{16,})$/gm)].map((m) => m[1]!));
    expect(values.length).toBeGreaterThan(8);
    for (const v of values) expect(out.lines.join('\n') + out.markdown).not.toContain(v);
    expect(before.map(([f]) => [f, existsSync(join(ROOT, f)) ? statSync(join(ROOT, f)).mtimeMs : null])).toEqual(before);
  });

  it('asks Compose for the files in the order their caller gives them', () => {
    expect(configArgs({ files: ['a.yml', 'b.yml'], by: 'x' }, '/copy')).toEqual(['compose', '--profile', '*', '-f', '/copy/a.yml', '-f', '/copy/b.yml', 'config', '-q']);
  });
});

describe('the job (4)', () => {
  interface Job { readonly 'runs-on'?: unknown; readonly if?: unknown; readonly needs?: unknown; readonly env?: Record<string, unknown>; readonly 'continue-on-error'?: unknown; readonly steps?: ReadonlyArray<Record<string, unknown>> }
  const jobs = (parseYaml(read('.github/workflows/ci.yml')) as { jobs: Record<string, Job> }).jobs;

  it('runs both checks on every change, on GitHub’s runner, installs nothing, and ci-complete waits for it', () => {
    const job = jobs['deploy-files']!;
    expect(job, 'ci.yml has no deploy-files job').toBeDefined();
    expect(job['runs-on'], 'the self-hosted runner gets no job for this').toBe('ubuntu-24.04');
    expect([job.if, job.needs, job['continue-on-error']]).toEqual([undefined, undefined, undefined]);
    const steps = job.steps ?? [];
    expect(steps.flatMap((s) => (typeof s['run'] === 'string' ? [s['run']] : []))).toEqual(['node scripts/compose-files.mjs', 'node scripts/shellcheck-report.mjs']);
    for (const s of steps) expect(s['continue-on-error']).toBeUndefined();
    // The second says what it has to say after a red first, and is skipped only with the run.
    expect(steps.map((s) => s['if']).filter((c) => c !== undefined)).toEqual(['${{ !cancelled() }}']);
    expect(jobs['ci-complete']!.needs).toContain('deploy-files');
    expect(String(jobs['ci-complete']!.env!['SHOULD_RUN'])).toContain('"deploy-files": true,');
  });
});
