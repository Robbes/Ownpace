// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Graph Contacts Source Connector Implementation
 * 
 * Implements ContactSource interface for Microsoft Graph Contacts synchronization.
 * Uses Microsoft Graph API v1.0 with delta query for incremental synchronization.
 * 
 * Features:
 * - Contact folder enumeration: the default folder ({scope}/contacts) first, then {scope}/contactFolders
 * - Delta query for incremental contact synchronization
 * - vCard 4.0 format generation from Graph contacts
 * - The photo, read per card when it is written (`fetch`), as a vCard 4.0 `data:` URI
 * - UID mapping (Graph id used as fallback when vCard UID is absent)
 * - Multi-value field support (emails, phones, addresses)
 * - Rate limiting and throttling support
 * 
 * UID Mapping Note:
 * When a contact's vCard does not contain a UID property, the Graph contact's
 * `id` field is used as the UID. This ensures each contact has a unique identifier
 * for idempotency tracking.
 */

import { graphFailure } from './graph-refusal.ts';
import type { ContactSource, ContactFolder, RawContact, SyncCursor, ContactPhone, ContactEmail, ContactAddress, ContactUrl, EmailType, UrlType, ContactPhoto, UnreadableItem } from '@openmig/shared';
import type { TokenProvider } from '@openmig/shared';
import type { GraphContactsSourceConfig, GraphContactFolder, GraphContact, GraphContactsDeltaCursor, VCardFieldMapping } from './graph-contacts-source.types.ts';
import type { HttpClient, HttpRequestOptions, HttpResponse } from './dav-http.types.ts';
import { graphScopePrefix } from './graph-scope.ts';
import { linkOnOrigin } from './graph-link.ts';
import { deltaFailure, fromTheBeginning, sinceTheLink } from './graph-delta.ts';
import { graphItemVersion } from './graph-item-version.ts';
import { rateLimitWaitMs } from './rate-limit-once.ts';
import type { ThrottleLimiter } from '@openmig/shared';
import { inTheLog, log, aboutThese } from '@openmig/shared';
import { textBodyOf } from '@openmig/shared';
import { flooredFetch } from '@openmig/shared/tls-floor';

/** The tick and the delegated scope this face needs — named in a refusal's way forward (0114 T6). */
const CONTACTS_FACE = { face: 'Contacts', scope: 'Contacts.Read' } as const;

/**
 * THE DEFAULT CONTACTS FOLDER, WHICH GRAPH LISTS NOWHERE (2026-09-06).
 *
 * `{scope}/contactFolders` answers the folders a person made BESIDE the
 * default one; the default itself — where nearly every account keeps nearly
 * every contact — is only reachable as `{scope}/contacts`. This connector
 * read the list alone since workplan 0008, so the first live Test of a
 * Microsoft 365 account measured "Contacts ✓ 0 address books · 0 cards" on
 * an account with contacts, and a migration would have carried none of them.
 * The default folder is listed first under this path, and its contacts are
 * read at `/contacts/delta`, where the others are read at
 * `/contactFolders/{id}/contacts/delta`.
 */
const DEFAULT_CONTACTS_PATH = '/contacts';

/**
 * Graph contacts source connector implementation.
 */
/**
 * More delta pages than any mailbox produces. A guard, not a limit: the loop
 * below re-requested page one forever until 2026-08-17, and an unbounded
 * request loop against a customer tenant should fail loudly, not quietly.
 */
const MAX_DELTA_PAGES = 10_000;

export class GraphContactsSource implements ContactSource {
  private readonly config: GraphContactsSourceConfig;
  private readonly tokenProvider: TokenProvider;
  private readonly httpClient: HttpClient;
  private readonly baseUrl: string;
  private readonly throttleLimiter?: ThrottleLimiter;
  /** `{baseUrl}/me` or `{baseUrl}/users/{address}` — see graph-scope.ts. */
  private readonly scope: string;
  private readonly provider: string;

  constructor(
    tokenProvider: TokenProvider,
    tenantId: string,
    options?: { baseUrl?: string; throttleLimiter?: ThrottleLimiter; mailbox?: string },
    deps?: { httpClient?: HttpClient },
  ) {
    this.tokenProvider = tokenProvider;
    this.config = {
      baseUrl: options?.baseUrl,
      tenantId,
    };
    this.baseUrl = options?.baseUrl?.replace(/\/$/, '') ?? 'https://graph.microsoft.com/v1.0';
    this.httpClient = deps?.httpClient ?? createDefaultHttpClient();
    // Application-permission scope, workplan 0027 T0; `/me` by default.
    this.scope = graphScopePrefix(this.baseUrl, options?.mailbox);
    this.throttleLimiter = options?.throttleLimiter;
    this.provider = this.extractProviderFromBaseUrl(this.baseUrl);
  }

