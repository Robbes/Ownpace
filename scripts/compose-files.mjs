#!/usr/bin/env node
// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * DOCKER COMPOSE READS EVERY COMPOSE FILE BEFORE A MERGE (2026-12-23).
 *
 * Until then `docker compose … config` ran on one file in CI, the appliance's,
 * and only in images.yml's build of the databases. Nothing asked Compose about
 * `deploy/compose/managed.yml` before a merge: a service with a bad port, a
 * key Compose does not know or a variable nobody sets was found by the managed
 * E2E, on a machine, or by a bring-up. So ci.yml's `deploy-files` job runs
 * this, which has Compose read every compose file in `deploy/`, in each set it
 * is used in (`STACKS`), with every profile.
 *
 * WHAT FAILS IT.
 *   - Compose refuses the set: its exit is not 0.
 *   - COMPOSE WARNS THAT A VARIABLE IS NOT SET. It puts an empty text in its
 *     place, says so on its error output and exits 0, so the exit alone does
 *     not show it. A variable that may be empty says so in the file, with
 *     `${NAME:-}`.
 *   - The settings could not be made, or docker could not be run.
 *   - COMPOSE IS SILENT ON A FILE THAT HAS TO MAKE IT WARN (`CONTROL`). It is
 *     read first. The warning is found by its words, and a Compose that words
 *     it another way would leave every set looking whole.
 * Any other warning is shown and fails nothing.
 *
 * THE SETTINGS ARE MADE ON THE SPOT, the way each stack's own guide has them
 * made, so what is read is what a new machine would have (`SETTINGS`):
 *   - the managed stack: `managed.env.example` copied to `.env`, then
 *     `ensure-env-secrets.sh`, which generates every secret, as the bring-up's
 *     first phase does (docs/managed-bring-up.md);
 *   - the appliance: `selfhost.env.example` copied to `.env`, and a
 *     `POSTGRES_PASSWORD`, which its quickstart has the operator choose.
 * No secret is in this repository, each is new in every run, and none is
 * printed: Compose is asked with `-q`, which prints no configuration.
 *
 * IN A COPY, NEVER IN THE CHECKOUT. The files git tracks under `deploy/` are
 * copied to a temporary directory, one for each kind of settings, and removed
 * after. A checkout may hold a stack's own `.env`, and this neither reads nor
 * writes it. Compose gets PATH and HOME alone from the environment, since it
 * takes a variable from there before it takes it from `.env`.
 *
 * WHAT IT DOES NOT PROVE: that an image exists, that a port is free, or that a
 * container starts. Compose reads the files and asks no daemon.
 *
 * `.mjs`, on Node's own modules alone, so that it runs on a bare checkout. Its
 * guard is `scripts/a-compose-file-nothing-read-before-the-merge.unit.test.ts`.
 *
 * Usage:  node scripts/compose-files.mjs
 */

import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Each set of files Compose is given together, with who gives them. `settings`
 * names how its `.env` is made (`SETTINGS`); none is a machine with no `.env`.
 * `env` is what its caller exports, a path being one inside the copy.
 */
export const STACKS = [
  { files: ['deploy/compose/managed.yml'], settings: 'managed', by: 'the managed stack (bootstrap-managed.sh)' },
  { files: ['deploy/compose/www.yml'], settings: 'managed', by: "live's copy of the site, beside its stack's .env (www-live.sh)" },
  { files: ['deploy/compose/www.yml'], by: 'the site by itself' },
  { files: ['deploy/compose/dev.yml'], by: 'the dev stack (AGENTS.md)' },
  { files: ['deploy/compose/dev.yml', 'deploy/compose/dev.ci.yml'], by: "the appliance's nights (e2e.yml)" },
  { files: ['deploy/selfhost/compose.yml'], settings: 'selfhost', by: 'the appliance' },
  { files: ['deploy/selfhost/compose.yml', 'deploy/selfhost/compose.pglite.yml'], settings: 'selfhost', by: 'the appliance with no database server' },
  { files: ['deploy/selfhost/compose.yml', 'deploy/selfhost/compose.dev.yml'], settings: 'selfhost', by: 'e2e.yml on Postgres' },
  { files: ['deploy/selfhost/compose.yml', 'deploy/selfhost/compose.dev.yml', 'deploy/selfhost/compose.pglite.yml'], settings: 'selfhost', by: 'e2e.yml on PGlite' },
  {
    files: ['deploy/selfhost/compose.yml', 'deploy/selfhost/compose.pglite.yml', 'deploy/selfhost/compose.drill.yml'],
    settings: 'selfhost',
    env: { DRILL_CONFIG_DIR: 'drill-config' },
    by: 'the upgrade drill (upgrade-drill.sh)',
  },
  {
    files: ['deploy/selfhost/compose.yml', 'deploy/selfhost/compose.dev.yml', 'deploy/selfhost/compose.upgrade.yml'],
    settings: 'selfhost',
    env: { UPGRADE_CONFIG_DIR: 'upgrade-config' },
    by: 'the upgrade gate on Postgres (upgrade-gate-lib.ts)',
  },
  {
    files: ['deploy/selfhost/compose.yml', 'deploy/selfhost/compose.dev.yml', 'deploy/selfhost/compose.pglite.yml', 'deploy/selfhost/compose.upgrade.yml'],
    settings: 'selfhost',
    env: { UPGRADE_CONFIG_DIR: 'upgrade-config' },
    by: 'the upgrade gate on PGlite (upgrade-gate-lib.ts)',
  },
];

