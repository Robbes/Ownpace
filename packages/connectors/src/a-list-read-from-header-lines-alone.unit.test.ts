// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LIST OF WHO WRITES IS READ FROM HEADER LINES ALONE (workplan 0188 T2;
 * ADR-0056).
 *
 * The one read the list makes of a mail source, asked of both sources on
 * fakes of their wire: IMAP fetches header fields and nothing else of a
 * message, from a mailbox opened read-only; Graph, which hands over every
 * header line when asked for any, is cut to the names asked for before
 * anything else sees them. Both read in parts, each message once, and refuse
 * a cursor that is not theirs rather than count a folder twice.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MailFolder, TokenProvider } from '@openmig/shared';
import { HEADER_LINES_READ, MailReadRefused, readsHeaderLines } from '@openmig/shared';
import type { HttpClient, HttpResponse } from './dav-http.types.ts';
import { GraphMailSource } from './graph-mail-source.ts';

// ---------------------------------------------------------------------------
// IMAP, on a fake of imapflow
// ---------------------------------------------------------------------------

interface FakeMessage {
  uid: number;
  internalDate: Date;
  /** The whole header block the server holds; a fetch answers only the fields asked for. */
  header: string;
}

let messages: FakeMessage[];
let box: { uidValidity: bigint; exists: number };
let opens: Array<{ path: string; options: unknown }>;
let fetches: Array<{ range: string; query: Record<string, unknown>; options: unknown }>;
let searches: Array<Record<string, unknown>>;
let searchRefused: boolean;
let missingMailbox: boolean;

/** The UIDs an IMAP sequence set names; `n:*` is every UID from n, and the last message always. */
function uidsOf(range: string): Set<number> {
  const out = new Set<number>();
  const highest = Math.max(0, ...messages.map((m) => m.uid));
  for (const part of range.split(',')) {
    const [a, b] = part.split(':');
    const from = Number(a);
    const to = b === undefined ? from : b === '*' ? highest : Number(b);
    for (let uid = Math.min(from, to); uid <= Math.max(from, to); uid++) out.add(uid);
  }
  return out;
}

/** Only the fields a `BODY.PEEK[HEADER.FIELDS (…)]` names, as a server answers them. */
function fieldsOf(header: string, names: string[]): Buffer {
  const wanted = new Set(names.map((n) => n.toLowerCase()));
  const kept = header
    .replace(/\r?\n[ \t]+/g, ' ')
    .split(/\r?\n/)
    .filter((line) => wanted.has(line.slice(0, line.indexOf(':')).toLowerCase()));
  return Buffer.from(`${kept.join('\r\n')}\r\n\r\n`, 'utf-8');
}

vi.mock('imapflow', () => {
  class FakeImapFlow {
    mailbox: unknown = false;
    on(): void {}
    async connect(): Promise<void> {}
    async logout(): Promise<void> {}
    close(): void {}
    async getMailboxLock(path: string, options?: unknown) {
      opens.push({ path, options });
      if (missingMailbox) {
        throw Object.assign(new Error('Command failed'), { mailboxMissing: true, responseStatus: 'NO' });
      }
      this.mailbox = { path, ...box };
      return { path, release: () => undefined };
    }
    async search(query: Record<string, unknown>) {
      searches.push(query);
      if (searchRefused) return false;
      const inRange = uidsOf(String(query.uid));
      const since = query.since as Date | undefined;
      return messages
        .filter((m) => inRange.has(m.uid))
        .filter((m) => since === undefined || m.internalDate.toISOString().slice(0, 10) >= since.toISOString().slice(0, 10))
        .map((m) => m.uid);
    }
    async fetchAll(range: string, query: Record<string, unknown>, options?: unknown) {
      fetches.push({ range, query, options });
      const wanted = uidsOf(range);
      return messages
        .filter((m) => wanted.has(m.uid))
        .map((m) => ({
          uid: m.uid,
          internalDate: m.internalDate,
          ...(Array.isArray(query.headers) ? { headers: fieldsOf(m.header, query.headers as string[]) } : {}),
        }));
    }
    async fetchOne(seq: string, query: Record<string, unknown>, options?: unknown) {
      fetches.push({ range: seq, query, options });
      const found = messages.find((m) => String(m.uid) === seq);
      if (!found) return false;
      return {
        uid: found.uid,
        internalDate: found.internalDate,
        headers: fieldsOf(found.header, query.headers as string[]),
      };
    }
  }
  return { ImapFlow: FakeImapFlow };
});

