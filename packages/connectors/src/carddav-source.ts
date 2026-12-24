// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * CardDAV Source Connector Implementation
 * 
 * Implements ContactSource interface for CardDAV address book synchronization.
 * Follows RFC 4791 (WebDAV), RFC 6350 (vCard), and RFC 6578 (Collection Synchronization).
 * 
 * Features:
 * - Address book home set discovery via PROPFIND
 * - Incremental sync using sync-collection REPORT (RFC 6578)
 * - CTag fallback when sync-token not supported
 * - **Case-sensitive UID handling** (vCard UIDs are case-sensitive per RFC 6350)
 * 
 * IMPORTANT: Unlike CalDAV where UIDs are case-insensitive (RFC 5545),
 * vCard UIDs are case-sensitive per RFC 6350. This must be preserved exactly.
 */

import type { ContactSource, ContactFolder, RawContact, SyncCursor, UnreadableItem } from '@openmig/shared';
import type { CardDAVSourceConfig, CardDAVSyncToken, CardDAVContactObject, CardDAVHomeSet as _CardDAVHomeSet, CardDAVCollection as _CardDAVCollection } from './carddav-source.types.ts';
import { carddavMatchAllFilter, davRefusalBody, elementsIn, inTheLog, log, namesPrefixedElement, davElement, firstMatchOf, textsOf, withoutTrailing } from '@openmig/shared';
import { tenantFetch } from '@openmig/shared/reachable-host';
import type { HttpClient, HttpRequestOptions, HttpResponse } from './dav-http.types.ts';
import {
  wellKnownUrl as buildWellKnownUrl,
  normalizeDavHref,
  davPathOf,
  isSendableAsText,
} from './dav-http.types.ts';
import { parseRemovedHrefs } from './dav-removals.ts';
import { hasNoUid, isCollectionResource, listedWithoutItsData, responseLevelStatus } from './caldav-source.ts';
import { asksToSlowDown, rateLimitWaitMs } from './rate-limit-once.ts';
import { RemoteRefusal, davRefusalParts } from '@openmig/shared';

/** The prefix a reply's elements are read by, as the patterns before them named it: `<p:name…>`, `p` letters. */
const LETTERS_PREFIX = /^[A-Za-z]+:/;

/**
 * What a stored sync token is written after. The second is what it was until
 * 2026-12-23, when a card named without its data was passed over and the token
 * was stored all the same: see `syncCollection` for the one whole listing such
 * a token costs. A version that does not know a prefix reads from the start.
 */
const TOKEN = 'sync-token/2:';
const TOKEN_FROM_BEFORE = 'sync-token:';

/**
 * CardDAV source connector implementation.
 */
export class CarddavSource implements ContactSource {
  private readonly config: CardDAVSourceConfig;
  private readonly httpClient: HttpClient;
  private addressBookHomeSet: string | null = null;

  constructor(
    config: CardDAVSourceConfig,
    deps?: { httpClient?: HttpClient },
  ) {
    this.config = config;
    this.httpClient = deps?.httpClient ?? createDefaultHttpClient();
  }

  /**
   * Enumerate address book folders (collections) with discovery.
   * Discovers address book home set if not provided in config.
   */
  async listFolders(): Promise<ReadonlyArray<ContactFolder>> {
    // Discover address book home set if not configured
    if (!this.addressBookHomeSet) {
      await this.discoverAddressBookHomeSet();
    }

    if (!this.addressBookHomeSet) {
      throw new Error('Failed to discover address book home set');
    }

    // List all address book collections under the home set
    return await this.listCollections(this.addressBookHomeSet);
  }

  /**
   * List contacts changed since cursor (or all if undefined).
   * Uses sync-collection REPORT (RFC 6578) for incremental sync.
   * Falls back to CTag if sync-token not supported.
   */
  async listSince(
    folder: ContactFolder,
    cursor?: SyncCursor,
  ): Promise<{
    items: ReadonlyArray<RawContact>;
    nextCursor: SyncCursor;
    unreadable?: number;
    unreadableItems?: ReadonlyArray<UnreadableItem>;
    removed?: ReadonlyArray<string>;
  }> {
    if (!this.addressBookHomeSet) {
      await this.discoverAddressBookHomeSet();
    }

    if (!this.addressBookHomeSet) {
      throw new Error('Failed to discover address book home set');
    }

    // Build the collection path from folder
    const collectionPath = this.buildCollectionPath(folder, this.addressBookHomeSet);

    // Perform sync-collection REPORT
    const result = await this.syncCollection(collectionPath, cursor);

    // Parse the response and extract contacts
    const items: RawContact[] = [];
    // And what could not be read (2026-12-23): a card with no UID, one whose
    // reading broke, and one even the listing of the whole address book named
    // without its data. Until then all three were left out without a word.
    const unreadableItems: UnreadableItem[] = result.unread.map((ref) => ({ ref, error: listedWithoutItsData() }));
    for (const obj of result.objects) {
      const contact = this.parseContactObject(obj, unreadableItems);
      if (contact) {
        items.push(contact);
      }
    }

    // Create next cursor from sync token
    const nextCursor: SyncCursor = {
      value: result.syncToken ? this.encodeSyncToken(result.syncToken) : (result.ctag ? this.encodeCTag(result.ctag, collectionPath) : ''),
    };

    // The cards the server said are GONE. Same href strings as
    // `RawContact.item.sourcePath` (`obj.href`) by construction — see the longer
    // note in `CalDAVSource.listSince` for why neither side may normalise them.
    // Empty from the addressbook-query fallback, which reports what matches
    // rather than what was removed.
    return {
      items,
      nextCursor,
      ...(unreadableItems.length > 0 ? { unreadable: unreadableItems.length, unreadableItems } : {}),
      ...(result.removed.length > 0 ? { removed: result.removed } : {}),
    };
  }

  // Private helper methods

