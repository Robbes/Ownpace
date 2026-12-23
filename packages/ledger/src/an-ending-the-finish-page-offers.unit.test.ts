// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ENDING THE FINISH PAGE OFFERS IS THE ENDING THE DOOR ACCEPTS (workplan
 * 0128 T3, T5 slice 7b).
 *
 * The Finish page shows an End and a Keep copying beside each data type, and
 * the door decides whether a press is accepted. Both ask one rule,
 * `decidePathEnding`, over the same facts (`readPathStopFacts`): the page is
 * offered what `pathEndingChoices` makes of them, with each data type's phase
 * as the reader believes it. The door itself is pinned on PGlite in
 * `an-ending-per-data-type.unit.test.ts`.
 */

import { describe, it, expect } from 'vitest';
import type { PathStopFacts } from './a-stop-per-data-type.ts';
import { pathEndingChoices } from './an-ending-per-data-type.ts';

const facts = (status: string, carried: PathStopFacts['carried']): PathStopFacts => ({ status, carried });

describe('each data type, as the Finish page offers it', () => {
  it('before its cutover and in it: End and Keep copying', () => {
    expect(
      pathEndingChoices(
        facts('active', [
          { domain: 'email', phase: 'active', stopped: false },
          { domain: 'calendar', phase: 'cutover', stopped: false },
        ]),
      ),
    ).toEqual([
      { domain: 'email', phase: 'active', stopped: false, offers: ['end', 'keep'] },
      { domain: 'calendar', phase: 'cutover', stopped: false, offers: ['end', 'keep'] },
    ]);
  });

  it('ended, it can be kept copying again; kept, it can be ended', () => {
    expect(
      pathEndingChoices(
        facts('continuous', [
          { domain: 'email', phase: 'done', stopped: false },
          { domain: 'file', phase: 'continuous', stopped: false },
        ]),
      ),
    ).toEqual([
      { domain: 'email', phase: 'done', stopped: false, offers: ['keep'] },
      { domain: 'file', phase: 'continuous', stopped: false, offers: ['end'] },
    ]);
  });

  it('stopped by its owner, it can be ended, and kept only once resumed', () => {
    expect(
      pathEndingChoices(
        facts('active', [
          { domain: 'email', phase: 'active', stopped: true },
          { domain: 'calendar', phase: 'active', stopped: false },
        ]),
      )[0],
    ).toEqual({ domain: 'email', phase: 'active', stopped: true, offers: ['end'] });
  });

  it('offers nothing while the migration is paused or never started', () => {
    expect(pathEndingChoices(facts('paused', [{ domain: 'email', phase: 'paused', stopped: false }]))).toEqual([]);
  });

  it('reads a data type with no row, and rows that do not add up to the status, as the status', () => {
    expect(pathEndingChoices(facts('cutover', [{ domain: 'email', stopped: false }]))).toEqual([
      { domain: 'email', phase: 'cutover', stopped: false, offers: ['end', 'keep'] },
    ]);
    // Resumed by hand after its finish: the status says `active`, the rows still `done`.
    expect(
      pathEndingChoices(
        facts('active', [
          { domain: 'email', phase: 'done', stopped: false },
          { domain: 'file', phase: 'done', stopped: false },
        ]),
      ),
    ).toEqual([
      { domain: 'email', phase: 'active', stopped: false, offers: ['end', 'keep'] },
      { domain: 'file', phase: 'active', stopped: false, offers: ['end', 'keep'] },
    ]);
  });

  // A TEST MIGRATION (workplan 0162 T1, the fifth thing T3 left to settle):
  // never finished, so its data types are listed where they are and offered
  // neither, in every phase where another migration's would be offered one.
  // The page's banner says why, and the door refuses a press (T3).
  it('offers a test migration neither End nor Keep, and lists each data type where it is', () => {
    const marked = { testMarker: '[Ownpace-test]' };
    expect(
      pathEndingChoices({
        ...facts('active', [
          { domain: 'email', phase: 'active', stopped: false },
          { domain: 'calendar', phase: 'cutover', stopped: false },
          { domain: 'file', phase: 'active', stopped: true },
        ]),
        ...marked,
      }),
    ).toEqual([
      { domain: 'email', phase: 'active', stopped: false, offers: [] },
      { domain: 'calendar', phase: 'cutover', stopped: false, offers: [] },
      { domain: 'file', phase: 'active', stopped: true, offers: [] },
    ]);
    expect(
      pathEndingChoices({
        ...facts('continuous', [
          { domain: 'email', phase: 'done', stopped: false },
          { domain: 'file', phase: 'continuous', stopped: false },
        ]),
        ...marked,
      }).map((c) => c.offers),
    ).toEqual([[], []]);
    // The same facts without a marker are offered as above.
    expect(
      pathEndingChoices(facts('active', [{ domain: 'email', phase: 'active', stopped: false }]))[0]!.offers,
    ).toEqual(['end', 'keep']);
  });

  // A MIGRATION OF ONLY THE LAST 90 DAYS (workplan 0170 D8; 2026-12-23): its
  // data types were offered both, and the door took either press, as if the
  // three months were the whole account.
  it('offers a migration of only the last 90 days neither, and lists each data type where it is', () => {
    const carried: PathStopFacts['carried'] = [
      { domain: 'email', phase: 'active', stopped: false },
      { domain: 'contact', phase: 'active', stopped: false },
      { domain: 'file', phase: 'active', stopped: true },
    ];
    expect(pathEndingChoices({ ...facts('active', carried), recentOnly: true })).toEqual([
      { domain: 'email', phase: 'active', stopped: false, offers: [] },
      { domain: 'contact', phase: 'active', stopped: false, offers: [] },
      { domain: 'file', phase: 'active', stopped: true, offers: [] },
    ]);
    expect(pathEndingChoices(facts('active', carried)).map((c) => c.offers)).toEqual([['end', 'keep'], ['end', 'keep'], ['end']]);
  });

  it('offers nothing for one that never ran: it starts with its migration', () => {
    expect(
      pathEndingChoices(
        facts('active', [
          { domain: 'email', phase: 'active', stopped: false },
          { domain: 'file', phase: 'ready', stopped: false },
        ]),
      )[1],
    ).toEqual({ domain: 'file', phase: 'ready', stopped: false, offers: [] });
  });
});
