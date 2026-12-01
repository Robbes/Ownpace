// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LINK GRAPH HANDS BACK IS FOLLOWED ONLY ON THE CONNECTION'S OWN ORIGIN (an
 * outside, read-only check of 2026-12-01, RSK-01 F4 and F18).
 *
 * Graph pages a listing by naming the next page's full address
 * (`@odata.nextLink`) and ends a delta read with the address the next one
 * starts from (`@odata.deltaLink`), which a source stores as its cursor. Every
 * loop requested the address it was handed with the connection's bearer
 * token, wherever it pointed. Nothing could reach that today: the links come
 * from Graph's own answers over TLS. It is held in one place all the same, and
 * each case below is one of the places that follow such a link, a stored
 * cursor included: none of them sends a request to the other origin, and each
 * stops loudly, naming it. The directory listing's own case is in
 * `graph-directory.unit.test.ts`.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import type { TokenProvider } from '@openmig/shared';
import type { HttpClient } from './dav-http.types.ts';
import { linkOffOrigin, linkOnOrigin } from './graph-link.ts';
import { GraphCalendarSource } from './graph-calendar-source.ts';
import { GraphTodoSource } from './graph-todo-source.ts';
import { GraphMailSource } from './graph-mail-source.ts';
import { GraphContactsSource } from './graph-contacts-source.ts';
import { GraphDriveSource } from './graph-drive-source.ts';
import { listGroupMembers, listMailEnabledGroups } from './graph-groups.ts';
import { scanCalendarPermissions } from './graph-permission-scan.ts';
import { listCalendarPermissions, listDriveItemPermissions } from './graph-permissions.ts';

const BASE = 'https://graph.microsoft.com/v1.0';
const OTHER = 'https://elsewhere.example';
const AWAY = `${OTHER}/v1.0/next?$skiptoken=x`;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the guard', () => {
  it('lets a link on the base URL’s origin through', () => {
    expect(linkOffOrigin(`${BASE}/users?$skiptoken=x`, BASE)).toBeUndefined();
    // The origin, not the path: Graph's links name other paths of the same service.
    expect(linkOffOrigin('https://graph.microsoft.com/beta/me/drive/root/delta?token=t', BASE)).toBeUndefined();
    // Spelled differently, the same origin.
    expect(linkOffOrigin('https://GRAPH.microsoft.com:443/v1.0/users', BASE)).toBeUndefined();
    // A national cloud, compared with its own base, never with a fixed host.
    expect(linkOffOrigin('https://graph.microsoft.us/v1.0/users?$skiptoken=x', 'https://graph.microsoft.us/v1.0')).toBeUndefined();
    expect(linkOnOrigin(`${BASE}/users`, BASE, 'Listing')).toBe(`${BASE}/users`);
  });

  it.each([
    ['another host', 'https://elsewhere.example/v1.0/users'],
    ['a look-alike host', 'https://graph.microsoft.com.elsewhere.example/v1.0/users'],
    ['another scheme', 'http://graph.microsoft.com/v1.0/users'],
    ['another port', 'https://graph.microsoft.com:8443/v1.0/users'],
    ['a national cloud, from the global base', 'https://graph.microsoft.us/v1.0/users'],
    ['a path with no origin', '/v1.0/users?$skiptoken=x'],
    ['no URL at all', 'not a link'],
  ])('refuses %s, and says where it pointed', (_what, link) => {
    const refusal = linkOffOrigin(link, BASE);
    expect(refusal).toBeDefined();
    expect(refusal).toContain('https://graph.microsoft.com');
    expect(() => linkOnOrigin(link, BASE, 'Listing things')).toThrow(/^Listing things: /);
  });

  it('never repeats the link itself, which carries a paging token', () => {
    expect(linkOffOrigin('https://elsewhere.example/v1.0/users?$skiptoken=secret-ish', BASE)).not.toContain('skiptoken');
  });
});

/** A Graph that answers from a script, and remembers every address it was asked. */
function graph(answer: (url: string) => { status: number; body: unknown } | undefined) {
  const asked: string[] = [];
  const client: HttpClient = {
    request: async (options) => {
      asked.push(options.url);
      const reply = answer(options.url) ?? { status: 404, body: { error: { code: 'NotFound' } } };
      return {
        status: reply.status,
        body: typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body),
        headers: {},
      };
    },
  };
  return { client, asked };
}

const tokenProvider = {
  getToken: async () => ({ accessToken: 'tok', tokenType: 'Bearer', expiresAt: Date.now() / 1000 + 3600 }),
  refresh: async () => ({ accessToken: 'tok', tokenType: 'Bearer', expiresAt: Date.now() / 1000 + 3600 }),
  isTokenValid: () => true,
  getTokenStatus: () => ({ isValid: true, timeUntilExpiry: 3600 }),
} as unknown as TokenProvider;

