// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LETTER THAT LIES IN THE BIN SINCE WE PUT IT THERE (`notFromTheBin`, workplan 0190, 2027-01-02).
 *
 * Starting over moves our copies to the bin of the new account. The next start looked for each letter in the whole account, found it in the bin, and
 * called it there already. Then the provider empties its bin, and the letter is gone: nobody would copy it again. So a migration that started over
 * does not count what lies there and nowhere else, in every way in which the writer finds a letter.
 *
 * Nor does the check before the switch, of that migration or of any other (`listEntries`). It counted what lies in the bin, and said that all was there of
 * an account in which five of six letters lay in the bin alone. What its owner threw away there is counted as it was.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { mailAccountOverJmap, type MailAccountOverJmap } from './__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const AFTER = { notFromTheBin: true };
const AT = '2026-03-10T12:00:00Z';
let login = 0;
function account(how: Partial<Parameters<typeof mailAccountOverJmap>[0]> = {}): MailAccountOverJmap {
  login += 1;
  const server = mailAccountOverJmap({ login: `bin${login}@example.com`, ...how });
  vi.stubGlobal('fetch', server.fetch);
  return server;
}
const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: `bin${login}@example.com`, password: 'pw' });
const letter = (name: string, date?: string): RawMessage =>
  ({
    rfc822: new TextEncoder().encode(`Message-ID: <${name}@mail.org>\r\n${date ? `Date: ${date}\r\n` : ''}Subject: x\r\n\r\nbody\r\n`),
    item: { receivedAt: AT },
  }) as RawMessage;
/** As a removal of ours leaves it. */
async function copiedAndRemoved(server: MailAccountOverJmap, name = 'mine'): Promise<string> {
  const { targetId } = await writer().upsertEmail('inbox', letter(name), []);
  expect(await writer().removeItem(targetId)).toEqual({ kind: 'binned' });
  expect([server.holds('inbox'), server.holds('trash')]).toEqual([[], [`<${name}@mail.org>`]]);
  return targetId;
}

beforeEach(() => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  // The writer waits two seconds before it asks such a server again. Nothing here is about that.
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((then: () => void) => real(then, 0)) as never);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each([
  ['an account that is listed', {}],
  ['an account that is too large to list', { holdsBesides: 50_001 }],
  ['one that is not listed and does not say what arrived on a day', { holdsBesides: 50_001, findsByHeader: true, refuses: (_m: string, _t: number, args: Record<string, unknown>) => ('after' in ((args.filter as object) ?? {}) ? { refused: 'unsupportedFilter' } : undefined) }],
])('at %s', (_what, how) => {
  it('is written again after starting over, and was called there already without that', async () => {
    const server = account(how);
    const old = await copiedAndRemoved(server);
    expect(await writer().upsertEmail('inbox', letter('mine'), []), 'as it was').toEqual({ targetId: old, created: false, adopted: true });
    const again = await writer().upsertEmail('inbox', letter('mine'), [], AFTER);
    expect(again).toMatchObject({ created: true });
    expect(again.targetId).not.toBe(old);
    expect([server.holds('inbox'), server.holds('trash')]).toEqual([['<mine@mail.org>'], ['<mine@mail.org>']]);
  });

  it('is written once: the next pass finds the new one, and not a third', async () => {
    const server = account(how);
    await copiedAndRemoved(server);
    const end = writer();
    const { targetId } = await end.upsertEmail('inbox', letter('mine'), [], AFTER);
    for (const pass of [end, writer()]) expect(await pass.upsertEmail('inbox', letter('mine'), [], AFTER)).toEqual({ targetId, created: false, adopted: true });
    expect(server.holds()).toHaveLength(2);
  });

  it('counts where it is in another folder as well as in the bin, or in another one alone', async () => {
    const server = account(how);
    const id = await copiedAndRemoved(server);
    for (const where of [['trash', 'sent'], ['junk']]) {
      server.file(id, ...where);
      expect(await writer().upsertEmail('inbox', letter('mine'), [], AFTER)).toEqual({ targetId: id, created: false, adopted: true });
    }
    expect(server.holds()).toHaveLength(1);
  });

  it('counts for mail that goes to the bin itself', async () => {
    const server = account(how);
    const id = await copiedAndRemoved(server);
    expect(await writer().upsertEmail('trash', letter('mine'), [], AFTER)).toEqual({ targetId: id, created: false, adopted: true });
  });

  it('is not counted for a folder of its own either (0092 T13)', async () => {
    const server = account(how);
    await copiedAndRemoved(server);
    expect(await writer().upsertEmail('sent', letter('mine'), [], { ...AFTER, ownCopyHere: true })).toMatchObject({ created: true });
  });
});

