// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Graph Mail Source Connector (workplan 0023 T1)
 *
 * Implements the mail `SourceConnector` port over Microsoft Graph v1.0 —
 * ADR-0006's fallback for mailboxes whose admin disabled IMAP (owner
 * decision 2026-08-02: keep + build).
 *
 * Design points that carry correctness:
 * - The natural key is `internetMessageId` — the SAME RFC 5322 Message-ID the
 *   IMAP source keys on, so an item copied over IMAP and re-listed over Graph
 *   is the same ledger row; switching transport cannot duplicate a mailbox.
 *   A message without one is counted in `unlisted`, never silently dropped:
 *   unlike the IMAP sources, this one cannot derive an id, so it is not migrated.
 * - Special-use is resolved from Graph's WELL-KNOWN folders (inbox, sentitems,
 *   drafts, archive, junkemail, deleteditems) by id — authoritative even for
 *   localized display names — with the shared name conventions as fallback.
 *   The trash/junk exclusion and the bin-as-deletion-signal design (SAD
 *   §11.1) key off this, so guessing from names alone is not acceptable.
 * - `listSince` is a delta query per folder; the persisted cursor is the
 *   deltaLink. `@removed` entries are RETURNED, as `removed`, by Graph id
 *   (0026 T1 item 2): the pass matches each to the row that recorded the same
 *   id at copy time and, while the old system still decides what exists,
 *   puts it on the owner's Deletions queue. After cutover the pass does not
 *   collect them at all (0117 D4). Nothing here acts on one: the source stays
 *   read-only, and hard rule 2 forbids removing the target copy.
 * - `fetch` reads `/messages/{id}/$value` and returns `bodyBytes` — MIME must
 *   never round-trip through a UTF-8 string (see dav-http.types.ts on why).
 */

import { graphFailure } from './graph-refusal.ts';
import type {
  ListOptions,
  SourceConnector,
  MailFolder,
  MailItem,
  MailKeyword,
  RawMessage,
  SyncCursor,
  TokenProvider,
  ThrottleLimiter,
  SpecialUse,
} from '@openmig/shared';
import { inTheLog, specialUseFromName, log } from '@openmig/shared';
import type { GraphMailFolder, GraphMessage, GraphPage } from './graph-mail-source.types.ts';
import type { HttpClient, HttpRequestOptions, HttpResponse } from './dav-http.types.ts';
import { graphScopePrefix } from './graph-scope.ts';
import { linkOnOrigin } from './graph-link.ts';
import { deltaFailure, fromTheBeginning, sinceTheLink } from './graph-delta.ts';
import { flooredFetch } from '@openmig/shared/tls-floor';

/** The tick and the delegated scope this face needs — named in a refusal's way forward (0114 T6). */
const MAIL_FACE = { face: 'Mail', scope: 'Mail.Read' } as const;

/** Graph well-known folder name -> our SpecialUse. */
const WELL_KNOWN_TO_SPECIAL_USE: ReadonlyArray<readonly [string, SpecialUse]> = [
  ['inbox', 'inbox'],
  ['sentitems', 'sent'],
  ['drafts', 'drafts'],
  ['archive', 'archive'],
  ['junkemail', 'junk'],
  ['deleteditems', 'trash'],
];

const DELTA_SELECT = 'id,internetMessageId,receivedDateTime,isRead,isDraft,flag';

/** The prefix distinguishing our persisted deltaLink cursors. */
const CURSOR_PREFIX = 'graph-mail-delta:';

export class GraphMailSource implements SourceConnector {
  private readonly tokenProvider: TokenProvider;
  private readonly httpClient: HttpClient;
  private readonly baseUrl: string;
  private readonly throttleLimiter?: ThrottleLimiter;
  /** The Entra tenant: the limiter's scope label, as on the other Graph faces. */
  private readonly tenantId: string;
  /** The budget's provider: Graph's host, so mail spends against the other faces' row. */
  private readonly provider: string;
  /** `{baseUrl}/me` or `{baseUrl}/users/{address}` — see graph-scope.ts. */
  private readonly scope: string;

