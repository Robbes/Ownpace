// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN APPOINTMENT IN TWO CALENDARS (0092 T14, 2026-12-31).
 *
 * Somebody sets one in the team's calendar and invites themselves. Then it is in their own
 * calendar as well, with the same UID. The ledger had one row for a UID, so the first calendar
 * got the copy, and the second was put on record as where the appointment had moved to. In the
 * new account it was missing from that one, and what changed there was never followed.
 *
 * Through the real pass, and the real readers of three kinds of old account:
 *
 *  1. **Google**, whose listing names what changed and what left since the last one;
 *  2. **a calendar server without that**, which lists the calendar whole on every pass;
 *  3. **Microsoft**, listed whole as well, with what left told by its absence.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  calendarNaturalKeyHash,
  OLD_MOVES_ASKED_KEY,
  placeKeyHash,
  type CalendarFolder,
  type CalendarSource,
  type CalendarsSetting,
  type CalendarTargetWriter,
  type LedgerRecord,
  type RawCalendarEvent,
  type RemovalResult,
  type TokenProvider,
  type UpsertOptions,
  type UpsertResult,
} from '@openmig/shared';
import { CalDAVSource } from '../../connectors/src/caldav-source.ts';
import { GraphCalendarSource } from '../../connectors/src/graph-calendar-source.ts';
import type { GraphEvent } from '../../connectors/src/graph-calendar-source.types.ts';
import { fakeGraphCalendars, type FakeCalendar } from '../../connectors/src/__testing__/graph-calendar-fake.ts';
import { FAKE_CALDAV_URL, FAKE_HOME, GoogleLikeCalDav } from '../../connectors/src/__testing__/google-like-caldav.ts';
import { applyDeletion } from './apply-deletion.ts';
import { runCalendarSync } from './dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0092e140-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0092e140-e29b-41d4-a716-446655440002');
const BOTH = 'meeting';

/** An old account's calendars, by the names Mine, Team and Club, in that order. */
interface OldAccount {
  /** A server without `sync-collection` names no removal, so nothing is ever offered from one. */
  readonly namesRemovals: boolean;
  readonly source: CalendarSource;
  /** What a row calls that calendar. */
  readonly pathOf: (calendar: string) => string;
  readonly put: (calendar: string, uid: string, title?: string) => void;
  readonly change: (calendar: string, uid: string, title: string) => void;
  readonly remove: (calendar: string, uid: string) => void;
}

function caldav(tokens: boolean): OldAccount {
  const server = new GoogleLikeCalDav();
  const paths = new Map(['Mine', 'Team', 'Club'].map((name) => [name, server.addCalendar(name.toLowerCase(), name)]));
  const source = new CalDAVSource(
    { url: FAKE_CALDAV_URL, username: 'owner@example.com', password: 'app-password' },
    {
      httpClient: {
        request: (options) =>
          !tokens && String(options.body).includes('sync-collection')
            ? Promise.resolve({ status: 501, headers: {}, body: 'not here' })
            : server.client.request(options),
      },
    },
  );
  (source as unknown as { calendarHomeSet: string }).calendarHomeSet = FAKE_HOME;
  const at = (calendar: string) => paths.get(calendar)!;
  return {
    namesRemovals: tokens,
    source,
    pathOf: at,
    put: (calendar, uid, title = uid) => void server.add(at(calendar), uid, title),
    change: (calendar, uid, title) => server.change(at(calendar), uid, title),
    remove: (calendar, uid) => void server.remove(at(calendar), uid),
  };
}

function microsoft(): OldAccount {
  const calendars: FakeCalendar[] = ['Mine', 'Team', 'Club'].map((name) => ({ id: `id-${name}`, name, events: [] }));
  const token = { accessToken: 't', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 };
  const tokens = { getToken: async () => token, refresh: async () => token } as unknown as TokenProvider;
  const source = new GraphCalendarSource(tokens, 'example.onmicrosoft.com', {}, { httpClient: fakeGraphCalendars(calendars).client });
  let n = 0;
  const at = (calendar: string) => calendars.find(({ name }) => name === calendar)!;
  const event = (calendar: string, uid: string, subject: string): GraphEvent =>
    ({
      id: `${uid}-in-${calendar}`,
      iCalUId: uid,
      changeKey: `ck-${(n += 1)}`,
      subject,
      body: { contentType: 'text', content: '' },
      start: { dateTime: '2026-12-01T10:00:00.0000000', timeZone: 'UTC' },
      end: { dateTime: '2026-12-01T11:00:00.0000000', timeZone: 'UTC' },
      isAllDay: false,
      isCancelled: false,
      type: 'singleInstance',
    }) as unknown as GraphEvent;
  return {
    namesRemovals: true,
    source,
    pathOf: (calendar) => `/calendars/id-${calendar}`,
    put: (calendar, uid, title = uid) => void at(calendar).events.push(event(calendar, uid, title)),
    change: (calendar, uid, title) => {
      at(calendar).events = at(calendar).events.map((e) => (e.iCalUId === uid ? event(calendar, uid, title) : e));
    },
    remove: (calendar, uid) => {
      at(calendar).events = at(calendar).events.filter((e) => e.iCalUId !== uid);
    },
  };
}

