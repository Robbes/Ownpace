// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * CardDAV Target Writer Implementation
 * 
 * Implements ContactTargetWriter interface for CardDAV contact synchronization.
 * Uses vdirsyncer for bulk operations and direct CardDAV API calls for individual operations.
 * Follows the idempotency pattern with ledger fast-path and target-side existence checks.
 */

import type {
  ContactTargetWriter,
  ContactFolder,
  RawContact,
  UpsertResult,
  UpsertOptions,
  Ledger,
  TenantId,
  MappingId,
  TargetReindexer,
  TargetEntry,
  RemovalResult,
  LooksBeforeItRemoves,
  PlaceMade,
  PlaceRemoval,
  TargetPlaces,
  CollectionPlace,
} from '@openmig/shared';
import {
  contactNaturalKeyHash,
  contactContentHash,
  displayNameForContact,
  isOnTarget,
} from '@openmig/shared';
import {
  carddavMatchAllFilter,
  carddavUidFilter,
  davRefusalBody,
  withFailureCategory,
} from '@openmig/shared';
import { payloadDefectNote, repairPayload } from './dav-payload-defects.ts';
import { collectionSlug } from './dav-collection-path.ts';
import { goesByItsName, isTaken, placeFor, readAddress, slugOfItsOwn, unanswered, type AtAddress } from './dav-collection-place.ts';
import { davObjectName } from './dav-object-name.ts';
import { refusalSaysUidAlreadyPresent } from './dav-uid-conflict.ts';
import {
  parseMultiStatus,
  firstElementText,
  findHrefByUid,
  hasResourceType,
  extractUid,
  hrefRelativeTo,
  targetIdRelativeTo,
  unescapeXml,
  sizeOf,
} from './dav-multistatus.ts';
import { firstWriteTo } from './dav-first-write.ts';
import { collectionRefused, requestWithDavRetry } from './dav-retry.ts';
import { heardBy, noneYet, orWhatLanded, theTextAt, type Tries } from './landed-unheard.ts';
import { NOT_THIS_PLACE, discoverHomeSet, type CollectionAt } from './dav-home-set.ts';
import { readVersion, goneOrEdited, rewritePrecondition, type RewritePrecondition } from './dav-target-version.ts';
import { removeDavResource, assertRemovableTargetId } from './dav-remove.ts';
import { assertRemovablePlace, lookIntoCollection, removeWhileEmpty } from './dav-places.ts';
import { aNameForAWriter, aboutThese, isKeptByNextcloud, log, mayHaveLanded } from '@openmig/shared';
import { textBodyOf } from '@openmig/shared';
import { tenantFetch } from '@openmig/shared/reachable-host';

/**
 * Configuration for CardDAV target writer
 */
export interface CardDAVTargetConfig {
  /** CardDAV endpoint URL */
  url: string;
  /** Authentication username */
  username: string;
  /** Authentication password or token */
  password: string;
  /** Address book home set path */
  homeSet?: string;
  /** Default address book description */
  description?: string;
}

/**
 * CardDAV target writer implementation
 */
export class CardDAVTargetWriter implements ContactTargetWriter, TargetReindexer, LooksBeforeItRemoves, TargetPlaces {
  readonly looksBeforeItRemoves = true as const;
  /** Who is told of each collection that this writer makes (`tellWhatYouMake`). */
  private told: ((made: PlaceMade) => Promise<void>) | undefined;
  private readonly config: CardDAVTargetConfig;
  /** This writer, among those that take turns (`firstWriteTo`). */
  private readonly itsName = aNameForAWriter();
  private readonly ledger: Ledger;
  private readonly tenantId: TenantId;
  private readonly mappingId: MappingId;
  private readonly httpClient: HttpClient;
  /**
   * Per-collection snapshot of what the target already holds, natural key ->
   * href. One `addressbook-query` REPORT for the whole book replaces one per
   * item; see the CalDAV writer for the measurement that motivated it.
   */
  private readonly collectionKeys = new Map<string, Promise<Map<string, string> | undefined>>();
  /** The address book home the server names; asked once, see `discoveredHomeSet`. */
  private discoveredHome: Promise<string | undefined> | undefined;

  constructor(
    config: CardDAVTargetConfig,
    deps: {
      ledger: Ledger;
      tenantId: TenantId;
      mappingId: MappingId;
      httpClient?: HttpClient;
    },
  ) {
    this.config = config;
    this.ledger = deps.ledger;
    this.tenantId = deps.tenantId;
    this.mappingId = deps.mappingId;
    this.httpClient = deps.httpClient ?? createDefaultHttpClient();
  }

  /**
   * Ensure an address book exists with the given folder metadata.
   * Returns the address book ID (href) for use in subsequent operations.
   *
   * Which one that is, `dav-collection-place.ts` decides: where its copies are, else by its name.
   */
  async ensureContactFolder(folder: ContactFolder, place?: CollectionPlace): Promise<string> {
    // Re-home the address book under THIS writer's own account (see collectionSlug):
    // the folder handed to us by the domain-sync loop is the SOURCE collection, which
    // in a cross-account migration belongs to a different user/server. Nextcloud/SabreDAV
    // serve a user's address books under addressbooks/users/<user>/.
    const { path, there } = await placeFor(folder, place, {
      fallback: 'contacts',
      pathOf: (slug) => this.normalizeAddressBookPath(`addressbooks/users/${this.config.username}/${slug}`),
      at: (address, mustKnow) => this.whatIsAt(address, mustKnow),
    });
    if (there) return path;

    // Create new address book using MKCOL
    const refusal = await this.createAddressBook(path, folder);
    if (refusal === undefined) {
      await this.tellOf(path, folder);
      return path;
    }
    return this.addressBookAfterRefusal(folder, path, refusal, place);
  }

