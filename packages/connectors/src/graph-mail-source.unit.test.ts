// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * GraphMailSource (workplan 0023 T1 — ADR-0006's IMAP-disabled fallback).
 *
 * A fake HTTP client scripted per-URL proves the wire behavior: well-known
 * folders drive special-use authoritatively (localized names included), delta
 * pages are followed to the deltaLink, unlisted messages are COUNTED rather
 * than dropped, `@removed` entries are reported by id rather than listed (the
 * pass decides what they mean, and after cutover ignores them), and MIME comes
 * back as the exact bytes — never through a UTF-8 string round-trip.
 */

import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { log, type MailFolder, type TokenProvider } from '@openmig/shared';
import type { HttpClient, HttpResponse } from './dav-http.types.ts';
import { GraphMailSource } from './graph-mail-source.ts';

const BASE = 'https://graph.microsoft.com/v1.0';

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
  const text = JSON.stringify(body);
  return { status, body: text, headers: {} };
}

/** Routes URL (without query) or full URL to a scripted response. */
function fakeClient(routes: Record<string, HttpResponse | HttpResponse[]>): {
  client: HttpClient;
  seen: string[];
} {
  const seen: string[] = [];
  const remaining = new Map<string, HttpResponse[]>(
    Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]),
  );
  const client: HttpClient = {
    async request(options) {
      seen.push(options.url);
      const queue = remaining.get(options.url) ?? remaining.get(options.url.split('?')[0]!);
      const res = queue?.length === 1 ? queue[0] : queue?.shift();
      if (!res) throw new Error(`fakeClient: unrouted URL ${options.url}`);
      return res;
    },
  };
  return { client, seen };
}

/** The six well-known lookups, all resolving; deleteditems localized. */
function wellKnownRoutes(): Record<string, HttpResponse> {
  return {
    [`${BASE}/me/mailFolders/inbox`]: json(200, { id: 'id-inbox', displayName: 'Inbox' }),
    [`${BASE}/me/mailFolders/sentitems`]: json(200, { id: 'id-sent', displayName: 'Sent Items' }),
    [`${BASE}/me/mailFolders/drafts`]: json(200, { id: 'id-drafts', displayName: 'Drafts' }),
    [`${BASE}/me/mailFolders/archive`]: json(200, { id: 'id-archive', displayName: 'Archive' }),
    [`${BASE}/me/mailFolders/junkemail`]: json(200, { id: 'id-junk', displayName: 'Junk Email' }),
    [`${BASE}/me/mailFolders/deleteditems`]: json(200, { id: 'id-trash', displayName: 'Verwijderde items' }),
  };
}

function source(client: HttpClient): GraphMailSource {
  return new GraphMailSource(tokenProvider(), 'tenant-1', undefined, { httpClient: client });
}

