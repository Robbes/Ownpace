// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SHARD NOBODY RAN: a suite split over several runners, whose list of runners and whose
 * `--shard=N/M` disagree, leaves test files that no runner runs, and every check stays green.
 *
 * On a pull request `ci.yml` splits two suites, `unit-tests` since 2026-10-05 and
 * `integration-tests` since 2026-12-23. Each is written in two places: the job's matrix lists the
 * shards, and the step that runs the suite says how many there are. A list of three beside a `/4`
 * runs three quarters of the files. Nothing fails, because vitest was asked for shard 1, 2 and 3 of
 * 4 and gave them; nobody asked for the fourth, and a runner that was never started reports
 * nothing. A push to `main` runs each suite whole, in one leg named `all`, whose result a release
 * reads; a `--shard` on that leg would be the same hole there.
 *
 * ## What this holds
 *
 *  1. On a pull request the legs of a split job ask for 1/M, 2/M … M/M, each once and nothing else.
 *  2. Everywhere else one leg runs the whole suite, with no `--shard`.
 *  3. No leg of a job that has a matrix uploads an artifact under a name another leg uses: a run
 *     keeps one artifact by a name, so the second upload fails, or hides the first.
 *
 * The step is RUN, as GitHub runs it (`bash -e`, the step's own `env:`), with a `pnpm` that writes
 * down what it was called with. So 1 and 2 hold what the workflow does and not how it is spelled,
 * and a leg whose name does not reach the shell is seen too. A matrix this file cannot read fails.
 * Each failure is proven below, by a mutation of the real file.
 */

import { afterAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CI = '.github/workflows/ci.yml';
const REAL = readFileSync(join(ROOT, CI), 'utf8');

/** The split jobs, and the step of each that runs its suite. */
const SPLIT: Readonly<Record<string, string>> = {
  'unit-tests': 'pnpm test',
  'integration-tests': 'pnpm test:integration',
};

interface Step {
  readonly name?: string;
  readonly uses?: string;
  readonly run?: string;
  readonly env?: Readonly<Record<string, unknown>>;
  readonly with?: Readonly<Record<string, unknown>>;
}

interface Job {
  readonly strategy?: { readonly matrix?: Readonly<Record<string, unknown>> };
  readonly steps?: ReadonlyArray<Step>;
}

const jobsOf = (text: string): Readonly<Record<string, Job>> => (parseYaml(text) as { jobs: Record<string, Job> }).jobs;

const scratch = mkdtempSync(join(tmpdir(), 'a-shard-nobody-ran-'));
writeFileSync(join(scratch, 'pnpm'), '#!/bin/sh\nprintf \'pnpm\' >> "$CALLS"\nprintf \' %s\' "$@" >> "$CALLS"\nprintf \'\\n\' >> "$CALLS"\n');
chmodSync(join(scratch, 'pnpm'), 0o755);
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** A split job's legs: what a pull request starts, and what every other event starts. */
function legs(job: Job, name: string): { readonly pullRequest: ReadonlyArray<string>; readonly otherwise: ReadonlyArray<string> } {
  const shard = job.strategy?.matrix?.shard;
  const read = /^\$\{\{ github\.event_name != 'pull_request' && fromJSON\('(\[[^']*\])'\) \|\| fromJSON\('(\[[^']*\])'\) \}\}$/.exec(String(shard));
  if (!read) throw new Error(`${name}'s \`shard\` is \`${String(shard)}\`, which this guard cannot read. Widen \`legs\` in the same change.`);
  return { otherwise: JSON.parse(read[1]!) as string[], pullRequest: JSON.parse(read[2]!) as string[] };
}

/** What a leg's step calls, each line one call of `pnpm`. */
function callsOf(step: Step, leg: string): ReadonlyArray<string> {
  const calls = join(scratch, 'calls');
  writeFileSync(calls, '');
  const env = Object.fromEntries(
    Object.entries(step.env ?? {}).map(([key, value]) => [key, String(value).replace(/\$\{\{ matrix\.shard \}\}/g, leg)]),
  );
  const file = join(scratch, 'step.sh');
  writeFileSync(file, step.run ?? '');
  const ran = spawnSync('bash', ['-e', file], {
    encoding: 'utf8',
    timeout: 20_000,
    env: { ...env, PATH: `${scratch}:${process.env.PATH ?? '/usr/bin:/bin'}`, CALLS: calls },
  });
  if (ran.status !== 0) throw new Error(`leg ${leg} ended with ${ran.status ?? ran.signal}: ${ran.stderr}`);
  return readFileSync(calls, 'utf8').split('\n').filter((line) => line !== '');
}

/** What is wrong with how a split job covers its suite, for both kinds of event. */
function uncovered(text: string): ReadonlyArray<string> {
  const jobs = jobsOf(text);
  return Object.entries(SPLIT).flatMap(([name, command]) => {
    const job = jobs[name];
    const step = job?.steps?.find((s) => s.run?.includes(command) === true);
    if (!job || !step) return [`${name}: no step runs \`${command}\``];
    const { pullRequest, otherwise } = legs(job, name);

    const shardsAsked = pullRequest.flatMap((leg) => callsOf(step, leg).map((call) => ({ leg, call, shard: /--shard=(\S*)/.exec(call)?.[1] })));
    const wanted = pullRequest.map((_, i) => `${i + 1}/${pullRequest.length}`);
    const onAPullRequest =
      JSON.stringify(shardsAsked.map((s) => s.shard).sort()) === JSON.stringify([...wanted].sort())
        ? []
        : [`${name}: a pull request starts ${pullRequest.length} legs, which ask for ${shardsAsked.map((s) => s.shard ?? 'the whole suite').join(', ')} and not for ${wanted.join(', ')}`];

    const whole = otherwise.flatMap((leg) => callsOf(step, leg));
    const elsewhere =
      whole.length === 1 && !whole[0]!.includes('--shard')
        ? []
        : [`${name}: a push must run the suite once and whole, and calls ${whole.map((c) => `\`${c}\``).join(', ') || 'nothing'}`];
    return [...onAPullRequest, ...elsewhere];
  });
}

/** Every artifact a leg of a matrix uploads under a name that another leg of it would use too. */
function sharedNames(text: string): ReadonlyArray<string> {
  return Object.entries(jobsOf(text)).flatMap(([name, job]) => {
    const keys = Object.keys(job.strategy?.matrix ?? {}).filter((k) => k !== 'include' && k !== 'exclude');
    return (job.steps ?? [])
      .filter((s) => s.uses?.startsWith('actions/upload-artifact@') === true)
      .flatMap((s) => {
        const artifact = String(s.with?.name);
        // Its value on its own, or handed to `format()`: a comparison alone tells no two legs apart.
        const missing = keys.filter((k) => !new RegExp(`\\$\\{\\{ matrix\\.${k} \\}\\}|format\\([^)]*\\bmatrix\\.${k}\\b`).test(artifact));
        return missing.length === 0 ? [] : [`${name}: the artifact \`${artifact}\` does not name its leg's ${missing.join(' and ')}`];
      });
  });
}

