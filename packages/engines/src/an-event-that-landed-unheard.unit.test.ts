// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN EVENT OR A CARD THAT LANDED, AND WHOSE ANSWER NOBODY HEARD (workplan 0149 T8, 2026-12-31).
 *
 * `a-write-that-landed-unheard` holds this for files. An event has no size to go by, and a server dates it itself. But most
 * servers give it back word for word as it was sent. Then it is ours. A server that writes it anew proves nothing, and
 * what is there counts as the person's own, as it always did.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, calendarNaturalKeyHash, contactNaturalKeyHash, type RawCalendarEvent, type RawContact } from '@openmig/shared';
import { MemoryLedger } from '../../core/src/__testing__/memory.ts';
import { CalDAVTargetWriter } from './caldav-target-writer.ts';
import { CardDAVTargetWriter } from './carddav-target-writer.ts';

const TENANT = asTenantId('01490008-e29b-41d4-a716-446655440003');
const MAPPING = asMappingId('01490008-e29b-41d4-a716-446655440004');
const UID = 'one@example.org';
const PLACE = '/dav/ana/private/';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
  vi.stubGlobal('setTimeout', ((run: () => void) => (queueMicrotask(run), 0)) as unknown as typeof setTimeout);
});

type Answer = 'heard' | '504' | 'cut off' | 'lost';

/** A server with one calendar or address book in it, and what is heard of the next writes. */
function server({ inItsOwnWords = false }: { inItsOwnWords?: boolean } = {}) {
  const objects = new Map<string, { text: string; etag: string }>();
  let answers: Answer[] = [];
  let n = 0;
  const asked: string[] = [];
  const put = (path: string, text: string) => void objects.set(path, { text, etag: `v${(n += 1)}` });
  const request = async ({ method, url, body, headers = {} }: { method: string; url: string; body?: unknown; headers?: Record<string, string> }) => {
    const path = decodeURIComponent(new URL(url).pathname);
    const there = objects.get(path);
    const header = (name: string) => Object.entries(headers).find(([key]) => key.toLowerCase() === name)?.[1];
    const say = (status: number, text = '', more: Record<string, string> = {}) => ({ status, body: text, headers: more });
    asked.push(method);
    if (method === 'GET') return there ? say(200, inItsOwnWords ? there.text.replace('VERSION', 'X-SERVER:1\r\nVERSION') : there.text, { etag: `"${there.etag}"` }) : say(404);
    if (method === 'HEAD') return there ? say(200, '', { etag: `"${there.etag}"` }) : say(404);
    if (method === 'PUT') {
      if (header('if-none-match') === '*' && there) return say(412);
      if (header('if-match') !== undefined && header('if-match') !== `"${there?.etag}"`) return say(412);
      const answer = answers.shift() ?? 'heard';
      if (answer !== 'lost') put(path, body as string);
      if (answer === 'cut off') throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }) });
      return answer === 'heard' ? say(there ? 204 : 201, '', { etag: `"${objects.get(path)!.etag}"` }) : say(504, 'Gateway Time-out');
    }
    const found = [...objects].filter(([at, { text }]) => at.startsWith(PLACE) && text.includes(UID));
    return say(
      207,
      `<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="urn:ietf:params:xml:ns:carddav">${found
        .map(([at, { text, etag }]) => `<d:response><d:href>${at}</d:href><d:propstat><d:prop><d:getetag>"${etag}"</d:getetag><c:calendar-data>${text}</c:calendar-data><a:address-data>${text}</a:address-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`)
        .join('')}</d:multistatus>`,
    );
  };
  return { objects, asked, put, request, hears: (...next: Answer[]) => void (answers = next) };
}

