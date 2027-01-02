// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO OLD ACCOUNTS IN ONE NEW ONE (0092 T24, 2026-12-31). Some mails lie in both: they were sent to both
 * addresses, or the one account forwards to the other by itself. So does an appointment that both were
 * invited to. The first migration copies it, and the second finds it there and makes none (`adopted`):
 * there is one copy for both.
 *
 * Thrown away in the first old account it was offered for removal, and the press took the copy that the
 * second one counts on. That account still had the mail, and the new one had it no more.
 */

import { letterKeyHash, naturalKeyHash, type Ledger, type LedgerRecord } from '@openmig/shared';
import { hasACopy } from './further-places.ts';
import { onePlace } from './two-names-in-one.ts';

/** Whether an old account has said that the item is gone there, and nobody chose to keep its copy. */
const goneThereToo = (row: LedgerRecord): boolean =>
  (row.deletionReportedAt !== undefined || row.deletionTrashedAt !== undefined) && row.deletionAcknowledgedAt === undefined;

/**
 * The keys that an email can have in the books of another migration. Of several with one Message-ID each of them calls the one that
 * it met first by that id alone, and the others by their date as well (0092 T17).
 */
export const keysThere = ({ naturalKey, sentAt }: LedgerRecord): string[] =>
  naturalKey === undefined ? [] : [naturalKeyHash(naturalKey), ...(sentAt === undefined ? [] : [letterKeyHash(naturalKey, sentAt)])];

/**
 * WHAT KIND OF ID A COPY HAS (2027-01-02). Two migrations can reach one new account over two protocols, and the same copy has another id in each: IMAP
 * numbers a letter within its folder (`idsWithinMailbox`), JMAP gives it a name that counts in the whole account, and DAV says where it stands.
 */
const kindOfId = ({ itemType, targetId, targetVersion, targetCollection, naturalKey }: LedgerRecord): 'a number' | 'an address' | 'a name' =>
  itemType === 'email'
    ? targetVersion !== undefined || targetCollection !== undefined || /^\d+$/.test(targetId)
      ? 'a number'
      : 'a name'
    : /[^\w-]/.test(targetId) || targetId === naturalKey
      ? 'an address'
      : 'a name';

/** The keys that another migration can have this item under. */
const keysOf = (row: LedgerRecord): string[] => [row.placeOf ?? row.naturalKeyHash, ...(row.itemType === 'email' ? keysThere(row) : [])];
/**
 * The ids that another one can have this copy under. A file's can be its path, and each migration writes that as its own old account does. A server that
 * keeps an accent in one way has one file under both, and the books are asked for an id to the letter (2027-01-02). So they are asked for
 * each way to write it. None for a letter with a number: many letters have that one, each in a folder of its own.
 */
const idsOf = (row: LedgerRecord): string[] =>
  row.targetId === '' || kindOfId(row) === 'a number' ? [] : [row.targetId, row.targetId.normalize('NFC'), row.targetId.normalize('NFD')];

const unique = (all: readonly string[]): string[] => [...new Set(all)];

/** The rows that other migrations have of these items, and of these copies. All of one kind of data. */
async function rowsOfOthers(
  ledger: Pick<Ledger, 'copiesOfOtherMigrations'>,
  rows: readonly [LedgerRecord, ...LedgerRecord[]],
  { whoeverHasIt, ids = rows.flatMap(idsOf) }: { readonly whoeverHasIt: boolean; readonly ids?: readonly string[] },
): Promise<ReadonlyArray<LedgerRecord>> {
  const [{ tenantId, mappingId, itemType }] = rows;
  const [itemKey, ...orKeys] = unique(rows.flatMap(keysOf));
  return ledger.copiesOfOtherMigrations!(tenantId, mappingId, itemType, {
    itemKey: itemKey!,
    orKeys,
    ...(ids.length > 0 ? { targetId: unique(ids) } : {}),
    ...(whoeverHasIt ? { sameOldAccountToo: true as const } : {}),
  });
}