describe('listFolders', () => {
  it('maps special-use from well-known ids — localized display names included', async () => {
    const { client } = fakeClient({
      ...wellKnownRoutes(),
      [`${BASE}/me/mailFolders`]: json(200, {
        value: [
          { id: 'id-inbox', displayName: 'Inbox', childFolderCount: 1 },
          { id: 'id-trash', displayName: 'Verwijderde items' },
          { id: 'id-projects', displayName: 'Projects' },
        ],
      }),
      [`${BASE}/me/mailFolders/id-inbox/childFolders`]: json(200, {
        value: [{ id: 'id-receipts', displayName: 'Receipts' }],
      }),
    });

    const folders = await source(client).listFolders();
    const byPath = new Map(folders.map((f) => [f.path, f]));

    // The localized bin is trash BY ID — a name heuristic could never say so.
    expect(byPath.get('Verwijderde items')?.specialUse).toBe('trash');
    expect(byPath.get('Inbox')?.specialUse).toBe('inbox');
    expect(byPath.get('Projects')?.specialUse).toBe('normal');
    // Nesting builds IMAP-shaped paths.
    expect(byPath.get('Inbox/Receipts')?.specialUse).toBe('normal');
  });

  // 0092 T12, 2026-12-31. A path is names with a slash between, and Outlook takes a slash
  // in a name. So *Facturen 2023/2024* had the path of a folder *2024* in *Facturen 2023*:
  // with both there, one was read twice, and the mail of the other never.
  it('gives a folder with a slash in its name a path that is no other folder’s, and reads each of them', async () => {
    const { client, seen } = fakeClient({
      ...wellKnownRoutes(),
      [`${BASE}/me/mailFolders`]: json(200, {
        value: [
          { id: 'id-both', displayName: 'Facturen 2023/2024', childFolderCount: 1 },
          { id: 'id-2023', displayName: 'Facturen 2023', childFolderCount: 1 },
          { id: 'id-dash', displayName: 'Facturen 2023-2024' },
          { id: 'id-alone', displayName: 'Auto/Motor' },
        ],
      }),
      [`${BASE}/me/mailFolders/id-both/childFolders`]: json(200, { value: [{ id: 'id-q1', displayName: 'Q1' }] }),
      [`${BASE}/me/mailFolders/id-2023/childFolders`]: json(200, { value: [{ id: 'id-2024', displayName: '2024' }] }),
      ...Object.fromEntries(
        ['both', '2023', 'dash', 'alone', 'q1', '2024'].map((id) => [`${BASE}/me/mailFolders/id-${id}/messages/delta`, json(200, { value: [], '@odata.deltaLink': `${BASE}/delta-${id}` })]),
      ),
    });
    const graph = source(client);
    const folders = await graph.listFolders();
    expect(Object.fromEntries(folders.map((f) => [f.path, f.place]))).toEqual({
      // The folder that is this path keeps it, and so does one that no other stands in the way of.
      'Facturen 2023': undefined,
      'Facturen 2023/2024': undefined,
      'Facturen 2023-2024': undefined,
      'Auto/Motor': ['Auto-Motor'],
      // The other one is called by its name with a dash, and by a number where that is a folder too.
      'Facturen 2023-2024 (2)': ['Facturen 2023-2024'],
      'Facturen 2023-2024 (2)/Q1': ['Facturen 2023-2024', 'Q1'],
    });
    const read: Record<string, string> = {};
    for (const folder of folders) {
      seen.length = 0;
      await graph.listSince(folder);
      read[folder.path] = /mailFolders\/([^/]+)\/messages/.exec(seen.find((url) => url.includes('/messages/delta')) ?? '')?.[1] ?? 'none';
    }
    expect(read).toEqual({
      'Facturen 2023': 'id-2023', 'Facturen 2023/2024': 'id-2024', 'Facturen 2023-2024': 'id-dash', 'Auto/Motor': 'id-alone',
      'Facturen 2023-2024 (2)': 'id-both', 'Facturen 2023-2024 (2)/Q1': 'id-q1',
    });
  });

  // 0092 T12, 2026-12-31. Graph lists a search folder among the folders, and says so in its type
  // alone. What it shows lies in other folders, and comes along from there.
  it('leaves a search folder out, wherever it stands, and what is under it', async () => {
    const asked = { '@odata.type': '#microsoft.graph.mailSearchFolder', filterQuery: "contains(subject, 'weekly digest')" };
    const { client, seen } = fakeClient({
      ...wellKnownRoutes(),
      [`${BASE}/me/mailFolders`]: json(200, {
        value: [
          { id: 'id-inbox', displayName: 'Inbox', childFolderCount: 2 },
          { ...asked, id: 'id-digests', displayName: 'Weekly digests', childFolderCount: 1 },
          // A type that says it is an ordinary one is no reason to leave it out.
          { '@odata.type': '#microsoft.graph.mailFolder', id: 'id-work', displayName: 'Work' },
        ],
      }),
      [`${BASE}/me/mailFolders/id-inbox/childFolders`]: json(200, {
        value: [
          { ...asked, id: 'id-unread', displayName: 'Unread' },
          { id: 'id-receipts', displayName: 'Receipts' },
        ],
      }),
    });
    expect((await source(client).listFolders()).map((f) => f.path)).toEqual(['Inbox', 'Work', 'Inbox/Receipts']);
    expect(seen.some((url) => url.includes('id-digests')), 'nor is it asked what is in it').toBe(false);
  });

  // 2026-12-23: a folder deleted in Outlook lies in Deleted Items, with its
  // mail, and was copied like any other.
  it('says which of Deleted Items and Junk Email a folder lies in, at any depth', async () => {
    const { client } = fakeClient({
      ...wellKnownRoutes(),
      [`${BASE}/me/mailFolders`]: json(200, {
        value: [
          { id: 'id-inbox', displayName: 'Inbox', childFolderCount: 1 },
          { id: 'id-trash', displayName: 'Verwijderde items', childFolderCount: 1 },
          { id: 'id-junk', displayName: 'Ongewenste e-mail', childFolderCount: 1 },
        ],
      }),
      [`${BASE}/me/mailFolders/id-inbox/childFolders`]: json(200, { value: [{ id: 'id-bills', displayName: 'Rekeningen' }] }),
      [`${BASE}/me/mailFolders/id-trash/childFolders`]: json(200, {
        value: [{ id: 'id-old', displayName: 'Oud project', childFolderCount: 1 }],
      }),
      [`${BASE}/me/mailFolders/id-old/childFolders`]: json(200, { value: [{ id: 'id-2019', displayName: '2019' }] }),
      [`${BASE}/me/mailFolders/id-junk/childFolders`]: json(200, { value: [{ id: 'id-news', displayName: 'Nieuws' }] }),
    });

    const folders = await source(client).listFolders();
    expect(Object.fromEntries(folders.map((f) => [f.path, f.insideOf]))).toEqual({
      Inbox: undefined,
      'Verwijderde items': undefined,
      'Ongewenste e-mail': undefined,
      'Inbox/Rekeningen': undefined,
      'Verwijderde items/Oud project': 'trash',
      'Verwijderde items/Oud project/2019': 'trash',
      'Ongewenste e-mail/Nieuws': 'junk',
    });
    // And the role of the one at the top, which a new account goes by (0092 T10).
    expect(Object.fromEntries(folders.map((f) => [f.path, f.underRole]))).toEqual({
      Inbox: undefined,
      'Verwijderde items': undefined,
      'Ongewenste e-mail': undefined,
      'Inbox/Rekeningen': 'inbox',
      'Verwijderde items/Oud project': 'trash',
      'Verwijderde items/Oud project/2019': 'trash',
      'Ongewenste e-mail/Nieuws': 'junk',
    });
  });

  // 2026-12-23: a person's own *Junk* beside the real Junk Email was left out
  // of the copy on its name, and their own *Trash* was read as their bin.
  it('takes a name for Trash or Junk only where Graph did not name that folder, and the other roles as before', async () => {
    const listing = {
      [`${BASE}/me/mailFolders`]: json(200, {
        value: [
          { id: 'id-trash', displayName: 'Verwijderde items' },
          { id: 'id-own-trash', displayName: 'Trash' },
          { id: 'id-own-junk', displayName: 'Junk' },
          { id: 'id-own-archive', displayName: 'Archive' },
        ],
      }),
    };
    const roles = async (routes: Record<string, HttpResponse>) =>
      Object.fromEntries((await source(fakeClient({ ...routes, ...listing }).client).listFolders()).map((f) => [f.path, f.specialUse]));

    expect(await roles(wellKnownRoutes())).toEqual({
      'Verwijderde items': 'trash',
      Trash: 'normal',
      Junk: 'normal',
      Archive: 'archive',
    });
    // No Junk Email on this mailbox: the name is all there is to go by.
    expect(
      await roles({ ...wellKnownRoutes(), [`${BASE}/me/mailFolders/junkemail`]: json(404, { error: { code: 'ErrorItemNotFound' } }) }),
    ).toMatchObject({ Trash: 'normal', Junk: 'junk' });
  });

  it('tolerates a missing well-known folder (404) instead of failing the listing', async () => {
    const routes = wellKnownRoutes();
    routes[`${BASE}/me/mailFolders/archive`] = json(404, { error: { code: 'ErrorItemNotFound' } });
    const { client } = fakeClient({
      ...routes,
      [`${BASE}/me/mailFolders`]: json(200, { value: [{ id: 'id-inbox', displayName: 'Inbox' }] }),
    });

    const folders = await source(client).listFolders();
    expect(folders).toHaveLength(1);
    expect(folders[0]!.specialUse).toBe('inbox');
  });
});

