// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DELTA LINK GRAPH NO LONGER TAKES (2026-12-23).
 *
 * The contacts, mail and files sources store the link a reading ended on, and
 * start the next one from it. Microsoft can refuse it at any time: a 410, or
 * *"a 40X-series error with error codes such as syncStateNotFound"*
 * (https://learn.microsoft.com/en-us/graph/delta-query-overview). Each source
 * threw on that as on any refusal and the link stayed stored, so every later
 * pass asked with the same dead link and the collection was never read again.
 *
 * Here, for each source that keeps such a link, over a Graph that answers by
 * address:
 *
 *  - a refused link is dropped and the collection read from the beginning, in
 *    the same pass and once, and the pass after goes on from the new link;
 *  - an answer about something else (a permission, an outage) still throws and
 *    keeps the link;
 *  - what the whole reading does not list is not said to be removed;
 *  - a whole reading that saw nothing claims nothing, so the next pass reads
 *    from the beginning too.
 *
 * What a pass concludes from it is `a-delta-link-refused-in-a-pass` in
 * `@openmig/core`.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { log, type SyncCursor, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta, graphErrorAnswer, tokenGone } from './__testing__/graph-delta-fake.ts';
import type { HttpResponse } from './dav-http.types.ts';
import { GraphContactsSource } from './graph-contacts-source.ts';
import { GraphDriveSource } from './graph-drive-source.ts';
import { GraphMailSource } from './graph-mail-source.ts';

const tokens = {
  getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }),
} as unknown as TokenProvider;

interface Listed {
  readonly ids: ReadonlyArray<string>;
  readonly removed: ReadonlyArray<string> | undefined;
  readonly nextCursor: SyncCursor;
}

interface Face {
  readonly source: string;
  /** The collection its delta reads, under `/me`. */
  readonly path: string;
  readonly prepare: (graph: FakeGraphDelta) => void;
  readonly entry: (id: string) => Readonly<Record<string, unknown>> & { readonly id: string };
  /**
   * Its pass reads the collection whole each time, and the link says one thing more: what was deleted
   * since (0058 T16). So no listing claims more than it saw, and a refused link loses that alone.
   */
  readonly wholeEachTime?: true;
  /** One pass's listing of that collection, by a source built for the pass. */
  readonly list: (graph: FakeGraphDelta, cursor?: SyncCursor) => Promise<Listed>;
}

const FACES: ReadonlyArray<Face> = [
  {
    source: 'graph-contacts-source.ts',
    path: '/contacts',
    prepare: (graph) => graph.collection('/contacts'),
    entry: (id) => ({ id, displayName: id }),
    list: async (graph, cursor) => {
      const source = new GraphContactsSource(tokens, 'tenant', undefined, { httpClient: graph.client });
      const { items, removed, nextCursor } = await source.listSince({ path: '/contacts', name: 'Contacts' }, cursor);
      return { ids: items.map((i) => i.item.uid), removed, nextCursor };
    },
  },
  {
    source: 'graph-mail-source.ts',
    path: '/mailFolders/inbox-id/messages',
    prepare: (graph) => {
      graph.collection('/mailFolders/inbox-id/messages');
      graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, {
        status: 200,
        body: JSON.stringify({ value: [{ id: 'inbox-id', displayName: 'Inbox' }] }),
        headers: {},
      });
    },
    entry: (id) => ({ id, internetMessageId: `<${id}@example.org>`, receivedDateTime: '2026-12-01T09:00:00Z', isRead: true }),
    list: async (graph, cursor) => {
      const source = new GraphMailSource(tokens, 'tenant', undefined, { httpClient: graph.client });
      const { items, removed, nextCursor } = await source.listSince(
        { path: 'Inbox', name: 'Inbox', specialUse: 'inbox' },
        cursor,
      );
      return { ids: items.map((i) => i.sourceRef), removed, nextCursor };
    },
  },
  {
    source: 'graph-drive-source.ts',
    path: '/drive/root',
    wholeEachTime: true,
    prepare: (graph) => {
      graph.collection('/drive/root', 'drive');
      graph.put('/drive/root', { id: 'root', name: 'root', root: {}, folder: {} });
    },
    entry: (id) => ({ id, name: `${id}.txt`, file: {}, parentReference: { id: 'root' } }),
    list: async (graph, cursor) => {
      vi.stubGlobal('fetch', graph.fetch);
      const source = new GraphDriveSource({ tenantId: 'tenant', tokenProvider: tokens });
      await source.listFolders();
      const { items, removed, nextCursor } = await source.listSince({ path: '' }, cursor);
      return { ids: items.map((i) => i.item.sourceRef!), removed, nextCursor };
    },
  },
];

