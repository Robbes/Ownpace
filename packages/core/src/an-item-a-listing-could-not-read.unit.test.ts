// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ITEM A LISTING FOUND AND COULD NOT READ (2026-12-23).
 *
 * A contact without a UID, a series whose exceptions the server would not
 * give, a file whose folder nobody named: the listing cannot make an item of
 * it, so it left it out. Three sources counted those, two did not, and no pass
 * looked at the count. The item was copied nowhere and stood in no queue, and
 * the Check, which counts what the ledger holds, passed without it.
 *
 * The listing hands them over now (`unreadableItems`), and the pass records
 * each as the failure it is: once, under the source's own reference for it,
 * tried again with the listing, five times at most, then for its owner to
 * decide on Failures. The readable ones are copied as before, however many
 * could not be read. The day the item can be read, it is copied and its
 * failure closed.
 */

import { describe, it, expect } from 'vitest';
import {
  asMappingId,
  asTenantId,
  keylessItemHash,
  MAX_ITEM_ATTEMPTS,
  withFailureCategory,
  type DiscoveryDomain,
  type UnreadableItem,
} from '@openmig/shared';
import { runDomainSync, type DomainSyncDeps } from './domain-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('b1400000-e29b-41d4-a716-4466554414aa');
const MAPPING = asMappingId('b1400000-e29b-41d4-a716-4466554414bb');

interface Card {
  readonly ref: string;
  readonly uid: string;
  readonly version?: string;
}

const card = (n: number): Card => ({ ref: `/book/${n}.vcf`, uid: `uid-${n}` });
const broken = (n: number): UnreadableItem => ({
  ref: `/book/${n}.vcf`,
  name: `Card ${n}`,
  error: new Error('This contact has no UID.'),
});

/** One collection, whose next listing each test sets, and which counts how often it was asked from the start. */
function book(domain: DiscoveryDomain = 'contact') {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const written: string[] = [];
  const state = {
    items: [] as Card[],
    unreadable: [] as UnreadableItem[],
    askedFrom: [] as Array<string | undefined>,
    readings: 0,
  };
  const pass = (extra: Partial<DomainSyncDeps<unknown, unknown, Card, { path: string }>> = {}) =>
    runDomainSync<unknown, unknown, Card, { path: string }>({
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      tenantId: TENANT,
      mappingId: MAPPING,
      domain,
      source: {},
      target: {},
      ledger,
      cursors,
      listFolders: async () => [{ path: 'Friends' }],
      listSince: async (_folder, cursor) => {
        state.askedFrom.push(cursor?.value);
        state.readings += 1;
        return {
          items: state.items,
          nextCursor: { value: `after-${state.readings}` },
          ...(state.unreadable.length > 0
            ? { unreadable: state.unreadable.length, unreadableItems: state.unreadable }
            : {}),
        };
      },
      fetchRaw: async (item) => ({ raw: item.uid, sizeBytes: 1 }),
      upsert: async (_collection, raw) => {
        written.push(raw as string);
        return { targetId: `t-${raw as string}`, created: true };
      },
      naturalKey: (item) => `key-${item.uid}`,
      naturalKeyText: (item) => item.uid,
      sourceRef: (item) => item.ref,
      sourceVersion: (item) => item.version,
      contentHash: (raw) => `h-${raw as string}`,
      ensureCollection: async (folder) => folder.path,
      ...extra,
    });
  return { ledger, cursors, written, state, pass, failures: () => ledger.listFailures(TENANT, MAPPING, domain) };
}

