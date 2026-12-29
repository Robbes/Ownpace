// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT STOPS IS WHAT COUNTS (workplan 0189 T18, small finding d; the owner,
 * 2026-12-29: *"yes, as proposed"*).
 *
 * *Needs you: 6* added deletions and moves to failures. A failure blocks the
 * switch. A deletion or a move that waits blocks nothing: the copy stays as
 * it is until somebody decides. So the count grew whenever somebody tidied
 * their old mailbox, and a count that always grows is a count nobody reads.
 *
 * Held here: what waits on a person is what stops a migration or blocks its
 * switch, and the rest is counted beside it, as what may be done and need
 * not be. Neither is ever a guess (hard rule 9).
 */
import { describe, it, expect } from 'vitest';
import type { MappingAttention } from '@openmig/shared';
import { needsYouTotal, optionalOn, optionalTotal, waitingOn, whereItWaits } from './needs-you.ts';

const quiet = (mappingId: string, over: Partial<MappingAttention> = {}): MappingAttention => ({
  mappingId,
  pendingDecisions: 0,
  deletionsWaiting: 0,
  movesWaiting: 0,
  failuresWaiting: 0,
  readyForCutover: false,
  autoApplied: 0,
  sharingOpen: 0,
  ...over,
});

describe('what waits on a person about one migration', () => {
  it('is what blocks its switch: the failures that wait for a decision', () => {
    expect(waitingOn(quiet('m', { failuresWaiting: 2 }), true)).toBe(2);
  });

  it('and what stopped it: a data type whose grace period ended, and a failure only a person can end, as one', () => {
    expect(waitingOn(quiet('m', { graceEnded: ['email', 'calendar'] }), true)).toBe(2);
    expect(waitingOn(quiet('m', { failing: ['email', 'calendar', 'contact'] }), true)).toBe(1);
  });

  it('is not a deletion or a move that waits: those block nothing', () => {
    expect(waitingOn(quiet('m', { deletionsWaiting: 4, movesWaiting: 1 }), true)).toBe(0);
    expect(waitingOn(quiet('m', { failuresWaiting: 2, deletionsWaiting: 4, movesWaiting: 1 }), true)).toBe(2);
  });

  it('is not Ready to switch, the sharing checklist, or the organisation’s decisions', () => {
    expect(waitingOn(quiet('m', { readyForCutover: true, sharingOpen: 3, pendingDecisions: 2 }), true)).toBe(0);
  });

  it('is nothing for a finished migration, and for one the read does not list', () => {
    expect(waitingOn(quiet('m', { finished: true, failuresWaiting: 2 }), true)).toBe(0);
    expect(waitingOn(undefined, true)).toBe(0);
  });

  it('could not be counted where the read failed, or could not look in a queue', () => {
    expect(waitingOn(quiet('m', { failuresWaiting: 2 }), false)).toBeUndefined();
    expect(waitingOn(quiet('m', { blindSpots: ['the moves queue: timeout'] }), true)).toBeUndefined();
  });
});

describe('what may be done and need not be', () => {
  it('is the deletions and the moves that wait', () => {
    expect(optionalOn(quiet('m', { deletionsWaiting: 4, movesWaiting: 1 }), true)).toBe(5);
  });

  it('is none of what stops or blocks', () => {
    expect(optionalOn(quiet('m', { failuresWaiting: 2, graceEnded: ['email'], failing: ['file'] }), true)).toBe(0);
  });

  it('is nothing for a finished migration, whose queues nobody reads', () => {
    expect(optionalOn(quiet('m', { finished: true, deletionsWaiting: 4 }), true)).toBe(0);
    expect(optionalOn(undefined, true)).toBe(0);
  });

  it('could not be counted where the read failed, or could not look in a queue', () => {
    expect(optionalOn(quiet('m', { deletionsWaiting: 4 }), false)).toBeUndefined();
    expect(optionalOn(quiet('m', { deletionsWaiting: 4, blindSpots: ['the failures queue: timeout'] }), true)).toBeUndefined();
  });
});

describe('the menu’s two counts', () => {
  const attention = {
    mappings: [
      quiet('m1', { failuresWaiting: 2, graceEnded: ['email'], pendingDecisions: 1, deletionsWaiting: 3 }),
      quiet('m2', { movesWaiting: 1, readyForCutover: true, sharingOpen: 3 }),
    ],
    tenant: { pendingDecisions: 1 },
  };

  it('what waits: what the cards count, and the organisation’s decisions wherever they ride', () => {
    expect(needsYouTotal(attention)).toBe(5);
  });

  it('what need not be done: the deletions and moves of every migration', () => {
    expect(optionalTotal(attention)).toBe(4);
  });

  it('neither is counted where a queue could not be read', () => {
    const blind = { mappings: [quiet('m1', { failuresWaiting: 2, blindSpots: ['the moves queue: timeout'] })] };
    expect(needsYouTotal(blind)).toBeUndefined();
    expect(optionalTotal(blind)).toBeUndefined();
    const orgBlind = { mappings: [quiet('m1', { deletionsWaiting: 2 })], tenant: { blindSpots: ['the decisions: timeout'] } };
    expect(needsYouTotal(orgBlind)).toBeUndefined();
    // What waits in a migration's own queues was read all the same.
    expect(optionalTotal(orgBlind)).toBe(2);
  });

  it('a finished migration whose checklist could not be read holds neither back', () => {
    const one = {
      mappings: [
        quiet('m1', { failuresWaiting: 2, movesWaiting: 1 }),
        quiet('m2', { finished: true, blindSpots: ['the sharing checklist: timeout'] }),
      ],
    };
    expect(needsYouTotal(one)).toBe(2);
    expect(optionalTotal(one)).toBe(1);
  });
});

describe('where on a person’s page it is said', () => {
  it('beside their migrations when one has stopped, else at the steps', () => {
    expect(whereItWaits([quiet('m', { failing: ['email'] })])).toBe('#migrations');
    expect(whereItWaits([quiet('m', { failuresWaiting: 1 })])).toBe('#before-you-switch');
    expect(whereItWaits([quiet('m', { deletionsWaiting: 1 })])).toBe('#before-you-switch');
  });
});
