// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A NEW ACCOUNT THAT NO LONGER LETS US IN (2026-12-30).
 *
 * A destination's password is changed, an app password is taken back, or a
 * sign-in ends. Until 2026-09-29 the next pass said so: it made every folder
 * ready at the destination before it listed it, and was refused there. Since
 * then a folder an earlier pass made ready is asked for only when something is
 * written into it (`a-folder-made-ready-once.unit.test.ts`), and a refusal
 * there was counted against each item that was to go in. A run of 25 failures
 * ends a pass, and the day after a first copy a pass has a handful of new
 * items. So each of them failed, the pass read as finished, and nobody was
 * told that the sign-in had ended: not on Accounts, not by mail, and a person's
 * link did not ask for the account again (workplan 0176 §8.4). After five
 * passes each item waited for somebody to decide about it, and went on waiting
 * after the account was connected again.
 *
 * What these hold, through the real `runDomainSync` with memory stores:
 *
 *  1. a sign-in refused where a folder is made ready ends the pass at once, on
 *     the destination's side, and nothing is counted against an item;
 *  2. however many passes meet it, the next one that is let in copies what was
 *     waiting, and nothing waits for a person;
 *  3. what is refused about one folder is still its items', and an item's own
 *     write that is refused is still the item's;
 *  4. a destination that asks to slow down there ends the pass too, and so does
 *     a provider that refuses this service's own application;
 *  5. a change of a message's keywords, with nothing else to write, says it too.
 *
 * That a file destination asks for its top folder as well is its writer's:
 * `a-top-folder-that-is-asked-for.unit.test.ts` in `@openmig/engines`, and
 * `cirrux-drive-target.unit.test.ts` in `@openmig/connectors`.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { runDomainSync } from './domain-sync.ts';
import { failureSideOf } from './failure-side.ts';
import { MemoryLedger, MemoryCursorStore } from './__testing__/memory.ts';
import {
  OurApplicationRefused,
  asTenantId,
  asMappingId,
  classifyFailure,
  setLogLevel,
  resetLogLevel,
  statedFailureCategoryOf,
  withFailureCategory,
  type UpsertResult,
} from '@openmig/shared';

const TENANT = asTenantId('7e550000-e29b-41d4-a716-4466554406a1');
const MAPPING = asMappingId('7e550000-e29b-41d4-a716-4466554406a2');

beforeEach(() => setLogLevel('error'));
afterEach(() => resetLogLevel());

/** What a CalDAV and a WebDAV server answer a password that is no longer good, as their writers pass it on. */
const FOLDER_REFUSED = () => new Error('MKCALENDAR failed for calendars/anna/work/ with status 401: Unauthorized');
const TOP_REFUSED = () => new Error('PROPFIND on the top folder failed with status 401: Unauthorized');
const WRITE_REFUSED = () => new Error('PUT failed for odd.txt with status 401: Unauthorized');
const SLOW_DOWN = () => new Error('PROPFIND failed with status 429: Too Many Requests');
/** A provider that no longer accepts this service's own application, as a connector throws it. */
const OUR_APPLICATION = () =>
  withFailureCategory('fault_on_our_side', new OurApplicationRefused('invalid_client: the secret of our application has expired'));

/** A folder and what it holds. The top folder's path is empty. */
type Holds = Record<string, readonly string[]>;

