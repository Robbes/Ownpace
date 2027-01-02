// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WebDAV Source Connector Implementation
 * 
 * Implements FileSource interface for WebDAV file synchronization.
 * Follows RFC 4918 (WebDAV) for PROPFIND and property handling.
 * 
 * Features:
 * - PROPFIND depth-1 walk of the whole tree for file enumeration
 * - ETag-based change detection
 * - Size and mtime as additional change indicators
 * - Normalized path as natural key (case-sensitive)
 * - Support for binary file content
 */

import type {
  FileSource,
  FileFolder,
  FileItem,
  ListOptions,
  RawFileItem,
  SyncCursor,
  TrashListing,
} from '@openmig/shared';
import type { 
  WebDAVSourceConfig, 
  WebDAVFile, 
  WebDAVFolder, 
  PropfindResponseEntry,
  PropfindResponse,
} from './webdav-source.types.ts';
import type { HttpClient, HttpRequestOptions, HttpResponse } from './dav-http.types.ts';
import { davRefusalBody, STREAM_FILES_LARGER_THAN_BYTES, STREAMED_REQUEST_INIT, withoutTrailing, davElement, firstPlainTextOf, firstTextOf, pathAsItReads, textsOf, underAddress } from '@openmig/shared';
import { tenantFetch } from '@openmig/shared/reachable-host';
import {
  TRASHBIN_PROPFIND_BODY,
  decodeXml,
  folderInTheAccount,
  nextcloudTrashbinUrl,
  parseTrashbinEntries,
  classifyTrashbinLocation,
} from './webdav-trashbin.ts';
import { DEFAULT_CONCURRENCY, RemoteRefusal, aboutOneFolder, davRefusalParts, mapWithConcurrency } from '@openmig/shared';
import { splitByWindow } from './file-window.ts';

/**
 * An element of the reply by its name, WHATEVER PREFIX THE SERVER GIVES IT, or none (2026-12-30).
 *
 * This read `D:` alone, which Nextcloud writes. Apache answers `D:` for the envelope and `lp1:` for
 * a file's own size, date and version, so a file of 700 MB read as empty, and as changed on every
 * pass. A server that declares the namespace once and writes no prefix read as an account with
 * nothing in it. The bin beside this (`webdav-trashbin.ts`) and the writers never read by one prefix.
 */
const ANY_PREFIX = /^[A-Za-z_][\w.-]*:/;
const davNamed = (name: string) => davElement(name, ANY_PREFIX, { optionalPrefix: true, after: (rest) => !/^[\w.-]/.test(rest) });
const COLLECTION = /<(?:[A-Za-z_][\w.-]*:)?collection[\s/>]/i;
/** The two quota figures, read as they were asked for. */
const QUOTA_PREFIX = /^Q:/i;

/**
 * How deep the walk goes. Nobody nests this far, and a server that shows a folder inside itself
 * would be walked without end (`graph-drive-source.ts` stops at the same depth).
 */
const MAX_FOLDER_DEPTH = 64;

/** Answers about the folder that was asked for: not for this login, not there any more, locked. */
const ABOUT_THAT_FOLDER: ReadonlySet<number> = new Set([403, 404, 410, 423]);

/** Answers about the whole account: a sign-in that ended, and a server that asks to slow down. */
const ABOUT_THE_ACCOUNT: ReadonlySet<number> = new Set([401, 407, 429]);

/** Any other refusal this many times in a row is the server failing, as the sync loop counts it. */
const ENDS_THE_WALK_AFTER = 3;

/**
 * WebDAV source connector implementation.
 */
export class WebdavFileSource implements FileSource {

  /**
   * The one place every request leaves through (workplan 0050): when the
   * mapping carries a limiter, take a rate+concurrency slot first and release
   * it after — the caps an owner configured, enforced. Without one this is
   * exactly `httpClient.request`.
   */
  private async send(options: import('./dav-http.types.ts').HttpRequestOptions): Promise<import('./dav-http.types.ts').HttpResponse> {
    const limiter = this.config.throttleLimiter;
    if (!limiter) return this.httpClient.request(options);
    await limiter.waitForSlot('dav', this.limiterHost());
    try {
      return await this.httpClient.request(options);
    } finally {
      limiter.releaseSlot();
    }
  }

  /** Bucket key: the server, so several collections on one host share caps. */
  private limiterHost(): string {
    try {
      return new URL(this.config.url).host;
    } catch {
      return this.config.url;
    }
  }

  private readonly config: WebDAVSourceConfig;
  private readonly httpClient: HttpClient;
  /** Each folder's own address, as the server wrote it to the walk, by its path under the root. */
  private readonly folderHrefs = new Map<string, string>();
  /** The folders that would not tell the walk what is in them, with what each answered. */
  private readonly unlistedFolders = new Map<string, Error>();
  /** Consume-once memo for `listKeys`, exactly like the Drive and Box sources'. */
  private lastListing?: { readonly path: string; readonly keys: ReadonlyArray<string> };

  constructor(
    config: WebDAVSourceConfig,
    deps?: { httpClient?: HttpClient },
  ) {
    this.config = config;
    this.httpClient = deps?.httpClient ?? createFileHttpClient();
  }

