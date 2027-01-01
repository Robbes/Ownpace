// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN ACCOUNT THAT IS TOO LARGE TO LIST (0092 T42, 2027-01-01).
 *
 * The JMAP writer lists what the new account holds once a pass, and finds there what it need not write again. Of an account
 * with more than 50,000 messages it read as many entries, threw them away, and looked for each message by its header. At a real
 * Stalwart that finds nothing: out of the box it does not index the headers, and it says so with an empty list. So nothing was
 * there, ever. A migration that was made anew, a second old account with the same mail, and what the old account forwards were all
 * written a second time.
 *
 * Now the days about a message's arrival are read. Two accounts are held side by side here, one that is listed and one that
 * says it holds too much for that, and what happens in the two is the same.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { mailAccountOverJmap, type MailAccountOverJmap } from './__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const ARRIVED = '2026-03-10T23:59:30Z';
let login = 0;
let said: string[];

function account(how: Partial<Parameters<typeof mailAccountOverJmap>[0]> = {}): MailAccountOverJmap {
  login += 1;
  const server = mailAccountOverJmap({ login: `large${login}@example.com`, holdsBesides: 50_001, ...how });
  vi.stubGlobal('fetch', server.fetch);
  return server;
}
/** What the search asks for: the days, or the header. */
const searches = (server: MailAccountOverJmap, by: 'after' | 'header'): ReadonlyArray<Record<string, unknown>> =>
  server.asked('Email/query').flatMap(({ filter }) => (filter && by in (filter as object) ? [filter as Record<string, unknown>] : []));
/** The clock goes on by itself, for what waits. */
async function inTime<X>(work: () => Promise<X>): Promise<X> {
  vi.useFakeTimers({ now: new Date('2027-01-01T10:00:00Z') });
  try {
    let ended = false;
    const done = work().finally(() => (ended = true));
    done.catch(() => undefined);
    for (let seconds = 0; !ended && seconds < 600; seconds += 1) await vi.advanceTimersByTimeAsync(1_000);
    return await done;
  } finally {
    vi.useRealTimers();
  }
}
const writer = (how: { listsUpTo?: number } = {}) => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: `large${login}@example.com`, password: 'pw', ...how });
const letter = (name: string, receivedAt: string | undefined = ARRIVED, date?: string): RawMessage =>
  ({
    rfc822: new TextEncoder().encode(`Message-ID: <${name}@mail.org>\r\n${date ? `Date: ${date}\r\n` : ''}Subject: x\r\n\r\nbody\r\n`),
    ...(receivedAt ? { item: { receivedAt } } : {}),
  }) as RawMessage;
const wholeLists = (server: MailAccountOverJmap): number => server.asked('Email/query').filter(({ filter, calculateTotal }) => filter === undefined && !calculateTotal).length;