  /**
   * WHERE THE CONTACTS GO WHEN THE ASSUMED PLACE IS REFUSED (workplan 0160).
   *
   * Nextcloud's layout is an assumption, and Cirrux is the first destination
   * it does not hold for: on a test mailbox, on 2026-11-19, its CardDAV
   * server answered the MKCOL with 501, and the contacts pass failed
   * before it wrote a single card. So the server is asked where this
   * account's address books are, and the folder goes, in this order:
   *
   *   1. into a book the account already has under the folder's name, as it
   *      does when the assumed path exists; not into one that another book of
   *      the old account has (0092 T21);
   *   2. into a new book in the home the server named, where that is not the
   *      home this writer assumed;
   *   3. where no new book can be made, into the one with its name after all,
   *      or into the account's ONE address book. Every Cirrux mailbox has
   *      exactly one, Contacts, so the contacts of a source with several
   *      address books all land in that one.
   *
   * Several books and none of them this folder's is not guessed between: the
   * folder is left out of the pass, and the error names them.
   */
  private async addressBookAfterRefusal(
    folder: ContactFolder,
    assumedPath: string,
    refusal: HttpResponse,
    place: CollectionPlace | undefined,
  ): Promise<string> {
    const slug = collectionSlug(folder.name, folder.path, 'contacts');
    const refused = `MKCOL failed for ${assumedPath} with status ${refusal.status}: ${davRefusalBody(refusal.body)}`;
    const names = [folder.name, slug, this.config.username];
    if (!NOT_THIS_PLACE.has(refusal.status)) throw collectionRefused(refusal.status, refused, names);

    let account: { home: string; books: CollectionAt[] };
    try {
      account = await this.accountBooks();
    } catch (err) {
      throw aboutThese(
        new Error(
          `${refused}. Looking for this account's own address books failed too: ` +
            `${err instanceof Error ? err.message : String(err)}`,
          { cause: err },
        ),
        names,
      );
    }
    const { home, books } = account;

    const at = (last: string) => this.normalizeAddressBookPath(`${home}${last}`);
    const { own, free } = this.itsPlaceAmong(folder, home, books, place);
    if (free !== undefined) return free.path;

    if (home !== this.assumedHome()) {
      const path = isTaken(at(slug), place) || books.some((book) => book.path === at(slug)) ? own : at(slug);
      const there = await this.createAddressBook(path, folder);
      if (there === undefined) {
        await this.tellOf(path, folder);
        return path;
      }
      if (!NOT_THIS_PLACE.has(there.status)) {
        throw collectionRefused(
          there.status,
          `MKCOL failed for ${path} with status ${there.status}: ${davRefusalBody(there.body)}`,
          names,
        );
      }
    }

    const only = books.length === 1 ? books[0] : undefined;
    const rest = books.find((book) => goesByItsName(book, folder)) ?? only;
    if (rest !== undefined) {
      log.info(
        `[carddav] no address book can be made for ${folder.name || slug} (MKCOL ${refusal.status}); ` +
          `its contacts go into ${rest.path}, ${rest === only ? 'the one this account has' : 'the one with its name'}`,
      );
      return rest.path;
    }
    const theirNames = books.map((book) => book.displayName ?? book.path).join(', ');
    throw collectionRefused(
      refusal.status,
      `${refused}. No address book could be made for ${folder.name || slug}, and the account has ` +
        (books.length === 0
          ? `none at ${home} to write into.`
          : `${books.length} at ${home}, none of them by that name ` +
            `(${theirNames}): ` +
            'which one its contacts go into is not guessed.'),
      [...names, theirNames],
    );
  }

  /** Which of the books in the home that the server named is this folder's, and the address that one of its own gets there. */
  private itsPlaceAmong(folder: Pick<ContactFolder, 'name' | 'path'>, home: string, books: ReadonlyArray<CollectionAt>, place?: CollectionPlace) {
    const own = this.normalizeAddressBookPath(`${home}${slugOfItsOwn(collectionSlug(folder.name, folder.path, 'contacts'), folder.path)}`);
    const free =
      books.find((book) => book.path === own) ??
      books.find((book) => goesByItsName(book, folder) && !isTaken(book.path, place));
    return { own, free };
  }