  /**
   * Every folder under this connection's root: the root first, and each one before what is in it.
   *
   * THE WHOLE TREE, AND NOT ITS TOP (2026-12-30). This asked for the root alone, with `Depth: 1`,
   * so it named the folders at the top and none that is inside one of them. The sync loop copies
   * what this names. So the files in a folder in a folder stayed behind, with nothing failed and
   * nothing said, and the check, which knows what was copied, could not miss them. OneDrive's walk
   * had the same hole until August (workplan 0058 T3).
   *
   * A folder at a time, and not `Depth: infinity`, which a server may refuse (RFC 4918 §9.1) and
   * Nextcloud does. Folders at one depth are asked for side by side, as a pass copies its items.
   *
   * ONE THAT WILL NOT SAY WHAT IS IN IT is named all the same, and `listSince` gives its answer when
   * the loop comes to it: the loop leaves such a folder out of the pass, says so, and concludes
   * nothing about it or about what is under it. An answer about the account ends the walk, and so
   * does a server that fails for one folder after another.
   */
  async listFolders(): Promise<ReadonlyArray<FileFolder>> {
    this.folderHrefs.clear();
    this.unlistedFolders.clear();
    const folders: WebDAVFolder[] = [];
    const named = new Set<string>();
    let refusedInARow = 0;
    let level = [''];
    for (let depth = 0; level.length > 0; depth += 1) {
      if (depth > MAX_FOLDER_DEPTH) {
        throw new Error(`The folders of this account go deeper than ${MAX_FOLDER_DEPTH} levels: one of them may show itself inside itself.`);
      }
      const inside: WebDAVFolder[][] = level.map(() => []);
      await mapWithConcurrency(level, DEFAULT_CONCURRENCY, async (path, at) => {
        try {
          inside[at] = this.foldersNamedIn(await this.contentsOf(path));
          refusedInARow = 0;
        } catch (err) {
          const status = err instanceof RemoteRefusal ? err.status : undefined;
          if (path === '' || status === undefined || ABOUT_THE_ACCOUNT.has(status)) throw err;
          if (!ABOUT_THAT_FOLDER.has(status) && ++refusedInARow >= ENDS_THE_WALK_AFTER) throw err;
          this.unlistedFolders.set(path, ABOUT_THAT_FOLDER.has(status) ? aboutOneFolder(err as Error) : (err as Error));
        }
      });
      level = [];
      for (const folder of inside.flat()) {
        // A `Depth: 1` answer names the folder that was asked for too, and that one is known.
        if (named.has(folder.path)) continue;
        named.add(folder.path);
        folders.push(folder);
        if (folder.path !== '') level.push(folder.path);
      }
    }
    return folders;
  }

  /**
   * The folders at the top, for a connection's Test: one request, where `listFolders` walks the whole
   * tree and a person is waiting for the answer (as `DropboxFileSource.listTopLevelFolders`).
   */
  async listTopLevelFolders(): Promise<{ folders: ReadonlyArray<FileFolder>; truncated: boolean }> {
    return { folders: this.foldersNamedIn(await this.contentsOf('')), truncated: false };
  }

  /**
   * What stands directly in a folder (`Depth: 1`), with the folder itself.
   *
   * Asked for at the address the server gave it, where the walk came by it.
   */
  private contentsOf(path: string): Promise<PropfindResponse> {
    const href = this.folderHrefs.get(path);
    if (href !== undefined) return this.performPropfind(href, '1', true);
    return this.performPropfind(path === '' ? this.config.rootPath || '/' : this.combineWithRootPath(path), '1', false);
  }

  /** The folders an answer names, each with its address kept for the question about it. */
  private foldersNamedIn(response: PropfindResponse): WebDAVFolder[] {
    const folders: WebDAVFolder[] = [];
    for (const entry of response.responses) {
      const folder = this.parseFolderFromEntry(entry);
      if (!folder) continue;
      folders.push(folder);
      if (folder.path !== '') this.folderHrefs.set(folder.path, entry.href);
    }
    return folders;
  }

