// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * OF WHICH OF SEVERAL EMAILS A COPY IS (0092 T17, 2027-01-01).
 *
 * The new account lists what it holds by Message-ID, and a scanner can give every scan the same one. The check before the switch and
 * the list that somebody reads before they delete the originals both ask whose copy a listed email is. By the id alone they
 * found one of three scans, and called the other two missing.
 */
import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, letterKeyHash, naturalKeyHash, placeKeyHash, type LedgerRecord, type TargetEntry } from '@openmig/shared';
import { entriesWithTheirRows, recordedCopies } from './whose-copy-is-it.ts';
import { MemoryLedger, verificationReaderOf } from './__testing__/memory.ts';

const TENANT = asTenantId('00920174-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00920174-e29b-41d4-a716-446655440002');
const SCAN = '<scan@printer.example>';
const FIRST = naturalKeyHash(SCAN);
const own = (sentAt: number) => letterKeyHash(SCAN, sentAt);

/** The rows that are found for these, each by what it is called here. */
async function rowsOf(rows: Record<string, Partial<LedgerRecord>>, entries: ReadonlyArray<Partial<TargetEntry>>): Promise<string[][]> {
  const ledger = new MemoryLedger();
  for (const more of Object.values(rows)) {
    await ledger.recordIfAbsent({
      tenantId: TENANT, mappingId: MAPPING, itemType: 'email', naturalKeyHash: FIRST, naturalKey: 'scan@printer.example', contentHash: 'aa', targetId: '1', targetCollection: 'INBOX',
      createdAt: '2027-01-01T09:00:00.000Z', status: 'copied', collection: 'INBOX', ...more,
    });
  }
  const names = new Map(Object.entries(rows).map(([name, { naturalKeyHash: key = FIRST }]) => [key, name]));
  const reindexer = {
    listEntries: async function* () {
      for (const entry of entries) yield { targetId: '1', mailboxId: 'INBOX', naturalKey: SCAN, ...entry } as TargetEntry;
    },
  };
  const found: string[][] = [];
  const recorded = await recordedCopies(verificationReaderOf(ledger), TENANT, MAPPING, 'email');
  for await (const { rows: keys } of entriesWithTheirRows(reindexer as never, recorded)) found.push(keys.map((key) => names.get(key) ?? (recorded.hashes.has(key) ? key : 'nobody’s')));
  return found;
}

const THREE = {
  one: { sentAt: 100 },
  two: { naturalKeyHash: own(200), sentAt: 200, targetId: '2' },
  three: { naturalKeyHash: own(300), sentAt: 300, targetId: '3' },
};

describe('a copy of one of several emails with one Message-ID', () => {
  it('is that of the row whose copy has its number, whatever the listing says of its date', async () => {
    expect(await rowsOf(THREE, [{ targetId: '3', sentAt: 300 }, { targetId: '1', sentAt: 100 }, { targetId: '2' }])).toEqual([['three'], ['one'], ['two']]);
    expect(await rowsOf(THREE, [{ targetId: '2', sentAt: 999 }]), 'two dates that are not read the same').toEqual([['two']]);
  });

  it('is that of the one that was sent when it was, where its number is another one by now', async () => {
    expect(await rowsOf(THREE, [{ targetId: '8', sentAt: 200 }, { targetId: '9', sentAt: 100 }, { targetId: '3', sentAt: 300 }])).toEqual([['two'], ['one'], ['three']]);
    // A number holds within its own mailbox alone.
    expect(await rowsOf(THREE, [{ targetId: '3', mailboxId: 'Archive', sentAt: 200 }])).toEqual([['two']]);
  });

  it('is nobody’s where it is neither: its owner has one of their own from that scanner', async () => {
    expect(await rowsOf(THREE, [{ targetId: '7', sentAt: 400 }])).toEqual([['nobody’s']]);
  });

  it('is that of one whose copy was removed, and so no second copy of another one', async () => {
    const removed = { ...THREE, two: { ...THREE.two, status: 'tombstoned' as const } };
    expect(await rowsOf(removed, [{ targetId: '1', sentAt: 100 }, { targetId: '2', mailboxId: 'Trash', sentAt: 200 }])).toEqual([['one'], ['two']]);
  });

  it('is found in each of two folders, where one of them lies in both', async () => {
    const inTwo = { ...THREE, 'two in Sent': { naturalKeyHash: placeKeyHash(own(200), 'Sent'), placeOf: own(200), sentAt: 200, collection: 'Sent', targetCollection: 'Sent', targetId: '5' } };
    const found = await rowsOf(inTwo, [{ targetId: '1', sentAt: 100 }, { targetId: '2', sentAt: 200 }, { targetId: '5', mailboxId: 'Sent', sentAt: 200 }, { targetId: '3', sentAt: 300 }]);
    expect(found.flat().sort()).toEqual(['one', 'three', 'two', 'two in Sent']);
  });

  it('is found by the Message-ID alone where neither says a date, and where there is one email with it, as ever', async () => {
    expect(await rowsOf(THREE, [{ targetId: '9' }])).toEqual([['one']]);
    expect(await rowsOf({ one: {} }, [{ targetId: '9', sentAt: 100 }])).toEqual([['one']]);
  });
});