/** A new account that keeps each copy in its calendar, and asks no more than that calendar for one. */
class NewAccount implements CalendarTargetWriter {
  readonly copies = new Map<string, { readonly title: string; readonly version: string }>();
  private n = 0;

  ensureCalendar({ name = '' }: CalendarFolder): Promise<string> {
    return Promise.resolve(name);
  }

  upsertCalendarEvent(calendar: string, raw: RawCalendarEvent, options?: UpsertOptions): Promise<UpsertResult> {
    const targetId = `${calendar}/${raw.item.uid}`;
    if (this.copies.has(targetId) !== (options?.overwrite === true)) {
      return Promise.resolve(options?.overwrite ? { targetId, created: false, goneFromTarget: true } : { targetId, created: false, adopted: true });
    }
    const version = `"${(this.n += 1)}"`;
    this.copies.set(targetId, { title: /SUMMARY:([^\r\n]*)/.exec(raw.icalendar)?.[1] ?? '', version });
    return Promise.resolve({ targetId, created: options?.overwrite !== true, targetVersion: version });
  }

  findCalendarByNaturalKey(): Promise<string | undefined> {
    return Promise.resolve(undefined);
  }

  removeItem(targetId: string): Promise<RemovalResult> {
    this.copies.delete(targetId);
    return Promise.resolve({ kind: 'binned' } as RemovalResult);
  }
}

function migration(old: OldAccount, ledger = new MemoryLedger()) {
  const target = new NewAccount();
  const cursors = new MemoryCursorStore();
  const names = new Map(['Mine', 'Team', 'Club'].map((name) => [old.pathOf(name), name]));
  return {
    ledger,
    cursors,
    target,
    pass: (calendars?: CalendarsSetting) =>
      runCalendarSync({
        tenantId: TENANT,
        mappingId: MAPPING,
        source: old.source,
        target,
        ledger,
        cursors,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        ...(calendars ? { calendars } : {}),
      }),
    /** Each copy of an appointment in the new account, with its title. */
    holds: (uid: string) =>
      [...target.copies].filter(([at]) => at.endsWith(`/${uid}`)).map(([at, { title }]) => `${at.split('/')[0]}: ${title}`),
    press: (key: string) =>
      applyDeletion(
        {
          tenantId: TENANT,
          mappingId: MAPPING,
          domain: 'calendar',
          ledger,
          target,
          policy: 'apply_deletions',
          sourceIsAuthorityOnExistence: true,
          stillTheAuthority: async () => true,
        } as Parameters<typeof applyDeletion>[0],
        key,
      ),
    /** What *Moved in the old account* asks about. */
    moves: async () =>
      (await ledger.listMoves(TENANT, MAPPING, 'calendar'))
        .filter((move) => move.acknowledgedAt === undefined)
        .map((move) => `${names.get(move.from ?? '')} to ${names.get(move.to)}`),
    /** What *Deleted in the old account* asks about, by the calendar it was in. */
    offered: async () => {
      const rows = await ledger.listDeletions(TENANT, MAPPING, 'calendar');
      const found = await Promise.all(rows.map((row) => ledger.find(TENANT, MAPPING, 'calendar', row.naturalKeyHash)));
      return found.map((row) => names.get(row?.collection ?? '')).sort();
    },
  };
}

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});