describe('listSince', () => {
  const inboxFolder = { path: 'Inbox', name: 'Inbox', specialUse: 'inbox' as const };

  function listingRoutes(extra: Record<string, HttpResponse | HttpResponse[]>) {
    return {
      ...wellKnownRoutes(),
      [`${BASE}/me/mailFolders`]: json(200, { value: [{ id: 'id-inbox', displayName: 'Inbox' }] }),
      ...extra,
    };
  }

  it('says when a draft was last written to, and of nothing else (0092 T19)', async () => {
    const at = { receivedDateTime: '2026-12-30T09:00:00Z', lastModifiedDateTime: '2026-12-31T16:20:00Z' };
    const { client } = fakeClient(
      listingRoutes({
        [`${BASE}/me/mailFolders/id-inbox/messages/delta`]: json(200, {
          value: [
            { id: 'g1', internetMessageId: '<draft@x>', isRead: true, isDraft: true, ...at },
            // Read, flagged or moved: a letter that arrived is not written to by any of it.
            { id: 'g2', internetMessageId: '<letter@x>', isRead: true, isDraft: false, ...at },
            // From a link that was stored before the date was asked for.
            { id: 'g3', internetMessageId: '<older@x>', isRead: true, isDraft: true, receivedDateTime: at.receivedDateTime },
          ],
          '@odata.deltaLink': `${BASE}/delta-token-1`,
        }),
      }),
    );
    const { items } = await source(client).listSince(inboxFolder);
    expect(items.map(({ receivedAt, changedAt }) => [receivedAt, changedAt])).toEqual([
      ['2026-12-30T09:00:00Z', '2026-12-31T16:20:00Z'],
      ['2026-12-30T09:00:00Z', undefined],
      ['2026-12-30T09:00:00Z', undefined],
    ]);
  });

  /** With the Message-ID it says which email it is, where several have one (0092 T17). */
  it('says when a letter was sent, and not of a draft, nor by a link that did not ask for it', async () => {
    const at = { internetMessageId: '<scan@printer>', isRead: true, receivedDateTime: '2026-09-01T10:00:09Z' };
    const { client } = fakeClient(
      listingRoutes({
        [`${BASE}/me/mailFolders/id-inbox/messages/delta`]: json(200, {
          value: [
            { id: 'g1', isDraft: false, sentDateTime: '2026-09-01T10:00:00Z', ...at },
            { id: 'g2', isDraft: true, sentDateTime: '2026-09-01T10:00:00Z', ...at },
            { id: 'g3', isDraft: false, ...at },
          ],
          '@odata.deltaLink': `${BASE}/delta-token-1`,
        }),
      }),
    );
    const { items } = await source(client).listSince(inboxFolder);
    expect(items.map(({ sentAt }) => sentAt)).toEqual([Date.UTC(2026, 8, 1, 10) / 1000, undefined, undefined]);
  });

  it('follows pages to the deltaLink and maps items (keywords, receivedAt, sourceRef)', async () => {
    const { client } = fakeClient(
      listingRoutes({
        [`${BASE}/me/mailFolders/id-inbox/messages/delta`]: json(200, {
          value: [
            {
              id: 'g1',
              internetMessageId: '<a@x>',
              receivedDateTime: '2026-08-01T10:00:00Z',
              isRead: true,
              flag: { flagStatus: 'flagged' },
            },
          ],
          '@odata.nextLink': `${BASE}/page2`,
        }),
        [`${BASE}/page2`]: json(200, {
          value: [{ id: 'g2', internetMessageId: '<b@x>', isRead: false, isDraft: true }],
          '@odata.deltaLink': `${BASE}/delta-token-1`,
        }),
      }),
    );

    const s = source(client);
    await s.listFolders();
    const { items, nextCursor, unlisted } = await s.listSince(inboxFolder);

    expect(items.map((i) => i.messageId)).toEqual(['<a@x>', '<b@x>']);
    expect(items[0]!.keywords).toEqual(['$seen', '$flagged']);
    expect(items[0]!.receivedAt).toBe('2026-08-01T10:00:00Z');
    expect(items[0]!.sourceRef).toBe('g1');
    expect(items[1]!.keywords).toEqual(['$draft']);
    // `isRead: false` is read state known: unread, and lands unread (0171 §5.3).
    expect(items[1]!.readStateUnknown).toBeUndefined();
    expect(nextCursor.value).toBe(`graph-mail-delta@folder:id-inbox|${BASE}/delta-token-1`);
    expect(unlisted).toBeUndefined();
  });

  it('lists a message whose isRead is missing as read, and says its read state is not known (0171 §5.3)', async () => {
    // Graph gives `isRead` on every message it lists; should a listing ever
    // leave it out, the message lands read as before, and nothing is compared.
    const { client } = fakeClient(
      listingRoutes({
        [`${BASE}/me/mailFolders/id-inbox/messages/delta`]: json(200, {
          value: [{ id: 'g3', internetMessageId: '<c@x>', flag: { flagStatus: 'flagged' } }],
          '@odata.deltaLink': `${BASE}/delta-token-2`,
        }),
      }),
    );
    const s = source(client);
    await s.listFolders();
    const { items } = await s.listSince(inboxFolder);
    expect(items[0]!.keywords).toEqual(['$seen', '$flagged']);
    expect(items[0]!.readStateUnknown).toBe(true);
  });

  it('resumes from a persisted deltaLink cursor without re-resolving the folder', async () => {
    const { client, seen } = fakeClient({
      [`${BASE}/delta-token-1`]: json(200, {
        value: [{ id: 'g3', internetMessageId: '<c@x>' }],
        '@odata.deltaLink': `${BASE}/delta-token-2`,
      }),
    });

    const { items, nextCursor } = await source(client).listSince(inboxFolder, {
      value: `graph-mail-delta:${BASE}/delta-token-1`,
    });

    expect(items.map((i) => i.messageId)).toEqual(['<c@x>']);
    expect(nextCursor.value).toBe(`graph-mail-delta:${BASE}/delta-token-2`);
    // No folder listing happened — the cursor alone drove the request.
    expect(seen).toEqual([`${BASE}/delta-token-1`]);
  });

  describe('with since (workplan 0170 §4.1, §11 question 1)', () => {
    const SINCE = new Date('2026-08-26T00:00:00Z');
    function windowRoutes() {
      return listingRoutes({
        [`${BASE}/me/mailFolders/id-inbox/messages/delta`]: json(200, {
          value: [
            { id: 'g-old', internetMessageId: '<old@x>', receivedDateTime: '2025-07-01T10:00:00Z' },
            { id: 'g-new', internetMessageId: '<new@x>', receivedDateTime: '2026-10-01T10:00:00Z' },
          ],
          '@odata.deltaLink': `${BASE}/delta-token-1`,
        }),
      });
    }

    it('sends no $filter: a filtered messages delta lists at most 5,000 messages, and the rest would be lost', async () => {
      const { client, seen } = fakeClient(windowRoutes());
      const s = source(client);
      await s.listFolders();
      await s.listSince(inboxFolder, undefined, { since: SINCE });
      const delta = seen.filter((url) => url.includes('/messages/delta'));
      expect(delta).toEqual([`${BASE}/me/mailFolders/id-inbox/messages/delta?$select=id,internetMessageId,receivedDateTime,sentDateTime,lastModifiedDateTime,isRead,isDraft,flag`]);
      expect(delta.some((url) => /\$filter|receivedDateTime\s*ge/i.test(url))).toBe(false);
    });

    it('lists the same items and the same cursor as without since: the loop sets aside what is older', async () => {
      const a = source(fakeClient(windowRoutes()).client);
      await a.listFolders();
      const windowed = await a.listSince(inboxFolder, undefined, { since: SINCE });
      const b = source(fakeClient(windowRoutes()).client);
      await b.listFolders();
      const whole = await b.listSince(inboxFolder);
      expect(windowed).toEqual(whole);
      // So the deltaLink it returns was made by a whole listing, and claims
      // nothing that was not seen: true for a later full listing too.
      expect(windowed.items.map((i) => i.sourceRef)).toEqual(['g-old', 'g-new']);
    });
  });

  describe('with titles (workplan 0162 §2 (a); the owner, on live, 2026-12-24)', () => {
    // A test migration picks its mail by the subject. Graph's listing named no
    // subject, so the marker found none in any message, and the screen said
    // that no mail was found to copy.
    const PLAIN = '$select=id,internetMessageId,receivedDateTime,sentDateTime,lastModifiedDateTime,isRead,isDraft,flag';
    const whole = `${BASE}/me/mailFolders/id-inbox/messages/delta`;
    const firstListings = (seen: string[]) => seen.filter((url) => url.startsWith(`${whole}?`));

    it('asks Graph for no subject, and carries none, for a caller that does not pick by titles', async () => {
      const { client, seen } = fakeClient(
        listingRoutes({
          [whole]: json(200, {
            // Sent all the same, which Graph would not do: it is not passed on.
            value: [{ id: 'g1', internetMessageId: '<a@x>', subject: 'Not asked for' }],
            '@odata.deltaLink': `${BASE}/delta-plain`,
          }),
        }),
      );
      const s = source(client);
      const { items, nextCursor } = await s.listSince(inboxFolder);

      expect(firstListings(seen)).toEqual([`${whole}?${PLAIN}`]);
      expect(items.map((item) => 'subject' in item)).toEqual([false]);
      expect(nextCursor.value).toBe(`graph-mail-delta@folder:id-inbox|${BASE}/delta-plain`);
    });

    it('asked for titles, asks Graph for each subject and carries one on every item, empty where a message has none', async () => {
      const { client, seen } = fakeClient(
        listingRoutes({
          [whole]: json(200, {
            value: [
              { id: 'g1', internetMessageId: '<a@x>', subject: 'Re: [Ownpace-test] test mail' },
              { id: 'g2', internetMessageId: '<b@x>', subject: null },
              { id: 'g3', internetMessageId: '<c@x>' },
            ],
            '@odata.deltaLink': `${BASE}/delta-titled`,
          }),
        }),
      );
      const s = source(client);
      const { items, nextCursor } = await s.listSince(inboxFolder, undefined, { titles: true });

      expect(firstListings(seen)).toEqual([`${whole}?${PLAIN},subject`]);
      expect(items.map((item) => item.subject)).toEqual(['Re: [Ownpace-test] test mail', '', '']);
      // The cursor says its link was made with subjects: Graph keeps a listing's fields in its link.
      expect(nextCursor.value).toBe(`graph-mail-delta+subject@folder:id-inbox|${BASE}/delta-titled`);
    });

    it('goes on from a link that was made with subjects, and the cursor it ends on says so too', async () => {
      const { client, seen } = fakeClient({
        [`${BASE}/delta-titled`]: json(200, {
          value: [{ id: 'g4', internetMessageId: '<d@x>', subject: '[Ownpace-test] later' }],
          '@odata.deltaLink': `${BASE}/delta-titled-2`,
        }),
      });
      const { items, nextCursor } = await source(client).listSince(
        inboxFolder,
        { value: `graph-mail-delta+subject:${BASE}/delta-titled` },
        { titles: true },
      );

      expect(seen).toEqual([`${BASE}/delta-titled`]);
      expect(items.map((item) => item.subject)).toEqual(['[Ownpace-test] later']);
      expect(nextCursor.value).toBe(`graph-mail-delta+subject:${BASE}/delta-titled-2`);
    });

    it('does not follow a link that was made without subjects: the folder is read from its beginning with them, once', async () => {
      // No route for the stored link: asking it is an error here. What it
      // would answer carries no subject, for a message that came later either.
      const { client, seen } = fakeClient(
        listingRoutes({
          [whole]: json(200, {
            value: [{ id: 'g1', internetMessageId: '<a@x>', subject: '[Ownpace-test] there all along' }],
            '@odata.deltaLink': `${BASE}/delta-titled`,
          }),
          [`${BASE}/delta-titled`]: json(200, { value: [], '@odata.deltaLink': `${BASE}/delta-titled-2` }),
        }),
      );
      const s = source(client);
      const first = await s.listSince(inboxFolder, { value: `graph-mail-delta:${BASE}/delta-plain` }, { titles: true });

      expect(seen).not.toContain(`${BASE}/delta-plain`);
      expect(firstListings(seen)).toEqual([`${whole}?${PLAIN},subject`]);
      expect(first.items.map((item) => item.subject)).toEqual(['[Ownpace-test] there all along']);
      expect(first.nextCursor.value).toBe(`graph-mail-delta+subject@folder:id-inbox|${BASE}/delta-titled`);

      // Once: the next listing goes on from the link that reading ended on.
      const second = await s.listSince(inboxFolder, first.nextCursor, { titles: true });
      expect(firstListings(seen)).toHaveLength(1);
      expect(second.items).toEqual([]);
      expect(second.nextCursor.value).toBe(`graph-mail-delta+subject@folder:id-inbox|${BASE}/delta-titled-2`);
    });

    it('claims nothing for a folder that reading finds empty, as any reading from the beginning for a pass that held a cursor', async () => {
      const { client } = fakeClient(
        listingRoutes({ [whole]: json(200, { value: [], '@odata.deltaLink': `${BASE}/delta-titled` }) }),
      );
      const { items, nextCursor } = await source(client).listSince(
        inboxFolder,
        { value: `graph-mail-delta:${BASE}/delta-plain` },
        { titles: true },
      );
      expect(items).toEqual([]);
      expect(nextCursor.value).toBe('');
    });

    it('keeps a link the kind it was made: with subjects for a caller that asks for none, and without', async () => {
      const { client, seen } = fakeClient({
        [`${BASE}/delta-titled`]: json(200, {
          value: [{ id: 'g5', internetMessageId: '<e@x>', subject: 'Given by the link' }],
          '@odata.deltaLink': `${BASE}/delta-titled-2`,
        }),
        [`${BASE}/delta-plain`]: json(200, {
          value: [{ id: 'g6', internetMessageId: '<f@x>' }],
          '@odata.deltaLink': `${BASE}/delta-plain-2`,
        }),
      });
      const s = source(client);
      const titled = await s.listSince(inboxFolder, { value: `graph-mail-delta+subject:${BASE}/delta-titled` });
      const plain = await s.listSince(inboxFolder, { value: `graph-mail-delta:${BASE}/delta-plain` });

      expect(seen).toEqual([`${BASE}/delta-titled`, `${BASE}/delta-plain`]);
      expect(titled.nextCursor.value).toBe(`graph-mail-delta+subject:${BASE}/delta-titled-2`);
      expect(plain.nextCursor.value).toBe(`graph-mail-delta:${BASE}/delta-plain-2`);
      expect(plain.items.map((item) => 'subject' in item)).toEqual([false]);
    });
  });

  it('counts the messages it cannot list instead of dropping them silently, as unlisted and never as unkeyable', async () => {
    const { client } = fakeClient(
      listingRoutes({
        [`${BASE}/me/mailFolders/id-inbox/messages/delta`]: json(200, {
          value: [
            { id: 'g1', internetMessageId: null },
            { id: 'g2', internetMessageId: '<b@x>' },
          ],
          '@odata.deltaLink': `${BASE}/delta-token-1`,
        }),
      }),
    );

    const s = source(client);
    await s.listFolders();
    const listed = await s.listSince(inboxFolder);
    const { items, unlisted } = listed;
    expect(items).toHaveLength(1);
    expect(unlisted).toBe(1);
    // `unkeyable` means "migrated under a generated id" to every reader of it;
    // Graph derives no id, so a message here is left behind, not given one.
    expect('unkeyable' in listed).toBe(false);
  });

  it('reports @removed entries by id — and does not count them as unlisted', async () => {
    const { client } = fakeClient(
      listingRoutes({
        [`${BASE}/me/mailFolders/id-inbox/messages/delta`]: json(200, {
          value: [
            { id: 'g1', '@removed': { reason: 'deleted' } },
            { id: 'g2', internetMessageId: '<b@x>' },
          ],
          '@odata.deltaLink': `${BASE}/delta-token-1`,
        }),
      }),
    );

    const s = source(client);
    await s.listFolders();
    const { items, unlisted, removed } = await s.listSince(inboxFolder);
    expect(items.map((i) => i.messageId)).toEqual(['<b@x>']);
    expect(unlisted).toBeUndefined();
    // The id, because a removed entry has no internetMessageId left — it is
    // matched back to the ledger row through the sourceRef recorded at copy.
    expect(removed).toEqual(['g1']);
  });

  it('omits `removed` entirely when the server reported none', async () => {
    // Omitted, not [] — "reported none" and "cannot report" must not read
    // the same downstream.
    const { client } = fakeClient(
      listingRoutes({
        [`${BASE}/me/mailFolders/id-inbox/messages/delta`]: json(200, {
          value: [{ id: 'g2', internetMessageId: '<b@x>' }],
          '@odata.deltaLink': `${BASE}/delta-token-1`,
        }),
      }),
    );

    const s = source(client);
    await s.listFolders();
    const result = await s.listSince(inboxFolder);
    expect('removed' in result).toBe(false);
  });

  it('throws an honest error (status + body) on a failed delta call', async () => {
    const { client } = fakeClient(
      listingRoutes({
        [`${BASE}/me/mailFolders/id-inbox/messages/delta`]: json(401, {
          error: { code: 'InvalidAuthenticationToken' },
        }),
      }),
    );

    const s = source(client);
    await s.listFolders();
    await expect(s.listSince(inboxFolder)).rejects.toThrow(/401.*InvalidAuthenticationToken/s);
  });
});