  /**
   * Discover the address book home set using RFC 6764 well-known URIs.
   * First tries /.well-known/carddav, then falls back to PROPFIND on base URL.
   * RFC 6764 Section 4.2
   */
  private async discoverAddressBookHomeSet(): Promise<void> {
    // Step 1: Try RFC 6764 well-known URI discovery
    try {
      const wellKnownUrl = buildWellKnownUrl(this.config.url, 'carddav');
      const response = await this.send({
        method: 'GET',
        url: wellKnownUrl,
        headers: {
          Authorization: await this.authorizationHeader(),
        },
      });

      // Follow redirect to get principal URL
      if (response.status === 301 || response.status === 302 || response.status === 307 || response.status === 308) {
        // Extract redirect location
        const location = response.headers['location'] || response.headers['Location'];
        if (location) {
          const principalUrl = this.normalizePath(location);
          // Step 2: PROPFIND the principal to get addressbook-home-set
          const homeSet = await this.discoverHomeSetFromPrincipal(principalUrl);
          if (homeSet) {
            this.addressBookHomeSet = homeSet;
            return;
          }
        }
      } else if (response.status === 200 || response.status === 204) {
        // Well-known URI exists but may not redirect the way this code expects. Note: with the
        // native-fetch-backed httpClient this connector actually uses (no `redirect: 'manual'`),
        // fetch ALWAYS follows redirects transparently -- so this is really the ONLY branch that
        // ever executes, and `wellKnownUrl` here has already been silently redirected to wherever
        // the server sent it (confirmed live against Nextcloud: to /remote.php/dav/, the DAV
        // root -- NOT a principal resource).
        let homeSet = await this.discoverHomeSetFromPrincipal(wellKnownUrl);
        if (!homeSet) {
          // addressbook-home-set is a PRINCIPAL property (RFC 6352 §7.1.1), not a DAV-root one --
          // querying it directly on the (post-redirect) DAV root gets an embedded 404 for that
          // specific property even though the PROPFIND itself returns 207. Resolve
          // current-user-principal there first, then query addressbook-home-set on THAT.
          const principalUrl = await this.discoverPrincipalUrl(wellKnownUrl);
          if (principalUrl) {
            homeSet = await this.discoverHomeSetFromPrincipal(principalUrl);
          }
        }
        if (homeSet) {
          this.addressBookHomeSet = homeSet;
          return;
        }
      }
      // Well-known URI not available or didn't help, fall through to PROPFIND on base URL
    } catch {
      // Well-known discovery failed, fall through to PROPFIND on base URL
    }

    // Fallback: PROPFIND on base URL (original behavior)
    const propfind = `<?xml version="1.0" encoding="utf-8"?>
      <D:propfind xmlns:D="DAV:">
        <D:prop>
          <A:addressbook-home-set xmlns:A="urn:ietf:params:xml:ns:carddav"/>
        </D:prop>
      </D:propfind>`;

    const response = await this.send({
      method: 'PROPFIND',
      url: this.config.url,
      body: propfind,
      headers: {
        'Content-Type': 'application/xml',
        Depth: '0',
        Authorization: await this.authorizationHeader(),
      },
    });

    if (response.status === 207) {
      const homeSet = this.parseAddressBookHomeSetResponse(response.body);
      if (homeSet) {
        this.addressBookHomeSet = homeSet;
      } else {
        // Final fallback: construct address book home set from username
        // Nextcloud typically serves address books at /remote.php/dav/addressbooks/users/{username}/
        const baseUrl = this.config.url.replace(/\/$/, '');
        this.addressBookHomeSet = `${baseUrl}/addressbooks/users/${this.config.username}/`;
      }
    } else if (response.status === 404) {
      // PROPFIND failed with 404, use fallback constructed URL
      const baseUrl = this.config.url.replace(/\/$/, '');
      this.addressBookHomeSet = `${baseUrl}/addressbooks/users/${this.config.username}/`;
    } else {
      throw new RemoteRefusal(
        `PROPFIND failed with status ${response.status}: ${davRefusalBody(response.body)}`,
        davRefusalParts(response),
      );
    }
  }

  /**
   * Discover addressbook-home-set by PROPFINDing a principal URL.
   * Used after following RFC 6764 well-known redirect.
   */
  private async discoverHomeSetFromPrincipal(principalUrl: string): Promise<string | null> {
    const propfind = `<?xml version="1.0" encoding="utf-8"?>
      <D:propfind xmlns:D="DAV:">
        <D:prop>
          <A:addressbook-home-set xmlns:A="urn:ietf:params:xml:ns:carddav"/>
        </D:prop>
      </D:propfind>`;

    const response = await this.send({
      method: 'PROPFIND',
      url: principalUrl,
      body: propfind,
      headers: {
        'Content-Type': 'application/xml',
        Depth: '0',
        Authorization: await this.authorizationHeader(),
      },
    });

    if (response.status !== 207) {
      return null;
    }

    return this.parseAddressBookHomeSetResponse(response.body);
  }

  /**
   * List all address book collections under a home set.
   * Uses PROPFIND with Depth: 1 to find addressbook collections.
   */
  private async listCollections(homeSet: string): Promise<ContactFolder[]> {
    const propfind = `<?xml version="1.0" encoding="utf-8"?>
      <D:propfind xmlns:D="DAV:" xmlns:A="urn:ietf:params:xml:ns:carddav">
        <D:prop>
          <D:displayname/>
          <D:resourcetype/>
          <A:addressbook-description/>
          <A:supported-address-data/>
          <CR:color xmlns:CR="urn:ietf:params:xml:ns:carddav"/>
        </D:prop>
      </D:propfind>`;

    const response = await this.send({
      method: 'PROPFIND',
      url: this.resolveHref(homeSet),
      body: propfind,
      headers: {
        'Content-Type': 'application/xml',
        Depth: '1',
        Authorization: await this.authorizationHeader(),
      },
    });

    // Handle 404 - collection doesn't exist yet, return empty list
    if (response.status === 404) {
      return [];
    }

    if (response.status !== 207) {
      throw new RemoteRefusal(
        `PROPFIND failed with status ${response.status}: ${davRefusalBody(response.body)}`,
        davRefusalParts(response),
      );
    }

    return this.parseCollectionsResponse(response.body, homeSet);
  }

