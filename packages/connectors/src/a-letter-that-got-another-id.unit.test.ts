// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LETTER THAT GOT ANOTHER ID (0092 T39, 2027-01-01).
 *
 * A real Stalwart makes a JMAP id of the conversation and the letter. When a mailbox is copied folder by folder, two letters of
 * the inbox can be two conversations until the answer between them comes, from *Sent*. Then the two become one, and the letters
 * of one of them get another id. The one that our books have is nobody's then. Whether somebody had read it in the old account did
 * not come over any more, without a word, and *delete it here too* said at the second press that it was gone, with the copy in
 * its place. Held to the real server in `a-letter-that-got-another-id.integration.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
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

/** Scans: a scanner gives each of them the same Message-ID, and each says something else (0092 T17). */
describe('several letters under one Message-ID', () => {
  const ID = '<always-the-same@scanner.example>';
  const scan = (n: number) => ({ rfc822: new TextEncoder().encode(`Message-ID: ${ID}\r\nSubject: scan ${n}\r\n\r\nthis is scan ${n}\r\n`) }) as never;
  const besides = (...others: Array<{ readonly targetId: string }>) => ({ ofOtherLetters: others.map(({ targetId }) => ({ targetId, here: true, same: false })) });

  it('one that comes in after the others got another id is copied, and not taken for one of them', async () => {
    const server = mailAccountOverJmap({ login: 'noor@new.example.com' });
    vi.stubGlobal('fetch', server.fetch);
    const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'noor@new.example.com', password: 'p' });
    const first = await writer().upsertEmail('inbox', scan(1), []);
    const second = await writer().upsertEmail('inbox', scan(2), [], besides(first));
    expect([first.created, second.created]).toEqual([true, true]);
    for (const { targetId } of [first, second]) server.renumber(targetId);
    // The books have the two by the ids that they had.
    expect(await writer().upsertEmail('inbox', scan(3), [], besides(first, second))).toMatchObject({ created: true });
    expect(server.holds('inbox')).toEqual([ID, ID, ID]);
  });

  it('and one that is there beside them is found there, and not copied once more', async () => {
    const server = mailAccountOverJmap({ login: 'noor@new.example.com' });
    vi.stubGlobal('fetch', server.fetch);
    const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'noor@new.example.com', password: 'p' });
    const first = await writer().upsertEmail('inbox', scan(1), []);
    const second = await writer().upsertEmail('inbox', scan(2), [], besides(first));
    server.renumber(first.targetId);
    // Of this one nobody heard that it arrived, so the books do not have it.
    expect(await writer().upsertEmail('inbox', scan(2), [], besides(first))).toMatchObject({ created: false, adopted: true });
    expect(server.holds('inbox')).toEqual([ID, ID]);
    expect(second.created).toBe(true);
  });

  it('one that says the very same as another is copied, also where that one has another id by now', async () => {
    const server = mailAccountOverJmap({ login: 'noor@new.example.com' });
    vi.stubGlobal('fetch', server.fetch);
    const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'noor@new.example.com', password: 'p' });
    const { targetId } = await writer().upsertEmail('inbox', scan(1), []);
    server.renumber(targetId);
    const beside = { ofOtherLetters: [{ targetId, here: true, same: true }] };
    expect(await writer().upsertEmail('inbox', scan(1), [], beside)).toMatchObject({ created: true });
    expect(await writer().upsertEmail('inbox', scan(1), [], beside), 'and asked once more it is that one').toMatchObject({ created: false, adopted: true });
    expect(server.holds('inbox')).toEqual([ID, ID]);
  });

  it('one that cannot be read to see whether it is this one is not guessed at', async () => {
    const server = mailAccountOverJmap({ login: 'noor@new.example.com' });
    vi.stubGlobal('fetch', server.fetch);
    const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'noor@new.example.com', password: 'p' });
    const first = await writer().upsertEmail('inbox', scan(1), []);
    await writer().upsertEmail('inbox', scan(2), [], besides(first));
    const ask = server.fetch;
    vi.stubGlobal('fetch', (async (url, init) =>
      String(url).includes('/download/') ? ({ ok: false, status: 500, headers: new Map() } as unknown as Response) : ask(url, init)) as typeof fetch);
    await expect(writer().upsertEmail('inbox', scan(2), [], besides(first))).rejects.toThrow('could not be read');
    expect(server.holds('inbox')).toEqual([ID, ID]);
  });

  it('whether one was read goes to that one, where it has another id and another is as long', async () => {
    const server = mailAccountOverJmap({ login: 'noor@new.example.com' });
    vi.stubGlobal('fetch', server.fetch);
    const writer = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'noor@new.example.com', password: 'p' });
    const first = await writer().upsertEmail('inbox', scan(1), []);
    const second = await writer().upsertEmail('inbox', scan(2), [], besides(first));
    const now = server.renumber(first.targetId);
    const sizeBytes = (scan(1) as { rfc822: Uint8Array }).rfc822.byteLength;
    const ofOtherLetters = async () => [second.targetId];
    expect(await writer().updateKeywords('inbox', first.targetId, READ, { naturalKey: ID.slice(1, -1), sizeBytes, ofOtherLetters })).toBeUndefined();
    expect(server.read(ID)).toEqual([now]);
  });
});
