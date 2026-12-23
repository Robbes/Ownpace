// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LANE THAT STOOD DOWN IS NOT GREEN (workplan 0141 T13 (c), 2026-12-23).
 *
 * The live-target lane (`.github/workflows/e2e-live-target.yml`, workplan 0105
 * T4) tries a target this project does not host. Nothing has armed it since it
 * was built on 2026-08-26, and every night it took the self-hosted runner,
 * read that no `LIVE_*` setting was there, printed `STAND-DOWN` and ended
 * `success`: 118 runs by 2026-12-23, each a green tick over a night in which
 * nothing was tried. A log line said so. The run list, and anything that reads
 * a run's conclusion, did not.
 *
 * Now the repository variable `LIVE_TARGET_ARMED` decides, before the job
 * starts. So this holds:
 *
 *  1. UNARMED, THE JOB IS SKIPPED. The workflow's one job runs only when the
 *     variable is `true`. A run whose only job was skipped ends `skipped`, not
 *     `success`, and takes no machine. The job keeps its name, `live-target`,
 *     which the runner's own list names (`deploy/runner/job-started.sh`), and
 *     no second job is put on the runner to decide it.
 *  2. ARMED WITH NOTHING CONFIGURED IS RED. The variable says a night should
 *     be tried, so a driver that finds no setting on the machine fails and
 *     names what is missing. It no longer has an answer that is green and
 *     tried nothing.
 *  3. A SKIPPED NIGHT DOES NOT COUNT. The release reads its nights by a run's
 *     conclusion (`countNights`, `scripts/release-nights.mjs`); this lane
 *     joins them when it is armed, and a skipped run is refused there as a
 *     failed one is.
 *  4. WHOEVER ARMS IT IS TOLD OF BOTH HALVES: step H of
 *     `docs/soverin-supervised-run.md` names the variable beside the settings.
 *
 * WHAT IT CANNOT SEE: settings on the machine with the variable unset. The
 * lane then stays skipped, which is what the run list says.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { catchallFromEnv } from './live-catchall.ts';
import { apiFromEnv, controlFromEnv, runLane } from './live-target-lane.ts';
import { countNights } from './release-nights.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const WORKFLOW = '.github/workflows/e2e-live-target.yml';
const JOB = 'live-target';
const VARIABLE = 'LIVE_TARGET_ARMED';
const ARMED = `vars.${VARIABLE} == 'true'`;

interface Job {
  readonly if?: unknown;
  readonly name?: unknown;
  readonly 'runs-on'?: unknown;
}

/** What is wrong with the lane's workflow (1); empty when it holds. */
export function laneProblems(text: string): string[] {
  const jobs = (parseYaml(text) as { jobs?: Record<string, Job> }).jobs ?? {};
  const out: string[] = [];
  const names = Object.keys(jobs);
  if (names.length !== 1 || names[0] !== JOB) out.push(`it has the jobs ${names.join(', ') || '(none)'}, not the one ${JOB}`);
  const job = jobs[JOB];
  if (!job) return out;
  if (job.if !== ARMED) out.push(`its if: is ${JSON.stringify(job.if)}, not \`${ARMED}\`: an unarmed night would run and end green`);
  if (job.name !== undefined) out.push(`the job is given another name (${JSON.stringify(job.name)})`);
  return out;
}

describe('an unarmed night is skipped, not green (1)', () => {
  const text = read(WORKFLOW);

  it('runs its one job only when the repository variable says it is armed', () => {
    expect(laneProblems(text)).toEqual([]);
    expect(read('deploy/runner/job-started.sh')).toMatch(/^e2e-live-target\.yml\|[^|]+\|main\|live-target$/m);
  });

  it('refuses the shape it replaced, a looser condition, and a second job on the machine that decides', () => {
    const line = `    if: ${ARMED}\n`;
    expect(text.split(line), `${WORKFLOW} no longer carries the line to mutate`).toHaveLength(2);
    expect(laneProblems(text.replace(line, '')).join('\n')).toMatch(/an unarmed night would run and end green/);
    expect(laneProblems(text.replace(line, `    if: vars.${VARIABLE} != 'false'\n`)).join('\n')).toMatch(/an unarmed night would run and end green/);
    const second = text.replace(/^jobs:\n/m, 'jobs:\n  armed:\n    runs-on: [self-hosted, linux, arm64]\n    steps: []\n');
    expect(laneProblems(second).join('\n')).toMatch(/it has the jobs armed, live-target, not the one live-target/);
  });
});

