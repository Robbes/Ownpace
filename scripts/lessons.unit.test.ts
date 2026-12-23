// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The lessons index cannot drift from the guards it indexes.
 *
 * `docs/LESSONS.md` exists because this repository's best documentation is in
 * the headers of the guards in `scripts/` — and those can only be found BY
 * NAME. On 2026-09-01 an agent writing a Postgres probe was saved by
 * `the-check-postgres-never-made` purely because the file happened to be next
 * to something else it was reading, and on the same day it reconstructed
 * `docs/rls-guide.md` §1 and §2 from the migrations without ever finding the
 * guide. Neither was an absence of documentation. Both were an absence of a
 * ROUTE from "I am about to touch this file" to "here is what is already known
 * about it".
 *
 * So the index is GENERATED — OPERATIVE.md's reason exactly (ADR-0038): a
 * hand-written second list of what the guards cover is the thing it replaces,
 * and a summary that can disagree with its source is worse than none. This
 * regenerates and diffs.
 *
 * AND IT MAKES ONE NEW DEMAND, which is the interesting half: every guard must
 * open with a sentence worth reading. A guard with no header is a defect nobody
 * recorded — the file name says what is checked and nothing says what it cost.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GUARD_DIR = join(REPO_ROOT, 'scripts');
const GENERATOR = join(REPO_ROOT, 'scripts', 'lessons.mjs');
const LESSONS = join(REPO_ROOT, 'docs', 'LESSONS.md');

/**
 * What the index ended up SAYING about one guard.
 *
 * Read out of the generated file rather than by importing the generator's
 * extractor. Two reasons, and the second is the better one: `.mjs` has no
 * declaration file so the import needs typing machinery to say nothing; and a
 * test that calls the extractor proves the extractor works, while this proves
 * the ARTIFACT does — which is what somebody actually opens.
 */
const headlineInIndex = (text: string, guard: string): string => {
  const heading = `](../scripts/${guard})`;
  const at = text.indexOf(heading, text.indexOf('## 2. By guard'));
  if (at === -1) return '';
  const after = text.slice(text.indexOf('\n', at) + 1);
  return after.split('\n').find((l) => l.trim() !== '')?.trim() ?? '';
};

const guards = readdirSync(GUARD_DIR)
  .filter((f) => f.endsWith('.unit.test.ts'))
  .sort();

describe('LESSONS.md is build output, not a second source', () => {
  it('matches a fresh regeneration exactly — the drift guard', () => {
    // The real generator in check mode, rather than a reimplementation here:
    // a reimplementation could drift from the generator, which would guard
    // nothing. `adr-operative.unit.test.ts` says the same and does the same.
    const r = execFileSync('node', [GENERATOR, '--check'], { cwd: REPO_ROOT, encoding: 'utf8' });
    expect(r).toContain('LESSONS.md is current');
  });

  it('covers every guard in scripts/, so the index cannot go quietly stale', () => {
    // Never vacuous, and this is the assertion that catches a guard added in a
    // hurry: the file exists, the test passes, and nothing routes anybody to it.
    expect(guards.length, 'no guards found at all').toBeGreaterThan(20);
    const text = readFileSync(LESSONS, 'utf8');
    for (const guard of guards) {
      expect(text, `${guard} is not in the index`).toContain(`../scripts/${guard}`);
    }
  });
});

describe('every guard says what it is about', () => {
  it.each(guards.map((g) => [g]))('%s opens with a sentence', (guard) => {
    const line = headlineInIndex(readFileSync(LESSONS, 'utf8'), guard);
    expect(line, `${guard} has no entry in §2 at all`).not.toBe('_(no header)_');
    expect(
      line.length,
      `${guard} has no readable header.\n\n` +
        'A guard whose file name says WHAT is checked and whose header says ' +
        'nothing about\nWHY leaves the next person the filename and a shrug. ' +
        'Open it with one sentence\nnaming the defect — the other guards in ' +
        'this directory are the pattern.',
    ).toBeGreaterThan(20);
  });
});

