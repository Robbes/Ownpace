// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN APPOINTMENT FOR WHICH SOMEBODY CAN BE MAILED STAYS, AT EVERY TARGET (workplan 0190 T10, 2027-01-02).
 *
 * Removing an appointment can make its server mail the guests that it is off. Our copies say `SCHEDULE-AGENT=CLIENT` of each of them so that it does
 * not. Nobody looked whether that still stands there: the copy was read at the targets on `TARGETS_THAT_MAIL_GUESTS` alone, and no kind is on that
 * list. A server can have dropped it, and its owner can have asked somebody else in the new account. Starting over removes appointments by the
 * thousand, and no mail can be taken back. So the copy is read right before it goes, in the count, in the removal and for the press on one.
 */
import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, mailsGuestsItself, TARGET_TYPE_DOMAINS, type Ledger } from '@openmig/shared';
import { CalDAVTargetWriter, type HttpClient, type HttpResponse } from './caldav-target-writer.ts';

const EVENT = '/calendars/home/default/evt-1.ics';
const ME = 'me@new.example';
const OURS = { expectedTargetVersion: 'v1' } as const;

const appointment = (who: readonly string[], component = 'VEVENT'): string =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', `BEGIN:${component}`, 'UID:evt-1', 'SUMMARY:A meeting', ...who, `END:${component}`, 'END:VCALENDAR', ''].join('\r\n');
/** Of a meeting of our owner's own with a guest, as we write it, and what a server makes of it that keeps no such mark. */
const MARKED = ['ORGANIZER;SCHEDULE-AGENT=CLIENT:mailto:me@old.example', 'ATTENDEE;SCHEDULE-AGENT=CLIENT;CN=Bea:mailto:bea@example.org'];
const DROPPED = MARKED.map((line) => line.replace(';SCHEDULE-AGENT=CLIENT', ''));

/** An account that holds one appointment, and what it was asked. */
function holding(body: string, options: { readonly kind?: string; readonly domain?: 'calendar' | 'task'; readonly status?: number; readonly username?: string } = {}) {
  const asked: string[] = [];
  let held: string | undefined = body;
  const client: HttpClient = {
    async request({ method, headers }): Promise<HttpResponse> {
      asked.push(method);
      if (held === undefined) return { status: 404, body: '', headers: {} };
      if (method === 'DELETE') {
        if (headers?.['If-Match'] !== '"v1"') return { status: 412, body: '', headers: {} };
        held = undefined;
        return { status: 204, body: '', headers: {} };
      }
      return { status: options.status ?? 200, body: method === 'GET' ? held : '', headers: { etag: '"v1"' } };
    },
  };
  // As `build-deps-from-mapping.ts` makes it for an account of this kind.
  const mailsGuests = mailsGuestsItself(options.kind);
  const writer = new CalDAVTargetWriter(
    { url: 'https://dav.example.org/dav', username: options.username ?? ME, password: 'p', ...(mailsGuests ? { mailsGuests: true } : {}) },
    { ledger: {} as Ledger, tenantId: asTenantId('6d330000-e29b-41d4-a716-4466554471b1'), mappingId: asMappingId('6d330000-e29b-41d4-a716-4466554471b2'), httpClient: client, domain: options.domain ?? 'calendar' },
  );
  return { writer, asked, stands: () => held !== undefined };
}

const KINDS = Object.entries(TARGET_TYPE_DOMAINS).filter(([, domains]) => domains.includes('calendar')).map(([kind]) => kind);
it('the kinds of account that take a calendar are asked about below', () => expect(KINDS).toEqual(expect.arrayContaining(['nextcloud', 'cirrux', 'infomaniak'])));

describe.each(KINDS)('at %s', (kind) => {
  it.each([['the count', { onlyLook: true }], ['the removal', {}]])('one that names a guest without our mark stays, and nothing is sent: %s', async (_what, how) => {
    const { writer, asked, stands } = holding(appointment(DROPPED), { kind });
    expect(await writer.removeItem(EVENT, { ...OURS, ...how })).toEqual({ keptForGuests: true });
    expect([asked, stands()]).toEqual([['GET'], true]);
  });

  it('one that has it on each of them goes, and is asked for once more than before', async () => {
    const { writer, asked, stands } = holding(appointment(MARKED), { kind });
    expect(await writer.removeItem(EVENT, { ...OURS, onlyLook: true })).toEqual({ kind: 'deleted' });
    expect(await writer.removeItem(EVENT, OURS)).toEqual({ kind: 'deleted' });
    expect([asked, stands()]).toEqual([['GET', 'GET', 'DELETE'], false]);
  });
});

describe('who can be mailed', () => {
  const goes = async (who: readonly string[], username = ME) => 'kind' in (await holding(appointment(who), { username }).writer.removeItem(EVENT, { ...OURS, onlyLook: true }));

  it.each([
    ['one guest of several without the mark', [...MARKED, 'ATTENDEE:mailto:cas@example.org'], false],
    ['the organiser of somebody else’s meeting, who hears that one does not come', ['ORGANIZER:mailto:boss@example.org', 'ATTENDEE;SCHEDULE-AGENT=CLIENT:mailto:me@new.example'], false],
    ['a guest whom the server is to tell, by its own word', ['ATTENDEE;SCHEDULE-AGENT=SERVER:mailto:bea@example.org'], false],
    ['the account itself alone, as organiser and as guest', ['ORGANIZER:mailto:ME@new.example', 'ATTENDEE;PARTSTAT=ACCEPTED:mailto:me@new.example'], true],
    ['and a guest with the mark beside it', ['ORGANIZER:mailto:me@new.example', 'ATTENDEE;SCHEDULE-AGENT=CLIENT:mailto:bea@example.org'], true],
    ['nobody, by the word of whoever wrote it', ['ATTENDEE;SCHEDULE-AGENT=NONE:mailto:bea@example.org'], true],
    ['nobody', [], true],
  ])('%s', async (_what, who, itGoes) => expect(await goes(who)).toBe(itGoes));

  it('where one signs in with a name, nobody is known by it: an appointment with our owner alone stays too', async () => {
    expect(await goes(['ORGANIZER:mailto:me@new.example'], 'me')).toBe(false);
  });
});

it('a task with somebody on it is read as an appointment is', async () => {
  const { writer, stands } = holding(appointment(DROPPED, 'VTODO'), { domain: 'task' });
  expect(await writer.removeItem(EVENT, OURS)).toEqual({ keptForGuests: true });
  expect(stands()).toBe(true);
});

it.each([
  ['is refused', appointment(MARKED), 403],
  ['answers with no appointment', '', 200],
  ['breaks off before its end', appointment(MARKED).split('ATTENDEE')[0]!, 200],
])('a copy whose reading %s is not removed, and is not counted as one that goes', async (_what, body, status) => {
  const { writer, asked, stands } = holding(body, { status });
  for (const onlyLook of [true, false]) await expect(writer.removeItem(EVENT, { ...OURS, onlyLook })).rejects.toThrow('whether the copy lists guests is unknown');
  expect([asked, stands()]).toEqual([['GET', 'GET'], true]);
});
