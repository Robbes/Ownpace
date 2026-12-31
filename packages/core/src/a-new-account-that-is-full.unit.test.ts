// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A NEW ACCOUNT THAT IS FULL (2026-12-30; workplan 0110).
 *
 * Each item that does not fit is a failure of its own, `target_full`, and a run
 * of 25 in a row ends the pass. So a first copy into an account that fills up
 * says it: on the migration's page, on *Accounts*, and by mail at the third
 * pass. The day after a first copy a pass has a handful of new items. When the
 * account filled up then, each of them failed and the pass read as finished: no
 * mail said why, and the weekly summary counted items that could not be copied.
 * The old account went on getting mail that the new one did not have.
 *
 * What these hold, through the real `runDomainSync` with memory stores:
 *
 *  1. a pass that could write nothing for want of room ends as that, on the
 *     destination's side, with each item on its own row as before;
 *  2. where something did land, the account is not full for the pass, and what
 *     did not fit is its own failure, as before;
 *  3. what is no writing is no room: an item that was there already;
 *  4. nothing but want of room does it, and not to a pass that was told to stop;
 *  5. with room again, the next pass copies what was waiting.
 *
 * The same on a real Nextcloud whose quota is used up is
 * `a-nextcloud-with-no-room-left.integration.test.ts`, and on a mail server
 * `a-mailbox-with-no-room-left.integration.test.ts`.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { runDomainSync } from './domain-sync.ts';
import { failureSideOf } from './failure-side.ts';
import { MemoryLedger, MemoryCursorStore } from './__testing__/memory.ts';
import {
  asTenantId,
  asMappingId,
  classifyFailure,
  setLogLevel,
  resetLogLevel,
  statedFailureCategoryOf,
  type PassStopReason,
  type UpsertResult,
} from '@openmig/shared';

const TENANT = asTenantId('7e550000-e29b-41d4-a716-4466554406b1');
const MAPPING = asMappingId('7e550000-e29b-41d4-a716-4466554406b2');

beforeEach(() => setLogLevel('error'));
afterEach(() => resetLogLevel());

/** What a mail server and a WebDAV server answer when there is no room, as their writers pass it on. */
const MAILBOX_FULL = () => new Error('APPEND failed: NO [OVERQUOTA] Quota exceeded (mailbox for user is full)');
const DRIVE_FULL = () => new Error('PUT failed for film.mov with status 507: Insufficient Storage');
const REFUSED = () => new Error('PUT failed for odd.txt with status 403: Forbidden');

type Item = { readonly key: string; readonly version?: string };
type Holds = Record<string, readonly Item[]>;
const items = (...keys: string[]): Item[] => keys.map((key) => ({ key }));

/** A source and a destination the passes share, and what the destination does with a write. */
function world() {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const written: string[] = [];
  let refusal: ((key: string) => Error | undefined) | undefined;
  let folderRefusal: (() => Error) | undefined;
  /** What stands at the destination already, put there by somebody else. */
  const already = new Set<string>();
  let told: PassStopReason | null = null;
  /** The pass's clock: it asks whether it still may run once an interval is over. */
  let clock = 0;
  let passes = 0;

  const pass = (holds: Holds, concurrency = 1) => {
    passes += 1;
    return runDomainSync<unknown, unknown, Item, { path: string }>({
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      tenantId: TENANT,
      mappingId: MAPPING,
      domain: 'file',
      source: {},
      target: {},
      ledger,
      cursors,
      concurrency,
      whyItStops: async () => told,
      now: () => clock,
      listFolders: async () => Object.keys(holds).map((path) => ({ path })),
      listSince: async (folder) => ({ items: holds[folder.path] ?? [], nextCursor: { value: `pass ${passes}` } }),
      fetchRaw: async (i) => ({ raw: i.key, sizeBytes: i.key.length }),
      upsert: async (collectionId, _raw, item): Promise<UpsertResult> => {
        if (already.has(item.key)) return { targetId: `${collectionId}/${item.key}`, created: false, adopted: true };
        const refused = refusal?.(item.key);
        if (refused) throw refused;
        written.push(item.key);
        return { targetId: `${collectionId}/${item.key}`, created: true };
      },
      naturalKey: (i) => i.key,
      contentHash: (raw) => `h:${raw as string}`,
      sourceVersion: (i) => i.version,
      ensureCollection: async (folder) => {
        if (folderRefusal) throw folderRefusal();
        return `target:${folder.path}`;
      },
    });
  };

  return {
    written,
    already,
    pass,
    /** What a pass was ended by, with the side and the category that a run's status gets from it. */
    endedBy: async (holds: Holds, concurrency?: number) => {
      const err = await pass(holds, concurrency).then(
        (r) => {
          throw new Error(`the pass finished, with ${r.failed} item(s) failed`);
        },
        (e: unknown) => e as Error,
      );
      const side = failureSideOf(err);
      return { message: err.message, side, category: classifyFailure(err.message, side, statedFailureCategoryOf(err)) };
    },
    refuse: (with_: ((key: string) => Error | undefined) | undefined) => {
      refusal = with_;
    },
    refuseFolders: (with_: (() => Error) | undefined) => {
      folderRefusal = with_;
    },
    tellToStop: () => {
      told = 'no_longer_runs';
      clock += 60 * 60_000;
    },
    failed: () => ledger.listFailures(TENANT, MAPPING),
  };
}

