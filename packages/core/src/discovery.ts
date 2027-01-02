// Copyright 2026 The Ownpace authors (Apache-2.0)

import type { DomainDiscovery, DiscoveryCollection, ListOptions, SyncCursor } from '@openmig/shared';
import { refuseOnceAccessEnded, type AccessEndedNow } from './while-the-organisation-is-open.ts';
import { askingAbout } from '@openmig/shared';

/**
 * Pre-sync discovery (workplan 0013 T1).
 *
 * Counts what a source holds for one domain — **read-only and body-free** — by reusing the same
 * `listFolders()` + metadata-only `listSince()` methods every source connector already implements
 * (mail / calendar / contact / file). It never calls `fetch()`, so no message/file bodies are
 * pulled. Implemented generically (structural over the four source shapes) rather than as a
 * per-connector method, so it works for every source — current and future — with zero connector
 * churn and reuses the already-tested listing paths. Connectors that can count more cheaply (IMAP
 * `STATUS`, Graph `totalItemCount`) may specialise later; this is the correct, uniform baseline.
 */

/** The read-only listing surface shared by all source connectors, over folder `F` and item `I`. */
export interface ListingSource<F, I> {
  listFolders(): Promise<ReadonlyArray<F>>;
  listSince(
    folder: F,
    cursor?: SyncCursor,
    options?: ListOptions,
  ): Promise<{
    items: ReadonlyArray<I>;
    nextCursor: SyncCursor;
    /** Items with no natural key of their own; the sync generates one. */
    unkeyable?: number;
    /** Items the source could not list at all, for want of a key: NOT migrated. */
    unlisted?: number;
  }>;
}

/** Optional hooks to label collections and read per-item byte sizes. */
export interface DiscoverOptions<F, I> {
  /**
   * Count only the window a 90-day migration copies (workplan 0170 §3.2), so
   * *Review and start* shows what it will copy. Asked of the source as
   * `since`, and checked here item by item, as the sync loop checks it. Absent
   * for a migration of everything, whose discovery reads in full.
   */
  readonly window?: { readonly since: Date; readonly holds: (item: I) => boolean };
  /** Label for a collection; defaults to the folder's `name` then `path`. */
  readonly folderName?: (folder: F) => string;
  /** Cheap per-item byte size, when the listing carries it (mail/files). Return undefined to skip. */
  readonly itemBytes?: (item: I) => number | undefined;
  /**
   * How large a collection is as a whole, for a source whose listing gives no
   * size for an item (Microsoft's mail, 0171 T14). Asked of each collection
   * with items in it that gave none. Where one does not say it there is no
   * total: a part of it would read as the whole.
   */
  readonly folderBytes?: (folder: F) => Promise<number | undefined>;
  /**
   * Called with each source item's natural-key hash, when the caller wants to
   * know which of them the destination already holds.
   *
   * A callback rather than a returned set, so the memory cost of retaining one
   * hash per source item is the CALLER's decision — only worth paying when
   * there is a target reindexer to compare against. Return undefined for an
   * item with no key of its own (mail with no Message-ID); the sync mints one
   * from content that discovery deliberately never reads, so it cannot be
   * matched against the destination here.
   */
  readonly onNaturalKey?: (item: I) => string | undefined;
  /**
   * Why this collection will not be migrated, or undefined if it will be.
   *
   * Discovery still LISTS an excluded collection and counts it — into
   * `excludedItems` rather than `items`. The owner is being asked to approve
   * leaving it behind, and they cannot approve a number nobody produced.
   */
  readonly isExcluded?: (folder: F) => string | undefined;
  /**
   * For a calendar somebody else shares with the account: whose it is and
   * whether this migration copies it (workplan 0171 T6; `notOwnedInTheCount`).
   * Undefined for every other collection.
   *
   * One that is not copied is listed and counted like the rest, because the
   * owner decides about it on the page that shows the count, and is in no
   * total: its owner's migration brings it.
   */
  readonly notOwned?: (folder: F) => DiscoveryCollection['notOwned'];
  /**
   * Has the migration's access ended: its organisation closed (workplan 0139
   * T7), or its grant taken back? Asked before each collection is listed. The
   * source was built before the count began, so neither is seen by the
   * builders that refuse it while the count runs. Once it has, the count
   * throws the builders' own refusal: the listing in flight finishes, no other
   * collection is listed, and no partial count is returned to stand for the
   * whole. Absent means nobody asks.
   *
   * NOT asked during `listFolders`, which comes first. For a mailbox that is
   * one listing of its folders; a file source walks its whole folder tree
   * there, a request per folder (Google Drive, Box, Dropbox), and a close
   * during that walk lets it run to its end before the first question stops
   * the count (the review of 2026-09-29). Asking inside the walk is each
   * connector's own change, and is not made.
   */
  readonly accessEnded?: AccessEndedNow;
}

