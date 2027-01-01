// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * EVENTS AND TASKS IN ONE CALENDAR (0092 T31, 2027-01-01).
 *
 * *New calendar with task list*, a Nextcloud calls it, and one that another program made there without a word of what
 * it is for holds both as well. With *Calendars* and *Tasks* both ticked, such a calendar is read twice in a pass: for
 * its events, and then for its tasks. Both kept what they had read up to in the same place. So the second heard that
 * nothing had changed: no task of that calendar ever arrived, and none was on any list. An event that was made between
 * the two readings was lost the same way.
 *
 * A folder of files with the name of a folder of mail did the same to it. Outlook names what left a folder once, and since
 * a cursor: with the other one in its place, nothing that was thrown away in that folder was ever asked about.
 *
 * Over the real passes, with the real readers of calendars and of Outlook.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, type FileSource, type FileTargetWriter, oldMovesAskedKey, type TokenProvider } from '@openmig/shared';
import { CalDAVSource } from '../../connectors/src/caldav-source.ts';
import { FAKE_CALDAV_URL, FAKE_HOME, GoogleLikeCalDav } from '../../connectors/src/__testing__/google-like-caldav.ts';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphMailSource } from '../../connectors/src/graph-mail-source.ts';
import { NewAccount } from './__testing__/calendars.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';
import { runCalendarSync, runFileSync, runTaskSync } from './dav-sync.ts';
import { runShadowPass } from './reconcile.ts';

const TENANT = asTenantId('00920031-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00920031-e29b-41d4-a716-446655440002');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

function migration() {
  const old = new GoogleLikeCalDav();
  old.holds = 'both';
  const personal = old.addCalendar('personal', 'Personal');
  const of = (component: 'VEVENT' | 'VTODO') => {
    const source = new CalDAVSource({ url: FAKE_CALDAV_URL, username: 'noor@example.com', password: 'app-password', component }, { httpClient: old.client });
    (source as unknown as { calendarHomeSet: string }).calendarHomeSet = FAKE_HOME;
    return source;
  };
  const [target, ledger, cursors] = [new NewAccount(), new MemoryLedger(), new MemoryCursorStore()];
  let switched = false;
  const said = () => ({
    tenantId: TENANT,
    mappingId: MAPPING,
    target,
    ledger,
    cursors,
    sourceIsAuthorityOnExistence: !switched,
    stillTheAuthority: async () => !switched,
  });
  const events = () => runCalendarSync({ ...said(), source: of('VEVENT') });
  const tasks = () => runTaskSync({ ...said(), source: of('VTODO') });
  return {
    cursors,
    target,
    events,
    tasks,
    /** As a pass does them: its events, and then its tasks. `between` is what its owner does meanwhile. */
    pass: async (between?: () => void) => {
      const first = await events();
      between?.();
      return { events: first, tasks: await tasks() };
    },
    switches: () => void (switched = true),
    /** One more calendar, by its path. */
    calendar: (name: string) => old.addCalendar(name.toLowerCase(), name),
    event: (uid: string, at = personal) => void old.add(at, uid, uid, 'VEVENT'),
    task: (uid: string, at = personal) => void old.add(at, uid, uid, 'VTODO'),
    change: (uid: string, title: string) => old.change(personal, uid, title),
    remove: (uid: string) => void old.remove(personal, uid),
    holds: () => [...target.copies].map(([at, { title }]) => `${at.split('/')[1]}: ${title}`).sort(),
    stands: () => [...target.copies.keys()].sort(),
    offered: async () => [
      (await ledger.listDeletions(TENANT, MAPPING, 'calendar')).length,
      (await ledger.listDeletions(TENANT, MAPPING, 'task')).length,
    ],
    /** How many of them were fetched since the last time this was asked. */
    fetched: () => {
      const all = old.askedOf('calendar-multiget').reduce((sum, { hrefs }) => sum + ((hrefs as number | undefined) ?? 0), 0);
      const since = all - before;
      before = all;
      return since;
    },
    /** The one place that earlier versions kept for both, and what came into it since. */
    sharedPlace: personal,
  };
}
let before = 0;
beforeEach(() => void (before = 0));