describe('a suite split over several runners is run whole', () => {
  it('a pull request’s legs run every shard once, and a push runs the suite whole', () => {
    expect(uncovered(REAL)).toEqual([]);
  });

  it('no two legs upload an artifact under one name', () => {
    expect(sharedNames(REAL)).toEqual([]);
    const uploads = Object.values(jobsOf(REAL)).flatMap((j) => (j.strategy?.matrix ? (j.steps ?? []) : [])).filter((s) => s.uses?.startsWith('actions/upload-artifact@'));
    expect(uploads.length, 'ci.yml uploads nothing from a matrix, so the case above looked at nothing').toBeGreaterThan(2);
  });
});

describe('each failure is one this guard reports (mutations of the real file)', () => {
  function mutated(from: string, to: string): string {
    expect(REAL.split(from), `ci.yml holds this once: ${from}`).toHaveLength(2);
    return REAL.replace(from, () => to);
  }

  it('a list one shard shorter than the command says', () => {
    expect(uncovered(mutated('"--shard=${SHARD}/3"', '"--shard=${SHARD}/4"'))).toEqual([
      'integration-tests: a pull request starts 3 legs, which ask for 1/4, 2/4, 3/4 and not for 1/3, 2/3, 3/3',
    ]);
  });

  it('a shard listed twice, in place of another', () => {
    const [job] = uncovered(mutated(`fromJSON('["1","2","3"]')`, `fromJSON('["1","2","2"]')`));
    expect(job).toContain('which ask for 1/3, 2/3, 2/3 and not for 1/3, 2/3, 3/3');
  });

  it('a push that runs one shard and calls it the suite', () => {
    const step = '            pnpm test:integration "${report[@]}"\n          else';
    const found = uncovered(mutated(step, step.replace('\n', ' --shard=1/3\n')));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('integration-tests: a push must run the suite once and whole, and calls `pnpm test:integration ');
    expect(found[0]).toContain(' --shard=1/3`');
  });

  it('a leg whose name does not reach the shell', () => {
    const found = uncovered(REAL.replaceAll('          SHARD: ${{ matrix.shard }}\n', '          LEG: ${{ matrix.shard }}\n'));
    expect(found.join('\n')).toContain('integration-tests: a pull request starts 3 legs, which ask for /3, /3, /3');
  });

  it('two legs that upload under one name', () => {
    expect(sharedNames(mutated('integration-logs-${{ matrix.runner }}-${{ matrix.shard }}', 'integration-logs-${{ matrix.runner }}'))).toEqual([
      'integration-tests: the artifact `integration-logs-${{ matrix.runner }}` does not name its leg\'s shard',
    ]);
  });

  it('a matrix this file cannot read', () => {
    expect(() => uncovered(mutated(`shard: \${{ github.event_name != 'pull_request' && fromJSON('["all"]') || fromJSON('["1","2","3"]') }}`, 'shard: [1, 2, 3]'))).toThrow(
      'which this guard cannot read',
    );
  });
});