describe('an item a listing could not read', () => {
  it('is a failure of that item, with its name, its collection and why, and the others are copied', async () => {
    const b = book();
    b.state.items = [card(1), card(3)];
    b.state.unreadable = [broken(2)];
    const result = await b.pass();

    expect(b.written).toEqual(['uid-1', 'uid-3']);
    expect(result).toMatchObject({ scanned: 3, created: 2, failed: 1 });
    const [failed] = await b.failures();
    expect(failed).toMatchObject({ domain: 'contact', attempts: 1, needsDecision: false, lastError: 'This contact has no UID.' });
    const row = await b.ledger.find(TENANT, MAPPING, 'contact', failed!.naturalKeyHash);
    expect(row).toMatchObject({ status: 'failed', displayName: 'Card 2', collection: 'Friends', naturalKey: '/book/2.vcf' });
    // The handle finds a copy when the source reports a removal; this is none.
    expect(await b.ledger.findBySourceRef(TENANT, MAPPING, 'contact', '/book/2.vcf')).toBeUndefined();
  });

  it('is one row however many passes list it, holds its collection five of them, and then waits for its owner', async () => {
    const b = book();
    b.state.items = [card(1)];
    b.state.unreadable = [broken(2)];
    for (let n = 1; n < MAX_ITEM_ATTEMPTS; n += 1) {
      await b.pass();
      expect(await b.failures()).toEqual([expect.objectContaining({ attempts: n, needsDecision: false })]);
      expect(await b.cursors.get(TENANT, MAPPING, 'Friends'), 'read again next time').toBeUndefined();
    }
    const last = await b.pass();
    expect(last.needsDecision).toBe(1);
    expect(await b.cursors.get(TENANT, MAPPING, 'Friends')).toBeDefined();

    // A source that lists everything every time keeps listing it: not one attempt more.
    const after = await b.pass();
    expect(after).toMatchObject({ failed: 0, needsDecision: 1 });
    expect(await b.failures()).toEqual([
      expect.objectContaining({ attempts: MAX_ITEM_ATTEMPTS, needsDecision: true }),
    ]);
  });

  it('stays left behind once its owner said so', async () => {
    const b = book();
    b.state.unreadable = [broken(2)];
    await b.pass();
    await b.ledger.resolveFailure(TENANT, MAPPING, (await b.failures())[0]!.naturalKeyHash, 'accept');
    const result = await b.pass();
    expect(result).toMatchObject({ failed: 0, leftBehind: 1 });
    expect(await b.failures()).toEqual([]);
    expect(await b.cursors.get(TENANT, MAPPING, 'Friends')).toBeDefined();
  });

  it('is copied once it can be read, and its failure is closed', async () => {
    const b = book();
    b.state.unreadable = [broken(2)];
    await b.pass();
    b.state.unreadable = [];
    b.state.items = [card(2)];
    await b.pass();
    expect(b.written).toEqual(['uid-2']);
    expect(await b.failures()).toEqual([]);
  });

  it('closes the failure of one already copied, whose change could not be read for a while', async () => {
    const b = book();
    b.state.items = [{ ...card(2), version: 'v1' }];
    await b.pass();
    b.state.items = [];
    b.state.unreadable = [broken(2)];
    await b.pass();
    expect(await b.failures()).toHaveLength(1);
    b.state.unreadable = [];
    b.state.items = [{ ...card(2), version: 'v1' }];
    const result = await b.pass();
    expect(result).toMatchObject({ skipped: 1, created: 0 });
    expect(await b.failures()).toEqual([]);
    expect((await b.ledger.find(TENANT, MAPPING, 'contact', 'key-uid-2'))?.status).toBe('copied');
  });

  it('never stops the readable ones, however many there are', async () => {
    // Twenty-five failures in a row end a pass, because they say the account
    // cannot be reached. These say nothing of the kind: the listing was read.
    const b = book();
    b.state.items = [card(1000), card(1001)];
    b.state.unreadable = Array.from({ length: 60 }, (_, n) => broken(n));
    const result = await b.pass();
    expect(result).toMatchObject({ created: 2, failed: 60 });
    expect(await b.failures()).toHaveLength(60);
  });

  it('is not an empty collection: its place is kept once the owner has the decision', async () => {
    const b = book();
    b.state.unreadable = [broken(2)];
    for (let n = 1; n <= MAX_ITEM_ATTEMPTS + 1; n += 1) await b.pass();
    expect(b.state.askedFrom.at(-1), 'the last pass read on from the one before').toBe(`after-${MAX_ITEM_ATTEMPTS}`);
  });

  it('says what the source knows of why', async () => {
    const b = book();
    b.state.unreadable = [
      { ref: '/book/9.vcf', error: withFailureCategory('source_refused', new Error('Listed without its card.')) },
    ];
    await b.pass();
    expect(await b.failures()).toEqual([
      expect.objectContaining({ category: 'source_refused', lastError: 'Listed without its card.' }),
    ]);
  });
});

describe('a file already copied that a listing could not read', () => {
  it('is not counted missing from the old system', async () => {
    // Files are the one data type whose absence is counted. It was listed: only
    // its details could not be read.
    const b = book('file');
    b.state.items = [card(1), card(2)];
    await b.pass({ cursors: undefined });
    b.state.items = [card(1)];
    b.state.unreadable = [broken(2)];
    for (let n = 0; n < 4; n += 1) {
      const result = await b.pass({ cursors: undefined });
      expect(result.drift).toBe(0);
      expect(result.deletions).toEqual([]);
    }
    expect(await b.ledger.listDeletions(TENANT, MAPPING, 'file')).toEqual([]);

    // One that is really gone still is.
    b.state.unreadable = [];
    for (let n = 0; n < 4; n += 1) await b.pass({ cursors: undefined });
    expect(await b.ledger.listDeletions(TENANT, MAPPING, 'file')).toHaveLength(1);
  });
});

describe('and what was already counted against it', () => {
  it('starts over: absent, listed, absent again is not twice in a row', async () => {
    const b = book('file');
    b.state.items = [card(1), card(2)];
    await b.pass({ cursors: undefined });
    b.state.items = [card(1)];
    await b.pass({ cursors: undefined });
    b.state.unreadable = [broken(2)];
    await b.pass({ cursors: undefined });
    b.state.unreadable = [];
    await b.pass({ cursors: undefined });
    const claims = await b.ledger.listDeletions(TENANT, MAPPING, 'file');
    expect(claims.filter((d) => d.confirmed)).toEqual([]);
    expect(claims.map((d) => d.absentPasses)).toEqual([1]);
  });

  it('is not read as binned either, though the bin still holds its old name', async () => {
    // Dropbox answers a rename with a tombstone at the old path. The file is
    // listed under its own id, so its old copy is still the only one there is.
    const b = book('file');
    b.state.items = [card(1), card(2)];
    await b.pass();
    b.state.items = [card(1)];
    b.state.unreadable = [broken(2)];
    const bin = { listDiscardedKeys: async () => ({ keys: ['key-uid-2'], unnameable: 0 }) };
    expect((await b.pass(bin)).deletions).toEqual([]);
    b.state.unreadable = [];
    expect((await b.pass(bin)).deletions, 'in the bin and listed nowhere: binned').toEqual([
      expect.objectContaining({ naturalKeyHash: 'key-uid-2', evidence: 'trashed' }),
    ]);
  });
});

describe('the key a failure without one is recorded under', () => {
  it('is the data type’s and the source’s reference, so two data types never share a row', () => {
    expect(keylessItemHash('calendar', '/x')).toBe(keylessItemHash('calendar', '/x'));
    expect(keylessItemHash('calendar', '/x')).not.toBe(keylessItemHash('task', '/x'));
    expect(keylessItemHash('calendar', '/x')).not.toBe(keylessItemHash('calendar', '/y'));
  });
});
