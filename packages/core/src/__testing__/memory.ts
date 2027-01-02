// Copyright 2026 The Ownpace authors (Apache-2.0)
import type {
  CopyThere,
  CopyOfTwoAccounts,
  CursorStore,
  DiscoveryDomain,
  FailureAction,
  FormerName,
  ItemFailure,
  ItemMove,
  ItemDeletion,
  EarlierExport,
  DeletionAction,
  Ledger,
  LedgerRecord,
  LedgerVerificationReader,
  MailFolder,
  MoveAction,
  MailItem,
  MailKeyword,
  KeywordChange,
  KeywordsPatched,
  NotCopied,
  NotCopiedStatus,
  PlaceMade,
  RawMessage,
  SetupStepRow,
  ShareGrantRow,
  ConfirmedAddressChangeRow,
  AddressChangesCounted,
  MappingId,
  SourceConnector,
  SyncCursor,
  TargetEntry,
  TargetReindexer,
  TargetWriter,
  TenantId,
  UpsertResult,
} from '@openmig/shared';
import {
  beforeItStartedOverKey,
  bytesToCopyAgain,
  hasABareName,
  CHECKS_TAKEN_BACK_KEY,
  dataTypeOfShare,
  isACollectionsCursor,
  isKeptForOneOf,
  OLD_COPIES_LISTED_KEY,
  OLD_COPIES_ORDERED_KEY,
  OLD_COPIES_REMOVED_KEY,
  STARTED_OVER_KEY,
  STAYS_WHEN_ALL_STARTS_OVER,
  isOnTarget,
  readMessageId,
  normalizeMessageId,
  sentAtAnotherMoment,
  readSentAt,
  MAX_ITEM_ATTEMPTS,
  DELETION_CONFIRMATIONS,
  classifyFailure,
  isAlsoElsewhere,
  areOneFile,
  folderOnRow,
  nameOnRow,
  type FailureSide,
  type FailureCategory,
  guardsAnAddressRewrite,
  waitsForAnAddressChange,
  rightOfWhom,
} from '@openmig/shared';

/**
 * `{ displayName }` when a row names its item, by PgLedger's one rule
 * (`nameOnRow`): the stored name, or a file's last path segment.
 */
function named(r: LedgerRecord): { readonly displayName?: string } {
  const name = nameOnRow({ domain: r.itemType, displayName: r.displayName, naturalKey: r.naturalKey });
  return name ? { displayName: name } : {};
}

/** Seed shape for {@link MemorySource}. */
export interface SeedMessage {
  readonly folderPath: string;
  readonly messageId: string;
  readonly rfc822: string;
  readonly keywords?: ReadonlyArray<MailKeyword>;
  /**
   * RFC 6154 role, when the folder's NAME does not imply one.
   *
   * `add` guesses inbox and sent from the path and calls everything else
   * `normal`, which is wrong for the one role that now carries meaning: a folder
   * called `Trash` is the owner's bin, and the deletion signal depends on knowing
   * that. A real IMAP source reads it from the LIST flags, never from the name.
   */
  readonly specialUse?: MailFolder['specialUse'];
  /** The Trash or Spam folder this one lies in, as a real source says it. */
  readonly insideOf?: MailFolder['insideOf'];
  /** When it arrived, ISO 8601; the epoch when not given. A window reads it (0170). */
  readonly receivedAt?: string;
}

let idCounter = 0;
const nextId = (prefix: string): string => `${prefix}-${(idCounter += 1)}`;

/** In-memory, read-only source connector. */
export class MemorySource implements SourceConnector {
  private readonly byFolder = new Map<string, MailItem[]>();
  private readonly raw = new Map<string, Uint8Array>();
  private readonly folders = new Map<string, MailFolder>();
  /** Stands in for the IMAP UID: unique per message, independent of Message-ID. */
  private nextSeq = 1;

  add(seed: SeedMessage): void {
    const specialUse: MailFolder['specialUse'] =
      seed.specialUse ??
      (seed.folderPath.toUpperCase() === 'INBOX'
        ? 'inbox'
        : seed.folderPath.toLowerCase() === 'sent'
          ? 'sent'
          : 'normal');
    const folder: MailFolder =
      // An explicit role always wins, including over a folder already recorded
      // with a guessed one — otherwise the first `add` for a path would fix its
      // role forever and seeding order would decide whether the bin is a bin.
      seed.specialUse !== undefined
        ? { path: seed.folderPath, specialUse, ...(seed.insideOf ? { insideOf: seed.insideOf } : {}) }
        : (this.folders.get(seed.folderPath) ?? {
            path: seed.folderPath,
            specialUse,
            ...(seed.insideOf ? { insideOf: seed.insideOf } : {}),
          });
    this.folders.set(seed.folderPath, folder);

    // Unique per added message, mirroring the real IMAP source, whose
    // sourceRef is `${folder.path}:${uid}`. Keying it by messageId instead
    // collides for messages that arrive WITHOUT one (they all share ''), so the
    // second would silently overwrite the first's bytes — the double would then
    // "prove" a deduplication that the real source never performs.
    const sourceRef = `${seed.folderPath}:${this.nextSeq++}`;
    const rfc822 = new TextEncoder().encode(seed.rfc822);
    // As both real sources say it, of its own `Date:` line, and not of a draft.
    const sentAt = seed.keywords?.includes('$draft') ? undefined : readSentAt(rfc822);
    const item: MailItem = {
      messageId: seed.messageId,
      folder,
      keywords: seed.keywords ?? [],
      receivedAt: seed.receivedAt ?? new Date(0).toISOString(),
      ...(sentAt !== undefined ? { sentAt } : {}),
      sourceRef,
    };
    const list = this.byFolder.get(seed.folderPath) ?? [];
    list.push(item);
    this.byFolder.set(seed.folderPath, list);
    this.raw.set(sourceRef, rfc822);
  }

  /**
   * What an IMAP client does when the owner deletes a message: it MOVES.
   *
   * The message keeps its Message-ID — so the natural key, and therefore the
   * ledger row, is the same one — leaves the folder it was in, and arrives in the
   * destination with a NEW UID, which is why the sourceRef is reissued. Getting
   * that wrong in the fake would prove a deletion signal that depended on the
   * source handing back an identifier it does not.
   *
   * Returns false when the message is not in `from`, so a test cannot silently
   * assert on a move that never happened.
   */
  move(messageId: string, from: string, to: string): boolean {
    const source = this.byFolder.get(from) ?? [];
    const at = source.findIndex((i) => i.messageId === messageId);
    if (at < 0) return false;
    const [item] = source.splice(at, 1);
    const bytes = this.raw.get(item!.sourceRef);
    const destination = this.folders.get(to);
    if (!destination) throw new Error(`MemorySource.move: no folder ${to}; seed it first`);

    const sourceRef = `${to}:${this.nextSeq++}`;
    this.byFolder.set(to, [
      ...(this.byFolder.get(to) ?? []),
      { ...item!, folder: destination, sourceRef },
    ]);
    if (bytes) this.raw.set(sourceRef, bytes);
    return true;
  }

  /** Takes a message out of a folder for good, with nothing said of it: IMAP's EXPUNGE. */
  expunge(messageId: string, folderPath: string): boolean {
    const list = this.byFolder.get(folderPath) ?? [];
    const at = list.findIndex((i) => i.messageId === messageId);
    if (at < 0) return false;
    list.splice(at, 1);
    return true;
  }

  /** Messages a client flagged `\Deleted` and did not expunge, by sourceRef. */
  private readonly flaggedDeleted = new Set<string>();

  /**
   * What an IMAP client that does not expunge does when the owner deletes a
   * message: it flags it `\Deleted` where it is, and leaves it there. Returns
   * false when the message is not in `folderPath`.
   */
  flagDeleted(messageId: string, folderPath: string): boolean {
    const item = (this.byFolder.get(folderPath) ?? []).find((i) => i.messageId === messageId);
    if (!item) return false;
    this.flaggedDeleted.add(item.sourceRef);
    return true;
  }

  /** Refs queued for the next listSince's removal report, per folder. */
  private readonly pendingRemovals = new Map<string, string[]>();

  /**
   * What a Graph delta does when a message is deleted OUTRIGHT (not moved to
   * the bin): the item vanishes from the folder and the next delta poll for
   * that folder reports its id as `@removed`. One-shot, like the real report —
   * a delta only states a removal once, on the poll that crosses it.
   *
   * Returns false when the message is not in `folderPath`, so a test cannot
   * silently assert on a removal that never happened.
   */
  reportRemoved(messageId: string, folderPath: string): boolean {
    const list = this.byFolder.get(folderPath) ?? [];
    const at = list.findIndex((i) => i.messageId === messageId);
    if (at < 0) return false;
    const [item] = list.splice(at, 1);
    const queue = this.pendingRemovals.get(folderPath) ?? [];
    queue.push(item!.sourceRef);
    this.pendingRemovals.set(folderPath, queue);
    return true;
  }

  listFolders(): Promise<ReadonlyArray<MailFolder>> {
    return Promise.resolve([...this.folders.values()]);
  }

  /**
   * What a person does at the source after a message was copied: reads it,
   * flags it (workplan 0171 §5.3). The message keeps its place and its id.
   * Returns false when it is not in `folderPath`.
   */
  setKeywords(messageId: string, folderPath: string, keywords: ReadonlyArray<MailKeyword>): boolean {
    const list = this.byFolder.get(folderPath) ?? [];
    const at = list.findIndex((i) => i.messageId === messageId);
    if (at < 0) return false;
    list[at] = { ...list[at]!, keywords };
    return true;
  }

  listSince(
    folder: MailFolder,
    cursor?: SyncCursor,
  ): Promise<{
    items: ReadonlyArray<MailItem>;
    nextCursor: SyncCursor;
    removed?: ReadonlyArray<string>;
    keywordChanges?: ReadonlyArray<MailItem>;
    alsoHere?: ReadonlyArray<string>;
  }> {
    const all = this.byFolder.get(folder.path) ?? [];
    // Cursor = "items already seen" offset; malformed/absent -> full scan (non-authoritative, ADR-0020).
    const start = cursor ? Math.max(0, Number(cursor.value) || 0) : 0;
    // Delivered once and cleared, like the delta report it stands in for;
    // omitted (not []) when there is nothing, matching the port's contract.
    const removed = this.pendingRemovals.get(folder.path);
    this.pendingRemovals.delete(folder.path);
    // The messages already listed, with their keywords now, as the IMAP
    // source returns them (0171 §5.3): to compare, never to copy.
    const known = all.slice(0, start);
    // And, as the IMAP source answers it, which of them are still here.
    const alsoHere = known.filter((i) => !this.flaggedDeleted.has(i.sourceRef)).map((i) => i.messageId);
    return Promise.resolve({
      items: all.slice(start),
      nextCursor: { value: String(all.length) },
      ...(removed && removed.length > 0 ? { removed } : {}),
      ...(known.length > 0 ? { keywordChanges: known } : {}),
      alsoHere,
    });
  }

  fetch(item: MailItem): Promise<RawMessage> {
    const bytes = this.raw.get(item.sourceRef);
    if (!bytes) throw new Error(`MemorySource: no bytes for ${item.sourceRef}`);
    return Promise.resolve({ item, rfc822: bytes });
  }
}

interface StoredEmail {
  readonly targetId: string;
  readonly mailboxId: string;
  readonly messageId: string;
  readonly keywords: ReadonlyArray<MailKeyword>;
  /** When it was sent, by its own `Date:` line. */
  readonly sentAt: number | undefined;
}

/** In-memory create-if-absent target, keyed by (mailboxId, messageId). Also a reindexer. */
export class MemoryTarget implements TargetWriter, TargetReindexer {
  private readonly mailboxes = new Map<string, string>();
  private readonly store = new Map<string, StoredEmail>();

  private key(mailboxId: string, messageId: string): string {
    return `${mailboxId}\u0000${messageId}`;
  }

  /** Test window: every mailbox path this target was asked to create. */
  mailboxNames(): string[] {
    return [...this.mailboxes.keys()];
  }

  ensureMailbox(folder: MailFolder): Promise<string> {
    const existing = this.mailboxes.get(folder.path);
    if (existing) return Promise.resolve(existing);
    const id = nextId('mbox');
    this.mailboxes.set(folder.path, id);
    return Promise.resolve(id);
  }

  upsertEmail(
    mailboxId: string,
    raw: RawMessage,
    keywords: ReadonlyArray<MailKeyword>,
    // Each mailbox is asked on its own here, as an IMAP writer does, so there is nothing to do for it.
    _options?: { readonly ownCopyHere?: boolean; readonly notFromTheBin?: boolean },
  ): Promise<UpsertResult> {
    // Keyed off the RFC822 BYTES, exactly as the real writers do
    // (`JmapTargetWriter.extractMessageIdFromRfc822`). Reading
    // `raw.item.messageId` instead would miss a Message-ID the sync generated
    // and wrote into the message, so every such message would collide on the
    // empty string — and this double would "prove" an idempotency the real
    // targets do not have.
    const messageId = readMessageId(raw.rfc822) ?? raw.item.messageId;
    const sentAt = readSentAt(raw.rfc822);
    const k = this.key(mailboxId, messageId);
    // Of several with one Message-ID, the one that was sent when this one was (0092 T17), as the real writers look.
    const existing = [...this.store.values()].find(
      (one) => one.mailboxId === mailboxId && one.messageId === messageId && !sentAtAnotherMoment(one.sentAt, sentAt),
    );
    // `adopted: true`, as every real writer reports for this branch. Without it
    // the double could not tell "the target already had it" from "our ledger
    // already had it" — the very distinction under test — and would silently
    // prove that adoptions are counted when they are not.
    if (existing) return Promise.resolve({ targetId: existing.targetId, created: false, adopted: true });
    const targetId = nextId('email');
    this.store.set(this.store.has(k) ? `${k}\u0000${targetId}` : k, { targetId, mailboxId, messageId, keywords, sentAt });
    return Promise.resolve({ targetId, created: true });
  }

