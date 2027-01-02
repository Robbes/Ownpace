// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FOLDER THAT IS ANOTHER ONE BY NOW STAYS (workplan 0190 T10, 2027-01-02).
 *
 * At the end of starting over each folder goes that we made and that is empty. It was known by its id or its path alone. But its owner can give ours another
 * name, or throw it away and make one of that name for something of their own. And an account that is set up anew gives out the same small ids again, so
 * that the id of ours is the mailbox that somebody made there for what is to come. Each of those went, without a question.
 *
 * Now what was written down when it was made has to be what is there. One with another name stays. One that goes by the name of an old folder is asked about
 * by that name, as every folder is of which nobody knows who made it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answerStartOverPlaces, asMappingId, asTenantId, confirmStartOver, hasAnotherName, orderStartOver, readStartOver, type DiscoveryDomain } from '@openmig/shared';
import { mailAccountOverJmap } from '../../connectors/src/__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { webdavFiles } from './__testing__/file-accounts.ts';
import { Imap } from './__testing__/mailboxes-with-letters.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';
import { startingOver } from './__testing__/start-over.ts';
import { runFileSync } from './dav-sync.ts';
import { runShadowPass } from './reconcile.ts';
import { carryOutStartOver } from './start-over.ts';
import { readTheOldAccount, type DepsOfAPass } from './what-the-old-account-holds.ts';

beforeEach(() => {
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('of three folders that we made, one', () => {
  async function copied() {
    const all = startingOver();
    for (const path of ['Photos/a.txt', 'Work/2024/b.txt']) all.put(path);
    await all.pass();
    return all;
  }

  it('that its owner calls something else by now stays, and nobody is asked about it', async () => {
    const all = await copied();
    all.state.called.set('Photos', 'Our garden');
    const told = await all.startsOver();
    expect([[...all.folders], told.removed?.places, told.places]).toEqual([['Photos'], 2, undefined]);
  });

  it('that they threw away and made anew stays, is asked about by its name, and goes once they say so', async () => {
    const all = await copied();
    all.state.anew.add('Photos');
    const { removed, places } = await all.startsOver();
    expect([[...all.folders], removed?.places, places]).toEqual([['Photos'], 2, [{ domain: 'file', id: 'Photos', name: 'Photos' }]]);
    await answerStartOverPlaces(all.of, places!, all.now());
    await all.carryOut();
    expect([[...all.folders], (await all.told())?.removed?.places]).toEqual([[], 3]);
  });

  it('that gets another name after they said that it may go stays all the same', async () => {
    const all = await copied();
    all.state.anew.add('Photos');
    const { places } = await all.startsOver();
    await answerStartOverPlaces(all.of, places!, all.now());
    all.state.called.set('Photos', 'Our garden');
    await all.carryOut();
    expect([[...all.folders], await all.told()]).toEqual([['Photos'], expect.objectContaining({ state: 'ended' })]);
  });
});

it('a name is another one by its letters, and not by how an accent was put together or by a space around it', () => {
  for (const same of ['Café', 'Cafe\u0301', ' Café ', '', undefined]) expect([same, hasAnotherName(same, 'Café')]).toEqual([same, false]);
  for (const other of ['café', 'Cafe', 'Café 2']) expect([other, hasAnotherName(other, 'Café')]).toEqual([other, true]);
  expect(hasAnotherName('Café', undefined)).toBe(false);
});

describe('with the writers themselves', () => {
  const of = { tenantId: asTenantId('0190b1b1-e29b-41d4-a716-446655440001'), mappingId: asMappingId('0190b1b1-e29b-41d4-a716-446655440002') };
  const books = () => {
    const [ledger, cursors] = [new MemoryLedger(), new MemoryCursorStore()];
    ledger.cursors = cursors;
    return { ...of, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
  };
  /** Pressed, counted, confirmed and carried out, by somebody who changes nothing meanwhile. */
  async function startsOver(domain: DiscoveryDomain, { ledger, cursors }: ReturnType<typeof books>, deps: () => DepsOfAPass & { readonly target: unknown }) {
    const order = { cursors, ...of };
    const open = async () => {
      const its = deps();
      return { read: (until: number) => readTheOldAccount(domain, its, { until }), target: its.target, close: async () => undefined };
    };
    const run = () => carryOutStartOver({ ...order, ledger, beforeEverySwitch: async () => true, open }, Date.now() + 3_600_000);
    await orderStartOver(order, { kinds: [domain] }, new Date());
    await run();
    const counted = (await readStartOver(order))!.counted!;
    await confirmStartOver(order, { countedAt: counted.at, goes: counted.goes }, new Date());
    await run();
    return (await readStartOver(order))!;
  }

  it('an account over JMAP that was set up anew: the id of a mailbox that we made is that of an empty one of its owner', async () => {
    const old = new Imap();
    old.put('INBOX', '<a@mail.example>', 'one');
    old.put('Work', '<b@mail.example>', 'two');
    const its = books();
    const login = 'set-up-anew@example.com';
    let server = mailAccountOverJmap({ login });
    vi.stubGlobal('fetch', ((...asked: Parameters<typeof fetch>) => server.fetch(...asked)) as typeof fetch);
    const deps = () => ({ ...its, source: old, target: new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: login, password: 'pw' }) }) as unknown as DepsOfAPass & { readonly target: unknown };
    await runShadowPass(deps() as Parameters<typeof runShadowPass>[0]);
    const [work] = await its.ledger.placesMade(of.tenantId, of.mappingId, 'email');
    expect(work).toMatchObject({ name: 'Work' });

    server = mailAccountOverJmap({ login });
    const theirs = server.folder('Invoices 2027');
    expect(theirs, 'the same id').toBe(work!.targetId);
    const told = await startsOver('email', its, deps);
    expect([server.folders().includes(theirs), told.removed?.places, told.places]).toEqual([true, 0, undefined]);
  });

  it('a folder at a Nextcloud that its owner threw away, and made once more for something of their own', async () => {
    const its = books();
    const account = webdavFiles(its, { keepsAccents: 'in one way' });
    const item = { path: 'Trips/b.txt', name: 'b.txt', isDirectory: false, size: 3, etag: 'e', modifiedAt: '2026-11-01T00:00:00Z', sourceRef: '2' };
    const source = {
      refStaysWithFile: true,
      listFolders: async () => [{ path: 'Trips', name: 'Trips' }],
      listSince: async () => ({ items: [{ item }], nextCursor: { value: 'c' } }),
      fetch: async () => ({ item, content: new TextEncoder().encode('abc') }),
    };
    const deps = () => ({ ...its, source, target: account.target() }) as unknown as DepsOfAPass & { readonly target: unknown };
    await runFileSync(deps() as Parameters<typeof runFileSync>[0]);
    account.throwsAway('Trips');
    account.makes('Trips');
    const told = await startsOver('file', its, deps);
    expect(account.folders()).toEqual(['Trips']);
    expect([told.removed?.places, told.places]).toEqual([0, [{ domain: 'file', id: '/Trips', name: 'Trips' }]]);
  });
});
