// Copyright 2026 The Ownpace authors (Apache-2.0)
/** HOW AN ORDER TO START OVER IS KEPT AND TOLD (workplan 0190). What it does with the copies is core's. */
import { describe, expect, it } from 'vitest';
import type { MappingId, TenantId } from './ids.ts';
import { START_OVER_COUNTED_KEY, START_OVER_ORDERED_KEY, STAYS_WHEN_ALL_STARTS_OVER, type CursorStore } from './ports.ts';
import { phasesOfTheMigration } from './path-phase.ts';
import {
  beforeEverySwitch, confirmStartOver, noteStartOverCounted, noteStartOverRemoved, orderStartOver, readStartOver, startOverConfirmation,
  startOverKindsAsked, startOverOrdered, startOverStands, startOverWithoutNames, stopStartOver, withdrawStartOver, type StartOverOf,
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
    expect(JSON.stringify(startOverWithoutNames((await readStartOver(of))!))).not.toMatch(/"name|Invoice/);
  });

  it('stays when all is listed from the beginning', () => {
    for (const key of [START_OVER_ORDERED_KEY, START_OVER_COUNTED_KEY]) expect(STAYS_WHEN_ALL_STARTS_OVER).toContain(key);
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
  it('is over once one kind has switched over, and for a migration that is gone', () => {
    const phases = (status: string) => ({ anyRuns: true, grantWithdrawnAt: null, phaseOf: phasesOfTheMigration(status) });
    expect(beforeEverySwitch(phases('paused'))).toBe(true);
    const mailSwitched = { ...phases('active'), phaseOf: (d: string) => ({ phase: d === 'email' ? 'cutover' : 'active', stillCopies: false }) };
    expect(beforeEverySwitch(mailSwitched)).toBe(false);
    expect(beforeEverySwitch(null)).toBe(false);
  });
});