  /**
   * Idempotently write a contact to the target.
   * Uses ledger fast-path and target-side UID check to ensure idempotency.
   */
  async upsertContact(
    folderId: string,
    rawIn: RawContact,
    options?: UpsertOptions,
  ): Promise<UpsertResult> {
    /**
     * THE REPAIR, FIRST — before anything reads the bytes (workplan 0124 T1).
     *
     * A `,` standing where a `;` belongs folds the next parameter into the
     * previous one's value list, and a spec-compliant parser is entitled to
     * refuse the card. Two of the owner's 1,400 contacts carried it and were
     * refused five times each. He chose to correct it on the way out rather
     * than only after a refusal: *"we already now it needs repairing, because
     * else it will not land in the target."*
     *
     * FIRST is not a style choice. `contactContentHash` runs below, and hashing
     * the UNREPAIRED bytes would store the hash of something we never sent —
     * so every later pass would compare the source against a hash that does not
     * describe what is on the target, see a change nobody made, and rewrite the
     * card nightly. The repaired body is what goes out, what is hashed, and
     * what is measured, or the three disagree.
     *
     * Deterministic, so this is stable across passes: the same source card
     * yields the same repaired bytes and therefore the same hash. And the
     * repair is idempotent, so a card that needed nothing — almost all of them
     * — comes back as the SAME STRING and everything below is untouched.
     */
    const repair = repairPayload(rawIn.vcard);
    const raw: RawContact =
      repair.corrections.length === 0 ? rawIn : { ...rawIn, vcard: repair.body };
    // Joined once and passed to whichever `recordIfAbsent` wins the race below.
    // `undefined` for a well-formed card, which leaves the column NULL — the
    // honest value for "nothing was corrected".
    const repaired = repair.corrections.length > 0 ? repair.corrections.join('; ') : undefined;

    // Extract UID from vCard data
    const uid = this.extractUidFromVcard(raw.vcard);
    const naturalKey = uid;
    const naturalKeyHash = contactNaturalKeyHash(naturalKey);
    // The card's FN. Recorded here as well as by the loop for the same reason
    // `naturalKey` is: this writer can win the `recordIfAbsent` race, and a
    // field only the loser passes is a field that never lands.
    const name = displayNameForContact(raw.item);

    // UPDATE PATH: the source card changed after we copied it. See the same
    // branch in caldav-target-writer.ts for why this precedes the fast-path
    // and why it can never touch an item the destination already held.
    if (options?.overwrite) {
      let written = await this.uploadContact(
        folderId,
        raw,
        uid,
        true,
        options.expectedTargetVersion,
        options.copyAt,
      );
      // Changed there by a try of ours that nobody heard of, and so what it should say already (0149 T8).
      if (written.conflicted) written = (await this.whatWeSentIsAt(written.path, raw)) ?? written;
      if (written.gone) return { targetId: written.path, created: false, goneFromTarget: true };
      if (written.conflicted) {
        return { targetId: written.path, created: false, conflicted: true };
      }
      if (options.copyAt === undefined) (await this.keysIn(folderId))?.set(naturalKey, written.path);
      return {
        targetId: written.path,
        created: false,
        updated: true,
        ...(written.etag !== undefined ? { targetVersion: written.etag } : {}),
      };
    }

    // LEDGER FAST-PATH: Check if already migrated
    //
    // Not of a contact that is in another address book of the old account too, and has its copy there
    // (0092 T22): that row is of the other copy, as for an event in two calendars (caldav-target-writer.ts).
    const ownCopyHere = options?.ownCopyHere === true;
    const known = ownCopyHere
      ? undefined
      : await this.ledger.find(this.tenantId, this.mappingId, 'contact', naturalKeyHash);
    // `isOnTarget`, not merely "a row exists". A `failed` row means we tried and
    // did not copy it; short-circuiting on one told the sync loop the retry had
    // succeeded, and the loop then recorded the row as 'updated' — clearing the
    // failure, counting the item as synced, and never writing anything. The
    // E2E caught it: the planted unmigratable item failed on the first pass,
    // was silently "migrated" on the second, and vanished from the queue.
    if (known && isOnTarget(known.status)) {
      return { targetId: known.targetId, created: false };
    }

    // Compute content hash for change detection
    const contentHashValue = contactContentHash(raw.vcard);
    // Recorded here, not only by the sync loop: `recordIfAbsent` makes the first
    // writer win, and that is this one. See webdav-target-writer.ts.
    const sizeBytes = Buffer.byteLength(raw.vcard, 'utf8');

    // Check if contact already exists on target (by UID)
    const existingId = await this.existingTargetId(folderId, naturalKey);
    // ONE RECORDING, TWO WAYS OF ARRIVING AT IT — see the CalDAV writer's
    // `adopt` for the reasoning. The by-UID check below is the ordinary way;
    // the other is `uploadContact` being refused BECAUSE the UID is already
    // held, which is the same fact learned from the refusal.
    const adopt = async (targetId: string): Promise<UpsertResult> => {
      if (ownCopyHere) return { targetId, created: false, adopted: true };
      // Record in ledger if not present (adopt existing)
      await this.ledger.recordIfAbsent({
        tenantId: this.tenantId,
        itemType: 'contact',
        mappingId: this.mappingId,
        naturalKeyHash,
        contentHash: contentHashValue,
        targetId,
        createdAt: new Date().toISOString(),
        sizeBytes,
        // ADOPTED, explicitly. Omitting it let PgLedger apply its 'copied'
        // default, so every item this writer adopted was recorded as one we
        // had written — and the loop's own `recordIfAbsent`, which does pass
        // 'adopted', no-ops on the row this one already inserted.
        //
        // That was merely a reporting gap until update propagation: the
        // rewrite rule keys off exactly this status to decide whether the
        // bytes on the target are ours to replace. Mislabelled, the
        // customer's own data becomes eligible for overwrite, which hard
        // rule 2 forbids outright.
        status: 'adopted',
        // Carried from the sync loop, not derived here: the loop owns the
        // comparison and this writer merely persists what it was told.
        ...(options?.sourceVersion !== undefined
          ? { sourceVersion: options.sourceVersion }
          : {}),
        // Same reason as `sourceVersion`: the loop knows which source
        // collection the item came from, this writer wins the
        // `recordIfAbsent` race, so a collection recorded only by the loop
        // would be thrown away. Without it every row keeps the `''` it has
        // carried since 0001 and a move stays undetectable.
        ...(options?.collection !== undefined ? { collection: options.collection } : {}),
        // Same race, same reason as `collection` above: the writer wins
        // `recordIfAbsent`, so the source's own handle is recorded here or
        // not at all. Without it a removal report has no way back to the item.
        ...(options?.sourceRef !== undefined ? { sourceRef: options.sourceRef } : {}),
        // The vCard UID, unhashed, so the confirmed list can name this card.
        // Recorded here as well as by the loop for the same race as above.
        naturalKey,
        // And the person's name, which is the half a UID cannot give.
        ...(name !== undefined ? { displayName: name } : {}),
        // Carried even on the ADOPTED path, where nothing was written. The
        // repair still happened — to the bytes we hashed and compared against
        // the destination's copy — so a row that says we corrected something is
        // telling the truth about what this pass did, and one that stayed
        // silent would not.
        ...(repaired !== undefined ? { repaired } : {}),
      });
      return { targetId, created: false, adopted: true };
    };

    // Unless an earlier try to write it got no clear answer, and this is that very card (0149 T8).
    const landed = existingId && mayHaveLanded(known) ? await this.whatWeSentIsAt(existingId, raw) : undefined;
    if (existingId && !landed) return adopt(existingId);

    // Upload the contact to the address book
    const written: Awaited<ReturnType<typeof this.uploadContact>> = landed ?? (await this.uploadContact(folderId, raw, uid));
    // The book held this UID after all. The server said so by refusing the
    // create, on the href (412) or on the UID, and named the card when asked.
    // Nothing was written, so none of the create-path recording below is true
    // of it.
    if (written.alreadyHeld) {
      (await this.keysIn(folderId))?.set(naturalKey, written.path);
      return adopt(written.path);
    }
    const contactId = written.path;
    (await this.keysIn(folderId))?.set(naturalKey, contactId);

    const answer: UpsertResult = {
      targetId: contactId,
      created: true,
      ...(written.etag !== undefined ? { targetVersion: written.etag } : {}),
    };
    if (ownCopyHere) return answer;

    // RECORD IN LEDGER
    await this.ledger.recordIfAbsent({
      tenantId: this.tenantId,
        itemType: 'contact',
      mappingId: this.mappingId,
      naturalKeyHash,
      contentHash: contentHashValue,
      targetId: contactId,
      createdAt: new Date().toISOString(),
      sizeBytes,
      // Carried from the sync loop, not derived here: the loop owns the
      // comparison and this writer merely persists what it was told.
      ...(options?.sourceVersion !== undefined
        ? { sourceVersion: options.sourceVersion }
        : {}),
      // Same reason as `sourceVersion`: the loop knows which source
      // collection the item came from, this writer wins the
      // `recordIfAbsent` race, so a collection recorded only by the loop
      // would be thrown away. Without it every row keeps the `''` it has
      // carried since 0001 and a move stays undetectable.
      ...(options?.collection !== undefined ? { collection: options.collection } : {}),
      // Same race, same reason as `collection` above: the writer wins
      // `recordIfAbsent`, so the source's own handle is recorded here or
      // not at all. Without it a removal report has no way back to the item.
      ...(options?.sourceRef !== undefined ? { sourceRef: options.sourceRef } : {}),
      // The vCard UID, unhashed, so the confirmed list can name this card.
      // Recorded here as well as by the loop for the same race as above.
      naturalKey,
      // And the person's name, which is the half a UID cannot give.
      ...(name !== undefined ? { displayName: name } : {}),
      // NOT from the loop: only this writer saw the server's answer to the PUT.
      ...(written.etag !== undefined ? { targetVersion: written.etag } : {}),
      // What we corrected in the bytes we just PUT (workplan 0124 T1). Only
      // this writer knows — the loop never sees the payload — so it is recorded
      // here or nowhere.
      ...(repaired !== undefined ? { repaired } : {}),
      // The address table the card was changed under (ADR-0055), carried
      // from the loop for the same race as `sourceVersion`.
      ...(options?.addressDigest !== undefined ? { addressDigest: options.addressDigest } : {}),
    });

    return answer;
  }