  /**
   * List files changed since cursor (or all if undefined).
   * Uses PROPFIND with Depth: 1 to enumerate files in a folder.
   * 
   * Change detection strategy:
   * - ETag comparison (primary)
   * - Size comparison (secondary)
   * - mtime comparison (tertiary)
   *
   * WITH A WINDOW (`options.since`, workplan 0170 §4.2): PROPFIND has no date
   * filter, so the folder is listed whole and a file modified before `since`
   * goes back as `unmarked` (`splitByWindow`). The cursor is built from the
   * window's files ONLY. It is an etag map, and every file in it reads as
   * unchanged on the next listing: built from the whole listing, it would
   * tell a later pass that every older file had been seen when none had been
   * copied (`ListOptions`). Left out of it, an older file reads as changed
   * and is listed again.
   */
  async listSince(
    folder: FileFolder,
    cursor?: SyncCursor,
    options?: ListOptions,
  ): Promise<{ items: ReadonlyArray<RawFileItem>; nextCursor: SyncCursor; unmarked?: ReadonlyArray<RawFileItem> }> {
    const folderPath = this.normalizePath(folder.path);

    // The walk's own answer, and not a second try: were it to answer now, its own files would be
    // read and the folders in it, which the walk could not name, would count as gone.
    const unlisted = this.unlistedFolders.get(folder.path);
    if (unlisted !== undefined) throw unlisted;
    const response = await this.contentsOf(folder.path);
    const keys: string[] = [];
    
    // Parse entries and filter for files (not directories)
    const listed: RawFileItem[] = [];
    
    for (const entry of response.responses) {
      // Skip the folder itself (Depth: 1 returns the collection too)
      if (this.isCollection(entry)) {
        continue;
      }
      
      const file = this.parseFileFromEntry(entry);
      if (file) {
        keys.push(file.path);
        // Check if file has changed since cursor (using basename as key)
        if (this.hasChanged(file, cursor)) {
          // METADATA ONLY — the bytes come from fetch(), per item, inside the
          // sync loop's bounded concurrency.
          //
          // This used to `await this.fetchFileContent(...)` right here. Being
          // inside the listing loop, that made every download SERIAL no matter
          // what `concurrency` was set to (only the uploads were parallel), and
          // it accumulated the whole folder's bytes in `items` before a single
          // file had been written. 67 MB of e2e fixtures survives that; a real
          // file migration does not.
          listed.push({
            item: {
              ...file,
              sourceRef: entry.href,  // Keep full href for fetching
            },
          });
        }
      }
    }

    // For `listKeys`, asked immediately after for the same folder: the same listing, so the two
    // cannot disagree about what is there, and the walk above costs no request more than it saves.
    this.lastListing = { path: folder.path, keys };

    // The window's files, and the rest set aside. Without a window, all of them.
    const { items, unmarked } = splitByWindow(listed, options?.since);

    // Create next cursor from current state
    // For WebDAV, we use a simple cursor based on the latest ETag. From
    // `items` alone: never a file the window set aside (see above).
    const nextCursor: SyncCursor = {
      value: this.buildCursor(folderPath, items),
    };
    
    return { items, nextCursor, ...(unmarked ? { unmarked } : {}) };
  }

  /**
   * Every file path in this folder, ignoring the cursor (implements
   * `FileSource.listKeys`).
   *
   * The SAME PROPFIND `listSince` issues, without the change filter, and its
   * own answer where that was just asked for this folder. That is the whole
   * point: `listSince` under a cursor returns only what changed, which cannot
   * distinguish "this file is gone" from "this file did not change", and the
   * sync loop needs the difference to tell a MOVE from a deletion.
   *
   * Paths come from `parseFileFromEntry`, exactly as in `listSince`, so the two
   * produce byte-identical strings. Deriving them any other way here would give
   * the loop a key set that never intersects the one it is comparing against,
   * and every file in the collection would read as vanished.
   */
  async listKeys(folder: FileFolder): Promise<ReadonlyArray<string>> {
    const memo = this.lastListing;
    this.lastListing = undefined;
    if (memo && memo.path === folder.path) return memo.keys;
    const response = await this.contentsOf(folder.path);
    const paths: string[] = [];
    for (const entry of response.responses) {
      if (this.isCollection(entry)) continue;
      const file = this.parseFileFromEntry(entry);
      if (file) paths.push(file.path);
    }
    return paths;
  }

  /**
   * Root-relative paths of files in the owner's BIN (implements
   * `FileSource.listTrashedPaths`).
   *
   * Nextcloud's trashbin, which is not part of WebDAV at all — RFC 4918 has no
   * concept of a bin — so it is derived from the files endpoint and probed rather
   * than assumed. A plain WebDAV server reports nothing and the file domain stays
   * on absence-counting, which is the honest answer rather than a guess.
   *
   * Failure to READ a bin that should exist is different from there being none,
   * and only the second is silent: a 404/405/501 means the server does not serve
   * this collection, while any other error is thrown for the sync loop to log.
   */
  async listTrashedPaths(): Promise<TrashListing> {
    // The whole of this connection's root, so that a folder in it is known wherever it was said.
    const root = this.buildUrl(this.config.rootPath ?? '');
    const url = nextcloudTrashbinUrl(root);
    if (!url) return { paths: [], unnameable: 0 };
    const folder = folderInTheAccount(root);

    const response = await this.send({
      method: 'PROPFIND',
      url,
      body: TRASHBIN_PROPFIND_BODY,
      headers: {
        'Content-Type': 'application/xml',
        Depth: '1',
        Authorization: this.getAuthorizationHeader(),
      },
    });

    // No bin here. Not an error, and not worth a warning every pass: plenty of
    // WebDAV servers live at a Nextcloud-shaped URL without serving a trashbin,
    // and a bin that has never had anything in it can 404 too.
    if (response.status === 404 || response.status === 405 || response.status === 501) {
      return { paths: [], unnameable: 0 };
    }
    if (response.status !== 207) {
      throw new RemoteRefusal(
        `trashbin PROPFIND failed with status ${response.status}: ${davRefusalBody(response.body)}`,
        davRefusalParts(response),
      );
    }

    const paths: string[] = [];
    const thrownAwayAt = new Map<string, number>();
    let unnameable = 0;
    for (const { location, thrownAwayAt: moment } of parseTrashbinEntries(response.body)) {
      // Normalised HERE and nowhere else, so there is one definition of the form
      // these paths must take. The sync loop hashes them into the same natural key
      // as `FileItem.path`, and a mismatch would report nothing at all rather than
      // failing — silence being the failure nobody notices.
      //
      // Outside that folder is arithmetic and stays silent; a location the server
      // gave us nothing usable for is counted instead, because that item may
      // well have been in scope and nothing else will account for it
      // (`TrashListing`).
      const resolved = classifyTrashbinLocation(location, folder);
      if (resolved.path) {
        paths.push(resolved.path);
        // The last one of each name: a file that was saved anew leaves the one before it here every time.
        if (moment !== undefined) thrownAwayAt.set(resolved.path, Math.max(moment, thrownAwayAt.get(resolved.path) ?? moment));
      } else if (resolved.why === 'unnameable') unnameable += 1;
    }
    return {
      paths,
      thrownAwayAt,
      unnameable,
      ...(unnameable > 0
        ? {
            reason:
              `The trashbin listed ${unnameable} item(s) with no original location, so where ` +
              'they used to live cannot be named. Those deletions stay on absence-counting ' +
              'and cannot be applied.',
          }
        : {}),
    };
  }