  /**
   * Enumerate all contact folders.
   * Uses {scope}/contactFolders endpoint to list all contact folders.
   */
  async listFolders(): Promise<ReadonlyArray<ContactFolder>> {
    const folders: GraphContactFolder[] = [];
    let nextLink: string | undefined;

    // Paginate through all contact folders
    do {
      // Only on this connection's origin (RSK-01 F18, `graph-link.ts`).
      const url = linkOnOrigin(nextLink ?? `${this.scope}/contactFolders`, this.baseUrl, 'Listing contact folders');
      const response = await this.makeRequest({
        url,
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });

      if (response.status !== 200) {
        throw new Error(graphFailure('Failed to list contact folders', response, CONTACTS_FACE));
      }

      const data = JSON.parse(response.body) as { value: GraphContactFolder[]; '@odata.nextLink'?: string };
      folders.push(...data.value);
      nextLink = data['@odata.nextLink'];
    } while (nextLink);

    // The default folder first — see DEFAULT_CONTACTS_PATH — then the
    // additional ones, in ContactFolder format.
    const listed: ContactFolder[] = [
      {
        path: DEFAULT_CONTACTS_PATH,
        name: 'Contacts',
        description: undefined,
        supportedVersions: ['4.0'],
      },
      ...folders.map((folder): ContactFolder => ({
        path: `/contactFolders/${folder.id}`,
        name: folder.name,
        description: undefined,
        supportedVersions: ['4.0'], // We generate vCard 4.0
      })),
    ];
    return listed;
  }

  /**
   * The Graph collection a folder's contacts live in, and the sourcePath
   * prefix its items carry — `/contacts` for the default folder, otherwise
   * `/contactFolders/{id}/contacts`.
   */
  private collectionFor(folderPath: string): { url: string; sourcePrefix: string } {
    if (folderPath === DEFAULT_CONTACTS_PATH) {
      return { url: `${this.scope}/contacts`, sourcePrefix: DEFAULT_CONTACTS_PATH };
    }
    const folderId = this.extractFolderIdFromFolder({ path: folderPath, name: '' });
    return {
      url: `${this.scope}/contactFolders/${folderId}/contacts`,
      sourcePrefix: `/contactFolders/${folderId}/contacts`,
    };
  }