/** A world whose first copy is done. */
async function copiedOnce() {
  const w = world();
  expect((await w.pass({ Work: [{ key: 'a.txt', version: '1' }], Photos: items('one.jpg') })).created).toBe(2);
  w.written.length = 0;
  return w;
}

describe('a pass that could write nothing for want of room', () => {
  it.each([
    ['a mailbox', MAILBOX_FULL],
    ['a drive', DRIVE_FULL],
  ])('says it of %s, the day after a first copy, and leaves each item on its own row', async (_what, full) => {
    const w = await copiedOnce();
    w.refuse(full);

    const ended = await w.endedBy({ Work: items('b.txt', 'c.txt'), Photos: items('two.jpg') });
    expect(ended).toMatchObject({ side: 'target', category: 'target_full' });
    expect(ended.message).toContain('3 items');
    expect(ended.message).toContain(full().message);
    const failed = await w.failed();
    expect(failed.map((f) => [f.category, f.attempts, f.needsDecision])).toEqual(Array(3).fill(['target_full', 1, false]));
  });

  it('says it with several items written at the same time, and of one item alone', async () => {
    const w = await copiedOnce();
    w.refuse(DRIVE_FULL);
    expect(await w.endedBy({ Work: items('b.txt', 'c.txt', 'd.txt', 'e.txt') }, 4)).toMatchObject({ category: 'target_full' });
    const one = await w.endedBy({ Photos: items('two.jpg') });
    expect(one.message).toContain('1 item ');
  });

  it('says it where the folder they were to go into does not fit either', async () => {
    const w = await copiedOnce();
    w.refuseFolders(() => new Error('MKCOL failed for Work with status 507: Insufficient Storage'));
    expect(await w.endedBy({ Work: items('b.txt') })).toMatchObject({ side: 'target', category: 'target_full' });
    // And of a folder that a pass sees for the first time, beside one with nothing new in it.
    const ended = await w.endedBy({ Photos: [], New: items('z.txt') });
    expect(ended).toMatchObject({ side: 'target', category: 'target_full' });
    expect(ended.message).toContain('1 folder ');
  });

  it('says it beside an item that was refused for another reason, and past one that was there already', async () => {
    const w = await copiedOnce();
    w.already.add('there.txt');
    w.refuse((key) => (key === 'odd.txt' ? REFUSED() : DRIVE_FULL()));
    expect(await w.endedBy({ Work: items('there.txt', 'film.mov', 'odd.txt') })).toMatchObject({ category: 'target_full' });
    expect((await w.failed()).map((f) => f.category).sort()).toEqual(['target_full', 'target_refused']);
  });
});

describe('what is not a full account', () => {
  it('one where a small item still fits: the film is its own failure, and is tried again', async () => {
    const w = await copiedOnce();
    w.refuse((key) => (key === 'film.mov' ? DRIVE_FULL() : undefined));
    const r = await w.pass({ Work: items('film.mov', 'small.txt') });
    expect({ created: r.created, failed: r.failed, needsDecision: r.needsDecision }).toEqual({ created: 1, failed: 1, needsDecision: 0 });
  });

  it('nor one that took a change of an item it has', async () => {
    const w = await copiedOnce();
    w.refuse((key) => (key === 'film.mov' ? DRIVE_FULL() : undefined));
    const r = await w.pass({ Work: [{ key: 'film.mov' }, { key: 'a.txt', version: '2' }] });
    expect({ updated: r.updated, failed: r.failed }).toEqual({ updated: 1, failed: 1 });
  });

  it('nor one that refuses an item for another reason, however little there is to write', async () => {
    const w = await copiedOnce();
    w.refuse(REFUSED);
    const r = await w.pass({ Work: items('odd.txt') });
    expect({ created: r.created, failed: r.failed }).toEqual({ created: 0, failed: 1 });
  });

  it('and a pass that was told to stop says that it stopped', async () => {
    const w = await copiedOnce();
    w.refuse(() => {
      w.tellToStop();
      return DRIVE_FULL();
    });
    const r = await w.pass({ Work: items(...Array.from({ length: 12 }, (_, n) => `${n}.txt`)) });
    expect(r.haltPause?.reason).toBe('no_longer_runs');
    expect(r.failed).toBeGreaterThan(0);
  });
});

describe('once there is room again', () => {
  it('the next pass copies all that was waiting, and nothing waits for a person', async () => {
    const w = await copiedOnce();
    const waiting: Holds = { Work: items('b.txt', 'c.txt'), Photos: items('two.jpg') };
    w.refuse(MAILBOX_FULL);
    for (let n = 1; n <= 4; n += 1) expect(await w.endedBy(waiting), `pass ${n}`).toMatchObject({ category: 'target_full' });

    w.refuse(undefined);
    const again = await w.pass(waiting);
    expect({ created: again.created, failed: again.failed, needsDecision: again.needsDecision }).toEqual({
      created: 3,
      failed: 0,
      needsDecision: 0,
    });
    expect(await w.failed()).toEqual([]);
  });
});
