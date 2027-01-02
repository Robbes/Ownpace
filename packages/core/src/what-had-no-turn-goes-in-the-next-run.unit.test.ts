// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT A REMOVAL COULD NOT READ THIS TIME GOES IN ITS NEXT RUN (workplan 0190 T10, 2027-01-02). It was counted as going, and confirmed. One reading limit
 * held for all kinds together, and what had no turn by then was marked as staying. So did a folder that the old account refused once, at the
 * wrong moment. Their rows went at the end, and from then on no change in the old account reached those copies. Now each kind has a share of
 * the time of its own, as in the count, and what nobody could say anything of is asked about once more, so many times.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { orderStartOver, type DiscoveryDomain, type LedgerRecord } from '@openmig/shared';
import { MAPPING, startingOver, TENANT } from './__testing__/start-over.ts';
import { ROUNDS_OVER_A_KIND } from './start-over.ts';

const MINUTE = 60_000;
beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const takes = (minutes: number) => void vi.setSystemTime(Date.now() + minutes * MINUTE);
type All = ReturnType<typeof startingOver>;
const staysOf = async (all: All) => Object.fromEntries((await all.told())!.removed!.kinds.flatMap(({ stays }) => stays.map(({ why, count }) => [why, count])));
/** Run after run, of an hour each, until the order is over. How many that were. */
async function toItsEnd(all: All, run: () => Promise<unknown> = () => all.carryOut({}, Date.now() + 60 * MINUTE)): Promise<number> {
  let runs = 0;
  for (; runs < 30 && (await all.told())!.state === 'removing'; runs += 1) await run();
  return runs;
}

describe('kinds that take long to read', () => {
  let minutes: Partial<Record<DiscoveryDomain, number>>;
  const minutesOf = (domain: DiscoveryDomain, many: number) => void (minutes[domain] = many);
  /** Ten of each kind, or as many, in an old account that takes so many minutes to list each. */
  async function ofKinds(toList: Readonly<Partial<Record<DiscoveryDomain, number>>>, many = 10) {
    minutes = { ...toList };
    const all = startingOver();
    const kinds = Object.keys(minutes) as DiscoveryDomain[];
    for (const itemType of kinds) for (let n = 0; n < many; n += 1) {
      const row = { tenantId: TENANT, mappingId: MAPPING, itemType, naturalKeyHash: `${itemType}${n}`, contentHash: 'c', targetId: `${itemType}-${n}`, targetVersion: 'v', createdAt: '2026-12-01T00:00:00Z', status: 'copied', collection: 'A' };
      await all.ledger.recordIfAbsent(row as LedgerRecord);
    }
    const there = new Set([...all.ledger.rows.values()].map(({ targetId }) => targetId));
    const events: string[] = [];
    const target = {
      looksBeforeItRemoves: true,
      removeItem: async (id: string, { onlyLook }: { onlyLook?: boolean } = {}) => {
        if (!there.has(id)) return onlyLook ? { gone: true } : { kind: 'binned' };
        if (!onlyLook) {
          takes(1 / 60);
          there.delete(id);
          events.push(`${id.split('-')[0]} goes`);
        }
        return { kind: 'binned' };
      },
    };
    const run = () =>
      all.carryOut(
        {
          open: async (domain) => ({
            target, close: async () => undefined,
            // As `readTheOldAccount`: what had no turn by then is not read, and to ask for one thing once more takes a moment.
            read: async (until, which) => {
              const end = Date.now() + (which?.alone !== undefined ? 0 : minutes[domain]! * MINUTE);
              events.push(which?.alone !== undefined ? `${domain} is asked for the first` : `${domain} is read`);
              vi.setSystemTime(Math.min(end, until));
              return { has: () => (end <= until ? 'there' : 'not_read'), where: () => 'A', collections: [] };
            },
          }),
        },
        Date.now() + 55 * MINUTE,
      );
    await orderStartOver(all.of, { kinds }, all.now());
    await run();
    expect(await all.told()).toMatchObject({ state: 'counted', counted: { goes: many * kinds.length } });
    await all.confirm();
    return { all, there, events, run };
  }

  it('each have a share of their own, so what could be read for the count can be read for the removal', async () => {
    const { all, there, run } = await ofKinds({ email: 25, file: 12 });
    await toItsEnd(all, run);
    expect([(await all.told())!.because, (await all.told())!.removed!.goes, await staysOf(all), there.size, all.ledger.rows.size]).toEqual([undefined, 20, {}, 0, 0]);
  });

  it('also where each takes nearly all of what a run has for it: a kind that had what the one before it left is not held to that', async () => {
    const { all, run } = await ofKinds({ email: 30, calendar: 1, contact: 1, task: 1, file: 1 });
    // From here on all of them are slow. So in each run one of them is read, and the others have no turn.
    for (const domain of ['calendar', 'contact', 'task', 'file'] as const) minutesOf(domain, 32);
    const runs = await toItsEnd(all, run);
    expect([(await all.told())!.because, (await all.told())!.removed!.goes, await staysOf(all)]).toEqual([undefined, 50, {}]);
    // Of each kind one run takes out the first copy, and has no time left to ask whether the old account still has that one. The next reading says it.
    expect(runs).toBeLessThanOrEqual(2 * 5 + 1);
  });

  it('are each read once before the first copy of any goes, and after that one at a time', async () => {
    const { all, events, run } = await ofKinds({ email: 1, calendar: 1, file: 1 });
    events.length = 0;
    await toItsEnd(all, run);
    const inTurn = events.filter((event) => !event.endsWith('first')).filter((event, n, all_) => event !== all_[n - 1]);
    // The last one that was read is the first that goes, by that reading.
    expect(inTurn).toEqual(['file is read', 'calendar is read', 'email is read', 'email goes', 'calendar is read', 'calendar goes', 'file is read', 'file goes']);
  });

  it('and very many of one kind go over several runs, each of which takes out far more than it costs to read the old account and the books again', async () => {
    const { all, there, run } = await ofKinds({ email: 25 }, 3_000);
    const rowsAfter = all.ledger.rowsAfter.bind(all.ledger);
    vi.spyOn(all.ledger, 'rowsAfter').mockImplementation(async (...asked) => {
      takes(0.25);
      return rowsAfter(...asked);
    });
    const went: number[] = [];
    await toItsEnd(all, async () => {
      const before = there.size;
      await run();
      went.push(before - there.size);
    });
    expect([(await all.told())!.because, there.size]).toEqual([undefined, 0]);
    expect(went.slice(0, -1).every((n) => n > 1_000), went.join()).toBe(true);
  });
});

