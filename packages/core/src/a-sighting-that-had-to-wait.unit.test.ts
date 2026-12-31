// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THROWN AWAY, AND PUT BACK SOMEWHERE ELSE WHILE ITS FIRST FOLDER COULD NOT BE READ (0092 T26, 2026-12-31).
 *
 * An item that is seen in a second place is one that moved, or one in both, and its first collection says which. When
 * that one cannot be read the pass does not decide, and the next one asks again. But the claim that the item was
 * deleted went at once, because it was seen alive. That claim was the only word that it had left its first place: a
 * source that names what left says so once. So the next pass took it for one in both, and copied it once more.
 *
 * Over the readers of six kinds of calendars and lists of tasks, and of a mailbox at Microsoft.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, type MailFolder, type MailItem, naturalKeyHash, type SourceConnector, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphMailSource } from '../../connectors/src/graph-mail-source.ts';
import { KINDS, migration, type OldAccount, TASK_KINDS } from './__testing__/calendars.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';
import { runShadowPass } from './reconcile.ts';

const TENANT = asTenantId('00920026-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00920026-e29b-41d4-a716-446655440002');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

/** An account that will not list one of its calendars while its name is in `refuses`. */
function thatRefuses(old: OldAccount): { refuses?: string } {
  const state: { refuses?: string } = {};
  const listSince = old.source.listSince.bind(old.source);
  old.source.listSince = async (folder, ...more) => {
    if (state.refuses !== undefined && folder.path === old.pathOf(state.refuses)) throw new Error('403 not this one now');
    return listSince(folder, ...more);
  };
  return state;
}

describe.each([...KINDS, ...TASK_KINDS])('an event or a task at %s', (kind, account) => {
  it('that was thrown away and put in another place meanwhile moved there, and has one copy', async () => {
    const old = account();
    const state = thatRefuses(old);
    old.put('Mine', 'one', 'lunch');
    old.put('Mine', 'two', 'the dentist');
    const m = migration(old);
    await m.pass();
    old.remove('Mine', 'one');
    await m.pass();
    expect(await m.offered()).toEqual(old.namesRemovals && kind !== 'Google Tasks' ? ['Mine'] : []);

    old.put('Team', 'one', 'a later lunch');
    state.refuses = 'Mine';
    await m.pass();
    expect([await m.offered(), await m.moves()], 'it is there, so nobody is asked to delete it, nor where it went').toEqual([[], []]);
    delete state.refuses;
    for (const _again of [1, 2]) await m.pass();
    const copies = () => [...m.target.copies].map(([at, { title }]) => `${at.split('/')[0]}: ${title}`).sort();
    expect(copies()).toEqual(['Mine: a later lunch', 'Mine: the dentist']);
    expect(await m.moves()).toEqual(['Mine to Team']);

    old.change('Team', 'one', 'a late lunch');
    await m.pass();
    expect(copies(), 'and it is still followed').toEqual(['Mine: a late lunch', 'Mine: the dentist']);
  });

  it('and put back in its own place, it is where it was', async () => {
    const old = account();
    const state = thatRefuses(old);
    old.put('Mine', 'one', 'lunch');
    old.put('Team', 'two', 'the plans');
    const m = migration(old);
    await m.pass();
    old.remove('Mine', 'one');
    await m.pass();
    old.put('Team', 'one', 'lunch');
    state.refuses = 'Mine';
    await m.pass();
    delete state.refuses;
    old.remove('Team', 'one');
    old.put('Mine', 'one', 'lunch');
    for (const _again of [1, 2]) await m.pass();
    expect([...m.target.copies.keys()].map((at) => at.split('/')[0]).sort()).toEqual(['Mine', 'Team']);
    expect([await m.moves(), await m.offered()]).toEqual([[], []]);
  });
});

const folders = { inbox: { id: 'inbox-id', displayName: 'Inbox' }, archive: { id: 'archive-id', displayName: 'Archive' }, deleteditems: { id: 'bin-id', displayName: 'Deleted Items' } };
type Folder = keyof typeof folders;
const NOOR = '<noor@example.org>';

