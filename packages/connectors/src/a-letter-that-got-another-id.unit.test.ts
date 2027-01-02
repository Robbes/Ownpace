// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LETTER THAT GOT ANOTHER ID (0092 T39, 2027-01-01).
 *
 * A real Stalwart makes a JMAP id of the conversation and the letter. When a mailbox is copied folder by folder, two letters of
 * the inbox can be two conversations until the answer between them comes, from *Sent*. Then the two become one, and the letters
 * of one of them get another id. The one that our books have is nobody's then. Whether somebody had read it in the old account did
 * not come over any more, without a word, and *delete it here too* said at the second press that it was gone, with the copy in
 * its place. Held to the real server in `a-letter-that-got-another-id.integration.test.ts`.
 *
 * And where its migration starts over (workplan 0190, 2027-01-02) such a copy stayed, and the page said that somebody had moved it. Then it
 * is to go as the others do: the old account has the letter, and it comes again. So there it is found by what it is, where nothing else can be it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RawMessage } from '@openmig/shared';
import { mailAccountOverJmap, type Refusal } from './__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const PLANS = '<plans@mail.org>';
const AS_LONG = '<plane@mail.org>';
const READ = { add: ['$seen'], remove: [] } as const;
/** How long the letter is in the new account: `put` writes its Message-ID and nothing else. */
const LENGTH = `Message-ID: ${PLANS}\r\n\r\n`.length;
/** What the books have of it: its Message-ID without the brackets, and how long it is. */
const OURS = { naturalKey: 'plans@mail.org', sizeBytes: LENGTH } as const;

/** The new account, with the letter in these of its folders under these ids. */
function newAccount(folders: string[], refuses?: (method: string, times: number) => Refusal | undefined) {
  const server = mailAccountOverJmap({ login: 'new@example.com', ...(refuses ? { refuses } : {}) });
  vi.stubGlobal('fetch', server.fetch);
  server.put('<another@mail.org>', 'inbox');
  // And one that is as long by chance.
  server.put(AS_LONG, 'inbox');
  const ids = folders.map((folder) => server.put(PLANS, folder));
  const writer = new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'new@example.com', password: 'pw' });
  return { server, ids, writer };
}
/** A server that does not search by size (RFC 8621 §4.4.1 has it, and somebody can have left it out). */
const noSearch = (method: string): Refusal | undefined => (method === 'Email/query' ? { refused: 'unsupportedFilter' } : undefined);
afterEach(() => vi.unstubAllGlobals());

describe('whether a letter was read', () => {
  it('goes to the letter under the id it has now', async () => {
    const { server, ids, writer } = newAccount(['inbox', 'sent']);
    const now = server.renumber(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, OURS)).toBeUndefined();
    expect(server.read(PLANS)).toEqual([now]);
  });

  it('goes to nobody where it was thrown away, or where two are there and either can be it', async () => {
    const { server, ids, writer } = newAccount(['inbox', 'sent']);
    server.destroy(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, OURS)).toEqual({ outOfReach: true });
    for (let i = 0; i < 2; i += 1) server.put(PLANS, 'inbox');
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, OURS)).toEqual({ outOfReach: true });
    expect(server.read(PLANS)).toEqual([]);
  });

  it('goes to nobody where the one that is there came by another way, or where nobody says how long ours is', async () => {
    const { server, ids, writer } = newAccount(['inbox']);
    server.renumber(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, { ...OURS, sizeBytes: LENGTH + 90 })).toEqual({ outOfReach: true });
    const asked = server.times('Email/query');
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, { naturalKey: PLANS })).toEqual({ outOfReach: true });
    expect(server.times('Email/query')).toBe(asked);
    expect([server.read(PLANS), server.read(AS_LONG)]).toEqual([[], []]);
  });

  it('is asked for once at a server that has no such search, and again at one that is out of order for a moment', async () => {
    const { server, ids, writer } = newAccount(['inbox'], noSearch);
    server.renumber(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, OURS)).toEqual({ outOfReach: true });

    const later = newAccount(['inbox'], (method, times) => (method === 'Email/query' && times === 1 ? { status: 500 } : undefined));
    const now = later.server.renumber(later.ids[0]!);
    await expect(later.writer.updateKeywords('inbox', later.ids[0]!, READ, OURS)).rejects.toThrow('HTTP 500');
    expect(await later.writer.updateKeywords('inbox', later.ids[0]!, READ, OURS)).toBeUndefined();
    expect(later.server.read(PLANS)).toEqual([now]);
  });
});