  /**
   * Fetch one file's bytes (implements FileSource.fetch).
   *
   * `sourceRef` holds the server's own href from the PROPFIND multistatus,
   * which may be relative — so it is resolved here rather than being stored
   * pre-resolved, keeping `sourceRef` exactly what the server said.
   */
  async fetch(item: FileItem): Promise<RawFileItem> {
    if (!item.sourceRef) {
      throw new Error(`WebDAV file has no sourceRef and cannot be fetched: ${item.path}`);
    }
    const url = this.resolveHref(item.sourceRef);

    /**
     * A LARGE FILE ARRIVES AS A BODY, NOT AS BYTES (workplan 0120).
     *
     * Below the threshold nothing changes: most files are small, a buffer is
     * simpler, and one round trip per item is cheaper than the machinery.
     * Above it, holding the file was the whole ceiling — a file larger than
     * the runner's RAM killed the process mid-pass, with no failure row and no
     * sentence, which from a customer's side is a migration that stops on one
     * file and never says which.
     *
     * The threshold is the LISTING's size, which is the only figure available
     * before the download starts — that is the point of using it. A source
     * that lies about size costs a buffered read of something bigger than
     * advertised, which is what happened to every file before this.
     *
     * `open()` re-issues the GET, because a body must be re-openable: a retry
     * after a half-written upload starts from the beginning, and a stream that
     * has been consumed cannot. A second GET is what "start again" means here.
     */
    if (item.size > STREAM_FILES_LARGER_THAN_BYTES) {
      return {
        item,
        body: {
          sizeBytes: item.size,
          open: async () => {
            const response = await this.send({
              method: 'GET',
              url,
              headers: { Authorization: this.getAuthorizationHeader() },
              stream: true,
            });
            if (response.status !== 200 && response.status !== 204) {
              throw new Error(
                `Failed to open ${item.path} for reading: HTTP ${response.status}`,
              );
            }
            if (!response.bodyStream) {
              // A 200 with no body, on a file the listing gave a size to.
              // Returning an empty stream here would write an empty file and
              // record it as a copy — the worst outcome available to this
              // code, and the reason `fetchRaw` refuses a missing body too.
              throw new Error(
                `${item.path}: the server answered ${response.status} with no body to read`,
              );
            }
            return response.bodyStream;
          },
        },
      };
    }

    const content = await this.fetchFileContent(url);
    return { item, content };
  }

  /**
   * Fetch the raw content of a file.
   * The url should already be fully resolved (caller handles resolution).
   */
  async fetchFileContent(url: string): Promise<Uint8Array> {
    const response = await this.send({
      method: 'GET',
      url,
      headers: {
        Authorization: this.getAuthorizationHeader(),
      },
    });
    
    if (response.status === 200 || response.status === 204) {
      // This used to be `new TextEncoder().encode(response.body)`, i.e. a UTF-8
      // decode of the response followed by a UTF-8 re-encode. That is lossless
      // only for files that happen to BE valid UTF-8 — plain text. Every other
      // file was destroyed on read: each invalid byte sequence became U+FFFD,
      // and re-encoding cannot recover it. A 476 KB JPEG came back as 863 KB of
      // replacement characters (measured).
      //
      // The corrupted bytes went two places: into the ledger as the item's
      // content hash, and into the PUT. Nothing in the sync could notice — the
      // copy agreed with its own record and count parity was perfect. The §20
      // gate reading the real target was the first thing able to see it, and
      // did: the four binary samples in the first full run all mismatched while
      // the six text samples matched. (In that run the four binaries happened
      // to be pre-existing files the writer ADOPTED rather than uploaded, so
      // what it caught was the wrong hash rather than a corrupt copy. The
      // upload path is corrupted just the same; nothing had exercised it,
      // because the e2e seeds only text files.)
      //
      // Never fall back to `body`. A silent half-working copy of someone's
      // photo library is worse than a failed run (hard rule 9).
      if (!response.bodyBytes) {
        throw new Error(
          `HTTP client returned no bodyBytes for ${url}; file content cannot be read ` +
            'without corrupting non-UTF-8 files.',
        );
      }
      return response.bodyBytes;
    }

    throw new Error(`Failed to fetch file content: ${response.status}`);
  }

  // Private helper methods

