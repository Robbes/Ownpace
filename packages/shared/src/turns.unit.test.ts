// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE WRITER AT A TIME FOR ONE LETTER (0092 T38). What the turns are for is in `turns.ts`. The passes that take them are in
 * `packages/core/src/two-old-accounts-at-once.unit.test.ts`, and the runs that ask their worker for them in
 * `packages/scheduler/src/pg-boss/run-in-child.unit.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { aNameForAWriter, inTurn, LOOK_AGAIN_AFTER_MS, takeTurnsFrom, turnsOfThisProcess, type Turn, type TurnAsked } from './turns.ts';

const ask = (writer: string, letter = '<a@x>', account = 'new@example.com'): TurnAsked => ({ account, letter, writer });
/** Whether it is this one's turn by now. */
const comes = async (turn: Promise<Turn>): Promise<boolean> => {
  let has = false;
  void turn.then(() => (has = true));
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  return has;
};

afterEach(() => takeTurnsFrom(turnsOfThisProcess()));

describe('a turn for a letter', () => {
  it('goes to one writer at a time, in the order they asked', async () => {
    const take = turnsOfThisProcess();
    const [first, second, third] = [take(ask('one')), take(ask('two')), take(ask('three'))];
    expect([await comes(first), await comes(second), await comes(third)]).toEqual([true, false, false]);
    (await first).over();
    expect([await comes(second), await comes(third)]).toEqual([true, false]);
    // Once more changes nothing: the third still waits for the second.
    (await first).over();
    expect(await comes(third)).toBe(false);
    (await second).over();
    expect(await comes(third)).toBe(true);
  });

  it('is of that letter in that account alone', async () => {
    const take = turnsOfThisProcess();
    await take(ask('one'));
    expect(await comes(take(ask('two', '<b@x>')))).toBe(true);
    expect(await comes(take(ask('two', '<a@x>', 'another@example.com')))).toBe(true);
    expect(await comes(take(ask('two')))).toBe(false);
  });

  it('is over when the work failed too', async () => {
    takeTurnsFrom(turnsOfThisProcess());
    await expect(inTurn(ask('one'), () => Promise.reject(new Error('the server went away')))).rejects.toThrow('the server went away');
    await expect(inTurn(ask('two'), () => Promise.resolve('written'))).resolves.toBe('written');
  });

  it('keeps two writers apart, whatever each does meanwhile', async () => {
    takeTurnsFrom(turnsOfThisProcess());
    const there: string[] = [];
    const write = (who: string) =>
      inTurn(ask(who), async () => {
        const isThere = there.length > 0;
        for (let i = 0; i < 5; i += 1) await Promise.resolve();
        if (!isThere) there.push(who);
      });
    await Promise.all([write('one'), write('two'), write('three')]);
    expect(there).toEqual(['one']);
  });
});

describe('whether others write to the account', () => {
  it('is so while one does, whatever letters it writes, and for a minute after', async () => {
    let now = 0;
    const take = turnsOfThisProcess(() => now);
    const othersWrite = async (writer: string, letter: string, account?: string): Promise<boolean> => {
      const turn = await take(ask(writer, letter, account));
      turn.over();
      return turn.othersWrite;
    };
    expect(await othersWrite('one', '<1@x>')).toBe(false);
    expect(await othersWrite('one', '<2@x>')).toBe(false);
    expect(await othersWrite('two', '<3@x>')).toBe(true);
    expect(await othersWrite('one', '<4@x>')).toBe(true);
    expect(await othersWrite('three', '<4@x>', 'another@example.com')).toBe(false);

    now += 60_000;
    expect(await othersWrite('one', '<5@x>')).toBe(true);
    now += 1;
    expect(await othersWrite('one', '<6@x>')).toBe(false);
  });

  it('counts from the end of a long turn, and whoever waited for one knows it', async () => {
    let now = 0;
    const take = turnsOfThisProcess(() => now);
    const long = await take(ask('one'));
    const waits = take(ask('two'));
    now += 10 * 60_000;
    long.over();
    expect((await waits).othersWrite).toBe(true);
    expect((await take(ask('two', '<b@x>'))).othersWrite).toBe(true);
  });

  it('is remembered longer than a writer that is alone goes without asking its server', async () => {
    let now = 0;
    const take = turnsOfThisProcess(() => now);
    (await take(ask('one'))).over();
    now += 2 * LOOK_AGAIN_AFTER_MS;
    expect((await take(ask('two'))).othersWrite).toBe(true);
  });
});

it('a writer has a name of its own', () => {
  expect(new Set(Array.from({ length: 100 }, aNameForAWriter)).size).toBe(100);
});
