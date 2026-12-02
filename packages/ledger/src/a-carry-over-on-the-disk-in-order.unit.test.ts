// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CARRY-OVER ON THE DISK, IN ORDER (workplan 0181 §3.3).
 *
 * What keeps a carry-over safe across a crash is in calls whose absence no other test would see:
 * the copy checked against the directory it was taken from, the new cluster flushed before the
 * mark that vouches for it, the data root flushed before, between and after the swap's two
 * renames, and each rename tried again where Windows refuses one for a moment. Each call is
 * watched here, through the module that makes them, so that removing one fails a test.
 */

import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const seen = vi.hoisted(() => ({
  calls: [] as string[],
  /** The read copy of the carry-over watched: whether it is there says which side of the copy a look is. */
  readCopy: '',
  /** A code the swap's renames are refused with, as Windows refuses one while a file is held open. */
  refuseRenames: null as string | null,
  /** The second look at the directory finds a file changed, as a process writing it meanwhile would. */
  changeTheDirectory: false,
}));

vi.mock('./pglite-directory.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./pglite-directory.ts')>();
  const fs = await import('node:fs');
  return {
    ...real,
    fileSnapshot: (dir: string) => {
      const after = fs.existsSync(seen.readCopy);
      seen.calls.push(`fileSnapshot ${dir}, ${after ? 'after' : 'before'} the copy`);
      const snapshot = real.fileSnapshot(dir);
      if (after && seen.changeTheDirectory) snapshot.set('base/5/2619', '8192 written meanwhile');
      return snapshot;
    },
    flushTree: (...args: Parameters<typeof real.flushTree>) => {
      seen.calls.push(`flushTree ${args[0]}`);
      real.flushTree(...args);
    },
    writeFileDurably: (...args: Parameters<typeof real.writeFileDurably>) => {
      seen.calls.push(`writeFileDurably ${args[0]}`);
      real.writeFileDurably(...args);
    },
    flushDirectory: (...args: Parameters<typeof real.flushDirectory>) => {
      seen.calls.push(`flushDirectory ${args[0]}`);
      real.flushDirectory(...args);
    },
    renameSoon: async (...args: Parameters<typeof real.renameSoon>) => {
      seen.calls.push(`renameSoon ${args[0]} -> ${args[1]}`);
      if (seen.refuseRenames !== null) {
        throw Object.assign(new Error(`${seen.refuseRenames}: resource busy or locked, rename`), { code: seen.refuseRenames });
      }
      await real.renameSoon(...args);
    },
  };
});

import { PGlite as PGlite18 } from 'pglite-postgres18';
import { carryOver } from './pglite-carry-over.ts';
import { attemptAt, pgliteLayout } from './pglite-directory.ts';
import { PgliteNotReady, readyPgliteDirectory } from './pglite-ready.ts';

const quiet = { info: () => {}, warn: () => {} };
const SUMMARY = { fromVersion: '18.7', toVersion: '19.0', tables: 1, rows: 2, sequences: 0, migrations: 0, carrySeconds: 1, checkSeconds: 1, bytesBefore: 1, bytesAfter: 1, sameButPrinted: [] };

let scratch: string;
beforeAll(() => {
  scratch = mkdtempSync(join(tmpdir(), 'carry-over-in-order-'));
});
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function freshRoot(): string {
  return mkdtempSync(join(scratch, 'root-'));
}

/** A carry-over's program that agrees at once, and writes down what it was given. */
function agreeingCarryOver(root: string): { script: string; input: () => { to: string } } {
  const record = join(root, 'input.json');
  const script = join(root, 'a-carry-over-that-agrees.mjs');
  writeFileSync(
    script,
    `import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const input = JSON.parse(process.argv[2]);
writeFileSync(${JSON.stringify(record)}, JSON.stringify(input));
mkdirSync(input.to, { recursive: true });
writeFileSync(join(input.to, 'PG_VERSION'), '19\\n');
const summary = ${JSON.stringify(SUMMARY)};
writeFileSync(input.verified, JSON.stringify(summary));
process.stdout.write('PGLITE-CARRY-OVER-RESULT ' + JSON.stringify({ ok: true, summary }) + '\\n');
`,
  );
  return { script, input: () => JSON.parse(readFileSync(record, 'utf8')) as { to: string } };
}