  /**
   * path -> Graph folder id, built by `listFolders()`. The mail port's
   * `MailFolder` carries only path/name/specialUse (IMAP needs nothing more),
   * so the Graph id lives here; `listSince` rebuilds the map when handed a
   * path it does not know, so a stale map self-heals instead of erroring.
   */
  private folderIds = new Map<string, string>();

  constructor(
    tokenProvider: TokenProvider,
    tenantId: string,
    options?: { baseUrl?: string; throttleLimiter?: ThrottleLimiter; mailbox?: string },
    deps?: { httpClient?: HttpClient },
  ) {
    // Which mailbox is read is `options.mailbox`, not this: the tenant only
    // labels the limiter's bucket, as it does on the other Graph faces.
    this.tenantId = tenantId;
    this.tokenProvider = tokenProvider;
    this.baseUrl = options?.baseUrl?.replace(/\/$/, '') ?? 'https://graph.microsoft.com/v1.0';
    this.provider = hostnameOf(this.baseUrl);
    // `/me` unless a mailbox address was configured, in which case
    // `/users/{address}` — application permissions, workplan 0027 T0. Resolved
    // ONCE here so a bad address fails at construction rather than on the
    // first request, and so no URL below can spell the scope differently.
    this.scope = graphScopePrefix(this.baseUrl, options?.mailbox);
    this.httpClient = deps?.httpClient ?? createDefaultHttpClient();
    this.throttleLimiter = options?.throttleLimiter;
  }