describe('the index points at files that exist', () => {
  it('never invents a path', () => {
    // The extractor resolves bare filenames through `git ls-files`, and an
    // ambiguous basename is dropped rather than guessed. A lesson filed against
    // a path that does not exist is worse than one filed nowhere: it sends
    // somebody to look for a file, and it makes the whole index untrustworthy.
    const text = readFileSync(LESSONS, 'utf8');
    const headings = [...text.matchAll(/^### `(?<path>[^`]+)`$/gm)].map((m) => m.groups!.path!);
    expect(headings.length, 'section 1 indexes nothing').toBeGreaterThan(20);
    for (const path of headings) {
      expect(existsSync(join(REPO_ROOT, path)), `LESSONS.md lists ${path}, which is not here`).toBe(
        true,
      );
    }
  });

  it('routes the files this session actually got wrong', () => {
    // The three that cost real time on 2026-09-01, named so this index cannot
    // silently stop covering the case it was built for.
    const text = readFileSync(LESSONS, 'utf8');
    for (const path of [
      'deploy/compose/smoke-managed.sh',
      'deploy/compose/managed.yml',
      'apps/api/src/scripts/seed-managed.ts',
    ]) {
      expect(text, `nothing routes an editor of ${path}`).toContain(`### \`${path}\``);
    }
  });
});

describe('the index is a function of the tree, in the middle of a merge too', () => {
  it('counts a file in conflict once, so an index made before the merge is committed is the one after it (2026-12-23)', () => {
    // git lists an unmerged path once for the base and once for each side. Its
    // name then read as three files' name, and the index left it out as one
    // nobody could place. That index was committed with the merge, and CI was
    // red on it.
    const root = mkdtempSync(join(tmpdir(), 'lessons-merge-'));
    const git = (...args: string[]) =>
      spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' });
    const commit = (text: string) => {
      writeFileSync(join(root, 'NOTES.md'), text);
      git('add', '-A');
      expect(git('commit', '-q', '-m', 'x').status).toBe(0);
    };
    try {
      git('init', '-q', '-b', 'main');
      commit('one\n');
      git('checkout', '-q', '-b', 'side');
      commit('two\n');
      git('checkout', '-q', 'main');
      commit('three\n');
      expect(git('merge', 'side').status).toBe(1);
      expect(git('ls-files').stdout.trim().split('\n')).toEqual(['NOTES.md', 'NOTES.md', 'NOTES.md']);
      const out = execFileSync(
        'node',
        ['--input-type=module', '-e', `const g = await import(${JSON.stringify(GENERATOR)}); console.log(JSON.stringify([...g.repoIndex(${JSON.stringify(root)}).byBase]));`],
        { cwd: REPO_ROOT, encoding: 'utf8' },
      );
      expect(JSON.parse(out)).toEqual([['NOTES.md', 'NOTES.md']]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('the path pattern is built once (an outside, read-only check, PERF-4)', () => {
  it('builds it once for the whole index, not once per guard, and finds the same paths on every pass', () => {
    // The real generator, with RegExp's constructor counted for the one
    // pattern that names Dockerfile: the path pattern. A literal is not
    // counted, and neither is the copy `matchAll` makes.
    const out = execFileSync(
      'node',
      [
        '--input-type=module',
        '-e',
        `const Real = globalThis.RegExp;
         let built = 0;
         globalThis.RegExp = new Proxy(Real, {
           construct(target, args) {
             if (String(args[0]).includes('Dockerfile')) built += 1;
             return Reflect.construct(target, args);
           },
         });
         const g = await import(${JSON.stringify(GENERATOR)});
         const index = g.repoIndex();
         const guards = g.collect(undefined, index);
         const text = "read('Dockerfile'); read('scripts/lessons.mjs'); read('lessons.mjs')";
         const twice = [g.guardedPaths(text, index, 'x'), g.guardedPaths(text, index, 'x')];
         console.log(JSON.stringify({ built, guards: guards.length, twice }));`,
      ],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    );
    const { built, guards: count, twice } = JSON.parse(out.trim());
    expect(count).toBeGreaterThan(20);
    expect(built).toBe(1);
    expect(twice[0]).toContain('scripts/lessons.mjs');
    expect(twice[1]).toEqual(twice[0]);
  });
});
