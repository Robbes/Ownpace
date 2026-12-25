// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * EVERY SOURCE THAT SENDS TEXT REFUSES A BODY THAT IS NOT TEXT, AND SENDS NOTHING
 * (2026-12-25; workplan 0006 §AK).
 *
 * Each source here makes a small HTTP client for itself when it is given
 * none: the one that reaches the provider. Each was a copy of one before it,
 * with `body: typeof body === 'string' ? body : undefined`, so a body that is
 * not text went out as no body at all. The two DAV sources had a refusal of
 * their own; the six others kept the line. The rule is one now (`textBodyOf`,
 * `@openmig/shared`), and this asks each client for it by a request of its
 * own: the text it is handed goes as it is, and bytes or a stream are refused
 * before anything is sent.
 *
 * The two fetches stand in here and answer 200: what is under test is what
 * each client hands them, and that it hands them nothing for a refusal.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TokenProvider } from '@openmig/shared';

const { sent, answer } = vi.hoisted(() => {
  const sent: Array<{ url: string; body: unknown }> = [];
  const answer = async (url: string, init?: { body?: unknown }): Promise<Response> => {
    sent.push({ url, body: init?.body });
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { sent, answer };
});
vi.mock('@openmig/shared/reachable-host', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/shared/reachable-host')>()),
  tenantFetch: vi.fn(answer),
}));
vi.mock('@openmig/shared/tls-floor', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/shared/tls-floor')>()),
  flooredFetch: vi.fn(answer),
}));

import { CalDAVSource } from './caldav-source.ts';
import { CarddavSource } from './carddav-source.ts';
import { GoogleTasksSource } from './google-tasks-source.ts';
import { GraphCalendarSource } from './graph-calendar-source.ts';
import { GraphContactsSource } from './graph-contacts-source.ts';
import { GraphDriveSource } from './graph-drive-source.ts';
import { GraphMailSource } from './graph-mail-source.ts';
import { GraphTodoSource } from './graph-todo-source.ts';
import type { HttpRequestOptions } from './dav-http.types.ts';

type Send = (options: HttpRequestOptions) => Promise<unknown>;
const tokens = { getToken: async () => ({ accessToken: 'a-token' }) } as unknown as TokenProvider;
const dav = { url: 'https://dav.example.test', username: 'anna', password: 'a-password' };
/** The client a source made for itself, given none. */
const own = (source: object): Send => {
  const client = (source as { httpClient: { request: Send } }).httpClient;
  return (options) => client.request(options);
};

const GRAPH = 'https://graph.microsoft.com/v1.0/me/anything';
const CLIENTS: ReadonlyArray<readonly [name: string, url: string, make: () => Send]> = [
  ['The CalDAV source', 'https://dav.example.test/calendars/anna/home/', () => own(new CalDAVSource(dav))],
  ['The CardDAV source', 'https://dav.example.test/addressbooks/anna/contacts/', () => own(new CarddavSource(dav))],
  ['The Google Tasks source', 'https://tasks.googleapis.com/tasks/v1/users/@me/lists', () => own(new GoogleTasksSource(tokens, 'a-tenant'))],
  ['The Microsoft calendar source', GRAPH, () => own(new GraphCalendarSource(tokens, 'a-tenant'))],
  ['The Microsoft To Do source', GRAPH, () => own(new GraphTodoSource(tokens, 'a-tenant'))],
  ['The Microsoft contacts source', GRAPH, () => own(new GraphContactsSource(tokens, 'a-tenant'))],
  ['The Microsoft mail source', GRAPH, () => own(new GraphMailSource(tokens, 'a-tenant'))],
  [
    'The Microsoft files source',
    GRAPH,
    () => {
      // Its every request goes through one method, which hands back the answer unread.
      const source = new GraphDriveSource({ tenantId: 'a-tenant', tokenProvider: tokens } as never);
      return (options) => (source as unknown as { sendRaw: Send }).sendRaw(options);
    },
  ],
];

beforeEach(() => {
  sent.length = 0;
});

describe.each(CLIENTS)('%s', (name, url, make) => {
  it('sends the text it is handed as it is, and a request without a body without one', async () => {
    const send = make();
    await send({ method: 'POST', url, body: '<text/>' });
    await send({ method: 'GET', url });
    expect(sent).toEqual([
      { url, body: '<text/>' },
      { url, body: undefined },
    ]);
  });

  it.each([
    ['bytes', () => new Uint8Array([1, 2, 3]), 'bytes'],
    ['a Buffer', () => Buffer.from('<text/>'), 'bytes'],
    ['a stream', () => new ReadableStream<Uint8Array>(), 'a stream'],
  ] as const)('refuses %s, in a sentence, and sends nothing', async (_what, body, handed) => {
    const send = make();
    await expect(send({ method: 'PUT', url, body: body() })).rejects.toThrow(
      `${name} sends text, and was handed ${handed} for PUT to ${new URL(url).host}. It refuses rather than send the request without its body`,
    );
    expect(sent).toEqual([]);
  });
});