  /**
   * Perform a PROPFIND request to a WebDAV resource.
   * 
   * @param path - The path to the resource (can be config-derived or server-returned)
   * @param depth - The depth header value ('0', '1', or 'infinity')
   * @param useResolveHref - If true, treat path as server-returned href (Rule A).
   *                        If false, treat as config-derived path (Rule B).
   * @returns Parsed PROPFIND response
   */
  private async performPropfind(
    path: string, 
    depth: string,
    useResolveHref: boolean = false
  ): Promise<PropfindResponse> {
    const propfindXml = this.buildPropfindXml();
    
    // Use resolveHref for server-returned paths, buildUrl for config-derived
    const url = useResolveHref ? this.resolveHref(path) : this.buildUrl(path);
    
    const response = await this.send({
      method: 'PROPFIND',
      url,
      body: propfindXml,
      headers: {
        'Content-Type': 'application/xml',
        Depth: depth,
        Authorization: this.getAuthorizationHeader(),
      },
    });
    
    if (response.status !== 207) {
      throw new RemoteRefusal(
        `PROPFIND failed with status ${response.status}: ${davRefusalBody(response.body)}`,
        davRefusalParts(response),
      );
    }
    
    return this.parsePropfindResponse(response.body);
  }

  /**
   * Build the PROPFIND XML request body.
   * Requests common properties for file metadata.
   */
  private buildPropfindXml(): string {
    return `<?xml version="1.0" encoding="utf-8"?>
      <D:propfind xmlns:D="DAV:">
        <D:prop>
          <D:displayname/>
          <D:resourcetype/>
          <D:getcontentlength/>
          <D:getlastmodified/>
          <D:getetag/>
          <D:getcontenttype/>
          <D:creationdate/>
          <Q:quota-used-bytes xmlns:Q="DAV:"/>
          <Q:quota-available-bytes xmlns:Q="DAV:"/>
        </D:prop>
      </D:propfind>`;
  }

  /**
   * Parse a PROPFIND response XML into structured data.
   */
  private parsePropfindResponse(body: string): PropfindResponse {
    const responses: PropfindResponseEntry[] = [];
    
    // Parse each response element, a tag at a time (`davElement`): a pattern
    // `<D:response[^>]*>…` read a body that opens an element and never closes
    // it in time quadratic in it.
    for (const responseContent of textsOf(body, davNamed('response'))) {
      if (responseContent) {
        const entry = this.parsePropfindEntry(responseContent);
        if (entry) {
          responses.push(entry);
        }
      }
    }
    
    return { responses };
  }

  /**
   * Parse a single PROPFIND response entry.
   */
  private parsePropfindEntry(content: string): PropfindResponseEntry | null {
    // Extract href
    const hrefMatch = firstPlainTextOf(content, davNamed('href'), true);
    if (!hrefMatch) {
      return null;
    }
    
    // The text of an element first, and then an address: `&` stands in it as `&amp;`.
    const href = this.normalizePath(this.pathOfHref(decodeXml(hrefMatch.trim())));
    
    // Extract status
    const statusMatch = firstPlainTextOf(content, davNamed('status'), true);
    const status = statusMatch?.trim() ?? 'HTTP/1.1 200 OK';
    
    // Extract display name
    const displayNameMatch = firstPlainTextOf(content, davNamed('displayname'), false);
    const displayName = displayNameMatch === undefined ? undefined : decodeXml(displayNameMatch.trim());
    
    // Extract resource type
    const resourceType: ('collection' | 'resource')[] = [];
    if (COLLECTION.test(firstTextOf(content, davNamed('resourcetype')) ?? '')) {
      resourceType.push('collection');
    } else {
      resourceType.push('resource');
    }
    
    // Extract content type
    const contentTypeMatch = firstPlainTextOf(content, davNamed('getcontenttype'), true);
    const getContentType = contentTypeMatch?.trim();
    
    // Extract content length
    const contentLengthMatch = firstPlainTextOf(content, davNamed('getcontentlength'), true);
    const getContentLength = contentLengthMatch ? parseInt(contentLengthMatch, 10) : undefined;
    
    // Extract last modified
    const lastModifiedMatch = firstPlainTextOf(content, davNamed('getlastmodified'), true);
    const getLastModified = lastModifiedMatch?.trim();
    
    // Extract created date
    const createdMatch = firstPlainTextOf(content, davNamed('creationdate'), true);
    const getCreated = createdMatch?.trim();
    
    // Extract ETag
    const etagMatch = firstPlainTextOf(content, davNamed('getetag'), true);
    const getEtag = etagMatch?.trim();
    
    // Extract quota used
    const quotaUsedMatch = firstPlainTextOf(content, davElement('quota-used-bytes', QUOTA_PREFIX), true);
    const quotaUsed = quotaUsedMatch ? parseInt(quotaUsedMatch, 10) : undefined;
    
    // Extract quota available
    const quotaAvailableMatch = firstPlainTextOf(content, davElement('quota-available-bytes', QUOTA_PREFIX), true);
    const quotaAvailable = quotaAvailableMatch ? parseInt(quotaAvailableMatch, 10) : undefined;
    
    return {
      href,
      status,
      displayName,
      resourceType,
      getContentType,
      getContentLength,
      getLastModified,
      getCreated,
      getEtag,
      quotaUsed,
      quotaAvailable,
    };
  }

  /**
   * Check if an entry represents a collection (directory).
   */
  private isCollection(entry: PropfindResponseEntry): boolean {
    return entry.resourceType?.includes('collection') ?? false;
  }