// Imported AFTER the mock is declared, the way vitest hoisting requires.
const { ImapFlowSource } = await import('./imapflow-source.ts');

const INBOX: MailFolder = { path: 'INBOX', specialUse: 'inbox' };
const NAMES = [...HEADER_LINES_READ];

function imap(): InstanceType<typeof ImapFlowSource> {
  return new ImapFlowSource({
    host: 'imap.old.example',
    port: 993,
    tls: true,
    auth: { user: 'me@old.example', password: 'not-a-real-password' },
  });
}

function mail(uid: number, day: string, extra = ''): FakeMessage {
  return {
    uid,
    internalDate: new Date(`${day}T10:00:00.000Z`),
    header:
      `From: Shop <news@shop.example>\r\n` +
      `To: me@old.example\r\n` +
      `Subject: A subject nobody asked for ${uid}\r\n` +
      `List-Id: Shop News <news.shop.example>\r\n` +
      `List-Unsubscribe: <https://shop.example/u/${uid}>,\r\n <mailto:leave@shop.example>\r\n` +
      `Received: from somewhere\r\n` +
      extra,
  };
}

beforeEach(() => {
  messages = [mail(3, '2026-03-01'), mail(4, '2026-04-01'), mail(7, '2026-05-01'), mail(8, '2026-06-01'), mail(9, '2026-07-01')];
  box = { uidValidity: 42n, exists: 5 };
  opens = [];
  fetches = [];
  searches = [];
  searchRefused = false;
  missingMailbox = false;
});

