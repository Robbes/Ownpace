// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Graph Drive Source Unit Tests
 * 
 * Tests for Microsoft Graph Drive (OneDrive/SharePoint) file source connector.
 * Covers:
 * - Drive enumeration
 * - Delta query with deltaLink
 * - Delta paging
 * - Rename handling (same GUID, log not duplicate per §11.1)
 * - Path normalization
 * - cTag/quickXorHash change detection
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GraphDriveSource } from './graph-drive-source.ts';
import { RATE_LIMIT_BASE_BACKOFF_MS, RATE_LIMIT_TOTAL_BUDGET_MS } from './http-rate-limit.ts';
import type { TokenProvider, OAuth2Token, SyncCursor, ThrottleLimiter } from '@openmig/shared';
import type { GraphDriveSourceConfig, GraphDriveItem } from './graph-drive-source.types.ts';

describe('GraphDriveSource', () => {
  let mockTokenProvider: TokenProvider;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    // Setup mock token provider
    mockTokenProvider = {
      getToken: vi.fn().mockResolvedValue({
        accessToken: 'mock-access-token',
        tokenType: 'Bearer',
        expiresAt: Date.now() / 1000 + 3600,
      } as OAuth2Token),
      refresh: vi.fn(),
      isTokenValid: vi.fn().mockReturnValue(true),
      getTokenStatus: vi.fn(),
    };

    // Setup fetch mock
    fetchMock = vi.fn();
    // vitest 4 loosened vi.fn()'s inferred type; cast to fetch's signature for the global assignment.
    global.fetch = fetchMock as unknown as typeof fetch;
    
    // Mock setTimeout to return immediately for faster tests
    vi.spyOn(global, 'setTimeout').mockImplementation((fn: () => void) => {
      fn();
      return {} as any;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('listFolders', () => {
    it('walks NESTED folders and includes the root — not just the top level', async () => {
      // Until 2026-08-17 this listed /drive/root/children once and returned
      // only top-level folders, with no root entry. The sync loop migrates
      // exactly what listFolders answers, so everything nested and everything
      // sitting in the drive root was never enumerated at all.
      const byUrl: Record<string, unknown> = {
        '/me/drive/root/children': {
          value: [
            {
              id: 'folder1',
              name: 'Documents',
              parentReference: { path: '/drive/root:' },
              folder: { childCount: 5 },
              lastModifiedDateTime: '2024-01-15T00:00:00Z',
              cTag: 'cTag1',
            },
            {
              id: 'file1',
              name: 'report.pdf',
              parentReference: { path: '/drive/root:' },
              file: { mimeType: 'application/pdf' },
              size: 1024,
              lastModifiedDateTime: '2024-01-10T00:00:00Z',
              cTag: 'cTag3',
            },
          ],
        },
        '/me/drive/items/folder1/children': {
          value: [
            {
              id: 'folder2',
              name: 'Invoices',
              parentReference: { path: '/drive/root:/Documents' },
              folder: { childCount: 2 },
              lastModifiedDateTime: '2024-01-16T00:00:00Z',
              cTag: 'cTag2',
            },
          ],
        },
        '/me/drive/items/folder2/children': { value: [] },
      };
      // This mocks `fetch`, whose implementation is SUPPOSED to be async. The
      // void-return complaint comes from the mock's own loose signature, not
      // from anything this code does.
      // eslint-disable-next-line @typescript-eslint/no-misused-promises
      fetchMock.mockImplementation(async (url: string) => {
        const match = Object.keys(byUrl).find((k) => String(url).includes(k));
        return {
          status: 200,
          text: async () => JSON.stringify(match ? byUrl[match] : { value: [] }),
          headers: new Map(),
        };
      });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const folders = await driveSource.listFolders();

      expect(folders.map((f) => f.path)).toEqual(['', '/Documents', '/Documents/Invoices']);
      // Files are not collections; they arrive through listSince.
      expect(folders.find((f) => f.name === 'report.pdf')).toBeUndefined();
    });

    it('should handle pagination for folder listing', async () => {
      const page1 = {
        value: [
          {
            id: 'folder1',
            name: 'Folder1',
            folder: { childCount: 1 },
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
            cTag: 'cTag1',
          },
        ],
        '@odata.nextLink': 'https://graph.microsoft.com/v1.0/me/drive/root/children?page=2',
      };

      const page2 = {
        value: [
          {
            id: 'folder2',
            name: 'Folder2',
            folder: { childCount: 2 },
            lastModifiedDateTime: '2024-01-02T00:00:00Z',
            cTag: 'cTag2',
          },
        ],
      };

      // This mocks `fetch`, whose implementation is SUPPOSED to be async. The
      // void-return complaint comes from the mock's own loose signature, not
      // from anything this code does.
      // eslint-disable-next-line @typescript-eslint/no-misused-promises
      fetchMock.mockImplementation(async (url: string) => {
        const u = String(url);
        const body = u.includes('page=2')
          ? page2
          : u.includes('/drive/root/children')
            ? page1
            : { value: [] }; // walking into either folder
        return { status: 200, text: async () => JSON.stringify(body), headers: new Map() };
      });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const folders = await driveSource.listFolders();

      // Root + both pages' folders. (Each folder is also walked into, which the
      // default mock answers empty.)
      expect(folders.map((f) => f.path)).toEqual(['', '/Folder1', '/Folder2']);
    });

    it('should throw error on failed listing', async () => {
      fetchMock.mockResolvedValue({
        status: 401,
        text: async () => '{"error": "Unauthorized"}',
        headers: new Map(),
      });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      await expect(driveSource.listFolders()).rejects.toThrow('Failed to list drive items');
    });
  });

  describe('listSince - Delta Query', () => {
    it('the natural key carries the FOLDER — two same-named files never collide', async () => {
      // The defect this pins: `GraphDriveItem.path` was a field Graph does not
      // return, so the key fell through to `/${name}` for every file. The whole
      // tree flattened onto the root and these two became ONE key, which the
      // ledger's unique index turns into a hard stop. The fixtures fabricated
      // `path`, so the suite stayed green while no real drive could migrate.
      const delta = {
        value: [
          {
            id: 'w1',
            name: 'notes.txt',
            parentReference: { path: '/drive/root:/Work' },
            file: { mimeType: 'text/plain' },
            size: 10,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
          },
          {
            id: 'p1',
            name: 'notes.txt',
            parentReference: { path: '/drive/root:/Personal' },
            file: { mimeType: 'text/plain' },
            size: 20,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
          },
          {
            id: 'r1',
            name: 'top.txt',
            parentReference: { path: '/drive/root:' },
            file: { mimeType: 'text/plain' },
            size: 30,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc',
      };
      fetchMock.mockResolvedValue({
        status: 200,
        text: async () => JSON.stringify(delta),
        headers: new Map(),
      });
      const driveSource = new GraphDriveSource({
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      });

      // Each folder lists its OWN files (2026-09-22) — the same subtree answer
      // is handed to all three here, as Graph hands a folder its descendants.
      const listed: string[] = [];
      for (const folder of [{ path: '/' }, { path: '/Work' }, { path: '/Personal' }]) {
        listed.push(...(await driveSource.listSince(folder)).items.map((i) => i.item.path));
      }

      expect(listed).toEqual([
        // A file sitting in the drive root keeps its bare path.
        '/top.txt',
        '/Work/notes.txt',
        '/Personal/notes.txt',
      ]);
    });

    it('SKIPS a file whose location Graph did not report, rather than guessing a key', async () => {
      // Falling back to the bare name is exactly what flattened the tree. One
      // skipped item is a visible loss; a wrong key silently merges two files.
      // Visible because it is COUNTED — by the root, whose read every file in
      // the drive appears in, and by no other listing.
      const delta = {
        value: [
          {
            id: 'x1',
            name: 'mystery.txt',
            file: { mimeType: 'text/plain' },
            size: 10,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
          },
          {
            id: 'ok1',
            name: 'fine.txt',
            parentReference: { path: '/drive/root:/Docs' },
            file: { mimeType: 'text/plain' },
            size: 10,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc',
      };
      fetchMock.mockResolvedValue({
        status: 200,
        text: async () => JSON.stringify(delta),
        headers: new Map(),
      });
      const driveSource = new GraphDriveSource({
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      });

      const atRoot = await driveSource.listSince({ path: '/' });
      const inDocs = await driveSource.listSince({ path: '/Docs' });

      expect(atRoot.items).toEqual([]);
      expect(atRoot.unreadable).toBe(1);
      expect(inDocs.items.map((i) => i.item.path)).toEqual(['/Docs/fine.txt']);
      expect(inDocs.unreadable).toBeUndefined();
    });

    it('carries DELETED delta entries up as `removed` ids — the reported evidence class', async () => {
      // The delta answer states outright that items are gone (files AND
      // folders); dropping either here would make a recorded item silently
      // unreportable — the exact silence ADR-0024's evidence classes exist
      // to prevent.
      fetchMock.mockResolvedValueOnce({
        status: 200,
        text: async () =>
          JSON.stringify({
            value: [
              { id: 'gone-file', name: 'old.docx', deleted: {}, file: {} },
              { id: 'gone-folder', name: 'Old', deleted: {}, folder: {} },
              {
                id: 'still-here',
                name: 'kept.txt',
                parentReference: { path: '/drive/root:' },
                file: { mimeType: 'text/plain' },
                lastModifiedDateTime: '2024-01-15T00:00:00Z',
                size: 10,
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=next',
          }),
        headers: new Map(),
      });

      const source = new GraphDriveSource({ tokenProvider: mockTokenProvider, tenantId: 't' });
      const result = await source.listSince({ path: '' });

      expect(result.removed).toEqual(['gone-file', 'gone-folder']);
      expect(result.items.map((i) => i.item.path)).toEqual(['/kept.txt']);
    });

    it('should perform full sync when no cursor provided', async () => {
      const mockDeltaResponse = {
        value: [
          {
            id: 'file1',
            name: 'document.docx',
            parentReference: { path: '/drive/root:' },
            file: {
              mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            },
            lastModifiedDateTime: '2024-01-15T00:00:00Z',
            size: 2048,
            cTag: 'cTag123',
            quickXorHash: 'abc123',
          },
          {
            id: 'file2',
            name: 'image.png',
            parentReference: { path: '/drive/root:' },
            file: {
              mimeType: 'image/png',
            },
            lastModifiedDateTime: '2024-01-20T00:00:00Z',
            size: 5120,
            quickXorHash: 'xyz789',
          },
          {
            id: 'folder1',
            name: 'Documents',
            parentReference: { path: '/drive/root:' },
            folder: { childCount: 5 },
            lastModifiedDateTime: '2024-01-15T00:00:00Z',
            cTag: 'cTag1',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc123',
      };

      // Only mock the delta query - listSince should be metadata-only
      fetchMock.mockResolvedValueOnce({
        status: 200,
        text: async () => JSON.stringify(mockDeltaResponse),
        headers: new Map(),
      });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = await driveSource.listSince({ path: '/' });

      expect(result.items).toHaveLength(2); // Only files, not folders
      expect(result.items[0]?.item.path).toBe('/document.docx');
      expect(result.items[0]?.item.contentHash).toBe('abc123');
      expect(result.items[0]?.content).toBeUndefined(); // Metadata-only, no content
      expect(result.items[1]?.item.contentHash).toBe('xyz789');
      expect(result.nextCursor.value).toContain('graph-drive-delta:');
      // The root folder polls the root delta.
      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        'https://graph.microsoft.com/v1.0/me/drive/root/delta',
      );
    });

    it('scopes a non-root folder poll to THAT folder\'s delta, not the whole drive', async () => {
      // The 0026 T1 defect: both branches requested /me/drive/root/delta, so a
      // sync over N folders processed every item on the drive N times per pass.
      // The fix addresses the folder by path — Graph then only returns that
      // folder's descendants, so this pins the URL, which IS the scoping.
      fetchMock.mockResolvedValueOnce({
        status: 200,
        text: async () =>
          JSON.stringify({
            value: [
              {
                id: 'file-sub',
                name: 'notes.txt',
                parentReference: { path: '/drive/root:/Team Docs' },
                file: { mimeType: 'text/plain' },
                lastModifiedDateTime: '2024-02-01T00:00:00Z',
                size: 10,
                quickXorHash: 'sub1',
              },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=sub',
          }),
        headers: new Map(),
      });

      const driveSource = new GraphDriveSource({
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      });

      const result = await driveSource.listSince({ path: '/Team Docs' });

      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        'https://graph.microsoft.com/v1.0/me/drive/root:/Team%20Docs:/delta',
      );
      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.item.path).toBe('/Team Docs/notes.txt');
    });

    it('a cursor\'s deltaLink wins over the folder-scoped base URL', async () => {
      // The deltaLink Graph hands back is already scoped to whatever the
      // original request addressed — replaying it verbatim preserves the scope.
      fetchMock.mockResolvedValueOnce({
        status: 200,
        text: async () =>
          JSON.stringify({ value: [], '@odata.deltaLink': 'https://g/next' }),
        headers: new Map(),
      });

      const driveSource = new GraphDriveSource({
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      });

      await driveSource.listSince(
        { path: '/Team Docs' },
        { value: 'graph-drive-delta:/Team Docs:https://graph.microsoft.com/v1.0/delta?deltatoken=prev' },
      );

      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        'https://graph.microsoft.com/v1.0/delta?deltatoken=prev',
      );
    });

    it('should fetch file content using fetch method', async () => {
      const mockDeltaResponse = {
        value: [
          {
            id: 'file1',
            name: 'document.docx',
            parentReference: { path: '/drive/root:' },
            file: {
              mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            },
            lastModifiedDateTime: '2024-01-15T00:00:00Z',
            size: 2048,
            quickXorHash: 'abc123',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc123',
      };

      // Mock delta query
      fetchMock.mockResolvedValueOnce({
        status: 200,
        text: async () => JSON.stringify(mockDeltaResponse),
        headers: new Map(),
      });

      // Mock content fetch.
      //
      // BYTES, NOT A STRING. This double used to answer only `text()`, which is
      // why a text-decode of a file body passed here for as long as it did: a
      // response modelled as a string has no bytes for a decode to lose. See
      // `a-onedrive-file-that-was-not-text.unit.test.ts`, which hands this
      // connector byte sequences that are not valid UTF-8 at all.
      const contentBytes = new TextEncoder().encode('file content here');
      fetchMock.mockResolvedValueOnce({
        status: 200,
        arrayBuffer: async () => contentBytes.buffer,
        text: async () => 'file content here',
        headers: new Map(),
      });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      // First get metadata
      const listResult = await driveSource.listSince({ path: '/' });
      expect(listResult.items).toHaveLength(1);
      expect(listResult.items[0]?.content).toBeUndefined();

      // Then fetch content separately
      const item = listResult.items[0]!;
      const fetched = await driveSource.fetch(item.item);
      
      expect(fetched.content).toBeInstanceOf(Uint8Array);
      expect(new TextDecoder().decode(fetched.content)).toBe('file content here');
    });

    it('should use deltaLink from cursor for incremental sync', async () => {
      const cursor: SyncCursor = {
        value: 'graph-drive-delta:/path/to/folder:https://graph.microsoft.com/v1.0/delta?deltatoken=existing',
      };

      const mockDeltaResponse = {
        value: [
          {
            id: 'file3',
            name: 'modified.txt',
            parentReference: { path: '/drive/root:/path/to/folder' },
            file: {
              mimeType: 'text/plain',
            },
            lastModifiedDateTime: '2024-01-25T00:00:00Z',
            size: 100,
            quickXorHash: 'newHash123',
            cTag: 'cTag456',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=new456',
      };

      fetchMock
        .mockResolvedValueOnce({
          status: 200,
          text: async () => JSON.stringify(mockDeltaResponse),
          headers: new Map(),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => 'modified content',
          headers: new Map(),
        });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = await driveSource.listSince({ path: '/path/to/folder' }, cursor);

      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.item.path).toBe('/path/to/folder/modified.txt');
      expect(result.nextCursor.value).toContain('new456');
    });

    it('should handle invalid cursor and perform full sync', async () => {
      const invalidCursor: SyncCursor = {
        value: 'invalid-cursor-format',
      };

      const mockDeltaResponse = {
        value: [
          {
            id: 'file1',
            name: 'test.txt',
            parentReference: { path: '/drive/root:' },
            file: { mimeType: 'text/plain' },
            size: 50,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
            cTag: 'cTag1',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc',
      };

      fetchMock
        .mockResolvedValueOnce({
          status: 200,
          text: async () => JSON.stringify(mockDeltaResponse),
          headers: new Map(),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => 'test content',
          headers: new Map(),
        });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = await driveSource.listSince({ path: '/' }, invalidCursor);

      expect(result.items).toHaveLength(1);
    });

    it('should skip deleted items in delta response', async () => {
      const mockDeltaResponse = {
        value: [
          {
            id: 'file1',
            name: 'deleted.txt',
            parentReference: { path: '/drive/root:' },
            deleted: {},
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
            cTag: 'cTag1',
          },
          {
            id: 'file2',
            name: 'kept.txt',
            parentReference: { path: '/drive/root:' },
            file: { mimeType: 'text/plain' },
            size: 100,
            lastModifiedDateTime: '2024-01-02T00:00:00Z',
            cTag: 'cTag2',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc',
      };

      fetchMock
        .mockResolvedValueOnce({
          status: 200,
          text: async () => JSON.stringify(mockDeltaResponse),
          headers: new Map(),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => 'kept content',
          headers: new Map(),
        });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = await driveSource.listSince({ path: '/' });

      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.item.path).toBe('/kept.txt');
    });

    it('should skip folders in delta response', async () => {
      const mockDeltaResponse = {
        value: [
          {
            id: 'folder1',
            name: 'Documents',
            parentReference: { path: '/drive/root:' },
            folder: { childCount: 5 },
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
            cTag: 'cTag1',
          },
          {
            id: 'file1',
            name: 'test.txt',
            parentReference: { path: '/drive/root:' },
            file: { mimeType: 'text/plain' },
            size: 100,
            lastModifiedDateTime: '2024-01-02T00:00:00Z',
            cTag: 'cTag2',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc',
      };

      fetchMock
        .mockResolvedValueOnce({
          status: 200,
          text: async () => JSON.stringify(mockDeltaResponse),
          headers: new Map(),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => 'test content',
          headers: new Map(),
        });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = await driveSource.listSince({ path: '/' });

      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.item.path).toBe('/test.txt');
    });
  });

  describe('the version an edit is detected by', () => {
    it('is the content hash Graph keeps under file.hashes, then cTag, then the last change', async () => {
      // Absent until 2026-09-22, so a OneDrive file edited after its first
      // copy was never copied again. `file.hashes.quickXorHash` is the one hash
      // Microsoft guarantees on both OneDrive kinds; a business delta omits
      // `cTag` on create and modify, so it cannot come first.
      const at = { path: '/drive/root:' };
      fetchMock.mockResolvedValueOnce({
        status: 200,
        text: async () =>
          JSON.stringify({
            value: [
              { id: 'a', name: 'a.txt', parentReference: at, size: 1, lastModifiedDateTime: '2026-09-01T00:00:00Z',
                cTag: 'ctag-a', file: { mimeType: 'text/plain', hashes: { quickXorHash: 'qxh-a' } } },
              { id: 'b', name: 'b.txt', parentReference: at, size: 1, lastModifiedDateTime: '2026-09-02T00:00:00Z',
                cTag: 'ctag-b', file: { mimeType: 'text/plain' } },
              { id: 'c', name: 'c.txt', parentReference: at, size: 1, lastModifiedDateTime: '2026-09-03T00:00:00Z',
                file: { mimeType: 'text/plain' } },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=v',
          }),
        headers: new Map(),
      });
      const source = new GraphDriveSource({ tokenProvider: mockTokenProvider, tenantId: 't' });

      const { items } = await source.listSince({ path: '' });

      expect(items.map((i) => i.item.etag)).toEqual([
        'hash:qxh-a',
        'hash:ctag-b',
        'modified:2026-09-03T00:00:00Z',
      ]);
    });
  });

  describe('the date a copy is given', () => {
    it("is the file's own, which OneDrive keeps beside the moment it was put there", async () => {
      const at = { path: '/drive/root:' };
      fetchMock.mockResolvedValueOnce({
        status: 200,
        text: async () =>
          JSON.stringify({
            value: [
              { id: 'a', name: 'a.jpg', parentReference: at, size: 1, lastModifiedDateTime: '2026-09-01T00:00:00Z',
                fileSystemInfo: { createdDateTime: '2009-07-14T12:00:00Z', lastModifiedDateTime: '2009-07-14T12:00:00Z' }, file: {} },
              { id: 'b', name: 'b.jpg', parentReference: at, size: 1, lastModifiedDateTime: '2026-09-02T00:00:00Z', file: {} },
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=v',
          }),
        headers: new Map(),
      });
      const { items } = await new GraphDriveSource({ tokenProvider: mockTokenProvider, tenantId: 't' }).listSince({ path: '' });

      expect(items.map((i) => i.item.contentModifiedAt)).toEqual(['2009-07-14T12:00:00Z', undefined]);
      expect(items.map((i) => i.item.modifiedAt)).toEqual(['2026-09-01T00:00:00Z', '2026-09-02T00:00:00Z']);
    });
  });

  describe('Delta Paging', () => {
    it('should handle pagination in delta query results', async () => {
      const page1 = {
        value: [
          {
            id: 'file1',
            name: 'file1.txt',
            parentReference: { path: '/drive/root:' },
            file: { mimeType: 'text/plain' },
            size: 100,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
            cTag: 'cTag1',
          },
        ],
        '@odata.nextLink': 'https://graph.microsoft.com/v1.0/delta?page=2',
      };

      const page2 = {
        value: [
          {
            id: 'file2',
            name: 'file2.txt',
            parentReference: { path: '/drive/root:' },
            file: { mimeType: 'text/plain' },
            size: 200,
            lastModifiedDateTime: '2024-01-02T00:00:00Z',
            cTag: 'cTag2',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc',
      };

      // listSince is metadata-only: 2 calls for the 2 delta pages
      // Content fetching happens separately via fetch() (not tested here)
      // This mocks `fetch`, whose implementation is SUPPOSED to be async. The
      // void-return complaint comes from the mock's own loose signature, not
      // from anything this code does.
      // eslint-disable-next-line @typescript-eslint/no-misused-promises
      fetchMock.mockImplementation(async (url: string) => {
        const body = String(url).includes('page=2') ? page2 : page1;
        return { status: 200, text: async () => JSON.stringify(body), headers: new Map() };
      });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = await driveSource.listSince({ path: '/' });

      expect(result.items).toHaveLength(2);
      expect(fetchMock).toHaveBeenCalledTimes(2); // 2 pages, metadata-only
    });

    it('should handle deltaLink in nextLink for continued pagination', async () => {
      const page1 = {
        value: [
          {
            id: 'file1',
            name: 'file1.txt',
            parentReference: { path: '/drive/root:' },
            file: { mimeType: 'text/plain' },
            size: 100,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
            cTag: 'cTag1',
          },
        ],
        '@odata.nextLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc',
      };

      const page2 = {
        value: [
          {
            id: 'file2',
            name: 'file2.txt',
            parentReference: { path: '/drive/root:' },
            file: { mimeType: 'text/plain' },
            size: 200,
            lastModifiedDateTime: '2024-01-02T00:00:00Z',
            cTag: 'cTag2',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=def',
      };

      fetchMock
        .mockResolvedValueOnce({
          status: 200,
          text: async () => JSON.stringify(page1),
          headers: new Map(),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => JSON.stringify(page2),
          headers: new Map(),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => 'content1',
          headers: new Map(),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => 'content2',
          headers: new Map(),
        });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = await driveSource.listSince({ path: '/' });

      expect(result.items).toHaveLength(2);
      expect(result.nextCursor.value).toContain('def');
    });
  });

  describe('Rename Handling', () => {
    it('should detect renames (same GUID, different path)', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const oldItem: GraphDriveItem = {
        id: '01AZJL5PMZQXGQKQYJFZHKZQVJQXGQKQYJ',
        name: 'old-name.docx',
        parentReference: { path: '/drive/root:/Documents' },
        lastModifiedDateTime: '2024-01-01T00:00:00Z',
        size: 25600,
        cTag: 'cTag1',
        quickXorHash: 'hash1',
      };

      const newItem: GraphDriveItem = {
        id: '01AZJL5PMZQXGQKQYJFZHKZQVJQXGQKQYJ', // Same GUID
        name: 'new-name.docx',
        parentReference: { path: '/drive/root:/Documents' }, // Different path
        lastModifiedDateTime: '2024-01-15T00:00:00Z',
        size: 25600,
        cTag: 'cTag2',
        quickXorHash: 'hash2',
      };

      expect(driveSource.isRename(oldItem, newItem)).toBe(true);
    });

    it('should not detect as rename when GUID differs', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const oldItem: GraphDriveItem = {
        id: 'old-guid',
        name: 'file.txt',
        parentReference: { path: '/drive/root:' },
        lastModifiedDateTime: '2024-01-01T00:00:00Z',
        size: 100,
        cTag: 'cTag1',
      };

      const newItem: GraphDriveItem = {
        id: 'new-guid', // Different GUID
        name: 'file.txt',
        parentReference: { path: '/drive/root:' },
        lastModifiedDateTime: '2024-01-02T00:00:00Z',
        size: 100,
        cTag: 'cTag2',
      };

      expect(driveSource.isRename(oldItem, newItem)).toBe(false);
    });

    it('a MOVE is a rename; identical name and parent is not', () => {
      // The old test here asserted "name changed, path is the same" — a state
      // Graph cannot produce, and one only expressible while `path` was a
      // fabricated field independent of `name`. What is real: the derived path
      // is parentReference + name, so either half changing is a relocation.
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);
      const at = (parent: string, name: string): GraphDriveItem => ({
        id: 'same-guid',
        name,
        parentReference: { path: parent },
        lastModifiedDateTime: '2024-01-01T00:00:00Z',
        size: 100,
      });

      expect(
        driveSource.isRename(at('/drive/root:/Documents', 'a.txt'), at('/drive/root:/Archive', 'a.txt')),
        'same file, different folder — a move',
      ).toBe(true);
      expect(
        driveSource.isRename(at('/drive/root:/Documents', 'a.txt'), at('/drive/root:/Documents', 'a.txt')),
        'nothing changed',
      ).toBe(false);
    });

    it('never calls it a rename when neither path can be derived', () => {
      // No parentReference means no evidence of WHERE either item is. Guessing
      // "renamed" from that would be a claim about customer data from nothing.
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);
      const bare = (name: string): GraphDriveItem => ({
        id: 'same-guid',
        name,
        lastModifiedDateTime: '2024-01-01T00:00:00Z',
        size: 100,
      });

      expect(driveSource.isRename(bare('a.txt'), bare('b.txt'))).toBe(false);
    });

    it('should log renames as drift, not duplicate (per §11.1)', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const oldItem: GraphDriveItem = {
        id: 'same-guid',
        name: 'old-name.txt',
        parentReference: { path: '/drive/root:/old' },
        lastModifiedDateTime: '2024-01-01T00:00:00Z',
        size: 100,
        cTag: 'cTag1',
      };

      const newItem: GraphDriveItem = {
        id: 'same-guid', // Same GUID
        name: 'new-name.txt',
        parentReference: { path: '/drive/root:/new' }, // Different path
        lastModifiedDateTime: '2024-01-02T00:00:00Z',
        size: 100,
        cTag: 'cTag2',
      };

      // The isRename method should return true for this case
      expect(driveSource.isRename(oldItem, newItem)).toBe(true);
      
      // This indicates the system should log as drift, not create a duplicate
    });
  });

  describe('Path Normalization', () => {
    it('should normalize multiple consecutive slashes', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('//a//b//c')).toBe('/a/b/c');
    });

    it('should resolve . (current directory) segments', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('/a/./b')).toBe('/a/b');
    });

    it('should resolve .. (parent directory) segments', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('/a/b/../c')).toBe('/a/c');
    });

    it('should handle complex path with . and ..', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('/a/b/./c/../d')).toBe('/a/b/d');
    });

    it('should remove trailing slashes', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('/a/b/c/')).toBe('/a/b/c');
    });

    it('should keep root as single slash', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('/')).toBe('/');
      expect(driveSource.normalizePath('')).toBe('/');
    });

    it('should handle paths without leading slash', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('a/b/c')).toBe('/a/b/c');
    });

    it('should handle root-level files', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('/file.txt')).toBe('/file.txt');
    });

    it('should handle deep nesting', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('/a/b/c/d/e/f/g')).toBe('/a/b/c/d/e/f/g');
    });

    it('should handle .. at root level gracefully', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      expect(driveSource.normalizePath('/../a')).toBe('/a');
    });
  });

  describe('parsePath', () => {
    it('should parse a simple file path', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = driveSource.parsePath('/Documents/file.txt');
      
      expect(result).toMatchObject({
        root: '/',
        dir: '/Documents',
        base: 'file.txt',
        ext: 'txt',
        name: 'file',
      });
    });

    it('should parse a file without extension', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = driveSource.parsePath('/Documents/README');
      
      expect(result).toMatchObject({
        root: '/',
        dir: '/Documents',
        base: 'README',
        ext: '',
        name: 'README',
      });
    });

    it('should parse a root-level file', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = driveSource.parsePath('/file.txt');
      
      expect(result).toMatchObject({
        root: '/',
        dir: '',
        base: 'file.txt',
        ext: 'txt',
        name: 'file',
      });
    });

    it('should parse a directory path', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = driveSource.parsePath('/Documents/Photos');
      
      expect(result).toMatchObject({
        root: '/',
        dir: '/Documents',
        base: 'Photos',
        ext: '',
        name: 'Photos',
      });
    });
  });

  describe('Change Detection (cTag/quickXorHash)', () => {
    it('should prefer quickXorHash for change detection', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const item: GraphDriveItem = {
        id: 'file1',
        name: 'test.txt',
        parentReference: { path: '/drive/root:' },
        lastModifiedDateTime: '2024-01-01T00:00:00Z',
        size: 100,
        cTag: 'cTag789',
        quickXorHash: 'quickXorHash123',
      };

      const changeHash = driveSource.getChangeHash(item);
      expect(changeHash).toBe('quickXorHash123');
    });

    it('should fallback to cTag when quickXorHash not available', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const item: GraphDriveItem = {
        id: 'file1',
        name: 'test.txt',
        parentReference: { path: '/drive/root:' },
        lastModifiedDateTime: '2024-01-01T00:00:00Z',
        size: 100,
        cTag: 'cTag789',
      };

      const changeHash = driveSource.getChangeHash(item);
      expect(changeHash).toBe('cTag789');
    });

    it('should return undefined when no change hash available', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const item: GraphDriveItem = {
        id: 'file1',
        name: 'test.txt',
        parentReference: { path: '/drive/root:' },
        lastModifiedDateTime: '2024-01-01T00:00:00Z',
        size: 100,
      };

      const changeHash = driveSource.getChangeHash(item);
      expect(changeHash).toBeUndefined();
    });

    it('should use quickXorHash as content hash in listSince', async () => {
      const mockDeltaResponse = {
        value: [
          {
            id: 'file1',
            name: 'test.txt',
            parentReference: { path: '/drive/root:' },
            file: {
              mimeType: 'text/plain',
            },
            size: 100,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
            quickXorHash: 'abc123xyz',
            cTag: 'cTag123',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc',
      };

      fetchMock
        .mockResolvedValueOnce({
          status: 200,
          text: async () => JSON.stringify(mockDeltaResponse),
          headers: new Map(),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => 'test content',
          headers: new Map(),
        });

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const result = await driveSource.listSince({ path: '/' });

      expect(result.items[0]?.item.contentHash).toBe('abc123xyz');
    });
  });

  describe('Cursor Encoding/Decoding', () => {
    it('should encode cursor with folder path and delta link', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const cursor: SyncCursor = {
        value: 'graph-drive-delta:/Documents:https://graph.microsoft.com/v1.0/delta?deltatoken=abc123',
      };

      const decoded = (driveSource as any).decodeCursor(cursor);
      
      expect(decoded.folderPath).toBe('/Documents');
      expect(decoded.deltaLink).toBe('https://graph.microsoft.com/v1.0/delta?deltatoken=abc123');
    });

    it('should handle delta links with colons', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const cursor: SyncCursor = {
        value: 'graph-drive-delta:/Documents:https://graph.microsoft.com/v1.0/delta?deltatoken=abc:123:xyz',
      };

      const decoded = (driveSource as any).decodeCursor(cursor);
      
      expect(decoded.folderPath).toBe('/Documents');
      expect(decoded.deltaLink).toBe('https://graph.microsoft.com/v1.0/delta?deltatoken=abc:123:xyz');
    });

    it('should throw error on invalid cursor format', () => {
      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSource = new GraphDriveSource(config);

      const invalidCursor: SyncCursor = {
        value: 'invalid-format',
      };

      expect(() => (driveSource as any).decodeCursor(invalidCursor)).toThrow('Invalid cursor format');
    });
  });

  describe('Rate Limiting and Error Handling', () => {
    it('should handle 429 rate limit response', async () => {
      const mockDeltaResponse = {
        value: [
          {
            id: 'file1',
            name: 'test.txt',
            parentReference: { path: '/drive/root:' },
            file: { mimeType: 'text/plain' },
            size: 100,
            lastModifiedDateTime: '2024-01-01T00:00:00Z',
            cTag: 'cTag1',
          },
        ],
        '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=abc',
      };

      // First call returns 429, second succeeds
      fetchMock
        .mockResolvedValueOnce({
          status: 429,
          text: async () => '{"error": "Rate limit exceeded"}',
          headers: new Map([['retry-after', '1']]),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => JSON.stringify(mockDeltaResponse),
          headers: new Map(),
        })
        .mockResolvedValueOnce({
          status: 200,
          text: async () => 'content',
          headers: new Map(),
        });

      const mockThrottleLimiter: ThrottleLimiter = {
        handleRateLimited: vi.fn().mockReturnValue(0),
        executeWithThrottling: vi.fn().mockImplementation((tenantId, provider, fn) => fn()),
      } as unknown as ThrottleLimiter;

      const config: GraphDriveSourceConfig = {
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      };
      const driveSourceWithThrottle = new GraphDriveSource(config, mockThrottleLimiter);

      const result = await driveSourceWithThrottle.listSince({ path: '/' });

      // WHAT THIS TEST USED TO SAY, in full:
      //
      //     await expect(driveSourceWithThrottle.listSince({ path: '/' }))
      //       .resolves.toBeDefined();   // "Should not throw"
      //
      // `listSince` returns `{ items, nextCursor }` whether it read a hundred
      // files or gave up on the first 429, so that was true of every outcome
      // this test could possibly produce. Mutation-checked on 2026-08-07:
      // making the source stop recognising 429 ALTOGETHER — no retry,
      // `handleRateLimited` never called, the error body handled as if it were
      // data — passed all 39 tests in this file, including this one. So did
      // ignoring `Retry-After` and retrying instantly against a server that had
      // just asked us to wait.
      //
      // Silent data loss with a green test next to it, on a test named for the
      // one behaviour it did not check.

      // 1. The 429 was RECOGNISED as a rate limit, and the server's own
      //    Retry-After was passed on rather than discarded for a default.
      expect(mockThrottleLimiter.handleRateLimited).toHaveBeenCalledWith(429, '1');

      // 2. The request was actually RETRIED. Without this, "recognised it" is
      //    satisfied by a source that notices the 429 and then gives up.
      expect(fetchMock.mock.calls.length).toBeGreaterThan(1);

      // 3. The retry's DATA came back. This is the assertion that makes the
      //    other two mean something: a 429 handled by returning an empty list
      //    is a file the migration silently never copies, which is exactly what
      //    §20 verification exists to catch and exactly what a unit test should
      //    catch first.
      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.item.path).toBe('/test.txt');
      expect(result.items[0]?.item.sourceRef).toBe('file1');
    });

    it('a 429 that never lifts is handed back after the retry budget, not asked again without end', async () => {
      // An outside, read-only check of 2026-12-01 (RSK-01 F5). Each 429 was
      // waited out for as long as the limiter said and asked again, with no
      // end: `Retry-After: 0`, which the limiter answered with a wait of 0ms,
      // made that one request after another for as long as the pass ran.
      // Now no wait is shorter than the base backoff and the waits share one
      // budget; when it is spent the 429 goes back to the limiter, whose own
      // retries end, and the listing fails with Graph's status.
      const delays: number[] = [];
      vi.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
        delays.push(ms ?? 0);
        fn();
        return {} as never;
      }) as never);
      let requests = 0;
      global.fetch = vi.fn(async () => {
        // Waits return at once here, so an endless loop never yields to a
        // timer: it would hang the run rather than fail it.
        if (++requests > 2_000) throw new Error('still asking after 2000 requests: the retry loop has no end');
        return {
          status: 429,
          text: async () => '{"error": "Rate limit exceeded"}',
          headers: new Map([['retry-after', '0']]),
        };
      }) as unknown as typeof fetch;
      const limiter = {
        // What the limiter answered for `Retry-After: 0`.
        handleRateLimited: vi.fn().mockReturnValue(0),
        executeWithThrottling: vi.fn().mockImplementation((_tenant, _provider, fn: () => unknown) => fn()),
      } as unknown as ThrottleLimiter;

      const source = new GraphDriveSource({ tokenProvider: mockTokenProvider, tenantId: 'test-tenant-id' }, limiter);

      await expect(source.listSince({ path: '/' })).rejects.toThrow(/429/);
      expect(requests).toBeLessThan(2_000);
      let waited = 0;
      for (const delay of delays) {
        expect(delay).toBeGreaterThanOrEqual(Math.min(RATE_LIMIT_BASE_BACKOFF_MS, RATE_LIMIT_TOTAL_BUDGET_MS - waited));
        waited += delay;
      }
      expect(waited).toBeLessThanOrEqual(RATE_LIMIT_TOTAL_BUDGET_MS);
    });

    it('without a throttle limiter, a 429 FAILS loudly instead of being retried or parsed', async () => {
      // The other half of the same code, and the reason the asymmetry above is
      // safe rather than a bug.
      //
      // `graphRequest` carries the 429/Retry-After logic TWICE — once in
      // `executeRequest` and once in `doRequest` — and the first copy's
      // condition is `(429 || 503) && this.throttleLimiter`, which is
      // unreachable: `executeRequest` is only called when `this.throttleLimiter`
      // is falsy. So a source built with no limiter has no backoff at all.
      //
      // That is survivable ONLY because every caller checks `status !== 200`
      // and throws with the status and body attached, so the 429 arrives as an
      // error naming itself rather than as an empty listing or as an error body
      // parsed into items. Nothing asserted that, and it is the property the
      // dead branch is quietly relying on.
      fetchMock.mockResolvedValueOnce({
        status: 429,
        text: async () => '{"error": "Rate limit exceeded"}',
        headers: new Map([['retry-after', '1']]),
      });

      const bare = new GraphDriveSource({
        tokenProvider: mockTokenProvider,
        tenantId: 'test-tenant-id',
      });

      // Loud, and carrying the server's own words (hard rule 9).
      await expect(bare.listSince({ path: '/' })).rejects.toThrow(/429/);
      // Exactly one attempt: no limiter means no backoff policy, so retrying
      // would be guessing at a rate the caller never chose.
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});

