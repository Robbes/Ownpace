// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FOLDER THE DESTINATION WILL NOT MAKE IS LEFT OUT, NOT THE PASS (2026-12-24;
 * workplan 0055 T3 (e), the owner's "2a", carried to the other side).
 *
 * A pass makes a new folder ready on the destination before it lists it. One
 * refusal there ended the pass, and as such a folder never gets a cursor every
 * later pass met it again, first. Of three folders, the middle one refused, the
 * first was copied once and the third was never asked for, however many passes
 * ran. A mail server that keeps some 250 folders for an account refuses the
 * next one with "There are too many mailboxes" (Stalwart, met on 2026-12-24),
 * and a name can be one the destination will not take.
 *
 * So it is left out as a folder the source will not list is
 * (`a-folder-that-will-not-list.unit.test.ts`), in the same list, with the
 * destination as its side. What differs is when a refusal is the destination's
 * rather than the folder's: a writer marks an answer about one folder
 * (`wouldNotMakeIt`), and only a failure without that mark can end the pass.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { runDomainSync } from './domain-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';
import {
  APP_EVENT_REFERENCE,
  DELETION_CONFIRMATIONS,
  asTenantId,
  asMappingId,
  setAppEventSink,
  setLogLevel,
  resetLogLevel,
  wouldNotMakeIt,
  type AppEvent,
  type DiscoveryDomain,
  type UpsertResult,
} from '@openmig/shared';

const TENANT = asTenantId('02b00000-e29b-41d4-a716-4466554402aa');
const MAPPING = asMappingId('02b00000-e29b-41d4-a716-4466554402bb');

/** Stalwart's words for one folder too many, as its writer passes them on. */
const TOO_MANY =
  'Failed to create mailbox: {"0":{"type":"overQuota","description":"There are too many mailboxes, please delete some before adding a new one."}}';
/** Nextcloud's, for a name it keeps to itself. */
const NOT_THIS_NAME = (path: string) => `MKCOL failed for ${path} with status 403: Forbidden — this name is not allowed here`;

beforeEach(() => setLogLevel('error'));
afterEach(() => {
  resetLogLevel();
  setAppEventSink(undefined);
  vi.restoreAllMocks();
});

/**
 * Folders with the keys of what they hold, and what the destination does when
 * asked to make one: answers about that folder, or fails as a server that is
 * down does.
 */
function world(initial: Record<string, ReadonlyArray<string>>, domain: DiscoveryDomain = 'file') {
  const holds = new Map(Object.entries(initial));
  const answers = new Map<string, string>();
  const fails = new Map<string, string>();
  /** The ones the source will not list. */
  const closed = new Set<string>();
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  /** What this pass asked the destination to make, and the source to list, in order. */
  const madeReady: string[] = [];
  const listed: string[] = [];
  let pass = 0;

  const run = () => {
    pass += 1;
    madeReady.length = 0;
    listed.length = 0;
    return runDomainSync<unknown, unknown, { key: string }, { path: string }>({
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      tenantId: TENANT,
      mappingId: MAPPING,
      domain,
      source: {},
      target: {},
      ledger,
      cursors,
      concurrency: 1,
      listFolders: async () => [...holds.keys()].map((path) => ({ path })),
      listSince: async (folder) => {
        listed.push(folder.path);
        if (closed.has(folder.path)) throw new Error('the source would not open it');
        return { items: (holds.get(folder.path) ?? []).map((key) => ({ key })), nextCursor: { value: `pass-${pass}` } };
      },
      listCollectionKeys: async (folder) => holds.get(folder.path) ?? [],
      fetchRaw: async (item) => ({ raw: item.key, sizeBytes: item.key.length }),
      upsert: async (): Promise<UpsertResult> => ({ targetId: 't', created: true }),
      naturalKey: (item) => item.key,
      contentHash: (raw) => `h:${raw as string}`,
      sourceVersion: () => 'v1',
      ensureCollection: async (folder) => {
        madeReady.push(folder.path);
        const answer = answers.get(folder.path);
        if (answer !== undefined) throw wouldNotMakeIt(new Error(answer), []);
        const failure = fails.get(folder.path);
        if (failure !== undefined) throw new Error(failure);
        return folder.path;
      },
    });
  };

  return {
    holds,
    answers,
    fails,
    closed,
    cursors,
    madeReady,
    listed,
    run,
    copied: async (key: string) => (await ledger.find(TENANT, MAPPING, domain, key)) !== undefined,
    absences: async (key: string) => (await ledger.find(TENANT, MAPPING, domain, key))?.absentPasses ?? 0,
  };
}

const leftOut = (result: Awaited<ReturnType<typeof runDomainSync>>) => result.unreadCollections?.map((u) => u.collection);