  /** Natural key -> href for this address book; undefined when it cannot be listed. */
  private keysIn(collectionId: string): Promise<Map<string, string> | undefined> {
    let pending = this.collectionKeys.get(collectionId);
    if (!pending) {
      pending = (async () => {
        try {
          const keys = new Map<string, string>();
          for await (const entry of this.listEntries(collectionId)) {
            keys.set(entry.naturalKey, entry.targetId);
          }
          return keys;
        } catch (err) {
          log.warn(
            `[carddav] could not list ${collectionId} up front, falling back to a per-item ` +
              `existence check: ${err instanceof Error ? err.message : String(err)}`,
          );
          return undefined;
        }
      })();
      this.collectionKeys.set(collectionId, pending);
    }
    return pending;
  }

  /** Is this contact already on the target? Snapshot first, per-item REPORT as fallback. */
  private async existingTargetId(
    collectionId: string,
    naturalKey: string,
  ): Promise<string | undefined> {
    const keys = await this.keysIn(collectionId);
    if (keys) return keys.get(naturalKey);
    return this.findContactByNaturalKey(collectionId, naturalKey);
  }

  /**
   * Find a contact by its natural key (UID).
   * Returns the contact ID if found, undefined when the server says it is not
   * there, and throws when the server gave no answer (workplan 0149 T2).
   *
   * THE FALLBACK PATH, AND IT SPOKE CALDAV. `keysIn` answers this for the
   * whole address book in one REPORT and this runs only where that could not
   * be listed — so its wrongness was invisible for as long as the listing
   * worked, and total on the day it did not. Four defects, all in this
   * request:
   *
   *   - a `VADDRESSBOOK`/`VCARD` comp-filter nesting, copied from the CalDAV
   *     writer beside it. RFC 6352 has no comp-filter; §8.6's own example
   *     filters on a prop-filter directly, because a vCard is not a container
   *     of components the way a VCALENDAR is;
   *   - no `match-type`, which §10.5.4 defaults to `contains` — so the check
   *     deciding create-vs-update was a substring search;
   *   - no `Depth` header, which §8.6 makes a MUST and RFC 3253 defaults to
   *     0 for REPORT: the query never left the collection resource itself.
   *     Every other REPORT in this file and the CalDAV one sends `Depth: 1`;
   *   - and the answer was read off the href rather than the card.
   *
   * Together they mean a server that rejected the body (400) and a server
   * that accepted it (nothing at Depth 0) both said "not on the target", so
   * every contact took the create path on every pass. Nothing was lost — the
   * PUT is by UID-derived path, so it overwrites its own earlier copy — but
   * an adoption that never happens is a ledger with no row to verify against.
   */
  async findContactByNaturalKey(
    folderId: string,
    naturalKey: string,
  ): Promise<string | undefined> {
    // Use CardDAV REPORT to search for contacts by UID
    const query = `<?xml version="1.0" encoding="utf-8"?>
      <C:addressbook-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:carddav">
        <D:prop>
          <D:resourcetype/>
          <C:address-data/>
        </D:prop>
        ${carddavUidFilter(naturalKey, 'C')}
      </C:addressbook-query>`;

    // Retried as the writes are (workplan 0149 T2).
    const response = await this.requestWithRetry({
      method: 'REPORT',
      url: this.buildUrl(folderId),
      body: query,
      headers: {
        Depth: '1',
        'Content-Type': 'application/xml',
        Authorization: `Basic ${Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64')}`,
      },
    });

    if (response.status === 207) {
      // The server's match is case-insensitive (§10.5.4's default collation);
      // `findHrefByUid` compares the returned card's own UID exactly.
      const href = findHrefByUid(response.body, naturalKey, 'address-data');
      // Converted here for the same reason as the CalDAV writer's: this is
      // what the adoption path records as `targetId`.
      return href === undefined ? undefined : targetIdRelativeTo(href, this.buildUrl(''));
    }

    // 404: the address book is gone, and so is anything that was in it.
    if (response.status === 404) return undefined;

    // Any other answer is no answer: see the same throw in
    // caldav-target-writer.ts (workplan 0149 T2, hard rule 9).
    throw new Error(
      `addressbook-query REPORT by UID on ${folderId} failed; refusing to treat this as "not ` +
        'present", because a write or an adoption would then rest on an answer the server never ' +
        `gave. Cause: status ${response.status}: ${davRefusalBody(response.body)}`,
    );
  }

