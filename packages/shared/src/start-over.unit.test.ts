// Copyright 2026 The Ownpace authors (Apache-2.0)
/** HOW AN ORDER TO START OVER IS KEPT AND TOLD (workplan 0190). What it does with the copies is core's. */
import { describe, expect, it } from 'vitest';
import type { MappingId, TenantId } from './ids.ts';
import { START_OVER_COUNTED_KEY, START_OVER_ORDERED_KEY, START_OVER_REMOVED_KEY, STARTED_OVER_KEY, STAYS_WHEN_ALL_STARTS_OVER, type CursorStore } from './ports.ts';
import { phasesOfTheMigration } from './path-phase.ts';
import {
  answerStartOverPlaces, beforeEverySwitch, bytesToCopyAgain, confirmStartOver, copiedAgain, noteStartOverCounted, noteStartOverRemoved, noteStartedOver, nothingToCopyAgain, orderStartOver,
  readStartOver, startOverAsksOfAPass, startOverConfirmation, startOverKindsAsked, startOverOrdered, startOverPlacesAsked, startOverPlacesToRemove, startOverRemoved,
  startOverStands, startOverTakesOut, startOverWithoutNames, stopStartOver, theMigrationRunsAgain, wentBefore, withdrawStartOver, type StartOverOf,
} from './start-over.ts';

const NOW = new Date('2027-01-02T10:00:00.000Z');
const COUNTED_AT = '2027-01-02T10:05:00.000Z';

function books(): StartOverOf & { readonly kept: Map<string, string> } {
  const kept = new Map<string, string>();
  const cursors: CursorStore = {
    get: async (_t, _m, key) => (kept.has(key) ? { value: kept.get(key)! } : undefined),
    set: async (_t, _m, key, { value }) => void kept.set(key, value),
    clear: async () => kept.clear(),
  };
  return { kept, cursors, tenantId: 't' as TenantId, mappingId: 'm' as MappingId };
}

/** An order of which the count is in: three go, and one stays. */
async function countedOrder() {
  const of = books();
  const { orderedAt } = await orderStartOver(of, { kinds: ['email'] }, NOW);
  await noteStartOverCounted(of, {
    of: orderedAt,
    kinds: { email: { goes: 3, alreadyGone: 0, stays: { only_copy: { count: 1, names: ['Invoice'] } }, done: true } },
    endedAt: COUNTED_AT,
  });
  return of;
}

