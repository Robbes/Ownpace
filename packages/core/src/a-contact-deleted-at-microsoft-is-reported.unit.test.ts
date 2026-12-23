// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CONTACT DELETED AT MICROSOFT, THROUGH A WHOLE PASS (2026-12-23).
 *
 * `a-contact-deleted-at-microsoft` holds the source: an `@removed` entry is a
 * removal and never a card. This holds what a pass does with it, over the real
 * `GraphContactsSource`, the real `runContactSync` and the real CardDAV writer,
 * with a Graph and an address book that keep what they hold:
 *
 *  - the deletion reaches *Deleted on the old system* as `reported`, by the
 *    source reference the copy's own row carries;
 *  - nothing is written to the destination and nothing is removed from it: the
 *    copy stays until a person decides;
 *  - a contact made and deleted between two passes is never created there;
 *  - with confirmed address changes the copy is not written over either, which
 *    is where the empty card once replaced the person's own;
 *  - a deletion waits, with the cursor, while another folder cannot be read.
 *
 * Addresses are `example.org` only.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addressKey,
  asMappingId,
  asTenantId,
  contactNaturalKeyHash,
  log,
  prepareAddressTable,
  type TokenProvider,
} from '@openmig/shared';
import { CardDAVTargetWriter, type HttpClient as TargetHttpClient } from '@openmig/engines/carddav-target-writer';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphContactsSource } from '../../connectors/src/graph-contacts-source.ts';
import { runContactSync, type AddressChangesForPass } from './dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0a420000-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0a420000-e29b-41d4-a716-446655440002');
const DAV = 'https://cloud.example.org/remote.php/dav';

const tokens = {
  getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }),
} as unknown as TokenProvider;

afterEach(() => {
  vi.restoreAllMocks();
});

/** An address book server that keeps its cards, and honours the two preconditions the writer sends. */
class AddressBooks {
  readonly cards = new Map<string, { body: string; etag: string }>();
  readonly writes: string[] = [];
  private version = 0;

  readonly client: TargetHttpClient = {
    request: ({ method, url, headers, body }) => Promise.resolve(this.answer(method, new URL(url).pathname, headers, body)),
  };

  /** The card for `uid`, whichever book it is in. */
  card(uid: string): string | undefined {
    return [...this.cards].find(([path]) => path.endsWith(`/${uid}.vcf`))?.[1].body;
  }

  private answer(
    method: string,
    path: string,
    headers: Record<string, string> | undefined,
    body: unknown,
  ): { status: number; body: string; headers: Record<string, string> } {
    const held = this.cards.get(path);
    if (method === 'PUT' || method === 'DELETE') {
      if (headers?.['If-None-Match'] === '*' && held) return { status: 412, body: '', headers: {} };
      const wanted = headers?.['If-Match'];
      if (wanted !== undefined && wanted !== held?.etag) return { status: 412, body: '', headers: {} };
      this.writes.push(`${method} ${path.split('/').at(-1)!}`);
      if (method === 'DELETE') {
        this.cards.delete(path);
        return { status: 204, body: '', headers: {} };
      }
      const etag = `"v${(this.version += 1)}"`;
      this.cards.set(path, { body: String(body), etag });
      return { status: held ? 204 : 201, body: '', headers: { etag } };
    }
    if (method === 'HEAD') return { status: held ? 200 : 404, body: '', headers: held ? { etag: held.etag } : {} };
    const listed = method === 'REPORT' ? [...this.cards].filter(([at]) => at.startsWith(path)) : [];
    return {
      status: 207,
      body:
        '<d:multistatus xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav">' +
        listed
          .map(
            ([at, { body: card }]) =>
              `<d:response><d:href>${at}</d:href><d:propstat><d:prop><card:address-data>${card}</card:address-data>` +
              '</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>',
          )
          .join('') +
        '</d:multistatus>',
      headers: {},
    };
  }
}

function world() {
  const graph = new FakeGraphDelta();
  graph.collection('/contacts');
  graph.collection('/contactFolders/friends/contacts');
  graph.routes.set(`${FAKE_GRAPH_BASE}/contactFolders`, {
    status: 200,
    body: JSON.stringify({ value: [{ id: 'friends', name: 'Friends' }] }),
    headers: {},
  });
  graph.put('/contacts', {
    id: 'ada',
    displayName: 'Ada Example',
    emailAddresses: [{ address: 'ada@old.example.org' }],
    changeKey: 'a1',
  });
  graph.put('/contacts', { id: 'grace', displayName: 'Grace Example', changeKey: 'g1' });
  graph.put('/contactFolders/friends/contacts', { id: 'joan', displayName: 'Joan Example', changeKey: 'j1' });

  const books = new AddressBooks();
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const pass = (addressChanges?: AddressChangesForPass) =>
    runContactSync({
      tenantId: TENANT,
      mappingId: MAPPING,
      source: new GraphContactsSource(tokens, 'tenant', undefined, { httpClient: graph.client }),
      target: new CardDAVTargetWriter(
        { url: DAV, username: 'ana', password: 'app-password' },
        { ledger, tenantId: TENANT, mappingId: MAPPING, httpClient: books.client },
      ),
      ledger,
      cursors,
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      ...(addressChanges ? { addressChanges } : {}),
    });
  const row = (id: string) => ledger.find(TENANT, MAPPING, 'contact', contactNaturalKeyHash(id));
  const queue = async () =>
    (await ledger.listDeletions(TENANT, MAPPING, 'contact')).map((d) => [d.naturalKeyHash, d.evidence, d.confirmed]);
  const cursorOf = async (path: string) => (await cursors.get(TENANT, MAPPING, path))?.value;
  return { graph, books, ledger, pass, row, queue, cursorOf };
}

