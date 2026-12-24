// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * DOCKER HUB ASKED A TEST RUNNER FOR A BROWSER (workplan 0163 T14, 2026-12-24).
 *
 * Twice that morning a pull request went red before one test had run: Docker
 * Hub answered the first image of an integration leg with a page that says
 * "Just a moment...". Three things came of it. The tests ask for an image again
 * (`packages/testing/src/patient-pulls.ts`, with its own test). This holds the
 * other two:
 *
 *  1. A SECOND SOURCE. `scripts/docker-hub-copy-first.sh` tells the Docker of a
 *     machine GitHub lends us to ask Google's copy of Docker Hub first. It runs
 *     here under bash, against stand-ins for `sudo`, `systemctl` and `docker`:
 *     what it writes, that it keeps what was there, and that a copy it cannot
 *     set leaves Docker as it was and stops no test.
 *  2. NEVER ON THE MACHINE THAT RUNS LIVE. It restarts Docker, and the
 *     self-hosted runner's Docker also runs the live service. So it refuses
 *     there by itself, and every step that calls it says so too.
 *  3. A GREEN RUN IN WHICH A SUITE SKIPPED ITSELF. A Nextcloud that did not
 *     start was a warning, and every calendar, contacts and files suite then
 *     skipped. CI's own report is read after each leg, and a test that did not
 *     run fails it. The set-up's half is in `a-nextcloud-the-demo-does-not-run`.
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = 'scripts/docker-hub-copy-first.sh';
const COPY = 'https://mirror.gcr.io';
const WORKFLOWS = join(ROOT, '.github/workflows');

interface Step {
  readonly name?: string;
  readonly if?: string;
  readonly run?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly 'continue-on-error'?: unknown;
}
interface Job {
  readonly 'runs-on'?: unknown;
  readonly steps?: ReadonlyArray<Step>;
}
/** Every job of every workflow, by `file: job`. */
const jobs = new Map<string, Job>(
  readdirSync(WORKFLOWS)
    .filter((f) => /\.ya?ml$/.test(f))
    .flatMap((f) =>
      Object.entries((parseYaml(readFileSync(join(WORKFLOWS, f), 'utf8')) as { jobs?: Record<string, Job> }).jobs ?? {}).map(
        ([name, job]) => [`${f}: ${name}`, job] as const,
      ),
    ),
);

const scratch = mkdtempSync(join(tmpdir(), 'docker-hub-copy-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/*
 * The stand-ins. Docker reads its settings when it is restarted, and only then:
 * `in-use` is what it runs with. `$REFUSES` counts the restarts that fail first,
 * `$DEAF` is a Docker that takes the settings and asks no copy, and `$DEAD` one
 * that no longer answers after a restart. Nobody sleeps.
 */
const bin = join(scratch, 'bin');
mkdirSync(bin);
const standIn = (name: string, body: string) => {
  writeFileSync(join(bin, name), `#!/bin/bash\n${body}`);
  chmodSync(join(bin, name), 0o755);
};
standIn('sudo', 'exec "$@"\n');
standIn('sleep', 'exit 0\n');
standIn(
  'systemctl',
  `echo "systemctl $*" >> "$STATE/calls"
restarts=$(wc -l < "$STATE/calls")
if [ "$restarts" -le "\${REFUSES:-0}" ]; then echo 'Job for docker.service failed.' >&2; exit 1; fi
cp "$DOCKER_SETTINGS_DIR/daemon.json" "$STATE/in-use"
`,
);
standIn(
  'docker',
  `[ "$1" = info ] || { echo "a stand-in for docker info only: $*" >&2; exit 64; }
if [ -n "\${DEAD:-}" ] && [ -f "$STATE/calls" ]; then echo 'Cannot connect to the Docker daemon' >&2; exit 1; fi
if [ "\${2:-}" = --format ]; then
  [ "$3" = '{{json .RegistryConfig.Mirrors}}' ] || { echo "a format this stand-in does not know: $3" >&2; exit 64; }
  if [ -n "\${DEAF:-}" ]; then echo null; exit 0; fi
  # Docker writes a slash after each address it was given.
  jq -c '(."registry-mirrors" // null) | if . then map(. + "/") else . end' "$STATE/in-use"
else
  echo 'Server Version: 28.0.4'
fi
`,
);

const settings = join(scratch, 'etc-docker');
const state = join(scratch, 'state');
beforeEach(() => {
  for (const dir of [settings, state]) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir);
  }
});

