// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AFTER THE SWITCH NOBODY IS ASKED ABOUT A MOVE (0092 T23, 2026-12-31).
 *
 * After the switch the old account decides nothing in the new one any more: nothing is written over, and
 * nothing is offered for removal. It is also when somebody tidies the old account up. Each mail they put in
 * another folder there stood on *Moved in the old account* all the same, as a question whose one answer that
 * does something is refused by then.
 *
 * Where it went is still on record. A pass that did not know would take it for a mail in two folders, and
 * copy it a second time.
 *
 * Driven through the real pass, and the real readers but for IMAP's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, naturalKeyHash, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphMailSource } from '../../connectors/src/graph-mail-source.ts';
import { googleTaskUid } from '../../connectors/src/google-tasks-source.ts';
import { BOOK_KINDS, migration as ofContacts, OneBook } from './__testing__/address-books.ts';
import { KINDS, migration, TASK_KINDS } from './__testing__/calendars.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, MemoryTarget } from './__testing__/memory.ts';
import { runShadowPass } from './reconcile.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

const ONE = 'the-one';

describe.each([...KINDS, ...TASK_KINDS])('one that is put in another collection after the switch, at %s', (kind, account) => {
  const uid = kind === 'Google Tasks' ? googleTaskUid(ONE) : ONE;
  const switched = async () => {
    const old = account();
    old.put('Mine', ONE, 'As it was');
    old.put('Team', 'another', 'Another');
    const m = migration(old);
    expect(await m.pass()).toMatchObject({ created: 2, failed: 0 });
    return { old, m };
  };

  it('is asked about by nobody, and has its one copy', async () => {
    const { old, m } = await switched();
    old.remove('Mine', ONE);
    old.put('Team', ONE, 'Changed on the way');
    expect(await m.pass(undefined, true)).toMatchObject({ created: 0, updated: 0, moved: 0, failed: 0 });
    old.change('Team', ONE, 'Changed there');
    expect(await m.pass(undefined, true)).toMatchObject({ created: 0, updated: 0, moved: 0, failed: 0 });
    expect(await m.pass(undefined, true)).toMatchObject({ created: 0, updated: 0, moved: 0, failed: 0 });
    expect(await m.moves()).toEqual([]);
    expect(m.holds(uid)).toEqual(['Mine: As it was']);
  });

  it('nor when it was out of both for a while', async () => {
    const { old, m } = await switched();
    old.remove('Mine', ONE);
    await m.pass(undefined, true);
    old.put('Team', ONE, 'As it was');
    await m.pass(undefined, true);
    old.remove('Team', ONE);
    await m.pass(undefined, true);
    old.put('Club', ONE, 'As it was');
    await m.pass(undefined, true);
    await m.pass(undefined, true);
    expect(await m.moves()).toEqual([]);
    expect(await m.offered()).toEqual([]);
    expect(m.holds(uid)).toEqual(['Mine: As it was']);
  });

  it('what was asked before the switch stays asked', async () => {
    const { old, m } = await switched();
    old.remove('Mine', ONE);
    old.put('Team', ONE, 'As it was');
    expect(await m.pass()).toMatchObject({ moved: 1 });
    old.change('Team', ONE, 'Changed there');
    await m.pass(undefined, true);
    await m.pass(undefined, true);
    expect(await m.moves()).toEqual(['Mine to Team']);
  });
});

describe.each(BOOK_KINDS)('a contact that is put in another address book after the switch, at %s', (_kind, account) => {
  it.each([
    ['a Nextcloud', () => ({})],
    ['an account with one address book', () => ({ account: new OneBook() })],
  ])('is asked about by nobody where the new account is %s', async (_name, to) => {
    const old = account();
    old.put('Contacts', ONE, '06 1');
    old.put('Work', 'another', '06 9');
    const m = ofContacts(old, to());
    await m.pass();
    old.move(ONE, 'Contacts', 'Work');
    await m.pass(true);
    old.put('Work', ONE, '06 2');
    await m.pass(true);
    old.remove('Work', ONE);
    await m.pass(true);
    old.put('Club', ONE, '06 2');
    await m.pass(true);
    await m.pass(true);
    expect(await m.moves()).toEqual([]);
    expect(await m.offered()).toEqual([]);
    expect(m.holds(ONE)).toEqual(['Contacts: 06 1']);
  });
});

/** A mailbox of each kind, and what a person does in it. */
interface Mailbox {
  readonly source: Parameters<typeof runShadowPass>[0]['source'];
  readonly put: (folder: string, messageId: string) => void;
  readonly take: (folder: string, messageId: string) => void;
}
const FOLDERS = ['Inbox', 'Sent Items', 'Archive', 'Deleted Items'] as const;
const LETTER = '<letter@example.org>';
const text = (messageId: string) => `Message-ID: ${messageId}\r\nSubject: x\r\n\r\nbody\r\n`;

