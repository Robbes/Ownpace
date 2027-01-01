// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE COPY IS IT (0117 T2, 2026-12-31).
 *
 * The new account lists what it holds, each thing by a name or a number of its own. Which of our rows is it
 * the copy of? Two ask: the check before the switch (`verification-implementations.ts`), and the confirmed
 * list, which somebody reads before they delete the originals (`confirmation-reader.ts`). Until this day each
 * had an answer of its own. The check learned of a second folder, of another spelling and of a name that is
 * the same one there. The confirmed list learned of none of them, and said of each such copy that it was
 * missing. So there is one answer now, and both use it.
 */

import {
  calendarNaturalKeyHash,
  contactNaturalKeyHash,
  fileNaturalKeyHash,
  letterKeyHash,
  naturalKeyHash,
  taskNaturalKeyHash,
  type CopyOfTwoAccounts,
  type DiscoveryDomain,
  type EmailUnderOneId,
  type LedgerVerificationReader,
  type MappingId,
  type TargetEntry,
  type TargetReindexer,
  type TenantId,
} from '@openmig/shared';
import { onePlace } from './two-names-in-one.ts';

/**
 * How each data type turns a target's natural key into the ledger's key.
 *
 * The ledger's `item.natural_key_hash` is a sha256 of a domain-prefixed key (`mid:` / `cal:` / `card:` /
 * `file:` / `task:`; `hash.ts` in `@openmig/shared`), which is what the sync path writes. The target
 * reindexers yield the RAW key in `TargetEntry.naturalKey` (a Message-ID, a UID, a path). Comparing those two
 * directly, as the check once did, means comparing a digest against a Message-ID: every row came back missing,
 * and every entry one too many. Anything that compares a target key against a ledger hash goes through here.
 *
 * A TOTAL `Record`, so a sixth data type is a compile error here rather than one whose every item silently
 * fails to match and reads as missing. There is no single hashing function: mail normalises a Message-ID,
 * files take a path, the DAV data types take a UID. And a task is not hashed as an event is, though both have
 * a UID: they can share one, and would collide on one ledger row (workplan 0113).
 */
const KEY_OF: Readonly<Record<DiscoveryDomain, (naturalKey: string) => string>> = {
  email: naturalKeyHash,
  file: fileNaturalKeyHash,
  calendar: calendarNaturalKeyHash,
  contact: contactNaturalKeyHash,
  task: taskNaturalKeyHash,
};

/** What is asked of the ledger to know whose copy a listed thing is. */
export type LedgerOfCopies = Pick<
  LedgerVerificationReader,
  'getAllNaturalKeyHashes' | 'namesOutsideAscii' | 'whereCopiesStand' | 'copiesInSeveralFolders' | 'copiesOfTwoAccounts' | 'emailsUnderOneId'
>;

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
 * And before that by the id the copy has there (0058 T19). To Cirrux Drive *Photos* is the folder
 * *photos* that the account had, and the files we put in it are listed under that name. It goes before the
 * name also where that name is on record by itself: of *photos* and *Photos* beside each other one could not
 * be copied, and what is listed there is the other one's. After the switch a copy stays where it is when its
 * file gets another name (0058 T22), so there the name may be of a file whose copy is somewhere else: *report*
 * became *report-old*, and then *report-new* became *report*. Until 0092 T28 the one was called missing. Only
 * where the copy of that very name stands here, it is that one: two names can have one copy.
 *
 * SEVERAL EMAILS WITH ONE MESSAGE-ID (0092 T17, 2027-01-01), as a scanner makes them. The target lists each of them by that id, and
 * the ledger has a key for each. So it is the one whose copy has this id there, and where no copy has it, the one that was
 * sent when this one was. One that is neither is no copy of ours, whatever its Message-ID.
 */
export async function recordedCopies(
  reader: LedgerOfCopies,
  tenantId: TenantId,
  mappingId: MappingId,
  domain: DiscoveryDomain,
): Promise<RecordedCopies> {
  const hashes = new Set(await reader.getAllNaturalKeyHashes(tenantId, mappingId, domain));
  // A Message-ID and a UID are no names: the bytes are the key.
  const names = domain === 'file' ? ((await reader.namesOutsideAscii?.(tenantId, mappingId, domain)) ?? []) : [];
  const bySpelling = new Map(names.map(({ naturalKey, naturalKeyHash }) => [naturalKey.normalize('NFC'), naturalKeyHash]));
  const copies = domain === 'file' ? ((await reader.whereCopiesStand?.(tenantId, mappingId, domain)) ?? []) : [];
  const byPlace = new Map(copies.map(({ targetId, naturalKeyHash }) => [onePlace(targetId), naturalKeyHash]));
  const placeOf = new Map(copies.map(({ targetId, naturalKeyHash }) => [naturalKeyHash, onePlace(targetId)]));
  const ofTwoAccounts = (await reader.copiesOfTwoAccounts?.(tenantId, mappingId, domain)) ?? [];
  const copiesOf = new Map<string, CopyOfSeveral[]>();
  for (const copy of (await reader.copiesInSeveralFolders?.(tenantId, mappingId, domain)) ?? []) {
    copiesOf.set(copy.itemKeyHash, [...(copiesOf.get(copy.itemKeyHash) ?? []), copy]);
  }
  const underOneId = new Map<string, EmailUnderOneId[]>();
  for (const email of domain === 'email' ? ((await reader.emailsUnderOneId?.(tenantId, mappingId)) ?? []) : []) {
    const key = naturalKeyHash(email.messageId);
    underOneId.set(key, [...(underOneId.get(key) ?? []), email]);
  }
  return {
    hashes,
    ofTwoAccounts: new Map(ofTwoAccounts.map((copy) => [copy.naturalKeyHash, copy])),
    copiesOf,
    hashOf: (entry) => {
      const { naturalKey: listed, targetId } = entry;
      const asListed = KEY_OF[domain](listed);
      const several = underOneId.get(asListed);
      if (several !== undefined) return whichOfThese(several, entry, asListed);
      const here = onePlace(targetId);
      if (placeOf.get(asListed) === here) return asListed;
      const itsCopy = byPlace.get(here);
      if (itsCopy !== undefined || hashes.has(asListed)) return itsCopy ?? asListed;
      return bySpelling.get(listed.normalize('NFC')) ?? asListed;
    },
  };
}

