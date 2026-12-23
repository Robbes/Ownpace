// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE MEASURING BEHIND A TEST HAS AN END OF ITS OWN (workplan 0136 T8).
 *
 * A Test answers its person after 26 seconds at most, and the measuring of the
 * account goes on behind that answer, into the row. It reads servers somebody
 * typed, like the Test does, so it is held as the Test is: two minutes, 32 MB
 * for all its kinds of data together, and two at once for one organisation.
 *
 * Each of the three can be left out without another test noticing: the
 * measuring still answers, and only a server that never stops shows it. So the
 * qualifier is stood in for here by one that looks at what it was given.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AnswerTooLarge,
  allowanceUnderWay,
  holdAnswersToASize,
  type Allowance,
} from '@openmig/shared/what-an-answer-may-take';

/** What the stand-in does once it has begun, and the allowance each one was given. */
let measure: (given: Allowance | undefined) => Promise<undefined>;
let begun: Array<Allowance | undefined>;

vi.mock('@openmig/orchestration/account-qualification', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/account-qualification')>()),
  qualifyArchive: () => {
    const given = allowanceUnderWay();
    begun.push(given);
    return measure(given);
  },
}));

const { qualifyAndRemember, DOOR_BUDGET_MS } = await import('./qualify-and-remember.ts');
const { probeAnswers } = await import('../probe-answer.ts');

/** The measuring of one account, as the Test's door asks for it. */
const measuring = (organisation: string) =>
  qualifyAndRemember(
    organisation,
    'a-connection',
    'archive',
    {},
    {},
    'somebody',
    Date.now() + DOOR_BUDGET_MS,
    probeAnswers('testing a connection', organisation),
  );

const TWO_MINUTES = 2 * 60 * 1000;
const MB = 1024 * 1024;

describe('the measuring behind a Test', () => {
  let letGo: (() => void) | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    begun = [];
  });

  afterEach(() => {
    letGo?.();
    letGo = undefined;
    vi.useRealTimers();
  });

  it('ends two minutes after it began, and closes what it still has open', async () => {
    measure = (given) =>
      new Promise((_, reject) => given?.signal.addEventListener('abort', () => reject(given.signal.reason as Error)));
    const answer = measuring('an-organisation-that-waits');
    await vi.advanceTimersByTimeAsync(DOOR_BUDGET_MS);
    // The door has answered, and the measuring goes on.
    await expect(answer).resolves.toBe('pending');
    expect(begun[0]?.signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(TWO_MINUTES - DOOR_BUDGET_MS - 1);
    expect(begun[0]?.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(begun[0]?.signal.aborted).toBe(true);
  });

  it('reads 32 MB at most, all its kinds of data together', async () => {
    letGo = holdAnswersToASize();
    let refused: unknown;
    measure = (given) => {
      given?.take(20 * MB);
      given?.take(12 * MB);
      try {
        given?.take(1);
      } catch (error) {
        refused = error;
      }
      return Promise.resolve(undefined);
    };
    await measuring('an-organisation-with-much');
    expect(refused).toBeInstanceOf(AnswerTooLarge);
  });

  it('goes two at once for one organisation, the third in its turn, and another organisation beside them', async () => {
    const over: Array<() => void> = [];
    measure = () => new Promise((resolve) => over.push(() => resolve(undefined)));
    const three = [measuring('one'), measuring('one'), measuring('one')];
    const other = measuring('two');
    await vi.advanceTimersByTimeAsync(0);
    expect(begun).toHaveLength(3);

    over[0]!();
    await vi.advanceTimersByTimeAsync(0);
    expect(begun).toHaveLength(4);

    over.forEach((end) => end());
    await vi.advanceTimersByTimeAsync(0);
    await expect(Promise.all([...three, other])).resolves.toEqual([undefined, undefined, undefined, undefined]);
  });
});