describe('an order to start over', () => {
  it('goes from counting to counted, and waits there for somebody', async () => {
    const of = books();
    expect(await startOverStands(of)).toBe(false);
    expect((await orderStartOver(of, { kinds: ['email'] }, NOW)).state).toBe('counting');
    const counted = await readStartOver(await countedOrder());
    expect(counted).toMatchObject({ state: 'counted', counted: { at: COUNTED_AT, goes: 3 } });
    expect(counted?.counted?.kinds[0]?.stays).toEqual([{ why: 'only_copy', count: 1, names: ['Invoice'] }]);
  });

  it('is confirmed only by the number and the count that the page showed', async () => {
    const of = await countedOrder();
    expect(await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 4 }, NOW)).toBeUndefined();
    expect(await confirmStartOver(of, { countedAt: '2027-01-02T10:04:00.000Z', goes: 3 }, NOW)).toBeUndefined();
    expect((await readStartOver(of))?.state).toBe('counted');
    expect((await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 3 }, NOW))?.state).toBe('removing');
  });

  it('is not confirmed before it was counted, nor once it ended, nor twice', async () => {
    const fresh = books();
    await orderStartOver(fresh, { kinds: ['email'] }, NOW);
    expect(await confirmStartOver(fresh, { countedAt: COUNTED_AT, goes: 0 }, NOW)).toBeUndefined();
    const stopped = await countedOrder();
    await stopStartOver(stopped, NOW);
    expect(await confirmStartOver(stopped, { countedAt: COUNTED_AT, goes: 3 }, NOW)).toBeUndefined();
    const twice = await countedOrder();
    await confirmStartOver(twice, { countedAt: COUNTED_AT, goes: 3 }, NOW);
    expect(await confirmStartOver(twice, { countedAt: COUNTED_AT, goes: 3 }, NOW)).toBeUndefined();
  });

  it('stands in the way until it ends, and says why it did', async () => {
    const of = await countedOrder();
    expect(await startOverStands(of)).toBe(true);
    expect(await stopStartOver(of, NOW, 'after_cutover')).toMatchObject({ state: 'ended', because: 'after_cutover' });
    expect(await startOverStands(of)).toBe(false);
    // An end is an end: the switch that is undone does not bring it back, and a later Stop does not write over the reason.
    expect(await stopStartOver(of, NOW)).toMatchObject({ because: 'after_cutover' });
  });

  it('a second press is the answer of the first while that one stands, and a new order after it', async () => {
    const of = books();
    const first = await orderStartOver(of, { kinds: ['email'] }, NOW);
    expect(await orderStartOver(of, { kinds: ['file'] }, NOW)).toEqual(first);
    await stopStartOver(of, NOW);
    const second = await orderStartOver(of, { kinds: ['file'] }, NOW);
    expect(Date.parse(second.orderedAt)).toBeGreaterThan(Date.parse(first.orderedAt));
    expect(second).toMatchObject({ state: 'counting', kinds: ['file'] });
  });

  it('a count of another order is no count of this one', async () => {
    const of = await countedOrder();
    await stopStartOver(of, NOW);
    expect((await orderStartOver(of, { kinds: ['email'] }, NOW)).state).toBe('counting');
  });

  it('what cannot be read is no order, and a count that is lost is not one to confirm', async () => {
    const of = await countedOrder();
    of.kept.set(START_OVER_COUNTED_KEY, '{');
    expect((await readStartOver(of))?.state).toBe('counting');
    of.kept.set(START_OVER_ORDERED_KEY, 'not json');
    expect(await startOverOrdered(of)).toBeUndefined();
    expect(await startOverStands(of)).toBe(false);
    await withdrawStartOver(of);
    expect(await readStartOver(of)).toBeUndefined();
  });

  it('asks about the places at its end, until somebody answered', async () => {
    const of = await countedOrder();
    await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 3 }, NOW);
    const order = (await startOverOrdered(of))!;
    const asked = [{ domain: 'file' as const, id: 'Photos', name: 'Photos' }];
    await noteStartOverRemoved(of, { of: order.confirmed!.at, kinds: {}, places: { removed: 2, asked }, endedAt: COUNTED_AT });
    expect(await readStartOver(of)).toMatchObject({ state: 'ended', places: asked, removed: { places: 2 } });
    expect(JSON.stringify(startOverWithoutNames((await readStartOver(of))!))).not.toMatch(/"name|Invoice|Photos/);
  });

  it('says how many more of them there are than it asks about, and where no name may be told, how many in all', async () => {
    const of = await countedOrder();
    await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 3 }, NOW);
    const asked = [{ domain: 'file' as const, id: 'Photos', name: 'Photos' }];
    const one = { goes: 0, alreadyGone: 0, stays: {} };
    const soFar = { of: (await startOverOrdered(of))!.confirmed!.at, kinds: { email: { ...one, morePlaces: 4 }, file: { ...one, morePlaces: 0 } }, places: { removed: 0, asked } };
    // Not before its end: then nobody knows yet.
    await noteStartOverRemoved(of, soFar);
    expect(await readStartOver(of)).not.toHaveProperty('morePlaces');
    await noteStartOverRemoved(of, { ...soFar, endedAt: COUNTED_AT });
    const told = (await readStartOver(of))!;
    expect([told.morePlaces, startOverWithoutNames(told).morePlaces]).toEqual([{ email: 4 }, { email: 4, file: 1 }]);
    const { morePlaces: _more, ...rest } = told;
    expect(startOverWithoutNames(rest)).toMatchObject({ morePlaces: { file: 1 } });
    // And none is no number.
    await noteStartOverRemoved(of, { of: soFar.of, kinds: { file: { ...one, morePlaces: 0 } }, endedAt: COUNTED_AT });
    for (const order of [(await readStartOver(of))!, startOverWithoutNames((await readStartOver(of))!)]) expect(order).not.toHaveProperty('morePlaces');
  });

  it('tells no number of them where it ended before its end, for not each kind was looked into', async () => {
    const of = await countedOrder();
    await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 3 }, NOW);
    const soFar = { of: (await startOverOrdered(of))!.confirmed!.at, kinds: { email: { goes: 3, alreadyGone: 0, stays: {}, morePlaces: 4 } } };
    await noteStartOverRemoved(of, { ...soFar, endedAt: COUNTED_AT });
    expect(await readStartOver(of)).toMatchObject({ state: 'ended', morePlaces: { email: 4 } });
    await noteStartOverRemoved(of, { ...soFar, endedAt: COUNTED_AT, because: 'no_answer' });
    expect(await readStartOver(of)).not.toHaveProperty('morePlaces');
    await noteStartOverRemoved(of, soFar);
    expect(await stopStartOver(of, NOW)).toMatchObject({ state: 'ended', removed: { goes: 3 } });
    expect(await readStartOver(of)).not.toHaveProperty('morePlaces');
  });

  it('is of the past once the migration runs again: that is written with it, its names go, and the next order is a new one', async () => {
    const of = await countedOrder();
    await stopStartOver(of, NOW);
    expect(JSON.stringify(await readStartOver(of))).toContain('Invoice');
    await theMigrationRunsAgain(of);
    await theMigrationRunsAgain(of);
    expect(await startOverOrdered(of)).toMatchObject({ kinds: ['email'], stoppedAt: NOW.toISOString(), ranAgain: true });
    expect([...of.kept.values()].join()).not.toContain('Invoice');
    await orderStartOver(of, { kinds: ['email'] }, NOW);
    expect(await startOverOrdered(of)).not.toHaveProperty('ranAgain');
    // Where nobody ever ordered one, nothing is written.
    const never = books();
    await theMigrationRunsAgain(never);
    expect(never.kept.size).toBe(0);
  });

  /** One that came to its end, and asks about two places. */
  async function askingAboutPlaces() {
    const of = await countedOrder();
    await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 3 }, NOW);
    const order = (await startOverOrdered(of))!;
    const asked = ['Photos', 'Work'].map((id) => ({ domain: 'file' as const, id, name: `${id} of ours` }));
    await noteStartOverRemoved(of, { of: order.confirmed!.at, kinds: {}, places: { removed: 2, asked }, endedAt: COUNTED_AT });
    return { of, asked };
  }
  const nowRemoved = async (of: StartOverOf) => (await startOverRemoved(of, (await startOverOrdered(of))!))!;

  it('stands again while the places that somebody ticked were not removed yet, and ends when a pass wrote that they were', async () => {
    const { of, asked } = await askingAboutPlaces();
    expect(await startOverStands(of)).toBe(false);
    const told = await answerStartOverPlaces(of, [{ domain: 'file', id: 'Work' }], NOW);
    expect(told).toMatchObject({ state: 'removing', placesGoing: 1 });
    expect(told).not.toHaveProperty('endedAt');
    expect(told).not.toHaveProperty('places');
    expect(await startOverStands(of)).toBe(true);

    const order = (await startOverOrdered(of))!;
    const todo = startOverPlacesToRemove(order, await nowRemoved(of));
    expect(todo?.which).toEqual([1]);
    await noteStartOverRemoved(of, { ...(await nowRemoved(of)), places: { removed: 3, asked, answeredAt: todo!.at } });
    expect(startOverPlacesToRemove(order, await nowRemoved(of))).toBeUndefined();
    expect(await readStartOver(of)).toMatchObject({ state: 'ended', endedAt: COUNTED_AT, removed: { places: 3 } });
    expect(await readStartOver(of)).not.toHaveProperty('because');
    expect(await readStartOver(of)).not.toHaveProperty('places');
    expect(await startOverStands(of)).toBe(false);
  });

  it('with nothing ticked they all stay, and nothing stands', async () => {
    const { of } = await askingAboutPlaces();
    expect(await answerStartOverPlaces(of, [], NOW)).toMatchObject({ state: 'ended' });
    expect(await readStartOver(of)).not.toHaveProperty('places');
    expect(await startOverStands(of)).toBe(false);
    // Answered once: what was left cannot be ticked later.
    expect(await answerStartOverPlaces(of, [{ domain: 'file', id: 'Work' }], NOW)).toBeUndefined();
  });

  it('takes no place that the page did not ask about, and keeps nothing of such an answer', async () => {
    const { of } = await askingAboutPlaces();
    for (const other of [{ domain: 'file' as const, id: 'Private' }, { domain: 'calendar' as const, id: 'Work' }]) {
      expect(await answerStartOverPlaces(of, [{ domain: 'file', id: 'Work' }, other], NOW)).toBeUndefined();
    }
    expect((await startOverOrdered(of))?.places).toBeUndefined();
    const counting = books();
    await orderStartOver(counting, { kinds: ['file'] }, NOW);
    expect(await answerStartOverPlaces(counting, [], NOW)).toBeUndefined();
  });

  it('can be stopped while it removes those, also in the millisecond of the answer', async () => {
    const { of } = await askingAboutPlaces();
    await answerStartOverPlaces(of, [{ domain: 'file', id: 'Work' }], NOW);
    expect(await stopStartOver(of, NOW)).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
    expect(startOverPlacesToRemove((await startOverOrdered(of))!, await nowRemoved(of))).toBeUndefined();
    expect(await startOverStands(of)).toBe(false);
  });

  it('a press that is taken back leaves what was ordered before it', async () => {
    const of = await countedOrder();
    const before = await startOverOrdered(of);
    await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 3 }, NOW);
    await withdrawStartOver(of, before);
    expect(await readStartOver(of)).toMatchObject({ state: 'counted', counted: { goes: 3 } });
  });

  it('stays when all is listed from the beginning', () => {
    for (const key of [START_OVER_ORDERED_KEY, START_OVER_COUNTED_KEY]) expect(STAYS_WHEN_ALL_STARTS_OVER).toContain(key);
  });
});