const GITHUBS_RUNNER = { GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'github-hosted' };
const run = (env: Readonly<Record<string, string>>) => {
  const ran = spawnSync('bash', [join(ROOT, SCRIPT)], {
    encoding: 'utf8',
    timeout: 30_000,
    env: { PATH: `${bin}:${process.env.PATH ?? '/usr/bin:/bin'}`, STATE: state, DOCKER_SETTINGS_DIR: settings, ...env },
  });
  return {
    code: ran.status,
    out: `${ran.stdout}${ran.stderr}`,
    restarts: existsSync(join(state, 'calls')) ? readFileSync(join(state, 'calls'), 'utf8').trim().split('\n') : [],
    settings: existsSync(join(settings, 'daemon.json')) ? readFileSync(join(settings, 'daemon.json'), 'utf8') : undefined,
  };
};
const has = (text: string) => writeFileSync(join(settings, 'daemon.json'), text);

describe('a second source, on a runner GitHub hosts', () => {
  it('has Docker ask the copy first, and keeps the settings GitHub gave it', () => {
    has('{ "cgroup-parent": "/actions_job" }\n');
    const ran = run(GITHUBS_RUNNER);
    expect(ran.code, ran.out).toBe(0);
    expect(JSON.parse(ran.settings!)).toEqual({ 'cgroup-parent': '/actions_job', 'registry-mirrors': [COPY] });
    expect(ran.restarts).toEqual(['systemctl restart docker']);
    expect(ran.out).toContain(`Docker asks ${COPY} for an image first`);
    expect(ran.out).not.toContain('::');
  });

  it('does so where Docker had no settings, or no folder for them', () => {
    rmSync(settings, { recursive: true });
    const ran = run(GITHUBS_RUNNER);
    expect(ran.code, ran.out).toBe(0);
    expect(JSON.parse(ran.settings!)).toEqual({ 'registry-mirrors': [COPY] });
  });

  // Each of these is a copy that could not be set. What was there comes back, and the job goes on.
  it.each([
    ['Docker does not start with the new settings', '{"cgroup-parent":"/actions_job"}', { REFUSES: '1' }, 2],
    ['Docker starts and asks no copy', '{"cgroup-parent":"/actions_job"}', { DEAF: '1' }, 2],
    ['the settings are not JSON', 'log-driver = journald', {}, 1],
  ])('gives Docker its own settings back when %s, and says so', (_, before, env, restarts) => {
    has(before);
    const ran = run({ ...GITHUBS_RUNNER, ...env });
    expect(ran.code, ran.out).toBe(0);
    expect(ran.settings!.trim()).toBe(before);
    expect(readFileSync(join(state, 'in-use'), 'utf8').trim()).toBe(before);
    expect(ran.restarts).toHaveLength(restarts);
    expect(ran.out).toContain('::warning::');
    expect(ran.out).toContain('every image comes from Docker Hub');
    expect(ran.out).not.toContain('asks https');
  });

  it('fails the job when Docker does not answer any more, and says that no test ran', () => {
    has('{}');
    const ran = run({ ...GITHUBS_RUNNER, DEAD: '1' });
    expect(ran.code).toBe(1);
    expect(ran.out).toContain('::error::');
    expect(ran.out).toContain('no test ran');
  });
});