describe('a calendar that holds events and tasks', () => {
  it('has both in the new account, and what comes later as well', async () => {
    const m = migration();
    m.event('dentist');
    m.task('buy milk');
    const first = await m.pass();
    expect([first.events.created, first.tasks.created]).toEqual([1, 1]);

    m.event('dinner');
    m.task('call the bank');
    await m.pass();
    m.change('dentist', 'dentist, an hour later');
    m.change('buy milk', 'buy milk and bread');
    await m.pass();
    expect(m.holds()).toEqual(['buy milk: buy milk and bread', 'call the bank: call the bank', 'dentist: dentist, an hour later', 'dinner: dinner']);
  });

  it('has what was made between the two readings', async () => {
    const m = migration();
    m.event('dentist');
    m.task('buy milk');
    await m.pass();
    await m.pass(() => {
      m.event('lunch');
      m.task('call the bank');
    });
    await m.pass();
    expect(m.holds().map((copy) => copy.split(':')[0])).toEqual(['buy milk', 'call the bank', 'dentist', 'lunch']);
  });

  it('asks about one that was thrown away, of either kind', async () => {
    const m = migration();
    m.event('dentist');
    m.task('buy milk');
    await m.pass();
    m.remove('dentist');
    m.remove('buy milk');
    await m.pass();
    expect(await m.offered()).toEqual([1, 1]);
  });

  it('has a task that is in another list too, also when that calendar is made after the switch', async () => {
    const m = migration();
    m.task('buy milk');
    await m.pass();
    m.switches();
    await m.pass();
    const club = m.calendar('Club');
    m.event('party', club);
    for (const task of ['buy milk', 'bake a cake']) m.task(task, club);
    m.task('bake a cake');
    for (let time = 0; time < 3; time += 1) await m.pass();
    expect(m.stands()).toEqual(['Club/bake a cake', 'Club/buy milk', 'Club/party', 'Personal/bake a cake', 'Personal/buy milk']);
  });

  it('with no task in it is not read from its beginning on every pass', async () => {
    const m = migration();
    for (const day of ['mon', 'tue', 'wed']) m.event(day);
    await m.pass();
    m.fetched();
    for (let time = 0; time < 3; time += 1) await m.pass();
    expect(m.fetched()).toBe(0);
    m.task('buy milk');
    await m.pass();
    expect(m.holds()).toContain('buy milk: buy milk');
  });
});

describe('a migration that an earlier version began', () => {
  /** That version: the tasks read from where the events were read up to, so they heard nothing, and now neither do we. */
  async function begun() {
    const m = migration();
    m.event('dentist');
    m.task('buy milk');
    await m.events();
    m.task('call the bank');
    await m.events();
    expect(m.holds(), 'or this says nothing').toEqual(['dentist: dentist']);
    return m;
  }

  it('has the tasks that never came, from the first pass on', async () => {
    const m = await begun();
    expect((await m.pass()).tasks.created).toBe(2);
    expect(m.holds()).toHaveLength(3);
  });

  it('has the events that the reading for tasks had heard of in their place, once it reads everything again', async () => {
    const m = await begun();
    // The reading for tasks went past it, and nobody else ever heard of it.
    m.event('lunch');
    const read = await m.cursors.get(TENANT, MAPPING, m.sharedPlace);
    await m.cursors.set(TENANT, MAPPING, m.sharedPlace, { value: read!.value.replace(/\d+$/, (at) => String(Number(at) + 1)) });
    await m.cursors.forget(TENANT, MAPPING, oldMovesAskedKey('calendar'));
    await m.pass();
    await m.pass();
    expect(m.holds()).toContain('lunch: lunch');
  });

  it('asks about a task that was thrown away right before', async () => {
    const m = await begun();
    await m.pass();
    m.remove('buy milk');
    await m.pass();
    expect(await m.offered()).toEqual([0, 1]);
  });
});

describe('a folder of files with the name of a folder of mail', () => {
  it('leaves that one where it was: nothing is read twice, and what was thrown away is asked about', async () => {
    const graph = new FakeGraphDelta();
    const feed = '/mailFolders/archive-id/messages';
    const answer = (text: string) => ({ status: 200, body: text, bodyBytes: new TextEncoder().encode(text), headers: {} });
    graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, answer(JSON.stringify({ value: [{ id: 'archive-id', displayName: 'Archive' }] })));
    graph.collection(feed);
    for (const id of ['goes', 'stays']) {
      graph.put(feed, { id, internetMessageId: `<${id}@example.org>`, receivedDateTime: '2026-12-31T09:00:00Z', isRead: true });
      graph.routes.set(`${FAKE_GRAPH_BASE}/messages/${id}/$value`, answer(`Message-ID: <${id}@example.org>\r\nSubject: x\r\n\r\nbody\r\n`));
    }
    const token: TokenProvider = { getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }) } as never;
    const mail = new GraphMailSource(token, 'tenant', undefined, { httpClient: graph.client });
    const given: Array<string | undefined> = [];
    const files = {
      listFolders: async () => [{ path: 'Archive' }],
      listSince: async ({ path }: { path: string }, cursor?: { value: string }) => (given.push(cursor?.value), { items: [], unmarked: [{ item: { path: 'Archive/a.txt' } }], nextCursor: { value: `full-listing:${path}` } }),
    } as unknown as FileSource;
    const target: FileTargetWriter = { ensureDirectory: async () => 'Archive', upsertFile: async () => ({ targetId: 'x', created: true }), findFileByNaturalKey: async () => undefined } as unknown as FileTargetWriter;
    const ledger = new MemoryLedger();
    const said = { tenantId: TENANT, mappingId: MAPPING, ledger, cursors: new MemoryCursorStore(), sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
    const copies = new MemoryTarget();
    const pass = async () => {
      const done = await runShadowPass({ ...said, source: mail, target: copies });
      await runFileSync({ ...said, source: files, target });
      return done;
    };
    expect(await pass()).toMatchObject({ created: 2 });
    expect(await pass()).toMatchObject({ scanned: 0, created: 0 });
    graph.remove(feed, 'goes');
    await pass();
    expect(await ledger.listDeletions(TENANT, MAPPING, 'email')).toHaveLength(1);
    expect(given, 'and the files are given their own').toEqual([undefined, 'full-listing:Archive', 'full-listing:Archive']);
  });
});
