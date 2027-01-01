// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AFTER THE SWITCH ONLY WHAT IS NEW IS COPIED, AND THAT SOMETHING OLD LIES IN ONE MORE PLACE IS NO NEWS (0092 T35,
 * 2027-01-01).
 *
 * An item has a copy in each of its folders, calendars, lists or address books. Before 0092 T13, T18 and T22 it had one,
 * so after an update the missing ones are made. But not for somebody who is past their switch. They live in the new
 * account by then, and may have thrown that one copy away. Then it came back, in the second place.
 *
 * What arrives in the old account after the switch is still copied to each of its places.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { oldMovesAskedKey } from '@openmig/shared';
import { ACCOUNTS, type Account } from './__testing__/any-account.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

/** A day or more after the last pass: a row of before the switch says so, also where two passes take less than a millisecond. */
async function theSwitch({ pass }: Account): Promise<void> {
  vi.setSystemTime(Date.now() + 86_400_000);
  await pass({ switched: true });
}
const passesAfterIt = async ({ pass }: Account): Promise<void> => {
  for (let time = 0; time < 3; time += 1) {
    vi.setSystemTime(Date.now() + 900_000);
    await pass({ switched: true });
  }
};
const passes = async ({ pass }: Account): Promise<void> => {
  for (let time = 0; time < 3; time += 1) await pass({});
};

describe.each(ACCOUNTS)('%s', (_kind, make) => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T09:00:00Z') }));

  it('what was copied before the switch, and is put in one more place after it, keeps its one copy', async () => {
    const account = make();
    const { put, copies, places: [home, other] } = account;
    put(home);
    await passes(account);
    expect(copies()).toBe(1);
    await theSwitch(account);
    put(other);
    await passesAfterIt(account);
    expect(copies()).toBe(1);
  });

  it('nor does it get one when the old account is read from its beginning again, as after an update', async () => {
    const account = make();
    const { put, copies, cursors, of: [tenantId, mappingId, domain], places: [home, other] } = account;
    put(home);
    await passes(account);
    put(other);
    // As alpha.58 left it: one copy, and no word of what was asked.
    await theSwitch(account);
    await cursors.clear(tenantId, mappingId);
    await passesAfterIt(account);
    expect(copies()).toBe(1);
    expect(await cursors.get(tenantId, mappingId, oldMovesAskedKey(domain)), 'nor is everything read once more for it').toBeUndefined();
  });

  it('what arrives after the switch in two places is copied to both, at once or one after the other', async () => {
    const account = make();
    const { put, copies, places: [home, other] } = account;
    await passes(account);
    await theSwitch(account);
    put(home, 'two');
    put(other, 'two');
    await passesAfterIt(account);
    expect(copies()).toBe(2);
    put(home, 'three');
    await passesAfterIt(account);
    put(other, 'three');
    await passesAfterIt(account);
    expect(copies()).toBe(4);
  });

  it('and after a way back the copies that are missing are made', async () => {
    const account = make();
    const { put, copies, places: [home, other] } = account;
    put(home);
    await passes(account);
    await theSwitch(account);
    put(other);
    await passesAfterIt(account);
    await passes(account);
    expect(copies()).toBe(2);
  });
});
