// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT LEFT A FOLDER BEFORE IT IS READ FROM ITS BEGINNING (0092 T30, 2027-01-01).
 *
 * Outlook, Google Calendar and a Nextcloud name what left a folder since a cursor, and they name it once. A folder
 * without a cursor is read from its beginning, and then they name nothing. That is so at the first copy, for as long
 * as something in the folder cannot be copied, or a pass stops half-way. And so it is when a folder starts over, as
 * all of them do once after an upgrade. Whatever its owner threw away in such an hour stayed in the new account, and
 * nobody was asked about it.
 *
 * Over the real passes, with the real readers of each of them.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, isACollectionsCursor, oldMovesAskedKey, type DiscoveryDomain, type MappingId, type TenantId, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta, graphErrorAnswer, tokenGone } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphMailSource } from '../../connectors/src/graph-mail-source.ts';
import { BOOK_KINDS, MAPPING as BOOK_MAPPING, migration as ofBooks, TENANT as BOOK_TENANT } from './__testing__/address-books.ts';
import { KINDS, MAPPING as CALENDAR_MAPPING, migration as ofCalendars, TASK_KINDS, TENANT as CALENDAR_TENANT } from './__testing__/calendars.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';
import { runShadowPass } from './reconcile.ts';
import { WhatLeftMeanwhile } from './what-left-meanwhile.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

/** One migration of each data type, with what its owner does in the old account, and how often a folder is listed. */
interface Account {
  readonly cursors: MemoryCursorStore;
  /** Two folders of it. Nothing is ever in the second. */
  readonly put: (id: string) => void;
  readonly remove: (id: string) => void;
  /** The new account does not take this one. */
  refuses: string | undefined;
  readonly pass: (more?: { readonly deadline: number; readonly now: () => number }) => Promise<{ readonly created: number; readonly failed?: number }>;
  /** What *Deleted in the old account* asks about. */
  readonly offered: () => Promise<number>;
  /** Whether the new account has the first folder, and its owner throwing it away there with all that is in it. */
  readonly hasThePlace: () => boolean;
  readonly throwsAwayThePlace: () => void;
  /** Its second folder, which cannot be read for now. */
  closed: boolean;
  /** What the cursor store keeps for folders, by its own keys. */
  readonly kept: () => string[];
  readonly startsOver: () => Promise<void>;
  /** Somebody presses *Try again* on the page of what could not be copied. */
  readonly triesAgain: () => Promise<void>;
  readonly listings: () => number;
  refusesItsLink?: (how: 'too old' | 'not now') => void;
  readonly target?: MemoryTarget;
}

const keysOf = (cursors: MemoryCursorStore): string[] =>
  [...(cursors as unknown as { m: Map<string, unknown> }).m.keys()].map((key) => key.split('\u0000').slice(2).join('\u0000'));
const again = (cursors: MemoryCursorStore, tenant: TenantId, mapping: MappingId, domain: DiscoveryDomain) => ({
  startsOver: () => cursors.forget(tenant, mapping, oldMovesAskedKey(domain)),
  triesAgain: () => cursors.startOver(tenant, mapping),
});
/** Counts how often a folder is listed, and keeps the second one shut when it is told to. */
const watched = (source: { listSince: unknown }, isShut: (path: string) => boolean) => {
  const listSince = (source.listSince as (...asked: unknown[]) => unknown).bind(source);
  let n = 0;
  source.listSince = async (...asked: unknown[]) => {
    n += 1;
    if (isShut((asked[0] as { path: string }).path)) throw new Error('403 not this one now');
    return listSince(...asked);
  };
  return () => n;
};

