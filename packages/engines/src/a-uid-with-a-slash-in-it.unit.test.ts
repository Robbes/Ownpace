// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A UID WITH A SLASH IN IT IS NO PATH (0058 T13, 2026-12-31).
 *
 * A copy is called by its UID in the new account: `<UID>.ics`, `<UID>.vcf`. Some programs
 * give an event a whole web address for a UID, or base64. The test with items as people
 * have them met it at a real Nextcloud: *"PUT failed for …/personal/https://… with status
 * 404: Calendar object not found"*, for the event and for a contact alike. Each was refused
 * on every pass, and its owner could do nothing about it.
 *
 * The server here is made up, and answers a name with a folder in it as that one does.
 */

import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type Ledger } from '@openmig/shared';
import { CalDAVTargetWriter, type HttpClient } from './caldav-target-writer.ts';
import { CardDAVTargetWriter } from './carddav-target-writer.ts';

const WHO = {
  ledger: { find: async () => undefined, recordIfAbsent: async () => undefined } as unknown as Ledger,
  tenantId: asTenantId('00580013-e29b-41d4-a716-446655440001'),
  mappingId: asMappingId('00580013-e29b-41d4-a716-446655440002'),
};
const AT = { url: 'https://cloud.example.com/remote.php/dav', username: 'alice', password: 'pw' };
const CALENDAR = '/calendars/alice/personal/';
const BOOK = '/addressbooks/users/alice/contacts/';

function server() {
  /** What stands in the account, by its address. */
  const held = new Map<string, string>();
  const client = {
    async request({ method, url, body, headers }: { method: string; url: string; body?: string; headers?: Record<string, string> }) {
      const path = decodeURIComponent(new URL(url).pathname).replace('/remote.php/dav', '');
      const collection = path.startsWith(BOOK) ? BOOK : CALENDAR;
      const answer = (status: number, text = '') => ({ status, body: text, headers: status < 300 ? { etag: '"1"' } : {} });
      if (method === 'HEAD') return answer(held.has(path) ? 200 : 404);
      if (method !== 'PUT') return { status: 207, body: '<d:multistatus xmlns:d="DAV:"></d:multistatus>', headers: {} };
      if (path.slice(collection.length).includes('/')) return answer(404, '<s:message>Calendar object not found</s:message>');
      const there = held.has(path);
      if (headers?.['If-None-Match'] === '*' && there) return answer(412);
      if (headers?.['If-Match'] !== undefined && !there) return answer(412);
      held.set(path, body!);
      return answer(there ? 204 : 201);
    },
  } as unknown as HttpClient;
  return { client, held };
}

const event = (uid: string, title = 's') => ({ icalendar: `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${title}\r\nEND:VEVENT\r\nEND:VCALENDAR` }) as never;
const task = (uid: string) => ({ icalendar: `BEGIN:VCALENDAR\r\nBEGIN:VTODO\r\nUID:${uid}\r\nSUMMARY:s\r\nEND:VTODO\r\nEND:VCALENDAR` }) as never;
const card = (uid: string) => ({ vcard: `BEGIN:VCARD\r\nVERSION:3.0\r\nUID:${uid}\r\nFN:Someone\r\nEND:VCARD` }) as never;

/** Each as some program writes one, and a neighbour that differs in its last sign alone. */
const WITH_A_SLASH = [
  ['a web address', 'https://agenda.example.org/afspraak/12?dag=1#a', 'https://agenda.example.org/afspraak/12?dag=1#b'],
  ['base64', 'q83vEjRWeJA/EjRWeJq83w==', 'q83vEjRWeJA/EjRWeJq83x=='],
  ['a backslash', 'KANTOOR\\anna\\12', 'KANTOOR\\anna\\13'],
  ['a way up', '../../bob/personal/1', '../../bob/personal/2'],
] as const;

describe('an item whose UID has a slash in it', () => {
  it.each(WITH_A_SLASH)('is written in its own calendar or address book, and its neighbour beside it: %s', async (_what, one, other) => {
    for (const [write, collection] of [
      [(uid: string, at: HttpClient) => new CalDAVTargetWriter(AT, { ...WHO, domain: 'calendar', httpClient: at }).upsertCalendarEvent(CALENDAR, event(uid)), CALENDAR],
      [(uid: string, at: HttpClient) => new CalDAVTargetWriter(AT, { ...WHO, domain: 'task', httpClient: at }).upsertCalendarEvent(CALENDAR, task(uid)), CALENDAR],
      [(uid: string, at: HttpClient) => new CardDAVTargetWriter(AT, { ...WHO, httpClient: at }).upsertContact(BOOK, card(uid)), BOOK],
    ] as const) {
      const { client, held } = server();
      const first = await write(one, client);
      const second = await write(other, client);
      expect([first.created, second.created]).toEqual([true, true]);
      expect(held.size).toBe(2);
      // What is written down is where it stands: a removal opens that.
      expect([...held.keys()]).toEqual([first.targetId, second.targetId]);
      for (const path of held.keys()) expect(path.slice(collection.length)).toMatch(/^[0-9a-f]{64}\.(ics|vcf)$/);
    }
  });

  it('is rewritten where it stands', async () => {
    const { client, held } = server();
    const writer = () => new CalDAVTargetWriter(AT, { ...WHO, domain: 'calendar', httpClient: client });
    const uid = WITH_A_SLASH[0][1];
    const { targetId } = await writer().upsertCalendarEvent(CALENDAR, event(uid));
    await writer().upsertCalendarEvent(CALENDAR, event(uid, 'moved'), { overwrite: true, expectedTargetVersion: '"1"' });
    expect([...held.keys()]).toEqual([targetId]);
    expect(held.get(targetId)).toContain('SUMMARY:moved');
  });
});

describe('every other item', () => {
  it('is called by its UID, as all copies so far', async () => {
    for (const uid of ['040000008200E00074C5B7101A82E008', '3f2a@google.com', 'urn:uuid:8f2b7c1e-0000-4000-8000-000000000000', 'met een spatie', 'één']) {
      const { client, held } = server();
      await new CalDAVTargetWriter(AT, { ...WHO, domain: 'calendar', httpClient: client }).upsertCalendarEvent(CALENDAR, event(uid));
      await new CardDAVTargetWriter(AT, { ...WHO, httpClient: client }).upsertContact(BOOK, card(uid));
      expect([...held.keys()]).toEqual([`${CALENDAR}${uid}.ics`, `${BOOK}${uid}.vcf`]);
    }
  });
});
