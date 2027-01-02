// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * STARTING OVER, IN THE LEDGER THAT THE PASSES ARE TESTED WITH (workplan 0190 T2, 2027-01-02). The rule itself is held on the real tables, in
 * `packages/ledger/src/__tests__/starting-over.ts`. A double that did otherwise would prove what the product does not do, so its answers
 * to the same questions are held here.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  asMappingId, asTenantId, beforeItStartedOverKey, bytesToCopyAgain, CHECKS_TAKEN_BACK_KEY, ownCursorKey, STARTED_OVER_KEY, START_OVER_REMOVED_KEY, type LedgerRecord,
} from '@openmig/shared';
import { MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0190b00f-e29b-41d4-a716-446655440001');
const [MINE, OTHER] = [asMappingId('0190b00f-e29b-41d4-a716-446655440002'), asMappingId('0190b00f-e29b-41d4-a716-446655440003')];
const NOTE = { key: START_OVER_REMOVED_KEY, value: '1' };
const WHEN = '2026-12-01T10:00:00.000Z';

let ledger: MemoryLedger;
beforeEach(() => void (ledger = new MemoryLedger()));

const put = (naturalKeyHash: string, more: Partial<LedgerRecord> = {}) => {
  const row: LedgerRecord = { tenantId: TENANT, mappingId: MINE, itemType: 'file', naturalKeyHash, contentHash: '', targetId: `there/${naturalKeyHash}`, targetVersion: 'v1', createdAt: WHEN, status: 'copied', ...more };
  ledger.rows.set([row.tenantId, row.mappingId, row.itemType, naturalKeyHash].join('\u0000'), row);
};
const keys = () => [...ledger.rows.values()].map(({ mappingId, itemType, naturalKeyHash }) => `${mappingId === MINE ? '' : 'other '}${itemType} ${naturalKeyHash}`).sort();
const forget = (key: string, was: { targetId: string; targetVersion?: string } = { targetId: `there/${key}`, targetVersion: 'v1' }) => ledger.forgetCopy(TENANT, MINE, 'file', key, was, NOTE);
const note = () => ledger.cursors.get(TENANT, MINE, NOTE.key);

describe('the double', () => {
  it('gives the rows of a kind a page at a time, in the order of their keys', async () => {
    for (const key of ['c', 'a', 'b']) put(key);
    put('bb', { itemType: 'email' });
    put('bbb', { mappingId: OTHER });
    const page = async (after: string | undefined) => (await ledger.rowsAfter(TENANT, MINE, 'file', after, 2)).map((r) => r.naturalKeyHash);
    expect([await page(undefined), await page('b'), await page('c')]).toEqual([['a', 'b'], ['c'], []]);
  });

  it('forgets a copy with its note, and where the note fails or the row has another copy, neither', async () => {
    put('a');
    put('a', { mappingId: OTHER });
    for (const was of [{ targetId: 'else', targetVersion: 'v1' }, { targetId: 'there/a', targetVersion: 'v2' }, { targetId: 'there/a' }]) expect(await forget('a', was)).toBe(false);
    expect(await note()).toBeUndefined();
    const { set } = ledger.cursors;
    ledger.cursors.set = () => Promise.reject(new Error('no room'));
    await expect(forget('a')).rejects.toThrow('no room');
    ledger.cursors.set = set;
    expect(keys()).toEqual(['file a', 'other file a']);
    expect(await forget('a')).toBe(true);
    expect([keys(), (await note())?.value]).toEqual([['other file a'], '1']);
    expect(await forget('a')).toBe(false);
  });

  it('takes along the first copy of a file that moved, and not what had to go', async () => {
    put('new', { sourceRef: 'n1' });
    put('old', { sourceRef: 'n1', status: 'tombstoned', movedToNaturalKeyHash: 'new', deletionReportedAt: WHEN, deletionAppliedAt: WHEN });
    put('gone', { sourceRef: 'n1', status: 'tombstoned', deletionReportedAt: WHEN, deletionAppliedAt: WHEN });
    expect(await forget('new')).toBe(true);
    expect(keys()).toEqual(['file gone']);
  });

  it('is a draft again for the kinds that were chosen, with what its owner had removed', async () => {
    put('copied');
    put('theirs', { status: 'adopted' });
    put('removed', { status: 'tombstoned', deletionReportedAt: WHEN, deletionAppliedAt: WHEN });
    put('relocated', { status: 'tombstoned', movedToNaturalKeyHash: 'copied', deletionAppliedAt: WHEN, moveAcknowledgedAt: WHEN });
    put('mail', { itemType: 'email' });
    put('copied', { mappingId: OTHER });
    for (const [mapping, domain] of [[MINE, 'file'], [MINE, 'email'], [OTHER, 'file']] as const) await ledger.notePlaceMade(TENANT, mapping, domain, { targetId: 'A', name: 'A', depth: 0 });
    for (const key of ['INBOX', ownCursorKey('file', 'A'), STARTED_OVER_KEY]) await ledger.cursors.set(TENANT, MINE, key, { value: '7' });
    const there = async () => Promise.all(['INBOX', ownCursorKey('file', 'A'), beforeItStartedOverKey(ownCursorKey('file', 'A')), STARTED_OVER_KEY, CHECKS_TAKEN_BACK_KEY].map(async (key) => (await ledger.cursors.get(TENANT, MINE, key)) !== undefined));
    await ledger.aboutToStartOver(TENANT, MINE, ['file']);
    expect(await there()).toEqual([true, false, true, true, true]);
    await ledger.draftAgain(TENANT, MINE, ['file']);
    expect(keys()).toEqual(['email mail', 'file removed', 'other file copied']);
    expect(await there()).toEqual([true, false, false, true, true]);
    const places = async (mapping: typeof MINE, domain: 'file' | 'email') => (await ledger.placesMade(TENANT, mapping, domain)).length;
    expect([await places(MINE, 'file'), await places(MINE, 'email'), await places(OTHER, 'file')]).toEqual([0, 1, 1]);
    expect(ledger.startedOver.map(({ was }) => was)).toEqual(['about_to', 'draft_again']);
  });

  it('keeps how much may be copied again uncounted, where the cursors are cleared right after a removal', async () => {
    const of = { cursors: ledger.cursors, tenantId: TENANT, mappingId: MINE };
    await ledger.cursors.set(TENANT, MINE, 'INBOX', { value: '7' });
    await ledger.cursors.set(TENANT, MINE, START_OVER_REMOVED_KEY, { value: JSON.stringify({ of: WHEN, kinds: { file: { goes: 1, alreadyGone: 0, stays: {}, bytes: 5000 } } }) });
    await ledger.cursors.clear(TENANT, MINE);
    expect([await bytesToCopyAgain(of), await ledger.cursors.get(TENANT, MINE, 'INBOX'), await note()]).toEqual([{ file: 5000 }, undefined, undefined]);
  });
});