it('the folders that had no turn have it before the others in the next run, or they would never have one', async () => {
  const all = startingOver();
  for (let folder = 0; folder < 10; folder += 1) for (let n = 0; n < 3; n += 1) all.put(`Folder ${folder}/${n}.txt`);
  await all.pass();
  await all.press();
  await all.carryOut();
  await all.confirm();
  // By now each folder takes five minutes, so an hour's share is through before the last ones.
  const source = all.passDeps.source as { listSince: (...asked: unknown[]) => Promise<unknown> };
  const list = source.listSince.bind(source);
  source.listSince = async (...asked) => {
    takes(5);
    return list(...asked);
  };
  const run = () => all.carryOut({}, Date.now() + 60 * MINUTE);
  await run();
  // The first one that went, and no time left to ask whether the old account still has it.
  expect(all.there.size).toBe(29);
  await run();
  expect(all.there.size).toBeGreaterThan(0);
  expect(await toItsEnd(all)).toBe(1);
  expect([(await all.told())!.removed!.goes, await staysOf(all), all.there.size]).toEqual([30, {}, 0]);
});

describe('a folder that the old account refused for a moment', () => {
  async function confirmed() {
    const all = startingOver();
    for (let n = 0; n < 15; n += 1) for (const folder of ['Photos', 'Work']) all.put(`${folder}/${n}.txt`);
    await all.pass();
    await all.press();
    await all.carryOut();
    await all.confirm();
    return all;
  }

  it('is read in the next run, and what was copied from it goes then', async () => {
    const all = await confirmed();
    all.state.refuses.add('Photos');
    // The editions wait a while after an account that said no.
    expect(await all.carryOut()).toMatchObject({ ended: 'goes_on', because: 'no_answer', went: 15 });
    all.state.refuses.clear();
    expect(await toItsEnd(all)).toBe(1);
    expect([(await all.told())!.removed!.goes, await staysOf(all), all.there.size]).toEqual([30, {}, 0]);
  });

  it('and refused each time, it stays for that reason, and nothing else does', async () => {
    const all = await confirmed();
    all.state.refuses.add('Photos');
    expect(await toItsEnd(all)).toBe(ROUNDS_OVER_A_KIND);
    expect(await all.told()).toMatchObject({ state: 'ended', removed: { goes: 15 } });
    expect([(await all.told())!.because, await staysOf(all), all.there.size]).toEqual([undefined, { not_read: 15 }, 15]);
  });

  it('what stays for another reason is told once, however often it was asked about', async () => {
    const all = await confirmed();
    all.writes('Work/3.txt', 'theirs by now');
    all.old.delete('id:Work/4.txt');
    all.state.refuses.add('Photos');
    for (let runs = 0; runs < 3; runs += 1) await all.carryOut();
    expect(await staysOf(all)).toEqual({});
    all.state.refuses.clear();
    await toItsEnd(all);
    expect(await all.told()).toMatchObject({ removed: { goes: 28, kinds: [{ stays: [{ why: 'changed_there', count: 1, names: ['Work / 3.txt'] }, { why: 'only_copy', count: 1, names: ['Work / 4.txt'] }] }] } });
  });
});

describe('a copy about which the new account gave no answer', () => {
  it('once, goes in the next run, and one about which it never does stays for that reason', async () => {
    const all = startingOver();
    for (let n = 0; n < 15; n += 1) all.put(`Photos/${n}.txt`);
    await all.pass();
    await all.press();
    await all.carryOut();
    await all.confirm();
    let asked = 0;
    all.state.before = (_what, path) => {
      if (path === 'Photos/5.txt' || (path === 'Photos/6.txt' && (asked += 1) === 1)) throw new Error('502');
    };
    expect(await all.carryOut()).toMatchObject({ ended: 'goes_on', because: 'no_answer', went: 13 });
    await all.carryOut();
    expect([...all.there.keys()]).toEqual(['Photos/5.txt']);
    await toItsEnd(all);
    expect([(await all.told())!.removed!.goes, await staysOf(all)]).toEqual([14, { no_answer: 1 }]);
  });
});