describe('IMAP: header lines alone', () => {
  it('says it reads header lines', () => {
    expect(readsHeaderLines(imap())).toBe(true);
  });

  it('fetches header fields, the arrival time and the UID, and nothing else of a message', async () => {
    await imap().readHeaderLines(INBOX, { names: NAMES, limit: 100 });
    expect(fetches).toHaveLength(1);
    const { query, options } = fetches[0]!;
    expect(Object.keys(query).sort()).toEqual(['headers', 'internalDate', 'uid']);
    expect(query.headers).toEqual(NAMES);
    // Never the message, its text, its parts, its envelope (the subject is in it) or its flags.
    for (const never of ['source', 'bodyParts', 'bodyStructure', 'envelope', 'flags', 'size']) {
      expect(query, never).not.toHaveProperty(never);
    }
    expect(options).toEqual({ uid: true });
  });

  it('opens the mailbox read-only, so the server holds the line too', async () => {
    const source = imap();
    await source.readHeaderLines(INBOX, { names: NAMES, limit: 100 });
    await source.readHeaderLinesOf('imap:42:7:INBOX', NAMES);
    expect(opens).toEqual([
      { path: 'INBOX', options: { readOnly: true } },
      { path: 'INBOX', options: { readOnly: true } },
    ]);
  });

  it('answers the lines asked for, unfolded, with when each arrived and where it is', async () => {
    const read = await imap().readHeaderLines(INBOX, { names: NAMES, limit: 1 });
    expect(read.messages).toEqual([
      {
        lines: [
          { name: 'From', value: 'Shop <news@shop.example>' },
          { name: 'List-Id', value: 'Shop News <news.shop.example>' },
          { name: 'List-Unsubscribe', value: '<https://shop.example/u/3>, <mailto:leave@shop.example>' },
        ],
        receivedAt: '2026-03-01T10:00:00.000Z',
        ref: 'imap:42:3:INBOX',
      },
    ]);
  });

  it('cuts a server that answers more than was asked to the names asked for', async () => {
    const read = await imap().readHeaderLines(INBOX, { names: ['From'], limit: 100 });
    for (const message of read.messages) {
      expect(message.lines.map((line) => line.name)).toEqual(['From']);
    }
  });

  it('reads a name a sender wrote without encoding it', async () => {
    messages = [mail(3, '2026-03-01')];
    messages[0]!.header = 'From: Café Zuid <hi@cafe.example>\r\nPrecedence: bulk\r\n';
    box.exists = 1;
    const read = await imap().readHeaderLines(INBOX, { names: NAMES, limit: 10 });
    expect(read.messages[0]!.lines[0]).toEqual({ name: 'From', value: 'Café Zuid <hi@cafe.example>' });
  });

  it('reads in parts, each message once, and says when there is no more', async () => {
    const source = imap();
    const seen: string[] = [];
    let cursor: string | undefined;
    let more = true;
    let readings = 0;
    while (more) {
      const read = await source.readHeaderLines(INBOX, { names: NAMES, limit: 2, ...(cursor !== undefined ? { cursor } : {}) });
      seen.push(...read.messages.map((m) => m.ref));
      cursor = read.nextCursor;
      more = read.more;
      readings += 1;
    }
    expect(readings).toBe(3);
    expect(seen).toEqual(['imap:42:3:INBOX', 'imap:42:4:INBOX', 'imap:42:7:INBOX', 'imap:42:8:INBOX', 'imap:42:9:INBOX']);
    expect(cursor).toBe('headers:42:9');

    // A reading after the last finds nothing, though `10:*` answers the last message again.
    fetches = [];
    const again = await source.readHeaderLines(INBOX, { names: NAMES, limit: 2, cursor: cursor! });
    expect(again).toEqual({ messages: [], nextCursor: 'headers:42:9', more: false });
    expect(fetches).toEqual([]);
  });

  it('reads only what arrived since, when a later reading goes on from its cursor', async () => {
    const source = imap();
    const first = await source.readHeaderLines(INBOX, { names: NAMES, limit: 100 });
    messages.push(mail(12, '2026-08-01'));
    box.exists = 6;
    const later = await source.readHeaderLines(INBOX, { names: NAMES, limit: 100, cursor: first.nextCursor });
    expect(later.messages.map((m) => m.ref)).toEqual(['imap:42:12:INBOX']);
    expect(later.nextCursor).toBe('headers:42:12');
  });

  it('asks only for the period, a day early so that no zone loses a message', async () => {
    const read = await imap().readHeaderLines(INBOX, { names: NAMES, limit: 100, since: new Date('2026-05-01T09:00:00.000Z') });
    expect((searches[0]!.since as Date).toISOString()).toBe('2026-04-30T00:00:00.000Z');
    expect(searches[0]!.uid).toBe('1:*');
    expect(read.messages.map((m) => m.ref)).toEqual(['imap:42:7:INBOX', 'imap:42:8:INBOX', 'imap:42:9:INBOX']);
  });

  it('reads nothing under a numbering the folder no longer has, and says the cursor is refused', async () => {
    const read = await imap().readHeaderLines(INBOX, { names: NAMES, limit: 100, cursor: 'headers:41:9' });
    expect(read).toEqual({ messages: [], nextCursor: '', more: false, cursorRefused: true });
    expect(searches).toEqual([]);
    expect(fetches).toEqual([]);
  });

  it.each(['graph-headers:2026-05-01T10:00:00Z|id-1', '42:10', 'since:1:42:10', ''])(
    'refuses a cursor that is not its own (%s) rather than read the folder as never read',
    async (cursor) => {
      const read = await imap().readHeaderLines(INBOX, { names: NAMES, limit: 100, cursor });
      expect(read.cursorRefused).toBe(true);
      expect(fetches).toEqual([]);
    },
  );

  it('never reads a refused search as an empty folder', async () => {
    searchRefused = true;
    const read = await imap().readHeaderLines(INBOX, { names: NAMES, limit: 100, since: new Date('2026-05-01T09:00:00.000Z') });
    expect(read.messages.map((m) => m.ref)).toEqual(['imap:42:7:INBOX', 'imap:42:8:INBOX', 'imap:42:9:INBOX']);
    // The fallback lists UIDs and dates only: still no text, no envelope.
    expect(Object.keys(fetches[0]!.query).sort()).toEqual(['internalDate', 'uid']);
  });

  it('does not ask an empty mailbox anything', async () => {
    messages = [];
    box.exists = 0;
    const read = await imap().readHeaderLines(INBOX, { names: NAMES, limit: 100 });
    expect(read).toEqual({ messages: [], nextCursor: 'headers:42:0', more: false });
    expect(searches).toEqual([]);
  });

  describe('one message again, by its reference', () => {
    it('reads its lines', async () => {
      const again = await imap().readHeaderLinesOf('imap:42:7:INBOX', NAMES);
      expect(again?.ref).toBe('imap:42:7:INBOX');
      expect(again?.receivedAt).toBe('2026-05-01T10:00:00.000Z');
      expect(again?.lines.map((line) => line.name)).toEqual(['From', 'List-Id', 'List-Unsubscribe']);
      expect(Object.keys(fetches[0]!.query).sort()).toEqual(['headers', 'internalDate', 'uid']);
    });

    it('is null when the folder was renumbered, the message is gone or the folder is', async () => {
      expect(await imap().readHeaderLinesOf('imap:41:7:INBOX', NAMES)).toBeNull();
      expect(await imap().readHeaderLinesOf('imap:42:5:INBOX', NAMES)).toBeNull();
      missingMailbox = true;
      expect(await imap().readHeaderLinesOf('imap:42:7:Gone', NAMES)).toBeNull();
    });

    it('is null for a reference that is not its own, with no mailbox opened', async () => {
      expect(await imap().readHeaderLinesOf('graph:AAMk-1', NAMES)).toBeNull();
      expect(opens).toEqual([]);
    });

    it('keeps a folder name with a colon in it whole', async () => {
      await imap().readHeaderLinesOf('imap:42:7:Projects: 2026/Shop', NAMES);
      expect(opens[0]!.path).toBe('Projects: 2026/Shop');
    });
  });
});

