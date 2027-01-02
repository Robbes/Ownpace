// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * MORE FOLDERS THAN A RUN HAS TIME FOR, AND THAN A PAGE CAN ASK ABOUT (workplan 0190 T10, 2027-01-02). At the end of a start over each folder is asked for, and whether it is
 * empty. An account with twenty thousand of them needs more than one run for that. Each run began anew, so such an order had no end, and while it
 * stands nothing is copied. And five hundred of each kind were asked about. What there was more of stayed, and no page said so.
 *
 * Nor more than an answer can hold. Somebody who ticks them all sends each of them back by its path, and no door reads more than a hundred kilobytes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answerStartOverPlaces, startOverWithoutNames, type PlaceMade } from '@openmig/shared';
import { startingOver } from './__testing__/start-over.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** So many folders with one file in each, copied, and the order confirmed. Each question about a folder takes half a minute, and is written down. */
async function folders(many: number, { weMadeThem = false, in: above = '' } = {}) {
  const all = startingOver();
  const name = (n: number) => `${above}${String(n).padStart(3, '0')}`;
  for (let n = 0; n < many; n += 1) all.put(`${name(n)}/a.txt`);
  await all.pass();
  if (!weMadeThem) await all.nobodyWroteItDown();
  await all.press();
  await all.carryOut();
  await all.confirm();
  vi.useFakeTimers({ toFake: ['Date'] });
  const asked = { where: [] as string[], into: [] as string[], toGo: [] as string[] };
  const target = all.target as unknown as {
    placesOf: (folder: { readonly path: string }) => Promise<PlaceMade[]>;
    removePlace: (path: string, options?: { readonly onlyLook?: boolean }) => Promise<unknown>;
  };
  const { placesOf, removePlace } = target;
  const took = (what: string[], path: string): void => {
    what.push(path);
    vi.setSystemTime(Date.now() + 30_000);
  };
  target.placesOf = (folder) => (took(asked.where, folder.path), placesOf(folder));
  target.removePlace = (path, options) => (took(options?.onlyLook ? asked.into : asked.toGo, path), removePlace(path, options));
  return {
    all, name, asked,
    /** Runs of twenty minutes, until the order is at its end. */
    async runs(more: Parameters<typeof all.carryOut>[0] = {}) {
      for (let n = 1; n <= 60; n += 1) {
        await all.carryOut(more, Date.now() + 20 * 60_000).catch((err: unknown) => expect(String(err)).toBe('Error: killed'));
        if ((await all.told())!.state === 'ended') return n;
      }
      throw new Error('It has no end.');
    },
  };
}
const once = (paths: readonly string[]): boolean => new Set(paths).size === paths.length;

describe('a run goes on where the one before it was', () => {
  it('with the folders that nobody wrote down who made: each is looked for once, and looked into once', async () => {
    const { all, asked, runs } = await folders(100);
    // A hundred minutes of questions.
    expect(await runs()).toBe(6);
    // With the top one, which is there on both sides.
    expect([asked.where.length, once(asked.where), asked.into.length, once(asked.into)]).toEqual([101, true, 100, true]);
    expect((await all.told())!.places!.map(({ id }) => id).sort()).toEqual([...all.folders].sort());
  });

  it('and with those that we made and that stay, for somebody put something in them: each was to go once', async () => {
    const { all, name, asked, runs } = await folders(60, { weMadeThem: true });
    for (let n = 0; n < 50; n += 1) all.writes(`${name(n)}/theirs.txt`, 'x');
    await runs();
    expect([asked.toGo.length, once(asked.toGo), all.folders.size]).toEqual([60, true, 50]);
    expect([(await all.told())!.removed!.places, (await all.told())!.places]).toEqual([10, undefined]);
  });

  it('also where a worker is killed: then some are asked for once more, and no folder is on the page twice', async () => {
    const { all, asked, runs } = await folders(60);
    let n = 0;
    const set = all.cursors.set.bind(all.cursors);
    let atItsVeryEnd = 0;
    vi.spyOn(all.cursors, 'set').mockImplementation(async (tenant, mapping, key, cursor) => {
      // All of them are written down by name, and that this kind is through is not.
      if (String(cursor.value).includes('"morePlaces"') && (atItsVeryEnd += 1) === 1) throw new Error('killed');
      await set(tenant, mapping, key, cursor);
    });
    await runs({
      beforeEverySwitch: async () => {
        if (all.there.size === 0 && (n += 1) % 45 === 0) throw new Error('killed');
        return true;
      },
    });
    const told = (await all.told())!;
    expect([told.places!.length, once(told.places!.map(({ id }) => id)), told.morePlaces]).toEqual([60, true, undefined]);
    // It is written down each five minutes: so of each of the kills no more than ten questions.
    expect(atItsVeryEnd).toBeGreaterThan(1);
    expect(asked.where.length + asked.into.length).toBeLessThanOrEqual(121 + 4 * 10);
    expect(asked.where.length + asked.into.length).toBeGreaterThan(121);
  });
});

describe('what the page does not name', () => {
  it('is told as a number: of seven hundred empty ones five hundred are asked about, and the one around them goes with none', async () => {
    const { all, asked, runs } = await folders(700, { in: 'Old/' });
    await runs();
    const told = (await all.told())!;
    expect([told.places!.length, Object.values(told.morePlaces!), all.folders.size]).toEqual([500, [201], 701]);
    // Whoever may not read what they are called is asked about none, and hears of all.
    expect([startOverWithoutNames(told).state, Object.values(startOverWithoutNames(told).morePlaces!)]).toEqual(['ended', [701]]);
    expect(startOverWithoutNames(told)).not.toHaveProperty('places');

    // And it is as true after the answer.
    await answerStartOverPlaces(all.of, told.places!, all.now());
    expect(await all.told()).not.toHaveProperty('morePlaces');
    await runs();
    expect([(await all.told())!.places, Object.values((await all.told())!.morePlaces!), all.folders.size]).toEqual([undefined, [201], 201]);
    // That took more than one run as well, and each was to go once.
    expect([asked.toGo.length, once(asked.toGo)]).toEqual([500, true]);
  });

  it('is no more than somebody can answer with one press: with long paths fewer are asked about, and the number of the others is told', async () => {
    const { all, runs } = await folders(500, { in: `Foto's van de vakantie in Italië ${'en van thuis '.repeat(13)}` });
    await runs();
    const { places = [], morePlaces = {} } = (await all.told())!;
    const answer = (which: typeof places) => Buffer.byteLength(JSON.stringify({ which: which.map(({ domain, id }) => ({ domain, id })) }));
    // Both doors stop reading at a hundred kilobytes. With one more of these it would fit as well, and not with many.
    expect([answer(places) < 100 * 1024, answer(places) > 90_000]).toEqual([true, true]);
    expect([places.length < 500, places.length + Object.values(morePlaces)[0]!]).toEqual([true, 500]);
  });

  it('and where each is named, there is no such number', async () => {
    const { all, runs } = await folders(3);
    await runs();
    expect((await all.told())!.places).toHaveLength(3);
    expect(await all.told()).not.toHaveProperty('morePlaces');
  });
});
