// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * TWO LETTERS UNDER ONE MESSAGE-ID (0092 T17, 2026-12-31).
 *
 * A Message-ID is meant to be one letter's own, and mostly it is. But a scanner can give every scan
 * the same one, and a letter that came directly and through a list is there twice. The ledger has one
 * row per Message-ID, so of three scans in *Inbox* the first arrived. The others were counted as
 * something the new account had already, and nobody was told.
 *
 * Which letter a row is of is told by the handle the source gave it (`LedgerRecord.sourceRef`, or
 * `movedRef` for one that went here). A letter whose handle is on no row is another one, unless a
 * row's own letter is gone from the folder and this one has its bytes: then it left and came back,
 * or the server numbered the folder again.
 */
import type { LedgerRecord } from '@openmig/shared';

/**
 * How many letters a pass reads once more to see whether each is the one its row was made of. One
 * that left and came back, or was moved, has another handle, and so has a new one under an old id.
 * Past this many the size settles it, where the listing says it: who moves a thousand letters is not
 * to have each of them read again.
 */
export const LETTERS_READ_TO_TELL = 50;

/** The handle a row's letter has in this folder, by the ledger: undefined for one that is not here, or never said. */
export function handleIn(row: LedgerRecord, collection: string): string | undefined {
  if (row.movedToCollection === collection && row.collection !== collection) return row.movedRef;
  return row.collection === collection ? row.sourceRef : undefined;
}

/** Whether a row is of a letter in this folder: copied from it, or known to have gone there. */
export function isIn(row: LedgerRecord, collection: string): boolean {
  return row.collection === collection || handleIn(row, collection) !== undefined;
}

/** The items a listing names under one key, more than once, by that key: each of them once, by its handle. */
export function severalUnderOneKey<Item>(
  items: ReadonlyArray<Item>,
  keyOf: (item: Item) => string | undefined,
  handleOf: (item: Item) => string | undefined,
): ReadonlyMap<string, ReadonlyArray<Item>> {
  const all = new Map<string, Map<string, Item>>();
  for (const item of items) {
    const key = keyOf(item);
    const handle = handleOf(item);
    if (key === undefined || handle === undefined) continue;
    const under = all.get(key) ?? new Map<string, Item>();
    if (!under.has(handle)) under.set(handle, item);
    all.set(key, under);
  }
  return new Map([...all].filter(([, under]) => under.size > 1).map(([key, under]) => [key, [...under.values()]]));
}

/**
 * Which row each letter of one folder is of, for one key. A letter that is not in the answer has none:
 * it is another letter than all of these rows'.
 */
export async function whoseRowsTheseAre<Item>(
  rows: ReadonlyArray<LedgerRecord>,
  letters: ReadonlyArray<Item>,
  collection: string,
  ask: {
    readonly handleOf: (item: Item) => string | undefined;
    /** The handles say nothing any more: the server numbered the folder again. */
    readonly numberedAgain: boolean;
    /**
     * The folder was read from its beginning. Until alpha.59 the one row of such letters was given the handle of the
     * one that was seen last, while its copy was made of the first. So here the bytes are asked before a handle is believed.
     */
    readonly fromItsBeginning: boolean;
    /** Whether a letter came in after the copy of a row was made: then it is not that one's, whatever its handle says. */
    readonly cameLater: (row: LedgerRecord, item: Item) => boolean;
    /** Whether a row's own letter is still in the folder, though this listing does not show it. */
    readonly stillHere: (row: LedgerRecord) => boolean;
    /** Whether this is the letter that the row's copy was made of. */
    readonly isItsLetter: (row: LedgerRecord, item: Item) => Promise<boolean>;
  },
): Promise<ReadonlyMap<string, LedgerRecord>> {
  const whose = new Map<string, LedgerRecord>();
  let left = rows.filter((row) => isIn(row, collection));
  const take = (item: Item, row: LedgerRecord): void => {
    whose.set(ask.handleOf(item)!, row);
    left = left.filter((one) => one !== row);
  };
  const theOneItSays = (row: LedgerRecord): Item | undefined => {
    const its = handleIn(row, collection);
    return its === undefined || whose.has(its) ? undefined : letters.find((item) => ask.handleOf(item) === its);
  };
  const byTheirHandles = (): void => {
    for (const row of left) {
      const item = theOneItSays(row);
      if (item && !ask.cameLater(row, item)) take(item, row);
    }
  };
  if (!ask.numberedAgain && !ask.fromItsBeginning) byTheirHandles();
  left = left.filter((row) => ask.numberedAgain || !ask.stillHere(row));
  if (!ask.numberedAgain) {
    // The one it says first: mostly it is that one, and then no other is read for it.
    for (const row of left) {
      const item = theOneItSays(row);
      if (item && (await ask.isItsLetter(row, item))) take(item, row);
    }
  }
  for (const item of letters) {
    if (whose.has(ask.handleOf(item)!)) continue;
    for (const row of left) {
      if (!(await ask.isItsLetter(row, item))) continue;
      take(item, row);
      break;
    }
  }
  if (!ask.numberedAgain) byTheirHandles();
  // A row that never said whose it is, or whose handle means nothing now, takes the first that is left.
  for (const item of letters) {
    if (whose.has(ask.handleOf(item)!)) continue;
    const row = left.find((one) => ask.numberedAgain || handleIn(one, collection) === undefined);
    if (row) take(item, row);
  }
  return whose;
}
