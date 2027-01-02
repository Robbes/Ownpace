// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHICH OLD COPIES ONE PRESS IS FOR, AND WHERE A COPY STANDS (0058 T31, 2027-01-02). What becomes of an order is in core and at the
 * doors of both editions (`all-old-copies-with-one-press`). Here are the rules that the page, the doors and the pass share.
 */
import { describe, expect, it } from 'vitest';
import { folderOnRow } from './hash.ts';
import { asMappingId, asTenantId } from './ids.ts';
import { areOneFile, askedFor, oldCopiesAsked, oldCopiesNow, oldCopiesOf, oldCopiesUnderWay, orderOldCopies, readOldCopiesOrder, tellOldCopies, type OldCopiesOrder } from './old-copies.ts';
import type { CursorStore, ItemMove, SyncCursor } from './ports.ts';

describe('whether two copies are of one file beyond doubt', () => {
  const copy = { status: 'copied', sourceRef: 'id:1', contentHash: 'h:1' };
  it('they are where both are ours, with one number and the same content', () => {
    expect(areOneFile(copy, copy)).toBe(true);
    expect(areOneFile(copy, { ...copy, status: 'updated' })).toBe(true);
  });
  it.each([
    ['another number', { sourceRef: 'id:2' }],
    ['other content', { contentHash: 'h:2' }],
    ['a copy that was there before us', { status: 'adopted' }],
    ['one that was removed', { status: 'tombstoned' }],
    ['one that failed', { status: 'failed' }],
    ['no status', { status: undefined }],
  ])('they are not with %s, whichever of the two it is', (_what, differs) => {
    expect(areOneFile(copy, { ...copy, ...differs })).toBe(false);
    expect(areOneFile({ ...copy, ...differs }, copy)).toBe(false);
  });
  it.each([['no number', { sourceRef: null }], ['an empty number', { sourceRef: '' }], ['no content recorded', { contentHash: null }], ['empty content', { contentHash: '' }]])('what neither says is never the same: %s', (_what, nothing) => {
    expect(areOneFile({ ...copy, ...nothing }, { ...copy, ...nothing })).toBe(false);
  });
});

describe('the rows that one press is for', () => {
  const row = (n: number, more: Partial<ItemMove> = {}): ItemMove => ({
    domain: 'file', naturalKeyHash: `old ${n}`, from: 'photos', to: 'Photos', toNaturalKeyHash: `new ${n}`, sameFile: true, recordedAt: `2027-01-02T09:0${n}:00.000Z`, ...more,
  });
  const all = [
    row(1), row(2), row(3),
    row(4, { sameFile: undefined }),
    row(5, { acknowledgedAt: '2027-01-02T10:00:00.000Z', decided: 'kept' }),
    row(6, { toNaturalKeyHash: undefined }),
    row(7, { recordedAt: undefined }),
    row(8, { domain: 'email' }),
  ] as ItemMove[];
  const which = (rows: readonly ItemMove[]) => rows.map(({ naturalKeyHash }) => naturalKeyHash);

  it('are open, of one file, and a relocation of a file', () => {
    expect(which(oldCopiesOf(all))).toEqual(['old 1', 'old 2', 'old 3']);
  });
  it('are none past the switch of files, and up to a moment only those told by then', () => {
    expect(oldCopiesOf(all, { afterCutover: ['file'] })).toEqual([]);
    expect(which(oldCopiesOf(all, { afterCutover: ['email'] }))).toHaveLength(3);
    expect(which(oldCopiesOf(all, { upTo: '2027-01-02T09:02:00.000Z' }))).toEqual(['old 1', 'old 2']);
  });
  it('are asked for by their number, and the newest of them', () => {
    expect(askedFor(oldCopiesOf([...all].reverse()))).toEqual({ count: 3, upTo: '2027-01-02T09:03:00.000Z' });
    expect(askedFor([])).toBeUndefined();
  });
  it('and a door reads that, and nothing else', () => {
    expect(oldCopiesAsked({ count: 3, upTo: '2027-01-02T09:03:00.000Z', more: 1 })).toEqual({ ok: true, asked: { count: 3, upTo: '2027-01-02T09:03:00.000Z' } });
    for (const sent of [undefined, null, 'all', [], {}, { count: 3 }, { count: -1, upTo: '2027-01-02' }, { count: 1e20, upTo: '2027-01-02' }, { count: 3, upTo: 5 }, { count: 3, upTo: `2027-01-02${' '.repeat(99)}` }]) {
      expect(oldCopiesAsked(sent), JSON.stringify(sent)).toMatchObject({ ok: false, refusal: { error: 'count_required' } });
    }
  });
});

