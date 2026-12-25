// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASS THAT SCANNED NOTHING, AND WHAT THAT SAYS (live, 2026-12-25).
 *
 * A pass's line in the run log names a data type that listed collections and
 * scanned no item in any of them, as a warning (2026-09-12): *"5
 * collection(s) listed and NOT ONE ITEM scanned in any of them"* was a
 * calendar domain whose every read came back empty, and until then its line
 * read like an account with no calendars.
 *
 * The rule asked two numbers, the collections listed and the items scanned,
 * and those cannot tell that from the ordinary case. A source that answers
 * *what changed since last time* answers nothing when nothing did: a test
 * migration from a Microsoft account, whose contacts were copied the day
 * before, said in red on live that the listing inside its address book was
 * failing or that it was empty. Neither was so.
 *
 * The pass itself knows which it is, by each collection it read
 * (`firstReadSawNothing` in `domain-sync.ts`): a read from the beginning that
 * gave nothing keeps no cursor, so the next pass asks whole again; a read
 * since a cursor that gave nothing is what an incremental read is for. So:
 *
 * - **nothing anywhere**: every collection the pass read was read from the
 *   beginning and gave nothing. No collection of this data type has ever given
 *   an item, or each would hold a cursor. The warning, as before.
 * - **nothing changed**: every collection the pass read was read since a
 *   cursor and gave nothing at all, and no mail it had copied changed its
 *   flags. Said, not warned.
 * - anything between says nothing more than its counts: an empty collection
 *   beside one that is followed, a read that a test migration's marker or a
 *   window set aside whole, or a pass that scanned no item and still found a
 *   removal to report or a flag to carry across. Those have lines of their own.
 *
 * A pass that stopped says neither: it did not finish looking.
 */
export type ScannedNothing =
  | { readonly found: 'nothing-anywhere'; readonly collections: number }
  | { readonly found: 'nothing-changed'; readonly collections: number };

/** What the pass counted, of the collections whose contents it listed. */
export interface CollectionsRead {
  /** Items the listings returned to it. */
  readonly scanned: number;
  /** Collections whose contents it listed, whichever way. */
  readonly collectionsRead: number;
  /**
   * Of those, read from the beginning, and gave nothing at all: no item, no
   * removal, nothing listed elsewhere, nothing set aside and nothing it could
   * not read (`firstReadSawNothing`).
   */
  readonly sawNothingAtFirstRead: number;
  /** Of those, read since a cursor an earlier pass kept, and gave nothing at all, by the same measure. */
  readonly sawNothingSinceACursor: number;
  /** Mail only: flags of messages already copied that this pass carried across, or left. */
  readonly keywordsChanged: number;
  /** The pass paused, met its deadline or was told to stop. */
  readonly stopped: boolean;
}

export function scannedNothing(pass: CollectionsRead): ScannedNothing | undefined {
  if (pass.stopped || pass.scanned > 0 || pass.collectionsRead <= 0) return undefined;
  if (pass.sawNothingAtFirstRead === pass.collectionsRead) {
    return { found: 'nothing-anywhere', collections: pass.collectionsRead };
  }
  if (pass.sawNothingSinceACursor === pass.collectionsRead && pass.keywordsChanged === 0) {
    return { found: 'nothing-changed', collections: pass.collectionsRead };
  }
  return undefined;
}

/**
 * The words after a data type's counts in the run log, and whether they are a
 * warning. One place, read by the managed runner and by the appliance.
 */
export function scannedNothingSaid(
  found: ScannedNothing | undefined,
): { readonly level: 'warn' | 'info'; readonly words: string } | undefined {
  if (!found) return undefined;
  if (found.found === 'nothing-anywhere') {
    return {
      level: 'warn',
      words:
        `${found.collections} collection(s) listed and NOT ONE ITEM scanned in any of them. ` +
        `A source with nothing in it lists no collections, so this is not that: either ` +
        `the listing inside them is failing or they are genuinely empty.`,
    };
  }
  return {
    level: 'info',
    words: `nothing new or changed in ${found.collections} collection(s) since the last pass.`,
  };
}