describe('fetch', () => {
  const item = {
    messageId: '<a@x>',
    folder: { path: 'Inbox', specialUse: 'inbox' as const },
    keywords: [],
    receivedAt: '2026-08-01T10:00:00Z',
    sourceRef: 'g1',
  };

  it('returns the exact bytes — never a UTF-8 string round-trip', async () => {
    // 0xFF 0xFE is invalid UTF-8: a decode/encode round trip would mangle it
    // into replacement characters (the measured failure dav-http.types.ts
    // documents for file content).
    const bytes = new Uint8Array([0x4d, 0x49, 0x4d, 0x45, 0xff, 0xfe, 0x00, 0x01]);
    const { client } = fakeClient({
      [`${BASE}/me/messages/g1/$value`]: {
        status: 200,
        body: new TextDecoder().decode(bytes),
        bodyBytes: bytes,
        headers: {},
      },
    });

    const raw = await source(client).fetch(item);
    expect(Array.from(raw.rfc822)).toEqual(Array.from(bytes));
  });

  it('refuses a client that cannot provide bodyBytes rather than corrupting MIME', async () => {
    const { client } = fakeClient({
      [`${BASE}/me/messages/g1/$value`]: { status: 200, body: 'MIME…', headers: {} },
    });

    await expect(source(client).fetch(item)).rejects.toThrow(/bodyBytes/);
  });
});