  /**
   * List contacts changed since cursor (or all if undefined).
   * Uses delta query for incremental synchronization.
   * Generates vCard 4.0 format from Graph contacts.
   *
   * A contact deleted at Microsoft comes back as its id and `@removed`, and is
   * reported in `removed` by the `sourcePath` its copy was recorded under.
   * Until 2026-12-23 `@removed` was not read here: that entry became a card
   * named *Unknown*, and the deletion was never reported.
   *
   * A stored link Graph refuses is dropped, and the folder read from its
   * beginning in this same call (`graph-delta.ts`).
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
    startedOver?: true;
  }> {
    // Parse cursor to get delta link
    let deltaLink: string | undefined;
    
    if (cursor) {
      try {
        const graphCursor = this.decodeCursor(cursor);
        deltaLink = graphCursor.deltaLink;
      } catch {
        // Invalid cursor, do full sync
        deltaLink = undefined;
      }
    }

    // Graph spells this `/delta`, not `/$delta` — the same endpoint
    // `graph-drive-source.ts` calls as `/drive/root/delta` in this repo.
    const whole = () => this.listFrom(`${this.collectionFor(folder.path).url}/delta`, folder);
    if (!cursor) return whole();
    const link = deltaLink;
    const since = link ? await sinceTheLink('contacts', () => this.listFrom(link, folder)) : undefined;
    // Undefined when Graph refused the cursor's link, or the cursor holds none.
    return since ?? { ...fromTheBeginning(await whole()), startedOver: true as const };
  }

  /** One reading of a folder, every page: from its beginning, or from the link the last one ended on. */
  private async listFrom(
    firstUrl: string,
    folder: ContactFolder,
  ): Promise<{
    items: ReadonlyArray<RawContact>;
    nextCursor: SyncCursor;
    unreadable?: number;
    unreadableItems?: ReadonlyArray<UnreadableItem>;
    removed?: ReadonlyArray<string>;
  }> {
    // Cards this listing found and could not turn into a card to migrate.
    let unreadable = 0;
    const unreadableItems: UnreadableItem[] = [];
    const collection = this.collectionFor(folder.path);

    const contacts: GraphContact[] = [];
    const removedIds = new Set<string>();
    let nextLink: string | undefined;
    let lastDeltaLink: string | undefined;
    let hops = 0;

    // Paginate through all contacts.
    //
    // FOLLOW `nextLink`. This used to request a `const url` computed once and
    // never read `nextLink` as an address — so against a real server, a folder
    // whose delta answers more than one page re-fetched PAGE ONE forever,
    // appending it to `contacts` every time until the process died. The unit
    // test could not catch it because the mock answers by call order rather
    // than by URL: it handed back page two for a repeat of the same request,
    // which no server does. `listFolders` above had it right all along.
    do {
      if (++hops > MAX_DELTA_PAGES) {
        throw new Error(
          `Contacts delta paging passed ${MAX_DELTA_PAGES} pages for "${folder.path}" — ` +
            'refusing to keep requesting.',
        );
      }
      const response = await this.makeRequest({
        // Only on this connection's origin, the stored cursor's link included
        // (RSK-01 F18, `graph-link.ts`).
        url: linkOnOrigin(nextLink ?? firstUrl, this.baseUrl, `Listing contacts in "${folder.path}"`),
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });

      if (response.status !== 200) {
        throw deltaFailure('Failed to list contacts', response, CONTACTS_FACE);
      }

      const data = JSON.parse(response.body) as { value: GraphContact[]; '@odata.nextLink'?: string; '@odata.deltaLink'?: string };
      // One contact can be in a reading more than once, so its last entry says
      // whether it is still there.
      for (const contact of data.value) {
        if (contact['@removed']) {
          if (contact.id) removedIds.add(contact.id);
          continue;
        }
        removedIds.delete(contact.id);
        contacts.push(contact);
      }
      lastDeltaLink = data['@odata.deltaLink'];
      nextLink = data['@odata.nextLink'];
    } while (nextLink);

    // Generate vCard 4.0 for each contact (metadata-only, no photo fetch)
    const items: RawContact[] = [];
    for (const contact of contacts) {
      if (removedIds.has(contact.id)) continue;
      try {
        // Map to vCard 4.0 without photo (photo fetched lazily via fetch() method)
        const vcard = this.mapToVCard4(contact);
        
        const item: RawContact = {
          item: {
            uid: this.extractUidFromVCard(vcard),
            type: 'person',
            name: contact.displayName || contact.givenName || 'Unknown',
            givenName: contact.givenName,
            familyName: contact.surname,
            nickname: contact.nickname,
            organization: contact.companyName ? {
              name: contact.companyName,
              title: contact.jobTitle,
              department: contact.department,
            } : undefined,
            phones: this.mapPhones(contact),
            emails: this.mapEmails(contact),
            addresses: this.mapAddresses(contact),
            urls: this.mapUrls(contact),
            note: contact.personalNotes,
            birthday: contact.birthday,
            // Photo is NOT fetched here - use fetch() method instead
            photo: undefined,
            categories: contact.categories,
            // The version an edit is detected by. Absent until 2026-09-23, so
            // a contact edited in Outlook after its first copy was never
            // copied again (`graphItemVersion`).
            ...graphItemVersion(contact),
            sourcePath: `${collection.sourcePrefix}/${contact.id}`,
            vcard,
            version: '4.0',
          },
          vcard,
        };

        items.push(item);
      } catch (error) {
        // COUNTED, NOT JUST LOGGED (2026-09-07). A `log.warn` and a `continue`
        // put this contact nowhere the owner looks: absent from the pass, from
        // the total they approve, and from both sides of the verification
        // gate, which then agree and report PASS. `unreadable` is how the
        // skip earns its silence — see `ports.ts`.
        unreadable += 1;
        unreadableItems.push({ ref: `${collection.sourcePrefix}/${contact.id}`, name: contact.displayName, error });
        log.warn(`Failed to process contact ${contact.id}:`, aboutThese(error, [contact.displayName]));
      }
    }

    // Create next cursor from delta link
    const nextCursor: SyncCursor = {
      value: this.encodeCursor({
        deltaLink: lastDeltaLink ?? '',
        folderPath: folder.path,
      }),
    };

    if (unreadable > 0) {
      log.warn(
        `Graph contacts: ${unreadable} card(s) in address book ${inTheLog(folder.path)} could not be read and were not listed`,
      );
    }

    // Omitted rather than sent as 0, so "none failed" and "this listing
    // cannot report" read differently downstream.
    return {
      items,
      nextCursor,
      ...(unreadable > 0 ? { unreadable } : {}),
      ...(unreadable > 0 ? { unreadableItems } : {}),
      ...(removedIds.size > 0
        ? { removed: [...removedIds].map((id) => `${collection.sourcePrefix}/${id}`) }
        : {}),
    };
  }