  /**
   * Parse a WebDAV folder from a PROPFIND entry.
   */
  private parseFolderFromEntry(entry: PropfindResponseEntry): WebDAVFolder | null {
    if (!this.isCollection(entry)) {
      return null;
    }

    const folder: WebDAVFolder = {
      path: this.toRelativePath(entry.href),
      name: entry.displayName || this.extractNameFromPath(entry.href),
      isDirectory: true,
      description: undefined,
      quota: undefined,
      createdAt: undefined,
      modifiedAt: undefined,
    };
    
    if (entry.getCreated) {
      folder.createdAt = this.parseDate(entry.getCreated);
    }
    
    if (entry.getLastModified) {
      folder.modifiedAt = this.parseDate(entry.getLastModified);
    }
    
    if (entry.quotaUsed !== undefined || entry.quotaAvailable !== undefined) {
      folder.quota = {
        used: entry.quotaUsed || 0,
        available: entry.quotaAvailable,
      };
    }
    
    return folder;
  }

  /**
   * Parse a WebDAV file from a PROPFIND entry.
   */
  private parseFileFromEntry(entry: PropfindResponseEntry): WebDAVFile | null {
    if (this.isCollection(entry)) {
      return null;
    }
    
    // Extract basename from href, percent-decoded
    // The href may be root-relative (e.g., /remote.php/dav/files/user/file.txt)
    const pathFromHref = new URL(entry.href, 'http://localhost').pathname;
    const name = pathAsItReads(pathFromHref.split('/').filter(Boolean).pop() ?? '');

    const file: WebDAVFile = {
      // Root-relative, not the server's absolute href (see toRelativePath): a target writer
      // syncing a *different* account/server has no way to know or reuse this source's own
      // absolute prefix (e.g. /remote.php/dav/files/<source-user>/), so the natural key must be
      // relative to this connection's own configured root to be portable across accounts.
      path: this.toRelativePath(entry.href),
      name: name,
      isDirectory: false,
      size: entry.getContentLength || 0,
      modifiedAt: entry.getLastModified ? this.parseDate(entry.getLastModified) : new Date().toISOString(),
      etag: this.cleanEtag(entry.getEtag || ''),
      resourceType: 'file',
    };
    
    if (entry.getContentType) {
      file.mimeType = entry.getContentType;
      file.contentType = entry.getContentType;
    }
    
    if (entry.getCreated) {
      file.createdAt = this.parseDate(entry.getCreated);
    }
    
    if (entry.quotaUsed !== undefined) {
      file.quotaUsed = entry.quotaUsed;
    }
    
    if (entry.quotaAvailable !== undefined) {
      file.quotaAvailable = entry.quotaAvailable;
    }
    
    return file;
  }

  /**
   * Check if a file has changed since the cursor.
   * Uses ETag as primary indicator, with size and mtime as fallbacks.
   */
  private hasChanged(file: WebDAVFile, cursor?: SyncCursor): boolean {
    if (!cursor) {
      // No cursor means full sync - everything is "changed"
      return true;
    }
    
    try {
      const cursorData = this.decodeCursor(cursor.value);
      
      // Primary check: ETag comparison
      if (cursorData.etags && cursorData.etags[file.path]) {
        const prevEtag = cursorData.etags[file.path];
        const currentEtag = file.etag;
        
        if (prevEtag === currentEtag) {
          // ETag unchanged, check size as secondary indicator
          if (cursorData.sizes && cursorData.sizes[file.path] === file.size) {
            // Size also unchanged, check mtime as tertiary indicator
            if (cursorData.mtimes && cursorData.mtimes[file.path] === file.modifiedAt) {
              return false; // No change detected
            }
          }
        }
      }
      
      return true; // File has changed or not in cursor
    } catch {
      // Invalid cursor, treat as full sync
      return true;
    }
  }

  /**
   * Build a cursor from folder path and file list.
   */
  private buildCursor(folderPath: string, items: RawFileItem[]): string {
    const etags: Record<string, string> = {};
    const sizes: Record<string, number> = {};
    const mtimes: Record<string, string> = {};
    
    for (const item of items) {
      const filePath = item.item.path;
      if (item.item.etag) {
        etags[filePath] = item.item.etag;
      }
      sizes[filePath] = item.item.size;
      mtimes[filePath] = item.item.modifiedAt;
    }
    
    const cursorData = {
      folder: folderPath,
      etags,
      sizes,
      mtimes,
    };
    
    return Buffer.from(JSON.stringify(cursorData)).toString('base64');
  }

  /**
   * Decode a cursor from its string representation.
   */
  private decodeCursor(cursorValue: string): {
    folder: string;
    etags: Record<string, string>;
    sizes: Record<string, number>;
    mtimes: Record<string, string>;
  } {
    const decoded = Buffer.from(cursorValue, 'base64').toString('utf-8');
    return JSON.parse(decoded);
  }

  /**
   * Clean an ETag by removing surrounding quotes if present.
   * ETags can be weak (W/...) or strong, with or without quotes.
   */
  private cleanEtag(etag: string): string {
    if (!etag) {
      return '';
    }
    
    // Remove surrounding quotes
    let cleaned = etag.trim();
    if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
      cleaned = cleaned.slice(1, -1);
    }
    