/** What Microsoft documents a link can be refused with, and the shapes "such as" leaves open. */
const REFUSALS: ReadonlyArray<readonly [string, (path: string) => HttpResponse]> = [
  ['410 syncStateNotFound', (path) => tokenGone(path)],
  ['410 resyncRequired', (path) => tokenGone(path, 'resyncRequired')],
  ['410 resyncChangesApplyDifferences', (path) => tokenGone(path, 'resyncChangesApplyDifferences')],
  ['410 resyncChangesUploadDifferences', (path) => tokenGone(path, 'resyncChangesUploadDifferences')],
  ['410 with no body', () => ({ status: 410, body: '', headers: {} })],
  ['400 syncStateNotFound', () => graphErrorAnswer(400, 'syncStateNotFound', 'The sync state is not found.')],
  ['400 with a code no page names', () => graphErrorAnswer(400, 'BadRequest', 'The token is expired.')],
  ['404: what the link names is gone', () => graphErrorAnswer(404, 'ErrorItemNotFound', 'The object was not found.')],
  [
    '409 with the code one level in',
    () => graphErrorAnswer(409, 'generalException', 'General exception.', { inner: 'resyncRequired' }),
  ],
];

/** Refusals that say nothing about the link: it stays, and the next pass asks with it again. */
const OTHER_REFUSALS: ReadonlyArray<readonly [string, HttpResponse]> = [
  ['401', graphErrorAnswer(401, 'InvalidAuthenticationToken', 'Access token has expired.')],
  ['403', graphErrorAnswer(403, 'ErrorAccessDenied', 'Access is denied.')],
  ['500', graphErrorAnswer(500, 'ErrorInternalServerError', 'An internal server error occurred.')],
];

let warnings: string[];