  /**
   * The contact's photo, added to the card the listing made (`ContactSource.fetch`).
   *
   * THREE DEFECTS, ONE SYMPTOM (owner's report, 2026-09-23: a contact that
   * reached Nextcloud "has the data, but not the photo"). Any one of them
   * alone would have lost every Microsoft contact's photo:
   *
   *  1. Nothing called this. The sync wrote the LISTED card, which leaves the
   *     photo out on purpose, and `fetch` was not on the port at all.
   *  2. Had it been called, it would have REPLACED that card. It mapped a
   *     contact made of nothing but its id, so the written card would have
   *     kept the photo and lost the name, numbers and addresses.
   *  3. The photo was read as TEXT. The default client decoded every response
   *     as UTF-8, which destroys a JPEG irreversibly (`HttpResponse.bodyBytes`
   *     measures it), and the decoded text was then used as if it were base64.
   *
   * And the line it would have written, `PHOTO;ENCODING=base64;TYPE=…`, is not
   * how a vCard 4.0 carries an image. RFC 6350 §6.2.4 makes it a `data:` URI,
   * and it is the only form Nextcloud's photo reader accepts in a 4.0 card
   * (`PhotoCache::getPhotoFromVObject`: a URI-typed PHOTO must be `data:`).
   *
   * So: the listed card, untouched, plus one `PHOTO:data:…` line, from the
   * photo's bytes. No photo (Graph answers 404) is the common case and returns
   * the listed card as it came. Any other refusal throws, so the card fails
   * and is tried again rather than being written without its face.
   */
  async fetch(listed: RawContact): Promise<RawContact> {
    const sourcePath = listed.item.sourcePath;
    if (!sourcePath) {
      throw new Error('Contact missing sourcePath: its photo cannot be read');
    }

    // Either shape: `/contactFolders/{folderId}/contacts/{id}` for a folder
    // a person made, `/contacts/{id}` for the default folder.
    const inFolder = sourcePath.match(/^\/contactFolders\/([^/]+)\/contacts\/([^/]+)$/);
    const inDefault = sourcePath.match(/^\/contacts\/([^/]+)$/);
    if (!inFolder && !inDefault) {
      throw new Error(`Invalid sourcePath format: ${sourcePath}`);
    }

    const collection = this.collectionFor(inFolder ? `/contactFolders/${inFolder[1]!}` : DEFAULT_CONTACTS_PATH);
    const contactId = inFolder ? inFolder[2]! : inDefault![1]!;

    const photo = await this.readPhoto(collection.url, contactId);
    if (!photo) return listed;

    const vcard = withPhoto(listed.vcard, photo);
    return { item: { ...listed.item, photo, vcard }, vcard };
  }

  // Private helper methods

  /**
   * Make an authenticated HTTP request to Graph API.
   */
  private async makeRequest(options: HttpRequestOptions): Promise<HttpResponse> {
    const token = await this.tokenProvider.getToken();

    // If throttling is enabled, use the throttle limiter
    if (this.throttleLimiter) {
      return this.throttleLimiter.executeWithThrottling(
        this.config.tenantId,
        this.provider,
        async () => {
          const response = await this.httpClient.request({
            ...options,
            headers: {
              'Authorization': `Bearer ${token.accessToken}`,
              ...options.headers,
            },
          });
          
          // Check for rate limited response
          if (response.status === 429 || response.status === 503) {
            const retryAfter = response.headers['retry-after'] as string | undefined;
            const waitTime = this.throttleLimiter!.handleRateLimited(response.status, retryAfter);
            return {
              status: response.status,
              headers: response.headers,
              body: response.body,
              _retryAfterMs: waitTime, // Internal property for tracking
            };
          }
          
          return response;
        }
      );
    }

    const send = () =>
      this.httpClient.request({
        ...options,
        headers: {
          'Authorization': `Bearer ${token.accessToken}`,
          ...options.headers,
        },
      });
    const response = await send();

    // Without a limiter, a 429 or a 503 is waited out ONCE and then handed
    // back for the caller to report: the rule the calendar, To Do and Google
    // sources keep (`rate-limit-once.ts`). It was waited out and asked again
    // with no end, a minute at a time without a Retry-After and at once on
    // `Retry-After: 0`, for as long as the pass ran (an outside, read-only
    // check of 2026-12-01 found the drive source's twin of it, RSK-01 F5).
    if (response.status === 429 || response.status === 503) {
      const waitMs = rateLimitWaitMs(response.headers['retry-after'] as string | undefined);
      if (waitMs === undefined) return response;
      await new Promise(resolve => setTimeout(resolve, waitMs));
      return send();
    }

    return response;
  }

