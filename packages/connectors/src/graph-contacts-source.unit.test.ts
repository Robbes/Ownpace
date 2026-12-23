// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Graph Contacts Source Unit Tests
 * 
 * Tests for GraphContactsSource implementation covering:
 * - Contact folder enumeration via /me/contactFolders
 * - Delta query with @odata.deltaLink
 * - Graph contact → vCard 4.0 field mapping
 * - The photo, read as bytes when a card is written, as a vCard 4.0 data: URI
 * - UID mapping (Graph id as fallback when vCard UID is absent)
 * - Multi-value field handling (emails, phones, addresses)
 * - Delta chaining for incremental sync
 */

import { describe, it, expect, vi } from 'vitest';
import { GraphContactsSource } from './graph-contacts-source.ts';
import type { GraphContactsSourceConfig as _GraphContactsSourceConfig } from './graph-contacts-source.types.ts';
import type { HttpClient, HttpResponse } from './dav-http.types.ts';
import type { TokenProvider, OAuth2Token } from '@openmig/shared';

// Mock token provider
function createMockTokenProvider(token: OAuth2Token = defaultToken): TokenProvider {
  return {
    getToken: vi.fn().mockResolvedValue(token),
    refresh: vi.fn().mockResolvedValue(token),
    isTokenValid: vi.fn().mockReturnValue(true),
    getTokenStatus: vi.fn().mockReturnValue({ isValid: true, timeUntilExpiry: 3600 }),
  };
}

const defaultToken: OAuth2Token = {
  accessToken: 'mock-access-token',
  tokenType: 'Bearer',
  expiresAt: Date.now() + 3600000,
};

// Mock HTTP client
/** A JPEG's first bytes, and two that are not valid UTF-8, so a text decode would change them. */
const PHOTO_BYTES = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0xc3, 0x28]);

function createMockHttpClient(responses: HttpResponse[]): HttpClient {
  let callCount = 0;
  return {
    request: vi.fn().mockImplementation(() => {
      const response = responses[callCount] || responses[responses.length - 1];
      callCount++;
      return Promise.resolve(response);
    }),
  };
}

