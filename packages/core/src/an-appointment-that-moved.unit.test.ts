// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN APPOINTMENT THAT MOVED TO ANOTHER CALENDAR GOES ON BEING FOLLOWED (0092 T15, 2026-12-31).
 *
 * Its copy stays in the calendar it was copied to, since where a copy stands is for its owner to
 * say. Until this change that was all that ever happened to it. One set an hour later after its move
 * kept its old hour in the new account, one that was called off stayed there, and of both only the
 * move was told.
 *
 * What it says is the old account's until the switch. So that is written where the copy stands, over
 * the same three kinds of old account as `an-appointment-in-two-calendars.unit.test.ts`.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { calendarNaturalKeyHash, placeKeyHash } from '@openmig/shared';
import { caldav, KINDS, MAPPING, migration, TENANT, type OldAccount } from './__testing__/calendars.ts';

const DENTIST = 'dentist';
const KEY = calendarNaturalKeyHash(DENTIST);

const move = (old: OldAccount, uid: string, from: string, to: string, title: string): void => {
  old.remove(from, uid);
  old.put(to, uid, title);
};

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

describe.each(KINDS)('an appointment that moves to another calendar of %s', (_kind, account) => {
  /** Copied from Mine, and moved to Team. */
  const moved = async () => {
    const old = account();
    old.put('Mine', DENTIST, 'at 9');
    old.put('Team', 'party');
    const m = migration(old);
    await m.pass();
    move(old, DENTIST, 'Mine', 'Team', 'at 9');
    expect(await m.pass()).toMatchObject({ created: 0, moved: 1, failed: 0 });
    expect(await m.moves()).toEqual(['Mine to Team']);
    return { old, m };
  };

  it('says in the new account what it says in the old, where its copy stands', async () => {
    const { old, m } = await moved();
    old.change('Team', DENTIST, 'at 11');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1, failed: 0, conflicted: 0 });
    expect(m.holds(DENTIST)).toEqual(['Mine: at 11']);
    expect(await m.moves(), 'and its owner is still asked about its place').toEqual(['Mine to Team']);
    expect(await m.pass(), 'and then there is nothing left to write').toMatchObject({ created: 0, updated: 0, failed: 0 });
  });

  it('and goes on doing so once its owner left it where it is', async () => {
    const { old, m } = await moved();
    await m.ledger.resolveMove(TENANT, MAPPING, KEY, 'keep');
    old.change('Team', DENTIST, 'at 14');
    expect(await m.pass()).toMatchObject({ updated: 1, moved: 0 });
    expect(m.holds(DENTIST)).toEqual(['Mine: at 14']);
    expect(await m.moves(), 'and is not asked again').toEqual([]);
  });

  it('is asked about where it went last, and followed there', async () => {
    const { old, m } = await moved();
    move(old, DENTIST, 'Team', 'Club', 'at 9');
    await m.pass();
    expect(await m.moves()).toEqual(['Mine to Club']);
    old.change('Club', DENTIST, 'at 16');
    await m.pass();
    expect(m.holds(DENTIST)).toEqual(['Mine: at 16']);
  });

  it('back where it was, nothing is asked any more, and it is followed there', async () => {
    const { old, m } = await moved();
    move(old, DENTIST, 'Team', 'Mine', 'at 10');
    await m.pass();
    expect(await m.moves()).toEqual([]);
    expect(await m.offered()).toEqual([]);
    old.change('Mine', DENTIST, 'at 12');
    await m.pass();
    expect(m.holds(DENTIST)).toEqual(['Mine: at 12']);
  });

  it('called off where it went, its copy is offered', async () => {
    const { old, m } = await moved();
    old.remove('Team', DENTIST);
    await m.pass();
    if (!old.namesRemovals) {
      expect(await m.offered(), 'this server names no removal').toEqual([]);
      return;
    }
    expect(await m.offered()).toEqual(['Mine']);
    expect(await m.moves(), 'and is no longer a question of where it stands').toEqual([]);
    expect(await m.press(KEY)).toMatchObject({ ok: true });
    expect(m.holds(DENTIST)).toEqual([]);
  });

  it('and back again after that, it is there, and its copy is offered no more', async () => {
    const { old, m } = await moved();
    old.remove('Team', DENTIST);
    await m.pass();
    old.put('Team', DENTIST, 'at 9 after all');
    await m.pass();
    expect(await m.offered()).toEqual([]);
    expect(await m.moves()).toEqual(['Mine to Team']);
    expect(m.holds(DENTIST)).toEqual(['Mine: at 9 after all']);
  });

  it('back where it was and still where it went, it has a copy in both, though the write failed at first', async () => {
    const { old, m } = await moved();
    old.put('Mine', DENTIST, 'mine again');
    m.target.busy = true;
    await m.pass();
    for (const _pass of [1, 2]) await m.pass();
    expect(m.holds(DENTIST).sort()).toEqual(['Mine: mine again', 'Team: at 9']);
    expect(await m.moves()).toEqual([]);
    expect(await m.offered()).toEqual([]);
  });

  it('and so it has when its owner had left the move as it was', async () => {
    const { old, m } = await moved();
    await m.ledger.resolveMove(TENANT, MAPPING, KEY, 'keep');
    old.put('Mine', DENTIST, 'mine again');
    for (const _pass of [1, 2, 3]) await m.pass();
    expect(m.holds(DENTIST).sort()).toEqual(['Mine: mine again', 'Team: at 9']);
  });

  it('of one in two calendars, the copy that is followed is the one of the calendar it left', async () => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, DENTIST, 'at 9');
    const m = migration(old);
    await m.pass();
    move(old, DENTIST, 'Team', 'Club', 'at 9');
    await m.pass();
    old.change('Club', DENTIST, 'at 11 in the club');
    await m.pass();
    expect(m.holds(DENTIST)).toEqual(['Mine: at 9', 'Team: at 11 in the club']);
    expect(await m.moves()).toEqual(['Team to Club']);
    const further = placeKeyHash(KEY, old.pathOf('Team'));
    expect(await m.ledger.find(TENANT, MAPPING, 'calendar', further)).toMatchObject({ collection: old.pathOf('Team'), movedToCollection: old.pathOf('Club') });
  });

  it('a copy its owner changed in the new account stays theirs', async () => {
    const { old, m } = await moved();
    m.target.edit('Mine/dentist', 'my own words');
    old.change('Team', DENTIST, 'at 11');
    expect(await m.pass()).toMatchObject({ updated: 0, conflicted: 1 });
    expect(m.holds(DENTIST)).toEqual(['Mine: my own words']);
    old.change('Team', DENTIST, 'at 12');
    await m.pass();
    expect(m.holds(DENTIST)).toEqual(['Mine: my own words']);
  });

  it('a write that failed is tried again at the same place', async () => {
    const { old, m } = await moved();
    old.change('Team', DENTIST, 'at 11');
    m.target.busy = true;
    expect(await m.pass()).toMatchObject({ failed: 1, updated: 0 });
    expect(await m.ledger.find(TENANT, MAPPING, 'calendar', KEY)).toMatchObject({ status: 'failed', collection: old.pathOf('Mine') });
    expect(await m.pass()).toMatchObject({ failed: 0, updated: 1 });
    expect(m.holds(DENTIST)).toEqual(['Mine: at 11']);
    expect(await m.moves()).toEqual(['Mine to Team']);
  });

  it('after the switch nothing is written over', async () => {
    const { old, m } = await moved();
    old.change('Team', DENTIST, 'at 11');
    expect(await m.pass(undefined, true)).toMatchObject({ updated: 0, failed: 0 });
    expect(m.holds(DENTIST)).toEqual(['Mine: at 9']);
  });
});

describe('a move that an earlier build told', () => {
  it('is no reason to write over the copy, when the first calendar has the appointment after all', async () => {
    const old = caldav(true);
    old.put('Mine', DENTIST, 'mine');
    const m = migration(old);
    await m.pass();
    // As that build left it: in both calendars, on record as moved, and its owner left it there.
    await m.ledger.recordMove(TENANT, MAPPING, 'calendar', KEY, old.pathOf('Team'));
    await m.ledger.resolveMove(TENANT, MAPPING, KEY, 'keep');
    old.put('Team', DENTIST, 'of the team');
    await m.pass();
    old.change('Team', DENTIST, 'of the team, at 11');
    await m.pass();
    expect(m.holds(DENTIST)).toEqual(['Mine: mine']);
  });
});
