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
 * created from 2026-12-08 to 2026-12-18 (133 of CI, 51 of E2E (self-hosted),
 * 76 of Images, 155 of Security Scan, 94 of the artifact check), and never
 * under ten minutes. MEASURED below keeps the two figures beside each job,
 * and a limit moved under any of the three fails here. Where a job has a
 * longer path that those days did not take, the limit leaves room for it,
 * and the comment beside it in the workflow says which: five attempts at a
 * download, with 200 seconds of waiting between them, in `integration-tests`
 * and `security-scan`; a pull request that lints every file cold; an image
 * built with no layer cache, the two-minute wait and the second attempt in
 * `build`; the appliance's image built with nothing cached on the machine in
 * `e2e-selfhost`; a second connection that waits five minutes, as told
 * below, in `gitleaks` and `security-scan`.
 *
 * `unit-tests` has one limit for both of its shapes. A push runs the suite in
 * one leg, which sets it (22 minutes usually, 35 at worst); a pull request's
 * shards (four then, eight since 2026-12-23) take 7 or less each and get the
 * same 70, which still ends a hung shard in a fifth of the time it had.
 * `integration-tests` has the same two shapes since that day, and its limit is
 * its whole leg's too.
 *
 * ## Why ten minutes and not five
 *
 * A job of twenty seconds is a checkout and a download or two, and on
 * 2026-12-18 three of those waited five minutes and then succeeded: at 20:26
 * UTC the checkout of a `publish` leg of Images (run 50381299879), and at
 * 22:31 the download of gitleaks' second archive in a pull request's CI run
 * (50402134849) and of osv-scanner's first in the same pull request's
 * Security Scan (50402134893). Each time one connection to GitHub never
 * finished its handshake, seconds after the same job had fetched from GitHub
 * without trouble. `git` or `curl` gave it up after five minutes, which is
 * what both allow a connection unless told otherwise, and the next attempt
 * had its answer within seconds. All three jobs passed: `gitleaks` after 5.3
 * minutes where it takes 0.3, `security-scan` after 5.8 where it takes 0.9.
 *
 * A limit of five minutes cancels a job in that wait. `gitleaks` is required
 * on a pull request, so `ci-complete` would have failed one that added no
 * secret. Ten minutes outlasts one such wait in a job that otherwise takes
 * under five. `gitleaks` and `security-scan` fetch two archives and four that
 * way, and their 15 outlasts two. The floor is held for the fifteen measured
 * here; a job that already had a limit keeps the one it was given.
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
 * cannot carry the key at all. One that calls a workflow of this repository
 * is passed over, and nothing here has to change to add one: the workflow it
 * calls has to be a file this walk reads, and its jobs are then held like any
 * other file's. One that calls a workflow outside this repository is
 * refused, since its jobs' limits are in a tree this guard cannot see. There
 * was neither on 2026-12-18.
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
 * The worst of `gitleaks` and of `security-scan` is one run each, both of
 * 2026-12-18, in which a download waited five minutes for its connection
 * (the header's "Why ten minutes and not five"). Without that run the worst
 * is 0.4 and 1.3. It stays in: the run passed, and a limit has to let it.
 *
 * `docs-hygiene`'s figures are of 2026-12-23, when it began to install the
 * workspace and to run the unit tests that read a workplan, over the runs of
 * the pull request that made it. It took 0.3 before, and 0.4 at worst.
 *
 * `ui-tests`' figures are of the same day, since it opens the pages as an
 * iPhone. One run that passed is left out, of 15.7 minutes: WebKit's packages
 * took eleven of them, and since that evening the step cuts a try off after
 * four and makes three at most. With all three the job takes about 17.
 *
 * When a job grows, measure it again and move its line and its limit
 * together; the limit's comment in the workflow says how.
 */
const MEASURED: Readonly<Record<string, { readonly usual: number; readonly worst: number }>> = {
  '.github/workflows/ci.yml job detect-changes': { usual: 0.3, worst: 0.6 },
  '.github/workflows/ci.yml job commit-convention': { usual: 0.3, worst: 0.4 },
  '.github/workflows/ci.yml job gitleaks': { usual: 0.3, worst: 5.3 },
  '.github/workflows/ci.yml job docs-hygiene': { usual: 0.6, worst: 0.6 },
  '.github/workflows/ci.yml job fixture-uuid-check': { usual: 0.1, worst: 0.3 },
  '.github/workflows/ci.yml job migration-lint': { usual: 1.5, worst: 2.0 },
  '.github/workflows/ci.yml job lint': { usual: 0.8, worst: 3.0 },
  '.github/workflows/ci.yml job unit-tests': { usual: 22.4, worst: 34.5 },
  '.github/workflows/ci.yml job ui-tests': { usual: 5.6, worst: 6.8 },
  '.github/workflows/ci.yml job integration-tests': { usual: 12.8, worst: 14.2 },
  '.github/workflows/ci.yml job ci-complete': { usual: 0.1, worst: 0.1 },
  '.github/workflows/e2e.yml job e2e-selfhost': { usual: 11.6, worst: 12.6 },
  '.github/workflows/images.yml job build': { usual: 1.1, worst: 3.1 },
  '.github/workflows/security-scan.yml job security-scan': { usual: 0.9, worst: 5.8 },
  '.github/workflows/no-committed-artifacts.yml job check-artifacts': { usual: 0.2, worst: 0.3 },
};

/**
 * The least any measured job is given, however short it is. One connection to
 * GitHub that waits its five minutes and then succeeds is the whole of a
 * five-minute limit, and three jobs passed after such a wait on 2026-12-18.
 */
const FLOOR = 10;

/** The least a measured job may be given: three times its usual, twice its worst, and the floor. */
function leastFor(measured: { readonly usual: number; readonly worst: number }): number {
  return Math.max(FLOOR, 3 * measured.usual, 2 * measured.worst);
}

/** Every measured job whose limit is under what its figures allow, or that has none to read. */
function underItsRoom(jobs: ReadonlyArray<{ readonly where: string; readonly limit: unknown }>): ReadonlyArray<string> {
  return Object.entries(MEASURED).flatMap(([where, measured]) => {
    const limit = jobs.find((e) => e.where === where)?.limit;
    const least = leastFor(measured);
    return typeof limit === 'number' && limit >= least
      ? []
      : [`${where}: timeout-minutes ${JSON.stringify(limit)}, and it usually takes ${measured.usual} and took ${measured.worst} at worst, so at least ${Math.ceil(least)}`];
  });
}

function workflowFiles(): ReadonlyArray<string> {
  return readdirSync(WORKFLOWS)
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
    .sort()
    .map((f) => `.github/workflows/${f}`);
}

/** Every workflow file this guard reads, by its path from the root of the repository. */
const files = workflowFiles();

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

/**
 * Every job whose limit is missing, or is not a whole number of minutes this
 * guard can read. A job that calls a workflow has no limit of its own: it is
 * passed over when the workflow it calls is one of the files read here, whose
 * jobs this same walk holds, and refused when it is not.
 */
function unbounded(path: string, workflow: Workflow): ReadonlyArray<string> {
  return limits(path, workflow).flatMap(({ where, job, limit }) => {
    const called = calls(job);
    if (called !== undefined) {
      // A path that begins `./` is in this repository; anything else is `owner/repo/…@ref`.
      if (!called.startsWith('./')) return [`${where}: calls ${called}, a workflow outside this repository, whose jobs' limits this tree cannot hold`];
      return files.includes(called.slice(2))
        ? []
        : [`${where}: calls ${called}, which is not a workflow file read here, so nothing holds its jobs to a limit`];
    }
    if (limit === undefined) return [`${where}: no timeout-minutes, so 360`];
    if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
      return [`${where}: timeout-minutes ${JSON.stringify(limit)} is not a whole number of minutes`];
    }
    return [];
  });
}

