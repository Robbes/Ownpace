// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LIST OF WHO WRITES KEPT PAST ITS NINETY DAYS (workplan 0188 §10 D7; ADR-0056).
 *
 * A list is kept until its person deletes it, and at most 90 days after the
 * mailbox's mail migration finished. The rule is one function of
 * `@openmig/ledger` (`pruneCorrespondentLists`, proven against a real database
 * in `a-list-that-goes-with-its-yes.integration.test.ts`). A rule nobody calls
 * deletes nothing, so this holds that both nightly clean-ups call it: the
 * managed retention job, as the system role, and the appliance's own. And
 * that what either logs of it is a count and a date, never a name.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORRESPONDENT_LIST_KEPT_DAYS } from '@openmig/ledger';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(REPO_ROOT, path), 'utf8');

describe('the list of who writes', () => {
  it('is kept ninety days after the mail migration finished, the owner’s number', () => {
    expect(CORRESPONDENT_LIST_KEPT_DAYS).toBe(90);
  });

  it.each([
    ['the managed retention job', 'apps/worker/src/jobs/managed-retention.ts'],
    ['the appliance’s nightly clean-up', 'apps/selfhost/src/index.ts'],
  ])('is cleaned up by %s, which says how many and never who', (_name, file) => {
    const source = read(file);
    const call = source.match(/const (\w+) = await pruneCorrespondentLists\(db, now\);/);
    expect(call, `${file} does not call pruneCorrespondentLists(db, now)`).not.toBeNull();
    const name = call![1]!;
    const after = source.slice(source.indexOf(call![0]));
    const logged = after.match(/log\.info\(([\s\S]*?)\);/)?.[1] ?? '';
    const interpolated = [...logged.matchAll(/\$\{([^}]*)\}/g)].map((m) => m[1]!.trim());
    expect(interpolated.length, 'the clean-up is not followed by its log line').toBeGreaterThan(0);
    for (const value of interpolated) {
      expect(value, 'the log line names more than the count and the date').toMatch(
        new RegExp(`^${name}\\.(deleted|cutoff\\.toISOString\\(\\))$`),
      );
    }
  });
});
