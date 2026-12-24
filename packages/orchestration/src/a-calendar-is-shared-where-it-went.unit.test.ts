// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO A CALENDAR IS SHARED WITH, BETWEEN THE CONNECTORS AND BOTH EDITIONS
 * (workplan 0171 T7): how the old calendars are opened for the sharing report,
 * and what one press asks of the new system.
 *
 *  1. The sharing is asked for when the report opens the calendars, at a CalDAV
 *     server and at Google, in both editions, and never when a pass opens them.
 *  2. A Nextcloud is known by the connection's kind, or by its address where a
 *     mapping file says `caldav`. Nowhere else is a calendar shared from here.
 *  3. A row whose calendar is not one calendar of its own there is refused, in
 *     our words, before the new system is asked anything. What the table does
 *     not know as write access is asked for read-only.
 *
 * What the servers answer is `who-each-calendar-is-shared-with` and
 * `a-calendar-shared-at-nextcloud` in the connectors. A whole press is
 * `a-calendar-shared-again`, in each edition.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { CalDAVSource, GoogleCalendarsWithSharing } from '@openmig/connectors';
import type { CalendarAtTarget } from '@openmig/ledger';
import { shareRefusalSaid, type ShareGrantRow, type SourceConfig } from '@openmig/shared';
import {
  FAKE_CLOUD,
  FakeNextcloudCalendars,
  calendarOf,
  onLoopback,
} from '../../connectors/src/__testing__/nextcloud-calendars-fake.ts';
import { buildCalendarSourceFromConfig } from './build-deps.ts';
import { buildCalendarSourceFromConnection } from './build-deps-from-mapping.ts';
import { calendarTargetOf, shareCalendarRow } from './calendar-share.ts';

const PASSWORD_ENV = 'A_PASSWORD_FOR_THE_SHARED_AGAIN_TEST';
const FAMILY = '/remote.php/dav/calendars/bea/family/';

afterEach(() => vi.unstubAllEnvs());

describe('what the sharing report asks of the old calendars, and a pass does not', () => {
  const placeholders = { clientId: 'client-1.apps.googleusercontent.com', clientSecret: 'placeholder', refreshToken: 'placeholder' };

  it('a CalDAV server: who each calendar is shared with, in both editions', async () => {
    const old = new FakeNextcloudCalendars([{ name: 'bea' }, { name: 'anna' }], [calendarOf('bea', 'family', { 'users/anna': 'read' })]);
    const site = await onLoopback(old);
    vi.stubEnv(PASSWORD_ENV, old.password);
    const url = `${site.origin}/remote.php/dav`;
    const row = { kind: 'caldav', config: { url }, creds: { username: 'bea', password: old.password } };
    const file = { type: 'caldav', url, user: 'bea', auth: { kind: 'login', passwordFromEnv: PASSWORD_ENV } } as SourceConfig;
    try {
      for (const open of [
        (options: object) => buildCalendarSourceFromConnection(row, undefined, options),
        (options: object) => buildCalendarSourceFromConfig(file, undefined, options),
      ]) {
        old.requests.length = 0;
        const [family] = await open({ readSharing: true }).listFolders();
        expect(family).toMatchObject({ path: FAMILY, ownership: { owned: true }, sharedWith: [{ grantee: 'anna', role: 'read' }] });

        // As a pass opens them, whether its migration leaves a shared calendar to its owner or not.
        for (const readOwners of [true, false]) {
          old.requests.length = 0;
          const [copied] = await open({ readOwners }).listFolders();
          expect(copied).not.toHaveProperty('sharedWith');
          expect(old.requests.length).toBeGreaterThan(0);
          expect(old.requests.map(({ body }) => String(body)).join('')).not.toMatch(/invite|publish-url/);
        }
      }
    } finally {
      await site.close();
    }
  });

  it("Google: its calendars, and beside them its own lists of who they are shared with", () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', placeholders.clientId);
    vi.stubEnv('GOOGLE_CLIENT_SECRET', placeholders.clientSecret);
    vi.stubEnv('GOOGLE_CALENDAR_REFRESH_TOKEN', placeholders.refreshToken);
    const row = { kind: 'google', config: { user: 'bea@example.com' }, creds: placeholders };
    const file: SourceConfig = { type: 'google-calendar', user: 'bea@example.com' };
    expect(buildCalendarSourceFromConnection(row, undefined, { readSharing: true })).toBeInstanceOf(GoogleCalendarsWithSharing);
    expect(buildCalendarSourceFromConnection(row, undefined)).toBeInstanceOf(CalDAVSource);
    expect(buildCalendarSourceFromConfig(file, undefined, { readSharing: true })).toBeInstanceOf(GoogleCalendarsWithSharing);
    expect(buildCalendarSourceFromConfig(file, undefined)).toBeInstanceOf(CalDAVSource);
  });
});