// ---------------------------------------------------------------------------
// Graph, on a fake HTTP client
// ---------------------------------------------------------------------------

const BASE = 'https://graph.microsoft.com/v1.0';
/** Graph names a folder by its display name. */
const GRAPH_INBOX: MailFolder = { path: 'Inbox', specialUse: 'inbox' };

function tokenProvider(): TokenProvider {
  const token = { accessToken: 'tok', expiresAt: new Date(Date.now() + 3600_000).toISOString() };
  return {
    getToken: vi.fn().mockResolvedValue(token),
    refresh: vi.fn().mockResolvedValue(token),
    isTokenValid: vi.fn().mockReturnValue(true),
    getTokenStatus: vi.fn().mockReturnValue({ isValid: true, timeUntilExpiry: 3600 }),
  } as unknown as TokenProvider;
}

function json(status: number, body: unknown): HttpResponse {
  return { status, body: JSON.stringify(body), headers: {} };
}

interface GraphFake {
  id: string;
  receivedDateTime: string;
  internetMessageHeaders: Array<{ name: string; value: string }>;
}

function graphMail(id: string, at: string): GraphFake {
  return {
    id,
    receivedDateTime: at,
    internetMessageHeaders: [
      { name: 'Received', value: 'from somewhere' },
      { name: 'From', value: 'Shop <news@shop.example>' },
      { name: 'To', value: 'me@old.example' },
      { name: 'Subject', value: `A subject nobody asked for ${id}` },
      { name: 'List-ID', value: '<news.shop.example>' },
      { name: 'Authentication-Results', value: 'spf=pass smtp.mailfrom=shop.example; dkim=pass header.d=shop.example' },
      { name: 'X-MS-Exchange-Organization-SCL', value: '1' },
    ],
  };
}

/**
 * A Graph that holds `mail` in one folder and answers a listing as asked:
 * `$filter=receivedDateTime ge …`, oldest first, `$top` to a page, with a
 * next link while there is more.
 */
function graph(mail: GraphFake[]): { source: GraphMailSource; seen: Array<{ url: string; method: string }> } {
  const seen: Array<{ url: string; method: string }> = [];
  const client: HttpClient = {
    async request(options) {
      seen.push({ url: options.url, method: options.method });
      const url = new URL(options.url);
      const wellKnown = /\/me\/mailFolders\/(inbox|sentitems|drafts|archive|junkemail|deleteditems)$/.exec(url.pathname);
      if (wellKnown) return wellKnown[1] === 'inbox' ? json(200, { id: 'id-inbox', displayName: 'Inbox' }) : json(404, {});
      if (url.pathname.endsWith('/me/mailFolders')) return json(200, { value: [{ id: 'id-inbox', displayName: 'Inbox' }] });
      if (url.pathname.endsWith('/me/mailFolders/id-inbox/messages')) {
        const filter = url.searchParams.get('$filter');
        const from = filter === null ? undefined : /^receivedDateTime ge (\S+)$/.exec(filter)![1]!;
        const skip = Number(url.searchParams.get('$skip') ?? '0');
        const top = Number(url.searchParams.get('$top'));
        const matching = [...mail]
          .sort((a, b) => (a.receivedDateTime < b.receivedDateTime ? -1 : a.receivedDateTime > b.receivedDateTime ? 1 : 0))
          .filter((m) => from === undefined || m.receivedDateTime >= from);
        const page = matching.slice(skip, skip + top);
        const next = new URL(options.url);
        next.searchParams.set('$skip', String(skip + top));
        return json(200, { value: page, ...(skip + top < matching.length ? { '@odata.nextLink': next.toString() } : {}) });
      }
      const one = /\/me\/messages\/([^/]+)$/.exec(url.pathname);
      if (one) {
        const found = mail.find((m) => m.id === decodeURIComponent(one[1]!));
        return found ? json(200, found) : json(404, { error: { code: 'ErrorItemNotFound' } });
      }
      throw new Error(`fake Graph: unrouted ${options.url}`);
    },
  };
  return { source: new GraphMailSource(tokenProvider(), 'tenant-1', undefined, { httpClient: client }), seen };
}

