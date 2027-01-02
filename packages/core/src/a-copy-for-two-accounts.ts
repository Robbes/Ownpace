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
 * Whether this row's copy is another old account's as well, which still has the item. A migration that is past
 * its switch counts too: what it brought is in use there.
 *
 * An IMAP UID counts inside its folder only, and a row from before that folder was written down has none.
 * Mail is therefore looked for by the item itself, and a folder that nobody wrote down is taken to be the same.
 * The id of anything else counts in the whole account. Over JMAP a contact is one card, also where the two old
 * accounts have it in address books of different names, and a removal takes the whole card (2027-01-01).
 */
export async function copyIsAnotherMigrationsToo(
  ledger: Pick<Ledger, 'copiesOfOtherMigrations'>,
  row: LedgerRecord,
  /**
   * For starting over (workplan 0190). There it is no matter what the other one's old account has: this migration takes back what it
   * brought, and the other one counts on its own. So any other migration with this copy keeps it, one of the same old account too.
   */
  { whoeverHasIt = false }: { readonly whoeverHasIt?: boolean } = {},
): Promise<boolean> {
  if (!ledger.copiesOfOtherMigrations || !hasACopy(row)) return false;
  const isMail = row.itemType === 'email';
  const ask = (how: { readonly orKeys?: ReadonlyArray<string>; readonly targetId?: string }) =>
    ledger.copiesOfOtherMigrations!(row.tenantId, row.mappingId, row.itemType, { itemKey: row.placeOf ?? row.naturalKeyHash, ...(whoeverHasIt ? { sameOldAccountToo: true as const } : {}), ...how });
  // A file's id can be its path, and each migration writes that as its own old account does. A server that keeps an accent in one way has one
  // file under both, and the books are asked for an id to the letter (2027-01-02). So they are asked for each way to write it.
  const ids = [...new Set([row.targetId, row.targetId.normalize('NFC'), row.targetId.normalize('NFD')])];
  const others = isMail ? await ask({ orKeys: keysThere(row) }) : (await Promise.all(ids.map((targetId) => ask({ targetId })))).flat();
  return others.some(
    (other) =>
      hasACopy(other) &&
      onePlace(other.targetId) === onePlace(row.targetId) &&
      (!isMail || (other.targetCollection ?? row.targetCollection) === (row.targetCollection ?? other.targetCollection)) &&
      (whoeverHasIt || !goneThereToo(other)),
  );
}
