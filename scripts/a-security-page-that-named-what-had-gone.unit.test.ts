// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SECURITY PAGE THAT NAMED WHAT HAD GONE (workplans 0158 and 0167,
 * 2026-12-18).
 *
 * `SECURITY.md` is where a reader learns what the project does and does not
 * do. A read of it against the tree on 2026-12-18 found two sentences the
 * tree had left behind:
 *
 * - **"the appliance's screens send no policy yet."** alpha.32 gave the
 *   appliance the managed app's Content-Security-Policy, without the sign-in
 *   host, on every answer it makes (0158 T3,
 *   `apps/selfhost/src/what-a-browser-may-do.ts`). `apps/web/README.md` said
 *   the same thing, a release late as well. A reader was told the appliance
 *   is less protected than it is.
 * - **the Trigger.dev SDK, the Trigger.dev images, ClickHouse, MinIO and the
 *   tasks' Node**, as what Dependabot ignores and what the weekly pin watch
 *   compares. alpha.18 removed Trigger.dev and everything it ran (0167 T9);
 *   fourteen releases later the page still named pins nothing carries.
 *
 * The README's *Status* said the same of the product itself: every managed
 * job "as a deployed Trigger.dev task ... there is no worker container", and
 * the managed images as `-api` and `-web`. Since alpha.18 the jobs run on
 * pg-boss in the `worker` service, whose image every release publishes.
 *
 * What this holds, each against the tree and not against a sentence:
 *
 * - while the appliance sends a policy, the page's browser line says so, says
 *   what it does not send (HSTS), and neither it nor the web README says the
 *   appliance sends none;
 * - while no stack's image line names Trigger.dev, ClickHouse or MinIO, the
 *   page's supply-chain line names none of them, nor the tasks' Node;
 * - what the page says Dependabot ignores by name, majors and the database
 *   image built where it runs, is what `.github/dependabot.yml` ignores. A
 *   new ignore of another kind fails here until the page says it;
 * - while the managed stack has a `worker` service and the images workflow
 *   publishes its image, the README says the jobs run there, on pg-boss,
 *   lists `-worker` among the managed images, and names Trigger.dev only in
 *   a sentence that says it was removed.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APPLIANCE_HEADERS } from '../apps/selfhost/src/what-a-browser-may-do.ts';

const ROOT = join(import.meta.dirname, '..');
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');

/** One bullet of SECURITY.md's Principles, by the words it opens with. Each is one line. */
function bullet(opening: string): string {
  return read('SECURITY.md').split('\n').find((line) => line.startsWith(`- **${opening}`)) ?? '';
}

/** Every image a stack file names, comments left out. */
function images(): string[] {
  const files = ['deploy/compose/managed.yml', 'deploy/compose/dev.yml', 'deploy/compose/www.yml', 'deploy/selfhost/compose.yml'];
  return files.flatMap((file) =>
    read(file)
      .split('\n')
      .map((line) => /^\s*image:\s*(\S+)/.exec(line)?.[1] ?? '')
      .filter((image) => image !== ''),
  );
}

/** Each `ignore` entry of dependabot.yml: the name, and whether it ignores majors only. */
function ignores(): { name: string; majorsOnly: boolean }[] {
  const lines = read('.github/dependabot.yml').split('\n');
  const found: { name: string; majorsOnly: boolean }[] = [];
  lines.forEach((line, at) => {
    const name = /^\s*- dependency-name:\s*(\S+)\s*$/.exec(line)?.[1];
    if (name === undefined) return;
    const next = lines[at + 1] ?? '';
    found.push({ name, majorsOnly: /^\s*update-types:\s*\["version-update:semver-major"\]\s*$/.test(next) });
  });
  return found;
}

describe('SECURITY.md and what the appliance sends a browser', () => {
  const browser = bullet('The browser');

  it('the appliance sends a policy and no HSTS, which is what the page is held to', () => {
    expect(Object.keys(APPLIANCE_HEADERS)).toContain('Content-Security-Policy');
    expect(Object.keys(APPLIANCE_HEADERS)).not.toContain('Strict-Transport-Security');
  });

  it('the browser line says the appliance is served under the policy, and what it does not send', () => {
    expect(browser, 'SECURITY.md has no Principles line that opens with "The browser"').not.toBe('');
    expect(browser).toMatch(/appliance's screens[^.]*\bsame policy\b/);
    expect(browser).toMatch(/appliance[^.]*\bno HSTS\b/);
  });

  it('neither the page nor the web README says the appliance sends no policy', () => {
    const sendsNone = /appliance(?:'s screens)? sends? no policy/;
    expect(browser).not.toMatch(sendsNone);
    expect(read('apps/web/README.md').replace(/\s+/g, ' ')).not.toMatch(sendsNone);
  });
});

describe('SECURITY.md and the pins the stacks carry', () => {
  const supply = bullet('Supply chain:');
  const gone: [string, RegExp][] = [
    ['Trigger.dev', /trigger/i],
    ['ClickHouse', /clickhouse/i],
    ['MinIO', /minio/i],
  ];

  it('no stack names an image of Trigger.dev, ClickHouse or MinIO', () => {
    const named = images();
    expect(named.length).toBeGreaterThan(5);
    for (const [name, pattern] of gone) {
      expect(named.filter((image) => pattern.test(image)), `${name} is back in a stack file: say so in SECURITY.md and take it out of this list`).toEqual([]);
    }
  });

  it('so the supply-chain line names none of them, nor the tasks they ran', () => {
    expect(supply, 'SECURITY.md has no Principles line that opens with "Supply chain:"').not.toBe('');
    for (const [name, pattern] of gone) {
      expect(pattern.test(supply), `SECURITY.md's supply-chain line still names ${name}, which no stack carries since alpha.18`).toBe(false);
    }
    expect(supply).not.toContain("the tasks' Node");
  });

  it('what it says Dependabot ignores by name is what dependabot.yml ignores', () => {
    const entries = ignores();
    expect(entries.map((entry) => entry.name)).toContain('localhost/postgres');
    const other = entries.filter((entry) => !entry.majorsOnly && entry.name !== 'localhost/postgres');
    expect(
      other.map((entry) => entry.name),
      'dependabot.yml ignores a name that is neither a major nor the database image built where it runs: say it in SECURITY.md',
    ).toEqual([]);
    expect(supply).toMatch(/ignores by name \(some major versions, and the database image[^)]*no registry serves\)/);
  });
});

describe('the README and what runs the managed jobs', () => {
  const readme = read('README.md');
  const folded = readme.replace(/\s+/g, ' ');

  it('the managed stack has a worker service, and the images workflow publishes its image', () => {
    expect(read('deploy/compose/managed.yml')).toMatch(/^ {2}worker:\s*$/m);
    expect(read('.github/workflows/images.yml')).toMatch(/^\s*image: \[api, web, selfhost, worker\]\s*$/m);
  });

  it('so the README says the jobs run on pg-boss in the worker service, and lists its image', () => {
    expect(folded).toMatch(/managed edition\*\* runs every job [^.]*on pg-boss, in the `worker` service/);
    expect(folded).toContain("the managed stack's images are `-api`, `-worker` and `-web`");
    expect(folded).not.toContain('there is no worker container');
  });

  it('and names Trigger.dev only where it says it was removed', () => {
    const sentences = folded.split(/(?<=[.;:]) /).filter((sentence) => /Trigger\.dev/.test(sentence));
    expect(sentences.length).toBeGreaterThan(0);
    for (const sentence of sentences) expect(sentence, sentence).toMatch(/\bremoved\b/);
  });
});