  /**
   * Perform sync-collection REPORT for incremental synchronization.
   * RFC 6578 Section 3.1
   */
  private async syncCollection(
    collectionPath: string,
    cursor?: SyncCursor,
  ): Promise<{
    objects: CardDAVContactObject[];
    syncToken?: string;
    ctag?: string;
    removed: string[];
    /** Cards named without their data, by the last listing that could have given it. */
    unread: string[];
  }> {
    // A CTAG CURSOR IS NOT DECODED INTO ANYTHING, and that is the whole point.
    //
    // A ctag is a collection-level tag, not an RFC 6578 sync-token: there is
    // no way to send it that makes a server answer "what changed since". So a
    // ctag cursor means a FULL read, which is what an empty `<D:sync-token/>`
    // asks for, and the per-card ETags sort out what actually moved.
    //
    // It used to be decoded, and the only thing it selected was a property
    // restriction on `address-data` — see `buildSyncCollectionReport`. Which
    // cursor we hold decides what we SEND as the token. It must never decide
    // which fields we ask for.
    let syncToken: string | undefined;
    // Stored by a reader that passed over cards named without their data: what
    // it stands for may never have been copied (`TOKEN_FROM_BEFORE`).
    let mayHaveMissedCards = false;
    if (cursor) {
      try {
        const decoded = this.decodeSyncToken(cursor);
        if (decoded.isSyncToken) syncToken = decoded.token;
        mayHaveMissedCards = cursor.value.startsWith(TOKEN_FROM_BEFORE);
      } catch {
        // Invalid cursor, do full sync
      }
    }

    const report = this.buildSyncCollectionReport(collectionPath, syncToken);

    const response = await this.send({
      method: 'REPORT',
      url: this.resolveHref(collectionPath),
      body: report,
      headers: {
        'Content-Type': 'application/xml',
        Authorization: await this.authorizationHeader(),
      },
    });

    if (response.status === 207) {
      const parsed = this.parseSyncCollectionResponse(response.body);
      /**
       * A 207 CARRYING NOTHING, ON A FIRST READ, IS NOT PROOF OF AN EMPTY
       * ADDRESS BOOK — the same rule the CalDAV sibling now applies, and for
       * the same reason.
       *
       * This source already falls back when the report is REFUSED. It did not
       * when the report was accepted and answered with no cards, which is a
       * different failure with the same effect: the domain reports an empty
       * account and the pass agrees with it.
       *
       * Live 2026-09-12, mapping 0cc9a844: the FIRST pass read `contact: 0
       * created, 0 skipped`, and the second, fifteen seconds later, read
       * 1,227 cards from the same account over the same token. Nothing was
       * repaired in between — the first answer was simply wrong, and the only
       * reason it did not become a permanent empty domain is that #926's
       * cursor invariant refused to record a token over it, so the next pass
       * started again from the beginning.
       *
       * With a SYNC TOKEN, "nothing" is the right answer and the point of
       * asking: it means nothing changed since that token. With a cursor that
       * holds no token — which is what the fallback below hands back — the
       * request is a first read in every respect, and so is the answer. The
       * guard used to test for the cursor rather than the token; see the
       * CalDAV sibling for what that cost on a live calendar.
       */
      const answeredNothing = parsed.objects.length === 0 && parsed.removed.length === 0;
      if (!(answeredNothing && syncToken === undefined)) {
        const unread = this.cardsAmong(parsed.unread, collectionPath);
        if (unread.length === 0 && !mayHaveMissedCards) return { ...parsed, unread };
        /**
         * CARDS NAMED WITHOUT THEIR DATA (2026-12-23). RFC 6578 lets an answer
         * name a changed member by its href alone, as Google's calendars do
         * (workplan 0164 T1). Here they were passed over, and the token in the
         * same answer retired them: a card changed since kept its old copy, and
         * a first reading that also named a removal copied no card at all, then
         * or later, with nothing said.
         *
         * So the address book is listed whole, and the removals and the token
         * are kept, as `CalDAVSource.withEveryMemberRead` does for a calendar
         * and for its reason: a listing taken after the token is complete for
         * everything the token stands for. Once more for a token stored before
         * this, whatever the answer to it: no later answer names those cards.
         */
        log.warn(
          (unread.length > 0
            ? `[carddav] a sync-collection answer named ${unread.length} card(s) without their data, so `
            : '[carddav] this sync token was stored by a version that passed over cards named without their data, so ') +
            `this pass lists the address book whole with addressbook-query (RFC 6352 §8.6), and keeps the ` +
            `${parsed.removed.length} removal(s) the server reported and its sync token.`,
        );
        return { ...parsed, ...(await this.addressbookQueryAll(collectionPath)) };
      }
      log.warn(
        `[carddav] address book ${inTheLog(collectionPath)}: a sync-collection read that sent no sync token came back with ` +
          `no cards and no removals. That is a claim the whole address book is empty, which ` +
          `this does not take on trust — falling back to an addressbook-query listing.`,
      );
    }

    // Some CardDAV address books — observed on a freshly-provisioned Nextcloud account
    // outside the primary admin user — reject {DAV:}sync-collection entirely (e.g.
    // Sabre\DAV\Exception\ReportNotSupported), even though the identical sync-collection
    // REPORT works fine against a CalDAV calendar on the same account. Fall back to a full
    // addressbook-query listing (RFC 6352 §8.6, universally supported) instead of failing
    // the whole domain. This class-level fallback is what this method's own docstring
    // already promised ("falls back to CTag if sync-token not supported") but never
    // actually implemented. No incremental cursor from this path (every pass re-lists
    // everything), but correctness still holds: ADR-0020 treats cursors as
    // non-authoritative — a lost/absent cursor just forces a full, still-idempotent
    // re-scan via the ledger's natural-key fast-path.
    const { objects, unread } = await this.addressbookQueryAll(collectionPath);
    // No removal reports from this path, and `[]` here says exactly that.
    // addressbook-query answers "everything that matches", so a deleted card is
    // simply not in the response — the absence-counting path, not this one. A
    // collection on this fallback therefore never produces a REPORTED deletion,
    // which is the honest answer: the server never told us anything was gone.
    return { objects, unread, syncToken: undefined, ctag: undefined, removed: [] };
  }

  /**
   * Full listing fallback for CardDAV servers/collections that reject sync-collection.
   * RFC 6352 §8.6 addressbook-query, with the filter §10.3 requires.
   *
   * This docstring used to say "with an empty (match-all) filter" and the body
   * carried no filter element at all — which is how the owner's Google
   * connection card came to read *"Contacts — not measured: addressbook-query
   * REPORT failed with status 400: Request contains an invalid argument."*
   * §10.3's content model is `(..., filter, limit?)`: no question mark. See
   * `carddavMatchAllFilter` for why the fix is not literally an empty filter.
   */
  private async addressbookQueryAll(
    collectionPath: string,
  ): Promise<{ objects: CardDAVContactObject[]; unread: string[] }> {
    const query = `<?xml version="1.0" encoding="utf-8"?>
      <A:addressbook-query xmlns:D="DAV:" xmlns:A="urn:ietf:params:xml:ns:carddav">
        <D:prop>
          <D:getetag/>
          <A:address-data/>
        </D:prop>
        ${carddavMatchAllFilter('A')}
      </A:addressbook-query>`;

    const response = await this.send({
      method: 'REPORT',
      url: this.resolveHref(collectionPath),
      body: query,
      headers: {
        'Content-Type': 'application/xml',
        Depth: '1',
        Authorization: await this.authorizationHeader(),
      },
    });

    if (response.status !== 207) {
      throw new RemoteRefusal(
        `addressbook-query REPORT failed with status ${response.status}: ${davRefusalBody(response.body)}`,
        davRefusalParts(response),
      );
    }

    const { objects, unread } = this.parseSyncCollectionResponse(response.body);
    return { objects, unread: this.cardsAmong(unread, collectionPath) };
  }