function outlook(): Account {
  const [TENANT, MAPPING] = [asTenantId('00920030-e29b-41d4-a716-446655440001'), asMappingId('00920030-e29b-41d4-a716-446655440002')];
  const graph = new FakeGraphDelta();
  const answer = (text: string) => ({ status: 200, body: text, bodyBytes: new TextEncoder().encode(text), headers: {} });
  const folders = { inbox: 'Inbox', work: 'Work' } as const;
  const feed = (folder: keyof typeof folders) => `/mailFolders/${folder}-id/messages`;
  graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, answer(JSON.stringify({ value: Object.entries(folders).map(([id, displayName]) => ({ id: `${id}-id`, displayName })) })));
  for (const folder of ['inbox', 'work'] as const) graph.collection(feed(folder));
  const token: TokenProvider = { getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }) } as never;
  const source = new GraphMailSource(token, 'tenant', undefined, { httpClient: graph.client });
  const listings = watched(source, (path) => account.closed && path === 'Work');
  const [target, ledger, cursors] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore()];
  const account: Account = {
    cursors,
    target,
    refuses: undefined,
    closed: false,
    put: (id) => {
      graph.put(feed('inbox'), { id, internetMessageId: `<${id}@example.org>`, receivedDateTime: '2026-12-31T09:00:00Z', isRead: true });
      graph.routes.set(`${FAKE_GRAPH_BASE}/messages/${id}/$value`, answer(`Message-ID: <${id}@example.org>\r\nSubject: x\r\n\r\nbody\r\n`));
    },
    remove: (id) => graph.remove(feed('inbox'), id),
    pass: async (more = undefined) => {
      const done = await runShadowPass({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, concurrency: 1, ...more });
      return { created: done.created, failed: (await ledger.listFailures(TENANT, MAPPING, 'email')).length };
    },
    offered: async () => (await ledger.listDeletions(TENANT, MAPPING, 'email')).length,
    hasThePlace: () => target.mailboxNames().includes('Inbox'),
    throwsAwayThePlace: () => target.loseMailbox('Inbox'),
    kept: () => keysOf(cursors),
    ...again(cursors, TENANT, MAPPING, 'email'),
    listings,
    refusesItsLink: (how) =>
      void graph.refused.set(
        graph.tokenOf(feed('inbox')),
        how === 'too old' ? tokenGone(`${FAKE_GRAPH_BASE}${feed('inbox')}/delta`) : graphErrorAnswer(403, 'ErrorAccessDenied', 'Access is denied.'),
      ),
  };
  const upsert = target.upsertEmail.bind(target);
  target.upsertEmail = async (...sent) => {
    if (account.refuses !== undefined && sent[1].item.messageId.includes(account.refuses)) throw new Error('this one is not allowed here');
    return upsert(...sent);
  };
  return account;
}

function calendars(make: () => ReturnType<(typeof KINDS)[number][1]>): Account {
  const old = make();
  const m = ofCalendars(old);
  const listings = watched(old.source as never, (path) => account.closed && path === old.pathOf('Team'));
  const account: Account = {
    cursors: m.cursors,
    refuses: undefined,
    closed: false,
    put: (id) => old.put('Mine', id),
    remove: (id) => old.remove('Mine', id),
    pass: () => m.pass(),
    offered: async () => (await m.offered()).length,
    hasThePlace: () => m.target.calendars.has('Mine'),
    throwsAwayThePlace: () => m.target.loseCalendar('Mine'),
    kept: () => keysOf(m.cursors),
    ...again(m.cursors, CALENDAR_TENANT, CALENDAR_MAPPING, old.tasks ? 'task' : 'calendar'),
    listings,
  };
  const upsert = m.target.upsertCalendarEvent.bind(m.target);
  m.target.upsertCalendarEvent = async (...sent) => {
    if (account.refuses !== undefined && sent[1].item.uid === account.refuses) throw new Error('this one is not allowed here');
    return upsert(...sent);
  };
  return account;
}

function addressBooks(): Account {
  const old = BOOK_KINDS[0]![1]();
  const m = ofBooks(old);
  const listings = watched(m.source as never, (path) => account.closed && path === old.pathOf('Work'));
  const itsPlace = () => [...m.account.collections].find(([, { name }]) => name === 'Contacts')?.[0];
  const account: Account = {
    cursors: m.cursors,
    refuses: undefined,
    closed: false,
    put: (id) => old.put('Contacts', id, '06 1'),
    remove: (id) => old.remove('Contacts', id),
    pass: () => m.pass(),
    offered: async () => (await m.offered()).length,
    hasThePlace: () => itsPlace() !== undefined,
    throwsAwayThePlace: () => void m.account.collections.delete(itsPlace()!),
    kept: () => keysOf(m.cursors),
    ...again(m.cursors, BOOK_TENANT, BOOK_MAPPING, 'contact'),
    listings,
  };
  const upsert = m.target.upsertContact.bind(m.target);
  m.target.upsertContact = async (...sent) => {
    if (account.refuses !== undefined && sent[1].item.uid === account.refuses) throw new Error('this one is not allowed here');
    return upsert(...sent);
  };
  return account;
}

