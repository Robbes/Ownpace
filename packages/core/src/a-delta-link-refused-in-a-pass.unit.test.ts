// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DELTA LINK MICROSOFT REFUSED, AND WHAT THE PASS CONCLUDES (2026-12-23).
 *
 * `a-delta-link-graph-no-longer-takes` holds the sources: a refused link is
 * dropped and the collection read from the beginning in the same pass. A
 * whole listing beside a ledger full of copies is also where a wrong
 * conclusion would come from, so this holds the pass, over the real contacts,
 * mail and files sources and the real loop:
 *
 *  - what came since the last pass is copied, and nothing is copied twice;
 *  - what is gone from the listing is NOT taken as deleted, on that pass or on
 *    any after it, however often it stays away. It was deleted while the link
 *    was dead, no answer names it any more, and the copy stays. Files alone are
 *    read whole on every pass (0058 T16), and there a file that stays away is
 *    told in the end, as what it is: not seen any more, which nothing acts on;
 *  - the next deletion Microsoft does report is reported, from the new link.
 *
 * Until that day the pass asked with the refused link on every pass, and the
 * collection was never read again.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  DELETION_CONFIRMATIONS,
  log,
  type ContactTargetWriter,
  type DiscoveryDomain,
  type FileTargetWriter,
  type ItemDeletion,
  type TokenProvider,
  type UpsertResult,
  ownCursorKey,
} from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta, tokenGone } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphContactsSource } from '../../connectors/src/graph-contacts-source.ts';
import { GraphDriveSource } from '../../connectors/src/graph-drive-source.ts';
import { GraphMailSource } from '../../connectors/src/graph-mail-source.ts';
import { runContactSync, runFileSync } from './dav-sync.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';

const TENANT = asTenantId('0a420000-e29b-41d4-a716-446655440011');
const MAPPING = asMappingId('0a420000-e29b-41d4-a716-446655440012');

const tokens = {
  getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }),
} as unknown as TokenProvider;

interface PassResult {
  readonly created: number;
  readonly failed?: number;
  readonly deletions?: ReadonlyArray<ItemDeletion>;
}

/** What each data type's pass needs, and nothing the three would share by accident. */
interface Kind {
  readonly domain: DiscoveryDomain;
  /** The collection its delta reads, under `/me`, and what the pass keeps its cursor by. */
  readonly path: string;
  readonly cursorKey: string;
  readonly refusal: () => ReturnType<typeof tokenGone>;
  readonly prepare: (graph: FakeGraphDelta) => void;
  readonly put: (graph: FakeGraphDelta, id: string) => void;
  /** Every pass reads all of it, so what stays away can be counted. */
  readonly wholeEachTime?: true;
  readonly pass: (graph: FakeGraphDelta, ledger: MemoryLedger, cursors: MemoryCursorStore) => Promise<PassResult>;
}

const answer = (body: string) => ({ status: 200, body, bodyBytes: new TextEncoder().encode(body), headers: {} });
const BEFORE_CUTOVER = { sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
const created = (at: string): Promise<UpsertResult> => Promise.resolve({ targetId: at, created: true });

const KINDS: ReadonlyArray<Kind> = [
  {
    domain: 'contact',
    path: '/contacts',
    cursorKey: '/contacts',
    refusal: () => tokenGone('/contacts'),
    prepare: (graph) => {
      graph.collection('/contacts');
      graph.routes.set(`${FAKE_GRAPH_BASE}/contactFolders`, answer('{"value":[]}'));
    },
    put: (graph, id) => graph.put('/contacts', { id, displayName: id, changeKey: `${id}-1` }),
    pass: (graph, ledger, cursors) =>
      runContactSync({
        tenantId: TENANT,
        mappingId: MAPPING,
        source: new GraphContactsSource(tokens, 'tenant', undefined, { httpClient: graph.client }),
        target: {
          ensureContactFolder: async () => 'book',
          upsertContact: (_book: string, raw: { item: { uid: string } }) => created(raw.item.uid),
        } as unknown as ContactTargetWriter,
        ledger,
        cursors,
        ...BEFORE_CUTOVER,
      }),
  },
  {
    domain: 'email',
    path: '/mailFolders/inbox-id/messages',
    cursorKey: 'Inbox',
    refusal: () => tokenGone('/mailFolders/inbox-id/messages'),
    prepare: (graph) => {
      graph.collection('/mailFolders/inbox-id/messages');
      graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, answer('{"value":[{"id":"inbox-id","displayName":"Inbox"}]}'));
    },
    put: (graph, id) => {
      const messageId = `<${id}@example.org>`;
      graph.put('/mailFolders/inbox-id/messages', {
        id,
        internetMessageId: messageId,
        receivedDateTime: '2026-12-01T09:00:00Z',
        isRead: true,
      });
      graph.routes.set(
        `${FAKE_GRAPH_BASE}/messages/${id}/$value`,
        answer(`Message-ID: ${messageId}\r\nSubject: ${id}\r\n\r\nHello.\r\n`),
      );
    },
    pass: (graph, ledger, cursors) =>
      runShadowPass({
        tenantId: TENANT,
        mappingId: MAPPING,
        source: new GraphMailSource(tokens, 'tenant', undefined, { httpClient: graph.client }),
        target: new MemoryTarget(),
        ledger,
        cursors,
        ...BEFORE_CUTOVER,
      }),
  },
  {
    domain: 'file',
    path: '/drive/root',
    cursorKey: '/',
    wholeEachTime: true,
    refusal: () => tokenGone('/drive/root', 'resyncRequired'),
    prepare: (graph) => {
      graph.collection('/drive/root', 'drive');
      graph.put('/drive/root', { id: 'root', name: 'root', root: {}, folder: {} });
    },
    put: (graph, id) => {
      graph.put('/drive/root', { id, name: `${id}.txt`, size: 3, cTag: `${id}-1`, file: {}, parentReference: { id: 'root' } });
      graph.routes.set(`${FAKE_GRAPH_BASE}/drive/items/${id}/content`, answer(id));
    },
    pass: (graph, ledger, cursors) => {
      vi.stubGlobal('fetch', graph.fetch);
      return runFileSync({
        tenantId: TENANT,
        mappingId: MAPPING,
        source: new GraphDriveSource({ tenantId: 'tenant', tokenProvider: tokens }),
        target: {
          ensureDirectory: async () => 'dir',
          upsertFile: (_dir: string, raw: { item: { path: string } }) => created(raw.item.path),
        } as unknown as FileTargetWriter,
        ledger,
        cursors,
        ...BEFORE_CUTOVER,
      });
    },
  },
];