function imap(): Mailbox {
  const source = new MemorySource();
  const put = (folder: string, messageId: string) =>
    source.add({ folderPath: folder, messageId, rfc822: text(messageId), ...(folder === 'Deleted Items' ? { specialUse: 'trash' as const } : {}) });
  // A folder is there before its first mail, as on a server.
  for (const folder of FOLDERS) {
    put(folder, `<${folder}@seed>`);
    source.expunge(`<${folder}@seed>`, folder);
  }
  return { source, put, take: (folder, messageId) => source.expunge(messageId, folder) };
}

function outlook(): Mailbox {
  const token = { accessToken: 't', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 };
  const tokens = { getToken: async () => token, refresh: async () => token } as unknown as TokenProvider;
  const graph = new FakeGraphDelta();
  const json = (value: unknown) => {
    const body = JSON.stringify(value);
    return { status: 200, body, bodyBytes: new TextEncoder().encode(body), headers: {} };
  };
  const id = (folder: string) => `id-${folder.replace(/\W/g, '-').toLowerCase()}`;
  const feed = (folder: string) => `/mailFolders/${id(folder)}/messages`;
  graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, json({ value: FOLDERS.map((displayName) => ({ id: id(displayName), displayName })) }));
  for (const [route, folder] of [['inbox', 'Inbox'], ['sentitems', 'Sent Items'], ['deleteditems', 'Deleted Items'], ['archive', 'Archive']] as const) {
    graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders/${route}`, json({ id: id(folder), displayName: folder }));
    graph.collection(feed(folder));
  }
  const at = new Map<string, string>();
  let n = 0;
  return {
    source: new GraphMailSource(tokens, 'tenant', undefined, { httpClient: graph.client }),
    // Microsoft gives a mail another id with every move.
    put: (folder, messageId) => {
      const mail = `m${(n += 1)}`;
      at.set(`${folder}/${messageId}`, mail);
      graph.put(feed(folder), { id: mail, internetMessageId: messageId, receivedDateTime: '2026-12-31T09:00:00Z', isRead: true });
      graph.routes.set(`${FAKE_GRAPH_BASE}/messages/${mail}/$value`, { ...json(''), body: text(messageId), bodyBytes: new TextEncoder().encode(text(messageId)) });
    },
    take: (folder, messageId) => graph.remove(feed(folder), at.get(`${folder}/${messageId}`)!),
  };
}

describe.each([['IMAP', imap], ['Microsoft', outlook]] as const)('a mail that is put in another folder after the switch, over %s', (_kind, mailbox) => {
  const TENANT = asTenantId('0092e230-e29b-41d4-a716-446655440001');
  const MAPPING = asMappingId('0092e230-e29b-41d4-a716-446655440002');
  const start = () => {
    const { source, put, take } = mailbox();
    const ledger = new MemoryLedger();
    const target = new MemoryTarget();
    const cursors = new MemoryCursorStore();
    return {
      put,
      take,
      target,
      ledger,
      pass: (switched = false) =>
        runShadowPass({
          tenantId: TENANT,
          mappingId: MAPPING,
          source,
          target,
          ledger,
          cursors,
          sourceIsAuthorityOnExistence: !switched,
          stillTheAuthority: async () => !switched,
        }),
      asked: async () => [...(await ledger.listMoves(TENANT, MAPPING, 'email')), ...(await ledger.listDeletions(TENANT, MAPPING, 'email'))].length,
      row: () => ledger.find(TENANT, MAPPING, 'email', naturalKeyHash(LETTER)),
    };
  };

  it('is asked about by nobody, and keeps its one copy', async () => {
    const m = start();
    m.put('Inbox', LETTER);
    await m.pass();
    m.take('Inbox', LETTER);
    m.put('Archive', LETTER);
    expect(await m.pass(true)).toMatchObject({ created: 0, moved: 0 });
    // It is on record where it went, for the passes that follow.
    expect(await m.row()).toMatchObject({ movedToCollection: 'Archive' });
    for (const _again of [1, 2]) expect(await m.pass(true)).toMatchObject({ created: 0, moved: 0 });
    expect(await m.asked()).toBe(0);
    expect(m.target.size()).toBe(1);
  });

  it('nor when it was thrown away first, and put back in another folder a day later', async () => {
    const m = start();
    m.put('Inbox', LETTER);
    await m.pass();
    m.take('Inbox', LETTER);
    m.put('Deleted Items', LETTER);
    await m.pass(true);
    m.take('Deleted Items', LETTER);
    m.put('Archive', LETTER);
    await m.pass(true);
    m.take('Archive', LETTER);
    await m.pass(true);
    m.put('Sent Items', LETTER);
    await m.pass(true);
    expect(await m.asked()).toBe(0);
    expect(m.target.size()).toBe(1);
  });

  it('and one that arrives in two folders after the switch is still copied into both', async () => {
    const m = start();
    m.put('Inbox', '<another@example.org>');
    await m.pass();
    m.put('Inbox', LETTER);
    m.put('Sent Items', LETTER);
    await m.pass(true);
    await m.pass(true);
    expect(m.target.size()).toBe(3);
    expect(await m.asked()).toBe(0);
  });
});