    return cleaned;
  }

  /**
   * Parse a date string from WebDAV format to ISO 8601.
   */
  private parseDate(dateStr: string): string {
    try {
      // Try to parse as-is first
      const date = new Date(dateStr);
      if (!isNaN(date.getTime())) {
        return date.toISOString();
      }
      
      // Handle common WebDAV date formats
      // RFC 1123 format: "Mon, 09 Jan 2023 15:30:00 GMT"
      return date.toISOString();
    } catch {
      // Fallback to current time if parsing fails
      return new Date().toISOString();
    }
  }

  /**
   * Extract the file/folder name from a path.
   */
  private extractNameFromPath(path: string): string {
    const normalized = this.normalizePath(path);
    const parts = normalized.split('/').filter(p => p.length > 0);
    return parts[parts.length - 1] || 'root';
  }

  /**
   * Normalize a path to ensure consistent format.
   * - Replaces backslashes with forward slashes
   * - Collapses multiple consecutive slashes
   * - Ensures leading slash
   * - Removes trailing slashes (except for root)
   */
  private normalizePath(path: string): string {
    let normalized = path.replace(/\\/g, '/');
    
    // Collapse multiple consecutive slashes to a single slash
    normalized = normalized.replace(/\/+/g, '/');
    
    if (!normalized.startsWith('/')) {
      normalized = '/' + normalized;
    }
    
    // Remove trailing slashes, but keep root as '/'
    if (normalized !== '/' && normalized.endsWith('/')) {
      normalized = normalized.slice(0, -1);
    }
    
    return normalized;
  }

  /**
   * Build a URL by appending a relative path to the configured base URL.
   * Used for config-derived paths (e.g., rootPath, folder paths from our config).
   * Rule B: APPEND the path to the base, preserving any subpath prefix.
   * 
   * Examples:
   * - buildUrl('/documents') with base 'https://example.com/webdav' → 'https://example.com/webdav/documents'
   * - buildUrl('files/test.txt') with base 'https://example.com/webdav' → 'https://example.com/webdav/files/test.txt'
   */
  private buildUrl(relativePath: string): string {
    // Handle empty path case - return base URL without trailing slash
    if (relativePath === '') {
      return this.config.url.replace(/\/$/, '');
    }
    
    const baseUrl = this.config.url.endsWith('/') 
      ? this.config.url 
      : this.config.url + '/';
    
    // Remove leading slash from relative path to avoid double slash
    const path = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
    
    return baseUrl + path;
  }

  /**
   * The path an href names: a server may answer with a whole address (RFC 4918 §8.3). Its host is
   * not followed, because behind a proxy it can be one that only that server knows.
   */
  private pathOfHref(href: string): string {
    return /^https?:\/\//i.test(href) ? new URL(href).pathname : href;
  }

  /**
   * Resolve a server-returned href against the base URL's origin.
   * Used for hrefs returned by the server in PROPFIND multistatus responses.
   * Rule A: REPLACE the base path with the server's origin + the href path.
   * 
   * Examples:
   * - resolveHref('/remote.php/dav/files/user/Documents/') with base 'http://host:1/remote.php/dav' 
   *   → 'http://host:1/remote.php/dav/files/user/Documents/'
   * - resolveHref('/documents/report.pdf') with base 'https://example.com/webdav'
   *   → 'https://example.com/documents/report.pdf' (server href replaces base path)
   */
  private resolveHref(href: string): string {
    const baseUrl = this.config.url;
    const origin = new URL(baseUrl).origin;

    // Ensure href starts with / for proper resolution
    const normalizedHref = href.startsWith('/') ? href : '/' + href;

    return new URL(normalizedHref, origin).toString();
  }

  /**
   * Absolute pathname of this connection's own configured root (config.url + rootPath),
   * always trailing-slash-terminated so it can be used as a prefix to strip.
   */
  private basePathname(): string {
    const rootUrl = this.buildUrl(this.config.rootPath ?? '');
    const pathname = new URL(rootUrl).pathname;
    return pathname.endsWith('/') ? pathname : `${pathname}/`;
  }

  /**
   * Turn a server-returned absolute href into a path relative to this connection's own
   * root. Two different WebDAV accounts (source and target) each have their own absolute
   * prefix (e.g. Nextcloud's `/remote.php/dav/files/<username>/`) baked into every href they
   * return; a natural key built from the raw href is only ever valid on the account it came
   * from. Stripping down to the root-relative remainder makes the key portable, so the target
   * writer can resolve it against its *own* root instead of reconstructing (and doubling) the
   * source's absolute path.
   */
  private toRelativePath(href: string): string {
    const pathname = new URL(this.resolveHref(href)).pathname;
    // By its names, with or without a slash at the end: the root's own entry in a depth:1
    // PROPFIND response can come back WITHOUT one (confirmed live against Nextcloud) even
    // though every other collection href has one, and a name can be spelled in more than one
    // way (`underAddress`). What stands elsewhere keeps the whole of its path.
    const relative = underAddress(this.basePathname(), pathname) ?? pathname.replace(/^\/+/, '');
    return withoutTrailing(pathAsItReads(relative), '/');
  }

  /**
   * Prefix a root-relative path with this connection's own configured rootPath, producing a
   * config-derived path suitable for buildUrl (Rule B). Inverse of toRelativePath, so each name is
   * escaped again: a `#` or a `?` in one would end the address there.
   */
  private combineWithRootPath(relativePath: string): string {
    const root = withoutTrailing(this.config.rootPath ?? '', '/');
    const rel = this.normalizePath(relativePath).replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
    if (rel === '') {
      return root === '' ? '/' : root;
    }
    return root === '' ? `/${rel}` : `${root}/${rel}`;
  }

  /**
   * Get the authorization header value.
   * Password is read from the environment variable specified in config.
   */
  private getAuthorizationHeader(): string {
    const password = this.config.password ?? (this.config.passwordEnv ? process.env[this.config.passwordEnv] : undefined);
    if (!password) {
      throw new Error(`No password configured (set config.password or config.passwordEnv)`);
    }
    const credentials = Buffer.from(`${this.config.username}:${password}`).toString('base64');
    return `Basic ${credentials}`;
  }
}