describe.each<[string, () => Account]>([
  ['mail at Microsoft', outlook],
  ['appointments at Google', () => calendars(KINDS[0]![1])],
  ['tasks at a Nextcloud', () => calendars(TASK_KINDS[0]![1])],
  ['contacts at a Nextcloud', addressBooks],
])('%s', (_what, make) => {
  const beside = (key: string) => key.includes('before-it-started-over');

  it('thrown away while another one in its folder cannot be copied yet, it is asked about', async () => {
    const account = make();
    account.put('goes');
    account.put('refused');
    account.refuses = 'refused';
    expect(await account.pass()).toMatchObject({ created: 1, failed: 1 });

    account.remove('goes');
    expect(await account.pass()).toMatchObject({ created: 0, failed: 1 });
    expect(await account.offered()).toBe(1);

    // The folder has a cursor of its own, once it can be read to its end. Nothing is kept beside it then.
    account.refuses = undefined;
    account.put('another');
    await account.pass();
    account.remove('another');
    await account.pass();
    expect(await account.offered()).toBe(2);
    expect(account.kept().filter(beside)).toEqual([]);
  });

  it('thrown away before its folder starts over, it is asked about', async () => {
    const account = make();
    account.put('goes');
    account.put('stays');
    await account.pass();
    await account.startsOver();
    await account.pass();
    expect(account.kept().filter(beside).length, 'or this says nothing').toBeGreaterThan(0);

    account.remove('goes');
    expect(await account.pass()).toMatchObject({ created: 0 });
    expect(await account.offered()).toBe(1);
    await account.pass();
    expect(account.kept().filter(beside)).toEqual([]);
    expect(await account.offered()).toBe(1);
  });

  it('thrown away before its folder starts over, and heard by a pass that could not read them all, it is asked about', async () => {
    const account = make();
    account.put('goes');
    account.put('stays');
    await account.pass();
    await account.startsOver();
    await account.pass();
    account.remove('goes');
    // What is not seen anywhere may be in the one that was not read.
    account.closed = true;
    await account.pass();
    expect(await account.offered()).toBe(0);
    account.closed = false;
    await account.pass();
    expect(await account.offered()).toBe(1);
  });

  it('thrown away between the last pass and a press on *Try again*, it is asked about (0092 T45)', async () => {
    const account = make();
    account.put('goes');
    account.put('stays');
    for (let time = 0; time < 2; time += 1) await account.pass();
    account.remove('goes');
    // Pressed twice, for two that could not be copied.
    for (let time = 0; time < 2; time += 1) await account.triesAgain();
    expect(await account.pass()).toMatchObject({ created: 0 });
    expect(await account.offered()).toBe(1);
    for (let time = 0; time < 2; time += 1) await account.pass();
    expect([await account.offered(), account.kept().filter(beside)]).toEqual([1, []]);
  });

  it('thrown away after a first copy that was cut off, for the computer was switched off, it is asked about (0092 T45)', async () => {
    const account = make();
    account.put('goes');
    account.put('stays');
    // Everything is copied, and before the pass puts down how far it read the folder it is gone.
    const set = account.cursors.set.bind(account.cursors);
    account.cursors.set = (...asked) => (isACollectionsCursor(asked[2]) ? new Promise(() => undefined) : set(...asked));
    const isCutOff = new Promise((resolve) => setTimeout(resolve, 60, 'cut off'));
    expect(await Promise.race([account.pass(), isCutOff])).toBe('cut off');
    account.cursors.set = set;
    account.remove('goes');
    expect(await account.pass()).toMatchObject({ created: 0 });
    expect(await account.offered()).toBe(1);
    for (let time = 0; time < 2; time += 1) await account.pass();
    expect([await account.offered(), account.kept().filter(beside)]).toEqual([1, []]);
  });

  it('a folder that was emptied since is read as any other, once it has started over', async () => {
    const account = make();
    account.put('goes');
    await account.pass();
    account.remove('goes');
    await account.pass();
    await account.pass();
    const before = account.listings();
    await account.pass();
    const each = account.listings() - before;
    await account.startsOver();
    for (let time = 0; time < 3; time += 1) await account.pass();
    expect(account.kept().filter(beside)).toEqual([]);

    account.put('new');
    const then = account.listings();
    expect(await account.pass()).toMatchObject({ created: 1 });
    expect(account.listings() - then).toBe(each);
    expect(await account.offered()).toBe(1);
  });

  it('what its owner threw away of it in the new account does not come back empty, when it starts over', async () => {
    const account = make();
    account.put('one');
    await account.pass();
    expect(account.hasThePlace(), 'or this says nothing').toBe(true);
    account.throwsAwayThePlace();
    await account.startsOver();
    for (let time = 0; time < 3; time += 1) expect(await account.pass()).toMatchObject({ created: 0 });
    expect(account.hasThePlace()).toBe(false);
  });

  it('a folder that starts over and lost nothing asks nothing, and one that is empty is not asked about twice', async () => {
    const account = make();
    account.put('stays');
    await account.pass();
    const each = account.listings();
    await account.startsOver();
    await account.pass();
    await account.pass();
    await account.pass();
    expect(await account.offered()).toBe(0);
    expect(account.kept().filter(beside)).toEqual([]);

    const before = account.listings();
    await account.pass();
    expect(account.listings() - before).toBe(each);
  });
});

