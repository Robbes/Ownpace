// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AFTER A WAY BACK, WHAT CHANGED MEANWHILE COMES ALONG (ADR-0047; 0092 T25, 2026-12-31).
 *
 * After the switch the new account decides. A change in the old one is seen, counted and not written
 * (ADR-0048), and the account is not asked about it again. Then an operator sets the switch back, and the old
 * account decides again. An account that gives only what changed since the last time never named those changes
 * any more, so in the new one a mail stayed unread and a file kept its old words for good.
 *
 * Now everything is read from its beginning once. Over the real readers of Outlook and OneDrive, whose links give
 * only what changed, with the real writer of files over WebDAV and the real pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, type ContactTargetWriter, naturalKeyHash, type RawContact, sinceTheSwitchKey, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphDriveSource } from '../../connectors/src/graph-drive-source.ts';
import { GraphMailSource } from '../../connectors/src/graph-mail-source.ts';
import { BOOK_KINDS, migration as books, OldBooks, OneBook } from './__testing__/address-books.ts';
import { KINDS, migration as calendars, TASK_KINDS } from './__testing__/calendars.ts';
import { webdavFiles } from './__testing__/file-accounts.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';
import { runFileSync } from './dav-sync.ts';
import { runShadowPass } from './reconcile.ts';

const TENANT = asTenantId('00920025-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00920025-e29b-41d4-a716-446655440002');
const tokens = {
  getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }),
} as unknown as TokenProvider;
const answer = (body: string) => ({ status: 200, body, bodyBytes: new TextEncoder().encode(body), headers: {} });

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** An old account at Microsoft, and which of the two accounts decides. */
function decides() {
  let old = true;
  return {
    asked: () => ({ sourceIsAuthorityOnExistence: old, stillTheAuthority: async () => old }),
    theSwitch: () => void (old = false),
    theWayBack: () => void (old = true),
  };
}

