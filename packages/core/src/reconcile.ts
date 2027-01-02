// Copyright 2026 The Ownpace authors (Apache-2.0)
import { applyTargetFolderPrefix,
  asWrittenBefore,
  contentHash,
  displayNameForMessage,
  ensureMessageId,
  isUsableMessageId,
  naturalKeyHash,
  normalizeMessageId,
  readMessageId,
  mapWithConcurrency as _mapWithConcurrency,
  type LedgerRecord,
  type RunShadowPass,
  type SourceConnector,
  type TargetWriter,
  type ReconcileResult as _ReconcileResult,
  type MailItem,
  type MailFolder,
  type RawMessage,
  type SpecialUse,
  DEFAULT_EXCLUDE_SPECIAL_USE,
  DEFAULT_CONCURRENCY,
  discardedScanCursorKey,
  keywordVersion,
  mailFolderLeftOut,
  passClock,
  STARTED_OVER_KEY,
  wasJustWrittenTo,
  type SyncCursor,
} from '@openmig/shared';
import { runDomainSync, type DomainSyncDeps as _DomainSyncDeps } from './domain-sync.ts';
import { failureSideOf, OurBooksRefused, sided } from './failure-side.ts';
import { LettersUnderOneId } from './letters-under-one-id.ts';
import { mailInWindow } from '@openmig/shared';

/**
 * One-way, non-destructive shadow pass for a single mapping — workplan 0001, T4.
 *
 * Idempotent (run twice -> the second pass creates 0) and non-destructive (never deletes or
 * overwrites on the target; source deletions are not propagated). Idempotency is anchored on the
 * natural key via the ledger fast-path, and `TargetWriter.upsertEmail` is itself create-if-absent
 * (ADR-0020), so even a wiped ledger cannot produce duplicates.
 *
 * Throughput/memory: folders run sequentially; within a folder, items are processed with BOUNDED
 * CONCURRENCY (`deps.concurrency`, default 4). Items in a folder have distinct Message-IDs, so
 * parallelism is race-free, and the cap bounds peak memory to ~`concurrency` bodies in flight.
 *
 * Incremental cursors: when `deps.cursors` is provided, each folder lists only items changed since
 * the stored cursor and the new cursor is persisted ONLY AFTER the folder completes successfully
 * (a failed folder keeps its old cursor and is re-scanned next pass). Cursors are non-authoritative
 * (ADR-0020): absent/lost/malformed just means a full, still-idempotent re-scan.
 */