describe('the removal of a copy', () => {
  it.each([false, true])('is not done where the letter is there under another id, and it is not called gone (an earlier press: %s)', async (goneCounts) => {
    const { server, ids, writer } = newAccount(['inbox']);
    server.renumber(ids[0]!);
    expect(await writer.removeItem(ids[0]!, { ...OURS, otherCopies: [], goneCounts })).toEqual({});
    expect(server.holds('inbox')).toEqual(['<another@mail.org>', AS_LONG, PLANS]);
  });

  it('is done where ours is gone, and the one that is there came by another way', async () => {
    const { server, ids, writer } = newAccount(['inbox']);
    server.destroy(ids[0]!);
    server.put(PLANS, 'inbox');
    expect(await writer.removeItem(ids[0]!, { ...OURS, sizeBytes: LENGTH + 90, otherCopies: [], goneCounts: true })).toEqual({ kind: 'deleted' });
    expect(server.holds('inbox')).toEqual(['<another@mail.org>', AS_LONG, PLANS]);
  });

  it('is not done either where the one that is there beside the copies of the books can be its owner’s own', async () => {
    const { server, ids, writer } = newAccount(['sent', 'inbox']);
    server.destroy(ids[1]!);
    server.put(PLANS, 'projects');
    expect(await writer.removeItem(ids[1]!, { ...OURS, otherCopies: [ids[0]!], goneCounts: true })).toEqual({});
    expect([server.holds('sent'), server.holds('projects')]).toEqual([[PLANS], [PLANS]]);
  });

  it.each([false, true])('is done where the one that is there lies in the bin alone, as a removal leaves it (an earlier press: %s)', async (goneCounts) => {
    const { server, ids, writer } = newAccount(['inbox']);
    const now = server.renumber(ids[0]!);
    server.file(now, 'trash');
    expect(await writer.removeItem(ids[0]!, { ...OURS, otherCopies: [], goneCounts })).toEqual({ kind: 'binned' });
    expect(server.holds('trash')).toEqual([PLANS]);
  });

  it('is as it was at a server that has no such search', async () => {
    const { server, ids, writer } = newAccount(['inbox'], noSearch);
    server.destroy(ids[0]!);
    await expect(writer.removeItem(ids[0]!, { ...OURS, otherCopies: [] })).rejects.toThrow('notFound');
    expect(await writer.removeItem(ids[0]!, { ...OURS, otherCopies: [], goneCounts: true })).toEqual({ kind: 'deleted' });
  });

  it('counts as done where it is gone, and the other copies of the books are all there is', async () => {
    const { server, ids, writer } = newAccount(['sent', 'inbox']);
    server.destroy(ids[1]!);
    expect(await writer.removeItem(ids[1]!, { ...OURS, otherCopies: [ids[0]!], goneCounts: true })).toEqual({ kind: 'deleted' });
    await expect(writer.removeItem(ids[1]!, { ...OURS, otherCopies: [ids[0]!] })).rejects.toThrow('notFound');
    expect(server.holds()).toEqual(['<another@mail.org>', AS_LONG, PLANS]);
  });
});

