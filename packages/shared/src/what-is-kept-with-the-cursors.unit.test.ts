// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * OF WHICH DATA TYPE IS WHAT STANDS WITH THE CURSORS (workplan 0190 T2, 2027-01-02). When one kind of a migration starts over, the others go on
 * from where they were. Mail, calendars and address books keep their place under the path alone, so of those nobody can tell them apart, and
 * each of the three counts for all.
 */
import { describe, expect, it } from 'vitest';
import { DISCOVERY_DOMAINS } from './discovery.ts';
import {
  beforeItStartedOverKey, CHECKS_TAKEN_BACK_KEY, discardedScanCursorKey, isKeptForOneOf, namesAskedUntilKey, oldMovesAskedKey, ownCursorKey, sharedPlaceKey, sinceTheSwitchKey, STAYS_WHEN_ALL_STARTS_OVER,
} from './ports.ts';
import { keywordCursorKey, windowCursorKey, windowRecordKey } from './recent-window.ts';

const PATH = ['email', 'calendar', 'contact'];
const of = (key: string) => DISCOVERY_DOMAINS.filter((domain) => isKeptForOneOf([domain], key)).slice().sort();

describe('what stands with the cursors', () => {
  it.each(DISCOVERY_DOMAINS)('is of %s alone where its key says so', (domain) => {
    for (const key of [oldMovesAskedKey(domain), namesAskedUntilKey(domain), sinceTheSwitchKey(domain), sharedPlaceKey(domain, 'email'), windowRecordKey(domain)]) expect([key, of(key)]).toEqual([key, [domain]]);
  });
  it('is of files or tasks where they keep their own place, and else of the three that share one', () => {
    for (const domain of ['file', 'task']) {
      const key = ownCursorKey(domain, 'email');
      for (const one of [key, windowCursorKey(key), beforeItStartedOverKey(key), beforeItStartedOverKey(windowCursorKey(key))]) expect(of(one)).toEqual([domain]);
    }
    for (const key of ['INBOX', '/calendars/file/', 'file']) {
      for (const one of [key, windowCursorKey(key), beforeItStartedOverKey(key), keywordCursorKey(windowCursorKey(key))]) expect(of(one)).toEqual(PATH.slice().sort());
    }
    expect(of('\u0001slow-files\u0001file')).toEqual(['file']);
    expect(of(discardedScanCursorKey('Trash'))).toEqual(['email']);
  });
  it('is of each of them where nobody knows, and when the checks were taken back is no place that was reached', () => {
    expect(of('\u0001something-new')).toEqual([...DISCOVERY_DOMAINS].sort());
    expect(STAYS_WHEN_ALL_STARTS_OVER).toContain(CHECKS_TAKEN_BACK_KEY);
  });
});
