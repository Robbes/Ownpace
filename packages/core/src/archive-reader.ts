// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The archive reader seam (workplan 0116 T2).
 *
 * An export is not an account. Google hands a person a Takeout archive and Apple
 * hands them a Data & Privacy download, and in both cases the thing this product
 * is given is **a file with a date on it** rather than a service to ask. This
 * interface is where that difference is absorbed, so that everything downstream —
 * placement, idempotency, the manifest, the measure — is written once and works
 * for every export.
 *
 * **A third export is a new reader and nothing else.** Adding Meta, Dropbox or
 * Microsoft must not touch placement, idempotency, the measure or the wizard. If
 * it does, the seam is in the wrong place and this file is what should change.
 *
 * ## Three rules that live here and nowhere else
 *
 * **1. De-duplication is the READER's job.** Takeout ships one photo once per
 * album folder *and* once per year folder, so a caller that iterated the archive
 * naively would write the same image four times. `items()` yields one record per
 * DISTINCT item, with every folder it appeared in carried on that one record.
 * Pushing this to the caller would mean each of placement, the measure and the
 * ledger re-deriving it, and the first one to forget would be a silent
 * duplication nobody counted.
 *
 * **2. The hash is SHA-256 over the item's bytes, exactly as the file domain
 * computes it.** This is the rule most easily got wrong and the most expensive to
 * get wrong. A person may migrate their Drive live AND import a Takeout archive
 * of the same files; if the two routes disagree about an item's `contentHash`,
 * the archive import writes a second copy of every file the live route already
 * carried, and the ledger cannot tell they are the same bytes. Same bytes, same
 * hash, whichever door they came through.
 *
 * **3. What the provider knew is preserved verbatim.** `metadata` is an opaque
 * bag, copied rather than interpreted, because the reader cannot know which of
 * Takeout's sidecar fields a later task will need and a lossy read is not
 * recoverable — the archive's link expires.
 *
 * ## Opening can fail, and the failure is never a "no"
 *
 * A truncated download, a part that was never fetched, a password-protected zip:
 * these are the common case here, not the exception. They mean **"we could not
 * open this"** and must reach the surfaces as `unknown` with the reason, never as
 * a measured `no` (0106 T3a's three-state rule — an unknown never constrains a
 * tick, and telling somebody they have no photos because a download was cut
 * short would be the worst possible answer).
 *
 * `open()` throws `ArchiveUnreadable` for exactly that case, so the caller can
 * tell it apart from a bug.
 */

/** Where an archive is. The credential of an archive connection is a LOCATION. */
export interface ArchiveLocation {
  /** Which export this is, and therefore which reader opens it. */
  readonly provider: ArchiveProvider;
  /**
   * Where to read it from. A local path on the appliance, or a path inside a
   * file source we already read (a Drive, a Dropbox) — resolved by the caller
   * before it gets here, because the reader's job is the archive's INSIDE.
   */
  readonly path: string;
  /**
   * How many parts the PERSON says the export came in (workplan 0171 §2.3).
   * A missing part cannot be seen from the files Apple delivers, so a reader
   * that is told a number refuses when it finds fewer. Absent: not asked, and
   * nothing is counted.
   */
  readonly parts?: number;
}

/**
 * The exports this product can read.
 *
 * A union rather than a string, because `provider` is not decoration: it selects
 * the reader and it decides which sentences the surfaces show. It is the field
 * that stops an Apple card promising Google's two-monthly schedule.
 *
 * DECLARED IN SHARED SINCE T1, and re-exported here so nothing that imported it
 * from this seam has to move. The list was born beside the reader, which was
 * right while the reader was its only consumer; the wizard, `SourceConfig` and
 * the create door's refusal are three more, and `packages/shared` is the only
 * package all four can reach. A second copy of this array is the exact drift
 * `PROVIDER_ACCOUNT_DOMAINS` exists to prevent one layer up.
 */
import { ARCHIVE_PROVIDERS, type ArchiveProvider } from '@openmig/shared';
export { ARCHIVE_PROVIDERS, type ArchiveProvider };

/** An opened archive. Opaque to the caller; the reader's own bookkeeping. */
export interface ArchiveHandle {
  readonly provider: ArchiveProvider;
  /** Released by the caller when done — a reader may hold file descriptors. */
  close(): Promise<void>;
}