/**
 * Whether one of these rows is of this very copy.
 *
 * An IMAP UID counts inside its folder only, and a row from before that folder was written down has none.
 * Mail with such a number is therefore looked for by the item itself, and a folder that nobody wrote down is taken to be the same.
 * The id of anything else counts in the whole account. Over JMAP a contact is one card, also where the two old
 * accounts have it in address books of different names, and a removal takes the whole card (2027-01-01).
 *
 * OF ONE ITEM WITH TWO KINDS OF ID nobody can say whether that is one copy or two. So it is taken for one: the other migration found ours there, over its own
 * protocol, and counts on it. It was taken for two, and the letter that both counted on went.
 */
function isOneOfThese(row: LedgerRecord, others: ReadonlyArray<LedgerRecord>, whoeverHasIt: boolean): boolean {
  const keys = new Set(keysOf(row));
  return others.some((other) => {
    if (!hasACopy(other) || (!whoeverHasIt && goneThereToo(other))) return false;
    const isThisItem = keys.has(other.naturalKeyHash) || keys.has(other.placeOf ?? '');
    if (kindOfId(other) !== kindOfId(row)) return isThisItem;
    if (onePlace(other.targetId) !== onePlace(row.targetId)) return false;
    return row.itemType !== 'email' || kindOfId(row) === 'a name' || (isThisItem && (other.targetCollection ?? row.targetCollection) === (row.targetCollection ?? other.targetCollection));
  });
}

/**
 * Whether this row's copy is another old account's as well, which still has the item. A migration that is past
 * its switch counts too: what it brought is in use there.
 */
export async function copyIsAnotherMigrationsToo(
  ledger: Pick<Ledger, 'copiesOfOtherMigrations'>,
  row: LedgerRecord,
  /**
   * For starting over (workplan 0190). There it is no matter what the other one's old account has: this migration takes back what it
   * brought, and the other one counts on its own. So any other migration with this copy keeps it, one of the same old account too.
   *
   * `byItsKeyAlone`: where the ids were asked for before, of many at once (`copiesThatOthersCountOn`). By its key a row is found at once.
   */
  { whoeverHasIt = false, byItsKeyAlone = false }: { readonly whoeverHasIt?: boolean; readonly byItsKeyAlone?: boolean } = {},
): Promise<boolean> {
  if (!ledger.copiesOfOtherMigrations || !hasACopy(row)) return false;
  return isOneOfThese(row, await rowsOfOthers(ledger, [row], { whoeverHasIt, ...(byItsKeyAlone ? { ids: [] } : {}) }), whoeverHasIt);
}

/**
 * THE SAME OF MANY COPIES AT ONCE, for starting over, which asks it of each that a migration has. To find an id every row of the other migration is read: no index
 * can have it, for row security keeps a part of a `jsonb` out of one. At a hundred thousand rows that was a tenth of a second for each copy, and now it
 * is for each page of them. Right before one goes it is asked about by its key once more.
 */
export async function copiesThatOthersCountOn(ledger: Pick<Ledger, 'copiesOfOtherMigrations'>, rows: ReadonlyArray<LedgerRecord>): Promise<(row: LedgerRecord) => boolean> {
  const [first, ...more] = rows.filter(hasACopy);
  if (!ledger.copiesOfOtherMigrations || first === undefined) return () => false;
  const byKey = new Map<string, LedgerRecord[]>();
  const byPlace = new Map<string, LedgerRecord[]>();
  const keep = (to: Map<string, LedgerRecord[]>, key: string, other: LedgerRecord) => void to.set(key, [...(to.get(key) ?? []), other]);
  for (const other of await rowsOfOthers(ledger, [first, ...more], { whoeverHasIt: true })) {
    for (const key of unique([other.naturalKeyHash, other.placeOf ?? other.naturalKeyHash])) keep(byKey, key, other);
    keep(byPlace, onePlace(other.targetId), other);
  }
  return (row) => isOneOfThese(row, [...keysOf(row).flatMap((key) => byKey.get(key) ?? []), ...(byPlace.get(onePlace(row.targetId)) ?? [])], true);
}
