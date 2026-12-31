// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Real Verification Implementations
 * 
 * Provides real verification dependencies that use the LedgerVerificationReader port
 * to query the ledger for verification data.
 * 
 * See docs/architecture/solution-architecture.md §20 (verification & rollback)
 */

import type {
  TenantId,
  MappingId,
  LedgerVerificationReader,
  TargetReindexer,
  TargetEntry,
} from '@openmig/shared';
import {
  naturalKeyHash,
  calendarNaturalKeyHash,
  contactNaturalKeyHash,
  fileNaturalKeyHash,
  taskNaturalKeyHash,
} from '@openmig/shared';
import type { VerificationDeps } from './verification.ts';
import { onePlace } from './two-names-in-one.ts';
import { refuseOnceAccessEnded, type AccessEndedNow } from './while-the-organisation-is-open.ts';
import type { DiscoveryDomain } from '@openmig/shared';

/**
 * How far before the last completed pass's start the source's own count stops.
 * The pass's start is our clock and a message's INTERNALDATE is the source's,
 * so a message that arrived a moment before the start by one clock may have
 * arrived after it by the other. Counting a few minutes less can only hide a
 * loss until the next pass; counting a few more could fail a Check over mail
 * no pass has had a chance to copy.
 */
export const SOURCE_CLOCK_MARGIN_MS = 5 * 60 * 1000;

/**
 * Verification dependencies backed by ledger reader and target
 */
export interface RealVerificationDeps {
  tenantId: TenantId;
  mappingId: MappingId;
  config: import('./verification.ts').VerificationConfig;
  // No `ledger` here. It was a REQUIRED field that this module never read —
  // verification goes through `verificationReader` — and every call site
  // silenced it with `as never`. That cast disabled type checking on the whole
  // argument, which is how `verifyMapping` came to be written and shipped
  // without anyone able to see what it was actually passing.
  /**
   * The MAIL target's reindexer.
   *
   * This used to be applied to every domain. Callers pass the mail target here
   * (it is what `buildDepsFromMapping` returns as `deps.target`), so with all
   * four domains enabled the ledger's calendar/contact/file rows were compared
   * against a listing of MAILBOXES — hashed with the calendar/contact/file
   * prefix, so nothing could ever match and every item came back missing. Any
   * multi-domain migration therefore FAILed the gate no matter how complete it
   * was. Other domains go in `targetReindexers`.
   */
  targetReindexer?: TargetReindexer;
  /** Per-domain reindexers. Takes precedence over `targetReindexer` for mail. */
  targetReindexers?: Partial<Record<'mail' | 'calendar' | 'contacts' | 'files' | 'tasks', TargetReindexer>>;
  verificationReader: LedgerVerificationReader;
  /**
   * The SOURCE's own count per data type, where it has one: Gmail's All Mail
   * (the owner, 2026-11-24). A data type with one is measured against it
   * rather than against the ledger's own count, so a message no pass copied
   * is missing (`VerificationDeps.getSourceSideCount`). Absent: as before.
   */
  sourceSideCounts?: Partial<
    Record<'mail' | 'calendar' | 'contacts' | 'files' | 'tasks', (options: { readonly before: Date }) => Promise<number>>
  >;
  /**
   * Has the migration's access ended? Asked before each read of an account
   * (`VerificationDeps.accessEnded`, workplan 0139 T7), and here before each
   * sample downloaded from a target (`getTargetSamplesFromReindexer`). The
   * managed gate and the owner's Finish check pass `accessEndedNow`; the
   * appliance leaves it out.
   */
  accessEnded?: AccessEndedNow;
}

/**
 * Create real verification dependencies from ledger and target
 */