describe('what an order asks of a pass', () => {
  it('to count, then nothing until its owner said yes, then to remove, and nothing once it ended', async () => {
    const of = books();
    expect(await startOverAsksOfAPass(of)).toBeUndefined();
    await orderStartOver(of, { kinds: ['email'] }, NOW);
    expect(await startOverAsksOfAPass(of)).toBe('count');
    const counted = await countedOrder();
    expect(await startOverAsksOfAPass(counted)).toBe('waits');
    await confirmStartOver(counted, { countedAt: COUNTED_AT, goes: 3 }, NOW);
    expect(await startOverAsksOfAPass(counted)).toBe('removal');
    await stopStartOver(counted, NOW);
    expect(await startOverAsksOfAPass(counted)).toBeUndefined();
  });

  it('to remove the places after its end, once somebody answered and until a pass did it', async () => {
    const of = await countedOrder();
    await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 3 }, NOW);
    const order = (await startOverOrdered(of))!;
    const places = [{ domain: 'file' as const, id: 'Photos', name: 'Photos' }];
    const removal = { of: order.confirmed!.at, kinds: {}, endedAt: COUNTED_AT };
    await noteStartOverRemoved(of, { ...removal, places: { removed: 2, asked: places } });
    expect(await startOverAsksOfAPass(of)).toBeUndefined();
    of.kept.set(START_OVER_ORDERED_KEY, JSON.stringify({ ...order, places: { at: COUNTED_AT, which: places } }));
    expect(await startOverAsksOfAPass(of)).toBe('places');
    await noteStartOverRemoved(of, { ...removal, places: { removed: 3, answeredAt: COUNTED_AT } });
    expect(await startOverAsksOfAPass(of)).toBeUndefined();
  });

  /**
   * Another migration into the same new account copies nothing while copies go from it, and asks that every few seconds. So it asks it without the count,
   * which can be a large one. The two have to say the same of everything that can be kept, or that one copies beside a removal, or waits for ever.
   */
  it('and whether its copies go is the same question, whatever is kept', async () => {
    const [at, yes, places, later] = ['2027-01-02T10:00:00.000Z', '2027-01-02T10:10:00.000Z', '2027-01-02T11:00:00.000Z', '2027-01-02T12:00:00.000Z'];
    const which = [{ domain: 'file', id: 'Photos', name: 'Photos' }];
    const confirmed = { at, kinds: ['file'], confirmed: { at: yes, countedAt: COUNTED_AT, goes: 3 } };
    const orders = [
      undefined, { at, kinds: ['file'] }, { at, kinds: ['file'], stoppedAt: yes }, confirmed, { ...confirmed, stoppedAt: later },
      { ...confirmed, places: { at: places, which } }, { ...confirmed, places: { at: places, which: [] } }, { ...confirmed, places: { at: places, which }, stoppedAt: later }, 'no order that anybody can read',
    ];
    const counts = [undefined, { of: at, kinds: {} }, { of: at, kinds: {}, endedAt: COUNTED_AT }, { of: at, kinds: {}, endedAt: COUNTED_AT, because: 'no_answer' }, { of: 'another one', kinds: {}, endedAt: COUNTED_AT }];
    const ended = { of: yes, kinds: {}, endedAt: places };
    const removals = [
      undefined, { of: yes, kinds: {} }, ended, { ...ended, because: 'no_answer' }, { ...ended, places: { removed: 1, asked: which } },
      { ...ended, places: { removed: 2, answeredAt: places } }, { ...ended, places: { removed: 2, answeredAt: COUNTED_AT } }, { ...ended, of: 'another one' },
    ];
    const seen = new Set<unknown>();
    for (const order of orders) for (const count of counts) for (const removal of removals) {
      // A count that ended before its end cannot be confirmed.
      if (typeof order === 'object' && 'confirmed' in order && count !== undefined && 'because' in count) continue;
      const of = books();
      for (const [key, value] of [[START_OVER_ORDERED_KEY, order], [START_OVER_COUNTED_KEY, count], [START_OVER_REMOVED_KEY, removal]] as const)
        if (value !== undefined) of.kept.set(key, typeof value === 'string' ? value : JSON.stringify(value));
      const asks = await startOverAsksOfAPass(of);
      seen.add(asks);
      expect(await startOverTakesOut(of), JSON.stringify({ order, count, removal, asks })).toBe(asks === 'removal' || asks === 'places');
    }
    expect([...seen].sort()).toEqual(['count', 'places', 'removal', 'waits', undefined]);
  });
});

