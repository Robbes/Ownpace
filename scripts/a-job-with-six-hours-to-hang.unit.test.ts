// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A JOB WITH SIX HOURS TO HANG: fifteen jobs in five workflows named no
 * `timeout-minutes`, so a step that stopped answering could hold its runner
 * for the 360 minutes GitHub gives a job that names none (workplan 0119,
 * 2026-12-18).
 *
 * ## How it was found
 *
 * On 2026-12-13 the push run of `main` (49143355728, its first attempt) lost
 * its `integration-tests` leg on GitHub's arm64 runner. The test step began
 * 26 seconds into the job and never reported an end; 51 minutes after the job
 * began, GitHub said the runner had stopped answering and failed the job. The
 * leg takes 13 minutes. That time GitHub noticed. A step that hangs on a
 * runner that still answers is not noticed, and nothing in `ci.yml` said when
 * to give up: all eleven of its jobs, `e2e.yml`'s one, `images.yml`'s `build`,
 * `security-scan.yml`'s `security-scan` and `no-committed-artifacts.yml`'s
 * one named no limit. The other thirty-six jobs under `.github/workflows`
 * did, each added with its job, and nothing held a new job to it.
 *
 * ## What a limit does here
 *
 * At its `timeout-minutes` GitHub cancels the job. A cancelled job is not
 * `success`, so `ci-complete` fails the run, Release's preflight refuses the
 * commit, and a night of `e2e.yml` does not count. A step that says
 * `if: always()` still runs after it: the uploads of the logs, the reports
 * and the coverage in `ci.yml`, and the diagnostics, their upload and the
 * cleanup in `e2e.yml`, are all written that way. A step that says
 * `if: failure()` does not, which is why the Windows job's steps carry limits
 * of their own (`a-zip-no-windows-had-started`).
 *
 * ## The numbers
 *
 * Each of the fifteen is at least three times what the job usually takes and
 * at least twice the longest run of it that passed, read from every run
 * created from 2026-12-08 to 2026-12-18 (126 of CI, 51 of E2E (self-hosted),
 * 72 of Images, 148 of Security Scan, 90 of the artifact check), and never
 * under five minutes: a job of twenty seconds is mostly a checkout and an
 * action's download, and those have slow days. MEASURED below keeps the two
 * figures beside each job, and a limit moved under either rule fails here.
 * Where a job has a longer path that those days did not take, the limit
 * leaves room for it, and the comment beside it in the workflow says which:
 * five attempts at a download, with 200 seconds of waiting between them, in
 * `integration-tests` and `security-scan`; a pull request that lints every
 * file cold; an image built with no layer cache, the two-minute wait and the
 * second attempt in `build`; the appliance's image built with nothing cached
 * on the machine in `e2e-selfhost`.
 *
 * `unit-tests` has one limit for both of its shapes. A push runs the suite in
 * one leg, which sets it (22 minutes usually, 35 at worst); a pull request's
 * four shards take 7 each and get the same 70, which still ends a hung shard
 * in a fifth of the time it had.
 *
 * ## The ceiling
 *
 * A limit nobody could reach is no limit: `timeout-minutes: 360` would pass a
 * check that only asked for the key. So no job may name more than 90 minutes,
 * a quarter of GitHub's default. The longest job that does its own work is
 * `unit-tests`, at 70. One job is at the ceiling and one over it, both
 * `release.yml`'s, and neither runs anything itself: `gate-scan` and
 * `publish-images` each dispatch another workflow and wait for its run, 80
 * and 140 minutes at most (`scripts/release-dispatch.mjs`), with ten minutes
 * more than that wait as the job's own limit. `publish-images` is named
 * below with its number. A job that needs more than 90 is added to that
 * list, with the reason, in the pull request that adds it.
 *
 * ## What is read
 *
 * Every job of every `.yml` and `.yaml` file under `.github/workflows`, parsed
 * as YAML, as `a-token-the-job-never-asked-for` reads them. A limit has to be
 * a whole number in the file: an expression is refused, because this guard
 * cannot read what it would come to. A job that calls a reusable workflow
 * cannot carry the key at all. One in this repository is passed over, since
 * the workflow it calls is a file this walk reads; one outside it is refused,
 * since its jobs' limits are in a tree this guard cannot see. There is
 * neither today.
 *
 * A step's own `timeout-minutes` is not asked for: the job's bounds every
 * step in it.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOWS = join(REPO_ROOT, '.github', 'workflows');

