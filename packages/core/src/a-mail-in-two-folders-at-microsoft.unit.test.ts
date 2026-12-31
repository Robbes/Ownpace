// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A MAIL IN TWO FOLDERS AT MICROSOFT, over the real reader of it (0092 T13, 2026-12-31).
 *
 * `a-mail-in-two-folders` holds the pass to a mailbox made for it, which names what left a folder.
 * This holds it to the reader of Microsoft Graph itself: what it hands over, the ids it names what
 * left by, and the day that Microsoft refuses the link a folder was read from.
 */
import { describe, it, expect } from 'vitest';
import { asMappingId, asTenantId, naturalKeyHash, placeKeyHash, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta, tokenGone } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphMailSource } from '../../connectors/src/graph-mail-source.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';

const TENANT = asTenantId('00920013-e29b-41d4-a716-446655440301');
const MAPPING = asMappingId('00920013-e29b-41d4-a716-446655440302');
const ME = '<to-myself@example.org>';
const KEY = naturalKeyHash(ME);

const tokens = {
  getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }),
} as unknown as TokenProvider;

const FOLDERS = { Inbox: 'inbox-id', 'Sent Items': 'sent-id', 'Deleted Items': 'bin-id' } as const;
type Folder = keyof typeof FOLDERS;
const feed = (folder: Folder) => `/mailFolders/${FOLDERS[folder]}/messages`;

function mailbox() {
  const graph = new FakeGraphDelta();
  const json = (value: unknown) => {
    const body = JSON.stringify(value);
    return { status: 200, body, bodyBytes: new TextEncoder().encode(body), headers: {} };
  };
  const named = (folder: Folder) => ({ id: FOLDERS[folder], displayName: folder });
  graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, json({ value: (Object.keys(FOLDERS) as Folder[]).map(named) }));
  for (const [route, folder] of [['inbox', 'Inbox'], ['sentitems', 'Sent Items'], ['deleteditems', 'Deleted Items']] as const) {
    graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders/${route}`, json(named(folder)));
    graph.collection(feed(folder));
  }
  const source = new GraphMailSource(tokens, 'tenant', undefined, { httpClient: graph.client });
  const target = new MemoryTarget();
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  return {
    graph,
    target,
    ledger,
    put(folder: Folder, id: string, messageId = ME): void {
      graph.put(feed(folder), { id, internetMessageId: messageId, receivedDateTime: '2026-12-31T09:00:00Z', isRead: true });
      const mime = `Message-ID: ${messageId}\r\nSubject: x\r\n\r\nbody\r\n`;
      graph.routes.set(`${FAKE_GRAPH_BASE}/messages/${id}/$value`, { ...json(''), body: mime, bodyBytes: new TextEncoder().encode(mime) });
    },
    /** Into the bin, as Microsoft does it: gone from the folder, and there under another id. */
    throwAway(folder: Folder, id: string): void {
      graph.remove(feed(folder), id);
      this.put('Deleted Items', `${id}-binned`);
    },
    pass: () =>
      runShadowPass({
        tenantId: TENANT,
        mappingId: MAPPING,
        source,
        target,
        ledger,
        cursors,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
      }),
    offered: async () => (await ledger.listDeletions(TENANT, MAPPING, 'email')).map((claim) => claim.collection).sort(),
  };
}

describe('a mail in two folders at Microsoft', () => {
  it('arrives in both, and each copy goes the way of its own mail', async () => {
    const m = mailbox();
    m.put('Inbox', 'a1');
    m.put('Sent Items', 'b1');
    expect(await m.pass()).toMatchObject({ scanned: 2, created: 2, moved: 0 });
    expect(await m.ledger.find(TENANT, MAPPING, 'email', placeKeyHash(KEY, 'Sent Items'))).toMatchObject({ placeOf: KEY, sourceRef: 'b1' });
    expect(await m.pass()).toMatchObject({ scanned: 0, created: 0 });

    m.throwAway('Inbox', 'a1');
    await m.pass();
    expect(await m.offered()).toEqual(['Inbox']);
    m.throwAway('Sent Items', 'b1');
    await m.pass();
    expect(await m.offered()).toEqual(['Inbox', 'Sent Items']);
  });

  it('put back from the bin and thrown away again, it is offered again', async () => {
    const m = mailbox();
    m.put('Inbox', 'a1');
    m.put('Sent Items', 'b1');
    await m.pass();
    m.throwAway('Inbox', 'a1');
    await m.pass();
    // Back in *Inbox*, under an id that is new to everybody.
    m.graph.remove(feed('Deleted Items'), 'a1-binned');
    m.put('Inbox', 'a2');
    await m.pass();
    expect(await m.offered()).toEqual([]);
    expect(await m.ledger.find(TENANT, MAPPING, 'email', KEY)).toMatchObject({ sourceRef: 'a2' });
    m.throwAway('Inbox', 'a2');
    await m.pass();
    expect(await m.offered()).toEqual(['Inbox']);
    expect(m.target.size()).toBe(2);
  });

  it('thrown away while Microsoft refused the link of its folder, it is offered all the same', async () => {
    const m = mailbox();
    m.put('Inbox', 'a1');
    m.put('Sent Items', 'b1');
    m.put('Inbox', 'other', '<other@example.org>');
    await m.pass();
    const link = m.graph.tokenOf(feed('Inbox'));
    m.throwAway('Inbox', 'a1');
    m.graph.refused.set(link, tokenGone(feed('Inbox')));
    expect(await m.pass(), 'the folder read from its beginning').toMatchObject({ scanned: 1, created: 0 });
    expect(await m.offered()).toEqual(['Inbox']);
  });

  it('a copy of a mail, made and thrown away between two passes, says nothing of the mail itself', async () => {
    const m = mailbox();
    m.put('Inbox', 'a1');
    await m.pass();
    m.put('Deleted Items', 'a-copy');
    expect(await m.pass()).toMatchObject({ scanned: 0 });
    expect(await m.offered()).toEqual([]);
  });
});