describe.each([
  ['Google, which names what changed and what left', () => caldav(true)],
  ['a calendar server that lists the whole calendar every time', () => caldav(false)],
  ['Microsoft', () => microsoft()],
])('an appointment in two calendars of %s', (_kind, account) => {
  it('arrives in both, and nothing is told as moved', async () => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    old.put('Mine', 'mine');
    old.put('Team', 'team');
    const m = migration(old);

    expect(await m.pass()).toMatchObject({ scanned: 4, created: 4, failed: 0 });
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: meeting']);
    expect(await m.moves()).toEqual([]);
    for (const _again of [1, 2]) expect(await m.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
    expect(await m.moves()).toEqual([]);
    expect(await m.offered()).toEqual([]);
  });

  it('follows, in each, what its own calendar says', async () => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    await m.pass();

    old.change('Team', BOTH, 'in another room');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1 });
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: in another room']);
    old.change('Mine', BOTH, 'with my own notes');
    expect(await m.pass()).toMatchObject({ created: 0, updated: 1 });
    expect(m.holds(BOTH)).toEqual(['Mine: with my own notes', 'Team: in another room']);
    expect(await m.moves()).toEqual([]);
  });

  it.each([
    ['Mine', 'Team'],
    ['Team', 'Mine'],
  ])('taken out of %s, only that copy is offered, and %s keeps its own', async (gone, stays) => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    await m.pass();

    old.remove(gone, BOTH);
    await m.pass();
    expect(await m.offered()).toEqual(old.namesRemovals ? [gone] : []);
    expect(await m.moves()).toEqual([]);
    expect(m.holds(BOTH), 'and nothing is taken out by itself').toEqual(['Mine: meeting', 'Team: meeting']);
    if (!old.namesRemovals) return;

    const key = gone === 'Mine' ? calendarNaturalKeyHash(BOTH) : placeKeyHash(calendarNaturalKeyHash(BOTH), old.pathOf('Team'));
    expect(await m.press(key)).toMatchObject({ ok: true });
    expect(m.holds(BOTH)).toEqual([`${stays}: meeting`]);
    old.change(stays, BOTH, 'still on');
    await m.pass();
    expect(m.holds(BOTH), 'and it goes on following').toEqual([`${stays}: still on`]);
  });

  it('taken out of both, both are offered', async () => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    await m.pass();
    for (const calendar of ['Mine', 'Team']) old.remove(calendar, BOTH);
    await m.pass();
    expect(await m.offered()).toEqual(old.namesRemovals ? ['Mine', 'Team'] : []);
    expect(m.holds(BOTH)).toHaveLength(2);
  });

  it('one that moves is told as moved, and is not copied again', async () => {
    const old = account();
    old.put('Mine', 'moves');
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    await m.pass();
    old.remove('Mine', 'moves');
    old.put('Club', 'moves');
    old.remove('Team', BOTH);
    old.put('Club', BOTH);

    expect(await m.pass()).toMatchObject({ created: 0 });
    expect(m.holds('moves')).toEqual(['Mine: moves']);
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: meeting']);
    expect((await m.moves()).sort()).toEqual(['Mine to Club', 'Team to Club']);
    expect(await m.offered()).toEqual([]);
  });

  it('added to a second calendar later, it gets its copy there', async () => {
    const old = account();
    old.put('Team', BOTH);
    const m = migration(old);
    await m.pass();
    // Listed before the calendar it was copied from.
    old.put('Mine', BOTH);
    expect(await m.pass()).toMatchObject({ created: 1 });
    expect(m.holds(BOTH).sort()).toEqual(['Mine: meeting', 'Team: meeting']);
    expect(await m.moves()).toEqual([]);
  });

  it('gets its second copy in a migration that ran before, and the move nobody made is taken back', async () => {
    const old = account();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    old.put('Mine', 'moved');
    old.put('Club', 'nothing happened to it');
    const ledger = new MemoryLedger();
    const m = migration(old, ledger);
    // The builds before knew one row for a UID.
    const { placesOf, openMoves } = ledger;
    Object.assign(ledger, { placesOf: undefined, openMoves: undefined });
    await m.pass();
    old.remove('Mine', 'moved');
    old.put('Team', 'moved');
    await m.pass();
    expect((await m.moves()).sort()).toEqual(['Mine to Team', 'Mine to Team']);
    await m.cursors.forget(TENANT, MAPPING, OLD_MOVES_ASKED_KEY);

    Object.assign(ledger, { placesOf, openMoves });
    await m.pass();
    await m.pass();
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: meeting']);
    expect(m.holds('moved')).toEqual(['Mine: moved']);
    expect(await m.moves(), 'the one that did move stays').toEqual(['Mine to Team']);
  });
});

describe('a calendar that is left to its owner', () => {
  /** Mine is the account's own; Team is a colleague's, copied for a while and then no more. */
  const shared = () => {
    const old = caldav(true);
    const listFolders = old.source.listFolders.bind(old.source);
    old.source.listFolders = async () =>
      (await listFolders()).map((calendar) => ({ ...calendar, ownership: { owned: calendar.name !== 'Team' } }));
    return old;
  };

  it('says nothing of an appointment that comes in one of the account’s own', async () => {
    const old = shared();
    old.put('Team', BOTH);
    const m = migration(old);
    await m.pass({ copyNotOwned: 'all' });
    old.put('Mine', BOTH);
    expect(await m.pass({ copyNotOwned: [] })).toMatchObject({ created: 1, leftToTheirOwner: 1 });
    expect(m.holds(BOTH).sort()).toEqual(['Mine: meeting', 'Team: meeting']);
    expect(await m.moves()).toEqual([]);
  });

  it('and one chosen later gets its copies, those of the account’s own appointments too', async () => {
    const old = shared();
    for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
    const m = migration(old);
    expect(await m.pass({ copyNotOwned: [] })).toMatchObject({ created: 1 });
    expect(await m.pass({ copyNotOwned: 'all' })).toMatchObject({ created: 1 });
    expect(m.holds(BOTH)).toEqual(['Mine: meeting', 'Team: meeting']);
  });
});

it('a row of a further calendar names the appointment, and is of that calendar alone', async () => {
  const old = caldav(true);
  for (const calendar of ['Mine', 'Team']) old.put(calendar, BOTH);
  const m = migration(old);
  await m.pass();
  const itemKey = calendarNaturalKeyHash(BOTH);
  const further = (await m.ledger.find(TENANT, MAPPING, 'calendar', placeKeyHash(itemKey, old.pathOf('Team')))) as LedgerRecord;
  expect(further).toMatchObject({ placeOf: itemKey, collection: old.pathOf('Team'), targetId: 'Team/meeting', naturalKey: BOTH, displayName: BOTH });
  expect(further.sourceRef).toContain('/team%40example.com/');
});
