// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A UNIT TEST THAT READS A FILE CI SKIPS IT FOR FAILS, HERE AND AT ONCE.
 *
 * ci.yml's change filter decides which changes run the unit tests. A test that
 * reads a file the filter leaves out cannot go red on the pull request that
 * changes that file alone: it merges green, and the next one is red (#772, and
 * CI run #2654). A scan of the tests' source finds a read whose path is
 * written beside it (`scripts/a-doc-a-test-reads-that-ci-skipped.unit.test.ts`)
 * and no other. This watches the reads themselves: a setup file of both unit
 * projects (`vitest.config.ts`) that notes what each test file opens under the
 * repository, and fails that file when it opened one the filter leaves out,
 * unless `scripts/readers-of-what-ci-skips.mjs` names it, whose tests
 * docs-hygiene runs on every change.
 *
 * It notes and asks nothing until the file is done, and then only when a path
 * is not selected. It does not see a read made by a child process, nor one of
 * a file git does not track, which no pull request changes.
 */

import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, expect } from 'vitest';
import { leftOut } from './scripts/change-filter.ts';
import { READERS } from './scripts/readers-of-what-ci-skips.mjs';

const ROOT = import.meta.dirname;
const opened = new Set<string>();

function note(path: unknown): void {
  const file = path instanceof URL && path.protocol === 'file:' ? fileURLToPath(path) : path;
  if (typeof file !== 'string') return;
  const rel = relative(ROOT, resolve(file));
  if (rel.startsWith('..') || isAbsolute(rel) || rel.includes('node_modules/')) return;
  opened.add(rel);
}

/** Puts a function that notes its first argument before each of these. */
function watch(on: unknown, names: ReadonlyArray<string>): void {
  const functions = on as Record<string, ((...args: unknown[]) => unknown) | undefined>;
  for (const name of names) {
    const real = functions[name];
    if (typeof real !== 'function') continue;
    const watched = function (this: unknown, ...args: unknown[]): unknown {
      note(args[0]);
      return real.apply(this, args);
    };
    // What else the function carries: util.promisify's own form of readFile, among others.
    functions[name] = Object.defineProperties(watched, Object.getOwnPropertyDescriptors(real));
  }
}

const READS = ['readFile', 'open', 'copyFile', 'cp'];
watch(fs, [...READS, ...READS.map((n) => `${n}Sync`), 'createReadStream']);
watch(fs.promises, READS);
// `import { readFileSync } from 'node:fs'` takes the watched one from here on.
syncBuiltinESMExports();

afterAll(() => {
  const test = relative(ROOT, expect.getState().testPath ?? '');
  if (Object.hasOwn(READERS, test)) return;
  const files = leftOut(opened);
  if (files.length === 0) return;
  throw new Error(
    `${test} reads ${files.slice(0, 5).join(', ')}${files.length > 5 ? ` and ${files.length - 5} more` : ''}, which ci.yml's change filter ` +
      'leaves out: a pull request that changes one of them alone runs no unit test, so this one could not go red on it. ' +
      'Name the test in READERS (scripts/readers-of-what-ci-skips.mjs), which docs-hygiene runs on every change, or, for one ' +
      'document, add it to the `files:` block of detect-changes in .github/workflows/ci.yml.',
  );
});
