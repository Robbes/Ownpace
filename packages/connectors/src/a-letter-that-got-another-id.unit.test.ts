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
const READ = { add: ['$seen'], remove: [] } as const;
/** How long the letter is in the new account: `put` writes its Message-ID and nothing else. */
const LENGTH = `Message-ID: ${PLANS}\r\n\r\n`.length;

/** The new account, with the letter in these of its folders under these ids. */
function newAccount(folders: string[], refuses?: (method: string, times: number, args: Record<string, unknown>) => Refusal | undefined) {
  const server = mailAccountOverJmap({ login: 'new@example.com', findsByHeader: true, ...(refuses ? { refuses } : {}) });
  vi.stubGlobal('fetch', server.fetch);
  server.put('<another@mail.org>', 'inbox');
  const ids = folders.map((folder) => server.put(PLANS, folder));
  const writer = new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'new@example.com', password: 'pw' });
  return { server, ids, writer };
}
/** A server that does not search by a header (RFC 8621 §4.4.1 has it, and not every server does). */
const noSearch = (method: string, _times: number, args: Record<string, unknown>): Refusal | undefined =>
  method === 'Email/query' && (args.filter as { header?: unknown } | undefined)?.header ? { refused: 'unsupportedFilter' } : undefined;
afterEach(() => vi.unstubAllGlobals());

describe('whether a letter was read', () => {
  const ours = { naturalKey: 'plans@mail.org', sizeBytes: LENGTH };

  it('goes to the letter under the id it has now', async () => {
    const { server, ids, writer } = newAccount(['inbox', 'sent']);
    const now = server.renumber(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, ours)).toBeUndefined();
    expect(server.read(PLANS)).toEqual([now]);
  });

  it('goes to nobody where it was thrown away, or where two are there and either can be it', async () => {
    const { server, ids, writer } = newAccount(['inbox', 'sent']);
    server.destroy(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, ours)).toEqual({ outOfReach: true });
    for (let i = 0; i < 2; i += 1) server.put(PLANS, 'inbox');
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, ours)).toEqual({ outOfReach: true });
    expect(server.read(PLANS)).toEqual([]);
  });

  it('goes to nobody where the one that is there came by another way, or where nobody says how long ours is', async () => {
    const { server, ids, writer } = newAccount(['inbox']);
    server.renumber(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, { ...ours, sizeBytes: LENGTH + 90 })).toEqual({ outOfReach: true });
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, { naturalKey: PLANS })).toEqual({ outOfReach: true });
    expect(server.read(PLANS)).toEqual([]);
  });

  it('is asked for once at a server that does not search by a header, and again at one that is out of order for a moment', async () => {
    const { server, ids, writer } = newAccount(['inbox'], noSearch);
    server.renumber(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, ours)).toEqual({ outOfReach: true });

    const later = newAccount(['inbox'], (method, times) => (method === 'Email/query' && times === 1 ? { status: 500 } : undefined));
    const now = later.server.renumber(later.ids[0]!);
    await expect(later.writer.updateKeywords('inbox', later.ids[0]!, READ, ours)).rejects.toThrow('HTTP 500');
    expect(await later.writer.updateKeywords('inbox', later.ids[0]!, READ, ours)).toBeUndefined();
    expect(later.server.read(PLANS)).toEqual([now]);
  });
});

describe('the removal of a copy', () => {
  it.each([false, true])('is not done where the letter is there under another id, and it is not called gone (an earlier press: %s)', async (goneCounts) => {
    const { server, ids, writer } = newAccount(['inbox']);
    server.renumber(ids[0]!);
    expect(await writer.removeItem(ids[0]!, { naturalKey: 'plans@mail.org', otherCopies: [], goneCounts })).toEqual({});
    expect(server.holds('inbox')).toEqual(['<another@mail.org>', PLANS]);
  });

  it('is not done either where the one that is there beside the copies of the books can be its owner’s own', async () => {
    const { server, ids, writer } = newAccount(['sent', 'inbox']);
    server.destroy(ids[1]!);
    server.put(PLANS, 'projects');
    expect(await writer.removeItem(ids[1]!, { naturalKey: PLANS, otherCopies: [ids[0]!], goneCounts: true })).toEqual({});
    expect([server.holds('sent'), server.holds('projects')]).toEqual([[PLANS], [PLANS]]);
  });

  it.each([false, true])('is done where the one that is there lies in the bin alone, as a removal leaves it (an earlier press: %s)', async (goneCounts) => {
    const { server, ids, writer } = newAccount(['inbox']);
    const now = server.renumber(ids[0]!);
    server.file(now, 'trash');
    expect(await writer.removeItem(ids[0]!, { naturalKey: PLANS, otherCopies: [], goneCounts })).toEqual({ kind: 'binned' });
    expect(server.holds('trash')).toEqual([PLANS]);
  });

  it('is as it was at a server that does not search by a header', async () => {
    const { server, ids, writer } = newAccount(['inbox'], noSearch);
    server.destroy(ids[0]!);
    await expect(writer.removeItem(ids[0]!, { naturalKey: PLANS, otherCopies: [] })).rejects.toThrow('notFound');
    expect(await writer.removeItem(ids[0]!, { naturalKey: PLANS, otherCopies: [], goneCounts: true })).toEqual({ kind: 'deleted' });
  });

  it('counts as done where it is gone, and the other copies of the books are all there is', async () => {
    const { server, ids, writer } = newAccount(['sent', 'inbox']);
    server.destroy(ids[1]!);
    expect(await writer.removeItem(ids[1]!, { naturalKey: PLANS, otherCopies: [ids[0]!], goneCounts: true })).toEqual({ kind: 'deleted' });
    await expect(writer.removeItem(ids[1]!, { naturalKey: PLANS, otherCopies: [ids[0]!] })).rejects.toThrow('notFound');
    expect(server.holds()).toEqual(['<another@mail.org>', PLANS]);
  });
});
