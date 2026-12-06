// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASS QUEUED BEFORE THE TAKE-BACK (E2E (managed) #659 and #661, 2026-12-05
 * and 2026-12-06).
 *
 * The grant-that-copies section of the managed smoke takes its migrations
 * back at its end, and an earlier run's at its start: it pauses each, waits
 * until no pass of them is running, and deletes them. But the sync tick queues
 * a pass for a migration that has never had one as soon as it can, and a pass
 * that is queued has no status row yet. Taken back before it started, such a
 * pass found its migration gone, failed at its run row's mapping on every
 * attempt, and the smoke's pg-boss section failed the run: one `run-delta-sync`
 * job of the run's own organisations, failed after a retry.
 *
 * `gc_settled` now waits for the section's jobs on pg-boss too, by the mapping
 * id each carries in its payload. These tests run it exactly as the smoke has
 * it, with `q` answering as the database would.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = readFileSync(join(REPO, 'deploy/compose/smoke-managed.sh'), 'utf8');

/** A function the smoke defines, exactly as written there. */
function defined(name: string): string {
  const block = new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}$`, 'm').exec(script);
  if (!block) throw new Error(`smoke-managed.sh no longer defines ${name}()`);
  return block[0];
}

/**
 * `gc_settled`, run with `q` answering: no pass running, and `queuedFor` polls
 * with one of the section's jobs still on pg-boss. Its exit code, and every SQL
 * statement it handed `q`.
 */
function settle(queuedFor: number, polls: number): { code: number; sql: string[] } {
  const dir = mkdtempSync(join(tmpdir(), 'gc-settled-'));
  try {
    const log = join(dir, 'sql.log');
    const count = join(dir, 'count');
    writeFileSync(count, '0');
    const harness = [
      'set -u',
      `POLLS=${polls}`,
      'POLL_SLEEP=0',
      "APPLY_TENANT='t-apply'",
      "GC_PREFIX='smoke gc'",
      `GC_OURS="tenant_id = '\${APPLY_TENANT}'"`,
      // q's own SQL, one statement a line; a counter in a file, since q runs
      // in a command substitution's subshell.
      'q() {',
      `  printf '%s\\n' "$1" >> '${log}'`,
      '  case "$1" in',
      '    *pgboss.job*)',
      `      n=$(( $(cat '${count}') + 1 )); echo "$n" > '${count}'`,
      `      if [ "$n" -le ${queuedFor} ]; then echo 1; else echo 0; fi ;;`,
      '    *) echo 0 ;;',
      '  esac',
      '}',
      defined('gc_settled'),
      'gc_settled',
    ].join('\n');
    let code = 0;
    try {
      execFileSync('bash', ['-c', harness], { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      code = (err as { status?: number }).status ?? 1;
    }
    const sql = readFileSync(log, 'utf8').split('\n').filter((l) => l !== '');
    return { code, sql };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('the take-back waits for a pass the sync tick queued (E2E (managed) #659, #661)', () => {
  it('waits while one of the section’s jobs is still on pg-boss, and settles once none is', () => {
    const { code, sql } = settle(2, 10);
    expect(code).toBe(0);
    // Asked three times: twice still queued, then settled.
    expect(sql.filter((s) => s.includes('pgboss.job'))).toHaveLength(3);
    expect(sql.filter((s) => s.includes("state = 'in_progress'"))).toHaveLength(3);
  });

  it('settles at once when nothing is running and nothing is queued', () => {
    const { code, sql } = settle(0, 10);
    expect(code).toBe(0);
    expect(sql.filter((s) => s.includes('pgboss.job'))).toHaveLength(1);
  });

  it('gives up, as it did for a running pass, when a job stays queued past its polls', () => {
    const { code, sql } = settle(99, 3);
    expect(code).toBe(1);
    expect(sql.filter((s) => s.includes('pgboss.job'))).toHaveLength(3);
  });

  it('reads only the section’s own jobs that could still start: by the mapping id in their payload', () => {
    const queued = settle(0, 1).sql.find((s) => s.includes('pgboss.job'));
    expect(queued).toContain("j.state IN ('created', 'retry', 'active')");
    expect(queued).toContain(
      "j.data->'payload'->>'mappingId' IN (SELECT id::text FROM mailbox_mapping WHERE tenant_id = 't-apply' AND name LIKE 'smoke gc%')",
    );
    // q hands its SQL to a shell inside double quotes (pgboss_jobs says so).
    expect(queued).not.toMatch(/[$"`]/);
  });

  it('is what the take-back waits on, after the pause and before anything is deleted', () => {
    const takeBack = defined('gc_take_back');
    const pause = takeBack.indexOf('"status":"paused"');
    const settled = takeBack.indexOf('gc_settled ||');
    const deleted = takeBack.indexOf('http DELETE');
    expect(pause).toBeGreaterThan(-1);
    expect(settled).toBeGreaterThan(pause);
    expect(deleted).toBeGreaterThan(settled);
  });
});