/**
 * THE MESSAGE COUNT EXCHANGE ALREADY KEEPS (workplan 0114 T10): summed from
 * `totalItemCount` on every folder the walk lists, nested folders and pages
 * included, and no message ever fetched.
 */
describe('countMessages', () => {
  it('sums totalItemCount across nested folders and pages', async () => {
    const { client, seen } = fakeClient({
      [`${BASE}/me/mailFolders`]: json(200, {
        value: [
          { id: 'id-inbox', displayName: 'Inbox', childFolderCount: 1, totalItemCount: 120 },
          { id: 'id-sent', displayName: 'Sent Items', childFolderCount: 0, totalItemCount: 30 },
        ],
        '@odata.nextLink': `${BASE}/me/mailFolders?$skip=2`,
      }),
      [`${BASE}/me/mailFolders?$skip=2`]: json(200, {
        value: [{ id: 'id-archive', displayName: 'Archive', childFolderCount: 0, totalItemCount: 1000 }],
      }),
      [`${BASE}/me/mailFolders/id-inbox/childFolders`]: json(200, {
        value: [{ id: 'id-sub', displayName: 'Receipts', childFolderCount: 0, totalItemCount: 7 }],
      }),
    });
    const { messages } = await source(client).countMessages();
    expect(messages).toBe(120 + 30 + 1000 + 7);
    // Folders only: nothing under /messages was ever asked for.
    expect(seen.some((u) => u.includes('/messages'))).toBe(false);
  });

  it('does not count the mail a search folder shows, which is counted where it lies', async () => {
    const { client } = fakeClient({
      [`${BASE}/me/mailFolders`]: json(200, {
        value: [
          { id: 'id-inbox', displayName: 'Inbox', childFolderCount: 0, totalItemCount: 120 },
          { '@odata.type': '#microsoft.graph.mailSearchFolder', id: 'id-digests', displayName: 'Weekly digests', totalItemCount: 40 },
        ],
      }),
    });
    expect((await source(client).countMessages()).messages).toBe(120);
  });

  it('a folder without the field counts as nothing rather than failing the sum', async () => {
    const { client } = fakeClient({
      [`${BASE}/me/mailFolders`]: json(200, {
        value: [{ id: 'id-inbox', displayName: 'Inbox', childFolderCount: 0 }],
      }),
    });
    expect((await source(client).countMessages()).messages).toBe(0);
  });

  it('a refusal names the Mail face, as every mail request does', async () => {
    const { client } = fakeClient({
      [`${BASE}/me/mailFolders`]: json(403, { error: { code: 'ErrorAccessDenied', message: 'Access is denied.' } }),
    });
    await expect(source(client).countMessages()).rejects.toThrow(/Mail\.Read|ErrorAccessDenied|denied/);
  });
});