/** Of several emails with one Message-ID, the one that this is the copy of: its key, or the one that it would have had. */
function whichOfThese(several: ReadonlyArray<EmailUnderOneId>, entry: ListedByAKey, asListed: string): string {
  const itsCopy = several.find((email) => isThisCopy(email, entry));
  if (itsCopy !== undefined) return itsCopy.naturalKeyHash;
  // A server can give a copy another id (0092 T39), and somebody can have put one there themselves.
  const { naturalKey, sentAt } = entry;
  if (sentAt === undefined) return asListed;
  return several.find((email) => email.sentAt === sentAt)?.naturalKeyHash ?? letterKeyHash(naturalKey, sentAt);
}

type ListedByAKey = Pick<TargetEntry, 'naturalKey' | 'targetId' | 'mailboxId' | 'sentAt'>;

type CopyOfSeveral = Awaited<ReturnType<NonNullable<LedgerOfCopies['copiesInSeveralFolders']>>>[number];

/** What the ledger has of a data type, as far as it says whose copy a listed thing is. */
export interface RecordedCopies {
  /** Every row that belongs in the new account, one that could not be copied included. */
  readonly hashes: ReadonlySet<string>;
  /** The row a listed thing is the copy of, or the key it would have had. */
  readonly hashOf: (listed: ListedByAKey) => string;
  /** Where the copy of a row stands whose item another old account into this new one has as well. */
  readonly ofTwoAccounts: ReadonlyMap<string, CopyOfTwoAccounts>;
  /** The copies of an item that has one in more than one folder, by the key the target lists it by. */
  readonly copiesOf: ReadonlyMap<string, ReadonlyArray<CopyOfSeveral>>;
}

/** Whether what is listed is this very copy. Where its row does not say in which collection its id holds, it is the one it is listed in. */
const isThisCopy = ({ targetId, targetCollection }: Pick<CopyOfTwoAccounts, 'targetId' | 'targetCollection'>, entry: Pick<TargetEntry, 'targetId' | 'mailboxId'>): boolean =>
  targetId !== '' && targetId === entry.targetId && (targetCollection ?? entry.mailboxId) === entry.mailboxId;

/**
 * What the target holds, each entry with the recorded rows it is the copy of.
 *
 * ONE KEY, AND A COPY IN TWO FOLDERS (0092 T13, 2026-12-31). A mail to oneself is in *Inbox* and in
 * *Sent*. The target lists it twice under one Message-ID, and the ledger has a row for each copy.
 * Matched by the key alone the second was missing for good. So each entry is the copy it was recorded
 * as, by its id, and what no id tells apart goes to the copies that are left, one each. A server that
 * keeps each message once lists it once, and there one entry is both.
 *
 * TWO OLD ACCOUNTS WITH THE SAME ITEM (0092 T41, 2027-01-01). What somebody wrote from their first address to their
 * second is in *Sent* of the one and in *Inbox* of the other, and the new account can have a copy of each. They
 * are not the same to the last byte: the second has the lines of the servers it passed. Matched by the key
 * alone the last one listed was ours, so each was held to the other's bytes, and nobody could switch over. So
 * here too a row's own copy is the one with its id. What has the key and another id is ours only where
 * ours is not listed: a server can give a copy another id (T39). Else it is another account's, or its
 * owner's, and is one that the new account has beside ours.
 */
export async function* entriesWithTheirRows(
  targetReindexer: TargetReindexer,
  recorded: RecordedCopies,
  mailboxId?: string,
): AsyncIterable<{ readonly entry: TargetEntry; readonly rows: ReadonlyArray<string> }> {
  const ofSeveral = new Map<string, TargetEntry[]>();
  const found = new Set<string>();
  const underAnotherId: Array<{ readonly entry: TargetEntry; readonly key: string }> = [];
  for await (const entry of targetReindexer.listEntries(mailboxId)) {
    const key = recorded.hashOf(entry);
    const ours = recorded.ofTwoAccounts.get(key);
    if (recorded.copiesOf.has(key)) ofSeveral.set(key, [...(ofSeveral.get(key) ?? []), entry]);
    else if (ours !== undefined && !isThisCopy(ours, entry)) underAnotherId.push({ entry, key });
    else {
      found.add(key);
      yield { entry, rows: [key] };
    }
  }
  for (const { entry, key } of underAnotherId) {
    yield { entry, rows: found.has(key) ? [] : [key] };
    found.add(key);
  }
  for (const [key, entries] of ofSeveral) {
    const left = new Set(recorded.copiesOf.get(key));
    const ofTwo = [...left].some((copy) => recorded.ofTwoAccounts.has(copy.naturalKeyHash));
    const notById: TargetEntry[] = [];
    for (const entry of entries) {
      const itsOwn = [...left].filter((copy) => isThisCopy(copy, entry));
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
      yield { entry, rows: copy ? [copy.naturalKeyHash] : ofTwo ? [] : [key] };
    }
  }
}