const event = (title: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//x//y//EN\r\nBEGIN:VEVENT\r\nUID:${UID}\r\nDTSTAMP:20261201T090000Z\r\nDTSTART:20261201T100000Z\r\nDTEND:20261201T110000Z\r\nSUMMARY:${title}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
const card = (name: string) => `BEGIN:VCARD\r\nVERSION:3.0\r\nUID:${UID}\r\nFN:${name}\r\nN:${name};;;;\r\nEND:VCARD\r\n`;
const config = { url: 'https://dav.example.org', username: 'ana', password: 'app-password' };
const KINDS = [
  {
    what: 'an event',
    type: 'calendar' as const,
    key: calendarNaturalKeyHash(UID),
    at: `${PLACE}${UID}.ics`,
    text: event,
    write(dav: ReturnType<typeof server>, ledger: MemoryLedger) {
      const writer = new CalDAVTargetWriter(config, { ledger, tenantId: TENANT, mappingId: MAPPING, domain: 'calendar', httpClient: { request: dav.request } as never });
      return (title: string, options?: Parameters<typeof writer.upsertCalendarEvent>[2]) =>
        writer.upsertCalendarEvent(PLACE, { item: { uid: UID, summary: title }, icalendar: event(title) } as RawCalendarEvent, options);
    },
  },
  {
    what: 'a card',
    type: 'contact' as const,
    key: contactNaturalKeyHash(UID),
    at: `${PLACE}${UID}.vcf`,
    text: card,
    write(dav: ReturnType<typeof server>, ledger: MemoryLedger) {
      const writer = new CardDAVTargetWriter(config, { ledger, tenantId: TENANT, mappingId: MAPPING, httpClient: { request: dav.request } as never });
      return (name: string, options?: Parameters<typeof writer.upsertContact>[2]) =>
        writer.upsertContact(PLACE, { item: { uid: UID, fullName: name }, vcard: card(name) } as unknown as RawContact, options);
    },
  },
];

describe.each(KINDS)('$what', ({ type, key, at, text, write }) => {
  it.each(['504', 'cut off'] as const)('that landed behind a %s is ours', async (answer) => {
    const dav = server();
    dav.hears(answer);
    const made = await write(dav, new MemoryLedger())('one');
    expect(made).toMatchObject({ targetId: at, created: true, targetVersion: 'v1' });
    expect(made.adopted).toBeUndefined();
  });

  it.each(['504', 'cut off'] as const)('that is changed behind a %s stays ours', async (answer) => {
    const dav = server();
    const put = write(dav, new MemoryLedger());
    const first = await put('one');
    dav.hears(answer);
    expect(await put('two', { overwrite: true, expectedTargetVersion: first.targetVersion! })).toMatchObject({ updated: true, targetVersion: 'v2' });
    expect(dav.objects.get(at)!.text).toContain('two');
  });

  it('of which the pass before heard nothing is ours, and one that somebody else made is theirs', async () => {
    for (const [there, words, ours] of [
      [text('one'), 'PUT failed with status 504: Gateway Time-out', true],
      [text('another'), 'PUT failed with status 504: Gateway Time-out', false],
      [text('one'), 'PUT failed with status 403: Forbidden', false],
    ] as const) {
      const dav = server();
      const ledger = new MemoryLedger();
      await ledger.recordFailure({ tenantId: TENANT, mappingId: MAPPING, itemType: type, naturalKeyHash: key, contentHash: 'what it says', targetId: '', createdAt: '2026-12-31T21:00:00Z' }, words, { side: 'target' });
      dav.put(at, there);
      expect(await write(dav, ledger)('one')).toMatchObject(ours ? { created: true, targetVersion: 'v1' } : { created: false, adopted: true });
      expect(dav.asked).not.toContain('PUT');
    }
  });

  it('whose change the pass before heard nothing of says it already, and stays ours', async () => {
    const dav = server();
    const put = write(dav, new MemoryLedger());
    const first = await put('one');
    dav.put(at, text('two'));
    expect(await put('two', { overwrite: true, expectedTargetVersion: first.targetVersion! })).toMatchObject({ updated: true, targetVersion: 'v2' });
    expect(dav.asked.filter((method) => method === 'PUT')).toHaveLength(2);
  });

  it('that somebody edited in the new account is not written over', async () => {
    const dav = server();
    const put = write(dav, new MemoryLedger());
    const first = await put('one');
    dav.put(at, text('edited there'));
    dav.hears('lost');
    expect(await put('two', { overwrite: true, expectedTargetVersion: first.targetVersion! })).toMatchObject({ conflicted: true });
    expect(dav.objects.get(at)!.text).toContain('edited there');
  });

  it('at a server that writes it in words of its own proves nothing, and counts as theirs', async () => {
    const dav = server({ inItsOwnWords: true });
    dav.hears('504');
    expect(await write(dav, new MemoryLedger())('one')).toMatchObject({ created: false, adopted: true });
  });

  it('that was heard of is not read back', async () => {
    const dav = server();
    await write(dav, new MemoryLedger())('one');
    expect(dav.asked).not.toContain('GET');
  });
});
