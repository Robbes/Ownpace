// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * An old account with three calendars, of three kinds, and a new one that keeps what it is given,
 * for the tests of an appointment in two calendars (0092 T14) and of one that moved (T15).
 *
 * The readers and the pass are the real ones. Google names what changed and what left since the
 * last listing; a calendar server without that lists the whole calendar on every pass, and so does
 * Microsoft, where what left is told by its absence.
 */

import {
  asMappingId,
  asTenantId,
  type CalendarFolder,
  type CalendarSource,
  type CalendarsSetting,
  type CalendarTargetWriter,
  type RawCalendarEvent,
  type RemovalResult,
  type TokenProvider,
  type UpsertOptions,
  type UpsertResult,
} from '@openmig/shared';
import { CalDAVSource } from '../../../connectors/src/caldav-source.ts';
import { GraphCalendarSource } from '../../../connectors/src/graph-calendar-source.ts';
import type { GraphEvent } from '../../../connectors/src/graph-calendar-source.types.ts';
import { fakeGraphCalendars, type FakeCalendar } from '../../../connectors/src/__testing__/graph-calendar-fake.ts';
import { FAKE_CALDAV_URL, FAKE_HOME, GoogleLikeCalDav } from '../../../connectors/src/__testing__/google-like-caldav.ts';
import { applyDeletion } from '../apply-deletion.ts';
import { runCalendarSync } from '../dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './memory.ts';

export const TENANT = asTenantId('0092e140-e29b-41d4-a716-446655440001');
export const MAPPING = asMappingId('0092e140-e29b-41d4-a716-446655440002');

/** An old account's calendars, by the names Mine, Team and Club, in that order. */
export interface OldAccount {
  /** A server without `sync-collection` names no removal, so nothing is ever offered from one. */
  readonly namesRemovals: boolean;
  readonly source: CalendarSource;
  /** What a row calls that calendar. */
  readonly pathOf: (calendar: string) => string;
  readonly put: (calendar: string, uid: string, title?: string) => void;
  readonly change: (calendar: string, uid: string, title: string) => void;
  readonly remove: (calendar: string, uid: string) => void;
}

export function caldav(tokens: boolean): OldAccount {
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

export function microsoft(): OldAccount {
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
export class NewAccount implements CalendarTargetWriter {
  readonly copies = new Map<string, { readonly title: string; readonly version: string }>();
  /** The next write is refused, as by a server that is busy. */
  busy = false;
  private n = 0;

  /** Its owner changes a copy, in the new account. */
  edit(at: string, title: string): void {
    this.copies.set(at, { title, version: `"theirs-${(this.n += 1)}"` });
  }

  ensureCalendar({ name = '' }: CalendarFolder): Promise<string> {
    return Promise.resolve(name);
  }

  upsertCalendarEvent(calendar: string, raw: RawCalendarEvent, options?: UpsertOptions): Promise<UpsertResult> {
    const targetId = options?.copyAt ?? `${calendar}/${raw.item.uid}`;
    if (this.busy) {
      this.busy = false;
      return Promise.reject(new Error('503 Service Unavailable'));
    }
    const there = this.copies.get(targetId);
    if (options?.overwrite) {
      if (!there) return Promise.resolve({ targetId, created: false, goneFromTarget: true });
      if (options.expectedTargetVersion !== there.version) return Promise.resolve({ targetId, created: false, conflicted: true });
    } else if (there) {
      return Promise.resolve({ targetId, created: false, adopted: true });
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

export function migration(old: OldAccount, ledger = new MemoryLedger()) {
  const target = new NewAccount();
  const cursors = new MemoryCursorStore();
  const names = new Map(['Mine', 'Team', 'Club'].map((name) => [old.pathOf(name), name]));
  return {
    ledger,
    cursors,
    target,
    /** One pass. `switched` is one after the switch, when the old account decides nothing any more. */
    pass: (calendars?: CalendarsSetting, switched = false) =>
      runCalendarSync({
        tenantId: TENANT,
        mappingId: MAPPING,
        source: old.source,
        target,
        ledger,
        cursors,
        sourceIsAuthorityOnExistence: !switched,
        stillTheAuthority: async () => !switched,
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

/** The three kinds, for `describe.each`. */
export const KINDS: ReadonlyArray<readonly [string, () => OldAccount]> = [
  ['Google, which names what changed and what left', () => caldav(true)],
  ['a calendar server that lists the whole calendar every time', () => caldav(false)],
  ['Microsoft', () => microsoft()],
];