const token = async () => 'tok';
const nextAway = { status: 200, body: { value: [], '@odata.nextLink': AWAY } };
const applicationPermissions = { applicationPermissions: true } as const;

/** What a listing ended with: its error's words, its failure's reason, or that it listed. */
async function outcomeOf(run: () => Promise<unknown>): Promise<string> {
  try {
    const result = (await run()) as { kind?: string; reason?: string };
    return result.reason ?? `listed (${result.kind ?? 'no kind'})`;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

const CASES: ReadonlyArray<{
  readonly name: string;
  /** A stored cursor: refused before any request, so nothing is asked at all. */
  readonly resumes?: true;
  readonly run: () => Promise<{ outcome: string; asked: ReadonlyArray<string> }>;
}> = [
  {
    name: 'calendar: the calendars',
    run: async () => {
      const { client, asked } = graph((url) => (url === `${BASE}/me/calendars` ? nextAway : undefined));
      const source = new GraphCalendarSource(tokenProvider, 't', {}, { httpClient: client });
      return { outcome: await outcomeOf(() => source.listFolders()), asked };
    },
  },
  {
    name: 'To Do: the lists',
    run: async () => {
      const { client, asked } = graph((url) => (url === `${BASE}/me/todo/lists` ? nextAway : undefined));
      const source = new GraphTodoSource(tokenProvider, 't', {}, { httpClient: client });
      return { outcome: await outcomeOf(() => source.listFolders()), asked };
    },
  },
  {
    name: 'mail: the folders',
    run: async () => {
      const { client, asked } = graph((url) => (url === `${BASE}/me/mailFolders?$top=100` ? nextAway : undefined));
      const source = new GraphMailSource(tokenProvider, 't', {}, { httpClient: client });
      return { outcome: await outcomeOf(() => source.listFolders()), asked };
    },
  },
  {
    name: 'mail: the message count',
    run: async () => {
      const { client, asked } = graph((url) => (url === `${BASE}/me/mailFolders?$top=100` ? nextAway : undefined));
      const source = new GraphMailSource(tokenProvider, 't', {}, { httpClient: client });
      return { outcome: await outcomeOf(() => source.countMessages()), asked };
    },
  },
  {
    name: 'mail: a delta page',
    run: async () => {
      const resumed = `${BASE}/me/mailFolders/f1/messages/delta?$deltatoken=t`;
      const { client, asked } = graph((url) => (url === resumed ? nextAway : undefined));
      const source = new GraphMailSource(tokenProvider, 't', {}, { httpClient: client });
      const folder = { path: 'Inbox', specialUse: 'inbox' as const };
      return {
        outcome: await outcomeOf(() => source.listSince(folder, { value: `graph-mail-delta:${resumed}` })),
        asked,
      };
    },
  },
  {
    name: 'mail: a stored cursor',
    resumes: true,
    run: async () => {
      const { client, asked } = graph(() => undefined);
      const source = new GraphMailSource(tokenProvider, 't', {}, { httpClient: client });
      const folder = { path: 'Inbox', specialUse: 'inbox' as const };
      return { outcome: await outcomeOf(() => source.listSince(folder, { value: `graph-mail-delta:${AWAY}` })), asked };
    },
  },
  {
    name: 'contacts: the folders',
    run: async () => {
      const { client, asked } = graph((url) => (url === `${BASE}/me/contactFolders` ? nextAway : undefined));
      const source = new GraphContactsSource(tokenProvider, 't', {}, { httpClient: client });
      return { outcome: await outcomeOf(() => source.listFolders()), asked };
    },
  },
  {
    name: 'contacts: a delta page',
    run: async () => {
      const first = `${BASE}/me/contactFolders/f1/contacts/delta`;
      const { client, asked } = graph((url) => (url === first ? nextAway : undefined));
      const source = new GraphContactsSource(tokenProvider, 't', {}, { httpClient: client });
      return { outcome: await outcomeOf(() => source.listSince({ path: '/contactFolders/f1', name: 'f1' })), asked };
    },
  },
  {
    name: 'contacts: a stored cursor',
    resumes: true,
    run: async () => {
      const { client, asked } = graph(() => undefined);
      const source = new GraphContactsSource(tokenProvider, 't', {}, { httpClient: client });
      const folder = { path: '/contactFolders/f1', name: 'f1' };
      return {
        outcome: await outcomeOf(() =>
          source.listSince(folder, { value: `graph-contacts-delta:/contactFolders/f1:${AWAY}` }),
        ),
        asked,
      };
    },
  },
  {
    name: 'files: a delta page',
    run: async () => {
      const asked = driveAnswering((url) => (url === `${BASE}/me/drive/root/delta` ? nextAway : undefined));
      const source = new GraphDriveSource({ tokenProvider, tenantId: 't' });
      return { outcome: await outcomeOf(() => source.listFolders()), asked };
    },
  },
  {
    name: 'files: the folder walk',
    run: async () => {
      // A delta read that names no root falls back to walking the folders.
      const asked = driveAnswering((url) =>
        url === `${BASE}/me/drive/root/delta`
          ? { status: 200, body: { value: [], '@odata.deltaLink': `${BASE}/me/drive/root/delta?token=t` } }
          : url === `${BASE}/me/drive/root/children`
            ? nextAway
            : undefined,
      );
      const source = new GraphDriveSource({ tokenProvider, tenantId: 't' });
      return { outcome: await outcomeOf(() => source.listFolders()), asked };
    },
  },
  {
    name: 'files: a stored cursor on the drive’s feed',
    resumes: true,
    run: async () => {
      const asked = driveAnswering(() => undefined);
      const source = new GraphDriveSource({ tokenProvider, tenantId: 't' });
      return { outcome: await outcomeOf(() => source.listSince({ path: '' }, { value: `graph-drive-feed::${AWAY}` })), asked };
    },
  },
  {
    name: 'files: a stored cursor on one folder',
    resumes: true,
    run: async () => {
      const asked = driveAnswering(() => undefined);
      const source = new GraphDriveSource({ tokenProvider, tenantId: 't' });
      return {
        outcome: await outcomeOf(() => source.listSince({ path: '/Docs' }, { value: `graph-drive-delta:/Docs:${AWAY}` })),
        asked,
      };
    },
  },
  {
    name: 'groups: the groups',
    run: async () => {
      const { client, asked } = graph((url) => (url.startsWith(`${BASE}/groups?`) ? nextAway : undefined));
      return { outcome: await outcomeOf(() => listMailEnabledGroups(token, client, applicationPermissions)), asked };
    },
  },
  {
    name: 'groups: a group’s members',
    run: async () => {
      const { client, asked } = graph((url) => (url.startsWith(`${BASE}/groups/g1/members?`) ? nextAway : undefined));
      return { outcome: await outcomeOf(() => listGroupMembers('g1', token, client)), asked };
    },
  },
  {
    name: 'sharing scan: a mailbox’s calendars',
    run: async () => {
      const { client, asked } = graph((url) =>
        url.startsWith(`${BASE}/users/anna%40acme.nl/calendars?`) ? nextAway : undefined,
      );
      return {
        outcome: await outcomeOf(() => scanCalendarPermissions('anna@acme.nl', token, client, applicationPermissions)),
        asked,
      };
    },
  },
  {
    name: 'sharing: a calendar’s permissions',
    run: async () => {
      const { client, asked } = graph((url) => (url.endsWith('/calendarPermissions') ? nextAway : undefined));
      return {
        outcome: await outcomeOf(() =>
          listCalendarPermissions('anna@acme.nl', 'c1', 'Anna', token, client, applicationPermissions),
        ),
        asked,
      };
    },
  },
  {
    name: 'sharing: a drive item’s permissions',
    run: async () => {
      const { client, asked } = graph((url) => (url.endsWith('/items/i1/permissions') ? nextAway : undefined));
      return {
        outcome: await outcomeOf(() => listDriveItemPermissions('d1', 'i1', '/i1', token, client, applicationPermissions)),
        asked,
      };
    },
  },
];

/** The drive source speaks `fetch` itself: the same script, served there. */
function driveAnswering(answer: (url: string) => { status: number; body: unknown } | undefined): string[] {
  const asked: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      asked.push(String(url));
      const reply = answer(String(url)) ?? { status: 404, body: { error: { code: 'NotFound' } } };
      return { status: reply.status, text: async () => JSON.stringify(reply.body), headers: new Map() };
    }),
  );
  return asked;
}

describe('every listing that follows a link Graph handed back', () => {
  it.each(CASES.map((c) => [c.name, c] as const))('%s: never asks the other origin, and says where it pointed', async (_name, c) => {
    const { outcome, asked } = await c.run();

    if (!c.resumes) expect(asked.length, 'the listing never started').toBeGreaterThan(0);
    // Every request stayed on the connection's own origin, compared as an
    // origin and not as a prefix of the address: stricter than "none went to
    // OTHER", since it also refuses any third origin.
    const own = new URL(BASE).origin;
    expect(asked.filter((url) => new URL(url).origin !== own)).toEqual([]);
    expect(outcome).toContain(OTHER);
  });
});