/** What the destination already holds, and how much of it we will adopt. */
export interface TargetDiscovery {
  /** Items already on the destination for this domain. */
  readonly targetExisting: number;
  /** Of those, how many share a natural key with a source item. */
  readonly targetColliding: number;
}

/** The enumeration surface a target must offer to be counted (a `TargetReindexer`). */
export interface CountableTarget {
  listEntries(mailboxId?: string): AsyncIterable<{ naturalKey: string }>;
}

/**
 * Count what the destination already holds, and how much of it collides with
 * the source.
 *
 * Read-only, and metadata-only: it walks the same `listEntries` the §20 gate
 * uses and never fetches an item body.
 *
 * A collision means the sync will ADOPT that item — record it as migrated and
 * leave the destination's copy exactly as it is. That is non-destructive by
 * design (hard rule 2), but it decides what the customer ends up with, so it
 * has to be on the confirm screen rather than discovered afterwards in a
 * verification report.
 *
 * @param hashTargetKey turns a target entry's natural key into the same hash
 *   space the source keys were collected in. The two sides key differently
 *   (a target yields a raw Message-ID or UID; the ledger stores a domain-prefixed
 *   hash), and comparing them unhashed is the ADR-0020 failure that made every
 *   item look missing in #139.
 */
export async function discoverTarget(
  target: CountableTarget,
  sourceKeyHashes: ReadonlySet<string>,
  hashTargetKey: (naturalKey: string) => string,
): Promise<TargetDiscovery> {
  let targetExisting = 0;
  let targetColliding = 0;

  for await (const entry of target.listEntries()) {
    targetExisting += 1;
    if (sourceKeyHashes.has(hashTargetKey(entry.naturalKey))) targetColliding += 1;
  }

  return { targetExisting, targetColliding };
}

/**
 * A collection that holds every item again (Gmail's All Mail, listed last;
 * `MailFolder.catchAll`). Read structurally, like the folder's name.
 */
function isCatchAll<F>(folder: F): boolean {
  return (folder as { catchAll?: boolean }).catchAll === true;
}

/** A listed mail item's own Message-ID, or undefined (no key of its own). */
function messageIdOf<I>(item: I): string | undefined {
  const id = (item as { messageId?: string }).messageId;
  return id ? id : undefined;
}

/** What every data type's folder may carry. */
interface Named {
  readonly name?: string;
  readonly path?: string;
}

/** Best-effort default label from a folder's `name`/`path` fields. */
function defaultFolderName<F>(folder: F): string {
  const f = folder as Named;
  return f.name ?? f.path ?? '';
}

/**
 * Produce a {@link DomainDiscovery} for one source by listing every collection's items (metadata
 * only) and tallying counts (and bytes where `itemBytes` yields a number).
 */
