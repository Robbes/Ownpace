// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * FROM A CURSOR, A CALENDAR'S LISTING IS ONE OF TWO THINGS (0092 T14, 2026-12-31).
 *
 * Either it names what changed since, and in `removed` all that left. Or it is of the whole
 * calendar, and says so with `startedOver`. An appointment in two calendars is told from one that
 * moved by it: a listing that is neither, and is silent about it, would make the pass believe that
 * an appointment is still where it no longer is. Lists of tasks are held to the same (T18).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarFolder, CalendarSource, SyncCursor, TokenProvider } from '@openmig/shared';
import { CalDAVSource } from './caldav-source.ts';
import type { HttpClient } from './dav-http.types.ts';
import { GoogleTasksSource } from './google-tasks-source.ts';
import { GraphCalendarSource } from './graph-calendar-source.ts';
import type { GraphEvent } from './graph-calendar-source.types.ts';
import { GraphTodoSource } from './graph-todo-source.ts';
import { fakeGraphCalendars, type FakeCalendar } from './__testing__/graph-calendar-fake.ts';
import { FAKE_CALDAV_URL, FAKE_HOME, GoogleLikeCalDav } from './__testing__/google-like-caldav.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

const token = { accessToken: 't', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 };
const tokens = { getToken: async () => token, refresh: async () => token } as unknown as TokenProvider;

/** A calendar with three appointments, its source, and how often `sync-collection` is refused. */
function caldav() {
  const server = new GoogleLikeCalDav();
  const path = server.addCalendar('mine', 'Mine');
  for (const uid of ['a', 'b', 'c']) server.add(path, uid);
  const refuses = { syncCollection: false };
  const source = new CalDAVSource(
    { url: FAKE_CALDAV_URL, username: 'owner@example.com', password: 'app-password' },
    {
      httpClient: {
        request: (options) =>
          refuses.syncCollection && String(options.body).includes('sync-collection')
            ? Promise.resolve({ status: 501, headers: {}, body: 'not here' })
            : server.client.request(options),
      },
    },
  );
  (source as unknown as { calendarHomeSet: string }).calendarHomeSet = FAKE_HOME;
  return { server, path, source, refuses, folder: { path, name: 'Mine' } as CalendarFolder };
}

const listed = async (source: CalendarSource, folder: CalendarFolder, cursor?: SyncCursor) => {
  const { items, removed, startedOver, nextCursor } = await source.listSince(folder, cursor);
  return { uids: items.map(({ item }) => item.uid).sort(), removed: removed?.length ?? 0, startedOver, nextCursor };
};

describe('a CalDAV calendar', () => {
  it('names what changed and what left since its token, and does not call that the whole', async () => {
    const { server, path, source, folder } = caldav();
    const first = await listed(source, folder);
    expect(first).toMatchObject({ uids: ['a', 'b', 'c'], startedOver: undefined });
    server.change(path, 'a', 'Changed');
    server.remove(path, 'b');
    const second = await listed(source, folder, first.nextCursor);
    expect(second).toMatchObject({ uids: ['a'], removed: 1, startedOver: undefined });
    expect(await listed(source, folder, second.nextCursor)).toMatchObject({ uids: [], removed: 0, startedOver: undefined });
  });

  it('is whole again after a token that the server refused, and says so', async () => {
    const { server, path, source, folder } = caldav();
    const first = await listed(source, folder);
    server.remove(path, 'b');
    server.refusedTokens.add('tok:mine:3');
    expect(await listed(source, folder, first.nextCursor)).toMatchObject({ uids: ['a', 'c'], startedOver: true });
  });

  it('is whole every time at a server that knows no sync-collection, and says so', async () => {
    const { server, path, source, folder, refuses } = caldav();
    refuses.syncCollection = true;
    const first = await listed(source, folder);
    server.remove(path, 'b');
    expect(await listed(source, folder, first.nextCursor)).toMatchObject({ uids: ['a', 'c'], removed: 0, startedOver: true });
  });

  it('is whole where the report failed for once, and where members came without their data', async () => {
    const { server, path, source, folder, refuses } = caldav();
    const first = await listed(source, folder);
    refuses.syncCollection = true;
    const second = await listed(source, folder, first.nextCursor);
    expect(second).toMatchObject({ uids: ['a', 'b', 'c'], startedOver: true });
    refuses.syncCollection = false;
    server.change(path, 'a', 'Changed');
    server.multigetLeavesOut.add(server.hrefOf(path, 'a'));
    const third = await listed(source, folder, (await listed(source, folder)).nextCursor);
    expect(third.startedOver, 'nothing changed since that token').toBeUndefined();
    server.change(path, 'a', 'Changed again');
    expect(await listed(source, folder, third.nextCursor)).toMatchObject({ uids: ['a', 'b', 'c'], startedOver: true });
  });
});

it('a calendar at Microsoft is listed whole every time, says so, and names what left', async () => {
  const event = (uid: string) =>
    ({
      id: `id-${uid}`,
      iCalUId: uid,
      changeKey: 'ck-1',
      subject: uid,
      body: { contentType: 'text', content: '' },
      start: { dateTime: '2026-12-01T10:00:00.0000000', timeZone: 'UTC' },
      end: { dateTime: '2026-12-01T11:00:00.0000000', timeZone: 'UTC' },
      type: 'singleInstance',
    }) as unknown as GraphEvent;
  const calendar: FakeCalendar = { id: 'c1', name: 'Mine', events: ['a', 'b', 'c'].map(event) };
  const source = new GraphCalendarSource(tokens, 'example.onmicrosoft.com', {}, { httpClient: fakeGraphCalendars([calendar]).client });
  const [folder] = await source.listFolders();
  const first = await listed(source, folder!);
  expect(first).toMatchObject({ uids: ['a', 'b', 'c'], startedOver: undefined });
  calendar.events = calendar.events.filter(({ id }) => id !== 'id-b');
  expect(await listed(source, folder!, first.nextCursor)).toMatchObject({ uids: ['a', 'c'], removed: 1, startedOver: true });
});

describe.each([
  ['Google', (request: HttpClient['request']) => new GoogleTasksSource(tokens, 'tenant', undefined, { httpClient: { request } })],
  ['Microsoft', (request: HttpClient['request']) => new GraphTodoSource(tokens, 'tenant', undefined, { httpClient: { request } })],
] as const)('a list of tasks at %s', (_name, make) => {
  it('is listed whole every time, and says so', async () => {
    const source = make(({ url }) => {
      const held = /\/lists\/[^/]+\/tasks/.test(url)
        ? ['a', 'b', 'c'].map((id) => ({ id, title: id, updated: '2026-12-01T10:00:00Z', status: 'notStarted' }))
        : [{ id: 'l1', title: 'Mine', displayName: 'Mine' }];
      return Promise.resolve({ status: 200, headers: {}, body: JSON.stringify({ items: held, value: held }) });
    });
    const [folder] = await source.listFolders();
    const first = await source.listSince(folder!);
    expect(first.items).toHaveLength(3);
    expect(first.startedOver).toBeUndefined();
    const second = await source.listSince(folder!, first.nextCursor);
    expect(second.items).toHaveLength(3);
    expect(second.startedOver).toBe(true);
  });
});
