// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT THE NUMBER BESIDE *NEEDS YOU* COUNTS, KIND BY KIND (workplan 0189 T18,
 * small finding d). It added deletions and moves, which stop nothing, to
 * failures, which hold Finish back. So it grew whenever somebody tidied their
 * mailbox, and a number that does that gets ignored. Every kind the read
 * carries is asked here on its own: in the number, among what can wait, or in
 * neither.
 */
import { describe, it, expect } from 'vitest';
import type { MappingAttention } from '@openmig/shared';
import { addedUp, canWait, canWaitTotal, needsYouTotal, waitingOn, whereItWaits } from './needs-you.ts';

const quiet = (over: Partial<MappingAttention> = {}): MappingAttention => ({
  mappingId: 'm1',
  pendingDecisions: 0,
  deletionsWaiting: 0,
  movesWaiting: 0,
  failuresWaiting: 0,
  readyForCutover: false,
  autoApplied: 0,
  sharingOpen: 0,
  ...over,
});

describe('what a card counts, kind by kind', () => {
  it.each([
    // Holds Finish back, stops the copying, or waits on a choice only a person makes.
    ['failures', { failuresWaiting: 3 }, 3, 0],
    ['data types whose grace period ended', { graceEnded: ['email', 'calendar'] }, 2, 0],
    ['a migration that stopped, once', { failing: ['email', 'calendar', 'contact'] }, 1, 0],
    ['one that is starting over, whose count waits for an answer', { startOverWaits: true }, 1, 0],
    // Stops nothing.
    ['deletions', { deletionsWaiting: 4 }, 0, 4],
    ['moves', { movesWaiting: 5 }, 0, 5],
    // In neither: each is said in a place of its own.
    ["the organisation's decisions, which are no card's", { pendingDecisions: 2 }, 0, 0],
    ['ready to finish', { readyForCutover: true }, 0, 0],
    ['the sharing checklist', { sharingOpen: 6 }, 0, 0],
    ['what was removed by itself', { autoApplied: 7 }, 0, 0],
    ['the question keep or finish', { keepOrFinish: { why: 'copied', since: '2026-11-28T10:00:00Z' } }, 0, 0],
    // It stops on a day unless somebody answers, so it is one thing that waits.
    ['the same with a day on it', { keepOrFinish: { why: 'copied', since: '2026-11-28T10:00:00Z', plan: 'small', stopsFrom: '2027-12-01' } }, 1, 0],
  ] satisfies [string, Partial<MappingAttention>, number, number][])('%s', (_kind, over, needs, wait) => {
    expect(waitingOn(quiet(over), true)).toBe(needs);
    expect(canWait(quiet(over), true)).toBe(wait);
  });

  it('counts nothing for a finished migration, or for one with nothing waiting', () => {
    for (const a of [undefined, quiet(), quiet({ finished: true, blindSpots: ['the sharing checklist: timeout'] })]) {
      expect(waitingOn(a, true)).toBe(0);
      expect(canWait(a, true)).toBe(0);
    }
  });

  it('is unknown, never nought, where the read failed or a queue was not read (hard rule 9)', () => {
    const blind = quiet({ failuresWaiting: 1, movesWaiting: 1, blindSpots: ['the moves queue: timeout'] });
    for (const count of [waitingOn, canWait]) {
      expect(count(quiet(), false)).toBeUndefined();
      expect(count(blind, true)).toBeUndefined();
      expect(addedUp([quiet(), blind], true, count)).toBeUndefined();
    }
  });

  it("adds up a person's migrations, each count on its own", () => {
    const theirs = [quiet({ failuresWaiting: 2, movesWaiting: 1 }), undefined, quiet({ deletionsWaiting: 3, failing: ['email'] })];
    expect(addedUp(theirs, true, waitingOn)).toBe(3);
    expect(addedUp(theirs, true, canWait)).toBe(4);
  });
});

describe("the menu's two totals", () => {
  it("adds the organisation's decisions to the number, wherever they ride, and to nothing else", () => {
    const attention = {
      mappings: [quiet({ failuresWaiting: 2, pendingDecisions: 1 }), quiet({ deletionsWaiting: 3, movesWaiting: 1 })],
      tenant: { pendingDecisions: 1 },
    };
    expect(needsYouTotal(attention)).toBe(4);
    expect(canWaitTotal(attention)).toBe(4);
  });

  it('leaves the number at nought when somebody only tidied their mailbox', () => {
    expect(needsYouTotal({ mappings: [quiet({ deletionsWaiting: 412, movesWaiting: 9 })] })).toBe(0);
  });
});

it('leads to the migrations where one has stopped, and to the steps otherwise', () => {
  expect(whereItWaits([quiet({ failing: ['email'] })])).toBe('#migrations');
  expect(whereItWaits([quiet({ startOverWaits: true })])).toBe('#migrations');
  const question = { why: 'copied', since: '2026-11-28T10:00:00Z' } as const;
  expect(whereItWaits([quiet({ keepOrFinish: { ...question, stopsFrom: '2027-12-01' } })])).toBe('#migrations');
  expect(whereItWaits([quiet({ keepOrFinish: question })])).toBe('#before-you-switch');
  expect(whereItWaits([quiet({ failuresWaiting: 1 }), undefined])).toBe('#before-you-switch');
});
