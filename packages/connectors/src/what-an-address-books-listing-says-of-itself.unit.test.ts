// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THE LISTING OF AN ADDRESS BOOK SAYS OF ITSELF WHEN IT STARTS AT A CURSOR (0092 T22, 2026-12-31).
 *
 * As that of a calendar (`what-a-calendars-listing-says-of-itself`): it names what changed since, and in
 * `removed` all that left, or it is of the whole address book and says so with `startedOver`. A contact in
 * two books is told from one that was put in another by it.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactFolder, ContactSource, SyncCursor, TokenProvider } from '@openmig/shared';
import { FakeGraphDelta, tokenGone } from './__testing__/graph-delta-fake.ts';
import { CarddavSource } from './carddav-source.ts';
import type { HttpResponse } from './dav-http.types.ts';
import { GraphContactsSource } from './graph-contacts-source.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

const listed = async (source: ContactSource, folder: ContactFolder, cursor?: SyncCursor) => {
  const { items, removed, startedOver, nextCursor } = await source.listSince(folder, cursor);
  return { uids: items.map(({ item }) => item.uid).sort(), removed: removed ?? [], startedOver, nextCursor };
};

describe('an address book over CardDAV', () => {
  const BOOK: ContactFolder = { path: '/books/noor/contacts/', name: 'Contacts' };
  const at = (uid: string) => `${BOOK.path}${uid}.vcf`;
  const card = (uid: string) =>
    `<d:response><d:href>${at(uid)}</d:href><d:propstat><d:prop><d:getetag>"1"</d:getetag><card:address-data>BEGIN:VCARD\r\nVERSION:3.0\r\nUID:${uid}\r\nFN:${uid}\r\nEND:VCARD\r\n</card:address-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  const status = (href: string, line: string) => `<d:response><d:href>${href}</d:href><d:status>HTTP/1.1 ${line}</d:status></d:response>`;
  const answer = (parts: ReadonlyArray<string>, token?: string): HttpResponse => ({
    status: 207,
    headers: {},
    body: `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav">${parts.join('')}${token ? `<d:sync-token>${token}</d:sync-token>` : ''}</d:multistatus>`,
  });

  /** A server that answers `sync-collection` by the token it is sent, and a query with all it holds. */
  const book = (bySync: (token: string) => HttpResponse, whole: ReadonlyArray<string>) => {
    const source = new CarddavSource(
      { url: 'https://dav.example.org', username: 'noor', password: 'app-password' },
      {
        httpClient: {
          request: ({ body }) =>
            Promise.resolve(
              String(body).includes('sync-collection') ? bySync(/<D:sync-token>([^<]*)</.exec(String(body))?.[1] ?? '') : answer(whole.map(card)),
            ),
        },
      },
    );
    (source as unknown as { addressBookHomeSet: string }).addressBookHomeSet = '/books/noor/';
    return source;
  };
  const refused: HttpResponse = { status: 403, headers: {}, body: '<d:error xmlns:d="DAV:"><d:valid-sync-token/></d:error>' };

  it('names what changed and what left since its token, and does not call that the whole', async () => {
    const source = book((token) => (token === '' ? answer(['a', 'b', 'c'].map(card), 't1') : answer([card('a'), status(at('b'), '404 Not Found')], 't2')), []);
    const first = await listed(source, BOOK);
    expect(first).toMatchObject({ uids: ['a', 'b', 'c'], startedOver: undefined });
    expect(await listed(source, BOOK, first.nextCursor)).toMatchObject({ uids: ['a'], removed: [at('b')], startedOver: undefined });
  });

  it('is whole again after a token that the server refused, and says so', async () => {
    const source = book((token) => (token === '' ? answer(['a', 'b', 'c'].map(card), 't1') : refused), ['a', 'c']);
    const first = await listed(source, BOOK);
    expect(await listed(source, BOOK, first.nextCursor)).toMatchObject({ uids: ['a', 'c'], startedOver: true });
  });

  it('is whole every time at a server that knows no sync-collection, and says so', async () => {
    const source = book(() => ({ status: 415, headers: {}, body: '' }), ['a', 'c']);
    const first = await listed(source, BOOK);
    expect(first).toMatchObject({ uids: ['a', 'c'], startedOver: undefined });
    expect(await listed(source, BOOK, first.nextCursor)).toMatchObject({ uids: ['a', 'c'], removed: [], startedOver: true });
  });

  it('is whole where cards came without their data, with what left all the same', async () => {
    const source = book(
      (token) => (token === '' ? answer(['a', 'b', 'c'].map(card), 't1') : answer([status(at('a'), '200 OK'), status(at('b'), '404 Not Found')], 't2')),
      ['a', 'c'],
    );
    const first = await listed(source, BOOK);
    expect(await listed(source, BOOK, first.nextCursor)).toMatchObject({ uids: ['a', 'c'], removed: [at('b')], startedOver: true });
  });

  it('is not whole where the server gave a part of it: the rest follows from its token', async () => {
    const source = book((token) => (token === '' ? answer([card('a'), status(BOOK.path, '507 Insufficient Storage')], 't1') : answer([card('b')], 't2')), []);
    // What was stored holds no token, so none is sent.
    expect(await listed(source, BOOK, { value: '' })).toMatchObject({ uids: ['a'], startedOver: undefined });
  });
});

it('contacts at Microsoft are named by what changed, and whole again once their link is refused', async () => {
  const token = { accessToken: 't', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 };
  const tokens = { getToken: async () => token, refresh: async () => token } as unknown as TokenProvider;
  const graph = new FakeGraphDelta();
  graph.collection('/contacts');
  for (const id of ['a', 'b', 'c']) graph.put('/contacts', { id, displayName: id, changeKey: `${id}1` });
  const source = new GraphContactsSource(tokens, 'tenant', undefined, { httpClient: graph.client });
  const folder = { path: '/contacts', name: 'Contacts' };
  const first = await listed(source, folder);
  expect(first).toMatchObject({ uids: ['a', 'b', 'c'], startedOver: undefined });
  graph.remove('/contacts', 'b');
  const second = await listed(source, folder, first.nextCursor);
  expect(second).toMatchObject({ uids: [], removed: ['/contacts/b'], startedOver: undefined });
  graph.refused.set(graph.tokenOf('/contacts'), tokenGone('/contacts'));
  expect(await listed(source, folder, second.nextCursor)).toMatchObject({ uids: ['a', 'c'], startedOver: true });
});