interface Job {
  readonly uses?: unknown;
  readonly 'timeout-minutes'?: unknown;
  readonly steps?: ReadonlyArray<unknown>;
}

interface Workflow {
  readonly jobs?: Record<string, Job>;
}

/** No job names more minutes than this, unless it is in OVER_THE_CEILING. */
const CEILING = 90;

/**
 * The jobs over the ceiling, each with the limit it has. Exactly that number:
 * a longer wait is a change to this line too.
 *
 * `publish-images` runs nothing itself. It dispatches `images.yml` on the tag
 * and waits for that run, for 140 minutes at most
 * (`scripts/release-dispatch.mjs`, the `publish` command), and its own limit
 * is ten above that wait.
 */
const OVER_THE_CEILING: Readonly<Record<string, number>> = {
  '.github/workflows/release.yml job publish-images': 150,
};

/**
 * The fifteen jobs that named no limit, with what each took, in minutes, over
 * the runs created from 2026-12-08 to 2026-12-18: `usual` is the median of the
 * runs that passed, `worst` the longest of them. For a job with several legs
 * the figures are the slowest leg's: `unit-tests`' are its one leg on a push,
 * `e2e-selfhost`'s the PGlite nights (the Postgres ones: 9.3 and 9.9), and
 * `build`'s every platform of the four application images.
 *
 * When a job grows, measure it again and move its line and its limit
 * together; the limit's comment in the workflow says how.
 */
const MEASURED: Readonly<Record<string, { readonly usual: number; readonly worst: number }>> = {
  '.github/workflows/ci.yml job detect-changes': { usual: 0.3, worst: 0.6 },
  '.github/workflows/ci.yml job commit-convention': { usual: 0.3, worst: 0.4 },
  '.github/workflows/ci.yml job gitleaks': { usual: 0.3, worst: 0.4 },
  '.github/workflows/ci.yml job docs-hygiene': { usual: 0.3, worst: 0.4 },
  '.github/workflows/ci.yml job fixture-uuid-check': { usual: 0.1, worst: 0.3 },
  '.github/workflows/ci.yml job migration-lint': { usual: 1.5, worst: 2.0 },
  '.github/workflows/ci.yml job lint': { usual: 0.8, worst: 3.0 },
  '.github/workflows/ci.yml job unit-tests': { usual: 22.4, worst: 34.5 },
  '.github/workflows/ci.yml job ui-tests': { usual: 3.8, worst: 4.3 },
  '.github/workflows/ci.yml job integration-tests': { usual: 12.7, worst: 14.2 },
  '.github/workflows/ci.yml job ci-complete': { usual: 0.1, worst: 0.1 },
  '.github/workflows/e2e.yml job e2e-selfhost': { usual: 11.6, worst: 12.6 },
  '.github/workflows/images.yml job build': { usual: 1.1, worst: 3.1 },
  '.github/workflows/security-scan.yml job security-scan': { usual: 0.9, worst: 1.3 },
  '.github/workflows/no-committed-artifacts.yml job check-artifacts': { usual: 0.2, worst: 0.3 },
};

/** The least a measured job may be given: three times its usual, twice its worst, and five minutes. */
function leastFor(measured: { readonly usual: number; readonly worst: number }): number {
  return Math.max(5, 3 * measured.usual, 2 * measured.worst);
}

function workflowFiles(): ReadonlyArray<string> {
  return readdirSync(WORKFLOWS)
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
    .sort()
    .map((f) => `.github/workflows/${f}`);
}

function parse(text: string): Workflow {
  return parseYaml(text) as Workflow;
}

function text(path: string): string {
  return readFileSync(join(REPO_ROOT, path), 'utf8');
}