  /** These hrefs, without the address book's own, which a server may list among its members. */
  private cardsAmong(hrefs: readonly string[], collectionPath: string): string[] {
    const itself = withoutTrailing(davPathOf(collectionPath), '/');
    return hrefs.filter((href) => withoutTrailing(davPathOf(href), '/') !== itself);
  }

  /**
   * Build the sync-collection REPORT XML.
   */
  /**
   * AN EMPTY `address-data`, AND IT HAS TO STAY EMPTY.
   *
   * Empty asks for the WHOLE card, which is the only thing this connector can
   * use: `carddav-target-writer` PUTs `raw.vcard` back verbatim, so whatever a
   * card is missing here is missing on the target afterwards.
   *
   * Until 2026-09-22 a `ctag` cursor put a SECOND `address-data` inside this
   * one, carrying `<prop>FN</prop><prop>UID</prop>` — a request for a name and
   * an identifier and nothing else. The variable holding it was called
   * `vcardVersionElement`, which is what hid it for as long as it lasted: the
   * name says it declares a version, the value restricts the properties.
   *
   * WHY NOBODY SAW IT. A first sync has no cursor, so it took the empty branch
   * and every card arrived whole — every migration looked right, because the
   * one that matters to a customer is the first one. The restriction could
   * only appear on a LATER pass, over contacts already on the target, and
   * there a card cut down to FN and UID does not read as an incomplete answer.
   * It overwrites a complete one. Mail addresses, phone numbers, postal
   * addresses, photos — gone, on a sync that reported success.
   *
   * The nesting was also not valid CardDAV, so a server was free to ignore it,
   * and the ones this was ever run against evidently did. That is not a reason
   * to keep sending it: the request asked for something this code cannot use,
   * and the next server would have been within its rights to answer.
   */
  private buildSyncCollectionReport(collectionPath: string, syncToken?: string): string {
    // Nextcloud requires sync-token element even for full syncs
    // Use empty element for full sync, actual token for incremental sync
    const syncTokenElement = syncToken
      ? `<D:sync-token>${this.escapeXml(syncToken)}</D:sync-token>`
      : '<D:sync-token/>';

    return `<?xml version="1.0" encoding="utf-8"?>
      <D:sync-collection xmlns:D="DAV:" xmlns:A="urn:ietf:params:xml:ns:carddav">
        <D:prop>
          <D:resourcetype/>
          <!-- Per-object ETag: the shadow-sync change signal. Without asking
               for it here the response carries none and every card looks
               unchanged forever. -->
          <D:getetag/>
          <A:address-data/>
        </D:prop>
        ${syncTokenElement}
      </D:sync-collection>`;
  }

  /**
   * Extract a property's href value from a multistatus response body, tolerating any XML
   * namespace prefix the server chooses to echo back (a server is never required to preserve the
   * client's chosen prefix), and the href nested inside a <?:href> child element -- confirmed live
   * against Nextcloud/sabre-dav for the sibling calendar-home-set property, same server stack.
   */
  private static extractHrefProperty(body: string, elementName: string): string | null {
    // `<p:name[^>]*>([\s\S]*?)<\/p:name>`, case aside, read a tag at a time, in time linear in the
    // body's length (`elementsIn`, workplan 0163): the pattern was quadratic on a body that opens
    // the element many times and never closes it, and the server is whatever host a person named.
    const outerContent = elementsIn(
      body,
      (tag) => namesPrefixedElement(tag, elementName),
      (tag) => tag.startsWith('/') && namesPrefixedElement(tag.slice(1), elementName, true),
      true,
    )[0]?.text;
    if (outerContent === undefined) return null;
    const hrefMatch = outerContent.match(/<[\w-]+:href[^<>]*>([^<]+)<\/[\w-]+:href>/i);
    const value = (hrefMatch?.[1] ?? outerContent).trim();
    return value || null;
  }

  /**
   * Resolve the current-user-principal at a given URL (needed because a well-known-redirect
   * target commonly resolves to the DAV root, not a principal resource -- see
   * discoverAddressBookHomeSet's well-known branch for why this matters).
   */
  private async discoverPrincipalUrl(url: string): Promise<string | null> {
    const propfind = `<?xml version="1.0" encoding="utf-8"?>
      <D:propfind xmlns:D="DAV:">
        <D:prop>
          <D:current-user-principal/>
        </D:prop>
      </D:propfind>`;

    const response = await this.send({
      method: 'PROPFIND',
      url,
      body: propfind,
      headers: {
        'Content-Type': 'application/xml',
        Depth: '0',
        Authorization: await this.authorizationHeader(),
      },
    });

    if (response.status !== 207) return null;
    const href = CarddavSource.extractHrefProperty(response.body, 'current-user-principal');
    return href ? this.resolveHref(href) : null;
  }

  /**
   * Parse address book home set from PROPFIND response.
   */
  private parseAddressBookHomeSetResponse(body: string): string | null {
    const value = CarddavSource.extractHrefProperty(body, 'addressbook-home-set');
    return value ? this.normalizePath(value) : null;
  }