beforeEach(() => {
  warnings = [];
  vi.spyOn(log, 'warn').mockImplementation((...args: unknown[]) => void warnings.push(args.map(String).join(' ')));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function copiedOnce(face: Face) {
  const graph = new FakeGraphDelta();
  face.prepare(graph);
  graph.put(face.path, face.entry('one'));
  graph.put(face.path, face.entry('two'));
  const first = await face.list(graph);
  expect(first.ids).toEqual(['one', 'two']);
  const dead = graph.tokenOf(face.path);
  return { graph, first, dead };
}

const tokensAsked = (graph: FakeGraphDelta, face: Face) =>
  graph.askedOf(face.path).map((url) => new URL(url).searchParams.get('$deltatoken') ?? 'none');

describe.each(FACES)('a delta link Graph no longer takes, in $source', (face) => {
  it.each(REFUSALS)('%s: the collection is read from the beginning, and the pass after goes on from there', async (_what, refusal) => {
    const { graph, first, dead } = await copiedOnce(face);
    graph.remove(face.path, 'one');
    graph.put(face.path, face.entry('three'));
    graph.refused.set(dead, refusal(face.path));

    const second = await face.list(graph, first.nextCursor);

    expect(second.ids, 'not everything the collection holds now').toEqual(['two', 'three']);
    expect(second.removed, 'what a whole reading does not list is not a removal').toBeUndefined();

    graph.asked.length = 0;
    graph.put(face.path, face.entry('four'));
    const third = await face.list(graph, second.nextCursor);

    expect(third.ids, 'not read on from the new link').toEqual(face.wholeEachTime ? ['two', 'three', 'four'] : ['four']);
    expect(tokensAsked(graph, face), 'the dead link was asked with again').not.toContain(dead);

    graph.remove(face.path, 'two');
    expect((await face.list(graph, third.nextCursor)).removed, 'and the next deletion is named by it').toEqual([expect.stringMatching(/two$/)]);
  });

  it('asks with the dead link once, and says so in one line that names no folder, address or token', async () => {
    const { graph, first, dead } = await copiedOnce(face);
    graph.refused.set(dead, tokenGone(face.path));
    graph.asked.length = 0;

    await face.list(graph, first.nextCursor);

    expect(tokensAsked(graph, face).filter((token) => token === dead)).toHaveLength(1);
    expect(tokensAsked(graph, face).filter((token) => token === 'none'), 'read from the beginning more than once').toHaveLength(1);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/410 syncStateNotFound/);
    expect(warnings[0]).not.toMatch(/Inbox|https?:|deltatoken/i);
    expect(warnings[0]).not.toContain(dead);
  });

  it.each(OTHER_REFUSALS)('%s: still thrown, and the collection is not read from the beginning', async (status, refusal) => {
    const { graph, first, dead } = await copiedOnce(face);
    graph.refused.set(dead, refusal);
    graph.asked.length = 0;

    await expect(face.list(graph, first.nextCursor)).rejects.toThrow(new RegExp(`: ${status} - `));
    expect(warnings).toEqual([]);
  });

  it.skipIf(face.wholeEachTime)('a whole reading that saw nothing claims nothing: the pass after reads from the beginning too', async () => {
    const { graph, first, dead } = await copiedOnce(face);
    graph.remove(face.path, 'one');
    graph.remove(face.path, 'two');
    graph.refused.set(dead, tokenGone(face.path));

    const second = await face.list(graph, first.nextCursor);

    expect(second.ids).toEqual([]);
    expect(second.nextCursor.value, 'a link stored over an empty answer says "nothing here" for good').toBe('');

    const third = await face.list(graph, second.nextCursor);
    expect(third.nextCursor.value, 'a cursor that claims nothing was taken for one that was read').toBe('');

    graph.put(face.path, face.entry('three'));
    const fourth = await face.list(graph, third.nextCursor);

    expect(fourth.ids).toEqual(['three']);
    expect(fourth.nextCursor.value).toContain(graph.tokenOf(face.path));
  });
});

// Not the drive: its pass reads the whole drive before any folder asks (below).
describe.each(FACES.filter((face) => face.path !== '/drive/root'))('a collection refused from the beginning too, in $source', (face) => {
  it('throws what Graph said, after two requests and no more', async () => {
    const { graph, first } = await copiedOnce(face);
    graph.routes.set(`${FAKE_GRAPH_BASE}${face.path}/delta`, tokenGone(face.path));
    graph.asked.length = 0;

    await expect(face.list(graph, first.nextCursor)).rejects.toThrow(/410 - syncStateNotFound — The sync state/);
    expect(graph.askedOf(face.path)).toHaveLength(2);
  });
});

describe('a whole reading that found only what it could not read', () => {
  it('saw something, as the pass counts it too: its cursor stands, and the card is handed over by name', async () => {
    const contacts = FACES[0]!;
    const { graph, first, dead } = await copiedOnce(contacts);
    graph.remove(contacts.path, 'one');
    graph.remove(contacts.path, 'two');
    // Not iterable, so the phone mapping throws.
    graph.put(contacts.path, { id: 'broken', displayName: 'Broken', businessPhones: 42 });
    graph.refused.set(dead, tokenGone(contacts.path));

    const source = new GraphContactsSource(tokens, 'tenant', undefined, { httpClient: graph.client });
    const second = await source.listSince({ path: '/contacts', name: 'Contacts' }, first.nextCursor);

    expect(second.items).toEqual([]);
    expect(second.unreadableItems?.map((u) => u.name)).toEqual(['Broken']);
    expect(second.nextCursor.value, 'the folder would be read whole again on every pass').toContain(graph.tokenOf(contacts.path));
  });
});

describe('a contacts cursor that holds no link', () => {
  it('is read from the beginning, not asked with: an answer that ended without a link stored one', async () => {
    const { graph } = await copiedOnce(FACES[0]!);

    const read = await FACES[0]!.list(graph, { value: 'graph-contacts-delta:/contacts:' });

    expect(read.ids).toEqual(['one', 'two']);
  });
});

describe('a mail folder deleted and made again under its old name', () => {
  it('is read by its new id, though the stored link still names the old one', async () => {
    const mail = FACES[1]!;
    const { graph, first } = await copiedOnce(mail);
    graph.routes.set(
      `${FAKE_GRAPH_BASE}${mail.path}/delta`,
      graphErrorAnswer(404, 'ErrorItemNotFound', 'The specified object was not found in the store.'),
    );
    graph.collection('/mailFolders/new-id/messages');
    graph.put('/mailFolders/new-id/messages', mail.entry('three'));
    graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, {
      status: 200,
      body: JSON.stringify({ value: [{ id: 'new-id', displayName: 'Inbox' }] }),
      headers: {},
    });

    const read = await mail.list(graph, first.nextCursor);

    expect(read.ids).toEqual(['three']);
    expect(read.nextCursor.value).toContain('/mailFolders/new-id/');
  });
});