describe('a folder that starts over twice', () => {
  it('is asked what left it since the last time', async () => {
    const store = new MemoryCursorStore();
    const [TENANT, MAPPING] = [asTenantId('00920030-e29b-41d4-a716-446655440011'), asMappingId('00920030-e29b-41d4-a716-446655440012')];
    const ofPass = () => new WhatLeftMeanwhile(store, TENANT, MAPPING, true);
    const asked: string[] = [];
    const since = async (before: { readonly value: string }) => (asked.push(before.value), []);
    await ofPass().tellTheNext('INBOX', { value: '1' });

    // Read from its beginning with a cursor of its own again, and then told to start over once more.
    const second = ofPass();
    expect(await second.startsOver('INBOX')).toBe(true);
    await second.of('INBOX', { value: '2' }, since);
    await second.tellTheNext('INBOX', { value: '2' });
    await second.settle(() => true);
    const third = ofPass();
    expect(await third.startsOver('INBOX')).toBe(true);
    await third.of('INBOX', { value: '3' }, since);
    await third.settle(() => true);
    expect(asked).toEqual(['1', '2']);
    expect(await ofPass().startsOver('INBOX')).toBe(false);
  });
});

describe('mail at Microsoft, of a first copy that takes more than one pass', () => {
  it('thrown away between the two, it is asked about', async () => {
    const account = outlook();
    for (const id of ['first', 'second', 'third']) account.put(id);
    // The pass's time is up once it has written one.
    let written = 0;
    const upsert = account.target!.upsertEmail.bind(account.target);
    account.target!.upsertEmail = async (...sent) => ((written += 1), upsert(...sent));
    expect(await account.pass({ deadline: 1, now: () => (written > 0 ? 2 : 0) })).toMatchObject({ created: 1 });

    account.remove('first');
    expect(await account.pass()).toMatchObject({ created: 2 });
    expect(await account.offered()).toBe(1);
  });
});

describe('mail at Microsoft, which does not take the link from before any more', () => {
  it.each(['too old', 'not now'] as const)('is read from its beginning all the same, and nothing fails for it (%s)', async (how) => {
    const account = outlook();
    account.put('goes');
    account.put('stays');
    await account.pass();
    await account.startsOver();
    await account.pass();
    account.refusesItsLink!(how);
    account.remove('goes');
    account.put('new');
    expect(await account.pass()).toEqual({ created: 1, failed: 0 });
    account.remove('stays');
    await account.pass();
    expect(await account.offered(), 'the one that went in between is not known, and the next one is').toBe(1);
  });
});
