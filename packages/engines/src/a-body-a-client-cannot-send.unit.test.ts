// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE TWO DAV WRITERS REFUSE A BODY THAT IS NOT TEXT, AND SEND NOTHING
 * (2026-12-25; workplan 0006 §AK).
 *
 * The writers PUT what is copied: an event, a contact. The small HTTP client
 * each makes for itself held `body: typeof body === 'string' ? body :
 * undefined`, and its own type allowed a `Buffer`: handed one, it would have
 * sent the PUT with no body, which a server stores as an empty item and
 * answers 204. Nothing handed it one. The type says text now, and the client
 * asks the one rule (`textBodyOf`, `@openmig/shared`): this asks each for it
 * by a request of its own, with a body that got past the type.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { sent, answer } = vi.hoisted(() => {
  const sent: Array<{ url: string; body: unknown }> = [];
  const answer = async (url: string, init?: { body?: unknown }): Promise<Response> => {
    sent.push({ url, body: init?.body });
    return new Response(null, { status: 204 });
  };
  return { sent, answer };
});
vi.mock('@openmig/shared/reachable-host', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/shared/reachable-host')>()),
  tenantFetch: vi.fn(answer),
}));

import { CalDAVTargetWriter, type HttpRequestOptions as CalDAVRequest } from './caldav-target-writer.ts';
import { CardDAVTargetWriter, type HttpRequestOptions as CardDAVRequest } from './carddav-target-writer.ts';

// A writer's request takes text: the type refuses bytes where they are written,
// before the client would. Each line below fails the type check once it stops.
// @ts-expect-error a Buffer is no body of a CalDAV request
export const calendarBytes: CalDAVRequest = { method: 'PUT', url: 'https://dav.example.test/1.ics', body: Buffer.from('') };
// @ts-expect-error a Buffer is no body of a CardDAV request
export const contactBytes: CardDAVRequest = { method: 'PUT', url: 'https://dav.example.test/1.vcf', body: Buffer.from('') };

interface Request {
  method: string;
  url: string;
  body?: unknown;
}
type Send = (options: Request) => Promise<unknown>;
const target = { url: 'https://dav.example.test', username: 'anna', password: 'a-password' };
const deps = { ledger: {} as never, tenantId: 'a-tenant' as never, mappingId: 'a-migration' as never };
/** The client a writer made for itself, given none. */
const own = (writer: object): Send => {
  const client = (writer as { httpClient: { request: Send } }).httpClient;
  return (options) => client.request(options);
};

const CLIENTS: ReadonlyArray<readonly [name: string, url: string, make: () => Send]> = [
  ['The CalDAV target', 'https://dav.example.test/calendars/anna/home/1.ics', () => own(new CalDAVTargetWriter(target, { ...deps, domain: 'calendar' as never }))],
  ['The CardDAV target', 'https://dav.example.test/addressbooks/anna/contacts/1.vcf', () => own(new CardDAVTargetWriter(target, deps))],
];

beforeEach(() => {
  sent.length = 0;
});

describe.each(CLIENTS)('%s', (name, url, make) => {
  it('sends the item it is handed as it is, and a request without a body without one', async () => {
    const send = make();
    await send({ method: 'PUT', url, body: 'BEGIN:VCALENDAR' });
    await send({ method: 'DELETE', url });
    expect(sent).toEqual([
      { url, body: 'BEGIN:VCALENDAR' },
      { url, body: undefined },
    ]);
  });

  it.each([
    ['a Buffer, which its type allowed until 2026-12-25', () => Buffer.from('BEGIN:VCALENDAR'), 'bytes'],
    ['bytes', () => new Uint8Array([1, 2, 3]), 'bytes'],
    ['a stream', () => new ReadableStream<Uint8Array>(), 'a stream'],
  ] as const)('refuses %s, in a sentence, and sends nothing', async (_what, body, handed) => {
    const send = make();
    await expect(send({ method: 'PUT', url, body: body() })).rejects.toThrow(
      `${name} sends text, and was handed ${handed} for PUT to dav.example.test. It refuses rather than send the request without its body`,
    );
    expect(sent).toEqual([]);
  });
});