/** A job that calls a reusable workflow: `uses:` on the job, where `timeout-minutes` is not allowed. */
function calls(job: Job): string | undefined {
  return typeof job.uses === 'string' ? job.uses : undefined;
}

/** Every job with its limit, as the file states it. */
function limits(path: string, workflow: Workflow): ReadonlyArray<{ where: string; job: Job; limit: unknown }> {
  return Object.entries(workflow.jobs ?? {}).map(([name, job]) => ({
    where: `${path} job ${name}`,
    job,
    limit: job['timeout-minutes'],
  }));
}

/** Every job whose limit is missing, or is not a whole number of minutes this guard can read. */
function unbounded(path: string, workflow: Workflow): ReadonlyArray<string> {
  return limits(path, workflow).flatMap(({ where, job, limit }) => {
    const called = calls(job);
    if (called !== undefined) {
      return called.startsWith('./.github/workflows/')
        ? []
        : [`${where}: calls ${called}, a workflow outside this repository, whose jobs' limits this tree cannot hold`];
    }
    if (limit === undefined) return [`${where}: no timeout-minutes, so 360`];
    if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
      return [`${where}: timeout-minutes ${JSON.stringify(limit)} is not a whole number of minutes`];
    }
    return [];
  });
}

/** Every job whose limit is over the ceiling and is not the number OVER_THE_CEILING names for it. */
function overTheCeiling(path: string, workflow: Workflow): ReadonlyArray<string> {
  return limits(path, workflow).flatMap(({ where, limit }) => {
    if (typeof limit !== 'number' || limit <= CEILING) return [];
    const named = OVER_THE_CEILING[where];
    if (named === undefined) return [`${where}: timeout-minutes ${limit}, over the ceiling of ${CEILING}`];
    return named === limit ? [] : [`${where}: timeout-minutes ${limit}, and the guard names ${named} for it`];
  });
}

const files = workflowFiles();
const docs = files.map((path) => ({ path, workflow: parse(text(path)) }));
const every = docs.flatMap(({ path, workflow }) => limits(path, workflow));

describe('every job says when to give up', () => {
  it('reads every workflow, the five that had jobs with no limit among them', () => {
    expect(files.length, 'almost no workflows found: every assertion below would pass over nothing').toBeGreaterThan(10);
    expect(every.length, 'almost no jobs found').toBeGreaterThan(40);
    const seen = every.map((e) => e.where);
    for (const where of Object.keys(MEASURED)) expect(seen, where).toContain(where);
  });

  it('every job has a timeout-minutes, a whole number of minutes', () => {
    expect(
      docs.flatMap(({ path, workflow }) => unbounded(path, workflow)),
      'a job with no timeout-minutes has GitHub’s 360: a step that hangs holds its runner, and whatever waits ' +
        'for the run, for six hours. Give the job about three times what it usually takes and at least twice its ' +
        'worst, as a number in the file, with a comment saying what was measured',
    ).toEqual([]);
  });

  it('refuses each job without its limit, one at a time, on the real files', () => {
    for (const { path } of docs) {
      const names = Object.keys(parse(text(path)).jobs ?? {});
      for (const name of names) {
        const mutated = parse(text(path)) as { jobs: Record<string, Record<string, unknown>> };
        delete mutated.jobs[name]!['timeout-minutes'];
        expect(unbounded(path, mutated as Workflow), `${path} job ${name}`).toEqual([`${path} job ${name}: no timeout-minutes, so 360`]);
      }
    }
  });

  it('refuses a limit it cannot read: an expression, a fraction, zero', () => {
    const job = (limit: string): Workflow => parse(`jobs:\n  j:\n    runs-on: ubuntu-24.04\n    timeout-minutes: ${limit}\n    steps: []\n`);
    expect(unbounded('x.yml', job('30'))).toEqual([]);
    expect(unbounded('x.yml', job("${{ matrix.shard == 'all' && 70 || 25 }}"))).toEqual([
      'x.yml job j: timeout-minutes "${{ matrix.shard == \'all\' && 70 || 25 }}" is not a whole number of minutes',
    ]);
    expect(unbounded('x.yml', job('7.5'))).toHaveLength(1);
    expect(unbounded('x.yml', job('0'))).toHaveLength(1);
    expect(unbounded('x.yml', job("'30'"))).toHaveLength(1);
  });

  it('passes over a job that calls a workflow of this repository, and refuses one that calls another’s', () => {
    const caller = (uses: string): Workflow => parse(`jobs:\n  j:\n    uses: ${uses}\n`);
    expect(unbounded('x.yml', caller('./.github/workflows/ci.yml'))).toEqual([]);
    expect(unbounded('x.yml', caller('someone/else/.github/workflows/build.yml@0000000000000000000000000000000000000000'))).toHaveLength(1);
    // None today: were there one, its called workflow's jobs are read above like any other file's.
    expect(every.filter((e) => calls(e.job) !== undefined).map((e) => e.where)).toEqual([]);
  });
});