// Additional fixtures for integration testing reference
export const graphDriveFixtures = {
  // Complete folder listing response
  folderListResponse: {
    '@odata.context': 'https://graph.microsoft.com/v1.0/$metadata#drives(\'test-drive-id\')/root/children',
    value: [
      {
        id: '01AZJL5PN6Y2GOVW7725BZO354PWSELRRZ',
        name: 'Documents',
        lastModifiedDateTime: '2024-01-15T00:00:00Z',
        size: 0,
        folder: { childCount: 25 },
        webUrl: 'https://contoso-my.sharepoint.com/personal/user/Documents',
        cTag: 'cTag1',
      },
      {
        id: '01AZJL5PNXQFJWFKQBFZHKZQVJQXGQKQYJ',
        name: 'Photos',
        lastModifiedDateTime: '2024-01-20T00:00:00Z',
        size: 0,
        folder: { childCount: 150 },
        webUrl: 'https://contoso-my.sharepoint.com/personal/user/Photos',
        cTag: 'cTag2',
      },
    ],
  },

  // Delta query response with changes
  deltaQueryResponse: {
    '@odata.context': 'https://graph.microsoft.com/v1.0/$metadata#Collection(driveItems)',
    '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/delta?deltatoken=H4sIAAAAAAAA',
    value: [
      {
        id: '01AZJL5PMZQXGQKQYJFZHKZQVJQXGQKQYJ',
        name: 'report.docx',
        lastModifiedDateTime: '2024-01-25T14:30:00Z',
        size: 25600,
        file: {
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        },
        cTag: '"c:{GUID},0"',
        quickXorHash: 'abc123def456ghi789jkl012mno345pqr678=',
      },
    ],
  },

  // Rename scenario
  renameScenario: {
    before: {
      id: '01AZJL5PMZQXGQKQYJFZHKZQVJQXGQKQYJ',
      name: 'old-name.docx',
      parentReference: { path: '/drive/root:/Documents' },
      file: { mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      size: 25600,
      lastModifiedDateTime: '2024-01-01T00:00:00Z',
      cTag: 'cTag1',
    } as GraphDriveItem,
    after: {
      id: '01AZJL5PMZQXGQKQYJFZHKZQVJQXGQKQYJ', // Same GUID
      name: 'new-name.docx',
      parentReference: { path: '/drive/root:/Documents' }, // Different path
      file: { mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      size: 25600,
      lastModifiedDateTime: '2024-01-15T00:00:00Z',
      cTag: 'cTag2',
      quickXorHash: 'hash2',
    } as GraphDriveItem,
  },
};

/**
 * THE TEST'S TWO CHEAP QUESTIONS (workplan 0114 T10): the top level in one
 * request rather than a walk of the drive, and the drive's own quota.
 * Self-contained — its own token and fetch stubs — so it reads without the
 * suite above.
 */
describe('listTopLevelFolders and storageUsage — the drive answers a Test in two requests', () => {
  const tokenProvider = {
    getToken: async () => ({ accessToken: 'tok', expiresAt: Date.now() / 1000 + 3600 }),
    refresh: async () => ({ accessToken: 'tok', expiresAt: Date.now() / 1000 + 3600 }),
    isTokenValid: () => true,
    getTokenStatus: () => ({ isValid: true, timeUntilExpiry: 3600 }),
  } as unknown as import('@openmig/shared').TokenProvider;

  const answering = (byUrl: (url: string) => { status: number; body: unknown }) =>
    vi.fn(async (url: string) => {
      const { status, body } = byUrl(String(url));
      return { status, text: async () => JSON.stringify(body), headers: new Map() };
    });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists the root children once, keeps the folders, and never walks into them', async () => {
    const fetchMock = answering((url) =>
      url.includes('/me/drive/root/children')
        ? {
            status: 200,
            body: {
              value: [
                { id: 'a', name: 'Documents', folder: { childCount: 4 } },
                { id: 'b', name: 'report.pdf', file: {} },
                { id: 'c', name: 'Photos', folder: { childCount: 0 } },
              ],
            },
          }
        : { status: 500, body: { error: { message: `walked into ${url}` } } },
    );
    vi.stubGlobal('fetch', fetchMock);
    const source = new GraphDriveSource({ tokenProvider, tenantId: 't' });

    const { folders, truncated } = await source.listTopLevelFolders();

    expect(folders.map((f) => f.path)).toEqual(['/Documents', '/Photos']);
    expect(truncated).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toContain('/me/drive/root/children?$top=200');
  });

  it('a cut-short page is a floor, said as truncated', async () => {
    vi.stubGlobal(
      'fetch',
      answering(() => ({
        status: 200,
        body: {
          value: [{ id: 'a', name: 'Documents', folder: { childCount: 1 } }],
          '@odata.nextLink': 'https://graph.microsoft.com/v1.0/me/drive/root/children?$skiptoken=x',
        },
      })),
    );
    const source = new GraphDriveSource({ tokenProvider, tenantId: 't' });
    const { folders, truncated } = await source.listTopLevelFolders();
    expect(folders).toHaveLength(1);
    expect(truncated).toBe(true);
  });

  it("reads the drive's quota.used as the bytes in use", async () => {
    const fetchMock = answering((url) =>
      url.endsWith('/me/drive')
        ? { status: 200, body: { quota: { used: 123456789, total: 1099511627776 } } }
        : { status: 500, body: {} },
    );
    vi.stubGlobal('fetch', fetchMock);
    const source = new GraphDriveSource({ tokenProvider, tenantId: 't' });
    expect(await source.storageUsage()).toEqual({ bytes: 123456789 });
  });

  it('a drive that answers without a quota is unmeasured, not zero', async () => {
    vi.stubGlobal('fetch', answering(() => ({ status: 200, body: { id: 'drive-1' } })));
    const source = new GraphDriveSource({ tokenProvider, tenantId: 't' });
    await expect(source.storageUsage()).rejects.toThrow(/quota\.used/);
  });

  it('a refusal carries the Files face and its scope, like every other drive request', async () => {
    vi.stubGlobal(
      'fetch',
      answering(() => ({ status: 403, body: { error: { code: 'accessDenied', message: 'nope' } } })),
    );
    const source = new GraphDriveSource({ tokenProvider, tenantId: 't' });
    await expect(source.listTopLevelFolders()).rejects.toThrow(/Files\.Read|accessDenied|nope/);
  });
});

