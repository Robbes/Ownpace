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
import { asMappingId, asTenantId, naturalKeyHash, sinceTheSwitchKey, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphDriveSource } from '../../connectors/src/graph-drive-source.ts';
import { GraphMailSource } from '../../connectors/src/graph-mail-source.ts';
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
function outlook() {
  const graph = new FakeGraphDelta();
  const inbox = { id: 'inbox-id', displayName: 'Inbox' };
  graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, answer(JSON.stringify({ value: [inbox] })));
  graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders/inbox`, answer(JSON.stringify(inbox)));
  graph.collection(INBOX);
  const [target, ledger, cursors, who] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore(), decides()];
  const source = new GraphMailSource(tokens, 'tenant', undefined, { httpClient: graph.client });
  return {
    ...who,
    cursors,
    graph,
    put(id: string, isRead: boolean): void {
      graph.put(INBOX, { id, internetMessageId: `<${id}@example.org>`, receivedDateTime: '2026-12-31T09:00:00Z', isRead });
      graph.routes.set(`${FAKE_GRAPH_BASE}/messages/${id}/$value`, answer(`Message-ID: <${id}@example.org>\r\nSubject: ${id}\r\n\r\nbody\r\n`));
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
    expect(await m.cursors.get(TENANT, MAPPING, sinceTheSwitchKey('email'))).toBeUndefined();
    await m.pass();
    expect(whole()).toBe(before + 1);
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