describe('an order as it stands for whoever looks now', () => {
  const going: OldCopiesOrder = { orderedAt: '2027-01-02T09:00:00.000Z', count: 30, removed: 12, stayed: [], state: 'going' };
  const now = { decides: true, runs: true, finished: false };
  it('goes on while a pass copies files, and waits while none does', () => {
    expect(oldCopiesNow(going, now)).toBe(going);
    expect(oldCopiesNow(going, { ...now, runs: false })).toEqual({ ...going, waits: true });
  });
  it('is over once the files have switched over, or the migration is finished', () => {
    expect(oldCopiesNow(going, { ...now, decides: false })).toEqual({ ...going, state: 'stopped', stoppedBecause: 'after_cutover' });
    for (const decides of [true, false]) expect(oldCopiesNow(going, { decides, runs: false, finished: true })).toEqual({ ...going, state: 'stopped', stoppedBecause: 'not_running' });
  });
  it('and one that has ended, or none, is what it is', () => {
    const done = { ...going, state: 'done' as const };
    expect(oldCopiesNow(done, { decides: false, runs: false, finished: true })).toBe(done);
    expect(oldCopiesNow(undefined, now)).toBeUndefined();
  });
});

describe('an order that whoever looks is told has ended', () => {
  const rows = [1, 2].map((n): ItemMove => ({ domain: 'file', naturalKeyHash: `old-${n}`, from: 'a', to: 'b', sameFile: true, recordedAt: `2027-01-02T09:0${n}:00.000Z` }) as ItemMove);
  const decides = { decides: true, runs: true, finished: false };
  function kept() {
    const values = new Map<string, SyncCursor>();
    const cursors = {
      get: async (_tenant: unknown, _mapping: unknown, key: string) => values.get(key),
      set: async (_tenant: unknown, _mapping: unknown, key: string, cursor: SyncCursor) => void values.set(key, cursor),
    } as unknown as CursorStore;
    return { cursors, tenantId: asTenantId('0058e310-e29b-41d4-a716-446655440001'), mappingId: asMappingId('0058e310-e29b-41d4-a716-446655440002') };
  }
  it.each([
    ['the files switched over, and the switch is undone', { ...decides, decides: false }, 'after_cutover'],
    ['the migration was finished, and runs again', { ...decides, runs: false, finished: true }, 'not_running'],
  ])('has ended, whatever comes after: %s', async (_what, then, because) => {
    const of = kept();
    await orderOldCopies(of, rows, new Date('2027-01-02T10:00:00Z'));
    const told = await tellOldCopies(of, (await readOldCopiesOrder(of))!, then, new Date('2027-01-02T10:05:00Z'));
    expect(told).toMatchObject({ state: 'stopped', stoppedBecause: because, endedAt: '2027-01-02T10:05:00.000Z' });
    expect(await oldCopiesUnderWay(of)).toBeUndefined();
    expect(await tellOldCopies(of, (await readOldCopiesOrder(of))!, decides, new Date('2027-01-02T10:10:00Z'))).toEqual(told);
  });
  it('and one that waits, or goes on, is left as it is', async () => {
    const of = kept();
    const going = await orderOldCopies(of, rows, new Date('2027-01-02T10:00:00Z'));
    expect(await tellOldCopies(of, going, { ...decides, runs: false }, new Date())).toEqual({ ...going, waits: true });
    expect(await tellOldCopies(of, going, decides, new Date())).toEqual(going);
    expect(await oldCopiesUnderWay(of)).toMatchObject({ gone: { removed: 0 } });
  });
  it('and nobody orders none', async () => {
    await expect(orderOldCopies(kept(), [], new Date())).rejects.toThrow('at least one');
  });
});

describe('in which folder a copy of a file stands', () => {
  const at = (collection: string, naturalKey: string | null, domain = 'file') => folderOnRow({ domain, collection, naturalKey });
  it('the one in its path, where capitals or an accent are all that differs', () => {
    expect(at("2016/Foto's", "2016/foto's/1.jpg")).toBe("2016/foto's");
    expect(at('/Photos/', 'photos/1.jpg')).toBe('photos');
    expect(at('Caf\u00e9', 'Cafe\u0301/menu.pdf')).toBe('Cafe\u0301');
  });
  it('the collection, where they are the same, and where anything else differs or is not recorded', () => {
    expect(at('/Photos', 'Photos/1.jpg')).toBe('/Photos');
    expect(at('/', 'report.pdf')).toBe('/');
    expect(at('Archive', 'photos/1.jpg')).toBe('Archive');
    for (const none of [null, '']) expect(at('Photos', none)).toBe('Photos');
    expect(at('INBOX', 'inbox/1', 'email')).toBe('INBOX');
  });
});
