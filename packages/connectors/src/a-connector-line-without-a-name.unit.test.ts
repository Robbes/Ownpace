// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A CONNECTOR SAYS IN THE OPERATOR'S LOG WHEN A SERVER REFUSES SOMETHING
 * OF ONE FOLDER: which, by its hash, and nothing it is called (2026-12-24;
 * workplans 0055 T3 (e) and 0129).
 *
 * `scripts/a-log-line-that-names-a-folder.unit.test.ts` reads the lines. This
 * drives the real connectors against servers that say the name back in their
 * refusal, which no reading of a line shows.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarFolder, OAuth2Token, TargetEntry, TokenProvider } from '@openmig/shared';
import { inTheLog } from '@openmig/shared';
import { formatWithOptions } from 'node:util';
import { CalDAVSource } from './caldav-source.ts';
import type { HttpClient, HttpRequestOptions, HttpResponse } from './dav-http.types.ts';
import { GraphCalendarSource } from './graph-calendar-source.ts';
import { ImapFlowDavMailTarget } from './imapflow-dav-target.ts';
import { JmapFileTarget } from './jmap-file-target.ts';
import { doorOf } from './http-rate-limit.ts';

/** Everything the log was given, as the console would print it. */
let printed: () => string;

beforeEach(() => {
  const spies = (['warn', 'error', 'info', 'log', 'debug'] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => {}));
  printed = () => spies.flatMap((spy) => spy.mock.calls).map((call) => formatWithOptions({ depth: 9 }, ...(call as [unknown]))).join('\n');
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const multistatus = (inner: string): HttpResponse => ({
  status: 207,
  body: `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">${inner}</D:multistatus>`,
  headers: {},
});

describe('a refusal of one folder, in the operator’s log', () => {
  it('a calendar whose window the server refuses: its words, and not the address they repeat', async () => {
    const folder: CalendarFolder = { name: 'Divorce', path: '/dav/calendars/someone/divorce-lawyer/' };
    const client: HttpClient = {
      request: vi.fn(async (options: HttpRequestOptions): Promise<HttpResponse> =>
        String(options.body ?? '').includes('time-range')
          ? {
              status: 403,
              body: `<?xml version="1.0"?><D:error xmlns:D="DAV:"><D:message>No time-range on ${folder.path} for you</D:message></D:error>`,
              headers: {},
            }
          : multistatus(''),
      ),
    };
    const source = new CalDAVSource({ url: 'https://dav.example.org/', username: 'someone@example.org', password: 'x' }, { httpClient: client });
    (source as unknown as { calendarHomeSet: string }).calendarHomeSet = '/dav/calendars/someone/';
    await source.listSince(folder, undefined, { since: new Date('2026-08-26T00:00:00.000Z') });
    expect(printed()).toContain('403');
    expect(printed()).toContain('No time-range on [name left out] for you');
    expect(printed()).not.toContain('divorce-lawyer');
  });

  it('an event Graph gives and we cannot read: the calendar by its hash, and neither its name nor the event’s subject', async () => {
    const token: OAuth2Token = { accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 };
    const tokens = { getToken: async () => token, refresh: async () => token, isTokenValid: () => true } as unknown as TokenProvider;
    const event = {
      id: 'AAMk-1',
      iCalUId: 'uid-1',
      changeKey: 'ck',
      subject: 'Meeting the lawyer',
      type: 'singleInstance',
      start: { dateTime: 'not a time (Meeting the lawyer)', timeZone: 'UTC' },
      end: { dateTime: 'not a time either', timeZone: 'UTC' },
    };
    const client: HttpClient = {
      request: vi.fn(async (options: HttpRequestOptions): Promise<HttpResponse> => ({
        status: 200,
        headers: {},
        body: JSON.stringify(/events/.test(options.url) ? { value: [event] } : { value: [{ id: 'cal-1', name: 'Divorce' }] }),
      })),
    };
    const source = new GraphCalendarSource(tokens, 'tenant', undefined, { httpClient: client });
    const folder: CalendarFolder = { name: 'Divorce', path: '/calendars/cal-1' };
    const { unreadable } = await source.listSince(folder);
    expect(unreadable).toBe(1);
    expect(printed()).toContain(`could not read event AAMk-1 in calendar ${inTheLog(folder.path)}`);
    expect(printed()).toContain(`1 event(s) in calendar ${inTheLog(folder.path)} could not be read`);
    expect(printed()).not.toContain('Divorce');
    expect(printed()).not.toContain('Meeting the lawyer');
  });

  it('a mailbox that will not open for a sample: by its hash, the server’s words without its name', async () => {
    const target = new ImapFlowDavMailTarget({ host: 'imap.example.org', port: 993, tls: true, user: 'someone', password: 'x' } as never);
    const client = {
      getMailboxLock: async (path: string) => {
        throw Object.assign(new Error(`no such mailbox: ${path}`), {
          responseStatus: 'NO',
          responseText: `Unknown Mailbox: ${path}`,
          executedCommand: `7 SELECT "${path}"`,
        });
      },
    };
    vi.spyOn(target as unknown as { live: () => Promise<unknown> }, 'live').mockResolvedValue(client);
    const entry = { naturalKey: 'k', targetId: '7', mailboxId: 'Personal/Divorce lawyer' } as unknown as TargetEntry;
    await expect((target as unknown as { contentHashFor: (e: TargetEntry) => Promise<unknown> }).contentHashFor(entry)).resolves.toBeUndefined();
    expect(printed()).toContain(`could not open folder ${inTheLog('Personal/Divorce lawyer')} to sample UID 7`);
    expect(printed()).toContain('no such mailbox: [name left out]');
    expect(printed()).not.toContain('Divorce');
  });

  it('a file whose bytes are refused at the check: by its node, and not by the address that ends in its name', async () => {
    const session = {
      accounts: { acct: {} },
      primaryAccounts: { 'urn:ietf:params:jmap:filenode': 'acct' },
      apiUrl: 'https://0.0.0.0/jmap/',
      downloadUrl: 'https://0.0.0.0/jmap/download/{accountId}/{blobId}/{name}?accept={type}',
    };
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (input: unknown, init?: { method?: string }) => {
      const url = String(input instanceof Request ? input.url : input);
      asked.push(url);
      if (url.includes('/download/')) return new Response('no', { status: 403 });
      if ((init?.method ?? 'GET') === 'GET') return new Response(JSON.stringify(session), { status: 200, headers: { 'content-type': 'application/json' } });
      return new Response(
        JSON.stringify({ methodResponses: [['FileNode/get', { accountId: 'acct', list: [{ id: 'n-1', blobId: 'b-1', name: 'x' }] }, 'r1']], sessionState: 's' }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    const target = new JmapFileTarget({ baseUrl: 'https://mail.example.org', username: 'someone', password: 'x' } as never);
    const entry = { naturalKey: 'Divorce/settlement.pdf', targetId: 'n-1', mailboxId: '' } as unknown as TargetEntry;
    await expect(target.contentHashFor(entry)).resolves.toBeUndefined();
    expect(asked.some((url) => url.includes('settlement.pdf'))).toBe(true);
    expect(printed()).toContain('blob download failed for node n-1: HTTP 403');
    expect(printed()).not.toContain('settlement');
  });

  it('and a wait for a busy server names its door: the first two parts of the path', () => {
    expect(doorOf('https://mail.example.org/jmap/download/acct/b-1/settlement.pdf?accept=x')).toBe('/jmap/download');
    expect(doorOf('https://mail.example.org/jmap/')).toBe('/jmap/');
  });
});