function outlook() {
  const graph = new FakeGraphDelta();
  const answer = (body: string) => ({ status: 200, body, bodyBytes: new TextEncoder().encode(body), headers: {} });
  const feed = (folder: Folder) => `/mailFolders/${folders[folder].id}/messages`;
  graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, answer(JSON.stringify({ value: Object.values(folders) })));
  for (const known of Object.keys(folders) as Folder[]) {
    graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders/${known}`, answer(JSON.stringify(folders[known])));
    graph.collection(feed(known));
  }
  const state: { refuses?: Folder } = {};
  const httpClient: typeof graph.client = {
    request: async (asked) =>
      state.refuses && asked.url.includes(folders[state.refuses].id) ? { ...answer('{"error":{"code":"ErrorAccessDenied"}}'), status: 403 } : graph.client.request(asked),
  };
  const token = { accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 };
  const source = new GraphMailSource({ getToken: async () => token } as unknown as TokenProvider, 'tenant', undefined, { httpClient });
  const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
  return {
    ledger,
    state,
    put(folder: Folder, id: string): void {
      graph.put(feed(folder), { id, internetMessageId: NOOR, receivedDateTime: '2026-12-31T09:00:00Z', isRead: true });
      graph.routes.set(`${FAKE_GRAPH_BASE}/messages/${id}/$value`, answer(`Message-ID: ${NOOR}\r\nSubject: x\r\n\r\nbody\r\n`));
    },
    remove: (folder: Folder, id: string) => graph.remove(feed(folder), id),
    pass: () => runShadowPass({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true }),
    moves: async () => (await ledger.listMoves(TENANT, MAPPING, 'email')).map(({ from, to }) => `${from} to ${to}`),
    offered: async () => (await ledger.listDeletions(TENANT, MAPPING, 'email')).length,
  };
}

describe('a mail at Microsoft', () => {
  it('that was thrown away and put in another folder meanwhile has one copy too', async () => {
    const m = outlook();
    m.put('inbox', 'a1');
    await m.pass();
    m.remove('inbox', 'a1');
    m.put('deleteditems', 'a2');
    await m.pass();
    expect(await m.offered()).toBe(1);
    m.remove('deleteditems', 'a2');
    m.put('archive', 'a3');
    m.state.refuses = 'inbox';
    await m.pass();
    delete m.state.refuses;
    let created = 0;
    for (const _again of [1, 2]) created += (await m.pass()).created;
    expect(created).toBe(0);
    expect([await m.moves(), await m.offered()]).toEqual([['Inbox to Archive'], 0]);
  });

  it('of which is on record where it went keeps that, when a claim about it goes', async () => {
    const m = outlook();
    m.put('inbox', 'a1');
    await m.pass();
    const key = naturalKeyHash(NOOR);
    await m.ledger.recordMove(TENANT, MAPPING, 'email', key, 'Archive');
    await m.ledger.recordTrashedDeletion(TENANT, MAPPING, 'email', key);
    await m.pass();
    expect([await m.moves(), await m.offered()]).toEqual([['Inbox to Archive'], 0]);
  });
});

it('a mail over IMAP, which names nothing that left, is not said to have left when a claim about it goes', async () => {
  const inbox: MailFolder = { path: 'INBOX', specialUse: 'inbox' };
  const mail: MailItem = { messageId: NOOR, folder: inbox, keywords: [], receivedAt: '2026-12-31T09:00:00Z', sourceRef: 'INBOX:1' };
  const source: SourceConnector = {
    listFolders: async () => [inbox],
    listSince: async (_folder, cursor) => ({ items: cursor ? [] : [mail], nextCursor: { value: '1' }, ...(cursor ? { alsoHere: [NOOR] } : {}) }),
    fetch: async (item) => ({ item, rfc822: new TextEncoder().encode(`Message-ID: ${NOOR}\r\n\r\nbody\r\n`) }),
  };
  const [target, ledger, cursors, key] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore(), naturalKeyHash(NOOR)];
  const pass = () => runShadowPass({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true });
  await pass();
  await ledger.recordTrashedDeletion(TENANT, MAPPING, 'email', key);
  await pass();
  expect(await ledger.listDeletions(TENANT, MAPPING, 'email')).toEqual([]);
  expect((await ledger.find(TENANT, MAPPING, 'email', key))?.movedToCollection).toBeUndefined();
});
