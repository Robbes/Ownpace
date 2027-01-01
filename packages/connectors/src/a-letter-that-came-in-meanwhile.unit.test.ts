// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LETTER THAT CAME INTO THE NEW ACCOUNT WHILE A PASS WAS WRITING THERE, OVER JMAP (0092 T38, 2027-01-01).
 *
 * The writer reads the account's messages once a pass, and a pass can take an hour. Meanwhile a second old account's
 * pass writes to the same new account, or the old account forwards what comes in. What they put there was written a
 * second time: the list did not have it, and a JMAP server takes another copy of a message without a word.
 *
 * So the writer asks what was created since (`Email/changes`, RFC 8620 §5.2): before every letter while somebody else
 * of ours writes there, and every ten seconds while nobody does. And each letter is written in its own turn, so two
 * passes that come to it at the same moment do not both hear that it is not there.
 *
 * What came in is there for its own folder alone. A mail from one's first account to one's second is in *Sent* of the one
 * and in *Inbox* of the other, and each of the two goes along.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { mailAccountOverJmap, type MailAccountOverJmap, type Refusal } from './__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from './jmap-target.ts';

/** The new account. Each case has one of its own: who writes to one is remembered for a minute. */
let login = 0;
const account = (refuses?: (method: string, times: number, args: Record<string, unknown>) => Refusal | undefined, findsByHeader = false): MailAccountOverJmap => {
  const made = mailAccountOverJmap({ login: `new${login}@example.com`, findsByHeader, ...(refuses ? { refuses } : {}) });
  vi.stubGlobal('fetch', made.fetch);
  return made;
};
const names = (...all: string[]): string[] => all.map((name) => `<${name}@mail.org>`).sort();

let warned: string[];
const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: `new${login}@example.com`, password: 'pw' });
const letter = (name: string) =>
  ({ rfc822: new TextEncoder().encode(`Message-ID: <${name}@mail.org>\r\nDate: Thu, 31 Dec 2026 09:00:00 +0100\r\n\r\nbody\r\n`) }) as RawMessage;
const later = (seconds: number): void => void vi.setSystemTime(Date.now() + seconds * 1000);

