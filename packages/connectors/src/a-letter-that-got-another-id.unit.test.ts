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
import { mailAccountOverJmap } from './__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from './jmap-target.ts';

const PLANS = '<plans@mail.org>';
const READ = { add: ['$seen'], remove: [] } as const;

/** The new account, with the letter in these of its folders under these ids. */
function newAccount(...folders: string[]) {
  const server = mailAccountOverJmap({ login: 'new@example.com', findsByHeader: true });
  vi.stubGlobal('fetch', server.fetch);
  server.put('<another@mail.org>', 'inbox');
  const ids = folders.map((folder) => server.put(PLANS, folder));
  const writer = new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'new@example.com', password: 'pw' });
  return { server, ids, writer };
}
afterEach(() => vi.unstubAllGlobals());

describe('whether a letter was read', () => {
  it('goes to the letter under the id it has now', async () => {
    const { server, ids, writer } = newAccount('inbox', 'sent');
    const now = server.renumber(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, { naturalKey: 'plans@mail.org' })).toBeUndefined();
    expect(server.read(PLANS)).toEqual([now]);
  });

  it('goes to nobody where it was thrown away, or where two are there and either can be it', async () => {
    const { server, ids, writer } = newAccount('inbox', 'sent');
    server.destroy(ids[0]!);
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, { naturalKey: PLANS })).toEqual({ outOfReach: true });
    for (let i = 0; i < 2; i += 1) server.put(PLANS, 'inbox');
    expect(await writer.updateKeywords('inbox', ids[0]!, READ, { naturalKey: PLANS })).toEqual({ outOfReach: true });
    expect(server.read(PLANS)).toEqual([]);
  });
});

describe('the removal of a copy', () => {
  it.each([false, true])('is not done where the letter is there under another id, and it is not called gone (an earlier press: %s)', async (goneCounts) => {
    const { server, ids, writer } = newAccount('inbox');
    server.renumber(ids[0]!);
    expect(await writer.removeItem(ids[0]!, { naturalKey: 'plans@mail.org', otherCopies: [], goneCounts })).toEqual({});
    expect(server.holds('inbox')).toEqual(['<another@mail.org>', PLANS]);
  });

  it('is not done either where the one that is there beside the copies of the books can be its owner’s own', async () => {
    const { server, ids, writer } = newAccount('sent', 'inbox');
    server.destroy(ids[1]!);
    server.put(PLANS, 'projects');
    expect(await writer.removeItem(ids[1]!, { naturalKey: PLANS, otherCopies: [ids[0]!], goneCounts: true })).toEqual({});
    expect([server.holds('sent'), server.holds('projects')]).toEqual([[PLANS], [PLANS]]);
  });

  it('counts as done where it is gone, and the other copies of the books are all there is', async () => {
    const { server, ids, writer } = newAccount('sent', 'inbox');
    server.destroy(ids[1]!);
    expect(await writer.removeItem(ids[1]!, { naturalKey: PLANS, otherCopies: [ids[0]!], goneCounts: true })).toEqual({ kind: 'deleted' });
    await expect(writer.removeItem(ids[1]!, { naturalKey: PLANS, otherCopies: [ids[0]!] })).rejects.toThrow('notFound');
    expect(server.holds()).toEqual(['<another@mail.org>', PLANS]);
  });
});