  /**
   * Parse address book collections from PROPFIND response.
   */
  private parseCollectionsResponse(body: string, homeSet: string): ContactFolder[] {
    const folders: ContactFolder[] = [];
    
    // Find all response elements - namespace-agnostic
    // Each response, a tag at a time (`davElement`): a pattern `<p:response[^>]*>…`
    // read a body that opens an element and never closes it in time quadratic in it.
    for (const responseContent of textsOf(body, davElement('response', LETTERS_PREFIX))) {
      if (!responseContent) continue;
      
      // Extract href - namespace-agnostic
      const hrefMatch = responseContent.match(/<[A-Za-z]+:href>([^<]+)<\/[A-Za-z]+:href>/i);
      if (!hrefMatch || !hrefMatch[1]) continue;
      
      const path = this.normalizePath(hrefMatch[1].trim());
      
      // Skip if this is the home set itself
      // Paths, not strings: iCloud answers the home set with a host and the
      // hrefs beside it without one (0115 T1), and comparing those as strings
      // offers the home set itself as an address book to migrate.
      if (davPathOf(path) === davPathOf(homeSet)) continue;

      // Extract display name - namespace-agnostic
      const displayNameMatch = firstMatchOf(responseContent, davElement('displayname', LETTERS_PREFIX), 'text');
      const displayName = displayNameMatch && displayNameMatch[1] ? displayNameMatch[1].trim() : undefined;

      // Extract description - namespace-agnostic
      const descriptionMatch = firstMatchOf(responseContent, davElement('addressbook-description', LETTERS_PREFIX), 'text');
      const description = descriptionMatch && descriptionMatch[1] ? this.decodeXmlEntities(descriptionMatch[1].trim()) : undefined;

      // An address book's COLOUR is deliberately not read. It is presentation,
      // not content: nothing in the scope manifest promises it and no target
      // field receives it. The parse used to happen and the result was dropped,
      // which costs a regex per collection and — worse — reads as though the
      // colour were carried across.

      // Skip Nextcloud internal address books. MUST check the stable path segment, not the
      // human-readable displayname -- confirmed live against Nextcloud 34: the internal
      // "z-server-generated--system" collection (path segment, matches the pattern below) has
      // displayname "Accounts", and "z-app-generated--contactsinteraction--recent" has
      // displayname "Recently contacted" -- neither matches any pattern, so checking
      // `displayName || extractNameFromPath(path)` (displayName wins whenever present) let both
      // leak through as syncable collections; every account on the Nextcloud instance showed up
      // as a "contact" to migrate.
      if (this.isInternalCollection(this.extractNameFromPath(path))) continue;

      const name = displayName || this.extractNameFromPath(path);
      folders.push({
        path,
        name,
        description,
      });
    }

    return folders;
  }

  /**
   * Parse sync-collection REPORT response.
   */
  private parseSyncCollectionResponse(body: string): {
    objects: CardDAVContactObject[];
    syncToken?: string;
    ctag?: string;
    /** Hrefs the server reported as gone (RFC 6578). See `dav-removals.ts`. */
    removed: string[];
    /** Hrefs of members named WITHOUT their data: there, and not read. */
    unread: string[];
  } {
    const objects: CardDAVContactObject[] = [];
    const unread: string[] = [];
    let syncToken: string | undefined;
    let ctag: string | undefined;

    // Extract sync-token if present - namespace-agnostic
    const syncTokenMatch = firstMatchOf(body, davElement('sync-token', LETTERS_PREFIX), 'non-empty text');
    if (syncTokenMatch && syncTokenMatch[1]) {
      syncToken = syncTokenMatch[1].trim();
    }

    // Extract CTag from ETag if present - namespace-agnostic
    const ctagMatch = firstMatchOf(body, davElement('getetag', LETTERS_PREFIX), 'non-empty text');
    if (ctagMatch && ctagMatch[1]) {
      ctag = ctagMatch[1].trim();
    }

    // Find all response elements - namespace-agnostic
    // Each response, a tag at a time (`davElement`): a pattern `<p:response[^>]*>…`
    // read a body that opens an element and never closes it in time quadratic in it.
    for (const responseContent of textsOf(body, davElement('response', LETTERS_PREFIX))) {
      if (!responseContent) continue;
      
      // Extract href - namespace-agnostic
      const hrefMatch = responseContent.match(/<[A-Za-z]+:href>([^<]+)<\/[A-Za-z]+:href>/i);
      if (!hrefMatch || !hrefMatch[1]) continue;
      
      const href = hrefMatch[1].trim();

      // Extract vCard data - namespace-agnostic
      const vcardMatch = firstMatchOf(responseContent, davElement('address-data', LETTERS_PREFIX), 'element');
      if (vcardMatch && vcardMatch[1]) {
        const vcardData = this.decodeXmlEntities(vcardMatch[1].trim());
        // This card's OWN etag, scoped to its <response> — not the
        // collection-level scrape above, which takes whichever getetag comes
        // first in the body and would give every card the same value.
        const etagMatch = firstMatchOf(responseContent, davElement('getetag', LETTERS_PREFIX), 'non-empty text');
        const etag = etagMatch?.[1]?.trim();
        objects.push({
          href,
          vcard: vcardData,
          syncToken,
          ...(etag ? { etag } : {}),
        });
        continue;
      }

      // No data. Its own status says what it is, as `CalDAVSource` reads one:
      // none, or a 2xx, is a member that is there. A 404 is a removal, reported
      // below, and anything else is about the whole answer.
      const own = responseLevelStatus(responseContent);
      if ((own === undefined || (own >= 200 && own < 300)) && !isCollectionResource(responseContent)) unread.push(href);
    }

    // RFC 6578 removal reports. Both sources have been issuing a
    // `sync-collection` REPORT and dropping these on the floor, which meant the
    // strongest deletion signal available anywhere in the product arrived on
    // every incremental pass and was discarded.
    return { objects, syncToken, ctag, removed: parseRemovedHrefs(body), unread };
  }

  /**
   * Parse a contact object and extract contact data.
   * IMPORTANT: UID is case-sensitive per RFC 6350 - do NOT normalize!
   * One that could not be read is put on `unreadable`, and answers null.
   */
  private parseContactObject(obj: CardDAVContactObject, unreadable: UnreadableItem[]): RawContact | null {
    try {
      // Extract UID from vCard data (case-sensitive!)
      const uid = this.extractUidFromVcard(obj.vcard);
      if (!uid) throw hasNoUid();

      // Extract FN (full name)
      const name = this.extractFN(obj.vcard);

      // Create the contact
      const contact: RawContact = {
        item: {
          uid, // Keep case-sensitive as-is per RFC 6350
          type: this.extractContactType(obj.vcard),
          name,
          givenName: this.extractGivenName(obj.vcard),
          familyName: this.extractFamilyName(obj.vcard),
          organization: this.extractOrganization(obj.vcard),
          phones: this.extractPhones(obj.vcard),
          emails: this.extractEmails(obj.vcard),
          addresses: this.extractAddresses(obj.vcard),
          urls: this.extractUrls(obj.vcard),
          note: this.extractNote(obj.vcard),
          birthday: this.extractBirthday(obj.vcard),
          categories: this.extractCategories(obj.vcard),
          // Carried through so the sync loop can tell a changed card from one
          // it has already copied. Absent when the server sent no getetag.
          ...(obj.etag ? { etag: obj.etag } : {}),
          sourcePath: obj.href,
          vcard: obj.vcard,
          version: this.extractVCardVersion(obj.vcard),
        },
        vcard: obj.vcard,
      };

      return contact;
    } catch (error) {
      unreadable.push({ ref: obj.href, name: this.extractFN(obj.vcard), error });
      return null;
    }
  }