  findByNaturalKey(mailboxId: string, naturalKey: string): Promise<string | undefined> {
    return Promise.resolve(this.store.get(this.key(mailboxId, naturalKey))?.targetId);
  }

  /** Test window: the copies whose date was asked for (0092 T17). */
  readonly datesAsked: string[] = [];
  sentAtOfCopies(copies: ReadonlyArray<CopyThere>): Promise<ReadonlyArray<number | undefined>> {
    this.datesAsked.push(...copies.map(({ targetId }) => targetId));
    const sent = new Map([...this.store.values()].map((one) => [one.targetId, one.sentAt]));
    return Promise.resolve(copies.map(({ targetId }) => sent.get(targetId)));
  }

  /** Test window: every copy a keyword patch was asked of, those that are not there too (0092 T29). */
  readonly keywordsAsked: string[] = [];
  /** Test helper: its owner takes a copy out of the mailbox it was written to, as a mail program does. */
  takeOut(messageId: string): void {
    for (const [k, v] of [...this.store]) if (v.messageId === messageId) this.store.delete(k);
  }

  /** Test helper: its owner throws a mailbox away, with all that is in it. */
  loseMailbox(path: string): void {
    const id = this.mailboxes.get(path);
    this.mailboxes.delete(path);
    for (const [k, v] of [...this.store]) if (v.mailboxId === id) this.store.delete(k);
  }

  /** Test window: every keyword patch asked of this target, in order (0171 §5.3). */
  readonly keywordPatches: Array<{ readonly targetId: string; readonly add: string[]; readonly remove: string[] }> = [];

  /** Patches one copy's keywords: what is added set, what is removed taken off, the rest kept. */
  updateKeywords(mailboxId: string, targetId: string, change: KeywordChange): Promise<KeywordsPatched> {
    const entry = [...this.store.entries()].find(([, v]) => v.targetId === targetId && v.mailboxId === mailboxId);
    this.keywordsAsked.push(targetId);
    if (!entry) return Promise.resolve({ outOfReach: true });
    const [k, v] = entry;
    const kept = new Set<MailKeyword>(v.keywords);
    for (const keyword of change.add) kept.add(keyword);
    for (const keyword of change.remove) kept.delete(keyword);
    this.store.set(k, { ...v, keywords: [...kept] });
    this.keywordPatches.push({ targetId, add: [...change.add], remove: [...change.remove] });
    return Promise.resolve();
  }

  /** Test window: a copy's keywords as the target holds them now. */
  keywordsOf(messageId: string): ReadonlyArray<MailKeyword> | undefined {
    return [...this.store.values()].find((v) => v.messageId === messageId)?.keywords;
  }

  async *listEntries(_mailboxId?: string): AsyncIterable<TargetEntry> {
    for (const v of this.store.values()) {
      const entry: TargetEntry = { naturalKey: v.messageId, targetId: v.targetId, mailboxId: v.mailboxId, ...(v.sentAt !== undefined ? { sentAt: v.sentAt } : {}) };
      yield entry;
    }
  }

  /** Test helper: number of stored messages. */
  size(): number {
    return this.store.size;
  }
}

/** Mirrors `IS_STILL_THERE`: the old account has it under this name still, by all that was heard of it. */
const isStillThere = (r: LedgerRecord): boolean =>
  r.deletionReportedAt === undefined && r.deletionTrashedAt === undefined && r.movedToCollection === undefined && (r.absentPasses ?? 0) < DELETION_CONFIRMATIONS;

/** Mirrors `IS_MISSED_FOR_ITS_NAME`: another file has its name there, and the old account still has this one. */
const isMissedForItsName = (r: LedgerRecord): boolean =>
  r.status === 'adopted' && typeof r.nameTaken === 'string' && r.nameTaken !== '' && isStillThere(r);

/** Mirrors `HAS_ITS_NAME`, the other way round: left behind, and another file has its name since. */
const gaveItsNameAway = (r: LedgerRecord): boolean => r.status === 'left_behind' && r.supersededByNaturalKeyHash !== undefined;

/** Mirrors `OF_ANOTHER_FILE` of PgLedger: under the name of one that moved away, what the row said of that one goes. */
function ofAnotherFile(row: LedgerRecord): LedgerRecord {
  if (row.status !== 'tombstoned') return row;
  const {
    movedToCollection: _to,
    movedToNaturalKeyHash: _toKey,
    movedRef: _ref,
    movedByIdentity: _how,
    movedRecordedAt: _since,
    moveAcknowledgedAt: _moveAnswered,
    deletionReportedAt: _reported,
    deletionTrashedAt: _trashed,
    absentPasses: _absent,
    deletionAcknowledgedAt: _answered,
    deletionAppliedAt: _applied,
    ...anew
  } = row;
  return anew;
}

/** In-memory idempotency ledger. */
export class MemoryLedger implements Ledger {
  readonly rows = new Map<string, LedgerRecord>();
  /** Test helper: how often each read was asked, and for how many keys in all. */
  readonly reads = { find: 0, findMany: 0, keysAskedInBatches: 0 };
  /** Writes a test may want to count. */
  readonly writes = { addressChangeDue: 0, recordUpdate: 0, sourceVersion: 0 };

  private key(r: Pick<LedgerRecord, 'tenantId' | 'mappingId' | 'itemType' | 'naturalKeyHash'>): string {
    return `${r.tenantId}\u0000${r.mappingId}\u0000${r.itemType}\u0000${r.naturalKeyHash}`;
  }

  find(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    itemType: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): Promise<LedgerRecord | undefined> {
    this.reads.find += 1;
    return Promise.resolve(this.row(tenantId, mappingId, itemType, naturalKeyHash));
  }

  /** Mirrors `PgLedger.findMany`: the rows that exist, by key; no row, no entry. */
  findMany(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    itemType: LedgerRecord['itemType'],
    naturalKeyHashes: ReadonlyArray<string>,
  ): Promise<ReadonlyMap<string, LedgerRecord>> {
    this.reads.findMany += 1;
    this.reads.keysAskedInBatches += naturalKeyHashes.length;
    const found = new Map<string, LedgerRecord>();
    for (const naturalKeyHash of naturalKeyHashes) {
      const row = this.row(tenantId, mappingId, itemType, naturalKeyHash);
      if (row) found.set(naturalKeyHash, row);
    }
    return Promise.resolve(found);
  }

  private row(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    itemType: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): LedgerRecord | undefined {
    const row = this.rows.get(this.key({ tenantId, mappingId, itemType, naturalKeyHash }));
    if (!row) return undefined;
    // `absent_passes` is NOT NULL DEFAULT 0 in Postgres, so a row always has a
    // number here — never undefined. A fake that answered undefined would let a
    // caller write `row.absentPasses === undefined` and mean "never checked",
    // which is a distinction the real column cannot make.
    return { absentPasses: 0, ...row };
  }