describe('the removal of a copy because its migration starts over', () => {
  const at = (time: string): RawMessage => ({ rfc822: new TextEncoder().encode(`Message-ID: ${PLANS}\r\nDate: Wed, 02 Dec 2026 ${time} +0000\r\n\r\nthe plans`) }) as RawMessage;
  const [letter, later] = [at('10:00:00'), at('10:00:05')];
  const ITS = {
    naturalKey: 'plans@mail.org', sizeBytes: letter.rfc822.byteLength, sentAt: Date.UTC(2026, 11, 2, 10) / 1000, otherCopies: [] as string[],
    collection: 'INBOX', folder: { path: 'INBOX', specialUse: 'inbox' }, comesAgain: true as const,
  };
  /** Our copy in the inbox, under another id than the one that we got for it. */
  async function renumbered(how: Partial<Parameters<typeof mailAccountOverJmap>[0]> = {}) {
    const server = mailAccountOverJmap({ login: 'noor@example.com', ...how });
    vi.stubGlobal('fetch', server.fetch);
    const writer = new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'noor@example.com', password: 'pw' });
    const { targetId } = await writer.upsertEmail('inbox', letter, []);
    return { server, writer, was: targetId, now: server.renumber(targetId) };
  }
  /** What the count is told, and the removal after it. */
  const both = async (writer: JmapTargetWriter, was: string, its: object = ITS) => [await writer.removeItem(was, { ...its, onlyLook: true }), await writer.removeItem(was, { ...its, goneCounts: true })];

  it.each([[false, 'binned'], [true, 'deleted']] as const)('takes the one that it is, and says under which id it found it (an account without a bin: %s)', async (hasNoBin, kind) => {
    const { server, writer, was, now } = await renumbered({ hasNoBin });
    server.put('<another@mail.org>', 'inbox');
    expect(await writer.removeItem(was, { ...ITS, onlyLook: true })).toEqual({ kind, nowAs: now });
    expect(server.holds('inbox')).toEqual(['<another@mail.org>', PLANS]);
    expect(await writer.removeItem(was, { ...ITS, goneCounts: true })).toEqual({ kind, nowAs: now });
    expect(server.holds('inbox')).toEqual(['<another@mail.org>']);
    // A run that was killed before it wrote that down asks once more, and hears that it went.
    expect(await writer.removeItem(was, { ...ITS, goneCounts: true, onlyLook: true })).toMatchObject({ gone: true });
  });

  it('takes none where two are there and either can be it, and says that', async () => {
    const { server, writer, was } = await renumbered();
    server.putLetter(letter.rfc822, 'inbox');
    expect(await both(writer, was)).toEqual([{ unsure: true }, { unsure: true }]);
    expect(server.holds('inbox')).toEqual([PLANS, PLANS]);
  });

  it('takes none where the one that is there was sent at another moment, or came by another way: ours is gone', async () => {
    for (const other of [later, { rfc822: new Uint8Array([...letter.rfc822, 33]) }]) {
      const { server, writer, was, now } = await renumbered();
      server.destroy(now);
      server.putLetter(other.rfc822, 'inbox');
      expect(await writer.removeItem(was, { ...ITS, onlyLook: true })).toEqual({ gone: true });
      expect(server.holds('inbox')).toEqual([PLANS]);
    }
  });

  it('takes none where the books do not say when it was sent, or the letter does not', async () => {
    const { server, writer, was, now } = await renumbered();
    const { sentAt: _notKnown, ...undated } = ITS;
    expect(await both(writer, was, undated)).toEqual([{ unsure: true }, { unsure: true }]);
    server.destroy(now);
    server.put(PLANS, 'inbox');
    expect(await both(writer, was, { ...ITS, sizeBytes: LENGTH })).toEqual([{ unsure: true }, { unsure: true }]);
    expect(server.holds()).toEqual([PLANS]);
  });

  it('takes none that lies in another folder than ours was put in: somebody moved it, or it is their own', async () => {
    const { server, writer, was, now } = await renumbered();
    server.file(now, 'sent');
    expect(await both(writer, was)).toEqual([{}, {}]);
    server.file(now, 'sent', 'inbox');
    expect((await writer.removeItem(was, { ...ITS, onlyLook: true })).nowAs).toBe(now);
  });

  it('takes none where the folder that ours was put in is not there any more, or nobody says which it was', async () => {
    const { writer, was } = await renumbered();
    const { folder: _unknown, collection: _neither, ...nowhere } = ITS;
    for (const its of [{ ...ITS, folder: { path: 'Work/2024' } }, nowhere]) expect(await both(writer, was, its)).toEqual([{ unsure: true }, { unsure: true }]);
  });

  it('goes by the folder as this account has it: by its role, or by its place in one', async () => {
    const { server, writer } = await renumbered();
    for (const folder of [{ path: 'Verzonden items', specialUse: 'sent' as const }, { path: 'Migrated/Work/2024', specialUse: 'normal' as const }]) {
      const box = await writer.ensureMailbox(folder);
      const { targetId } = await writer.upsertEmail(box, letter, [], { ownCopyHere: true });
      const now = server.renumber(targetId);
      expect(await writer.removeItem(targetId, { ...ITS, collection: folder.path, folder, onlyLook: true })).toEqual({ kind: 'binned', nowAs: now });
    }
  });
});

