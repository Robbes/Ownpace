// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE FIRST PASS AFTER AN ORDER TO START OVER THAT ENDED WHILE ONE COPY WAS BEING REMOVED (workplan 0190 T10, 2027-01-02). Whoever ends one takes the row of
 * that copy off the books, and then a pass finds the copy or makes it. But a worker can be killed between the two, and the books can be away: that is
 * one of the reasons for which an order ends. So both editions ask once more, here, before they copy anything. Once it copies, the
 * row under that key is of a copy that is there.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { StartOverDeps } from '@openmig/core';
import { asMappingId, asTenantId, orderStartOver, stopStartOver, START_OVER_REMOVED_KEY, type LedgerRecord } from '@openmig/shared';
import { MemoryCursorStore, MemoryLedger } from '../../core/src/__testing__/memory.ts';
import { startOverInThePlaceOfAPass } from './starting-over.ts';

const TENANT = asTenantId('0190a507-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0190a507-e29b-41d4-a716-446655440002');
const NOW = new Date('2027-01-02T10:00:00.000Z');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

it('takes the row of that copy off the books, once, and lets the pass copy', async () => {
  const [ledger, cursors] = [new MemoryLedger(), new MemoryCursorStore()];
  ledger.cursors = cursors;
  const row = (naturalKeyHash: string): LedgerRecord => ({
    tenantId: TENANT, mappingId: MAPPING, itemType: 'file', naturalKeyHash, contentHash: 'h', targetId: naturalKeyHash, targetVersion: 'v1', createdAt: '2026-12-01T00:00:00Z', status: 'copied', sizeBytes: 7,
  });
  for (const key of ['one', 'two']) await ledger.recordIfAbsent(row(key));
  const of = { cursors, tenantId: TENANT, mappingId: MAPPING };
  await orderStartOver(of, { kinds: ['file'] }, NOW);
  const kept = { of: 'x', kinds: { file: { goes: 3, alreadyGone: 0, stays: {}, bytes: 20 } }, sending: { domain: 'file', key: 'one' } };
  await cursors.set(TENANT, MAPPING, START_OVER_REMOVED_KEY, { value: JSON.stringify(kept) });
  // Ended by somebody who had no books at hand, or whose worker was killed then.
  await stopStartOver(of, NOW);

  const deps = { ...of, ledger, open: () => Promise.reject(new Error('nothing is opened')), beforeEverySwitch: async () => true, othersWriteThere: async () => false } satisfies StartOverDeps;
  const keys = () => [...ledger.rows.values()].map(({ naturalKeyHash }) => naturalKeyHash);
  const said = async () => JSON.parse((await cursors.get(TENANT, MAPPING, START_OVER_REMOVED_KEY))!.value) as object;
  expect(await startOverInThePlaceOfAPass(deps, Date.now() + 1000)).toBeUndefined();
  expect([keys(), await said()]).toEqual([['two'], { of: 'x', kinds: { file: { goes: 3, alreadyGone: 0, stays: {}, bytes: 27 } } }]);

  // That pass copies it once more. The next one has nothing to take off the books.
  await ledger.recordIfAbsent(row('one'));
  expect(await startOverInThePlaceOfAPass(deps, Date.now() + 1000)).toBeUndefined();
  expect(keys().sort()).toEqual(['one', 'two']);
});