describe('no limit is one nobody could reach', () => {
  it(`no job names more than ${CEILING} minutes, except the ones named here`, () => {
    expect(
      docs.flatMap(({ path, workflow }) => overTheCeiling(path, workflow)),
      `a limit near GitHub’s own 360 bounds nothing. Over ${CEILING} minutes, the job goes in OVER_THE_CEILING ` +
        'with its number and the reason it has to wait that long',
    ).toEqual([]);
  });

  it('every job named over the ceiling is there, at that number, and over it', () => {
    for (const [where, named] of Object.entries(OVER_THE_CEILING)) {
      expect(named, `${where} is named over the ceiling at ${named}, which is not over it`).toBeGreaterThan(CEILING);
      expect(every.find((e) => e.where === where)?.limit, where).toBe(named);
    }
  });

  it('what release.yml waits for the Images run is under publish-images’ own limit', () => {
    // The wait is the script's; the job's limit has to outlast it, or the job is cancelled mid-wait.
    const waits = /publish\(client, \{[^}]*timeoutMs: (\d+) \* 60_000/.exec(text('scripts/release-dispatch.mjs'));
    expect(waits, 'the publish command’s wait was not found in scripts/release-dispatch.mjs').not.toBeNull();
    expect(Number(waits![1])).toBeLessThan(OVER_THE_CEILING['.github/workflows/release.yml job publish-images']!);
  });

  it('refuses a limit over the ceiling, and a named one that moved, on the real file', () => {
    const release = parse(text('.github/workflows/release.yml')) as { jobs: Record<string, Record<string, unknown>> };
    release.jobs['tag']!['timeout-minutes'] = 360;
    release.jobs['publish-images']!['timeout-minutes'] = 300;
    expect(overTheCeiling('.github/workflows/release.yml', release as Workflow)).toEqual([
      '.github/workflows/release.yml job tag: timeout-minutes 360, over the ceiling of 90',
      '.github/workflows/release.yml job publish-images: timeout-minutes 300, and the guard names 150 for it',
    ]);
  });
});

describe('the fifteen jobs that had none are given room, by what they were seen to take', () => {
  it('each has at least three times its usual, twice its worst, and five minutes', () => {
    const tight = Object.entries(MEASURED).flatMap(([where, measured]) => {
      const limit = every.find((e) => e.where === where)?.limit;
      const least = leastFor(measured);
      return typeof limit === 'number' && limit >= least
        ? []
        : [`${where}: timeout-minutes ${JSON.stringify(limit)}, and it usually takes ${measured.usual} and took ${measured.worst} at worst, so at least ${Math.ceil(least)}`];
    });
    expect(
      tight,
      'a limit under twice the longest run that passed cancels a slow run that would have passed: raise the limit, ' +
        'or measure the job again and move its line in MEASURED',
    ).toEqual([]);
  });

  it('the rule is the one the header states', () => {
    expect(leastFor({ usual: 0.1, worst: 0.3 })).toBe(5);
    expect(leastFor({ usual: 22.4, worst: 34.5 })).toBeCloseTo(69, 5);
    expect(leastFor({ usual: 12.7, worst: 14.2 })).toBeCloseTo(38.1, 5);
  });
});