  /**
   * Enumerate the full folder tree with special-use detection.
   *
   * Well-known folders are resolved FIRST (`{scope}/mailFolders/{wellKnownName}`)
   * so their ids map to roles authoritatively; a tenant that has disabled one
   * (404) simply lacks that role. Nesting is walked breadth-first via
   * `childFolders`, building IMAP-shaped "Parent/Child" paths, and what lies in
   * Deleted Items or Junk Email says so (`insideOf`).
   *
   * A folder with no well-known id gets a role by its name. Trash and Junk only
   * where Graph did not name that folder (2026-12-23): a folder of the person's
   * own called *Junk*, beside the real Junk Email, was left out of the copy, and
   * one called *Trash* was read as their bin.
   */
  async listFolders(): Promise<ReadonlyArray<MailFolder>> {
    const roleById = new Map<string, SpecialUse>();
    for (const [wellKnown, role] of WELL_KNOWN_TO_SPECIAL_USE) {
      const res = await this.request({
        url: `${this.scope}/mailFolders/${wellKnown}`,
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.status === 404) continue; // that well-known folder does not exist here
      if (res.status !== 200) {
        throw new Error(graphFailure(`Graph mail: resolving well-known folder "${wellKnown}" failed`, res, MAIL_FACE));
      }
      const folder = JSON.parse(res.body) as GraphMailFolder;
      roleById.set(folder.id, role);
    }
    const resolved = new Set(roleById.values());
    const roleOf = (f: GraphMailFolder): SpecialUse => {
      const byId = roleById.get(f.id);
      if (byId !== undefined) return byId;
      const byName = specialUseFromName(f.displayName);
      return (byName === 'trash' || byName === 'junk') && resolved.has(byName) ? 'normal' : byName;
    };

    const folders: MailFolder[] = [];
    const ids = new Map<string, string>();

    // Breadth-first walk from the root listing; queue entries carry the
    // already-built parent path so children get "Parent/Child", and the Trash
    // or Junk they lie in, at any depth.
    const queue: Array<{ url: string; parentPath: string; insideOf?: 'trash' | 'junk' | undefined }> = [
      { url: `${this.scope}/mailFolders?$top=100`, parentPath: '' },
    ];

    while (queue.length > 0) {
      const { url, parentPath, insideOf } = queue.shift()!;
      let next: string | undefined = url;
      while (next) {
        const res = await this.request({
          // Only on this connection's origin (RSK-01 F18, `graph-link.ts`).
          url: linkOnOrigin(next, this.baseUrl, 'Graph mail: listing folders'),
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (res.status !== 200) {
          throw new Error(graphFailure('Graph mail: listing folders failed', res, MAIL_FACE));
        }
        const page = JSON.parse(res.body) as GraphPage<GraphMailFolder>;
        for (const f of page.value) {
          const path = parentPath ? `${parentPath}/${f.displayName}` : f.displayName;
          const specialUse = roleOf(f);
          folders.push({ path, name: f.displayName, specialUse, ...(insideOf !== undefined ? { insideOf } : {}) });
          ids.set(path, f.id);
          if ((f.childFolderCount ?? 0) > 0) {
            queue.push({
              url: `${this.scope}/mailFolders/${f.id}/childFolders?$top=100`,
              parentPath: path,
              insideOf: specialUse === 'trash' || specialUse === 'junk' ? specialUse : insideOf,
            });
          }
        }
        next = page['@odata.nextLink'];
      }
    }

    this.folderIds = ids;
    return folders;
  }

  /**
   * How many messages the mailbox holds, summed from the `totalItemCount`
   * Graph puts on every folder it lists (workplan 0114 T10) — the same
   * breadth-first walk `listFolders` makes, reading one more field, and no
   * message is ever fetched. Exact, not estimated: Exchange keeps the count
   * itself. Bytes are deliberately not claimed — a folder has no size on
   * Graph and a message's size is an extended property this product would
   * have to read per message, which is the walk a measure must not make.
   */
  async countMessages(): Promise<{ messages: number }> {
    let messages = 0;
    const queue: string[] = [`${this.scope}/mailFolders?$top=100`];
    while (queue.length > 0) {
      let next: string | undefined = queue.shift();
      while (next) {
        const res = await this.request({
          // Only on this connection's origin (RSK-01 F18, `graph-link.ts`).
          url: linkOnOrigin(next, this.baseUrl, 'Graph mail: counting messages'),
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (res.status !== 200) {
          throw new Error(graphFailure('Graph mail: counting messages failed', res, MAIL_FACE));
        }
        const page = JSON.parse(res.body) as GraphPage<GraphMailFolder>;
        for (const f of page.value) {
          messages += f.totalItemCount ?? 0;
          if ((f.childFolderCount ?? 0) > 0) {
            queue.push(`${this.scope}/mailFolders/${f.id}/childFolders?$top=100`);
          }
        }
        next = page['@odata.nextLink'];
      }
    }
    return { messages };
  }

  /**
   * Delta listing for one folder. First call (no cursor) starts a fresh delta
   * query; subsequent calls resume from the persisted deltaLink. Pages are
   * followed to the end so the returned cursor always advances past
   * everything reported. A deltaLink Graph refuses is dropped, and the folder
   * read from its beginning in this same call (`graph-delta.ts`).
   *
   * **`options.since` is not sent to Graph (workplan 0170 §4.1, §11 question
   * 1).** Messages delta accepts `$filter=receivedDateTime ge {value}`, but
   * Microsoft's own page for it says: *"Applying `$filter` in a delta query
   * returns only up to 5,000 messages."* An Inbox holds more than that in 90
   * days often enough, and the messages past the cap would never be listed,
   * with nothing to say so. So the listing stays whole, as every
   * deltaLink it returns claims, and the sync loop sets aside what is older
   * than the window before anything is downloaded, which is the cost that
   * matters. The cursor is therefore true for any later listing, a full one
   * included: it was made by one.
   */
  async listSince(
    folder: MailFolder,
    cursor?: SyncCursor,
    // Accepted and deliberately unused: see above.
    _options?: ListOptions,
  ): Promise<{
    items: ReadonlyArray<MailItem>;
    nextCursor: SyncCursor;
    unlisted?: number;
    removed?: ReadonlyArray<string>;
  }> {
    const whole = async () => {
      const folderId = await this.resolveFolderId(folder.path);
      return this.listFrom(`${this.scope}/mailFolders/${folderId}/messages/delta?$select=${DELTA_SELECT}`, folder);
    };
    if (!cursor) return whole();
    const link = cursor.value.startsWith(CURSOR_PREFIX) ? cursor.value.slice(CURSOR_PREFIX.length) : '';
    const since = link ? await sinceTheLink('mail', () => this.listFrom(link, folder)) : undefined;
    // Undefined when Graph refused the cursor's link, or the cursor holds none.
    return since ?? fromTheBeginning(await whole());
  }

  /** One reading of a folder, every page: from its beginning, or from the link the last one ended on. */
  private async listFrom(
    firstUrl: string,
    folder: MailFolder,
  ): Promise<{
    items: ReadonlyArray<MailItem>;
    nextCursor: SyncCursor;
    unlisted?: number;
    removed?: ReadonlyArray<string>;
  }> {
    const items: MailItem[] = [];
    let unlisted = 0;
    /**
     * Message ids Graph reported as DELETED on this poll — the delta query's
     * own removal report (0023's recorded follow-up, built as 0026 T1 item 2).
     * Ids, not Message-IDs: a removed entry has no body left, so `id` — what
     * every listed item records as its `sourceRef` — is all there is to match
     * on. The reconcile loop takes them back to rows via `findBySourceRef`,
     * the same seam the DAV domains use; the source stays read-only (rule 2).
     */
    const removed: string[] = [];

    let next: string | undefined = firstUrl;
    let deltaLink: string | undefined;
    while (next) {
      const res = await this.request({
        // Only on this connection's origin, the stored cursor's link included
        // (RSK-01 F18, `graph-link.ts`).
        url: linkOnOrigin(next, this.baseUrl, `Graph mail: delta listing for "${folder.path}"`),
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.status !== 200) {
        throw deltaFailure(`Graph mail: delta listing for "${folder.path}" failed`, res, MAIL_FACE);
      }
      const page = JSON.parse(res.body) as GraphPage<GraphMessage>;
      for (const m of page.value) {
        // Removed entries are reported, not counted as unlisted: they are
        // not messages that failed to list, they are the server stating
        // outright that a message is gone.
        if (m['@removed']) {
          if (m.id) removed.push(m.id);
          continue;
        }
        if (!m.internetMessageId) {
          unlisted += 1;
          continue;
        }
        // A changed message comes back here as well as a new one (workplan
        // 0171 §5.3): the loop compares its keywords with what it last wrote.
        items.push({
          messageId: m.internetMessageId,
          folder,
          keywords: keywordsFrom(m),
          ...(typeof m.isRead === 'boolean' ? {} : { readStateUnknown: true as const }),
          receivedAt: m.receivedDateTime ?? new Date(0).toISOString(),
          sourceRef: m.id,
        });
      }
      deltaLink = page['@odata.deltaLink'] ?? deltaLink;
      next = page['@odata.nextLink'];
    }

    if (!deltaLink) {
      // A delta response's final page always carries the deltaLink; its
      // absence means we did not actually finish the listing.
      throw new Error(`Graph mail: delta listing for "${folder.path}" ended without a deltaLink`);
    }
    if (unlisted > 0) {
      log.warn(
        `Graph mail: ${unlisted} message(s) in folder ${inTheLog(folder.path)} carry no internetMessageId and were not listed`,
      );
    }

    const nextCursor: SyncCursor = { value: `${CURSOR_PREFIX}${deltaLink}` };
    // Both fields omitted rather than sent empty, so "the server reported
    // none" and "this listing cannot report" read differently downstream.
    return {
      items,
      nextCursor,
      ...(unlisted > 0 ? { unlisted } : {}),
      ...(removed.length > 0 ? { removed } : {}),
    };
  }

  /** Fetch the full RFC822/MIME bytes for an item. */
  async fetch(item: MailItem): Promise<RawMessage> {
    const res = await this.request({
      url: `${this.scope}/messages/${item.sourceRef}/$value`,
      method: 'GET',
      headers: {},
    });
    if (res.status !== 200) {
      throw new Error(graphFailure(`Graph mail: fetching MIME for ${item.messageId} failed`, res, MAIL_FACE));
    }
    // MIME is bytes. `body` is a UTF-8 decode and corrupts anything that is
    // not UTF-8 text (dav-http.types.ts documents the measured damage); a
    // client that cannot provide bodyBytes cannot serve this connector.
    if (!res.bodyBytes) {
      throw new Error(
        `Graph mail: HTTP client returned no bodyBytes for ${item.messageId}; ` +
          'MIME must not be read from the string body',
      );
    }
    return { item, rfc822: res.bodyBytes };
  }

  private async resolveFolderId(path: string): Promise<string> {
    let id = this.folderIds.get(path);
    if (!id) {
      await this.listFolders();
      id = this.folderIds.get(path);
    }
    if (!id) {
      throw new Error(`Graph mail: unknown folder path "${path}" (not present in the folder listing)`);
    }
    return id;
  }

  /**
   * An authenticated request, through the limiter when the pass has one.
   *
   * MAIL SPENDS AGAINST THE SHARED BUDGET TOO (workplan 0143 T10). The other
   * Graph faces take a slot before every request (`executeWithThrottling`):
   * the pass's own rate and concurrency, then the organisation's row in
   * `PgRateBudget`, which every runner reads. Mail only asked the limiter how
   * long to wait after a 429, so a mail pass spent Graph's quota for the
   * tenant without counting it, and the calendar, contacts and files passes
   * beside it were throttled for requests the budget never saw.
   *
   * A 429 or 503 is now retried by the limiter, up to its `maxRetries`, and
   * then answered with its error. It used to be retried without end.
   */
  private async request(options: HttpRequestOptions): Promise<HttpResponse> {
    const send = async (): Promise<HttpResponse> => {
      // Per attempt: the provider caches the token, and a retry after a long
      // wait gets a fresh one if the old one has expired meanwhile.
      const token = await this.tokenProvider.getToken();
      return this.httpClient.request({
        ...options,
        headers: { ...options.headers, Authorization: `Bearer ${token.accessToken}` },
      });
    };

    if (!this.throttleLimiter) return send();
    return this.throttleLimiter.executeWithThrottling(
      this.tenantId,
      this.provider,
      send,
      (response) => response.headers['retry-after'] ?? response.headers['Retry-After'],
    );
  }
}

function hostnameOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).hostname;
  } catch {
    return 'unknown';
  }
}

/**
 * A message's keywords from the fields the delta selects (`DELTA_SELECT`).
 *
 * Read state is `isRead`, which Graph gives on every message it lists, so a
 * message without `$seen` here is one the person has not read (workplan 0171
 * §5.3). Should a listing ever leave `isRead` out, the read state is not
 * known: the message is listed `$seen` and `readStateUnknown`, so it lands
 * read as every message did before 0171, and its keywords are not compared.
 */
function keywordsFrom(m: GraphMessage): ReadonlyArray<MailKeyword> {
  const keywords: MailKeyword[] = [];
  if (m.isRead !== false) keywords.push('$seen');
  if (m.flag?.flagStatus === 'flagged') keywords.push('$flagged');
  if (m.isDraft) keywords.push('$draft');
  // '$answered' has no Graph message field; omitted rather than guessed.
  return keywords;
}

/**
 * Default client. Unlike the JSON-only Graph sources, this one MUST surface
 * `bodyBytes`: `fetch()` serves MIME through it.
 */
function createDefaultHttpClient(): HttpClient {
  return {
    async request(options: HttpRequestOptions): Promise<HttpResponse> {
      const response = await flooredFetch(options.url, {
        method: options.method,
        headers: options.headers,
        body: typeof options.body === 'string' ? options.body : undefined,
      });

      const bytes = new Uint8Array(await response.arrayBuffer());
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key] = value;
      });

      return {
        status: response.status,
        body: new TextDecoder().decode(bytes),
        bodyBytes: bytes,
        headers,
      };
    },
  };
}
