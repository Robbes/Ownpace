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
 * - A message's subject is asked for only by a listing whose caller picks by
 *   titles (`ListOptions.titles`), and a cursor says whether its link was made
 *   with subjects: see `TITLED_CURSOR_PREFIX`.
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
  SaysHowLargeAFolderIs,
} from '@openmig/shared';
import { aboutThese, inSeconds, inTheLog, loggableWords, specialUseFromName, log } from '@openmig/shared';
import { textBodyOf } from '@openmig/shared';
import type { GraphMailFolder, GraphMessage, GraphMessageHeaders, GraphPage } from './graph-mail-source.types.ts';
import { MailReadRefused, onlyTheLinesRead } from '@openmig/shared';
import type { HeaderLine, HeaderLineReadOptions, HeaderLineReader, HeaderLineReading, MessageRead } from '@openmig/shared';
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

const DELTA_SELECT = 'id,internetMessageId,receivedDateTime,sentDateTime,lastModifiedDateTime,isRead,isDraft,flag';

/**
 * The same, and each message's subject: for a caller that picks what it copies
 * by titles (`ListOptions.titles`, a test migration's marker). No other listing
 * asks for it: a migration that copies everything decides nothing by a subject.
 */
const TITLED_SELECT = `${DELTA_SELECT},subject`;

/**
 * The size of all messages of a folder together, as Graph names a property of Exchange: by its type and its tag.
 * It is `PidTagMessageSizeExtended`, and *Long* is a whole number of eight bytes, so a folder over 2 GB fits in it.
 */
const FOLDER_SIZE = 'Long 0x0E08';

/** The prefix distinguishing our persisted deltaLink cursors. */
const CURSOR_PREFIX = 'graph-mail-delta:';

/**
 * The prefix of a cursor whose link was made by a listing that asked for subjects.
 *
 * GRAPH KEEPS A LISTING'S FIELDS IN ITS LINK. *"Microsoft Graph automatically
 * encodes any specified parameters into the token portion of the
 * `@odata.nextLink` or `@odata.deltaLink` URL provided in the response"*, and a
 * later request goes by that URL, which *"already includes the encoded, desired
 * parameters"* (https://learn.microsoft.com/en-us/graph/api/message-delta?view=graph-rest-1.0,
 * read 2026-12-24). So a link made without `subject` gives none for a message
 * that arrives later either, and a cursor has to say which of the two its link
 * is. One made without, handed to a listing that needs subjects, is not
 * followed: the folder is read from its beginning with them, once, and the
 * cursor that reading ends on carries this prefix.
 *
 * A release from before 2026-12-24 that is deployed again does not know this
 * prefix, takes the cursor for one that holds no link, and reads the folder
 * from its beginning too. What was copied is found in the ledger either way.
 */
const TITLED_CURSOR_PREFIX = 'graph-mail-delta+subject:';

/**
 * The prefixes of a cursor that says whose link it is as well, as `{folder id}|{link}` (0092 T20,
 * 2026-12-31).
 *
 * A LINK IS OF ONE FOLDER, AND A CURSOR IS KEPT UNDER A PATH. Somebody calls *Projects* by another
 * name and makes a new *Projects*, and the new one was then read by the link of the old one, which
 * Microsoft goes on answering. Its own mail was never listed, and nothing said so. The folder's id
 * stays through every name, so a link is followed only for the folder it was made for, and any other
 * folder at that path is read from its beginning.
 *
 * Prefixes of their own, as above: an earlier release takes such a cursor for one that holds no link.
 */
const FOLDER_CURSOR_PREFIX = 'graph-mail-delta@folder:';
const TITLED_FOLDER_CURSOR_PREFIX = 'graph-mail-delta+subject@folder:';

interface StoredLink {
  readonly link: string;
  readonly titled: boolean;
  /** The id of the folder it is of. Undefined where nothing says it. */
  readonly folderId: string | undefined;
}