  /**
   * Extract provider domain from base URL.
   */
  private extractProviderFromBaseUrl(baseUrl: string): string {
    try {
      const url = new URL(baseUrl);
      return url.hostname;
    } catch {
      return 'unknown';
    }
  }

  /**
   * Extract folder ID from folder path.
   */
  private extractFolderIdFromFolder(folder: ContactFolder): string {
    // Try to extract from path like /contactFolders/{id}
    const match = folder.path.match(/\/contactFolders\/([^/]+)/);
    if (match && match[1]) {
      return match[1];
    }
    // Fallback to folder name
    return folder.name || 'contacts';
  }

  /**
   * The contact's photo as bytes, or nothing when it has none.
   *
   * Read from `bodyBytes`, never from `body`: a photo decoded as UTF-8 text is
   * a different, broken photo, and nothing downstream could tell.
   */
  private async readPhoto(collectionUrl: string, contactId: string): Promise<ContactPhoto | undefined> {
    const response = await this.makeRequest({
      url: `${collectionUrl}/${contactId}/photo/$value`,
      method: 'GET',
      headers: { Accept: 'image/*' },
    });
    // A contact without a photo is Graph's 404, and it is the usual answer.
    if (response.status === 404) return undefined;
    if (response.status !== 200) {
      throw new Error(graphFailure('Failed to read a contact photo', response, CONTACTS_FACE));
    }
    const bytes = response.bodyBytes;
    if (!bytes) {
      throw new Error(
        'The HTTP client returned no bodyBytes for a contact photo, so its bytes cannot be read. ' +
          'Writing the card without it would lose the photo without saying so.',
      );
    }
    if (bytes.length === 0) return undefined;
    const mimeType = imageTypeOf(response.headers['content-type'], bytes);
    if (!mimeType) {
      // Not an image this can name. A wrong type is worse than none: the card
      // is written without the photo, and the log says so without a byte of it.
      log.warn('Graph contacts: a contact photo was not a recognised image type and was left out');
      return undefined;
    }
    return { data: Buffer.from(bytes).toString('base64'), mimeType };
  }

  /**
   * Map Graph contact to vCard 4.0 format.
   */
  private mapToVCard4(contact: GraphContact): string {
    const mapping = this.mapContactToVCardFields(contact);
    
    const lines: string[] = [];
    
    // vCard header
    lines.push('BEGIN:VCARD');
    lines.push('VERSION:4.0');
    
    // UID - use Graph id if vCard UID is absent (documented design choice)
    lines.push(`UID:${this.escapeVCardValue(mapping.uid)}`);
    
    // FN (Formatted Name) - required in vCard 4.0
    lines.push(`FN:${this.escapeVCardValue(mapping.fn)}`);
    
    // N (Name components)
    const n = mapping.n;
    lines.push(`N:${this.escapeVCardValue(n.family)};${this.escapeVCardValue(n.given)};${this.escapeVCardValue(n.additional.join(' '))};;`);
    
    // ORG (Organization)
    if (mapping.org) {
      const orgValue = `${this.escapeVCardValue(mapping.org.name)}${mapping.org.department ? `;${this.escapeVCardValue(mapping.org.department)}` : ''}`;
      lines.push(`ORG:${orgValue}`);
    }
    
    // TITLE
    if (mapping.title) {
      lines.push(`TITLE:${this.escapeVCardValue(mapping.title)}`);
    }
    
    // TEL (Phone numbers)
    if (mapping.tel) {
      for (const tel of mapping.tel) {
        const params = this.formatVCardParams(tel.params);
        lines.push(`TEL${params}:${this.escapeVCardValue(tel.value)}`);
      }
    }
    
    // EMAIL (Email addresses)
    if (mapping.email) {
      for (const email of mapping.email) {
        const params = this.formatVCardParams(email.params);
        lines.push(`EMAIL${params}:${this.escapeVCardValue(email.value)}`);
      }
    }
    
    // ADR (Addresses)
    if (mapping.adr) {
      for (const adr of mapping.adr) {
        const params = this.formatVCardParams(adr.params);
        const addr = adr.value;
        lines.push(`ADR${params}:;;${this.escapeVCardValue(addr.street)};${this.escapeVCardValue(addr.city)};${this.escapeVCardValue(addr.region)};${this.escapeVCardValue(addr.postal)};${this.escapeVCardValue(addr.country)}`);
      }
    }
    
    // URL
    if (mapping.url) {
      for (const url of mapping.url) {
        const params = this.formatVCardParams(url.params);
        lines.push(`URL${params}:${this.escapeVCardValue(url.value)}`);
      }
    }
    
    // NOTE
    if (mapping.note) {
      lines.push(`NOTE:${this.escapeVCardValue(mapping.note)}`);
    }
    
    // BDAY (Birthday)
    if (mapping.bday) {
      lines.push(`BDAY:${this.escapeVCardValue(mapping.bday)}`);
    }
    
    // No PHOTO here: the listing has none to give. `fetch` adds it, from the
    // photo's own request, to the card this builds (`withPhoto`).
    
    // CATEGORIES
    if (mapping.categories && mapping.categories.length > 0) {
      const cats = mapping.categories.map(c => this.escapeVCardValue(c)).join(',');
      lines.push(`CATEGORIES:${cats}`);
    }
    
    // End vCard
    lines.push('END:VCARD');
    
    return lines.join('\r\n');
  }