it('one that lay in the bin when the pass began and that its owner took out since counts, and one thrown away since does not', async () => {
  const server = account();
  const [back, away] = [await copiedAndRemoved(server, 'back'), (await writer().upsertEmail('inbox', letter('away'), [])).targetId];
  const pass = writer();
  await pass.upsertEmail('inbox', letter('first'), [], AFTER);
  server.file(back, 'junk');
  server.file(away, 'trash');
  expect(await pass.upsertEmail('inbox', letter('back'), [], AFTER)).toMatchObject({ targetId: back, adopted: true });
  expect(await pass.upsertEmail('inbox', letter('away'), [], AFTER)).toMatchObject({ created: true });
});

it('one that got another id during the pass is looked for under that, and not written a second time', async () => {
  const server = account();
  // Nobody else of ours writes here, or the server is asked what changed before each letter.
  const targetId = server.put('<mine@mail.org>', 'inbox');
  const pass = writer();
  await pass.upsertEmail('inbox', letter('first'), [], AFTER);
  const now = server.renumber(targetId);
  expect(await pass.upsertEmail('inbox', letter('mine'), [], AFTER)).toMatchObject({ targetId: now, adopted: true });
  expect(server.holds('inbox')).toHaveLength(2);
});

describe.each(['and names it', 'and does not say which'] as const)('a server that keeps one message for each Message-ID, %s', (onePerMessageId) => {
  const how = { onePerMessageId, findsByHeader: true };
  it('has the one in the bin taken out, for it takes no second', async () => {
    const server = account(how);
    const id = await copiedAndRemoved(server);
    expect(await writer().upsertEmail('inbox', letter('mine'), [], AFTER)).toEqual({ targetId: id, created: true });
    expect([server.holds('inbox'), server.holds('trash')]).toEqual([['<mine@mail.org>'], []]);
    expect(await writer().upsertEmail('sent', letter('mine'), [], { ...AFTER, ownCopyHere: true })).toEqual({ targetId: id, created: true });
    expect([server.holds('inbox'), server.holds('sent')]).toEqual([['<mine@mail.org>'], ['<mine@mail.org>']]);
  });
  it('and not without starting over', async () => {
    const server = account(how);
    const id = await copiedAndRemoved(server);
    expect(await writer().upsertEmail('inbox', letter('mine'), [])).toMatchObject({ targetId: id, adopted: true });
    expect(server.holds('trash')).toEqual(['<mine@mail.org>']);
  });
});

describe('a migration that knows nothing of the one that started over', () => {
  const startsOver = async (server: MailAccountOverJmap, name = 'mine') => {
    const { targetId } = await writer().upsertEmail('inbox', letter(name), []);
    expect(await writer().removeItem(targetId, { comesAgain: true })).toEqual({ kind: 'binned' });
    expect(server.holds('trash')).toEqual([`<${name}@mail.org>`]);
    return targetId;
  };

  it('does not count what that one put in the bin either, and writes the letter', async () => {
    const server = account();
    const old = await startsOver(server);
    const pass = writer();
    const again = await pass.upsertEmail('inbox', letter('mine'), []);
    expect([again.created, again.targetId === old, server.holds('inbox')]).toEqual([true, false, ['<mine@mail.org>']]);
    expect(await pass.upsertEmail('inbox', letter('mine'), [])).toMatchObject({ targetId: again.targetId, adopted: true });
    expect(server.asked('Email/query').filter(({ filter }) => 'hasKeyword' in ((filter as object | undefined) ?? {})), 'asked once for a pass').toHaveLength(1);
  });

  it('takes what somebody threw away there themselves as it did, once nothing of that one lies there any more', async () => {
    const server = account();
    server.destroy(await startsOver(server));
    const theirs = await copiedAndRemoved(server, 'theirs');
    expect(await writer().upsertEmail('inbox', letter('theirs'), [])).toEqual({ targetId: theirs, created: false, adopted: true });
  });

  it('is as it was at a server that takes no such mark, or that does not search for it, and the letter goes to the bin all the same', async () => {
    for (const how of [{ takesNoKeywords: true }, { refuses: (_m: string, _t: number, args: Record<string, unknown>) => ('hasKeyword' in ((args.filter as object) ?? {}) ? { refused: 'unsupportedFilter' } : undefined) }]) {
      const server = account(how);
      const old = await startsOver(server);
      expect(await writer().upsertEmail('inbox', letter('mine'), [])).toEqual({ targetId: old, created: false, adopted: true });
      expect(await writer().upsertEmail('inbox', letter('mine'), [], AFTER)).toMatchObject({ created: true });
    }
  });
});

