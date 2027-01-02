// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN ITEM THAT LIES IN TWO FOLDERS (0092 T13 and T14, 2026-12-31).
 *
 * A mail server keeps a message once for every folder it lies in. One somebody sent to
 * themselves lies in *Inbox* and in *Sent*, with one Message-ID, and the ledger has one row
 * per Message-ID. So the first folder got the copy, and the second was put on record as if
 * the message had moved there. Nobody had moved it. What had been found was never reached by
 * what had been copied, and the new account's *Sent* lacked every mail to oneself.
 *
 * Now a further folder gets a copy of its own, with a row of its own (`LedgerRecord.placeOf`).
 * And so does a further calendar: somebody who sets an appointment in the team's calendar and
 * invites themselves has it in their own as well, with one UID.
 *
 * WHAT A SIGHTING IN ANOTHER FOLDER MEANS is told by the folders the ledger knows. Each of
 * them still holds the item: then this is one more place. One of them does not: then that one
 * moved here, and nothing is written, as for any move. Which it is can be known only once
 * those folders were read (`whichOneMoved`).
 */
import { isOnTarget, type Ledger, type LedgerRecord } from '@openmig/shared';

/** Whether a row was made in another folder than this one. A row that names none says nothing. */
export function liesElsewhere(row: Pick<LedgerRecord, 'collection'>, collection: string): boolean {
  return row.collection !== undefined && row.collection !== '' && row.collection !== collection;
}

/**
 * Whether the target holds a copy for this row. A row whose copy could not be written over the last
 * time says `failed`, and its copy is there all the same, under the id it has.
 */
export function hasACopy(row: Pick<LedgerRecord, 'status' | 'targetId'>): boolean {
  return isOnTarget(row.status) || (row.status === 'failed' && row.targetId !== '');
}

/**
 * Which of an item's rows moved to `here`, when one did. `row` is absent when the item is still
 * where each of its rows has it: then `here` is one more place. `sure` is false while a folder that
 * would settle it has not been read, and `row` is then the first one it depends on.
 *
 * `isIn` answers for the folder a row was copied from (`home`) and for the one it was told to have
 * moved to since (`later`, asked of such a row alone), and undefined where the pass cannot tell. A move
 * told before of a row to `here` itself is told again, unless its first folder has the item after all.
 */
export function whichOneMoved(
  rows: ReadonlyArray<LedgerRecord>,
  here: string,
  isIn: { readonly home: (row: LedgerRecord) => boolean | undefined; readonly later: (row: LedgerRecord) => boolean | undefined },
): { readonly row?: LedgerRecord; readonly sure: boolean } {
  let open: LedgerRecord | undefined;
  for (const row of rows) {
    const home = isIn.home(row);
    if (home === true) continue;
    const since = row.movedToCollection;
    const later = since === undefined || since === here ? false : isIn.later(row);
    if (later === true) continue;
    if (home === false && later === false) return { row, sure: true };
    open ??= row;
  }
  return open ? { row: open, sure: false } : { sure: true };
}

/**
 * Where an item is that left its collection after the switch, until somebody sees it again (0092 T23), or
 * the old account decides again and its owner is asked (T25). No collection has such a name.
 */
export const LEFT_ITS_PLACE = '\u0001left\u0001';

/** The data types whose items get a copy in each place. Of any other nobody is asked. */
const IN_SEVERAL: ReadonlySet<string> = new Set(['email', 'calendar', 'task', 'contact']);

/** How many items are asked about at once: a bin can hold more than a statement can name. */
const ASKED_AT_ONCE = 1_000;

/** The copies of these items in their further folders that are on the target, by the item's key. */
export async function furtherCopies(
  ledger: Pick<Ledger, 'placesOf'>,
  of: Pick<LedgerRecord, 'tenantId' | 'mappingId' | 'itemType'>,
  itemKeys: ReadonlyArray<string>,
): Promise<ReadonlyMap<string, ReadonlyArray<LedgerRecord>>> {
  const byItem = new Map<string, LedgerRecord[]>();
  if (!IN_SEVERAL.has(of.itemType) || !ledger.placesOf) return byItem;
  for (let from = 0; from < itemKeys.length; from += ASKED_AT_ONCE) {
    const asked = itemKeys.slice(from, from + ASKED_AT_ONCE);
    for (const row of await ledger.placesOf(of.tenantId, of.mappingId, of.itemType, asked)) {
      if (row.placeOf === undefined || !hasACopy(row)) continue;
      byItem.set(row.placeOf, [...(byItem.get(row.placeOf) ?? []), row]);
    }
  }
  return byItem;
}

/**
 * Whether this row's copy is another folder's copy too. A mail server that keeps each message
 * once shows it in both folders (RFC 8621 lets it), and taking it out for the one would take it
 * from the other. An IMAP UID counts inside its mailbox only, so the mailbox is compared with it.
 */
export async function copyIsAnothersToo(ledger: Pick<Ledger, 'placesOf' | 'find'>, row: LedgerRecord): Promise<boolean> {
  return (await othersWithThisCopy(ledger, row)).length > 0;
}

/** The other rows of this item that have this very copy. */
export async function othersWithThisCopy(ledger: Pick<Ledger, 'placesOf' | 'find'>, row: LedgerRecord): Promise<LedgerRecord[]> {
  if (!IN_SEVERAL.has(row.itemType)) return [];
  const itemKey = row.placeOf ?? row.naturalKeyHash;
  const others = [...((await furtherCopies(ledger, row, [itemKey])).get(itemKey) ?? [])];
  if (row.placeOf !== undefined) {
    const first = await ledger.find(row.tenantId, row.mappingId, row.itemType, itemKey);
    if (first && hasACopy(first)) others.push(first);
  }
  return others.filter(
    (other) =>
      other.naturalKeyHash !== row.naturalKeyHash &&
      other.targetId !== '' &&
      other.targetId === row.targetId &&
      other.targetCollection === row.targetCollection,
  );
}
