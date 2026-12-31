// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ITEM THAT IS READ BETTER THAN IT WAS, AND DID NOT CHANGE (0058 T15, 2026-12-31).
 *
 * A pass writes a copy again when the item's version at its source is another than the one
 * written down with the copy (`classifyKnownItem`). Where a source read some items wrongly,
 * and reads them right since, their copies are wrong and their versions the same, so nothing
 * would ever mend them. The source gives those items, and no other, the server's version
 * with this behind it, for good. The ordinary path does the rest: the copy is written again
 * once, only where it is still as we wrote it, and not after the switch.
 *
 * It is no change in the old account, though, and is never counted or told as one.
 *
 * Nothing imported, as `fingerprint-scheme.ts` has it: a mark needs none.
 */
const READ_BETTER = ';read/2';

/** The version of an item that an earlier reader read wrongly. */
export function readBetter(version: string): string {
  return `${version}${READ_BETTER}`;
}

/** Whether these are the two versions of one item that did not change, read wrongly then and right now. */
export function isOnlyReadBetter(was: string | undefined, is: string | undefined): boolean {
  return was !== undefined && is === readBetter(was);
}