describe('for the check before the switch, whichever migration asks it', () => {
  const listed = async (mailboxId?: string) => {
    const found: string[] = [];
    for await (const { naturalKey, mailboxId: where } of writer().listEntries(mailboxId)) found.push(`${naturalKey} in ${where}`);
    return found.sort();
  };
  /** One that started over, one that its owner threw away, and one that is where it was put. */
  async function three(how: Parameters<typeof account>[0] = {}) {
    const server = account(how);
    const ids: string[] = [];
    for (const name of ['ours', 'theirs', 'stays']) ids.push((await writer().upsertEmail('inbox', letter(name), [])).targetId);
    await writer().removeItem(ids[0]!, { comesAgain: true });
    server.file(ids[1]!, 'trash');
    return { server, ours: ids[0]! };
  }

  it('it is not there, and one that its owner threw away is, as ever', async () => {
    const { server } = await three();
    expect(server.holds('trash')).toEqual(['<ours@mail.org>', '<theirs@mail.org>']);
    expect(await listed()).toEqual(['<stays@mail.org> in inbox', '<theirs@mail.org> in trash']);
    expect(await listed('trash'), 'nor in a list of the bin itself').toEqual(['<theirs@mail.org> in trash']);
  });

  it('it is there again once its owner took it out of the bin, and where it lies in another folder as well', async () => {
    const { server, ours } = await three();
    for (const where of [['junk'], ['sent', 'trash']]) {
      server.file(ours, ...where);
      expect((await listed()).join()).toContain('<ours@mail.org>');
    }
  });

  it('it is counted as before at a server that took no mark for it', async () => {
    await three({ takesNoKeywords: true });
    expect(await listed()).toContain('<ours@mail.org> in trash');
  });

  it('asks a server with nothing of that kind no more than it did', async () => {
    const server = account();
    server.put('<theirs@mail.org>', 'trash');
    await listed();
    expect(['Mailbox/get', 'Email/query', 'Email/get'].map((method) => server.times(method))).toEqual([0, 1, 1]);
  });
});

it('where the server does not say which folders it is in, nothing is called there and nothing is written', async () => {
  for (const answer of [{ list: [{ id: 'E1' }] }, { list: [{ id: 'E1', mailboxIds: {} }] }, { list: [] }, {}]) {
    const server = account();
    await copiedAndRemoved(server);
    const before = server.times('Email/import');
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
      /"Email\/get".*"properties":\["id","mailboxIds"\]/.test(String(init?.body)) ? new Response(JSON.stringify({ methodResponses: [['Email/get', answer, 'c1']] })) : server.fetch(url, init),
    );
    await expect(writer().upsertEmail('inbox', letter('mine'), [], AFTER)).rejects.toThrow('did not say which mailboxes');
    expect(server.times('Email/import')).toBe(before);
  }
});

describe('a look at a letter (`onlyLook`)', () => {
  const CHANGES = ['Email/set', 'Email/import', 'Mailbox/set'];
  const changes = (server: MailAccountOverJmap) => CHANGES.reduce((sum, method) => sum + server.times(method), 0);

  it.each([
    ['in its folder', ['inbox'], { kind: 'binned' }],
    ['moved there, and in the bin as well', ['trash', 'sent'], { kind: 'binned' }],
    ['in the bin alone', ['trash'], { kind: 'binned', gone: true }],
  ])('%s: says what the removal does, and changes nothing', async (_what, where, answer) => {
    const server = account();
    const { targetId } = await writer().upsertEmail('inbox', letter('mine'), []);
    server.file(targetId, ...where);
    const before = changes(server);
    expect(await writer().removeItem(targetId, { onlyLook: true })).toEqual(answer);
    expect(changes(server)).toBe(before);
    expect(await writer().removeItem(targetId)).toEqual({ kind: 'binned' });
  });

  it('says `deleted` where the account has no bin', async () => {
    const server = account({ hasNoBin: true });
    const { targetId } = await writer().upsertEmail('inbox', letter('mine'), []);
    expect(await writer().removeItem(targetId, { onlyLook: true })).toEqual({ kind: 'deleted' });
    expect(server.holds()).toHaveLength(1);
  });

  it('says that one is gone which is not there, and not where one stands there that can be it', async () => {
    const server = account();
    const { targetId } = await writer().upsertEmail('inbox', letter('mine'), []);
    const its = { naturalKey: '<mine@mail.org>', sizeBytes: letter('mine').rfc822.byteLength, onlyLook: true };
    const before = changes(server);
    const now = server.renumber(targetId);
    expect(await writer().removeItem(targetId, its)).toEqual({});
    server.file(now, 'trash');
    expect(await writer().removeItem(targetId, its)).toEqual({ kind: 'binned', gone: true });
    server.destroy(now);
    expect(await writer().removeItem(targetId, its)).toEqual({ gone: true });
    expect(await writer().removeItem(targetId, { ...its, goneCounts: true })).toEqual({ kind: 'deleted', gone: true });
    expect(changes(server)).toBe(before);
  });
});