  /**
   * Stream every contact on this target, keyed the way the ledger keys them.
   *
   * `naturalKey` is the vCard UID — exactly what `upsertContact` hashes with
   * `contactNaturalKeyHash` — and `targetId` is the resource href, matching the
   * ledger's target id. Without this the contacts domain was NOT_VERIFIABLE and
   * blocked any cutover that had copied contacts.
   *
   * @param mailboxId Restrict to one address book path. Omitted, every address
   *   book under this account is walked.
   */
  async *listEntries(mailboxId?: string): AsyncIterable<TargetEntry> {
    const books = mailboxId ? [mailboxId] : await this.listAddressBooks();

    for (const bookPath of books) {
      for await (const entry of this.listContactsIn(bookPath)) {
        yield entry;
      }
    }
  }

  /**
   * Every address book of this account that somebody can put something in; see `accountBooks` for
   * where they are looked for. Not the two Nextcloud keeps by itself, which the source leaves out by
   * the same rule: every other account of the server was counted as a contact nobody had copied.
   */
  private async listAddressBooks(): Promise<string[]> {
    return (await this.accountBooks()).books.map((book) => book.path).filter((path) => !isKeptByNextcloud(path));
  }

  /** Nextcloud's and SabreDAV's place for this account's address books, assumed first. */
  private assumedHome(): string {
    return this.normalizeAddressBookPath(`addressbooks/users/${this.config.username}`);
  }

  /**
   * This account's address book home and the books in it (workplan 0160).
   *
   * The assumed home first, as before. When it holds no address book, or
   * answers with one of `NOT_THIS_PLACE`'s statuses, the home the server
   * names instead. An assumed home that lists empty, with no other named, is
   * an account without address books, and says so. Every other failure
   * throws: an empty list here would read as "the target holds no
   * contacts", which verification reports as total data loss (hard rule 9).
   */
  private async accountBooks(): Promise<{ home: string; books: CollectionAt[] }> {
    const assumed = this.assumedHome();
    const here = await this.addressBooksIn(assumed);
    if (here.status === 207 && here.books.length > 0) return { home: assumed, books: here.books };

    if (here.status === 207 || NOT_THIS_PLACE.has(here.status)) {
      const named = await this.discoveredHomeSet();
      if (named !== undefined && named !== assumed) {
        const there = await this.addressBooksIn(named);
        if (there.status === 207) return { home: named, books: there.books };
        throw new Error(
          `PROPFIND on address book home set ${named} failed with status ${there.status}: ${davRefusalBody(there.body)}`,
        );
      }
      if (here.status === 207) return { home: assumed, books: here.books };
    }

    throw new Error(
      `PROPFIND on address book home set ${assumed} failed with status ${here.status}: ${davRefusalBody(here.body)}`,
    );
  }

  /** The address books directly under `home`, with their names; `books` is empty unless 207. */
  private async addressBooksIn(
    home: string,
  ): Promise<{ status: number; body: string; books: CollectionAt[] }> {
    const response = await this.httpClient.request({
      method: 'PROPFIND',
      url: this.buildUrl(home),
      body: `<?xml version="1.0" encoding="utf-8"?>
        <D:propfind xmlns:D="DAV:"><D:prop><D:resourcetype/><D:displayname/></D:prop></D:propfind>`,
      headers: {
        Depth: '1',
        'Content-Type': 'application/xml',
        Authorization: this.authHeader(),
      },
    });
    if (response.status !== 207) return { status: response.status, body: response.body, books: [] };

    // Hrefs are SERVER-absolute; `buildUrl` concatenates onto the configured
    // base. Passing them through unconverted doubled the DAV prefix — see the
    // identical fix and the real 404 it produced in caldav-target-writer.ts.
    const books = parseMultiStatus(response.body)
      .filter((r) => hasResourceType(r.xml, 'addressbook'))
      .flatMap((r): CollectionAt[] => {
        const relative = hrefRelativeTo(r.href, this.buildUrl(''));
        // Outside the base, or the home set itself, which is not an address book.
        if (relative === undefined || relative === '') return [];
        const path = this.normalizeAddressBookPath(relative);
        if (path === home) return [];
        const name = firstElementText(r.xml, 'displayname');
        const displayName = name === undefined ? '' : unescapeXml(name).trim();
        return [displayName === '' ? { path } : { path, displayName }];
      });
    return { status: 207, body: response.body, books };
  }

  /**
   * The address book home the SERVER names for this account (RFC 6352
   * §7.1.1), asked as `discoverHomeSet` says, or undefined.
   *
   * Asked once per writer, and only after the assumed home failed, so a
   * server that serves Nextcloud's layout costs no request more than before.
   */
  private discoveredHomeSet(): Promise<string | undefined> {
    this.discoveredHome ??= discoverHomeSet('carddav', this.buildUrl(''), this.authHeader(), (options) =>
      this.httpClient.request(options),
    ).then((relative) => (relative === undefined ? undefined : this.normalizeAddressBookPath(relative)));
    return this.discoveredHome;
  }

  /** Every vCard in one address book, as ledger-shaped entries. */
  private async *listContactsIn(bookPath: string): AsyncIterable<TargetEntry> {
    // Partial retrieval (RFC 6352 §10.4): ask for the UID property rather than
    // the whole vCard. Enumeration is metadata-only by contract.
    const query = `<?xml version="1.0" encoding="utf-8"?>
      <C:addressbook-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:carddav">
        <D:prop>
          <D:getetag/>
          <D:getcontentlength/>
          <C:address-data>
            <C:prop name="UID"/>
          </C:address-data>
        </D:prop>
        ${carddavMatchAllFilter('C')}
      </C:addressbook-query>`;

    const response = await this.httpClient.request({
      method: 'REPORT',
      url: this.buildUrl(bookPath),
      body: query,
      headers: {
        Depth: '1',
        'Content-Type': 'application/xml',
        Authorization: this.authHeader(),
      },
    });

    if (response.status !== 207) {
      throw new Error(
        `addressbook-query REPORT on ${bookPath} failed with status ${response.status}: ${davRefusalBody(response.body)}`,
      );
    }

    for (const item of parseMultiStatus(response.body)) {
      const data = firstElementText(item.xml, 'address-data');
      if (data === undefined) continue; // the collection itself, not a vCard
      const uid = extractUid(unescapeXml(data));
      if (!uid) {
        // Falling back to the href would mis-key a contact that is actually
        // present, making it look missing — the ADR-0020 failure mode.
        throw new Error(`Contact resource ${item.href} returned no UID; cannot key it for verification.`);
      }
      yield {
        naturalKey: uid,
        targetId: targetIdRelativeTo(item.href, this.buildUrl('')),
        mailboxId: bookPath,
        ...sizeOf(item.xml),
        // No contentHash from the LISTING: it fetches only the UID.
        // `contentHashFor` below fingerprints sampled items canonically.
      };
    }
  }