beforeEach(() => {
  login += 1;
  warned = [];
  vi.spyOn(console, 'warn').mockImplementation((...said) => void warned.push(said.join(' ')));
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T10:00:00Z') });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a letter that came into the new account during the pass', () => {
  it('from a second old account is found there, and not written once more', async () => {
    const server = account();
    const [one, other] = [writer(), writer()];
    await one.upsertEmail('inbox', letter('of-the-one'), []);
    await other.upsertEmail('inbox', letter('of-the-other'), []);
    for (const name of ['a', 'b', 'c', 'd', 'e']) {
      expect(await one.upsertEmail('inbox', letter(name), [])).toMatchObject({ created: true });
      expect(await other.upsertEmail('inbox', letter(name), [])).toMatchObject({ created: false, adopted: true });
    }
    expect(server.holds()).toEqual(names('a', 'b', 'c', 'd', 'e', 'of-the-one', 'of-the-other'));
  });

  it.each([
    ['broken over two lines', '<a-long-one\r\n of-both@mail.org>', '<a-long-one of-both@mail.org>'],
    ['with a word of comment on the next line', '<of-both@mail.org>\r\n\t(by hand)', '<of-both@mail.org> (by hand)'],
  ])('has an id %s, which the server gives as it stands', async (_how, asItStands, messageId) => {
    const server = account();
    const there = server.put(asItStands, 'inbox');
    const raw = { rfc822: new TextEncoder().encode(`Message-ID : ${asItStands}\r\nSubject: x\r\n\r\nbody\r\n`) } as RawMessage;
    const target = writer();
    expect(await target.upsertEmail('inbox', raw, [])).toMatchObject({ targetId: there, adopted: true });
    // And the check before the switch reads the same number there.
    const listed: string[] = [];
    for await (const one of target.listEntries()) listed.push(one.naturalKey);
    expect(listed).toEqual([messageId]);
  });

  it('from a second old account is the same one without the brackets around its id', async () => {
    const server = account();
    const [one, other] = [writer(), writer()];
    await one.upsertEmail('inbox', letter('first'), []);
    await other.upsertEmail('inbox', { rfc822: new TextEncoder().encode('Message-ID: a@mail.org\r\n\r\nbody\r\n') } as RawMessage, []);
    expect(await one.upsertEmail('inbox', letter('a'), [])).toMatchObject({ adopted: true });
    expect(server.times('Email/import')).toBe(2);
  });

  it('is written once when two passes come to it at the same moment, four letters at a time', async () => {
    const server = account();
    const passes = [writer(), writer()];
    const letters = Array.from({ length: 40 }, (_, i) => `n${i}`);
    for (let i = 0; i < letters.length; i += 4) {
      await Promise.all(passes.flatMap((pass) => letters.slice(i, i + 4).map((name) => pass.upsertEmail('inbox', letter(name), []))));
    }
    expect(server.holds()).toEqual(names(...letters));
  });

  it('forwarded by the old account is found within ten seconds', async () => {
    const server = account();
    const target = writer();
    await target.upsertEmail('inbox', letter('first'), []);
    const there = server.put('<forwarded@mail.org>', 'inbox');
    later(10);
    expect(await target.upsertEmail('inbox', letter('forwarded'), [])).toEqual({ targetId: there, created: false, adopted: true });
    expect(server.holds()).toEqual(names('first', 'forwarded'));
  });

  it('is asked about now and then while the pass writes alone, and not for every letter', async () => {
    const server = account();
    const target = writer();
    for (let i = 0; i < 60; i += 1) {
      await target.upsertEmail('inbox', letter(`alone-${i}`), []);
      later(1);
    }
    expect(server.times('Email/import')).toBe(60);
    // Every ten seconds, and the answers take a few pages: ten letters of its own, three at a time.
    expect(server.times('Email/changes')).toBe(5 * 4);
    // Its own letters are known: none of them was read.
    expect(server.times('Email/get')).toBe(1);
  });

  it('came between the question for the state and the end of the list', async () => {
    const server: MailAccountOverJmap = account((method, times) => {
      if (method === 'Email/query' && times === 1) server.put('<during-the-list@mail.org>', 'inbox');
      return undefined;
    });
    const target = writer();
    await target.upsertEmail('inbox', letter('first'), []);
    expect(await target.upsertEmail('inbox', letter('during-the-list'), [])).toMatchObject({ adopted: true });
  });

  it('and was thrown away again is not there any more', async () => {
    const server = account();
    const target = writer();
    const there = server.put('<mine@mail.org>', 'inbox');
    await target.upsertEmail('inbox', letter('first'), []);
    server.destroy(there);
    later(10);
    await target.upsertEmail('inbox', letter('second'), []);
    expect(await target.upsertEmail('inbox', letter('mine'), [])).toMatchObject({ created: true });
    expect(server.holds()).toEqual(names('first', 'mine', 'second'));
  });

  it('in one folder leaves room for the copy of another folder (0092 T13)', async () => {
    const server = account();
    const [one, other] = [writer(), writer()];
    await one.upsertEmail('inbox', letter('first'), []);
    await other.upsertEmail('inbox', letter('to-myself'), []);
    expect(await one.upsertEmail('sent', letter('to-myself'), [], { ownCopyHere: true })).toMatchObject({ created: true });
    expect(await other.upsertEmail('sent', letter('to-myself'), [], { ownCopyHere: true })).toMatchObject({ created: false, adopted: true });
    expect(server.holds()).toEqual(names('first', 'to-myself', 'to-myself'));
  });
});

describe('a letter that came in and lies in another folder', () => {
  it.each([
    ['Sent of the first old account, for the inbox of the second', 'sent', 'inbox', undefined],
    ['the bin of the first, for the inbox of the second', 'trash', 'inbox', undefined],
    ['the inbox of the first, for Sent of the second, where the second has it in its inbox as well', 'inbox', 'sent', { ownCopyHere: true }],
  ] as const)('from %s, is written there too', async (_what, its, mine, options) => {
    const server = account();
    const [one, other] = [writer(), writer()];
    await other.upsertEmail('inbox', letter('begins'), []);
    await one.upsertEmail(its, letter('of-both'), []);
    expect(await other.upsertEmail(mine, letter('of-both'), [], options)).toMatchObject({ created: true });
    expect(server.holds(its)).toContain('<of-both@mail.org>');
    expect(server.holds(mine)).toContain('<of-both@mail.org>');
    // And each is there now, for either of them.
    expect(await one.upsertEmail(mine, letter('of-both'), [], { ownCopyHere: true })).toMatchObject({ adopted: true });
    expect(await other.upsertEmail(its, letter('of-both'), [], { ownCopyHere: true })).toMatchObject({ adopted: true });
  });

  it('since the server put the one that the old account forwarded in its junk, is written to the inbox', async () => {
    const server = account();
    const target = writer();
    await target.upsertEmail('inbox', letter('first'), []);
    server.put('<forwarded@mail.org>', 'junk');
    later(10);
    expect(await target.upsertEmail('inbox', letter('forwarded'), [])).toMatchObject({ created: true });
    expect(server.holds('inbox')).toEqual(names('first', 'forwarded'));
  });

  it('is not written where the account had it before, wherever its owner has it', async () => {
    const server = account();
    const there = server.put('<mine@mail.org>', 'sent');
    expect(await writer().upsertEmail('inbox', letter('mine'), [])).toEqual({ targetId: there, created: false, adopted: true });
  });

  it('nor where it only got another id since, as a server gives one when conversations become one', async () => {
    const server = account();
    const there = server.put('<mine@mail.org>', 'sent');
    const target = writer();
    await target.upsertEmail('inbox', letter('first'), []);
    const now = server.renumber(there);
    later(10);
    expect(await target.upsertEmail('inbox', letter('mine'), [])).toEqual({ targetId: now, created: false, adopted: true });
    expect(server.holds()).toEqual(names('first', 'mine'));
  });
});

describe('a server that cannot say what came in', () => {
  const withoutTheList = (method: string, times: number): Refusal | undefined => (method === 'Email/query' && times === 1 ? { refused: 'serverFail' } : undefined);

  it('whose list could not be read is asked for each letter, and for what came in, since its search can miss that', async () => {
    const server = account(withoutTheList);
    const [one, other] = [writer(), writer()];
    await one.upsertEmail('inbox', letter('first'), []);
    await other.upsertEmail('inbox', letter('of-the-other'), []);
    expect(await one.upsertEmail('inbox', letter('of-the-other'), [])).toMatchObject({ created: false, adopted: true });
    expect(server.holds()).toEqual(names('first', 'of-the-other'));
  });

  it('whose list could not be read, and whose search finds what came in, has it written in the other folder too', async () => {
    const server = account(withoutTheList, true);
    const theirs = server.put('<theirs@mail.org>', 'sent');
    const [one, other] = [writer(), writer()];
    await one.upsertEmail('inbox', letter('first'), []);
    await other.upsertEmail('sent', letter('of-both'), []);
    expect(await one.upsertEmail('inbox', letter('of-both'), [])).toMatchObject({ created: true });
    expect(await one.upsertEmail('inbox', letter('of-both'), [])).toMatchObject({ created: false, adopted: true });
    // And one that the account had before is there wherever it is, as with a list.
    expect(await one.upsertEmail('inbox', letter('theirs'), [])).toEqual({ targetId: theirs, created: false, adopted: true });
  });

  it('because the state is too old has its list read once more', async () => {
    const server = account((method, times) => (method === 'Email/changes' && times === 1 ? { refused: 'cannotCalculateChanges' } : undefined));
    const target = writer();
    await target.upsertEmail('inbox', letter('first'), []);
    server.put('<forwarded@mail.org>', 'inbox');
    later(10);
    expect(await target.upsertEmail('inbox', letter('forwarded'), [])).toMatchObject({ adopted: true });
    expect(await target.upsertEmail('inbox', letter('first'), [])).toMatchObject({ adopted: true });
    // And from there on as before.
    server.put('<another@mail.org>', 'inbox');
    later(10);
    expect(await target.upsertEmail('inbox', letter('another'), [])).toMatchObject({ adopted: true });
    expect(warned).toEqual([]);
  });

  it.each([
    ['for the second time', (method: string): Refusal | undefined => (method === 'Email/changes' ? { refused: 'cannotCalculateChanges' } : undefined), 2],
    ['because it does not know the question', (method: string): Refusal | undefined => (method === 'Email/changes' ? { refused: 'unknownMethod' } : undefined), 1],
    ['because it gives no state', (method: string, times: number): Refusal | undefined => (method === 'Email/get' && times === 1 ? { refused: 'invalidArguments' } : undefined), 0],
  ])('%s is not asked again, and the log says so once', async (_why, refuses, asked) => {
    const server = account(refuses);
    const target = writer();
    for (const name of ['a', 'b', 'c', 'd']) {
      await target.upsertEmail('inbox', letter(name), []);
      later(10);
    }
    expect(server.holds()).toEqual(names('a', 'b', 'c', 'd'));
    expect(server.times('Email/changes')).toBe(asked);
    expect(warned).toEqual([expect.stringContaining('does not say what came into the account during this pass')]);
  });

  /** The clock goes on by itself, for what waits. */
  const inTime = async <X,>(work: () => Promise<X>): Promise<X> => {
    vi.useFakeTimers({ now: Date.now() });
    let ended = false;
    const done = work().finally(() => (ended = true));
    done.catch(() => undefined);
    for (let seconds = 0; !ended && seconds < 300; seconds += 1) await vi.advanceTimersByTimeAsync(1_000);
    return done;
  };

  it.each([{ status: 500 }, { refused: 'serverUnavailable' }, { refused: 'serverFail' }, { refused: 'rateLimit' }])(
    'for a moment (%o) has the letter wait in its turn while others write: no answer is not "nothing came in"',
    async (refusal) => {
      // The first question is the second writer's, and the second the first one's.
      const server = account((method, times) => (method === 'Email/changes' && (times === 3 || times === 4) ? refusal : undefined));
      const [one, other] = [writer(), writer()];
      await one.upsertEmail('inbox', letter('first'), []);
      await other.upsertEmail('inbox', letter('second'), []);
      await one.upsertEmail('inbox', letter('of-both'), []);
      expect(await inTime(() => other.upsertEmail('inbox', letter('of-both'), []))).toMatchObject({ adopted: true });
      expect(server.holds()).toEqual(names('first', 'of-both', 'second'));
      expect(warned).toEqual([]);
    },
  );

  it('for a minute while others write has each letter written without it from then on, and the log says so once', async () => {
    const server = account((method) => (method === 'Email/changes' ? { status: 502 } : undefined));
    const [one, other] = [writer(), writer()];
    await one.upsertEmail('inbox', letter('first'), []);
    const began = Date.now();
    await inTime(async () => {
      for (const name of ['second', 'third', 'fourth']) await other.upsertEmail('inbox', letter(name), []);
    });
    expect(server.holds()).toEqual(names('first', 'fourth', 'second', 'third'));
    expect(server.times('Email/changes')).toBe(31);
    expect(Date.now() - began).toBeLessThan(70_000);
    expect(warned).toEqual([expect.stringContaining('during this pass (JMAP Email/changes failed: HTTP 502')]);
  });

  it('whose every answer takes its time is waited for no longer than that', async () => {
    const server = account((method) => (method === 'Email/changes' ? { status: 504 } : undefined));
    const answers = server.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(init?.body).includes('Email/changes')) await new Promise((resolve) => setTimeout(resolve, 50_000));
      return answers(url, init);
    });
    const [one, other] = [writer(), writer()];
    await one.upsertEmail('inbox', letter('first'), []);
    await inTime(() => other.upsertEmail('inbox', letter('second'), []));
    expect(server.times('Email/changes')).toBe(2);
    expect(server.holds()).toEqual(names('first', 'second'));
  });

  it('once, and once more two minutes later, is not out of order for a minute', async () => {
    const server = account((method, times) => (method === 'Email/changes' && times <= 2 ? { status: 500 } : undefined));
    const target = writer();
    await target.upsertEmail('inbox', letter('first'), []);
    for (const name of ['second', 'third']) {
      later(120);
      await target.upsertEmail('inbox', letter(name), []);
    }
    server.put('<forwarded@mail.org>', 'inbox');
    later(120);
    expect(await target.upsertEmail('inbox', letter('forwarded'), [])).toMatchObject({ adopted: true });
    expect(warned).toEqual([]);
  });

  it.each([401, 403, 400])('since it refuses the request (HTTP %s) is not waited for, and the log says why', async (status) => {
    const server = account((method) => (method === 'Email/changes' ? { status } : undefined));
    const [one, other] = [writer(), writer()];
    await one.upsertEmail('inbox', letter('first'), []);
    for (const name of ['second', 'third']) await other.upsertEmail('inbox', letter(name), []);
    expect(server.times('Email/changes')).toBe(1);
    expect(warned).toEqual([expect.stringContaining(`HTTP ${status}`)]);
  });

  it.each([{ status: 500 }, { refused: 'serverFail' }])('for a moment when the pass begins (%o) has its first letters wait', async (refusal) => {
    const server = account((method, times) => (method === 'Email/get' && times <= 2 ? refusal : undefined));
    const [one, other] = [writer(), writer()];
    await inTime(() => Promise.all(['a', 'b', 'c', 'd'].map((name) => one.upsertEmail('inbox', letter(name), []))));
    await other.upsertEmail('inbox', letter('of-both'), []);
    expect(await one.upsertEmail('inbox', letter('of-both'), [])).toMatchObject({ adopted: true });
    expect(server.holds()).toEqual(names('a', 'b', 'c', 'd', 'of-both'));
    expect(warned).toEqual([]);
  });

  it.each([{ status: 500 }, { refused: 'serverFail' }])('when the pass begins, for a minute on end (%o), has its letters written without it', async (refusal) => {
    const server = account((method, _times, args) => (method === 'Email/get' && (args.ids as string[]).length === 0 ? refusal : undefined));
    const there = server.put('<there@mail.org>', 'inbox');
    const target = writer();
    expect(await inTime(() => target.upsertEmail('inbox', letter('there'), []))).toMatchObject({ targetId: there, adopted: true });
    for (const name of ['a', 'b', 'c']) await target.upsertEmail('inbox', letter(name), []);
    expect(server.holds()).toEqual(names('a', 'b', 'c', 'there'));
    expect(warned).toEqual([expect.stringContaining('during this pass (JMAP Email/get failed: ')]);
  });

  it('for a minute on end is not asked again. A pass that is alone has no letter wait for it', async () => {
    const server = account((method) => (method === 'Email/changes' ? { status: 502 } : undefined));
    const target = writer();
    for (let i = 0; i < 90; i += 1) {
      await target.upsertEmail('inbox', letter(`alone-${i}`), []);
      later(1);
    }
    expect(server.times('Email/import')).toBe(90);
    // From the tenth second on, each letter asked, for a minute.
    expect(server.times('Email/changes')).toBe(61);
    expect(warned).toEqual([expect.stringContaining('HTTP 502')]);
  });
});