  /**
   * Extract UID from vCard data.
   * **Case-sensitive** per RFC 6350 - returns exact value without normalization.
   */
  extractUidFromVcard(vcard: string): string | null {
    // Match UID property in vCard (case-insensitive property name, but preserve UID value case)
    // vCard 4.0: UID:urn:uuid:...
    // vCard 3.0: UID:urn:uuid:...
    const uidMatch = vcard.match(/^UID[:\s]([^\r\n]+)/im);
    if (!uidMatch || !uidMatch[1]) {
      return null;
    }
    // Return UID exactly as-is - case-sensitive per RFC 6350!
    return uidMatch[1].trim();
  }

  /**
   * Extract FN (full name) from vCard data.
   */
  private extractFN(vcard: string): string {
    const match = vcard.match(/^FN[:\s]([^\r\n]+)/im);
    return match && match[1] ? this.unfoldAndDecode(match[1].trim()) : 'Unknown';
  }

  /**
   * Extract given name from vCard data.
   */
  private extractGivenName(vcard: string): string | undefined {
    const match = vcard.match(/^N[:\s]([^\r\n]+)/im);
    if (match && match[1]) {
      const parts = match[1].split(';');
      if (parts.length >= 2 && parts[1]) {
        return this.unfoldAndDecode(parts[1].trim());
      }
    }
    return undefined;
  }

  /**
   * Extract family name from vCard data.
   */
  private extractFamilyName(vcard: string): string | undefined {
    const match = vcard.match(/^N[:\s]([^\r\n]+)/im);
    if (match && match[1]) {
      const parts = match[1].split(';');
      if (parts.length >= 1 && parts[0]) {
        return this.unfoldAndDecode(parts[0].trim());
      }
    }
    return undefined;
  }

  /**
   * Extract organization from vCard data.
   */
  private extractOrganization(vcard: string): { name: string; title?: string } | undefined {
    const orgMatch = vcard.match(/^ORG[:\s]([^;\r\n]+)/im);
    if (orgMatch && orgMatch[1]) {
      const orgParts = orgMatch[1].split(';');
      const name = orgParts[0]?.trim() ? this.unfoldAndDecode(orgParts[0].trim()) : '';
      
      // Try to extract title from TITLE property
      const titleMatch = vcard.match(/^TITLE[:\s]([^\r\n]+)/im);
      const title = titleMatch && titleMatch[1] ? this.unfoldAndDecode(titleMatch[1].trim()) : undefined;
      
      return { name, title };
    }
    return undefined;
  }

  /**
   * Extract phone numbers from vCard data.
   */
  private extractPhones(vcard: string): Array<{ value: string; type: 'home' | 'work' | 'mobile' | 'other'; label?: string }> {
    const phones: Array<{ value: string; type: 'home' | 'work' | 'mobile' | 'other'; label?: string }> = [];
    
    const phoneRegex = /^TEL(;[^:]*:[^\r\n]+|[:\s][^\r\n]+)/gim;
    let match: RegExpExecArray | null;
    
    while ((match = phoneRegex.exec(vcard)) !== null) {
      const fullLine = match[0];
      const valueMatch = fullLine.match(/[:\s]([^\r\n]+)/);
      
      if (valueMatch && valueMatch[1]) {
        const value = this.unfoldAndDecode(valueMatch[1].trim());
        
        // Extract type (HOME, WORK, MOBILE/CELL, etc.)
        let type: 'home' | 'work' | 'mobile' | 'other' = 'other';
        if (/;HOME/i.test(fullLine)) type = 'home';
        else if (/;WORK/i.test(fullLine)) type = 'work';
        else if (/;MOBILE/i.test(fullLine) || /;CELL/i.test(fullLine)) type = 'mobile';
        
        phones.push({ value, type });
      }
    }
    
    return phones;
  }

  /**
   * Extract email addresses from vCard data.
   */
  private extractEmails(vcard: string): Array<{ value: string; type: 'home' | 'work' | 'other'; label?: string }> {
    const emails: Array<{ value: string; type: 'home' | 'work' | 'other'; label?: string }> = [];
    
    const emailRegex = /^EMAIL(;[^:]*:[^\r\n]+|[:\s][^\r\n]+)/gim;
    let match: RegExpExecArray | null;
    
    while ((match = emailRegex.exec(vcard)) !== null) {
      const fullLine = match[0];
      const valueMatch = fullLine.match(/[:\s]([^\r\n]+)/);
      
      if (valueMatch && valueMatch[1]) {
        const value = this.unfoldAndDecode(valueMatch[1].trim());
        
        // Extract type (HOME, WORK, OTHER)
        let type: 'home' | 'work' | 'other' = 'other';
        if (/;HOME/i.test(fullLine)) type = 'home';
        else if (/;WORK/i.test(fullLine)) type = 'work';
        
        emails.push({ value, type });
      }
    }
    
    return emails;
  }

