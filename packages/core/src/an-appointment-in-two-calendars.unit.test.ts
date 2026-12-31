// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN APPOINTMENT IN TWO CALENDARS (0092 T14, 2026-12-31).
 *
 * Somebody sets one in the team's calendar and invites themselves. Then it is in their own
 * calendar as well, with the same UID. The ledger had one row for a UID, so the first calendar
 * got the copy, and the second was put on record as where the appointment had moved to. In the
 * new account it was missing from that one, and what changed there was never followed.
 *
 * Through the real pass, and the real readers of three kinds of old account:
 *
 *  1. **Google**, whose listing names what changed and what left since the last one;
 *  2. **a calendar server without that**, which lists the calendar whole on every pass;
 *  3. **Microsoft**, listed whole as well, with what left told by its absence.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { calendarNaturalKeyHash, oldMovesAskedKey, placeKeyHash, type LedgerRecord } from '@openmig/shared';
import { caldav, KINDS, MAPPING, migration, TENANT } from './__testing__/calendars.ts';
import { MemoryLedger } from './__testing__/memory.ts';

const BOTH = 'meeting';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

describe.each(KINDS)('an appointment in two calendars of %s', (_kind, account) => {
  it('arrives in both, and nothing is told as moved', async () => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    old.put('Mine', 'mine');
    old.put('Team', 'team');
    const m = migration(old);

    expect(await m.pass()).toMatchObject({ scanned: 4, created: 4, failed: 0 });
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: meeting']);
    expect(await m.moves()).toEqual([]);
    for (const _again of [1, 2]) expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
    expect(await m.moves()).toEqual([]);
    expect(await m.offered()).toEqual([]);
  });

  it('follows, in each, what its own calendar says', async () => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    await m.pass();

    old.change('Team', BOTH, 'in another room');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1 });
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: in another room']);
    old.change('Mine', BOTH, 'with my own notes');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1 });
    expect(m.holds(BOTH)).toEqual(['Mine: with my own notes', 'Team: in another room']);
    expect(await m.moves()).toEqual([]);
  });

  it.each([
    ['Mine', 'Team'],
    ['Team', 'Mine'],
  ])('taken out of %s, only that copy is offered, and %s keeps its own', async (gone, stays) => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    await m.pass();

    old.remove(gone, BOTH);
    await m.pass();
    expect(await m.offered()).toEqual(old.namesRemovals ? [gone] : []);
    expect(await m.moves()).toEqual([]);
    expect(m.holds(BOTH), 'and nothing is taken out by itself').toEqual(['Mine: meeting', 'Team: meeting']);
    if (!old.namesRemovals) return;

    const key = gone === 'Mine' ? calendarNaturalKeyHash(BOTH) : placeKeyHash(calendarNaturalKeyHash(BOTH), old.pathOf('Team'));
    expect(await m.press(key)).toMatchObject({ ok: true });
    expect(m.holds(BOTH)).toEqual([`${stays}: meeting`]);
    old.change(stays, BOTH, 'still on');
    await m.pass();
    expect(m.holds(BOTH), 'and it goes on following').toEqual([`${stays}: still on`]);
  });

  it('taken out of both, both are offered', async () => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    await m.pass();
    for (const calendar of ['Mine', 'Team']) old.remove(calendar, BOTH);
    await m.pass();
    expect(await m.offered()).toEqual(old.namesRemovals ? ['Mine', 'Team'] : []);
    expect(m.holds(BOTH)).toHaveLength(2);
  });

  it('one that moves is told as moved, and is not copied again', async () => {
    const old = account();
    old.put('Mine', 'moves');
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    await m.pass();
    old.remove('Mine', 'moves');
    old.put('Club', 'moves');
    old.remove('Team', BOTH);
    old.put('Club', BOTH);

    expect(await m.pass()).toMatchObject({ created: 0 });
    expect(m.holds('moves')).toEqual(['Mine: moves']);
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: meeting']);
    expect((await m.moves()).sort()).toEqual(['Mine to Club', 'Team to Club']);
    expect(await m.offered()).toEqual([]);
  });

  it('added to a second calendar later, it gets its copy there', async () => {
    const old = account();
    old.put('Team', BOTH);
    const m = migration(old);
    await m.pass();
    // Listed before the calendar it was copied from.
    old.put('Mine', BOTH);
    expect(await m.pass()).toMatchObject({ created: 1 });
    expect(m.holds(BOTH).sort()).toEqual(['Mine: meeting', 'Team: meeting']);
    expect(await m.moves()).toEqual([]);
  });

  it('gets its second copy in a migration that ran before, and the move nobody made is taken back', async () => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    old.put('Mine', 'moved');
    old.put('Club', 'nothing happened to it');
    const ledger = new MemoryLedger();
    const m = migration(old, ledger);
    // The builds before knew one row for a UID.
    const { placesOf, openMoves } = ledger;
    Object.assign(ledger, { placesOf: undefined, openMoves: undefined });
    await m.pass();
    old.remove('Mine', 'moved');
    old.put('Team', 'moved');
    await m.pass();
    expect((await m.moves()).sort()).toEqual(['Mine to Team', 'Mine to Team']);
    await m.cursors.forget(TENANT, MAPPING, oldMovesAskedKey('calendar'));
    // Its mail was asked about, which says nothing of its calendars.
    await m.cursors.set(TENANT, MAPPING, oldMovesAskedKey('email'), { value: 'asked' });

    Object.assign(ledger, { placesOf, openMoves });
    await m.pass();
    await m.pass();
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: meeting']);
    expect(m.holds('moved')).toEqual(['Mine: moved']);
    expect(await m.moves(), 'the one that did move stays').toEqual(['Mine to Team']);
  });
});

describe('a calendar that is left to its owner', () => {
  /** Mine is the account's own; Team is a colleague's, copied for a while and then no more. */
  const shared = () => {
    const old = caldav(true);
    const listFolders = old.source.listFolders.bind(old.source);
    old.source.listFolders = async () =>
      (await listFolders()).map((calendar) => ({ ...calendar, ownership: { owned: calendar.name !== 'Team' } }));
    return old;
  };

  it('says nothing of an appointment that comes in one of the account’s own', async () => {
    const old = shared();
    old.put('Team', BOTH);
    const m = migration(old);
    await m.pass({ copyNotOwned: 'all' });
    old.put('Mine', BOTH);
    expect(await m.pass({ copyNotOwned: [] })).toMatchObject({ created: 1, leftToTheirOwner: 1 });
    expect(m.holds(BOTH).sort()).toEqual(['Mine: meeting', 'Team: meeting']);
    expect(await m.moves()).toEqual([]);
  });

  it('and one chosen later gets its copies, those of the account’s own appointments too', async () => {
    const old = shared();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    expect(await m.pass({ copyNotOwned: [] })).toMatchObject({ created: 1 });
    expect(await m.pass({ copyNotOwned: 'all' })).toMatchObject({ created: 1 });
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: meeting']);
  });
});

it('a row of a further calendar names the appointment, and is of that calendar alone', async () => {
  const old = caldav(true);
  for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
  const m = migration(old);
  await m.pass();
  const itemKey = calendarNaturalKeyHash(BOTH);
  const further = (await m.ledger.find(TENANT, MAPPING, 'calendar', placeKeyHash(itemKey, old.pathOf('Team')))) as LedgerRecord;
  expect(further).toMatchObject({ placeOf: itemKey, collection: old.pathOf('Team'), targetId: 'Team/meeting', naturalKey: BOTH, displayName: BOTH });
  expect(further.sourceRef).toContain('/team%40example.com/');
});