export const runShadowPass: RunShadowPass = async (deps) => {
  const { tenantId, mappingId, source, target, ledger, cursors, onCollision } = deps;
  const concurrency = deps.concurrency ?? DEFAULT_CONCURRENCY;
  const excluded = deps.excludeSpecialUse ?? DEFAULT_EXCLUDE_SPECIAL_USE;
  /** Which special-use roles were actually present and skipped, each once, for the report. */
  const excludedCollections: SpecialUse[] = [];
  /** The folders left out, by path: what a copy made before a folder was left out was copied from. */
  const leftOut = new Set<string>();
  /**
   * The owner's BIN folders, captured while filtering them out of the copy:
   * the trash, and every folder in it, which a person put there by deleting it.
   *
   * Populated by `listFolders` below, and read by `listDiscardedKeys` after it —
   * which is safe because the loop always lists folders first. Empty when the
   * mailbox has no trash folder, or when the owner brought trash INTO scope: an
   * item being migrated as content cannot also be read as a deletion.
   */
  let bins: ReadonlyArray<MailFolder> = [];
  /** Whether this account has a folder that shows the mail of the others, as `listFolders` found it. */
  let anyFolderShowsOthersMail = false;
  /** The folders of what is still being written, by the role the server gives them. */
  let draftFolders: ReadonlySet<string> = new Set();
  /** Of those, the ones this pass reads. */
  let draftFoldersRead: ReadonlySet<string> = new Set();
  const began = (deps.now ?? Date.now)();
  /**
   * IT STARTED OVER ONCE, and then its own copies lie in the new account's bin (workplan 0190, 2027-01-02): over JMAP, where a writer looks
   * for an email in the whole account. Found there, each counted as there already. The provider empties its bin by itself, and then the mail was
   * in neither account as far as its owner could see. So from then on a copy that lies in the bin and nowhere else is not there.
   */
  const notFromTheBin = (await cursors?.get(tenantId, mappingId, STARTED_OVER_KEY)) !== undefined ? ({ notFromTheBin: true } as const) : {};
  /** Which emails share a Message-ID with another one, and the key that each of them has (0092 T17). */
  const letters = await LettersUnderOneId.of({
    tenantId,
    mappingId,
    ledger,
    ...(cursors ? { cursors } : {}),
    isOfDrafts: (path) => draftFolders.has(path),
    ...(target.sentAtOfCopies
      ? {
          askTheCopies: sided('target', (rows: ReadonlyArray<LedgerRecord>) =>
            target.sentAtOfCopies!(
              rows.map(({ targetId, targetCollection, targetVersion, naturalKey }) => ({
                targetId,
                ...(targetCollection !== undefined ? { mailboxId: targetCollection } : {}),
                ...(targetVersion !== undefined ? { expectedTargetVersion: targetVersion } : {}),
                ...(naturalKey !== undefined ? { naturalKey } : {}),
              })),
            ),
          ),
        }
      : {}),
    read: async (item) => (await source.fetch(item)).rfc822,
    isReadNext: cursors?.forget !== undefined && deps.sourceIsAuthorityOnExistence,
  });
  const byOurBooks = (looked: Promise<void>): Promise<void> =>
    looked.catch((err: unknown) => {
      throw failureSideOf(err) === undefined ? new OurBooksRefused(err) : err;
    });

  // Delegate to generalized runDomainSync with mail-specific injections
  const result = await runDomainSync<SourceConnector, TargetWriter, MailItem, MailFolder>({
    tenantId,
    mappingId,
    domain: 'email',
    source,
    target,
    ledger,
    cursors,
    concurrency,
    // The pass's phase: its data type's own (`readPathPhases`; 0117 D4),
    // carried down verbatim. `runDomainSync` reads it to decide whether the
    // deletion detectors exist at all.
    sourceIsAuthorityOnExistence: deps.sourceIsAuthorityOnExistence,
    // And how to ask it again before the pass concludes anything (2026-10-05).
    stillTheAuthority: deps.stillTheAuthority,
    ...passClock(deps),
    // A test migration's marked listing (workplan 0162): the source says so
    // about itself, and the loop makes a mailbox at its first marked message.
    ...(source.markedOnly ? { markedOnly: true } : {}),
    // Gmail (the owner, 2026-11-24): All Mail is listed last and yields only
    // what no other folder carried, and a message under two labels is in two
    // places rather than moved. Both are the source's word about itself.
    catchAll: (folder) => folder.catchAll === true,
    ...(source.severalPlacesAtOnce ? { severalPlacesAtOnce: true } : {}),
    // Every other mail server keeps a message once for each folder it lies in, so each folder
    // gets its copy (0092 T13). Not on one with a folder that only shows what the others hold
    // (`showsOtherFoldersMail`): there a second folder says nothing of a second message.
    furtherPlaces: {
      apart: () => !source.severalPlacesAtOnce && !anyFolderShowsOthersMail,
      namesWhatLeft: () => source.namesWhatLeft === true,
      // A mail keeps its Message-ID when it is sent, and a pass that came while it was being
      // written has its draft (0092 T16).
      drafts: (folder) => draftFolders.has(folder),
    },
    // And a pass that came by itself does not take one somebody wrote to within the last day (0092
    // T19). Gmail shows a draft once more in All Mail, where it is left to the folder of drafts:
    // copied from there it would land in the archive.
    ...(deps.draftsRest
      ? {
          stillBeingWritten: (item: MailItem, folder: MailFolder) => {
            const here = draftFoldersRead.has(folder.path);
            const shownAgain = folder.catchAll === true && draftFoldersRead.size > 0 && item.keywords.includes('$draft');
            if (!(here || shownAgain) || !wasJustWrittenTo(item, began)) return undefined;
            return here ? ('here' as const) : ('elsewhere' as const);
          },
        }
      : {}),
    // FOLDERS THE OWNER ASKED US TO LEAVE BEHIND never reach the loop.
    //
    // Filtered here rather than inside the loop because a skipped folder is not
    // a skipped ITEM: nothing about it should touch the ledger, the cursor
    // store, or any of the pass counters. It is out of scope, and out of scope
    // should look like it was never listed.
    //
    // Reported, not silent — see `excludedCollections` below. Quietly not
    // copying someone's Deleted Items is the same failure as quietly copying it.
    listFolders: async () => {
      const all = await source.listFolders();
      anyFolderShowsOthersMail = all.some(showsOtherFoldersMail);
      draftFolders = new Set(all.filter((f) => f.specialUse === 'drafts').map((f) => f.path));
      const keep: MailFolder[] = [];
      const binned: MailFolder[] = [];
      for (const f of all) {
        const role = mailFolderLeftOut(f, excluded);
        if (role === undefined) {
          keep.push(f);
          continue;
        }
        leftOut.add(f.path);
        if (!excludedCollections.includes(role)) excludedCollections.push(role);
        if (role === 'trash') binned.push(f);
      }
      draftFoldersRead = new Set(keep.filter((f) => draftFolders.has(f.path)).map((f) => f.path));
      // TRASH ONLY, not every excluded role. A message in Junk was very likely
      // put there by a spam filter rather than by a person, and the entire value
      // of this signal is that it is unambiguous owner intent; reading Junk as
      // "deleted" would report the owner's own mail as thrown away on the
      // strength of somebody else's classifier. Junk stays out of scope as
      // content and says nothing about lifecycle.
      bins = binned;
      return keep;
    },
    // A copy made from one of them, before it was left out, is no deletion:
    // the message was in the bin when it was copied (2026-12-23).
    leftOutCollection: (collection) => leftOut.has(collection),
    isOnItsWayOut: (item) => item.deleted === true,
    // A window's `since` reaches the source only when there is one, so every
    // other pass asks exactly what it always asked (workplan 0170 §3.5).
    //
    // And the messages it saw and did not hand over, by the key each has in the
    // ledger, so the loop can tell a message that is still there from one that
    // is gone (`alsoHere`).
    listSince: async (folder, cursor, options) => {
      const { alsoHere, alsoHereSentAt, ...listed } = await (options
        ? source.listSince(folder, cursor, options)
        : source.listSince(folder, cursor));
      // With those that a test migration or a window sets aside: one of them is no sign of life of another.
      await byOurBooks(letters.lookAt(folder.path, [...listed.items, ...(listed.unmarked ?? [])], cursor === undefined || listed.startedOver === true));
      return {
        ...listed,
        ...(alsoHere ? { alsoHere: letters.keysIn(folder.path, alsoHere, alsoHereSentAt) } : {}),
      };
    },
    // KEPT IN STEP (workplan 0171 §5.3). A message's version is its keywords,
    // `kw:` and the sorted keywords, recorded in the row's `source_version`
    // when it is written; a known message whose keywords changed at the source
    // is patched at the destination, never rewritten. None for a message whose
    // read state the source could not tell: its keywords are a guess.
    sourceVersion: (item) => ((item as MailItem).readStateUnknown ? undefined : keywordVersion((item as MailItem).keywords)),
    versionIsKeywords: true,
    ...(target.updateKeywords
      ? {
          updateKeywords: (targetId: string, { messageId }: MailItem, change, where) =>
            target.updateKeywords!(where.collectionId, targetId, change, {
              ...(where.targetVersion !== undefined ? { expectedTargetVersion: where.targetVersion } : {}),
              ...(isUsableMessageId(messageId) ? { naturalKey: messageId } : {}),
              ...(where.sizeBytes !== undefined ? { sizeBytes: where.sizeBytes } : {}),
              ...(where.sentAt !== undefined ? { sentAt: where.sentAt } : {}),
            }),
        }
      : {}),
    ...(deps.window
      ? { window: { ...deps.window, holds: (item: MailItem) => mailInWindow(item, deps.window!.since) } }
      : {}),
    // Recorded at copy time so a later removal report can be matched back —
    // mail was the ONE domain that never recorded it, which is why 0023's
    // reported-removals follow-up (Graph delta `@removed`, now returned by
    // `listSince` above) had nothing to land on. Graph's `id` / IMAP's
    // folder:uid; `findBySourceRef` is the way back.
    sourceRef: (item) => (item as MailItem).sourceRef,
    // WHAT THE OWNER THREW AWAY — the mail domain's only deletion signal over
    // IMAP (Graph also reports its own removals, through `listSince` above).
    // Read only while the old system decides what exists (0117 D4): after
    // cutover `runDomainSync` drops this closure before the pass begins
    // (`withSides`), and a pass the cutover overtook does not call it either
    // (`stillTheAuthority`).
    //
    // IMAP has no removal report of the kind CalDAV's `sync-collection` gives,
    // and a mailbox cannot be enumerated cheaply enough to run absence-counting
    // every pass. So until this existed, a message the owner deleted in the old
    // system produced NOTHING: the target kept its copy in silence.
    //
    // The bin is read with its OWN cursor namespace, and that is load-bearing.
    // Sharing the folder's content cursor would mean that an owner who later
    // brought trash into scope (`excludeSpecialUse: []`) found the cursor already
    // advanced past every message in it — so those messages would never be
    // copied, and the ledger would have no row to show it. Cursors are
    // non-authoritative (ADR-0020), so the worst this namespace can cost is a
    // full re-list, which is idempotent; sharing one could cost real data.
    // Always supplied, and it answers `[]` when there is no bin to read: a
    // mailbox with no trash folder, or an owner who brought trash into scope, so
    // that its contents are being migrated rather than interpreted.
    listDiscardedKeys: async () => {
      const keys: string[] = [];
      const places: Array<[key: string, place: SyncCursor]> = [];
      for (const bin of bins) {
        const scanKey = discardedScanCursorKey(bin.path);
        const prev = await cursors?.get(tenantId, mappingId, scanKey);
        const { items: isNew, nextCursor } = await source.listSince(bin, prev);
        await byOurBooks(letters.lookInTheBin(bin.path, isNew));
        // From its beginning once more for the ids that turned out to be of several emails. An earlier release heard them as one: of two
        // scans nobody was asked about the one that was thrown away, for the other was still there (0092 T17). And for these ids alone,
        // or of an ordinary email in two folders the wrong copy is asked about.
        const before = prev !== undefined && letters.hearsTheBin ? (await source.listSince(bin)).items.filter(({ messageId }) => letters.isOfSeveral(messageId)) : [];
        const items = [...before, ...isNew];
        // A message with no Message-ID cannot be matched to anything we copied,
        // so there is nothing to report. Nothing is lost by skipping it: those
        // items are counted as `unkeyable` wherever they are listed in scope.
        // `<>` is none either (RSK-01 F23): its key was the one key every such
        // message shared, and reporting it would name another message's copy.
        for (const item of items) if (isUsableMessageId(item.messageId)) keys.push(letters.keyOf(item.messageId, letters.sentAt(item)));
        places.push([scanKey, nextCursor]);
      }
      // `unnameable: 0` is a claim, not a default, and mail can make it: a
      // message with no Message-ID could never be KEYED, so it was never
      // copied either — there is no target copy for a deletion to act on, and
      // the item is already counted as `unkeyable` where it was listed in
      // scope. That is the test `TrashListing` states, and this is the case
      // that passes it. The file sources cannot say the same: a binned file
      // had a perfectly good path when it was copied, so an entry they cannot
      // name is a capability lost, not an item that was never there.
      //
      // Advanced only after the whole bin was listed, for the same reason the content
      // cursors are, and after what it says is on the rows: a message in it is listed
      // once. Until 2027-01-01 a pass that was cut off in between had advanced it
      // already, and nobody was ever asked about what was thrown away (0092 T44).
      const keepPlace = async (): Promise<void> => {
        for (const [key, place] of places) await cursors?.set(tenantId, mappingId, key, place);
        await letters.heardTheBin();
      };
      return { keys, unnameable: 0, keepPlace };
    },
    fetchRaw: async (item) => {
      const raw = await source.fetch(item);
      // Mail with no Message-ID cannot be keyed, and used to be dropped by the
      // source entirely: never copied, and invisible to both halves of the
      // verification gate. Give it one, derived from its own bytes so it is
      // stable across passes, and WRITE it into the message so the target
      // reindexer reads back exactly the key the ledger stored.
      //
      // Doing it here rather than in the writer is deliberate: the returned
      // `raw` is what gets upserted AND what `contentHash` below hashes, so the
      // ledger's content hash describes the bytes actually on the target. Hash
      // the original instead and §20 checksum sampling flags every one of these
      // as corrupt.
      const ensured = ensureMessageId(raw.rfc822);
      // Size of the bytes we actually fetched and are about to write — NOT
      // `item.size` from the listing.
      //
      // `item.size` is optional on MailItem and depends on the source having
      // asked for RFC822.SIZE; when it is absent this fell back to 0, and since
      // it did so for every message the ledger's whole mail total came out 0.
      // §20 then compared a source total of 0 against a measured target total,
      // which is not a comparison at all — observed live as
      // `mail bytes: source=0 target=7695`.
      //
      // The fetched bytes are always available here, are what `contentHash`
      // below hashes, and are what the target receives — so this is both more
      // robust and more truthful than the listing's advertised size.
      if (!ensured.generated) {
        return { raw, sizeBytes: raw.rfc822.byteLength };
      }
      return {
        raw: { ...raw, rfc822: ensured.rfc822 } satisfies RawMessage,
        sizeBytes: ensured.rfc822.byteLength,
      };
    },
    upsert: async (mailboxId, raw, item, options) => {
      const how = { ...(options?.ownCopyHere ? { ownCopyHere: true } : {}), ...notFromTheBin };
      return Object.keys(how).length > 0
        ? target.upsertEmail(mailboxId, raw as RawMessage, (item as MailItem).keywords, how)
        : target.upsertEmail(mailboxId, raw as RawMessage, (item as MailItem).keywords);
    },
    // Undefined for a message the source could not key: its natural key is a
    // hash of its own bytes, which are not available until the fetch.
    //
    // A Message-ID that is empty inside its brackets, `<>` or `< >`, is no key
    // either (an outside, read-only check of 2026-12-01, RSK-01 F23). It
    // normalised to nothing, so every message listed with one shared one key:
    // the first was copied and every other skipped as already there. A
    // listing that passes such an id on as it is, as Graph's
    // `internetMessageId` does, now reaches the same id from the bytes.
    //
    // And where several emails have one Message-ID, each of the others has a key of its own (0092 T17).
    naturalKey: (item) => (isUsableMessageId((item as MailItem).messageId) ? letters.keyOf(item.messageId, letters.sentAt(item)) : undefined),
    letters: { sentAt: (item) => letters.sentAt(item), wasRead: (folder) => letters.wasRead(folder) },
    naturalKeyFromRaw: (_item, raw) =>
      naturalKeyHash(ensureMessageId((raw as RawMessage).rfc822).messageId),
    // What such a message was keyed and written as before 2026-10-03, a hash
    // of its raw bytes (ADR-0020's amendment): asked when the normalised key
    // finds no row, so a copy made under it is not made again. From the bytes
    // as the source served them, which is what that hash was taken of, under
    // the id they carried then (`asWrittenBefore`).
    legacyKeysFromRaw: (_item, raw) => {
      const before = asWrittenBefore((raw as RawMessage).rfc822);
      if (before === undefined) return [];
      return [
        {
          naturalKeyHash: naturalKeyHash(before.messageId),
          naturalKey: normalizeMessageId(before.messageId),
          raw: { ...(raw as RawMessage), rfc822: before.rfc822 } satisfies RawMessage,
        },
      ];
    },
    // The target's own existence check, for the id such a copy carries: what
    // keeps an empty ledger from copying it again (ADR-0020). Asked of the
    // same `findByNaturalKey` the writers ask, which throws rather than answer
    // "not there" when it cannot tell.
    //
    // It finds a copy in the bin as well, which after starting over is one that we put there (`notFromTheBin`).
    // That says under which id the email is written and no more: it is written all the same, and there the bin does not count.
    legacyCopyOnTarget: async (mailboxId, legacy) => {
      const id = readMessageId((legacy.raw as RawMessage).rfc822);
      return id !== undefined && (await target.findByNaturalKey(mailboxId, id)) !== undefined;
    },
    // The Message-ID a person would search their old mailbox for. Through the
    // SAME `ensureMessageId` the key uses when the listing had none, so the two
    // describe one message rather than two.
    //
    // Until a message without one is read, the folder and the server's own
    // number for it, and when it was received: what a failure to read it is
    // recorded with (2026-12-23). The date tells it from the message a
    // renumbered mailbox can put under the same number. Not its Subject, which
    // the listing may have: one is kept once the message has been fetched, as
    // the privacy notice says (§4.2).
    naturalKeyText: (item, raw) =>
      raw !== undefined
        ? normalizeMessageId(ensureMessageId((raw as RawMessage).rfc822).messageId)
        : isUsableMessageId((item as MailItem).messageId)
          ? normalizeMessageId((item as MailItem).messageId)
          : `${(item as MailItem).sourceRef} ${(item as MailItem).receivedAt}`,
    // The SUBJECT, which is what a person recognises the message by — and the
    // only name mail has. Only from `raw`: the listing carries a Message-ID, a
    // folder and a size, and nothing a human would read. A message not yet
    // fetched therefore has no name and the screen shows its identifier, the
    // same fallback every domain had before #995.
    displayName: (_item, raw) =>
      raw === undefined ? undefined : displayNameForMessage((raw as RawMessage).rfc822),
    contentHash: (raw) => contentHash((raw as RawMessage).rfc822),
    ensureCollection: ({ underRole, ...folder }, homes) =>
      target.ensureMailbox(
        // The one composition (`applyTargetFolderPrefix`), shared with the
        // destructive path: the mailbox created here is the mailbox a removal
        // must later open, and two spellings of it is how an IMAP UID gets
        // looked up in the wrong one.
        deps.targetFolderPrefix
          ? {
              ...folder,
              path: applyTargetFolderPrefix(deps.targetFolderPrefix, folder.path),
              ...(folder.place ? { place: [...deps.targetFolderPrefix.split('/'), ...folder.place] } : {}),
              // And no `underRole`: in a folder of its own, *Archief* is one like any other.
            }
          : { ...folder, ...(underRole !== undefined ? { underRole } : {}) },
        homes?.[0],
      ),
    ...(target.idsWithinMailbox ? { idsWithinCollection: true } : {}),
    ...(onCollision ? { onCollision } : {}),
    // The endpoint's daily download meter (0090 T4) — absent means no
    // ceiling; present means the loop stops at zero remaining, as a
    // scheduled pause rather than an error.
    ...(deps.downloadMeter ? { downloadMeter: deps.downloadMeter } : {}),
  });

  // Return compatible ReconcileResult (map failed to 0 for backward compatibility)
  return {
    // Whether the window is in, for a pass that read one (workplan 0170 §3.3).
    ...(result.windowComplete !== undefined ? { windowComplete: result.windowComplete } : {}),
    collectionsListed: result.collectionsListed,
    ...(result.scannedNothing ? { scannedNothing: result.scannedNothing } : {}),
    scanned: result.scanned,
    created: result.created,
    firstCopyBytes: result.firstCopyBytes,
    ...(result.heldAtCeiling > 0 ? { heldAtCeiling: result.heldAtCeiling } : {}),
    ...(result.leftToTheirWriter > 0 ? { draftsWaiting: result.leftToTheirWriter } : {}),
    // Mail was the one data type whose pass measured itself and told nobody, so its `lastPass`
    // stayed empty. The drafts are in it because the migration's page says how many wait.
    ...(result.metrics
      ? { metrics: { ...result.metrics, ...(result.leftToTheirWriter > 0 ? { draftsWaiting: result.leftToTheirWriter } : {}) } }
      : {}),
    skipped: result.skipped,
    adopted: result.adopted,
    // The one count this result dropped, beside the comment below saying every
    // dropped count has turned out to be one somebody needed.
    updated: result.updated,
    moved: result.moved,
    drift: result.drift,
    // Passed through rather than dropped. The ledger is where these persist and
    // `/deletions` reads them from there — but a caller that logs a pass summary
    // should not have to query the database to learn that the owner deleted 40
    // messages, and every count this result omitted has eventually turned out to
    // be a fact somebody needed.
    ...(result.deletions.length > 0 ? { deletions: result.deletions } : {}),
    ...(excludedCollections.length > 0 ? { excludedCollections } : {}),
    ...(result.reappearedAfterRemoval > 0
      ? { reappearedAfterRemoval: result.reappearedAfterRemoval }
      : {}),
    // A folder the pass could not list, carried for the same reason: the
    // runner names it on the owner's status line (0055 T3 (e), the owner's
    // "2a"), and a mail result that dropped it would leave a mailbox's
    // unread folder the one kind nobody is told about.
    ...(result.unreadCollections ? { unreadCollections: result.unreadCollections } : {}),
    // A scheduled pause is a fact the pass summary must carry — a caller who
    // sees created: 0 with no reason would read a pause as a stall.
    ...(result.budgetPause ? { budgetPause: result.budgetPause } : {}),
    ...(result.deadlinePause ? { deadlinePause: result.deadlinePause } : {}),
    // And the stop it was told to make (2026-09-29). Dropped here, a mail pass
    // the owner paused would reach its dispatcher looking finished.
    ...(result.haltPause ? { haltPause: result.haltPause } : {}),
    // The copies whose flags this pass brought in step with the source, and
    // those it had to leave (workplan 0171 §5.3).
    ...(result.keywordsUpdated ? { keywordsUpdated: result.keywordsUpdated } : {}),
    ...(result.keywordsLeft ? { keywordsLeft: result.keywordsLeft } : {}),
  };
};

/**
 * A folder that shows messages of the other folders once more, by the server's own word: all
 * mail, the starred, the important ones (RFC 6154 `\\All` and `\\Flagged`, and `\\Important`).
 */
function showsOtherFoldersMail(folder: MailFolder): boolean {
  return (folder.listAttributes ?? []).some((said) => /^\\(all|flagged|important)$/i.test(said));
}

/**
 * Dependency bundle for a shadow pass — shared's `ReconcileDeps`, re-exported.
 *
 * This file carried a field-for-field DUPLICATE of the interface until
 * 2026-08-16, labeled "the original type for backward compatibility". The
 * authoritative one has always been shared's — it is what types
 * `RunShadowPass`, the signature this file implements — and the twin's only
 * remaining effect was that a field added to one had to be remembered on the
 * other (targetFolderPrefix was nearly added to only this one). One
 * definition, re-exported so `@openmig/core`'s surface is unchanged.
 */
export type { ReconcileDeps } from '@openmig/shared';