/** A source and a destination the passes share, and what the destination does with the next pass. */
function world() {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const written: string[] = [];
  const madeReady: string[] = [];
  /** Thrown where a folder is made ready, by its path. */
  let folderRefusal: ((path: string) => unknown) | undefined;
  /** Thrown at the write of an item, by its key. */
  let writeRefusal: ((key: string) => unknown) | undefined;
  let passes = 0;

  const pass = (holds: Holds, concurrency = 1) => {
    passes += 1;
    return runDomainSync<unknown, unknown, { key: string }, { path: string }>({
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
      listFolders: async () => Object.keys(holds).map((path) => ({ path })),
      listSince: async (folder) => ({
        items: (holds[folder.path] ?? []).map((key) => ({ key })),
        nextCursor: { value: `pass ${passes}` },
      }),
      fetchRaw: async (i) => ({ raw: i.key, sizeBytes: i.key.length }),
      upsert: async (collectionId, _raw, item): Promise<UpsertResult> => {
        const refused = writeRefusal?.(item.key);
        if (refused !== undefined) throw refused;
        written.push(item.key);
        return { targetId: `${collectionId}/${item.key}`, created: true };
      },
      naturalKey: (i) => i.key,
      contentHash: (raw) => `h:${raw as string}`,
      ensureCollection: async (folder) => {
        madeReady.push(folder.path);
        const refused = folderRefusal?.(folder.path);
        if (refused !== undefined) throw refused;
        return folder.path === '' ? '' : `target:${folder.path}`;
      },
    });
  };

  return {
    written,
    madeReady,
    pass,
    /** What a pass was ended by: the error, with the side and the category a run's status gets from it. */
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
    refuseFolders: (with_: ((path: string) => unknown) | undefined) => {
      folderRefusal = with_;
    },
    refuseWrites: (with_: ((key: string) => unknown) | undefined) => {
      writeRefusal = with_;
    },
    failed: () => ledger.listFailures(TENANT, MAPPING),
  };
}

/** A world whose first copy is done: each folder was made ready and has its cursor. */
async function copiedOnce() {
  const w = world();
  const first = await w.pass({ '': ['plan.txt'], Work: ['a.txt'], Photos: ['one.jpg'] });
  expect(first.created).toBe(3);
  w.written.length = 0;
  return w;
}

describe('a destination that refuses the sign-in, the day after a first copy', () => {
  it('ends the pass at the first folder something is written into, and counts nothing against an item', async () => {
    const w = await copiedOnce();
    w.refuseFolders(FOLDER_REFUSED);

    expect(await w.endedBy({ Work: ['b.txt', 'c.txt'], Photos: ['two.jpg'] })).toEqual({
      message: 'MKCALENDAR failed for calendars/anna/work/ with status 401: Unauthorized',
      side: 'target',
      category: 'auth_expired',
    });
    expect(await w.failed()).toEqual([]);
    expect(w.written).toEqual([]);
  });

  it('ends it at the top folder too, with several items written at the same time', async () => {
    const w = await copiedOnce();
    w.refuseFolders(TOP_REFUSED);

    expect(await w.endedBy({ '': ['new.txt', 'newer.txt', 'newest.txt'] }, 4)).toMatchObject({ side: 'target', category: 'auth_expired' });
    expect(await w.failed()).toEqual([]);
  });

  it('copies all that was waiting once it is let in again, however many passes met it, and nothing waits for a person', async () => {
    const w = await copiedOnce();
    const waiting: Holds = { '': ['new.txt'], Work: ['b.txt'], Photos: ['two.jpg'] };
    // Longer than an item is tried before it is left for somebody to decide.
    for (let n = 0; n < 8; n += 1) {
      w.refuseFolders(FOLDER_REFUSED);
      expect(await w.endedBy(waiting), `pass ${n + 1}`).toMatchObject({ category: 'auth_expired' });
    }

    w.refuseFolders(undefined);
    const again = await w.pass(waiting);
    expect({ created: again.created, failed: again.failed, needsDecision: again.needsDecision }).toEqual({
      created: 3,
      failed: 0,
      needsDecision: 0,
    });
    expect(w.written.sort()).toEqual(['b.txt', 'new.txt', 'two.jpg']);
  });
});

