// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * EVENTS AND TASKS IN ONE CALENDAR (0092 T31, 2027-01-01).
 *
 * The first calendar that a Nextcloud makes for somebody holds both, and so does any it makes without being told
 * otherwise. With *Calendars* and *Tasks* both ticked, that calendar is read twice in a pass: for its events, and then
 * for its tasks. Both kept what they had read up to in the same place. So the second heard that nothing had changed:
 * no task of that calendar ever arrived, and none was on any list. An event that was made between the two readings was
 * lost the same way.
 *
 * Over the real passes, with the real reader.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, oldMovesAskedKey } from '@openmig/shared';
import { CalDAVSource } from '../../connectors/src/caldav-source.ts';
import { FAKE_CALDAV_URL, FAKE_HOME, GoogleLikeCalDav } from '../../connectors/src/__testing__/google-like-caldav.ts';
import { NewAccount } from './__testing__/calendars.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';
import { runCalendarSync, runTaskSync } from './dav-sync.ts';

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
  const said = {
    tenantId: TENANT,
    mappingId: MAPPING,
    target,
    ledger,
    cursors,
    sourceIsAuthorityOnExistence: true,
    stillTheAuthority: async () => true,
  };
  const events = () => runCalendarSync({ ...said, source: of('VEVENT') });
  const tasks = () => runTaskSync({ ...said, source: of('VTODO') });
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
    event: (uid: string) => void old.add(personal, uid, uid, 'VEVENT'),
    task: (uid: string) => void old.add(personal, uid, uid, 'VTODO'),
    change: (uid: string, title: string) => old.change(personal, uid, title),
    remove: (uid: string) => void old.remove(personal, uid),
    holds: () => [...target.copies].map(([at, { title }]) => `${at.split('/')[1]}: ${title}`).sort(),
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