  /**
   * Map Graph contact to vCard field mapping structure.
   */
  private mapContactToVCardFields(contact: GraphContact): VCardFieldMapping {
    // Extract name components
    const givenName = contact.givenName || '';
    const familyName = contact.surname || '';
    const additionalNames = contact.middleName ? [contact.middleName] : [];
    
    // Build formatted name (FN)
    const fn = this.buildFormattedName(contact.displayName, givenName, familyName);
    
    // UID: Use Graph id if vCard UID is absent (documented design choice)
    // This ensures each contact has a unique identifier
    const uid = contact.id;
    
    const mapping: VCardFieldMapping = {
      uid,
      fn,
      n: {
        family: familyName,
        given: givenName,
        additional: additionalNames,
        prefix: [],
        suffix: [],
      },
      title: contact.jobTitle,
      tel: this.mapPhonesToVCard(contact),
      email: this.mapEmailsToVCard(contact),
      adr: this.mapAddressesToVCard(contact),
      url: this.mapUrlsToVCard(contact),
      note: contact.personalNotes,
      bday: contact.birthday,
      categories: contact.categories,
    };
    
    
    // Add organization
    if (contact.companyName) {
      mapping.org = {
        name: contact.companyName,
        department: contact.department,
      };
    }
    
    return mapping;
  }

  /**
   * Build formatted name from components.
   */
  private buildFormattedName(displayName: string | undefined, givenName: string, familyName: string): string {
    if (displayName) {
      return displayName;
    }
    if (givenName && familyName) {
      return `${givenName} ${familyName}`;
    }
    if (givenName) {
      return givenName;
    }
    if (familyName) {
      return familyName;
    }
    return 'Unknown';
  }

  /**
   * Extract UID from vCard string.
   */
  private extractUidFromVCard(vcard: string): string {
    const uidMatch = vcard.match(/^UID:(.+)$/m);
    if (uidMatch && uidMatch[1]) {
      return uidMatch[1];
    }
    // Fallback (shouldn't happen as we always set UID)
    return '';
  }

  /**
   * Map Graph phones to vCard format.
   */
  private mapPhones(contact: GraphContact): ReadonlyArray<ContactPhone> {
    const phones: ContactPhone[] = [];
    
    // Business phones
    if (contact.businessPhones) {
      for (const phone of contact.businessPhones) {
        phones.push({ value: phone, type: 'work' });
      }
    }
    
    // Mobile phone
    if (contact.mobilePhone) {
      phones.push({ value: contact.mobilePhone, type: 'mobile' });
    }
    
    // Home phones
    if (contact.homePhones) {
      for (const phone of contact.homePhones) {
        phones.push({ value: phone, type: 'home' });
      }
    }
    
    // Other phones
    if (contact.otherPhones) {
      for (const phone of contact.otherPhones) {
        phones.push({ value: phone, type: 'other' });
      }
    }
    
    return phones;
  }

  /**
   * Map phones to vCard TEL entries.
   */
  private mapPhonesToVCard(contact: GraphContact): Array<{ value: string; params: Record<string, string | string[]> }> {
    const telEntries: Array<{ value: string; params: Record<string, string | string[]> }> = [];
    
    // Business phones
    if (contact.businessPhones) {
      for (const phone of contact.businessPhones) {
        telEntries.push({
          value: phone,
          params: { TYPE: 'work' },
        });
      }
    }
    
    // Mobile phone
    if (contact.mobilePhone) {
      telEntries.push({
        value: contact.mobilePhone,
        params: { TYPE: 'cell' },
      });
    }
    
    // Home phones
    if (contact.homePhones) {
      for (const phone of contact.homePhones) {
        telEntries.push({
          value: phone,
          params: { TYPE: 'home' },
        });
      }
    }
    
    // Other phones
    if (contact.otherPhones) {
      for (const phone of contact.otherPhones) {
        telEntries.push({
          value: phone,
          params: { TYPE: 'other' },
        });
      }
    }
    
    return telEntries;
  }

