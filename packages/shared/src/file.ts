// Copyright 2026 The Ownpace authors (Apache-2.0)
/** WebDAV file model for migration. */

import type { FileBody } from './file-body.ts';

/** File permissions (simplified). */
export interface FilePermissions {
  readonly read: boolean;
  readonly write: boolean;
  readonly execute?: boolean;
}

/**
 * Normalized file/folder item.
 * The `path` is the natural key (idempotency anchor); content is hashed from file content.
 */
export interface FileItem {
  /** Relative path within the sync root - the natural key. */
  readonly path: string;
  /** File name (basename), if available. */
  readonly name?: string;
  /** Whether this is a directory. */
  readonly isDirectory: boolean;
  /** File size in bytes (0 for directories). */
  readonly size: number;
  /**
   * The source's OWN content hash, in the source's own algorithm. NOT SHA-256.
   *
   * This line said "Content hash (SHA-256)" until 2026-09-09, and four of the
   * five sources that populate it publish something else:
   *
   *   google-drive-source.ts   Google's MD5
   *   box-file-source.ts       Box's SHA-1
   *   dropbox-file-source.ts   Dropbox's content_hash (SHA-256 over the
   *                            SHA-256 of each 4 MiB block — not a plain one)
   *   graph-drive-source.ts    quickXorHash, or the item's cTag when Graph
   *                            publishes no hash — and a cTag is a change
   *                            token, not a hash of anything
   *   archive-file-source.ts   our own SHA-256, used there as an item identity
   *
   * `webdav-source.ts` never sets it, because DAV publishes an ETag rather
   * than a content hash.
   *
   * So a value here is comparable ONLY with another value from the SAME
   * source. It is not comparable across sources, and — the trap the old
   * wording set — it is not comparable with `item.content_hash` in the ledger,
   * which is always OUR hash of the bytes we actually fetched
   * (`fileContentHash`, injected at `dav-sync.ts`). Writing
   * `item.contentHash === ledgerRow.contentHash` reads as obviously correct
   * and is a silent, permanent false negative for every Drive, Box, Dropbox
   * and OneDrive file.
   *
   * Nothing on the sync path reads it. Change detection is `classifyKnownItem`
   * (`domain-sync.ts`), which decides on the collection and then
   * `sourceVersion` — never on a hash. The one reader anywhere is
   * `archive-file-source.ts`, whose value is its own and whose use is identity
   * rather than comparison. Kept rather than removed for that reader, and
   * because a source's own hash is the right raw material for anything that
   * later wants to avoid a download.
   *
   * Empty for directories.
   */
  readonly contentHash?: string;
  /** Last modified time (ISO 8601). */
  readonly modifiedAt: string;
  /**
   * When the file itself was last changed, on the computer of whoever wrote it, where
   * the source says that apart from `modifiedAt` (0058 T12, 2026-12-31). Dropbox,
   * OneDrive and Box hold it beside the moment the file was put in the account. A
   * photo of 2009 that was uploaded last week is from 2009 to its owner.
   *
   * A copy is given this date (`dateForTheCopy`), and nothing decides on it: an edit is
   * detected by `etag`, and a window goes by `modifiedAt`.
   */
  readonly contentModifiedAt?: string;
  /** Created time (ISO 8601), if available. */
  readonly createdAt?: string;
  /**
   * The source's VERSION of this file — what `sourceVersion` reads
   * (`dav-sync.ts`), and so the only thing that makes an edit at the source
   * reach the copy. `classifyKnownItem` rewrites a known file when this
   * changes and SKIPS one that has none.
   *
   * WebDAV fills it with the server's ETag. The four API sources — Drive,
   * OneDrive, Box, Dropbox — filled nothing until 2026-09-22, so a file edited
   * after its first copy was never copied again, on every one of them, with
   * nothing reported. They now fill it through `fileVersion`. Like
   * `contentHash`, comparable only with another value from the same source.
   */
  readonly etag?: string;
  /** MIME type (for files). */
  readonly mimeType?: string;
  /** Permissions (if available). */
  readonly permissions?: FilePermissions;
  /** Owner information (if available). */
  readonly owner?: string;
  /** Group information (if available). */
  readonly group?: string;
  /** Source reference (opaque handle for fetching). */
  readonly sourceRef: string;
  /**
   * The paths this item would have under the source's OTHER export policies
   * (workplan 0042 T8 (b)).
   *
   * Only a document whose name the export decides has any: a Google Doc called
   * `Report` is `Report` when refused, `Report.docx` under Office, `Report.odt`
   * under OpenDocument. The path is the natural key, so switching the policy
   * lists the same document under a new key. These are what let a pass close
   * the failure it left under the old one. Never the item's current path, and
   * absent for every file whose name is its own.
   */
  readonly formerPaths?: ReadonlyArray<string>;
  /**
   * What pairs this item across a rename or a move when its bytes may not
   * (workplan 0042 T10, the owner's decision of 2026-09-23): the source's own
   * id, which a rename does not change.
   *
   * Set only for a document a provider exports: a Google document, whose
   * every pass copies a fresh export, and two exports of an unchanged document
   * are not byte-identical once the format is a zip; and, since workplan 0150
   * T3, a Dropbox Paper doc, whose exports nobody promised are the same twice. Where they still are (PDF, SVG), the pair is recorded as
   * a bytes pair, as before. For every other file the bytes pair a rename, as
   * ADR-0030 has always done, and this stays absent.
   */
  readonly sourceIdentity?: string;
}