beforeEach(() => {
  vi.spyOn(log, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(KINDS)('a refused delta link, in a pass over $domain', (kind) => {
  it('copies what came since, takes no absence for a deletion, and reports the next real one', async () => {
    const graph = new FakeGraphDelta();
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    const pass = () => kind.pass(graph, ledger, cursors);
    const queue = () => ledger.listDeletions(TENANT, MAPPING, kind.domain);
    kind.prepare(graph);
    for (const id of ['one', 'two', 'three']) kind.put(graph, id);
    expect((await pass()).created).toBe(3);

    // While Microsoft no longer takes the link: one deleted, one made.
    const dead = graph.tokenOf(kind.path);
    graph.remove(kind.path, 'one');
    kind.put(graph, 'four');
    graph.refused.set(dead, kind.refusal());

    const restarted = await pass();

    expect(restarted.created, 'what came since the last pass, and nothing twice').toBe(1);
    expect(restarted.failed ?? 0).toBe(0);
    expect(restarted.deletions ?? [], 'an absence was taken for a deletion').toEqual([]);

    // However many passes it stays away for, and with more than any count needs.
    graph.asked.length = 0;
    for (let i = 0; i <= DELETION_CONFIRMATIONS + 1; i += 1) {
      const quiet = await pass();
      expect(quiet.created).toBe(0);
      if (!kind.wholeEachTime) expect(quiet.deletions ?? []).toEqual([]);
    }
    // Where every pass reads all of it, a file not seen any more is told as that, and no more than that.
    const told = kind.wholeEachTime ? ['inferred'] : [];
    expect((await queue()).map((d) => d.evidence), 'an absence was taken for a deletion').toEqual(told);
    expect(graph.asked.filter((url) => url.endsWith(`=${dead}`)), 'the refused link was asked with again').toEqual([]);

    graph.remove(kind.path, 'two');
    const after = await pass();

    expect((after.deletions ?? []).map((d) => d.evidence).sort()).toEqual([...told, 'reported']);
    expect(await queue()).toHaveLength(told.length + 1);
  });

  it('refused with the collection itself, keeps the link, and the pass after it answers again goes on', async () => {
    const graph = new FakeGraphDelta();
    const ledger = new MemoryLedger();
    const cursors = new MemoryCursorStore();
    const stored = async () => (await cursors.get(TENANT, MAPPING, ownCursorKey(kind.domain, kind.cursorKey)))?.value;
    kind.prepare(graph);
    kind.put(graph, 'one');
    await kind.pass(graph, ledger, cursors);
    const link = await stored();
    expect(link).toContain(graph.tokenOf(kind.path));
    const delta = `${FAKE_GRAPH_BASE}${kind.path}/delta`;
    graph.routes.set(delta, kind.refusal());

    await expect(kind.pass(graph, ledger, cursors)).rejects.toThrow(/410 - /);

    expect(await stored(), 'the link was dropped with nothing read in its place').toBe(link);
    expect(await ledger.listDeletions(TENANT, MAPPING, kind.domain)).toEqual([]);

    graph.routes.delete(delta);
    kind.put(graph, 'two');
    expect((await kind.pass(graph, ledger, cursors)).created).toBe(1);
  });
});