describe('never on the machine that runs live', () => {
  it.each([
    ['the self-hosted runner', { GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'self-hosted' }],
    ['a runner that does not say whose it is', { GITHUB_ACTIONS: 'true' }],
    ['a terminal, whoever’s', {}],
    ['a terminal that only names the kind of runner', { RUNNER_ENVIRONMENT: 'github-hosted' }],
  ])('refuses on %s, changes nothing and restarts nothing', (_, env) => {
    has('{"log-driver":"local"}');
    const ran = run(env);
    expect(ran.code).toBe(1);
    expect(ran.out).toContain('Nothing was changed');
    expect(ran.settings).toBe('{"log-driver":"local"}');
    expect(ran.restarts).toEqual([]);
  });

  const calls = [...jobs].flatMap(([name, job]) => (job.steps ?? []).filter((s) => s.run?.includes('docker-hub-copy-first')).map((step) => ({ name, step })));

  it('and every step that calls it says so as well', () => {
    expect(calls.length).toBeGreaterThan(0);
    for (const { name, step } of calls) {
      expect(step.if, `${name}: the step runs on any runner the job gets`).toBe("runner.environment == 'github-hosted'");
      expect(step.run, `${name}: the step does more than this one thing`).toBe(`./${SCRIPT}`);
    }
  });

  it('is called by the workflows alone, before anything of theirs asks for an image', () => {
    const asksForAnImage = /pnpm test:integration|vitest run --project integration|atlas migrate lint/;
    const asking = [...jobs].filter(([, job]) => job.steps?.some((s) => asksForAnImage.test(s.run ?? '')));
    expect(asking.map(([name]) => name).sort()).toEqual([
      'ci.yml: integration-tests',
      'ci.yml: migration-lint',
      'nextcloud-second-major.yml: dav-suites',
    ]);
    for (const [name, job] of asking) {
      const at = job.steps!.findIndex((s) => s.run === `./${SCRIPT}`);
      expect(at, `${name} asks Docker Hub alone`).toBeGreaterThanOrEqual(0);
      expect(at, `${name} asks for an image before it asks the copy`).toBeLessThan(job.steps!.findIndex((s) => asksForAnImage.test(s.run ?? '')));
    }
    expect(calls).toHaveLength(asking.length);
  });
});

describe('a green run in which a suite skipped itself', () => {
  const steps = jobs.get('ci.yml: integration-tests')?.steps ?? [];
  const tests = steps.find((s) => s.run?.includes('pnpm test:integration'));
  const check = steps.find((s) => s.name === 'A skipped test is not a passed one');
  const report = /--outputFile\.json=(\S+?)\)?$/m.exec(tests?.run ?? '')?.[1];

  /** vitest's own report, as far as the step reads it. */
  const written = (statuses: ReadonlyArray<string>) =>
    JSON.stringify({
      numTotalTests: statuses.length,
      numPassedTests: statuses.filter((s) => s === 'passed').length,
      numFailedTests: statuses.filter((s) => s === 'failed').length,
      numPendingTests: statuses.filter((s) => s === 'skipped').length,
      numTodoTests: statuses.filter((s) => s === 'todo').length,
      testResults: [{ name: 'a.integration.test.ts', assertionResults: statuses.map((status, i) => ({ status, fullName: `the calendars copy ${i}` })) }],
    });
  const judged = (text: string | undefined) => {
    const dir = mkdtempSync(join(scratch, 'leg-'));
    if (text !== undefined) {
      mkdirSync(dirname(join(dir, report!)), { recursive: true });
      writeFileSync(join(dir, report!), text);
    }
    const ran = spawnSync('bash', ['-e', '-c', check!.run!], { cwd: dir, encoding: 'utf8', timeout: 20_000 });
    return { code: ran.status, out: `${ran.stdout}${ran.stderr}` };
  };

  it('every leg writes its report, keeps GitHub’s notes on a failed line, and reads the report afterwards', () => {
    expect(report, 'the tests write no JSON report').toBe('reports/integration.json');
    for (const kept of ['--reporter=default', '--reporter=github-actions', '--reporter=json']) expect(tests!.run).toContain(kept);
    expect(check, 'no step reads the report').toBeDefined();
    expect(steps.indexOf(check!)).toBe(steps.indexOf(tests!) + 1);
    for (const step of [tests!, check!]) {
      expect(step.if, `"${step.name}" can be left out and the job still pass`).toBeUndefined();
      expect(step['continue-on-error'], `"${step.name}" can fail and the job still pass`).toBeUndefined();
    }
  });

  it('is green when every test ran and passed', () => {
    const ran = judged(written(['passed', 'passed']));
    expect(ran.code, ran.out).toBe(0);
    expect(ran.out).toContain('Every test of this leg ran and passed.');
  });

  it.each([
    ['one test skipped itself', ['passed', 'skipped']],
    ['one is only announced', ['passed', 'todo']],
    ['no test ran at all', []],
  ])('is red when %s, and names what did not run', (_, statuses) => {
    const ran = judged(written(statuses));
    expect(ran.code).toBe(1);
    expect(ran.out).toContain('::error::Not every integration test ran and passed');
    for (const [i, status] of statuses.entries()) {
      if (status === 'passed') expect(ran.out).not.toContain(`the calendars copy ${i}`);
      else expect(ran.out).toContain(`${status}: the calendars copy ${i}`);
    }
  });

  it('is red without a report', () => {
    expect(judged(undefined).code).not.toBe(0);
  });
});
