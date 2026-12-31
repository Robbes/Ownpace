// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A TASK THAT MOVED TO ANOTHER LIST (0092 T18, 2026-12-31).
 *
 * Its copy stays in the list it was copied to, as an appointment's does (T15), and nothing else was done
 * with it. Somebody drags a task from *Mine* to *Team*, and ticks it off or gives it another name there.
 * In the new account it stood open, under its old name, and all that was told was the move.
 *
 * Driven through the real pass and the real readers of three kinds of old account. Google lists every
 * task on every pass, so what is not in a list has left it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { taskNaturalKeyHash } from '@openmig/shared';
import { googleTaskUid } from '../../connectors/src/google-tasks-source.ts';
import { MAPPING, migration, TASK_KINDS, TENANT } from './__testing__/calendars.ts';
import { MemoryLedger } from './__testing__/memory.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

const CALL = 'call-the-bank';

describe.each(TASK_KINDS)('a task that moves to another list of %s', (kind, account) => {
  /** What the task is called by in the new account: Google's own id does not go in a file name. */
  const uid = kind === 'Google Tasks' ? googleTaskUid(CALL) : CALL;
  const key = taskNaturalKeyHash(uid);

  /** Copied from Mine, and moved to Team. */
  const moved = async () => {
    const old = account();
    old.put('Mine', CALL, 'Call the bank');
    old.put('Team', 'milk', 'Milk');
    const m = migration(old);
    expect(await m.pass()).toMatchObject({ created: 2 });
    old.remove('Mine', CALL);
    old.put('Team', CALL, 'Call the bank');
    expect(await m.pass()).toMatchObject({ created: 0, moved: 1, failed: 0 });
    expect(await m.moves()).toEqual(['Mine to Team']);
    return { old, m };
  };

  it('says in the new account what it says in the old, where its copy stands', async () => {
    const { old, m } = await moved();
    old.change('Team', CALL, 'Call the bank: done');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1, failed: 0, conflicted: 0 });
    expect(m.holds(uid)).toEqual(['Mine: Call the bank: done']);
    expect(await m.pass(), 'and then there is nothing left to write').toMatchObject({ created: 0, updated: 0, failed: 0 });
  });

  it('and goes on doing so once its owner left it where it is', async () => {
    const { old, m } = await moved();
    expect(await m.ledger.resolveMove(TENANT, MAPPING, key, 'keep')).toBe(true);
    old.change('Team', CALL, 'Call the bank on Monday');
    expect(await m.pass()).toMatchObject({ updated: 1, moved: 0 });
    expect(m.holds(uid)).toEqual(['Mine: Call the bank on Monday']);
    expect(await m.moves(), 'and is not asked again').toEqual([]);
  });

  it('after the switch nothing is written over', async () => {
    const { old, m } = await moved();
    old.change('Team', CALL, 'something else');
    expect(await m.pass(undefined, true)).toMatchObject({ updated: 0 });
    expect(m.holds(uid)).toEqual(['Mine: Call the bank']);
  });
});

describe.each(TASK_KINDS.slice(0, 2))('a task in two lists of %s', (_kind, account) => {
  it('is a task in each, and each follows its own', async () => {
    const old = account();
    old.put('Mine', CALL, 'Call the bank');
    old.put('Team', CALL, 'Call the bank');
    const m = migration(old);
    await m.pass();
    await m.pass();
    expect(m.holds(CALL).sort()).toEqual(['Mine: Call the bank', 'Team: Call the bank']);
    old.change('Team', CALL, 'Call them together');
    await m.pass();
    expect(m.holds(CALL).sort()).toEqual(['Mine: Call the bank', 'Team: Call them together']);
    expect(await m.moves()).toEqual([]);
  });

  it('is a task in each in a migration that ran before too, whatever was asked there about its calendars', async () => {
    const old = account();
    old.put('Mine', CALL, 'Call the bank');
    old.put('Team', CALL, 'Call the bank');
    const ledger = new MemoryLedger();
    const m = migration(old, ledger);
    // The builds before knew one row for a task.
    const { placesOf, openMoves } = ledger;
    Object.assign(ledger, { placesOf: undefined, openMoves: undefined });
    await m.pass();
    await m.pass();
    expect(await m.moves()).toEqual(['Mine to Team']);
    // What alpha.58 kept of a migration, once for all its data types.
    await m.cursors.set(TENANT, MAPPING, '\u0001old-moves-asked\u0001', { value: 'asked' });

    Object.assign(ledger, { placesOf, openMoves });
    await m.pass();
    await m.pass();
    expect(m.holds(CALL).sort()).toEqual(['Mine: Call the bank', 'Team: Call the bank']);
    expect(await m.moves(), 'the move nobody made is taken back').toEqual([]);
  });
});
