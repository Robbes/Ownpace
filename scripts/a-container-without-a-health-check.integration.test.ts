// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CONTAINER WITHOUT A HEALTH CHECK, AS A REAL DOCKER DESCRIBES IT (workplan 0187).
 *
 * The deploy's scripts ask Docker how a container is, its health included, and
 * the sign-in service has no health check. Docker fills a `--format` template
 * from its own type first, where such a container has an empty `Health`. One
 * field that type does not know sends the whole template to the raw JSON
 * instead, where the container has no `Health` at all, and
 * `{{if .State.Health}}` is an error, not a no.
 *
 * `deploy-check.sh` named one such field, the CPUs in the JSON's spelling, so
 * its `after` could not read the sign-in service on the first deploy it
 * checked (2026-12-24): *STOP images*, with nothing wrong. The stand-in for
 * Docker in `a-deploy-that-checks-itself.unit.test.ts` had answered what the
 * script's writer believed. This file asks the real one, with every question
 * the scripts in `deploy/compose` ask about a container's health.
 *
 * The containers are the harness's own Postgres image, which is on the machine
 * already, asleep instead of serving. They go away by themselves.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE = join(ROOT, 'deploy/compose');

const docker = (...args: string[]) => spawnSync('docker', args, { encoding: 'utf8', timeout: 60_000 });

/** CI always has Docker, so there a missing one is a failure and never a skip. */
const HAVE_DOCKER = docker('version', '--format', '{{.Server.Version}}').status === 0;

/** Each `--format` in deploy/compose that asks for a container's health. */
const QUESTIONS = readdirSync(COMPOSE)
  .filter((file) => file.endsWith('.sh'))
  .flatMap((file) =>
    [...readFileSync(join(COMPOSE, file), 'utf8').matchAll(/'([^'\n]*\{\{if \.State\.Health\}\}[^'\n]*)'/g)].map((m) => ({
      file,
      format: m[1]!,
    })),
  );

const IMAGE = /new GenericContainer\('(postgres:[^']+)'\)/.exec(
  readFileSync(join(ROOT, 'packages/testing/src/testcontainers-setup.ts'), 'utf8'),
)?.[1];

const id = randomBytes(4).toString('hex');
const WITHOUT = `ownpace-test-no-health-check-${id}`;
const WITH = `ownpace-test-health-check-${id}`;

function start(name: string, ...more: string[]): void {
  if (!IMAGE) throw new Error('packages/testing/src/testcontainers-setup.ts names no postgres image to start');
  const limits = ['--user', '70:70', '--cpus', '1.5', '--memory', '64m'];
  const r = docker('run', '-d', '--rm', '--name', name, ...limits, '--entrypoint', 'sleep', ...more, IMAGE, '300');
  if (r.status !== 0) throw new Error(`docker run ${name}: ${r.stderr}`);
}

describe.skipIf(!HAVE_DOCKER && !process.env.CI)('a container without a health check', () => {
  beforeAll(() => {
    start(WITHOUT);
    start(WITH, '--health-cmd', 'true', '--health-interval', '1s');
  }, 120_000);

  afterAll(() => {
    docker('rm', '-f', WITHOUT, WITH);
  });

  it('is described by a real Docker for every question a deploy script asks', () => {
    // Read from the scripts: a pattern that finds none would prove nothing.
    expect(QUESTIONS.map((q) => q.file)).toEqual(expect.arrayContaining(['bootstrap-managed.sh', 'deploy-check.sh', 'www-live.sh']));

    const answers = QUESTIONS.map(({ file, format }) => {
      const r = docker('container', 'inspect', '--format', format, WITHOUT);
      return { file, status: r.status, said: r.stderr.trim() };
    });
    expect(answers).toEqual(QUESTIONS.map(({ file }) => ({ file, status: 0, said: '' })));
  });

  it('reads as running, with no health and its own limits, in deploy-check.sh’s own line', () => {
    const { format } = QUESTIONS.find((q) => q.file === 'deploy-check.sh')!;
    const lineOf = (name: string) => docker('container', 'inspect', '--format', format, name).stdout.trim().split('|');

    const [image, status, health, started, cpus, memory, user] = lineOf(WITHOUT);
    expect({ image, status, health, cpus, memory, user }).toEqual({
      image: IMAGE,
      status: 'running',
      health: 'none',
      cpus: '1500000000',
      memory: String(64 * 1024 * 1024),
      user: '70:70',
    });
    expect(Date.parse(started!)).toBeGreaterThan(0);

    // The one that has a health check says how it is, in the same place.
    expect(['starting', 'healthy']).toContain(lineOf(WITH)[2]);
  });
});