const INBOX = '/mailFolders/inbox-id/messages';
const ARCHIVE = '/mailFolders/archive-id/messages';
const BIN = '/mailFolders/bin-id/messages';
function outlook() {
  const graph = new FakeGraphDelta();
  const folders = {
    inbox: { id: 'inbox-id', displayName: 'Inbox' },
    archive: { id: 'archive-id', displayName: 'Archive' },
    deleteditems: { id: 'bin-id', displayName: 'Deleted Items' },
  };
  graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, answer(JSON.stringify({ value: Object.values(folders) })));
  for (const [known, folder] of Object.entries(folders)) graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders/${known}`, answer(JSON.stringify(folder)));
  for (const folder of [INBOX, ARCHIVE, BIN]) graph.collection(folder);
  const state = { refuses: false };
  const [target, ledger, cursors, who] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore(), decides()];
  const httpClient: typeof graph.client = {
    request: async (asked) => (state.refuses && asked.url.includes('archive-id') ? { ...answer('{"error":{"code":"ErrorAccessDenied"}}'), status: 403 } : graph.client.request(asked)),
  };
  const source = new GraphMailSource(tokens, 'tenant', undefined, { httpClient });
  return {
    ...who,
    cursors,
    graph,
    state,
    /** Under another handle in every place it is put in, as Microsoft does it. */
    put(id: string, isRead: boolean, folder = INBOX, handle = id): void {
      graph.put(folder, { id: handle, internetMessageId: `<${id}@example.org>`, receivedDateTime: '2026-12-31T09:00:00Z', isRead });
      graph.routes.set(`${FAKE_GRAPH_BASE}/messages/${handle}/$value`, answer(`Message-ID: <${id}@example.org>\r\nSubject: ${id}\r\n\r\nbody\r\n`));
    },
    /** What *Deleted in the old account* asks about, and on what word. */
    asked: async () => {
      const told = await ledger.listDeletions(TENANT, MAPPING, 'email');
      const rows = await Promise.all(told.map((gone) => ledger.find(TENANT, MAPPING, 'email', gone.naturalKeyHash)));
      return told.map((gone, i) => `${rows[i]!.naturalKey!.split('@')[0]}: ${gone.evidence}`).sort();
    },
    pass: (more: { deadline?: number; now?: () => number } = {}) =>
      runShadowPass({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, ...who.asked(), ...more }),
    marks: async (id: string) => {
      const row = (await ledger.find(TENANT, MAPPING, 'email', naturalKeyHash(`<${id}@example.org>`)))!;
      const store = (target as unknown as { store: Map<string, { targetId: string; keywords: Iterable<string> }> }).store;
      return [...[...store.values()].find((mail) => mail.targetId === row.targetId)!.keywords];
    },
  };
}

const DRIVE = '/drive/root';
function onedrive() {
  const graph = new FakeGraphDelta();
  graph.collection(DRIVE, 'drive');
  graph.put(DRIVE, { id: 'root', name: 'root', root: {}, folder: {} });
  vi.stubGlobal('fetch', graph.fetch);
  const [ledger, cursors, who] = [new MemoryLedger(), new MemoryCursorStore(), decides()];
  const recordIfAbsent = ledger.recordIfAbsent.bind(ledger);
  ledger.recordIfAbsent = (record) => recordIfAbsent({ status: 'copied', ...record });
  const there = webdavFiles({ ledger, tenantId: TENANT, mappingId: MAPPING }, { keepsAccents: 'in one way' });
  return {
    ...who,
    cursors,
    holds: () => there.holds(),
    file(id: string, name: string, text: string): void {
      graph.put(DRIVE, { id, name, size: text.length, cTag: `c-${text}`, file: { hashes: { quickXorHash: `x-${text}` } }, lastModifiedDateTime: '2026-12-01T10:00:00Z', parentReference: { id: 'root' } });
      graph.routes.set(`${FAKE_GRAPH_BASE}/drive/items/${id}/content`, answer(text));
    },
    pass: () =>
      runFileSync({ tenantId: TENANT, mappingId: MAPPING, source: new GraphDriveSource({ tenantId: 'tenant', tokenProvider: tokens }), target: there.target(), ledger, cursors, ...who.asked() }),
    told: async () => (await ledger.listMoves(TENANT, MAPPING, 'file')).length + (await ledger.listDeletions(TENANT, MAPPING, 'file')).length,
  };
}

describe('after a way back', () => {
  it('a mail that was read meanwhile is read in the new account too', async () => {
    const m = outlook();
    m.put('a', false);
    m.put('b', false);
    await m.pass();
    m.theSwitch();
    await m.pass();
    m.put('a', true);
    await m.pass();
    expect(await m.marks('a')).toEqual([]);

    m.theWayBack();
    await m.pass();
    await m.pass();
    expect(await m.marks('a')).toEqual(['$seen']);
    expect(await m.marks('b')).toEqual([]);
  });

  it.each([...KINDS, ...TASK_KINDS])('an event or a task that was changed or moved meanwhile says what it says there: %s', async (_kind, account) => {
    const old = account();
    old.put('Mine', 'one', 'lunch');
    old.put('Mine', 'two', 'the dentist');
    old.put('Team', 'three', 'the plans');
    const m = calendars(old);
    const says = () => [...m.target.copies].map(([at, { title }]) => `${at.split('/')[0]}: ${title}`).sort();
    await m.pass();
    await m.pass(undefined, true);
    old.change('Mine', 'one', 'a later lunch');
    old.remove('Mine', 'two');
    old.put('Team', 'two', 'the dentist on Monday');
    await m.pass(undefined, true);
    expect(says()).toEqual(['Mine: lunch', 'Mine: the dentist', 'Team: the plans']);

    for (let i = 0; i < 3; i += 1) await m.pass();
    expect(says()).toEqual(['Mine: a later lunch', 'Mine: the dentist on Monday', 'Team: the plans']);
    expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
  });

  it('a file that was changed meanwhile has its new words, in the one copy it has', async () => {
    const m = onedrive();
    m.file('a', 'plan.txt', 'the first plan');
    m.file('b', 'notes.txt', 'the notes');
    await m.pass();
    m.theSwitch();
    await m.pass();
    m.file('a', 'plan.txt', 'the second plan');
    await m.pass();
    expect(m.holds()['plan.txt']).toBe('the first plan');

    m.theWayBack();
    await m.pass();
    await m.pass();
    expect(m.holds()).toEqual({ 'plan.txt': 'the second plan', 'notes.txt': 'the notes' });
    expect(await m.pass()).toMatchObject({ updated: 0, created: 0, failed: 0 });
  });

  it('one that got another name meanwhile is written where its copy stands, then and later', async () => {
    const m = onedrive();
    m.file('a', 'plan.txt', 'the first plan');
    await m.pass();
    m.theSwitch();
    await m.pass();
    m.file('a', 'the plan of 2027.txt', 'the second plan');
    await m.pass();
    expect(m.holds()).toEqual({ 'plan.txt': 'the first plan' });

    m.theWayBack();
    await m.pass();
    await m.pass();
    expect(m.holds()).toEqual({ 'plan.txt': 'the second plan' });
    m.file('a', 'the plan of 2027.txt', 'the third plan');
    expect(await m.pass()).toMatchObject({ updated: 1, created: 0, failed: 0 });
    expect(m.holds()).toEqual({ 'plan.txt': 'the third plan' });
    expect(await m.told()).toBe(0);
  });

  it('what was thrown away meanwhile is asked about, and what was put back is not', async () => {
    const m = outlook();
    for (const id of ['binned', 'gone', 'back']) m.put(id, true);
    await m.pass();
    m.theSwitch();
    m.graph.remove(INBOX, 'binned');
    m.put('binned', true, BIN, 'binned-2');
    for (const id of ['gone', 'back']) m.graph.remove(INBOX, id);
    await m.pass();
    m.put('back', true, INBOX, 'back-2');
    await m.pass();
    expect(await m.asked()).toEqual([]);

    m.theWayBack();
    await m.pass();
    expect(await m.asked(), 'what is in the bin is seen there at once').toEqual(['binned: trashed']);
    for (const _again of [1, 2]) {
      await m.pass();
      expect(await m.asked()).toEqual(['binned: trashed', 'gone: reported']);
    }
    m.graph.remove(BIN, 'binned-2');
    m.put('binned', true, INBOX, 'binned-3');
    await m.pass();
    expect(await m.asked(), 'and put back later, it is asked about no more').toEqual(['gone: reported']);
  });

  it('nobody is asked about it while a folder cannot be read, for it may be in there', async () => {
    const m = outlook();
    m.put('gone', true);
    m.put('kept', true);
    await m.pass();
    m.theSwitch();
    m.graph.remove(INBOX, 'gone');
    await m.pass();
    m.theWayBack();
    await m.pass();
    m.state.refuses = true;
    await m.pass();
    expect(await m.asked()).toEqual([]);
    m.state.refuses = false;
    await m.pass();
    expect(await m.asked()).toEqual(['gone: reported']);
  });

  it.each([...KINDS, ...TASK_KINDS])('events and tasks are what they are without a switch: %s', async (_kind, account) => {
    const old = account();
    for (const [calendar, uid] of [['Mine', 'changed'], ['Mine', 'moved'], ['Mine', 'gone'], ['Team', 'went'], ['Team', 'kept']] as const) old.put(calendar, uid);
    const [m, never] = [calendars(old), calendars(old)];
    const both = async (switched = false) => void (await Promise.all([m.pass(undefined, switched), never.pass()]));
    const says = async (x: typeof m) => ({
      copies: [...x.target.copies].map(([at, { title }]) => `${at}: ${title}`).sort(),
      moved: (await x.moves()).sort(),
      deleted: await x.offered(),
    });
    await both();
    old.change('Mine', 'changed', 'an hour later');
    old.remove('Mine', 'moved');
    old.put('Team', 'moved', 'on Monday');
    old.remove('Mine', 'gone');
    old.remove('Team', 'went');
    await both(true);
    old.put('Club', 'went', 'with everybody');
    await both(true);
    for (const _again of [1, 2, 3]) await both();
    expect(await says(m)).toEqual(await says(never));
    expect((await says(m)).copies.join()).toMatch(/an hour later.*on Monday|on Monday.*an hour later/);

    old.remove('Club', 'went');
    old.remove('Team', 'moved');
    for (const _again of [1, 2]) await both();
    expect(await says(m), 'and so is what is thrown away later').toEqual(await says(never));
  });

  it.each([...KINDS, ...TASK_KINDS])('and so is one that was thrown away meanwhile, and put back in another place after: %s', async (_kind, account) => {
    const old = account();
    old.put('Mine', 'one', 'lunch');
    const [m, never] = [calendars(old), calendars(old)];
    const both = async (switched = false) => void (await Promise.all([m.pass(undefined, switched), never.pass()]));
    await both();
    old.remove('Mine', 'one');
    await both(true);
    for (const [put, title] of [[true, 'a later lunch'], [false, '']] as const) {
      if (put) old.put('Club', 'one', title);
      else old.remove('Club', 'one');
      for (const _again of [1, 2]) await both();
      expect([[...m.target.copies.values()].map((copy) => copy.title), await m.moves(), await m.offered()]).toEqual([
        [...never.target.copies.values()].map((copy) => copy.title),
        await never.moves(),
        await never.offered(),
      ]);
    }
  });

  it('a source that lists all there is on every pass is not started over: what leaves right then is asked about', async () => {
    const [, account] = KINDS.find(([kind]) => kind === 'Microsoft')!;
    const old = account();
    old.put('Mine', 'lunch');
    old.put('Team', 'went');
    const m = calendars(old);
    await m.pass();
    old.remove('Team', 'went');
    await m.pass(undefined, true);
    for (const uid of ['the first in here', 'went']) old.put('Club', uid);
    await m.pass();
    expect(await m.offered()).toEqual([]);
    old.remove('Mine', 'lunch');
    for (const uid of ['the first in here', 'went']) old.remove('Club', uid);
    await m.pass();
    expect(await m.offered()).toEqual(['Club', 'Mine', 'Team']);
  });

  const intoOneBook = BOOK_KINDS.map(([kind, account]) => [`${kind}, into an account with one address book`, account, () => new OneBook()] as const);
  it.each([...BOOK_KINDS.map(([kind, account]) => [kind, account, undefined] as const), ...intoOneBook])('and so are contacts: %s', async (_kind, account, target) => {
    const old = account();
    for (const [book, uid] of [['Contacts', 'changed'], ['Contacts', 'moved'], ['Contacts', 'gone'], ['Work', 'went'], ['Work', 'kept']] as const) old.put(book, uid, 'one');
    const [m, never] = [books(old, target ? { account: target() } : {}), books(old, target ? { account: target() } : {})];
    const both = async (switched = false) => void (await Promise.all([m.pass(switched), never.pass()]));
    const says = async (x: typeof m) => ({
      copies: ['changed', 'moved', 'gone', 'went', 'kept'].flatMap((uid) => x.holds(uid).map((copy) => `${uid} in ${copy}`)),
      moved: (await x.moves()).sort(),
      deleted: await x.offered(),
    });
    await both();
    old.put('Contacts', 'changed', 'two');
    old.remove('Contacts', 'moved');
    old.put('Work', 'moved', 'one');
    old.remove('Contacts', 'gone');
    old.remove('Work', 'went');
    await both(true);
    old.put('Club', 'went', 'three');
    await both(true);
    for (const _again of [1, 2, 3]) await both();
    expect(await says(m)).toEqual(await says(never));

    old.remove('Club', 'went');
    for (const _again of [1, 2]) await both();
    expect(await says(m), 'and so is what is thrown away later').toEqual(await says(never));
  });

  it('a contact that was thrown away meanwhile is asked about over JMAP too, where one card is in all its books', async () => {
    const old = new OldBooks(true);
    for (const uid of ['gone', 'kept']) old.put('Work', uid, 'one');
    const cards = new Map<string, string>();
    const m = books(old, {
      writer: {
        oneCardInAllBooks: true,
        ensureContactFolder: async ({ name = '' }: { name?: string }) => name,
        findContactByNaturalKey: async () => undefined,
        upsertContact: async (book: string, raw: RawContact) => ({ targetId: raw.item.uid, created: !cards.has(raw.item.uid), ...(cards.set(raw.item.uid, book) && {}) }),
      } as ContactTargetWriter,
    });
    await m.pass();
    old.remove('Work', 'gone');
    await m.pass(true);
    for (const _again of [1, 2]) await m.pass();
    expect(await m.offered()).toEqual(['Work']);
  });

  it('everything is read again once, and not on every pass', async () => {
    const m = outlook();
    m.put('a', false);
    await m.pass();
    const whole = () => m.graph.askedOf(INBOX).filter((url) => !url.includes('token')).length;
    const before = whole();
    m.theSwitch();
    await m.pass();
    expect(await m.cursors.get(TENANT, MAPPING, sinceTheSwitchKey('email'))).toBeDefined();
    m.theWayBack();
    await m.pass();
    expect(whole()).toBe(before);
    await m.pass();
    expect(whole()).toBe(before + 1);
    expect(await m.cursors.get(TENANT, MAPPING, sinceTheSwitchKey('email')), 'nothing of it is kept').toBeUndefined();
    await m.pass();
    await m.pass();
    expect(whole()).toBe(before + 1);
  });

  it('a pass that ran out of time leaves it to the next', async () => {
    const m = outlook();
    m.put('a', false);
    await m.pass();
    m.theSwitch();
    m.put('a', true);
    await m.pass();
    m.theWayBack();
    let clock = 0;
    await m.pass({ deadline: 1, now: () => (clock += 1) });
    expect(await m.cursors.get(TENANT, MAPPING, sinceTheSwitchKey('email'))).toBeDefined();
    await m.pass();
    await m.pass();
    expect(await m.marks('a')).toEqual(['$seen']);
  });

  it('and nothing is read again where there was no switch, nor after one', async () => {
    const m = outlook();
    m.put('a', false);
    await m.pass();
    const asked = () => m.graph.askedOf(INBOX).filter((url) => !url.includes('token')).length;
    const before = asked();
    await m.pass();
    m.theSwitch();
    for (let i = 0; i < 4; i += 1) await m.pass();
    expect(asked()).toBe(before);
  });
});
