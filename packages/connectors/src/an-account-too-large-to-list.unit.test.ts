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
import { mailAccountOverJmap, type MailAccountOverJmap, type Refusal } from './__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const ARRIVED = '2026-03-10T23:59:30Z';
let login = 0;
let said: string[];

function account(refuses?: (method: string, times: number, args: Record<string, unknown>) => Refusal | undefined, saysItHolds = 50_001): MailAccountOverJmap {
  login += 1;
  const server = mailAccountOverJmap({ login: `large${login}@example.com`, saysItHolds, ...(refuses ? { refuses } : {}) });
  vi.stubGlobal('fetch', server.fetch);
  return server;
}
const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: `large${login}@example.com`, password: 'pw' });
const letter = (name: string, receivedAt: string | undefined = ARRIVED): RawMessage =>
  ({
    rfc822: new TextEncoder().encode(`Message-ID: <${name}@mail.org>\r\nSubject: x\r\n\r\nbody\r\n`),
    ...(receivedAt ? { item: { receivedAt } } : {}),
  }) as RawMessage;
const wholeLists = (server: MailAccountOverJmap): number => server.asked('Email/query').filter(({ filter }) => filter === undefined).length;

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

describe('the days that are read', () => {
  it('are read once for all the letters that arrived on them', async () => {
    const server = account();
    const target = writer();
    for (let day = 1; day <= 5; day += 1) {
      for (let n = 0; n < 20; n += 1) await target.upsertEmail('inbox', letter(`${day}-${n}`, `2026-03-0${day}T10:${10 + n}:00Z`), []);
    }
    const days = server.asked('Email/query').filter(({ filter }) => (filter as { after?: string } | undefined)?.after);
    expect(days.map(({ filter }) => filter)).toContainEqual({ after: '2026-03-01T00:00:00Z', before: '2026-03-02T00:00:00Z' });
    expect(days).toHaveLength(7);
    expect(server.holds()).toHaveLength(100);
  });

  it('are asked for again where the server did not answer: that is not "not there"', async () => {
    const server = account((method, _times, args) => {
      if (method !== 'Email/query' || !(args.filter as { after?: string } | undefined)?.after) return undefined;
      refused += 1;
      return refused <= 3 ? { status: 500 } : undefined;
    });
    let refused = 0;
    server.arrived(server.put('<there@mail.org>', 'inbox'), ARRIVED);
    const target = writer();
    await expect(target.upsertEmail('inbox', letter('there'), [])).rejects.toThrow('HTTP 500');
    expect(await target.upsertEmail('inbox', letter('there'), [])).toMatchObject({ adopted: true });
  });
});

describe('the search for its header', () => {
  it('is asked where the server does not search by time', async () => {
    const server = mailAccountOverJmap({
      login: `large${(login += 1)}@example.com`,
      saysItHolds: 50_001,
      findsByHeader: true,
      refuses: (method, _times, args) => (method === 'Email/query' && !(args.filter as { header?: unknown } | undefined)?.header ? { refused: 'unsupportedFilter' } : undefined),
    });
    vi.stubGlobal('fetch', server.fetch);
    const there = server.put('<there@mail.org>', 'junk');
    const target = writer();
    expect(await target.upsertEmail('inbox', letter('there'), [])).toMatchObject({ targetId: there, adopted: true });
    expect(await target.upsertEmail('inbox', letter('new'), [])).toMatchObject({ created: true });
  });

  it('is asked for a letter that says no time of its arrival', async () => {
    const server = account();
    await writer().upsertEmail('inbox', letter('no-time', ''), []);
    expect(server.asked('Email/query').map(({ filter }) => filter)).toEqual([{ header: ['Message-ID', '<no-time@mail.org>'] }]);
  });
});

describe('an account that is listed and one that is not', () => {
  it('come out the same, whatever is there and whatever comes', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T10:00:00Z') });
    let at = 20270101;
    const random = (below: number): number => (at = (at * 48271) % 2147483647) % below;
    for (let run = 0; run < 100; run += 1) {
      const [seed, outcomes] = [at, [] as unknown[]];
      for (const saysItHolds of [0, 50_001]) {
        at = seed;
        const server = account(undefined, saysItHolds);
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