  /**
   * A canonical content fingerprint for one sampled contact. Mirrors the CalDAV
   * writer — see its `contentHashFor` and dav-canonical.ts for what a match
   * does and does not claim.
   */
  async contentHashFor(entry: TargetEntry): Promise<string | undefined> {
    // `targetId` is base-relative BY CONTRACT: `listEntries` converts the
    // server's href once, on the way in, so every consumer — and every
    // ledger row written from an adoption — speaks one coordinate system.
    // Converting again here would find nothing under the base and quietly
    // decline to verify anything at all.

    let response: HttpResponse;
    try {
      response = await this.httpClient.request({
        method: 'GET',
        url: this.buildUrl(entry.targetId),
        headers: { Authorization: this.authHeader() },
      });
    } catch (err) {
      log.warn(`[carddav] GET ${entry.targetId} failed: ${err instanceof Error ? err.message : String(err)}`);
      return undefined;
    }

    if (response.status !== 200) {
      log.warn(`[carddav] GET ${entry.targetId} -> ${response.status}; cannot content-verify it`);
      return undefined;
    }

    return contactContentHash(response.body);
  }

  private authHeader(): string {
    return `Basic ${Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64')}`;
  }

  // Private helper methods

  private normalizeAddressBookPath(path: string): string {
    // Normalize path to ensure consistent format
    let normalized = path.replace(/\\/g, '/');
    if (!normalized.startsWith('/')) {
      normalized = '/' + normalized;
    }
    if (!normalized.endsWith('/')) {
      normalized += '/';
    }
    // Ensure .vcf extension for individual contacts, no extension for address books
    if (normalized.endsWith('.vcf/')) {
      normalized = normalized.slice(0, -4);
    }
    return normalized;
  }

  /** What is at an address, and whether it is an address book. */
  private async whatIsAt(path: string, mustKnow: boolean | 'or throw'): Promise<AtAddress> {
    try {
      const response = await this.httpClient.request({
        method: 'PROPFIND',
        url: this.buildUrl(path),
        body:
          '<?xml version="1.0" encoding="utf-8"?>' +
          '<D:propfind xmlns:D="DAV:"><D:prop><D:resourcetype/><D:displayname/></D:prop></D:propfind>',
        headers: {
          Depth: '0',
          'Content-Type': 'application/xml',
          Authorization: this.authHeader(),
        },
      });
      if (response.status === 207 || response.status === 200) return readAddress(response.body, 'addressbook');
      return unanswered(
        response.status,
        mustKnow,
        () => new Error(`PROPFIND on ${path} failed with status ${response.status}: ${davRefusalBody(response.body)}`),
      );
    } catch (err) {
      if (mustKnow) throw err;
      // A failed PROPFIND is "I could not check", and this returns it as
      // "it does not exist" — which sends the caller on to create it. That
      // is not destructive (MKCOL on an existing collection is refused by the
      // server, it does not replace anything), but the error the operator
      // then sees is a confusing create failure rather than the connectivity
      // problem that actually happened. So the real reason is logged here.
      log.warn(
        `[carddav] could not check whether ${path} exists: ` +
          `${err instanceof Error ? err.message : String(err)}; treating it as absent`,
      );
      return 'nothing';
    }
  }

  /** MKCOL an address book at `path`: undefined when made, the server's answer when not. */
  private async createAddressBook(path: string, folder: ContactFolder): Promise<HttpResponse | undefined> {
    // RFC 5689 Extended MKCOL (required by RFC 6352 §5.2 to create a CardDAV addressbook):
    // a plain MKCOL with no resourcetype just creates an ordinary WebDAV collection, invisible
    // to CardDAV discovery (which filters PROPFIND results by the {addressbook} resourcetype).
    const mkcol = `<?xml version="1.0" encoding="utf-8"?>
      <D:mkcol xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:carddav">
        <D:set>
          <D:prop>
            <D:resourcetype><D:collection/><C:addressbook/></D:resourcetype>
            <D:displayname>${this.escapeXml(folder.name || folder.path)}</D:displayname>
            ${folder.description ? `<C:addressbook-description>${this.escapeXml(folder.description)}</C:addressbook-description>` : ''}
          </D:prop>
        </D:set>
      </D:mkcol>`;

    const response = await this.requestWithRetry({
      method: 'MKCOL',
      url: this.buildUrl(path),
      body: mkcol,
      headers: {
        'Content-Type': 'application/xml',
        Authorization: `Basic ${Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64')}`,
      },
    });

    // The refusal is the caller's to read: `ensureContactFolder` turns it into
    // the error, or, where it says the place is wrong, into another place.
    return response.status === 201 ? undefined : response;
  }

  /**
   * Retry a write request a few times on a transient 5xx before giving up. Needed for the
   * demo/self-host Nextcloud backend, which uses SQLite by default -- a single-writer database
   * that genuinely returns "SQLSTATE[HY000]: General error: 5 database is locked" under
   * concurrent domain writes (confirmed live: calendar and contact syncs racing the same
   * account). The lock is transient by nature, so a short backoff is the standard mitigation
   * rather than requiring every demo deployment to run a concurrent-safe database.
   */
  private async requestWithRetry(
    options: HttpRequestOptions,
    tries?: Tries,
  ): Promise<HttpResponse> {
    // Shared with the other DAV writers and with the seed script's proven
    // parameters — see dav-retry.ts for why 5 attempts with jitter, and why
    // 423/429 count as transient alongside 5xx.
    return requestWithDavRetry(() => this.httpClient.request(options), heardBy(tries));
  }

