// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN API THAT RUNS AS ONE PROCESS (0006 §AF, question 3: an outside, read-only
 * check of 2026-12-22).
 *
 * A Google consent begins on one request and ends on another, at the callback.
 * What joins the two lives in the API's process memory and nowhere else
 * (`ConsentFlowStore` in `apps/api/src/routes/migrations/google-consent.ts`,
 * one per process in `consent-flows.ts`): a state signed with a key the
 * process makes when it starts, taken once, gone after ten minutes. For one
 * process that is right, and a restart costs the person a second click. Two
 * processes would split it: a consent begun on one and answered on the other
 * finds no state, and the other's key does not sign it, so about every second
 * consent would fail as "not a consent we are waiting for", the hardest kind of
 * failure to read.
 *
 * The stack runs one API: one container, under a fixed `container_name`, which
 * Compose will not run twice, and `node` itself on `apps/api/src/index.ts`, with
 * no process manager or cluster forking it. This holds each of those. A second
 * instance, by `replicas`, `scale`, a global mode, a dropped `container_name`,
 * `node:cluster` or a process manager, fails here first, named; the change that
 * adds one moves the consent state to a store every instance shares.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string): string => readFileSync(join(ROOT, file), 'utf8');

interface Service {
  readonly container_name?: string;
  readonly scale?: unknown;
  readonly deploy?: { readonly replicas?: unknown; readonly mode?: unknown };
}

/** The managed stack's API service, as Compose reads it. */
function apiService(): Service {
  const doc = parseYaml(read('deploy/compose/managed.yml'), { logLevel: 'error' }) as {
    services?: Record<string, Service | null>;
  };
  const api = doc.services?.['api'];
  if (!api) throw new Error('deploy/compose/managed.yml has no `api` service');
  return api;
}

/** Every source file of the API, tests left out: they start no server. */
function apiSources(dir = 'apps/api/src'): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const path = join(dir, name);
    if (statSync(join(ROOT, path)).isDirectory()) out.push(...apiSources(path));
    else if (/\.(ts|mts|js|mjs)$/.test(name) && !/\.test\.[mc]?[jt]s$/.test(name)) out.push(path);
  }
  return out;
}

describe('the API runs as one process', () => {
  it('as one container, under a fixed name, which Compose will not run twice', () => {
    const api = apiService();
    expect(api.container_name ?? '', 'the api service lost its container_name').toMatch(/-api$/);
    expect(api.scale, 'the api service is scaled').toBeUndefined();
    expect(api.deploy?.replicas ?? 1, 'the api service runs more than one replica').toBe(1);
    expect(api.deploy?.mode, 'the api service runs on every node').not.toBe('global');
  });

  it('as node itself, on the API entry, with no process manager in front', () => {
    const dockerfile = read('apps/api/Dockerfile');
    expect(dockerfile).toMatch(/^ENTRYPOINT \["\/nodejs\/bin\/node"\]$/m);
    expect(dockerfile).toMatch(/^CMD \["apps\/api\/src\/index\.ts"\]$/m);
    const pkg = JSON.parse(read('apps/api/package.json')) as Record<string, Record<string, string> | undefined>;
    const deps = Object.keys({ ...pkg['dependencies'], ...pkg['devDependencies'] });
    expect(deps.filter((d) => /^(pm2|throng|cluster|forever|naught)$/.test(d))).toEqual([]);
  });

  it('and forks no copy of itself', () => {
    const forking = apiSources().filter((file) =>
      /from\s+['"](node:)?cluster['"]|require\(\s*['"](node:)?cluster['"]\s*\)|\breusePort\s*:\s*true/.test(read(file)),
    );
    expect(forking.map((f) => relative(ROOT, join(ROOT, f)))).toEqual([]);
  });

  it('holds a consent in process memory, the reason it must', () => {
    expect(read('apps/api/src/routes/migrations/consent-flows.ts')).toMatch(
      /^export const consentFlows = new ConsentFlowStore\(\);$/m,
    );
    expect(read('apps/api/src/routes/migrations/google-consent.ts')).toMatch(
      /private readonly key = randomBytes\(32\);\n\s*private readonly pending = new Map</,
    );
  });
});