describe('a folder the destination will not make', () => {
  it('is left out, pass after pass, while every other folder is copied and kept in step', async () => {
    const w = world({ Work: ['Work/1'], Photos: ['Photos/1'], Zoo: ['Zoo/1'] });
    w.answers.set('Photos', NOT_THIS_NAME('Photos'));

    const first = await w.run();
    expect(first.created).toBe(2);
    expect(leftOut(first)).toEqual(['Photos']);
    expect(await w.copied('Zoo/1')).toBe(true);

    w.holds.set('Work', ['Work/1', 'Work/2']);
    w.holds.set('Zoo', ['Zoo/1', 'Zoo/2']);
    const second = await w.run();
    expect(second.created).toBe(2);
    expect(leftOut(second)).toEqual(['Photos']);
    // Asked again, and nothing of what it holds was: it has nowhere to go.
    expect(w.madeReady).toContain('Photos');
    expect(w.listed).toEqual(['Work', 'Zoo']);
    expect(await w.copied('Photos/1')).toBe(false);
  });

  it('is copied whole on the pass that finds it can be made', async () => {
    const w = world({ Work: ['Work/1'], Photos: ['Photos/1', 'Photos/2'] });
    w.answers.set('Photos', NOT_THIS_NAME('Photos'));
    await w.run();

    w.answers.delete('Photos');
    const next = await w.run();

    expect(next.created).toBe(2);
    expect(next.unreadCollections).toBeUndefined();
  });

  it('is named to the owner with what the destination said, and to the operator without a name', async () => {
    const events: AppEvent[] = [];
    setAppEventSink({ record: async (e) => void events.push(e) });
    const said = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setLogLevel('warn');
    const w = world({ Work: ['Work/1'], 'Tax returns 2024': ['Tax returns 2024/1'] });
    w.answers.set('Tax returns 2024', NOT_THIS_NAME('Tax returns 2024'));

    const result = await w.run();

    expect(result.unreadCollections).toEqual([
      {
        collection: 'Tax returns 2024',
        name: 'Tax returns 2024',
        side: 'target',
        error: NOT_THIS_NAME('Tax returns 2024'),
        errorWithoutNames: expect.stringContaining('with status 403'),
        category: 'target_refused',
        reference: expect.stringMatching(APP_EVENT_REFERENCE),
      },
    ]);
    const { reference, errorWithoutNames } = result.unreadCollections![0]!;
    expect(events).toEqual([expect.objectContaining({ level: 'warn', event: 'sync.file.collection-refused', reference })]);
    const lines = said.mock.calls.map((c) => c.join(' ')).filter((l) => l.includes(reference));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('the destination would not make a collection');
    expect([errorWithoutNames, ...lines, JSON.stringify(events)].filter((l) => l.includes('Tax returns'))).toEqual([]);
  });

  it('takes a file folder’s inside with it, unasked, and not a folder that only begins with its name', async () => {
    const w = world({
      Photos: ['Photos/1'],
      'Photos/2023': ['Photos/2023/1'],
      'Photos/2023/May': ['Photos/2023/May/1'],
      'Photos 2024': ['Photos 2024/1'],
    });
    w.answers.set('Photos', NOT_THIS_NAME('Photos'));

    const result = await w.run();

    expect(w.madeReady).toEqual(['Photos', 'Photos 2024']);
    expect(leftOut(result)).toEqual(['Photos', 'Photos/2023', 'Photos/2023/May']);
    expect(result.unreadCollections?.map((u) => u.name)).toEqual(['Photos', 'Photos/2023', 'Photos/2023/May']);
    expect(new Set(result.unreadCollections?.map((u) => u.reference)).size).toBe(1);
    expect(await w.copied('Photos 2024/1')).toBe(true);
  });

  it('takes nothing with it that lies inside one only the source would not list', async () => {
    const w = world({ Photos: ['Photos/1'], 'Photos/2023': ['Photos/2023/1'] });
    w.closed.add('Photos');

    expect(leftOut(await w.run())).toEqual(['Photos']);
    expect(await w.copied('Photos/2023/1')).toBe(true);
  });

  it('has nothing counted as gone, from it or from inside it, when both were copied before', async () => {
    const w = world({ Work: ['Work/1', 'Work/2'], Photos: ['Photos/1'], 'Photos/2023': ['Photos/2023/1'] });
    await w.run();
    // The operator's *Try again* takes the cursors away, so every folder is new to the next pass.
    await w.cursors.clear(TENANT, MAPPING);
    w.answers.set('Photos', NOT_THIS_NAME('Photos'));
    w.holds.set('Work', ['Work/1']);

    expect(leftOut(await w.run())).toEqual(['Photos', 'Photos/2023']);

    expect(await w.absences('Photos/1')).toBe(0);
    expect(await w.absences('Photos/2023/1')).toBe(0);
    // Which such a pass does count, where it did look.
    expect(await w.absences('Work/2')).toBe(1);
  });

  it('has each mail folder asked for, since only the server knows which lies inside which', async () => {
    const w = world({ Photos: ['a'], 'Photos/2023': ['b'] }, 'email');
    w.answers.set('Photos', 'The IMAP server refused: NO not that name');

    expect(leftOut(await w.run())).toEqual(['Photos']);
    expect(w.madeReady).toEqual(['Photos', 'Photos/2023']);
    expect(await w.copied('b')).toBe(true);
  });

  it('has nothing concluded about what moved into it: no removal is reported that can be applied', async () => {
    const w = world({ Inbox: ['letter', 'other'] }, 'email');
    await w.run();
    w.holds.set('Inbox', ['other']);
    w.holds.set('Archive', ['letter']);
    w.answers.set('Archive', 'The IMAP server refused: NO not that name');

    for (let n = 0; n < DELETION_CONFIRMATIONS + 2; n += 1) {
      const result = await w.run();
      expect(result.deletions.filter((d) => d.evidence !== 'inferred')).toEqual([]);
    }
  });
});