/** The YAML files under `deploy/` that are no compose file, each with what it is. */
export const NOT_COMPOSE = {
  'deploy/compose/gatus.yaml': "the status page's own configuration, which managed.yml mounts",
};

/** A compose file whose one variable nothing sets, and the variable. */
export const CONTROL = { variable: 'OWNPACE_SET_BY_NOTHING', file: 'services:\n  control:\n    image: control\n    environment:\n      A: ${OWNPACE_SET_BY_NOTHING}\n' };

/** The files git tracks under `deploy/`. */
export function deployFiles(root = REPO_ROOT) {
  return execFileSync('git', ['ls-files', '--', 'deploy'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\n')
    .filter((f) => f && existsSync(join(root, f)));
}

/**
 * How each stack's `.env` is made in the copy at `dir`. Each throws when it
 * cannot; none returns or prints a value.
 */
export const SETTINGS = {
  managed(dir) {
    copyFileSync(join(dir, 'deploy/compose/managed.env.example'), join(dir, 'deploy/compose/.env'));
    const ran = spawnSync('bash', [join(dir, 'deploy/compose/ensure-env-secrets.sh')], { encoding: 'utf8', env: bareEnv() });
    if (ran.error || ran.status !== 0) {
      throw new Error(`ensure-env-secrets.sh ${ran.error ? `could not be run (${ran.error.code ?? ran.error.message})` : `exited ${ran.status}`}`);
    }
  },
  selfhost(dir) {
    const example = readFileSync(join(dir, 'deploy/selfhost/selfhost.env.example'), 'utf8');
    const filled = example.replace(/^POSTGRES_PASSWORD=$/m, `POSTGRES_PASSWORD=${randomBytes(24).toString('hex')}`);
    if (filled === example) throw new Error('selfhost.env.example has no empty POSTGRES_PASSWORD= line to fill in');
    writeFileSync(join(dir, 'deploy/selfhost/.env'), filled);
  },
};

/** PATH and HOME alone: a variable the shell exports would stand in for one the files do not set. */
const bareEnv = () => ({ PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? tmpdir() });

/** The variables Compose said were not set, once each, in the order it said them. */
export function unsetVariables(stderr) {
  return [...new Set([...String(stderr ?? '').matchAll(/The \\?"([A-Za-z_][A-Za-z0-9_]*)\\?" variable is not set/g)].map((m) => m[1]))];
}

/**
 * What is wrong with one set, from what Compose did with it: a list, empty
 * when it was read whole; and its other warnings, which fail nothing.
 */
export function verdict(ran) {
  const problems = [];
  const said = String(ran.stderr ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (ran.error) problems.push(`docker could not be run (${ran.error.code ?? ran.error.message})`);
  else if (ran.status !== 0) {
    const why = said.filter((l) => !/\blevel=(warning|info|debug)\b/.test(l));
    problems.push(`Compose refuses it (exit ${ran.status}): ${why.join('; ') || 'it said nothing'}`);
  }
  for (const name of unsetVariables(ran.stderr)) {
    problems.push(`\${${name}} is not set, and Compose puts an empty text in its place: give it a value in the settings, or say that it may be empty with \${${name}:-}`);
  }
  const warnings = ran.error ? [] : said.filter((l) => /\blevel=warning\b/.test(l) && unsetVariables(l).length === 0);
  return { problems, warnings };
}

/** The command that has Compose read one set. */
export function configArgs(stack, dir) {
  return ['compose', '--profile', '*', ...stack.files.flatMap((f) => ['-f', join(dir, f)]), 'config', '-q'];
}

function realDocker(args, opts) {
  return spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
}

/**
 * Has Compose read every set. `docker` and `settings` are the guard's to stub.
 * `{ code, lines, markdown }`, code 1 when any set has a problem.
 */
export function run({ root = REPO_ROOT, stacks = STACKS, docker = realDocker, settings = SETTINGS } = {}) {
  const lines = [];
  const md = ['## Compose reads every compose file', '', '| Files | Used by | Read |', '| --- | --- | --- |'];
  let failed = 0;
  let blind = false;
  const version = docker(['compose', 'version', '--short'], { env: bareEnv() });
  lines.push(`docker compose ${version.error || version.status !== 0 ? '(its version could not be read)' : String(version.stdout).trim()}`);
  const made = new Map();
  const tracked = deployFiles(root);
  /** The copy of `deploy/` with one kind of settings in it, made once; a string says why it could not be. */
  const copyWith = (kind) => {
    if (made.has(kind)) return made.get(kind);
    const dir = mkdtempSync(join(tmpdir(), 'compose-files-'));
    const entry = { dir, error: null };
    made.set(kind, entry);
    try {
      for (const f of tracked) {
        mkdirSync(dirname(join(dir, f)), { recursive: true });
        copyFileSync(join(root, f), join(dir, f));
      }
      if (kind) settings[kind](dir);
    } catch (e) {
      entry.error = e instanceof Error ? e.message : String(e);
    }
    return entry;
  };
  try {
    const { dir: scratch } = copyWith('');
    writeFileSync(join(scratch, 'control.yml'), CONTROL.file);
    const control = docker(configArgs({ files: ['control.yml'] }, scratch), { env: bareEnv() });
    if (!unsetVariables(control.stderr).includes(CONTROL.variable)) {
      blind = true;
      const why = control.error ? `docker could not be run (${control.error.code ?? control.error.message})` : `exit ${control.status}, and ${String(control.stderr ?? '').trim().split('\n')[0] || 'no word'}`;
      lines.push(`::error file=scripts/compose-files.mjs::Compose did not say that a variable is not set where one is not (${why}), so its silence on the files below would mean nothing. Read what it says now, and teach unsetVariables its words.`);
    }
    for (const stack of stacks) {
      const name = stack.files.map((f) => f.replace(/^deploy\//, '')).join(' + ');
      const { dir, error } = copyWith(stack.settings ?? '');
      const env = { ...bareEnv(), ...Object.fromEntries(Object.entries(stack.env ?? {}).map(([k, v]) => [k, join(dir, v)])) };
      const { problems, warnings } = error ? { problems: [`its settings could not be made: ${error}`], warnings: [] } : verdict(docker(configArgs(stack, dir), { env }));
      // The copy's path says nothing to a reader; the file's name in the repository does.
      const plain = (text) => text.replaceAll(`${dir}/`, '');
      for (const p of problems) lines.push(`::error file=${stack.files.at(-1)}::${name}: ${plain(p)}`);
      for (const w of warnings) lines.push(`::warning file=${stack.files.at(-1)}::${name}: ${plain(w)}`);
      if (problems.length) failed += 1;
      lines.push(`${problems.length ? 'NOT READ' : 'read'}  ${name}  (${stack.by})`);
      md.push(`| ${stack.files.map((f) => `\`${f}\``).join('<br>')} | ${stack.by} | ${problems.length ? `**no**: ${problems.map((p) => plain(p).replaceAll('|', '\\|')).join('<br>')}` : 'yes'} |`);
    }
  } finally {
    for (const { dir } of made.values()) rmSync(dir, { recursive: true, force: true });
  }
  lines.push(failed ? `${failed} of ${stacks.length} sets were not read whole.` : blind ? 'Whether every variable is set could not be read.' : `All ${stacks.length} sets were read, with every variable set.`);
  return { code: failed || blind ? 1 : 0, lines, markdown: `${md.join('\n')}\n` };
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = run();
  for (const line of out.lines) console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${out.markdown}\n`);
  process.exitCode = out.code;
}