describe('what stays the item’s own, or the folder’s', () => {
  it.each([
    ['the top folder', ''],
    ['a folder', 'Work'],
  ])('one item the destination refuses in %s: the others are copied, and it is tried again', async (_what, folder) => {
    const w = await copiedOnce();
    w.refuseWrites((key) => (key === 'odd.txt' ? WRITE_REFUSED() : undefined));

    // The odd one first: it holds up nothing behind it.
    const r = await w.pass({ [folder]: ['odd.txt', 'new.txt', 'newer.txt'] });
    expect({ created: r.created, failed: r.failed, needsDecision: r.needsDecision }).toEqual({ created: 2, failed: 1, needsDecision: 0 });
    expect(await w.failed()).toHaveLength(1);
  });

  it('a folder refused by its name, which fails its own items alone', async () => {
    const w = await copiedOnce();
    w.refuseFolders((path) => (path === 'Work' ? new Error('MKCOL failed for Work with status 403: Forbidden') : undefined));

    const r = await w.pass({ '': ['new.txt'], Work: ['b.txt'] });
    expect({ created: r.created, failed: r.failed }).toEqual({ created: 1, failed: 1 });
  });
});

describe('what else is the connection’s', () => {
  it('a destination that asks to slow down where the folder is made ready', async () => {
    const w = await copiedOnce();
    w.refuseFolders(SLOW_DOWN);
    expect(await w.endedBy({ Work: ['b.txt'] })).toMatchObject({ side: 'target', category: 'rate_limited' });
    expect(await w.failed()).toEqual([]);
  });

  it('a provider that refuses this service’s own application: a fault of ours, and no item’s', async () => {
    const w = await copiedOnce();
    w.refuseFolders(OUR_APPLICATION);
    expect(await w.endedBy({ Work: ['b.txt'] })).toMatchObject({ side: 'target', category: 'fault_on_our_side' });
    expect(await w.failed()).toEqual([]);
  });

  it('nor is it three folders’, seen for the first time: the first one ends the pass', async () => {
    const w = world();
    w.refuseFolders(OUR_APPLICATION);
    expect(await w.endedBy({ Work: ['a.txt'], Photos: ['one.jpg'] })).toMatchObject({ category: 'fault_on_our_side' });
    expect(w.madeReady).toEqual(['Work']);
  });
});

describe('a change of a message’s keywords, with nothing else to write', () => {
  /** One mailbox with one message, whose keywords are its version. */
  function mailbox() {
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    let refused = false;
    const patched: string[] = [];
    const pass = (keywords: string) =>
      runDomainSync<unknown, unknown, { key: string; keywords: string }, { path: string }>({
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        tenantId: TENANT,
        mappingId: MAPPING,
        domain: 'email',
        source: {},
        target: {},
        ledger,
        cursors,
        concurrency: 1,
        listFolders: async () => [{ path: 'INBOX' }],
        listSince: async () => ({ items: [{ key: 'm1', keywords }], nextCursor: { value: 'c' } }),
        fetchRaw: async (i) => ({ raw: i.key, sizeBytes: 2 }),
        upsert: async (): Promise<UpsertResult> => ({ targetId: 't1', created: true }),
        naturalKey: (i) => i.key,
        contentHash: (raw) => `h:${raw as string}`,
        sourceVersion: (i) => i.keywords,
        versionIsKeywords: true,
        updateKeywords: async (targetId) => {
          patched.push(targetId);
        },
        ensureCollection: async () => {
          if (refused) throw new Error('Command failed: AUTHENTICATIONFAILED Authentication failed.');
          return 'INBOX';
        },
      });
    return {
      pass,
      patched,
      refuse: (on: boolean) => {
        refused = on;
      },
    };
  }

  it('ends the pass as a new item does, and the change is made once it is let in again', async () => {
    const box = mailbox();
    expect((await box.pass('kw:')).created).toBe(1);

    box.refuse(true);
    const err = await box.pass('kw:$seen').then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(failureSideOf(err)).toBe('target');
    expect(classifyFailure((err as Error).message, 'target', statedFailureCategoryOf(err))).toBe('auth_expired');

    box.refuse(false);
    expect((await box.pass('kw:$seen')).failed).toBe(0);
    expect(box.patched).toEqual(['t1']);
  });
});