describe('what was copied once is not counted again (ADR-0014)', () => {
  const removal = (of: string, bytes: Record<string, number>, ended = true) => ({
    of,
    kinds: Object.fromEntries(Object.entries(bytes).map(([domain, n]) => [domain, { goes: 1, alreadyGone: 0, stays: {}, bytes: n }])),
    ...(ended ? { endedAt: COUNTED_AT } : {}),
  });

  it('is nothing for a migration that never started over, and then every byte counts', async () => {
    const of = books();
    expect(await bytesToCopyAgain(of)).toEqual({});
    expect(await copiedAgain(of, 'email', 500)).toBe(500);
    expect(of.kept.size).toBe(0);
  });

  it('takes what comes back off, and counts what is more than that', async () => {
    const of = books();
    await noteStartOverRemoved(of, removal('a', { email: 1000, file: 50 }));
    expect(await copiedAgain(of, 'email', 700)).toBe(0);
    expect(await bytesToCopyAgain(of)).toEqual({ email: 300, file: 50 });
    expect(await copiedAgain(of, 'email', 700)).toBe(400);
    expect(await copiedAgain(of, 'email', 700)).toBe(700);
    // One kind says nothing of another.
    expect(await copiedAgain(of, 'calendar', 20)).toBe(20);
    expect(await copiedAgain(of, 'file', 50)).toBe(0);
  });

  it('adds a removal once, however often it is asked, and only what is new of one that went on', async () => {
    const of = books();
    await noteStartOverRemoved(of, removal('a', { email: 400 }, false));
    for (let n = 0; n < 3; n += 1) expect(await bytesToCopyAgain(of)).toEqual({ email: 400 });
    await noteStartOverRemoved(of, removal('a', { email: 1000 }));
    expect(await bytesToCopyAgain(of)).toEqual({ email: 1000 });
    await copiedAgain(of, 'email', 1000);
    expect(await copiedAgain(of, 'email', 1)).toBe(1);
  });

  it('keeps what is left of an earlier removal when the next one begins', async () => {
    const of = books();
    await noteStartOverRemoved(of, removal('a', { email: 1000 }));
    await copiedAgain(of, 'email', 600);
    await noteStartedOver(of);
    await noteStartOverRemoved(of, removal('b', { email: 600 }));
    expect(await bytesToCopyAgain(of)).toEqual({ email: 1000 });
  });

  it('loses nothing of a removal that nobody took over before the next one began', async () => {
    const of = books();
    await noteStartedOver(of);
    expect(of.kept.has(STARTED_OVER_KEY), 'it started over, though nothing went yet').toBe(true);
    await noteStartOverRemoved(of, removal('a', { email: 1000 }));
    await noteStartedOver(of);
    await noteStartOverRemoved(of, removal('b', { email: 1 }));
    expect(await bytesToCopyAgain(of)).toEqual({ email: 1001 });
  });

  it('neither loses nor doubles a byte where the worker is killed at any write', async () => {
    // Each write in turn is the one that never happens. What was asked again after it has to be right all the same.
    for (let killedAt = 1; killedAt <= 3; killedAt += 1) {
      const of = books();
      await noteStartOverRemoved(of, removal('a', { email: 1000 }));
      let writes = 0;
      const dies: StartOverOf = {
        ...of,
        cursors: { ...of.cursors, set: async (...args) => ((writes += 1) === killedAt ? Promise.reject(new Error('killed')) : of.cursors.set(...args)) },
      };
      const counted = await copiedAgain(dies, 'email', 300).catch(() => undefined);
      expect(await bytesToCopyAgain(of), `killed at write ${killedAt}`).toEqual({ email: counted === undefined ? 1000 : 700 });
    }
  });

  it('ends for the kinds that are copied from another folder or another account by now, and for no other', async () => {
    const of = books();
    await noteStartOverRemoved(of, removal('a', { email: 1000, file: 50 }));
    await nothingToCopyAgain(of, ['file', 'calendar']);
    expect(await bytesToCopyAgain(of)).toEqual({ email: 1000 });
    expect(await copiedAgain(of, 'file', 50)).toBe(50);
    // And what that removal wrote is not added once more, by itself or as it goes on.
    await noteStartOverRemoved(of, removal('a', { email: 1000, file: 60 }));
    expect(await bytesToCopyAgain(of)).toEqual({ email: 1000, file: 10 });
  });

  it('and ending it writes nothing where there was nothing of these kinds', async () => {
    const of = books();
    await nothingToCopyAgain(of, ['email']);
    expect(of.kept.size).toBe(0);
    await noteStartedOver(of);
    const before = of.kept.get(STARTED_OVER_KEY);
    await nothingToCopyAgain(of, ['email']);
    expect(of.kept.get(STARTED_OVER_KEY)).toBe(before);
  });

  it('what cannot be read is no discount and no error', async () => {
    const of = books();
    for (const broken of ['', '{', '7', '{"again":null}', '{"again":{"email":"much"}}', '{"again":{"email":-5}}']) {
      of.kept.set(STARTED_OVER_KEY, broken);
      expect(await copiedAgain(of, 'email', 10), broken).toBe(10);
    }
  });
});