describe('a carry-over on the disk, in order', () => {
  it('checks its copy against the directory it was taken from, and flushes the new cluster before the mark', async () => {
    const root = freshRoot();
    const from = join(root, 'pglite');
    const old = new PGlite18(from);
    await old.exec(`CREATE TABLE t (id int PRIMARY KEY, v text); INSERT INTO t VALUES (1, 'a'), (2, 'b');`);
    await old.close();
    const work = pgliteLayout(from).work;
    const attempt = attemptAt(join(work, 'attempt-20261202T090000Z-0000000a'));
    mkdirSync(attempt.dir, { recursive: true });
    seen.readCopy = attempt.readCopy;
    seen.calls.length = 0;

    await carryOver({ from, readCopy: attempt.readCopy, to: attempt.newCluster, verified: attempt.verified });

    expect(seen.calls).toEqual([
      `fileSnapshot ${from}, before the copy`,
      `fileSnapshot ${from}, after the copy`,
      `flushTree ${attempt.newCluster}`,
      `writeFileDurably ${attempt.verified}`,
      `flushDirectory ${work}`,
    ]);
  }, 120_000);

  it('stops at a copy the directory changed under, before it opens either engine or writes anything', async () => {
    const root = freshRoot();
    const from = join(root, 'pglite');
    mkdirSync(join(from, 'base', '5'), { recursive: true });
    writeFileSync(join(from, 'PG_VERSION'), '18\n');
    writeFileSync(join(from, 'base', '5', '2619'), 'x'.repeat(8192));
    const work = pgliteLayout(from).work;
    const attempt = attemptAt(join(work, 'attempt-20261202T090000Z-0000000b'));
    mkdirSync(attempt.dir, { recursive: true });
    seen.readCopy = attempt.readCopy;
    seen.calls.length = 0;
    seen.changeTheDirectory = true;
    try {
      await expect(
        carryOver({ from, readCopy: attempt.readCopy, to: attempt.newCluster, verified: attempt.verified }),
      ).rejects.toThrow(/changed while it was copied \(base\/5\/2619/);
    } finally {
      seen.changeTheDirectory = false;
    }
    expect(seen.calls).toEqual([`fileSnapshot ${from}, before the copy`, `fileSnapshot ${from}, after the copy`]);
    expect(existsSync(attempt.newCluster)).toBe(false);
    expect(existsSync(attempt.verified)).toBe(false);
  });

  it('flushes the data root before, between and after the swap\'s two renames, each tried again where Windows refuses one', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    mkdirSync(dir);
    writeFileSync(join(dir, 'PG_VERSION'), '18\n');
    const layout = pgliteLayout(dir);
    const { script, input } = agreeingCarryOver(root);
    seen.calls.length = 0;

    const ready = await readyPgliteDirectory({ dir, log: quiet, carryOverScript: script });

    expect(seen.calls).toEqual([
      // The work area's own entry first: a rename the disk had before it would leave the kept
      // directory, and no checked database beside it.
      `flushDirectory ${layout.root}`,
      `renameSoon ${layout.dir} -> ${ready.carriedOver!.kept}`,
      `flushDirectory ${layout.root}`,
      `renameSoon ${input().to} -> ${layout.dir}`,
      `flushDirectory ${layout.root}`,
    ]);
  });

  it('says how to finish the move when the finishing rename is refused, and not to start the release before meanwhile', async () => {
    const root = freshRoot();
    const dir = join(root, 'pglite');
    const layout = pgliteLayout(dir);
    const kept = join(layout.root, 'pglite.postgresql-18-20261202T080000Z');
    mkdirSync(kept);
    writeFileSync(join(kept, 'PG_VERSION'), '18\n');
    const attempt = attemptAt(join(layout.work, 'attempt-20261202T075900Z-00000000'));
    mkdirSync(attempt.newCluster, { recursive: true });
    writeFileSync(join(attempt.newCluster, 'PG_VERSION'), '19\n');
    writeFileSync(attempt.verified, JSON.stringify(SUMMARY));

    seen.refuseRenames = 'EBUSY';
    let refused: unknown;
    try {
      refused = await readyPgliteDirectory({ dir, log: quiet }).catch((e: unknown) => e);
    } finally {
      seen.refuseRenames = null;
    }

    expect(refused).toBeInstanceOf(PgliteNotReady);
    const message = (refused as Error).message;
    expect(message).toContain(attempt.newCluster);
    expect(message).toContain('EBUSY');
    expect(message).toContain(process.platform === 'win32' ? 'a virus scanner' : 'a mount point of its own');
    expect(message).toContain('Do not start the release before this one until then');
    // Nothing moved, nothing removed: the next start finishes it.
    expect(existsSync(attempt.newCluster)).toBe(true);
    expect(existsSync(attempt.verified)).toBe(true);
    expect(existsSync(kept)).toBe(true);
  });
});