/**
 * Create a default HTTP client using Node.js fetch.
 */
/**
 * Re-exported, not defined here.
 *
 * The threshold moved to `@openmig/shared` beside `MAX_BUFFERED_FILE_BYTES`
 * when the Graph connector became the second one to stream (0120 T5): it is a
 * property of the seam, not of DAV, and every connector must decide at the
 * same size or a file of a given size behaves differently depending on where
 * it came from. This line keeps it on `@openmig/connectors`, where callers and
 * guards already import it from.
 */
export { STREAM_FILES_LARGER_THAN_BYTES } from '@openmig/shared';

/**
 * THE CLIENT THAT CARRIES FILES — exported, unlike its six namesakes.
 *
 * Every DAV and Graph connector in this package has a private default client,
 * and they are not copies of each other: the calendar and contact ones send
 * XML and refuse a body they cannot send as text, because nothing hands them
 * bytes. This one is the FILE client, and the only one that (a) streams a
 * request body, which is how a file larger than this process is uploaded at
 * all, (b) hands a streamed response back unread, and (c) keeps the raw bytes
 * beside a lazily decoded `body`.
 *
 * It is exported because the archive store needs exactly those three things to
 * read a `.zip` inside a file target by `Range` (workplan 0116 T4) — and
 * because the alternative, a seventh copy written beside it, is how two
 * clients drift apart in the one respect that matters.
 */
export function createFileHttpClient(): HttpClient {
  return {
    async request(options: HttpRequestOptions): Promise<HttpResponse> {
      let body: string | ArrayBuffer | Uint8Array | Buffer | undefined;
      
      if (typeof options.body === 'string') {
        body = options.body;
      } else if (Buffer.isBuffer(options.body)) {
        body = options.body;
      } else if (options.body instanceof Uint8Array) {
        // Convert Uint8Array to ArrayBuffer for fetch
        // Use slice to get the correct portion of the buffer
        const arrayBuffer = options.body.buffer as ArrayBuffer;
        body = arrayBuffer.slice(
          options.body.byteOffset,
          options.body.byteOffset + options.body.byteLength
        );
      }

      /**
       * A STREAMED REQUEST BODY, which is how a file larger than this process
       * gets uploaded at all (see `FileBody`).
       *
       * It goes out with `STREAMED_REQUEST_INIT`: `duplex: 'half'`, which
       * Node's fetch REFUSES a stream body without ("RequestInit: duplex
       * option is required when sending a body"), and `redirect: 'error'`,
       * without which fetch keeps every byte of the file in memory until the
       * request is gone (see the constant, workplan 0150 T1).
       */
      const streaming = options.body instanceof ReadableStream;
      const init: RequestInit = {
        method: options.method,
        headers: options.headers,
        body: (streaming
          ? options.body
          : body) as RequestInit['body'],
        ...(streaming ? STREAMED_REQUEST_INIT : {}),
      };
      const response = await tenantFetch(options.url, init);

      /**
       * A STREAMED RESPONSE, for the same reason in the other direction.
       *
       * Handed back unread: `arrayBuffer()` below is the ceiling this option
       * exists to remove, and calling it here "just to be safe" would remove
       * the point instead. `body` is empty on this path and `bodyBytes` is
       * absent — the response type says so, and a caller reading either is
       * reading a body nobody buffered.
       */
      if (options.stream) {
        const streamHeaders: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          streamHeaders[key] = value;
        });
        return {
          status: response.status,
          body: '',
          ...(response.body ? { bodyStream: response.body } : {}),
          headers: streamHeaders,
        };
      }

      // Read the bytes once. Reading `.text()` alone left no way to get file
      // content back: the decode is lossy for anything that is not valid
      // UTF-8, and it is not reversible.
      const bytes = new Uint8Array(await response.arrayBuffer());
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key] = value;
      });

      // `body` decodes ON FIRST READ, not on every response.
      //
      // Most DAV responses are small XML and every caller reads `.body`. File
      // downloads are the opposite: they are the large ones and NO caller reads
      // `.body` — `fetchFileContent` uses `bodyBytes`. Decoding eagerly meant
      // every migrated file was also UTF-8 decoded into a string that was then
      // thrown away, and binary bytes decode to U+FFFD, which is 2 bytes of
      // UTF-16 per input byte. A 1 MB image cost an extra ~2 MB string, with
      // `concurrency` of them alive at once.
      //
      // A getter rather than a method so `HttpResponse.body` stays a `string`
      // and not one call site has to change.
      let text: string | undefined;
      return {
        status: response.status,
        get body(): string {
          text ??= new TextDecoder().decode(bytes);
          return text;
        },
        bodyBytes: bytes,
        headers,
      };
    },
  };
}
