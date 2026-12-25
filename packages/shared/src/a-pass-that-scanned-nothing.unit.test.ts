// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASS THAT SCANNED NOTHING, AND WHAT THAT SAYS (live, 2026-12-25).
 *
 * The rule and its words (`a-pass-that-scanned-nothing.ts`). What the pass
 * counts, and that both runners say it, is held where each lives:
 * `a-quiet-pass-is-not-a-failing-listing.unit.test.ts` in `packages/core`,
 * and the runners' own tests.
 */

import { describe, it, expect } from 'vitest';
import { scannedNothing, scannedNothingSaid, type CollectionsRead } from './a-pass-that-scanned-nothing.ts';

const read = (over: Partial<CollectionsRead>): CollectionsRead => ({
  scanned: 0,
  collectionsRead: 0,
  sawNothingAtFirstRead: 0,
  sawNothingSinceACursor: 0,
  keywordsChanged: 0,
  stopped: false,
  ...over,
});

describe('what a pass that scanned no item found', () => {
  it('nothing anywhere: every collection it read was read from the beginning and gave nothing', () => {
    expect(scannedNothing(read({ collectionsRead: 5, sawNothingAtFirstRead: 5 }))).toEqual({
      found: 'nothing-anywhere',
      collections: 5,
    });
  });

  it('nothing changed: every collection it read was read since a cursor, and gave nothing at all', () => {
    expect(scannedNothing(read({ collectionsRead: 1, sawNothingSinceACursor: 1 }))).toEqual({
      found: 'nothing-changed',
      collections: 1,
    });
  });

  it.each([
    ['an empty collection beside one that is followed', read({ collectionsRead: 3, sawNothingAtFirstRead: 2, sawNothingSinceACursor: 1 })],
    ['a read a marker or a window set aside whole, or one that reported a removal', read({ collectionsRead: 2 })],
    ['such a read beside a quiet cursor', read({ collectionsRead: 2, sawNothingSinceACursor: 1 })],
    ['mail that changed its flags and nothing else', read({ collectionsRead: 3, sawNothingSinceACursor: 3, keywordsChanged: 1 })],
    ['a pass that read no collection', read({})],
  ])('says nothing more than its counts for %s', (_what, pass) => {
    expect(scannedNothing(pass)).toBeUndefined();
  });

  it('nothing anywhere does not ask about flags: no mail was ever copied whose flags could change', () => {
    expect(scannedNothing(read({ collectionsRead: 2, sawNothingAtFirstRead: 2, keywordsChanged: 0 }))).toEqual({
      found: 'nothing-anywhere',
      collections: 2,
    });
  });

  it('says nothing for a pass that scanned an item, whatever else it read', () => {
    expect(scannedNothing(read({ scanned: 1, collectionsRead: 2, sawNothingAtFirstRead: 2 }))).toBeUndefined();
    expect(scannedNothing(read({ scanned: 3, collectionsRead: 1, sawNothingSinceACursor: 1 }))).toBeUndefined();
  });

  it('says nothing for a pass that stopped: it did not finish looking', () => {
    expect(scannedNothing(read({ collectionsRead: 5, sawNothingAtFirstRead: 5, stopped: true }))).toBeUndefined();
    expect(scannedNothing(read({ collectionsRead: 1, sawNothingSinceACursor: 1, stopped: true }))).toBeUndefined();
  });
});

describe('the words after a data type’s counts', () => {
  it('warn for nothing anywhere, in the sentence the run log has carried since 2026-09-12', () => {
    expect(scannedNothingSaid({ found: 'nothing-anywhere', collections: 5 })).toEqual({
      level: 'warn',
      words:
        '5 collection(s) listed and NOT ONE ITEM scanned in any of them. A source with nothing in it lists no ' +
        'collections, so this is not that: either the listing inside them is failing or they are genuinely empty.',
    });
  });

  it('say, and do not warn, that nothing changed', () => {
    const said = scannedNothingSaid({ found: 'nothing-changed', collections: 1 });
    expect(said).toEqual({ level: 'info', words: 'nothing new or changed in 1 collection(s) since the last pass.' });
    // Nothing in it reads like the warning.
    expect(said!.words).not.toMatch(/NOT ONE|failing|empty/);
  });

  it('are none where the pass found nothing to say', () => {
    expect(scannedNothingSaid(undefined)).toBeUndefined();
  });
});
