// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FILE TOO SLOW FOR ONE PASS STARTED AGAIN ON EVERY PASS (workplan 0143 T4,
 * the half below the limit; 2026-12-23).
 *
 * A managed pass is ended by its runner after an hour, and a file is copied in
 * one go. One under the limit of 10 GB that is still being copied when the hour
 * is up started again from its first byte on the next pass, and the one after.
 * Every pass took its hour, the file never arrived, and nobody was told: a
 * process that is killed records no failure.
 *
 * The real `runFileSync`, on a clock the test moves, over a destination that
 * takes as long for a file as the test says. A pass that is still going after
 * its hour is gone: nothing it had not finished happens any more.
 *
 *  - after three such passes the file is not started again: it is parked as a
 *    `too_large` decision, with the sentence, and every other file is copied;
 *  - a pass that finishes the file, or fails it, begins the count again, and so
 *    does *Try again*;
 *  - a file that had less than half an hour of a pass, and a pass that ended
 *    before its hour (a deploy), count for nothing;
 *  - a pass with no deadline, as on the appliance, refuses nothing.
 *
 * It failed before: the fourth pass started the file again.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  log,
  passDeadlineFrom,
  type FileFolder,
  type FileItem,
  type FileSource,
  type RawFileItem,
  type UpsertResult,
} from '@openmig/shared';
import { runFileSync } from './dav-sync.ts';
import type { DomainSyncResult } from './domain-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0143510e-8a3b-4e4c-9d5d-6e7f8a9b0c01');
const MAPPING = asMappingId('0143510e-8a3b-4e4c-9d5d-6e7f8a9b0c02');
const MINUTE = 60_000;
const GB = 1024 * 1024 * 1024;
/** When the runner ends a pass: half a minute before the hour (`killMarginSeconds`). */
const THE_HOUR = 59.5 * MINUTE;

interface AFile {
  readonly path: string;
  readonly size?: number;
  /** How long the destination takes for it. */
  readonly minutes: number;
  /** The destination refuses it at the end of that. */
  readonly refused?: true;
  /** Its version at the source, when somebody edited it there. */
  readonly version?: string;
}

const WEDDING: AFile = { path: 'Videos/wedding.mov', size: 4.2 * GB, minutes: 95 };

function world() {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  /** Each copy begun, in every pass together. */
  const begun: string[] = [];

  /** One pass over `files`: what it answered, or `gone` when it was still going at its end. */
  async function pass(
    files: readonly AFile[],
    opts: { endsAfter?: number; deadline?: boolean } = {},
  ): Promise<DomainSyncResult | 'gone'> {
    const source: FileSource = {
      listFolders: async (): Promise<FileFolder[]> => [{ path: '' }],
      listSince: async () => ({
        items: files.map(
          ({ path, size, version = 'v1' }): RawFileItem => ({
            item: { path, name: path, isDirectory: false, size, etag: version } as FileItem,
          }),
        ),
        nextCursor: { value: 'end' } as never,
      }),
      fetch: async (item: FileItem): Promise<RawFileItem> => ({ item, content: new Uint8Array([1, 2, 3]) }),
    };
    const target = {
      ensureDirectory: async (folder: FileFolder) => `t/${folder.path || 'root'}`,
      upsertFile: async (parentId: string, raw: RawFileItem): Promise<UpsertResult> => {
        begun.push(raw.item.path);
        const file = files.find((f) => f.path === raw.item.path)!;
        await new Promise((resolve) => setTimeout(resolve, file.minutes * MINUTE));
        if (file.refused) throw new Error('507 Insufficient Storage');
        return { targetId: `${parentId}:${raw.item.path}`, created: true };
      },
      findFileByNaturalKey: async () => undefined,
    };
    let answered: DomainSyncResult | 'gone' = 'gone';
    void runFileSync({
      tenantId: TENANT,
      mappingId: MAPPING,
      source,
      target,
      ledger,
      cursors,
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      ...(opts.deadline === false ? {} : { deadline: passDeadlineFrom(Date.now()) }),
    }).then((result) => {
      answered = result;
    });
    await vi.advanceTimersByTimeAsync(opts.endsAfter ?? THE_HOUR);
    // The process is gone, and with it whatever it waited for.
    if (answered === 'gone') vi.clearAllTimers();
    return answered;
  }

  return { pass, begun, cursors, ledger, failures: () => ledger.listFailures(TENANT, MAPPING, 'file') };
}

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-23T10:00:00.000Z') });
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a file that is still being copied when its pass is ended', () => {
  it('is not started a fourth time: it waits for a person, with the sentence, and the others are copied', async () => {
    const w = world();
    for (let n = 1; n <= 3; n++) {
      expect(await w.pass([WEDDING]), `pass ${n}`).toBe('gone');
      expect(await w.failures(), `after pass ${n}`).toEqual([]);
    }
    expect(w.begun).toEqual([WEDDING.path, WEDDING.path, WEDDING.path]);

    const letter: AFile = { path: 'Documents/letter.pdf', size: 20_000, minutes: 1 };
    const fourth = await w.pass([WEDDING, letter]);

    expect(w.begun).toEqual([WEDDING.path, WEDDING.path, WEDDING.path, letter.path]);
    expect(fourth).toMatchObject({ created: 1, needsDecision: 1 });
    const failures = await w.failures();
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      category: 'too_large',
      needsDecision: true,
      lastError:
        'Videos/wedding.mov is 4.2 GB, and 3 passes ended while it was still being copied. A pass runs for an ' +
        'hour at most, and a file it did not finish starts again from the beginning, so this one is not tried ' +
        'again by itself; every other file continues. Copy it by hand, or press Try again once the connection ' +
        'is faster.',
    });
    // Parked: the next pass leaves it alone too.
    await w.pass([WEDDING, letter]);
    expect(w.begun).toHaveLength(4);
  });

  it('is named without a size where the listing gave none', async () => {
    const w = world();
    const unsized: AFile = { path: 'Scans/box.zip', minutes: 95 };
    for (let n = 1; n <= 4; n++) await w.pass([unsized]);
    expect((await w.failures())[0]?.lastError).toMatch(
      /^3 passes ended while Scans\/box\.zip was still being copied\. A pass runs for an hour at most,/,
    );
  });

  it('gets its passes again once a person presses Try again, which clears the cursors', async () => {
    const w = world();
    for (let n = 1; n <= 3; n++) await w.pass([WEDDING]);
    await w.cursors.clear(TENANT, MAPPING);
    for (let n = 1; n <= 3; n++) await w.pass([WEDDING]);
    expect(w.begun).toHaveLength(6);
    expect(await w.failures()).toEqual([]);
  });
});

