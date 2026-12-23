// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FIXTURE UUID THE COLLISION GUARD COULD NOT SEE (an outside, read-only
 * check of 2026-12-01, RSK-01 F16).
 *
 * `scripts/check-fixture-uuid-collisions.sh` is CI's guard against two
 * integration test files writing the same row id into the one shared test
 * database, where each corrupts the other's fixture in silence. It had two
 * blind spots. It matched lower-case UUIDs only, so `AAAAAAAA-…` in one file
 * and `aaaaaaaa-…` in another, which Postgres reads as one uuid, passed; and it
 * scanned `packages/` and `apps/` only, so `scripts/*.integration.test.ts`,
 * which run against the same database, were never read.
 *
 * Each case below builds a small tree with one collision in one blind spot,
 * runs a copy of the script whose root is that tree, and expects exit 1; and
 * a tree whose only repeat is under `node_modules`, which is nobody's fixture,
 * still passes.
 *
 * And the script takes its own two temporary files away, in a temporary
 * directory whose name has a space too (2026-12-23): it handed `rm` the names
 * without quotes, so there it left both and asked for pieces of their path.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'check-fixture-uuid-collisions.sh');

const made: string[] = [];
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

/** A repository-shaped tree holding these files, and the script under its `scripts/`. */
function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'ownpace-uuid-guard-'));
  made.push(root);
  mkdirSync(join(root, 'scripts'), { recursive: true });
  copyFileSync(SCRIPT, join(root, 'scripts/check-fixture-uuid-collisions.sh'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

function guard(root: string): { status: number | null; out: string } {
  const run = spawnSync('bash', [join(root, 'scripts/check-fixture-uuid-collisions.sh')], {
    encoding: 'utf-8',
  });
  return { status: run.status, out: `${run.stdout}${run.stderr}` };
}

const fixture = (id: string) => `const TENANT = '${id}';\n`;

describe('a collision in each place the guard did not look', () => {
  it('one file in upper case, the other in lower case: the same uuid to Postgres', () => {
    const root = tree({
      'packages/ledger/src/a.integration.test.ts': fixture('5A0B0000-0000-4000-8000-0000000000AA'),
      'apps/api/src/b.integration.test.ts': fixture('5a0b0000-0000-4000-8000-0000000000aa'),
    });
    const { status, out } = guard(root);
    expect(status, out).toBe(1);
    // Reported once, lower-cased, with both files.
    expect(out).toContain('UUID: 5a0b0000-0000-4000-8000-0000000000aa');
    expect(out).toContain('packages/ledger/src/a.integration.test.ts');
    expect(out).toContain('apps/api/src/b.integration.test.ts');
  });

  it('both files in upper case', () => {
    const root = tree({
      'packages/ledger/src/a.integration.test.ts': fixture('5C0D0000-0000-4000-8000-0000000000CC'),
      'packages/core/src/b.integration.test.ts': fixture('5C0D0000-0000-4000-8000-0000000000CC'),
    });
    const { status, out } = guard(root);
    expect(status, out).toBe(1);
  });

  it('one of them under scripts/, which runs against the same database', () => {
    const root = tree({
      'scripts/a-guard.integration.test.ts': fixture('5e0f0000-0000-4000-8000-0000000000ee'),
      'packages/ledger/src/b.integration.test.ts': fixture('5e0f0000-0000-4000-8000-0000000000ee'),
    });
    const { status, out } = guard(root);
    expect(status, out).toBe(1);
    expect(out).toContain('scripts/a-guard.integration.test.ts');
  });
});

describe('what it leaves behind', () => {
  it('nothing, and it touches no file but its own, in a temporary directory whose name has a space', () => {
    const root = tree({ 'packages/ledger/src/a.integration.test.ts': fixture('5f400000-0000-4000-8000-000000000003') });
    const temp = join(root, 'a b');
    mkdirSync(temp);
    // What the pieces of an unquoted path would name.
    writeFileSync(join(root, 'a'), 'somebody else’s');
    const run = spawnSync('bash', [join(root, 'scripts/check-fixture-uuid-collisions.sh')], { encoding: 'utf-8', env: { ...process.env, TMPDIR: temp } });
    expect(run.status, `${run.stdout}${run.stderr}`).toBe(0);
    expect(readdirSync(temp)).toEqual([]);
    expect(readdirSync(root)).toContain('a');
  });
});

describe('what is still no collision', () => {
  it('a repeat under node_modules, at any depth, is nobody’s fixture', () => {
    const id = '5f100000-0000-4000-8000-0000000000ff';
    const root = tree({
      'packages/ledger/src/a.integration.test.ts': fixture(id),
      'node_modules/some-package/b.integration.test.ts': fixture(id),
      'packages/ledger/node_modules/other/c.integration.test.ts': fixture(id.toUpperCase()),
    });
    const { status, out } = guard(root);
    expect(status, out).toBe(0);
  });

  it('one uuid used many times within one file', () => {
    const id = '5f200000-0000-4000-8000-000000000001';
    const root = tree({
      'packages/ledger/src/a.integration.test.ts': fixture(id) + fixture(id.toUpperCase()),
      'scripts/b.integration.test.ts': fixture('5f300000-0000-4000-8000-000000000002'),
    });
    const { status, out } = guard(root);
    expect(status, out).toBe(0);
  });
});
