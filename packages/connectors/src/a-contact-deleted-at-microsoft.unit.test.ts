// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CONTACT DELETED AT MICROSOFT IS A REMOVAL, NOT A CARD (2026-12-23).
 *
 * Graph's delta names a deleted contact by its id and an `@removed` object,
 * and nothing else (https://learn.microsoft.com/en-us/graph/delta-query-overview,
 * *Resource representation in the delta query response*). The contacts source
 * never read `@removed`: it built a card from that entry, with the id as its
 * UID and *Unknown* as its name. So the deletion was never reported, and a
 * contact made and deleted between two passes was listed as one to copy.
 *
 * Here the source alone, over a Graph that answers by address: a removed entry
 * is in `removed` and never in `items`, by the source reference a copied
 * contact's row records. What a pass does with it is
 * `a-contact-deleted-at-microsoft-is-reported` in `@openmig/core`.
 */

import { describe, expect, it } from 'vitest';
import type { TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from './__testing__/graph-delta-fake.ts';
import { GraphContactsSource } from './graph-contacts-source.ts';
import type { HttpClient } from './dav-http.types.ts';

const tokens = {
  getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }),
} as unknown as TokenProvider;

const sourceOver = (client: HttpClient) => new GraphContactsSource(tokens, 'tenant', undefined, { httpClient: client });

const DEFAULT = { path: '/contacts', name: 'Contacts' };
const FRIENDS = { path: '/contactFolders/friends', name: 'Friends' };

function world() {
  const graph = new FakeGraphDelta();
  graph.collection('/contacts');
  graph.collection('/contactFolders/friends/contacts');
  graph.put('/contacts', { id: 'ada', displayName: 'Ada Example', changeKey: 'a1' });
  graph.put('/contacts', { id: 'grace', displayName: 'Grace Example', changeKey: 'g1' });
  graph.put('/contactFolders/friends/contacts', { id: 'joan', displayName: 'Joan Example', changeKey: 'j1' });
  return { graph, source: sourceOver(graph.client) };
}

describe('a contact deleted at Microsoft', () => {
  it.each([
    ['the default folder', DEFAULT, 'ada', '/contacts/ada'],
    ['a folder a person made', FRIENDS, 'joan', '/contactFolders/friends/contacts/joan'],
  ])('in %s is reported by the reference its copy was recorded under, and is no card', async (_what, folder, id, ref) => {
    const { graph, source } = world();
    const first = await source.listSince(folder);
    expect(first.items.find((i) => i.item.uid === id)?.item.sourcePath).toBe(ref);
    expect(first.removed).toBeUndefined();
    graph.remove(folder.path === '/contacts' ? '/contacts' : `${folder.path}/contacts`, id);

    const second = await source.listSince(folder, first.nextCursor);

    expect(second.items.map((i) => i.item.name), 'a deleted contact was listed as a card').toEqual([]);
    expect(second.removed).toEqual([ref]);
    expect(second.unreadable, 'a deletion is not a card that could not be read').toBeUndefined();
  });

  it('is reported whatever reason Graph gives, beside the contacts that changed', async () => {
    const { graph, source } = world();
    const first = await source.listSince(DEFAULT);
    // `changed`: "the item was deleted and can be restored from deletedItems".
    graph.remove('/contacts', 'ada', 'changed');
    graph.put('/contacts', { id: 'grace', displayName: 'Grace Example-Hopper', changeKey: 'g2' });

    const second = await source.listSince(DEFAULT, first.nextCursor);

    expect(second.items.map((i) => i.item.name)).toEqual(['Grace Example-Hopper']);
    expect(second.removed).toEqual(['/contacts/ada']);
  });

  it('made and deleted between two passes is no card to copy', async () => {
    const { graph, source } = world();
    const first = await source.listSince(DEFAULT);
    graph.put('/contacts', { id: 'sam', displayName: 'Sam Example' });
    graph.remove('/contacts', 'sam');

    const second = await source.listSince(DEFAULT, first.nextCursor);

    expect(second.items).toEqual([]);
    expect(second.removed).toEqual(['/contacts/sam']);
  });

  it('is no card in a first listing either, which Microsoft says can name one', async () => {
    const { graph, source } = world();
    graph.rememberRemoval('/contacts', 'long-gone');

    const first = await source.listSince(DEFAULT);

    expect(first.items.map((i) => i.item.name)).toEqual(['Ada Example', 'Grace Example']);
    expect(first.removed).toEqual(['/contacts/long-gone']);
  });

  it('listed on one page and removed on a later one is removed, and the other way about it is a card', async () => {
    // "A single entity can be contained multiple times in the response": a
    // contact deleted, or put back, while a long reading is still paged through.
    const next = `${FAKE_GRAPH_BASE}/contacts/delta?$skiptoken=2`;
    const page = (body: unknown) => ({ status: 200, body: JSON.stringify(body), headers: {} });
    const client: HttpClient = {
      request: ({ url }) =>
        Promise.resolve(
          url === next
            ? page({
                value: [
                  { id: 'ada', '@removed': { reason: 'deleted' } },
                  { id: 'grace', displayName: 'Grace Example' },
                ],
                '@odata.deltaLink': `${FAKE_GRAPH_BASE}/contacts/delta?$deltatoken=1`,
              })
            : page({
                value: [
                  { id: 'ada', displayName: 'Ada Example' },
                  { id: 'grace', '@removed': { reason: 'changed' } },
                ],
                '@odata.nextLink': next,
              }),
        ),
    };

    const read = await sourceOver(client).listSince(DEFAULT);

    expect(read.items.map((i) => i.item.name)).toEqual(['Grace Example']);
    expect(read.removed).toEqual(['/contacts/ada']);
  });

  it('without an id reports nothing and is still no card', async () => {
    const client: HttpClient = {
      request: () =>
        Promise.resolve({
          status: 200,
          body: JSON.stringify({
            value: [{ '@removed': { reason: 'deleted' } }],
            '@odata.deltaLink': `${FAKE_GRAPH_BASE}/contacts/delta?$deltatoken=1`,
          }),
          headers: {},
        }),
    };

    const read = await sourceOver(client).listSince(DEFAULT);

    expect(read.items).toEqual([]);
    expect(read.removed).toBeUndefined();
  });
});