describe('a drive whose change feed is refused', () => {
  it('asks with the dead link once for all its folders, and answers each from this pass’s own read', async () => {
    const graph = new FakeGraphDelta();
    graph.collection('/drive/root', 'drive');
    graph.put('/drive/root', { id: 'root', name: 'root', root: {}, folder: {} });
    for (const name of ['Documents', 'Pictures']) {
      graph.put('/drive/root', { id: `dir-${name}`, name, folder: {}, parentReference: { id: 'root' } });
      graph.put('/drive/root', { id: `file-${name}`, name: `${name}.txt`, file: {}, parentReference: { id: `dir-${name}` } });
    }
    vi.stubGlobal('fetch', graph.fetch);
    const pass = async (cursors: ReadonlyMap<string, SyncCursor>) => {
      const source = new GraphDriveSource({ tenantId: 'tenant', tokenProvider: tokens });
      const next = new Map<string, SyncCursor>();
      const listed: string[] = [];
      for (const folder of await source.listFolders()) {
        const { items, nextCursor } = await source.listSince(folder, cursors.get(folder.path));
        next.set(folder.path, nextCursor);
        listed.push(...items.map((i) => i.item.path));
      }
      return { listed, next };
    };
    const first = await pass(new Map());
    const dead = graph.tokenOf('/drive/root');
    graph.refused.set(dead, tokenGone('/drive/root', 'resyncRequired'));
    graph.asked.length = 0;

    const second = await pass(first.next);

    expect(second.listed.sort()).toEqual(first.listed.sort());
    // The pass's own read of the drive, and the dead link, for three folders.
    expect(tokensAsked(graph, FACES[2]!)).toEqual(['none', dead]);
    expect(warnings).toHaveLength(1);
  });

  it('refused with the drive itself, throws: `listFolders` reads the drive first', async () => {
    const { graph, first } = await copiedOnce(FACES[2]!);
    graph.routes.set(`${FAKE_GRAPH_BASE}/drive/root/delta`, tokenGone('/drive/root', 'resyncRequired'));

    await expect(FACES[2]!.list(graph, first.nextCursor)).rejects.toThrow(/410 - resyncRequired/);
  });
});

describe('every Graph source that keeps a delta link', () => {
  it('is in the table above', () => {
    const here = new URL('.', import.meta.url);
    const keeping = readdirSync(here)
      .filter((name) => /^graph-.*-source\.ts$/.test(name))
      .filter((name) => readFileSync(new URL(name, here), 'utf8').includes("['@odata.deltaLink']"));
    expect(keeping.sort()).toEqual(FACES.map((face) => face.source).sort());
  });
});