/**
 * A file's version for `FileItem.etag`, from what an API source already
 * lists: the provider's own content hash where it keeps one, else the last
 * modification time.
 *
 * The hash first because it moves only when the bytes do — a rename, a share
 * or a star leaves it alone, so none of those costs a download and a rewrite.
 * The time for what has no hash: Drive keeps none for a native Doc, which has
 * no bytes until it is exported, and an edit to it shows nowhere else.
 *
 * Nothing at all when the source gave neither, rather than a constant: a
 * version that never changes would claim every later pass "unchanged" with
 * the confidence of a real comparison.
 */
export function fileVersion(
  contentHash: string | undefined,
  modifiedAt: string | undefined,
): { readonly etag?: string } {
  if (contentHash) return { etag: `hash:${contentHash}` };
  if (modifiedAt) return { etag: `modified:${modifiedAt}` };
  return {};
}

/** File/folder with raw content. */
export interface RawFileItem {
  readonly item: FileItem;
  readonly content?: Uint8Array; // Only present for files, not directories
  /**
   * The bytes WITHOUT holding them — a size and a way to read (see
   * `FileBody`).
   *
   * Beside `content` rather than instead of it, and a source supplies one or
   * the other. Small files stay buffered, which is simpler and is what almost
   * every file is; a large one arrives as a body, and then nothing between the
   * source and the target ever holds the whole of it. The ceiling this removes
   * is the runner's RAM, which is not a property of the file, the customer or
   * the provider — and crossing it killed the process rather than failing the
   * item.
   *
   * A consumer that reads `content` alone still works on every source that has
   * not moved; one that must handle both reads `content ?? body`, and a target
   * that cannot stream refuses above `MAX_BUFFERED_FILE_BYTES` rather than
   * trying.
   */
  readonly body?: FileBody;
  /**
   * These bytes are a RENDERING THIS PRODUCT ASKED FOR, not a file the customer
   * stored — ADR-0046, workplan 0042 T7.
   *
   * Set only by a source that asked a provider to render something that has no
   * bytes of its own: Google Drive's `files.export` branch and, since workplan
   * 0150 T4, Dropbox's `files/export`, and nothing else. It changes how `contentHash` is computed, and the NARROWNESS
   * is the whole safety argument.
   *
   * WHY IT MATTERS. A Google Doc has no bytes; the export comes back in a
   * rebuilt zip container every time, so hashing the whole file sees a change
   * on every pass and the migration rewrites every document nightly. Hashing
   * the container's PARTS instead settles that. But a `.zip` a CUSTOMER stored
   * must keep being compared by its bytes, because for that file the container
   * IS the content — its member order and timestamps are data they own, and
   * normalising them away would hide a real change.
   *
   * So this flag is the line between the two, and it is set by the one place
   * that knows: the code that asked for the rendering. Nothing infers it from
   * a file extension, and nothing may start.
   */
  readonly rendering?: true;
  /**
   * The same word, as the pass hands it on to the writer: this is an export that was made for us, so it has other bytes each
   * time. A writer that finds a file under its name holds the two against each other by their parts (0058 T23). Not
   * `rendering` itself, which would change the fingerprint on the row: the pass does not hand that one on, so these rows have
   * the fingerprint of the bytes that were sent, and the check before the switch finds those bytes in the new account.
   */
  readonly madeForUs?: true;
}

/** File folder/collection. */
export interface FileFolder {
  /** Folder path. */
  readonly path: string;
  /** Human-readable name. */
  readonly name?: string;
  /** Folder description. */
  readonly description?: string;
  /** Quota information (if available). */
  readonly quota?: {
    readonly used: number;
    readonly available?: number;
  };
}

/** Sync result for a file. */
export interface FileSyncResult {
  readonly path: string;
  readonly action: 'created' | 'updated' | 'skipped' | 'error';
  readonly targetPath?: string;
  readonly error?: string;
}

/**
 * The date a copy of a file is given: the file's own, or else that of its last change
 * in the account. Undefined where the source has neither (0058 T12).
 *
 * THE FIRST DAY OF 1970 IS NO DATE. A source without one says so with that day, and
 * Nextcloud refuses to write a file that is given it.
 */
export function dateForTheCopy(item: Pick<FileItem, 'modifiedAt' | 'contentModifiedAt'>): Date | undefined {
  for (const said of [item.contentModifiedAt, item.modifiedAt]) {
    const at = said === undefined ? Number.NaN : Date.parse(said);
    if (at > 86_400_000) return new Date(at);
  }
  return undefined;
}