describe('armed with nothing configured is red (2)', () => {
  /** The driver's own reading of an environment, with nothing on any wire. */
  const lane = (env: Record<string, string>) =>
    runLane({
      now: new Date('2026-12-23T04:30:00Z'),
      catchall: catchallFromEnv(env),
      control: controlFromEnv(env),
      api: apiFromEnv(env),
      domain: 'example.org',
      search: async () => [],
      wait: async () => [],
      sendControl: async () => {},
      triggerSync: async () => ({ ok: true, detail: '202' }),
      settle: async () => {},
      settleMs: 1,
      say: () => {},
    });

  it('fails with no setting at all, naming the settings and the variable that armed it', async () => {
    const result = await lane({});
    expect(result.ok).toBe(false);
    expect(result.verdict).toMatch(/^live-target: RED/);
    for (const name of [VARIABLE, 'LIVE_CATCHALL_HOST', 'LIVE_CATCHALL_USER', 'LIVE_CATCHALL_PASSWORD']) {
      expect(result.verdict).toContain(name);
    }
  });

  it('has no verdict left that is green over a night it did not try', () => {
    for (const file of ['scripts/live-target-lane.ts', 'scripts/live-target-nightly.ts', WORKFLOW]) {
      expect(read(file), file).not.toMatch(/loudly-but-green|exits 0/i);
    }
    expect(read('scripts/live-target-lane.ts')).not.toContain("verdict: 'live-target: STAND-DOWN");
  });
});

describe('a skipped night does not count for a release (3)', () => {
  const C = 'c'.repeat(40);
  const night = (run_number: number, created_at: string, conclusion: string) => ({
    id: run_number, run_number, run_attempt: 1, event: 'schedule', head_branch: 'main', status: 'completed', conclusion, head_sha: C, created_at,
  });

  it('refuses a night that ended skipped, by its number, where the same nights green pass', () => {
    const nights = (second: string) =>
      countNights({
        managedRuns: [night(1, '2026-12-21T03:30:00Z', 'success'), night(2, '2026-12-22T03:30:00Z', second)],
        applianceRuns: [night(11, '2026-12-20T23:30:00Z', 'success'), night(12, '2026-12-21T01:30:00Z', 'success'), night(13, '2026-12-21T23:30:00Z', 'success'), night(14, '2026-12-22T01:30:00Z', 'success')],
        commit: C,
        mergedAt: '2026-12-20T12:00:00Z',
        now: '2026-12-22T12:00:00Z',
      });
    expect(nights('success').verdict).toBe('pass');
    const skipped = nights('skipped');
    expect(skipped.verdict).toBe('refuse');
    expect(skipped.lines.filter((l) => l.kind === 'refuse').map((l) => l.sentence).join('\n')).toMatch(/#2 ended skipped: it tried nothing/);
  });
});

describe('whoever arms it is told of both halves (4)', () => {
  it('step H names the variable beside the settings, and the workflow says what it does', () => {
    const doc = read('docs/soverin-supervised-run.md');
    const from = doc.indexOf('## H — arm the nightly');
    expect(from).toBeGreaterThan(-1);
    const stepH = doc.slice(from).replace(/\s+/g, ' ');
    expect(stepH).toContain(`\`${VARIABLE}\` to \`true\``);
    expect(stepH).toContain('LIVE_CATCHALL_HOST');
    const header = read(WORKFLOW).split(/^on:/m)[0]!;
    expect(header).toContain(VARIABLE);
  });
});
