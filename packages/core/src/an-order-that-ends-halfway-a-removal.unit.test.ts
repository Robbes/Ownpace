// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN ORDER TO START OVER THAT ENDS WHILE ONE COPY WAS BEING REMOVED (workplan 0190 T10, 2027-01-02). A worker was killed between the removal and its
 * row, or the new account said nothing any more after it carried one out. The copy is gone then, and its row says that it is there. Only a next
 * run of the order looked at that. Ended by then, by whomever, a pass passed by what was there, so that one never came back and no list said so.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bytesToCopyAgain, startOverOrdered, startOverRemoved } from '@openmig/shared';
import { startingOver } from './__testing__/start-over.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

/** Thirty files, copied, counted and confirmed. */
async function confirmed() {
  const all = startingOver();
  for (let n = 0; n < 30; n += 1) all.put(`Photos/${n}.txt`);
  await all.pass();
  await all.press();
  await all.carryOut();
  await all.confirm();
  return all;
}
type All = Awaited<ReturnType<typeof confirmed>>;

/** A worker that is killed right after its first copy went, before that is written down. */
async function killedAfterTheRemoval(all: All): Promise<void> {
  const forget = vi.spyOn(all.ledger, 'forgetCopy').mockImplementation(() => new Promise(() => undefined));
  void all.carryOut();
  await vi.waitFor(() => expect(forget).toHaveBeenCalled());
  forget.mockRestore();
  expect([all.there.size, all.ledger.rows.size]).toEqual([29, 30]);
}
/** What is kept of it has no copy under way any more. */
const underWay = async (all: All) => (await startOverRemoved(all.of, (await startOverOrdered(all.of))!))?.sending;

describe('the copy that went comes back with the next pass', () => {
  it('after Stop', async () => {
    const all = await confirmed();
    await killedAfterTheRemoval(all);
    await all.stop();
    expect(await all.told()).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
    expect([await underWay(all), all.ledger.rows.size]).toEqual([undefined, 29]);
    await all.pass();
    expect(all.there.size).toBe(30);
  });

  it('after a run that finds something switched over, or a permission that was taken back', async () => {
    for (const ends of [{ beforeEverySwitch: async () => false }, { whyItStops: async () => 'grant_withdrawn' }]) {
      const all = await confirmed();
      await killedAfterTheRemoval(all);
      expect(await all.carryOut(ends)).toMatchObject({ ended: 'stopped' });
      expect([await underWay(all), all.ledger.rows.size]).toEqual([undefined, 29]);
      await all.pass();
      expect(all.there.size).toBe(30);
    }
  });

  it('after the order gave up, for the new account went away right after it carried one out', async () => {
    const all = await confirmed();
    const real = all.target as unknown as { removeItem: (path: string, options: { onlyLook?: boolean }) => Promise<unknown> };
    const removeItem = real.removeItem;
    let away = false;
    real.removeItem = async (path, options) => {
      if (away) throw new Error('connect ETIMEDOUT');
      const came = await removeItem(path, options);
      if (!options.onlyLook && all.changes.length === 10) {
        away = true;
        throw new Error('socket hang up');
      }
      return came;
    };
    for (let runs = 0; runs < 12 && (await all.told())!.state === 'removing'; runs += 1) await all.carryOut();
    expect(await all.told()).toMatchObject({ state: 'ended', because: 'no_answer' });
    away = false;
    await all.pass();
    expect(all.there.size).toBe(30);
  });
});

it('one that had not gone yet is left where it is, and is there once', async () => {
  const all = await confirmed();
  // It wrote down which one it was about to remove, and no more.
  all.state.before = (what) => (what === 'remove' ? new Promise<void>(() => undefined) : undefined);
  void all.carryOut();
  await vi.waitFor(async () => expect(await underWay(all)).toBeDefined());
  all.state.before = undefined;
  await all.stop();
  expect([all.there.size, all.ledger.rows.size]).toEqual([30, 29]);
  await all.pass();
  expect([all.there.size, [...all.ledger.rows.values()].filter(({ status }) => status === 'adopted').length]).toEqual([30, 1]);
});

it('Stop while a run removes one: that run counts it, and says that somebody stopped it', async () => {
  const all = await confirmed();
  all.state.before = async (what) => {
    if (what === 'remove' && all.changes.length === 9) await all.stop();
  };
  expect(await all.carryOut()).toMatchObject({ ended: 'by_hand', went: 10 });
  expect(await all.told()).toMatchObject({ state: 'ended', because: 'stopped_by_hand', removed: { goes: 10 } });
  expect([all.there.size, all.ledger.rows.size, await underWay(all)]).toEqual([20, 20, undefined]);
});

it('what went then is no first copy when it comes back (ADR-0014)', async () => {
  const all = await confirmed();
  const bytes = () => [...all.there.values()].reduce((sum, { text }) => sum + text.length, 0);
  const before = bytes();
  await killedAfterTheRemoval(all);
  await all.stop();
  expect(await bytesToCopyAgain(all.of)).toEqual({ file: before - bytes() });
});