  /**
   * Map Graph emails to vCard format.
   */
  private mapEmails(contact: GraphContact): ReadonlyArray<ContactEmail> {
    const emails: ContactEmail[] = [];
    
    if (contact.emailAddresses) {
      for (const email of contact.emailAddresses) {
        const type = this.mapEmailType(email.type);
        emails.push({
          value: email.address,
          type,
          label: email.name,
        });
      }
    }
    
    return emails;
  }

  /**
   * Map emails to vCard EMAIL entries.
   */
  private mapEmailsToVCard(contact: GraphContact): Array<{ value: string; params: Record<string, string | string[]> }> {
    const emailEntries: Array<{ value: string; params: Record<string, string | string[]> }> = [];
    
    if (contact.emailAddresses) {
      for (const email of contact.emailAddresses) {
        const type = this.mapEmailType(email.type);
        emailEntries.push({
          value: email.address,
          params: { TYPE: type },
        });
      }
    }
    
    return emailEntries;
  }

  /**
   * Map Graph email type to vCard type.
   */
  private mapEmailType(graphType: string | undefined): EmailType {
    switch (graphType?.toLowerCase()) {
      case 'home':
        return 'home';
      case 'work':
        return 'work';
      default:
        return 'other';
    }
  }

  /**
   * Map Graph addresses to vCard format.
   */
  private mapAddresses(contact: GraphContact): ReadonlyArray<ContactAddress> {
    const addresses: ContactAddress[] = [];
    
    // Business address
    if (contact.businessAddress) {
      addresses.push({
        type: 'work',
        street: contact.businessAddress.street,
        city: contact.businessAddress.city,
        region: contact.businessAddress.state,
        postalCode: contact.businessAddress.postalCode,
        country: contact.businessAddress.countryOrRegion,
      });
    }
    
    // Home address
    if (contact.homeAddress) {
      addresses.push({
        type: 'home',
        street: contact.homeAddress.street,
        city: contact.homeAddress.city,
        region: contact.homeAddress.state,
        postalCode: contact.homeAddress.postalCode,
        country: contact.homeAddress.countryOrRegion,
      });
    }
    
    // Other address
    if (contact.otherAddress) {
      addresses.push({
        type: 'other',
        street: contact.otherAddress.street,
        city: contact.otherAddress.city,
        region: contact.otherAddress.state,
        postalCode: contact.otherAddress.postalCode,
        country: contact.otherAddress.countryOrRegion,
      });
    }
    
    return addresses;
  }

  /**
   * Map addresses to vCard ADR entries.
   */
  private mapAddressesToVCard(contact: GraphContact): Array<{ params: Record<string, string | string[]>; value: { street: string; city: string; region: string; postal: string; country: string } }> {
    const adrEntries: Array<{ params: Record<string, string | string[]>; value: { street: string; city: string; region: string; postal: string; country: string } }> = [];
    
    // Business address
    if (contact.businessAddress) {
      adrEntries.push({
        params: { TYPE: 'work' },
        value: {
          street: contact.businessAddress.street || '',
          city: contact.businessAddress.city || '',
          region: contact.businessAddress.state || '',
          postal: contact.businessAddress.postalCode || '',
          country: contact.businessAddress.countryOrRegion || '',
        },
      });
    }
    
    // Home address
    if (contact.homeAddress) {
      adrEntries.push({
        params: { TYPE: 'home' },
        value: {
          street: contact.homeAddress.street || '',
          city: contact.homeAddress.city || '',
          region: contact.homeAddress.state || '',
          postal: contact.homeAddress.postalCode || '',
          country: contact.homeAddress.countryOrRegion || '',
        },
      });
    }
    
    // Other address
    if (contact.otherAddress) {
      adrEntries.push({
        params: { TYPE: 'other' },
        value: {
          street: contact.otherAddress.street || '',
          city: contact.otherAddress.city || '',
          region: contact.otherAddress.state || '',
          postal: contact.otherAddress.postalCode || '',
          country: contact.otherAddress.countryOrRegion || '',
        },
      });
    }
    
    return adrEntries;
  }

  /**
   * Map Graph URLs to vCard format.
   */
  private mapUrls(contact: GraphContact): ReadonlyArray<ContactUrl> {
    const urls: ContactUrl[] = [];
    
    if (contact.websites) {
      for (const website of contact.websites) {
        const type = this.mapUrlType(website.type);
        urls.push({
          value: website.address,
          type,
        });
      }
    }
    
    return urls;
  }