/** The link a stored cursor holds, of which folder, and whether its listing asked for subjects; undefined when it holds none. */
function linkIn(cursor: SyncCursor): StoredLink | undefined {
  for (const [prefix, titled] of [
    [TITLED_FOLDER_CURSOR_PREFIX, true],
    [FOLDER_CURSOR_PREFIX, false],
  ] as const) {
    if (!cursor.value.startsWith(prefix)) continue;
    const bar = cursor.value.indexOf('|', prefix.length);
    if (bar === -1 || bar === cursor.value.length - 1) return undefined;
    return { link: cursor.value.slice(bar + 1), titled, folderId: cursor.value.slice(prefix.length, bar) };
  }
  for (const [prefix, titled] of [
    [TITLED_CURSOR_PREFIX, true],
    [CURSOR_PREFIX, false],
  ] as const) {
    if (cursor.value.startsWith(prefix) && cursor.value.length > prefix.length) {
      const link = cursor.value.slice(prefix.length);
      return { link, titled, folderId: folderIn(link) };
    }
  }
  return undefined;
}

/** The folder a link of before 0092 T20 names in its address, `…/mailFolders/{id}/…` or `…/mailFolders('{id}')/…`. */
function folderIn(link: string): string | undefined {
  const id = /\/mailFolders(?:\/|\(')([^/'()?#]+)/i.exec(link)?.[1];
  if (id === undefined) return undefined;
  try {
    return decodeURIComponent(id);
  } catch {
    return undefined;
  }
}

export class GraphMailSource implements SourceConnector, HeaderLineReader, SaysHowLargeAFolderIs {
  /** A folder's delta names what left it, as `@removed` (`SourceConnector.namesWhatLeft`). */
  readonly namesWhatLeft = true as const;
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

  /** A folder was asked for its size and gave none. From then on no folder is asked (`bytesIn`). */
  private givesNoFolderSize = false;
  /** How large a folder is, by its id, where the listing of the folders held it (`bytesIn`). */
  private readonly listedSizes = new Map<string, number>();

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
        // With its status beside the line, as the listing below: this is the first read a scan makes.
        throw new MailReadRefused(
          graphFailure(`Graph mail: resolving well-known folder "${wellKnown}" failed`, res, MAIL_FACE),
          res.status,
        );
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

    const found: FoundFolder[] = [];

    // Breadth-first walk from the root listing; queue entries carry the folder
    // they lie in, and the Trash or Junk, at any depth, and the role of the one
    // at the top: *Postvak IN/Project* lies in the inbox (`MailFolder.underRole`).
    const queue: Array<{ url: string; above?: FoundFolder; insideOf?: 'trash' | 'junk' | undefined; underRole?: MailFolder['underRole'] }> = [
      { url: `${this.scope}/mailFolders?$top=100` },
    ];

    while (queue.length > 0) {
      const { url, above, insideOf, underRole } = queue.shift()!;
      let next: string | undefined = url;
      while (next) {
        const res = await this.request({
          // Only on this connection's origin (RSK-01 F18, `graph-link.ts`).
          url: linkOnOrigin(next, this.baseUrl, 'Graph mail: listing folders'),
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (res.status !== 200) {
          throw new MailReadRefused(graphFailure('Graph mail: listing folders failed', res, MAIL_FACE), res.status);
        }
        const page = JSON.parse(res.body) as GraphPage<GraphMailFolder>;
        for (const f of page.value) {
          if (isSearchFolder(f)) continue;
          if (Number.isSafeInteger(f.sizeInBytes) && f.sizeInBytes! > 0) this.listedSizes.set(f.id, f.sizeInBytes!);
          const specialUse = roleOf(f);
          const one: FoundFolder = {
            id: f.id,
            name: f.displayName,
            ...(above !== undefined ? { above } : {}),
            is: {
              name: f.displayName,
              specialUse,
              ...(insideOf !== undefined ? { insideOf } : {}),
              ...(underRole !== undefined ? { underRole } : {}),
            },
          };
          found.push(one);
          if ((f.childFolderCount ?? 0) > 0) {
            queue.push({
              url: `${this.scope}/mailFolders/${f.id}/childFolders?$top=100`,
              above: one,
              insideOf: specialUse === 'trash' || specialUse === 'junk' ? specialUse : insideOf,
              underRole: above !== undefined ? underRole : specialUse === 'normal' ? undefined : specialUse,
            });
          }
        }
        next = page['@odata.nextLink'];
      }
    }

    const paths = pathsOf(found);
    this.folderIds = new Map(found.map((one) => [paths.get(one)!, one.id]));
    return found.map((one) => ({
      path: paths.get(one)!,
      ...one.is,
      ...(slashIn(one) ? { place: namesOf(one).map(withADash) } : {}),
    }));
  }

  /**
   * How many messages the mailbox holds, summed from the `totalItemCount`
   * Graph puts on every folder it lists (workplan 0114 T10) — the same
   * breadth-first walk `listFolders` makes, reading one more field, and no
   * message is ever fetched. Exact, not estimated: Exchange keeps the count
   * itself. Bytes are deliberately not claimed: a folder has no size among
   * Graph's fields, and the count before the start asks for it otherwise
   * (`bytesIn`).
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
          if (isSearchFolder(f)) continue;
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
   * How large a folder's messages are together (`SaysHowLargeAFolderIs`, 0171 T14), for the count before the start.
   *
   * Graph has no field for it, and gives no size with a message in a listing either. Exchange keeps the sum on the
   * folder, in the property that holds a message's own size on a message (`PidTagMessageSizeExtended`), and Graph
   * gives a property by its tag where it is asked for. Microsoft's pages describe the two apart and not together. So
   * where it does not come, the size is not known, as it was before this, and no other folder is asked. And where the
   * listing of the folders held a size, which those pages do not name either, nothing is asked.
   *
   * It never throws: that a size is missing is no reason for a count to fail. The log says why once, and names
   * neither a folder nor an address: of a refusal it has the status alone.
   */
  async bytesIn(folder: MailFolder): Promise<number | undefined> {
    let why = 'the answer held none';
    try {
      const id = await this.resolveFolderId(folder.path);
      const listed = this.listedSizes.get(id);
      if (listed !== undefined) return listed;
      if (this.givesNoFolderSize) return undefined;
      const size = encodeURIComponent(`singleValueExtendedProperties($filter=id eq '${FOLDER_SIZE}')`);
      const res = await this.request({
        url: `${this.scope}/mailFolders/${id}?$select=id&$expand=${size}`,
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.status === 200) {
        const said = (JSON.parse(res.body) as GraphMailFolder).singleValueExtendedProperties?.[0]?.value ?? '';
        // Digits and nothing else: an empty text would be read as the number nought.
        const bytes = /^\d+$/.test(said) ? Number(said) : Number.NaN;
        if (Number.isSafeInteger(bytes)) return bytes;
      } else {
        why = `HTTP ${res.status}`;
      }
    } catch (err) {
      why = err instanceof MailReadRefused ? `HTTP ${err.status}` : loggableWords(aboutThese(err, [folder.path, folder.name]));
    }
    this.givesNoFolderSize = true;
    log.info(`[graph] mail: the account does not say how large a folder is, so the count gives no size for the mail (${why}).`);
    return undefined;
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
    // `since` is accepted and deliberately unused: see above. `titles` is read.
    options?: ListOptions,
  ): Promise<{
    items: ReadonlyArray<MailItem>;
    nextCursor: SyncCursor;
    unlisted?: number;
    removed?: ReadonlyArray<string>;
    startedOver?: true;
  }> {
    const titled = options?.titles === true;
    const whole = async () => {
      const folderId = await this.resolveFolderId(folder.path);
      const select = titled ? TITLED_SELECT : DELTA_SELECT;
      return this.listFrom(`${this.scope}/mailFolders/${folderId}/messages/delta?$select=${select}`, folder, folderId, titled);
    };
    if (!cursor) return whole();
    const stored = linkIn(cursor);
    // The folder that has this name now, where this pass has looked: every pass does, first.
    const here = this.folderIds.get(folder.path);
    if (stored?.folderId !== undefined && here !== undefined && stored.folderId !== here) {
      log.info(
        '[graph] mail: a folder has the name another one had when it was last read, so it is read from its ' +
          'beginning, once. What was copied already is found in the ledger, and is not copied again.',
      );
      return { ...fromTheBeginning(await whole()), startedOver: true as const };
    }
    if (stored && titled && !stored.titled) {
      log.info(
        '[graph] mail: a folder last read without subjects is read from its beginning, once, for a listing that ' +
          'picks by subject. What was copied already is found in the ledger, and is not copied again.',
      );
      return { ...fromTheBeginning(await whole()), startedOver: true as const };
    }
    const since = stored ? await sinceTheLink('mail', () => this.listFrom(stored.link, folder, here ?? stored.folderId, stored.titled)) : undefined;
    // Undefined when Graph refused the cursor's link, or the cursor holds none.
    return since ?? { ...fromTheBeginning(await whole()), startedOver: true as const };
  }

  /**
   * One reading of a folder, every page: from its beginning, or from the link
   * the last one ended on. `titled` says the address it starts from gives each
   * message's subject: the items carry it then, and so does the cursor's prefix.
   */
  private async listFrom(
    firstUrl: string,
    folder: MailFolder,
    folderId: string | undefined,
    titled: boolean,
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
          // By its own date (0092 T17). That of a draft is the one of its last save, and says nothing of which one it is.
          ...sentAtOf(m),
          // A draft is one message here through every save, and was received when it was begun. A
          // link stored before this was asked for does not say it, and then that moment counts.
          ...(m.isDraft === true && m.lastModifiedDateTime ? { changedAt: m.lastModifiedDateTime } : {}),
          sourceRef: m.id,
          // On every item of a listing that asked for it, so that "no subject"
          // and "not asked" are never the same thing to the caller.
          ...(titled ? { subject: typeof m.subject === 'string' ? m.subject : '' } : {}),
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

    const nextCursor: SyncCursor = {
      value:
        folderId === undefined
          ? `${titled ? TITLED_CURSOR_PREFIX : CURSOR_PREFIX}${deltaLink}`
          : `${titled ? TITLED_FOLDER_CURSOR_PREFIX : FOLDER_CURSOR_PREFIX}${folderId}|${deltaLink}`,
    };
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

  /**
   * The header lines of a folder's messages, by name, and nothing else of
   * them: the one read the list of who writes to a mailbox makes
   * (`HeaderLineReader`, workplan 0188 T2, ADR-0056).
   *
   * A GET of the folder's messages, oldest first, selecting the id, the
   * arrival time and `internetMessageHeaders`. Graph gives that property only
   * when it is selected, and then gives EVERY header line of the message: it
   * cannot be narrowed. So each message's lines are cut to the names asked
   * for here, before anything else sees them, and the rest is dropped.
   *
   * In parts: the cursor is the arrival time of the last message read and the
   * ids read at that very time, `graph-headers:{time}|{ids}`. The next
   * reading asks from that time on and passes over those ids, so two
   * messages that arrived in one second are each read once. A form of its
   * own: never a delta link, whose selected fields are fixed and which a pass
   * owns. A cursor that is not of this form reads nothing and answers
   * `cursorRefused`.
   *
   * Through `request`, so every page takes a slot of the shared budget and a
   * 429 waits as Graph asks (hard rule 4).
   */
  async readHeaderLines(folder: MailFolder, options: HeaderLineReadOptions): Promise<HeaderLineReading> {
    const after = readHeaderCursor(options.cursor);
    if (options.cursor !== undefined && after === undefined) {
      return { messages: [], nextCursor: '', more: false, cursorRefused: true };
    }
    const folderId = await this.resolveFolderId(folder.path);
    const limit = Math.max(1, options.limit);
    const from = after?.at ?? (options.since === undefined ? undefined : toTheSecond(options.since));
    const query = [
      `$select=${HEADERS_SELECT}`,
      `$orderby=${encodeURIComponent('receivedDateTime asc')}`,
      `$top=${Math.min(limit, HEADERS_PAGE)}`,
      ...(from !== undefined ? [`$filter=${encodeURIComponent(`receivedDateTime ge ${from}`)}`] : []),
    ];
    const what = `Graph mail: reading the header lines of "${folder.path}"`;

    const messages: MessageRead[] = [];
    let lastAt = after?.at;
    let idsAtLast = new Set(after?.ids ?? []);
    let more = false;
    let next: string | undefined = `${this.scope}/mailFolders/${folderId}/messages?${query.join('&')}`;
    while (next !== undefined && !more) {
      const res = await this.request({
        // Only on this connection's origin (RSK-01 F18, `graph-link.ts`).
        url: linkOnOrigin(next, this.baseUrl, what),
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.status !== 200) {
        throw new MailReadRefused(graphFailure(`${what} failed`, res, MAIL_FACE), res.status);
      }
      const page = JSON.parse(res.body) as GraphPage<GraphMessageHeaders>;
      for (const m of page.value) {
        if (after !== undefined && m.receivedDateTime === after.at && after.ids.includes(m.id)) continue;
        if (messages.length >= limit) {
          more = true;
          break;
        }
        messages.push(headerLinesRead(m, options.names));
        if (m.receivedDateTime !== undefined) {
          if (m.receivedDateTime !== lastAt) {
            lastAt = m.receivedDateTime;
            idsAtLast = new Set();
          }
          idsAtLast.add(m.id);
        }
      }
      next = page['@odata.nextLink'];
    }
    return { messages, nextCursor: headerCursor(lastAt ?? from, [...idsAtLast]), more };
  }

  /**
   * One message's header lines again, by the reference `readHeaderLines` gave
   * it. Null when Graph no longer has the message under that id (404): it was
   * moved or deleted. Any other answer is Graph's refusal and travels as one.
   */
  async readHeaderLinesOf(ref: string, names: ReadonlyArray<string>): Promise<MessageRead | null> {
    if (!ref.startsWith(HEADER_REF_PREFIX) || ref.length === HEADER_REF_PREFIX.length) return null;
    const id = ref.slice(HEADER_REF_PREFIX.length);
    const res = await this.request({
      url: `${this.scope}/messages/${encodeURIComponent(id)}?$select=${HEADERS_SELECT}`,
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) return null;
    if (res.status !== 200) {
      throw new MailReadRefused(
        graphFailure('Graph mail: reading the header lines of one message failed', res, MAIL_FACE),
        res.status,
      );
    }
    return headerLinesRead(JSON.parse(res.body) as GraphMessageHeaders, names);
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

/**
 * A SEARCH FOLDER IS NO FOLDER (2026-12-31). It shows mail that lies in other folders, picked by a
 * question its owner once asked, and Graph lists it among the rest: *"The returned collection
 * includes any mail search folders directly under the root"*, each marked by its type
 * (https://learn.microsoft.com/en-us/graph/api/user-list-mailfolders?view=graph-rest-1.0, read
 * 2026-12-31). Its mail comes along from the folder it lies in, and is counted there.
 */
function isSearchFolder(folder: GraphMailFolder): boolean {
  return folder['@odata.type']?.endsWith('.mailSearchFolder') === true;
}

/** A folder as the walk met it: by its id and its name, and the one it lies in. */
interface FoundFolder {
  readonly id: string;
  readonly name: string;
  readonly above?: FoundFolder;
  readonly is: Omit<MailFolder, 'path'>;
}

const namesOf = ({ name, above }: FoundFolder): string[] => [...(above ? namesOf(above) : []), name];
const slashIn = (one: FoundFolder): boolean => namesOf(one).some((name) => name.includes('/'));
const withADash = (name: string): string => name.replaceAll('/', '-');

/**
 * A path for each folder that is no other folder's (0092 T12, 2026-12-31).
 *
 * A path is names with a slash between, and Outlook takes a slash in a name. So *Invoices
 * 2023/2024* had the path of a folder *2024* in *Invoices 2023*. With both there, the id of the
 * one stood in for the other's: one was read twice, and nothing of the other was copied.
 *
 * The folder that is the path has it. One that only reads like it keeps it as well where no
 * other does, since the ledger knows its mail by it. Else its name gets a dash for the slash,
 * and a number where that is a folder too. In the new account it is called by its name with a
 * dash, one folder and not a folder in a folder (`MailFolder.place`).
 */
function pathsOf(found: ReadonlyArray<FoundFolder>): ReadonlyMap<FoundFolder, string> {
  const paths = new Map<FoundFolder, string>();
  const taken = new Set<string>();
  const give = (one: FoundFolder, path: string): void => {
    paths.set(one, path);
    taken.add(path);
  };
  // In the order of the walk, so a folder has its path before the ones that lie in it.
  const under = ({ above }: FoundFolder, name: string): string => (above ? `${paths.get(above)!}/${name}` : name);
  for (const one of found) if (!slashIn(one)) give(one, under(one, one.name));
  for (const one of found) {
    if (!slashIn(one)) continue;
    const dashed = under(one, withADash(one.name));
    let path = under(one, one.name);
    if (taken.has(path)) path = dashed;
    for (let n = 2; taken.has(path); n += 1) path = `${dashed} (${n})`;
    give(one, path);
  }
  return paths;
}

/** What a reading of header lines selects: the id, the arrival time, and the lines (0188 T2). */
const HEADERS_SELECT = 'id,receivedDateTime,internetMessageHeaders';
/** Messages a page of such a reading asks for at most: each carries all its header lines. */
const HEADERS_PAGE = 100;
const HEADER_CURSOR_PREFIX = 'graph-headers:';
const HEADER_REF_PREFIX = 'graph:';

/** A time as Graph writes `receivedDateTime`: to the second, in UTC. */
function toTheSecond(at: Date): string {
  return at.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Where a reading of header lines ended: the last arrival time read, and the ids read at that time. */
function headerCursor(at: string | undefined, ids: ReadonlyArray<string>): string {
  return `${HEADER_CURSOR_PREFIX}${at ?? ''}|${ids.join(',')}`;
}

/** The cursor of an earlier reading of header lines, or undefined for none or one that is not of this form. */
function readHeaderCursor(cursor: string | undefined): { at: string | undefined; ids: ReadonlyArray<string> } | undefined {
  if (cursor === undefined || !cursor.startsWith(HEADER_CURSOR_PREFIX)) return undefined;
  const bar = cursor.indexOf('|', HEADER_CURSOR_PREFIX.length);
  if (bar === -1) return undefined;
  const at = cursor.slice(HEADER_CURSOR_PREFIX.length, bar);
  if (at !== '' && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(at)) return undefined;
  const ids = cursor.slice(bar + 1);
  return { at: at === '' ? undefined : at, ids: ids === '' ? [] : ids.split(',') };
}

/** A listed message's header lines, cut to the names asked for: everything else Graph sent ends here. */
function headerLinesRead(m: GraphMessageHeaders, names: ReadonlyArray<string>): MessageRead {
  const all: HeaderLine[] = [];
  for (const line of m.internetMessageHeaders ?? []) {
    if (typeof line.name === 'string' && typeof line.value === 'string') all.push({ name: line.name, value: line.value });
  }
  return {
    lines: onlyTheLinesRead(all, names),
    ...(typeof m.receivedDateTime === 'string' ? { receivedAt: m.receivedDateTime } : {}),
    ref: `${HEADER_REF_PREFIX}${m.id}`,
  };
}

function hostnameOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).hostname;
  } catch {
    return 'unknown';
  }
}

/** When it was sent (`MailItem.sentAt`), where the listing says it: a link stored by a release before alpha.61 did not ask for it. */
function sentAtOf({ isDraft, sentDateTime }: GraphMessage): Pick<MailItem, 'sentAt'> {
  const sentAt = isDraft === true ? undefined : inSeconds(sentDateTime);
  return sentAt === undefined ? {} : { sentAt };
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
        // Text, or none. Anything else is refused and nothing is sent (`textBodyOf`).
        body: textBodyOf(options, 'The Microsoft mail source'),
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