beforeEach(() => {
  said = [];
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation((...words) => void said.push(words.join(' ')));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a letter that is in an account with more than 50,000 messages', () => {
  it('is found by a migration that was made anew, wherever its owner filed it, and the account is not listed', async () => {
    const server = account();
    const { targetId } = await writer().upsertEmail('inbox', letter('mine'), []);
    server.file(targetId, 'junk');
    expect(await writer().upsertEmail('inbox', letter('mine'), [])).toEqual({ targetId, created: false, adopted: true });
    expect(server.holds()).toEqual(['<mine@mail.org>']);
    expect(wholeLists(server)).toBe(0);
    expect(said.filter((line) => line.includes('more than 50000 messages'))).toHaveLength(2);
  });

  it.each([
    ['a few seconds after it', '2026-03-11T00:00:10Z'],
    ['hours before it', '2026-03-10T02:00:00Z'],
    ['on the day after', '2026-03-11T22:00:00Z'],
  ])('is found where it came to another old account %s', async (_when, at) => {
    const server = account();
    const theirs = server.put('<of-both@mail.org>', 'inbox');
    server.arrived(theirs, at);
    expect(await writer().upsertEmail('inbox', letter('of-both'), [])).toMatchObject({ targetId: theirs, adopted: true });
  });

  it('counts for its own folder alone where its copy in this one is wanted (0092 T13)', async () => {
    const server = account();
    await writer().upsertEmail('sent', letter('to-myself'), []);
    const target = writer();
    expect(await target.upsertEmail('inbox', letter('to-myself'), [], { ownCopyHere: true })).toMatchObject({ created: true });
    expect(await writer().upsertEmail('inbox', letter('to-myself'), [], { ownCopyHere: true })).toMatchObject({ adopted: true });
    expect([server.holds('inbox'), server.holds('sent')]).toEqual([['<to-myself@mail.org>'], ['<to-myself@mail.org>']]);
  });

  it('that came in during the pass counts for its own folder alone, though its day is read after that', async () => {
    const server = account();
    const [one, other] = [writer(), writer()];
    await other.upsertEmail('inbox', letter('begins', '2026-01-01T10:00:00Z'), []);
    for (const name of ['of-both', 'of-both-too']) {
      await one.upsertEmail('sent', letter(name), []);
      expect(await other.upsertEmail('inbox', letter(name), [])).toMatchObject({ created: true });
      // And there it is now, for whoever asks.
      expect(await one.upsertEmail('inbox', letter(name), [], { ownCopyHere: true })).toMatchObject({ adopted: true });
    }
    expect(server.holds('inbox')).toEqual(['<begins@mail.org>', '<of-both-too@mail.org>', '<of-both@mail.org>']);
    expect(server.holds('sent')).toEqual(['<of-both-too@mail.org>', '<of-both@mail.org>']);
  });

  it('is there under the id it got since, and is there no more once it is gone', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T10:00:00Z') });
    try {
      const server = account();
      const ids = ['stays', 'goes'].map((name) => server.put(`<${name}@mail.org>`, 'junk'));
      for (const id of ids) server.arrived(id, ARRIVED);
      const target = writer();
      await target.upsertEmail('inbox', letter('first'), []);
      const now = server.renumber(ids[0]!);
      server.destroy(ids[1]!);
      vi.setSystemTime(Date.now() + 10_000);
      expect(await target.upsertEmail('inbox', letter('stays'), [])).toMatchObject({ targetId: now, adopted: true });
      expect(await target.upsertEmail('inbox', letter('goes'), [])).toMatchObject({ created: true });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a letter that comes in while the pass runs', () => {
  it('and that the server puts in its junk does not count for the inbox, though its day is read after that', async () => {
    const server = account();
    const target = writer();
    await target.upsertEmail('inbox', letter('begins', '2026-01-01T10:00:00Z'), []);
    // The old account forwards it, and the pass comes to it a second later.
    server.arrived(server.put('<forwarded@mail.org>', 'junk'), ARRIVED);
    expect(await target.upsertEmail('inbox', letter('forwarded'), [])).toMatchObject({ created: true });
    expect(server.holds('inbox')).toContain('<forwarded@mail.org>');
  });

  it('nor for a letter that is written beside the first one of that day', async () => {
    let answers: () => void = () => undefined;
    const server = account({ onTheWay: (method) => (method === 'Email/changes' ? new Promise<void>((resolve) => (answers = resolve)) : Promise.resolve()) });
    const target = writer();
    const upsert = (name: string, at: string) => target.upsertEmail('inbox', letter(name, at), []);
    const untilDone = async <X>(work: Promise<X>): Promise<X> => {
      let done = false;
      void work.finally(() => (done = true));
      while (!done) {
        answers();
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
      return work;
    };
    await untilDone(upsert('begins', '2026-01-01T10:00:00Z'));
    server.arrived(server.put('<forwarded@mail.org>', 'junk'), ARRIVED);
    const first = upsert('first', ARRIVED);
    // Its days are read, and the answer to what came in is still on its way.
    await vi.waitUntil(() => searches(server, 'after').length === 6);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const beside = upsert('forwarded', ARRIVED);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await untilDone(Promise.all([first, beside]))).toMatchObject([{ created: true }, { created: true }]);
    expect(server.holds('inbox')).toContain('<forwarded@mail.org>');
  });

  it('is found where the server lost count of what changed: the days are read again', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T10:00:00Z') });
    let lost = false;
    const server = account({ refuses: (method) => (method === 'Email/changes' && lost ? ((lost = false), { refused: 'cannotCalculateChanges' }) : undefined) });
    const target = writer();
    await target.upsertEmail('inbox', letter('begins'), []);
    const came = server.put('<came@mail.org>', 'inbox');
    server.arrived(came, ARRIVED);
    lost = true;
    vi.setSystemTime(Date.now() + 11_000);
    expect(await target.upsertEmail('inbox', letter('came'), [])).toMatchObject({ targetId: came, adopted: true });
    vi.useRealTimers();
  });
});

describe('the days that are read', () => {
  it('are read once for all the letters that arrived on them', async () => {
    const server = account();
    const target = writer();
    for (let day = 1; day <= 5; day += 1) {
      for (let n = 0; n < 20; n += 1) await target.upsertEmail('inbox', letter(`${day}-${n}`, `2026-03-0${day}T10:${10 + n}:00Z`), []);
    }
    const days = searches(server, 'after');
    // From a second before it: a server can take *after* for later than.
    expect(days).toContainEqual({ after: '2026-02-28T23:59:59Z', before: '2026-03-02T00:00:00Z' });
    expect(days).toHaveLength(7);
    expect(server.holds()).toHaveLength(100);
  });

  it('are kept while they hold no more than a list would, whatever the order of the letters', async () => {
    const server = account();
    const target = writer();
    for (let round = 0; round < 3; round += 1) {
      for (let day = 0; day < 120; day += 1) await target.upsertEmail('inbox', letter(`${round}-${day}`, new Date(Date.UTC(2020, 0, 1 + day * 9)).toISOString()), []);
    }
    expect(searches(server, 'after')).toHaveLength(3 * 120);
  });

  it('are those of its own date as well, for a copy that an early version made of a letter that was brought in once', async () => {
    const server = account();
    const there = server.put('<brought-in@mail.org>', 'inbox');
    server.arrived(there, '2009-05-04T10:00:00Z');
    expect(await writer().upsertEmail('inbox', letter('brought-in', ARRIVED, 'Mon, 04 May 2009 12:00:00 +0200'), [])).toMatchObject({ targetId: there, adopted: true });
  });

  it('are none for a letter of a program that wrote the year 2000 as 19100, and the next ones are still found', async () => {
    // A UTCDate has four signs for the year, and a server refuses what has more.
    const strange = (args: Record<string, unknown>): boolean => Object.values((args.filter ?? {}) as Record<string, unknown>).some((one) => typeof one === 'string' && !/^\d{4}-/.test(one));
    const server = account({ refuses: (method, _times, args) => (method === 'Email/query' && strange(args) ? { refused: 'invalidArguments' } : undefined) });
    const there = server.put('<there@mail.org>', 'inbox');
    server.arrived(there, ARRIVED);
    const target = writer();
    expect(await target.upsertEmail('inbox', letter('y2k', '2000-01-01T12:00:00Z', 'Sat, 01 Jan 19100 12:00:00 GMT'), [])).toMatchObject({ created: true });
    for (const date of ['Thu, 30 Dec 9999 12:00:00 GMT', 'Fri, 31 Dec 9999 12:00:00 GMT']) {
      expect(await target.upsertEmail('inbox', letter(date.slice(5, 7), '2000-01-01T12:00:00Z', date), [])).toMatchObject({ created: true });
    }
    expect(await target.upsertEmail('inbox', letter('there'), [])).toMatchObject({ targetId: there, adopted: true });
    expect(said.filter((line) => line.includes('does not say what arrived'))).toEqual([]);
  });

  it.each([
    ['one answer fails on the way', [45]],
    // Each time it gets further than before, and more than a minute lies between the two.
    ['two do', [10, 55]],
  ])('are read to the end though they take over a minute, and %s', async (_what, failing) => {
    let asked = 0;
    const server = account({
      onTheWay: () => new Promise((resolve) => setTimeout(resolve, 400)),
      refuses: (method, _times, args) => (method === 'Email/query' && (args.filter as { after?: string } | undefined)?.after === '2026-03-09T23:59:59Z' && failing.includes((asked += 1)) ? { status: 500 } : undefined),
    });
    for (let n = 0; n < 6_000; n += 1) server.arrived(server.put(`<${n}@mail.org>`, 'inbox'), ARRIVED);
    expect(await inTime(() => writer().upsertEmail('inbox', letter('5000'), []))).toMatchObject({ adopted: true });
    expect(server.holds()).toHaveLength(6_000);
  });

  it('are not read to the end where somebody filled the account on one of them', async () => {
    const server = account();
    for (let n = 0; n < 900; n += 1) server.arrived(server.put(`<${n}@mail.org>`, 'inbox'), ARRIVED);
    expect(await writer({ listsUpTo: 200 }).upsertEmail('inbox', letter('7'), [])).toMatchObject({ adopted: true });
    // Two hundred of that day, by the hundred, and the days beside it.
    expect(searches(server, 'after')).toHaveLength(2 + 2);
  });

  it('are not read again for the next letter, where they hold more together than a list would; other days make them go', async () => {
    const server = account();
    const [one, next] = [ARRIVED, '2026-03-11T10:00:00Z'];
    for (let n = 0; n < 300; n += 1) server.arrived(server.put(`<${n}@mail.org>`, 'inbox'), n % 2 === 0 ? one : next);
    const target = writer({ listsUpTo: 200 });
    expect(await target.upsertEmail('inbox', letter('8', one), [])).toMatchObject({ adopted: true });
    const read = searches(server, 'after').length;
    expect(await target.upsertEmail('inbox', letter('10', one), [])).toMatchObject({ adopted: true });
    expect(searches(server, 'after')).toHaveLength(read);
    await target.upsertEmail('inbox', letter('far', '2020-01-01T10:00:00Z'), []);
    expect(searches(server, 'after')).toHaveLength(read + 3);
    expect(await target.upsertEmail('inbox', letter('12', one), [])).toMatchObject({ adopted: true });
    expect(searches(server, 'after').length).toBeGreaterThan(read + 3);
  });
});

describe('a server that does not say what arrived on a day', () => {
  const days = (method: string, args: Record<string, unknown>): boolean => method === 'Email/query' && (args.filter as { after?: string } | undefined)?.after !== undefined;

  it.each([{ status: 500 }, { refused: 'serverFail' }, { status: 404 }])('for a moment (%o) is waited for: that is not "not there"', async (refusal) => {
    let refused = 0;
    const server = account({ refuses: (method, _times, args) => (days(method, args) && (refused += 1) <= 3 ? refusal : undefined) });
    server.arrived(server.put('<there@mail.org>', 'inbox'), ARRIVED);
    expect(await inTime(() => writer().upsertEmail('inbox', letter('there'), []))).toMatchObject({ adopted: true });
    expect(said.filter((line) => line.includes('does not say what arrived'))).toEqual([]);
  });

  it.each([{ status: 500 }, { refused: 'serverFail' }, { refused: 'unsupportedFilter' }])('at all (%o) is asked for each header, and the log says so once', async (refusal) => {
    const server = account({ findsByHeader: true, refuses: (method, _times, args) => (days(method, args) ? refusal : undefined) });
    const there = server.put('<there@mail.org>', 'junk');
    const target = writer();
    await inTime(async () => {
      const began = Date.now();
      expect(await target.upsertEmail('inbox', letter('there'), [])).toMatchObject({ targetId: there, adopted: true });
      for (let n = 0; n < 30; n += 1) expect(await target.upsertEmail('inbox', letter(`new-${n}`, `2026-04-${10 + (n % 20)}T10:00:00Z`), [])).toMatchObject({ created: true });
      expect(Date.now() - began).toBeLessThan(70_000);
    });
    expect(server.holds()).toHaveLength(31);
    expect(said.filter((line) => line.includes('does not say what arrived on a day'))).toHaveLength(1);
    // One that refuses it for good is not asked again.
    if ('refused' in refusal && refusal.refused === 'unsupportedFilter') expect(searches(server, 'after')).toHaveLength(3);
  });

  it('and refuses to, for good, gets its mail as before there was this, though it finds no header either', async () => {
    account({ refuses: (method, _times, args) => (days(method, args) ? { refused: 'unsupportedFilter' } : undefined) });
    expect(await inTime(() => writer().upsertEmail('inbox', letter('new'), []))).toMatchObject({ created: true });
  });

  it('and refuses it of one day alone is still asked of the others', async () => {
    const server = account({ refuses: (method, _times, args) => (method === 'Email/query' && (args.filter as { after?: string } | undefined)?.after === '2026-03-09T23:59:59Z' ? { refused: 'invalidArguments' } : undefined) });
    const there = server.put('<there@mail.org>', 'inbox');
    server.arrived(there, '2026-05-10T12:00:00Z');
    const target = writer();
    await inTime(async () => {
      await expect(target.upsertEmail('inbox', letter('nobody-knows'), [])).rejects.toThrow('refusing to treat that as "not present"');
      expect(await target.upsertEmail('inbox', letter('there', '2026-05-10T12:00:00Z'), [])).toMatchObject({ targetId: there, adopted: true });
    });
  });

  it('is asked again once a minute, and no more', async () => {
    const server = account({ findsByHeader: true, refuses: (method, _times, args) => (days(method, args) ? { status: 500 } : undefined) });
    server.put('<there@mail.org>', 'inbox');
    const target = writer();
    await inTime(async () => {
      await target.upsertEmail('inbox', letter('there'), []);
      const asked = searches(server, 'after').length;
      for (let n = 0; n < 60; n += 1) {
        await new Promise((resolve) => setTimeout(resolve, 5_000));
        await target.upsertEmail('inbox', letter(`new-${n}`, new Date(Date.UTC(2021, 0, 1 + n * 9)).toISOString()), []);
      }
      // Five minutes, and the days of one letter in each.
      expect(searches(server, 'after').length - asked).toBeLessThanOrEqual(5 * 3);
      expect(searches(server, 'after').length - asked).toBeGreaterThan(0);
    });
  });

  it('finds a letter whose day was passed over meanwhile, once it says it again', async () => {
    let until = Infinity;
    const server = account({ refuses: (method, _times, args) => (days(method, args) && Date.now() < until ? { status: 500 } : undefined) });
    server.arrived(server.put('<first@mail.org>', 'inbox'), ARRIVED);
    server.arrived(server.put('<passed-over@mail.org>', 'inbox'), '2026-06-10T12:00:00Z');
    const target = writer();
    await inTime(async () => {
      until = Date.now() + 120_000;
      await expect(target.upsertEmail('inbox', letter('first'), [])).rejects.toThrow();
      const asked = searches(server, 'after').length;
      await expect(target.upsertEmail('inbox', letter('passed-over', '2026-06-10T12:00:00Z'), [])).rejects.toThrow();
      expect(searches(server, 'after')).toHaveLength(asked);
      await new Promise((resolve) => setTimeout(resolve, 150_000));
      expect(await target.upsertEmail('inbox', letter('passed-over', '2026-06-10T12:00:00Z'), [])).toMatchObject({ adopted: true });
    });
  });

  it('of one day alone costs the letters of that day a minute, once, and the others nothing', async () => {
    const BAD = ['2026-03-10', '2026-06-10', '2026-09-10'];
    const from = (args: Record<string, unknown>): string => String((args.filter as { after?: string } | undefined)?.after);
    for (const findsByHeader of [true, false]) {
      const bad = new Set(BAD.map((day) => `${day.slice(0, 8)}09T23:59:59Z`));
      const server = account({ findsByHeader, refuses: (method, _times, args) => (method === 'Email/query' && bad.has(from(args)) ? { status: 500 } : undefined) });
      const put = (name: string, at: string): void => server.arrived(server.put(`<${name}@mail.org>`, 'inbox'), at);
      for (const day of BAD) for (const name of ['a', 'b']) put(`${name}-${day}`, `${day}T12:00:00Z`);
      const others = (month: number): ReadonlyArray<readonly [string, string]> => Array.from({ length: 9 }, (_, n) => [`other-${month}-${n}`, `2026-0${month}-2${n}T12:00:00Z`] as const);
      for (const month of [4, 7, 8]) for (const [name, at] of others(month)) put(name, at);
      const target = writer();
      await inTime(async () => {
        const began = Date.now();
        for (const [n, day] of BAD.entries()) {
          for (const name of ['a', 'b', 'not-there']) {
            const landed = target.upsertEmail('inbox', letter(`${name}-${day}`, `${day}T12:00:00Z`), []);
            // Where the search for a header finds nothing that is there, nobody knows. Then it is not written, and comes with the next pass.
            if (!findsByHeader) await expect(landed).rejects.toThrow('refusing to treat that as "not present"');
            else expect(await landed).toMatchObject(name === 'not-there' ? { created: true } : { adopted: true });
          }
          for (const [name, at] of others([4, 7, 8][n]!)) expect(await target.upsertEmail('inbox', letter(name, at), []), name).toMatchObject({ adopted: true });
        }
        expect(Date.now() - began).toBeLessThan(3 * 70_000);
      });
      expect(server.holds()).toHaveLength(6 + 27 + (findsByHeader ? 3 : 0));
    }
  });

  it('while it is down for three minutes writes nothing twice, and what failed then is found by the next pass', async () => {
    let downUntil = 0;
    const server = account({ refuses: () => (Date.now() >= downUntil - 180_000 && Date.now() < downUntil ? { status: 500 } : undefined) });
    const letters = Array.from({ length: 40 }, (_, n) => [`there-${n}`, new Date(Date.UTC(2024, 0, 1 + n * 5, 12)).toISOString()] as const);
    for (const [name, at] of letters) server.arrived(server.put(`<${name}@mail.org>`, 'inbox'), at);
    const pass = async (): Promise<string[]> => {
      const [target, failed] = [writer(), [] as string[]];
      for (const [n, [name, at]] of letters.entries()) {
        if (n === 10 && downUntil === 0) downUntil = Date.now() + 180_000;
        await target.upsertEmail('inbox', letter(name, at), []).then(
          (landed) => expect(landed).toMatchObject({ adopted: true }),
          () => void failed.push(name),
        );
      }
      return failed;
    };
    await inTime(async () => {
      const failed = await pass();
      expect(failed.length).toBeGreaterThan(0);
      expect(await pass()).toEqual([]);
    });
    expect(server.holds()).toHaveLength(40);
  });
});

describe('a letter that says no time of its arrival', () => {
  it('is looked for by its header, as before', async () => {
    const server = account();
    await writer().upsertEmail('inbox', letter('no-time', ''), []);
    expect([searches(server, 'after'), searches(server, 'header')]).toEqual([[], [{ header: ['Message-ID', '<no-time@mail.org>'] }]]);
  });
});

describe('an account whose letters are in several mailboxes each', () => {
  it('is listed where the server says that they are no more than that', async () => {
    const server = account({ holdsBesides: 40_000, inFolders: 3 });
    const there = server.put('<there@mail.org>', 'inbox');
    server.arrived(there, '2011-01-01T00:00:00Z');
    expect(await writer().upsertEmail('inbox', letter('there'), [])).toMatchObject({ targetId: there, adopted: true });
    expect(wholeLists(server)).toBeGreaterThan(0);
  });
});

describe('an account that is listed and one that is not', () => {
  it('come out the same, whatever is there and whatever comes', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T10:00:00Z') });
    let at = 20270101;
    const random = (below: number): number => (at = (at * 48271) % 2147483647) % below;
    for (let run = 0; run < 100; run += 1) {
      const [seed, outcomes] = [at, [] as unknown[]];
      for (const holdsBesides of [0, 50_001]) {
        at = seed;
        const server = account({ holdsBesides });
        const names = ['a', 'b', 'c', 'd', 'e', 'f'];
        const arrivedAt = names.map(() => Date.parse(ARRIVED) + random(40) * 3_600_000);
        // What is there: a letter of another account, hours off, or none, in any folder.
        names.forEach((name, n) => {
          if (random(2) === 0) server.arrived(server.put(`<${name}@mail.org>`, ['inbox', 'sent', 'junk'][random(3)]!), new Date(arrivedAt[n]! + (random(40) - 20) * 3_600_000).toISOString());
        });
        const results: unknown[] = [];
        for (let pass = 0; pass < 3; pass += 1) {
          // Two passes at once: each step is of one of the two. And now and then somebody else puts a letter there.
          const targets = [writer(), writer()];
          for (let step = 0; step < 12; step += 1) {
            const n = random(names.length);
            const folder = ['inbox', 'sent'][random(2)]!;
            const ownCopyHere = random(4) === 0;
            const target = targets[random(2)]!;
            if (random(4) === 0) server.arrived(server.put(`<${names[n]!}@mail.org>`, ['inbox', 'junk'][random(2)]!), new Date(arrivedAt[n]! + 60_000).toISOString());
            vi.setSystemTime(Date.now() + 10_000);
            const { created, adopted } = await target.upsertEmail(folder, letter(names[n]!, new Date(arrivedAt[n]!).toISOString()), [], ownCopyHere ? { ownCopyHere } : undefined);
            results.push({ created, adopted });
          }
        }
        outcomes.push({ results, held: ['inbox', 'sent', 'junk'].map((folder) => server.holds(folder)) });
      }
      expect(outcomes[1], `run ${run}`).toEqual(outcomes[0]);
    }
    vi.useRealTimers();
  });
});