describe('a destination that keeps no more folders', () => {
  const full = () => {
    const w = world({ A: ['a1'], New1: ['n1'], New2: ['n2'], New3: ['n3'], New4: ['n4'], B: ['b1'] }, 'email');
    for (const name of ['New1', 'New2', 'New3', 'New4']) w.answers.set(name, TOO_MANY);
    return w;
  };

  it('is refused every new one, and the ones it holds are still kept in step', async () => {
    const w = full();
    expect(leftOut(await w.run())).toEqual(['New1', 'New2', 'New3', 'New4']);

    w.holds.set('B', ['b1', 'b2']);
    const next = await w.run();

    expect(next.created).toBe(1);
    expect(await w.copied('b2')).toBe(true);
    expect(next.unreadCollections?.map((u) => u.category)).toEqual(Array(4).fill('target_full'));
  });

  it('has its one answer logged once a pass, under one reference, however many folders it refused', async () => {
    const events: AppEvent[] = [];
    setAppEventSink({ record: async (e) => void events.push(e) });
    const said = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setLogLevel('warn');
    const w = full();
    w.answers.set('New4', 'Failed to create mailbox: {"0":{"type":"invalidProperties","description":"Mailbox name is too long."}}');

    const result = await w.run();

    const references = result.unreadCollections!.map((u) => u.reference);
    expect(references[1]).toBe(references[0]);
    expect(references[2]).toBe(references[0]);
    expect(references[3]).not.toBe(references[0]);
    expect(events.map((e) => e.reference)).toEqual([references[0], references[3]]);
    expect(said.mock.calls.filter((c) => c.join(' ').includes('would not make a collection'))).toHaveLength(2);
  });
});

describe('a failure that is the destination rather than one folder', () => {
  const DOWN = 'connect ECONNREFUSED';

  it('ends the pass at the third in a row, with that folder’s error', async () => {
    const w = world({ A: ['A/1'], B: ['B/1'], C: ['C/1'], D: ['D/1'], E: ['E/1'] });
    for (const name of ['B', 'C', 'D']) w.fails.set(name, `${DOWN} (${name})`);

    await expect(w.run()).rejects.toThrow(`${DOWN} (D)`);
    expect(w.madeReady).toEqual(['A', 'B', 'C', 'D']);
  });

  it('is not what a run broken by a folder it makes looks like, or by an answer about one', async () => {
    const w = world({ A: ['A/1'], B: ['B/1'], C: ['C/1'], D: ['D/1'], E: ['E/1'], F: ['F/1'], G: ['G/1'] });
    for (const name of ['B', 'C', 'E', 'G']) w.fails.set(name, DOWN);
    w.answers.set('F', NOT_THIS_NAME('F'));

    const result = await w.run();

    expect(leftOut(result)).toEqual(['B', 'C', 'E', 'F', 'G']);
    expect(result.created).toBe(2);
  });

  it('is counted apart from the source’s, which the same pass can meet between them', async () => {
    const w = world({ A: ['A/1'], B: ['B/1'], C: ['C/1'], D: ['D/1'] });
    w.fails.set('B', DOWN);
    w.fails.set('C', DOWN);

    const result = await w.run();

    expect(leftOut(result)).toEqual(['B', 'C']);
    expect(await w.copied('D/1')).toBe(true);
  });

  it.each([
    ['a credential that has expired', 'MKCOL failed for A with status 401: Unauthorized'],
    ['a destination that asked us to slow down', 'MKCOL failed for A with status 429: Too Many Requests'],
  ])('ends the pass at the first folder for %s, marked or not', async (_what, answer) => {
    const w = world({ A: ['A/1'], B: ['B/1'] });
    w.answers.set('A', answer);

    await expect(w.run()).rejects.toThrow(answer);
    expect(w.madeReady).toEqual(['A']);
  });

  it('ends the pass when it made none of them and nothing was listed, with the first answer', async () => {
    const w = world({ A: ['A/1'], B: ['B/1'] });
    w.answers.set('A', 'the first answer');
    w.answers.set('B', 'the second answer');

    await expect(w.run()).rejects.toThrow('the first answer');
  });
});