  /**
   * Extract addresses from vCard data.
   */
  private extractAddresses(vcard: string): Array<{ type: 'home' | 'work' | 'other'; street?: string; city?: string; region?: string; postalCode?: string; country?: string }> {
    const addresses: Array<{ type: 'home' | 'work' | 'other'; street?: string; city?: string; region?: string; postalCode?: string; country?: string }> = [];
    
    const addressRegex = /^ADR(;[^:]*:[^\r\n]+|[:\s][^\r\n]+)/gim;
    let match: RegExpExecArray | null;
    
    while ((match = addressRegex.exec(vcard)) !== null) {
      const fullLine = match[0];
      
      // Extract type
      let type: 'home' | 'work' | 'other' = 'other';
      if (/;HOME/i.test(fullLine)) type = 'home';
      else if (/;WORK/i.test(fullLine)) type = 'work';
      
      // ADR format: ADR;TYPE=work:;;street;city;region;postal;country
      // The regex needs 7 capture groups: prefix, type, street, city, region, postal, country
      const adrMatch = fullLine.match(/[:\s]([^;]*);([^;]*);([^;]*);([^;]*);([^;]*);([^;]*);([^;\r\n]*)/);
      if (adrMatch && adrMatch[3] && adrMatch[4] && adrMatch[5] && adrMatch[6] && adrMatch[7]) {
        addresses.push({
          type,
          street: this.unfoldAndDecode(adrMatch[3].trim()) || undefined,
          city: this.unfoldAndDecode(adrMatch[4].trim()) || undefined,
          region: this.unfoldAndDecode(adrMatch[5].trim()) || undefined,
          postalCode: this.unfoldAndDecode(adrMatch[6].trim()) || undefined,
          country: this.unfoldAndDecode(adrMatch[7].trim()) || undefined,
        });
      }
    }
    
    return addresses;
  }

  /**
   * Extract URLs from vCard data.
   */
  private extractUrls(vcard: string): Array<{ value: string; type: 'home' | 'work' | 'profile' | 'other'; label?: string }> {
    const urls: Array<{ value: string; type: 'home' | 'work' | 'profile' | 'other'; label?: string }> = [];
    
    const urlRegex = /^URL[:\s]([^\r\n]+)/gim;
    let match: RegExpExecArray | null;
    
    while ((match = urlRegex.exec(vcard)) !== null) {
      const value = match[1] ? this.unfoldAndDecode(match[1].trim()) : '';
      if (value) {
        urls.push({ value, type: 'other' });
      }
    }
    
    return urls;
  }

  /**
   * Extract note from vCard data.
   */
  private extractNote(vcard: string): string | undefined {
    const match = vcard.match(/^NOTE[:\s]([^\r\n]+)/im);
    return match && match[1] ? this.unfoldAndDecode(match[1].trim()) : undefined;
  }

  /**
   * Extract birthday from vCard data.
   */
  private extractBirthday(vcard: string): string | undefined {
    const match = vcard.match(/^BDAY[:\s]([^\r\n]+)/im);
    return match && match[1] ? match[1].trim() : undefined;
  }

  /**
   * Extract categories from vCard data.
   */
  private extractCategories(vcard: string): string[] | undefined {
    const match = vcard.match(/^CATEGORIES[:\s]([^\r\n]+)/im);
    if (match && match[1]) {
      return match[1].split(',').map(c => this.unfoldAndDecode(c.trim()));
    }
    return undefined;
  }

  /**
   * Extract vCard version.
   */
  private extractVCardVersion(vcard: string): '3.0' | '4.0' {
    // Extract VERSION from vCard data
    const versionMatch = vcard.match(/^VERSION[:\s](\d+\.\d+)/im);
    if (versionMatch && versionMatch[1]) {
      const version = versionMatch[1];
      // Normalize to either 3.0 or 4.0
      if (version.startsWith('3')) return '3.0';
      if (version.startsWith('4')) return '4.0';
    }
    return '4.0'; // Default to vCard 4.0
  }

  /**
   * Extract contact type from vCard data.
   */
  private extractContactType(vcard: string): 'person' | 'organization' | 'group' {
    // Check for KIND property (vCard 4.0)
    const kindMatch = vcard.match(/^KIND[:\s]([^\r\n]+)/im);
    if (kindMatch && kindMatch[1]) {
      const kind = kindMatch[1].trim().toLowerCase();
      if (kind === 'org' || kind === 'organization') return 'organization';
      if (kind === 'group') return 'group';
    }
    
    // Default to person if not specified
    return 'person';
  }

  /**
   * Unfold vCard lines and decode special characters.
   * vCard lines can be folded with leading whitespace (RFC 6350 Section 3.1).
   */
  private unfoldAndDecode(str: string): string {
    // First unfold any folded lines
    const unfolded = str.replace(/\r?\n\s+/g, '');
    // Then decode vCard special characters
    return unfolded
      .replace(/\\n/gi, '\n')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\');
  }

  /**
   * Decode XML entities.
   *
   * MUST include numeric character references (&#13; / &#x0D;), not just the five named
   * entities — SabreDAV (Nextcloud's CardDAV backend) serializes control characters like the
   * vCard CRLF line terminator's \r as &#13; inside <address-data> text content (valid XML;
   * a literal \r byte in text content SHOULD be escaped). Without decoding it back, the raw
   * string "&#13;" ends up embedded in the vCard — corrupting the extracted UID (and every
   * PUT filename built from it: SabreDAV then rejects the resulting resource as "not a valid
   * vCard" with 415 Unsupported Media Type, since the payload contains that literal text
   * instead of a real line break). Decode numeric refs before the named entities so a
   * (hypothetical) literal "&amp;#13;" in real content isn't double-decoded into a CR.
   */
  private decodeXmlEntities(str: string): string {
    return str
      .replace(/&#x([0-9A-Fa-f]+);/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec: string) => String.fromCharCode(parseInt(dec, 10)))
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&apos;/gi, "'");
  }

  /**
   * Escape XML special characters.
   */
  private escapeXml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /**
   * Encode sync token for cursor storage.
   */
  private encodeSyncToken(token: string): string {
    return `${TOKEN}${token}`;
  }

  /**
   * Encode CTag for cursor storage.
   */
  private encodeCTag(ctag: string, collectionPath: string): string {
    return `ctag:${collectionPath}:${ctag}`;
  }

  /**
   * Decode sync token from cursor.
   */
  private decodeSyncToken(cursor: SyncCursor): CardDAVSyncToken {
    const value = cursor.value;
    
    for (const prefix of [TOKEN, TOKEN_FROM_BEFORE]) {
      if (value.startsWith(prefix)) return { token: value.slice(prefix.length), isSyncToken: true, collectionPath: '' };
    }

    if (value.startsWith('ctag:')) {
      const parts = value.slice('ctag:'.length).split(':');
      if (parts.length >= 2) {
        const collectionPath = parts[0];
        const token = parts.slice(1).join(':');
        if (!collectionPath) {
          throw new Error(`Invalid cursor format: ${value}`);
        }
        return {
          token,
          isSyncToken: false,
          collectionPath,
        };
      }
    }

    throw new Error(`Invalid cursor format: ${value}`);
  }