const key = (id: string) => contactNaturalKeyHash(id);

describe('a contact deleted at Microsoft', () => {
  it.each([
    ['the default folder', '/contacts', 'ada'],
    ['a folder a person made', '/contactFolders/friends/contacts', 'joan'],
  ])('in %s reaches the deletions queue as reported, and the destination is left alone', async (_what, path, id) => {
    const w = world();
    const first = await w.pass();
    expect(first.created).toBe(3);
    const copied = await w.row(id);
    expect(copied?.sourceRef, 'the reference a removal names').toBe(`${path}/${id}`);
    const before = new Map(w.books.cards);
    w.books.writes.length = 0;
    w.graph.remove(path, id);

    const second = await w.pass();

    expect(second.deletions.map((d) => [d.naturalKeyHash, d.evidence])).toEqual([[key(id), 'reported']]);
    expect(await w.queue()).toEqual([[key(id), 'reported', true]]);
    expect(w.books.writes, 'a pass wrote or removed what nobody applied').toEqual([]);
    expect(w.books.cards).toEqual(before);
    expect((await w.row(id))?.targetId).toBe(copied?.targetId);
    expect((await w.row(id))?.status, 'the row says more than a deletion at the source').toBe(copied?.status);
    expect(second.failed).toBe(0);
  });

  it('is said once: the pass after reads on, and the queue still holds the one entry', async () => {
    const w = world();
    await w.pass();
    w.graph.remove('/contacts', 'ada');
    await w.pass();

    const third = await w.pass();

    expect(third.deletions).toEqual([]);
    expect(await w.queue()).toEqual([[key('ada'), 'reported', true]]);
  });

  it('made and deleted between two passes is never created at the destination, nor queued', async () => {
    const w = world();
    await w.pass();
    w.books.writes.length = 0;
    w.graph.put('/contacts', { id: 'sam', displayName: 'Sam Example' });
    w.graph.remove('/contacts', 'sam');

    const second = await w.pass();

    expect(second.created, 'a deleted contact was copied').toBe(0);
    expect(w.books.writes).toEqual([]);
    expect(await w.row('sam')).toBeUndefined();
    expect(await w.queue()).toEqual([]);
  });

  it('is not written over while its address is being changed', async () => {
    const oldAddress = 'ada@old.example.org';
    const changes: AddressChangesForPass = {
      table: prepareAddressTable([{ oldKey: addressKey(oldAddress), oldAddress, newAddress: 'ada@example.org' }]),
      ownKeys: [],
    };
    const w = world();
    await w.pass(changes);
    const copy = w.books.card('ada');
    expect(copy).toContain('ada@example.org');
    w.books.writes.length = 0;
    w.graph.remove('/contacts', 'ada');

    const second = await w.pass(changes);

    expect(w.books.card('ada'), "the person's copy was replaced").toBe(copy);
    expect(w.books.writes).toEqual([]);
    expect(second.deletions.map((d) => [d.naturalKeyHash, d.evidence])).toEqual([[key('ada'), 'reported']]);
  });

  it('waits with its cursor while another folder cannot be read, and the next pass reports it', async () => {
    const w = world();
    await w.pass();
    const before = await w.cursorOf('/contacts');
    w.graph.remove('/contacts', 'ada');
    vi.spyOn(log, 'warn').mockImplementation(() => {});
    const friends = `${FAKE_GRAPH_BASE}/contactFolders/friends/contacts/delta`;
    w.graph.routes.set(friends, { status: 500, body: '{"error":{"code":"ErrorInternalServerError"}}', headers: {} });

    const during = await w.pass();

    expect(during.deletions).toEqual([]);
    expect(await w.queue()).toEqual([]);
    expect(await w.cursorOf('/contacts'), 'the cursor moved past a deletion nobody recorded').toBe(before);

    w.graph.routes.delete(friends);
    const after = await w.pass();

    expect(after.deletions.map((d) => [d.naturalKeyHash, d.evidence])).toEqual([[key('ada'), 'reported']]);
    expect(await w.cursorOf('/contacts')).not.toBe(before);
  });
});