/** One DISTINCT item in an archive. */
export interface ArchiveItem {
  /**
   * SHA-256 over the item's bytes, hex. Rule 2 above: the same value the file
   * domain computes for the same bytes, so a live migration and an archive
   * import of one file agree that it is one file.
   */
  readonly contentHash: string;
  /**
   * Where this item should land, relative to the import root — the natural key,
   * the same anchor the file domain uses.
   */
  readonly path: string;
  readonly sizeBytes: number;
  /**
   * EVERY folder the archive filed this item under, not the first one. Takeout
   * puts a photo in each of its albums and in its year; all of them are what the
   * person organised, and placement decides what to do with that.
   */
  readonly folders: ReadonlyArray<string>;
  /**
   * WHERE PLACEMENT PUTS IT (workplan 0116 T5; 0112 §3). The folders the
   * PERSON made — an album, a folder in their Drive — and never the provider's
   * own filing on top of them. Takeout's `Photos from 2019` is Google's index
   * of the library rather than anything the person organised, so a photo that
   * is in an album is written under the album and not under its year as well;
   * `folders` keeps carrying everything the archive said, for the manifest.
   *
   * A photo in NO album has the year folder as the only home the export gave
   * it, and lands there — the alternative is thousands of files flat at the
   * root, where two cameras' `IMG_0001.jpg` from different years collide.
   *
   * A subset of `folders`, never empty for Takeout. Empty means the item sits
   * at the root of the import. An item in several albums is written once
   * under each — 0112's decision 5, copy per album, bytes being cheap next to
   * a target-specific link.
   */
  readonly placeIn: ReadonlyArray<string>;
  /** When the provider says the item was created, if the archive says at all. */
  /** ISO 8601, matching `FileItem.createdAt`'s convention. */
  readonly createdAt?: string;
  /**
   * WHICH OF THE THREE THINGS THIS IS (workplan 0116 T7, §4's decision).
   *
   * Google Photos ships an edited photo as a second file beside the original
   * and a motion photo as an MP4 beside the JPEG. The owner's decision of
   * 2026-09-04 is that each is a DISTINCT ITEM with its own bytes and its own
   * hash — not an attribute of one record — because Google Photos shows the
   * edited version by default, so a single-record design would write the
   * original and silently discard the version the person means by "my photo".
   *
   * The consequence has to be reported rather than discovered: **the item
   * count legitimately EXCEEDS what the provider tells the person they have.**
   * A three-thousand-photo library can measure as four thousand items. This
   * field is what lets the measure break that down instead of showing one
   * number that reads as an error and costs a support ticket.
   *
   * `original` is the default and the honest answer for any export whose
   * shape gives no reason to say otherwise — an archive with no such
   * convention has originals and nothing else, rather than unknowns.
   */
  readonly kind: ArchiveItemKind;
  /**
   * The item this one belongs to, by `path`, when it is an edit or a clip of
   * another (§4). Absent on an original, and absent on a derivative whose
   * original is not in the archive — which happens, and is not an error: a
   * person can delete an original in Photos and keep the edit.
   */
  readonly relatedTo?: string;
  /**
   * What the provider knew, verbatim and uninterpreted (rule 3). Read by
   * placement and the manifest; never by the sync's decisions.
   */
  readonly metadata: Readonly<Record<string, unknown>>;
}

/**
 * The three things an export's file can be.
 *
 * A closed list rather than a boolean pair, so a fourth (a burst? a RAW
 * sidecar?) is a compile error at every `switch` rather than a silent fall
 * into `original` — the fan-out lesson this repository keeps re-learning.
 */
export const ARCHIVE_ITEM_KINDS = ['original', 'edited', 'motion'] as const;
export type ArchiveItemKind = (typeof ARCHIVE_ITEM_KINDS)[number];