/**
 * HOW LARGE A FOLDER IS (workplan 0171 T14, 2027-01-02), for the count before
 * the start: Graph gives no size with a message in a listing, and the last
 * screen had none to show for a Microsoft account.
 *
 * Graph's answer on a mail folder is written here as its pages describe it for
 * any property asked for by its tag. That a real account gives this one on a
 * folder, they do not say. So what comes when it does not is held as well.
 */
describe('bytesIn', () => {
  const INBOX: MailFolder = { path: 'Inbox', name: 'Inbox', specialUse: 'inbox' };
  const LETTERS: MailFolder = { path: 'Divorce lawyer', name: 'Divorce lawyer', specialUse: 'normal' };
  const SIZE = "?$select=id&$expand=singleValueExtendedProperties(%24filter%3Did%20eq%20'Long%200x0E08')";
  const said = (value?: unknown) =>
    json(200, { id: 'x', ...(value === undefined ? {} : { singleValueExtendedProperties: [{ id: 'Long 0xe08', value }] }) });

  /** An account with the two folders, and what it says of the size of each. */
  function account(sizes: Record<string, HttpResponse>, listed: Record<string, unknown> = {}) {
    const made = fakeClient({
      ...wellKnownRoutes(),
      [`${BASE}/me/mailFolders`]: json(200, {
        value: [
          { id: 'id-inbox', displayName: 'Inbox', ...('id-inbox' in listed ? { sizeInBytes: listed['id-inbox'] } : {}) },
          { id: 'id-letters', displayName: 'Divorce lawyer', ...('id-letters' in listed ? { sizeInBytes: listed['id-letters'] } : {}) },
        ],
      }),
      ...Object.fromEntries(Object.entries(sizes).map(([id, answer]) => [`${BASE}/me/mailFolders/${id}`, answer])),
    });
    return { ...made, sizesAsked: () => made.seen.filter((url) => url.includes('$expand')) };
  }

  const lines: string[] = [];
  beforeEach(() => {
    lines.length = 0;
    for (const level of ['info', 'warn', 'error'] as const) {
      vi.spyOn(log, level).mockImplementation((...args: unknown[]) => void lines.push(args.map(String).join(' ')));
    }
  });
  afterEach(() => vi.restoreAllMocks());

  it('asks Graph for the size that Exchange keeps on the folder, by its tag, and says it as a number', async () => {
    const { client, sizesAsked } = account({ 'id-inbox': said('3400000000'), 'id-letters': said('0') });
    const graph = source(client);
    const folders = await graph.listFolders();
    expect(await graph.bytesIn(folders[0]!)).toBe(3_400_000_000);
    expect(await graph.bytesIn(folders[1]!)).toBe(0);
    // Word for word: the tag and its filter are one value, so they go encoded.
    expect(sizesAsked()).toEqual([`${BASE}/me/mailFolders/id-inbox${SIZE}`, `${BASE}/me/mailFolders/id-letters${SIZE}`]);
    expect(lines).toEqual([]);
  });

  it('asks nothing of a folder whose size the list of folders held, and the others by the tag', async () => {
    const { client, sizesAsked } = account({ 'id-letters': said('1200') }, { 'id-inbox': 3_400_000_000, 'id-letters': 0 });
    const graph = source(client);
    await graph.listFolders();
    expect([await graph.bytesIn(INBOX), await graph.bytesIn(LETTERS)]).toEqual([3_400_000_000, 1200]);
    expect(sizesAsked()).toEqual([`${BASE}/me/mailFolders/id-letters${SIZE}`]);
  });

  it.each([
    ['a refusal', json(400, { error: { code: 'ErrorInvalidProperty', message: 'No "Divorce lawyer".' } }), 'HTTP 400'],
    ['an answer without the property', said(), 'the answer held none'],
    ['a value that is no number', said('a lot'), 'the answer held none'],
    ['an empty value, which is not nought', said(''), 'the answer held none'],
    ['a number below nought', said('-1'), 'the answer held none'],
    ['more than a number can hold', said('99999999999999999999'), 'the answer held none'],
  ])('%s: the size is not known, no other folder is asked, and the log says so once', async (_what, answer, why) => {
    const { client, sizesAsked } = account({ 'id-letters': answer, 'id-inbox': said('3400000000') });
    const graph = source(client);
    await graph.listFolders();
    expect(await graph.bytesIn(LETTERS)).toBeUndefined();
    expect(await graph.bytesIn(INBOX)).toBeUndefined();
    expect(await graph.bytesIn(LETTERS)).toBeUndefined();
    expect(sizesAsked()).toEqual([`${BASE}/me/mailFolders/id-letters${SIZE}`]);
    expect(lines).toEqual([
      `[graph] mail: the account does not say how large a folder is, so the count gives no size for the mail (${why}).`,
    ]);
  });

  it('never throws, whatever the answer is or where none comes', async () => {
    const answers: Array<() => HttpResponse> = [
      () => ({ status: 200, body: '<html>', headers: {} }),
      () => json(200, null),
      () => {
        throw new Error('fetch failed');
      },
    ];
    for (const answer of answers) {
      const { client } = account({});
      const graph = source({ request: async (options) => (options.url.includes('$expand') ? answer() : client.request(options)) });
      await graph.listFolders();
      lines.length = 0;
      await expect(graph.bytesIn(INBOX)).resolves.toBeUndefined();
      expect(lines).toHaveLength(1);
    }
    expect(lines[0]).toContain('(fetch failed)');
  });

  it('names neither a folder nor an address in its line', async () => {
    // A mailbox read by its address, which Graph repeats in its refusal.
    const address = 'info@contoso.example';
    const gone = json(404, { error: { code: 'ErrorInvalidUser', message: `The requested user '${address}' is invalid.` } });
    const shared = new GraphMailSource(tokenProvider(), 'tenant-1', { mailbox: address }, { httpClient: { request: async () => gone } });
    expect(await shared.bytesIn(LETTERS)).toBeUndefined();

    // A folder that the account does not list: our own words for that name it.
    const { client } = account({});
    expect(await source(client).bytesIn({ path: 'Divorce lawyer/2026', name: '2026', specialUse: 'normal' })).toBeUndefined();

    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('unknown folder path');
    for (const line of lines) expect(line).not.toMatch(/contoso|info@|Divorce|lawyer|2026/);
  });
});