  /**
   * Mirrors `PgLedger.findBySourceRef`, INCLUDING refusing a blank href.
   *
   * A fake that matched `''` would pair a removal report with whichever
   * pre-0025 row came first — which is exactly the wrong item, reported as
   * deleted.
   */
  findBySourceRef(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    sourceRef: string,
  ): Promise<LedgerRecord | undefined> {
    if (sourceRef === '') return Promise.resolve(undefined);
    // In the order of the real one: with its copy, by its own handle, not over, not moved from there, with one once, ours, and tried again.
    const last = (r: LedgerRecord): ReadonlyArray<boolean> => [
      r.status === 'tombstoned' || r.status === 'superseded' || (r.targetId ?? '') === '',
      r.sourceRef !== sourceRef,
      r.status === 'superseded',
      r.movedToCollection !== undefined,
      (r.targetId ?? '') === '',
      r.status === 'adopted',
      r.status === 'left_behind',
    ];
    let first: LedgerRecord | undefined;
    for (const r of this.rows.values()) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.itemType !== domain) continue;
      if (r.sourceRef !== sourceRef && r.movedRef !== sourceRef) continue;
      const [one, other] = [last(r), first && last(first)];
      const differs = other ? one.findIndex((later, i) => later !== other[i]) : 0;
      if (!other || (differs >= 0 && other[differs])) first = r;
    }
    return Promise.resolve(first);
  }

  /** Mirrors `PgLedger.placesOf`: the rows of these items' further folders, in the order of their keys. */
  placesOf(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHashes: ReadonlyArray<string>,
  ): Promise<ReadonlyArray<LedgerRecord>> {
    const asked = new Set(naturalKeyHashes);
    const found = [...this.rows.values()].filter(
      (r) =>
        r.tenantId === tenantId &&
        r.mappingId === mappingId &&
        r.itemType === domain &&
        r.placeOf !== undefined &&
        asked.has(r.placeOf),
    );
    return Promise.resolve(found.sort((a, b) => (a.naturalKeyHash < b.naturalKeyHash ? -1 : 1)).map((r) => ({ absentPasses: 0, ...r })));
  }

  /** Test helper: from which old account to which new one a migration goes. Of any other nothing is known. */
  readonly accountsOf = new Map<string, { readonly from: string; readonly to: string }>();

  /** Mirrors `PgLedger.copiesOfOtherMigrations`: an item's rows of other old accounts that go to the same new one. */
  copiesOfOtherMigrations(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    of: { readonly itemKey: string; readonly orKeys?: ReadonlyArray<string>; readonly targetId?: string | ReadonlyArray<string>; readonly sameOldAccountToo?: true },
  ): Promise<ReadonlyArray<LedgerRecord>> {
    const keys = [of.itemKey, ...(of.orKeys ?? [])];
    const ids = [of.targetId ?? []].flat().filter((id) => id !== '');
    const mine = this.accountsOf.get(mappingId);
    const sharesTheNewOne = (id: string): boolean =>
      mine !== undefined && this.accountsOf.get(id)?.to === mine.to && (of.sameOldAccountToo === true || this.accountsOf.get(id)?.from !== mine.from);
    const found = [...this.rows.values()].filter(
      (r) =>
        r.tenantId === tenantId &&
        r.mappingId !== mappingId &&
        r.itemType === domain &&
        sharesTheNewOne(r.mappingId) &&
        (keys.includes(r.naturalKeyHash) || keys.includes(r.placeOf ?? '') || ids.includes(r.targetId)),
    );
    return Promise.resolve(found.map((r) => ({ absentPasses: 0, ...r })));
  }

  /** Mirrors `PgLedger.collectionHomes`: where a collection's copies were put, most of them first. */
  collectionHomes(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
  ): Promise<ReadonlyMap<string, ReadonlyArray<string>>> {
    const hasAddress = domain === 'calendar' || domain === 'task' || domain === 'contact';
    const domains = domain === 'calendar' || domain === 'task' ? ['calendar', 'task'] : [domain];
    const copies = new Map<string, Map<string, number>>();
    for (const r of this.rows.values()) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId || !domains.includes(r.itemType)) continue;
      if (hasAddress && !isOnTarget(r.status)) continue;
      const inItsAddress = hasAddress && r.targetId.includes('/') ? r.targetId.slice(0, r.targetId.lastIndexOf('/') + 1) : undefined;
      const home = r.targetCollection ?? inItsAddress;
      if (r.collection === undefined || home === undefined) continue;
      const there = copies.get(r.collection) ?? new Map<string, number>();
      copies.set(r.collection, there.set(home, (there.get(home) ?? 0) + 1));
    }
    const most = (there: ReadonlyMap<string, number>) => [...there].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1)).map(([home]) => home);
    return Promise.resolve(new Map([...copies].map(([collection, there]) => [collection, most(there)])));
  }

  /** Mirrors `PgLedger.whereCopiesStand`: the id of each copy, and never of what was removed. */
  whereCopiesStand(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
  ): Promise<ReadonlyArray<{ readonly targetId: string; readonly naturalKeyHash: string }>> {
    const none: ReadonlyArray<LedgerRecord['status']> = ['left_behind', 'tombstoned', 'superseded'];
    return Promise.resolve(
      [...this.rows.values()]
        .filter((r) => r.tenantId === tenantId && r.mappingId === mappingId && r.itemType === domain && !none.includes(r.status) && r.targetId !== '' && typeof r.nameTaken !== 'string')
        .map(({ targetId, naturalKeyHash }) => ({ targetId, naturalKeyHash })),
    );
  }

  /** Mirrors `PgLedger.removedKeys`. */
  removedKeys(tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domain: LedgerRecord['itemType']): Promise<ReadonlyArray<string>> {
    /** It only moved, and its copy is where it went: that row is of this very file. */
    const isWhereItWent = (r: LedgerRecord): boolean => {
      const went = this.rows.get(this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash: r.movedToNaturalKeyHash! }));
      return went !== undefined && went.status !== 'tombstoned' && went.sourceRef !== undefined && went.sourceRef === r.sourceRef;
    };
    /** By its owner's own hand, and it has a copy of its own under another name. */
    const hasOneElsewhere = (r: LedgerRecord): boolean =>
      r.deletionAppliedAt === undefined &&
      r.supersededByNaturalKeyHash !== undefined &&
      [...this.rows.values()].some(
        (own) =>
          own !== r && own.tenantId === tenantId && own.mappingId === mappingId && own.itemType === domain && own.sourceRef === r.sourceRef &&
          !['tombstoned', 'superseded', 'left_behind'].includes(own.status ?? '') && own.targetId !== '',
      );
    const removed = [...this.rows.values()].filter(
      (r) =>
        r.tenantId === tenantId &&
        r.mappingId === mappingId &&
        r.itemType === domain &&
        r.status === 'tombstoned' &&
        !hasOneElsewhere(r) &&
        (r.movedToNaturalKeyHash === undefined || ((r.deletionAppliedAt === undefined || r.moveAcknowledgedAt !== r.deletionAppliedAt) && !isWhereItWent(r))),
    );
    return Promise.resolve(removed.map((r) => r.naturalKeyHash));
  }

  /** The cursors that stand beside these rows in one database. A test that has a store of its own puts it here. */
  cursors: MemoryCursorStore = new MemoryCursorStore();
  /** Test window: for which kinds a start was made, and a draft, in order. What a kind's state and its checks become is of other stores. */
  readonly startedOver: Array<{ readonly was: 'about_to' | 'draft_again'; readonly domains: ReadonlyArray<LedgerRecord['itemType']> }> = [];
  private readonly made = new Map<string, PlaceMade>();

  /** Mirrors `PgLedger.rowsAfter`. */
  rowsAfter(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    after: string | undefined,
    most: number,
  ): Promise<ReadonlyArray<LedgerRecord>> {
    const rows = [...this.rows.values()]
      .filter((r) => r.tenantId === tenantId && r.mappingId === mappingId && r.itemType === domain && (after === undefined || r.naturalKeyHash > after))
      .sort((a, b) => (a.naturalKeyHash < b.naturalKeyHash ? -1 : 1));
    return Promise.resolve(rows.slice(0, most).map((r) => ({ absentPasses: 0, ...r })));
  }

  /** Mirrors `PgLedger.aboutToStartOver`, for the cursors of these kinds. */
  async aboutToStartOver(tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domains: ReadonlyArray<LedgerRecord['itemType']>): Promise<void> {
    if (domains.length === 0) return;
    this.startedOver.push({ was: 'about_to', domains });
    await this.cursors.startOver(tenantId, mappingId, (key) => isKeptForOneOf(domains, key));
    await this.cursors.set(tenantId, mappingId, CHECKS_TAKEN_BACK_KEY, { value: new Date().toISOString() });
  }

  /** Mirrors `PgLedger.forgetCopy`. The note goes first, so where that fails the row is still there. */
  async forgetCopy(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
    was: Pick<LedgerRecord, 'targetId' | 'targetVersion'>,
    note: { readonly key: string; readonly value: string },
  ): Promise<boolean> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const isThat = (row: LedgerRecord | undefined): row is LedgerRecord =>
      (row?.status === 'copied' || row?.status === 'updated') && row.targetId === was.targetId && row.targetVersion === was.targetVersion;
    if (!isThat(this.rows.get(k))) return false;
    // What only moved stands on the word of this row, and goes along with it.
    const removed = new Set(await this.removedKeys(tenantId, mappingId, domain));
    await this.cursors.set(tenantId, mappingId, note.key, { value: note.value });
    const row = this.rows.get(k);
    if (!isThat(row)) return false;
    this.rows.delete(k);
    for (const [key, r] of this.rows) {
      const isOfIt = r.tenantId === tenantId && r.mappingId === mappingId && r.itemType === domain && row.sourceRef !== undefined && r.sourceRef === row.sourceRef;
      const byThePress = r.movedToNaturalKeyHash !== undefined && r.deletionAppliedAt !== undefined && r.moveAcknowledgedAt === r.deletionAppliedAt;
      if (isOfIt && r.status === 'tombstoned' && !byThePress && !removed.has(r.naturalKeyHash)) this.rows.delete(key);
    }
    // Nor did anybody decide about the item by having its copy of one folder removed, while this one stood in another.
    const first = row.placeOf === undefined ? undefined : this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash: row.placeOf });
    if (first !== undefined && this.rows.get(first)?.status === 'tombstoned') this.rows.delete(first);
    return true;
  }

  /** Mirrors `PgLedger.draftAgain`, for the rows, the cursors, the places and the checklist of these kinds. */
  async draftAgain(tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domains: ReadonlyArray<LedgerRecord['itemType']>): Promise<void> {
    if (domains.length === 0) return;
    this.startedOver.push({ was: 'draft_again', domains });
    const isOfThisOne = (r: Pick<LedgerRecord, 'tenantId' | 'mappingId'>): boolean => r.tenantId === tenantId && r.mappingId === mappingId;
    const hasOtherKinds = [...this.rows.values()].some((r) => isOfThisOne(r) && !domains.includes(r.itemType));
    for (const domain of domains) {
      const stillStand = new Set([...this.rows.values()].filter((r) => isOfThisOne(r) && r.itemType === domain && r.placeOf !== undefined && isOnTarget(r.status)).map((r) => r.placeOf!));
      const removed = new Set((await this.removedKeys(tenantId, mappingId, domain)).filter((key) => !stillStand.has(key)));
      for (const [key, r] of [...this.rows]) {
        if (isOfThisOne(r) && r.itemType === domain && !(r.status === 'tombstoned' && removed.has(r.naturalKeyHash))) this.rows.delete(key);
      }
      for (const key of [...this.made.keys()]) if (key.startsWith(this.placeKey(tenantId, mappingId, domain, ''))) this.made.delete(key);
    }
    for (const r of [...this.shareGrants]) {
      const of = dataTypeOfShare(r.subject);
      const goes = r.tenantId === tenantId && r.mappingId === mappingId && (of === undefined ? !hasOtherKinds : domains.includes(of));
      if (goes) this.shareGrants.splice(this.shareGrants.indexOf(r), 1);
    }
    await this.cursors.startOver(tenantId, mappingId, (key) => isKeptForOneOf(domains, key), { forGood: true });
    if (domains.includes('file')) {
      for (const key of [OLD_COPIES_ORDERED_KEY, OLD_COPIES_LISTED_KEY, OLD_COPIES_REMOVED_KEY]) await this.cursors.forget(tenantId, mappingId, key);
    }
    await this.cursors.set(tenantId, mappingId, CHECKS_TAKEN_BACK_KEY, { value: new Date().toISOString() });
  }

  private placeKey(tenantId: string, mappingId: string, domain: string, targetId: string): string {
    return `${tenantId}\u0000${mappingId}\u0000${domain}\u0000${targetId}`;
  }

  /** Mirrors `PgLedger.notePlaceMade`. */
  notePlaceMade(tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domain: LedgerRecord['itemType'], made: PlaceMade): Promise<void> {
    const { targetId, name, depth, madeAs } = made;
    this.made.set(this.placeKey(tenantId, mappingId, domain, targetId), { targetId, name, depth, ...(madeAs !== undefined ? { madeAs } : {}) });
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.placesMade`. */
  placesMade(tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domain: LedgerRecord['itemType']): Promise<ReadonlyArray<PlaceMade>> {
    const mine = [...this.made].filter(([key]) => key.startsWith(this.placeKey(tenantId, mappingId, domain, ''))).map(([, made]) => made);
    return Promise.resolve(mine.sort((a, b) => b.depth - a.depth || (a.targetId < b.targetId ? -1 : 1)));
  }

  /** Mirrors `PgLedger.forgetPlaceMade`. */
  forgetPlaceMade(tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domain: LedgerRecord['itemType'], targetId: string): Promise<void> {
    this.made.delete(this.placeKey(tenantId, mappingId, domain, targetId));
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.leftBehindFiles`. */
  leftBehindFiles(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
  ): Promise<ReadonlyArray<Pick<LedgerRecord, 'naturalKeyHash' | 'naturalKey' | 'sourceRef' | 'supersededByNaturalKeyHash'>>> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((r) => r.tenantId === tenantId && r.mappingId === mappingId && r.itemType === domain && r.status === 'left_behind' && r.targetId === '')
        .map(({ naturalKeyHash, naturalKey, sourceRef, supersededByNaturalKeyHash }) => ({ naturalKeyHash, naturalKey, sourceRef, supersededByNaturalKeyHash })),
    );
  }

  /** Mirrors `PgLedger.renameItem`: the row goes on under the new key, and a failed one there is closed. */
  renameItem(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
    now: Pick<LedgerRecord, 'naturalKeyHash' | 'naturalKey' | 'collection' | 'sourceRef'> & { readonly placeOf?: string | null; readonly gaveWayTo?: string | null; readonly removed?: true },
  ): Promise<boolean> {
    const keyOf = (key: string) => this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash: key });
    const taken = this.rows.get(keyOf(now.naturalKeyHash));
    if (taken && (taken.status === 'failed' || taken.status === 'superseded') && taken.targetId === '') {
      const aside = `closed-${this.rows.size}-${now.naturalKeyHash}`;
      this.rows.delete(keyOf(now.naturalKeyHash));
      this.rows.set(keyOf(aside), { ...taken, naturalKeyHash: aside, status: 'superseded', supersededByNaturalKeyHash: now.naturalKeyHash });
    }
    const row = this.rows.get(keyOf(naturalKeyHash));
    const none: ReadonlyArray<LedgerRecord['status']> = now.placeOf !== undefined ? ['superseded'] : ['left_behind', 'tombstoned', 'superseded'];
    if (!row || none.includes(row.status) || (now.naturalKeyHash !== naturalKeyHash && this.rows.has(keyOf(now.naturalKeyHash)))) return Promise.resolve(false);
    const {
      movedToCollection: _to,
      movedToNaturalKeyHash: _toKey,
      movedRef: _ref,
      movedByIdentity: _how,
      movedRecordedAt: _since,
      moveAcknowledgedAt: _moveAnswered,
      deletionReportedAt: _reported,
      deletionTrashedAt: _trashed,
      deletionAcknowledgedAt: _answered,
      absentPasses: _absent,
      ...kept
    } = row;
    this.rows.delete(keyOf(naturalKeyHash));
    this.rows.set(keyOf(now.naturalKeyHash), {
      ...(now.placeOf !== undefined ? { ...row, placeOf: now.placeOf ?? undefined } : { ...kept, absentPasses: 0 }),
      naturalKeyHash: now.naturalKeyHash,
      ...(now.naturalKey !== undefined && now.naturalKey !== '' ? { naturalKey: now.naturalKey } : {}),
      ...(now.collection !== undefined ? { collection: now.collection } : {}),
      ...(now.sourceRef !== undefined ? { sourceRef: now.sourceRef } : {}),
      ...(now.gaveWayTo !== undefined ? { supersededByNaturalKeyHash: now.gaveWayTo ?? undefined } : {}),
      ...(now.removed
        ? { status: 'tombstoned' as const, movedRecordedAt: undefined, deletionReportedAt: undefined, deletionTrashedAt: undefined, deletionAcknowledgedAt: undefined, absentPasses: 0 }
        : {}),
    });
    for (const [key, other] of this.rows) {
      if (other.tenantId !== tenantId || other.mappingId !== mappingId || other.itemType !== domain || key === keyOf(now.naturalKeyHash)) continue;
      const moved = other.movedToNaturalKeyHash === naturalKeyHash ? { movedToNaturalKeyHash: now.naturalKeyHash } : {};
      const gaveWay = other.supersededByNaturalKeyHash === naturalKeyHash ? { supersededByNaturalKeyHash: now.naturalKeyHash } : {};
      this.rows.set(key, { ...other, ...moved, ...gaveWay });
    }
    return Promise.resolve(true);
  }

  /** Mirrors `PgLedger.endRowOfNobody`. */
  endRowOfNobody(tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], naturalKeyHash: string): Promise<void> {
    const k = this.key({ tenantId, mappingId, itemType: 'email', naturalKeyHash });
    const row = this.rows.get(k);
    if (row === undefined || ['tombstoned', 'left_behind', 'superseded'].includes(row.status ?? '')) return Promise.resolve();
    const { absentPasses: _run, deletionReportedAt: _said, deletionTrashedAt: _binned, sourceRef: _number, ...ended } = row;
    this.rows.set(k, { ...ended, status: 'superseded' });
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.endFailure`: only a `failed` row that has no copy. */
  endFailure(tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domain: LedgerRecord['itemType'], naturalKeyHash: string, by?: string): Promise<boolean> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const row = this.rows.get(k);
    if (row?.status !== 'failed' || row.targetId !== '') return Promise.resolve(false);
    const { absentPasses: _run, supersededByNaturalKeyHash: _by, ...ended } = row;
    this.rows.set(k, { ...ended, status: 'superseded', ...(by !== undefined ? { supersededByNaturalKeyHash: by } : {}) });
    return Promise.resolve(true);
  }

  /** Mirrors `PgLedger.recordFailurePlace`: only a `failed` row that has no copy. */
  recordFailurePlace(tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domain: LedgerRecord['itemType'], naturalKeyHash: string, place: { readonly collection: string; readonly sourceRef?: string }): Promise<void> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const row = this.rows.get(k);
    if (row?.status === 'failed' && row.targetId === '') this.rows.set(k, { ...row, ...place });
    return Promise.resolve();
  }

  /**
   * Mirrors `PgLedger.supersedeFormerNames`: only a `failed` row under a former
   * name, and a row that records a source handle only for the document with the
   * same one.
   */
  supersedeFormerNames(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    formerNames: ReadonlyArray<FormerName>,
  ): Promise<ReadonlyArray<{ readonly naturalKeyHash: string; readonly supersededBy: string }>> {
    const superseded: Array<{ naturalKeyHash: string; supersededBy: string }> = [];
    for (const name of formerNames) {
      if (name.formerNaturalKeyHash === name.naturalKeyHash) continue;
      const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash: name.formerNaturalKeyHash });
      const row = this.rows.get(k);
      if (!row || row.status !== 'failed') continue;
      if (row.sourceRef !== undefined && row.sourceRef !== '' && row.sourceRef !== name.sourceRef) continue;
      this.rows.set(k, {
        ...row,
        status: 'superseded',
        supersededByNaturalKeyHash: name.naturalKeyHash,
      });
      superseded.push({ naturalKeyHash: name.formerNaturalKeyHash, supersededBy: name.naturalKeyHash });
    }
    return Promise.resolve(superseded);
  }

  /**
   * Mirrors `PgLedger.markEarlierExports`: only our own copy (`copied`,
   * `updated`) that was never removed, matched by source handle as a failure
   * is, and not written again when already marked for the same key.
   */
  markEarlierExports(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    formerNames: ReadonlyArray<FormerName>,
  ): Promise<ReadonlyArray<{ readonly naturalKeyHash: string; readonly exportedAs: string }>> {
    const marked: Array<{ naturalKeyHash: string; exportedAs: string }> = [];
    for (const name of formerNames) {
      if (name.formerNaturalKeyHash === name.naturalKeyHash) continue;
      const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash: name.formerNaturalKeyHash });
      const row = this.rows.get(k);
      if (!row || (row.status !== 'copied' && row.status !== 'updated')) continue;
      if (row.deletionAppliedAt !== undefined) continue;
      if (row.sourceRef !== undefined && row.sourceRef !== '' && row.sourceRef !== name.sourceRef) continue;
      if (row.supersededByNaturalKeyHash === name.naturalKeyHash) continue;
      this.rows.set(k, { ...row, supersededByNaturalKeyHash: name.naturalKeyHash, absentPasses: 0 });
      marked.push({ naturalKeyHash: name.formerNaturalKeyHash, exportedAs: name.naturalKeyHash });
    }
    return Promise.resolve(marked);
  }

  /** Mirrors `PgLedger.clearEarlierExport`: the mark on a copy only, and its keep. */
  clearEarlierExport(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): Promise<void> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const row = this.rows.get(k);
    if (row && (row.status === 'copied' || row.status === 'updated') && row.supersededByNaturalKeyHash) {
      const cleared: LedgerRecord = { ...row };
      delete (cleared as { supersededByNaturalKeyHash?: string }).supersededByNaturalKeyHash;
      // And its keep, as PgLedger clears it (workplan 0164).
      delete (cleared as { deletionAcknowledgedAt?: string }).deletionAcknowledgedAt;
      this.rows.set(k, cleared);
    }
    return Promise.resolve();
  }

  recordIfAbsent(record: LedgerRecord): Promise<LedgerRecord> {
    const k = this.key(record);
    const existing = this.rows.get(k);
    if (existing) return Promise.resolve(existing);
    // A writer that names no state made the copy itself, and the real books say so (`PgLedger.recordIfAbsent`).
    const made: LedgerRecord = { ...record, status: record.status ?? 'copied' };
    this.rows.set(k, made);
    return Promise.resolve(made);
  }

  /**
   * Overwrite an existing row. Throws when there is none — same contract as
   * `PgLedger.recordUpdate`, deliberately: a fake that silently inserted would
   * let a caller bug pass here and fail only against Postgres.
   */
  recordUpdate(record: LedgerRecord): Promise<LedgerRecord> {
    this.writes.recordUpdate += 1;
    const k = this.key(record);
    if (!this.rows.has(k)) {
      return Promise.reject(
        new Error(
          `recordUpdate found no ${record.itemType} row for naturalKeyHash ${record.naturalKeyHash}`,
        ),
      );
    }
    // createdAt is a fact about the ORIGINAL copy and must survive the update;
    // Postgres keeps it because first_seen_at is simply not in the SET clause.
    //
    // `collection` survives for a different reason: PgLedger sets it only when
    // the caller supplied one, because the column is NOT NULL and blanking it
    // would erase a collection we already knew and make the item's next move
    // undetectable. A fake that dropped it would hide exactly that.
    const existing = this.rows.get(k)!;
    // MIRRORS PgLedger's SET LIST, column for column — it does not replace the
    // row, and neither may this.
    //
    // The fake used to spread `record` over the existing row, so every column
    // the caller did not happen to carry was DROPPED: the move record, the
    // deletion evidence, the absent-pass count, the attempt count. Postgres
    // keeps all of those, because they are simply not in its SET clause. A test
    // could therefore watch a relocation or a confirmed deletion evaporate on
    // an ordinary update and call that correct — or, worse, pass because the
    // state it needed had quietly gone.
    // A copy written is no longer left after the switch (0075), as PgLedger's SET.
    const { addressLeft: _wasLeft, ...notLeft } = existing;
    const merged: LedgerRecord = {
      ...ofAnotherFile(record.addressDigestDue === null ? notLeft : existing),
      contentHash: record.contentHash,
      sizeBytes: record.sizeBytes,
      status: record.status ?? 'updated',
      // Written from the same item as before, so the run of failures is over: `itsRunIsOver` of PgLedger.
      ...(record.status === 'failed' || existing.sourceRef !== record.sourceRef ? {} : { attemptCount: 0, parkedAt: undefined }),
      targetId: record.targetId,
      // Beside the id in `target_ref`, so it goes with the id it was about.
      nameTaken: record.nameTaken,
      sentAt: record.sentAt,
      sourceVersion: record.sourceVersion,
      // Conditional exactly as the SQL is: a caller with nothing to say must
      // not blank what we already knew.
      targetVersion: record.targetVersion ?? (existing.status === 'tombstoned' ? undefined : existing.targetVersion),
      ...(record.collection !== undefined ? { collection: record.collection } : {}),
      ...(record.sourceRef !== undefined ? { sourceRef: record.sourceRef } : {}),
      // Said, null included, as PgLedger's SET is (ADR-0055); a null digest
      // leaves the field off, as a NULL column reads back.
      ...(record.addressDigest !== undefined ? { addressDigest: record.addressDigest } : {}),
      // And the change it waits for (0168 S3), by the same rule.
      ...(record.addressDigestDue !== undefined ? { addressDigestDue: record.addressDigestDue } : {}),
      // Conditional AND non-empty, exactly as the SQL is: `''` is what every
      // row written before 2026-09-12 holds, so PgLedger treats it as nothing
      // to say and lets a later pass repair the row. A fake that accepted a
      // blank would let a caller that stopped supplying one look correct.
      ...(record.naturalKey !== undefined && record.naturalKey !== ''
        ? { naturalKey: record.naturalKey }
        : {}),
      // And the name, by the same rule as PgLedger's SET: the queues read it
      // now (`named`), so a fake that dropped it would name an item the real
      // store does not, or fail to name one it does.
      ...(record.displayName !== undefined && record.displayName !== ''
        ? { displayName: record.displayName }
        : {}),
      // A fact about the ORIGINAL copy. Postgres keeps it because first_seen_at
      // is not in the SET clause either.
      createdAt: existing.createdAt,
    };
    // PgLedger sets the superseded link to NULL on every update (0042 T8 (b)).
    delete (merged as { supersededByNaturalKeyHash?: string }).supersededByNaturalKeyHash;
    this.rows.set(k, merged);
    return Promise.resolve(merged);
  }

  /**
   * Insert-or-update on failure, matching `PgLedger.recordFailure`.
   *
   * The attempt COUNT is the point: a fake that no-opped on the second failure
   * would let the loop's "park after N attempts" logic look correct while
   * never parking anything.
   */
  recordFailure(
    record: LedgerRecord,
    error: string,
    options: {
      readonly park?: boolean;
      readonly side?: FailureSide;
      readonly category?: FailureCategory;
    } = {},
  ): Promise<LedgerRecord> {
    // Mirrored from `PgLedger.recordFailure`, and mirrored rather than skipped
    // for the reason the long comment below gives one column over: a fake that
    // lagged the real store here would let a test assert a remedy the product
    // never writes. Derived from the message, the side AND what the throw site
    // stated (workplan 0125 T4), in one place.
    const lastErrorCategory = classifyFailure(error, options.side, options.category);
    const k = this.key(record);
    const existing = this.rows.get(k);
    // Mirrors PgLedger: the count counts ATTEMPTS, and parking is its own
    // fact beside it. Both used to be this one number, which is how "5 tries"
    // reached an owner for a policy refusal attempted once (migration 0046).
    const attempts = (existing?.attemptCount ?? 0) + 1;
    // `??`, like PgLedger's `coalesce`: re-parking keeps the FIRST park time.
    const parkedAt = options.park ? (existing?.parkedAt ?? new Date().toISOString()) : undefined;
    // Mirrors PgLedger's ON CONFLICT set EXACTLY: on an existing row the
    // status, the attempt count and the error change — and, since 2026-09-13,
    // the two IDENTIFIER columns repair under the same rule `recordUpdate`
    // uses.
    //
    // Everything else still describes what is actually on the target, and a
    // failed attempt put nothing there. Overwriting `contentHash` with the
    // hash of bytes we failed to write would make §20's checksum sampling
    // compare the target against content it does not hold; overwriting
    // `sourceVersion` would tell the next pass the update had landed.
    //
    // The repair is mirrored rather than skipped BECAUSE a fake that lagged
    // the real store here would let a test assert a name the product does not
    // write — the exact shape of mistake this fake's other comments exist to
    // prevent, one column over.
    const merged: LedgerRecord = existing
      ? {
          ...ofAnotherFile(existing),
          // What the new account had already: nothing on the row is of a copy of ours (`notOfTheirs`).
          ...(existing.status === 'adopted'
            ? { targetId: '', targetVersion: undefined, nameTaken: undefined, sourceVersion: record.sourceVersion, contentHash: record.contentHash, sizeBytes: record.sizeBytes }
            : {}),
          // The first try of another file under this name: the copy the row speaks of was removed.
          ...(existing.status === 'tombstoned' ? { targetId: '', targetVersion: undefined, sourceVersion: undefined, contentHash: '', sizeBytes: 0 } : {}),
          status: 'failed',
          attemptCount: attempts,
          ...(parkedAt !== undefined ? { parkedAt } : {}),
          lastError: error,
          lastErrorCategory,
          ...(record.collection !== undefined ? { collection: record.collection } : {}),
          // `''` is nothing to say, not a value — so a caller round-tripping an
          // unrepaired row cannot blank a name the ledger already holds.
          ...(record.naturalKey !== undefined && record.naturalKey !== ''
            ? { naturalKey: record.naturalKey }
            : {}),
          // And the name, by the same rule, as PgLedger's ON CONFLICT sets it.
          ...(record.displayName !== undefined && record.displayName !== ''
            ? { displayName: record.displayName }
            : {}),
          // And the source's handle, by the same rule (0042 T8 (b)).
          ...(record.sourceRef !== undefined && record.sourceRef !== ''
            ? { sourceRef: record.sourceRef }
            : {}),
        }
      : {
          ...record,
          status: 'failed',
          attemptCount: attempts,
          ...(parkedAt !== undefined ? { parkedAt } : {}),
          lastError: error,
          lastErrorCategory,
        };
    // Failing under a name makes it a current name again, as PgLedger's SET
    // says (0042 T8 (b)).
    delete (merged as { supersededByNaturalKeyHash?: string }).supersededByNaturalKeyHash;
    this.rows.set(k, merged);
    return Promise.resolve(merged);
  }

  /**
   * Mirrors `PgLedger.placedItems`, INCLUDING both exclusions.
   *
   * A fake that returned `failed` or `left_behind` rows would report an item as
   * "was here last pass" when nothing was ever placed for it, and the move
   * detector would read its disappearance as a move. One that returned rows
   * with no recorded collection would report every pre-upgrade row as vanished.
   */
  placedItems(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
  ): Promise<
    Array<{
      naturalKeyHash: string;
      contentHash: string;
      collection: string;
      status?: LedgerRecord['status'];
      movedToCollection?: string;
      movedToNaturalKeyHash?: string;
      movedByIdentity?: boolean;
      moveAcknowledgedAt?: string;
      absentPasses?: number;
      deletionAcknowledgedAt?: string;
      deletionAppliedAt?: string;
      supersededByNaturalKeyHash?: string;
      sourceRef?: string;
    }>
  > {
    const out: Array<{
      naturalKeyHash: string;
      contentHash: string;
      collection: string;
      status?: LedgerRecord['status'];
      movedToCollection?: string;
      movedToNaturalKeyHash?: string;
      movedByIdentity?: boolean;
      moveAcknowledgedAt?: string;
      absentPasses?: number;
      deletionAcknowledgedAt?: string;
      deletionAppliedAt?: string;
      supersededByNaturalKeyHash?: string;
      sourceRef?: string;
    }> = [];
    for (const r of this.rows.values()) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.itemType !== domain) continue;
      if (r.status === 'failed' || r.status === 'left_behind' || r.status === 'superseded') continue;
      if (!r.collection) continue;
      out.push({
        naturalKeyHash: r.naturalKeyHash,
        contentHash: r.contentHash ?? '',
        collection: r.collection,
        ...(r.status ? { status: r.status } : {}),
        ...(r.movedToCollection ? { movedToCollection: r.movedToCollection } : {}),
        ...(r.movedByIdentity ? { movedByIdentity: true } : {}),
        ...(r.movedToNaturalKeyHash
          ? { movedToNaturalKeyHash: r.movedToNaturalKeyHash }
          : {}),
        ...(r.moveAcknowledgedAt ? { moveAcknowledgedAt: r.moveAcknowledgedAt } : {}),
        ...(r.absentPasses ? { absentPasses: r.absentPasses } : {}),
        ...(r.deletionAcknowledgedAt
          ? { deletionAcknowledgedAt: r.deletionAcknowledgedAt }
          : {}),
        ...(r.deletionAppliedAt ? { deletionAppliedAt: r.deletionAppliedAt } : {}),
        ...(r.supersededByNaturalKeyHash
          ? { supersededByNaturalKeyHash: r.supersededByNaturalKeyHash }
          : {}),
        ...(r.sourceRef ? { sourceRef: r.sourceRef } : {}),
      });
    }
    return Promise.resolve(out);
  }

  /**
   * Mirrors `PgLedger.countAdoptedByDomain`, INCLUDING the absence (0124 T2).
   *
   * A domain with no adopted rows produces NO KEY here, not a zero — the real
   * query groups, so a domain with nothing to count yields no row at all. A
   * fake that returned zeros would let a screen pass its tests while showing
   * "none were left as they are" about a domain nobody counted, which is the
   * distinction the optional field exists to keep (hard rule 9).
   */
  countAdoptedByDomain(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
  ): Promise<Readonly<Partial<Record<DiscoveryDomain, number>>>> {
    return Promise.resolve(this.countByDomain(tenantId, mappingId, 'adopted'));
  }

  /** The rows of which a pass found that nothing has their name there any more (`null` in the real one's `target_ref`). */
  private readonly nothingHasTheName = new WeakSet<LedgerRecord>();

  /** Mirrors `PgLedger.namesToAskAbout`: those that are missed, and up to `most` that nobody looked at. */
  namesToAskAbout(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    most: number,
    after?: string,
  ): Promise<ReadonlyArray<LedgerRecord>> {
    const place = ({ collection = '', naturalKey = '' }: LedgerRecord): string => `${after !== undefined && collection <= after ? 1 : 0}\u0000${collection}\u0000${naturalKey}`;
    const inOrder = (one: LedgerRecord, other: LedgerRecord): number => (place(one) < place(other) ? -1 : 1);
    const rows = [...this.rows.values()].filter((r) => r.tenantId === tenantId && r.mappingId === mappingId && r.itemType === domain).sort(inOrder);
    const notLookedAt = rows.filter((r) => r.status === 'adopted' && !this.nothingHasTheName.has(r) && r.nameTaken === undefined && r.targetVersion === undefined && !!r.naturalKey && isStillThere(r));
    const some = new Set(notLookedAt.slice(0, most));
    return Promise.resolve(rows.filter((r) => isMissedForItsName(r) || some.has(r)));
  }

  /** Mirrors `PgLedger.recordNameTaken`. */
  recordNameTaken(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
    taken: string | false | null,
  ): Promise<void> {
    for (const [k, r] of this.rows) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId || r.itemType !== domain || r.naturalKeyHash !== naturalKeyHash) continue;
      if (r.status !== 'adopted') continue;
      const { nameTaken: _before, ...row } = r;
      const now: LedgerRecord = taken === null ? row : { ...row, nameTaken: taken };
      this.rows.set(k, now);
      if (taken === null) this.nothingHasTheName.add(now);
    }
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.recordSentAts`: that field alone. */
  recordSentAts(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    sent: ReadonlyArray<{ readonly naturalKeyHash: string; readonly sentAt: number }>,
  ): Promise<void> {
    for (const { naturalKeyHash, sentAt } of sent) {
      const key = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
      const row = this.rows.get(key);
      if (row) this.rows.set(key, { ...row, sentAt });
    }
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.countLeftBehindByDomain`, the absence included. */
  countLeftBehindByDomain(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
  ): Promise<Readonly<Partial<Record<DiscoveryDomain, number>>>> {
    return Promise.resolve(this.countByDomain(tenantId, mappingId, 'left_behind'));
  }

  private countByDomain(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    status: 'adopted' | 'left_behind',
  ): Partial<Record<DiscoveryDomain, number>> {
    const counts: Partial<Record<DiscoveryDomain, number>> = {};
    for (const r of this.rows.values()) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.status !== status || gaveItsNameAway(r)) continue;
      const d = r.itemType as DiscoveryDomain;
      counts[d] = (counts[d] ?? 0) + 1;
    }
    return counts;
  }

  /**
   * Mirrors `PgLedger.recordMove`, INCLUDING the conditional clear.
   *
   * The condition is the whole behaviour: re-observing a move somebody has
   * already closed must leave the decision standing, or the queue can never be
   * emptied — while a move somewhere NEW must reopen it, because agreeing to
   * one arrangement is not agreeing to every later one. A fake that always
   * cleared, or never did, would prove the opposite of whichever is true.
   */
  /** The audit rows this fake has been asked to write, oldest first. */
  readonly auditEvents: Array<{
    tenantId: string;
    actor: string;
    action: string;
    entity?: string;
    detail?: Record<string, unknown>;
    at: string;
  }> = [];

  recordAuditEvent(
    tenantId: LedgerRecord['tenantId'],
    event: {
      readonly actor: string;
      readonly action: string;
      readonly entity?: string;
      readonly detail?: Record<string, unknown>;
    },
  ): Promise<void> {
    this.auditEvents.push({ tenantId, ...event, at: new Date().toISOString() });
    return Promise.resolve();
  }

  countAuditEvents(
    tenantId: LedgerRecord['tenantId'],
    filter: {
      readonly actor: string;
      readonly action: string;
      readonly since: string;
      readonly mappingId?: string;
    },
  ): Promise<number> {
    return Promise.resolve(
      this.auditEvents.filter(
        (e) =>
          e.tenantId === tenantId &&
          e.actor === filter.actor &&
          e.action === filter.action &&
          e.at >= filter.since &&
          (!filter.mappingId || e.detail?.mappingId === filter.mappingId),
      ).length,
    );
  }

  latestAuditEventAt(
    tenantId: LedgerRecord['tenantId'],
    filter: {
      readonly actor?: string;
      readonly action: string;
      readonly mappingId?: string;
      readonly subject?: string;
      readonly resend?: true;
    },
  ): Promise<string | undefined> {
    // A row listing no subjects was pressed for the whole migration.
    const listsSubject = (detail: unknown, subject: string): boolean => {
      const subjects = (detail as { subjects?: string[] } | undefined)?.subjects;
      return subjects === undefined || subjects.includes(subject);
    };
    const mine = this.auditEvents
      .filter(
        (e) =>
          e.tenantId === tenantId &&
          (filter.actor === undefined || e.actor === filter.actor) &&
          e.action === filter.action &&
          (filter.mappingId === undefined ||
            (e.detail as { mappingId?: string } | undefined)?.mappingId === filter.mappingId) &&
          (filter.subject === undefined || listsSubject(e.detail, filter.subject)) &&
          (filter.resend === undefined || (e.detail as { resend?: boolean } | undefined)?.resend === true),
      )
      .map((e) => e.at)
      .sort();
    return Promise.resolve(mine[mine.length - 1]);
  }

  latestAuditEvent(
    tenantId: LedgerRecord['tenantId'],
    filter: { readonly action: string; readonly mappingId: string },
  ): Promise<{ readonly at: string; readonly detail: Readonly<Record<string, unknown>> } | undefined> {
    const mine = this.auditEvents
      .filter((e) => e.tenantId === tenantId && e.action === filter.action && e.detail?.mappingId === filter.mappingId)
      .sort((a, b) => a.at.localeCompare(b.at));
    const last = mine[mine.length - 1];
    return Promise.resolve(last && { at: last.at, detail: last.detail ?? {} });
  }

  /**
   * The organisation's address changes (ADR-0055), set by tests. Only the
   * `confirmed` ones are read, as the Pg ledger reads them.
   */
  readonly addressChanges: Array<
    { tenantId: string; state: 'proposed' | 'confirmed' } & ConfirmedAddressChangeRow
  > = [];

  listConfirmedAddressChanges(
    tenantId: LedgerRecord['tenantId'],
  ): Promise<ReadonlyArray<ConfirmedAddressChangeRow>> {
    return Promise.resolve(
      this.addressChanges
        .filter((r) => r.tenantId === tenantId && r.state === 'confirmed')
        .map(({ oldKey, oldAddress, newAddress }) => ({ oldKey, oldAddress, newAddress }))
        .sort((a, b) => (a.oldKey < b.oldKey ? -1 : a.oldKey > b.oldKey ? 1 : 0)),
    );
  }

  /**
   * Mirrors `PgLedger.recordSourceVersion`: that field alone, so the copy's
   * last write does not move (0168, found on the way).
   */
  recordSourceVersion(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
    sourceVersion: string,
  ): Promise<void> {
    this.writes.sourceVersion += 1;
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (existing) this.rows.set(k, { ...existing, sourceVersion });
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.recordSourceRef`: that field alone. */
  recordSourceRef(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
    sourceRef: string | null,
  ): Promise<void> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (existing) this.rows.set(k, { ...existing, sourceRef: sourceRef ?? undefined });
    return Promise.resolve();
  }

  /**
   * Mirrors `PgLedger.markAddressChangeDue`: that field, and whether the copy
   * is left after the switch (0168 S3; 0075). Counted, so a test can say a
   * pass that had nothing due wrote nothing.
   */
  markAddressChangeDue(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
    due: string | null,
    left?: boolean,
  ): Promise<void> {
    this.writes.addressChangeDue += 1;
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (existing) {
      const { addressLeft: _wasLeft, ...rest } = existing;
      this.rows.set(k, { ...rest, addressDigestDue: due, ...(due !== null && left === true ? { addressLeft: true } : {}) });
    }
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.countAddressChanges` (0168 S5). */
  countAddressChanges(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
  ): Promise<AddressChangesCounted> {
    let changed = 0;
    let waiting = 0;
    let unguarded = 0;
    let left = 0;
    for (const r of this.rows.values()) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId || r.itemType !== domain) continue;
      if (r.status !== 'copied' && r.status !== 'updated' && r.status !== 'deleted_source') continue;
      if (waitsForAnAddressChange(r.addressDigest, r.addressDigestDue)) {
        if (r.addressLeft === true) left += 1;
        else if (guardsAnAddressRewrite(r.targetVersion)) waiting += 1;
        else unguarded += 1;
      } else if (r.addressDigest) changed += 1;
    }
    return Promise.resolve({ changed, waiting, unguarded, left });
  }

  /** The sharing queue's rows (ADR-0032), visible to tests. */
  readonly shareGrants: Array<
    { tenantId: string; mappingId: string } & {
      -readonly [K in keyof ShareGrantRow]: ShareGrantRow[K];
    }
  > = [];
  private shareGrantSeq = 0;
  /** The kinds of share whose data has switched, which the real one reads from the migration's phases as it writes. */
  readonly switched = new Set<string>();

  upsertShareGrants(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    grants: ReadonlyArray<{
      readonly grantHash: string;
      readonly subject: string;
      readonly onLabel: string;
      readonly grantee?: string;
      readonly role: string;
      readonly viaLink: boolean;
      readonly raw: string;
      readonly verdict: 'clean' | 'manual';
      readonly verdictTarget: string;
      readonly itemKey?: string;
      readonly parentKey?: string;
      readonly isContainer?: boolean;
    }>,
    replaced: readonly string[] = [],
    notCopied: readonly string[] = [],
  ): Promise<number> {
    let open = 0;
    const brought = new Set(grants.map((g) => g.grantHash));
    for (const r of [...this.shareGrants]) {
      const replaces = notCopied.includes(r.subject) || (replaced.includes(r.subject) && !this.switched.has(r.subject));
      const goes = r.tenantId === tenantId && r.mappingId === mappingId && r.state === 'open' && replaces;
      if (goes && !brought.has(r.grantHash)) this.shareGrants.splice(this.shareGrants.indexOf(r), 1);
    }
    for (const g of grants) {
      const existing = this.shareGrants.find(
        (r) =>
          r.tenantId === tenantId && r.mappingId === mappingId && r.grantHash === g.grantHash,
      );
      // After the switch a row stays as it was, whatever the old account calls the thing by now. The real one also gives a row the new
      // name of its thing before the switch, which no test asks of this one.
      const asItWas =
        existing || g.itemKey === undefined || !this.switched.has(g.subject)
          ? undefined
          : this.shareGrants.find(
              (r) =>
                r.tenantId === tenantId &&
                r.mappingId === mappingId &&
                r.subject === g.subject &&
                r.itemKey === g.itemKey &&
                r.grantee === g.grantee &&
                r.viaLink === g.viaLink &&
                !hasABareName(r.raw) &&
                (rightOfWhom(r.role) === rightOfWhom(g.role) || r.role === g.role.replace(/ \([^()]*\)$/, '')),
            );
      if (asItWas) {
        asItWas.scannedAt = new Date().toISOString();
        if (asItWas.state === 'open') open += 1;
        continue;
      }
      if (existing) {
        // A rescan refreshes the timestamp and where the thing SITS — never a
        // decision (ADR-0032). A file dragged into another folder has a new
        // home, and a queue still grouping it under the old one would be wrong
        // on screen; `state`, `decidedBy` and `decidedAt` stay untouched, which
        // is what "a rescan never reopens a settled row" actually means. The
        // real ledger does the same in its `onConflictDoUpdate`, and rewrites
        // `raw` too, the source's words as last read (workplan 0006 §AD), and
        // what the table says of a row nobody has settled (workplan 0171 T7).
        existing.scannedAt = new Date().toISOString();
        existing.raw = g.raw;
        if (existing.state === 'open') {
          existing.verdict = g.verdict;
          existing.verdictTarget = g.verdictTarget;
        }
        delete existing.itemKey;
        delete existing.parentKey;
        delete existing.isContainer;
        if (g.itemKey !== undefined) existing.itemKey = g.itemKey;
        if (g.parentKey !== undefined) existing.parentKey = g.parentKey;
        if (g.isContainer !== undefined) existing.isContainer = g.isContainer;
        if (existing.state === 'open') open += 1;
        continue;
      }
      this.shareGrants.push({
        tenantId,
        mappingId,
        id: `share-grant-${++this.shareGrantSeq}`,
        grantHash: g.grantHash,
        subject: g.subject,
        onLabel: g.onLabel,
        ...(g.grantee ? { grantee: g.grantee } : {}),
        role: g.role,
        viaLink: g.viaLink,
        raw: g.raw,
        ...(g.itemKey !== undefined ? { itemKey: g.itemKey } : {}),
        ...(g.parentKey !== undefined ? { parentKey: g.parentKey } : {}),
        ...(g.isContainer !== undefined ? { isContainer: g.isContainer } : {}),
        verdict: g.verdict,
        verdictTarget: g.verdictTarget,
        state: 'open',
        scannedAt: new Date().toISOString(),
      });
      open += 1;
    }
    return Promise.resolve(open);
  }

  /** Setup-checklist rows (workplan 0061); only SETTLED steps exist, as in Pg. */
  private readonly setupSteps: Array<
    SetupStepRow & { tenantId: LedgerRecord['tenantId'] }
  > = [];

  listSetupSteps(
    tenantId: LedgerRecord['tenantId'],
    side: 'source' | 'target',
    provider: string,
  ): Promise<ReadonlyArray<SetupStepRow>> {
    const mine = this.setupSteps.filter(
      (r) => r.tenantId === tenantId && r.side === side && r.provider === provider,
    );
    return Promise.resolve(mine.map(({ tenantId: _t, ...row }) => ({ ...row })));
  }

  setSetupStepState(
    tenantId: LedgerRecord['tenantId'],
    side: 'source' | 'target',
    provider: string,
    stepKey: string,
    decision: { readonly state: 'open' | 'done' | 'skipped'; readonly decidedBy: string },
  ): Promise<SetupStepRow> {
    const settled = decision.state !== 'open';
    const existing = this.setupSteps.find(
      (r) =>
        r.tenantId === tenantId &&
        r.side === side &&
        r.provider === provider &&
        r.stepKey === stepKey,
    );
    const next = {
      id: existing?.id ?? `setup-${this.setupSteps.length + 1}`,
      tenantId,
      side,
      provider,
      stepKey,
      state: decision.state,
      // Open clears the decider, matching the table's CHECK.
      ...(settled ? { decidedBy: decision.decidedBy, decidedAt: new Date().toISOString() } : {}),
    };
    if (existing) this.setupSteps.splice(this.setupSteps.indexOf(existing), 1, next);
    else this.setupSteps.push(next);
    const { tenantId: _t, ...row } = next;
    return Promise.resolve({ ...row });
  }

  listShareGrants(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
  ): Promise<ReadonlyArray<ShareGrantRow>> {
    const mine = this.shareGrants.filter(
      (r) => r.tenantId === tenantId && r.mappingId === mappingId,
    );
    // Same checklist order as the Pg implementation: open first, then label.
    const sorted = [...mine].sort((a, b) => {
      const stateOrder = (s: string) => (s === 'open' ? 0 : 1);
      return (
        stateOrder(a.state) - stateOrder(b.state) ||
        a.onLabel.localeCompare(b.onLabel) ||
        a.role.localeCompare(b.role)
      );
    });
    return Promise.resolve(sorted.map(({ tenantId: _t, mappingId: _m, ...row }) => ({ ...row })));
  }

  decideShareGrant(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    grantId: string,
    decision: {
      readonly state: 'applied' | 'done_manual' | 'skipped';
      readonly decidedBy: string;
      readonly reason?: string;
    },
  ): Promise<ShareGrantRow | undefined> {
    const row = this.shareGrants.find(
      (r) => r.tenantId === tenantId && r.mappingId === mappingId && r.id === grantId,
    );
    // Only an open row settles — a settled row stays settled (the Pg WHERE).
    if (!row || row.state !== 'open') return Promise.resolve(undefined);
    row.state = decision.state;
    row.decidedBy = decision.decidedBy;
    row.decidedAt = new Date().toISOString();
    if (decision.reason) row.stateReason = decision.reason;
    const { tenantId: _t, mappingId: _m, ...out } = row;
    return Promise.resolve({ ...out });
  }

  recordMove(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
    toCollection: string,
    toNaturalKeyHash?: string,
    pairedBy: 'content' | 'identity' = 'content',
    ask = true,
  ): Promise<void> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (!existing) return Promise.resolve();
    // "Somewhere new" is EITHER the folder or the key, matching the SQL: a file
    // renamed twice inside one folder never changes collection, so testing the
    // collection alone would leave a decision about the first name standing
    // over a second nobody has seen (ADR-0030).
    const destinationChanged =
      existing.movedToCollection !== toCollection ||
      existing.movedToNaturalKeyHash !== toNaturalKeyHash;
    this.rows.set(k, {
      ...existing,
      movedToCollection: toCollection,
      movedRef: existing.movedToCollection === toCollection ? existing.movedRef : undefined,
      movedToNaturalKeyHash: toNaturalKeyHash,
      movedByIdentity: pairedBy === 'identity' ? true : undefined,
      // Same condition as the acknowledgement clear, in the other direction:
      // a new destination is a new report and re-stamps; a pass re-observing
      // keeps the original recording date (migration 0013).
      // None where nobody is asked (0092 T23).
      movedRecordedAt: destinationChanged
        ? ask
          ? new Date().toISOString()
          : undefined
        : (existing.movedRecordedAt ?? (ask ? new Date().toISOString() : undefined)),
      ...(destinationChanged
        ? { moveAcknowledgedAt: undefined }
        : existing.moveAcknowledgedAt !== undefined
          ? { moveAcknowledgedAt: existing.moveAcknowledgedAt }
          : {}),
    });
    return Promise.resolve();
  }

  clearMove(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): Promise<void> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (!existing) return Promise.resolve();
    this.rows.set(k, {
      ...existing,
      movedToCollection: undefined,
      movedRef: undefined,
      // Goes with it: it is the precondition for applyRelocation, so leaving it
      // would let an owner remove a copy on the strength of a relocation the
      // source has since undone.
      movedToNaturalKeyHash: undefined,
      movedByIdentity: undefined,
      movedRecordedAt: undefined,
      moveAcknowledgedAt: undefined,
    });
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.recordMovedRef`, on a row whose item moved alone. */
  recordMovedRef(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
    movedRef: string,
  ): Promise<void> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (existing?.movedToCollection !== undefined) this.rows.set(k, { ...existing, movedRef });
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.openMoves`. */
  openMoves(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    withDecided = false,
  ) {
    const open = [...this.rows.values()].filter(
      (r) =>
        r.tenantId === tenantId &&
        r.mappingId === mappingId &&
        r.itemType === domain &&
        r.movedToCollection !== undefined &&
        r.movedToNaturalKeyHash === undefined &&
        (withDecided || r.moveAcknowledgedAt === undefined) &&
        r.status !== 'tombstoned',
    );
    return Promise.resolve(
      open
        .sort((a, b) => (a.naturalKeyHash < b.naturalKeyHash ? -1 : 1))
        .map((r) => ({
          naturalKeyHash: r.naturalKeyHash,
          itemKeyHash: r.placeOf ?? r.naturalKeyHash,
          ...(r.moveAcknowledgedAt !== undefined ? { decided: true as const } : {}),
          from: r.collection ?? '',
          to: r.movedToCollection ?? '',
        })),
    );
  }

  listMoves(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain?: LedgerRecord['itemType'],
  ): Promise<ItemMove[]> {
    const out: ItemMove[] = [];
    // The file is under a name by now under which something stood that is no copy of ours, as PgLedger says it.
    const wentOn = ({ itemType, sourceRef }: LedgerRecord) =>
      itemType === 'file' && [...this.rows.values()].some((other) =>
        other.tenantId === tenantId && other.mappingId === mappingId && other.itemType === 'file' && other.sourceRef === sourceRef &&
        other.status === 'adopted' && !other.movedToCollection);
    for (const r of this.rows.values()) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (domain && r.itemType !== domain) continue;
      if (!r.movedToCollection || r.movedRecordedAt === undefined) continue;
      // The new name, from the row its new key names in THIS tenant and
      // migration, by the rule PgLedger's `namesOfKeys` reads it by.
      const arrival = r.movedToNaturalKeyHash
        ? this.rows.get(
            this.key({ tenantId, mappingId, itemType: r.itemType, naturalKeyHash: r.movedToNaturalKeyHash }),
          )
        : undefined;
      const toName = arrival ? named(arrival).displayName : undefined;
      const folder = (row: LedgerRecord, collection: string) => folderOnRow({ domain: row.itemType, collection, naturalKey: row.naturalKey });
      // Decided by its own answer, or, for a relocation whose old copy a
      // deletion removed, at that removal (PgLedger's `closedAt`, workplan 0164).
      const closedAt =
        r.moveAcknowledgedAt ??
        (r.movedToNaturalKeyHash !== undefined ? r.deletionAppliedAt : undefined);
      out.push({
        domain: r.itemType,
        naturalKeyHash: r.naturalKeyHash,
        ...named(r),
        from: folder(r, r.collection ?? ''),
        to: arrival ? folder(arrival, r.movedToCollection) : r.movedToCollection,
        ...(r.movedToNaturalKeyHash ? { toNaturalKeyHash: r.movedToNaturalKeyHash } : {}),
        ...(toName ? { toDisplayName: toName } : {}),
        ...(arrival && areOneFile(r, arrival) && !wentOn(r) ? { sameFile: true as const } : {}),
        ...(r.movedRecordedAt ? { recordedAt: r.movedRecordedAt } : {}),
        ...(closedAt ? { acknowledgedAt: closedAt } : {}),
        // What a decided move did on the new system, as PgLedger says it.
        ...(closedAt
          ? { decided: r.deletionAppliedAt !== undefined ? ('applied' as const) : ('kept' as const) }
          : {}),
      });
    }
    // Open first, then decided ones by when they were decided, then by natural
    // key — matching PgLedger's ORDER BY, including the tie-break (to the
    // millisecond here, the microsecond there). When these two disagreed, the
    // fake sorted the way the SQL's COMMENT claimed rather than the way the SQL
    // behaved (Postgres puts NULLs LAST on ASC), so only the real database noticed.
    return Promise.resolve(
      out.sort(
        (a, b) =>
          Number(a.acknowledgedAt !== undefined) - Number(b.acknowledgedAt !== undefined) ||
          (a.acknowledgedAt ?? '').localeCompare(b.acknowledgedAt ?? '') ||
          a.naturalKeyHash.localeCompare(b.naturalKeyHash),
      ),
    );
  }

  resolveMove(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    naturalKeyHash: string,
    action: MoveAction,
  ): Promise<boolean> {
    if (action !== 'keep') return Promise.resolve(false);
    for (const [k, r] of this.rows) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.naturalKeyHash !== naturalKeyHash) continue;
      // OPEN only, as in Postgres: re-stamping a decided move would report a
      // decision that did not happen.
      if (!r.movedToCollection || r.moveAcknowledgedAt) continue;
      // A relocation whose old copy a deletion removed is decided (workplan 0164).
      if (r.movedToNaturalKeyHash !== undefined && r.deletionAppliedAt !== undefined) continue;
      this.rows.set(k, { ...r, moveAcknowledgedAt: new Date().toISOString() });
      return Promise.resolve(true);
    }
    return Promise.resolve(false);
  }

  /** Many at once, each by the rule above: PgLedger asks one rule for both. */
  async keepMoves(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    naturalKeyHashes: readonly string[],
  ): Promise<number> {
    let closed = 0;
    for (const key of new Set(naturalKeyHashes)) {
      if (await this.resolveMove(tenantId, mappingId, key, 'keep')) closed += 1;
    }
    return closed;
  }

  listFailures(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain?: LedgerRecord['itemType'],
  ): Promise<ItemFailure[]> {
    const out: ItemFailure[] = [];
    for (const r of this.rows.values()) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.status !== 'failed') continue;
      if (domain && r.itemType !== domain) continue;
      out.push(this.failureOf(r));
    }
    return Promise.resolve(out);
  }

  private failureOf(r: LedgerRecord): ItemFailure {
    return {
      domain: r.itemType,
      naturalKeyHash: r.naturalKeyHash,
      attempts: r.attemptCount ?? 0,
      lastError: r.lastError ?? '(no error recorded)',
      ...(r.lastErrorCategory ? { category: r.lastErrorCategory } : {}),
      needsDecision: (r.attemptCount ?? 0) >= MAX_ITEM_ATTEMPTS || r.parkedAt !== undefined,
      ...(r.parkedAt ? { parkedAt: r.parkedAt } : {}),
    };
  }

  /** Mirrors `PgLedger.listNotCopied`: by data type, the largest reason first, its items by name. */
  listNotCopied(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    options: { readonly statuses: ReadonlyArray<NotCopiedStatus>; readonly perReason: number },
  ): Promise<ReadonlyArray<NotCopied>> {
    const groups = new Map<string, LedgerRecord[]>();
    for (const r of this.rows.values()) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId || gaveItsNameAway(r)) continue;
      const taken = isMissedForItsName(r);
      if (!options.statuses.some((status) => (status === 'name_taken' ? taken : status === r.status))) continue;
      const key = `${r.itemType} ${taken ? 'name_taken' : (r.lastErrorCategory ?? 'unknown')}`;
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    const said = (r: LedgerRecord): string => (r.displayName || r.naturalKey) ?? '';
    return Promise.resolve(
      [...groups.values()]
        .map((of) => ({
          domain: of[0]!.itemType,
          category: isMissedForItsName(of[0]!) ? ('name_taken' as const) : (of[0]!.lastErrorCategory ?? ('unknown' as const)),
          count: of.length,
          items: [...of]
            .sort((a, b) => said(a).localeCompare(said(b)))
            .slice(0, options.perReason)
            .map((r) => ({ ...this.failureOf(r), ...named(r) })),
        }))
        .sort((a, b) => a.domain.localeCompare(b.domain) || b.count - a.count || a.category.localeCompare(b.category)),
    );
  }

  resolveFailure(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    naturalKeyHash: string,
    action: FailureAction,
  ): Promise<boolean> {
    for (const [k, r] of this.rows) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.naturalKeyHash !== naturalKeyHash || r.status !== 'failed') continue;
      this.rows.set(
        k,
        action === 'accept'
          ? { ...r, status: 'left_behind' }
          : { ...r, attemptCount: 0, parkedAt: undefined },
      );
      return Promise.resolve(true);
    }
    return Promise.resolve(false);
  }

  /**
   * The group form, and it MIRRORS PgLedger's narrowing exactly — including
   * that `errorContains` is a literal substring and not a pattern.
   *
   * `String.includes` is literal by construction, which is the point: the
   * Postgres side has to escape `%` and `_` to get the same behaviour, so a
   * fake that quietly accepted them as wildcards would agree with a bug rather
   * than with the product.
   */
  resolveFailureGroup(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    action: FailureAction,
    match: {
      readonly domain?: LedgerRecord['itemType'];
      readonly category?: LedgerRecord['lastErrorCategory'];
      readonly errorContains?: string;
      readonly naturalKeyHashes?: readonly string[];
    },
  ): Promise<number> {
    let changed = 0;
    for (const [k, r] of this.rows) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.status !== 'failed') continue;
      if (match.domain && r.itemType !== match.domain) continue;
      if (match.category && r.lastErrorCategory !== match.category) continue;
      if (match.naturalKeyHashes && !match.naturalKeyHashes.includes(r.naturalKeyHash)) continue;
      if (match.errorContains && !(r.lastError ?? '').includes(match.errorContains)) continue;
      this.rows.set(
        k,
        action === 'accept'
          ? { ...r, status: 'left_behind' }
          : { ...r, attemptCount: 0, parkedAt: undefined },
      );
      changed += 1;
    }
    return Promise.resolve(changed);
  }

  recordAbsent(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): Promise<number> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (!existing) return Promise.resolve(0);
    const absentPasses = (existing.absentPasses ?? 0) + 1;
    this.rows.set(k, { ...existing, absentPasses });
    return Promise.resolve(absentPasses);
  }

  /**
   * Mirrors `PgLedger.recordReportedDeletion`, INCLUDING keeping the first
   * report and telling "no such row" apart from "already reported".
   */
  recordReportedDeletion(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): Promise<boolean> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (!existing) return Promise.resolve(false);
    // First report wins: that is when we learned, and a server repeating the
    // removal on later polls must not move the date forward.
    if (existing.deletionReportedAt !== undefined) return Promise.resolve(true);
    this.rows.set(k, { ...existing, deletionReportedAt: new Date().toISOString() });
    return Promise.resolve(true);
  }

  /** Mirrors `PgLedger.recordTrashedDeletion`, first sighting and all. */
  recordTrashedDeletion(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): Promise<boolean> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (!existing) return Promise.resolve(false);
    // An item stays in the bin until the owner empties it, so every later pass
    // sees it again; the first sighting is when the deletion happened.
    if (existing.deletionTrashedAt !== undefined) return Promise.resolve(true);
    this.rows.set(k, { ...existing, deletionTrashedAt: new Date().toISOString() });
    return Promise.resolve(true);
  }

  /**
   * Mirrors `PgLedger.clearAbsent`, INCLUDING dropping the report and the
   * decision.
   *
   * A fake that reset only the count would leave a stale acknowledgement in
   * place, which silently suppresses the report the NEXT time the item goes
   * missing — the one case where the queue most needs to speak up. And gating on
   * the count ALONE would never clear a reported deletion, whose count is
   * normally zero: the item would come back and still carry the source's claim
   * that it is gone.
   */
  clearAbsent(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): Promise<void> {
    const k = this.key({ tenantId, mappingId, itemType: domain, naturalKeyHash });
    const existing = this.rows.get(k);
    if (!existing) return Promise.resolve();
    if (
      !existing.absentPasses &&
      existing.deletionReportedAt === undefined &&
      existing.deletionTrashedAt === undefined &&
      existing.deletionAcknowledgedAt === undefined
    ) {
      return Promise.resolve();
    }
    this.rows.set(k, {
      ...existing,
      absentPasses: 0,
      deletionReportedAt: undefined,
      deletionTrashedAt: undefined,
      deletionAcknowledgedAt: undefined,
    });
    return Promise.resolve();
  }

  /** Mirrors `PgLedger.listDeletions`, an open claim on an item also held elsewhere included. */
  listDeletions(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain?: LedgerRecord['itemType'],
    options: { readonly everyClaim?: boolean } = {},
  ): Promise<ItemDeletion[]> {
    const out: ItemDeletion[] = [];
    for (const row of this.rows.values()) {
      if (row.tenantId !== tenantId || row.mappingId !== mappingId) continue;
      if (domain && row.itemType !== domain) continue;
      // What was never copied has no copy to keep or to remove (0058 T21), as in Postgres.
      if (!options.everyClaim && row.status === 'failed' && row.targetId === '') continue;
      // What counts for nothing is not said (`isAlsoElsewhere`), as in Postgres.
      const counts = options.everyClaim || row.deletionAcknowledgedAt !== undefined || !isAlsoElsewhere(row);
      const r = counts ? row : { ...row, deletionReportedAt: undefined, deletionTrashedAt: undefined };
      // ANY kind of evidence, as in Postgres. A reported or trashed deletion
      // normally has a count of zero, so a count-only filter would hide exactly
      // the entries we are most sure about.
      if (
        !r.absentPasses &&
        r.deletionReportedAt === undefined &&
        r.deletionTrashedAt === undefined
      ) {
        continue;
      }
      out.push({
        domain: r.itemType,
        naturalKeyHash: r.naturalKeyHash,
        ...named(r),
        collection: folderOnRow({ domain: r.itemType, collection: r.collection ?? '', naturalKey: r.naturalKey }),
        absentPasses: r.absentPasses ?? 0,
        confirmed:
          r.deletionReportedAt !== undefined ||
          r.deletionTrashedAt !== undefined ||
          (r.absentPasses ?? 0) >= DELETION_CONFIRMATIONS,
        evidence:
          r.deletionReportedAt !== undefined
            ? 'reported'
            : r.deletionTrashedAt !== undefined
              ? 'trashed'
              : 'inferred',
        ...(r.deletionReportedAt ? { reportedAt: r.deletionReportedAt } : {}),
        ...(r.deletionTrashedAt ? { trashedAt: r.deletionTrashedAt } : {}),
        ...(r.deletionAcknowledgedAt ? { acknowledgedAt: r.deletionAcknowledgedAt } : {}),
        // What a decided row did on the new system, as PgLedger says it: a
        // removal whose move closed in the same write, at the same time, was
        // `applyRelocation`'s. This fake keeps milliseconds, so a move
        // answered within the same millisecond as a removal reads as one;
        // the database's microseconds do not (the integration twin pins it).
        ...(r.deletionAcknowledgedAt
          ? {
              decided:
                r.deletionAppliedAt === undefined
                  ? ('kept' as const)
                  : r.movedToNaturalKeyHash !== undefined && r.moveAcknowledgedAt === r.deletionAppliedAt
                    ? ('relocated' as const)
                    : ('applied' as const),
            }
          : {}),
      });
    }
    // Open first, then reported, then trashed, then missing longest, then by key
    // — PgLedger's ORDER BY exactly, tie-breaks included. Both evidence keys sort
    // DESC with rows LACKING the evidence last, which is what `DESC NULLS LAST`
    // does there; getting this wrong in the fake is how a sort bug has twice
    // reached a real database undetected.
    return Promise.resolve(
      out.sort(
        (a, b) =>
          Number(a.acknowledgedAt !== undefined) - Number(b.acknowledgedAt !== undefined) ||
          Number(a.reportedAt === undefined) - Number(b.reportedAt === undefined) ||
          (b.reportedAt ?? '').localeCompare(a.reportedAt ?? '') ||
          Number(a.trashedAt === undefined) - Number(b.trashedAt === undefined) ||
          (b.trashedAt ?? '').localeCompare(a.trashedAt ?? '') ||
          b.absentPasses - a.absentPasses ||
          a.naturalKeyHash.localeCompare(b.naturalKeyHash),
      ),
    );
  }

  /**
   * Mirrors `PgLedger.listEarlierExports`: a marked copy that is ours and was
   * never removed, open ones first. This fake keeps no date for the mark, so
   * within each group it orders by key; Postgres's "longest waiting first" is
   * pinned by the ledger's own test against a real database.
   */
  listEarlierExports(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain?: LedgerRecord['itemType'],
  ): Promise<EarlierExport[]> {
    const out: EarlierExport[] = [];
    for (const r of this.rows.values()) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (domain && r.itemType !== domain) continue;
      if (r.status !== 'copied' && r.status !== 'updated') continue;
      if (!r.supersededByNaturalKeyHash || r.deletionAppliedAt !== undefined) continue;
      out.push({
        domain: r.itemType,
        naturalKeyHash: r.naturalKeyHash,
        ...named(r),
        collection: r.collection ?? '',
        exportedAs: r.supersededByNaturalKeyHash,
        ...(r.deletionAcknowledgedAt ? { acknowledgedAt: r.deletionAcknowledgedAt } : {}),
      });
    }
    return Promise.resolve(
      out.sort(
        (a, b) =>
          Number(a.acknowledgedAt !== undefined) - Number(b.acknowledgedAt !== undefined) ||
          (a.markedAt ?? '').localeCompare(b.markedAt ?? '') ||
          a.naturalKeyHash.localeCompare(b.naturalKeyHash),
      ),
    );
  }

  resolveDeletion(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    naturalKeyHash: string,
    action: DeletionAction,
  ): Promise<boolean> {
    if (action !== 'keep') return Promise.resolve(false);
    for (const [k, r] of this.rows) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.naturalKeyHash !== naturalKeyHash) continue;
      // CONFIRMED and open only, as in Postgres — where "confirmed" is enough
      // consecutive absences, OR the source having said so outright, OR the item
      // sitting in the owner's bin.
      // …or an earlier export, which is known on sight too (0042 T8 (b)).
      const earlierExport =
        r.supersededByNaturalKeyHash !== undefined && (r.status === 'copied' || r.status === 'updated');
      if (
        (r.absentPasses ?? 0) < DELETION_CONFIRMATIONS &&
        r.deletionReportedAt === undefined &&
        r.deletionTrashedAt === undefined &&
        !earlierExport
      ) {
        continue;
      }
      if (r.deletionAcknowledgedAt) continue;
      this.rows.set(k, { ...r, deletionAcknowledgedAt: new Date().toISOString() });
      return Promise.resolve(true);
    }
    return Promise.resolve(false);
  }

  /** Many at once, each by the rule above, as `keepMoves`. */
  async keepDeletions(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    naturalKeyHashes: readonly string[],
  ): Promise<number> {
    let closed = 0;
    for (const key of new Set(naturalKeyHashes)) {
      if (await this.resolveDeletion(tenantId, mappingId, key, 'keep')) closed += 1;
    }
    return closed;
  }

  /**
   * Mirrors `PgLedger.applyDeletion`, INCLUDING every one of its four gates —
   * positive evidence, not already applied, and status `copied`/`updated` only.
   * The whole point of this write is that it destroys the record of an item
   * being on the target, so a fake that skipped a gate would let a test believe
   * a check exists that a real database does not actually enforce.
   */
  applyDeletion(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): Promise<boolean> {
    for (const [k, r] of this.rows) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.itemType !== domain) continue;
      if (r.naturalKeyHash !== naturalKeyHash) continue;
      // Positive evidence only — never an absence, however often repeated.
      if (r.deletionReportedAt === undefined && r.deletionTrashedAt === undefined) continue;
      // Still open.
      if (r.deletionAppliedAt !== undefined) continue;
      // Only an item WE wrote.
      if (r.status !== 'copied' && r.status !== 'updated') continue;

      this.rows.set(k, {
        ...r,
        status: 'tombstoned',
        deletionAppliedAt: new Date().toISOString(),
        // A keep that landed while the removal was under way keeps its time,
        // as the SQL's COALESCE keeps it; the row says, truly, removed.
        deletionAcknowledgedAt: r.deletionAcknowledgedAt ?? new Date().toISOString(),
      });
      return Promise.resolve(true);
    }
    return Promise.resolve(false);
  }

  /**
   * Mirrors `PgLedger.applyRelocation`, INCLUDING every one of its gates.
   *
   * The gates DIFFER from `applyDeletion`'s and that difference is the point:
   * no deletion evidence is required or expected, because nothing was deleted.
   * What stands in its place is a recorded relocation — the pass wrote down
   * where the item went, by key. A fake that reused the deletion conditions
   * would prove a safety argument the database does not make (ADR-0030).
   */
  applyRelocation(
    tenantId: LedgerRecord['tenantId'],
    mappingId: LedgerRecord['mappingId'],
    domain: LedgerRecord['itemType'],
    naturalKeyHash: string,
  ): Promise<boolean> {
    for (const [k, r] of this.rows) {
      if (r.tenantId !== tenantId || r.mappingId !== mappingId) continue;
      if (r.itemType !== domain) continue;
      if (r.naturalKeyHash !== naturalKeyHash) continue;
      // A RECORDED relocation, by key. A move with only a collection recorded
      // (every mail and calendar move, and every file move from before
      // migration 0009) cannot be applied.
      if (r.movedToNaturalKeyHash === undefined) continue;
      // Still open.
      if (r.deletionAppliedAt !== undefined) continue;
      // And not already answered the other way: `keep` and `apply` are the two
      // answers to one question, and the first one written wins.
      if (r.moveAcknowledgedAt !== undefined) continue;
      // Only a copy WE wrote.
      if (r.status !== 'copied' && r.status !== 'updated') continue;
      // THE ARRIVAL, re-checked under the write — the SQL's EXISTS clause, and
      // the reason it exists: core's check happens before a network call, so a
      // concurrent apply on the arrival can invalidate it in between. A fake
      // without this would pass a test the database fails.
      const arrival = this.rows.get(
        this.key({
          tenantId,
          mappingId,
          itemType: domain,
          naturalKeyHash: r.movedToNaturalKeyHash,
        }),
      );
      if (!arrival) continue;
      if (arrival.naturalKeyHash === r.naturalKeyHash) continue;
      if (arrival.status !== 'copied' && arrival.status !== 'updated') continue;
      // By bytes, or by the document's own id for a renamed Google document
      // (0042 T10) — the SQL's two alternatives, in the same order.
      const sameBytes = !!arrival.contentHash && arrival.contentHash === r.contentHash;
      const sameDocument =
        r.movedByIdentity === true && !!arrival.sourceRef && arrival.sourceRef === r.sourceRef;
      if (!sameBytes && !sameDocument) continue;

      // One time for the whole write, as Postgres's `now()` is: the equal
      // removal and move times are what say this removal was a relocation.
      const now = new Date().toISOString();
      this.rows.set(k, {
        ...r,
        status: 'tombstoned',
        deletionAppliedAt: now,
        // Closes the MOVE entry, and any DELETION entry the row also had: a
        // confirmed deletion left open on a tombstoned row never leaves the
        // queue, and it goes on counting towards the mass-deletion breaker —
        // which would eventually refuse every apply in the domain.
        moveAcknowledgedAt: now,
        ...(r.deletionReportedAt !== undefined ||
        r.deletionTrashedAt !== undefined ||
        r.absentPasses
          ? { deletionAcknowledgedAt: now }
          : {}),
      });
      return Promise.resolve(true);
    }
    return Promise.resolve(false);
  }

  /** Test helper: number of rows. */
  size(): number {
    return this.rows.size;
  }

  /** Test helper: wipe the ledger (simulate a fresh reinstall). */
  clear(): void {
    this.rows.clear();
  }
}

/** What the check before the switch asks the books (`createLedgerVerificationReader`), of these in memory. */
export function verificationReaderOf(ledger: MemoryLedger): LedgerVerificationReader {
  const belongsThere = (tenantId: string, mappingId: string, domain: string): LedgerRecord[] =>
    [...ledger.rows.values()]
      .filter((row) => row.tenantId === tenantId && row.mappingId === mappingId && row.itemType === domain)
      .filter(({ status, nameTaken }) => status !== 'left_behind' && status !== 'superseded' && status !== 'tombstoned' && typeof nameTaken !== 'string')
      .sort((one, other) => one.naturalKeyHash.localeCompare(other.naturalKeyHash));
  return {
    countItems: async (...of: [string, string, string]) => belongsThere(...of).length,
    countNamesTaken: async (tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domain: LedgerRecord['itemType']) =>
      (await ledger.namesToAskAbout(tenantId, mappingId, domain, 0)).length,
    totalSizeBytes: async (...of: [string, string, string]) => belongsThere(...of).reduce((sum, { sizeBytes }) => sum + (sizeBytes ?? 0), 0),
    getAllNaturalKeyHashes: async (...of: [string, string, string]) => belongsThere(...of).map(({ naturalKeyHash }) => naturalKeyHash),
    getSamples: async (tenantId: string, mappingId: string, domain: string, count: number) =>
      belongsThere(tenantId, mappingId, domain)
        .slice(0, count)
        .map(({ naturalKeyHash, contentHash }) => ({ id: naturalKeyHash, naturalKeyHash, contentHash })),
    whereCopiesStand: ledger.whereCopiesStand.bind(ledger),
    copiesOfTwoAccounts: async (tenantId: LedgerRecord['tenantId'], mappingId: LedgerRecord['mappingId'], domain: LedgerRecord['itemType']) => {
      const shared: CopyOfTwoAccounts[] = [];
      for (const { naturalKeyHash, placeOf, targetId, targetCollection, status } of domain === 'file' ? [] : belongsThere(tenantId, mappingId, domain)) {
        // An email can have another key in the other account's books, and is known by its copy then.
        const byItsCopy = domain === 'email' && status === 'adopted' && targetId !== '' ? { targetId } : {};
        const others = (await ledger.copiesOfOtherMigrations(tenantId, mappingId, domain, { itemKey: placeOf ?? naturalKeyHash, ...byItsCopy })) ?? [];
        if (others.length === 0 || targetId === '') continue;
        const wroteIt = (one: LedgerRecord): boolean => (one.status === 'copied' || one.status === 'updated') && one.targetId === targetId && one.targetCollection === targetCollection;
        const theirs = status === 'adopted' ? others.find(wroteIt)?.contentHash : undefined;
        shared.push({ naturalKeyHash, targetId, ...(targetCollection !== undefined ? { targetCollection } : {}), ...(theirs ? { theirs } : {}) });
      }
      return shared;
    },
    copiesInSeveralFolders: async (...of: [string, string, string]) => {
      const rows = belongsThere(...of);
      const several = new Set(rows.flatMap(({ placeOf }) => placeOf ?? []));
      return rows
        .filter(({ naturalKeyHash, placeOf }) => several.has(placeOf ?? naturalKeyHash))
        .map(({ naturalKeyHash, placeOf, targetId, targetCollection }) => ({
          itemKeyHash: placeOf ?? naturalKeyHash,
          naturalKeyHash,
          targetId,
          ...(targetCollection !== undefined ? { targetCollection } : {}),
        }));
    },
    emailsUnderOneId: async (tenantId: string, mappingId: string) => {
      const emails = [...ledger.rows.values()].filter(
        (row) => row.tenantId === tenantId && row.mappingId === mappingId && row.itemType === 'email' && row.placeOf === undefined && row.status !== 'superseded' && row.naturalKey !== undefined,
      );
      const messageIdOf = ({ naturalKey }: LedgerRecord): string => normalizeMessageId(naturalKey!);
      return emails
        .filter((one) => emails.some((other) => other !== one && messageIdOf(other) === messageIdOf(one)))
        .map((one) => ({
          messageId: messageIdOf(one),
          naturalKeyHash: one.naturalKeyHash,
          targetId: one.targetId,
          ...(one.sentAt !== undefined ? { sentAt: one.sentAt } : {}),
          ...(one.targetCollection !== undefined ? { targetCollection: one.targetCollection } : {}),
        }));
    },
  } as unknown as LedgerVerificationReader;
}

/** In-memory per-folder cursor store. */
export class MemoryCursorStore implements CursorStore {
  private readonly m = new Map<string, { readonly value: string }>();

  private key(tenantId: string, mappingId: string, folderPath: string): string {
    return `${tenantId}\u0000${mappingId}\u0000${folderPath}`;
  }

  get(
    tenantId: Parameters<CursorStore['get']>[0],
    mappingId: Parameters<CursorStore['get']>[1],
    folderPath: string,
  ): ReturnType<CursorStore['get']> {
    return Promise.resolve(this.m.get(this.key(tenantId, mappingId, folderPath)));
  }

  set(
    tenantId: Parameters<CursorStore['set']>[0],
    mappingId: Parameters<CursorStore['set']>[1],
    folderPath: string,
    cursor: { readonly value: string },
  ): Promise<void> {
    this.m.set(this.key(tenantId, mappingId, folderPath), cursor);
    return Promise.resolve();
  }

  /**
   * Drop cursors. Scoped to a mapping when told which — the operator RETRY
   * path — and everything when not, which is the older test helper for
   * simulating a lost cursor store.
   */
  async clear(tenantId?: string, mappingId?: string): Promise<void> {
    if (tenantId === undefined || mappingId === undefined) {
      this.m.clear();
      return;
    }
    // But for that it started over, and what it may copy again, as `PgCursorStore.clear`.
    await bytesToCopyAgain({ cursors: this, tenantId: tenantId as TenantId, mappingId: mappingId as MappingId });
    const prefix = `${tenantId}\u0000${mappingId}\u0000`;
    for (const k of [...this.m.keys()]) if (k.startsWith(prefix) && k !== prefix + STARTED_OVER_KEY) this.m.delete(k);
  }

  /**
   * Mirrors `PgCursorStore.startOver`: what *Try again* does. And what the ledger does for some kinds alone (workplan 0190): `which` says of
   * which keys, and `forGood` keeps nothing beside them.
   */
  startOver(tenantId: string, mappingId: string, which: (key: string) => boolean = () => true, { forGood = false } = {}): Promise<void> {
    const prefix = `${tenantId}\u0000${mappingId}\u0000`;
    for (const [k, cursor] of [...this.m]) {
      if (!k.startsWith(prefix)) continue;
      const key = k.slice(prefix.length);
      if ((key.startsWith(beforeItStartedOverKey('')) && !forGood) || STAYS_WHEN_ALL_STARTS_OVER.includes(key) || !which(key)) continue;
      this.m.delete(k);
      if (forGood) continue;
      const beside = prefix + beforeItStartedOverKey(key);
      if (isACollectionsCursor(key) && !this.m.has(beside)) this.m.set(beside, cursor);
    }
    return Promise.resolve();
  }

  /** One folder's cursor, as `PgCursorStore.forget`. */
  forget(tenantId: string, mappingId: string, folderPath: string): Promise<void> {
    this.m.delete(this.key(tenantId, mappingId, folderPath));
    return Promise.resolve();
  }
}