describe('Graph: header lines alone', () => {
  const mail = [
    graphMail('a', '2026-03-01T10:00:00Z'),
    graphMail('b', '2026-05-01T10:00:00Z'),
    graphMail('c', '2026-05-01T10:00:00Z'),
    graphMail('d', '2026-05-01T10:00:00Z'),
    graphMail('e', '2026-07-01T10:00:00Z'),
  ];

  it('says it reads header lines', () => {
    expect(readsHeaderLines(graph(mail).source)).toBe(true);
  });

  it('only ever GETs, and selects the id, the arrival time and the header lines', async () => {
    const { source, seen } = graph(mail);
    await source.readHeaderLines(GRAPH_INBOX, { names: NAMES, limit: 100, since: new Date('2026-04-01T08:30:00.123Z') });
    expect(new Set(seen.map((s) => s.method))).toEqual(new Set(['GET']));
    const listing = new URL(seen[seen.length - 1]!.url);
    expect(listing.pathname).toBe('/v1.0/me/mailFolders/id-inbox/messages');
    expect(listing.searchParams.get('$select')).toBe('id,receivedDateTime,internetMessageHeaders');
    expect(listing.searchParams.get('$orderby')).toBe('receivedDateTime asc');
    expect(listing.searchParams.get('$filter')).toBe('receivedDateTime ge 2026-04-01T08:30:00Z');
    // Never the message's text or its subject.
    expect(listing.searchParams.get('$select')).not.toMatch(/body|subject|bodyPreview|uniqueBody/i);
  });

  it('drops every header line Graph hands over beyond the names asked for', async () => {
    const { source } = graph(mail);
    const read = await source.readHeaderLines(GRAPH_INBOX, { names: NAMES, limit: 100 });
    expect(read.messages).toHaveLength(5);
    for (const message of read.messages) {
      expect(message.lines).toEqual([
        { name: 'From', value: 'Shop <news@shop.example>' },
        { name: 'List-ID', value: '<news.shop.example>' },
        { name: 'Authentication-Results', value: 'spf=pass smtp.mailfrom=shop.example; dkim=pass header.d=shop.example' },
      ]);
    }
    expect(read.messages[0]).toMatchObject({ receivedAt: '2026-03-01T10:00:00Z', ref: 'graph:a' });
  });

  it.each([1, 2, 3, 100])('reads in parts of %i, each message once, three of them arrived in one second', async (limit) => {
    const { source } = graph(mail);
    const seen: string[] = [];
    let cursor: string | undefined;
    let more = true;
    let readings = 0;
    while (more && readings < 20) {
      const read = await source.readHeaderLines(GRAPH_INBOX, { names: NAMES, limit, ...(cursor !== undefined ? { cursor } : {}) });
      seen.push(...read.messages.map((m) => m.ref));
      cursor = read.nextCursor;
      more = read.more;
      readings += 1;
    }
    expect(seen).toEqual(['graph:a', 'graph:b', 'graph:c', 'graph:d', 'graph:e']);
    expect(cursor).toBe('graph-headers:2026-07-01T10:00:00Z|e');
  });

  it('reads only what arrived since, when a later reading goes on from its cursor', async () => {
    const { source } = graph(mail);
    const first = await source.readHeaderLines(GRAPH_INBOX, { names: NAMES, limit: 100 });
    const laterMail = [...mail, graphMail('f', '2026-07-01T10:00:00Z'), graphMail('g', '2026-08-01T10:00:00Z')];
    const later = await graph(laterMail).source.readHeaderLines(GRAPH_INBOX, { names: NAMES, limit: 100, cursor: first.nextCursor });
    expect(later.messages.map((m) => m.ref)).toEqual(['graph:f', 'graph:g']);
  });

  it.each(['headers:42:9', 'graph-mail-delta:https://graph.microsoft.com/v1.0/me/x', 'graph-headers:yesterday|a', ''])(
    'refuses a cursor that is not its own (%s), and asks Graph nothing',
    async (cursor) => {
      const { source, seen } = graph(mail);
      const read = await source.readHeaderLines(GRAPH_INBOX, { names: NAMES, limit: 100, cursor });
      expect(read).toEqual({ messages: [], nextCursor: '', more: false, cursorRefused: true });
      expect(seen).toEqual([]);
    },
  );

  it('never reads a refusal as an empty folder', async () => {
    const client: HttpClient = {
      async request(options) {
        const path = new URL(options.url).pathname;
        if (path.endsWith('/mailFolders/inbox')) return json(200, { id: 'id-inbox', displayName: 'Inbox' });
        if (/\/mailFolders\/[a-z]+$/.test(path)) return json(404, {});
        if (path.endsWith('/mailFolders')) return json(200, { value: [{ id: 'id-inbox', displayName: 'Inbox' }] });
        return json(403, { error: { code: 'ErrorAccessDenied', message: 'Access is denied.' } });
      },
    };
    const source = new GraphMailSource(tokenProvider(), 'tenant-1', undefined, { httpClient: client });
    await expect(source.readHeaderLines(GRAPH_INBOX, { names: NAMES, limit: 100 })).rejects.toThrow(/reading the header lines of "Inbox" failed/);
  });

  // The scan says on its row why it stopped, by the class of what was thrown
  // and never by its words (`stoppedBecauseOf`). Graph's other failures are
  // plain errors, so the reads a scan makes carry the status beside the line.
  it('carries Graph’s status beside the line, for each read a scan makes', async () => {
    // `first`: Graph refuses the very first request, as it does for a sign-in
    // it will not take. Otherwise its well-known folders are simply not there
    // (404), so that the listing and the reads after it are what is refused.
    const refusing = (status: number, first: boolean): GraphMailSource =>
      new GraphMailSource(tokenProvider(), 'tenant-1', undefined, {
        httpClient: {
          async request(options) {
            const path = new URL(options.url).pathname;
            if (!first && /\/mailFolders\/[a-z]+$/.test(path)) return json(404, {});
            return json(status, { error: { code: 'ErrorAccessDenied', message: 'Access is denied.' } });
          },
        },
      });
    for (const [status, first] of [
      [401, true],
      [401, false],
      [403, true],
      [403, false],
      [500, false],
    ] as const) {
      const source = refusing(status, first);
      for (const read of [
        () => source.listFolders(),
        () => source.readHeaderLines(GRAPH_INBOX, { names: NAMES, limit: 100 }),
        () => source.readHeaderLinesOf('graph:m-1', NAMES),
      ]) {
        const thrown = await read().then(
          () => undefined,
          (error: unknown) => error,
        );
        expect(thrown).toBeInstanceOf(MailReadRefused);
        expect((thrown as MailReadRefused).status).toBe(status);
        // The line is the one it always was: nothing that reads it changed.
        expect((thrown as Error).message).toMatch(new RegExp(`failed: ${status} - `));
      }
    }
  });

  describe('one message again, by its reference', () => {
    it('reads its lines, cut to the names asked for', async () => {
      const { source, seen } = graph(mail);
      const again = await source.readHeaderLinesOf('graph:c', ['From']);
      expect(again).toEqual({
        lines: [{ name: 'From', value: 'Shop <news@shop.example>' }],
        receivedAt: '2026-05-01T10:00:00Z',
        ref: 'graph:c',
      });
      expect(seen).toEqual([{ url: `${BASE}/me/messages/c?$select=id,receivedDateTime,internetMessageHeaders`, method: 'GET' }]);
    });

    it('is null when Graph no longer has the message', async () => {
      expect(await graph(mail).source.readHeaderLinesOf('graph:gone', NAMES)).toBeNull();
    });

    it('is null for a reference that is not its own, and asks Graph nothing', async () => {
      const { source, seen } = graph(mail);
      expect(await source.readHeaderLinesOf('imap:42:7:INBOX', NAMES)).toBeNull();
      expect(await source.readHeaderLinesOf('graph:', NAMES)).toBeNull();
      expect(seen).toEqual([]);
    });
  });
});