describe('what does not count', () => {
  it('a pass that finished the file in its last minute, after it was noted', async () => {
    const w = world();
    await w.pass([WEDDING]);
    await w.pass([WEDDING]);
    // It just makes it, and what the two passes before noted goes with that.
    expect(await w.pass([{ ...WEDDING, minutes: 59 }])).toMatchObject({ created: 1 });
    // Edited at the source, and slow again: the edit gets three passes too.
    const edited = { ...WEDDING, version: 'v2' };
    for (let n = 1; n <= 3; n++) expect(await w.pass([edited])).toBe('gone');
    expect(w.begun).toHaveLength(6);
    expect(await w.failures()).toEqual([]);
    expect(await w.pass([edited])).toMatchObject({ needsDecision: 1 });
    expect(w.begun).toHaveLength(6);
  });

  it('a pass in which the destination refused it: that is a failure, retried and counted as any other', async () => {
    const w = world();
    await w.pass([WEDDING]);
    await w.pass([WEDDING]);
    expect(await w.pass([{ ...WEDDING, minutes: 45, refused: true }])).toMatchObject({ failed: 1, needsDecision: 0 });
    for (let n = 1; n <= 3; n++) expect(await w.pass([WEDDING])).toBe('gone');
    expect(w.begun).toHaveLength(6);
    expect((await w.failures())[0]).toMatchObject({ lastError: '507 Insufficient Storage', needsDecision: false });
  });

  it('a pass in which it had less than half an hour, behind other files', async () => {
    const w = world();
    const before = (pass: number): AFile[] =>
      [1, 2, 3, 4].map((n) => ({ path: `Videos/${pass}-${n}.mov`, size: GB, minutes: 40 }));
    // Four are copied at once, so it starts at 40 minutes, three passes long.
    for (let n = 1; n <= 3; n++) expect(await w.pass([...before(n), WEDDING])).toBe('gone');
    expect(await w.pass([WEDDING])).toBe('gone');
    expect(w.begun.filter((p) => p === WEDDING.path)).toHaveLength(4);
    expect(await w.failures()).toEqual([]);
  });

  it('a pass that ended before its hour, as a deploy ends one', async () => {
    const w = world();
    for (let n = 1; n <= 4; n++) expect(await w.pass([WEDDING], { endsAfter: 50 * MINUTE })).toBe('gone');
    expect(w.begun).toHaveLength(4);
    expect(await w.failures()).toEqual([]);
  });

  it('any pass with no deadline, as on the appliance, which no runner ends', async () => {
    const w = world();
    // Stopped by hand each time, an hour in: that is not this limit.
    for (let n = 1; n <= 4; n++) expect(await w.pass([WEDDING], { deadline: false })).toBe('gone');
    expect(w.begun).toHaveLength(4);
    expect(await w.pass([WEDDING], { deadline: false, endsAfter: 96 * MINUTE })).toMatchObject({ created: 1 });
  });
});