export async function discoverSource<F, I>(
  source: ListingSource<F, I>,
  options: DiscoverOptions<F, I> = {},
): Promise<DomainDiscovery> {
  const folders = await source.listFolders();
  const nameOf = options.folderName ?? defaultFolderName;

  let items = 0;
  let bytes = 0;
  let anyBytes = false;
  let notSized = false;
  let generatedId = 0;
  let unlistedItems = 0;
  let excludedItems = 0;
  let sourceTotal: number | undefined;
  const perCollection: DiscoveryCollection[] = [];
  /**
   * WHAT WILL BE COPIED, ONCE (the owner, 2026-11-24). Where a source lists a
   * catch-all collection (Gmail: All Mail, last), one message is listed once
   * per label and once more there, and the sync copies it once, where a pass
   * first sees it. So each Message-ID is counted once, in the first
   * collection that lists it, and the catch-all counts only what no other
   * collection carried. Kept only for such a source: absent, every collection
   * counts what it lists, as it always did.
   */
  const counted = folders.some(isCatchAll) ? new Set<string>() : undefined;

  for (const folder of folders) {
    // Counted, then set aside. An excluded collection is still LISTED — the
    // owner is being asked to approve leaving it behind, and they cannot approve
    // a number nobody produced.
    const excluded = options.isExcluded?.(folder);
    const notOwned = options.notOwned?.(folder);
    const leftToItsOwner = notOwned?.copied === false;
    // Each collection is one read of the account: asked about before it.
    await refuseOnceAccessEnded(options.accessEnded);
    // Metadata-only: listSince returns item descriptors; bodies come from fetch(), never called here.
    const window = options.window;
    const named = folder as Named;
    const listed = await askingAbout([named.path, named.name], () =>
      window ? source.listSince(folder, undefined, { since: window.since }) : source.listSince(folder),
    );
    const { unkeyable, unlisted } = listed;
    // A 90-day migration counts only its window (workplan 0170 §3.2), the
    // catch-all's own total included, as the Check's count does.
    const listedItems = window ? listed.items.filter((item) => window.holds(item)) : listed.items;
    const catchAll = isCatchAll(folder);
    // The catch-all's own listing IS the source's own count: all of its
    // messages. Kept beside what will be copied, so Confirm can say what
    // Gmail itself holds.
    if (catchAll) sourceTotal = (sourceTotal ?? 0) + listedItems.length;
    const folderItems =
      counted === undefined || excluded !== undefined
        ? listedItems
        : listedItems.filter((item) => {
            const id = messageIdOf(item);
            // No Message-ID: its key is made from its bytes, which discovery
            // never reads. Counted where it is listed, except in the
            // catch-all, which also lists every such message a label holds.
            if (id === undefined) return !catchAll;
            if (counted.has(id)) return false;
            counted.add(id);
            return true;
          });
    const folderGeneratedId = catchAll
      ? 0
      : counted !== undefined
        ? folderItems.filter((item) => messageIdOf(item) === undefined).length
        : (unkeyable ?? 0);
    // Left behind, not given an id: the source could not list them at all
    // (Graph mail with no `internetMessageId`). Counted apart from `items` and
    // from `generatedIdItems`, which both mean "will be on the target".
    const folderUnlisted = unlisted ?? 0;

    let folderBytes = 0;
    let folderHasBytes = false;
    if (options.itemBytes || options.onNaturalKey) {
      for (const item of folderItems) {
        if (options.itemBytes) {
          const b = options.itemBytes(item);
          if (typeof b === 'number' && Number.isFinite(b)) {
            folderBytes += b;
            folderHasBytes = true;
          }
        }
        // Not a left-out collection's: the destination's copy of a message
        // that is not coming is not one we keep for it (2026-12-23).
        if (excluded === undefined && !leftToItsOwner) options.onNaturalKey?.(item);
      }
    }

    if (excluded !== undefined) {
      excludedItems += folderItems.length;
      perCollection.push({
        name: nameOf(folder),
        items: folderItems.length,
        ...(folderHasBytes ? { bytes: folderBytes } : {}),
        excluded,
      });
      continue;
    }

    if (leftToItsOwner) {
      perCollection.push({ name: nameOf(folder), items: folderItems.length, notOwned });
      continue;
    }

    if (!folderHasBytes && folderItems.length > 0 && options.folderBytes) {
      const whole = await options.folderBytes(folder);
      // Nought is no size of something with items in it, so that does not say it either.
      if (whole === undefined || whole === 0) notSized = true;
      else [folderBytes, folderHasBytes] = [whole, true];
    }

    items += folderItems.length;
    generatedId += folderGeneratedId;
    unlistedItems += folderUnlisted;
    if (folderHasBytes) {
      bytes += folderBytes;
      anyBytes = true;
    }
    perCollection.push({
      name: nameOf(folder),
      items: folderItems.length,
      ...(folderHasBytes ? { bytes: folderBytes } : {}),
      ...(catchAll ? { sourceTotal: listedItems.length } : {}),
      ...(folderGeneratedId > 0 ? { generatedIdItems: folderGeneratedId } : {}),
      ...(folderUnlisted > 0 ? { unlistedItems: folderUnlisted } : {}),
      ...(notOwned ? { notOwned } : {}),
    });
  }

  return {
    collections: folders.length,
    // Everything we will move, INCLUDING the items that need a generated
    // Message-ID — those are copied, not left behind, so excluding them would
    // understate the migration.
    items,
    ...(anyBytes && !notSized ? { bytes } : {}),
    ...(generatedId > 0 ? { generatedIdItems: generatedId } : {}),
    ...(unlistedItems > 0 ? { unlistedItems } : {}),
    ...(excludedItems > 0 ? { excludedItems } : {}),
    ...(sourceTotal !== undefined ? { sourceTotal } : {}),
    perCollection,
  };
}
