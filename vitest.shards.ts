// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHICH SHARD AN INTEGRATION TEST RUNS IN: BY THE SECONDS IT TAKES
 * (2026-12-23).
 *
 * vitest deals the files to `--shard=N/M` by the hash of their paths, as many
 * to each and whatever they take. Two of the 127 integration tests take 260
 * and 180 seconds of the 630 that all of them take, and the hash put both in
 * the first of ci.yml's three shards. That leg took eleven minutes, the other
 * two under four, and a pull request waits for the last.
 *
 * So a file that takes long is dealt by its seconds, each to the shard with
 * the least so far, the longest first; every other file counts as `OTHERS`.
 * The unit tests keep vitest's own split: their longest file takes most of a
 * shard's time by itself, and no dealing makes that shorter.
 *
 * NO FILE CAN BE LEFT OUT BY A WRONG FIGURE. Each leg works out the whole
 * split from the same list of files and takes its own part, so every file is
 * in one shard and no more. The seconds only weigh: a stale one makes a leg
 * longer. When one leg takes minutes more than the others, its log has each
 * file's time. The guard is `scripts/two-long-files-in-one-shard.unit.test.ts`.
 */

import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * The integration tests that take ten seconds or more: the median of four runs on 2026-12-23, two on
 * each architecture. The two about a removal that was not written down were timed once, on 2026-12-24.
 */
export const LONG: Readonly<Record<string, number>> = {
  'packages/scheduler/src/pg-boss/job-runner.integration.test.ts': 260,
  'apps/worker/src/runner/worker.integration.test.ts': 180,
  'packages/core/src/dav-update-propagation.integration.test.ts': 18,
  'apps/api/src/scripts/operator-jobs.integration.test.ts': 17,
  'packages/connectors/src/webdav-source.integration.test.ts': 15,
  'packages/engines/src/a-file-larger-than-the-servers-request-limit.integration.test.ts': 15,
  'packages/connectors/src/caldav-source.integration.test.ts': 12,
  'packages/core/src/dav-sync.integration.test.ts': 12,
  'apps/worker/src/jobs/a-removal-our-own-database-did-not-write-down.integration.test.ts': 12,
  'apps/selfhost/src/a-removal-the-appliance-did-not-write-down.integration.test.ts': 11,
  'packages/connectors/src/carddav-source.integration.test.ts': 11,
};

/** What any other file adds to its shard, its loading and the gap before it included: read from the first run split so, that day. */
export const OTHERS = 1.5;

/** The files of each of `count` shards. The same for the same files, in whatever order they are listed. */
export function dealt(files: ReadonlyArray<string>, count: number): string[][] {
  const seconds = (file: string) => LONG[file] ?? OTHERS;
  const shards = Array.from({ length: count }, () => ({ seconds: 0, files: [] as string[] }));
  for (const file of [...new Set(files)].sort((a, b) => seconds(b) - seconds(a) || (a < b ? -1 : 1))) {
    const least = shards.reduce((x, y) => (y.seconds < x.seconds ? y : x));
    least.files.push(file);
    least.seconds += seconds(file);
  }
  return shards.map((s) => s.files);
}

/** vitest's own way, but for a set that has one of the long files in it: that is dealt by the seconds. */
export class ByTheSecondsTheyTake extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { root, shard } = this.ctx.config;
    const path = (file: TestSpecification) => relative(root, file.moduleId).replaceAll('\\', '/');
    if (shard === undefined || !files.some((f) => path(f) in LONG)) return super.shard(files);
    const mine = new Set(dealt(files.map(path), shard.count)[shard.index - 1]);
    return files.filter((f) => mine.has(path(f)));
  }
}
