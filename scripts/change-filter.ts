// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH CHANGES RUN THE TESTS: the patterns of ci.yml's `detect-changes`, read
 * from the workflow, and whether they select a path. For the guard that holds
 * the filter (`a-doc-a-test-reads-that-ci-skipped`) and for the setup that
 * watches what the unit tests open (`vitest.unit-reads.ts`), so that both read
 * it the same way.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO_ROOT = join(import.meta.dirname, '..');

/** The patterns `detect-changes` selects on, from the workflow itself. */
export function filterPatterns(yml = readFileSync(join(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8')): ReadonlyArray<string> {
  // The first `files: |` block scalar is detect-changes'. Its lines are
  // patterns; a `#` line there is a PATTERN, which is why the workflow keeps
  // its comments outside the block — and why this reads until the indent ends.
  const start = yml.indexOf('files: |');
  if (start < 0) throw new Error('ci.yml has no `files: |` block — detect-changes was restructured');
  const out: string[] = [];
  for (const line of yml.slice(start).split('\n').slice(1)) {
    if (!/^\s{12}\S/.test(line)) break;
    out.push(line.trim());
  }
  return out;
}

/** Would any filter pattern select this repo-relative path? */
export function selectedBy(patterns: ReadonlyArray<string>, path: string): boolean {
  return patterns.some((p) => {
    // The forms this filter actually uses: `**.md`-style suffix matches,
    // directory prefixes, and `*` within a name. Deliberately not a general
    // glob engine — a hand-rolled one would be the third thing that can be
    // wrong.
    if (p.startsWith('**')) return path.endsWith(p.slice(2));
    if (p.endsWith('/**')) return path.startsWith(p.slice(0, -2));
    if (p.includes('*')) {
      const re = new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`);
      return re.test(path);
    }
    return p === path;
  });
}

/** Of these paths, the files git tracks that no pattern selects. A directory stands for the files in it. */
export function leftOut(paths: Iterable<string>, patterns = filterPatterns()): string[] {
  const unselected = [...paths].filter((p) => p !== '' && !selectedBy(patterns, p));
  if (unselected.length === 0) return [];
  return execFileSync('git', ['--literal-pathspecs', 'ls-files', '--', ...unselected], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\n')
    .filter((f) => f !== '' && !selectedBy(patterns, f))
    .sort();
}