describe('a mailbox that we made', () => {
  const folder = (path: string, more: object = {}) => ({ path, name: path.split('/').at(-1)!, specialUse: 'normal' as const, ...more });
  const listening = () => {
    const end = writer();
    const told: unknown[] = [];
    end.tellWhatYouMake(async (made) => void told.push(made));
    return { end, told };
  };

  it('is told once, with those above it, and not the ones that were there', async () => {
    const server = account();
    server.folder('Trips');
    const { end, told } = listening();
    await end.ensureMailbox(folder('Trips/2024/May'));
    await end.ensureMailbox(folder('Trips/2024/May'));
    await end.ensureMailbox(folder('Sent', { specialUse: 'sent' }));
    expect(told).toEqual([{ targetId: 'M2', name: '2024', depth: 1 }, { targetId: 'M3', name: 'May', depth: 2 }]);
    expect(await end.placesOf(folder('Trips/2024/May'))).toEqual([{ targetId: 'M1', name: 'Trips', depth: 0 }, ...told]);
    expect(await end.placesOf(folder('Trips/2025'))).toEqual([{ targetId: 'M1', name: 'Trips', depth: 0 }]);
    expect(await end.placesOf(folder('Nowhere'), ['M2', 'M9'])).toMatchObject([{ targetId: 'M1' }, { targetId: 'M2' }]);
  });

  it('is not told where another program made it in the same moment', async () => {
    const server = account();
    const { end, told } = listening();
    await end.ensureMailbox(folder('Trips'));
    const its = told.length;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (!String(init?.body).includes('"Mailbox/set"')) return server.fetch(url, init);
      server.folder('Garden');
      return new Response(JSON.stringify({ methodResponses: [['Mailbox/set', { notCreated: { '0': { type: 'alreadyExists' } } }, 'c1']] }));
    });
    expect(await end.ensureMailbox(folder('Garden'))).toBe('M2');
    expect(told).toHaveLength(its);
  });

  it('goes while it is empty, and the server is told to take no letter along', async () => {
    const server = account();
    const id = server.folder('Trips');
    expect(await writer().removePlace(id, { onlyLook: true })).toEqual({ removed: 'deleted' });
    expect(server.times('Mailbox/set')).toBe(0);
    expect(await writer().removePlace(id)).toEqual({ removed: 'deleted' });
    expect(server.asked('Mailbox/set')).toEqual([expect.objectContaining({ destroy: [id], onDestroyRemoveEmails: false })]);
    expect(await writer().removePlace(id)).toEqual({ stays: 'gone' });
  });

  it('stays with a letter or a mailbox in it, and where it is one of the account itself', async () => {
    const server = account();
    const [top, below] = [server.folder('Trips'), ''];
    const inIt = server.folder('2024', top);
    expect(await writer().removePlace(top)).toEqual({ stays: 'not_empty', onlyPlaces: [inIt] });
    server.put('<a@mail.org>', top);
    expect(await writer().removePlace(top)).toEqual({ stays: 'not_empty' });
    for (const own of ['inbox', 'trash', 'sent']) expect(await writer().removePlace(own)).toEqual({ stays: 'the_accounts_own' });
    for (const none of [below, ' ']) await expect(writer().removePlace(none)).rejects.toThrow('Nothing was changed');
    expect(server.times('Mailbox/set')).toBe(0);
  });

  it.each([
    ['a letter', (server: MailAccountOverJmap, id: string) => void server.put('<new@mail.org>', id)],
    ['a mailbox', (server: MailAccountOverJmap, id: string) => void server.folder('new', id)],
  ])('stays where %s came in after the look: the server refuses', async (_what, happens) => {
    const server = account();
    const id = server.folder('Trips');
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(init?.body).includes('"Mailbox/set"')) happens(server, id);
      return server.fetch(url, init);
    });
    expect(await writer().removePlace(id)).toEqual({ stays: 'not_empty' });
    expect(server.folders()).toContain(id);
  });

  it('stays at a server that does not know that word, and throws where the list or the answer is not whole', async () => {
    let server = account({ refuses: (method) => (method === 'Mailbox/set' ? { refused: 'invalidArguments' } : undefined) });
    expect(await writer().removePlace(server.folder('Trips'))).toEqual({ stays: 'refused' });
    for (const [method, answer] of [['Mailbox/get', {}], ['Mailbox/get', { list: [{ id: 'M1', name: 'Trips', parentId: null }] }], ['Mailbox/set', {}]] as const) {
      server = account();
      server.folder('Trips');
      vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
        String(init?.body).includes(`"${method}"`) ? new Response(JSON.stringify({ methodResponses: [[method, answer, 'c1']] })) : server.fetch(url, init),
      );
      await expect(writer().removePlace('M1')).rejects.toThrow(/nobody knows|did not say|did not confirm/);
    }
  });
});