  /**
   * Map URLs to vCard URL entries.
   */
  private mapUrlsToVCard(contact: GraphContact): Array<{ value: string; params: Record<string, string | string[]> }> {
    const urlEntries: Array<{ value: string; params: Record<string, string | string[]> }> = [];
    
    if (contact.websites) {
      for (const website of contact.websites) {
        const type = this.mapUrlType(website.type);
        urlEntries.push({
          value: website.address,
          params: { TYPE: type },
        });
      }
    }
    
    return urlEntries;
  }

  /**
   * Map Graph website type to vCard type.
   */
  private mapUrlType(graphType: string | undefined): UrlType {
    switch (graphType?.toLowerCase()) {
      case 'home':
        return 'home';
      case 'work':
        return 'work';
      case 'profile':
        return 'profile';
      default:
        return 'other';
    }
  }

  /**
   * Escape a value for vCard format.
   */
  private escapeVCardValue(value: string): string {
    if (!value) {
      return '';
    }
    // Escape special characters: backslash, semicolon, comma, newline
    return value
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '');
  }

  /**
   * Format vCard parameters.
   */
  private formatVCardParams(params: Record<string, string | string[]>): string {
    const parts: string[] = [];
    
    for (const [key, value] of Object.entries(params)) {
      if (Array.isArray(value)) {
        parts.push(`${key}=${value.join(',')}`);
      } else {
        parts.push(`${key}=${value}`);
      }
    }
    
    return parts.length > 0 ? `;${parts.join(';')}` : '';
  }

  /**
   * Encode cursor for storage.
   */
  private encodeCursor(cursor: GraphContactsDeltaCursor): string {
    return `graph-contacts-delta:${cursor.folderPath}:${cursor.deltaLink}`;
  }

  /**
   * Decode cursor from storage.
   */
  private decodeCursor(cursor: SyncCursor): GraphContactsDeltaCursor {
    const value = cursor.value;

    if (!value.startsWith('graph-contacts-delta:')) {
      throw new Error(`Invalid cursor format: ${value}`);
    }

    const parts = value.slice('graph-contacts-delta:'.length).split(':');
    if (parts.length < 2) {
      throw new Error(`Invalid cursor format: ${value}`);
    }

    const folderPath = parts[0]!;
    const deltaLink = parts.slice(1).join(':');

    return {
      deltaLink,
      folderPath,
    };
  }
}

/**
 * The card with its photo, the way vCard 4.0 carries one: a `data:` URI
 * (RFC 6350 §6.2.4), added as one line before `END:VCARD`. Nothing else in the
 * card is touched.
 */
export function withPhoto(vcard: string, photo: ContactPhoto): string {
  const end = vcard.lastIndexOf('END:VCARD');
  if (end === -1) throw new Error('A card without END:VCARD cannot take a photo');
  const before = vcard.slice(0, end);
  const newline = before.endsWith('\r\n') || before.endsWith('\n') ? '' : '\r\n';
  return `${before}${newline}PHOTO:data:${photo.mimeType};base64,${photo.data}\r\n${vcard.slice(end)}`;
}

/** The four image formats a photo arrives in, by the bytes they cannot help starting with. */
const IMAGE_MAGIC: ReadonlyArray<readonly [(b: Uint8Array) => boolean, string]> = [
  [(b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, 'image/jpeg'],
  [(b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47, 'image/png'],
  [(b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38, 'image/gif'],
  [
    (b) =>
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
    'image/webp',
  ],
];

/**
 * What the photo is: the type Graph states when it states an image type, and
 * otherwise the type its first bytes show. `undefined` when neither says.
 */
export function imageTypeOf(contentType: string | undefined, bytes: Uint8Array): string | undefined {
  const stated = contentType?.split(';')[0]?.trim().toLowerCase();
  if (stated && /^image\/[a-z0-9.+-]+$/.test(stated)) return stated;
  return IMAGE_MAGIC.find(([matches]) => matches(bytes))?.[1];
}

/**
 * Create a default HTTP client using Node.js fetch.
 *
 * It reads the BYTES and decodes text only when asked. It used to call
 * `response.text()`, which is right for Graph's JSON and ruins a photo: the
 * decode replaces every byte that is not valid UTF-8, and there is no way
 * back. The same fix `webdav-source.ts` made for file content.
 */
function createDefaultHttpClient(): HttpClient {
  return {
    async request(options: HttpRequestOptions): Promise<HttpResponse> {
      const response = await flooredFetch(options.url, {
        method: options.method,
        headers: options.headers,
        // Text, or none. Anything else is refused and nothing is sent (`textBodyOf`).
        body: textBodyOf(options, 'The Microsoft contacts source'),
      });

      const bytes = new Uint8Array(await response.arrayBuffer());
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key] = value;
      });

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