describe('what an order before this one took out', () => {
  const OF = '2027-01-01T09:00:00.000Z';
  const kinds = { email: { goes: 60, alreadyGone: 2, stays: {} }, file: { goes: 1, alreadyGone: 0, stays: {}, wentBefore: 4 } };
  const asked = async (kept: object | undefined) => {
    const of = books();
    if (kept) await noteStartOverRemoved(of, kept as never);
    await orderStartOver(of, { kinds: ['email', 'file'] }, NOW);
    return wentBefore(of, (await startOverOrdered(of))!);
  };
  it('is what went in it and before it, where somebody stopped it or it gave up', async () => {
    const went = { since: Date.parse(OF), kinds: { email: 62, file: 5 } };
    expect(await asked({ of: OF, kinds })).toEqual(went);
    expect(await asked({ of: OF, kinds, endedAt: COUNTED_AT, because: 'no_answer' })).toEqual(went);
  });
  it('is nothing where there was none, where it came to its end, where nobody can say when it was, and of the order itself', async () => {
    for (const none of [undefined, { of: OF, kinds, endedAt: COUNTED_AT }, { of: 'some day', kinds }]) expect(await asked(none)).toBeUndefined();
    const of = await countedOrder();
    await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 3 }, NOW);
    const order = (await startOverOrdered(of))!;
    await noteStartOverRemoved(of, { of: order.confirmed!.at, kinds });
    expect(await wentBefore(of, order)).toBeUndefined();
  });
});

