// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO LONG FILES IN ONE SHARD (2026-12-23).
 *
 * A pull request runs the integration tests on three runners for each
 * architecture, and vitest deals the files to them by the hash of their paths,
 * as many to each. Two of the 127 files take 260 and 180 seconds where all of
 * them take some 630, and the hash put both in the first shard: that leg took
 * eleven minutes, the other two under four, and `ci-complete` waits for the
 * last. More runners would not have helped, since a hash that puts two files
 * together does so again with four.
 *
 * `vitest.shards.ts` deals them by the seconds they take. This holds:
 *
 *  1. EVERY FILE IS IN ONE SHARD, for the integration tests git tracks, in
 *     whatever order they are listed and over any number of shards. A file
 *     that no leg runs is the one thing a split may never do, and nothing
 *     would show it (`a-shard-nobody-ran` holds that every shard is started).
 *  2. THE FILES THAT TAKE OVER A MINUTE ARE KEPT APART, over as many shards as
 *     ci.yml starts, and no shard has more than its share but the one whose
 *     single file is longer than that.
 *  3. VITEST TAKES IT: the root configuration names it, and vitest's own run
 *     over a small set of files gives each leg its part, once. A set with none
 *     of the long files in it, as the unit suite's is, is split as vitest
 *     splits it.
 *  4. THE SECONDS ARE OF FILES THAT ARE THERE. They only weigh, so a stale one
 *     makes a leg longer and fails nothing here.
 */

import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import config from '../vitest.config.ts';
import { ByTheSecondsTheyTake, LONG, OTHERS, dealt } from '../vitest.shards.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = execFileSync('git', ['ls-files', '--', '*.integration.test.ts'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');

/** How many shards a pull request splits the integration tests over, from ci.yml's matrix. */
const SHARDS = (() => {
  const jobs = (parseYaml(readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')) as { jobs: Record<string, { strategy?: { matrix?: { shard?: unknown } } }> }).jobs;
  const lists = [...String(jobs['integration-tests']!.strategy!.matrix!.shard).matchAll(/fromJSON\('(\[[^']*\])'\)/g)].map((m) => JSON.parse(m[1]!) as string[]);
  return Math.max(...lists.map((l) => l.length));
})();

const secondsOf = (files: ReadonlyArray<string>) => files.reduce((n, f) => n + (LONG[f] ?? OTHERS), 0);

describe('the integration tests, dealt by the seconds they take', () => {
  it('puts every file in one shard and no more, whatever the order of the list and the number of shards (1)', () => {
    expect(FILES.length).toBeGreaterThan(100);
    for (const count of [1, 2, 3, 4, 7, FILES.length + 2]) {
      const shards = dealt(FILES, count);
      expect(shards).toHaveLength(count);
      expect(shards.flat().sort(), `${count} shards`).toEqual([...FILES].sort());
      // Each leg works the split out for itself, from a list that may come in another order.
      expect(dealt([...FILES].reverse(), count), `${count} shards, the list the other way round`).toEqual(shards);
    }
  });

  it('keeps the files that take over a minute apart, and gives no shard more than its share (2)', () => {
    expect(SHARDS).toBeGreaterThan(1);
    const shards = dealt(FILES, SHARDS);
    const longest = Math.max(...Object.values(LONG));
    for (const files of shards) {
      expect(files.filter((f) => (LONG[f] ?? 0) > 60).length, files.filter((f) => f in LONG).join(', ')).toBeLessThanOrEqual(1);
      expect(secondsOf(files)).toBeLessThanOrEqual(Math.max(longest, secondsOf(FILES) / SHARDS) + 10);
    }
  });

  it('has the seconds of files that are in the tree (4)', () => {
    expect(Object.keys(LONG).filter((f) => !FILES.includes(f)), 'vitest.shards.ts has the seconds of files that are gone or renamed').toEqual([]);
    for (const [file, seconds] of Object.entries(LONG)) expect(seconds, file).toBeGreaterThanOrEqual(10);
  });
});

describe('vitest takes the split (3)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'two-long-files-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** The files each leg of `count` runs, by vitest itself, over a tree of these files. */
  function legs(name: string, files: ReadonlyArray<string>, count: number, sequencer: boolean): string[][] {
    const root = join(dir, name);
    for (const f of files) {
      mkdirSync(dirname(join(root, f)), { recursive: true });
      writeFileSync(join(root, f), "it('passes', () => {});\n");
    }
    symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'));
    writeFileSync(
      join(root, 'vitest.config.mjs'),
      `import { ByTheSecondsTheyTake } from ${JSON.stringify(join(ROOT, 'vitest.shards.ts'))};\nexport default { test: { globals: true, include: ['**/*.test.ts'], ${sequencer ? 'sequence: { sequencer: ByTheSecondsTheyTake }' : ''} } };\n`,
    );
    return Array.from({ length: count }, (_, i) => {
      const report = join(root, `leg-${i + 1}.json`);
      const ran = spawnSync(process.execPath, [join(ROOT, 'node_modules/vitest/vitest.mjs'), 'run', '--root', root, `--shard=${i + 1}/${count}`, '--reporter=json', `--outputFile=${report}`], { cwd: root, encoding: 'utf8' });
      expect(ran.status, ran.stdout + ran.stderr).toBe(0);
      return (JSON.parse(readFileSync(report, 'utf8')) as { testResults: Array<{ name: string }> }).testResults.map((r) => r.name.slice(r.name.indexOf(`/${name}/`) + name.length + 2)).sort();
    });
  }

  it('is named by the configuration every suite runs with', () => {
    expect((config as { test?: { sequence?: { sequencer?: unknown } } }).test?.sequence?.sequencer).toBe(ByTheSecondsTheyTake);
  });

  it('runs each file in one leg, the two longest in two of them', () => {
    const [first, second] = Object.entries(LONG).sort(([, a], [, b]) => b - a).map(([f]) => f);
    const files = [first!, second!, ...['a', 'b', 'c', 'd', 'e'].map((x) => `packages/${x}/src/${x}.integration.test.ts`)];
    const ran = legs('long', files, 3, true);
    expect(ran.flat().sort()).toEqual([...files].sort());
    expect(ran).toEqual(dealt(files, 3).map((s) => [...s].sort()));
    expect(ran.map((l) => l.filter((f) => f === first || f === second).length)).toEqual([1, 1, 0]);
  }, 60_000);

  it('splits a set with none of them in it as vitest does by itself', () => {
    const files = ['a', 'b', 'c', 'd', 'e'].map((x) => `packages/${x}/src/${x}.unit.test.ts`);
    const ran = legs('short', files, 2, true);
    expect(ran.flat().sort()).toEqual(files);
    expect(ran).toEqual(legs('plain', files, 2, false));
  }, 60_000);
});