  /**
   * THE UID, WHOLE (2026-09-17).
   *
   * This read `uidMatch[0].split(':')` and returned `parts[1]`, which is the
   * first colon-separated piece of the value and not the value:
   *
   *     UID:urn:uuid:8f2b…   →   'urn'
   *
   * `urn:uuid:` UIDs are what Apple, Nextcloud and many DAV servers emit, so
   * for a whole class of source data every card resolved to the SAME uid —
   * and therefore to the same filename, `urn.vcf`. The first card landed; the
   * second got a 412, which `uploadContact` reads as *"something is already
   * there, and it is exactly what we would have written"* and records as
   * placed. It was somebody else's card. That is silent loss, and the shape of
   * it — a wrong answer recorded as a good one — is worse than a failure.
   *
   * `extractUid` in `dav-multistatus.ts` has been correct the whole time: it
   * takes everything after the FIRST colon, tolerates a parameter
   * (`UID;VALUE=text:…`) and unfolds a wrapped line first. Both writers kept a
   * private broken copy instead; both now use the shared one.
   */
  private extractUidFromVcard(vcard: string): string {
    const uid = extractUid(vcard);
    if (uid === undefined) {
      throw new Error('Invalid vCard data: missing UID');
    }
    return uid;
  }

  /** One HEAD of a path, with this writer's credentials (`goneOrEdited`, `rewritePrecondition`). */
  private headOf(path: string): Promise<HttpResponse> {
    return this.requestWithRetry({
      method: 'HEAD',
      url: this.buildUrl(path),
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64')}`,
      },
    });
  }

  private async uploadContact(
    folderId: string,
    raw: RawContact,
    uid: string,
    overwrite = false,
    expectedTargetVersion?: string,
    /** Where the copy stands that is written over (`UpsertOptions.copyAt`). */
    copyAt?: string,
  ): Promise<{ path: string; etag?: string; conflicted?: boolean; gone?: boolean; alreadyHeld?: boolean }> {
    const contactPath = copyAt ?? `${folderId}${davObjectName(uid, 'vcf')}`;

    // Ownership, checked by the server in the PUT itself when our version is
    // strong, and by a read and a comparison when it is weak (workplan 0149
    // T3), a read that also finds a card deleted on the target
    // (`rewritePrecondition`). See the same guard in caldav-target-writer.ts:
    // the ledger's status records that we WROTE these bytes, not that they are
    // still the bytes we wrote.
    const precondition: RewritePrecondition = overwrite
      ? await rewritePrecondition(expectedTargetVersion, () => this.headOf(contactPath), contactPath)
      : {};
    if (precondition === 'gone') return { path: contactPath, gone: true };
    if (precondition === 'changed') return { path: contactPath, conflicted: true };
    const ifMatch = precondition.ifMatch;

    const tries = noneYet();
    const put = (): Promise<HttpResponse> => this.requestWithRetry({
      method: 'PUT',
      url: this.buildUrl(contactPath),
      body: raw.vcard,
      headers: {
        'Content-Type': 'text/vcard',
        // Create-only, atomically, UNLESS this is a deliberate rewrite. See
        // the same header in caldav-target-writer.ts: sending the precondition
        // on the update path made the server refuse with 412, which this
        // method then reported as success — a rewrite that silently did
        // nothing while the pass counted it as updated. The update path's
        // precondition is `If-Match`: our version when it is strong, `*` when
        // it is weak (`rewritePrecondition`).
        ...(overwrite ? (ifMatch !== undefined ? { 'If-Match': ifMatch } : {}) : { 'If-None-Match': '*' }),
        Authorization: `Basic ${Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64')}`,
      },
    }, tries);
    const sent = overwrite ? put() : firstWriteTo(this.buildUrl(contactPath), this.itsName, put);
    const response = await orWhatLanded(sent, tries, () => this.whatWeSentIsAt(contactPath, raw));
    if ('path' in response) return response;

    // 412: SOMETHING IS ALREADY AT THIS HREF, AND IT IS NOT OURS (workplan
    // 0149 T1). See the same branch in caldav-target-writer.ts: this returned
    // the bare path, and the card the book already had was recorded as one we
    // wrote, for a source change to overwrite and *apply deletions* to remove.
    // The book is asked who holds this UID; a card it names is adopted, and
    // with none named the href holds somebody else's card and the item fails.
    //
    // On the overwrite path it is `If-Match` refusing (workplan 0149 T3): the
    // card is no longer the one we wrote, so nothing was written and it is the
    // owner's now. A refusal with no precondition sent is answered the same.
    if (response.status === 412) {
      // Or the card is gone: a deleted copy answers `If-Match` with 412 too
      // (`goneOrEdited`), and is not the owner's edit.
      if (overwrite) {
        return (await goneOrEdited(() => this.headOf(contactPath), contactPath)) === 'gone'
          ? { path: contactPath, gone: true }
          : { path: contactPath, conflicted: true };
      }
      const held = await this.findContactByNaturalKey(folderId, uid);
      if (held !== undefined) return { path: held, alreadyHeld: true };
      throw withFailureCategory(
        'target_refused',
        new Error(
          `PUT for ${contactPath} was refused with 412: the target already holds something at ` +
            `that address, and no card in ${folderId} carries this contact's UID, so what is ` +
            'there is somebody else. Nothing was written, and nothing was recorded.',
        ),
      );
    }

    if (response.status !== 201 && response.status !== 204) {
      // THE 412 ABOVE, ON THE OTHER AXIS — the href was free, the UID was not.
      // See dav-uid-conflict.ts. A vCard's natural key is its UID and nothing
      // else (`naturalKeyTextForContact`), so unlike the CalDAV writer there
      // is no second key shape to exclude here: an object under this UID in
      // this book IS this contact.
      if (!overwrite && refusalSaysUidAlreadyPresent(response.body)) {
        // Only ever an href the SERVER named — a refusal is a claim about the
        // book, not a handle to the card.
        const held = await this.findContactByNaturalKey(folderId, uid);
        if (held !== undefined) return { path: held, alreadyHeld: true };
      }

      // What the SERVER said, then what is wrong with what WE sent — appended
      // only when there is something to append. A Sabre `TypeError` names no
      // property and no line, so on a refused card this note is the whole
      // diagnosis; on a well-formed one it is empty and the refusal reads
      // exactly as it did before.
      throw withFailureCategory(
        // No room left there (507) is not a refusal: its way out is to make some.
        response.status === 507 ? 'target_full' : 'target_refused',
        // The write did not happen and the destination is where to look.
        // Stated rather than left to the regex — see stated-failure-category.ts.
        new Error(
          `PUT failed for ${contactPath} with status ${response.status}: ` +
            `${davRefusalBody(response.body)}${payloadDefectNote(raw.vcard)}`,
        ),
      );
    }

    // `readVersion`, not `readEtag`: a weak ETag is recorded as weak (0149 T3).
    const version = readVersion(response);
    return { path: contactPath, ...(version !== undefined ? { etag: version } : {}) };
  }

  /** Whether the card at this address is, word for word, the one we sent and never heard of (0149 T8). */
  private async whatWeSentIsAt(contactPath: string, raw: RawContact): Promise<{ path: string; etag?: string } | undefined> {
    return theTextAt(this.httpClient, this.buildUrl(contactPath), this.config, contactPath, raw.vcard);
  }

  private escapeXml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /**
   * Remove a card this writer wrote (implements `TargetRemover`).
   *
   * Reached solely through an explicit owner decision in `applyDeletion` — see that
   * function for the gates. Reports `deleted` for the same reason as the calendar
   * writer: whether an address book keeps a deleted card is version-dependent, and
   * understating recoverability is the safe direction to be wrong in.
   */
  async removeItem(
    targetId: string,
    options?: { readonly expectedTargetVersion?: string; readonly onlyLook?: boolean },
  ): Promise<RemovalResult> {
    assertRemovableTargetId(targetId, 'this item');
    return removeDavResource({
      url: this.buildUrl(targetId),
      authorization: this.authHeader(),
      request: (opts) => this.httpClient.request(opts),
      kind: 'deleted',
      ...(options?.expectedTargetVersion !== undefined
        ? { expectedTargetVersion: options.expectedTargetVersion }
        : {}),
      ...(options?.onlyLook ? { onlyLook: true } : {}),
    });
  }

  tellWhatYouMake(tell: (made: PlaceMade) => Promise<void>): void {
    this.told = tell;
  }

  private async tellOf(path: string, folder: Pick<ContactFolder, 'name' | 'path'>): Promise<void> {
    await this.told?.({ targetId: path, name: folder.name || folder.path, depth: 0 });
  }

  /**
   * Remove an address book while it is empty (`TargetPlaces`, workplan 0190). `dav-places.ts` says what the DELETE is held to. Not the one
   * that a Nextcloud makes for each account by itself (`contacts`), nor those that it fills itself: who made it there cannot be told for sure.
   */
  async removePlace(targetId: string, options?: Parameters<TargetPlaces['removePlace']>[1]): Promise<PlaceRemoval> {
    assertRemovablePlace(targetId, 'this collection');
    if (/[?#]/.test(targetId)) throw new Error('Refusing to remove this collection: its address ends before its name does. Nothing was changed.');
    const path = this.normalizeAddressBookPath(targetId);
    if (path === `${this.assumedHome()}contacts/` || isKeptByNextcloud(path)) return { stays: 'the_accounts_own' };
    const at = { url: this.buildUrl(path), authorization: this.authHeader(), request: (asked: HttpRequestOptions) => this.httpClient.request(asked) };
    return removeWhileEmpty(at, {
      look: () => lookIntoCollection(at, 'addressbook', options?.was?.name),
      kind: 'deleted',
      keptInABin: false,
      ...(options?.onlyLook ? { onlyLook: true } : {}),
    });
  }

  /** The address book that a folder's copies are in, or else the one that `ensureContactFolder` would take for it. Makes none. */
  async placesOf(folder: { readonly path: string; readonly name?: string }, homes: ReadonlyArray<string> = []): Promise<ReadonlyArray<PlaceMade>> {
    const names = new Map<string, string | undefined>();
    const ask = async (path: string, mustKnow: true | 'or throw'): Promise<AtAddress> => {
      const there = await this.whatIsAt(path, mustKnow);
      if (typeof there !== 'string') names.set(path, there.displayName);
      return there;
    };
    const asPlaces = (paths: ReadonlyArray<string>): PlaceMade[] =>
      paths.map((path) => ({ targetId: path, name: names.get(path) ?? path.split('/').filter(Boolean).at(-1) ?? path, depth: 0 }));
    for (const home of homes) await ask(home, true);
    if (names.size > 0) return asPlaces([...names.keys()]);

    const { path, there } = await placeFor(folder, undefined, {
      fallback: 'contacts',
      pathOf: (slug) => this.normalizeAddressBookPath(`addressbooks/users/${this.config.username}/${slug}`),
      at: (address) => ask(address, 'or throw'),
    });
    if (there) return asPlaces([path]);
    const { home, books } = await this.accountBooks();
    const its = home === this.assumedHome() ? undefined : this.itsPlaceAmong(folder, home, books).free;
    if (its === undefined) return [];
    names.set(its.path, its.displayName);
    return asPlaces([its.path]);
  }

  private buildUrl(path: string): string {
    const baseUrl = this.config.url.replace(/\/$/, '');
    const normalizedPath = path.replace(/^\/+/, '');
    return `${baseUrl}/${normalizedPath}`;
  }
}

/**
 * HTTP client interface for CardDAV requests
 */
export interface HttpClient {
  request(options: HttpRequestOptions): Promise<HttpResponse>;
}

export interface HttpRequestOptions {
  method: string;
  url: string;
  /** Text: XML, or the item as it is written. Anything else is refused (`textBodyOf`). */
  body?: string;
  headers?: Record<string, string>;
}

export interface HttpResponse {
  status: number;
  body: string;
  headers: Record<string, string>;
}

/**
 * Create a default HTTP client using Node.js fetch
 */
function createDefaultHttpClient(): HttpClient {
  return {
    async request(options: HttpRequestOptions): Promise<HttpResponse> {
      const response = await tenantFetch(options.url, {
        method: options.method,
        headers: options.headers,
        // Text, or none. Anything else is refused and nothing is sent (`textBodyOf`).
        body: textBodyOf(options, 'The CardDAV target'),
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