/** SCANS: a scanner can give every scan one Message-ID, and each was sent at another moment (0092 T17). */
describe('several emails with one Message-ID', () => {
  const ID = '<always-the-same@scanner.example>';
  const ONE = Date.UTC(2026, 8, 1, 10, 0, 1) / 1000;
  const scan = (n: number) =>
    ({ rfc822: new TextEncoder().encode(`Message-ID: ${ID}\r\nDate: Tue, 01 Sep 2026 10:00:0${n} +0000\r\n\r\nthis is scan ${n}\r\n`) }) as RawMessage;
  const sizeBytes = scan(1).rfc822.byteLength;
  const scanner = () => {
    const server = mailAccountOverJmap({ login: 'noor@new.example.com' });
    vi.stubGlobal('fetch', server.fetch);
    return { server, writer: () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'noor@new.example.com', password: 'p' }) };
  };

  it('one that comes in after the others got another id is copied, and each of those is found', async () => {
    const { server, writer } = scanner();
    const both = [];
    for (const n of [1, 2]) both.push(await writer().upsertEmail('inbox', scan(n), []));
    expect(both.map(({ created }) => created)).toEqual([true, true]);
    const now = both.map(({ targetId }) => server.renumber(targetId));
    expect(await writer().upsertEmail('inbox', scan(3), [])).toMatchObject({ created: true });
    for (const n of [1, 2]) expect(await writer().upsertEmail('inbox', scan(n), [])).toEqual({ targetId: now[n - 1], created: false, adopted: true });
    expect(server.holds('inbox')).toEqual([ID, ID, ID]);
  });

  it('whether one was read goes to that one, where it has another id and another is as long', async () => {
    const { server, writer } = scanner();
    const first = await writer().upsertEmail('inbox', scan(1), []);
    await writer().upsertEmail('inbox', scan(2), []);
    const now = server.renumber(first.targetId);
    expect(await writer().updateKeywords('inbox', first.targetId, READ, { naturalKey: ID.slice(1, -1), sizeBytes, sentAt: ONE })).toBeUndefined();
    expect(server.read(ID)).toEqual([now]);
    // Without its date, either can be it, and nobody gets the mark.
    const other = server.renumber(now);
    expect(await writer().updateKeywords('inbox', now, { add: ['$flagged'], remove: [] }, { naturalKey: ID.slice(1, -1), sizeBytes })).toEqual({ outOfReach: true });
    expect(server.read(ID)).toEqual([other]);
  });

  it('the copy of one that is gone is called gone, though another one is there that is as long', async () => {
    const { server, writer } = scanner();
    const first = await writer().upsertEmail('inbox', scan(1), []);
    await writer().upsertEmail('inbox', scan(2), []);
    server.destroy(first.targetId);
    expect(await writer().removeItem(first.targetId, { naturalKey: ID.slice(1, -1), sizeBytes, sentAt: ONE, otherCopies: [], goneCounts: true })).toEqual({ kind: 'deleted' });
    expect(server.holds('inbox')).toEqual([ID]);
  });

  it('a copy says when it was sent, and one that is not there says nothing', async () => {
    const { server, writer } = scanner();
    const { targetId } = await writer().upsertEmail('inbox', scan(1), []);
    const entries = [];
    for await (const { naturalKey, sentAt } of writer().listEntries()) entries.push([naturalKey, sentAt]);
    expect(entries).toEqual([[ID, ONE]]);
    const noDate = server.put('<no-date@mail.org>', 'inbox');
    const ask = (...ids: string[]) => writer().sentAtOfCopies(ids.map((id) => ({ mailboxId: 'inbox', targetId: id })));
    expect(await ask(noDate, targetId, 'nobody', targetId), 'in the order they are asked in').toEqual([undefined, ONE, undefined, ONE]);
    server.destroy(targetId);
    expect(await ask(targetId)).toEqual([undefined]);
    expect(await ask()).toEqual([]);
  });

  it('a server that does not say what it has of a copy has not said that it says no date', async () => {
    const { server, writer } = scanner();
    const { targetId } = await writer().upsertEmail('inbox', scan(1), []);
    const ask = server.fetch;
    vi.stubGlobal('fetch', (async (url, init) => {
      const answer = await ask(url, init);
      return String(init?.body).includes('Email/get') ? ({ ...answer, json: async () => ({ methodResponses: [['Email/get', {}, 'c1']] }) } as Response) : answer;
    }) as typeof fetch);
    await expect(writer().sentAtOfCopies([{ mailboxId: 'inbox', targetId }])).rejects.toThrow('did not show the messages');
  });

  it('a whole mailbox of them is asked a hundred at a time', async () => {
    const { server, writer } = scanner();
    const ids = Array.from({ length: 250 }, (_, n) => server.put(`<${n}@mail.org>`, 'inbox'));
    const before = server.times('Email/get');
    expect(await writer().sentAtOfCopies(ids.map((targetId) => ({ mailboxId: 'inbox', targetId })))).toHaveLength(250);
    expect(server.times('Email/get') - before).toBe(3);
  });
});
