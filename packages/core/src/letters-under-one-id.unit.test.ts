// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHOSE ROW A LETTER IS (0092 T17, 2026-12-31), where several share one Message-ID: by the handle
 * the source gives it, and where that says nothing, by the letter itself. The pass is held to it in
 * `two-letters-under-one-id.unit.test.ts`; this holds the choice alone.
 */
import { describe, it, expect } from 'vitest';
import { asMappingId, asTenantId, type LedgerRecord } from '@openmig/shared';
import { handleIn, isIn, severalUnderOneKey, whoseRowsTheseAre } from './letters-under-one-id.ts';

interface Letter {
  readonly at: string;
  readonly says: string;
}
const row = (says: string, more: Partial<LedgerRecord> = {}): LedgerRecord => ({
  tenantId: asTenantId('00920017-e29b-41d4-a716-446655440001'),
  mappingId: asMappingId('00920017-e29b-41d4-a716-446655440002'),
  itemType: 'email',
  naturalKeyHash: `row of ${says}`,
  contentHash: says,
  targetId: `copy of ${says}`,
  createdAt: '2026-12-31T09:00:00.000Z',
  status: 'copied',
  collection: 'INBOX',
  ...more,
});

/** Whose row each letter is, as [handle, what the row's copy says]. */
async function whose(
  rows: LedgerRecord[],
  letters: Letter[],
  how: { readonly numberedAgain?: boolean; readonly stillHere?: ReadonlyArray<string> } = {},
): Promise<Record<string, string>> {
  const asked = await whoseRowsTheseAre(rows, letters, 'INBOX', {
    handleOf: (letter) => letter.at,
    numberedAgain: how.numberedAgain === true,
    stillHere: (one) => how.stillHere?.includes(one.contentHash) === true,
    isItsLetter: (one, letter) => Promise.resolve(one.contentHash === letter.says),
  });
  return Object.fromEntries([...asked].map(([handle, one]) => [handle, one.contentHash]));
}

describe('whose row a letter is', () => {
  it('is told by its handle, and one with a handle on no row is another letter', async () => {
    const rows = [row('one', { sourceRef: 'INBOX:1' }), row('two', { sourceRef: 'INBOX:2' })];
    const here = [
      { at: 'INBOX:2', says: 'two' },
      { at: 'INBOX:1', says: 'one' },
      { at: 'INBOX:3', says: 'three' },
    ];
    expect(await whose(rows, here)).toEqual({ 'INBOX:1': 'one', 'INBOX:2': 'two' });
  });

  it('is told by the letter where its own handle is gone: it left, and came back', async () => {
    const rows = [row('one', { sourceRef: 'INBOX:1' }), row('two', { sourceRef: 'INBOX:2' })];
    expect(await whose(rows, [{ at: 'INBOX:5', says: 'two' }, { at: 'INBOX:6', says: 'new' }])).toEqual({ 'INBOX:5': 'two' });
  });

  it('is not taken from a letter that is here still, though the listing does not show it', async () => {
    const rows = [row('one', { sourceRef: 'id-1' })];
    expect(await whose(rows, [{ at: 'id-2', says: 'one' }], { stillHere: ['one'] }), 'the very same letter, a second time').toEqual({});
    expect(await whose(rows, [{ at: 'id-2', says: 'one' }])).toEqual({ 'id-2': 'one' });
  });

  it('goes by the letters alone once the server has numbered the folder again', async () => {
    const rows = [row('one', { sourceRef: 'INBOX:1' }), row('two', { sourceRef: 'INBOX:2' })];
    // Each has the number now that the other one had.
    const here = [
      { at: 'INBOX:1', says: 'two' },
      { at: 'INBOX:2', says: 'one' },
    ];
    expect(await whose(rows, here, { numberedAgain: true })).toEqual({ 'INBOX:1': 'two', 'INBOX:2': 'one' });
  });

  it('is the first that is left, for a row that never said whose it is, or whose letters all read otherwise now', async () => {
    const unsaid = [row('one', { sourceRef: undefined }), row('two', { sourceRef: 'INBOX:2' })];
    expect(await whose(unsaid, [{ at: 'INBOX:2', says: 'two' }, { at: 'INBOX:7', says: 'one, with a line more' }])).toEqual({
      'INBOX:2': 'two',
      'INBOX:7': 'one',
    });
    const again = [{ at: 'INBOX:8', says: 'rewritten' }, { at: 'INBOX:9', says: 'rewritten too' }];
    const known = [row('one', { sourceRef: 'INBOX:1' }), row('two', { sourceRef: 'INBOX:2' })];
    expect(await whose(known, again, { numberedAgain: true }), 'as many letters as rows: none is new').toEqual({
      'INBOX:8': 'one',
      'INBOX:9': 'two',
    });
    expect(await whose(known, again), 'and with its own numbers, both are').toEqual({});
  });

  it('counts a row of a letter that went to this folder, by the handle it has here', async () => {
    const moved = row('one', { collection: 'Archive', sourceRef: 'Archive:4', movedToCollection: 'INBOX', movedRef: 'INBOX:3' });
    expect([isIn(moved, 'INBOX'), handleIn(moved, 'INBOX'), handleIn(moved, 'Archive')]).toEqual([true, 'INBOX:3', 'Archive:4']);
    expect(await whose([moved], [{ at: 'INBOX:3', says: 'one' }])).toEqual({ 'INBOX:3': 'one' });
    const unsure = row('one', { collection: 'Archive', movedToCollection: 'INBOX' });
    expect(isIn(unsure, 'INBOX'), 'a move nobody is sure of names no letter here').toBe(false);
  });
});

describe('the letters a listing names under one key', () => {
  it('are those with a handle each, named once, and only where there are more', () => {
    const letters = [
      { key: 'a', at: '1' },
      { key: 'b', at: '2' },
      { key: 'a', at: '3' },
      { key: 'a', at: '1' },
      { key: undefined, at: '4' },
      { key: 'b', at: undefined },
    ];
    const several = severalUnderOneKey(letters, (one) => one.key, (one) => one.at);
    expect([...several].map(([key, under]) => [key, under.map((one) => one.at)])).toEqual([['a', ['1', '3']]]);
  });
});