describe('what a door reads', () => {
  it('takes the kinds that are offered, in the order of the house, and no others', () => {
    expect(startOverKindsAsked({ kinds: ['file', 'email'] }, ['email', 'calendar', 'file'])).toEqual(['email', 'file']);
    for (const body of [undefined, {}, { kinds: [] }, { kinds: 'email' }, { kinds: ['email', 'task'] }]) expect(startOverKindsAsked(body, ['email'])).toBeUndefined();
  });
  it('takes a whole number and a time', () => {
    expect(startOverConfirmation({ countedAt: COUNTED_AT, goes: 3 })).toEqual({ countedAt: COUNTED_AT, goes: 3 });
    for (const body of [{}, { countedAt: COUNTED_AT }, { countedAt: COUNTED_AT, goes: -1 }, { countedAt: COUNTED_AT, goes: 1.5 }, { countedAt: 3, goes: 3 }]) {
      expect(startOverConfirmation(body)).toBeUndefined();
    }
  });
  it('takes a list of places, and no list with anything else in it', () => {
    expect(startOverPlacesAsked({ which: [] })).toEqual([]);
    expect(startOverPlacesAsked({ which: [{ domain: 'file', id: 'a', name: 'sent along' }] })).toEqual([{ domain: 'file', id: 'a' }]);
    for (const body of [undefined, {}, { which: 'a' }, { which: [{ domain: 'photo', id: 'a' }] }, { which: [{ domain: 'file' }] }, { which: [{ domain: 'file', id: '' }] }]) {
      expect(startOverPlacesAsked(body)).toBeUndefined();
    }
  });
  it('is over once one kind has switched over, and for a migration that is gone', () => {
    const phases = (status: string) => ({ anyRuns: true, grantWithdrawnAt: null, phaseOf: phasesOfTheMigration(status) });
    expect(beforeEverySwitch(phases('paused'))).toBe(true);
    const mailSwitched = { ...phases('active'), phaseOf: (d: string) => ({ phase: d === 'email' ? 'cutover' : 'active', stillCopies: false }) };
    expect(beforeEverySwitch(mailSwitched)).toBe(false);
    expect(beforeEverySwitch(null)).toBe(false);
  });
});
