// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DROP THAT CUT A CONNECTION ON ITS WAY OUT: an integration test dropped
 * the database it made `WITH (FORCE)`, or ran `pg_terminate_backend` over it
 * first, after ending its own pools, and every test passed while the run
 * failed (`docs/testing.md`, *Tests that failed on timing*).
 *
 * A `pg` pool's `end()` resolves once it has asked each connection to close,
 * not once the server has let it go. FORCE, or a terminate, ends a connection
 * still on its way out, which is told *terminating connection due to
 * administrator command*; a pool with no `'error'` listener throws that past
 * every test. On 2026-12-02 it failed a green run of
 * `scripts/a-jobs-role-that-owns-only-its-queue.integration.test.ts` (#2311).
 * Nine more did the same: four that dropped `WITH (FORCE)` and five that
 * terminated first. With each connection's server process held still until
 * the drop, as a loaded machine holds it, all nine failed with every test
 * green, and none does since each drops without either: Postgres then waits
 * up to five seconds for each connection to end by itself, and refuses the
 * drop when one was left open, which names a leak instead of cutting it.
 *
 * WHAT THIS HOLDS. No `*.integration.test.ts` drops a database `WITH
 * (FORCE)`, and none calls `pg_terminate_backend` but the files below, each
 * of which ends a connection on purpose, as what it tests, on a pool that
 * listens for its `'error'`. Only SQL is read: a comment that names either
 * does not count.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** `DROP DATABASE … WITH (FORCE)` (or `(FORCE)` alone), as SQL writes it. */
const FORCED_DROP = /DROP\s+DATABASE\b[^;`'"]*?\(\s*FORCE\s*\)/i;
/** A call of `pg_terminate_backend`, as SQL writes it. */
const TERMINATE = /\bpg_terminate_backend\s*\(/i;

/** The files that end a connection on purpose, and why. */
const ON_PURPOSE: Record<string, string> = {
  'apps/api/src/the-api-as-the-service-starts-it.integration.test.ts':
    "ends the running API's own connections, idle ones and one in the middle of a request, as a restart would, and holds that it goes on answering",
  'packages/scheduler/src/pg-boss/job-runner.integration.test.ts':
    "ends the runner's own pool's connections, as an operator or a restart would, and holds that the pool's 'error' listener takes it",
};

function integrationTests(): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '*.integration.test.ts'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean);
}

const FILES = integrationTests();

describe("an integration test's teardown cuts no connection", () => {
  it('finds the integration tests', () => {
    expect(FILES.length).toBeGreaterThan(50);
  });

  it.each(FILES)('%s drops no database WITH (FORCE)', (file) => {
    expect(readFileSync(join(ROOT, file), 'utf8')).not.toMatch(FORCED_DROP);
  });

  it.each(FILES.filter((file) => !(file in ON_PURPOSE)))('%s terminates no connection', (file) => {
    expect(readFileSync(join(ROOT, file), 'utf8')).not.toMatch(TERMINATE);
  });

  it.each(Object.entries(ON_PURPOSE))('%s still ends a connection on purpose: %s', (file) => {
    // An entry whose file stopped terminating, or moved, is taken off the list.
    expect(FILES).toContain(file);
    expect(readFileSync(join(ROOT, file), 'utf8')).toMatch(TERMINATE);
  });

  it('reads the SQL each refused, and not the words in a comment', () => {
    expect('await admin.query(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`);').toMatch(FORCED_DROP);
    expect("await admin.query('drop database x (force)');").toMatch(FORCED_DROP);
    expect('`SELECT pg_terminate_backend(pid) FROM pg_stat_activity`').toMatch(TERMINATE);
    expect('// this drop was WITH (FORCE), which ends any connection').not.toMatch(FORCED_DROP);
    expect('// a pg_terminate_backend before this drop').not.toMatch(TERMINATE);
    expect('await admin.query(`DROP DATABASE IF EXISTS ${db}`);').not.toMatch(FORCED_DROP);
  });
});