/**
 * What the walk above says of a workflow with one job's limit taken away, for
 * each job in turn. A job that calls a workflow has no limit to take away, and
 * is left out.
 */
function withoutItsLimit(path: string, source: string): ReadonlyArray<{ readonly job: string; readonly said: ReadonlyArray<string> }> {
  return Object.keys(parse(source).jobs ?? {}).flatMap((name) => {
    const mutated = parse(source) as { jobs: Record<string, Record<string, unknown>> };
    if (calls(mutated.jobs[name] as Job) !== undefined) return [];
    delete mutated.jobs[name]!['timeout-minutes'];
    return [{ job: name, said: unbounded(path, mutated as Workflow) }];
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
        'for the run, for six hours. Give the job about three times what it usually takes, at least twice its ' +
        `worst and not under ${FLOOR} minutes, as a number in the file, with a comment saying what was measured`,
    ).toEqual([]);
  });

  it('refuses each job without its limit, one at a time, on the real files', () => {
    let asked = 0;
    for (const { path } of docs) {
      for (const { job, said } of withoutItsLimit(path, text(path))) {
        asked += 1;
        expect(said, `${path} job ${job}`).toEqual([`${path} job ${job}: no timeout-minutes, so 360`]);
      }
    }
    // Every job that can carry a limit was asked: the ones that call a workflow cannot.
    expect(asked).toBe(every.filter((e) => calls(e.job) === undefined).length);
    expect(asked, 'almost no job was asked').toBeGreaterThan(40);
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

  it('passes over a job that calls a workflow of this repository, and takes no limit away from it', () => {
    const source = 'jobs:\n  j:\n    runs-on: ubuntu-24.04\n    timeout-minutes: 10\n    steps: []\n  caller:\n    uses: ./.github/workflows/ci.yml\n';
    expect(unbounded('x.yml', parse(source))).toEqual([]);
    // Only `j` is asked for its limit back: GitHub takes no `timeout-minutes` on `caller`.
    expect(withoutItsLimit('x.yml', source)).toEqual([{ job: 'j', said: ['x.yml job j: no timeout-minutes, so 360'] }]);
  });

  it('refuses a job that calls a workflow outside this repository, or one of this repository that is not read here', () => {
    const caller = (uses: string): Workflow => parse(`jobs:\n  j:\n    uses: ${uses}\n`);
    expect(unbounded('x.yml', caller('someone/else/.github/workflows/build.yml@0000000000000000000000000000000000000000'))).toEqual([
      "x.yml job j: calls someone/else/.github/workflows/build.yml@0000000000000000000000000000000000000000, a workflow outside this repository, whose jobs' limits this tree cannot hold",
    ]);
    expect(unbounded('x.yml', caller('./.github/workflows/no-such-workflow.yml'))).toEqual([
      'x.yml job j: calls ./.github/workflows/no-such-workflow.yml, which is not a workflow file read here, so nothing holds its jobs to a limit',
    ]);
    expect(unbounded('x.yml', caller('./somewhere/else.yml'))).toHaveLength(1);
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
  it('each has at least three times its usual, twice its worst, and ten minutes', () => {
    expect(
      underItsRoom(every),
      'a limit under twice the longest run that passed cancels a slow run that would have passed, and one under ' +
        `${FLOOR} minutes cancels a job whose checkout or download waited five for a connection: raise the limit, or ` +
        'measure the job again and move its line in MEASURED',
    ).toEqual([]);
  });

  it('refuses five minutes for a job of seconds, and for gitleaks a limit its slowest run that passed does not fit in twice', () => {
    const given: Readonly<Record<string, number>> = {
      '.github/workflows/ci.yml job detect-changes': 5,
      '.github/workflows/ci.yml job gitleaks': 10,
    };
    expect(underItsRoom(every.map((e) => ({ where: e.where, limit: given[e.where] ?? e.limit })))).toEqual([
      '.github/workflows/ci.yml job detect-changes: timeout-minutes 5, and it usually takes 0.3 and took 0.6 at worst, so at least 10',
      '.github/workflows/ci.yml job gitleaks: timeout-minutes 10, and it usually takes 0.3 and took 5.3 at worst, so at least 11',
    ]);
  });

  it('the rule is the one the header states', () => {
    expect(leastFor({ usual: 0.1, worst: 0.3 })).toBe(10);
    expect(leastFor({ usual: 0.3, worst: 5.3 })).toBeCloseTo(10.6, 5);
    expect(leastFor({ usual: 22.4, worst: 34.5 })).toBeCloseTo(69, 5);
    expect(leastFor({ usual: 12.8, worst: 14.2 })).toBeCloseTo(38.4, 5);
  });
});