/** What an archive holds, answered without reading every byte of it. */
export interface ArchiveSummary {
  readonly items: number;
  readonly bytes: number;
  readonly folders: number;
  /**
   * `items` BROKEN DOWN by what each one is (workplan 0116 T7).
   *
   * Present so a surface never has to show a bare total that exceeds what
   * Google Photos told the person they have. The three counts sum to `items`
   * — asserted, not assumed, because a breakdown that does not add up is
   * worse than no breakdown: it makes the total look wrong as well.
   */
  readonly byKind: Readonly<Record<ArchiveItemKind, number>>;
  /**
   * The span the archive covers, when it can be known. **An archive is a
   * snapshot with a date** and this is what lets a surface say so; absent when
   * the export carries no dates to derive it from, which is a legitimate answer
   * and not a zero.
   */
  readonly earliest?: string;
  readonly latest?: string;
  /**
   * What the reader deliberately did NOT carry, and how much of it.
   *
   * Google Photos exports the bin like any other album, and the owner's rule
   * (2026-09-21) is that it does not travel. A count rather than silence: a
   * person whose target holds fewer photos than Google showed them is owed the
   * reason, and "45 in the bin, left behind" is a better answer than a
   * discrepancy they have to discover.
   *
   * Absent when nothing was skipped — never a zero pretending to be a fact
   * about an export the reader never bucketed.
   */
  readonly skipped?: {
    readonly folders: ReadonlyArray<string>;
    readonly items: number;
  };
  /**
   * The albums the export carried, with the person's own spelling of each.
   *
   * The folder on disk has already lost characters — Takeout writes
   * `Oud Album'7$#%` as `Oud Album_7$#_` — so the title here is the only
   * place the real name survives. Carried verbatim (0116 T2, rule 3); what a
   * target does with it is the target's decision, not this reader's.
   */
  readonly albums?: ReadonlyArray<{
    readonly folder: string;
    readonly title: string;
    /**
     * The album's metadata carried COMMENTS — so it was shared with somebody.
     *
     * ONE-WAY EVIDENCE, and the asymmetry is the whole point. Present ⟹ the
     * album was shared, because an album nobody can see collects no comments.
     * Absent ⟹ **nothing at all**, and two measured reasons why:
     *
     * - the only comment in the owner's export is his OWN invite message
     *   (`contentOwnerName` is him), so the field exists because he typed
     *   something when sharing. Share without a message and there is no field
     *   — the owner's own observation, 2026-09-21;
     * - `access: "protected"` is no help either. Both his albums carry it and
     *   only one was shared, so it is the default, and he notes it may be
     *   absent on a shared album too. It is not read here for any purpose.
     *
     * So nothing may treat the absence of this flag as "not shared", and
     * classification never depends on either field: an album is an album
     * because it has a `metadata.json`, whatever is inside it.
     *
     * **A share cannot be recreated either way.** The export carries no
     * recipient anywhere: not in the album metadata, not in the report. The
     * person has to re-share on the target themselves, and the guide tells
     * EVERYONE with albums so rather than relying on this flag — which is what
     * makes the under-reporting survivable.
     */
    readonly shareActivity?: true;
    readonly metadata: Readonly<Record<string, unknown>>;
  }>;
}

/**
 * An archive that could not be opened, with the sentence to show.
 *
 * Distinct from a programming error on purpose: the caller renders this as
 * `unknown` with `reason` and must never turn it into a measured `no`.
 */
export class ArchiveUnreadable extends Error {
  /** Declared rather than a constructor parameter property: this repository
   *  compiles with `erasableSyntaxOnly`, which forbids syntax that emits. */
  readonly reason: string;
  /**
   * Fewer parts in the folder than the person said the export came in
   * (workplan 0171 §2.3), as numbers: a screen says it in its reader's
   * language (`account.archiveProvider.apple.fewerParts`, 0171 T2), and
   * `reason` stays the English.
   */
  readonly fewerParts?: { readonly found: number; readonly expected: number };

  constructor(
    reason: string,
    options?: { cause?: unknown; fewerParts?: { readonly found: number; readonly expected: number } },
  ) {
    super(reason, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ArchiveUnreadable';
    this.reason = reason;
    if (options?.fewerParts !== undefined) this.fewerParts = options.fewerParts;
  }
}

/** One implementation per export. See the three rules in this file's header. */
export interface ArchiveReader {
  /** Which export this reader is for — checked against the location. */
  readonly provider: ArchiveProvider;
  /** Throws {@link ArchiveUnreadable} when the archive cannot be opened. */
  open(location: ArchiveLocation): Promise<ArchiveHandle>;
  /** One record per DISTINCT item (rule 1). */
  items(handle: ArchiveHandle): AsyncIterable<ArchiveItem>;
  /** Counts and the date span, for the Measured line before anything moves. */
  summary(handle: ArchiveHandle): Promise<ArchiveSummary>;
  /**
   * The item's bytes, for the import (workplan 0116 T5).
   *
   * The reader knows where they are — which of Takeout's four copies, which
   * entry of a zip — and the caller does not, which is the seam holding:
   * placement asks for content BY THE ITEM, never by a path it would have to
   * know the archive's layout to build. Read on demand, one item at a time
   * inside the sync loop's bounded concurrency, never all at once: an archive
   * is the size of somebody's photo library.
   */
  content(handle: ArchiveHandle, item: ArchiveItem): Promise<Uint8Array>;
  /**
   * The item's bytes as a stream, for a file too large to hold (0120 T5).
   *
   * OPTIONAL, and that is the safe way round: a reader that cannot stream
   * simply omits it, `ArchiveFileSource` keeps buffering for that reader, and
   * `MAX_BUFFERED_FILE_BYTES` still turns "the container died" into a
   * sentence. Requiring it would have made every reader a compile error to
   * gain a capability only some of them have.
   *
   * MUST BE RE-OPENABLE, like every `FileBody.open()`: a retry after a
   * half-written upload starts from the beginning, and a stream that has been
   * consumed cannot. For the Takeout reader that is trivially cheap — an item
   * is a file in a folder, or one member of a zip read by byte range, and
   * re-opening is another read from its first byte, not a second pass over
   * the archive.
   */
  contentStream?(handle: ArchiveHandle, item: ArchiveItem): Promise<ReadableStream<Uint8Array>>;
}
