#!/usr/bin/env node
// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE UNIT TESTS THAT READ WHAT CI'S CHANGE FILTER LEAVES OUT (2026-12-23).
 *
 * ci.yml's `detect-changes` selects every file git tracks but the workplans:
 * a change to a plan alone runs no unit test, since nearly every plan is read
 * by nobody but people. These tests read one all the same. Left to
 * `unit-tests` they could not go red on the pull request that breaks them, and
 * would turn the next one red instead. So `docs-hygiene`, which runs on every
 * change, runs them too, a few seconds together:
 *
 *   pnpm exec vitest run --project unit $(node scripts/readers-of-what-ci-skips.mjs)
 *
 * WHO KEEPS IT COMPLETE. `vitest.unit-reads.ts` watches what each unit test
 * opens, and fails one that opens a file the filter leaves out and is not
 * named here. It cannot see a file a child process reads: a test that runs
 * `git grep` over the tree is named here by hand.
 */

import { resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Each test, with what it reads there. */
export const READERS = {
  'scripts/a-conflict-left-in-a-file.unit.test.ts': 'every file git lists, for a merge conflict left in it (docs-hygiene runs its check by itself as well)',
  'scripts/a-doc-an-assistant-is-sent-to.unit.test.ts': "the plans the public site's llms.txt links (docs-hygiene runs its check by itself as well)",
  'scripts/a-machine-called-by-its-product-name.unit.test.ts': 'every file git lists, for one word (docs-hygiene runs its check by itself as well)',
  'scripts/a-recipe-the-env-file-could-not-answer.unit.test.ts': 'every command block under docs/ that reads a key of .env',
  'scripts/a-search-kept-past-its-year.unit.test.ts': "0139's sentence on how long a support search is kept",
  'scripts/a-signature-checked-under-either-name.unit.test.ts': 'every cosign command written down anywhere, for both repository names',
  'scripts/a-test-marker-only-a-create-writes.unit.test.ts': 'every file git tracks, for a write to one column',
  'scripts/a-version-the-tester-accepted.unit.test.ts': "0158's record that the owner kept a legal text's number under new words",
  'scripts/an-address-that-was-not-an-example.unit.test.ts': "every line git tracks, with git grep, for a private machine's address",
  'scripts/the-end-of-the-alpha-names-every-switch.unit.test.ts': "0109 and 0131, for the switches the alpha's end turns",
  'packages/connectors/src/a-checksum-the-runtime-did-not-have.unit.test.ts': 'every line git tracks, with git grep, for an import the runtime may lack',
};

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(Object.keys(READERS).join('\n'));
}