  /**
   * Get authorization header value.
   * Password is read from environment variable.
   */

  /**
   * The one place every request leaves through (workplan 0050): when the
   * mapping carries a limiter, take a rate+concurrency slot first and release
   * it after — the caps an owner configured, enforced. Without one this is
   * exactly `httpClient.request`.
   *
   * A RATE LIMIT IS WAITED OUT ONCE (workplan 0143 T10): a 429 or 503, or
   * Google's 403 rate limit, for what `Retry-After` asks or else a second,
   * holding no slot while it waits. The rule and its limits are
   * `rate-limit-once.ts`'s. Every request here is a read, so asking again
   * cannot do anything twice.
   */
  private async send(options: import('./dav-http.types.ts').HttpRequestOptions): Promise<import('./dav-http.types.ts').HttpResponse> {
    const first = await this.sendOnce(options);
    if (!asksToSlowDown(first.status, first.body)) return first;
    const waitMs = rateLimitWaitMs(first.headers['retry-after'] ?? first.headers['Retry-After']);
    if (waitMs === undefined) return first;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    return this.sendOnce(options);
  }

  /** One request, with the limiter's slot held for it alone. */
  private async sendOnce(options: import('./dav-http.types.ts').HttpRequestOptions): Promise<import('./dav-http.types.ts').HttpResponse> {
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

  private async authorizationHeader(): Promise<string> {
    // Bearer first (workplan 0045): a configured token provider mints per
    // request — cached until expiry, so this is cheap — which is what keeps a
    // pass alive past Google's one-hour token lifetime. Basic stays exactly as
    // it was for every server that takes a password.
    if (this.config.tokenProvider) {
      return `Bearer ${(await this.config.tokenProvider.getToken()).accessToken}`;
    }
    const password = this.config.password ?? (this.config.passwordEnv ? process.env[this.config.passwordEnv] : undefined);
    if (!password) {
      throw new Error(`No password configured (set config.password or config.passwordEnv)`);
    }
    const credentials = Buffer.from(`${this.config.username}:${password}`).toString('base64');
    return `Basic ${credentials}`;
  }

  /**
   * Build URL from path.
   * Used for config-derived paths (e.g., .well-known/carddav).
   * Rule B: APPEND the path to the base, preserving any subpath prefix.
   * For CardDAV collections, always add trailing slash (RFC 4918).
   */
  private buildUrl(path: string): string {
    // Handle empty path case
    if (path === '') {
      return this.config.url.replace(/\/$/, '');
    }
    
    const baseUrl = this.config.url.endsWith('/') 
      ? this.config.url.slice(0, -1)
      : this.config.url;
    
    // Remove leading slash from relative path to avoid double slash
    const normalizedPath = path.startsWith('/') ? path.slice(1) : path;
    
    // Remove trailing slash from path for now - we'll add it back for collections
    const pathWithoutTrailingSlash = normalizedPath.replace(/\/$/, '');
    
    const result = baseUrl + '/' + pathWithoutTrailingSlash;
    
    // For CardDAV collections (non-.well-known paths), add trailing slash
    // .well-known paths should NOT have trailing slash
    if (!pathWithoutTrailingSlash.includes('.well-known')) {
      return result + '/';
    }
    
    return result;
  }

  /**
   * Resolve a server-returned href against the base URL's origin.
   * Used for hrefs returned by the server in PROPFIND multistatus responses.
   * Rule A: REPLACE the base path with the server-returned path.
   */
  private resolveHref(href: string): string {
    // If href is already a full URL, return it as-is
    if (href.startsWith('http://') || href.startsWith('https://')) {
      return href;
    }
    
    const origin = new URL(this.config.url).origin;
    // Normalize href to ensure it starts with /
    const normalizedHref = href.startsWith('/') ? href : '/' + href;
    return new URL(normalizedHref, origin).toString();
  }

  /**
   * Normalize path to ensure consistent format.
   */
  private normalizePath(hrefOrUrl: string): string {
    // 0115 T1: an absolute URL keeps its host. See `normalizeDavHref` for the
    // iCloud partition host this used to turn into a path that cannot exist.
    return normalizeDavHref(hrefOrUrl);
  }

  /**
   * Extract name from path.
   */
  private extractNameFromPath(path: string): string {
    const parts = path.split('/').filter(p => p.length > 0);
    return parts[parts.length - 1] || 'Address Book';
  }

  /**
   * Check if a collection name indicates it's an internal Nextcloud collection.
   * These are auto-created by Nextcloud and should be filtered out.
   */
  private isInternalCollection(name: string): boolean {
    // Nextcloud internal address book collections
    const internalPatterns = [
      /^z-server-generated--system$/,
      /^z-app-generated--contactsinteraction--recent$/,
      /^contact_birthdays$/,
    ];
    return internalPatterns.some(pattern => pattern.test(name));
  }

  /**
   * Build collection path from folder info.
   */
  private buildCollectionPath(folder: ContactFolder, homeSet: string): string {
    // Use the folder path if available, otherwise construct from home set
    if (folder.path) {
      return this.normalizePath(folder.path);
    }
    return this.normalizePath(`${homeSet}${folder.name}/`);
  }
}

/**
 * Create a default HTTP client using Node.js fetch.
 */
function createDefaultHttpClient(): HttpClient {
  return {
    async request(options: HttpRequestOptions): Promise<HttpResponse> {
      // A BODY THIS CLIENT CANNOT SEND IS A REFUSAL, NOT A SILENCE.
      //
      // This read `typeof body === 'string' ? body : undefined`, which turns
      // any other body into a request that goes out EMPTY — a PUT that blanks
      // a resource and answers 204, with nothing anywhere saying why. Nothing
      // hands this client bytes today; the point is that the day something
      // does, it says so. (Streams belong to the WebDAV client, which carries
      // files; see `HttpRequestOptions.body`.)
      if (!isSendableAsText(options.body)) {
        throw new Error(
          `this DAV client sends XML and was handed a ${
            options.body instanceof ReadableStream ? 'stream' : 'binary'
          } body for ${options.method} ${options.url} — refusing rather than sending the ` +
            'request without it, which would empty the resource and report success',
        );
      }
      const response = await tenantFetch(options.url, {
        method: options.method,
        headers: options.headers,
        body: options.body,
      });

      const body = await response.text();
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key] = value;
      });

      return {
        status: response.status,
        body,
        headers,
      };
    },
  };
}