/**
 * WORKPLAN 0170 §4.2: a listing under a window. driveItem delta has no date
 * filter, so the read is made whole and an older file goes back as
 * `unmarked`. Its cursor is a deltaLink, which tells the next read that every
 * file it returned was seen, the set-aside ones among them: so it is handed
 * out tagged as a window's, resumed only by a listing with a window, and read
 * as no cursor at all by one without (`ListOptions`).
 */
describe('a listing under a window (workplan 0170)', () => {
  const SINCE = new Date('2026-08-26T00:00:00Z');
  const tokenProvider = {
    getToken: async () => ({ accessToken: 'tok', expiresAt: Date.now() / 1000 + 3600 }),
    refresh: async () => ({ accessToken: 'tok', expiresAt: Date.now() / 1000 + 3600 }),
    isTokenValid: () => true,
    getTokenStatus: () => ({ isValid: true, timeUntilExpiry: 3600 }),
  } as unknown as import('@openmig/shared').TokenProvider;
  const file = (id: string, name: string, modified: string) => ({
    id,
    name,
    parentReference: { path: '/drive/root:' },
    file: { mimeType: 'text/plain' },
    size: 10,
    lastModifiedDateTime: modified,
    cTag: `c-${id}`,
  });
  /** A first read returns both files; a read from its deltaLink, nothing new. */
  const drive = () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      urls.push(String(url));
      const body = String(url).includes('deltatoken=after-first')
        ? { value: [], '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/drive/root/delta?deltatoken=after-second' }
        : {
            value: [
              file('old', 'old.txt', '2025-01-01T10:00:00Z'),
              file('new', 'new.txt', '2026-11-01T10:00:00Z'),
            ],
            '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/drive/root/delta?deltatoken=after-first',
          };
      return { status: 200, text: async () => JSON.stringify(body), headers: new Map() };
    });
    vi.stubGlobal('fetch', fetchMock);
    return { urls, source: new GraphDriveSource({ tokenProvider, tenantId: 't' }) };
  };
  const paths = (items: ReadonlyArray<{ item: { path: string } }> | undefined) =>
    (items ?? []).map((i) => i.item.path);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('without `since` lists every file and hands out an ordinary cursor, as it always did', async () => {
    const { source } = drive();

    const listed = await source.listSince({ path: '/' });

    expect(paths(listed.items)).toEqual(['/old.txt', '/new.txt']);
    expect(listed.unmarked).toBeUndefined();
    expect(listed.nextCursor.value.startsWith('graph-drive-window:')).toBe(false);
  });

  it('with `since` keeps the window and hands the older file back as `unmarked`', async () => {
    const { source } = drive();

    const listed = await source.listSince({ path: '/' }, undefined, { since: SINCE });

    expect(paths(listed.items)).toEqual(['/new.txt']);
    expect(paths(listed.unmarked)).toEqual(['/old.txt']);
    expect(listed.nextCursor.value.startsWith('graph-drive-window:')).toBe(true);
  });

  it("a window's cursor read back WITHOUT a window is no cursor: the folder is listed in full", async () => {
    const { source, urls } = drive();

    const { nextCursor } = await source.listSince({ path: '/' }, undefined, { since: SINCE });
    const after = await source.listSince({ path: '/' }, nextCursor);

    // Resumed from the deltaLink, the older file would never come back: the
    // link says it was seen, and it was set aside, never copied.
    expect(urls.at(-1)).not.toContain('deltatoken=after-first');
    expect(paths(after.items)).toEqual(['/old.txt', '/new.txt']);
  });

  it("a window's cursor read back WITH a window resumes from its deltaLink", async () => {
    const { source, urls } = drive();

    const { nextCursor } = await source.listSince({ path: '/' }, undefined, { since: SINCE });
    const after = await source.listSince({ path: '/' }, nextCursor, { since: SINCE });

    expect(urls.at(-1)).toContain('deltatoken=after-first');
    expect(after.items).toHaveLength(0);
    expect(after.nextCursor.value.startsWith('graph-drive-window:')).toBe(true);
    expect(after.nextCursor.value).toContain('deltatoken=after-second');
  });
});