describe('where a calendar can be shared from here', () => {
  it.each([
    ['a Nextcloud connection', { kind: 'nextcloud', config: { url: 'https://cloud.example.org' } }],
    ["a mapping file's caldav target at a Nextcloud", { kind: 'caldav', config: { url: 'https://cloud.example.org/remote.php/dav' } }],
    ['the same, below the address of its calendars', { kind: 'caldav', config: { url: 'https://example.org/cloud/remote.php/dav/calendars/bea' } }],
    ['the same, under the older name of the setting', { kind: 'caldav', config: { baseUrl: 'https://cloud.example.org/remote.php/dav/' } }],
  ])('%s', (_which, target) => expect(calendarTargetOf(target)).toBe('nextcloud'));

  it.each([
    ['another calendar server', { kind: 'caldav', config: { url: 'https://dav.example.org/' } }],
    ['an address that only starts alike', { kind: 'caldav', config: { url: 'https://dav.example.org/remote.php/davical' } }],
    ['a caldav target with no address', { kind: 'caldav', config: {} }],
    ['another provider', { kind: 'soverin', config: { url: 'https://cloud.example.org/remote.php/dav' } }],
    ['no destination at all', undefined],
  ])('not at %s', (_which, target) => expect(calendarTargetOf(target)).toBe('other'));
});

describe('one press of one calendar', () => {
  const row = (over: Partial<ShareGrantRow> = {}): ShareGrantRow =>
    ({ id: 'r1', subject: 'calendar', onLabel: 'Family', grantee: 'anna', role: 'read', viaLink: false, itemKey: '/old/family/', ...over }) as ShareGrantRow;

  const press = async (there: CalendarAtTarget, pressed = row(), typed?: string) => {
    const calendar = calendarOf('bea', 'gezin-2');
    const cloud = new FakeNextcloudCalendars([{ name: 'bea' }, { name: 'anna' }, { name: 'anna-m' }], [calendar]);
    const asked: string[] = [];
    const answer = await shareCalendarRow(
      {
        endpoint: { url: `${FAKE_CLOUD}/remote.php/dav`, username: 'bea', password: cloud.password },
        httpClient: cloud,
        calendarAt: (collection) => {
          asked.push(collection);
          return there;
        },
      },
      pressed,
      typed,
    );
    return { answer, asked, requests: cloud.requests, shares: Object.fromEntries(calendar.shares) };
  };
  const at: CalendarAtTarget = { kind: 'at', path: '/calendars/bea/gezin-2/' };

  it('shares the calendar its events are in there, found by its path at the old system', async () => {
    const { answer, asked, shares } = await press(at);
    expect(answer).toEqual({ ok: true });
    expect(asked).toEqual(['/old/family/']);
    expect(shares).toEqual({ 'users/anna': 'read' });
  });

  it('gives write access to somebody who could write, and read access to anybody else', async () => {
    expect((await press(at, row({ role: 'writer' }))).shares).toEqual({ 'users/anna': 'read-write' });
    expect((await press(at, row({ role: 'a word nobody knows' }))).shares).toEqual({ 'users/anna': 'read' });
  });

  it('shares with the account somebody typed, and not with the name the row has', async () => {
    expect((await press(at, row(), 'anna-m')).shares).toEqual({ 'users/anna-m': 'read' });
  });

  it.each([
    [{ kind: 'notCopied' }, 'calendarNotCopied'],
    [{ kind: 'inSeveral' }, 'calendarInSeveral'],
    [{ kind: 'withAnother' }, 'calendarWithAnother'],
  ] as const)('refuses in our words, and asks the new system nothing, where its calendar is %o', async (there, why) => {
    const { answer, requests } = await press(there);
    expect(answer).toMatchObject({ ok: false, said: { kind: 'calendar', why } });
    expect(requests).toEqual([]);
    const said = answer.ok ? undefined : shareRefusalSaid(answer.said);
    expect(said?.en.length).toBeGreaterThan(40);
    expect(said?.nl.length).toBeGreaterThan(40);
  });

  it('refuses a row from before the list said which calendar it is, without asking where that went', async () => {
    const { itemKey: _none, ...before } = row();
    const { answer, asked, requests } = await press(at, before as ShareGrantRow);
    expect(answer).toMatchObject({ ok: false, said: { kind: 'calendar', why: 'calendarNotCopied' } });
    expect(asked).toEqual([]);
    expect(requests).toEqual([]);
  });
});
