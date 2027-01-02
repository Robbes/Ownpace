// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Dropbox as a file source (workplan 0055).
 *
 * MODELLED ON THE GOOGLE DRIVE SOURCE, deliberately — the decisions that
 * connector wrote down apply unchanged, and diverging from them silently is
 * how two file sources come to mean different things by "migrated":
 *
 *  - **No delta.** Dropbox's `list_folder/continue` cursor reports the WHOLE
 *    subtree's changes, and `FileSource.listSince` is per folder with one
 *    cursor per folder — the same mismatch that made Drive's `changes.list`
 *    wrong to use (0026 T1's lesson). So every pass lists the folder, the
 *    natural key plus the ledger provide idempotency, and the second pass
 *    creates nothing. Slower than a delta and CORRECT, in that order.
 *  - **`removed` is never populated**, but the tombstones ARE read: Dropbox
 *    states a path's deleted state outright (`include_deleted`), and
 *    `listTrashedPaths` below turns that into the `trashed` evidence class —
 *    the same bin read Drive and WebDAV have. Absence-counting still covers
 *    what the tombstones cannot say, and a tombstone that cannot be NAMED is
 *    counted rather than dropped (see `TrashListing`).
 *  - **The path is the natural key**, made of the names of the folders and the
 *    file (`namedPaths`), RELATIVE to the configured root — the same tree lands
 *    the same way whichever root carried it. `sourceRef` is Dropbox's own `id`,
 *    stable across renames, which is how `fetch` finds the bytes and how
 *    relocations correlate.
 *
 * `content_hash` is Dropbox's block hash — stable per content, compared only
 * against itself across passes (the same contract Drive's md5 has): unchanged
 * files are never re-sent, changed ones are updated.
 */

import type {
  FailureCategory,
  FileFolder,
  FileItem,
  FileSource,
  ListOptions,
  PermissionGrant,
  PermissionListing,
  RawFileItem,
  SyncCursor,
  TokenProvider,
  TrashListing,
  UnreadableItem,
} from '@openmig/shared';
import {
  DROPBOX_PAPER_POLICIES,
  DROPBOX_SHARING_NEEDS_A_PERMISSION,
  fileSharingLine,
  fileVersion,
  log,
  markNeedsDecision,
  notReadListing,
  notReadSaid,
  whyNotRead,
  withFailureCategory,
  withoutTrailing,
} from '@openmig/shared';
import { fetchWithRateLimitRetry } from './http-rate-limit.ts';
import { linkGrant, memberGrants, opensForSomebody, whoMayDoWhat, type SharedThing } from './dropbox-shares.ts';
import type {
  DropboxEntry,
  DropboxExportOnly,
  DropboxFileItem,
  DropboxFileSourceConfig,
  DropboxLink,
  DropboxLinks,
  DropboxListFolderResponse,
  DropboxMembers,
  DropboxPaperFormat,
  DropboxPaperPolicy,
  DropboxSharedFolder,
  DropboxSharedFolders,
  DropboxTransport,
} from './dropbox-file-source.types.ts';
// The seam's threshold, not DAV's — every connector that moves to `FileBody`
// decides at the same size, or a file of a given size behaves differently
// depending on where it came from. It is defined in `webdav-source.ts` because
// DAV was the first connector to move; #874 lifts it into `@openmig/shared`
// beside `MAX_BUFFERED_FILE_BYTES` and re-exports it from here, so this import
// keeps resolving either way and can be retargeted when that lands.
import { STREAM_FILES_LARGER_THAN_BYTES } from './webdav-source.ts';
import { splitByWindow } from './file-window.ts';
import { flooredFetch } from '@openmig/shared/tls-floor';

/** What the transport hands back — named so `download()` can promise it. */
type DropboxResponse = Awaited<ReturnType<DropboxTransport>>;

const DEFAULT_API_BASE = 'https://api.dropboxapi.com/2';
const DEFAULT_CONTENT_BASE = 'https://content.dropboxapi.com/2';

/**
 * THE KINDS DROPBOX CALLS PAPER (workplan 0150 T2), by the extension it lists
 * them under, and the words a person reads for each.
 */
const PAPER_KINDS: ReadonlyMap<string, string> = new Map([
  ['paper', 'Paper doc'],
  ['papert', 'Paper template'],
]);

/**
 * The suffix a Paper doc arrives under in each format (workplan 0150 D4): it
 * is APPENDED, so `Notes.paper` arrives as `Notes.paper.md`, as Drive's
 * `Budget.xls` arrives as `Budget.xls.xlsx`. Replacing it would put a Paper
 * doc and a real `Notes.md` on one key, which the ledger cannot hold.
 */
const PAPER_SUFFIX: Readonly<Record<DropboxPaperFormat, string>> = {
  markdown: '.md',
  html: '.html',
};

/** Every policy a Paper doc's name can come from, `refuse` first (0150 T3 (b)). */
const EVERY_PAPER_POLICY: ReadonlyArray<DropboxPaperPolicy> = DROPBOX_PAPER_POLICIES;

/**
 * A FILE DROPBOX HANDS OVER ONLY AS AN EXPORT, REFUSED BY NAME (workplan 0150
 * T5 and T6 (a); the owner's decisions D1, D5, D6 and D9, 2026-09-26).
 *
 * Until this, a Paper doc went to `files/download` like any file, and Dropbox
 * answered 409 `unsupported_file`. That came back as a bare `Error`, with no
 * stated category, so the row read `source_refused` (*"the old account would
 * not hand this over"*), and with no decision mark, so it was tried on five
 * passes and then waited on a person without being parked (0150 T1, read on
 * the owner's migration).
 *
 * Now the listing says so first (`is_downloadable: false`), and this is thrown
 * before any download, split the way Drive's `NativeFileRefused` is, by
 * whether a setting would change the answer:
 *
 *  - `policy_refused` for a kind Dropbox exports. Dropbox would hand the file
 *    over as an export, and this migration asked for none: no format is chosen
 *    for its kind (D1), or the one chosen is not among the formats Dropbox
 *    offers for this file. So the destination was never asked. A Paper doc is
 *    always this (D9). Its remedy on the Failures page is Dropbox's own
 *    sentence, chosen by the migration's source. A Paper doc under a chosen
 *    format Dropbox offers is not refused: it is exported (0150 T3, T4).
 *  - `source_refused` for a kind Dropbox offers no export for (D5): no setting
 *    will ever make a file of it.
 *
 * Both are decisions, so the file is parked on its first attempt and never
 * counts toward a pass's 25 failures in a row (T6 (a)).
 */
export class DropboxNativeRefused extends Error {
  constructor(name: string, kind: string, exportable: boolean, notOffered?: DropboxPaperFormat) {
    const paper = PAPER_KINDS.get(kind);
    let category: FailureCategory;
    let message: string;
    if (paper && notOffered) {
      category = 'policy_refused';
      message =
        `"${name}" is a Dropbox ${paper}, and Dropbox does not offer it as ${notOffered}, the ` +
        'format this migration exports Paper docs in, so nothing was copied. Choose another ' +
        'format under Export format for Paper docs, or leave it behind.';
    } else if (paper) {
      category = 'policy_refused';
      // NAMES THE SCREEN, as Drive's sentence does (0150 T3 (d)): from T3 on
      // a Paper doc has a setting that changes the answer, and the owner
      // reading this row finds it by those words on the migration's page.
      message =
        `"${name}" is a Dropbox ${paper}: it has no file to copy until Dropbox exports one, and ` +
        'this migration is set not to export Paper docs. Choose a format under Export format for ' +
        'Paper docs, and the next pass copies it in that format and closes this line, or leave ' +
        'it behind.';
    } else if (exportable) {
      category = 'policy_refused';
      message =
        `"${name}" is a document Dropbox keeps in a format of its own` +
        (kind ? ` (.${kind})` : '') +
        '. Dropbox hands one over only as an export, and this service does not export these ' +
        'yet, so nothing was copied. Export it from Dropbox yourself, or leave it behind.';
    } else {
      category = 'source_refused';
      message =
        `"${name}" cannot be downloaded from Dropbox, and Dropbox offers no export for it, so ` +
        'there is no file to copy. Accept leaving it behind.';
    }
    super(message);
    this.name = 'DropboxNativeRefused';
    markNeedsDecision(this);
    withFailureCategory(category, this);
  }
}

/** A name in a folder of this source; the top one is ''. */
const inFolder = (folder: string, name: string): string => (folder === '' ? name : `${folder}/${name}`);

/** The name's extension, lower-cased and without the dot; '' when it has none. */
function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

/**
 * What a listing says about a file Dropbox hands over only as an export, and
 * what this migration does with it: the format it is exported in, or none.
 */
function exportOnlyOf(entry: DropboxEntry, policy: DropboxPaperPolicy): DropboxExportOnly {
  const info = entry.export_info;
  const formats = [
    ...new Set(
      [info?.export_as, ...(info?.export_options ?? [])].filter(
        (format): format is string => typeof format === 'string' && format !== '',
      ),
    ),
  ];
  const kind = extensionOf(entry.name);
  const chosen = PAPER_KINDS.has(kind) && policy !== 'refuse' ? policy : undefined;
  if (chosen === undefined) return { kind, formats };
  // Checked against the file's own offer, as rclone does: a format the kind
  // offers in general may still be missing for one file.
  return formats.includes(chosen) ? { kind, formats, exportAs: chosen } : { kind, formats, notOffered: chosen };
}

/**
 * The name a file arrives under when `policy` is in force (0150 T3 (b)): its
 * own, or with the format's suffix appended when that policy exports it. The
 * name is part of the natural key, so the listing, `formerPaths` and the
 * tombstones all ask this one function.
 */
function nameUnder(entry: DropboxEntry, policy: DropboxPaperPolicy): string {
  if (entry.is_downloadable !== false) return entry.name;
  const exportAs = exportOnlyOf(entry, policy).exportAs;
  if (exportAs === undefined) return entry.name;
  const suffix = PAPER_SUFFIX[exportAs];
  return entry.name.toLowerCase().endsWith(suffix) ? entry.name : `${entry.name}${suffix}`;
}

/** The `.tag` of a Dropbox error body, when it is JSON that has one. */
function dropboxErrorTag(body: string): string | undefined {
  try {
    const tag = (JSON.parse(body) as { error?: { '.tag'?: unknown } }).error?.['.tag'];
    return typeof tag === 'string' ? tag : undefined;
  } catch {
    return undefined;
  }
}

/** Dropbox's own summary of an error, or the answer as it came. */
function dropboxErrorSummary(body: string): string {
  try {
    const { error_summary: summary } = JSON.parse(body) as { error_summary?: unknown };
    return typeof summary === 'string' && summary !== '' ? summary : body;
  } catch {
    return body;
  }
}

/** An answer of Dropbox's that was no yes: its words as the message, and what a caller can tell apart beside them. */
class DropboxAnswered extends Error {
  readonly status: number;
  readonly tag: string | undefined;
  /** What Dropbox said, without what it was asked (`whyNotRead`). */
  readonly said: string;
  constructor(message: string, status: number, body: string) {
    super(message);
    this.status = status;
    this.tag = dropboxErrorTag(body);
    this.said = dropboxErrorSummary(body);
  }
}

/** More things are shared than the list can hold (`listOwnedShareGrants`). */
class MoreIsShared extends Error {}

/** No list goes on for longer than this many pages, as `listPages` holds a folder's. */
const MOST_PAGES = 1000;

/** Every page of a list: `next` asks for the one after, and answers nothing once there is none. */
async function everyPage<Page>(first: Page, next: (page: Page) => Promise<Page> | undefined): Promise<Page[]> {
  const pages = [first];
  for (let following = next(first); following !== undefined; ) {
    if (pages.length >= MOST_PAGES) {
      throw new Error(`Dropbox did not stop paging after ${MOST_PAGES} pages, and a part of a list is not the list.`);
    }
    const page = await following;
    pages.push(page);
    following = next(page);
  }
  return pages;
}

/** These parts as one path, without a slash in front or behind. */
const shownPath = (...parts: ReadonlyArray<string>): string =>
  parts.join('/').split('/').filter((part) => part !== '').join('/');

/**
 * THE ANSWERS DROPBOX GIVES FOR ITS OWN TROUBLE, asked again a few times
 * (2026-09-28). A 500 is *"An error occurred on the Dropbox servers"*, and
 * 502 and 504 come from its edge. One of them, a 500 on `files/list_folder`
 * reading *"unexpected error occurred"*, ended the files for a whole pass of
 * the owner's migration: the listing threw, and nothing asked twice.
 *
 * Every call this source makes only reads, so asking again cannot do anything
 * twice. 429 and 503 are not here: `fetchWithRateLimitRetry` waits those out,
 * as hard rule 4 asks, and until now this connector never used it. It sends
 * them with Node's own `fetch`, as this connector always has: Dropbox's API is
 * a provider's fixed host, never one a tester typed, so the fetch guard lists
 * this file in FIXED_HOSTS rather than asking for `tenantFetch`.
 */
const DROPBOX_OWN_TROUBLE: ReadonlySet<number> = new Set([500, 502, 504]);

/** Asked this many times in all before Dropbox's own trouble is handed back. */
export const DROPBOX_TROUBLE_ATTEMPTS = 4;

/** 1 s, 2 s, 4 s: seven seconds at most, before the answer goes to the caller. */
const troublePauseMs = (attempt: number): number => 1000 * 2 ** (attempt - 1);

/**
 * A transport that stamps each request with a freshly minted Bearer token,
 * waits out a 429 or 503 through `fetchWithRateLimitRetry`, and asks again
 * after Dropbox's own 500, 502 or 504, `DROPBOX_TROUBLE_ATTEMPTS` times in
 * all. The last answer is handed back as it came, so the caller's error
 * quotes Dropbox's own words, as before.
 *
 * `pauseMs` is the wait before each new attempt, for a test to make zero.
 */
export function dropboxTransport(
  tokens: TokenProvider,
  { pauseMs = troublePauseMs }: { readonly pauseMs?: (attempt: number) => number } = {},
): DropboxTransport {
  return async (url, init) => {
    for (let attempt = 1; ; attempt++) {
      const token = await tokens.getToken();
      const response = await fetchWithRateLimitRetry(
        url,
        {
          method: init.method,
          headers: { ...init.headers, Authorization: `Bearer ${token.accessToken}` },
          ...(init.body !== undefined ? { body: init.body } : {}),
        },
        'dropbox',
        flooredFetch,
      );
      if (!DROPBOX_OWN_TROUBLE.has(response.status) || attempt >= DROPBOX_TROUBLE_ATTEMPTS) return response;
      // Read to the end, so the connection can be used again.
      await response.text().catch(() => undefined);
      const wait = pauseMs(attempt);
      log.warn(
        `[dropbox] ${response.status} from ${new URL(url).pathname}; asking again in ${wait}ms ` +
          `(${attempt + 1} of ${DROPBOX_TROUBLE_ATTEMPTS})`,
      );
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  };
}

/**
 * The folder a migration reads, as the API spells one: '' for the whole
 * Dropbox, and '/x/y' for a folder in it. Normalised in one place, so a config
 * saying 'Team' or '/Team/' means the same folder to whoever reads it.
 *
 * The account's own folder — the one the web UI and the desktop client both
 * call "Dropbox" — IS that root. It is not a folder inside it, so typing
 * 'Dropbox' (or '/Dropbox') as the root asks the API for a subfolder that does
 * not exist, and every listing 409s with path/not_found while a connection
 * test rooted at '' sails past it. The alias therefore means the whole
 * account, exactly like ''.
 */
export function dropboxRootPath(rootPath: string | undefined): string {
  const raw = withoutTrailing((rootPath ?? '').trim(), '/');
  if (raw === '' || raw === '/' || /^\/?dropbox$/i.test(raw)) return '';
  return raw.startsWith('/') ? raw : `/${raw}`;
}

export class DropboxFileSource implements FileSource {
  readonly refStaysWithFile = true as const;
  readonly rendersDocuments = true as const;
  private readonly apiBase: string;
  private readonly contentBase: string;
  /** '' (whole Dropbox) or a normalised '/Folder' path. */
  private readonly rootPath: string;
  /** Consume-once memo for `listKeys`, exactly like the Drive source's. */
  private lastListing?: { readonly path: string; readonly keys: ReadonlyArray<string> };
  /** The format Paper docs arrive in, or `refuse` (0150 T3, D1). */
  private readonly paperPolicy: DropboxPaperPolicy;
  /**
   * The Paper docs this migration refuses, by Dropbox id, collected as folders
   * are listed (0150 T3 (d)). Read by the preflight through
   * `nativeRefusals()`, as Drive's count is.
   */
  private readonly refusedPaper = new Set<string>();

  private readonly transport: DropboxTransport;
  constructor(
    transport: DropboxTransport,
    config: DropboxFileSourceConfig = {},
  ) {
    this.transport = transport;
    this.apiBase = (config.apiBaseUrl ?? DEFAULT_API_BASE).replace(/\/$/, '');
    this.contentBase = (config.contentBaseUrl ?? DEFAULT_CONTENT_BASE).replace(/\/$/, '');
    this.rootPath = dropboxRootPath(config.rootPath);
    // Refusing is the default (D1): of the two ways to be wrong, only "your
    // Paper docs did not migrate, and here is why" is one an owner can act on.
    // A value this source does not know stops it here, naming the ones it
    // does, rather than being read as one of them.
    const paper = config.nativeFilePolicies?.paper ?? 'refuse';
    if (!EVERY_PAPER_POLICY.includes(paper)) {
      throw new Error(
        `Unknown format for Paper docs: ${JSON.stringify(paper)}. Use one of ${EVERY_PAPER_POLICY.join(', ')}.`,
      );
    }
    this.paperPolicy = paper;
  }

  private async rpc(path: string, arg: unknown, context?: string): Promise<unknown> {
    const response = await this.transport(`${this.apiBase}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(arg),
    });
    if (!response.ok) {
      // Dropbox's own words, verbatim and truncated — its error bodies name
      // the exact `.tag` path that failed, which is the actionable part.
      const text = await response.text().catch(() => '(no body)');
      // A 409 naming `path` is Dropbox for "that folder is not there". When
      // it is the ROOT that is missing, say so in the operator's terms — the
      // stored rootPath is the only addressable thing they can fix, and the
      // bare `.tag` body does not mention it (the bug report of 2026-09-25:
      // a mapping rooted at '/Dropbox' 409s on every pass while the Test
      // button, rooted at '', passes — the sentence here is what tells the
      // two apart).
      const rootMissing =
        context !== undefined &&
        response.status === 409 &&
        /"path"|"not_found"/.test(text);
      throw new DropboxAnswered(
        `Dropbox answered ${response.status} on ${path}: ${text.slice(0, 300)}` +
          (rootMissing
            ? ` — the root folder configured for this connection ("${context}") does not exist ` +
              'in this Dropbox. Leave the root path empty for the whole account; the folder ' +
              'named "Dropbox" in the web view IS the account root and needs no path.'
            : ''),
        response.status,
        text,
      );
    }
    return response.json();
  }

  /**
   * A LISTING, A PAGE AT A TIME: `list_folder` + continue (workplan 0150 T1).
   *
   * The two readers of the WHOLE tree, `listFolders` and `listTrashedPaths`,
   * walk these pages and keep only what they need: the folders, and the
   * tombstones' paths. They used to gather every entry into one array first.
   * On the owner's account that is 55,245 files, and for the bin read every
   * tombstone Dropbox still keeps as well, on a pass machine of half a
   * gigabyte. The bin read runs only on a pass that reached every folder, and
   * of what such a pass holds at its end it held the most. It was suspected
   * first when every pass of the owner's migration was killed for memory, but
   * those passes died while copying, of an upload that kept each file whole
   * (`STREAMED_REQUEST_INIT`), and none reached it (T1, T8).
   */
  private async *listPages(
    path: string,
    recursive: boolean,
    include: { readonly deleted?: true; readonly whoItIsSharedWith?: true } = {},
  ): AsyncGenerator<ReadonlyArray<DropboxEntry>> {
    // The hint applies only when the listing targets a NON-EMPTY configured
    // ROOT — an empty root is the API's own spelling and cannot mis-root; a
    // 409 on a subfolder is a genuinely deleted folder, not a mis-rooting.
    const context = path === this.rootPath && this.rootPath !== '' ? this.rootPath : undefined;
    let page = (await this.rpc(
      'files/list_folder',
      {
        path,
        recursive,
        limit: 1000,
        ...(include.deleted ? { include_deleted: true } : {}),
        ...(include.whoItIsSharedWith ? { include_has_explicit_shared_members: true } : {}),
      },
      context,
    )) as DropboxListFolderResponse;
    yield page.entries;
    let hops = 0;
    while (page.has_more) {
      if (++hops > 1000) {
        throw new Error(
          'Dropbox listing did not stop paging after 1000 continues — refusing to treat a ' +
            'partial listing as the folder.',
        );
      }
      page = (await this.rpc('files/list_folder/continue', {
        cursor: page.cursor,
      })) as DropboxListFolderResponse;
      yield page.entries;
    }
  }

  /** One folder's listing, whole, for `listSince`, which hands its items on. */
  private async listAll(path: string): Promise<DropboxEntry[]> {
    const entries: DropboxEntry[] = [];
    for await (const page of this.listPages(path, false)) entries.push(...page);
    return entries;
  }

  /**
   * Each folder's path by the one Dropbox compares (`path_lower`), as the last `listFolders` read them.
   */
  private folderPaths: ReadonlyMap<string, string> = new Map();

  /**
   * THE FOLDERS' PATHS, MADE OF THEIR OWN NAMES (0055 T4, 2026-12-31).
   *
   * Dropbox makes no difference between capitals, and in the path it shows of a file (`path_display`)
   * only the last part is sure to be right. Its own people advise on their forum to make the path of the
   * name of each part. So of a folder renamed from *photos* to *Photos* the files still said *photos*, and
   * at a Nextcloud, where the two are not one, they stood in a folder of that name beside the right one,
   * which stayed empty.
   *
   * A folder's own entry has its own name right. So each path is that of the folder it is in, and its
   * name. An entry without a `path_lower`, or in a folder that the read did not name, goes by what it shows.
   */
  private namedPaths(folders: ReadonlyArray<DropboxEntry>): Map<string, string> {
    const byLower = new Map(folders.flatMap((entry) => (entry.path_lower ? [[entry.path_lower, entry] as const] : [])));
    const rootDepth = this.rootPath.split('/').length;
    const paths = new Map<string, string>();
    const pathOf = (lower: string): string | undefined => {
      if (lower.split('/').length <= rootDepth) return '';
      const entry = byLower.get(lower);
      const known = paths.get(lower);
      if (known !== undefined || entry === undefined) return known;
      const parent = pathOf(lower.slice(0, lower.lastIndexOf('/')));
      const path = parent === undefined ? this.relativePath(entry) : inFolder(parent, entry.name);
      if (path) paths.set(lower, path);
      return path;
    };
    for (const lower of byLower.keys()) pathOf(lower);
    return paths;
  }

  /**
   * Where something that was deleted stood: in its folder by the name that has now, or in the nearest one
   * that is still there. What is gone with it goes by what Dropbox shows.
   */
  private pathOfDeleted({ path_lower: lower, path_display: display }: DropboxEntry): string | undefined {
    const compared = lower?.split('/') ?? [];
    const shown = display?.split('/') ?? [];
    if (compared.length !== shown.length) return undefined;
    for (let at = compared.length - 1; at > 0; at -= 1) {
      const folder = this.folderPaths.get(compared.slice(0, at).join('/'));
      if (folder !== undefined) return inFolder(folder, shown.slice(at).join('/'));
    }
    return undefined;
  }

  /** Display path → root-relative natural-key path. */
  private relativePath(entry: DropboxEntry): string | undefined {
    const display = entry.path_display;
    if (!display) return undefined;
    const relative = this.rootPath === '' ? display : display.slice(this.rootPath.length);
    return relative.replace(/^\//, '');
  }

  async listFolders(): Promise<ReadonlyArray<FileFolder>> {
    const out: FileFolder[] = [{ path: '' }];
    // Page by page, keeping the folders only (see `listPages`).
    const folders: DropboxEntry[] = [];
    for await (const page of this.listPages(this.rootPath, true)) {
      for (const entry of page) if (entry['.tag'] === 'folder') folders.push(entry);
    }
    this.folderPaths = this.namedPaths(folders);
    for (const entry of folders) {
      // The top folder is in its own listing, with nothing left for a path. It is the first one here.
      const path = (entry.path_lower === undefined ? undefined : this.folderPaths.get(entry.path_lower)) ?? this.relativePath(entry);
      if (path) out.push({ path, name: entry.name });
    }
    return out;
  }

  /**
   * THE CHEAP QUESTION, for a probe (2026-09-02, the owner's whole-Dropbox
   * test). `listFolders` above is one recursive listing of the WHOLE tree —
   * every file and folder under the root, 1000 entries a page — which is what
   * a pass needs and what a Test cannot afford: the owner's Dropbox took
   * longer than the browser's 30 s, the API kept walking, and the connection
   * appeared minutes later. This asks the top level only, non-recursive, and
   * stops after `maxPages` pages; past the cap the count is a floor and
   * `truncated` says so, rather than a walk that outlives the person asking.
   */
  /**
   * HOW MUCH THE DROPBOX HOLDS (2026-09-02, beside the owner's "GB in
   * Drive"): one `users/get_space_usage` — the bytes in use, and the
   * allocation where Dropbox states one. A team allocation reports the
   * team's total; `bytes` is this account's own use either way. For the
   * Measured line, never for a pass.
   */
  async spaceUsage(): Promise<{ bytes: number; allocated?: number }> {
    const usage = (await this.rpc('users/get_space_usage', null)) as {
      used?: number;
      allocation?: { '.tag'?: string; allocated?: number };
    };
    if (typeof usage.used !== 'number') {
      throw new Error("Dropbox's space usage answered without a `used` figure.");
    }
    const allocated = usage.allocation?.allocated;
    return { bytes: usage.used, ...(typeof allocated === 'number' ? { allocated } : {}) };
  }

  async listTopLevelFolders(
    maxPages = 5,
  ): Promise<{ folders: ReadonlyArray<FileFolder>; truncated: boolean }> {
    const folders: FileFolder[] = [{ path: '' }];
    let page = (await this.rpc(
      'files/list_folder',
      {
        path: this.rootPath,
        recursive: false,
        limit: 1000,
      },
      this.rootPath || undefined,
    )) as DropboxListFolderResponse;
    let pages = 1;
    for (;;) {
      for (const entry of page.entries) {
        if (entry['.tag'] !== 'folder') continue;
        const path = this.relativePath(entry);
        if (path) folders.push({ path, name: entry.name });
      }
      if (!page.has_more) return { folders, truncated: false };
      if (pages >= maxPages) return { folders, truncated: true };
      page = (await this.rpc('files/list_folder/continue', {
        cursor: page.cursor,
      })) as DropboxListFolderResponse;
      pages += 1;
    }
  }

  /**
   * The folder's files, metadata only.
   *
   * WITH A WINDOW (`options.since`, workplan 0170 §4.2): `list_folder` has no
   * date filter, so the folder is listed whole and a file modified before
   * `since` goes back as `unmarked` (`splitByWindow`). Such a listing is kept
   * out of the `listKeys` memo (`ListOptions`). The cursor is the same
   * sentinel, never read back.
   */
  async listSince(
    folder: FileFolder,
    _cursor?: SyncCursor,
    options?: ListOptions,
  ): Promise<{
    items: ReadonlyArray<RawFileItem>;
    nextCursor: SyncCursor;
    unreadable?: number;
    unreadableItems?: ReadonlyArray<UnreadableItem>;
    unmarked?: ReadonlyArray<RawFileItem>;
  }> {
    const apiPath = folder.path === '' ? this.rootPath : `${this.rootPath}/${folder.path}`;
    const listed: RawFileItem[] = [];
    // A file without a path has no key, and one without an id cannot be asked
    // for: handed over for the pass to record (2026-12-23), not left out.
    const unreadableItems: UnreadableItem[] = [];
    for (const entry of await this.listAll(apiPath)) {
      if (entry['.tag'] !== 'file') continue;
      const item = this.toFileItem(entry, folder.path);
      if (item) listed.push({ item });
      else {
        unreadableItems.push({
          ref: entry.id ?? entry.path_display ?? entry.name,
          name: entry.name,
          error: new Error('Dropbox listed this file without its path or its id, so it was not copied.'),
        });
      }
    }
    // For `listKeys`, asked immediately after for the same folder — same
    // listing, so the two cannot disagree about what is there. Never under a
    // window (`ListOptions`), and cleared then, so no earlier memo answers.
    this.lastListing =
      options?.since === undefined ? { path: folder.path, keys: listed.map((i) => i.item.path) } : undefined;
    return {
      ...splitByWindow(listed, options?.since),
      ...(unreadableItems.length > 0 ? { unreadable: unreadableItems.length, unreadableItems } : {}),
      // Deliberately not a delta token (see the module comment).
      nextCursor: { value: `full-listing:${folder.path}` },
    };
  }

  /** The complete key set — what makes moves detectable at all (ADR-0030). */
  async listKeys(folder: FileFolder): Promise<ReadonlyArray<string>> {
    const memo = this.lastListing;
    this.lastListing = undefined;
    if (memo && memo.path === folder.path) return memo.keys;
    const listed = await this.listSince(folder);
    this.lastListing = undefined;
    return listed.items.map((i) => i.item.path);
  }

  /**
   * Root-relative paths of Dropbox's TOMBSTONES (`FileSource.listTrashedPaths`)
   * — positive deletion evidence, added after the first slice deliberately
   * left it out (workplan 0055 T3b, built as this follow-up).
   *
   * `list_folder` with `include_deleted` answers a `.tag: "deleted"` entry
   * for a path whose latest state is deleted — Dropbox's equivalent of a
   * recycle bin (deleted files stay restorable for the account's retention
   * window, and the tombstone lists exactly that window). A path that was
   * deleted and re-created answers as its live file, not a tombstone, so
   * this never contradicts the listing.
   *
   * The evidence class this feeds is `trashed` (the owner threw it away and
   * could still restore it), the same class as Drive's bin read — NOT
   * `reported`: a tombstone is a bin state, not a sync answer. Folder
   * tombstones ride along; a directory path no ledger file row holds
   * resolves to nothing downstream, exactly like Drive's out-of-scope
   * entries.
   */
  async listTrashedPaths(): Promise<TrashListing> {
    const out = new Set<string>();
    let unnameable = 0;
    // Page by page, keeping the tombstones' paths only (see `listPages`): the
    // whole account's live entries come through this listing too.
    for await (const page of this.listPages(this.rootPath, true, { deleted: true })) {
      for (const entry of page) {
        if (entry['.tag'] !== 'deleted') continue;
        // The listing is already rooted, so an entry Dropbox gave no
        // `path_display` for is not out of scope — it is one we cannot name
        // (see `TrashListing`). Counted, not dropped.
        if (!entry.path_display) {
          unnameable += 1;
          continue;
        }
        const path = this.pathOfDeleted(entry) ?? this.relativePath(entry);
        if (!path) continue;
        out.add(path);
        // A DELETED PAPER DOC, UNDER THE NAME IT ARRIVED BY (0150 T3 (b)). A
        // tombstone carries neither `is_downloadable` nor `export_info`, only
        // the fields every entry has, so this is the one place the kind is read
        // from the extension. Its row holds the name the export gave it, so
        // that name is evidence too. A key no row holds resolves to nothing.
        const exportAs = PAPER_KINDS.has(extensionOf(entry.name)) && this.paperPolicy !== 'refuse' ? this.paperPolicy : undefined;
        if (exportAs !== undefined && !entry.name.toLowerCase().endsWith(PAPER_SUFFIX[exportAs])) {
          out.add(`${path}${PAPER_SUFFIX[exportAs]}`);
        }
      }
    }
    return {
      paths: [...out],
      unnameable,
      // A file that moved leaves one behind as well.
      ofNames: true,
      ...(unnameable > 0
        ? {
            reason:
              `Dropbox listed ${unnameable} tombstone(s) with no path_display, so where they ` +
              'used to live cannot be named. Those deletions stay on absence-counting and ' +
              'cannot be applied.',
          }
        : {}),
    };
  }

  /**
   * The shared folders this account can see (the 0049/0051 browse, Dropbox's
   * turn) — `sharing/list_folders`, paged, read-only, NEVER used by a pass: a
   * migration's root is a written-down decision. A MOUNTED shared folder
   * lives in the account's tree (its `path_lower` says where) and migrates as
   * ordinary content already; the browse answers "which path do I put in
   * rootPath?" without archaeology. An unmounted one is listed with no path —
   * shown so the owner knows it exists, mountable only from Dropbox itself.
   *
   * Needs the `sharing.read` scope beside the two files scopes; an app
   * created without it gets Dropbox's own refusal verbatim, naming the scope.
   */
  async listSharedFolders(): Promise<
    ReadonlyArray<{ id: string; name: string; path?: string }>
  > {
    return (await this.sharedFolders()).map((folder) => ({
      id: folder.shared_folder_id,
      name: folder.name,
      ...(folder.path_lower ? { path: folder.path_lower } : {}),
    }));
  }

  /** Every shared folder this account has, its own and other people's, as Dropbox lists them. */
  private async sharedFolders(): Promise<DropboxSharedFolder[]> {
    const pages = await everyPage(
      (await this.rpc('sharing/list_folders', { limit: 1000 })) as DropboxSharedFolders,
      ({ cursor }) =>
        cursor ? (this.rpc('sharing/list_folders/continue', { cursor }) as Promise<DropboxSharedFolders>) : undefined,
    );
    return pages.flatMap((page) => page.entries);
  }

  /** Who is in one shared folder. */
  private async membersOfFolder(id: string): Promise<DropboxMembers[]> {
    return everyPage(
      (await this.rpc('sharing/list_folder_members', { shared_folder_id: id, limit: 1000 })) as DropboxMembers,
      ({ cursor }) =>
        cursor ? (this.rpc('sharing/list_folder_members/continue', { cursor }) as Promise<DropboxMembers>) : undefined,
    );
  }

  /** Who one file is shared with by itself. Who has it through its folder stands on the folder. */
  private async membersOfFile(id: string): Promise<DropboxMembers[]> {
    return everyPage(
      (await this.rpc('sharing/list_file_members', { file: id, include_inherited: false })) as DropboxMembers,
      ({ cursor }) =>
        cursor ? (this.rpc('sharing/list_file_members/continue', { cursor }) as Promise<DropboxMembers>) : undefined,
    );
  }

  /** Every link this account made. Dropbox gives a cursor with the last page too, so `has_more` says whether to go on. */
  private async links(): Promise<DropboxLink[]> {
    const pages = await everyPage((await this.rpc('sharing/list_shared_links', {})) as DropboxLinks, (page) => {
      if (!page.has_more) return undefined;
      if (!page.cursor) throw new Error('Dropbox said that it has more links, and not where they go on.');
      return this.rpc('sharing/list_shared_links', { cursor: page.cursor }) as Promise<DropboxLinks>;
    });
    return pages.flatMap((page) => page.links);
  }

  /** Whether something at this path is in the folder this migration reads, or holds that folder. */
  private concernsThisMigration(lower: string): boolean {
    const root = this.rootPath.toLowerCase();
    return root === '' || lower === root || lower.startsWith(`${root}/`) || root.startsWith(`${lower}/`);
  }

  /**
   * The path of a shared thing as Dropbox shows it. Made of each folder's own
   * name, as the copy's path is (`namedPaths`), so that a press for the new
   * account finds the copy. Above this migration's folder no name was listed,
   * and the path that Dropbox shows is all there is.
   */
  private shownBy(
    folders: ReadonlyArray<DropboxEntry>,
  ): (thing: { readonly lower: string; readonly name?: string; readonly display?: string | undefined }) => string {
    const root = this.rootPath.toLowerCase();
    const begins = folders.find((entry) => entry.path_lower === root);
    const top = begins ? shownPath((begins.path_display ?? '').slice(0, -begins.name.length), begins.name) : shownPath(this.rootPath);
    const named = this.namedPaths(folders);
    return ({ lower, name, display }) => {
      if (root !== '' && lower === root) return top;
      const folder = named.get(lower);
      if (folder !== undefined) return shownPath(top, folder);
      const cut = lower.lastIndexOf('/');
      const parent = lower.slice(0, cut);
      const last = name ?? display?.slice(display.lastIndexOf('/') + 1) ?? lower.slice(cut + 1);
      const above = parent === root ? '' : named.get(parent);
      return above === undefined ? shownPath(display ?? `${parent}/${last}`) : shownPath(top, above, last);
    };
  }

  /**
   * EVERYTHING THIS ACCOUNT SHARES OF WHAT THIS MIGRATION READS (workplan 0055
   * T6; ADR-0032), for the Sharing page and the report, as the Drive source
   * lists it under the same name.
   *
   * FROM THREE PLACES, because Dropbox keeps them apart:
   *
   *  1. the folders the account shares, each with the people, the groups and
   *     the invitees in it. One that somebody else shares with this account is
   *     theirs to share again, and so is a file in it. A pass copies them, so the
   *     answer says that there are some (`fromOthers`), and whether one of those
   *     files is shared by itself too (`apartInTheirs`): Dropbox marks it, and
   *     does not say who shared it;
   *  2. the files that are shared by themselves. Dropbox has no list of those,
   *     so the whole tree is listed with a mark on each, page by page, which
   *     takes minutes on a large Dropbox (`listPages`);
   *  3. the links, by which whoever has one gets in (`dropbox-shares.ts`).
   *
   * ONLY WHAT IS IN THIS MIGRATION'S FOLDER, where it has one, and a folder
   * around it: whoever can open that one can open this. A folder that the
   * account shares and took out of its own Dropbox has no path there, so no
   * pass copies it and it is left out. So is a link whose path Dropbox does not
   * say: it gives one only for the account's own links, to what is in its
   * Dropbox.
   *
   * A PART OF IT IS NO LIST. One question that Dropbox refuses, or more than
   * `maxSharedItems` things, and the answer is that it was not read, never the
   * part that was. What is shared is counted before anybody in it is asked
   * for, so that a refusal over the number costs few requests.
   *
   * A FOLDER CAN BE KEPT APART from the one around it, in a team's Dropbox:
   * whoever is on the outer one is not on it by that. They are listed with the
   * outer folder as somebody who could not open all of it. And where the
   * migration began at the inner one, or in it, the outer one's people are not
   * listed at all: they never had what is copied.
   *
   * `missing_scope` is told apart (`needs`): this sign-in was not given the
   * right to read it, which is no fault, and which somebody can still give. So
   * is a sign-in that was taken back or has run out.
   */
  async listOwnedShareGrants(options: { readonly maxSharedItems?: number } = {}): Promise<PermissionListing> {
    const most = options.maxSharedItems ?? 500;
    try {
      return { kind: 'listed', ...(await this.ownShares(most)) };
    } catch (err) {
      const answered = err instanceof DropboxAnswered ? err : undefined;
      if (answered?.status === 401 && answered.tag === 'missing_scope') {
        return { ...notReadListing(notReadSaid(DROPBOX_SHARING_NEEDS_A_PERMISSION)), needs: 'permission' };
      }
      if (err instanceof MoreIsShared) {
        return notReadListing(
          notReadSaid({
            en: `more than ${most} files and folders are shared, and this list cannot hold that many. A part of them would read as all there is`,
            nl: `er zijn meer dan ${most} bestanden en mappen gedeeld, en zoveel kan deze lijst niet bevatten. Een deel zou lijken alsof dat alles is`,
          }),
          fileSharingLine('Dropbox', { moreThan: most }),
        );
      }
      log.warn(`[dropbox] who it is shared with was not read: status ${answered?.status ?? 'none'}`);
      const en = err instanceof Error ? err.message : String(err);
      const why = whyNotRead(err);
      if (why === 'signIn') {
        return { ...notReadListing(notReadSaid({ en, nl: 'de verbinding met dit account is verlopen' })), needs: 'signIn' };
      }
      if (why === 'again') {
        return notReadListing(
          notReadSaid({ en, nl: 'Dropbox liet nu niet lezen met wie u deelt. Probeer het later opnieuw' }),
          fileSharingLine('Dropbox', 'again'),
        );
      }
      // The one folder that this migration copies has another name now, or was thrown away.
      if (this.rootPath !== '' && answered?.status === 409 && /\bnot_found\b/.test(en)) {
        return notReadListing(
          notReadSaid({ en, nl: 'de map die deze migratie kopieert, staat niet meer in Dropbox' }),
          fileSharingLine('Dropbox', 'gone'),
        );
      }
      return notReadListing(notReadSaid({ en, nl: `het antwoord van Dropbox was: ${why.said}` }), fileSharingLine('Dropbox', why));
    }
  }

  private async ownShares(most: number): Promise<Omit<Extract<PermissionListing, { readonly kind: 'listed' }>, 'kind'>> {
    const things = new Set<string>();
    const count = (lower: string): void => {
      things.add(lower);
      if (things.size > most) throw new MoreIsShared();
    };

    const shared = await this.sharedFolders();
    const own = shared.filter((folder) => folder.access_type?.['.tag'] === 'owner');
    const others = shared.filter((folder) => !own.includes(folder));
    const somebodyElses = new Set(others.map((folder) => folder.shared_folder_id));
    const copiedToo = others.some((folder) => folder.path_lower !== undefined && this.concernsThisMigration(folder.path_lower));
    // Anything that Dropbox does not call inherited is taken for kept apart.
    const keptApart = shared.filter((folder) => (folder.access_inheritance?.['.tag'] ?? 'inherit') !== 'inherit' && folder.path_lower !== undefined);
    const root = this.rootPath.toLowerCase();
    const isIn = (lower: string, outer: string): boolean => lower.startsWith(`${outer}/`);
    const folders = own.flatMap((folder) => {
      const lower = folder.path_lower;
      if (lower === undefined || !this.concernsThisMigration(lower)) return [];
      // Around this migration's folder, with one between them that is kept apart: nobody had it by this one.
      const between = isIn(root, lower) && keptApart.some(({ path_lower: at = '' }) => isIn(at, lower) && (at === root || isIn(root, at)));
      return between ? [] : [{ ...folder, path_lower: lower }];
    });
    for (const folder of folders) count(folder.path_lower);

    const links = (await this.links()).flatMap((link) =>
      link.path_lower !== undefined && this.concernsThisMigration(link.path_lower) && opensForSomebody(link)
        ? [{ link, lower: link.path_lower }]
        : [],
    );
    for (const { lower } of links) count(lower);

    const names: DropboxEntry[] = [];
    const exported = new Map<string, string>();
    const files: Array<{ readonly id: string; readonly name: string; readonly lower: string }> = [];
    let apartInTheirs = false;
    for await (const page of this.listPages(this.rootPath, true, { whoItIsSharedWith: true })) {
      for (const entry of page) {
        if (entry['.tag'] === 'folder') names.push(entry);
        // A Paper document has the name that its copy gets (0150 T3 (b)).
        if (entry.path_lower !== undefined && entry.is_downloadable === false) exported.set(entry.path_lower, nameUnder(entry, this.paperPolicy));
        if (entry['.tag'] !== 'file' || entry.has_explicit_shared_members !== true) continue;
        if (somebodyElses.has(entry.sharing_info?.parent_shared_folder_id ?? '')) {
          apartInTheirs = true;
          continue;
        }
        if (!entry.id || !entry.path_lower) throw new Error('Dropbox listed a shared file without its id or its path.');
        count(entry.path_lower);
        files.push({ id: entry.id, name: nameUnder(entry, this.paperPolicy), lower: entry.path_lower });
      }
    }

    const shown = this.shownBy(names);
    const grants: PermissionGrant[] = [];
    const asked = new Map<string, Promise<DropboxMembers[]>>();
    const membersOf = (id: string): Promise<DropboxMembers[]> => {
      const members = asked.get(id) ?? this.membersOfFolder(id);
      asked.set(id, members);
      return members;
    };
    for (const { shared_folder_id, path_lower: lower, path_display: display } of folders) {
      const thing: SharedThing = { on: shown({ lower, display }), lower, isContainer: true, id: { shared_folder_id } };
      const inside = [];
      for (const folder of keptApart.filter(({ path_lower: at = '' }) => isIn(at, lower))) {
        // Who is on one that is somebody else's is theirs to say. Then nobody is known to be on it.
        inside.push(whoMayDoWhat(own.includes(folder) ? await membersOf(folder.shared_folder_id) : []));
      }
      grants.push(...memberGrants(thing, await membersOf(shared_folder_id), inside));
    }
    for (const { id, name, lower } of files) {
      const thing: SharedThing = { on: shown({ lower, name }), lower, isContainer: false, id: { id } };
      grants.push(...memberGrants(thing, await this.membersOfFile(id)));
    }
    for (const { link, lower } of links) {
      grants.push(linkGrant({ on: shown({ lower, name: exported.get(lower) ?? link.name }), lower, isContainer: link['.tag'] === 'folder' }, link));
    }
    return { grants, ...(copiedToo ? { fromOthers: true as const } : {}), ...(apartInTheirs ? { apartInTheirs: true as const } : {}) };
  }

  /**
   * The one download, issued fresh each time it is called.
   *
   * Called once for a buffered read and once per `open()` for a streamed one —
   * which is the point: a body must be RE-OPENABLE, because a retry after a
   * half-written upload starts from the beginning and a stream that has been
   * consumed cannot. Nothing is cached here, deliberately.
   */
  private async download(item: FileItem, ref: string): Promise<DropboxResponse> {
    const response = await this.transport(`${this.contentBase}/files/download`, {
      method: 'POST',
      headers: {
        // The download endpoint takes its argument in a HEADER; a body would
        // be rejected. The id form is used because it survives renames.
        'Dropbox-API-Arg': JSON.stringify({ path: ref }),
      },
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '(no body)');
      // THE ANSWER THE OWNER'S MIGRATION MET (0150 T1), for a file the listing
      // did not mark: 409 `unsupported_file` is Dropbox's *"This file type
      // cannot be downloaded directly; use export instead."* It is stated as
      // the same refusal, so a listing that carried no `is_downloadable`
      // still parks the file by name. Any other answer stays an ordinary
      // failure, retried and read from its words.
      if (response.status === 409 && dropboxErrorTag(text) === 'unsupported_file') {
        const name = item.name ?? item.path;
        throw new DropboxNativeRefused(name, extensionOf(name), true);
      }
      throw new Error(
        `Dropbox refused the download of "${item.path}" (${response.status}): ${text.slice(0, 300)}`,
      );
    }
    return response;
  }

  /**
   * One export, in the format the listing settled on (0150 T4): Dropbox's
   * `files/export`, on the content host, its argument in a header as the
   * download's is, the file named by its id.
   *
   * The route is marked a preview by Dropbox (D2). The one answer a setting
   * changes, `invalid_export_format`, is stated as the refusal a setting
   * would lift. Every other refusal, `retry_error` and `non_exportable`
   * among them, stays an ordinary failure, retried and read from Dropbox's
   * own words.
   */
  private async exportBytes(
    item: FileItem,
    ref: string,
    kind: string,
    format: DropboxPaperFormat,
  ): Promise<Uint8Array> {
    const response = await this.transport(`${this.contentBase}/files/export`, {
      method: 'POST',
      headers: { 'Dropbox-API-Arg': JSON.stringify({ path: ref, export_format: format }) },
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '(no body)');
      if (response.status === 409 && dropboxErrorTag(text) === 'invalid_export_format') {
        const exported = item.name ?? item.path;
        const suffix = PAPER_SUFFIX[format];
        const listed = exported.endsWith(suffix) ? exported.slice(0, -suffix.length) : exported;
        throw new DropboxNativeRefused(listed, kind, true, format);
      }
      throw new Error(
        `Dropbox refused the export of "${item.path}" as ${format} (${response.status}): ${text.slice(0, 300)}`,
      );
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  async fetch(item: FileItem): Promise<RawFileItem> {
    // A FILE DROPBOX HANDS OVER ONLY AS AN EXPORT (0150 T5), refused here,
    // before any download and before the size below chooses between a buffer
    // and a stream. A streamed file is downloaded inside `open()`, under the
    // destination's write, where a refusal would be recorded as the
    // destination's. The listing has already said so, so no request is spent
    // asking.
    const exportOnly = (item as DropboxFileItem).exportOnly;
    if (exportOnly && exportOnly.exportAs === undefined) {
      throw new DropboxNativeRefused(
        item.name ?? item.path,
        exportOnly.kind,
        exportOnly.formats.length > 0,
        exportOnly.notOffered,
      );
    }
    const ref = item.sourceRef;
    if (!ref) {
      throw new Error(`No Dropbox file id recorded for "${item.path}" — cannot fetch it.`);
    }

    /**
     * A PAPER DOC IN THE FORMAT THE MIGRATION CHOSE (workplan 0150 T4).
     *
     * Before the size below, and always buffered. The listing's size is the
     * `.paper` file's, not the export's, which is unknown until Dropbox has
     * made it. A body promises its size before a byte is read (the target
     * sends it as `Content-Length`), so an export never streams: it is read
     * whole, and the item carries the export's own length, as Drive's does.
     */
    if (exportOnly?.exportAs !== undefined) {
      const bytes = await this.exportBytes(item, ref, exportOnly.kind, exportOnly.exportAs);
      return {
        item: { ...item, size: bytes.byteLength },
        content: bytes,
        // Bytes this product asked Dropbox to render, not a file the owner
        // stored (ADR-0046): a rename is paired by the id, not by these.
        rendering: true,
      };
    }

    /**
     * A LARGE FILE ARRIVES AS A BODY, NOT AS BYTES (workplan 0120 T5).
     *
     * Below the threshold nothing changes: most files are small and a buffer
     * is simpler than the machinery. Above it, holding the file was the whole
     * ceiling — a file larger than the runner's RAM killed the process
     * mid-pass, with no failure row and no sentence, which from a customer's
     * side is a migration that stops on one file and never says which.
     *
     * The threshold is the LISTING's size (`entry.size`, which `toFileItem`
     * carries onto the item), because it is the only figure available before
     * the download starts. Dropbox reports it exactly for every file, so
     * unlike a provider that estimates, the branch here is taken on the same
     * number the target will be told to expect.
     */
    if (item.size > STREAM_FILES_LARGER_THAN_BYTES) {
      return {
        item,
        body: {
          sizeBytes: item.size,
          open: async () => {
            const response = await this.download(item, ref);
            if (!response.body) {
              // A 200 with no body, on a file the listing gave a size to.
              // Returning an empty stream here would write an empty file and
              // record it as a copy — the worst outcome available to this
              // code, so it is a throw and not a `?? empty`.
              throw new Error(
                `Dropbox answered ${response.status} for "${item.path}" with no body to read.`,
              );
            }
            return response.body;
          },
        },
      };
    }

    const response = await this.download(item, ref);
    return { item, content: new Uint8Array(await response.arrayBuffer()) };
  }

  private toFileItem(entry: DropboxEntry, folder: string): DropboxFileItem | undefined {
    if (!this.relativePath(entry) || !entry.id) return undefined;
    // In the folder that was asked for, under its own name: of the folders in `path_display` the
    // capitals are not sure (`namedPaths`).
    const listed = inFolder(folder, entry.name);
    // THE NAME IS CHOSEN HERE, AT LISTING (0150 T3 (b)). The sync loop writes
    // under the listed path and keeps only the bytes `fetch` returns, so an
    // export's name has to be the item's before anything is fetched. The path
    // ends in the name, so the suffix is appended to both.
    const name = nameUnder(entry, this.paperPolicy);
    const path = `${listed}${name.slice(entry.name.length)}`;
    const formerPaths = this.formerPathsOf(entry, listed, path);
    const paper = entry.is_downloadable === false && PAPER_KINDS.has(extensionOf(entry.name));
    const exportOnly = entry.is_downloadable === false ? exportOnlyOf(entry, this.paperPolicy) : undefined;
    // COUNTED FOR THE CONFIRM SCREEN (0150 T3 (d), D5): a Paper doc refused
    // here, under `refuse` or in a format its file does not offer, is one a
    // format chosen now would carry. By id, so a folder listed twice counts
    // each doc once. No other kind is counted: no format carries it.
    if (paper && exportOnly?.exportAs === undefined) this.refusedPaper.add(entry.id);
    return {
      path,
      name,
      ...(formerPaths.length > 0 ? { formerPaths } : {}),
      isDirectory: false,
      size: entry.size ?? 0,
      // Dropbox's block hash: stable per content, compared against itself
      // across passes — the same contract Drive's md5 carries.
      ...(entry.content_hash ? { contentHash: entry.content_hash } : {}),
      // The version an edit is detected by — see `FileItem.etag`. Absent
      // until 2026-09-22, so a Dropbox file edited after its first copy was
      // never copied again.
      ...fileVersion(entry.content_hash, entry.server_modified),
      modifiedAt: entry.server_modified ?? entry.client_modified ?? new Date(0).toISOString(),
      // The file's own date, which Dropbox shows and the copy is given.
      ...(entry.client_modified ? { contentModifiedAt: entry.client_modified } : {}),
      // The source's own handle — stable across renames, unlike the path.
      sourceRef: entry.id,
      // AND WHAT PAIRS A RENAMED PAPER DOC (0150 T3 (b), D8), as it pairs a
      // renamed Google document: its bytes are an export made every time it
      // is copied, which nobody promised is the same twice. The id is: a
      // rename does not change it.
      ...(paper ? { sourceIdentity: entry.id } : {}),
      // Marked here, where Dropbox says so (0150 T5): exported by `fetch` in
      // the format settled on here, or refused by it. Only an explicit
      // `false`: absent is how every file listed before, and `download` still
      // states the refusal if Dropbox then answers with it.
      ...(exportOnly !== undefined ? { exportOnly } : {}),
    };
  }

  /**
   * The Paper docs this migration will refuse, counted over what has been
   * listed so far (0150 T3 (d)): `{ paper: n }`, or `{}` when it listed none.
   * The preflight reads it after walking the tree, as it reads Drive's count,
   * and the confirm screen names it while the format can still be chosen. A
   * Paper template counts as a Paper doc: the same setting decides both.
   *
   * Only what a format would carry is counted, as Drive counts only the files
   * a format would carry (D5). A kind Dropbox offers no export for, and a
   * kind of its own that is not Paper, which no format here exports, stay on
   * the Failures page.
   */
  nativeRefusals(): Readonly<Record<string, number>> {
    return this.refusedPaper.size > 0 ? { paper: this.refusedPaper.size } : {};
  }

  /**
   * The paths this file would have under the OTHER Paper policies (0150
   * T3 (b)), for `FileItem.formerPaths`, as Drive's are for its own. A switch
   * of format lists the file under a key the ledger has not seen, and a row
   * parked under the old key, a refused Paper doc most often, is closed by
   * naming it here. Computed by the same function as the current name.
   */
  private formerPathsOf(entry: DropboxEntry, listed: string, current: string): string[] {
    if (entry.is_downloadable !== false || !PAPER_KINDS.has(extensionOf(entry.name))) return [];
    const paths = new Set<string>();
    for (const policy of EVERY_PAPER_POLICY) {
      if (policy === this.paperPolicy) continue;
      const path = `${listed}${nameUnder(entry, policy).slice(entry.name.length)}`;
      if (path !== current) paths.add(path);
    }
    return [...paths];
  }
}