describe('GraphContactsSource', () => {
  describe('Contact folder enumeration', () => {
    it('should list all contact folders from /me/contactFolders endpoint', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'AQMkAGI2-contact-folder',
                name: 'Contacts',
                parentFolderId: 'root',
                totalItemCount: 15,
                unreadItemCount: 0,
                childFolderCount: 0,
              },
              {
                id: 'AQMkAGI3-people-folder',
                name: 'People',
                parentFolderId: 'root',
                totalItemCount: 8,
                unreadItemCount: 2,
                childFolderCount: 0,
              },
            ],
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folders = await source.listFolders();

      // The DEFAULT folder first — Graph lists it nowhere (2026-09-06) —
      // then the two a person made.
      expect(folders).toHaveLength(3);
      expect(folders[0]).toMatchObject({ path: '/contacts', name: 'Contacts', supportedVersions: ['4.0'] });
      expect(folders[1]).toMatchObject({
        path: '/contactFolders/AQMkAGI2-contact-folder',
        name: 'Contacts',
        supportedVersions: ['4.0'],
      });
      expect(folders[2]).toMatchObject({
        path: '/contactFolders/AQMkAGI3-people-folder',
        name: 'People',
        supportedVersions: ['4.0'],
      });
    });

it('follows nextLink to the SECOND page instead of re-requesting the first', async () => {
      // Same regression as the calendar source: the delta loop requested a
      // `const url` computed once, so a folder answering more than one page
      // re-fetched page ONE forever. This mock answers by URL, like a server.
      const NEXT = 'https://graph.microsoft.com/v1.0/me/contactFolders/f1/contacts/delta?$skiptoken=p2';
      const page1 = {
        value: [{ id: 'c1', displayName: 'Ada' }],
        '@odata.nextLink': NEXT,
      };
      const page2 = {
        value: [{ id: 'c2', displayName: 'Grace' }],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contactFolders/f1/contacts/delta?$deltatoken=final',
      };
      const urls: string[] = [];
      const mockClient: HttpClient = {
        request: vi.fn().mockImplementation((options: { url: string }) => {
          urls.push(options.url);
          const body = options.url === NEXT ? page2 : page1;
          return Promise.resolve({ status: 200, body: JSON.stringify(body), headers: {} });
        }),
      };

      const source = new GraphContactsSource(
        createMockTokenProvider(),
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const result = await source.listSince({ path: '/contactFolders/f1', name: 'Contacts' });

      expect(urls[1], 'the second request must go to nextLink').toBe(NEXT);
      expect(result.items.map((i) => i.item.name)).toEqual(['Ada', 'Grace']);
      expect(result.nextCursor.value).toContain('final');
    });

    it('should handle pagination for contact folder list', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'folder1',
                name: 'Primary Contacts',
                totalItemCount: 100,
              },
            ],
            '@odata.nextLink': 'https://graph.microsoft.com/v1.0/me/contactFolders?$skip=1',
          }),
          headers: {},
        },
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'folder2',
                name: 'Secondary Contacts',
                totalItemCount: 50,
              },
            ],
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folders = await source.listFolders();

      expect(folders).toHaveLength(3); // the default folder and one per page
      expect(folders[0]!.path).toBe('/contacts');
      expect(mockClient.request).toHaveBeenCalledTimes(2);
    });

    it('should handle empty contact folder list', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({ value: [] }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folders = await source.listFolders();

      // An account with no folders of its own still has the default one —
      // and nearly every account keeps nearly every contact in it.
      expect(folders).toHaveLength(1);
      expect(folders[0]!.path).toBe('/contacts');
    });
  });

  describe('the default Contacts folder, which Graph lists nowhere (2026-09-06)', () => {
    // The first live Test of a Microsoft 365 account measured "Contacts ✓ 0
    // address books · 0 cards" on an account with contacts: this connector
    // walked `/me/contactFolders`, which answers only the folders a person
    // made beside the default one. The default folder's contacts live at
    // `/me/contacts`, and a migration would have carried none of them.
    it('reads its contacts at /contacts/delta and stamps them /contacts/{id}', async () => {
      const tokenProvider = createMockTokenProvider();
      const urls: string[] = [];
      const mockClient: HttpClient = {
        request: vi.fn().mockImplementation((options: { url: string }) => {
          urls.push(options.url);
          return Promise.resolve({
            status: 200,
            body: JSON.stringify({
              value: [{ id: 'c-default-1', displayName: 'Ada Lovelace' }],
              '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=d1',
            }),
            headers: {},
          });
        }),
      };
      const source = new GraphContactsSource(tokenProvider, 'test-tenant-id', undefined, { httpClient: mockClient });

      const result = await source.listSince({ path: '/contacts', name: 'Contacts' });

      expect(urls).toEqual(['https://graph.microsoft.com/v1.0/me/contacts/delta']);
      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.item.sourcePath).toBe('/contacts/c-default-1');
      expect(result.items[0]!.item.name).toBe('Ada Lovelace');
    });

    it('a folder a person made is still read under /contactFolders/{id}/contacts/delta', async () => {
      const tokenProvider = createMockTokenProvider();
      const urls: string[] = [];
      const mockClient: HttpClient = {
        request: vi.fn().mockImplementation((options: { url: string }) => {
          urls.push(options.url);
          return Promise.resolve({
            status: 200,
            body: JSON.stringify({
              value: [{ id: 'c-made-1', displayName: 'Grace Hopper' }],
              '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contactFolders/f1/contacts/delta?$deltatoken=d1',
            }),
            headers: {},
          });
        }),
      };
      const source = new GraphContactsSource(tokenProvider, 'test-tenant-id', undefined, { httpClient: mockClient });

      const result = await source.listSince({ path: '/contactFolders/f1', name: 'People' });

      expect(urls).toEqual(['https://graph.microsoft.com/v1.0/me/contactFolders/f1/contacts/delta']);
      expect(result.items[0]!.item.sourcePath).toBe('/contactFolders/f1/contacts/c-made-1');
    });

    it('fetches a default-folder contact’s photo at /contacts/{id}/photo/$value', async () => {
      const tokenProvider = createMockTokenProvider();
      const urls: string[] = [];
      const mockClient: HttpClient = {
        request: vi.fn().mockImplementation((options: { url: string }) => {
          urls.push(options.url);
          // Bytes, as a server sends a photo: not text, and not base64.
          return Promise.resolve({
            status: 200,
            body: '',
            bodyBytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
            headers: { 'content-type': 'image/jpeg' },
          });
        }),
      };
      const source = new GraphContactsSource(tokenProvider, 'test-tenant-id', undefined, { httpClient: mockClient });

      const listed = 'BEGIN:VCARD\r\nVERSION:4.0\r\nUID:c-default-1\r\nFN:Ada Lovelace\r\nEND:VCARD';
      const fetched = await source.fetch({
        item: {
          uid: 'c-default-1',
          type: 'person',
          name: 'Ada Lovelace',
          sourcePath: '/contacts/c-default-1',
          vcard: listed,
          version: '4.0',
        },
        vcard: listed,
      } as never);

      expect(urls).toEqual(['https://graph.microsoft.com/v1.0/me/contacts/c-default-1/photo/$value']);
      expect(fetched.item.photo?.mimeType).toBe('image/jpeg');
    });

    it('still refuses a sourcePath of neither shape', async () => {
      const source = new GraphContactsSource(createMockTokenProvider(), 'test-tenant-id', undefined, {
        httpClient: createMockHttpClient([]),
      });
      await expect(
        source.fetch({
          item: { uid: 'x', type: 'person', name: 'x', sourcePath: '/somewhere/else', vcard: '', version: '4.0' },
          vcard: '',
        } as never),
      ).rejects.toThrow(/Invalid sourcePath format/);
    });
  });

  describe('Delta query', () => {
    it('should perform initial delta query without cursor', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-001',
                displayName: 'John Doe',
                givenName: 'John',
                surname: 'Doe',
                jobTitle: 'Software Engineer',
                companyName: 'Acme Corp',
                businessPhones: ['+1 555-1234'],
                mobilePhone: '+1 555-5678',
                emailAddresses: [
                  { address: 'john.doe@example.com', name: 'John Doe', type: 'work' },
                ],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=abc123',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/contact-001', name: 'Contacts' };
      const result = await source.listSince(folder);

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.item!.uid).toBe('contact-001');
      expect(result.nextCursor.value).toContain('graph-contacts-delta:');
      expect(result.nextCursor.value).toContain('abc123');
    });

    it('should perform incremental sync with deltaLink cursor', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-002',
                displayName: 'Jane Smith',
                givenName: 'Jane',
                surname: 'Smith',
                businessPhones: ['+1 555-9999'],
                emailAddresses: [
                  { address: 'jane.smith@example.com', type: 'work' },
                ],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=xyz789',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/contact-001', name: 'Contacts' };
      const cursor = {
        value: 'graph-contacts-delta:/contactFolders/contact-001:https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=abc123',
      };

      const result = await source.listSince(folder, cursor);

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.item!.uid).toBe('contact-002');
      expect(result.nextCursor.value).toContain('xyz789');
    });

    it('should handle pagination in delta query', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-001',
                displayName: 'Contact 1',
                givenName: 'First',
                surname: 'One',
                emailAddresses: [{ address: 'contact1@example.com', type: 'work' }],
              },
            ],
            '@odata.nextLink': 'https://graph.microsoft.com/v1.0/me/contacts?$skip=1',
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=abc123',
          }),
          headers: {},
        },
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-002',
                displayName: 'Contact 2',
                givenName: 'Second',
                surname: 'Two',
                emailAddresses: [{ address: 'contact2@example.com', type: 'work' }],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=abc123',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/contact-001', name: 'Contacts' };
      const result = await source.listSince(folder);

      expect(result.items).toHaveLength(2);
      expect(mockClient.request).toHaveBeenCalledTimes(2);
    });

    it('should handle delta chaining (multiple incremental syncs)', async () => {
      const tokenProvider = createMockTokenProvider();

      // First sync
      const mockClient1 = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-001',
                displayName: 'John Doe',
                givenName: 'John',
                surname: 'Doe',
                emailAddresses: [{ address: 'john@example.com', type: 'work' }],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=delta1',
          }),
          headers: {},
        },
      ]);

      const source1 = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient1 },
      );

      const folder = { path: '/contactFolders/contact-001', name: 'Contacts' };
      const result1 = await source1.listSince(folder);
      
      expect(result1.items).toHaveLength(1);
      expect(result1.items[0]!.item.uid).toBe('contact-001');

      // Second sync with delta token from first
      const mockClient2 = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-002',
                displayName: 'Jane Smith',
                givenName: 'Jane',
                surname: 'Smith',
                emailAddresses: [{ address: 'jane@example.com', type: 'work' }],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=delta2',
          }),
          headers: {},
        },
      ]);

      const source2 = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient2 },
      );

      const result2 = await source2.listSince(folder, result1.nextCursor);
      
      expect(result2.items).toHaveLength(1);
      expect(result2.items[0]!.item.uid).toBe('contact-002');
      expect(result2.nextCursor.value).toContain('delta2');
    });
  });

  describe('a card it could not read is counted, not dropped in silence (2026-09-07)', () => {
    /**
     * The owner read "Contacts ✓ 1 address book · 0 cards" against a real
     * Microsoft account and could not tell it apart from an address book whose
     * every card failed to map. `listSince` feeds the real pass through
     * core/reconcile.ts, so a swallowed card was not migrated AND not
     * reported: both sides of the verification gate agreed on nothing.
     */
    const unreadableCard = {
      id: 'contact-broken',
      displayName: 'Malformed Payload',
      // Not iterable, so the phone mapping throws — the shape a provider is
      // free to send us and we are not free to lose a card over.
      businessPhones: 42,
    };

    const readableCard = {
      id: 'contact-ok',
      displayName: 'Jane Smith',
      emailAddresses: [{ address: 'jane@example.com', name: 'Jane Smith', type: 'work' }],
    };

    const listing = (value: ReadonlyArray<unknown>) => [
      {
        status: 200,
        body: JSON.stringify({
          value,
          '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=t',
        }),
        headers: {},
      },
    ];

    const folder = { path: '/contactFolders/contact-001', name: 'Contacts' };

    it('reports the count beside the cards it could read', async () => {
      const source = new GraphContactsSource(
        createMockTokenProvider(),
        'test-tenant-id',
        undefined,
        { httpClient: createMockHttpClient(listing([readableCard, unreadableCard])) },
      );

      const result = await source.listSince(folder);

      expect(result.items).toHaveLength(1);
      expect(result.unreadable).toBe(1);
      // By name, under the path its row would record (2026-12-23), for the pass to record.
      expect(result.unreadableItems).toEqual([
        { ref: '/contactFolders/contact-001/contacts/contact-broken', name: 'Malformed Payload', error: expect.any(Error) },
      ]);
    });

    it('an address book of nothing but unreadable cards is not an empty one', async () => {
      // The exact ambiguity the owner hit: without this field, both cases
      // answer "0 cards".
      const source = new GraphContactsSource(
        createMockTokenProvider(),
        'test-tenant-id',
        undefined,
        { httpClient: createMockHttpClient(listing([unreadableCard, unreadableCard])) },
      );

      const result = await source.listSince(folder);

      expect(result.items).toHaveLength(0);
      expect(result.unreadable).toBe(2);
    });

    it('omits the field when every card read cleanly', async () => {
      // Omitted rather than 0, so "none failed" and "this listing cannot
      // report" stay different answers downstream.
      const source = new GraphContactsSource(
        createMockTokenProvider(),
        'test-tenant-id',
        undefined,
        { httpClient: createMockHttpClient(listing([readableCard])) },
      );

      const result = await source.listSince(folder);

      expect(result.items).toHaveLength(1);
      expect(result.unreadable).toBeUndefined();
    });
  });

  describe('Graph contact → vCard 4.0 mapping', () => {
    it('should map basic contact fields to vCard 4.0', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-001',
                displayName: 'John Doe',
                givenName: 'John',
                surname: 'Doe',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      expect(result.items).toHaveLength(1);
      const vcard = result.items[0]!.vcard;
      
      expect(vcard).toContain('BEGIN:VCARD');
      expect(vcard).toContain('VERSION:4.0');
      expect(vcard).toContain('UID:contact-001');
      expect(vcard).toContain('FN:John Doe');
      expect(vcard).toContain('N:Doe;John;;;');
      expect(vcard).toContain('END:VCARD');
    });

    it('should map organization fields to vCard ORG property', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-002',
                displayName: 'Jane Smith',
                givenName: 'Jane',
                surname: 'Smith',
                jobTitle: 'Senior Engineer',
                companyName: 'Acme Corp',
                department: 'Engineering',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      
      expect(vcard).toContain('ORG:Acme Corp;Engineering');
      expect(vcard).toContain('TITLE:Senior Engineer');
    });

    it('should map note to vCard NOTE property', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-003',
                displayName: 'Bob Wilson',
                personalNotes: 'Met at conference 2024',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      
      expect(vcard).toContain('NOTE:Met at conference 2024');
    });

    it('should map birthday to vCard BDAY property', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-004',
                displayName: 'Alice Brown',
                birthday: '1990-05-15',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      
      expect(vcard).toContain('BDAY:1990-05-15');
    });

    it('should map categories to vCard CATEGORIES property', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-005',
                displayName: 'Charlie Green',
                categories: ['VIP', 'Customer', 'Tech'],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      
      expect(vcard).toContain('CATEGORIES:VIP,Customer,Tech');
    });
  });

    it('should include photo in vCard when available', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-with-photo',
                displayName: 'Photo Contact',
                givenName: 'Photo',
                surname: 'Contact',
                // Photo metadata in the listing, but actual photo data fetched separately
                photo: {
                  id: 'photo-id',
                  height: 64,
                  width: 64,
                },
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
        // The photo, fetched via fetch(), as the bytes a server sends.
        {
          status: 200,
          body: '',
          bodyBytes: PHOTO_BYTES,
          headers: { 'content-type': 'image/jpeg' },
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      
      // listSince returns metadata-only (no photo)
      const result = await source.listSince(folder);

      expect(result.items).toHaveLength(1);
      // Photo is NOT fetched in listSince - it's undefined
      expect(result.items[0]!.item.photo).toBeUndefined();

      // Fetch the contact with photo via fetch() method
      const fetched = await source.fetch(result.items[0]!);

      // Now photo should be present, as vCard 4.0 carries one: a data: URI.
      const base64 = Buffer.from(PHOTO_BYTES).toString('base64');
      expect(fetched.item.photo).toEqual({ data: base64, mimeType: 'image/jpeg' });
      expect(fetched.vcard).toContain(`\r\nPHOTO:data:image/jpeg;base64,${base64}\r\nEND:VCARD`);
      expect(fetched.vcard).not.toContain('ENCODING=');
      // And everything the listing wrote is still there: the photo is ADDED.
      expect(fetched.vcard).toContain('FN:Photo Contact');
      expect(fetched.vcard.replace(/\r\nPHOTO:[^\r]*/, '')).toBe(result.items[0]!.vcard);
    });

  describe('UID mapping (Graph id as fallback)', () => {
    it('should use Graph id as vCard UID', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'graph-contact-id-12345',
                displayName: 'Test Contact',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.item!.uid).toBe('graph-contact-id-12345');
      expect(result.items[0]!.vcard).toContain('UID:graph-contact-id-12345');
    });

    it('should ensure each contact has a unique UID from Graph id', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-uid-001',
                displayName: 'Contact One',
              },
              {
                id: 'contact-uid-002',
                displayName: 'Contact Two',
              },
              {
                id: 'contact-uid-003',
                displayName: 'Contact Three',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      expect(result.items).toHaveLength(3);
      expect(result.items[0]!.item!.uid).toBe('contact-uid-001');
      expect(result.items[1]!.item.uid).toBe('contact-uid-002');
      expect(result.items[2]!.item.uid).toBe('contact-uid-003');
    });
  });

  describe('Multi-email handling', () => {
    it('should map multiple email addresses to vCard EMAIL properties', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-multi-email',
                displayName: 'Multi Email Contact',
                emailAddresses: [
                  { address: 'work@example.com', name: 'Work Email', type: 'work' },
                  { address: 'home@example.com', name: 'Home Email', type: 'home' },
                  { address: 'other@example.com', type: 'other' },
                ],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      const item = result.items[0]!.item;
      
      expect(vcard).toContain('EMAIL;TYPE=work:work@example.com');
      expect(vcard).toContain('EMAIL;TYPE=home:home@example.com');
      expect(vcard).toContain('EMAIL;TYPE=other:other@example.com');
      
      expect(item.emails).toHaveLength(3);
      expect(item.emails![0]!.value).toBe('work@example.com');
      expect(item.emails![0]!.type).toBe('work');
      expect(item.emails![1]!.value).toBe('home@example.com');
      expect(item.emails![1]!.type).toBe('home');
      expect(item.emails![2]!.value).toBe('other@example.com');
      expect(item.emails![2]!.type).toBe('other');
    });

    it('should handle single email address', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-single-email',
                displayName: 'Single Email Contact',
                emailAddresses: [
                  { address: 'single@example.com', type: 'work' },
                ],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      
      expect(vcard).toContain('EMAIL;TYPE=work:single@example.com');
    });
  });

  describe('Multi-phone handling', () => {
    it('should map multiple phone numbers to vCard TEL properties', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-multi-phone',
                displayName: 'Multi Phone Contact',
                businessPhones: ['+1 555-1000', '+1 555-1001'],
                mobilePhone: '+1 555-2000',
                homePhones: ['+1 555-3000'],
                otherPhones: ['+1 555-4000'],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      const item = result.items[0]!.item;
      
      expect(vcard).toContain('TEL;TYPE=work:+1 555-1000');
      expect(vcard).toContain('TEL;TYPE=work:+1 555-1001');
      expect(vcard).toContain('TEL;TYPE=cell:+1 555-2000');
      expect(vcard).toContain('TEL;TYPE=home:+1 555-3000');
      expect(vcard).toContain('TEL;TYPE=other:+1 555-4000');
      
      expect(item.phones).toHaveLength(5);
      expect(item.phones![0]!.value).toBe('+1 555-1000');
      expect(item.phones![0]!.type).toBe('work');
      expect(item.phones![1]!.value).toBe('+1 555-1001');
      expect(item.phones![1]!.type).toBe('work');
      expect(item.phones![2]!.value).toBe('+1 555-2000');
      expect(item.phones![2]!.type).toBe('mobile');
      expect(item.phones![3]!.value).toBe('+1 555-3000');
      expect(item.phones![3]!.type).toBe('home');
      expect(item.phones![4]!.value).toBe('+1 555-4000');
      expect(item.phones![4]!.type).toBe('other');
    });

    it('should handle single phone number', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-single-phone',
                displayName: 'Single Phone Contact',
                mobilePhone: '+1 555-5000',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      
      expect(vcard).toContain('TEL;TYPE=cell:+1 555-5000');
    });
  });

  describe('Multi-address handling', () => {
    it('should map multiple addresses to vCard ADR properties', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-multi-address',
                displayName: 'Multi Address Contact',
                businessAddress: {
                  street: '123 Business St',
                  city: 'Business City',
                  state: 'BC',
                  postalCode: '12345',
                  countryOrRegion: 'USA',
                },
                homeAddress: {
                  street: '456 Home Ave',
                  city: 'Home Town',
                  state: 'HT',
                  postalCode: '67890',
                  countryOrRegion: 'USA',
                },
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      const item = result.items[0]!.item;
      
      expect(vcard).toContain('ADR;TYPE=work:;;123 Business St;Business City;BC;12345;USA');
      expect(vcard).toContain('ADR;TYPE=home:;;456 Home Ave;Home Town;HT;67890;USA');
      
      expect(item.addresses).toHaveLength(2);
      expect(item.addresses![0]!.type).toBe('work');
      expect(item.addresses![0]!.city).toBe('Business City');
      expect(item.addresses![1]!.type).toBe('home');
      expect(item.addresses![1]!.city).toBe('Home Town');
    });
  });

  describe('URL handling', () => {
    it('should map websites to vCard URL properties', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-with-urls',
                displayName: 'URL Contact',
                websites: [
                  { address: 'https://example.com', type: 'work' },
                  { address: 'https://linkedin.com/in/user', type: 'profile' },
                  { address: 'https://personal.com', type: 'other' },
                ],
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      const item = result.items[0]!.item;
      
      expect(vcard).toContain('URL;TYPE=work:https://example.com');
      expect(vcard).toContain('URL;TYPE=profile:https://linkedin.com/in/user');
      expect(vcard).toContain('URL;TYPE=other:https://personal.com');
      
      expect(item.urls).toHaveLength(3);
    });
  });

  describe('Cursor encoding and decoding', () => {
    it('should encode and decode Graph contacts delta cursor', () => {
      const source = new GraphContactsSource(
        createMockTokenProvider(),
        'test-tenant-id',
      );

      const cursor: any = {
        deltaLink: 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=abc123',
        folderPath: '/contactFolders/test',
      };

      const encoded = (source as any).encodeCursor(cursor);
      const decoded = (source as any).decodeCursor({ value: encoded });

      expect(decoded.deltaLink).toBe(cursor.deltaLink);
      expect(decoded.folderPath).toBe(cursor.folderPath);
    });

    it('should handle deltaLink with special characters', () => {
      const source = new GraphContactsSource(
        createMockTokenProvider(),
        'test-tenant-id',
      );

      const cursor: any = {
        deltaLink: 'https://graph.microsoft.com/v1.0/me/contacts/delta?$deltatoken=abc123&$deltastate=xyz',
        folderPath: '/contactFolders/test',
      };

      const encoded = (source as any).encodeCursor(cursor);
      const decoded = (source as any).decodeCursor({ value: encoded });

      expect(decoded.deltaLink).toBe(cursor.deltaLink);
    });

    it('should throw error for invalid cursor format', () => {
      const source = new GraphContactsSource(
        createMockTokenProvider(),
        'test-tenant-id',
      );

      expect(() => (source as any).decodeCursor({ value: 'invalid-format' })).toThrow();
    });
  });

  describe('Folder ID extraction', () => {
    it('should extract folder ID from folder path', async () => {
      const source = new GraphContactsSource(
        createMockTokenProvider(),
        'test-tenant-id',
      );

      const folder = { path: '/contactFolders/AQMkAGI2', name: 'Contacts' };
      const folderId = (source as any).extractFolderIdFromFolder(folder);

      expect(folderId).toBe('AQMkAGI2');
    });

    it('should fallback to folder name if path doesn\'t contain folder ID', async () => {
      const source = new GraphContactsSource(
        createMockTokenProvider(),
        'test-tenant-id',
      );

      const folder = { path: '/some/other/path', name: 'MyContacts' };
      const folderId = (source as any).extractFolderIdFromFolder(folder);

      expect(folderId).toBe('MyContacts');
    });
  });

  describe('Error handling', () => {
    it('should throw error when contact folder listing fails', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 500,
          body: 'Internal Server Error',
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      await expect(source.listFolders()).rejects.toThrow('Failed to list contact folders');
    });

    it('should throw error when contact listing fails', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 401,
          body: 'Unauthorized',
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      await expect(source.listSince(folder)).rejects.toThrow('Failed to list contacts');
    });

    it('without a limiter, a 429 that never lifts fails the listing instead of being asked again without end', async () => {
      // An outside, read-only check of 2026-12-01 (RSK-01 F5) found this loop's
      // twin in the Graph drive source. Here, with no limiter (the appliance
      // builds none unless the mapping sets a throttle), a 429 was waited out
      // and asked again with no end: a minute at a time without a Retry-After,
      // and at once on `Retry-After: 0`. It is now waited out ONCE, the rule the
      // calendar, To Do and Google sources keep, and then reported.
      const waits: number[] = [];
      const timer = vi.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
        waits.push(ms ?? 0);
        fn();
        return {} as never;
      }) as never);
      let requests = 0;
      const client: HttpClient = {
        request: vi.fn().mockImplementation(async () => {
          // Waits return at once here, so an endless loop would hang the run.
          if (++requests > 2_000) throw new Error('still asking after 2000 requests: the retry loop has no end');
          return { status: 429, body: '{"error":{"code":"TooManyRequests"}}', headers: { 'retry-after': '0' } };
        }),
      };

      try {
        const source = new GraphContactsSource(createMockTokenProvider(), 'test-tenant-id', undefined, {
          httpClient: client,
        });
        await expect(source.listFolders()).rejects.toThrow(/Failed to list contact folders: 429/);
        expect(requests).toBe(2);
        expect(waits).toHaveLength(1);
      } finally {
        timer.mockRestore();
      }
    });

    it('should skip contacts that fail to process', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-001',
                displayName: 'Valid Contact',
                emailAddresses: [{ address: 'valid@example.com', type: 'work' }],
              },
              {
                id: 'contact-002',
                displayName: 'Invalid Contact',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      // Should have at least one valid contact
      expect(result.items.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Custom base URL', () => {
    it('should use custom base URL when provided', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({ value: [] }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        { baseUrl: 'https://graph.contoso.com/v1.0' },
        { httpClient: mockClient },
      );

      await source.listFolders();

      const callArgs = (mockClient.request as any).mock.calls[0][0];
      expect(callArgs.url).toContain('https://graph.contoso.com/v1.0');
    });
  });

  describe('vCard escaping', () => {
    it('should escape special characters in vCard values', async () => {
      const tokenProvider = createMockTokenProvider();
      const mockClient = createMockHttpClient([
        {
          status: 200,
          body: JSON.stringify({
            value: [
              {
                id: 'contact-escaped',
                displayName: 'Contact; with, special\ncharacters',
                givenName: 'Test',
                surname: 'Name',
                personalNotes: 'Note with ; semicolon, comma, and\nnewline',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/contacts/delta',
          }),
          headers: {},
        },
      ]);

      const source = new GraphContactsSource(
        tokenProvider,
        'test-tenant-id',
        undefined,
        { httpClient: mockClient },
      );

      const folder = { path: '/contactFolders/test', name: 'Contacts' };
      const result = await source.listSince(folder);

      const vcard = result.items[0]!.vcard;
      
      // Special characters should be escaped
      expect(vcard).toContain('FN:Contact\\; with\\, special\\ncharacters');
      expect(vcard).toContain('NOTE:Note with \\; semicolon\\, comma\\, and\\nnewline');
    });
  });
});