/** A scanner can give every scan one Message-ID (0092 T17), and each came in on a day of its own. */
describe('several emails with one Message-ID, in an account that is listed and in one that is not', () => {
  const scan = (n: number): RawMessage => letter('always-the-same', `2026-0${n * 2}-10T10:00:00Z`, `Tue, 0${n} Sep 2026 10:00:00 +0000`);
  /** Each scan in the order they came, and of each whether it was written now. */
  const passOver = async (by: JmapTargetWriter, upTo = 3) => {
    const answers = [];
    for (let n = 1; n <= upTo; n += 1) answers.push(await by.upsertEmail('inbox', scan(n), []));
    return { ids: answers.map(({ targetId }) => targetId), created: answers.map(({ created }) => created) };
  };

  const ACCOUNTS = [
    ['listed', { holdsBesides: 0 }],
    ['not listed', { holdsBesides: 50_001 }],
    ['not listed, at a server that finds a letter by its header', { holdsBesides: 50_001, findsByHeader: true }],
  ] as const;

  it.each(ACCOUNTS)('%s: each is found by a migration that was made anew, and one that comes later is copied', async (_which, how) => {
    const server = account(how);
    const first = await passOver(writer(), 2);
    expect(first.created).toEqual([true, true]);
    const anew = await passOver(writer());
    expect(anew.created).toEqual([false, false, true]);
    expect(anew.ids.slice(0, 2)).toEqual(first.ids);
    expect(server.holds()).toHaveLength(3);
  });

  it.each(ACCOUNTS)('%s: one that comes later is copied too where the server gave those before it another id', async (_which, how) => {
    const server = account(how);
    const { ids } = await passOver(writer(), 2);
    for (const id of ids) server.renumber(id);
    expect(await writer().upsertEmail('inbox', scan(3), [])).toMatchObject({ created: true });
    expect(server.holds()).toHaveLength(3);
  });

  it('not listed, and two of one day: the second is copied, and each is found again', async () => {
    const server = account({ holdsBesides: 50_001 });
    const ofOneDay = (n: number) => letter('always-the-same', `2026-03-10T1${n}:00:00Z`, `Tue, 10 Mar 2026 1${n}:00:00 +0000`);
    const overAgain = async () => {
      const by = writer();
      const answers = [];
      for (const n of [1, 2]) answers.push(await by.upsertEmail('inbox', ofOneDay(n), []));
      return { ids: answers.map(({ targetId }) => targetId), created: answers.map(({ created }) => created) };
    };
    const first = await overAgain();
    expect([first.created, await overAgain()]).toEqual([[true, true], { ids: first.ids, created: [false, false] }]);
    expect(server.holds()).toHaveLength(2);
  });

  it('not listed, at a server that finds a letter by its header: one is copied to a second folder that has another one', async () => {
    const server = account({ holdsBesides: 50_001, findsByHeader: true });
    const by = writer();
    await by.upsertEmail('sent', scan(1), []);
    await by.upsertEmail('inbox', scan(2), []);
    expect(await by.upsertEmail('sent', scan(2), [], { ownCopyHere: true })).toMatchObject({ created: true });
    expect([server.holds('sent').length, server.holds('inbox').length]).toEqual([2, 1]);
  });

  it('one that comes in while another is thrown away is a new one, and not that one under another id', async () => {
    const server = account({ holdsBesides: 0 });
    const [one, other] = [writer(), writer()];
    const { targetId } = await one.upsertEmail('inbox', scan(1), []);
    await other.upsertEmail('inbox', letter('begins'), []);
    server.destroy(targetId);
    await one.upsertEmail('sent', scan(2), []);
    // It is in the folder of one old account, and another one brings it to another folder.
    expect(await other.upsertEmail('inbox', scan(2), [])).toMatchObject({ created: true });
    expect([server.holds('sent').length, server.holds('inbox').length]).toEqual([1, 2]);
  });

  it('one that came in during the pass is that one and no other', async () => {
    const server = account({ holdsBesides: 0 });
    const [one, other] = [writer(), writer()];
    await other.upsertEmail('inbox', letter('begins'), []);
    await one.upsertEmail('inbox', scan(1), []);
    expect(await other.upsertEmail('inbox', scan(2), [])).toMatchObject({ created: true });
    expect(await other.upsertEmail('inbox', scan(1), [])).toMatchObject({ created: false, adopted: true });
    expect(server.holds()).toHaveLength(3);
  });
});