export function createRealVerificationDeps(
  deps: RealVerificationDeps
): VerificationDeps {
  const { tenantId, mappingId, verificationReader } = deps;

  const reindexerFor = (
    dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks',
  ): TargetReindexer | undefined =>
    deps.targetReindexers?.[dataType] ?? (dataType === 'mail' ? deps.targetReindexer : undefined);

  return {
    tenantId,
    mappingId,
    config: deps.config,
    // A domain with no reindexer cannot be measured at all. Saying so lets
    // runVerification report NOT_VERIFIABLE instead of the old behaviour, where
    // getTargetCount quietly returned the LEDGER count (perfect parity, never
    // measured) while findMissingOnTarget declared every item missing.
    canVerifyTarget: (dataType) => reindexerFor(dataType) !== undefined,
    // Whether the target can be asked for content at all, which is whether its
    // reindexer offers `contentHashFor` (0149 T4). The reindexer is the target
    // object itself (`asReindexer` in the orchestration package), so this is
    // the target's own answer and no wrapper's. JMAP contacts leaves it out on
    // purpose, and its gate still opens on counts.
    targetCanHash: (dataType) => reindexerFor(dataType)?.contentHashFor !== undefined,
    getSourceCount: (dataType) =>
      getSourceCountFromLedger(verificationReader, tenantId, mappingId, dataType),
    ...(deps.sourceSideCounts && Object.keys(deps.sourceSideCounts).length > 0
      ? {
          getSourceSideCount: async (dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks') => {
            const count = deps.sourceSideCounts?.[dataType];
            if (!count || !verificationReader.sourceCountWindow) return undefined;
            // Only what arrived before the last completed pass started (the
            // owner, 2026-11-24). No completed pass: nothing to hold the copies
            // to, and the ledger's count stands, as before.
            const window = await verificationReader.sourceCountWindow(
              tenantId,
              mappingId,
              mapDataTypeToDomain(dataType) as DiscoveryDomain,
            );
            const started = window.lastCompletedPassStartedAt;
            if (started === undefined) return undefined;
            return count({ before: new Date(Date.parse(started) - SOURCE_CLOCK_MARGIN_MS) });
          },
          // Left behind (§11.2) goes on the recorded side beside the source's
          // own figure (the owner, 2026-11-24: "E yes").
          ...(verificationReader.countLeftBehind
            ? {
                getLeftBehindCount: (dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks') =>
                  verificationReader.countLeftBehind!(
                    tenantId,
                    mappingId,
                    mapDataTypeToDomain(dataType) as DiscoveryDomain,
                  ),
              }
            : {}),
          pastTheSwitch: async (dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks') =>
            (await verificationReader.sourceCountWindow?.(
              tenantId,
              mappingId,
              mapDataTypeToDomain(dataType) as DiscoveryDomain,
            ))?.pastTheSwitch === true,
        }
      : {}),
    getTargetCount: (dataType) =>
      getTargetCountFromReindexer(reindexerFor(dataType), verificationReader, tenantId, mappingId, dataType),
    getSourceSamples: (dataType, count) =>
      getSourceSamplesFromLedger(verificationReader, tenantId, mappingId, dataType, count),
    getTargetSamples: (dataType, count, naturalKeyHashes) =>
      getTargetSamplesFromReindexer(
        reindexerFor(dataType),
        verificationReader,
        tenantId,
        mappingId,
        dataType,
        count,
        naturalKeyHashes,
        deps.accessEnded,
      ),
    findMissingOnTarget: (dataType) =>
      findMissingOnTarget(verificationReader, tenantId, mappingId, dataType, reindexerFor(dataType)),
    findExtraOnTarget: (dataType) =>
      findExtraOnTarget(verificationReader, tenantId, mappingId, dataType, reindexerFor(dataType)),
    getTotalBytesSource: (dataType) =>
      getTotalBytesFromLedger(verificationReader, tenantId, mappingId, dataType),
    getTotalBytesTarget: (dataType) =>
      getTotalBytesFromReindexer(reindexerFor(dataType), verificationReader, tenantId, mappingId, dataType),
    ...(deps.accessEnded ? { accessEnded: deps.accessEnded } : {}),
    // The address table's part (ADR-0055), where the reader keeps one.
    ...(verificationReader.addressChangesOf
      ? {
          getAddressChanges: (dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks') =>
            verificationReader.addressChangesOf!(
              tenantId,
              mappingId,
              mapDataTypeToDomain(dataType) as DiscoveryDomain,
            ),
        }
      : {}),
  };
}

/**
 * Get count of items from the ledger (source)
 */
async function getSourceCountFromLedger(
  reader: LedgerVerificationReader,
  tenantId: TenantId,
  mappingId: MappingId,
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks'
): Promise<number> {
  const domain = mapDataTypeToDomain(dataType) as DiscoveryDomain;
  return reader.countItems(tenantId, mappingId, domain);
}

/**
 * Get count of items from the target via reindexer
 */
async function getTargetCountFromReindexer(
  targetReindexer: TargetReindexer | undefined,
  reader: LedgerVerificationReader,
  tenantId: TenantId,
  mappingId: MappingId,
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks'
): Promise<number> {
  if (!targetReindexer) {
    // Never fall back to the ledger count. That returned the SOURCE figure as
    // the target figure, so a domain nobody could read reported perfect parity.
    // `canVerifyTarget` short-circuits this case into a NOT_VERIFIABLE result
    // before we get here, so reaching it means the deps were built by hand and
    // wrongly.
    throw new Error(`No target reindexer for ${dataType}: the target count cannot be measured.`);
  }

  const recorded = await recordedKeys(reader, tenantId, mappingId, dataType);

  // Count only entries that exist in the ledger for this domain
  let count = 0;
  for await (const { rows } of entriesWithTheirRows(targetReindexer, recorded)) {
    count += rows.filter((row) => recorded.hashes.has(row)).length;
  }
  
  return count;
}

/**
 * Get sample items from the ledger for checksum verification
 */
async function getSourceSamplesFromLedger(
  reader: LedgerVerificationReader,
  tenantId: TenantId,
  mappingId: MappingId,
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks',
  count: number
): Promise<Array<{ id: string; naturalKeyHash: string; content: Uint8Array | string }>> {
  const domain = mapDataTypeToDomain(dataType) as DiscoveryDomain;
  const samples = await reader.getSamples(tenantId, mappingId, domain, count);
  
  return samples.map((s) => ({
    id: s.id,
    naturalKeyHash: s.naturalKeyHash,
    content: s.contentHash ?? '',
  }));
}

/**
 * Get sample items from the target
 */
async function getTargetSamplesFromReindexer(
  targetReindexer: TargetReindexer | undefined,
  reader: LedgerVerificationReader,
  tenantId: TenantId,
  mappingId: MappingId,
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks',
  count: number,
  naturalKeyHashes?: ReadonlyArray<string>,
  /** Asked before each sample is downloaded (workplan 0139 T7). */
  accessEnded?: AccessEndedNow,
): Promise<Array<{ id: string; naturalKeyHash: string; content: Uint8Array | string }>> {
  if (!targetReindexer) {
    // Returning the ledger's own samples as "target samples" compared the source
    // against itself — a guaranteed 100% checksum match, measured on nothing.
    throw new Error(`No target reindexer for ${dataType}: target samples cannot be read.`);
  }

  // Collect ALL entries from the reindexer
  const allEntries: Array<{
    id: string;
    naturalKeyHash: string;
    content: Uint8Array | string;
    entry: TargetEntry;
  }> = [];

  const recorded = await recordedKeys(reader, tenantId, mappingId, dataType);
  for await (const { entry, rows } of entriesWithTheirRows(targetReindexer, recorded)) {
    for (const naturalKeyHash of rows) {
      allEntries.push({ id: entry.targetId, naturalKeyHash, content: entry.contentHash ?? '', entry });
    }
  }

  // Sort by naturalKeyHash for deterministic sampling (to match ledger ordering)
  allEntries.sort((a, b) => a.naturalKeyHash.localeCompare(b.naturalKeyHash));

  // Prefer the items the CALLER asked for. Slicing the target's own first
  // `count` only lines up with the source slice when the two sets are equal,
  // and they are not: the target also holds whatever was already on the
  // destination account. Every such extra that sorted into the first `count`
  // pushed a real sample out, and the pushed-out item then read as absent —
  // scored as a content mismatch, ERROR severity, cutover blocked, on a
  // migration whose `missingOnTarget` was 0.
  const wanted = naturalKeyHashes && naturalKeyHashes.length > 0 ? new Set(naturalKeyHashes) : undefined;
  const sampled = wanted
    ? allEntries.filter((e) => wanted.has(e.naturalKeyHash))
    : allEntries.slice(0, count);

  // Fetch a real content hash for the sampled items only — this is the whole
  // point of SAMPLING: the enumeration stays metadata-only, and just these few
  // items are read in full so the checksum leg has something to compare.
  //
  // Without it every sample carried '' and was counted as `checksumUnavailable`,
  // so §20's "checksum sampling" never actually ran. A reindexer that cannot
  // produce a comparable hash omits `contentHashFor`, and those samples stay
  // honestly unavailable rather than being scored as mismatches.
  //
  // CORRECTED 2026-08-05: this used to name CalDAV/CardDAV as the reindexers
  // that omit it, "where the server re-serializes what it stored". That WAS
  // true and was reversed — leaving it out stopped §20's content leg running
  // for two of four domains, so both DAV writers implement it now against a
  // canonical fingerprint (`dav-canonical.ts`) rather than the returned bytes.
  //
  // The accurate present-day example is `JmapContactTarget` (0031 T2). A
  // stored JMAP `ContactCard` carries no blobId and no handle back to vCard
  // bytes, so there is nothing to fetch and fingerprint comparably with the
  // source — the omission is deliberate and documented in that file, and it is
  // why contacts migrated over JMAP get counts and presence but no checksum
  // leg. `verification.ts` raises CHECKSUM_UNAVAILABLE_* for exactly this, so
  // the operator is told rather than left to infer it from a green gate.
  //
  // EACH DOWNLOAD IS A READ OF THE ACCOUNT, and asked about on its own
  // (workplan 0139 T7). Each target fetches a sample with requests of its own
  // (JMAP `Email/get` and the blob, IMAP a FETCH of the message, DAV a GET),
  // and the gate allows up to `maxSampleSize` of them, so the one question
  // `runVerification` asks before this listing let a thousand reads begin
  // after a close (the review of 2026-09-29). Asked before each one instead:
  // the download in flight when the close lands finishes, and the next is the
  // close's refusal.
  if (targetReindexer.contentHashFor) {
    for (const sample of sampled) {
      if (isNonEmpty(sample.content)) continue; // the listing already had one
      await refuseOnceAccessEnded(accessEnded);
      const hash = await targetReindexer.contentHashFor(sample.entry);
      if (hash) sample.content = hash;
    }
  }

  return sampled.map(({ id, naturalKeyHash, content }) => ({ id, naturalKeyHash, content }));
}

/** Is there anything here to compare? Mirrors verification.ts's own check. */
function isNonEmpty(content: Uint8Array | string): boolean {
  return typeof content === 'string' ? content.length > 0 : content.byteLength > 0;
}

/**
 * Find items that exist in the ledger but are missing on the target
 */
async function findMissingOnTarget(
  reader: LedgerVerificationReader,
  tenantId: TenantId,
  mappingId: MappingId,
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks',
  targetReindexer?: TargetReindexer
): Promise<Array<{ id: string; sourceRef: string }>> {
  // "Cannot read the target" is not the same as "the target is empty". Reporting
  // every ledger row as missing produced a FAIL that looked like catastrophic
  // data loss; the domain is simply unverifiable, which runVerification reports
  // as NOT_VERIFIABLE before reaching here.
  if (!targetReindexer) {
    throw new Error(`No target reindexer for ${dataType}: missing items cannot be determined.`);
  }

  const recorded = await recordedKeys(reader, tenantId, mappingId, dataType);

  // Get all natural keys from the target
  const targetKeys = new Set<string>();
  for await (const { rows } of entriesWithTheirRows(targetReindexer, recorded)) {
    for (const row of rows) targetKeys.add(row);
  }
  
  // Find ledger items that are missing on target
  const missing: Array<{ id: string; sourceRef: string }> = [];
  for (const hash of recorded.hashes) {
    if (!targetKeys.has(hash)) {
      missing.push({ id: hash, sourceRef: hash });
    }
  }
  
  return missing;
}

/**
 * Find items that exist on the target but not in the ledger
 */
async function findExtraOnTarget(
  reader: LedgerVerificationReader,
  tenantId: TenantId,
  mappingId: MappingId,
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks',
  targetReindexer?: TargetReindexer
): Promise<Array<{ id: string; targetRef: string }>> {
  if (!targetReindexer) {
    throw new Error(`No target reindexer for ${dataType}: extra items cannot be determined.`);
  }

  const recorded = await recordedKeys(reader, tenantId, mappingId, dataType);

  // If ledger has no entries for this domain, there should be no extra items
  // (the target should also have no entries for this domain)
  if (recorded.hashes.size === 0) {
    return [];
  }
  
  // Get all natural keys from the target and find extras
  const extra: Array<{ id: string; targetRef: string }> = [];
  for await (const { entry, rows } of entriesWithTheirRows(targetReindexer, recorded)) {
    if (!rows.some((row) => recorded.hashes.has(row))) {
      extra.push({ id: entry.targetId, targetRef: entry.naturalKey });
    }
  }
  
  return extra;
}

/**
 * Get total bytes from the ledger
 */
async function getTotalBytesFromLedger(
  reader: LedgerVerificationReader,
  tenantId: TenantId,
  mappingId: MappingId,
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks'
): Promise<number> {
  const domain = mapDataTypeToDomain(dataType) as DiscoveryDomain;
  return reader.totalSizeBytes(tenantId, mappingId, domain);
}

/**
 * Sum the target's own reported sizes for the items this mapping copied.
 *
 * Returns null unless EVERY matched entry carries a size. A partial sum reads
 * as a shortfall against the source total — i.e. as data loss — which is
 * exactly the kind of confidently-wrong number this field was made null to
 * avoid in the first place.
 */
async function getTotalBytesFromReindexer(
  targetReindexer: TargetReindexer | undefined,
  reader: LedgerVerificationReader,
  tenantId: TenantId,
  mappingId: MappingId,
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks',
): Promise<number | null> {
  if (!targetReindexer) return null;

  const recorded = await recordedKeys(reader, tenantId, mappingId, dataType);

  let total = 0;
  let measured = 0;
  let matched = 0;
  for await (const { entry, rows } of entriesWithTheirRows(targetReindexer, recorded)) {
    for (const row of rows) {
      if (!recorded.hashes.has(row)) continue;
      matched++;
      if (typeof entry.sizeBytes === 'number') {
        total += entry.sizeBytes;
        measured++;
      }
    }
  }

  if (matched === 0) return 0;
  return measured === matched ? total : null;
}

/*
 * A note on where target bytes come from.
 *
 * There used to be a getTotalBytesFromTarget() here that returned
 * getTotalBytesFromLedger(...) — the SOURCE total — so every verification
 * report showed source and target bytes as equal. That reads as "byte-level
 * parity verified" when nothing on the target was ever measured, exactly the
 * fabricated evidence the gate exists to prevent (hard rule 9).
 *
 * getTotalBytesFromReindexer above measures it for real, from the size each
 * target reports in its own listing (JMAP `size`, IMAP RFC822.SIZE, DAV
 * getcontentlength). It returns null unless every matched item carried one,
 * because a partial sum would look like a shortfall — i.e. like data loss —
 * rather than like a gap in measurement.
 */

/**
 * Hash a natural key the way the ledger stored it.
 *
 * The ledger's `item.natural_key_hash` is a sha256 of a domain-prefixed key
 * (`mid:` / `cal:` / `card:` / `file:`) — see @openmig/shared's hash.ts, which is
 * what the sync path writes. The target reindexers, by contrast, yield the RAW
 * key in `TargetEntry.naturalKey` (a Message-ID, a UID, a path).
 *
 * Comparing those two directly — which this file used to do — means comparing a
 * 64-char hex digest against a Message-ID. The sets can never intersect, so every
 * ledger row came back "missing on target", every target entry came back "extra",
 * and the mandatory pre-cutover gate would FAIL on first real use. Anything that
 * compares a target key against a ledger hash must go through here first.
 */
function hashTargetNaturalKey(
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks',
  rawKey: string,
): string {
  switch (dataType) {
    case 'mail':
      return naturalKeyHash(rawKey);
    case 'calendar':
      return calendarNaturalKeyHash(rawKey);
    case 'contacts':
      return contactNaturalKeyHash(rawKey);
    case 'files':
      return fileNaturalKeyHash(rawKey);
    case 'tasks':
      // NOT `calendarNaturalKeyHash`, and that is the whole point of the
      // separate function: a VTODO and a VEVENT can legitimately share a UID,
      // and hashing both under `cal:` would make them collide on one ledger
      // row — the second one adopted as already-migrated and never copied
      // (workplan 0113).
      return taskNaturalKeyHash(rawKey);
  }
}

/**
 * What the ledger holds of a data type, and under which of its hashes something that the
 * target lists is there.
 *
 * ONE NAME, TWO SPELLINGS (0058 T14, 2026-12-31). An `é` is one sign, or an `e` with an
 * accent after it, and a Mac writes the second in the name of a file. Google Drive and
 * Dropbox hand it over as it is. A Nextcloud keeps every name in the first way, and lists
 * it so. The file was there with the right bytes, under what is the same name to anybody
 * who reads it, and the check called it missing, and one too many. So a name that is not
 * in the ledger as it is listed is looked for by its other spelling. Of two files whose
 * names differ in that alone the account can hold one, and the other is still missing.
 *
 * And then by the id the copy has there (0058 T19). To Cirrux Drive *Photos* is the folder
 * *photos* that the account had, and the files we put in it are listed under that name.
 */
async function recordedKeys(
  reader: LedgerVerificationReader,
  tenantId: TenantId,
  mappingId: MappingId,
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks',
): Promise<Recorded> {
  const domain = mapDataTypeToDomain(dataType) as DiscoveryDomain;
  const hashes = new Set(await reader.getAllNaturalKeyHashes(tenantId, mappingId, domain));
  // A Message-ID and a UID are no names: the bytes are the key.
  const names = dataType === 'files' ? ((await reader.namesOutsideAscii?.(tenantId, mappingId, domain)) ?? []) : [];
  const bySpelling = new Map(names.map(({ naturalKey, naturalKeyHash }) => [naturalKey.normalize('NFC'), naturalKeyHash]));
  let byPlace: Promise<ReadonlyMap<string, string>> | undefined;
  const readPlaces = async (): Promise<ReadonlyMap<string, string>> => {
    const copies = dataType === 'files' ? ((await reader.whereCopiesStand?.(tenantId, mappingId, domain)) ?? []) : [];
    return new Map(copies.map(({ targetId, naturalKeyHash }) => [onePlace(targetId), naturalKeyHash]));
  };
  const copiesOf = new Map<string, CopyOfSeveral[]>();
  for (const copy of (await reader.copiesInSeveralFolders?.(tenantId, mappingId, domain)) ?? []) {
    copiesOf.set(copy.itemKeyHash, [...(copiesOf.get(copy.itemKeyHash) ?? []), copy]);
  }
  return {
    hashes,
    copiesOf,
    hashOf: async ({ naturalKey: listed, targetId }) => {
      const asListed = hashTargetNaturalKey(dataType, listed);
      if (hashes.has(asListed)) return asListed;
      return bySpelling.get(listed.normalize('NFC')) ?? (await (byPlace ??= readPlaces())).get(onePlace(targetId)) ?? asListed;
    },
  };
}

type CopyOfSeveral = Awaited<ReturnType<NonNullable<LedgerVerificationReader['copiesInSeveralFolders']>>>[number];

interface Recorded {
  readonly hashes: ReadonlySet<string>;
  readonly hashOf: (listed: Pick<TargetEntry, 'naturalKey' | 'targetId'>) => Promise<string>;
  /** The copies of an item that has one in more than one folder, by the key the target lists it by. */
  readonly copiesOf: ReadonlyMap<string, ReadonlyArray<CopyOfSeveral>>;
}

/**
 * What the target holds, each entry with the recorded rows it is the copy of.
 *
 * ONE KEY, AND A COPY IN TWO FOLDERS (0092 T13, 2026-12-31). A mail to oneself is in *Inbox* and in
 * *Sent*. The target lists it twice under one Message-ID, and the ledger has a row for each copy.
 * Matched by the key alone the second was missing for good. So each entry is the copy it was recorded
 * as, by its id, and what no id tells apart goes to the copies that are left, one each. A server that
 * keeps each message once lists it once, and there one entry is both.
 */
async function* entriesWithTheirRows(
  targetReindexer: TargetReindexer,
  recorded: Recorded,
): AsyncIterable<{ readonly entry: TargetEntry; readonly rows: ReadonlyArray<string> }> {
  const ofSeveral = new Map<string, TargetEntry[]>();
  for await (const entry of targetReindexer.listEntries()) {
    const key = await recorded.hashOf(entry);
    if (!recorded.copiesOf.has(key)) yield { entry, rows: [key] };
    else ofSeveral.set(key, [...(ofSeveral.get(key) ?? []), entry]);
  }
  for (const [key, entries] of ofSeveral) {
    const left = new Set(recorded.copiesOf.get(key));
    const notById: TargetEntry[] = [];
    for (const entry of entries) {
      const itsOwn = [...left].filter(
        ({ targetId, targetCollection }) =>
          targetId !== '' && targetId === entry.targetId && (targetCollection ?? entry.mailboxId) === entry.mailboxId,
      );
      if (itsOwn.length === 0) {
        notById.push(entry);
        continue;
      }
      for (const copy of itsOwn) left.delete(copy);
      yield { entry, rows: itsOwn.map((copy) => copy.naturalKeyHash) };
    }
    for (const entry of notById) {
      const [copy] = left;
      if (copy) left.delete(copy);
      yield { entry, rows: [copy?.naturalKeyHash ?? key] };
    }
  }
}

/**
 * Map data type to domain string used in the ledger
 */
function mapDataTypeToDomain(
  dataType: 'mail' | 'calendar' | 'contacts' | 'files' | 'tasks'
): string {
  switch (dataType) {
    case 'mail':
      return 'email';
    case 'calendar':
      return 'calendar';
    case 'contacts':
      return 'contact';
    case 'files':
      return 'file';
    case 'tasks':
      return 'task';
    default:
      throw new Error(`Unknown data type: ${dataType}`);
  }
}
