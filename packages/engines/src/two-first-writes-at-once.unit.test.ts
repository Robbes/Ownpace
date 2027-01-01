// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * TWO FIRST WRITES TO ONE ADDRESS AT THE SAME MOMENT (0092 T43, 2027-01-01).
 *
 * Two old accounts go to one new one, and both have a *cv.pdf*, the same appointment, the same person. Each pass says that
 * nothing may be there yet, and a Nextcloud looks before it writes: between the two another write fits. Then the second went
 * over the first, both passes had it on record as their copy, and where the two said something else one of them was gone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, bodyOfBytes, resetLogLevel, setLogLevel, type Ledger, type UpsertResult } from '@openmig/shared';
import { CalDAVTargetWriter } from './caldav-target-writer.ts';
import { CardDAVTargetWriter } from './carddav-target-writer.ts';
import { WebDAVTargetWriter, type HttpRequestOptions, type HttpResponse } from './webdav-target-writer.ts';

beforeEach(() => {
  setLogLevel('error');
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  resetLogLevel();
  vi.restoreAllMocks();
});

/** Looks whether something is there, and writes a moment later. */
function nextcloud() {
  const held = new Map<string, string>();
  const say = (status: number, body = '', headers: Record<string, string> = {}): HttpResponse => ({ status, headers, body, bodyBytes: new TextEncoder().encode(body) }) as HttpResponse;
  const entry = (at: string, text?: string): string =>
    `<d:response><d:href>${at}</d:href><d:propstat><d:prop>${text === undefined ? '<d:resourcetype><d:collection/></d:resourcetype>' : `<d:resourcetype/><d:getcontentlength>${new TextEncoder().encode(text).byteLength}</d:getcontentlength>`}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  const request = async (o: HttpRequestOptions): Promise<HttpResponse> => {
    const at = decodeURIComponent(new URL(o.url).pathname);
    if (o.method === 'PUT') {
      const taken = held.has(at);
      const text = o.body instanceof ReadableStream ? await new Response(o.body).text() : typeof o.body === 'string' ? o.body : new TextDecoder().decode(o.body as Uint8Array);
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (taken) return say(412);
      held.set(at, text);
      return say(201, '', { etag: `"${text.length}"` });
    }
    if (o.method === 'GET') return held.has(at) ? say(200, held.get(at)) : say(404);
    if (o.method === 'HEAD') return say(held.has(at) ? 200 : 404);
    if (o.method === 'PROPFIND' && held.has(at)) return say(207, `<d:multistatus xmlns:d="DAV:">${entry(at, held.get(at))}</d:multistatus>`);
    if (o.method === 'PROPFIND' && !/\.(ics|vcf|pdf|mov)$/.test(at)) return say(207, `<d:multistatus xmlns:d="DAV:">${entry(at)}</d:multistatus>`);
    // What a calendar or a book says of who has a UID: all that it holds, and the writer looks for it in there.
    if (o.method === 'REPORT') {
      const own = [...held].filter(([path]) => path.startsWith(at));
      const data = at.includes('/calendars/') ? 'calendar-data' : 'address-data';
      return say(207, `<d:multistatus xmlns:d="DAV:" xmlns:c="urn:x">${own.map(([path, text]) => `<d:response><d:href>${path}</d:href><d:propstat><d:prop><d:getetag>"${text.length}"</d:getetag><c:${data}>${text}</c:${data}></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`).join('')}</d:multistatus>`);
    }
    return say(404);
  };
  return { held, httpClient: { request } };
}

const P = '00920043-e29b-41d4-a716-4466554443';
const books = (mapping: string) => ({
  ledger: { find: async () => undefined, recordIfAbsent: async (row: unknown) => row } as unknown as Ledger,
  tenantId: asTenantId(`${P}01`),
  mappingId: asMappingId(`${P}${mapping}`),
});

const person = (note: string) => ['BEGIN:VCARD', 'VERSION:4.0', 'UID:noor', 'FN:Noor', `NOTE:${note}`, 'END:VCARD', ''].join('\r\n');
const meeting = (note: string) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//t//EN', 'BEGIN:VEVENT', 'UID:lunch', 'DTSTAMP:20270101T000000Z', 'DTSTART:20270110T100000Z', `SUMMARY:${note}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');

const WRITES: ReadonlyArray<readonly [string, (http: ReturnType<typeof nextcloud>['httpClient'], mapping: string, note: string) => Promise<UpsertResult>]> = [
  ['a file', (httpClient, mapping, note) =>
    new WebDAVTargetWriter({ url: 'https://cloud.example/dav/files/noor', username: 'noor', password: 'p' }, { ...books(mapping), httpClient }).upsertFile('', { item: { path: 'cv.pdf', name: 'cv.pdf', modifiedAt: '' }, content: new TextEncoder().encode(note) } as never)],
  ['a file that goes by as a stream', (httpClient, mapping, note) =>
    new WebDAVTargetWriter({ url: 'https://cloud.example/dav/files/noor', username: 'noor', password: 'p' }, { ...books(mapping), httpClient }).upsertFile('', { item: { path: 'film.mov', name: 'film.mov', modifiedAt: '' }, body: bodyOfBytes(new TextEncoder().encode(note)) } as never)],
  ['an appointment', (httpClient, mapping, note) =>
    new CalDAVTargetWriter({ url: 'https://cloud.example/dav', username: 'noor', password: 'p' }, { ...books(mapping), domain: 'calendar', httpClient } as never).upsertCalendarEvent('/calendars/noor/home/', { item: { uid: 'lunch' }, icalendar: meeting(note) } as never)],
  ['a person', (httpClient, mapping, note) =>
    new CardDAVTargetWriter({ url: 'https://cloud.example/dav', username: 'noor', password: 'p' }, { ...books(mapping), httpClient } as never).upsertContact('/addressbooks/users/noor/contacts/', { item: { uid: 'noor' }, vcard: person(note) } as never)],
];

describe('two old accounts that write one thing at the same moment', () => {
  it.each(WRITES)('%s: what the first put there stays, and the second finds it', async (_what, write) => {
    const { held, httpClient } = nextcloud();
    const [first, second] = await Promise.all([write(httpClient, '02', 'the one at home'), write(httpClient, '03', 'the one at the office')]);
    expect([first.created, second.created, second.adopted]).toEqual([true, false, true]);
    expect([...held.values()]).toHaveLength(1);
    expect([...held.values()][0]).toContain('the one at home');
  });

  it('and of a file the second says that another one has its name', async () => {
    const { httpClient } = nextcloud();
    const write = WRITES[0]![1];
    const [, second] = await Promise.all([write(httpClient, '02', 'the one at home'), write(httpClient, '03', 'the one at the office')]);
    expect(second).toMatchObject({ adopted: true, nameTaken: expect.stringMatching(/ bytes, /) });
    const [, same] = await Promise.all([write(nextcloud().httpClient, '02', 'one cv'), write(httpClient, '03', 'the one at home')]);
    expect(same).toMatchObject({ nameTaken: false });
  });
});
